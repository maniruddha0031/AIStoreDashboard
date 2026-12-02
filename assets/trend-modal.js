/* ============================================================
   Trend-modal ADAPTER
   Builds KPI_CFG-shaped entries (day/week/month/quarter series +
   supporting sub-KPIs) from this app's KPI-tile and grid-section
   data, registers them with the ported engine
   (trend-modal-engine.js), then opens the exact same modal used
   by "AI Org Dashboard.html" — same Historical / Store vs Store
   tabs, supporting-KPI sub-charts, comparison sidebar, CSV export.
   ============================================================ */

const KPI_REGISTRY = {};
const SECTION_REGISTRY = {};

const TM_COLOR_HEX = { blue:'#2563eb', green:'#16a34a', red:'#dc2626', orange:'#d97706', purple:'#7c3aed', indigo:'#4338ca' };
const TM_SPARK_TO_HEX = { indigo:'#6366f1', orange:'#f59e0b', teal:'#14b8a6', blue:'#3b82f6', purple:'#a855f7' };

const TM_EMOJI_MAP = {
  'labor $':'💰', 'sales':'🛒', 'waste':'🗑️', 'theo':'📊', 'act. hrs':'⏰', 'ideal hrs':'⏱️',
  'voids':'⚡', 'refunds':'↩️', 'transaction':'🧾', 'fct. sales':'📊', 'ot hours':'⏰', 'ly ot':'📉',
  'act. hrs.':'⏰', 'sch. hrs.':'📅', 'early in':'🌅', 'late out':'🌇', 'act sales':'🛒', 'fct trans':'🧾', 'act trans':'🧾'
};
function tmEmojiFor(label){
  const l = (label || '').toLowerCase();
  for(const key in TM_EMOJI_MAP){ if(l.indexOf(key) !== -1) return TM_EMOJI_MAP[key]; }
  return '📈';
}

function tmParseNum(v){
  if(v==null) return 0;
  const n = parseFloat(String(v).replace(/[,$%]/g,''));
  return isNaN(n) ? 0 : n;
}
function tmUnitOf(v){
  const s = String(v==null ? '' : v);
  if(s.indexOf('$') !== -1) return '$';
  if(s.indexOf('%') !== -1) return '%';
  return '';
}
function tmSeededRand(seedStr){
  let h = 0;
  for(let i=0;i<seedStr.length;i++){ h = (h*31 + seedStr.charCodeAt(i)) >>> 0; }
  return function(){ h = (h*1103515245 + 12345) >>> 0; return (h % 10000)/10000; };
}
function tmGenArr(seed, baseValue, points){
  const rand = tmSeededRand(seed);
  const amp = Math.max(Math.abs(baseValue)*0.24, 0.8);
  let cur = baseValue - amp*0.5;
  const out = [];
  for(let i=0;i<points;i++){
    cur += (rand()-0.42)*amp*0.6;
    out.push(+Math.max(0,cur).toFixed(2));
  }
  out[out.length-1] = +baseValue.toFixed(2);
  return out;
}
/* day:6, week:7, month:4, quarter:13 — matches the ported engine's own label generators */
function tmGenSeries(seed, baseValue){
  return {
    day:     tmGenArr(seed+'-d', baseValue, 6),
    week:    tmGenArr(seed+'-w', baseValue, 7),
    month:   tmGenArr(seed+'-m', baseValue, 4),
    quarter: tmGenArr(seed+'-q', baseValue, 13)
  };
}

/* Build a full KPI_CFG entry — with supporting sub-KPI charts — from one KPI tile */
function tmCfgFromTile(k, seedKey){
  const color = TM_SPARK_TO_HEX[k.spark] || '#2563eb';
  const base = tmParseNum(k.value);
  const series = tmGenSeries(seedKey, base);
  const supColors = ['#5b52d4', '#1D9E75'];
  const supporting = (k.footer && k.footer[0] && k.footer[0][0]) ? k.footer.map((f, i) => {
    const sColor = supColors[i % supColors.length];
    const sSeries = tmGenSeries(seedKey+'-sup'+i, tmParseNum(f[1]));
    return Object.assign({
      key: seedKey+'_sup'+i, label:f[0], icon:tmEmojiFor(f[0]),
      iconBg:sColor+'1A', iconColor:sColor,
      value:f[1], change:k.cur.lw, up:k.cur.lwUp,
      unit:tmUnitOf(f[1]), isCur:tmUnitOf(f[1])==='$'
    }, sSeries);
  }) : [];
  return Object.assign({
    label:k.label, color, unit:tmUnitOf(k.value), isCur:tmUnitOf(k.value)==='$',
    value:k.value, change:k.cur.lw, up:k.cur.lwUp, supporting
  }, series);
}

