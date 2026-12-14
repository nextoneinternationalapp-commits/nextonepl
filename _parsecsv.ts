import fs from 'fs';
import * as XLSX from 'xlsx';
const f='actual_data_test/sc815tcoafg.csv';
const buf=fs.readFileSync(f);
// try as string
try{
  const text = buf.toString('utf8');
  const wb = XLSX.read(text, { type:'string' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, {header:1, defval:''});
  console.log('ok rows', rows.length, 'first', JSON.stringify(rows[0]).slice(0,120));
}catch(e){
  console.log('err', e && e.stack || e);
}
