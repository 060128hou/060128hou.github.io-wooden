declare const __WOOD_STATIC__: boolean;

// The normal server build keeps cloud services; Pages builds have no backend.
export const STATIC_SITE = typeof __WOOD_STATIC__ !== 'undefined' && __WOOD_STATIC__;
// Static deployments can live at a custom-domain root or in a Pages project directory.
export const SITE_BASE = STATIC_SITE && typeof document !== 'undefined'
 ? new URL('.', document.baseURI).pathname
 : '/';
function metaSetting(name:string) {
 return typeof document==='undefined'?'':document.querySelector<HTMLMetaElement>('meta[name="'+name+'"]')?.content.trim()||'';
}

export function imageAPIBase(){
 const value=metaSetting('wood-image-api');
 return /^\/[a-z\d/_-]+$/i.test(value)&&!value.startsWith('//')?value.replace(/\/+$/,''):'';
}

export function archiveService(){
 const value=metaSetting('wood-archive-service');
 if(!value)return '';
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.origin:'';}catch{return '';}
}

export function siteURL(value:string){
 if(/^(?:[a-z]+:|\/\/|#)/i.test(value))return value;
 if(SITE_BASE!=='/'&&value.startsWith(SITE_BASE))return value;
 return SITE_BASE+value.replace(/^\/+/, '');
}

export function offlineSession(){return {user:null,staff:false,aiReady:false};}

export function accountURL(action:'login'|'logout',returnTo='/'){
 return siteURL('/account/'+action)+'?return_to='+encodeURIComponent(returnTo);
}
