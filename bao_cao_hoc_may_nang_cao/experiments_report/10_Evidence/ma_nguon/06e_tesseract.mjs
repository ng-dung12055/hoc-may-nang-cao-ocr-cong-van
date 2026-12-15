// Tesseract 5 (tesseract.js, vie.traineddata) tren anh dong. node 06e_tesseract.mjs <repo> <thu_muc_anh> <dong.json> <ra.json> [langPath]
import {createRequire} from "node:module"; import {readFile,writeFile} from "node:fs/promises"; import path from "node:path";
const [,,R,A,DS,RA,LP]=process.argv; const {createWorker,OEM,PSM}=createRequire(path.join(R,"package.json"))("tesseract.js");
const D=JSON.parse(await readFile(DS,"utf8")),ra=new Array(D.length); let i=0; const t0=Date.now();
await Promise.all([0,1,2].map(async()=>{const w=await createWorker("vie",OEM.LSTM_ONLY,{langPath:LP,gzip:true,cacheMethod:"none"}); await w.setParameters({tessedit_pageseg_mode:PSM.SINGLE_LINE});
  while(i<D.length){const k=i++; const t=Date.now(); const r=await w.recognize(path.join(A,D[k].anh)); ra[k]={anh:D[k].anh,doc:r.data.text.normalize("NFC").replace(/\s+/g," ").trim(),ms:Date.now()-t}; if(k%300===0)console.log(k);} await w.terminate();}));
await writeFile(RA,JSON.stringify({ten:"tesseract",giay:(Date.now()-t0)/1000,ms_moi_dong:ra.reduce((a,b)=>a+b.ms,0)/ra.length,may:"CPU",dong:ra}));
