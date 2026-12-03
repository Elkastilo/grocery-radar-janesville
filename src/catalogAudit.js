"use strict";

// Read-only diagnostics. Findings are review candidates, never automatic corrections.
// Counts cover the complete catalog; sample IDs are bounded to keep responses small.
async function catalogAudit({ get, all, eligibleSql, identitySql, today }) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error('Catalog audit requires a local calendar date.');
  const reportChecks = {
    invalid_price: "pr.price IS NULL OR pr.price<=0",
    missing_comparison_price: "COALESCE(pr.comparison_price,pr.unit_price,0)<=0",
    missing_catalog_identity: "pr.product_id IS NULL OR p.id IS NULL OR p.status!='active'",
    mismatched_package: "p.id IS NOT NULL AND NOT ("+identitySql("pr","p")+")",
    nonlocal_or_inactive_store: "s.id IS NULL OR s.active!=1 OR lower(trim(s.city))!='janesville' OR lower(trim(s.state)) NOT IN ('wi','wisconsin')",
    unverified_online_location: "(pr.proof_type='store_page' OR NULLIF(pr.source_url,'') IS NOT NULL) AND COALESCE(pr.location_verification_status,'') NOT IN ('verified_exact_store','verified_market')",
    evidence_gap: "NULLIF(trim(COALESCE(pr.source_url,'')),'') IS NULL AND NULLIF(trim(COALESCE(pr.photo_path,'')),'') IS NULL",
    expired_promotion: "NULLIF(pr.valid_through_date,'') IS NOT NULL AND date(pr.valid_through_date)<date('"+today+"')",
    disputed: "COALESCE(pr.dispute_count,0)>0",
    missing_multibuy_terms: "(COALESCE(pr.multibuy_quantity,0)>1 OR pr.price_type='multi_buy') AND (COALESCE(pr.multibuy_quantity,0)<=1 OR COALESCE(pr.multibuy_total_price,0)<=0)",
    ambiguous_discount_basis: "pr.regular_price>pr.price AND COALESCE(pr.price_basis,'') NOT IN ('package','each','per_lb')",
    not_publicly_eligible: "NOT ("+eligibleSql("pr")+")"
  };
  const productChecks = {
    missing_size: "NULLIF(trim(COALESCE(p.default_size_text,'')),'') IS NULL",
    missing_image: "NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id AND i.status='approved')",
    missing_current_price: "NOT EXISTS (SELECT 1 FROM price_reports pr WHERE pr.product_id=p.id AND "+eligibleSql("pr")+")"
  };
  const reportFrom = " FROM price_reports pr LEFT JOIN products p ON p.id=pr.product_id LEFT JOIN stores s ON s.id=pr.store_id WHERE pr.status='approved' AND ";
  const productFrom = " FROM products p WHERE p.status='active' AND ";
  const summarize = async (checks, from, alias) => {
    const results={};
    for (const [key, condition] of Object.entries(checks)) {
      const where=from+"("+condition+")";
      const count=await get("SELECT COUNT(*) AS count"+where);
      const samples=await all("SELECT "+alias+".id"+where+" ORDER BY "+alias+".id LIMIT 20");
      results[key]={count:Number(count?.count||0),sample_ids:samples.map(row=>row.id)};
    }
    return results;
  };
  const reports=await summarize(reportChecks,reportFrom,"pr");
  const products=await summarize(productChecks,productFrom,"p");
  const duplicateNamesSql="SELECT lower(trim(canonical_name)) AS name, lower(trim(COALESCE(preferred_brand,''))) AS brand, lower(trim(COALESCE(default_size_text,''))) AS size, lower(trim(COALESCE(default_unit,''))) AS unit, COUNT(*) AS count, MIN(id) AS first_product_id FROM products WHERE status='active' AND NULLIF(trim(canonical_name),'') IS NOT NULL GROUP BY name,brand,size,unit HAVING COUNT(*)>1";
  const duplicateCount=await get("SELECT COUNT(*) AS count FROM ("+duplicateNamesSql+")");
  const duplicateSamples=await all("SELECT * FROM ("+duplicateNamesSql+") ORDER BY count DESC,first_product_id LIMIT 20");
  const barcodeSql="SELECT b.normalized_value, COUNT(DISTINCT b.product_id) AS count, MIN(b.product_id) AS first_product_id FROM product_barcodes b JOIN products p ON p.id=b.product_id WHERE b.status='verified' AND p.status='active' GROUP BY b.normalized_value HAVING COUNT(DISTINCT b.product_id)>1";
  const barcodeCount=await get("SELECT COUNT(*) AS count FROM ("+barcodeSql+")");
  const barcodeSamples=await all("SELECT * FROM ("+barcodeSql+") ORDER BY count DESC,first_product_id LIMIT 20");
  return {
    generated_at:new Date().toISOString(), read_only:true,
    disclaimer:"Counts may overlap. Findings require review; source prices and retailer availability are not independently rechecked by this report.",
    totals:{active_products:Number((await get("SELECT COUNT(*) AS count FROM products WHERE status='active'")).count),approved_reports:Number((await get("SELECT COUNT(*) AS count FROM price_reports WHERE status='approved'")).count)},
    reports,products,
    duplicate_name_candidates:{count:Number(duplicateCount.count),samples:duplicateSamples},
    duplicate_verified_barcodes:{count:Number(barcodeCount.count),samples:barcodeSamples}
  };
}
module.exports={catalogAudit};
