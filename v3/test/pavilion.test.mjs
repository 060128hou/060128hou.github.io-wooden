import assert from 'node:assert/strict';
import test from 'node:test';
import {Box3, BoxGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3} from 'three';
import {assemblyContactPoints, bounds, clone, planAssembly, preset, snapPiece, validateDesign} from '../lib/workshop.ts';
import {columnHeadGeometry, gableRoofGeometry} from '../lib/pavilion-meshes.ts';
import {bracketCap, bracketFoot, roofFeet} from '../lib/pavilion-seats.mjs';

const geometry = {column:new BoxGeometry(1,1,1), beam:new BoxGeometry(1,1,1), bracket:columnHeadGeometry(), roof:gableRoofGeometry()};
const material=new MeshBasicMaterial();
function meshFor(piece) {
  const mesh=new Mesh(geometry[piece.kind],material);
  mesh.scale.fromArray(piece.size);
  mesh.position.fromArray(piece.position);
  mesh.rotation.y=piece.rotation*Math.PI/180;
  mesh.updateMatrixWorld(true);
  return mesh;
}
function surface(mesh,x,z,fromAbove) {
  const ray=new Raycaster(new Vector3(x,fromAbove?2000:-2000,z),new Vector3(0,fromAbove?-1:1,0));
  return ray.intersectObject(mesh)[0]?.point.y;
}
function touches(a,b,where) {
  assert.ok(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-4,where+' ('+a+', '+b+')');
}
function pointsOn(patch,mesh) {
  return [[0,0],[-.49,-.49],[.49,-.49],[.49,.49],[-.49,.49]].map(([dx,dz])=>
    mesh.localToWorld(new Vector3(patch.x+dx*patch.width,0,patch.z+dz*patch.depth)));
}

test('four post heads, both beams and both roof frames meet on their rendered faces',()=>{
  for(const [rotation,scale] of [[0,1],[90,.6],[180,1.4],[270,2]]) {
    const design=preset(),r=rotation*Math.PI/180,c=Math.round(Math.cos(r)),s=Math.round(Math.sin(r));
    for(const p of design.pieces){
      const [x,y,z]=p.position;
      p.position=[(c*x+s*z)*scale+13,y*scale,(-s*x+c*z)*scale-9];
      p.size=p.size.map(v=>v*scale);
      p.rotation=rotation;
    }
    const plan=planAssembly(design);
    assert.ok(plan.valid,JSON.stringify(plan.issues));
    const assembled=Object.fromEntries(design.pieces.filter(p=>geometry[p.kind]).map(p=>[p.id,meshFor(p)]));
    for(const p of design.pieces.filter(p=>p.kind==='bracket')){
      const mesh=assembled[p.id],column=assembled[plan.supportMap[p.id][0]];
      for(const point of pointsOn(bracketFoot,mesh)) {
        touches(surface(mesh,point.x,point.z,false),surface(column,point.x,point.z,true),'base of bracket on post');
      }
      for(const point of pointsOn(bracketCap,mesh)) touches(surface(mesh,point.x,point.z,true),bounds(p).max[1],'horizontal top of bracket');
    }
    for(const p of design.pieces.filter(p=>p.kind==='beam')){
      const supports=design.pieces.filter(q=>plan.supportMap[p.id].includes(q.id));
      assert.equal(supports.length,2);
      for(const [x,y,z] of assemblyContactPoints(p,supports)){
        const under=supports.find(q=>Number.isFinite(surface(assembled[q.id],x,z,true)));
        assert.ok(under);
        touches(surface(assembled[p.id],x,z,false),y,'beam bottom');
        touches(surface(assembled[under.id],x,z,true),y,'beam landing on bracket');
      }
    }
    const roof=design.pieces.find(p=>p.kind==='roof'),mesh=assembled[roof.id];
    const beams=design.pieces.filter(q=>plan.supportMap[roof.id].includes(q.id));
    assert.equal(beams.length,2);
    assert.equal(assemblyContactPoints(roof,beams).length,4);
    for(const foot of roofFeet) for(const point of pointsOn(foot,mesh)){
      const y=surface(mesh,point.x,point.z,false);
      touches(y,bounds(roof).min[1],'roof frame landing');
      assert.ok(beams.some(b=>Math.abs(surface(assembled[b.id],point.x,point.z,true)-y)<1e-4),'a beam under every landing corner');
    }
    for(const p of design.pieces.filter(p=>p.kind==='roof'||p.kind==='bracket')){
      const physical=new Box3().setFromObject(assembled[p.id],true);
      for(let axis=0;axis<3;axis++){
        touches(physical.min.getComponent(axis),bounds(p).min[axis],'model minimum');
        touches(physical.max.getComponent(axis),bounds(p).max[axis],'model maximum');
      }
    }
  }
});

test('a projecting arm, two beams on one side, and a single missing roof seat cannot qualify',()=>{
  const misplaced=preset(),bracket=misplaced.pieces.find(p=>p.kind==='bracket');
  bracket.position[2]+=5;
  assert.ok(planAssembly(misplaced).issues.some(i=>i.id===bracket.id));
  Object.assign(bracket,snapPiece(bracket,misplaced.pieces));
  assert.ok(planAssembly(misplaced).valid);
  const beam=misplaced.pieces.find(p=>p.kind==='beam');
  beam.position[2]+=11;
  assert.ok(planAssembly(misplaced).issues.some(i=>i.id===beam.id));

  const oneSide=preset();
  for(const piece of oneSide.pieces)if(piece.position[2]>0)piece.position[2]=-25;
  const roof=oneSide.pieces.find(p=>p.kind==='roof');
  assert.ok(planAssembly(oneSide).issues.some(i=>i.id===roof.id));
  const short=preset(),front=short.pieces.find(p=>p.kind==='beam');
  front.size[0]-=42;front.position[0]+=21;
  assert.ok(planAssembly(short).issues.some(i=>i.id===short.pieces.find(p=>p.kind==='roof').id));
});

test('documents saved with the original pavilion coordinates reopen with the corrected landings',()=>{
  const before=clone(preset());
  const anchors=[[-110,-70],[-110,70],[110,-70],[110,70]];
  before.pieces.filter(p=>p.kind==='column').forEach((p,i)=>{p.position=[anchors[i][0],66,anchors[i][1]];});
  before.pieces.filter(p=>p.kind==='bracket').forEach((p,i)=>{p.position=[anchors[i][0],132,anchors[i][1]];});
  before.pieces.filter(p=>p.kind==='beam').forEach((p,i)=>{p.position=[0,157,i?70:-70];});
  before.pieces.find(p=>p.kind==='roof').position=[0,188.5,0];
  before.pieces[2].name='西侧柱头';
  const restored=validateDesign(JSON.parse(JSON.stringify(before)));
  assert.deepEqual(restored,before);
  assert.ok(planAssembly(restored).valid);
});
