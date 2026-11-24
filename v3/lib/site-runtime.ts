declare const __WOOD_STATIC__: boolean;

// The normal server build keeps cloud services; Pages builds have no backend.
export const STATIC_SITE = typeof __WOOD_STATIC__ !== 'undefined' && __WOOD_STATIC__;
// Static deployments can live at a custom-domain root or in a Pages project directory.
export const SITE_BASE = STATIC_SITE && typeof document !== 'undefined'
 ? new URL('.', document.baseURI).pathname
 : '/';
export const ONLINE_SITE='https://qian-nian-wood-workshop.easyjay70.chatgpt.site';

export function siteURL(value:string){
 if(/^(?:[a-z]+:|\/\/|#)/i.test(value))return value;
 if(SITE_BASE!=='/'&&value.startsWith(SITE_BASE))return value;
 return SITE_BASE+value.replace(/^\/+/, '');
}

export function offlineSession(){return {user:null,staff:false,aiReady:false};}
