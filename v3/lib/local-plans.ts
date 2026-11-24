import {Design,validateDesign} from './workshop';

export type LocalPlan={id:string;title:string;document:Design;thumbnail:string;createdAt:string;request?:string};
let connection:Promise<IDBDatabase>|undefined;
function database(){
 if(!connection)connection=new Promise<IDBDatabase>((resolve,reject)=>{
  const open=indexedDB.open('wood-workshop-plans',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('plans',{keyPath:'id'});
  open.onsuccess=()=>{open.result.onversionchange=()=>{open.result.close();connection=undefined;};resolve(open.result);};
  open.onerror=()=>reject(new Error('此浏览器无法保存作品，请导出方案文件备份。'));
  open.onblocked=()=>reject(new Error('请关闭此网站的其他标签页后重试保存。'));
 }).catch(e=>{connection=undefined;throw e;});
 return connection;
}
async function execute<T>(mode:IDBTransactionMode,operation:(store:IDBObjectStore)=>IDBRequest<T>){
 const db=await database();return new Promise<T>((resolve,reject)=>{
  const tx=db.transaction('plans',mode),request=operation(tx.objectStore('plans'));let result:T;
  request.onsuccess=()=>{result=request.result;};
  tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(new Error('本机保存未完成，可能是存储空间不足；请导出方案备份。'));
 });
}
export async function saveLocalPlan(document:Design,thumbnail='',request?:string){
 const design=validateDesign(document);
 const item:LocalPlan={id:crypto.randomUUID(),title:design.title,document:design,thumbnail:thumbnail.startsWith('data:image/png;base64,')&&thumbnail.length<1500000?thumbnail:'',createdAt:new Date().toISOString(),...(request?{request:request.slice(0,3000)}:{})};
 await execute('readwrite',s=>s.put(item));return item;
}
export async function listLocalPlans(){return (await execute<LocalPlan[]>('readonly',s=>s.getAll())).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));}
export async function deleteLocalPlan(id:string){await execute('readwrite',s=>s.delete(id));}
