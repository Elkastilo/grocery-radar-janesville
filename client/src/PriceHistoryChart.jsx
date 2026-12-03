import { useId, useMemo, useState } from 'react'
import { Clock3, TrendingDown } from 'lucide-react'

const cash = value => value == null || !Number.isFinite(Number(value)) ? '—' : '$' + Number(value).toFixed(2)
const dateLabel = value => new Date(value + 'T12:00:00').toLocaleDateString('en-US', {month:'short',day:'numeric'})
export function dailyPricePoints(observations = []) {
  const grouped = new Map()
  for (const row of observations) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date || '') || !Number.isFinite(Date.parse(row.date)) || row.price == null || !Number.isFinite(Number(row.price)) || Number(row.price) <= 0) continue
    if (!grouped.has(row.date)) grouped.set(row.date, [])
    grouped.get(row.date).push(row)
  }
  return [...grouped.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,rows])=>{
    const values=rows.map(row=>Number(row.price)).sort((a,b)=>a-b), middle=Math.floor(values.length/2)
    return {date,price:values.length%2?values[middle]:(values[middle-1]+values[middle])/2,count:rows.length,low:values[0],high:values.at(-1)}
  })
}

export default function PriceHistoryChart({history = {}}) {
  const gradient=useId()
  const [selected,setSelected]=useState(null)
  const [period,setPeriod]=useState('all')
  const all=useMemo(()=>Array.isArray(history.daily_points)?history.daily_points:dailyPricePoints(history.observations),[history.daily_points,history.observations])
  const last=all.at(-1)
  const points=period==='all'?all:all.filter(p=>Date.parse(p.date)>=Date.parse(last?.date)-(Number(period)-1)*86400000)
  const active=points.find(p=>p.date===selected)||points.at(-1)
  const rawLow=Math.min(...points.map(p=>p.price)),rawHigh=Math.max(...points.map(p=>p.price))
  const padding=Math.max((rawHigh-rawLow)*.16,rawHigh*.03,.01)
  const low=Math.max(0,rawLow-padding),high=rawHigh+padding
  const firstTime=Date.parse(points[0]?.date),lastTime=Date.parse(points.at(-1)?.date)
  const x=p=>58+(Date.parse(p.date)-firstTime)/Math.max(1,lastTime-firstTime)*514
  const y=p=>20+(high-p.price)/Math.max(.01,high-low)*168
  const line=points.map((p,i)=>(i?'L':'M')+x(p).toFixed(2)+' '+y(p).toFixed(2)).join(' ')
  return <div className="gr-history">
    <div className="gr-panel-heading"><div><span className="gr-eyebrow"><TrendingDown size={16}/> Price intelligence</span><h2>Price history</h2>{history.comparability?.unit?<p className="gr-chart-note">All chart values in dollars per {history.comparability.unit}.</p>:null}</div>{history.sufficient_history&&all.length>1?<select aria-label="History display window" className="gr-compact-select" value={period} onChange={e=>{setPeriod(e.target.value);setSelected(null)}}><option value="all">Available history</option><option value="7">Last 7 calendar days</option><option value="30">Last 30 calendar days</option></select>:null}</div>
    {history.sufficient_history&&points.length>=2?<><div className="gr-chart-stats">{[['Current lowest',history.current_price],['Recent typical',history.recent_typical_price],['Recent low',history.recent_low],['Recent high',history.recent_high]].map(([label,value])=><div key={label}><span>{label}</span><strong>{cash(value)}</strong></div>)}</div>
    <div className="gr-chart-focus" aria-live="polite"><strong>{cash(active.price)}</strong><span>{dateLabel(active.date)} · daily median · {active.count} observation{active.count===1?'':'s'}</span></div>
    <svg className="gr-history-svg" viewBox="0 0 600 224" role="img" aria-label="Line chart showing daily median of comparable historical grocery prices">
      <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#22a765" stopOpacity=".26"/><stop offset="100%" stopColor="#22a765" stopOpacity=".02"/></linearGradient></defs>
      {[0,1,2,3,4].map(i=>{const value=high-(high-low)*i/4,yy=20+168*i/4;return <g key={i}><line x1="58" x2="572" y1={yy} y2={yy} stroke="#e2e9e4"/><text x="48" y={yy+4} textAnchor="end" fontSize="11" fill="#53665b">{cash(value)}</text></g>})}
      <path d={line+' L '+x(points.at(-1))+' 188 L '+x(points[0])+' 188 Z'} fill={'url(#'+gradient+')'}/>
      <path d={line} stroke="#16834c" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" fill="none" vectorEffect="non-scaling-stroke"/>
      <line x1={x(active)} x2={x(active)} y1="20" y2="188" stroke="#79a98a" strokeDasharray="4 4"/>
      {points.map(p=><g key={p.date}><circle cx={x(p)} cy={y(p)} r={p.date===active.date?5:3} fill="#16834c" stroke="white" strokeWidth="1.5"/><circle cx={x(p)} cy={y(p)} r="12" fill="transparent" tabIndex="0" role="button" aria-label={dateLabel(p.date)+' '+cash(p.price)} onFocus={()=>setSelected(p.date)} onPointerEnter={()=>setSelected(p.date)} onClick={()=>setSelected(p.date)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(p.date)}}}><title>{dateLabel(p.date)}: {cash(p.price)}</title></circle></g>)}
      {points.filter((p,i)=>i===0||i===points.length-1||(points.length>4&&i===Math.floor(points.length/2))).map(p=><text key={p.date} x={x(p)} y="211" fontSize="11" fill="#53665b" textAnchor={p===points[0]?'start':p===points.at(-1)?'end':'middle'}>{dateLabel(p.date)}</text>)}
    </svg>
    {history.difference_percent!=null&&history.current_price!=null?<p className="gr-history-insight"><strong>{history.label}</strong><span>{Math.abs(history.difference_percent)}% {history.difference_percent<0?'below':history.difference_percent>0?'above':'difference from'} recent median · full analysis window</span></p>:null}
    <p className="gr-chart-note">Daily medians of recorded comparable prices, not a continuous store price. {history.comparability?.unit?'Basis: '+history.comparability.unit+'. ':''}Offer terms may apply. The summary covers the full analysis window.</p>
    <details className="gr-observation-list"><summary>View recorded prices and offer terms</summary>{history.observation_list_truncated?<p className="gr-chart-note">Showing the latest 200 individual observations; chart and summary use the full analysis window.</p>:null}{(history.observations||[]).map((p,i)=><div key={i}><span>{p.date} · {p.store_name||'Store '+p.store_id}{p.conditions?' · '+p.conditions:''}</span><strong>{cash(p.price)}</strong></div>)}</details>
    </>:<div className="gr-chart-empty"><Clock3 size={27}/><h3>{history.sufficient_history?'Not enough observations in this view':'Price history is growing'}</h3><p>{history.observation_count||0} comparable observations across {history.distinct_date_count||0} dates. A trend requires at least four observations across three dates. No sample prices are used.</p>{history.sufficient_history?<button type="button" onClick={()=>setPeriod('all')} className="btn-secondary">View available history</button>:null}</div>}
  </div>
}
