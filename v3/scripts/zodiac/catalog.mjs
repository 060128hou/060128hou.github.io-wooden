import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { publicFiles } from '../public-files.mjs';

export const databaseFile = fileURLToPath(new URL('../../data/zodiac.sqlite', import.meta.url));
export const assetDirectory = new URL('assets/zodiac/', publicFiles);

export function publishCatalog() {
  const db = new DatabaseSync(databaseFile, {readOnly:true});
  try {
    const records = db.prepare(`SELECT c.slot,c.slug,c.branch,c.animal,c.title,c.material,c.description,
       f.length_mm,f.width_mm,f.height_mm,f.model_path,f.cover_path
       FROM carving c JOIN model_file f USING (slug) ORDER BY c.slot`).all();
    if (records.length !== 12 || records.some((r,i)=>r.slot!==i)) throw new Error('The zodiac dial requires twelve consecutive records');
    const items = records.map(r => {
      const size = [r.length_mm,r.width_mm,r.height_mm].map(n=>Math.round(n));
      const hour = n=>String((n+24)%24).padStart(2,'0')+':00';
      return {
        id:r.slug,slot:r.slot,branch:r.branch,animal:r.animal,title:r.title,wood:r.material,
        time:hour(r.slot*2-1)+'–'+hour(r.slot*2+1),description:r.description,
        size,blank:[r.length_mm,r.width_mm,r.height_mm].map(n=>Math.ceil((n+6)/5)*5),
        model:r.model_path,cover:r.cover_path
      };
    });
    mkdirSync(assetDirectory,{recursive:true});
    writeFileSync(new URL('catalog.json',assetDirectory),JSON.stringify({version:1,items})+'\n');
  } finally { db.close(); }
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) publishCatalog();
