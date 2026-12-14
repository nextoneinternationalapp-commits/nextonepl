import fs from 'fs';
import { parseWorkbookForUpload, detectUploadType } from './src/lib/flipkart-parser.ts';
const dir='actual_data_test';
const files=fs.readdirSync(dir).filter(f=>/\.(csv|xlsx|xls)$/i.test(f));
(async () => {
for(const f of files){
  const buf=fs.readFileSync(dir+'/'+f);
  const ab=buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength);
  try{
    const type = detectUploadType(f, []); // rough, but parse will still work if we pass guessed type; better detect from content
    // detect from workbook headers
    const XLSX = await import('xlsx');
    let wb;
    try { wb = XLSX.read(ab, {type:'array'}); } catch { wb = XLSX.read(buf.toString('utf8'), {type:'string'}); }
    const first = wb.Sheets[wb.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(first,{header:1,defval:''});
    // find header row
    let headerRow = [];
    for (let i=0;i<Math.min(12,rows.length);i++){ const r=(rows[i]||[]).map(x=>String(x||'').trim()).filter(Boolean); if(r.length>headerRow.length) headerRow=r; }
    const detected = detectUploadType(f, headerRow);
    const p = parseWorkbookForUpload(ab, detected, f);
    console.log(JSON.stringify({file:f, detected, rows:p.rowCount, sheet:p.sheetName, orders:p.orders?.length||0, salesOrders:p.salesOrders?.length||0, settlements:p.settlements?.length||0, ads:p.ads?.length||0, costs:p.costs?.length||0}));
  }catch(e){
    console.log(JSON.stringify({file:f, error:String(e && e.message || e), stack:String(e&&e.stack||'').split('\n').slice(0,2).join('|')}));
  }
}
})();
