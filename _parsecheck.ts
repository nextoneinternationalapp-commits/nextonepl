import fs from 'fs';
import path from 'path';
import { parseWorkbookForUpload } from './src/lib/flipkart-parser.ts';
const dir='actual_data_test';
const files=fs.readdirSync(dir).filter(f=>/\.(csv|xlsx|xls)$/i.test(f));
(async () => {
for(const f of files){
  const buf=fs.readFileSync(path.join(dir,f));
  const ab=buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength);
  const file=new File([ab], f);
  try{
    const p=await parseWorkbookForUpload(file);
    console.log(JSON.stringify({file:f, type:p.uploadType, rows:p.rowCount, sheet:p.sheetName, orders:p.orders?.length||0, salesOrders:p.salesOrders?.length||0, settlements:p.settlements?.length||0, ads:p.ads?.length||0, costs:p.costs?.length||0}));
  }catch(e){
    console.log(JSON.stringify({file:f, error:String(e && e.message || e)}));
  }
}
})();
