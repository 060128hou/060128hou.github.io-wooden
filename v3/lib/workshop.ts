import teachingCatalogData from './teaching.catalog.json' with {type:'json'};
import {bracketCap, bracketFoot, fullFace, roofFeet} from './pavilion-seats.mjs';
const teachingIds=new Set(teachingCatalogData.map(m=>'teaching-'+m.id));
const teachingStepCounts=new Map(teachingCatalogData.map(m=>['teaching-'+m.id,m.stepCount]));
export type V3=[number,number,number];
export type Kind='base'|'column'|'beam'|'panel'|'board'|'bracket'|'roof';
export type Face='front'|'back'|'left'|'right'|'top';
export type Ornament={id:string;pattern:string;face:Face;size:number;rotation:number;u:number;v:number};
export type Piece={id:string;kind:Kind;name:string;position:V3;size:V3;rotation:number;patterns:Ornament[]};
export const partCode=(p:Piece)=>'M-'+p.id.replaceAll('-','').slice(0,6).toUpperCase();
export type Design={version:3;title:string;material:'oak'|'walnut'|'cedar';pieces:Piece[];notes:string;catalog?:string;catalogState?:{scale:number;step:number}};
export type Pattern={id:string;name:string;category:string;url:string;thumbnail:string;width:number;height:number;depth:number};
export type CatalogModel={id:string;title:string;subtitle:string;type:string;compressedUrl:string;size:V3;triangleCount:number;groups:{id:string;name:string;node:string}[]};
export const MODULES:Record<Kind,{name:string;size:V3;description:string;mark:string}>={
 base:{name:'木台座',size:[320,16,240],description:'作品的起点，提供连续的承托面',mark:'▱'},
 column:{name:'方柱',size:[20,100,20],description:'垂直承托，可接斗拱或横梁',mark:'▥'},
 bracket:{name:'斗拱模块',size:[48,32,38],description:'预装柱头斗拱，底斗对正柱心，上方平枋承托横梁',mark:'♜'},
 beam:{name:'横梁',size:[244,18,24],description:'两端分别落在承托构件上',mark:'▬'},
 panel:{name:'装饰屏板',size:[180,80,10],description:'适合添加平面纹饰',mark:'▣'},
 board:{name:'层板',size:[240,12,170],description:'需要至少两处独立承托',mark:'▰'},
 roof:{name:'双坡顶模块',size:[290,45,220],description:'两榀屋架共有四个落脚点，分别落在两侧承托面上',mark:'⌂'},
};
export const FACE_NAMES:Record<Face,string>={front:'正面',back:'背面',left:'左面',right:'右面',top:'顶面'};
export const MATERIALS={oak:{name:'原木 · 白蜡',color:'#c5a06b'},walnut:{name:'深色 · 胡桃',color:'#78503a'},cedar:{name:'暖色 · 杉木',color:'#ba7548'}};
export const uid=()=>crypto.randomUUID();
export const clone=<T,>(v:T):T=>JSON.parse(JSON.stringify(v));
export function makePiece(kind:Kind,position?:V3):Piece{return {id:uid(),kind,name:MODULES[kind].name,size:[...MODULES[kind].size],position:position||[0,MODULES[kind].size[1]/2,0],rotation:0,patterns:[]};}
export function preset(type='pavilion'):Design{
 const d:Design={version:3,title:type==='empty'?'我的木作':type==='screen'?'一扇花窗':'四柱小亭',material:'oak',pieces:[],notes:''};
 if(type==='empty')return d;
 const base=makePiece('base');d.pieces.push(base);
 if(type==='screen'){const panel=makePiece('panel',[0,56,0]);panel.size=[210,80,12];d.pieces.push(panel);return d;}
 const roof=makePiece('roof'),beamRows=new Set<number>();
 const columnTop=base.size[1]+MODULES.column.size[1],bracketTop=columnTop+MODULES.bracket.size[1];
 for(const foot of roofFeet){
  const x=foot.x*roof.size[0],z=foot.z*roof.size[2];
  d.pieces.push(makePiece('column',[x,columnTop-MODULES.column.size[1]/2,z]));
  d.pieces.push(makePiece('bracket',[x,columnTop+MODULES.bracket.size[1]/2,z]));
  beamRows.add(z);
 }
 for(const z of beamRows)d.pieces.push(makePiece('beam',[0,bracketTop+MODULES.beam.size[1]/2,z]));
 roof.position[1]=bracketTop+MODULES.beam.size[1]+roof.size[1]/2;
 d.pieces.push(roof);return d;
}
export function bounds(p:Piece){const r=((p.rotation%180)+180)%180;const s:V3=r===90?[p.size[2],p.size[1],p.size[0]]:[...p.size];return {min:p.position.map((x,k)=>x-s[k]/2)as V3,max:p.position.map((x,k)=>x+s[k]/2)as V3,size:s};}
function overlap(a:ReturnType<typeof bounds>,b:ReturnType<typeof bounds>,epsilon=.7){return [0,1,2].every(k=>Math.min(a.max[k],b.max[k])-Math.max(a.min[k],b.min[k])>epsilon);}
function covers(box:ReturnType<typeof bounds>,x:number,z:number,margin=1){return x>=box.min[0]-margin&&x<=box.max[0]+margin&&z>=box.min[2]-margin&&z<=box.max[2]+margin;}
type Patch=typeof fullFace;
const contactTolerance=.35;
const missingSeat:Partial<Record<Kind,string>>={
 column:'柱脚需完整落在下方承托面上',
 bracket:'底斗需完整落座，安装在柱上时需对正柱心',beam:'两端需分别落在下方的平整承托面上',
 roof:'两侧共四个落脚点都需坐实，请核对檐梁的间距、高度和朝向',board:'需要两处独立承托'
};
const placementCheck:Partial<Record<Kind,string>>={
 base:'台座平放，核对方向与编号。',bracket:'底斗对正下方承托中心，放平斗拱，使顶部承托面朝上。',
 beam:'让横梁两端同时落座，核对梁底与两处承托面的接触。',roof:'沿箭头落下屋顶，逐一核对两榀屋架的四个落脚点。'
};
function worldPatch(piece:Piece,local:Patch):Patch {
 const angle=piece.rotation*Math.PI/180,cos=Math.round(Math.cos(angle)),sin=Math.round(Math.sin(angle));
 const [w,,d]=piece.size,x=local.x*w,z=local.z*d;
 return {x:piece.position[0]+cos*x+sin*z,z:piece.position[2]-sin*x+cos*z,
  width:cos!==0?local.width*w:local.depth*d,depth:cos!==0?local.depth*d:local.width*w};
}
function upperFace(piece:Piece){return worldPatch(piece,piece.kind==='bracket'?bracketCap:fullFace);}
function carries(surface:Patch,foot:Patch){
 return Math.abs(surface.x-foot.x)+foot.width/2<=surface.width/2+contactTolerance
  && Math.abs(surface.z-foot.z)+foot.depth/2<=surface.depth/2+contactTolerance;
}
function landingPatches(p:Piece):Patch[] {
 if(p.kind==='column')return [worldPatch(p,fullFace)];
 if(p.kind==='bracket')return [worldPatch(p,bracketFoot)];
 if(p.kind==='roof')return roofFeet.map(foot=>worldPatch(p,foot));
 if(p.kind==='beam'){
  const [length,,depth]=p.size,inset=Math.min(length/4,depth/2);
  const width=Math.min(inset,depth*.45)/length;
  return [-1,1].map(side=>worldPatch(p,{x:side*(.5-inset/length),z:0,width,depth:.55}));
 }
 return [];
}
function seatedSupports(p:Piece,patches:Patch[],possible:Piece[]):Piece[] {
 const choices=patches.map(foot=>possible.filter(q=>{
  if(!carries(upperFace(q),foot))return false;
  if(p.kind!=='bracket'||q.kind!=='column')return true;
  const tolerance=Math.max(contactTolerance,Math.min(foot.width,foot.depth)*.08);
  return Math.abs(q.position[0]-foot.x)<=tolerance&&Math.abs(q.position[2]-foot.z)<=tolerance;
 }));
 if(choices.some(list=>!list.length))return [];
 // Resolve the most constrained landing first when two support surfaces overlap.
 const supports:Piece[]=[];
 for(const candidates of choices.sort((a,b)=>a.length-b.length)){
  const next=candidates.find(q=>!supports.includes(q));
  if(next)supports.push(next);
 }
 return patches.length>1&&supports.length<2?[]:supports;
}
export type AssemblyStep={pieceId:string;label:string;supports:string[];direction:V3;from:V3;to:V3;check:string};
export type Assembly={valid:boolean;steps:AssemblyStep[];issues:{id:string;message:string}[];supportMap:Record<string,string[]>};
export function planAssembly(design:Design):Assembly{
 const pieces=design.pieces,issues:Assembly['issues']=[],supportMap:Record<string,string[]>={};
 if(!pieces.length)return {valid:false,steps:[],issues:[{id:'empty',message:'先放置一块木台座，再加入构件。'}],supportMap};
 if(pieces.length>80)issues.push({id:'limit',message:'单件作品最多支持 80 个模块，请拆分作品。'});
 const ids=new Set<string>();
 for(const p of pieces){
  if(ids.has(p.id))issues.push({id:p.id,message:'存在重复的构件编号，请重新导入方案。'});ids.add(p.id);
  if(!Object.hasOwn(MODULES,p.kind)||p.size.some(n=>!Number.isFinite(n)||n<6||n>800)||p.position.some(n=>!Number.isFinite(n)||Math.abs(n)>1500)||!Number.isFinite(p.rotation)||p.rotation%90!==0){issues.push({id:p.id,message:`${p.name} 的尺寸或朝向超出桌面模块范围。`});continue;}
  const box=bounds(p),foot=box.min[1];
  if(foot<-.7)issues.push({id:p.id,message:`${p.name} 低于台面，请上移。`});
  if(p.kind==='base'&&Math.abs(foot)<.7){supportMap[p.id]=[];continue;}
  const patches=landingPatches(p);
  const possible=pieces.filter(q=>q.id!==p.id&&q.kind!=='roof'&&Math.abs(bounds(q).max[1]-foot)<(patches.length?contactTolerance:.8)&&overlapXZ(box,bounds(q))).sort((a,b)=>a.id.localeCompare(b.id));
  let supports:Piece[]=[];
  if(patches.length){
   supports=seatedSupports(p,patches,possible);
  }else if(p.kind==='board'){
   supports=possible.filter(q=>covers(box,q.position[0],q.position[2],-3));
   if(supports.length<2||!supports.some(q=>Math.hypot(q.position[0]-supports[0].position[0],q.position[2]-supports[0].position[2])>20))supports=[];
  }else supports=possible.filter(q=>carries(upperFace(q),{x:p.position[0],z:p.position[2],width:0,depth:0})).slice(0,1);
  supportMap[p.id]=supports.map(q=>q.id);
  if(!supports.length)issues.push({id:p.id,message:`${p.name}${missingSeat[p.kind]||'尚未对准下方承托面'}。`});
 }
 for(let i=0;i<pieces.length;i++)for(let j=i+1;j<pieces.length;j++)if(overlap(bounds(pieces[i]),bounds(pieces[j])))issues.push({id:pieces[i].id,message:`${pieces[i].name} 与 ${pieces[j].name} 重叠，请调整位置。`});
 const remaining=[...pieces].sort((a,b)=>bounds(a).min[1]-bounds(b).min[1]||a.id.localeCompare(b.id)),done=new Set<string>(),steps:AssemblyStep[]=[];
 while(remaining.length){const index=remaining.findIndex(p=>(supportMap[p.id]||[]).every(id=>done.has(id)));if(index<0){issues.push({id:remaining[0].id,message:'连接关系形成循环，无法确定装配顺序。'});break;}
  const p=remaining.splice(index,1)[0],box=bounds(p),from:[number,number,number]=[p.position[0],p.position[1]+Math.max(85,p.size[1]*.7),p.position[2]];
  const swept={...box,min:[...box.min]as V3,max:[box.max[0],from[1]+p.size[1]/2,box.max[2]]as V3};
  const blocker=pieces.find(q=>done.has(q.id)&&!(supportMap[p.id]||[]).includes(q.id)&&overlap(swept,bounds(q)));
  if(blocker)issues.push({id:p.id,message:`${p.name} 的向下装入路径受到 ${blocker.name} 阻挡。`});
  const check=placementCheck[p.kind]||`对齐${(supportMap[p.id]||[]).length}处承托，沿箭头向下放置。`;
  steps.push({pieceId:p.id,label:`${partCode(p)} · 放置${p.name}`,supports:supportMap[p.id]||[],direction:[0,-1,0],from,to:[...p.position],check});done.add(p.id);
 }
 return {valid:issues.length===0,steps,issues,supportMap};
}
function overlapXZ(a:ReturnType<typeof bounds>,b:ReturnType<typeof bounds>){return [0,2].every(k=>Math.min(a.max[k],b.max[k])-Math.max(a.min[k],b.min[k])>1);}
export function assemblyContactPoints(piece:Piece,supports:Piece[]):V3[] {
 const patches=landingPatches(piece),y=bounds(piece).min[1];
 if(patches.length)return patches.map(foot=>[foot.x,y,foot.z]);
 return supports.map(q=>[q.position[0],y,q.position[2]]);
}
export function snapPiece(p:Piece,pieces:Piece[]):Piece{
 const next=clone(p);next.position=next.position.map(n=>Math.round(n/5)*5)as V3;
 const b=bounds(next);
 const heightGap=(q:Piece)=>Math.abs(bounds(q).max[1]-b.min[1]);
 const lateralDistance=(q:Piece)=>Math.hypot(q.position[0]-p.position[0],q.position[2]-p.position[2]);
 const candidates=pieces.filter(q=>q.id!==p.id&&q.kind!=='roof'&&overlapXZ(b,bounds(q))&&heightGap(q)<18)
  .sort((a,c)=>heightGap(a)-heightGap(c)||lateralDistance(a)-lateralDistance(c));
 const support=candidates[0];
 if(support){
  next.position[1]=bounds(support).max[1]+next.size[1]/2;
  if(p.kind==='bracket'&&support.kind==='column'&&covers(bounds(support),p.position[0],p.position[2],0)){
   next.position[0]=support.position[0];next.position[2]=support.position[2];
  }
 }
 else if(Math.abs(b.min[1])<10)next.position[1]=next.size[1]/2;
 return next;
}
export function designSize(d:Design):V3{if(!d.pieces.length)return[0,0,0];return [0,1,2].map(k=>Math.round(Math.max(...d.pieces.map(p=>bounds(p).max[k]))-Math.min(...d.pieces.map(p=>bounds(p).min[k]))))as V3;}
export function validateDesign(value:unknown):Design{
 const d=value as Design;if(d?.catalog&&!['timber-hall','timber-pavilion','corner-bracket','layered-bracket','legacy-chinese','legacy-dougong','legacy-shelf','legacy-divider'].includes(d.catalog)&&!teachingIds.has(d.catalog))throw new Error('模型标识无效');if(!d||d.version!==3||typeof d.title!=='string'||d.title.length>100||!['oak','walnut','cedar'].includes(d.material)||!Array.isArray(d.pieces)||d.pieces.length>80||typeof d.notes!=='string'||d.notes.length>3000)throw new Error('方案格式不正确或超出限制');
 if(d.catalogState&&(!teachingIds.has(d.catalog||'')||!Number.isFinite(d.catalogState.scale)||d.catalogState.scale<.6||d.catalogState.scale>1.4||!Number.isInteger(d.catalogState.step)||d.catalogState.step< -1||d.catalogState.step>=(teachingStepCounts.get(d.catalog||'')||0)))throw new Error('模型预览参数无效');
 const ids=new Set();for(const p of d.pieces){if(!p||typeof p.id!=='string'||p.id.length>80||ids.has(p.id)||!Object.hasOwn(MODULES,p.kind)||typeof p.name!=='string'||p.name.length>80||!Array.isArray(p.size)||p.size.length!==3||p.size.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<6||n>800)||!Array.isArray(p.position)||p.position.length!==3||p.position.some(n=>typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>1500)||!Number.isFinite(p.rotation)||p.rotation%90!==0||!Array.isArray(p.patterns)||p.patterns.length>8)throw new Error('构件参数无效');ids.add(p.id);
 for(const o of p.patterns)if(!o||typeof o.id!=='string'||!/^(pattern)-(0[1-9]|1[0-8])$/.test(o.pattern)||!Object.hasOwn(FACE_NAMES,o.face)||![o.size,o.rotation,o.u,o.v].every(Number.isFinite)||o.size<5||o.size>500||Math.abs(o.u)>400||Math.abs(o.v)>400)throw new Error('纹饰参数无效');}
 return {version:3,title:d.title,material:d.material,pieces:clone(d.pieces),notes:d.notes,...(typeof d.catalog==='string'&&d.catalog.length<100?{catalog:d.catalog}:{}),...(d.catalogState?{catalogState:{scale:d.catalogState.scale,step:d.catalogState.step}}:{})};
}
export function csv(d:Design){const esc=(s:unknown)=>'"'+String(s).replace(/^[=+@\-]/,"'").replaceAll('"','""')+'"';return '\uFEFF'+[['编号','构件','长(mm)','高(mm)','深(mm)','X','Y','Z','朝向','纹饰'],...d.pieces.map((p,i)=>[partCode(p),p.name,...p.size,...p.position,p.rotation,p.patterns.map(o=>o.pattern+' / '+FACE_NAMES[o.face]).join(';')])].map(row=>row.map(esc).join(',')).join('\r\n');}
