import fs from 'fs';
import * as XLSX from 'xlsx';
const f='actual_data_test/454792ce-15b1-4f1a-8019-34ea379aecab_1796810537000.xlsx';
const buf=fs.readFileSync(f);
try{
  const wb = XLSX.read(buf, { type:'buffer' });
  console.log('ok sheets', wb.SheetNames);
}catch(e){
  console.log('err', e && e.message);
}
try{
  const wb = XLSX.read(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength), { type:'array' });
  console.log('ok2 sheets', wb.SheetNames);
}catch(e){
  console.log('err2', e && e.message);
}
