import { CatmullRomCurve3, Euler, Matrix4, Vector3 } from 'three';
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';

// Negative distances are wood. Adding and cutting the same field gives each carving one surface.
export class WoodBlank {
  shapes = [];

  ell(center, radii, degrees = [0, 0, 0], blend = 0.06) {
    this.ellipsoid(center, radii, degrees, blend, false);
  }
  cutEll(center, radii, degrees = [0, 0, 0], blend = 0.01) {
    this.ellipsoid(center, radii, degrees, blend, true);
  }
  ellipsoid(center, radii, degrees, blend, cut) {
    const angles = degrees.map(d => d * Math.PI / 180);
    const m = new Matrix4().makeRotationFromEuler(new Euler(...angles)).elements;
    const extent = [0, 1, 2].map(k => Math.hypot(m[k]*radii[0], m[k+4]*radii[1], m[k+8]*radii[2]));
    const [a,b,c] = radii;
    const distance = (x,y,z) => {
      x -= center[0]; y -= center[1]; z -= center[2];
      const px = (m[0]*x+m[1]*y+m[2]*z)/a;
      const py = (m[4]*x+m[5]*y+m[6]*z)/b;
      const pz = (m[8]*x+m[9]*y+m[10]*z)/c;
      const k = Math.sqrt(px*px+py*py+pz*pz);
      if (k < 0.001) return -Math.min(a,b,c);
      return k*(k-1)/Math.sqrt(px*px/(a*a)+py*py/(b*b)+pz*pz/(c*c));
    };
    this.shapes.push({cut,blend,lo:center.map((v,k)=>v-extent[k]),hi:center.map((v,k)=>v+extent[k]),distance});
  }
  tube(points, blend = 0.04) { this.stroke(points, blend, false); }
  cutTube(points, blend = 0.01) { this.stroke(points, blend, true); }
  stroke(points, blend, cut) {
    const curve = new CatmullRomCurve3(points.map(([x,y,z])=>new Vector3(x,y,z)));
    const samples = Math.max(1, (points.length-1)*4);
    const nodes = Array.from({length:samples+1}, (_,i) => {
      const along = i*(points.length-1)/samples, a = Math.min(points.length-2, Math.floor(along));
      return [...curve.getPoint(i/samples).toArray(), points[a][3]+(points[a+1][3]-points[a][3])*(along-a)];
    });
    const lo=[0,1,2].map(k=>Math.min(...nodes.map(p=>p[k]-p[3])));
    const hi=[0,1,2].map(k=>Math.max(...nodes.map(p=>p[k]+p[3])));
    const segments=nodes.slice(1).map((p,i)=>{
      const [x,y,z,r]=nodes[i], dx=p[0]-x, dy=p[1]-y, dz=p[2]-z;
      return {x,y,z,r,dx,dy,dz,dr:p[3]-r,inv:1/Math.max(1e-12,dx*dx+dy*dy+dz*dz)};
    });
    const distance=(x,y,z)=>{
      let closest=Infinity;
      for(const s of segments){
        const px=x-s.x, py=y-s.y, pz=z-s.z;
        const t=Math.max(0, Math.min(1,(px*s.dx+py*s.dy+pz*s.dz)*s.inv));
        const u=px-s.dx*t, v=py-s.dy*t, w=pz-s.dz*t;
        closest=Math.min(closest,Math.sqrt(u*u+v*v+w*w)-s.r-s.dr*t);
      }
      return closest;
    };
    this.shapes.push({cut,blend,lo,hi,distance});
  }
  eye([x,y,z],r) {
    for(const side of [-1,1]) {
      this.ell([x,y,side*(z-r*.12)],[r*1.16,r*.79,r*.43],[0,0,8],r*.25);
      this.cutEll([x,y,side*(z+r*.20)],[r*.91,r*.51,r*.40],[0,0,8],r*.07);
      this.ell([x+r*.10,y,side*(z-r*.17)],[r*.40,r*.39,r*.40],[0,0,0],r*.10);
    }
  }
}

function sampleField(shapes, resolution) {
  const solid=shapes.filter(s=>!s.cut);
  const lo=[0,1,2].map(k=>Math.min(...solid.map(s=>s.lo[k])));
  const hi=[0,1,2].map(k=>Math.max(...solid.map(s=>s.hi[k])));
  const pitch=Math.max(...hi.map((n,k)=>n-lo[k]))/resolution;
  const padding=Math.max(...shapes.map(s=>s.blend))+pitch*4;
  const origin=lo.map(n=>n-padding);
  const dims=hi.map((n,k)=>Math.ceil((n+padding-origin[k])/pitch)+1);
  const [nx,ny,nz]=dims;
  const band=Math.max(.21,padding);
  const field=new Float32Array(nx*ny*nz).fill(band);
  for(const shape of shapes) {
    const start=shape.lo.map((n,k)=>Math.max(0,Math.floor((n-band-origin[k])/pitch)));
    const end=shape.hi.map((n,k)=>Math.min(dims[k]-1,Math.ceil((n+band-origin[k])/pitch)));
    for(let iz=start[2];iz<=end[2];iz++) for(let iy=start[1];iy<=end[1];iy++) {
      const y=origin[1]+iy*pitch, z=origin[2]+iz*pitch;
      let idx=nx*(iy+ny*iz)+start[0];
      for(let ix=start[0];ix<=end[0];ix++,idx++){
        const old=shape.cut?-field[idx]:field[idx], d=shape.distance(origin[0]+ix*pitch,y,z);
        const k=shape.blend, h=Math.max(0,k-Math.abs(old-d));
        const mixed=Math.min(old,d)-(k>0?h*h/(4*k):0);
        field[idx]=shape.cut?-mixed:mixed;
      }
    }
  }
  return {field,origin,dims,pitch};
}

