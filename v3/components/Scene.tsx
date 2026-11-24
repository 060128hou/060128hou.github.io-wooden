'use client';
import {useEffect,useRef,useState,forwardRef,useImperativeHandle} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Assembly,Design,Piece,Pattern,V3,MATERIALS,bounds,snapPiece} from '@/lib/workshop';
import type {TeachingModel} from '@/lib/teaching';
import {siteURL} from '@/lib/site-runtime';
import {readModelBytes} from '@/lib/model-bytes';

const assets=new Map<string,Promise<T.Group>>();
export async function loadModel(url:string):Promise<T.Group>{
 if(!assets.has(url)){assets.set(url,(async()=>{const response=await fetch(siteURL(url));if(!response.ok)throw new Error('模型未能加载，请重试');const bytes=await readModelBytes(response);return (await new GLTFLoader().parseAsync(bytes,'')).scene;})().catch(e=>{assets.delete(url);throw e;}));}
 return (await assets.get(url)!).clone(true);
}
function grain(){const c=document.createElement('canvas');c.width=128;c.height=512;const cx=c.getContext('2d')!,data=cx.createImageData(128,512);for(let y=0;y<512;y++)for(let x=0;x<128;x++){const v=222+Math.sin(x*.52+Math.sin(y*.013)*1.5)*9+Math.sin(x*1.8+y*.002)*5;const i=(y*128+x)*4;data.data[i]=v;data.data[i+1]=v;data.data[i+2]=v;data.data[i+3]=255;}cx.putImageData(data,0,0);const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(1,2);tex.colorSpace=T.SRGBColorSpace;return tex;}
export type SceneHandle={capture:()=>string;reset:()=>void;rendered:()=>boolean};
type Props={url?:string;design?:Design;teaching?:TeachingModel;lessonStep?:number;displayScale?:number;material?:keyof typeof MATERIALS;patterns?:Pattern[];selected?:string|null;onSelect?:(id:string|null)=>void;onMove?:(piece:Piece)=>void;mode?:'view'|'move';assembly?:Assembly|null;step?:number;progress?:number;explode?:number;hiddenLayers?:string[];onLayers?:(names:string[])=>void;onLayerSelect?:(name:string)=>void;autoRotate?:boolean;patternView?:boolean};
export const Scene=forwardRef<SceneHandle,Props>(function Scene(props,ref){
 const host=useRef<HTMLDivElement>(null),engine=useRef<Engine|null>(null),latest=useRef(props);latest.current=props;
 const [status,setStatus]=useState(props.url?'正在展开木构…':''),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 useImperativeHandle(ref,()=>({capture:()=>engine.current?.capture()||'',reset:()=>engine.current?.fit(),rendered:()=>!!engine.current?.ready}));
 useEffect(()=>{let e:Engine;try{e=new Engine(host.current!,()=>latest.current,setStatus,setFailed);engine.current=e;}catch{setFailed(true);setStatus('当前浏览器无法启用三维显示，请使用支持 WebGL 的浏览器。');return;}return()=>{e.destroy();engine.current=null;};},[attempt]);
 useEffect(()=>{engine.current?.setContent(props);},[props.url,props.design,props.teaching,props.patterns,attempt]);
 useEffect(()=>{engine.current?.updateView(props);},[props.selected,props.mode,props.assembly,props.step,props.lessonStep,props.progress,props.explode,props.hiddenLayers,props.material,props.displayScale]);
 return <div className="scene" ref={host} aria-label={props.design?'可旋转、选择与移动的三维搭建空间':'可旋转查看的三维模型'}>{status&&<div className={'scene-status '+(failed?'failed':'')}><span className="loading-ring"/>{status}{failed&&<button onClick={()=>{setFailed(false);setAttempt(n=>n+1);}}>重新加载</button>}</div>}<span className="scene-axis">Y ↑ <span>X ↗</span> Z ↘</span></div>;
});
class Engine{
 scene=new T.Scene();camera=new T.PerspectiveCamera(34,1,1,10000);renderer:T.WebGLRenderer;orbit:OrbitControls;transform:TransformControls;root=new T.Group();arrow=new T.ArrowHelper(new T.Vector3(0,-1,0),new T.Vector3(),45,0xdac38f,10,5);connectorMarkers:T.Mesh[]=[];grid:T.GridHelper;floor:T.Mesh;material:T.MeshStandardMaterial;selectedMaterial:T.MeshStandardMaterial;texture:T.CanvasTexture;resize:ResizeObserver;raf=0;generation=0;ready=false;destroyed=false;pieces=new Map<string,T.Group>();lastDown={x:0,y:0};dragging=false;architecture:T.Group|null=null;getProps:()=>Props;setStatus:(s:string)=>void;setFailed:(s:boolean)=>void;host:HTMLElement;
 constructor(host:HTMLElement,getProps:()=>Props,setStatus:(s:string)=>void,setFailed:(s:boolean)=>void){
  this.host=host;this.getProps=getProps;this.setStatus=setStatus;this.setFailed=setFailed;this.renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.1;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;host.insertBefore(this.renderer.domElement,host.firstChild);
  this.texture=grain();this.material=new T.MeshStandardMaterial({color:'#c5a06b',map:this.texture,roughness:.72,metalness:0});this.selectedMaterial=this.material.clone();this.selectedMaterial.emissive=new T.Color('#74521c');this.selectedMaterial.emissiveIntensity=.25;
  this.scene.add(new T.HemisphereLight('#fff3d8','#25262b',2));const light=new T.DirectionalLight('#fff1dc',3.4);light.position.set(260,550,300);light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-600,right:600,top:600,bottom:-600,near:1,far:1400});light.shadow.bias=-.0003;this.scene.add(light);const rim=new T.DirectionalLight('#a8bcd0',1.5);rim.position.set(-350,210,-260);this.scene.add(rim);this.scene.add(this.root);this.arrow.visible=false;this.scene.add(this.arrow);const connectorGeometry=new T.SphereGeometry(2.5,10,8),connectorMaterial=new T.MeshBasicMaterial({color:0xffd993,depthTest:false});for(let i=0;i<8;i++){const dot=new T.Mesh(connectorGeometry,connectorMaterial);dot.visible=false;dot.renderOrder=10;this.scene.add(dot);this.connectorMarkers.push(dot);}
  this.floor=new T.Mesh(new T.CircleGeometry(800,100),new T.ShadowMaterial({opacity:.28}));this.floor.rotation.x=-Math.PI/2;this.floor.position.y=-.7;this.floor.receiveShadow=true;this.scene.add(this.floor);
  this.grid=new T.GridHelper(1000,50,'#55534a','#32332e');this.grid.position.y=-1;const gm=this.grid.material as T.Material;gm.transparent=true;gm.opacity=.23;this.scene.add(this.grid);
  this.orbit=new OrbitControls(this.camera,this.renderer.domElement);this.orbit.enableDamping=true;this.orbit.dampingFactor=.065;this.orbit.maxPolarAngle=Math.PI*.495;this.orbit.minDistance=35;this.orbit.maxDistance=1600;this.orbit.autoRotateSpeed=.45;
  this.transform=new TransformControls(this.camera,this.renderer.domElement);this.transform.setSize(.75);this.transform.setTranslationSnap(5);this.scene.add(this.transform.getHelper());this.transform.addEventListener('dragging-changed',e=>{this.dragging=Boolean(e.value);this.orbit.enabled=!this.dragging;if(!this.dragging){const object=this.transform.object;const p=this.getProps().design?.pieces.find(p=>p.id===object?.userData.pieceId);if(p&&object)this.getProps().onMove?.(snapPiece({...p,position:object.position.toArray()as V3},this.getProps().design!.pieces));}});
  this.renderer.domElement.addEventListener('pointerdown',this.down);this.renderer.domElement.addEventListener('pointerup',this.up);
  this.resize=new ResizeObserver(()=>{const {width,height}=host.getBoundingClientRect();this.renderer.setSize(width,Math.max(100,height));this.camera.aspect=width/Math.max(100,height);this.camera.updateProjectionMatrix();});this.resize.observe(host);this.fit();this.tick();
 }
 down=(e:PointerEvent)=>{this.lastDown={x:e.clientX,y:e.clientY};};
 up=(e:PointerEvent)=>{if(this.dragging||Math.hypot(e.clientX-this.lastDown.x,e.clientY-this.lastDown.y)>5||this.transform.axis)return;const rect=this.renderer.domElement.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),this.camera);const hit=ray.intersectObjects(this.root.children,true).find(h=>{let o:T.Object3D|null=h.object;while(o&&o!==this.root){if(!o.visible)return false;o=o.parent;}return true;});if(hit){let o:T.Object3D|null=hit.object;while(o&&!o.userData.pieceId&&o.parent!==this.root)o=o.parent;if(o?.userData.pieceId)this.getProps().onSelect?.(o.userData.pieceId);else this.getProps().onLayerSelect?.(hit.object.name);}else this.getProps().onSelect?.(null);};
 async setContent(props:Props){const token=++this.generation;this.ready=false;this.transform.detach();for(const g of this.pieces.values())g.traverse(o=>{if(o instanceof T.Mesh&&o.userData.ownedGeometry)o.geometry.dispose();});this.pieces.clear();this.root.clear();this.architecture=null;this.grid.visible=!!props.design;this.setFailed(false);
  this.root.scale.setScalar(1);
  if(props.teaching){
   this.setStatus('');this.floor.visible=true;this.grid.visible=false;
   for(const p of props.teaching.parts){
    const group=new T.Group(),geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(p.positions,3));geometry.computeVertexNormals();
    const uv=[];for(let i=0;i<p.positions.length;i+=3)uv.push((p.positions[i]+p.positions[i+2])*.018,p.positions[i+1]*.014);geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    const mesh=new T.Mesh(geometry,this.material);mesh.userData.ownedGeometry=true;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);group.userData.pieceId=p.id;group.position.fromArray(p.position);this.pieces.set(p.id,group);this.root.add(group);
   }
   this.root.scale.setScalar(props.displayScale||1);this.ready=true;this.fit();this.updateView(props);return;
  }
  if(props.url){this.setStatus('正在展开木构…');try{const model=await loadModel(props.url);if(this.destroyed||token!==this.generation)return;model.traverse(o=>{if(o instanceof T.Mesh){o.material=this.material;o.castShadow=true;o.receiveShadow=true;}});this.architecture=model;this.root.add(model);this.material.color.set(props.patternView?'#d2a978':'#c8a16c');if(props.patternView){this.grid.visible=false;this.floor.visible=false;}this.setStatus('');this.ready=true;this.fit();this.updateView(props);props.onLayers?.(model.children.map(x=>x.name));}catch(e){if(token===this.generation){this.setStatus((e as Error).message);this.setFailed(true);}}return;}
  this.setStatus('');this.material.color.set(MATERIALS[props.design?.material||'oak'].color);this.selectedMaterial.color.copy(this.material.color);this.floor.visible=true;
  for(const p of props.design?.pieces||[]){const group=new T.Group();group.position.fromArray(p.position);group.rotation.y=T.MathUtils.degToRad(p.rotation);group.userData.pieceId=p.id;this.pieces.set(p.id,group);this.root.add(group);
   const box=(s:V3,pos:V3=[0,0,0],rot=0)=>{const mesh=new T.Mesh(new T.BoxGeometry(...s),this.material);mesh.userData.ownedGeometry=true;mesh.position.fromArray(pos);mesh.rotation.z=rot;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);return mesh;};
   if(p.kind==='bracket'){void loadModel('/assets/architecture/layered-bracket.glb.gz').then(g=>{if(token!==this.generation||this.destroyed)return;const b=new T.Box3().setFromObject(g),s=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());g.position.sub(c);const wrapper=new T.Group();wrapper.add(g);wrapper.scale.set(p.size[0]/s.x,p.size[1]/s.y,p.size[2]/s.z);wrapper.traverse(o=>{if(o instanceof T.Mesh){o.material=p.id===this.getProps().selected?this.selectedMaterial:this.material;o.castShadow=true;o.receiveShadow=true;}});group.add(wrapper);}).catch(()=>{box(p.size);this.setStatus('斗拱细节加载失败，当前显示占位外框；请刷新后再导出渲染。');});
   }else if(p.kind==='roof'){const [w,h,d]=p.size,angle=Math.atan2(h-8,w/2),len=Math.hypot(w/2,h-8);box([len,7,d],[-w/4,0,0],angle);box([len,7,d],[w/4,0,0],-angle);box([10,h,d*.9],[0,-3,0]);}
   else box(p.size);
   for(const ornament of p.patterns){const pattern=props.patterns?.find(x=>x.id===ornament.pattern);if(!pattern)continue;void loadModel(pattern.url).then(g=>{if(token!==this.generation||this.destroyed)return;const frame=new T.Group(),[w,h,d]=p.size;const face=ornament.face;let fw=w,fh=h;if(face==='left'||face==='right')fw=d;if(face==='top')fh=d;const rad=T.MathUtils.degToRad(ornament.rotation),bw=Math.abs(pattern.width*Math.cos(rad))+Math.abs(pattern.height*Math.sin(rad)),bh=Math.abs(pattern.width*Math.sin(rad))+Math.abs(pattern.height*Math.cos(rad));const scale=Math.min(ornament.size,(fw-2)/bw,(fh-2)/bh);const u=T.MathUtils.clamp(ornament.u,-(fw-scale*bw)/2,(fw-scale*bw)/2),v=T.MathUtils.clamp(ornament.v,-(fh-scale*bh)/2,(fh-scale*bh)/2);g.scale.set(scale,scale,Math.min(scale,3/Math.max(pattern.depth,.01)));g.rotation.z=rad;g.position.set(u,v,.2);frame.add(g);if(face==='front')frame.position.z=d/2;if(face==='back'){frame.position.z=-d/2;frame.rotation.y=Math.PI;}if(face==='left'){frame.position.x=-w/2;frame.rotation.y=-Math.PI/2;}if(face==='right'){frame.position.x=w/2;frame.rotation.y=Math.PI/2;}if(face==='top'){frame.position.y=h/2;frame.rotation.x=-Math.PI/2;}const mat=this.material.clone();mat.color.multiplyScalar(.66);g.traverse(o=>{if(o instanceof T.Mesh){o.material=mat;o.castShadow=true;}});frame.userData.ornament=true;group.add(frame);}).catch(()=>this.setStatus('一处纹饰加载失败，请刷新后重试。'));}
  }
  this.ready=true;this.updateView(props);if(!this.hasFitted){this.fit();this.hasFitted=true;}
 }
 hasFitted=false;
 updateView(p:Props){this.arrow.visible=false;this.connectorMarkers.forEach(m=>m.visible=false);
  if(p.teaching){
   const m=p.teaching,step=p.lessonStep??-1,scale=p.displayScale||1,t=Math.max(0,Math.min(1,p.progress??1)),ease=t*t*(3-2*t);
   this.root.scale.setScalar(scale);this.material.color.set(MATERIALS[p.material||'oak'].color);this.selectedMaterial.color.copy(this.material.color);
   for(const part of m.parts){const g=this.pieces.get(part.id);if(!g)continue;g.visible=step<0||part.installStep<=step;g.position.fromArray(part.position);
    if(step>=0&&part.installStep===step)g.position.add(new T.Vector3(...part.travel).multiplyScalar(1-ease));
    else if(step<0&&p.explode){const e=p.explode;g.position.x+=part.position[0]*e*.35;g.position.z+=part.position[2]*e*.4;g.position.y+=part.installStep*e*Math.max(6,m.size[1]/m.steps.length*.65);}
    const highlight=p.selected?part.id===p.selected:step>=0&&part.installStep===step;g.traverse(o=>{if(o instanceof T.Mesh)o.material=highlight?this.selectedMaterial:this.material;});
   }
   if(step>=0&&m.steps[step]){
    const moving=m.parts.filter(part=>part.installStep===step),first=moving[0];
    if(first&&t<1){const direction=new T.Vector3(...first.travel).normalize().negate();this.arrow.setDirection(direction);this.arrow.setLength(Math.min(55,Math.max(...m.size)*.16),10,5);this.arrow.position.set((first.position[0]+first.size[0]/2+14)*scale,(first.position[1]+first.travel[1]*(1-ease))*scale,first.position[2]*scale);this.arrow.visible=true;}
    moving.slice(0,8).forEach((part,i)=>{const dot=this.connectorMarkers[i];dot.position.set(part.position[0]*scale,(part.position[1]-part.size[1]/2)*scale,part.position[2]*scale);dot.visible=t<1;});
   }
   this.transform.detach();return;
  }
  if(this.architecture){this.architecture.children.forEach((o,i)=>{o.visible=!p.hiddenLayers?.includes(o.name);o.position.y=(p.explode||0)*i*60;});return;}
  for(const [id,g]of this.pieces){const piece=p.design?.pieces.find(x=>x.id===id);if(!piece)continue;g.position.fromArray(piece.position);g.visible=true;g.traverse(o=>{if(o instanceof T.Mesh&&!o.parent?.userData.ornament&&o.material===this.material||o instanceof T.Mesh&&o.material===this.selectedMaterial)(o as T.Mesh).material=id===p.selected?this.selectedMaterial:this.material;});
   if(p.assembly?.valid&&p.step!==undefined&&p.step>=0){const index=p.assembly.steps.findIndex(x=>x.pieceId===id);if(index>p.step)g.visible=false;if(index===p.step){const s=p.assembly.steps[index],t=Math.max(0,Math.min(1,p.progress||0)),ease=t*t*(3-2*t);g.position.lerpVectors(new T.Vector3(...s.from),new T.Vector3(...s.to),ease);}}
   else if(p.explode)g.position.y+=(p.explode||0)*bounds(piece).min[1]*.8;
  }
  if(p.assembly?.valid&&p.step!==undefined&&p.step>=0){const step=p.assembly.steps[p.step],piece=p.design?.pieces.find(x=>x.id===step?.pieceId);if(piece&&step){this.arrow.visible=(p.progress||0)<1;this.arrow.position.set(piece.position[0]+bounds(piece).size[0]/2+16,piece.position[1]+piece.size[1]/2+48,piece.position[2]);step.supports.slice(0,8).forEach((id,i)=>{const support=p.design?.pieces.find(x=>x.id===id);if(support){const dot=this.connectorMarkers[i];dot.visible=true;dot.position.set(support.position[0],bounds(support).max[1]+1,support.position[2]);}});}}
  if(p.mode==='move'&&p.selected&&!(p.assembly&&p.step!==undefined&&p.step>=0)){const object=this.pieces.get(p.selected);if(object)this.transform.attach(object);}else this.transform.detach();
 }
 fit(){const b=new T.Box3().setFromObject(this.root),empty=b.isEmpty(),s=empty?new T.Vector3(320,240,240):b.getSize(new T.Vector3()),center=empty?new T.Vector3(0,90,0):b.getCenter(new T.Vector3()),max=Math.max(s.x,s.y,s.z,this.getProps().patternView ? .001 : 100);this.orbit.target.copy(center);if(this.getProps().patternView){this.camera.position.copy(center).add(new T.Vector3(0,0,max*2));this.orbit.maxPolarAngle=Math.PI;this.orbit.minDistance=.1;this.camera.near=.001;}else this.camera.position.copy(center).add(new T.Vector3(max*1.35,max*.9,max*1.55));this.camera.far=Math.max(10000,max*10);this.camera.updateProjectionMatrix();this.orbit.update();}
 tick=()=>{if(this.destroyed)return;this.raf=requestAnimationFrame(this.tick);this.orbit.autoRotate=!!this.getProps().autoRotate&&!this.dragging&&!matchMedia('(prefers-reduced-motion: reduce)').matches;this.orbit.update();this.renderer.render(this.scene,this.camera);};
 capture(){this.transform.getHelper().visible=false;const bg=this.scene.background;this.scene.background=new T.Color('#24251f');this.renderer.render(this.scene,this.camera);const c=document.createElement('canvas');c.width=1200;c.height=Math.round(1200*this.renderer.domElement.height/this.renderer.domElement.width);const cx=c.getContext('2d')!;cx.drawImage(this.renderer.domElement,0,0,c.width,c.height);this.scene.background=bg;this.transform.getHelper().visible=true;return c.toDataURL('image/png');}
 destroy(){this.destroyed=true;this.generation++;cancelAnimationFrame(this.raf);this.resize.disconnect();this.orbit.dispose();this.transform.dispose();this.texture.dispose();this.material.dispose();this.selectedMaterial.dispose();this.scene.traverse(o=>{if(o instanceof T.Mesh&&o.userData.ownedGeometry)o.geometry.dispose();});this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();}
}
