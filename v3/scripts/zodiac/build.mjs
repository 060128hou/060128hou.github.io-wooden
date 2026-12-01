import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { gzipSync } from 'node:zlib';
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { assetDirectory, databaseFile, publishCatalog } from './catalog.mjs';
import { carve } from './solid.mjs';
import { animalsOne } from './animals-one.mjs';
import { animalsTwo } from './animals-two.mjs';
import { animalsThree } from './animals-three.mjs';

const sculpts={...animalsOne,...animalsTwo,...animalsThree};
const padded=(buffer,padding=0)=>Buffer.concat([buffer,Buffer.alloc((4-buffer.length%4)%4,padding)]);
function makeGlb(row, {vertices,indices,sample}) {
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(vertices,3));
  geometry.setIndex(new BufferAttribute(indices,1));
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const normals=geometry.getAttribute('normal').array;
  const min=geometry.boundingBox.min.toArray(), max=geometry.boundingBox.max.toArray();
  const size=max.map((v,k)=>v-min[k]), scale=row.span_mm/Math.max(...size);
  const positions=new Float32Array(vertices.length), colors=new Uint8Array(vertices.length/3*4);
  for(let i=0;i<vertices.length/3;i++){
    const p=i*3, x=vertices[p],y=vertices[p+1],z=vertices[p+2];
    const nx=normals[p],ny=normals[p+1],nz=normals[p+2];
    let shade=1;
    for(const [reach,weight] of [[.06,.19],[.14,.19],[.21,.16]]){
      const d=sample(x+nx*reach,y+ny*reach,z+nz*reach);
      shade-=weight*Math.max(0,Math.min(1,1-d/reach));
    }
    for(let k=0;k<3;k++){
      const center=k===1?min[k]:(min[k]+max[k])/2;
      // glTF uses metres; keep the catalogue dimensions in millimetres.
      positions[p+k]=(vertices[p+k]-center)*scale/1000;
      colors[i*4+k]=Math.round(shade*255);
    }
    colors[i*4+3]=255;
  }
  const index=vertices.length/3<65536?Uint16Array.from(indices):indices;
  const arrays=[positions,normals,colors,index];
  let bytes=0;
  const bufferViews=arrays.map((a,i)=>{
    const v={buffer:0,byteOffset:bytes,byteLength:a.byteLength,target:i===3?34963:34962};
    bytes+=(a.byteLength+3)&~3;
    return v;
  });
  const dim=size.map(v=>v*scale/1000);
  const doc={
    asset:{version:'2.0',generator:'千年木艺 · 生肖圆雕'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0,name:row.title}],meshes:[{name:row.title,primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
    materials:[{name:row.material,pbrMetallicRoughness:{baseColorFactor:[...new Color(row.color).toArray(),1],roughnessFactor:.65,metallicFactor:0}}],
    buffers:[{byteLength:bytes}],bufferViews,accessors:[
      {bufferView:0,componentType:5126,count:positions.length/3,type:'VEC3',min:[-dim[0]/2,0,-dim[2]/2],max:[dim[0]/2,dim[1],dim[2]/2]},
      {bufferView:1,componentType:5126,count:normals.length/3,type:'VEC3'},
      {bufferView:2,componentType:5121,normalized:true,count:colors.length/4,type:'VEC4'},
      {bufferView:3,componentType:index instanceof Uint16Array?5123:5125,count:index.length,type:'SCALAR'}
    ]
  };
  const json=padded(Buffer.from(JSON.stringify(doc)),32), bin=Buffer.concat(arrays.map(a=>padded(Buffer.from(a.buffer,a.byteOffset,a.byteLength))));
  const header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+bin.length,8);
  header.writeUInt32LE(json.length,12);header.write('JSON',16);
  binHeader.writeUInt32LE(bin.length);binHeader.write('BIN\0',4,4,'ascii');
  return {buffer:Buffer.concat([header,json,binHeader,bin]),millimetres:dim.map(n=>n*1000),triangles:index.length/3};
}

mkdirSync(assetDirectory,{recursive:true});
mkdirSync(dirname(databaseFile),{recursive:true});
const db=new DatabaseSync(':memory:');
try {
  db.exec(readFileSync(new URL('catalog.sql',import.meta.url),'utf8'));
  const rows=db.prepare('SELECT c.*,m.color FROM carving c JOIN material m ON m.name=c.material ORDER BY c.slot').all();
  const put=db.prepare('INSERT INTO model_file VALUES (?,?,?,?,?,?)');
  for(const row of rows){
    try {
      const {buffer,millimetres,triangles}=makeGlb(row,await carve(sculpts[row.slug]));
      const packed=gzipSync(buffer,{level:9});
      writeFileSync(new URL(row.slug+'.glb.gz',assetDirectory),packed);
      put.run(row.slug,millimetres[0],millimetres[2],millimetres[1],'/assets/zodiac/'+row.slug+'.glb.gz','/assets/zodiac/'+row.slug+'.webp');
      console.log(row.slug,triangles+' triangles',packed.length+' bytes');
    } catch(error) {throw new Error('Failed to carve '+row.slug,{cause:error});}
  }
  const staging=databaseFile+'.'+process.pid+'.tmp';
  db.prepare('VACUUM INTO ?').run(staging);
  renameSync(staging,databaseFile);
} finally {db.close();}
publishCatalog();
