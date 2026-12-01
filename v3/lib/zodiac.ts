import {siteURL} from './site-runtime';
export type Carving={
  id:string;slot:number;branch:string;animal:string;title:string;wood:string;description:string;
  time:string;size:number[];blank:number[];model:string;cover:string;
};
let request:Promise<Carving[]>|undefined;
export function loadCarvings():Promise<Carving[]> {
  if(!request)request=fetch(siteURL('/assets/zodiac/catalog.json')).then(async r=>{
    if(!r.ok)throw new Error('木雕目录暂时无法读取');
    const data=await r.json() as {version:number;items:Carving[]};
    if(data.version!==1||data.items?.length!==12||data.items.some((item,i)=>item.slot!==i||!item.model||!item.cover))throw new Error('木雕目录不完整');
    return data.items;
  }).catch(error=>{request=undefined;throw error;});
  return request;
}
