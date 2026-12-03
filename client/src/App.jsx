import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PriceHistoryChart from './PriceHistoryChart'
import {
  AlertTriangle,
  BadgeCheck,
  BellRing,
  CheckCircle2,
  ChevronLeft,
  CircleDollarSign,
  Clock3,
  ExternalLink,
  FileCheck2,
  Heart,
  HelpCircle,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  PackageCheck,
  Plus,
  ReceiptText,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Snowflake,
  Star,
  Store,
  Tag,
  Trash2,
  UsersRound,
  X,
} from 'lucide-react'
import { apiFetch, getJson, postJson, putJson } from './api'
import { isRenderableProduct, productCardViewModel, reportSize, shopperProductImageAlt, shopperProductImageUrl } from './productDisplay'
import { legacyReplacement, parsePublicRoute, publicPathFor, savingsControlsFromParams, savingsUrl } from './routes'

const categories = [
  { label: 'Fresh Produce', value: 'produce' },
  { label: 'Meat & Seafood', value: 'meat' },
  { label: 'Dairy & Eggs', value: 'dairy' },
  { label: 'Frozen', value: 'frozen' },
  { label: 'Bakery', value: 'bakery' },
  { label: 'Pantry & Snacks', value: 'pantry' },
  { label: 'Snacks & Sweets', value: 'snacks' },
  { label: 'Beverages', value: 'drinks' },
  { label: 'Prepared Food', value: 'prepared food' },
  { label: 'Household', value: 'household' },
  { label: 'Health & Personal Care', value: 'personal care' },
  { label: 'Baby', value: 'baby' },
  { label: 'Pet', value: 'pet' },
  { label: 'Other', value: 'other' },
]

const homeDepartments = ['produce', 'meat', 'dairy', 'pantry', 'frozen', 'snacks', 'bakery', 'drinks', 'prepared food', 'household', 'personal care', 'baby', 'pet']
  .map((value) => categories.find((category) => category.value === value))
const departmentArt = {
  produce: 'produce.webp', meat: 'meat.webp', dairy: 'dairy.webp',
  pantry: 'pantry.webp', frozen: 'frozen.webp', snacks: 'snacks.webp',
  bakery: 'bakery.webp', drinks: 'drinks.webp', 'prepared food': 'prepared-food.webp',
  household: 'household.webp', 'personal care': 'personal-care.webp',
  baby: 'baby.webp', pet: 'pet.webp'
}
const matchesBrowseDepartment = (actual, selected) => !selected || actual === selected ||
  (selected === 'pantry' && actual === 'snacks') ||
  (selected === 'personal care' && actual === 'health / personal care')

const filters = ['cheapest', 'verified', 'deals', 'food', 'household']

const proofLabels = {
  shelf_tag_photo: 'Shelf tag',
  receipt_photo: 'Receipt',
  receipt: 'Receipt',
  shelf_tag: 'Shelf tag',
  weekly_ad: 'Weekly ad',
  store_page: 'Source',
  no_photo: 'Source',
}

const proofTypeLabel = (value) => proofLabels[value] || titleCase(String(value || 'proof').replace(/_/g, ' '))

const rankForPoints = (points = 0) => {
  if (points >= 1500) return 'Community Helper'
  if (points >= 500) return 'Consistent Proof Helper'
  if (points >= 100) return 'Trusted Price Helper'
  if (points >= 25) return 'Proof Spotter'
  return 'New Contributor'
}

const money = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? `$${number.toFixed(2)}` : '$0.00'
}

const titleCase = (value = '') =>
  String(value)
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')

const displayText = (value = '') => {
  const text = String(value || '').trim()
  return text && text === text.toLowerCase() ? titleCase(text) : text
}

const notificationMessage = (notification) => {
  if (Number(notification?.points_awarded) === 1) {
    return String(notification.message || '').replace(/\b1 points\b/g, '1 point')
  }

  return notification?.message || ''
}

const visitorId = () => {
  const key = 'groceryRadarVisitorId'
  let value = window.localStorage.getItem(key)
  if (!value) {
    value = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
    window.localStorage.setItem(key, value)
  }
  return value
}

const submissionStorageKey = 'groceryRadar.submissions.v1'
const listStorageKey = 'groceryRadar.list.v1'
const substitutionPreferenceKey = 'groceryRadar.substitutePreferences.v1'
const readLocalList = () => {
  try { const items = JSON.parse(window.localStorage.getItem(listStorageKey) || '[]'); return Array.isArray(items) ? items : [] } catch { return [] }
}
const writeLocalList = (items) => window.localStorage.setItem(listStorageKey, JSON.stringify(items.slice(0, 100)))
const readTrackedSubmissions = () => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(submissionStorageKey) || '[]')
    return Array.isArray(parsed) ? parsed.filter((item) => item?.token) : []
  } catch { return [] }
}


const timeAgo = (value) => {
  if (!value) return 'No update time'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const seconds = Math.max(1, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return 'Just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} hr ago`
  const days = Math.floor(hours / 24)
  return `${days} day${days === 1 ? '' : 's'} ago`
}

const shortDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const reportTitle = (report) => displayText(report.product_display_name || report.item_name || 'Price report')
const isApprovedReport = (report) => report?.status === 'approved'
const numericPrice = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}
const hasNumericApprovedReportPrice = (report) => isApprovedReport(report) && numericPrice(report?.price) !== null
const hasApprovedProductPrice = (product) => Number(product?.approved_price_count || 0) > 0 && numericPrice(product?.best_price) !== null
const isDealReport = (report) => Boolean(report?.sale_price || report?.proof_type === 'weekly_ad' || (report?.price_type && report.price_type !== 'regular'))
const productPrice = (product) => hasApprovedProductPrice(product)
  ? product?.best_price_label || money(product.best_price)
  : ''
const reportSortPrice = (report) => numericPrice(report?.comparison_price) ?? numericPrice(report?.unit_price) ?? numericPrice(report?.price) ?? Number.POSITIVE_INFINITY
const compareCountLabel = (count = 0) => {
  const number = Number(count || 0)
  if (!number) return 'No stores compared yet'
  return number === 1 ? '1 store listed' : `${number} stores compared`
}
const checkedDateLabel = (value) => {
  const label = shortDate(value)
  return label ? `Checked ${label}` : 'Check date pending'
}
const bestReportForProduct = (product, reports = []) => {
  if (!product?.id) return null
  return reports
    .filter((report) => String(report.product_id || '') === String(product.id) && hasNumericApprovedReportPrice(report))
    .sort((a, b) => reportSortPrice(a) - reportSortPrice(b))[0] || null
}
const productBrand = (item = {}, report = null) => item?.preferred_brand || item?.brand || report?.brand || ''

