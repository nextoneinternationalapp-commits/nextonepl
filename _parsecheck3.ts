import fs from 'fs';
import { parseWorkbookForUpload, inferReportMeta } from './src/lib/flipkart-parser.ts';
const dir='actual_data_test';
const files=fs.readdirSync(dir).filter(f=>/\.(csv|xlsx|xls)$/i.test(f));
(async () => {
for(const f of files){
  const buf=fs.readFileSync(dir+'/'+f);
  // mimic browser File.arrayBuffer() => ArrayBuffer
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength);
  try{
    // detect type by name like UI does roughly? but easier: try both common types
    // use detectUploadTypeFromWorkbook by going through workbook
    const XLSX = await import('xlsx');
    let wb;
    try { wb = XLSX.read(ab, {type:'array'}); }
    catch { wb = XLSX.read(buf.toString('utf8'), {type:'string'}); }
    const firstName = wb.SheetNames.find(n=>!/help/i.test(n)) || wb.SheetNames[0];
    const first = wb.Sheets[firstName];
    const rows = XLSX.utils.sheet_to_json(first,{header:1,defval:''});
    // pick header row
    let headerRow = [];
    for (let i=0;i<Math.min(12,rows.length);i++){ const r=(rows[i]||[]).map(x=>String(x||'').trim()).filter(Boolean); if(r.length>=2 && r.length>headerRow.length) headerRow=r; }
    // determine type manually
    const h = headerRow.map(x=>x.toLowerCase());
    let detected = 'orders';
    if (h.some(x=>x.includes('banner spend')||x.includes('ad spend')||x.includes('campaign'))) detected='ads';
    else if (h.some(x=>x.includes('product cost')||x.includes('packaging cost'))) detected='cost_sheet';
    else if (h.some(x=>x.includes('settlement')||x.includes('neft')||x.includes('marketplace fee')||x.includes('commission fee')||x.includes('order item value'))) detected='payments';
    else if (h.some(x=>x.includes('order item id'))) detected='orders';
    const p = parseWorkbookForUpload(ab, detected as any, f);
    const meta = inferReportMeta(p as any);
    console.log(JSON.stringify({file:f, detected, rows:p.rowCount, sheet:(p.sheetName||'').slice(0,40), orders:p.orders?.length||0, salesOrders:p.salesOrders?.length||0, settlements:p.settlements?.length||0, ads:p.ads?.length||0, costs:p.costs?.length||0, months:meta.months}));
  }catch(e){
    console.log(JSON.stringify({file:f, error:String(e && e.message || e)}));
  }
}
})();