/* Build a KPI_CFG entry (no supporting sub-charts) from one grid-section row */
function tmCfgFromRow(row, colorHex, seedKey){
  const series = tmGenSeries(seedKey, tmParseNum(row[1]));
  return Object.assign({
    label:row[0], color:colorHex, unit:tmUnitOf(row[1]), isCur:tmUnitOf(row[1])==='$',
    supporting:[]
  }, series);
}

/* ---------------- Global metric catalog (for the "Add Metric" overlay picker) ---------------- */
const TM_DASH_LABELS = { storehealth:'Store Health', compliance:'Compliance', risk:'Risk', timeloss:'Timeloss', dar:'DAR' };
let tmMetricCatalog = null;
function tmBuildMetricCatalog(){
  if(tmMetricCatalog) return tmMetricCatalog;
  const cat = [];
  Object.keys(KPI_REGISTRY).forEach(id => {
    const prefix = id.slice(0, id.lastIndexOf('-'));
    if(!window.getTrendKpiCfg(id)) window.registerTrendKpi(id, tmCfgFromTile(KPI_REGISTRY[id], id));
    const cfg = window.getTrendKpiCfg(id);
    cat.push({ key:id, label:cfg.label, type: cfg.isCur?'$':(cfg.unit==='%'?'%':'number'), dashLabel: TM_DASH_LABELS[prefix]||prefix });
  });
  Object.keys(SECTION_REGISTRY).forEach(sid => {
    const sec = SECTION_REGISTRY[sid];
    const prefix = sid.split('-sec-')[0];
    const colorHex = TM_COLOR_HEX[sec.color] || '#2563eb';
    (sec.rows||[]).forEach((row,i) => {
      const key = sid+'__row'+i;
      if(!window.getTrendKpiCfg(key)) window.registerTrendKpi(key, tmCfgFromRow(row, colorHex, key));
      const cfg = window.getTrendKpiCfg(key);
      cat.push({ key, label:row[0], type: cfg.isCur?'$':(cfg.unit==='%'?'%':'number'), dashLabel:(TM_DASH_LABELS[prefix]||prefix)+' · '+sec.title });
    });
  });
  tmMetricCatalog = cat;
  return cat;
}

/* ---------------- KPI Family → Add Metric picker ----------------
   The Add Metric dropdown on every trend popup (KPI tiles and module rows on
   Store Health, Compliance, Risk, Timeloss and DAR) lists the KPIs of the
   KPI Families the current KPI belongs to — the families an admin manages in
   Settings → KPI Family. A KPI in several families gets the UNION of all of
   them.

   Settings → KPI Family stores families of KPIs Configuration ids
   (kpi-config-data.js). Dashboards show their own labels, so this table ties
   each dashboard KPI label to its KPIs Configuration id. Mapping by id (not
   by name) keeps working when a KPI is renamed in KPIs Configuration.
   A label missing here isn't in any family → it shows no Add Metric options
   and is never offered as one. */
