'use client';
import {useEffect, useRef, useState} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RotateCcw} from 'lucide-react';
import {loadModel} from './Scene';
import {siteURL} from '@/lib/site-runtime';
import type {Carving} from '@/lib/zodiac';

function carvedWood(source: THREE.MeshStandardMaterial) {
  const wood=source.clone();
  wood.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 timberPoint;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n timberPoint=position*1000.;');
    shader.fragmentShader='varying vec3 timberPoint;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec3 p=timberPoint;
      float bend=.64*sin(p.x*.055)+.18*sin(p.x*.14+p.z*.022);
      float ring=length(vec2(p.y*.87+13.0+bend,p.z*.81+27.0+.47*sin(p.x*.042)));
      float grain=ring*2.8+.23*sin(ring*.83+p.x*.026);
      float detail=max(0.,1.-fwidth(grain)*.35);
      float dark=smoothstep(.55,1.,sin(grain));
      diffuseColor.rgb*=1.035-.125*detail*dark+.025*sin(ring*.8);
    `);
  };
  return wood;
}

class CarvingDisplay {
  readonly renderer = new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1,1,1,-1,.0001,10);
  readonly controls: OrbitControls;
  private model: THREE.Group | null=null;
  private materials: THREE.Material[]=[];
  private width=.1;
  private height=.1;
  private readonly light=new THREE.DirectionalLight('#fff2dd',2.45);
  private readonly floor=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.ShadowMaterial({opacity:.055}));
  private readonly contact:THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
  private readonly observer: ResizeObserver;

  constructor(private host:HTMLDivElement, private interact:()=>void) {
    const r=this.renderer;
    r.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
    r.setClearColor(0,0);
    r.outputColorSpace=THREE.SRGBColorSpace;
    r.toneMapping=THREE.ACESFilmicToneMapping;
    r.toneMappingExposure=1.06;
    r.shadowMap.enabled=true;
    r.shadowMap.type=THREE.PCFShadowMap;
    host.appendChild(r.domElement);
    this.scene.add(new THREE.HemisphereLight('#ffefd7','#887560',1.7),this.light,this.light.target);
    this.light.position.set(-.14,.23,.20);
    this.light.target.position.y=.032;
    this.light.castShadow=true;
    this.light.shadow.mapSize.set(1024,1024);
    Object.assign(this.light.shadow.camera,{left:-.12,right:.12,top:.12,bottom:-.12,near:.01,far:.85});
    this.light.shadow.bias=-.00045;
    this.light.shadow.normalBias=.00008;
    this.light.shadow.radius=3;
    const rim=new THREE.DirectionalLight('#fff3d9',1.2);
    rim.position.set(.10,.12,-.19);
    this.scene.add(rim);
    this.floor.rotation.x=-Math.PI/2;
    this.floor.position.y=-.00012;
    this.floor.receiveShadow=true;
    this.scene.add(this.floor);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=96;
    const context=canvas.getContext('2d')!;
    const shadow=context.createRadialGradient(48,48,2,48,48,48);
    shadow.addColorStop(0,'rgba(73,48,28,.33)');shadow.addColorStop(.48,'rgba(73,48,28,.20)');shadow.addColorStop(1,'rgba(73,48,28,0)');
    context.fillStyle=shadow;context.fillRect(0,0,96,96);
    const shadowMap=new THREE.CanvasTexture(canvas);shadowMap.colorSpace=THREE.SRGBColorSpace;
    this.contact=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false,toneMapped:false}));
    this.contact.rotation.x=-Math.PI/2;this.contact.position.y=-.00006;this.scene.add(this.contact);
    this.controls=new OrbitControls(this.camera,r.domElement);
    this.controls.enablePan=false;
    this.controls.minZoom=.72;
    this.controls.maxZoom=3;
    this.controls.maxPolarAngle=Math.PI*.49;
    this.controls.minPolarAngle=.06;
    this.controls.rotateSpeed=.72;
    this.controls.addEventListener('start',interact);
    this.controls.addEventListener('change',this.render);
    r.domElement.tabIndex=0;
    r.domElement.setAttribute('aria-label','立体木雕，拖动或用方向键旋转，滚轮或加减键缩放');
    r.domElement.addEventListener('keydown',this.key);
    this.observer=new ResizeObserver(this.resize);
    this.observer.observe(host);
    this.resize();
  }
  private render=()=>{if(this.model)this.renderer.render(this.scene,this.camera);};
  private resize=()=>{
    const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight),aspect=w/h;
    const half=Math.max(this.height,this.width/aspect)*.60;
    Object.assign(this.camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w,h,false);
    this.render();
  };
  clear() {
    if(this.model)this.scene.remove(this.model);
    this.model=null;
    this.materials.forEach(m=>m.dispose());
    this.materials=[];
    this.renderer.clear();
  }
  setModel(model:THREE.Group) {
    this.clear();
    model.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      const mat=carvedWood(object.material as THREE.MeshStandardMaterial);
      this.materials.push(mat);
      object.material=mat;
      object.castShadow=true;
      object.receiveShadow=true;
    });
    this.model=model;
    this.scene.add(model);
    this.reset();
  }
  reset() {
    if(!this.model)return;
    const bounds=new THREE.Box3().setFromObject(this.model), center=bounds.getCenter(new THREE.Vector3());
    const extent=bounds.getSize(new THREE.Vector3());this.contact.scale.set(extent.x*1.4,extent.z*1.75,1);
    const span=bounds.getSize(new THREE.Vector3()).length();
    this.controls.target.copy(center);
    this.camera.position.copy(center).addScaledVector(new THREE.Vector3(.58,.31,1).normalize(),span*2.4);
    this.camera.zoom=1;
    this.camera.lookAt(center);
    this.camera.updateMatrixWorld();
    const viewBox=new THREE.Box3();
    const vertex=new THREE.Vector3();
    this.model.traverse(object=>{
      if(!(object instanceof THREE.Mesh))return;
      const positions=object.geometry.getAttribute('position');
      for(let i=0;i<positions.count;i++) {
        vertex.fromBufferAttribute(positions,i).applyMatrix4(object.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse);
        viewBox.expandByPoint(vertex);
      }
    });
    this.width=viewBox.max.x-viewBox.min.x;
    this.height=viewBox.max.y-viewBox.min.y;
    const offset=viewBox.getCenter(vertex);offset.z=0;offset.applyQuaternion(this.camera.quaternion);
    this.camera.position.add(offset);this.controls.target.add(offset);
    this.controls.update();this.resize();
  }
  private key=(event:KeyboardEvent)=>{
    const delta=this.camera.position.clone().sub(this.controls.target);
    const polar=new THREE.Spherical().setFromVector3(delta);
    switch(event.key){
      case 'ArrowLeft': polar.theta-=.13;break;
      case 'ArrowRight': polar.theta+=.13;break;
      case 'ArrowUp': polar.phi=Math.max(.06,polar.phi-.12);break;
      case 'ArrowDown': polar.phi=Math.min(this.controls.maxPolarAngle,polar.phi+.12);break;
      case '+': case '=': this.camera.zoom=Math.min(3,this.camera.zoom*1.15);break;
      case '-': this.camera.zoom=Math.max(.72,this.camera.zoom/1.15);break;
      case 'Home':event.preventDefault();this.interact();this.reset();return;
      default:return;
    }
    event.preventDefault();this.interact();
    this.camera.position.copy(this.controls.target).add(delta.setFromSpherical(polar));
    this.camera.updateProjectionMatrix();this.controls.update();this.render();
  };
  dispose() {
    this.observer.disconnect();
    this.controls.removeEventListener('change',this.render);
    this.controls.removeEventListener('start',this.interact);
    this.controls.dispose();
    this.clear();
    this.floor.geometry.dispose();this.floor.material.dispose();
    this.contact.geometry.dispose();this.contact.material.map?.dispose();this.contact.material.dispose();
    this.light.shadow.dispose();
    this.renderer.domElement.removeEventListener('keydown',this.key);
    this.renderer.dispose();this.renderer.forceContextLoss();this.renderer.domElement.remove();
  }
}

export function CarvingViewer({item,enabled,onInspect,onPresented}:{item:Carving;enabled:boolean;onInspect:()=>void;onPresented:(id:string)=>void}) {
  const host=useRef<HTMLDivElement>(null),display=useRef<CarvingDisplay|null>(null);
  const handlers=useRef({onInspect,onPresented});handlers.current={onInspect,onPresented};
  const [state,setState]=useState({id:'',phase:'loading'}),[retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!enabled||!host.current)return;
    try{display.current=new CarvingDisplay(host.current,()=>handlers.current.onInspect());}catch{display.current=null;}
    return ()=>{display.current?.dispose();display.current=null;};
  },[enabled,retry]);
  useEffect(()=>{
    if(!enabled)return;
    let current=true;
    const scene=display.current;
    if(!scene){setState({id:item.id,phase:'poster'});handlers.current.onPresented(item.id);return;}
    scene.clear();
    setState({id:item.id,phase:'loading'});
    loadModel(item.model).then(model=>{
      if(!current)return;
      scene.setModel(model);
      setState({id:item.id,phase:'ready'});
      handlers.current.onPresented(item.id);
    }).catch(()=>{if(current){setState({id:item.id,phase:'error'});handlers.current.onPresented(item.id);}});
    return ()=>{current=false;};
  },[item,enabled,retry]);
  const phase=state.id===item.id?state.phase:'loading';
  return <div className="carving-view" data-carving={item.id} data-phase={phase}>
    {phase!=='ready'&&<img className="carving-poster" src={siteURL(item.cover)} alt={item.title+'木雕预览'}/>}
    <div className="carving-canvas" ref={host} style={{visibility:phase==='ready'?'visible':'hidden'}}/>
    {phase==='ready'?<button className="carving-reset" title="复位视角" aria-label="复位视角" onClick={()=>{onInspect();display.current?.reset();}}><RotateCcw size={16}/></button>:
      (phase==='error'||phase==='poster')&&<button className="carving-retry" onClick={()=>{onInspect();setRetry(n=>n+1);}}>{phase==='poster'?'静态预览 · 尝试三维':'模型加载失败 · 重试'}</button>}
  </div>;
}