// All neighbouring grid cells use the same face diagonal. Crossings are shared by edge ID.
function triangulate({field,origin,dims,pitch}) {
  const [nx,ny,nz]=dims, plane=nx*ny;
  const offsets=[0,1,nx,nx+1,plane,plane+1,plane+nx,plane+nx+1];
  const tets=[[0,1,3,7],[0,3,2,7],[0,2,6,7],[0,6,4,7],[0,4,5,7],[0,5,1,7]];
  const positions=[], indices=[], crossings=new Map();
  function vertex(a,b) {
    const key=Math.min(a,b)*field.length+Math.max(a,b);
    if(crossings.has(key)) return crossings.get(key);
    const t=field[a]/(field[a]-field[b]);
    const coordsA=[a%nx,Math.floor(a/nx)%ny,Math.floor(a/plane)];
    const coordsB=[b%nx,Math.floor(b/nx)%ny,Math.floor(b/plane)];
    const id=positions.length/3;
    for(let k=0;k<3;k++)positions.push(origin[k]+pitch*(coordsA[k]+t*(coordsB[k]-coordsA[k])));
    crossings.set(key,id);
    return id;
  }
  function face(a,b,c,gx,gy,gz) {
    const u=a*3,v=b*3,w=c*3;
    const dx=positions[v]-positions[u],dy=positions[v+1]-positions[u+1],dz=positions[v+2]-positions[u+2];
    const ex=positions[w]-positions[u],ey=positions[w+1]-positions[u+1],ez=positions[w+2]-positions[u+2];
    if((dy*ez-dz*ey)*gx+(dz*ex-dx*ez)*gy+(dx*ey-dy*ex)*gz>=0) indices.push(a,b,c);
    else indices.push(a,c,b);
  }
  for(let z=0;z<nz-1;z++)for(let y=0;y<ny-1;y++)for(let x=0;x<nx-1;x++){
    const first=x+nx*y+plane*z, sign=field[first]<0;
    if(offsets.every(k=>(field[first+k]<0)===sign)) continue;
    for(const tet of tets){
      const inside=[], outside=[];
      let gx=0,gy=0,gz=0;
      for(const corner of tet){
        const id=first+offsets[corner]; (field[id]<0?inside:outside).push(id);
      }
      if(!inside.length||!outside.length)continue;
      for(const c of tet){
        const weight=field[first+offsets[c]]<0?-1/inside.length:1/outside.length;
        gx+=(c&1)*weight;gy+=((c>>1)&1)*weight;gz+=(c>>2)*weight;
      }
      if(inside.length===2){
        const [a,b]=inside,[c,d]=outside;
        const ac=vertex(a,c),ad=vertex(a,d),bc=vertex(b,c),bd=vertex(b,d);
        face(ac,ad,bd,gx,gy,gz);face(ac,bd,bc,gx,gy,gz);
      }else{
        const [single]=inside.length===1?inside:outside;
        const other=inside.length===1?outside:inside;
        face(vertex(single,other[0]),vertex(single,other[1]),vertex(single,other[2]),gx,gy,gz);
      }
    }
  }
  return {positions:new Float32Array(positions),indices:new Uint32Array(indices)};
}

function outerShell(mesh) {
  const parent=Uint32Array.from({length:mesh.positions.length/3},(_,i)=>i);
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const tri=mesh.indices;
  for(let i=0;i<tri.length;i+=3){const a=root(tri[i]);parent[root(tri[i+1])]=a;parent[root(tri[i+2])]=a;}
  const counts=new Map();
  for(let i=0;i<tri.length;i+=3){const r=root(tri[i]);counts.set(r,1+(counts.get(r)||0));}
  const ranked=[...counts].sort((a,b)=>b[1]-a[1]);
  if(!ranked.length)throw Error('Empty carving');
  if(ranked[1] && ranked[1][1]>ranked[0][1]*.018)throw Error('Disconnected carving feature: '+ranked[1][1]+' triangles');
  if(ranked.length>1)mesh.indices=tri.filter(v=>root(v)===ranked[0][0]);
  return mesh;
}

export async function carve(sculpt, resolution=118) {
  const blank=new WoodBlank();
  sculpt(blank);
  const grid=sampleField(blank.shapes,resolution);
  const mesh=outerShell(triangulate(grid));
  await MeshoptSimplifier.ready;
  const [tri]=MeshoptSimplifier.simplify(mesh.indices,mesh.positions,3,Math.min(42000,mesh.indices.length),.0018);
  const [remap,count]=MeshoptSimplifier.compactMesh(tri);
  const vertices=new Float32Array(count*3);
  for(let i=0;i<remap.length;i++)if(remap[i]!==0xffffffff)vertices.set(mesh.positions.subarray(i*3,i*3+3),remap[i]*3);
  const sample=(x,y,z)=>{
    const idx=[x,y,z].map((v,k)=>Math.max(0,Math.min(grid.dims[k]-1,Math.round((v-grid.origin[k])/grid.pitch))));
    return grid.field[idx[0]+grid.dims[0]*(idx[1]+grid.dims[1]*idx[2])];
  };
  return {vertices,indices:tri, sample};
}
