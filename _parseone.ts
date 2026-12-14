import fs from 'fs';
import { parseWorkbookForUpload } from './src/lib/flipkart-parser.ts';
(async()=>{
const f='actual_data_test/sc815tcoafg.csv';
const buf=fs.readFileSync(f);
const ab=buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength);
const file=new File([ab], f);
try{
  const p=await parseWorkbookForUpload(file);
  console.log(JSON.stringify({type:p.uploadType, rows:p.rowCount, sheet:p.sheetName, orders:p.orders?.length||0, salesOrders:p.salesOrders?.length||0, settlements:p.settlements?.length||0, ads:p.ads?.length||0, costs:p.costs?.length||0}));
}catch(e){
  console.log(e && e.stack || e);
}
})();
