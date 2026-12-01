import {BoxGeometry, BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bracketCap, bracketFoot, roofFeet} from './pavilion-seats.mjs';

type Point = [number, number];
type Size = [number, number, number];

function block(size:Size, center:Size) {
  return new BoxGeometry(...size).toNonIndexed().translate(...center);
}

// The section is drawn in a vertical plane and centred on the other horizontal axis.
function section(axis:'x'|'z', outline:Point[], thickness:number, x=0, z=0) {
  const shape = new Shape();
  shape.moveTo(...outline[0]);
  for (const point of outline.slice(1)) shape.lineTo(...point);
  shape.closePath();
  const timber = new ExtrudeGeometry(shape, {depth:thickness, bevelEnabled:false});
  timber.translate(0, 0, -thickness / 2);
  if (axis === 'z') timber.rotateY(-Math.PI / 2);
  return timber.translate(x, 0, z);
}

function flaredBlock(x:number, z:number, bottom:number, top:number, lower:Point, upper:Point) {
  const ring = (width:number, depth:number, y:number):Size[] => [
    [x-width/2,y,z-depth/2], [x-width/2,y,z+depth/2],
    [x+width/2,y,z+depth/2], [x+width/2,y,z-depth/2]
  ];
  const low = ring(...lower,bottom), high = ring(...upper,top);
  const positions:number[] = [], uvs:number[] = [];
  function quad(a:Size,b:Size,c:Size,d:Size) {
    positions.push(...a,...b,...c,...a,...c,...d);
    uvs.push(0,0,1,0,1,1,0,0,1,1,0,1);
  }
  quad(low[3], low[2], low[1], low[0]);
  quad(high[0], high[1], high[2], high[3]);
  for (let i=0; i<4; i++) {
    const j=(i+1)%4;
    quad(low[i],low[j],high[j],high[i]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  geometry.computeVertexNormals();
  return geometry;
}

function arch(axis:'x'|'z', length:number, bottom:number, top:number, thickness:number, x=0) {
  const half = length/2, height = top-bottom;
  const shoulder:Point[] = [[half,top],[half,top-height*.28],[half*.88,top-height*.32],
    [half*.76,bottom+height*.30],[half*.64,bottom+height*.22],[half*.46,bottom],[0,bottom]];
  const other = shoulder.slice(0,-1).reverse().map(([u,y]):Point=>[-u,y]);
  return section(axis,[...shoulder,...other],thickness,x);
}

function assemble(parts:BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  if (!geometry) throw new Error('木构模块几何无法合并');
  return geometry;
}

export function columnHeadGeometry() {
  const parts = [flaredBlock(0,0,-.5,-.33,[bracketFoot.width,bracketFoot.depth],[.47,.57])];
  // Four ears flank the lower arm where it seats in the central block.
  for (const x of [-.16,.16]) for (const z of [-.215,.215]) {
    parts.push(block([.15,.08,.14],[x,-.29,z]));
  }
  parts.push(arch('x',1,-.33,-.04,.28));
  for (const x of [-.34,0,.34]) {
    parts.push(flaredBlock(x,0,-.04,.095,[.14,.22],[.22,.30]));
    parts.push(arch('z',x===0?1:.90,.095,.315,.18,x));
    for (const z of [-.17,.17]) {
      parts.push(flaredBlock(x,z,.315,.405,[.12,.13],[.17,.19]));
    }
  }
  parts.push(block([bracketCap.width,.095,bracketCap.depth],[0,.4525,0]));
  return assemble(parts);
}

export function gableRoofGeometry() {
  const parts:BufferGeometry[] = [];
  const skin = .10, rafter = .11, tieTop = -.35;
  const soffit = (z:number) => .5-skin-1.52*Math.abs(z);
  const rafterBottom = (z:number) => soffit(z)-rafter;
  // The ridge runs along X. The panels and rafters meet on the same sloping plane.
  for (const eave of [-.5,.5]) {
    parts.push(section('z',[[0,soffit(0)],[eave,soffit(eave)],[eave,soffit(eave)+skin],[0,.5]],1));
  }
  for (const foot of roofFeet) {
    const near=foot.z-foot.depth/2, far=foot.z+foot.depth/2;
    parts.push(section('z',[[near,-.5],[far,-.5],[far,rafterBottom(far)],[near,rafterBottom(near)]],foot.width,foot.x));
    const eave=Math.sign(foot.z)*.485;
    parts.push(section('z',[[0,rafterBottom(0)],[eave,rafterBottom(eave)],[eave,soffit(eave)],[0,soffit(0)]],foot.width,foot.x));
    if (foot.z<0) continue;
    const tieHeight=.115, postHalf=.029;
    parts.push(block([foot.width,tieHeight,2*near],[foot.x,tieTop-tieHeight/2,0]));
    parts.push(section('z',[[-postHalf,tieTop],[postHalf,tieTop],[postHalf,rafterBottom(postHalf)],
      [0,rafterBottom(0)],[-postHalf,rafterBottom(-postHalf)]],foot.width*.86,foot.x));
  }
  return assemble(parts);
}