function initialsFor(name = '') {
  const parts = String(name).replace(/[^a-z0-9 ]/gi, ' ').split(/\s+/).filter(Boolean)
  if (!parts.length) return 'GR'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

function StatusPill({ report }) {
  if (!report) return null
  const confident = report.confidence === 'high' || report.confidence === 'medium-high' || report.verification_count > 0

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
        confident ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
      }`}
    >
      {confident ? <ShieldCheck className="h-3.5 w-3.5" /> : <Clock3 className="h-3.5 w-3.5" />}
      {confident ? 'Verified' : proofTypeLabel(report.proof_type || report.confidence || 'approved')}
    </span>
  )
}

function SourceTrust({ report, showLink = true }) {
  if (!report) return null
  const checkedAt = report.source_checked_at || report.reviewed_at || report.submitted_at
  const validThrough = report.expires_at

  return (
    <details className="mt-3 rounded-xl bg-white/90 p-3 text-sm text-slate-700">
      <summary className="cursor-pointer font-black text-emerald-800">Why do we trust this price?</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-black">
      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-800">
        {proofTypeLabel(report.proof_type)} proof
      </span>
      {checkedAt ? (
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
          Checked {shortDate(checkedAt)}
        </span>
      ) : null}
      {validThrough ? (
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
          Valid through {shortDate(validThrough)}
        </span>
      ) : null}
      {report.submitted_by_username ? <span className="rounded-full bg-slate-100 px-2.5 py-1">Submitted by {report.submitted_by_username}</span> : null}
      {report.purchased_at ? <span className="rounded-full bg-slate-100 px-2.5 py-1">Purchased {shortDate(report.purchased_at)}</span> : null}
      {showLink && report.source_url && report.proof_type !== 'receipt_photo' ? (
        <a
          href={report.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-emerald-800 ring-1 ring-emerald-100"
        >
          View source
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      ) : null}
      <p className="basis-full font-semibold text-slate-500">{report.trust_explanation || 'A human reviewer checked the submitted proof. Private proof details are not shown.'}</p>
      </div>
    </details>
  )
}

function PromotionDetails({ report, dark = false }) {
  if (!report || !isDealReport(report)) return null
  const typeLabels = { one_day_sale: 'TODAY ONLY', loyalty_price: 'Rewards Card required', digital_coupon: 'Digital coupon required', paper_coupon: 'Paper coupon required', multi_buy: 'Multi-buy offer', bogo: 'Buy one, get one', bundle: 'Bundle offer', manager_special: 'Manager special' }
  const label = report.promotion_schedule_text || typeLabels[report.price_type] || report.display_offer_text || 'Sale'
  const validity = report.valid_from_date && report.valid_through_date && report.valid_from_date === report.valid_through_date
    ? `Valid ${shortDate(report.valid_through_date)}`
    : report.valid_through_date ? `Valid through ${shortDate(report.valid_through_date)}` : ''
  return <div className={`mt-3 rounded-2xl p-3 ${dark ? 'bg-white/15 text-white' : 'bg-amber-50 text-amber-950 ring-1 ring-amber-100'}`}>
    <p className="text-sm font-black uppercase">{label}</p>
    {report.promotion_conditions ? <p className="mt-1 font-black">{report.promotion_conditions}</p> : null}
    {validity ? <p className="mt-1 text-sm font-bold">{validity}</p> : null}
  </div>
}

function StoreProductLocation({ report, dark = false }) {
  const location = report?.store_product_location
  if (!location?.label) return null
  return <div className={`mt-2 text-sm font-black ${dark ? 'text-emerald-50' : 'text-slate-700'}`}>
    <p>{location.label}</p>
    {location.verified_at ? <p className={`mt-0.5 text-xs font-bold ${dark ? 'text-emerald-100' : 'text-slate-500'}`}>Location checked {shortDate(location.verified_at)}</p> : null}
  </div>
}

function StoreLogo({ store, size = 'md' }) {
  const box = size === 'lg' ? 'h-14 w-14 text-lg' : 'h-11 w-11 text-sm'
  const tone = store?.store_type === 'convenience'
    ? 'bg-amber-50 text-amber-700 border-amber-100'
    : store?.store_type === 'discount'
      ? 'bg-sky-50 text-sky-700 border-sky-100'
      : 'bg-emerald-50 text-emerald-700 border-emerald-100'

  return (
    <div className={`${box} flex shrink-0 items-center justify-center rounded-2xl border font-black shadow-sm ${tone}`}>
      {initialsFor(store?.name)}
    </div>
  )
}

function ProductImage({ item, label = 'Product', size = 'md', className = '' }) {
  const imageUrl = shopperProductImageUrl(item)
  const sizeClass = {
    sm: 'h-14 w-14 rounded-xl',
    md: 'h-20 w-20 rounded-2xl',
    lg: 'h-24 w-24 rounded-2xl',
    tile: 'aspect-square w-full rounded-2xl',
  }[size] || 'h-20 w-20 rounded-2xl'
  const [imageFailed, setImageFailed] = useState(false)

  useEffect(() => setImageFailed(false), [imageUrl])

  if (imageUrl && !imageFailed) {
    return (
      <span className={`${sizeClass} ${className} product-image-frame flex shrink-0 items-center justify-center overflow-hidden p-1.5 ring-1 ring-slate-200/80`}>
        <img src={imageUrl} alt={shopperProductImageAlt(item, label)} className="h-full w-full object-contain" loading="lazy" onError={() => setImageFailed(true)} />
      </span>
    )
  }

  return (
    <span className={`${sizeClass} ${className} product-image-frame flex shrink-0 items-center justify-center text-emerald-700 ring-1 ring-emerald-100`} role="img" aria-label={`No image available for ${label}`}>
      <PackageCheck className={size === 'tile' ? 'h-12 w-12' : 'h-7 w-7'} aria-hidden="true" />
    </span>
  )
}

function SectionHeader({ title, action, onAction }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <h2 className="text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">{title}</h2>
      {action ? (
        <button
          type="button"
          onClick={onAction}
          className="btn-ghost shrink-0 text-sm"
        >
          {action}
        </button>
      ) : null}
    </div>
  )
}

function SearchBox({ value, onChange, onFocus, compact = false }) {
  return (
    <div
      className={`search-field-shell flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 transition focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-200/70 ${
        compact ? 'py-2.5' : 'py-3.5 sm:py-4'
      }`}
    >
      <Search className="h-5 w-5 shrink-0 text-emerald-700 sm:h-6 sm:w-6" aria-hidden="true" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={onFocus}
        placeholder="Search milk, eggs, ground beef..."
        aria-label="Search groceries"
        enterKeyHint="search"
        className="min-w-0 flex-1 bg-transparent text-base font-semibold text-slate-950 outline-none placeholder:font-medium placeholder:text-slate-400 sm:text-lg"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          aria-label="Clear grocery search"
        >
          <X className="h-5 w-5" />
        </button>
      ) : null}
    </div>
  )
}

function CrystalSnow({className=''}) {
  return <svg className={className} aria-hidden="true" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><g transform="translate(60 60)">{Array.from({length:6},(_,i)=><g key={i} transform={'rotate('+i*60+')'}><path d="M0 0V-54 M0-47L-8-39 M0-47L8-39 M0-34L-13-22 M0-34L13-22 M0-20L-8-12 M0-20L8-12 M-4-48L0-55 4-48 M-13-22L-13-30 M13-22L13-30" strokeWidth="1.7"/><path d="M0-8L-5-3 0 2 5-3Z" strokeWidth="1.2"/><circle cx="0" cy="-58" r="1.1" fill="currentColor" stroke="none"/></g>)}</g></svg>
}

function WinterHero({eyebrow,title,subtitle,children,kind='general'}) {
  return <section className={'winter-dashboard-hero winter-hero--'+kind}><div className="winter-hero-copy"><p className="winter-kicker"><Snowflake size={16}/>{eyebrow}</p><h1 data-route-heading tabIndex="-1">{title}</h1><p className="winter-subtitle">{subtitle}</p>{children?<div className="winter-hero-actions">{children}</div>:null}</div><div className="winter-hero-scene" aria-hidden="true"><CrystalSnow className="winter-crystal crystal-large"/><CrystalSnow className="winter-crystal crystal-small"/><CrystalSnow className="winter-crystal crystal-tiny"/><div className="winter-drift drift-back"/><div className="winter-drift drift-front"/>{kind!=='list'?<div className="winter-hero-photo"><img src="/winter/produce.webp" alt="" /></div>:null}</div></section>
}

function WinterFlurries(){
  const [paused,setPaused]=useState(()=>{try{return localStorage.getItem('gr-winter-motion')==='off'}catch{return false}})
  return <><div className={'winter-flurries'+(paused?' is-paused':'')} aria-hidden="true">{Array.from({length:12},(_,i)=><span key={i} style={{'--flake-x':(i*83%100)+'%','--flake-delay':-(i*3.7)+'s','--flake-duration':(20+i%5*5)+'s','--flake-size':(12+i%4*6)+'px'}}><CrystalSnow/></span>)}</div><button className="winter-motion-toggle" type="button" aria-pressed={paused} onClick={()=>{setPaused(!paused);try{localStorage.setItem('gr-winter-motion',!paused?'off':'on')}catch{}}}>{paused?'Resume snow':'Pause snow'}</button></>
}

function ScreenTitle({ eyebrow, title, subtitle }) {
  return (
    <div className="mb-6 max-w-3xl">
      <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-700 sm:text-sm">{eyebrow}</p>
      <h1 data-route-heading tabIndex="-1" className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-950 outline-none sm:text-4xl">{title}</h1>
      <p className="mt-2 text-base font-medium leading-relaxed text-slate-600 sm:text-lg">{subtitle}</p>
    </div>
  )
}

function EmptyState({ title, body, icon: Icon = AlertTriangle }) {
  return (
    <div className="surface-card seasonal-empty px-5 py-8 text-center">
      <div className="season-icon mx-auto flex h-12 w-12 items-center justify-center rounded-2xl text-emerald-800">
        <Icon className="h-6 w-6" />
      </div>
      <p className="mt-4 text-lg font-extrabold text-slate-950">{title}</p>
      <p className="mx-auto mt-1 max-w-lg font-medium leading-relaxed text-slate-600">{body}</p>
    </div>
  )
}

function LoadingCard({ label = 'Loading real Grocery Radar data...' }) {
  return (
    <div className="surface-card p-5" role="status" aria-live="polite">
      <div className="flex items-center gap-3 font-bold text-slate-700">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-700" />
        {label}
      </div>
    </div>
  )
}

function ApiError({ message, onRetry }) {
  return (
    <div className="rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-100">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-1 h-5 w-5 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-black">Could not load data</p>
          <p className="mt-1 font-semibold">{message}</p>
        </div>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="rounded-full bg-white px-3 py-2 text-sm font-black text-amber-900">
            Retry
          </button>
        ) : null}
      </div>
    </div>
  )
}

function StoreCard({ store, onOpen }) {
  return (
    <button type="button" onClick={() => onOpen?.(store.id)} className="surface-card local-store-card store-card-rich product-card min-w-0 overflow-hidden p-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 sm:p-5"><CrystalSnow className="winter-store-crystal"/>
      <div className="flex items-center gap-3">
        <StoreLogo store={store} />
        <div className="min-w-0">
          <p className="truncate text-lg font-extrabold text-slate-950">{store.name}</p>
          <p className="truncate text-sm font-medium text-slate-500">{titleCase(store.store_type || 'grocery')}</p>
        </div>
      </div>
      <div className="mt-3 flex items-start gap-1 text-sm font-bold text-emerald-700">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="min-w-0 break-words">{store.address || `${store.city || 'Janesville'}, ${store.state || 'WI'}`}</span>
      </div>
      {store.current_price_count != null ? <p className="mt-3 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">{Number(store.current_price_count)} current prices</p> : null}<span className="winter-store-footer"><span>{store.current_price_count==null?'Coverage unavailable':Number(store.current_price_count)>0?'Current prices available':'Awaiting current prices'}</span><span>View store →</span></span>
    </button>
  )
}

function ProductCard({ product, bestReport, onOpen, onAddToCart }) {
  const [favorite, setFavorite] = useState(false)
  const card = productCardViewModel(product, bestReport)
  const safeProduct = card.product
  if (!card.renderable) return <article className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100"><p className="font-black text-slate-700">Product unavailable</p><p className="mt-1 text-sm font-bold text-slate-500">This product card could not be displayed.</p></article>
  const hasPrice = card.hasCurrentPrice
  const packageEstimate = numericPrice(safeProduct.best_estimated_item_price)
  const packageWeight = numericPrice(safeProduct.best_approximate_item_weight)
  const hasPackageEstimate = hasPrice && packageEstimate !== null && safeProduct.best_price_unit === 'lb'
  const exactReport = bestReport && String(bestReport.id) === String(safeProduct.best_report_id) ? bestReport : null
  const storeName = safeProduct.best_store_name || exactReport?.store_name || ''
  const basis = safeProduct.best_price_basis || exactReport?.price_basis || ''
  const rateUnit = basis.startsWith('per_') ? basis.slice(4).replace('_',' ') : ''
  const brand = productBrand(safeProduct, bestReport)
  const regularPrice = numericPrice(exactReport?.regular_price)
  const description = safeProduct.description || safeProduct.product_description || bestReport?.description || ''

  return (
    <article className="surface-card product-card grocery-product-card gr-market-card relative p-4 text-left">
      <button type="button" className={`product-favorite absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full ${favorite ? 'bg-rose-50 text-rose-600' : 'bg-white/90 text-slate-400'}`} aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={favorite} onClick={() => setFavorite((value) => !value)}><Heart className="h-5 w-5" fill={favorite ? 'currentColor' : 'none'} /></button>
      <button type="button" onClick={() => onOpen(safeProduct.id)} className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200">
        <div className="gr-market-identity">
          <ProductImage item={safeProduct} label={card.displayName} size="tile" className="gr-market-image" />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold leading-snug text-slate-950 sm:text-xl">{displayText(card.displayName)}</p>
            {brand ? <p className="mt-1 text-sm font-semibold text-emerald-700">{displayText(brand)}</p> : null}
            <p className="mt-1 text-sm font-medium text-slate-500">
              {[card.size, ...(safeProduct.catalog_facets ? Object.values(safeProduct.catalog_facets) : [titleCase(card.category)])].filter(Boolean).join(' · ')}
            </p>
            {description ? <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600">{displayText(description)}</p> : null}
          </div>
        </div>
        <div className="price-panel mt-4 flex items-end justify-between gap-3 border-t border-slate-100 py-1 pl-3 pt-4">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-slate-500">{rateUnit ? `Price per ${rateUnit}` : hasPackageEstimate ? 'Price per pound' : hasPrice ? 'Current price' : 'Community price'}</p>
            <p className={`mt-0.5 font-extrabold tracking-tight ${hasPrice ? 'text-3xl text-emerald-700' : 'text-base text-slate-600'}`}>
              {hasPrice ? `${productPrice(safeProduct)}${rateUnit ? `/${rateUnit}` : hasPackageEstimate ? '/lb' : ''}` : 'Price needed'}
            </p>
            {hasPackageEstimate ? <p className="text-sm font-semibold text-slate-600">{money(packageEstimate)} estimated per package{packageWeight !== null && safeProduct.best_approximate_item_weight_unit === 'lb' ? ` · About ${packageWeight} lb per package` : ''}</p> : null}
            {hasPrice && (basis === "package" || basis === "each") && regularPrice !== null && regularPrice > numericPrice(safeProduct.best_price) ? <p className="text-sm font-semibold text-slate-400 line-through">Regular {money(regularPrice)}</p> : null}
          </div>
          <div className="min-w-0 text-right">
            <p className="gr-card-store text-sm font-bold text-slate-900">{storeName || 'Store pending'}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-500">{exactReport ? checkedDateLabel(exactReport.source_checked_at || exactReport.source_date || exactReport.reviewed_at || exactReport.submitted_at) : safeProduct.best_price_freshness || 'Check date pending'}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {exactReport ? (
            <StatusPill report={exactReport} />
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
              Source details unavailable
            </span>
          )}
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
            {compareCountLabel(safeProduct.approved_price_count)}
          </span>
        </div>
        <StoreProductLocation report={exactReport || { store_product_location: safeProduct.best_store_location }} />
      </button>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"><button type="button" className="btn-secondary winter-add-button" onClick={()=>onOpen(safeProduct.id)}>Compare</button>
        {exactReport?.source_url ? <a href={exactReport.source_url} target="_blank" rel="noopener noreferrer" className="btn-ghost text-sm">View source <ExternalLink className="h-4 w-4" /></a> : null}
        {onAddToCart ? <button type="button" onClick={() => onAddToCart(safeProduct)} className="btn-primary winter-add-button ml-auto" aria-label={`Add ${card.displayName} to My List`} title="Add to My List"><Plus className="h-4 w-4" /> Add to My List</button> : null}
      </div>
    </article>
  )
}

function PriceIssueReporter({ reportId, compact = false }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('price changed')
  const [note, setNote] = useState('')
  const [status, setStatus] = useState('')
  const [failed, setFailed] = useState(false)
  const [sending, setSending] = useState(false)
  const triggerRef = useRef(null)
  const reasonRef = useRef(null)
  const formId = `price-issue-${reportId}`

  useEffect(() => {
    if (open) reasonRef.current?.focus()
  }, [open])

  if (!reportId) return null
  const submit = async (event) => {
    event.preventDefault()
    setSending(true)
    setStatus('')
    setFailed(false)
    try {
      await postJson(`/api/price-reports/${reportId}/issues`, { reason, note })
      setStatus('Thanks. Staff will review this price; it was not changed automatically.')
      setOpen(false)
      setNote('')
      window.requestAnimationFrame(() => triggerRef.current?.focus())
    } catch {
      setFailed(true)
      setStatus("Couldn't send your report. Please try again.")
    } finally {
      setSending(false)
    }
  }

  return (
    <div className={compact ? 'mt-2' : 'mt-3'}>
      <button ref={triggerRef} type="button" aria-expanded={open} aria-controls={formId} onClick={() => setOpen((value) => !value)} className="min-h-11 rounded-xl bg-amber-50 px-3 font-black text-amber-900 ring-1 ring-amber-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-300">
        Price wrong? Report price
      </button>
      {open ? (
        <form id={formId} onSubmit={submit} className="mt-3 space-y-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <label className="block font-black text-slate-900">What is wrong?
            <select ref={reasonRef} className="field mt-1" value={reason} onChange={(event) => setReason(event.target.value)}>
              <option value="price changed">Price changed</option>
              <option value="wrong store">Wrong store</option>
              <option value="wrong item">Wrong item</option>
              <option value="sale ended">Sale ended</option>
              <option value="promotion conditions missing">Promotion conditions missing</option>
              <option value="other">Other</option>
            </select>
          </label>
          <label className="block font-black text-slate-900">Optional note
            <textarea className="field mt-1" rows="2" maxLength="500" value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={sending} className="min-h-11 rounded-xl bg-slate-900 px-4 font-black text-white disabled:opacity-60">{sending ? 'Sending…' : 'Send report'}</button>
            <button type="button" disabled={sending} onClick={() => { setOpen(false); window.requestAnimationFrame(() => triggerRef.current?.focus()) }} className="min-h-11 rounded-xl bg-white px-4 font-black text-slate-700 ring-1 ring-slate-200 disabled:opacity-60">Cancel</button>
          </div>
        </form>
      ) : null}
      {status ? <p role={failed ? 'alert' : 'status'} aria-live="polite" className={`mt-2 text-sm font-bold ${failed ? 'text-red-700' : 'text-slate-700'}`}>{status}</p> : null}
    </div>
  )
}

function ReportCard({ report, onOpenProduct, onAddToCart, compact = false }) {
  const canOpen = Boolean(report.product_id)
  return (
    <article className="surface-card winter-report-card p-4 text-left transition hover:border-emerald-200 hover:shadow-md">
      <button
        type="button"
        onClick={() => canOpen && onOpenProduct(report.product_id)}
        className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200"
        disabled={!canOpen}
      >
        <div className="flex items-start gap-3">
          <ProductImage item={report} label={reportTitle(report)} size={compact ? 'sm' : 'md'} />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-extrabold leading-snug text-slate-950">{reportTitle(report)}</p>
            <p className="mt-1 text-sm font-medium text-slate-600">
              {[report.brand, reportSize(report)].filter(Boolean).join(' · ')}
            </p>
          </div>
        </div>

        <div className={`mt-4 flex items-end justify-between gap-3 border-t border-slate-100 pt-3 ${compact ? 'text-sm' : ''}`}>
          <div className="flex min-w-0 items-center gap-3">
            <StoreLogo store={{ name: report.store_name }} />
            <div className="min-w-0">
              <p className="truncate font-extrabold text-slate-900">{report.store_name || 'Store pending'}</p>
              <p className="truncate text-sm font-medium text-slate-500">
                {[report.unit_price_label || report.unit, checkedDateLabel(report.source_checked_at || report.reviewed_at || report.submitted_at)].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{report.sale_price ? 'Sale price' : 'Current price'}</p>
            <p className="text-2xl font-extrabold text-emerald-700">{report.price_label || money(report.price)}</p>
            {report.filtered_unit_price != null ? <p className="text-sm font-bold text-emerald-800">{money(report.filtered_unit_price)} / {report.filtered_unit}</p> : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusPill report={report} />
          {isDealReport(report) ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-900">
              {report.proof_type === 'weekly_ad' ? 'Weekly ad' : 'Sale'}
            </span>
          ) : null}
          {canOpen ? <span className="ml-auto inline-flex items-center gap-1 text-xs font-bold text-emerald-700">Compare <ChevronLeft className="h-4 w-4 rotate-180" /></span> : null}
        </div>
        <PromotionDetails report={report} />
        <StoreProductLocation report={report} />
      </button>
      <details className="winter-report-evidence"><summary>Source and price details</summary><SourceTrust report={report} showLink={false}/>
      {report.source_url ? (
        <a
          href={report.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-sm font-black text-emerald-800 ring-1 ring-emerald-100"
        >
          View source
          <ExternalLink className="h-4 w-4" />
        </a>
      ) : null}
      <PriceIssueReporter reportId={report.id} compact={compact} /></details>
      {onAddToCart ? (
        <button
          type="button"
          onClick={() => onAddToCart(report)}
          className="btn-primary winter-add-button mt-4 w-full"
        >
          <Plus className="h-5 w-5 text-emerald-700" />
          Add to My List
        </button>
      ) : null}
    </article>
  )
}

function SummaryCard({ icon: Icon, label, value, note }) {
  return (
    <article className="surface-card summary-card min-w-0 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="rounded-2xl bg-emerald-100 p-3 text-emerald-800">
          <Icon className="h-6 w-6" />
        </div>
      </div>
      <p className="mt-4 text-xs font-extrabold uppercase tracking-[0.08em] text-slate-500">{label}</p>
      <p className="mt-1 break-words text-2xl font-extrabold leading-tight tracking-tight text-slate-950">{value}</p>
      <p className="mt-2 text-sm font-medium leading-snug text-slate-600">{note}</p>
    </article>
  )
}

const fallbackHomepageService = { service: {}, known_issues: [] }

function CatalogTile({ product, openProduct, addToCart }) {
  const category = categories.find((entry) => entry.value === product.category)?.label || titleCase(product.category)
  const priceMayHaveChanged = product.best_price_age_days >= 2

  return (
    <article className="surface-card product-card grocery-product-card flex min-w-0 flex-col p-3 sm:p-4">
      <button type="button" onClick={() => openProduct(product.id)} className="rounded-xl text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200">
        <ProductImage item={product} label={product.display_name} size="tile" />
        <h3 className="mt-3 line-clamp-2 text-base font-extrabold leading-snug text-slate-950 sm:text-lg">{displayText(product.display_name)}</h3>
        {product.default_size_text ? <p className="mt-1 truncate text-sm font-medium text-slate-500">{product.default_size_text}</p> : null}
        <p className="mt-2 text-2xl font-extrabold tracking-tight text-emerald-700">{hasApprovedProductPrice(product) ? productPrice(product) : 'Price needed'}</p>
        <p className="mt-1 line-clamp-2 text-sm font-semibold text-slate-700">{[category, ...Object.values(product.catalog_facets || {})].filter(Boolean).join(" · ")}</p>
        {product.best_store_location?.label ? <p className="mt-1 line-clamp-2 text-xs font-black text-slate-600">{product.best_store_location.label}</p> : null}
        {hasApprovedProductPrice(product) ? <p className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">{product.best_price_freshness || 'Recently verified'}</p> : <p className="mt-2 text-sm font-bold text-amber-800">Price unavailable</p>}
        {Number(product.other_store_price_count || 0) > 0 ? <p className="mt-1 text-xs font-bold text-slate-500">Other stores available</p> : null}
      </button>
      {priceMayHaveChanged ? <p className="mt-2 text-xs font-semibold text-amber-900">Prices may have changed.</p> : null}
      <div className="mt-auto pt-3">
        <button type="button" onClick={() => addToCart(product)} className="btn-secondary min-h-11 w-full px-2 text-sm">
          <ShoppingCart className="h-4 w-4 shrink-0" /> Add to My List
        </button>
      </div>
    </article>
  )
}

function HomePriceCard({ product, openProduct }) {
  const estimated = numericPrice(product.best_estimated_item_price)
  const perPound = estimated !== null && product.best_price_unit === 'lb'
  const weight = numericPrice(product.best_approximate_item_weight)
  return (
    <button type="button" className="winter-price-card" onClick={() => openProduct(product.id)}>
      <ProductImage item={product} label={product.display_name} size="lg" />
      <div className="min-w-0">
        <h3 className="line-clamp-2 font-extrabold text-slate-950">{displayText(product.display_name)}</h3>
        <p className="mt-1 text-2xl font-extrabold tracking-tight text-emerald-800">{productPrice(product)}{perPound ? '/lb' : ''}</p>
        {perPound ? <p className="text-xs text-slate-600">{money(estimated)} estimated per package{weight !== null && product.best_approximate_item_weight_unit === 'lb' ? ` · About ${weight} lb` : ''}</p> : null}
        <p className="mt-1 text-sm font-bold text-slate-800">{product.best_store_name}</p>
        {product.best_price_freshness ? <p className="text-xs text-slate-600">{product.best_price_freshness}</p> : null}
      </div>
    </button>
  )
}

function HomeScreen(props) {
  const { browse, stores, loading, error, searchTerm, setSearchTerm, openScreen, openProduct, openStore, arena } = props
  const pricedProducts = (browse.products || []).filter(isRenderableProduct).filter(hasApprovedProductPrice)
  const byDepartment = new Map()
  for (const product of pricedProducts) {
    if (!byDepartment.has(product.category)) byDepartment.set(product.category, product)
  }
  const highlights = [...byDepartment.values()]
  const featured = [...highlights, ...pricedProducts.filter((product) => !highlights.includes(product))].slice(0, 3)
  const browseDepartment = (category) => {
    setSearchTerm('')
    openScreen('search', { category })
  }

  return (
    <div className="winter-home">
      <section className="winter-hero" aria-labelledby="winter-home-heading">
        <div className="winter-home-width winter-hero-content">
          <div className="max-w-2xl">
            <h1 id="winter-home-heading" data-route-heading tabIndex="-1" className="text-4xl font-extrabold leading-tight tracking-tight outline-none sm:text-5xl lg:text-6xl">What are you shopping for?</h1>
            <p className="mt-3 text-base font-semibold sm:text-lg">Compare grocery prices around Janesville.</p>
            <form className="winter-search mt-5" onSubmit={(event) => { event.preventDefault(); openScreen('search', { category: '' }) }}>
              <Search className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
              <input type="search" value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search milk, eggs, ground beef…" aria-label="Search groceries" enterKeyHint="search" />
              <button type="submit">Search</button>
            </form>
          </div>
        </div>
      </section>

      <div className="winter-home-width pb-8">
        <section className="winter-prices" aria-label="Current local prices">
          <SectionHeader title="Current local prices" action="All prices" onAction={() => browseDepartment('')} />
          {error ? <ApiError message={error} /> : loading && !featured.length ? <LoadingCard label="Loading local prices…" /> : featured.length ? (
            <div className="grid gap-3 md:grid-cols-3">{featured.map((product) => <HomePriceCard key={product.id} product={product} openProduct={openProduct} />)}</div>
          ) : <EmptyState title="Current prices are coming in" body="Search the catalog or check back as our team adds verified prices." icon={PackageCheck} />}
        </section>

        <section className="winter-department-section mt-7" aria-label="Shop by department">
          <SectionHeader title="Shop by department" action="All departments" onAction={() => browseDepartment('')} />
          <div className="winter-departments">
            {homeDepartments.map(({ value, label }) => (
              <button key={value} type="button" className="winter-department" onClick={() => browseDepartment(value)}>
                <img src={`/winter/${departmentArt[value]}`} alt="" width="528" height="290" loading="lazy" decoding="async" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>
        <div className="winter-list-banner mt-7">
          <button type="button" className="btn-primary" onClick={() => openScreen('cart')}>Compare my grocery list</button>
        </div>

        <section className="winter-coverage surface-card mt-7 p-5 sm:p-6">
          <SectionHeader title="Janesville price check" action="Compare stores" onAction={() => openScreen('deals')} />
          {arena?.homepage_module_eligible ? <><p className="font-medium text-slate-600">{arena.leaderboard.comparable_product_count} comparable groceries · {arena.window?.label}</p><div className="mt-4 grid gap-3 sm:grid-cols-3">{arena.leaderboard.rankings.slice(0, 3).map((row) => <div key={row.store_id} className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-4"><strong className="block text-lg text-slate-950">{row.store_name}</strong><p className="mt-1 text-sm font-semibold text-slate-600">Lowest on {row.lowest_count}</p></div>)}</div></> : <p className="font-medium text-slate-600">Compare products with current prices while store coverage grows.</p>}
        </section>
        {stores.length ? <section className="mt-7">
          <SectionHeader title="Janesville stores" action="All stores" onAction={() => openScreen('stores')} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{stores.slice(0, 4).map((store) => <StoreCard key={store.id} store={store} onOpen={openStore} />)}</div>
        </section> : null}

      </div>
    </div>
  )
}

function StoresScreen({ stores, openStore }) {
  const [query,setQuery]=useState('')
  const [kind,setKind]=useState('')
  const types=[...new Set(stores.map(store=>store.store_type||'grocery'))]
  const visible=stores.filter(store=>(!kind||(store.store_type||'grocery')===kind)&&[store.name,store.address,store.store_type].some(value=>String(value||'').toLowerCase().includes(query.trim().toLowerCase())))
  const known=stores.filter(store=>store.current_price_count!=null)
  const withPrices=known.filter(store=>Number(store.current_price_count)>0)
  return <div className="gr-wide gr-stores">
    <WinterHero eyebrow="Janesville · local directory" title={<>Your local <em>grocery stores</em></>} subtitle="Discover local retailers, see where current prices are available and explore their product catalogs." kind="stores"><a className="winter-cta" href="#winter-store-directory">Browse stores <span aria-hidden="true">→</span></a></WinterHero>
    <section className="winter-metrics winter-store-metrics" aria-label="Store coverage"><SummaryCard icon={Store} label="Tracked stores" value={stores.length} note="In the local directory"/><SummaryCard icon={Tag} label="Stores with current prices" value={known.length===stores.length?withPrices.length:'—'} note="Approved price coverage"/><SummaryCard icon={PackageCheck} label="Store types" value={types.length} note="Explore by retailer type"/><SummaryCard icon={MapPin} label="Coverage area" value="Janesville, WI" note="Local shopping"/></section>
    <section className="winter-store-toolbar" id="winter-store-directory"><div className="winter-store-filters" role="group" aria-label="Filter stores">{[['','All stores'],...types.map(type=>[type,titleCase(type)])].map(([value,label])=><button type="button" key={value} aria-pressed={kind===value} onClick={()=>setKind(value)}>{label} <span>{value?stores.filter(store=>(store.store_type||'grocery')===value).length:stores.length}</span></button>)}</div><label className="winter-store-search"><Search size={17}/><input aria-label="Search stores" placeholder="Search stores or addresses" value={query} onChange={event=>setQuery(event.target.value)}/></label></section>
    <p className="winter-directory-count" role="status">{visible.length} store{visible.length===1?'':'s'} shown</p>
    <div className="winter-store-grid">{visible.map(store=><StoreCard key={store.id} store={store} onOpen={openStore}/>)}</div>
    {!visible.length?<EmptyState title="No stores match" body="Try another name, address or store type." icon={Store}/>:null}
  </div>
}

function SearchScreen({
  searchTerm,
  setSearchTerm,
  activeFilter,
  setActiveFilter,
  activeCategory,
  setActiveCategory,
  catalogFilters,
  setCatalogFilters,
  shopperFilters,
  setShopperFilters,
  priceMode,
  setPriceMode,
  activeStoreId,
  setActiveStoreId,
  sortMode,
  setSortMode,
  stores,
  searchData,
  loading,
  error,
  openProduct,
  addToCart,
  reload,
}) {
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [listView, setListView] = useState(false)
  const meatDepartment = activeCategory === 'meat'
  const hasDepartmentFilters = Boolean(activeCategory && activeCategory !== 'other')
  const catalogLevels = meatDepartment ? [['animal', 'Animal'], ['type', 'Product type'], ['cut', 'Exact cut']] : [['type', 'Category'], ['cut', 'Product type']]
  const catalogMatches = (item, levels = catalogLevels) => !hasDepartmentFilters || (matchesBrowseDepartment(item.category, activeCategory) && levels.every(([field]) => (
    !catalogFilters[field] || item.catalog_facets?.[field] === catalogFilters[field]
  )))
  const approvedReports = (searchData.reports || []).filter(hasNumericApprovedReportPrice)
  const foodCategorySet = new Set(['meat', 'dairy', 'produce', 'pantry', 'frozen', 'drinks', 'snacks', 'bakery', 'prepared food'])
  const filterFood = (item) => Boolean(item && typeof item === 'object') && (activeFilter !== 'food' || foodCategorySet.has(item.category))
  const filterPrice = (item) => {
    if (priceMode !== 'under10') return true
    const value = numericPrice(item?.best_price ?? item?.price)
    return value !== null && value > 0 && value < 10
  }
  const availableReports = (activeFilter === 'deals' ? approvedReports.filter(isDealReport) : approvedReports).filter(filterFood).filter(filterPrice)
  const availableProducts = (searchData.products || []).filter(filterFood).filter(filterPrice)
  const products = availableProducts.filter((product) => catalogMatches(product))
  const matchingReports = availableReports.filter((report) => catalogMatches(report))
  const reportsById = new Map([...(searchData.best_reports || []), ...matchingReports].filter(hasNumericApprovedReportPrice).map(report => [String(report.id), report]))
  const cardReports = new Map(products.map(product => [product.id, reportsById.get(String(product.best_report_id)) || null]))
  const displayedReportIds = new Set([...cardReports.values()].filter(Boolean).map(report => String(report.id)))
  const reports = activeFilter === 'deals' ? matchingReports : matchingReports.filter(report => !displayedReportIds.has(String(report.id)))
  const productSectionTitle = sortMode === 'lowest_price' ? 'Products · lowest listed price first' : sortMode === 'newest_report' ? 'Recently reported products' : 'Products · store coverage first'

  return (
    <div className="gr-wide gr-browse">
      <section className="gr-hero winter-browse-hero"><div className="gr-hero-copy"><span className="gr-eyebrow"><MapPin size={16}/> Janesville, Wisconsin</span><h1 data-route-heading tabIndex="-1">{activeCategory ? categories.find(c=>c.value===activeCategory)?.label : 'Find the best grocery prices near you.'}</h1><p>Compare real local prices, discover savings and shop smarter.</p><SearchBox value={searchTerm} onChange={setSearchTerm} compact /></div><div className="gr-hero-art" aria-hidden="true"><CrystalSnow className="winter-browse-crystal"/><img src="/winter/produce.webp" alt=""/><img src="/winter/bakery.webp" alt=""/><img src="/winter/pantry.webp" alt=""/></div></section>
      <div className="gr-category-rail" role="group" aria-label="Grocery departments"><button type="button" aria-pressed={!activeCategory} onClick={()=>setActiveCategory('')}><ShoppingCart size={26}/><span>All products</span></button>{categories.map(category=><button key={category.value} type="button" aria-pressed={activeCategory===category.value} onClick={()=>setActiveCategory(activeCategory===category.value?'':category.value)}>{departmentArt[category.value]?<img src={'/winter/'+departmentArt[category.value]} loading="lazy" alt=""/>:<PackageCheck size={26}/>}<span>{category.label}</span></button>)}</div>
      <div className="gr-browse-layout">
      <aside className="gr-filter-panel">
      <button type="button" className="gr-mobile-filter btn-secondary" aria-expanded={filtersOpen} aria-controls="product-browse-filters" onClick={()=>setFiltersOpen(open=>!open)}><SlidersHorizontal size={18}/>{filtersOpen?'Hide filters':'Show filters'}</button>
      <div className="gr-filter-heading"><SlidersHorizontal size={20}/><h2>Filters</h2></div>
      <div id="product-browse-filters" className={filtersOpen ? "gr-filter-content is-open" : "gr-filter-content"}>
      <div className="scrollbar-none -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="group" aria-label="Search result filters">
        {filters.map((filter) => (
          <button
            key={filter}
            type="button"
            onClick={() => {
              setActiveFilter(filter)
              setSortMode(filter === 'verified' ? 'highest_confidence' : filter === 'deals' ? 'newest_report' : 'lowest_price')
              setActiveCategory(filter === 'household' ? 'household' : '')
            }}
            aria-pressed={activeFilter === filter}
            className={`filter-chip shrink-0 rounded-full px-4 py-2.5 text-sm font-black capitalize shadow-sm ring-1 ${
              activeFilter === filter
                ? 'bg-emerald-700 text-white ring-emerald-700'
                : 'bg-white text-slate-800 ring-emerald-100'
            }`}
          >
            {filter}
          </button>
        ))}
      </div>
      </div>
      {hasDepartmentFilters ? <div className="mt-3 space-y-2 rounded-xl border border-emerald-100 bg-white/80 p-3">
        {catalogLevels.map(([field, label], index) => {
          const options = [...new Set((searchData.catalog_facets || [])
            .filter((facets) => catalogLevels.slice(0, index).every(([key]) => !catalogFilters[key] || facets[key] === catalogFilters[key]))
            .map((facets) => facets[field]).filter(Boolean))].sort()
          if (index > 0 && !catalogFilters[catalogLevels[index - 1][0]]) return null
          if (!options.length && !catalogFilters[field]) return null
          return <div key={field} className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
            <span className="w-full text-sm font-bold text-slate-700 sm:w-28">{label}</span>
            {['', ...new Set([...options, ...[catalogFilters[field]].filter(Boolean)])].map((option) => (
              <button key={option} type="button" aria-pressed={catalogFilters[field] === option}
                onClick={() => setCatalogFilters((previous) => Object.fromEntries(catalogLevels.map(([key], level) => [
                  key, level < index ? previous[key] : level === index ? option : ''
                ])))}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${catalogFilters[field] === option ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>
                {option || (field === 'cut' && meatDepartment ? 'All cuts' : 'All')}
              </button>
            ))}
          </div>
        })}
      </div> : null}
      <div className={filtersOpen ? 'gr-filter-content is-open' : 'gr-filter-content'}>
      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        <label className="filter-select-label">Category<select value={activeCategory} onChange={(event) => setActiveCategory(event.target.value)} className="filter-select"><option value="">All categories</option>{categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label>
        <label className="filter-select-label">Store<select value={activeStoreId} onChange={(event) => setActiveStoreId(event.target.value)} className="filter-select"><option value="">All stores</option>{stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></label>
        <label className="filter-select-label">Price<select value={priceMode} onChange={(event) => setPriceMode(event.target.value)} className="filter-select"><option value="">Any price</option><option value="under10">Listed price under $10</option></select></label>
        <label className="filter-select-label">Sort<select value={sortMode} onChange={(event) => setSortMode(event.target.value)} className="filter-select"><option value="lowest_price">Lowest listed price</option>{shopperFilters.unit ? <option value="cheapest_unit_price">Lowest price per {shopperFilters.unit}</option> : null}<option value="newest_report">Recently reported</option><option value="highest_confidence">Store coverage / source confidence</option></select></label>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {[['brand','Brand','brands'],['size','Package size','sizes'],['claim','Product name / label claim','claims'],['verified_claim','Staff-checked label claim','verified_claims'],['allergen','Label declares allergen','allergens']].map(([key,label,list]) => <label key={key} className="filter-select-label">{label}<select className="filter-select" value={shopperFilters[key]} onChange={event=>setShopperFilters(old=>({...old,[key]:event.target.value}))}><option value="">Any</option>{[...new Set([...(searchData.catalog_filter_options?.[list]||[]),shopperFilters[key]].filter(Boolean))].map(value=><option key={value}>{value}</option>)}</select></label>)}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        <label className="filter-select-label">Comparable unit<select className="filter-select" value={shopperFilters.unit} onChange={event=>{setShopperFilters(old=>({...old,unit:event.target.value,max_unit_price:''}));setSortMode(event.target.value?'cheapest_unit_price':'lowest_price')}}><option value="">Any unit</option><option value="oz">Per ounce (weight)</option><option value="lb">Per pound</option></select></label>
        {shopperFilters.unit ? <label className="filter-select-label">Maximum $ / {shopperFilters.unit}<input className="filter-select" type="number" min="0.01" step="0.01" value={shopperFilters.max_unit_price} onChange={event=>setShopperFilters(old=>({...old,max_unit_price:event.target.value}))} placeholder="Any amount"/></label>:null}
        <label className="filter-select-label">Price freshness<select className="filter-select" value={shopperFilters.freshness} onChange={event=>setShopperFilters(old=>({...old,freshness:event.target.value}))}><option value="">All eligible prices</option><option value="current">Current</option><option value="aging">Aging — still eligible</option></select></label>
      </div>
      <p className="mt-2 text-xs text-slate-600">Name-based claims are not verified. Staff-checked claims and declared allergens require exact-package label evidence. Unknown allergens are not treated as absent; always check the package. Unit-price filters compare compatible weight units only.</p>
      <button type="button" className="mt-2 text-sm font-bold text-emerald-800 underline" onClick={()=>{setShopperFilters({brand:'',size:'',claim:'',verified_claim:'',allergen:'',unit:'',max_unit_price:'',freshness:''});setCatalogFilters({animal:'',type:'',cut:''});setActiveStoreId('');setPriceMode('');setSortMode('lowest_price')}}>Clear filters</button>
      </div>
      </aside>
      <div className="gr-results">
      <div className="gr-result-toolbar"><div><h2>{activeCategory ? categories.find(c=>c.value===activeCategory)?.label : "All products"}</h2><p>Real, source-backed grocery prices</p></div><div className="gr-view-toggle"><button type="button" aria-pressed={!listView} onClick={()=>setListView(false)}>Grid</button><button type="button" aria-pressed={listView} onClick={()=>setListView(true)}>List</button></div></div>
      <div className="mt-5">
        {loading ? <LoadingCard label="Searching approved Grocery Radar prices..." /> : null}
        {error ? <ApiError message={error} onRetry={reload} /> : null}
      </div>

      {!loading && !error && !reports.length && !products.length ? (
        <div className="mt-5">
          <EmptyState title="No approved matches yet" body="Try another product or category." icon={Search} />
        </div>
      ) : null}

      {!loading && !error && (reports.length || products.length) ? (
        <p className="mt-5 text-sm font-semibold text-slate-600" role="status" aria-live="polite">
          Showing {products.length} product match{products.length === 1 ? '' : 'es'} and {reports.length} additional verified price{reports.length === 1 ? '' : 's'}{searchTerm ? ` for “${searchTerm}”` : ''}.
        </p>
      ) : null}

      {products.length ? (
        <section className="mt-5">
          <SectionHeader title={productSectionTitle} />
          <div className={listView?"gr-product-grid is-list":"gr-product-grid"}>
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                bestReport={cardReports.get(product.id)}
                onOpen={openProduct}
                onAddToCart={addToCart}
              />
            ))}
          </div>
        </section>
      ) : null}

      {reports.length ? (
        <section className="mt-7">
          <SectionHeader title={activeFilter === 'deals' ? 'Approved deals' : 'Additional verified prices'} />
          <div className={listView?"gr-product-grid is-list":"gr-product-grid"}>
            {reports.map((report) => (
              <ReportCard key={report.id} report={report} onOpenProduct={openProduct} onAddToCart={addToCart} />
            ))}
          </div>
        </section>
      ) : null}
      </div></div>
    </div>
  )
}

function ProductDetailScreen({ detail, loading, error, openScreen, onBack, addToCart, reload, me }) {
  const product = detail?.product
  const reports = (detail?.reports || []).filter(hasNumericApprovedReportPrice)
  const cheapest = [...reports].sort((a, b) => reportSortPrice(a) - reportSortPrice(b))[0]
  const storeGroups = (detail?.store_groups || [])
    .map((group) => ({ ...group, reports: (group.reports || []).filter(hasNumericApprovedReportPrice) }))
    .filter((group) => group.reports.length)
    .sort((a, b) => {
      const aBest = [...a.reports].sort((left, right) => reportSortPrice(left) - reportSortPrice(right))[0]
      const bBest = [...b.reports].sort((left, right) => reportSortPrice(left) - reportSortPrice(right))[0]
      return reportSortPrice(aBest) - reportSortPrice(bBest)
    })
  const priceHistory = detail?.price_history || { sufficient_history: false, observations: [] }
  const brand = productBrand(product, cheapest)
  const identity=product?.intelligence
  const nutritionRows = product ? [
    ['Brand', brand],
    ['UPC / barcode', product.upc || product.barcode],
    ['Package', identity?.size],
    ['Category', [identity?.category,identity?.product_type].filter(Boolean).join(' → ')],
    ['Storage', identity?.storage ? identity.storage.value + (identity.storage.source === 'department_inference' ? ' (suggested)' : identity.storage.source === 'staff_verified_label' ? ' (label checked)' : ' (catalog record)') : ''],
    ['Label claims', identity?.claims?.map(c=>c.label+(c.source==='staff_verified_label'?' (label checked)':' (name-based)')).join(', ')],
    ['Label ingredients', identity?.evidence?.ingredients],
    ['Label contains', identity?.evidence?.contains?.join(', ')],
    ['Label may contain', identity?.evidence?.may_contain?.join(', ')],
    ['Ingredients', product.ingredients],
    ['Allergens', product.allergen_note],
    ['Nutrition', product.nutrition_summary || product.nutrition_label],
  ].filter(([, value]) => Boolean(value)) : []

  return (
    <div className="gr-wide gr-product-detail">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 font-bold text-slate-700 shadow-sm ring-1 ring-slate-100"
      >
        <ChevronLeft className="h-5 w-5" />
        Products / {titleCase(product?.category || "")} / Details
      </button>

      {loading ? <LoadingCard label="Loading product details..." /> : null}
      {error ? <ApiError message={error} onRetry={reload} /> : null}
      {!loading && !product ? <EmptyState title="Product not found" body="We could not find this product yet." /> : null}

      {product ? (
        <>
          <section className="gr-detail-hero">
            <div className="gr-detail-identity">
              <ProductImage item={product} label={product.display_name} size="tile" className="gr-detail-image" />
              <div className="min-w-0 flex-1 gr-detail-title">
                <p className="text-sm font-black uppercase text-emerald-700">{titleCase(product.category)}</p>
                <h1 className="mt-2 text-3xl font-black text-slate-950">{displayText(product.display_name)}</h1>
                {brand ? <p className="mt-1 text-base font-black text-emerald-700">{displayText(brand)}</p> : null}
                <p className="mt-1 text-lg font-semibold text-slate-500">
                  {product.default_size_text || 'Size varies by report'}
                </p>
                <div className="gr-identity-tags">{[identity?.category,identity?.product_type,identity?.barcode?'UPC '+identity.barcode:''].filter(Boolean).map(value=><span key={value}>{value}</span>)}</div>
                {product.description || product.product_description ? <p className="mt-4 text-slate-600">{displayText(product.description||product.product_description)}</p>:null}
                <div className="mt-4 flex flex-wrap gap-2"><button className="btn-primary" type="button" onClick={()=>addToCart(product)}><ShoppingCart size={18}/> Add to My List</button>{cheapest?.source_url?<a className="btn-secondary" href={cheapest.source_url} target="_blank" rel="noopener noreferrer">View source <ExternalLink size={16}/></a>:null}</div>
              </div>
            </div>

            {cheapest ? (
              <div className="gr-best-price rounded-2xl bg-emerald-700 p-5 text-white">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-emerald-100">Lowest eligible price shown</p>
                    <p className="mt-1 text-5xl font-black">{cheapest.primary_price_label || cheapest.price_label || money(cheapest.price)}</p>
                    <p className="mt-2 text-lg font-bold">{cheapest.store_name}</p>
                    <p className="mt-1 font-bold text-emerald-100">{cheapest.freshness_label || 'Recently verified'}</p>
                    {cheapest.estimated_item_price_label ? <p className="mt-2 text-sm font-bold text-emerald-100">{cheapest.estimated_item_price_label}</p> : null}
                    {cheapest.approximate_item_weight_label ? <p className="text-sm font-bold text-emerald-100">{cheapest.approximate_item_weight_label}</p> : null}
                    <PromotionDetails report={cheapest} dark />
                    <StoreProductLocation report={cheapest} dark />
                  </div>
                  <StoreLogo store={{ name: cheapest.store_name }} size="lg" />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <StatusPill report={cheapest} />
                </div>
                <SourceTrust report={cheapest} />
                <PriceIssueReporter reportId={cheapest.id} />
              </div>
            ) : (
              <div className="mt-5 rounded-2xl bg-amber-50 p-5 text-amber-900">
                <p className="font-black">No approved price yet</p>
                <p className="mt-1 font-semibold">Check back for a verified price.</p>
              </div>
            )}

          </section>
          <div className="gr-detail-dashboard">


          <section className="gr-detail-panel gr-compare-panel">
            <SectionHeader title="Price comparison" />
            <p className="mb-4 font-bold text-slate-500">{detail?.store_comparison?.comparable_store_count || 0} stores compared. Missing prices are not treated as more expensive.</p>
            {detail?.store_comparison?.stores?.length ? <div className="space-y-3">{detail.store_comparison.stores.map((row) => <article key={row.store_id} className="rounded-2xl bg-slate-50 p-4"><div className="flex items-center justify-between gap-4"><div className="flex min-w-0 items-center gap-3"><StoreLogo store={{ name: row.store_name }} /><div><h3 className="font-black">{row.store_name}</h3><p className="text-sm font-bold text-slate-500">{row.freshness_label || timeAgo(row.observed_at)}</p><StoreProductLocation report={row} /></div></div><div className="text-right"><p className="text-2xl font-black">{row.price_label || money(row.price)}</p><p className={`text-sm font-black ${row.is_cheapest ? 'text-emerald-700' : 'text-slate-500'}`}>{row.is_cheapest ? 'CHEAPEST VERIFIED' : `+${money(row.difference_from_cheapest)}`}</p></div></div><PromotionDetails report={row} /><SourceTrust report={row} /></article>)}</div> : <EmptyState title="No comparison yet" body="Current comparable prices from active Janesville stores will appear here." icon={Store} />}
            {detail?.store_comparison?.unavailable_stores?.length ? <details className="mt-4 rounded-xl bg-slate-50 p-3"><summary className="cursor-pointer font-black">Stores with no current verified price ({detail.store_comparison.unavailable_stores.length})</summary><ul className="mt-2 space-y-1">{detail.store_comparison.unavailable_stores.map((store) => <li key={store.id} className="font-bold text-slate-600">{store.name} — {store.status}</li>)}</ul></details> : null}
          </section>
<section className="gr-detail-panel gr-history-panel"><PriceHistoryChart key={product.id} history={priceHistory}/></section>
            <div className="gr-detail-panel gr-details-panel">
              <p className="gr-detail-panel-title">Product details</p>
              {nutritionRows.length ? (
                <div className="gr-spec-list">
                  {nutritionRows.map(([label, value]) => (
                    <div key={label} className="gr-spec-row">
                      <p className="text-xs font-black uppercase text-slate-400">{label}</p>
                      <p className="mt-1 font-bold text-slate-700">{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm font-bold text-slate-500">
                  More details like nutrition, ingredients, allergens, and barcodes can be added later.
                </p>
              )}
              {identity?.evidence ? <div className="mt-3 rounded-xl bg-white p-3 text-sm font-semibold text-slate-700"><p>Label evidence reviewed {shortDate(identity.evidence.verified_at)}.</p><a className="font-black text-emerald-800 underline" href={identity.evidence.source_url} target="_blank" rel="noopener noreferrer">View label evidence</a><p className="mt-2">Only observed label statements are shown. Missing allergens are not treated as absent. Always check the exact package.</p></div> : <p className="mt-3 text-sm text-slate-600">No staff-checked label evidence yet.</p>}
              {product.ingredient_info_url ? (
                <a href={product.ingredient_info_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-2 rounded-full bg-white px-3 py-2 text-sm font-black text-emerald-800 ring-1 ring-emerald-100">
                  Ingredient info
                  <ExternalLink className="h-4 w-4" />
                </a>
              ) : null}
            </div>

</div>


          <section className="mt-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
            <SectionHeader title="Cheaper similar options" />
            <p className="mb-4 font-bold text-slate-500">Substitutes are different products, not identical matches. Grocery Radar only shows human-confirmed relationships.</p>
            {detail?.substitutes?.length ? <div className="grid gap-3 sm:grid-cols-2">{detail.substitutes.map((item) => <article key={item.id} className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100"><span className="rounded-full bg-white px-2.5 py-1 text-xs font-black uppercase text-emerald-800">{item.substitution_type === 'alternative' ? 'Alternative' : 'Very similar'}</span><h3 className="mt-3 text-xl font-black">{item.product_name}</h3><p className="font-bold text-slate-500">{item.size_text || 'Package size shown on product'}</p>{item.cheapest ? <><p className="mt-3 text-3xl font-black text-emerald-800">{item.cheapest.price_label || money(item.cheapest.price)}</p><p className="font-bold">{item.cheapest.store_name}</p></> : null}{item.potential_savings ? <p className="mt-2 font-black">Potential savings: {money(item.potential_savings)}</p> : null}<p className="mt-2 text-sm font-bold text-slate-600">Why suggested: {(item.reasons || []).join(' · ') || 'Same confirmed product family and comparable use.'}</p><button type="button" onClick={() => openScreen('product', { productId: item.product_id })} className="mt-4 min-h-11 w-full rounded-xl bg-white font-black ring-1 ring-emerald-200">View alternative</button></article>)}</div> : <EmptyState title="No confirmed substitutes yet" body="Grocery Radar will not guess substitute relationships from text alone." icon={PackageCheck} />}
          </section>



          <QualitySection product={product} storeGroups={storeGroups} quality={detail?.quality} me={me} reload={reload} />
        </>
      ) : null}
    </div>
  )
}

function guestQualityBrowserId() {
  const key = 'gr-guest-quality-browser'
  try {
    let value = localStorage.getItem(key)
    if (!value) { value = crypto.randomUUID(); localStorage.setItem(key, value) }
    return value
  } catch { return crypto.randomUUID() }
}
function readGuestQualityKeys() {
  try { return JSON.parse(localStorage.getItem('gr-guest-quality-keys') || '{}') || {} } catch { return {} }
}
function QualitySection({ product, storeGroups, quality = {}, me, reload }) {
  const [open, setOpen] = useState(false)
  const [storeId, setStoreId] = useState(storeGroups[0]?.store_id || '')
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [tags, setTags] = useState([])
  const [message, setMessage] = useState('')
  const [reportingId, setReportingId] = useState(null)
  const [reportReason, setReportReason] = useState('spam')
  const [browserId] = useState(guestQualityBrowserId)
  const [guestKeys, setGuestKeys] = useState(readGuestQualityKeys)
  const [confirmPurchase, setConfirmPurchase] = useState(false)
  const [website, setWebsite] = useState('')
  const [sendingReview, setSendingReview] = useState(false)
  const rememberGuestKeys = (keys) => { setGuestKeys(keys); try { localStorage.setItem('gr-guest-quality-keys', JSON.stringify(keys)) } catch {} }
  useEffect(() => { setStoreId(storeGroups[0]?.store_id || ''); setOpen(false); setMessage(''); setConfirmPurchase(false); setRating(0); setTags([]); setComment('') }, [product.id])
  const availableTags = product.category === 'produce'
    ? ['fresh', 'good quality', 'overripe', 'underripe', 'bruised / damaged', 'mold/spoilage observed', 'near expiration', 'great shelf life']
    : product.category === 'prepared food'
      ? ['fresh', 'hot when purchased', 'cold when purchased', 'good quality', 'dry', 'overcooked', 'undercooked concern', 'stale']
      : ['good condition', 'packaging damaged', 'seal issue', 'near expiration', 'good quality']
  const selectedGroup = storeGroups.find((group) => Number(group.store_id) === Number(storeId))
  const linkedReport = selectedGroup?.reports?.[0]
  const submit = async (event) => {
    event.preventDefault()
    if (sendingReview) return
    setSendingReview(true)
    try {
      const data = await postJson(me?.loggedIn ? '/api/quality-reviews' : '/api/guest-quality-reviews', { product_id: product.id, store_id: Number(storeId), price_report_id: linkedReport?.id, rating, tags, comment, browser_id: browserId, confirm_purchase: confirmPurchase, website })
      if (data.removal_token) rememberGuestKeys({ ...guestKeys, [data.id]: { token: data.removal_token, productId: product.id } })
      setMessage(data.message || 'Thanks for your quality observation.')
      setOpen(false); setRating(0); setComment(''); setTags([]); setConfirmPurchase(false)
      reload()
    } catch (submitError) { setMessage(submitError.message) } finally { setSendingReview(false) }
  }
  const markHelpful = async (reviewId) => {
    try { await postJson(`/api/quality-reviews/${reviewId}/helpful`, {}); setMessage('Marked helpful.'); reload() }
    catch (actionError) { setMessage(actionError.message) }
  }
  const reportReview = async (reviewId) => {
    try { await postJson(`/api/guest-quality-reviews/${reviewId}/report`, { reason: reportReason, browser_id: browserId }); setMessage('Review reported for moderation.'); setReportingId(null) }
    catch (actionError) { setMessage(actionError.message) }
  }
  const removeOwnReview = async (reviewId) => {
    if (!window.confirm('Remove your quality review?')) return
    try {
      if (reviewId < 0) {
        await postJson(`/api/guest-quality-reviews/${reviewId}/remove`, { removal_token: guestKeys[reviewId]?.token })
        const keys = { ...guestKeys }; delete keys[reviewId]; rememberGuestKeys(keys)
      } else await apiFetch(`/api/quality-reviews/${reviewId}`, { method: 'DELETE' })
      setMessage('Review removed.'); reload()
    }
    catch (actionError) { setMessage(actionError.message) }
  }
  return (
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100" aria-labelledby="quality-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="quality-heading" className="text-xl font-black text-slate-950">Quality at these stores</h2><p className="mt-1 font-semibold text-slate-500">Recent conditions are separate from price accuracy.</p></div>
        <button type="button" disabled={!storeGroups.length} onClick={() => { setOpen((value) => !value); setMessage('') }} className="rounded-full bg-emerald-700 px-5 py-3 font-black text-white">Rate your purchase</button>
      </div>
      <div className="mt-4 flex flex-wrap gap-3" aria-label="Quality rating summary">
        <span className="rounded-full bg-amber-50 px-3 py-2 font-black text-amber-900">Recent: {quality.recent_rating ? `${quality.recent_rating} / 5` : 'No ratings yet'} ({quality.recent_count || 0})</span>
        <span className="rounded-full bg-slate-100 px-3 py-2 font-black text-slate-700">All time: {quality.all_time_rating ? `${quality.all_time_rating} / 5` : 'No ratings yet'} ({quality.all_time_count || 0})</span>
      </div>
      {message ? <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 font-bold text-emerald-900">{message}</p> : null}
      {open ? <form onSubmit={submit} className="mt-4 space-y-4 rounded-2xl bg-slate-50 p-4">
        {!me?.loggedIn ? <p className="text-sm font-semibold text-slate-600">No account required. Guest reviews appear as Community Shopper after moderation. Please do not include names, contact details or receipt numbers.</p> : null}
        {!me?.loggedIn ? <div hidden aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={event => setWebsite(event.target.value)} /></label></div> : null}
        <label className="block font-black">Store<select className="field mt-1" value={storeId} onChange={(event) => setStoreId(event.target.value)} required><option value="">Choose store</option>{storeGroups.map((group) => <option key={group.store_id} value={group.store_id}>{group.store_name}</option>)}</select></label>
        <fieldset><legend className="font-black">Quality</legend><div className="mt-2 flex flex-wrap gap-2">{[1,2,3,4,5].map((value) => <label key={value} className={`min-h-12 cursor-pointer rounded-xl px-3 py-3 font-black ring-2 ${rating === value ? 'bg-amber-100 ring-amber-500' : 'bg-white ring-slate-200'}`}><input className="sr-only" type="radio" name="quality-rating" value={value} checked={rating === value} onChange={() => setRating(value)} required />{value} <Star className="inline h-4 w-4" aria-hidden="true" /><span className="sr-only"> out of 5</span></label>)}</div></fieldset>
        <fieldset><legend className="font-black">Optional observations</legend><div className="mt-2 flex flex-wrap gap-2">{availableTags.map((tag) => <label key={tag} className="rounded-xl bg-white px-3 py-2 font-bold ring-1 ring-slate-200"><input type="checkbox" className="mr-2" checked={tags.includes(tag)} onChange={() => setTags((current) => current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag])} />{titleCase(tag)}</label>)}</div></fieldset>
        <label className="block font-black">Short comment (optional)<textarea className="field mt-1" rows="3" maxLength="400" value={comment} onChange={(event) => setComment(event.target.value)} /></label>
        {!me?.loggedIn ? <label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" required checked={confirmPurchase} onChange={event => setConfirmPurchase(event.target.checked)} />I purchased this product at the selected store. I understand the review is not receipt-verified.</label> : null}
        <button type="submit" disabled={sendingReview || !rating || !storeId || (!me?.loggedIn && !confirmPurchase)} className="min-h-12 rounded-xl bg-emerald-700 px-5 font-black text-white disabled:opacity-50">{sendingReview ? 'Submitting…' : 'Submit review'}</button>
      </form> : null}
      {Object.entries(guestKeys).filter(([id, key]) => Number(key.productId) === Number(product.id) && !(quality.reviews || []).some(review => String(review.id) === id)).map(([id]) => <div key={id} className="mt-3 flex flex-wrap items-center gap-2 text-sm"><span>Your guest review is not currently public.</span><button type="button" className="rounded-xl bg-slate-100 p-2 font-bold" onClick={() => removeOwnReview(Number(id))}>Remove my submission</button></div>)}
      <div className="mt-5 space-y-3">{(quality.reviews || []).map((review) => <article key={review.id} className="rounded-2xl bg-slate-50 p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{review.username}</strong><span className="font-black" aria-label={review.rating_label}>{'★'.repeat(review.rating)}{'☆'.repeat(5-review.rating)} · {review.rating_label}</span></div><p className="mt-1 text-sm font-bold text-slate-500">{review.store_name} · {shortDate(review.review_date)} {review.verified_purchase ? '· ✓ Verified purchase' : review.guest ? '· Guest observation (not receipt verified)' : ''}</p>{review.comment ? <p className="mt-2 font-semibold text-slate-700">“{review.comment}”</p> : null}{review.tags?.length ? <p className="mt-2 text-sm font-bold text-slate-500">{review.tags.map(titleCase).join(' · ')}</p> : null}<div className="mt-3 flex flex-wrap items-center gap-2">{me?.loggedIn && !review.is_owner && !review.guest ? <><button type="button" onClick={() => markHelpful(review.id)} className="min-h-11 rounded-xl bg-white px-3 font-bold ring-1 ring-slate-200">Helpful ({review.helpful_count || 0})</button></> : null}{!review.is_owner && !guestKeys[review.id] ? <button type="button" onClick={() => setReportingId(reportingId === review.id ? null : review.id)} className="min-h-11 rounded-xl bg-white px-3 font-bold ring-1 ring-slate-200">Report review</button> : null}{review.is_owner || guestKeys[review.id] ? <button type="button" onClick={() => removeOwnReview(review.id)} className="min-h-11 rounded-xl bg-white px-3 font-bold text-rose-700 ring-1 ring-rose-200">Remove my review</button> : null}</div>{reportingId === review.id ? <div className="mt-3 flex flex-wrap items-end gap-2"><label className="font-bold">Reason<select className="field mt-1" value={reportReason} onChange={(event) => setReportReason(event.target.value)}><option value="spam">Spam</option><option value="harassment">Harassment</option><option value="offensive">Offensive</option><option value="not about this product">Not about this product</option><option value="misleading">Misleading</option><option value="safety concern">Safety concern</option><option value="other">Other</option></select></label><button type="button" onClick={() => reportReview(review.id)} className="min-h-12 rounded-xl bg-slate-800 px-4 font-black text-white">Send report</button></div> : null}</article>)}</div>
      <p className="mt-4 text-sm font-semibold text-slate-500">Quality comments are community observations and may vary by purchase.</p>
    </section>
  )
}

function ActionButton({ label, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50 p-3 text-center font-black text-slate-800 ring-1 ring-slate-100"
    >
      <Icon className="h-6 w-6 text-emerald-700" />
      {label}
    </button>
  )
}

function DealsScreen({ arena, loading, error, openProduct, reload, onControlsChange, controls, section, onSectionChange }) {
  const leaderboard = arena?.leaderboard || {}
  const drops = arena?.price_drops || []
  const rankedStores=(leaderboard.rankings||[]).filter(row=>Number(row.lowest_count)>0).slice(0,5)
  const highestCount=Math.max(1,...rankedStores.map(row=>Number(row.lowest_count)))
  const routeTitle = { home: 'Savings across every store', drops: 'Price Drops', showdown: 'Janesville Store Showdown', categories: "Who's cheaper by category?" }[section] || 'Savings across every store'
  return <div className="gr-wide gr-savings">
    <WinterHero eyebrow="Janesville price arena" title={section==='home'?<>Savings across <em>every store</em></>:routeTitle} subtitle="Explore current, comparable, verified prices from local stores." kind="savings">{section==='home'?<button type="button" className="winter-cta" onClick={()=>onSectionChange('drops')}>Explore price drops →</button>:<button type="button" className="winter-cta" onClick={()=>onSectionChange('home')}>← Savings home</button>}</WinterHero>
    <div className="gr-savings-stats winter-metrics">{[["Comparable groceries",arena?.leaderboard?.comparable_product_count,Tag],["Verified price drops",arena?.eligible_stores?arena?.price_drops?.length:undefined,CircleDollarSign],["Eligible stores",arena?.eligible_stores?.length,Store]].map(([label,value,Icon])=><div key={label}><Icon className="winter-stat-icon"/><div><span>{label}</span><strong>{loading?"…":error?"—":value??"—"}</strong></div><CrystalSnow className="winter-stat-crystal"/></div>)}</div>{section==='home'&&error?<ApiError message={error} onRetry={reload}/>:null}
    {section === 'home' ? <><section className="seasonal-savings-intro mb-5 flex items-center gap-4 rounded-3xl p-5 sm:p-6"><span className="season-icon flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"><Snowflake className="h-6 w-6" aria-hidden="true" /></span><div><p className="text-xs font-extrabold uppercase tracking-[0.12em] text-amber-900">Plan smarter. Spend less.</p><h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-950">Fresh savings for the season</h2><p className="mt-1 font-medium text-slate-600">Explore only current, verified Grocery Radar price comparisons.</p></div></section><section className="grid gap-4 sm:grid-cols-3" aria-label="Savings destinations">{[['drops','Price Drops','See verified prices that decreased around Janesville.'],['showdown','Store Showdown','Compare which stores had the lowest verified prices.'],['categories','By Category','Compare current store leaders across grocery categories.']].map(([id,title,body]) => <a key={id} href={publicPathFor('deals', { savingsSection: id })} onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onSectionChange(id) }} className={"seasonal-destination winter-feature winter-feature-"+id+" min-h-40 rounded-2xl p-5 text-left shadow-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-300"}><div className="winter-feature-icon">{id==='drops'?<Tag/>:id==='showdown'?<Store/>:<PackageCheck/>}</div><CrystalSnow className="winter-feature-crystal"/><p className="text-2xl font-extrabold">{title}</p><p className="mt-2 font-medium text-slate-600">{body}</p><span className="mt-4 block font-extrabold text-emerald-700">{id==='drops'?'View price drops':id==='showdown'?'Compare stores':'Browse categories'} →</span></a>)}</section>{!loading&&!error&&!drops.length?<section className="winter-data-note"><Snowflake size={20}/><div><strong>No verified price drops to show yet</strong><p>New savings will appear as comparable price evidence becomes available.</p></div></section>:null}</> : null}
    {section === 'home' && !loading && !error && drops.length ? <section className="mt-6"><SectionHeader title="Recent verified price drops" action="See all drops" onAction={()=>onSectionChange('drops')}/><div className="gr-product-grid">{drops.slice(0,8).map(drop=><article className="surface-card p-4" key={drop.type+'-'+drop.report.id}><ProductImage item={drop.report} label={drop.report.product_name} size="tile" className="gr-market-image"/><h3 className="mt-3 font-extrabold">{drop.report.product_name}</h3><p className="text-sm text-slate-600">{drop.report.store_name}</p><div className="mt-3 flex flex-wrap items-center gap-2"><strong className="text-xl text-emerald-800">{money(drop.current_price)}</strong><span className="text-sm text-slate-500 line-through">{money(drop.previous_price)}</span><span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">Save {money(drop.dollar_drop)}</span></div><p className="mt-1 text-xs font-semibold text-slate-600">{drop.price_basis_label}</p><PromotionDetails report={drop.report}/><button type="button" className="btn-secondary mt-3 w-full" onClick={()=>openProduct(drop.report.product_id)}>Compare stores</button></article>)}</div></section>:null}
    {section==='home'&&!loading&&!error&&rankedStores.length>0?<section className="surface-card winter-ranking-preview"><SectionHeader title="Verified price comparison snapshot" action="View store showdown" onAction={()=>onSectionChange('showdown')}/><p className="winter-ranking-caption">Products on which each store has the lowest current comparable price. Coverage varies; this is not a complete-basket ranking.</p>{rankedStores.map(row=><button type="button" key={row.store_id} className="winter-ranking-row" onClick={()=>onSectionChange('showdown')}><span>{row.store_name}</span><span className="winter-ranking-track"><span style={{width:(Number(row.lowest_count)/highestCount*100)+'%'}}/></span><strong>{row.lowest_count}</strong></button>)}</section>:null}
    {section !== 'home' ? <>
    <section className="mb-5 grid gap-3 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100 sm:grid-cols-2 lg:grid-cols-5">
      <label className="font-black text-slate-700">Time window<select className="field mt-1" value={controls.window} onChange={(event) => onControlsChange({ window: event.target.value })}><option value="today">Today</option><option value="week">This week</option><option value="last7">Last 7 days</option></select></label>
      <label className="font-black text-slate-700">Offer rules<select className="field mt-1" value={controls.mode} onChange={(event) => onControlsChange({ mode: event.target.value })}><option value="all">All valid offers</option><option value="unconditional">No special requirements</option></select></label>
      <label className="font-black text-slate-700">Store<select className="field mt-1" value={controls.store_id} onChange={(event) => onControlsChange({ store_id: event.target.value })}><option value="">All stores</option>{(arena?.eligible_stores || []).map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}</select></label>
      <label className="font-black text-slate-700">Category<select className="field mt-1" value={controls.category} onChange={(event) => onControlsChange({ category: event.target.value })}><option value="">All categories</option>{categories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}</select></label>
      <label className="font-black text-slate-700">Price-drop order<select className="field mt-1" value={controls.sort} onChange={(event) => onControlsChange({ sort: event.target.value })}><option value="newest">Newest</option><option value="percent">Biggest % drop</option><option value="dollars">Biggest dollar savings</option><option value="ending">Ending soon</option></select></label>
    </section>
    <nav className="mb-5 flex flex-wrap gap-2" aria-label="Savings pages">{[['home','Savings Home'],['drops','Price Drops'],['showdown','Store Showdown'],['categories','By Category']].map(([id,label]) => <a key={id} href={publicPathFor('deals', { savingsSection: id })} aria-current={section === id ? 'page' : undefined} onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); onSectionChange(id) }} className={`flex min-h-12 items-center rounded-full px-5 font-black ${section === id ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`}>{label}</a>)}</nav>
    {loading ? <LoadingCard label="Calculating current verified comparisons..." /> : null}
    {error ? <ApiError message={error} onRetry={reload} /> : null}
    {!loading && section === 'drops' ? <section><SectionHeader title="What got cheaper around Janesville?" />{drops.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{drops.map((drop) => <article key={`${drop.type}-${drop.report.id}`} className="surface-card product-card p-4"><div className="flex gap-3"><ProductImage item={drop.report} label={drop.report.product_name} size="sm" /><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-emerald-700">{drop.label}</p><h2 className="mt-1 line-clamp-2 text-lg font-extrabold">{drop.report.product_name}</h2><p className="text-sm font-semibold text-slate-500">{drop.report.store_name}</p></div></div><div className="mt-4 flex items-end justify-between border-t border-slate-100 pt-3"><div><p className="text-sm font-semibold text-slate-500">Was {money(drop.previous_price)}</p><p className="text-3xl font-extrabold tracking-tight text-emerald-700">{money(drop.current_price)}</p></div><p className="rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-extrabold text-emerald-800">Save {money(drop.dollar_drop)}</p></div><p className="mt-1 text-xs font-semibold text-slate-600">{drop.price_basis_label}</p><PromotionDetails report={drop.report} /><button type="button" onClick={() => openProduct(drop.report.product_id)} className="btn-secondary mt-4 w-full">Compare stores</button></article>)}</div> : <EmptyState title="No verified price drops yet" body="A drop appears only after Grocery Radar has a legitimate comparable previous price." icon={Tag} />}</section> : null}
    {!loading && section === 'showdown' ? <section className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100"><SectionHeader title="Janesville Store Showdown" /><p className="font-bold text-slate-500">{arena?.window?.label} · {leaderboard.comparable_product_count || 0} comparable products</p><div className="mt-4 space-y-2">{(leaderboard.rankings || []).map((row,index) => <div key={row.store_id} className="flex items-center justify-between rounded-xl bg-slate-50 p-3"><div><p className="font-black">#{index + 1} {row.store_name}</p><p className="text-sm font-bold text-slate-500">{row.current_price_count} current prices · {row.tied_lowest_count} ties</p></div><p className="text-right font-black text-emerald-800">Lowest on {row.lowest_count}</p></div>)}</div><p className="mt-4 rounded-xl bg-amber-50 p-3 font-bold text-amber-900">{leaderboard.status_message} Based only on products currently verified in Grocery Radar. Coverage varies by store.</p></section> : null}
    {!loading && section === 'categories' ? <section><SectionHeader title="Who's cheaper by category?" /><div className="grid gap-4 sm:grid-cols-2">{(arena?.categories || []).map((category) => <article key={category.category} className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100"><h2 className="text-xl font-black">{titleCase(category.category)}</h2><p className="text-sm font-bold text-slate-500">{category.comparable_product_count} comparable products</p><div className="mt-3 space-y-2">{category.rankings.slice(0,5).map((row) => <div key={row.store_id} className="flex justify-between gap-3"><span className="font-bold">{row.store_name}</span><span className="font-black">Lowest on {row.lowest_count}</span></div>)}</div></article>)}</div>{!arena?.categories?.length ? <EmptyState title="Limited category data" body="Category comparisons appear as comparable verified prices grow." icon={Store} /> : null}</section> : null}
    <p className="mt-5 text-sm font-bold text-slate-500">{arena?.disclaimer || 'Missing store prices are never treated as higher prices.'}</p>
    </> : null}
  </div>
}

function PolicyScreen({ type, openScreen }) {
  const privacy = type === 'privacy'
  return <div className="mx-auto w-full max-w-3xl px-4 pt-5 sm:px-6">
    <button type="button" onClick={() => openScreen('home')} className="mb-4 min-h-11 rounded-full bg-white px-4 font-black ring-1 ring-slate-200">Back to Grocery Radar</button>
    <ScreenTitle eyebrow="Grocery Radar Janesville" title={privacy ? 'Privacy Policy' : 'Terms of Use'} subtitle={privacy ? 'How Grocery Radar handles public shopping, submissions, and operational data.' : 'Plain-language operating terms for this beta price-information service.'} />
    <article className="space-y-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
      {privacy ? <>
        <section><h2 className="text-xl font-black">No public shopper account required</h2><p className="mt-1 font-semibold text-slate-600">Anonymous submission tracking and My List data are stored locally in the shopper’s browser. Staff authentication remains separate.</p></section>
        <section><h2 className="text-xl font-black">Proofs and search demand</h2><p className="mt-1 font-semibold text-slate-600">Proof uploads are private moderation evidence. Aggregate search demand stores normalized queries, result counts, counts, and time—not shopper accounts, emails, full IP addresses, or device fingerprints.</p></section>
        <section><h2 className="text-xl font-black">Operational information</h2><p className="mt-1 font-semibold text-slate-600">Data is used to review submissions, publish approved prices, identify catalog gaps, and prevent abuse. This page describes the current architecture and may require formal legal review before broad commercial launch.</p></section>
      </> : <>
        <section><h2 className="text-xl font-black">Prices may change</h2><p className="mt-1 font-semibold text-slate-600">Always verify grocery prices, availability, and promotion conditions at the store before buying.</p></section>
        <section><h2 className="text-xl font-black">Independent service</h2><p className="mt-1 font-semibold text-slate-600">Grocery Radar is not affiliated with or endorsed by listed retailers unless explicitly stated.</p></section>
        <section><h2 className="text-xl font-black">Appropriate use</h2><p className="mt-1 font-semibold text-slate-600">Upload only lawful grocery evidence you may provide. Fabricated prices, spam, private documents, payment information, executable content, and abusive material are prohibited. Formal legal review is recommended before major commercial launch.</p></section>
      </>}
    </article>
  </div>
}

function NotFoundScreen({ openScreen }) {
  return <div className="mx-auto w-full max-w-2xl px-4 pt-10 text-center sm:px-6">
    <ScreenTitle eyebrow="Grocery Radar" title="Page not found" subtitle="That Grocery Radar page does not exist or its link is no longer valid." />
    <button type="button" onClick={() => openScreen('home')} className="min-h-12 rounded-2xl bg-emerald-700 px-6 font-black text-white">Go Home</button>
  </div>
}

function AuthGate({ me, onAuthChanged, title = 'Sign in to continue', body = 'Legacy accounts can still sign in for saved lists and points. Shopping needs no account.' }) {
  const [form, setForm] = useState({ email: '', password: '' })
  const [status, setStatus] = useState({ loading: false, error: '', message: '' })

  const submit = async (event) => {
    event.preventDefault()
    setStatus({ loading: true, error: '', message: '' })
    try {
      await postJson('/api/auth/login', { email: form.email, password: form.password })
      setStatus({ loading: false, error: '', message: 'Logged in.' })
      await onAuthChanged()
    } catch (error) {
      setStatus({ loading: false, error: error.message, message: '' })
    }
  }

  if (me.loading) return <LoadingCard label="Checking account session..." />

  return (
    <section className="surface-card p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="rounded-2xl bg-emerald-100 p-3 text-emerald-800">
          <LogIn className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-2xl font-black text-slate-950">{title}</h2>
          <p className="mt-1 font-semibold text-slate-600">{body}</p>
        </div>
      </div>

      <form onSubmit={submit} className="mt-5 space-y-4">
        <label className="block text-sm font-extrabold text-slate-700">Email
          <input
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
            className="field mt-2"
            type="email"
            autoComplete="email"
            required
          />
        </label>
        <label className="block text-sm font-extrabold text-slate-700">Password
          <input
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
            className="field mt-2"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {status.error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 font-bold text-rose-800">{status.error}</p> : null}
        {status.message ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-bold text-emerald-800">{status.message}</p> : null}
        <button
          type="submit"
          disabled={status.loading}
          className="btn-primary w-full text-lg"
        >
          {status.loading ? <Loader2 className="h-6 w-6 animate-spin" /> : <LogIn className="h-6 w-6" />}
          Log in
        </button>
      </form>
    </section>
  )
}

function CartScreen({ cart, comparison, cartMode, setCartMode, offerMode, setOfferMode, loading, error, openScreen, reload, updateCartItem, removeCartItem, clearCart, onUseSubstitute }) {
  const [substituteState, setSubstituteState] = useState({ loading: false, items: [], message: '' })
  const [locationSort, setLocationSort] = useState(false)
  const [ignoredSubstitutes, setIgnoredSubstitutes] = useState(() => { try { return JSON.parse(window.localStorage.getItem(substitutionPreferenceKey) || '{}') } catch { return {} } })
  const findSubstitutes = async () => {
    setSubstituteState({ loading: true, items: [], message: '' })
    try {
      const results = await Promise.all((cart?.items || []).filter((item) => item.product_id && !ignoredSubstitutes[item.product_id]).map(async (item) => ({ item, data: await getJson(`/api/savings/products/${item.product_id}/substitutes?mode=${offerMode}`) })))
      const items = results.flatMap(({ item, data }) => (data.substitutes || []).filter((candidate) => candidate.potential_savings).map((candidate) => ({ original: item, candidate })))
      setSubstituteState({ loading: false, items, message: items.length ? '' : 'No cheaper human-confirmed substitutes are available for this list yet.' })
    } catch (findError) { setSubstituteState({ loading: false, items: [], message: findError.message }) }
  }
  const ignore = (productId) => { const next = { ...ignoredSubstitutes, [productId]: true }; setIgnoredSubstitutes(next); window.localStorage.setItem(substitutionPreferenceKey, JSON.stringify(next)); setSubstituteState((current) => ({ ...current, items: current.items.filter((entry) => Number(entry.original.product_id) !== Number(productId)) })) }
  const selected = comparison?.selected
  const selectedMatches = selected?.matches || []
  const knownLocationCount = selectedMatches.filter((match) => match.report?.store_product_location?.label).length
  const shoppingMatches = locationSort ? [...selectedMatches].sort((left, right) => String(left.report?.store_name || '').localeCompare(String(right.report?.store_name || '')) || String(left.report?.store_product_location?.department || '').localeCompare(String(right.report?.store_product_location?.department || '')) || String(left.report?.store_product_location?.aisle || '').localeCompare(String(right.report?.store_product_location?.aisle || ''), undefined, { numeric: true }) || String(left.report?.store_product_location?.shelf || '').localeCompare(String(right.report?.store_product_location?.shelf || ''), undefined, { numeric: true })) : selectedMatches
  const one = comparison?.best_one_store
  const two = comparison?.best_two_stores
  const basketKey = plan => (plan?.matches || []).map(match=>JSON.stringify([Number(match.item.product_id),Number(match.item.quantity||1)])).sort().join("|")
  const savings = one && selected && one.matched_count>0 && !one.matches?.some(match=>match.is_estimated) && !selected.matches?.some(match=>match.is_estimated) && basketKey(one)===basketKey(selected) ? Math.max(0, one.estimated_total - selected.estimated_total) : 0
  const reportByProduct = new Map(selectedMatches.map((match) => [Number(match.item.product_id), match.report]))
  return <div className="gr-wide gr-list-page">
    <WinterHero eyebrow="My List · saved on this device" title={<>Plan your <em>grocery trip</em></>} subtitle="Compare current package prices and choose the plan that fits your trip." kind="list"><button type="button" className="winter-cta" onClick={()=>openScreen('search')}><Plus size={16}/> Add products</button></WinterHero>
    <div className="segmented-control mb-5" role="group" aria-label="Maximum stores">{[['1','One store'],['2','Up to two stores'],['any','Any stores']].map(([value,label]) => <button key={value} type="button" onClick={() => setCartMode(value)} aria-pressed={cartMode === value} className={cartMode === value ? 'is-selected' : ''}>{label}</button>)}<button type="button" onClick={() => setOfferMode(offerMode === 'all' ? 'unconditional' : 'all')} aria-pressed={offerMode === 'all'} className={offerMode === 'all' ? 'is-selected' : ''}>{offerMode === 'all' ? 'Including conditional offers' : 'No special requirements'}</button></div>
    {loading ? <LoadingCard label="Optimizing current verified prices..." /> : null}{error ? <ApiError message={error} onRetry={reload} /> : null}
    <section className="winter-metrics winter-list-metrics grid gap-3 sm:grid-cols-3"><SummaryCard icon={Store} label="Best one-store" value={one?.stores?.map((store) => store.name).join(' + ') || 'Need prices'} note={one ? `${one.matched_count}/${one.requested_count} matched · ${money(one.estimated_total)}` : 'No comparable plan'} /><SummaryCard icon={Store} label="Best up-to-two-store" value={two?.stores?.map((store) => store.name).join(' + ') || 'Need prices'} note={two ? `${two.matched_count}/${two.requested_count} matched · ${money(two.estimated_total)}` : 'No comparable plan'} /><SummaryCard icon={CircleDollarSign} label="Selected plan" value={selected?.matched_count ? money(selected.estimated_total) : 'Need prices'} note={savings > 0 ? `${money(savings)} below comparable one-store plan` : selected?.matched_count < selected?.requested_count ? 'Partial estimate · missing items excluded' : 'Approved current prices only'} /></section>
    {selected ? <section className="seasonal-plan winter-plan relative mt-5 overflow-hidden rounded-3xl p-5 text-white shadow-lg shadow-emerald-950/10 sm:p-6"><Snowflake className="seasonal-plan-snowflake" aria-hidden="true" /><div className="relative z-10 flex flex-wrap items-start justify-between gap-5"><div><p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.12em] text-emerald-100"><span className="h-2 w-2 rounded-full bg-amber-300" />Recommended {cartMode === '1' ? 'one-store' : cartMode === '2' ? 'up-to-two-store' : 'all-store'} plan</p><h2 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">{selected.stores?.map((store) => store.name).join(' + ') || 'No matched store'}</h2><p className="mt-2 font-semibold text-emerald-50">{selected.matched_count} of {selected.requested_count} products matched</p></div><div className="rounded-2xl bg-white/10 px-5 py-4 text-right ring-1 ring-amber-200/30"><p className="text-xs font-bold uppercase tracking-wide text-amber-100">{selected.matched_count < selected.requested_count ? "Partial estimated basket" : "Estimated basket"}</p><p className="mt-1 text-4xl font-extrabold tracking-tight text-amber-50">{selected.matched_count?money(selected.estimated_total):'Need prices'}</p></div></div></section> : null}
    {savings > 0 ? <section className="savings-snapshot mt-4 flex flex-wrap items-center justify-between gap-4 rounded-2xl p-4 sm:px-5"><div><p className="text-xs font-extrabold uppercase tracking-[0.12em] text-amber-900">Savings snapshot</p><p className="mt-1 font-semibold text-slate-700">For the same matched products and quantities</p></div><div className="text-right"><p className="text-sm font-bold text-slate-600">You could save</p><p className="text-3xl font-extrabold tracking-tight text-emerald-800">{money(savings)}</p></div></section> : null}
    {comparison?.coverage_warning ? <p className={'winter-coverage '+(selected?.matched_count===selected?.requested_count?'is-complete':'is-partial')}>{selected?.matched_count===selected?.requested_count?<CheckCircle2 size={18}/>:<AlertTriangle size={18}/>} {comparison.coverage_warning}</p> : null}
    {selected?.missing_items?.length ? <section className="mt-4 rounded-2xl bg-amber-50 p-4 text-amber-950"><h3 className="font-extrabold">Items without an eligible price</h3><ul className="mt-2 list-disc pl-5">{selected.missing_items.map((item,index) => <li key={index}>{item.item_name || "Catalog product"} · Qty {item.quantity || 1}</li>)}</ul><p className="mt-2 text-sm">Excluded from the estimated total.</p></section> : null}
    {shoppingMatches.length ? <section className="mt-7 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><SectionHeader title="Shopping plan" /><span className="winter-list-count">{shoppingMatches.length} matched</span>{knownLocationCount >= 2 ? <button type="button" onClick={() => setLocationSort((value) => !value)} className="btn-secondary min-h-11 px-4 py-2 text-sm">{locationSort ? 'Use list order' : 'Sort by store location'}</button> : null}</div>{shoppingMatches.map((match) => <article key={`${match.item.product_id}-${match.report.store_id}`} className="shopping-plan-row"><ProductImage item={match.report} label={match.item.item_name || match.report.product_name} size="sm" /><div className="min-w-0 flex-1"><h3 className="font-extrabold leading-snug text-slate-950">{displayText(match.item.item_name || match.report.product_name)}</h3><p className="mt-0.5 text-sm font-medium text-slate-500">{match.report.product_size_text || match.report.size_text || 'Package size varies'}</p><p className="mt-1 text-sm font-bold text-slate-700">{match.report.store_name}{Number(match.item.quantity || 1) > 1 ? ` · Qty ${match.item.quantity}` : ''}</p>{match.report.promotion_conditions ? <p className="mt-1 text-xs font-semibold text-amber-800">{match.report.promotion_conditions}</p> : null}<StoreProductLocation report={match.report} /></div><div className="shrink-0 text-right"><p className="text-2xl font-extrabold tracking-tight text-emerald-700">{money(match.line_total)}</p>{match.is_estimated ? <p className="text-xs font-semibold text-amber-800">Weight-based estimate</p> : null}{Number(match.item.quantity || 1) > 1 ? <p className="text-xs font-semibold text-slate-500">{money(match.item_price)} each{match.is_estimated ? " (estimated)" : ""}</p> : null}</div></article>)}</section> : null}
    {comparison?.comparable_subset ? <p className="mt-4 text-sm font-bold text-slate-500">Comparable subset across every participating store: {comparison.comparable_subset.product_count} products. Partial store totals are never ranked as complete totals.</p> : null}
    <section className="surface-card winter-substitutes mt-7 p-4 sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-extrabold">Save with substitutes</h2><p className="mt-1 font-medium text-slate-500">Different products are clearly labeled and only replace an item when you choose. Always check the package label for allergens; suggestions are not allergy-safety guarantees.</p></div><button type="button" onClick={findSubstitutes} disabled={substituteState.loading} className="btn-primary">{substituteState.loading ? 'Checking…' : 'Find cheaper substitutes'}</button></div>{substituteState.message ? <p role="status" className="mt-3 rounded-xl bg-amber-50 p-3 font-bold text-amber-900">{substituteState.message}</p> : null}<div className="mt-4 grid gap-3 sm:grid-cols-2">{substituteState.items.map(({ original, candidate }) => <article key={`${original.id}-${candidate.id}`} className="rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-100"><div className="flex gap-3"><ProductImage item={candidate.cheapest || candidate} label={candidate.product_name} size="sm" /><div className="min-w-0"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">{candidate.substitution_type === 'alternative' ? 'Alternative product' : 'Very similar product'}</p><h3 className="mt-1 text-lg font-extrabold">{candidate.product_name}</h3><p className="text-sm font-semibold text-slate-600">{candidate.cheapest?.store_name} · {candidate.cheapest?.price_label || money(candidate.cheapest?.price)}</p></div></div><p className="mt-3 font-bold text-emerald-800">Potential savings {money(candidate.potential_savings)}</p><p className="mt-1 text-sm font-medium text-slate-600">Why suggested: {(candidate.reasons || []).join(' · ') || 'Human-confirmed comparable product family.'}</p><div className="mt-3 flex flex-wrap gap-2"><button type="button" onClick={() => onUseSubstitute(original, candidate)} className="btn-primary min-h-11 px-4 py-2 text-sm">Use substitute</button><button type="button" onClick={() => setSubstituteState((current) => ({ ...current, items: current.items.filter((entry) => !(String(entry.original.id) === String(original.id) && Number(entry.candidate.id) === Number(candidate.id))) }))} className="btn-secondary min-h-11 px-4 py-2 text-sm">Keep original</button><button type="button" onClick={() => ignore(original.product_id)} className="btn-ghost text-sm">Don’t suggest again</button></div></article>)}</div></section>
    <section className="surface-card winter-list-items mt-5 p-4 sm:p-5"><div className="flex items-center justify-between gap-3"><h2 className="text-xl font-extrabold">My List Items</h2><button type="button" onClick={clearCart} className="btn-ghost text-slate-700"><Trash2 className="h-4 w-4" />Clear</button></div><div className="mt-3 space-y-2">{(cart?.items || []).map((item) => <div key={item.id} className="list-item-row list-item-rich rounded-2xl p-3 ring-1 ring-slate-100"><div className="flex min-w-0 items-center gap-3"><ProductImage item={reportByProduct.get(Number(item.product_id)) || item} label={item.product_display_name || item.item_name} size="sm" /><div className="min-w-0"><p className="truncate font-extrabold">{item.product_display_name || item.item_name}</p><p className="text-sm font-medium text-slate-600">{item.size_preference || reportByProduct.get(Number(item.product_id))?.product_size_text || 'Catalog product'}</p></div></div><div className="list-item-controls" aria-label={`Quantity for ${item.item_name}`}><button type="button" className="quantity-button" aria-label={`Decrease ${item.item_name}`} onClick={() => updateCartItem(item, Math.max(1, Number(item.quantity_needed || 1) - 1))}>−</button><strong className="min-w-6 text-center" aria-live="polite">{item.quantity_needed || 1}</strong><button type="button" className="quantity-button text-emerald-700" aria-label={`Increase ${item.item_name}`} onClick={() => updateCartItem(item, Number(item.quantity_needed || 1) + 1)}>+</button><button type="button" className="quantity-button text-slate-600" aria-label={`Remove ${item.item_name}`} onClick={() => removeCartItem(item.id)}><Trash2 className="mx-auto h-5 w-5" /></button></div></div>)}{!cart?.items?.length ? <EmptyState title="Your list is empty" body="Add a product to start comparing current Janesville prices." icon={ShoppingCart} /> : null}</div></section>
    <button type="button" onClick={() => openScreen('search')} className="btn-primary mt-5 min-h-14 w-full rounded-2xl text-lg">Add another item</button>
  </div>
}

function _LegacyCartScreen({ me, cart, comparison, cartMode, setCartMode, loading, error, openScreen, reload, onAuthChanged, updateCartItem, removeCartItem, clearCart }) {
  if (!me.loggedIn) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-5 sm:px-6">
        <AuthGate me={me} onAuthChanged={onAuthChanged} title="Log in to compare My List" />
      </div>
    )
  }

  const selected = comparison?.modes?.[cartMode] || comparison?.cheapest_split_cart
  const split = comparison?.modes?.cheapest_split
  const single = comparison?.modes?.best_one_store
  const plan = comparison?.shopping_plan || {}
  const firstStop = plan.best_first_stop
  const secondStop = plan.second_best_store
  const savings = split && single && single.estimated_total > split.estimated_total
    ? single.estimated_total - split.estimated_total
    : 0

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6">
      <ScreenTitle
        eyebrow="My List"
        title="Compare My Grocery List"
        subtitle="See estimated totals by store using approved prices only."
      />
      {loading ? <LoadingCard label="Loading My List comparison..." /> : null}
      {error ? <ApiError message={error} onRetry={reload} /> : null}

      <section className="grid gap-3 sm:grid-cols-3">
        <SummaryCard
          icon={Store}
          label="Best first stop"
          value={firstStop?.store_name || comparison?.best_single_store_match?.store_name || 'Need prices'}
          note={firstStop ? `${firstStop.matched_count} of ${firstStop.cart_count} items priced` : 'Add approved-price items'}
        />
        <SummaryCard
          icon={ReceiptText}
          label="Estimated total"
          value={firstStop ? money(firstStop.estimated_total) : selected ? money(selected.estimated_total) : '$0.00'}
          note="Approved prices only"
        />
        <SummaryCard
          icon={CircleDollarSign}
          label="Estimated savings"
          value={savings > 0 ? money(savings) : 'Need match'}
          note="Split vs one-store estimate"
        />
      </section>

      <section className="mt-5 rounded-2xl bg-emerald-700 p-5 text-white shadow-lift">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-black text-emerald-100">Best first stop</p>
            <h2 className="mt-1 text-3xl font-black">{firstStop?.store_name || 'No first stop yet'}</h2>
            <p className="mt-2 font-bold text-emerald-50">
              {firstStop?.summary || plan.summary || 'Add products with approved prices to compare stores.'}
            </p>
            <p className="mt-2 text-sm font-black text-emerald-100">{plan.label || 'Estimated from approved prices only.'}</p>
          </div>
          <StoreLogo store={{ name: firstStop?.store_name }} size="lg" />
        </div>
        {firstStop?.items?.length ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {firstStop.items.map((match, index) => (
              <div key={`${match.cart_item?.id || index}-${match.report?.id || index}`} className="rounded-2xl bg-white/12 p-3">
                <p className="font-black">{displayText(match.cart_item?.product_display_name || match.cart_item?.item_name)}</p>
                <p className="text-sm font-bold text-emerald-50">{match.report?.price_label || money(match.report?.price)} | {match.report?.unit_price_label || match.report?.size_text}</p>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      {secondStop ? (
        <section className="mt-4 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <StoreLogo store={{ name: secondStop.store_name }} />
            <div className="min-w-0">
              <p className="text-sm font-black uppercase text-slate-400">Second-best store</p>
              <h2 className="truncate text-xl font-black text-slate-950">{secondStop.store_name}</h2>
              <p className="font-semibold text-slate-600">
                {secondStop.matched_count} more item{secondStop.matched_count === 1 ? '' : 's'} with approved prices, estimated {money(secondStop.estimated_total)}.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      <div className="scrollbar-none -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {[
          ['cheapest_split', 'Cheapest'],
          ['best_one_store', 'One store'],
          ['best_balance', 'Balance'],
          ['high_confidence', 'Verified'],
          ['avoid_list_careful', 'Avoid list'],
        ].map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => setCartMode(mode)}
            className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-black shadow-sm ${
              cartMode === mode ? 'bg-emerald-700 text-white' : 'bg-white text-slate-800 ring-1 ring-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {selected?.missing_items?.length ? (
        <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-100">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-1 h-6 w-6 shrink-0" />
            <div>
              <p className="font-black">Missing price warning</p>
              <p className="mt-1 font-semibold">
                {selected.missing_items.length} item{selected.missing_items.length === 1 ? '' : 's'} still {selected.missing_items.length === 1 ? 'needs' : 'need'} approved price data: {selected.missing_items.map((item) => item.product_display_name || item.item_name).join(', ')}.
              </p>
              <p className="mt-1 text-sm font-black">Do not treat this estimate as a complete grocery-list total.</p>
            </div>
          </div>
        </div>
      ) : null}

      {plan.remaining_items?.length ? (
        <section className="mt-4 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100">
          <SectionHeader title="Remaining Items" />
          <p className="font-semibold text-slate-600">
            {plan.remaining_items.length} item{plan.remaining_items.length === 1 ? ' is' : 's are'} not covered by the first two store suggestions.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {plan.remaining_items.map((item) => (
              <span key={`${item.id}-${item.item_name}`} className="rounded-full bg-slate-100 px-3 py-2 text-sm font-black text-slate-700">
                {displayText(item.product_display_name || item.item_name)}
              </span>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-5 space-y-4">
        {selected?.store_breakdown?.map((group) => (
          <article key={group.store_id || group.store_name} className="rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <StoreLogo store={{ name: group.store_name }} />
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-black text-slate-950">{group.store_name}</h2>
                  <p className="text-sm font-semibold text-slate-500">{group.matched_count} matched item{group.matched_count === 1 ? '' : 's'}</p>
                </div>
              </div>
              <p className="text-xl font-black text-slate-950">{money(group.estimated_total)}</p>
            </div>
            <div className="mt-4 space-y-2">
              {group.items.map((item, index) => (
                <div key={`${item.item_name}-${index}`} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3">
                  <div>
                    <p className="font-black text-slate-900">{item.item_name}</p>
                    <p className="text-sm font-semibold text-slate-500">
                      {[item.unit_price_label, item.size_text].filter(Boolean).join(' | ') || 'Approved price'}
                    </p>
                  </div>
                  <p className="text-lg font-black text-emerald-700">{item.price_label}</p>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>

      <section className="mt-5 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-black text-slate-950">My List Items</h2>
          <button type="button" onClick={clearCart} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-2 text-sm font-black text-slate-700">
            <Trash2 className="h-4 w-4" />
            Clear
          </button>
        </div>
        <div className="mt-4 space-y-2">
          {(cart?.items || []).map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3">
              <div className="min-w-0">
                <p className="truncate font-black text-slate-950">{item.product_display_name || item.item_name}</p>
                <p className="text-sm font-semibold text-slate-500">{titleCase(item.category)} {item.size_preference ? `| ${item.size_preference}` : ''}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateCartItem(item, Math.max(1, Number(item.quantity_needed || 1) - 1))}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl font-black text-slate-700 ring-1 ring-slate-100"
                  aria-label={`Decrease ${item.product_display_name || item.item_name} quantity`}
                >
                  -
                </button>
                <span className="min-w-8 text-center text-lg font-black text-slate-900">{Number(item.quantity_needed || 1)}</span>
                <button
                  type="button"
                  onClick={() => updateCartItem(item, Number(item.quantity_needed || 1) + 1)}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl font-black text-emerald-700 ring-1 ring-emerald-100"
                  aria-label={`Increase ${item.product_display_name || item.item_name} quantity`}
                >
                  +
                </button>
                <button type="button" onClick={() => removeCartItem(item.id)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-500 ring-1 ring-slate-100" aria-label={`Remove ${item.product_display_name || item.item_name}`}>
                  <Trash2 className="h-5 w-5" />
                </button>
              </div>
            </div>
          ))}
          {!cart?.items?.length ? <EmptyState title="Your list is empty" body="Add products or approved reports to compare stores." icon={ShoppingCart} /> : null}
        </div>
      </section>

      <button
        type="button"
        onClick={() => openScreen('search')}
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-5 py-4 text-lg font-black text-white shadow-lift"
      >
        <Search className="h-6 w-6" />
        Add another item
      </button>
    </div>
  )
}

function MySubmissionsScreen() {
  const [state, setState] = useState({ loading: true, error: '', items: [] })
  const load = useCallback(async () => {
    const tracked = readTrackedSubmissions()
    if (!tracked.length) { setState({ loading: false, error: '', items: [] }); return }
    setState((current) => ({ ...current, loading: true, error: '' }))
    const results = await Promise.all(tracked.map(async (entry) => {
      try { const data = await getJson(`/api/submissions/status/${encodeURIComponent(entry.token)}`); return { ...entry, ...data.submission, unread: Boolean(entry.last_status && entry.last_status !== data.submission.status) } }
      catch { return { ...entry, status: 'unavailable', status_label: 'Status unavailable' } }
    }))
    const nextTracked = tracked.map((entry) => { const result = results.find((item) => item.token === entry.token); return { ...entry, last_status: result?.status || entry.last_status } })
    window.localStorage.setItem(submissionStorageKey, JSON.stringify(nextTracked))
    setState({ loading: false, error: '', items: results })
  }, [])
  useEffect(() => { load() }, [load])
  return <div className="mx-auto w-full max-w-3xl px-4 pt-5 sm:px-6">
    <ScreenTitle eyebrow="Privacy-first tracking" title="My Submissions" subtitle="No account required. Results are available only to this browser using private tracking capabilities." />
    {state.loading ? <LoadingCard label="Checking submission results..." /> : null}
    <div className="space-y-4">{state.items.map((item) => <article key={item.token} className="rounded-3xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
      <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-black text-emerald-700">{item.store_name || proofTypeLabel(item.proof_type)}</p><h2 className="mt-1 text-2xl font-black">{item.status_label}</h2>{item.unread ? <span className="mt-2 inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-black uppercase text-amber-900">New result</span> : null}<p className="mt-1 font-semibold text-slate-500">Submitted {shortDate(item.submitted_at)}</p></div>{item.status === 'reviewed' ? <BadgeCheck className="h-8 w-8 text-emerald-700" /> : <Clock3 className="h-8 w-8 text-amber-600" />}</div>
      {item.status === 'reviewed' ? <div className="mt-4"><p className="font-black">{item.approved_count} approved · {item.not_approved_count} not approved</p>{item.outcome?.public_reason ? <p className="mt-2 rounded-2xl bg-rose-50 p-3 font-bold text-rose-800">Reason: {displayText(item.outcome.public_reason)}{item.outcome.public_explanation ? ` — ${item.outcome.public_explanation}` : ''}</p> : null}{item.outcome?.approved?.map((row, index) => <div key={`approved-${index}`} className="mt-3 rounded-2xl bg-emerald-50 p-4"><p className="font-black text-emerald-900">APPROVED · {row.product}</p><p className="text-xl font-black">{row.price}</p><p className="font-semibold">{row.store}{row.promotion_conditions ? ` · ${row.promotion_conditions}` : ''}{row.valid_through_date ? ` · Valid through ${shortDate(row.valid_through_date)}` : ''}</p></div>)}{item.outcome?.not_approved?.map((row, index) => <div key={`rejected-${index}`} className="mt-3 rounded-2xl bg-rose-50 p-4"><p className="font-black text-rose-900">NOT APPROVED · {row.product}</p><p className="font-semibold">Reason: {displayText(row.reason)}</p>{row.explanation ? <p>{row.explanation}</p> : null}</div>)}</div> : null}
    </article>)}</div>
    {!state.loading && !state.items.length ? <EmptyState title="No tracked submissions" body="Previously tracked submissions from this browser appear here." icon={ReceiptText} /> : null}
  </div>
}

function ProofResultCard({ proof, loading, error, onRetry, openProduct }) {
  if (loading) return <LoadingCard label="Loading proof status..." />
  if (error) return <ApiError message={error} onRetry={onRetry} />
  if (!proof) return null

  return (
    <section className="mt-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-emerald-100">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-black uppercase text-emerald-700">Proof status</p>
          <h2 className="mt-1 text-2xl font-black text-slate-950">{proof.status_label}</h2>
          <p className="mt-2 font-semibold text-slate-600">{proof.message}</p>
        </div>
        <FileCheck2 className="h-8 w-8 text-emerald-700" />
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-5">
        <SummaryCard icon={Store} label="Store" value={proof.store_name || 'Unknown'} note={proofTypeLabel(proof.proof_type)} />
        <SummaryCard icon={Clock3} label="Submitted" value={shortDate(proof.submitted_at) || 'Recent'} note={timeAgo(proof.submitted_at)} />
        <SummaryCard icon={BadgeCheck} label="Reviewed" value={shortDate(proof.reviewed_at) || 'Not yet'} note={proof.status_label || 'Status'} />
        <SummaryCard icon={PackageCheck} label="Approved items" value={proof.approved_count || 0} note="Public after approval" />
        <SummaryCard icon={Star} label="Points earned" value={proof.points_earned || 0} note="Beta proof points" />
      </div>
      {proof.review_reason ? (
        <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm font-bold text-slate-600">
          Review note: {proof.review_reason}
        </p>
      ) : null}
      {proof.source_url ? (
        <a href={proof.source_url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-2 text-sm font-black text-emerald-800 ring-1 ring-emerald-100">
          View source
          <ExternalLink className="h-4 w-4" />
        </a>
      ) : null}
      {proof.item_hint || proof.price_hint ? (
        <div className="mt-4 rounded-2xl bg-slate-50 p-4">
          <p className="font-black text-slate-950">Your hint</p>
          <p className="mt-1 font-semibold text-slate-600">
            {[proof.item_hint, proof.price_hint ? `$${proof.price_hint}` : ''].filter(Boolean).join(' | ')}
          </p>
        </div>
      ) : null}
      {proof.needs_resubmit ? (
        <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-amber-900 ring-1 ring-amber-100">
          <p className="font-black">Send an updated proof</p>
          <p className="mt-1 text-sm font-bold">
            This submission needed additional evidence before it could be approved.
          </p>
        </div>
      ) : null}
      {proof.approved_items?.length ? (
        <div className="mt-5 space-y-3">
          <SectionHeader title="Approved From This Proof" />
          {proof.approved_items.map((report) => (
            <ReportCard key={report.id} report={report} onOpenProduct={openProduct} compact />
          ))}
        </div>
      ) : (
        <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm font-bold text-slate-600">
          No public prices have been approved from this proof yet.
        </p>
      )}
      <p className="mt-4 text-sm font-bold text-slate-500">{proof.privacy_note}</p>
    </section>
  )
}

function proofIdFromNotification(notification) {
  const params = new URLSearchParams(String(notification?.target_url || '').split('?')[1] || '')
  return notification?.related_import_batch_id || params.get('proof') || ''
}

function ProfileScreen({
  me,
  profileStats,
  engagement,
  reports,
  verifications,
  rewards,
  notifications,
  unreadNotifications,
  feedbackTickets,
  featureVotes,
  loading,
  error,
  onAuthChanged,
  openScreen,
  openProduct,
  onNotificationsChanged,
  selectedProofId,
  setSelectedProofId,
}) {
  const [message, setMessage] = useState('')
  const [username, setUsername] = useState((me.user || me).username || '')
  const [proofState, setProofState] = useState({ loading: false, error: '', proof: null })
  const [feedbackForm, setFeedbackForm] = useState({
    category: 'bug',
    title: '',
    message: '',
    source_url: '',
  })
  const [feedbackStatus, setFeedbackStatus] = useState({ loading: false, error: '', message: '' })
  const [voteStatus, setVoteStatus] = useState({ loading: false, error: '', message: '' })

  useEffect(() => {
    setUsername((me.user || me).username || '')
  }, [me])

  const loadProof = useCallback(async (proofId = selectedProofId) => {
    if (!proofId || !me.loggedIn) return
    setProofState({ loading: true, error: '', proof: null })
    try {
      const data = await getJson(`/api/proof-submissions/${proofId}`)
      setProofState({ loading: false, error: '', proof: data.proof || null })
    } catch (loadError) {
      setProofState({ loading: false, error: loadError.message, proof: null })
    }
  }, [me.loggedIn, selectedProofId])

  useEffect(() => {
    if (selectedProofId && me.loggedIn) {
      loadProof(selectedProofId)
    }
  }, [loadProof, me.loggedIn, selectedProofId])

  if (!me.loggedIn) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pt-5 sm:px-6">
        <AuthGate me={me} onAuthChanged={onAuthChanged} title="Log in for profile and rewards" />
      </div>
    )
  }

  const user = me.user || me
  const points = Number(user.points || 0)
  const nextRule = (rewards?.reward_rules || []).find((rule) => Number(rule.points) > points)
  const progress = nextRule ? Math.min(100, Math.round((points / Number(nextRule.points)) * 100)) : 100

  const logout = async () => {
    await postJson('/api/auth/logout', {})
    await onAuthChanged()
  }

  const resend = async () => {
    setMessage('')
    try {
      const response = await postJson('/api/auth/resend-verification', {})
      setMessage(response.message || 'Verification email sent.')
    } catch (error) {
      setMessage(error.message)
    }
  }

  const saveUsername = async (event) => {
    event.preventDefault()
    setMessage('')
    try {
      const response = await postJson('/api/account/username', { username })
      setMessage(response.message)
      await onAuthChanged()
    } catch (saveError) {
      setMessage(saveError.message)
    }
  }

  const submitFeedback = async (event) => {
    event.preventDefault()
    const sourceUrl = feedbackForm.source_url.trim()

    if (sourceUrl && !/^https?:\/\//i.test(sourceUrl)) {
      setFeedbackStatus({ loading: false, error: 'Source link must start with http:// or https://.', message: '' })
      return
    }

    setFeedbackStatus({ loading: true, error: '', message: '' })
    try {
      await postJson('/api/feedback', {
        ...feedbackForm,
        source_url: sourceUrl,
      })
      setFeedbackForm({ category: 'bug', title: '', message: '', source_url: '' })
      setFeedbackStatus({ loading: false, error: '', message: 'Feedback sent to Grocery Radar support.' })
      await onNotificationsChanged()
    } catch (submitError) {
      setFeedbackStatus({ loading: false, error: submitError.message, message: '' })
    }
  }

  const voteFeature = async (optionId) => {
    setVoteStatus({ loading: true, error: '', message: '' })
    try {
      await postJson(`/api/feature-votes/${optionId}/vote`, {})
      setVoteStatus({ loading: false, error: '', message: 'Vote saved.' })
      await onNotificationsChanged()
    } catch (voteError) {
      setVoteStatus({ loading: false, error: voteError.message, message: '' })
    }
  }

  const markNotificationRead = async (notificationId) => {
    try {
      await apiFetch(`/api/notifications/${notificationId}/read`, { method: 'POST' })
      await onNotificationsChanged()
    } catch (error) {
      setMessage(error.message)
    }
  }
  const markAllNotificationsRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' })
      await onNotificationsChanged()
    } catch (error) {
      setMessage(error.message)
    }
  }
  const openNotification = async (notification) => {
    if (!notification) return
    if (!notification.is_read) {
      await markNotificationRead(notification.id)
    }
    if (notification.target_url?.startsWith('http')) {
      window.open(notification.target_url, '_blank', 'noopener,noreferrer')
      return
    }
    if (notification.target_url?.startsWith('/admin.html')) {
      window.open(notification.target_url, '_blank', 'noopener,noreferrer')
      return
    }
    if (notification.target_url?.includes('section=username') || notification.type === 'username_change_required') {
      openScreen('profile')
      window.setTimeout(() => document.querySelector('#profile-username')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
      return
    }
    const proofId = proofIdFromNotification(notification)
    if (proofId) {
      setSelectedProofId(proofId)
      openScreen('profile')
      return
    }
    if (notification.related_report_id || notification.related_type === 'report') {
      openScreen('search')
      return
    }
    openScreen('profile')
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-5 sm:px-6">
      <ScreenTitle
        eyebrow="Account"
        title="Account"
        subtitle="Track points, proof status, notifications, and rewards progress."
      />
      {loading ? <LoadingCard label="Loading profile activity..." /> : null}
      {error ? <ApiError message={error} /> : null}
      <ProofResultCard
        proof={proofState.proof}
        loading={proofState.loading}
        error={proofState.error}
        onRetry={() => loadProof(selectedProofId)}
        openProduct={openProduct}
      />

      <section className="surface-card mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-lg font-extrabold text-emerald-800" aria-hidden="true">
            {initialsFor(user.username)}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-500">Signed in as</p>
            <h2 className="truncate text-2xl font-extrabold text-slate-950">{user.username}</h2>
            <p className="mt-1 text-sm font-medium text-slate-600">{profileStats?.trust_level || rankForPoints(points)} · Account {titleCase(user.account_status || 'active')}</p>
          </div>
        </div>
        <span className={`inline-flex w-fit items-center gap-2 rounded-full px-3 py-2 text-sm font-extrabold ${user.is_email_verified ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100' : 'bg-amber-50 text-amber-900 ring-1 ring-amber-200'}`}>
          {user.is_email_verified ? <BadgeCheck className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
          {user.is_email_verified ? 'Email verified' : 'Email verification needed'}
        </span>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard icon={Star} label="Points" value={points.toLocaleString()} note="Your total" />
        <SummaryCard icon={BadgeCheck} label="Rank" value={profileStats?.rank || rankForPoints(points)} note="Contributor level" />
        <SummaryCard icon={Clock3} label="Points this week" value={Number(profileStats?.points_this_week || 0).toLocaleString()} note="Recent contribution activity" />
        <SummaryCard icon={BellRing} label="Unread" value={unreadNotifications} note="Tap updates below" />
      </section>

      <section className="mt-5 rounded-2xl bg-emerald-50 p-5 shadow-soft ring-1 ring-emerald-100">
        <p className="text-sm font-black uppercase tracking-wide text-emerald-800">Visit streak</p>
        <p className="mt-2 text-3xl font-black text-slate-950">{engagement?.streak?.current || 0} day streak</p>
        <p className="mt-2 font-bold text-slate-600">{engagement?.streak?.message || 'Welcome back. Start a new streak today.'}</p>
        <p className="mt-3 text-sm font-bold text-slate-500">Longest streak: {engagement?.streak?.longest || 0} days · Approved prices: {engagement?.contributions?.approved_prices || 0} · Receipts submitted: {engagement?.contributions?.receipts_submitted || 0}</p>
      </section>

      <section className="mt-5 grid gap-4 sm:grid-cols-3">
        <SummaryCard icon={FileCheck2} label="Proof accepted" value={profileStats?.proof_accepted_count || 0} note="Accepted by review" />
        <SummaryCard icon={PackageCheck} label="Prices helped add" value={profileStats?.approved_prices_from_proof || 0} note="Approved from your proof" />
        <SummaryCard icon={ShieldCheck} label="Trust score" value={`${profileStats?.accuracy_score ?? user.accuracy_score ?? 0}%`} note="Approved activity" />
      </section>

      <section className="mt-5 rounded-2xl bg-emerald-700 p-5 text-white shadow-lift">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-black text-emerald-100">Community leaderboard</p>
            <h2 className="mt-1 text-2xl font-black">See top contributors</h2>
            <p className="mt-1 font-bold text-emerald-50">Only public usernames and points are shown.</p>
          </div>
          <button type="button" onClick={() => openScreen('leaderboard')} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-4 text-lg font-black text-emerald-800">
            <UsersRound className="h-6 w-6" />
            Leaderboard
          </button>
        </div>
      </section>

      <section id="profile-username" className="mt-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
        <SectionHeader title="Public username" />
        <p className="mb-3 text-sm font-bold text-slate-600">
          This is the only account name shown on leaderboards. Emails and private proof details are never shown.
        </p>
        {(user.force_username_change || user.username_status === 'needs_change') ? (
          <p className="mb-3 rounded-2xl bg-amber-100 p-3 font-bold text-amber-900">
            Please choose a different username before appearing on leaderboards.
          </p>
        ) : null}
        <form onSubmit={saveUsername} className="flex flex-col gap-3 sm:flex-row">
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_]+"
            aria-label="Public username"
            className="min-h-12 flex-1 rounded-2xl border border-slate-200 px-4 font-bold"
          />
          <button type="submit" className="rounded-2xl bg-emerald-700 px-5 py-3 font-black text-white">Save username</button>
        </form>
      </section>

      <section className="mt-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
        <SectionHeader title="Rewards Progress" />
        <div className="h-4 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Reward tier progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
          <div className="h-full rounded-full bg-emerald-600" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-3 font-bold text-slate-600">
          {rewards?.beta_rewards_message || 'Beta points help track trusted proof contributors. They are not cash or guaranteed rewards.'}
        </p>
        <p className="mt-2 text-sm font-bold text-slate-500">
          {nextRule ? `${points} of ${nextRule.points} points toward ${nextRule.label}.` : 'Highest listed beta point tier reached.'}
        </p>
        {!user.is_email_verified ? (
          <button type="button" onClick={resend} className="mt-4 rounded-2xl bg-emerald-700 px-4 py-3 font-black text-white">
            Resend verification email
          </button>
        ) : null}
        {message ? <p className="mt-3 rounded-2xl bg-slate-100 p-3 font-bold text-slate-700">{message}</p> : null}
      </section>

      <section className="mt-5 rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
        <div className="flex items-center justify-between gap-3">
          <SectionHeader title="Notifications" />
          {unreadNotifications ? (
            <div className="flex items-center gap-2"><span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-black text-emerald-800">{unreadNotifications} unread</span><button type="button" onClick={markAllNotificationsRead} className="rounded-full bg-white px-3 py-2 text-sm font-black text-emerald-800 ring-1 ring-emerald-100">Mark all read</button></div>
          ) : null}
        </div>
        <div className="mt-3 space-y-3">
          {notifications.map((notification) => (
            <article
              key={notification.id}
              role="button"
              tabIndex={0}
              onClick={() => openNotification(notification)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  openNotification(notification)
                }
              }}
              className={`cursor-pointer rounded-2xl p-4 ring-1 transition hover:-translate-y-0.5 hover:shadow-soft ${notification.is_read ? 'bg-slate-50 ring-slate-100' : 'bg-emerald-50 ring-emerald-100'}`}
            >
              <div className="flex items-start gap-3">
                <div className="rounded-2xl bg-white p-3 text-emerald-800 shadow-sm">
                  {notification.type?.includes('reject') ? <AlertTriangle className="h-5 w-5" /> : notification.points_awarded ? <Star className="h-5 w-5" /> : <BellRing className="h-5 w-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-black text-slate-950">{notification.title}</p>
                  <p className="mt-1 text-sm font-semibold text-slate-600">{notificationMessage(notification)}</p>
                  <p className="mt-2 text-xs font-black uppercase tracking-wide text-slate-400">{timeAgo(notification.created_at)}</p>
                </div>
                {!notification.is_read ? (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      markNotificationRead(notification.id)
                    }}
                    className="rounded-full bg-white px-3 py-1 text-xs font-black text-emerald-800 ring-1 ring-emerald-100"
                  >
                    Mark read
                  </button>
                ) : null}
              </div>
            </article>
          ))}
          {!notifications.length ? <EmptyState title="No notifications yet" body="Proof updates and points will appear here." icon={BellRing} /> : null}
        </div>
      </section>

      <section className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
          <SectionHeader title="Send feedback" />
          <form onSubmit={submitFeedback} className="space-y-3">
            <label className="block">
              <span className="mb-2 block text-sm font-black text-slate-700">Category</span>
              <select
                value={feedbackForm.category}
                onChange={(event) => setFeedbackForm((current) => ({ ...current, category: event.target.value }))}
                className="field"
              >
                <option value="bug">Bug</option>
                <option value="feature_request">Feature request</option>
                <option value="wrong_price">Wrong price</option>
                <option value="wrong_product">Wrong product</option>
                <option value="store_issue">Store issue</option>
                <option value="question">Question</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-black text-slate-700">Title</span>
              <input
                value={feedbackForm.title}
                onChange={(event) => setFeedbackForm((current) => ({ ...current, title: event.target.value }))}
                className="field"
                maxLength={160}
                required
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-black text-slate-700">Details</span>
              <textarea
                value={feedbackForm.message}
                onChange={(event) => setFeedbackForm((current) => ({ ...current, message: event.target.value }))}
                className="field min-h-28"
                maxLength={2000}
                required
              />
            </label>
            <label className="block">
              <span className="mb-2 block text-sm font-black text-slate-700">Source link optional</span>
              <input
                type="url"
                value={feedbackForm.source_url}
                onChange={(event) => setFeedbackForm((current) => ({ ...current, source_url: event.target.value }))}
                className="field"
                placeholder="https://store.com/page"
              />
            </label>
            {feedbackStatus.error ? <p className="rounded-2xl bg-rose-50 p-3 text-sm font-bold text-rose-800">{feedbackStatus.error}</p> : null}
            {feedbackStatus.message ? <p className="rounded-2xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{feedbackStatus.message}</p> : null}
            <button
              type="submit"
              disabled={feedbackStatus.loading}
              className="w-full rounded-2xl bg-emerald-700 px-5 py-4 text-lg font-black text-white disabled:opacity-60"
            >
              Send feedback
            </button>
          </form>
          <div className="mt-4 space-y-2">
            {(feedbackTickets || []).slice(0, 3).map((ticket) => (
              <div key={ticket.id} className="rounded-2xl bg-slate-50 p-3">
                <p className="font-black text-slate-950">{ticket.title}</p>
                <p className="mt-1 text-sm font-bold text-slate-500">{titleCase(ticket.category.replace(/_/g, ' '))} · {titleCase(ticket.status.replace(/_/g, ' '))}</p>
                {ticket.public_response ? <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800"><strong>Grocery Radar reply</strong><br />{ticket.public_response}</p> : null}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
          <SectionHeader title="Vote on future tools" />
          {voteStatus.error ? <p className="mb-3 rounded-2xl bg-rose-50 p-3 text-sm font-bold text-rose-800">{voteStatus.error}</p> : null}
          {voteStatus.message ? <p className="mb-3 rounded-2xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{voteStatus.message}</p> : null}
          <div className="space-y-3">
            {(featureVotes || []).slice(0, 6).map((option) => (
              <article key={option.id} className="rounded-2xl bg-slate-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-black text-slate-950">{option.title}</h3>
                    <p className="mt-1 text-sm font-bold text-slate-500">{option.description}</p>
                    <p className="mt-2 text-sm font-black text-emerald-800">{Number(option.votes || 0).toLocaleString()} vote{Number(option.votes || 0) === 1 ? '' : 's'}</p>
                  </div>
                  <button
                    type="button"
                    disabled={voteStatus.loading || option.user_has_voted || option.status === 'completed'}
                    onClick={() => voteFeature(option.id)}
                    className="shrink-0 rounded-full bg-white px-3 py-2 text-sm font-black text-emerald-800 ring-1 ring-emerald-100 disabled:text-slate-400"
                  >
                    {option.user_has_voted ? 'Voted' : 'Vote'}
                  </button>
                </div>
              </article>
            ))}
            {!featureVotes?.length ? <EmptyState title="No feature votes yet" body="Voting options will appear here." icon={Star} /> : null}
          </div>
        </div>
      </section>

      <section className="mt-5 grid gap-4 lg:grid-cols-2">
        <ActivityList title="Recent price activity" items={reports} type="report" />
        <ActivityList title="Recent verifications" items={verifications} type="verification" />
      </section>

      <section className="mt-5 rounded-2xl bg-slate-950 p-5 text-white shadow-soft">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-black text-emerald-300">Account tools</p>
            <h2 className="mt-1 text-2xl font-black">Manage your account</h2>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={logout} className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-4 text-lg font-black text-slate-950">
              <LogOut className="h-6 w-6" />
              Log out
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

function LeaderboardScreen({ data, view, setView, loading, error, reload }) {
  const tabs = [
    ['week', 'Weekly'], ['month', 'Monthly'], ['all', 'All-time'],
    ['approved_proofs', 'Approved proofs'], ['helpful', 'Helpful proof'],
  ]
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-5 sm:px-6">
      <ScreenTitle eyebrow="Community" title="Top contributors" subtitle="Ranked by useful, approved proof—not raw uploads. Only clean public usernames are shown." />
      <div className="mb-5 flex gap-2 overflow-x-auto pb-2">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" onClick={() => setView(id)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-black ${view === id ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'}`}>{label}</button>
        ))}
      </div>
      <p className="mb-5 rounded-2xl bg-emerald-50 p-4 text-sm font-bold text-emerald-900 ring-1 ring-emerald-100">
        Privacy note: only public usernames and point totals show here. Emails and proof photos stay private.
      </p>
      {loading ? <LoadingCard label="Loading contributors..." /> : null}
      {error ? <ApiError message={error} onRetry={reload} /> : null}
      {!loading && !error && !data.length ? <div className="rounded-2xl bg-slate-50 p-6 text-center font-bold text-slate-600">No eligible contributors yet.</div> : null}
      <div className="space-y-3">
        {data.map((row) => (
          <article key={`${view}-${row.rank}-${row.username}`} className="flex items-center gap-4 rounded-2xl bg-white p-4 shadow-soft ring-1 ring-slate-100">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-lg font-black text-emerald-800">#{row.rank}</div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-lg font-black">{row.username}</h3>
              <p className="text-sm font-bold text-slate-500">{row.approved_proof_count} approved proofs · {row.contribution_count} helpful prices</p>
              {row.trust_level ? <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-black text-slate-600">{row.trust_level}</span> : null}
            </div>
            <div className="text-right"><strong className="text-xl text-emerald-800">{Number(row.points || 0)}</strong><p className="text-xs font-bold text-slate-500">points</p></div>
          </article>
        ))}
      </div>
    </div>
  )
}

function ActivityList({ title, items, type }) {
  const Icon = type === 'report' ? ReceiptText : ShieldCheck
  return (
    <article className="rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
      <SectionHeader title={title} />
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
            <div className="rounded-2xl bg-emerald-100 p-3 text-emerald-800">
              <Icon className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-black text-slate-950">{item.product_display_name || item.item_name}</p>
              <p className="truncate text-sm font-semibold text-slate-500">
                {item.store_name} | {item.price_label || item.verification_type || item.status} | {timeAgo(item.submitted_at || item.created_at)}
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 text-sm font-black text-slate-700 ring-1 ring-slate-100">
              {item.status || item.report_status || 'Saved'}
            </span>
          </div>
        ))}
        {!items.length ? <EmptyState title="Nothing here yet" body="Your real account activity will appear here." icon={Icon} /> : null}
      </div>
    </article>
  )
}

