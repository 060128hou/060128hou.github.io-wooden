'use client';
import {useEffect,useRef,useState} from 'react';
import {Download,FileText,MessageCircle,Upload,X} from 'lucide-react';
import type {Design} from '@/lib/workshop';
import {validateDesign} from '@/lib/workshop';
import {LocalPlan,deleteLocalPlan,listLocalPlans,saveLocalPlan} from '@/lib/local-plans';
import {archiveService,siteURL} from '@/lib/site-runtime';

const download=(name:string,value:unknown)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
type Notify=(message:string)=>void;
export function LocalSavedDesigns({open,notify}:{open:(d:Design)=>void;notify:Notify}){
 const archive=archiveService();
 const [items,setItems]=useState<LocalPlan[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');const input=useRef<HTMLInputElement>(null);
 const refresh=async()=>{try{setItems(await listLocalPlans());setError('');}catch(e){setError((e as Error).message);}finally{setLoading(false);}};
 useEffect(()=>{void refresh();},[]);
 return <main className="saved-page section local-page"><div className="section-heading"><div><div className="eyebrow">此设备的作品集</div><h1>留住每一次推敲。</h1></div><button className="button" onClick={()=>input.current?.click()}><Upload size={17}/> 导入方案文件</button></div><p className="section-description">无需登录。作品保存在当前浏览器；更换设备或清理浏览器前，请导出文件备份。可以把方案文件分享给别人，再从这里导入。</p><input ref={input} hidden type="file" accept=".json,application/json" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>2000000)throw Error('方案文件过大');const value=JSON.parse(await file.text()),d=validateDesign(value.document||value.design||value);await saveLocalPlan(d);await refresh();open(d);notify('方案已导入，并保存在此设备。');}catch(error){notify((error as Error).message);}e.target.value='';}}/>{error&&<p className="form-error" role="alert">{error}</p>}<div className="saved-grid">{items.map(item=><article className="saved-card" key={item.id}><button className="saved-picture" onClick={()=>open(item.document)} aria-label={'打开'+item.title}>{item.thumbnail?<img src={item.thumbnail} alt={item.title}/>:<span>木</span>}</button><div className="saved-caption"><small>{new Date(item.createdAt).toLocaleString('zh-CN')} · {item.request?'咨询草稿 · 未发送':'保存在本机'}</small><h3>{item.title}</h3>{item.request&&<p className="local-request">{item.request}</p>}<div><button className="text-button" onClick={()=>download(item.title+'.json',item.request?{document:item.document,request:item.request,status:'待人工确认（未发送）'}:item.document)}><Download size={15}/> 导出文件</button><button className="text-button muted" onClick={async()=>{if(!confirm('删除这份本机快照？已导出的文件不会受影响。'))return;try{await deleteLocalPlan(item.id);await refresh();}catch(e){notify((e as Error).message);}}}>删除</button></div></div></article>)}</div>{!items.length&&!error&&<div className="empty-state"><FileText size={36}/><h2>{loading?'正在读取本机作品…':'还没有保存的作品'}</h2><p>在模型页或自由搭建区点击“保存到本机”。</p><a className="button primary" href={siteURL('/?view=teaching')}>浏览三维模型</a></div>}{archive&&<p className="local-online-note">此前保存的云端作品可在<a href={archive+'/?view=mine'} target="_blank" rel="noreferrer">云端作品集</a>查看。</p>}</main>;
}

export function LocalConsult({design,thumbnail,notify,close}:{design:Design;thumbnail:string;notify:Notify;close:()=>void}){
 const [message,setMessage]=useState('我想了解这份方案的尺寸、用材和定制价格。'),[busy,setBusy]=useState(false);
 return <div className="drawer-backdrop" onClick={close}><aside className="consult-drawer local-page" role="dialog" aria-label="准备咨询方案" onClick={e=>e.stopPropagation()}><div className="drawer-title"><div className="service-emblem"><MessageCircle size={22}/></div><div><h2>准备好，再与工坊聊。</h2><p>咨询资料 · 待人工确认</p></div><button className="icon-btn" aria-label="关闭客服" onClick={close}><X/></button></div><div className="drawer-body"><div className="local-service-note"><strong>此入口暂未接通在线客服</strong><p>这里不会发送消息。请保存或导出模型与需求，交给工坊工作人员确认。</p></div><div className="snapshot-card">{thumbnail&&<img src={thumbnail} alt="当前方案预览"/>}<div><h3>{design.title}</h3><p>{design.catalog?'三维模型方案':design.pieces.length+' 个搭建模块'}</p></div></div><label className="field">希望与工坊确认的内容<textarea aria-label="咨询需求" rows={5} maxLength={3000} value={message} onChange={e=>setMessage(e.target.value)}/></label><button className="button primary wide" onClick={()=>download(design.title+'-咨询资料.json',{document:design,request:message,status:'待人工确认（未发送）',createdAt:new Date().toISOString()})}><Download size={17}/> 导出咨询资料</button><button className="button wide local-save-request" disabled={busy} onClick={async()=>{setBusy(true);try{await saveLocalPlan(design,thumbnail,message);notify('咨询草稿已保存在本机，尚未发送给工坊。');close();}catch(e){notify((e as Error).message);}finally{setBusy(false);}}}>{busy?'正在保存…':'保存咨询草稿'}</button><p className="hint">保存后可在“我的方案”找到。清理浏览器数据会删除本机记录，请及时导出备份。</p></div></aside></div>;
}

export function LocalServiceNotice({kind}:{kind:'share'|'staff'}){
 const archive=archiveService();
 const search=typeof location==='undefined'?'':location.search;
 return <main className="empty-state section local-page"><h1>{kind==='share'?'这是一份在线方案链接':'在线接待工作台'}</h1><p>此入口提供模型浏览与本机作品保存。{kind==='share'?'这份云端快照仍存放在原在线站。':'客服会话和人工报价仍保留在原在线站。'}</p>{archive&&<a className="button" href={archive+'/'+search} target="_blank" rel="noreferrer">打开云端服务</a>}<p>如果原在线站暂时无法访问，可以先浏览模型或导入已导出的方案文件。</p><a className="text-button" href={siteURL('/?view=teaching')}>浏览三维模型</a></main>;
}