const TM_KPI_FAMILY_ID = {
  'Act vs Fct Sales':'actualVsFcdSalesDlr', 'Act vs Fct Trans.':'actualVsFcdTrans',
  'Act vs Ideal Hrs.':'actVsIdealHrs', 'Act vs Sch Hrs.':'actVsSchHrs', 'Act vs Sch Variance %':'actVsSchPerc',
  'Actual Labor %':'laborPercentRpt', 'Actual OT %':'actualOTPerc', 'Actual Sales':'sales',
  'Average Weekly Premium':'avgWeeklyPremium', 'Break Violations':'brkViolation', 'Cash Over/Short':'cshOverShort',
  'Compensation':'totalComps', 'Early Clock In':'earlyClockIn', 'Financial Loss ($)':'timeLossDollar',
  'Food Cost %':'foodCostPerc', 'Food Cost ($)':'totalFoodCost', 'Forecasted Hours':'fctStaff',
  'Labor %':'laborPercentRpt', 'Labor Hours':'ttlLaborHrs', 'Late Clock Out':'lateClockOut',
  'Late Night Work':'lateNightWork', 'Late Publishing':'latePublishing', 'Manual Edit Rate':'manualEdits',
  'Manual Time Edits':'manualEdits', 'Minor Violations':'minorViolation', 'Mismatch Punches':'missedPunches',
  'Net Sales':'sales', 'No. of Employees Violated Break':'brkViolEmpCount', 'OT Loss':'otLossDollar',
  'OT Violations':'noOfOTViolation', 'Opening Exposure':'timeGapViolCnt', 'Overstaffed Hours':'overStaffedHrs',
  'Paid Break Violations':'paidBrkViol', 'Refund Amount ($)':'refundAmount', 'Refunds/Voids/Comps':'refundAmount',
  'Rest Premium':'restPremium', 'SPLH':'splh', 'Sales Forecast':'fctSales', 'Scheduled Changes':'schChanges',
  'Scheduled Efficiency':'schEfficiency', 'Scheduled Labor %':'schLbrPerc',
  'Scheduled Publication Compliance':'schPublishComp', 'Stockout Alerts':'stockOutAlert',
  'Time Loss (Hrs.)':'timelossHrs', 'Total Unpaid Break Violations':'unPaidBrkViol', 'Transactions':'transCount',
  'Unapproved Shifts':'unApprovedShifts', 'Unauthorized OT':'unauthorizedOtHrs',
  'Understaffed Hours':'underStaffedHrs', 'Unpaid Break Violations':'unPaidBrkViol',
  'Unscheduled Labor':'unScheduledLabor', 'Voids':'totalVoids', 'Waste':'totalWasteCost',
  'Waste Cost ($)':'totalWasteCost'
  // Not mapped yet (no clear KPIs Configuration match): Dropped Shifts, Food Cost Variable, Variance, Violation Rate
};
const TM_KF_FAMILIES_KEY = 'aidash_kpi_families_by_module_v1'; // same store as Settings → KPI Family
function tmSettingsFamilies(){
  try{ const l = JSON.parse(localStorage.getItem(TM_KF_FAMILIES_KEY)); if(Array.isArray(l) && l.length) return l; }catch(e){}
  // Settings not opened yet — same seed Settings uses: one family per KPIs Configuration module
  if(typeof loadKpiConfig !== 'function' || typeof KC_MODULES === 'undefined') return [];
  const cfg = loadKpiConfig();
  return KC_MODULES.map(mod => ({ name: mod, memberKeys: cfg.filter(k => k.module === mod).map(k => k.id) }))
    .filter(f => f.memberKeys.length);
}
function tmKpiLabelOf(key){
  const cfg = window.getTrendKpiCfg && window.getTrendKpiCfg(key);
  if(cfg && cfg.label) return cfg.label;
  const m = tmBuildMetricCatalog().find(x => x.key === key);
  return m ? m.label : null;
}
function tmFamiliesForDashKey(key){
  const id = TM_KPI_FAMILY_ID[tmKpiLabelOf(key)];
  if(!id) return [];
  return tmSettingsFamilies().filter(f => (f.memberKeys || []).indexOf(id) !== -1);
}
// Dashboard metric keys offered by Add Metric — union of every family the KPI is in
function lmFamilyMembersFor(key){
  const fams = tmFamiliesForDashKey(key);
  if(!fams.length) return null;
  const ids = new Set([].concat(...fams.map(f => f.memberKeys || [])));
  return tmBuildMetricCatalog().filter(m => ids.has(TM_KPI_FAMILY_ID[m.label])).map(m => m.key);
}
// Names of the families the KPI belongs to — shown as the "From KPI Family" strip in the picker
function lmFamilyNamesFor(key){
  return tmFamiliesForDashKey(key).map(f => f.name).sort();
}

/* ---------------- Entry points (called from dashboard-render.js) ---------------- */
function openKpiTrend(id){
  const k = KPI_REGISTRY[id];
  if(!k || !window.openLaborModal) return;
  const prefix = id.slice(0, id.lastIndexOf('-'));
  const family = Object.keys(KPI_REGISTRY).filter(x => x.startsWith(prefix+'-'));
  family.forEach(fid => window.registerTrendKpi(fid, tmCfgFromTile(KPI_REGISTRY[fid], fid)));
  window.openLaborModal(id, family, false);
}

function openModuleTrend(sectionId, rowIdx){
  const sec = SECTION_REGISTRY[sectionId];
  if(!sec || !window.openLaborModal) return;
  rowIdx = rowIdx || 0;
  const colorHex = TM_COLOR_HEX[sec.color] || '#2563eb';
  const ids = sec.rows.map((r,i) => sectionId+'__row'+i);
  sec.rows.forEach((row,i) => window.registerTrendKpi(ids[i], tmCfgFromRow(row, colorHex, ids[i])));
  window.openLaborModal(ids[rowIdx], ids, true);
}