function StoreDetailScreen({ detail, loading, error, openProduct, onBack, addToCart }) {
  const store = detail?.store
  const [selectedCategory, setSelectedCategory] = useState('')
  const [storeFacets, setStoreFacets] = useState({ animal: '', type: '', cut: '' })
  useEffect(() => { setSelectedCategory(''); setStoreFacets({ animal: '', type: '', cut: '' }) }, [store?.id])
  const products = (detail?.products || []).filter(isRenderableProduct)
  const availableCategories = categories.filter(({ value }) => products.some((product) => matchesBrowseDepartment(product.category, value)))
  const category = availableCategories.some(({ value }) => value === selectedCategory) ? selectedCategory : ''
  const departmentProducts = category ? products.filter((product) => matchesBrowseDepartment(product.category, category)) : products
  const levels = category === 'meat' ? [['animal', 'Animal'], ['type', 'Product type'], ['cut', 'Cut']] : [['type', 'Category'], ['cut', 'Product type']]
  const visibleProducts = category ? departmentProducts.filter(product => levels.every(([field]) => !storeFacets[field] || product.catalog_facets?.[field] === storeFacets[field])) : departmentProducts
  return <div className="gr-wide gr-store-detail">
    <button type="button" onClick={onBack} className="mb-4 rounded-full bg-white px-4 py-2 font-black ring-1 ring-slate-200">Back to stores</button>
    {loading ? <LoadingCard label="Loading current store prices..." /> : null}
    {error ? <ApiError message={error} /> : null}
    {!loading && !store ? <EmptyState title="Store not found" body="We could not find an active Janesville store for this link." icon={Store} /> : null}
    {store ? <><ScreenTitle eyebrow="Janesville store" title={store.name} subtitle={`${Number(store.current_price_count || 0)} current approved prices · Inventory is not live.`} />
      <section className="mb-6 grid gap-3 sm:grid-cols-4"><SummaryCard icon={CircleDollarSign} label="Current prices" value={store.current_price_count || 0} note="Verified and currently eligible" /><SummaryCard icon={Tag} label="Price drops this week" value={detail?.scorecard?.price_drops || 0} note="Verified decreases" /><SummaryCard icon={Store} label="Lowest among stores" value={detail?.scorecard?.lowest_count || 0} note={`${detail?.scorecard?.comparable_products || 0} comparable products`} /><SummaryCard icon={PackageCheck} label="Strongest observed category" value={titleCase(detail?.scorecard?.strongest_observed_category || 'Limited data')} note="Coverage varies by category" /></section>
      <p className="mb-5 rounded-xl bg-amber-50 p-3 font-bold text-amber-900">{detail?.scorecard?.disclaimer}</p>
      {products.length ? <section className="mt-7">
        <SectionHeader title="Latest prices" />
        <label className="filter-select-label mb-4 max-w-xs">
          Category
          <select className="filter-select" value={category} onChange={(event) => { setSelectedCategory(event.target.value); setStoreFacets({ animal: '', type: '', cut: '' }) }}>
            <option value="">All categories</option>
            {availableCategories.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {category ? <div className="mb-4 flex flex-wrap gap-3">{levels.map(([field, label], index) => {
          if (index > 0 && !storeFacets[levels[index - 1][0]]) return null
          const options = [...new Set(departmentProducts.filter(product => levels.slice(0, index).every(([key]) => !storeFacets[key] || product.catalog_facets?.[key] === storeFacets[key])).map(product => product.catalog_facets?.[field]).filter(Boolean))].sort()
          if (!options.length) return null
          return <label key={field} className="filter-select-label">{label}<select className="filter-select" value={storeFacets[field]} onChange={event => setStoreFacets(previous => Object.fromEntries(levels.map(([key], level) => [key, level < index ? previous[key] : level === index ? event.target.value : ''])))}><option value="">All</option>{options.map(option => <option key={option}>{option}</option>)}</select></label>
        })}</div> : null}
        <div className="gr-product-grid">
          {visibleProducts.map((product) => <CatalogTile key={product.id} product={product} openProduct={openProduct} addToCart={addToCart} />)}
        </div>
      </section> : <EmptyState title="Prices needed" body="This store has no current approved product prices yet." icon={Store} />}
      </> : null}
  </div>
}

function ReleaseDetails({ release, markRead, latest = false }) {
  const sections = [
    ['New features', release.added, 'text-emerald-800 bg-emerald-50'],
    ['Improvements', release.improved || release.changed, 'text-blue-800 bg-blue-50'],
    ['Fixed', release.fixed, 'text-emerald-800 bg-emerald-50'],
    ['Things to know', release.known_issues, 'text-amber-900 bg-amber-50'],
    ['Coming next', release.next_focus, 'text-slate-700 bg-slate-100']
  ]
  return (
    <div className="min-w-0">
      <p className="mt-2 whitespace-pre-line break-words text-base leading-7 text-slate-700">{release.summary}</p>
      <div className="mt-6 space-y-6">
        {sections.map(([label, items, tone]) => items?.length ? (
          <section key={label} className="border-t border-slate-200 pt-5">
            <h4 className="mb-3"><span className={`inline-flex rounded-full px-3 py-1 text-sm font-bold ${tone}`}>{label}</span></h4>
            <ul className="space-y-3 text-sm leading-6 text-slate-700 sm:text-base sm:leading-7">
              {items.map((item, index) => <li key={index} className="flex min-w-0 gap-3"><span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" /><span className="min-w-0 break-words">{item}</span></li>)}
            </ul>
          </section>
        ) : null)}
      </div>
      {latest && !release.is_read ? <button type="button" onClick={() => markRead(release)} className="mt-6 min-h-11 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-emerald-800">Mark update as read</button> : null}
    </div>
  )
}

function UpdatesScreen({ releases, releaseState, version, markRead, homepageService, homepageServiceState, community, reload }) {
  const service = homepageService.service || {}
  const maintenance = service.maintenance
  const issues = homepageService.known_issues || []
  const notes = [
    ...(maintenance?.enabled ? [{ id: 'maintenance', title: maintenance.title || 'Maintenance', body: maintenance.message, detail: maintenance.impact }] : []),
    ...(service.homepage_announcement ? [{ id: 'homepage', title: 'Community note', body: service.homepage_announcement, date: service.published_at }] : []),
    ...community.announcements.map((announcement) => ({ ...announcement, date: announcement.published_at }))
  ]
  const communityLoading = community.loading || homepageServiceState.loading
  const communityError = community.error || homepageServiceState.error
  const [latest, ...history] = releases
  const releaseDate = (release) => shortDate(release.release_date || release.published_at)
  const releaseLabel = (release) => /^December 2, 2026 Update$/.test(release.version_label || '') ? releaseDate(release) : [release.version_label, releaseDate(release)].filter(Boolean).join(' · ')
  return (
    <div className="winter-updates">
      <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:pt-10">
        <ScreenTitle eyebrow="Grocery Radar updates" title="What's New" subtitle="See what has changed, what we are improving, and what comes next." />
        {maintenance?.enabled ? <div role="status" className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-950"><strong>{maintenance.title || 'Maintenance'}</strong><p>{maintenance.message}</p></div> : null}
        <section aria-labelledby="latest-release-heading" className="mb-8">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2"><h2 id="latest-release-heading" className="text-xl font-extrabold text-slate-950">Latest update</h2>{version ? <span className="text-xs font-medium text-slate-600">App version {version}</span> : null}</div>
          {releaseState.error ? <ApiError message="Release notes couldn’t load." onRetry={reload} /> : null}
          {releaseState.loading && !latest ? <LoadingCard label="Loading release notes…" /> : null}
          {!releaseState.loading && !releaseState.error && !latest ? <p className="text-sm text-slate-600">No published release notes yet.</p> : null}
          {latest ? <article className="surface-card overflow-hidden">
            <div className="border-b border-emerald-100 bg-emerald-50 px-5 py-5 sm:px-7">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-800">{releaseLabel(latest)}</p>
              <h3 className="mt-2 break-words text-2xl font-extrabold tracking-tight text-slate-950">{latest.title}</h3>
            </div>
            <div className="px-5 pb-6 pt-3 sm:px-7 sm:pb-8"><ReleaseDetails release={latest} markRead={markRead} latest /></div>
          </article> : null}
        </section>
        <section aria-labelledby="service-status-heading" className="mb-8">
          <h2 id="service-status-heading" className="mb-3 text-xl font-extrabold text-slate-950">Service &amp; community</h2>
          {communityError ? <ApiError message="Some community updates couldn’t load." onRetry={reload} /> : null}
          {communityLoading && !notes.length && !issues.length ? <LoadingCard label="Loading service updates…" /> : null}
          <div className="space-y-3">
            {issues.map((issue) => <article key={issue.id} className="surface-card p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-extrabold text-slate-950">{issue.title}</h3><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">{titleCase(issue.status)}</span></div><p className="mt-2 break-words whitespace-pre-line text-sm leading-6 text-slate-700">{issue.description}</p>{issue.workaround ? <p className="mt-2 break-words whitespace-pre-line text-sm leading-6 text-slate-600">{issue.workaround}</p> : null}</article>)}
            {notes.filter(note => note.id !== 'maintenance').map((note) => <article key={note.id} className="surface-card p-5"><h3 className="font-extrabold text-slate-950">{note.title}</h3>{note.date ? <p className="mt-1 text-xs text-slate-500">{shortDate(note.date)}</p> : null}{note.body ? <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-slate-700">{note.body}</p> : null}{note.detail ? <p className="mt-2 text-sm leading-6 text-slate-600">{note.detail}</p> : null}</article>)}
          </div>
        </section>
        {history.length ? <section aria-labelledby="release-history-heading">
          <h2 id="release-history-heading" className="mb-1 text-xl font-extrabold text-slate-950">Previous updates</h2>
          <p className="mb-3 text-sm text-slate-600">Select an update to read its full details.</p>
          <div className="space-y-3">{history.map((release) => <details key={release.id} className="surface-card overflow-hidden">
            <summary className="cursor-pointer px-5 py-4 text-sm leading-6"><span className="ml-1 font-bold text-slate-950">{release.title}</span><span className="ml-2 text-xs text-slate-600">{releaseLabel(release)}</span></summary>
            <div className="border-t border-slate-200 px-5 pb-6 pt-2"><ReleaseDetails release={release} markRead={markRead} /></div>
          </details>)}</div>
        </section> : null}
      </div>
    </div>
  )
}

const snowyFaqs = [
  ['How do prices get added?', 'The Grocery Radar team reviews retailer sources and existing reports before publishing verified prices.'],
  ['How do I compare stores?', 'Add products to My List and open the list to compare current eligible prices across Janesville stores.'],
  ['How does My List work?', 'Tap the green plus button on any product to save it, then use My List to plan and compare your trip.'],
]

function SnowyAssistant({ open, setOpen, me, onToast }) {
  const dialog = useRef(null)
  const [view, setView] = useState('faq')
  const [faq, setFaq] = useState(null)

  useEffect(() => {
    const panel = dialog.current
    if (open && !panel.open) panel.showModal()
    if (!open && panel.open) panel.close()
  }, [open])

  const [message, setMessage] = useState('')
  const [replyEmail, setReplyEmail] = useState('')
  const [status, setStatus] = useState({ loading: false, error: '', success: '' })
  const user = me.user || me
  const guestMessaging = me.ownerOnlyAccounts === true
  const canMessage = guestMessaging ? Boolean(replyEmail.trim()) : Boolean(me.loggedIn && user.email && user.is_email_verified)
  const submit = async (event) => {
    event.preventDefault()
    const text = message.trim()
    if (!text) return setStatus({ loading: false, error: 'Tell Snowy what you need help with first.', success: '' })
    if (text.length > 500) return setStatus({ loading: false, error: 'Please keep your message under 500 characters.', success: '' })
    if (!canMessage || status.loading) return
    setStatus({ loading: true, error: '', success: '' })
    try {
      await postJson('/api/snowy/messages', { message: text, ...(guestMessaging ? { email: replyEmail.trim() } : {}) })
      setMessage('')
      setStatus({ loading: false, error: '', success: 'Message sent. We’ll reply by email.' })
      onToast?.('Snowy sent your message to the Grocery Radar Inbox.')
    } catch (error) {
      setStatus({ loading: false, error: error.message, success: '' })
    }
  }

  return (
    <>
      <dialog ref={dialog} className="snowy-panel" aria-labelledby="snowy-title"
        onCancel={(event) => { event.preventDefault(); setOpen(false) }}>
        <div className="snowy-panel-heading flex items-center gap-3">
          <img src="/winter/snowy-top-hat.webp" width="40" height="40" alt="" />
          <h2 id="snowy-title" className="flex-1 text-xl font-extrabold text-slate-950">Ask Snowy</h2>
          <button type="button" onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full text-slate-600 hover:bg-sky-100" aria-label="Close Ask Snowy">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-slate-100 px-4 py-2" role="group" aria-label="Ask Snowy sections">
          <button type="button" className="btn-secondary min-h-11 text-sm aria-pressed:bg-emerald-100" aria-pressed={view === 'faq'} onClick={() => setView('faq')}>FAQs</button>
          <button type="button" className="btn-secondary min-h-11 text-sm aria-pressed:bg-emerald-100" aria-pressed={view === 'message'} onClick={() => setView('message')}>Message us</button>
        </div>
        <div className="snowy-panel-body" key={view}>
          {view === 'faq' ? (
            <div className="space-y-2">
              {snowyFaqs.map(([question, answer], index) => (
                <div key={question} className="rounded-xl border border-sky-100 bg-sky-50/60">
                  <button type="button" aria-expanded={faq === question} aria-controls={`snowy-answer-${index}`} onClick={() => setFaq(faq === question ? null : question)} className="flex w-full items-center gap-3 p-3 text-left text-sm font-bold text-slate-800">
                    <HelpCircle className="h-5 w-5 shrink-0 text-emerald-700" />
                    {question}
                    <span aria-hidden="true" className="ml-auto text-lg text-amber-700">{faq === question ? '−' : '+'}</span>
                  </button>
                  <p id={`snowy-answer-${index}`} hidden={faq !== question} className="px-3 pb-3 pl-11 text-sm leading-relaxed text-slate-600">{answer}</p>
                </div>
              ))}
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              {guestMessaging ? (
                <label className="block text-sm font-bold">Reply email
                  <input type="email" autoComplete="email" maxLength={254} required value={replyEmail} onChange={(event) => setReplyEmail(event.target.value)} className="field mt-1" />
                </label>
              ) : <p className="text-sm text-slate-600">{canMessage ? `We’ll reply to ${user.email}.` : me.loggedIn ? 'Verify your email to send a message.' : 'Sign in with a verified email to send a message.'}</p>}
              <label className="block text-sm font-bold">Message
                <textarea disabled={!guestMessaging && !canMessage} value={message} onChange={(event) => setMessage(event.target.value)} rows={3} maxLength={500} required className="field mt-1 resize-none" />
              </label>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                <span>{message.length}/500</span>
                <button type="submit" disabled={!canMessage || status.loading || !message.trim()} className="btn-primary min-h-11 px-4 py-2 text-sm"><Send className="h-4 w-4" />{status.loading ? 'Sending…' : 'Send message'}</button>
              </div>
              {status.error ? <p className="rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-800" role="alert">{status.error}</p> : null}
              {status.success ? <p className="rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800" role="status">{status.success}</p> : null}
            </form>
          )}
        </div>
      </dialog>
      <button type="button" onClick={() => setOpen(true)} className="snowy-fab" aria-label="Need help? Ask Snowy!" aria-haspopup="dialog">
        <img className="snowy-face" src="/winter/snowy-top-hat.webp" width="48" height="48" alt="" />
        <span className="snowy-tooltip">Need help? Ask Snowy!</span>
      </button>
    </>
  )
}

function DataBanner({ openScreen, openUpdates, showAccount, unreadNotifications = 0, hasUnreadRelease = false, active = '', listCount = 0 }) {
  return (
    <header className="shopper-header sticky top-0 z-30 border-b backdrop-blur-xl">
      <div className="gr-header-inner mx-auto flex items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
        <button type="button" onClick={() => openScreen('home')} className="flex min-w-0 items-center gap-2.5 rounded-xl pr-2 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200">
          <span className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"><CrystalSnow className="h-8 w-8"/></span>
          <span className="min-w-0"><span className="block truncate text-sm font-extrabold tracking-tight text-slate-950 min-[380px]:text-base">Grocery Radar</span>
          <span className="season-location mt-0.5 hidden w-fit items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold min-[430px]:flex sm:text-xs"><MapPin className="h-3.5 w-3.5 text-emerald-700" />Janesville, WI</span></span>
        </button>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Shopper navigation">
          {[['search', 'Products'], ['deals', 'Savings'], ['stores', 'Stores'], ['cart', 'My List']].map(([id, label]) => <a key={id} aria-current={active===id?'page':undefined} href={publicPathFor(id)} onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); openScreen(id) }} className={`header-nav-link ${active === id ? 'is-active' : ''}`}>{label}{id === 'cart' && listCount ? <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 text-[10px]">{listCount}</span> : null}</a>)}
        </nav>
        <div className="flex shrink-0 gap-1.5 sm:gap-2">
          <button type="button" onClick={openUpdates} className="header-action sm:w-auto sm:px-3" aria-label="What's new"><FileCheck2 className="h-5 w-5" /><span className="ml-2 hidden text-sm font-bold sm:inline">What's new</span>{hasUnreadRelease ? <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-white" aria-label="New update available" /> : null}</button>
          {showAccount ? <button type="button" onClick={() => openScreen('profile')} className="header-action header-action-brand" aria-label="Open account and notifications">
            <BellRing className="h-5 w-5" />
            {unreadNotifications ? <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-700 px-1 text-[10px] font-black text-white ring-2 ring-white">{unreadNotifications > 9 ? '9+' : unreadNotifications}</span> : null}
          </button> : null}
          <button type="button" onClick={() => openScreen('submissions')} className="header-action" aria-label="Open My Submissions"><ReceiptText className="h-5 w-5" /></button>
        </div>
      </div>
    </header>
  )
}

function BottomNav({ active, openScreen }) {
  const navItems = [
    { id: 'search', label: 'Products', icon: Search },
    { id: 'deals', label: 'Savings', icon: Tag },
    { id: 'stores', label: 'Stores', icon: Store },
    { id: 'cart', label: 'My List', icon: ShoppingCart },
  ]

  return (
    <nav className="shopper-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:bottom-4 sm:left-1/2 sm:right-auto sm:w-[min(46rem,calc(100%-2rem))] sm:-translate-x-1/2 sm:rounded-3xl sm:border sm:pb-0" aria-label="Primary navigation">
      <div className="mx-auto grid max-w-4xl grid-cols-4 gap-0.5 px-1 py-1.5 sm:gap-1 sm:p-2">
        {navItems.map((item) => {
          const Icon = item.icon
          const selected = active === item.id
          return (
            <a
              key={item.id}
              href={publicPathFor(item.id)}
              aria-current={selected ? 'page' : undefined}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                event.preventDefault()
                openScreen(item.id)
              }}
              className={`nav-item relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl px-0.5 text-center text-[11px] font-bold leading-tight sm:min-h-16 sm:text-xs ${
                selected ? 'is-selected text-white' : 'text-slate-500 hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              <span className="nav-icon relative">
                <Icon className="h-6 w-6" />
              </span>
              {item.label}
            </a>
          )
        })}
      </div>
    </nav>
  )
}

function App() {
  const initialRouteRef = useRef(null)
  if (!initialRouteRef.current) initialRouteRef.current = parsePublicRoute()
  const [route, setRoute] = useState(initialRouteRef.current)
  const screen = route.screen
  const navigationTypeRef = useRef('initial')
  const [searchTerm, setSearchTerm] = useState('')
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('')
  const [activeFilter, setActiveFilter] = useState('cheapest')
  const [activeCategory, setCategoryState] = useState('')
  const [catalogFilters, setCatalogFilters] = useState({ animal: '', type: '', cut: '' })
  const [shopperFilters, setShopperFilters] = useState({ brand: '', size: '', claim: '', verified_claim: '', allergen: '', unit: '', max_unit_price: '', freshness: '' })
  const setActiveCategory = useCallback((category) => {
    setCategoryState(category)
    setCatalogFilters({ animal: '', type: '', cut: '' })
    setShopperFilters({ brand: '', size: '', claim: '', verified_claim: '', allergen: '', unit: '', max_unit_price: '', freshness: '' })
  }, [])
  const [priceMode, setPriceMode] = useState('')
  const [activeStoreId, setActiveStoreId] = useState('')
  const [sortMode, setSortMode] = useState('lowest_price')
  const [stores, setStores] = useState([])
  const [selectedStoreId, setSelectedStoreId] = useState(initialRouteRef.current.storeId || null)
  const [storeDetail, setStoreDetail] = useState(null)
  const [storeState, setStoreState] = useState({ loading: initialRouteRef.current.screen === 'store', error: '' })
  const [releaseData, setReleaseData] = useState({ application_version: '', releases: [], has_unread: false })
  const [releaseState, setReleaseState] = useState({ loading: true, error: '' })
  const [community, setCommunity] = useState({ loading: true, error: '', announcements: [] })
  const [browse, setBrowse] = useState({ products: [], recently_approved_reports: [], needs_prices: [] })
  const [browseState, setBrowseState] = useState({ loading: true, error: '' })
  const [homepageService, setHomepageService] = useState(fallbackHomepageService)
  const [homepageServiceState, setHomepageServiceState] = useState({ loading: true, error: '' })
  const [searchData, setSearchData] = useState({ products: [], reports: [], catalog_facets: [] })
  const [searchState, setSearchState] = useState({ loading: false, error: '' })
  const [selectedProductId, setSelectedProductId] = useState(initialRouteRef.current.productId || null)
  const [productDetail, setProductDetail] = useState(null)
  const [productState, setProductState] = useState({ loading: initialRouteRef.current.screen === 'product', error: '' })
  const [dealReports, setDealReports] = useState({ leaderboard: {}, categories: [], price_drops: [] })
  const [arenaControls, setArenaControls] = useState(() => savingsControlsFromParams(initialRouteRef.current.params))
  const [dealState, setDealState] = useState({ loading: false, error: '' })
  const [me, setMe] = useState({ loading: true, loggedIn: false })
  const [cart, setCart] = useState(null)
  const [comparison, setComparison] = useState(null)
  const [cartMode, setCartMode] = useState('any')
  const [arenaOfferMode, setArenaOfferMode] = useState('unconditional')
  const [cartState, setCartState] = useState({ loading: false, error: '' })
  const [profileStats, setProfileStats] = useState(null)
  const [engagement, setEngagement] = useState(null)
  const [profileReports, setProfileReports] = useState([])
  const [profileVerifications, setProfileVerifications] = useState([])
  const [profileNotifications, setProfileNotifications] = useState([])
  const [profileFeedback, setProfileFeedback] = useState([])
  const [featureVotes, setFeatureVotes] = useState([])
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const [rewards, setRewards] = useState(null)
  const [leaderboard, setLeaderboard] = useState([])
  const [leaderboardView, setLeaderboardView] = useState('week')
  const [leaderboardState, setLeaderboardState] = useState({ loading: false, error: '' })
  const [profileState, setProfileState] = useState({ loading: false, error: '' })
  const [selectedProofId, setSelectedProofId] = useState(initialRouteRef.current.proofId || '')
  const [toast, setToast] = useState('')
  const [snowyOpen, setSnowyOpen] = useState(false)

  const applyRoute = useCallback((nextRoute, navigationType = 'push') => {
    navigationTypeRef.current = navigationType
    setRoute(nextRoute)
    if (nextRoute.productId) {
      setSelectedProductId(Number(nextRoute.productId))
      setProductDetail(null)
      setProductState({ loading: true, error: '' })
    }
    if (nextRoute.storeId) {
      setSelectedStoreId(Number(nextRoute.storeId))
      setStoreDetail(null)
      setStoreState({ loading: true, error: '' })
    }
    if (nextRoute.proofId) setSelectedProofId(nextRoute.proofId)
    if (nextRoute.screen === 'deals') setArenaControls(savingsControlsFromParams(nextRoute.params))
    if (nextRoute.screen === 'search') {
      setSearchTerm(String(nextRoute.params.get('q') || '').slice(0, 120))
      setActiveCategory(String(nextRoute.params.get('category') || '').slice(0, 60))
    }
  }, [])

  const navigateTo = useCallback((url, options = {}) => {
    const target = new URL(url, window.location.origin)
    const currentDepth = Number(window.history.state?.groceryRadarDepth || 0)
    const state = { groceryRadar: true, groceryRadarDepth: options.replace ? currentDepth : currentDepth + 1 }
    window.history[options.replace ? 'replaceState' : 'pushState'](state, '', `${target.pathname}${target.search}`)
    applyRoute(parsePublicRoute(target.pathname, target.search), options.replace ? 'replace' : 'push')
  }, [applyRoute])

  const openScreen = useCallback((nextScreen, options = {}) => {
    if (options.category !== undefined) setActiveCategory(options.category)
    if (options.proofId) setSelectedProofId(options.proofId)
    if (options.productId) setSelectedProductId(Number(options.productId))
    let path = publicPathFor(nextScreen, options)
    if (nextScreen === 'search' && options.category) path = `${path}?category=${encodeURIComponent(options.category)}`
    navigateTo(path)
  }, [navigateTo])

  const goBack = useCallback((fallbackScreen) => {
    if (Number(window.history.state?.groceryRadarDepth || 0) > 0) window.history.back()
    else openScreen(fallbackScreen)
  }, [openScreen])

  const loadMe = useCallback(async () => {
    setMe((current) => ({ ...current, loading: true }))
    try {
      const data = await getJson('/api/auth/me')
      setMe({ ...data, loading: false })
      if (data.loggedIn) {
        try {
          const notificationsData = await getJson('/api/notifications')
          setProfileNotifications(notificationsData.notifications || [])
          setUnreadNotifications(notificationsData.unread_count || 0)
        } catch {
          setProfileNotifications([])
          setUnreadNotifications(0)
        }
      } else {
        setProfileNotifications([])
        setUnreadNotifications(0)
      }
      return data
    } catch (error) {
      setMe({ loading: false, loggedIn: false, error: error.message })
      setProfileNotifications([])
      setUnreadNotifications(0)
      return { loggedIn: false }
    }
  }, [])

  const loadStores = useCallback(async () => {
    const data = await getJson('/api/stores')
    setStores(data.stores || [])
  }, [])

  const loadReleases = useCallback(async () => {
    setReleaseState({ loading: true, error: '' })
    try {
      const data = await getJson('/api/releases')
      const seenId = Number(window.localStorage.getItem('groceryRadarSeenReleaseId') || 0)
      setReleaseData({ ...data, releases: (data.releases || []).map((release) => ({ ...release, is_read: release.is_read ?? Number(release.id) === seenId })), has_unread: data.has_unread ?? Boolean(data.newest_release_id && Number(data.newest_release_id) !== seenId) })
      setReleaseState({ loading: false, error: '' })
    } catch (error) { setReleaseState({ loading: false, error: error.message }) }
  }, [])

  const loadCommunity = useCallback(async () => {
    setCommunity((current) => ({ ...current, loading: true, error: '' }))
    try {
      const data = await getJson('/api/announcements')
      setCommunity({ loading: false, error: '', announcements: data.announcements || [] })
    } catch (error) {
      setCommunity((current) => ({ ...current, loading: false, error: error.message }))
    }
  }, [])

  useEffect(() => {
    if (screen === 'updates') loadCommunity()
  }, [screen, loadCommunity])

  const loadStoreDetail = useCallback(async () => {
    if (!selectedStoreId) return
    setStoreState({ loading: true, error: '' })
    try { setStoreDetail(await getJson(`/api/stores/${selectedStoreId}`)); setStoreState({ loading: false, error: '' }) }
    catch (error) { setStoreState({ loading: false, error: error.message }) }
  }, [selectedStoreId])

  const loadHomepageService = useCallback(async () => {
    setHomepageServiceState({ loading: true, error: '' })
    try {
      const data = await getJson('/api/homepage-service')
      setHomepageService(data)
      setHomepageServiceState({ loading: false, error: '' })
    } catch (error) {
      setHomepageService(fallbackHomepageService)
      setHomepageServiceState({ loading: false, error: error.message })
    }
  }, [])

  const loadBrowse = useCallback(async () => {
    setBrowseState({ loading: true, error: '' })
    try {
      const params = activeCategory ? `?category=${encodeURIComponent(activeCategory)}` : ''
      const data = await getJson(`/api/browse${params}`)
      setBrowse({
        products: data.products || [],
        recently_approved_reports: data.recently_approved_reports || [],
        needs_prices: data.needs_prices || [],
      })
      setBrowseState({ loading: false, error: '' })
    } catch (error) {
      setBrowseState({ loading: false, error: error.message })
    }
  }, [activeCategory])

  const searchRequestId = useRef(0)
  const loadSearch = useCallback(async () => {
    const requestId = ++searchRequestId.current
    setSearchState({ loading: true, error: '' })
    try {
      const params = new URLSearchParams()
      if (debouncedSearchTerm.trim()) params.set('q', debouncedSearchTerm.trim())
      if (activeCategory) params.set('category', activeCategory)
      if (activeCategory) Object.entries(catalogFilters).forEach(([key, value]) => { if (value) params.set('catalog_' + key, value) })
      if (activeStoreId) params.set('store', activeStoreId)
      Object.entries(shopperFilters).forEach(([key,value])=>{if(value)params.set(key,value)})
      params.set('sort', sortMode === 'cheapest_unit_price' && !shopperFilters.unit ? 'lowest_price' : sortMode)
      if (priceMode) params.set('price_mode', priceMode)
      const data = await getJson(`/api/search?${params.toString()}`)
      if (requestId !== searchRequestId.current) return
      setSearchData({ products: data.products || [], reports: data.reports || [], best_reports: data.best_reports || [], catalog_facets: data.catalog_facets || [], catalog_filter_options: data.catalog_filter_options || {} })
      setSearchState({ loading: false, error: '' })
    } catch (error) {
      if (requestId === searchRequestId.current) setSearchState({ loading: false, error: error.message })
    }
  }, [activeCategory, activeFilter, activeStoreId, debouncedSearchTerm, sortMode, catalogFilters, shopperFilters, priceMode])

  const loadProductDetail = useCallback(async () => {
    if (!selectedProductId) return
    setProductState({ loading: true, error: '' })
    try {
      const data = await getJson(`/api/products/${selectedProductId}`)
      setProductDetail(data)
      setProductState({ loading: false, error: '' })
      if (data.redirected_from_product_id && Number(data.product?.id) !== Number(selectedProductId)) {
        const canonicalUrl = `/products/${data.product.id}`
        window.history.replaceState(window.history.state, '', canonicalUrl)
        setSelectedProductId(Number(data.product.id))
        setRoute(parsePublicRoute(canonicalUrl, ''))
      }
    } catch (error) {
      setProductState({ loading: false, error: error.message })
    }
  }, [selectedProductId])

  const loadDeals = useCallback(async () => {
    setDealState({ loading: true, error: '' })
    try {
      const params = new URLSearchParams(arenaControls)
      const data = await getJson(`/api/savings/overview?${params.toString()}`)
      setDealReports(data)
      setDealState({ loading: false, error: '' })
    } catch (error) {
      setDealState({ loading: false, error: error.message })
    }
  }, [arenaControls])

  const loadCart = useCallback(async () => {
    setCartState({ loading: true, error: '' })
    try {
      const cartData = me.loggedIn ? await getJson('/api/cart') : { items: readLocalList() }
      const items = (cartData.items || []).filter((item) => item.product_id).map((item) => ({ product_id: item.product_id, quantity: Number(item.quantity_needed || 1), item_name: item.product_display_name || item.item_name }))
      const compareData = items.length ? await postJson('/api/savings/basket', { items, max_stores: cartMode, mode: arenaOfferMode }) : null
      setCart(cartData)
      setComparison(compareData)
      setCartState({ loading: false, error: '' })
    } catch (error) {
      setCartState({ loading: false, error: error.message })
    }
  }, [arenaOfferMode, cartMode, me.loggedIn])

  const loadProfile = useCallback(async () => {
    if (!me.loggedIn) return
    setProfileState({ loading: true, error: '' })
    try {
      const user = me.user || me
      const [reportsData, verificationsData, rewardsData, statsData, notificationsData, feedbackData, featureVotesData, engagementData] = await Promise.all([
        getJson('/api/account/reports'),
        getJson('/api/account/verifications'),
        getJson('/api/rewards'),
        user.username ? getJson(`/api/users/${encodeURIComponent(user.username)}`) : Promise.resolve(null),
        getJson('/api/notifications'),
        getJson('/api/account/feedback'),
        getJson('/api/feature-votes'),
        getJson('/api/account/engagement'),
      ])
      setProfileReports(reportsData.reports || [])
      setProfileVerifications(verificationsData.verifications || [])
      setRewards(rewardsData)
      setProfileStats(statsData)
      setProfileNotifications(notificationsData.notifications || [])
      setProfileFeedback(feedbackData.tickets || [])
      setFeatureVotes(featureVotesData.options || [])
      setEngagement(engagementData)
      setUnreadNotifications(notificationsData.unread_count || 0)
      setProfileState({ loading: false, error: '' })
    } catch (error) {
      setProfileState({ loading: false, error: error.message })
    }
  }, [me])

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardState({ loading: true, error: '' })
    try {
      const data = await getJson(`/api/leaderboard?view=${encodeURIComponent(leaderboardView)}`)
      setLeaderboard(data.leaderboard || [])
      setLeaderboardState({ loading: false, error: '' })
    } catch (error) {
      setLeaderboardState({ loading: false, error: error.message })
    }
  }, [leaderboardView])

  useEffect(() => {
    loadMe()
    loadStores().catch((error) => setBrowseState({ loading: false, error: error.message }))
    loadHomepageService()
    loadReleases()
    getJson('/api/rewards').then(setRewards).catch(() => {})
    window.history.scrollRestoration = 'auto'
    const initial = initialRouteRef.current
    if (!window.history.state?.groceryRadar) window.history.replaceState({ groceryRadar: true, groceryRadarDepth: 0 }, '', window.location.href)
    if (initial.params.get('q')) setSearchTerm(initial.params.get('q').slice(0, 120))
    if (initial.params.get('category')) setActiveCategory(initial.params.get('category').slice(0, 60))
    const replacement = legacyReplacement(initial)
    if (replacement) {
      window.history.replaceState({ groceryRadar: true, groceryRadarDepth: 0 }, '', replacement)
      applyRoute(parsePublicRoute(window.location.pathname, window.location.search), 'replace')
    }
  }, [applyRoute, loadMe, loadStores, loadHomepageService, loadReleases])

  useEffect(() => {
    const onPopState = () => applyRoute(parsePublicRoute(), 'pop')
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [applyRoute])

  useEffect(() => {
    if (navigationTypeRef.current === 'pop') return
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'auto' })
      const heading = document.querySelector('[data-route-heading]')
      if (heading) heading.focus({ preventScroll: true })
      else document.querySelector('#publicRouteMain')?.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [route.path, route.productId, route.storeId, route.savingsSection])

  useEffect(() => {
    let cancelled = false
    const sendHeartbeat = async () => {
      if (cancelled || document.visibilityState === 'hidden') return
      try {
        const data = await apiFetch('/api/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ visitor_id: visitorId() }),
        })
        if (data.streak && me.loggedIn) {
          setEngagement((current) => current ? { ...current, streak: { ...current.streak, ...data.streak } } : current)
        }
      } catch {
        // Presence is optional operational analytics and must never block the app.
      }
    }
    sendHeartbeat()
    const timer = window.setInterval(sendHeartbeat, 60_000)
    const onVisibility = () => sendHeartbeat()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [me.loggedIn])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearchTerm(searchTerm), 300)
    return () => window.clearTimeout(timer)
  }, [searchTerm])

  useEffect(() => {
    if (screen === 'home') loadBrowse()
  }, [screen, loadBrowse])

  useEffect(() => {
    if (screen === 'search') loadSearch()
  }, [screen, loadSearch])

  useEffect(() => {
    if (screen === 'product') loadProductDetail()
  }, [screen, loadProductDetail])

  useEffect(() => { if (screen === 'store') loadStoreDetail() }, [screen, loadStoreDetail])

  useEffect(() => {
    if (screen === 'home' || screen === 'deals') loadDeals()
  }, [screen, route.savingsSection, loadDeals])

  useEffect(() => {
    if (screen !== 'deals' || !arenaControls.store_id || !stores.length) return
    if (stores.some((store) => Number(store.id) === Number(arenaControls.store_id))) return
    setArenaControls((current) => {
      const updated = { ...current, store_id: '' }
      window.history.replaceState(window.history.state, '', savingsUrl(window.location.pathname, updated))
      return updated
    })
  }, [screen, stores, arenaControls.store_id])

  useEffect(() => {
    if (screen === 'cart') loadCart()
  }, [screen, loadCart])

  useEffect(() => {
    if (screen === 'profile') loadProfile()
  }, [screen, loadProfile])

  useEffect(() => {
    if (screen === 'leaderboard') loadLeaderboard()
  }, [screen, loadLeaderboard])

  const openProduct = (productId) => {
    openScreen('product', { productId })
  }

  const openStore = (storeId) => openScreen('store', { storeId })
  const openSavingsSection = (savingsSection) => openScreen('deals', { savingsSection })
  const changeArenaControls = (next) => {
    setArenaControls((current) => {
      const updated = { ...current, ...next }
      const url = savingsUrl(window.location.pathname, updated)
      window.history.replaceState(window.history.state, '', url)
      return updated
    })
  }
  const markReleaseRead = async (release) => {
    if (release.id === releaseData.releases?.[0]?.id) window.localStorage.setItem('groceryRadarSeenReleaseId', String(release.id))
    if (me.loggedIn) { try { await postJson(`/api/releases/${release.id}/read`, {}) } catch { /* local seen-state remains available */ } }
    setReleaseData((current) => ({ ...current, has_unread: current.releases[0]?.id === release.id ? false : current.has_unread, releases: current.releases.map((item) => item.id === release.id ? { ...item, is_read: true } : item) }))
  }
  const openUpdates = () => {
    openScreen('updates')
  }

  const addToCart = async (item) => {
    if (!me.loggedIn) {
      const productId = Number(item.product_id || item.id)
      const current = readLocalList()
      if (current.some((entry) => Number(entry.product_id) === productId)) setToast('Already in My List.')
      else {
        const next = [...current, { id: `local-${productId}`, product_id: productId, product_display_name: item.display_name || item.product_display_name || item.item_name, item_name: item.display_name || item.product_display_name || item.item_name, quantity_needed: '1', size_preference: item.default_size_text || item.size_text || '', category: item.category || '' }]
        writeLocalList(next)
        setCart({ items: next })
        setToast('Added to My List on this device.')
      }
      if (screen === 'cart') await loadCart()
      return
    }

    const payload = {
      product_id: item.product_id || item.id || null,
      item_name: item.display_name || item.product_display_name || item.item_name,
      preferred_brand: item.preferred_brand || item.brand || '',
      brand_mode: item.brand ? 'preferred' : 'any',
      quantity_needed: '1',
      size_preference: item.default_size_text || item.size_text || '',
      category: item.category || '',
      source: 'tailwind_frontend',
    }

    try {
      const result = await postJson('/api/cart', payload)
      setToast(result.already_in_cart ? 'Already in My List.' : 'Added to My List.')
      await loadCart()
    } catch (error) {
      setToast(error.message)
    }
  }

  const removeCartItem = async (id) => {
    try {
      if (me.loggedIn) await apiFetch(`/api/cart/${id}`, { method: 'DELETE' })
      else writeLocalList(readLocalList().filter((item) => String(item.id) !== String(id)))
      await loadCart()
    } catch (error) {
      setToast(error.message)
    }
  }

  const updateCartItem = async (item, quantityNeeded) => {
    try {
      if (me.loggedIn) await putJson(`/api/cart/${item.id}`, {
        ...item,
        quantity_needed: String(quantityNeeded),
      })
      else writeLocalList(readLocalList().map((entry) => String(entry.id) === String(item.id) ? { ...entry, quantity_needed: String(quantityNeeded) } : entry))
      await loadCart()
    } catch (error) {
      setToast(error.message)
    }
  }

  const clearCart = async () => {
    try {
      if (me.loggedIn) await apiFetch('/api/cart', { method: 'DELETE' })
      else writeLocalList([])
      await loadCart()
    } catch (error) {
      setToast(error.message)
    }
  }

  const useSubstitute = async (original, candidate) => {
    try {
      if (me.loggedIn) {
        await postJson('/api/cart', { product_id: candidate.product_id, item_name: candidate.product_name, quantity_needed: original.quantity_needed || '1', source: 'human_confirmed_substitute' })
        await apiFetch(`/api/cart/${original.id}`, { method: 'DELETE' })
      } else {
        writeLocalList(readLocalList().map((item) => String(item.id) === String(original.id) ? { ...item, id: `local-${candidate.product_id}`, product_id: candidate.product_id, product_display_name: candidate.product_name, item_name: candidate.product_name, size_preference: candidate.size_text || '', substitution_for_product_id: original.product_id } : item))
      }
      setToast('My List updated with the substitute you chose.'); await loadCart()
    } catch (error) { setToast(error.message) }
  }

  const activeNav = useMemo(() => {
    if (['home', 'search', 'deals', 'stores', 'cart', 'submit', 'profile'].includes(screen)) return screen
    if (screen === 'store') return 'stores'
    if (screen === 'leaderboard') return 'profile'
    if (screen === 'product') return 'search'
    return ''
  }, [screen])

  const listCount = cart?.items?.length ?? readLocalList().length

  return (
    <div className="shopper-shell season-winter winter-edition min-h-screen text-slate-950" data-season="winter"><WinterFlurries/>
      <DataBanner showAccount={me.ownerOnlyAccounts === false} openScreen={openScreen} openUpdates={openUpdates} unreadNotifications={unreadNotifications} hasUnreadRelease={releaseData.has_unread} active={activeNav} listCount={listCount} />
      {toast ? (
        <button
          type="button"
          onClick={() => setToast('')}
          className="fixed left-4 right-4 top-16 z-50 rounded-xl bg-slate-950 px-4 py-3 text-left font-bold text-white shadow-lg sm:left-auto sm:right-6 sm:w-96"
          role="status"
          aria-live="polite"
        >
          {toast}
        </button>
      ) : null}
      <main id="publicRouteMain" tabIndex="-1" className={`${screen === 'home' ? '' : 'safe-bottom'} outline-none focus-visible:ring-4 focus-visible:ring-emerald-200`}>
        {screen === 'home' ? (
          <HomeScreen
            browse={browse}
            stores={stores}
            loading={browseState.loading}
            error={browseState.error}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            openScreen={openScreen}
            openProduct={openProduct}
            openStore={openStore}
            addToCart={addToCart}
            arena={dealReports}
          />
        ) : null}
        {screen === 'search' ? (
          <SearchScreen
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            activeFilter={activeFilter}
            setActiveFilter={setActiveFilter}
            activeCategory={activeCategory}
            setActiveCategory={setActiveCategory}
            catalogFilters={catalogFilters}
            setCatalogFilters={setCatalogFilters}
            shopperFilters={shopperFilters}
            setShopperFilters={setShopperFilters}
            priceMode={priceMode}
            setPriceMode={setPriceMode}
            activeStoreId={activeStoreId}
            setActiveStoreId={setActiveStoreId}
            sortMode={sortMode}
            setSortMode={setSortMode}
            stores={stores}
            searchData={searchData}
            loading={searchState.loading}
            error={searchState.error}
            openProduct={openProduct}
            addToCart={addToCart}
            reload={loadSearch}
          />
        ) : null}
        {screen === 'stores' ? <StoresScreen stores={stores} openStore={openStore} /> : null}
        {screen === 'store' ? <StoreDetailScreen key={selectedStoreId} addToCart={addToCart} detail={storeDetail} loading={storeState.loading} error={storeState.error} openProduct={openProduct} onBack={() => goBack('stores')} /> : null}
        {screen === 'updates' ? <UpdatesScreen releases={releaseData.releases || []} releaseState={releaseState} version={releaseData.application_version || homepageService.application_version} markRead={markReleaseRead} homepageService={homepageService} homepageServiceState={homepageServiceState} community={community} reload={() => { loadReleases(); loadHomepageService(); loadCommunity() }} /> : null}
        {screen === 'product' ? (
          <ProductDetailScreen
            detail={productDetail}
            loading={productState.loading}
            error={productState.error}
            openScreen={openScreen}
            onBack={() => goBack('search')}
            addToCart={addToCart}
            reload={loadProductDetail}
            me={me}
          />
        ) : null}
        {screen === 'deals' ? (
          <DealsScreen
            arena={dealReports}
            loading={dealState.loading}
            error={dealState.error}
            openProduct={openProduct}
            reload={loadDeals}
            controls={arenaControls}
            section={route.savingsSection || 'home'}
            onSectionChange={openSavingsSection}
            onControlsChange={changeArenaControls}
          />
        ) : null}
        {screen === 'cart' ? (
          <CartScreen
            me={me}
            cart={cart}
            comparison={comparison}
            cartMode={cartMode}
            setCartMode={setCartMode}
            offerMode={arenaOfferMode}
            setOfferMode={setArenaOfferMode}
            loading={cartState.loading}
            error={cartState.error}
            openScreen={openScreen}
            reload={loadCart}
            onAuthChanged={loadMe}
            updateCartItem={updateCartItem}
            removeCartItem={removeCartItem}
            clearCart={clearCart}
            onUseSubstitute={useSubstitute}
          />
        ) : null}
        {screen === 'submit' ? (
          <div className="mx-auto w-full max-w-3xl px-4 py-8">
            <ScreenTitle title="Price submissions are closed" subtitle="Browse verified prices or check a previous submission." />
            <div className="flex flex-wrap gap-3">
              <a className="btn-primary" href="/products">Browse products</a>
              <a className="btn-secondary" href="/my-submissions">My submissions</a>
            </div>
          </div>
        ) : null}
        {screen === 'submissions' ? <MySubmissionsScreen /> : null}
        {screen === 'privacy' ? <PolicyScreen type="privacy" openScreen={openScreen} /> : null}
        {screen === 'terms' ? <PolicyScreen type="terms" openScreen={openScreen} /> : null}
        {screen === 'notFound' ? <NotFoundScreen openScreen={openScreen} /> : null}
        {screen === 'ownerSignIn' ? (
          <div className="mx-auto w-full max-w-xl px-4 py-8">
            {me.loggedIn && (me.user || me).is_owner ? (
              <a className="btn-primary" href="/admin">Open admin workspace</a>
            ) : (
              <AuthGate me={me} onAuthChanged={() => window.location.replace('/admin')} title="Grocery Radar owner sign-in" body="Sign in to manage Grocery Radar." />
            )}
          </div>
        ) : null}
        {screen === 'profile' && me.ownerOnlyAccounts !== false ? (
          <div className="mx-auto w-full max-w-xl px-4 py-8">
            {me.loading ? <LoadingCard label="Checking account availability…" /> : (
              <>
                <ScreenTitle title="Shop Grocery Radar without an account" subtitle="Browse prices, make a list, or check proof you submitted." />
                <div className="flex flex-wrap gap-3">
                  <a className="btn-primary" href="/products">Browse products</a>
                  <a className="btn-secondary" href="/my-submissions">My submissions</a>
                </div>
              </>
            )}
          </div>
        ) : null}
        {screen === 'profile' && me.ownerOnlyAccounts === false ? (
          <ProfileScreen
            me={me}
            profileStats={profileStats}
            engagement={engagement}
            reports={profileReports}
            verifications={profileVerifications}
            rewards={rewards}
            notifications={profileNotifications}
            unreadNotifications={unreadNotifications}
            feedbackTickets={profileFeedback}
            featureVotes={featureVotes}
            loading={profileState.loading}
            error={profileState.error}
            onAuthChanged={loadMe}
            openScreen={openScreen}
            openProduct={openProduct}
            onNotificationsChanged={loadProfile}
            selectedProofId={selectedProofId}
            setSelectedProofId={setSelectedProofId}
          />
        ) : null}
        {screen === 'leaderboard' ? (
          <LeaderboardScreen
            data={leaderboard}
            view={leaderboardView}
            setView={setLeaderboardView}
            loading={leaderboardState.loading}
            error={leaderboardState.error}
            reload={loadLeaderboard}
          />
        ) : null}
      </main>
      <SnowyAssistant open={snowyOpen} setOpen={setSnowyOpen} me={me} onToast={setToast} />
      <footer className={`${screen === 'home' ? 'winter-footer' : ''} pb-32 pt-12 text-center text-sm font-medium text-slate-600 sm:pb-36`}>
        <p>Grocery Radar{releaseData.application_version || homepageService.application_version ? ` v${releaseData.application_version || homepageService.application_version}` : ''}</p>
        <p className="mt-3 flex flex-wrap justify-center gap-4"><a className="underline" href="/privacy" onClick={(event) => { event.preventDefault(); openScreen('privacy') }}>Privacy</a><a className="underline" href="/terms" onClick={(event) => { event.preventDefault(); openScreen('terms') }}>Terms &amp; acceptable use</a></p>
        <p className="mx-auto mt-3 max-w-2xl px-4">Grocery Radar is an independent price-information service and is not affiliated with or endorsed by listed retailers unless explicitly stated.</p>
      </footer>
      <BottomNav active={activeNav} openScreen={openScreen} unreadNotifications={unreadNotifications} />
    </div>
  )
}

export default App
