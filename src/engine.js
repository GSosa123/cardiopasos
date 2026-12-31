/* ============ 3D engine: signed-distance organs -> surface nets mesh -> three.js ============ */
const V3 = {
  sub:(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],
  add:(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],
  mul:(a,s)=>[a[0]*s,a[1]*s,a[2]*s],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],
  len:a=>Math.hypot(a[0],a[1],a[2]),
  lerp:(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
};
function rotInv(rx=0,ry=0,rz=0){ // inverse of R = Rz*Ry*Rx  (as row-major 3x3) = Rx^T Ry^T Rz^T
  const cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
  const R=[cz*cy, cz*sy*sx - sz*cx, cz*sy*cx + sz*sx,
           sz*cy, sz*sy*sx + cz*cx, sz*sy*cx - cz*sx,
           -sy,   cy*sx,            cy*cx];
  return [R[0],R[3],R[6],R[1],R[4],R[7],R[2],R[5],R[8]];
}
/* primitive constructors. kind: e=ellipsoid, t=tube (polyline with per-point radius), o=torus, b=rounded box */
const P3 = {
  E:(id,c,r,rot,color,o={})=>({k:"e",id,c,r:Array.isArray(r)?r:[r,r,r],m:rot?rotInv(...rot):null,color,...o}),
  S:(id,c,r,color,o={})=>({k:"e",id,c,r:[r,r,r],m:null,color,...o}),
  T:(id,pts,r,color,o={})=>({k:"t",id,pts,rs:Array.isArray(r)?r:pts.map(()=>r),color,...o}),
  O:(id,c,R,r,rot,color,o={})=>({k:"o",id,c,R,r,m:rot?rotInv(...rot):null,color,...o}),
  B:(id,c,h,rad,rot,color,o={})=>({k:"b",id,c,h,rad,m:rot?rotInv(...rot):null,color,...o})
};
function primBound(p){
  if(p.k==="t"){ let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]; p.pts.forEach((q,i)=>{ for(let a=0;a<3;a++){ mn[a]=Math.min(mn[a],q[a]-p.rs[i]); mx[a]=Math.max(mx[a],q[a]+p.rs[i]); } });
    const c=V3.mul(V3.add(mn,mx),.5); return {c,R:V3.len(V3.sub(mx,c)),mn,mx}; }
  const R = p.k==="e"?Math.max(...p.r): p.k==="o"? p.R+p.r : V3.len(p.h)+p.rad;
  return {c:p.c,R,mn:p.c.map(v=>v-R),mx:p.c.map(v=>v+R)};
}
function primDist(p,x,y,z){
  if(p.k==="t"){
    let best=1e9; const P=p.pts, n=P.length;
    for(let i=0;i<n-1;i++){
      const a=P[i], b=P[i+1];
      const bax=b[0]-a[0], bay=b[1]-a[1], baz=b[2]-a[2];
      const pax=x-a[0], pay=y-a[1], paz=z-a[2];
      const L=bax*bax+bay*bay+baz*baz||1e-9;
      let h=(pax*bax+pay*bay+paz*baz)/L; h=h<0?0:h>1?1:h;
      const dx=pax-bax*h, dy=pay-bay*h, dz=paz-baz*h;
      const d=Math.sqrt(dx*dx+dy*dy+dz*dz)-(p.rs[i]+(p.rs[i+1]-p.rs[i])*h);
      if(d<best) best=d;
    }
    return best;
  }
  let px=x-p.c[0], py=y-p.c[1], pz=z-p.c[2];
  if(p.m){ const m=p.m; const X=m[0]*px+m[1]*py+m[2]*pz, Y=m[3]*px+m[4]*py+m[5]*pz, Z=m[6]*px+m[7]*py+m[8]*pz; px=X;py=Y;pz=Z; }
  let d;
  if(p.k==="e"){
    const r=p.r, k0=Math.sqrt((px/r[0])**2+(py/r[1])**2+(pz/r[2])**2), k1=Math.sqrt((px/(r[0]*r[0]))**2+(py/(r[1]*r[1]))**2+(pz/(r[2]*r[2]))**2);
    d = k1<1e-9 ? -Math.min(r[0],r[1],r[2]) : k0*(k0-1)/k1;
  } else if(p.k==="o"){
    const q=Math.sqrt(px*px+pz*pz)-p.R; d=Math.sqrt(q*q+py*py)-p.r;
  } else {
    const qx=Math.abs(px)-p.h[0], qy=Math.abs(py)-p.h[1], qz=Math.abs(pz)-p.h[2];
    d=Math.hypot(Math.max(qx,0),Math.max(qy,0),Math.max(qz,0))+Math.min(Math.max(qx,qy,qz),0)-p.rad;
  }
  if(p.bump) d += p.bump*Math.sin(x*p.bf)*Math.sin(y*p.bf*1.13+1.7)*Math.sin(z*p.bf*0.91+0.6);
  return d;
}
const smin=(a,b,k)=>{ const h=Math.max(k-Math.abs(a-b),0)/k; return Math.min(a,b)-h*h*k*0.25; };

/* scene = {solids:[], holes:[], paint:[{c,r,color}], k:blend} */
function makeField(scene){
  const S=scene.solids.map(p=>({p,b:primBound(p)})), H=scene.holes.map(p=>({p,b:primBound(p)}));
  const k=scene.k||0.35, kh=scene.kh||0.18, NEAR=0.9;
  function f(x,y,z){
    let u=1e9;
    for(let i=0;i<S.length;i++){ const s=S[i]; const db=Math.hypot(x-s.b.c[0],y-s.b.c[1],z-s.b.c[2])-s.b.R; const d=db>NEAR?db:primDist(s.p,x,y,z); u = u>5e8? d : smin(u,d,s.p.k_||k); }
    let h=1e9;
    for(let i=0;i<H.length;i++){ const s=H[i]; const db=Math.hypot(x-s.b.c[0],y-s.b.c[1],z-s.b.c[2])-s.b.R; if(db>NEAR) continue; const d=primDist(s.p,x,y,z); h = h>5e8? d : smin(h,d,kh); }
    if(h>5e8) return u;
    const a=u, b=-h, kk=0.12; const hh=Math.max(kk-Math.abs(a-b),0)/kk; return Math.max(a,b)+hh*hh*kk*0.25;
  }
  function color(x,y,z){ // which component owns the surface here
    for(const pt of scene.paint||[]){ if(Math.hypot(x-pt.c[0],y-pt.c[1],z-pt.c[2])<pt.r) return pt.color; }
    let bs=1e9, cs=null, bh=1e9, ch=null;
    for(const s of S){ const d=primDist(s.p,x,y,z); if(d<bs){ bs=d; cs=s.p; } }
    for(const s of H){ const d=primDist(s.p,x,y,z); if(d<bh){ bh=d; ch=s.p; } }
    if(ch && -bh > bs-0.06) return ch.color;
    return cs?cs.color:"#cccccc";
  }
  function owner(x,y,z){ let bs=1e9,cs=null; for(const s of S){ const d=primDist(s.p,x,y,z); if(d<bs){bs=d;cs=s.p;} } return cs; }
  let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];
  S.forEach(s=>{ for(let a=0;a<3;a++){ mn[a]=Math.min(mn[a],s.b.mn[a]); mx[a]=Math.max(mx[a],s.b.mx[a]); } });
  return {f,color,owner,mn:mn.map(v=>v-0.3),mx:mx.map(v=>v+0.3)};
}

/* naive surface nets */
function polygonize(field,h){
  const {mn,mx,f}=field;
  const nx=Math.ceil((mx[0]-mn[0])/h)+1, ny=Math.ceil((mx[1]-mn[1])/h)+1, nz=Math.ceil((mx[2]-mn[2])/h)+1;
  const G=new Float32Array(nx*ny*nz); const I=(i,j,k)=>i+nx*(j+ny*k);
  for(let k=0;k<nz;k++){ const z=mn[2]+k*h; for(let j=0;j<ny;j++){ const y=mn[1]+j*h; for(let i=0;i<nx;i++){
    G[I(i,j,k)] = (i===0||j===0||k===0||i===nx-1||j===ny-1||k===nz-1) ? 1 : f(mn[0]+i*h,y,z); } } }
  const cellV=new Int32Array((nx-1)*(ny-1)*(nz-1)).fill(-1); const C=(i,j,k)=>i+(nx-1)*(j+(ny-1)*k);
  const pos=[];
  const corners=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const val=new Float32Array(8);
  for(let k=0;k<nz-1;k++) for(let j=0;j<ny-1;j++) for(let i=0;i<nx-1;i++){
    let neg=0;
    for(let c=0;c<8;c++){ const o=corners[c]; const v=G[I(i+o[0],j+o[1],k+o[2])]; val[c]=v; if(v<0) neg++; }
    if(neg===0||neg===8) continue;
    let sx=0,sy=0,sz=0,cnt=0;
    for(const [a,b] of edges){ const va=val[a], vb=val[b]; if((va<0)===(vb<0)) continue; const t=va/(va-vb); const A=corners[a],B=corners[b];
      sx+=A[0]+(B[0]-A[0])*t; sy+=A[1]+(B[1]-A[1])*t; sz+=A[2]+(B[2]-A[2])*t; cnt++; }
    cellV[C(i,j,k)]=pos.length/3;
    pos.push(mn[0]+(i+sx/cnt)*h, mn[1]+(j+sy/cnt)*h, mn[2]+(k+sz/cnt)*h);
  }
  const idx=[];
  const quad=(a,b,c,d,flip)=>{ if(a<0||b<0||c<0||d<0) return; if(flip) idx.push(a,c,b,a,d,c); else idx.push(a,b,c,a,c,d); };
  for(let k=1;k<nz-1;k++) for(let j=1;j<ny-1;j++) for(let i=1;i<nx-1;i++){
    const v0=G[I(i,j,k)]; const s0=v0<0;
    if(i<nx-1 && (G[I(i+1,j,k)]<0)!==s0) quad(cellV[C(i,j-1,k-1)],cellV[C(i,j,k-1)],cellV[C(i,j,k)],cellV[C(i,j-1,k)],!s0);
    if(j<ny-1 && (G[I(i,j+1,k)]<0)!==s0) quad(cellV[C(i-1,j,k-1)],cellV[C(i-1,j,k)],cellV[C(i,j,k)],cellV[C(i,j,k-1)],!s0);
    if(k<nz-1 && (G[I(i,j,k+1)]<0)!==s0) quad(cellV[C(i-1,j-1,k)],cellV[C(i,j-1,k)],cellV[C(i,j,k)],cellV[C(i-1,j,k)],!s0);
  }
  return {pos:new Float32Array(pos), idx};
}

/* ============ viewer ============ */
function satColor(s){ // blood colour by saturation: 65 % blue -> 98 % red
  const t=Math.max(0,Math.min(1,(s-66)/(97-66)));
  const a=[0x46,0x63,0xc9], b=[0xd2,0x3c,0x3c];
  const c=a.map((v,i)=>Math.round(v+(b[i]-v)*t)); return "#"+c.map(v=>v.toString(16).padStart(2,"0")).join("");
}
function hexRGB(h){ const n=parseInt(h.slice(1),16); return [(n>>16&255)/255,(n>>8&255)/255,(n&255)/255]; }

function createViewer(host, overlay){
  const W=()=>host.clientWidth, Hh=()=>host.clientHeight;
  const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,stencil:true});
  renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
  renderer.localClippingEnabled=true;
  renderer.outputEncoding=THREE.sRGBEncoding;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=0.92;
  renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  host.prepend(renderer.domElement);
  const scene=new THREE.Scene();
  const BG=new THREE.Color("#f3ece0"); scene.background=BG;
  const camera=new THREE.PerspectiveCamera(32,1,0.1,200);
  camera.position.set(0,1.2,19);
  const controls=new THREE.OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true; controls.dampingFactor=0.08; controls.minDistance=6; controls.maxDistance=34; controls.enablePan=false;
  controls.target.set(0,0.4,0);
  renderer.domElement.style.touchAction='pan-y';
  /* one finger: sideways drag turns the model, vertical drag scrolls the page; two fingers: zoom (OrbitControls) */
  { let t0=null, mode=null; const el=renderer.domElement;
    host.addEventListener("touchstart",ev=>{ if(state.imm) return; if(ev.touches.length!==1) { t0=null; return; } ev.stopPropagation(); const t=ev.touches[0]; t0={x:t.clientX,y:t.clientY,rx:root.rotation.y,rt:root.rotation.x}; mode=null; },{capture:true,passive:true});
    host.addEventListener("touchmove",ev=>{ if(state.imm){ if(ev.cancelable) ev.preventDefault(); return; } if(ev.touches.length!==1||!t0) return; ev.stopPropagation(); const t=ev.touches[0]; const dx=t.clientX-t0.x, dy=t.clientY-t0.y;
      if(!mode && Math.hypot(dx,dy)>8) mode=Math.abs(dx)>Math.abs(dy)*1.2?"turn":"scroll";
      if(mode==="turn"){ if(ev.cancelable) ev.preventDefault(); state.spin=false; root.rotation.y=t0.rx+dx*0.012; } },{capture:true,passive:false});
    host.addEventListener("touchend",ev=>{ if(state.imm) return; if(t0&&ev.touches.length===0){ ev.stopPropagation(); t0=null; } },{capture:true,passive:true});
  }
  const hemi=new THREE.HemisphereLight(0xfff6ea,0xb9a48e,0.75); scene.add(hemi);
  const key=new THREE.DirectionalLight(0xffffff,1.25); key.position.set(6,10,9); key.castShadow=true;
  key.shadow.mapSize.set(1024,1024); Object.assign(key.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:40}); scene.add(key);
  const rim=new THREE.DirectionalLight(0xffe2c4,0.55); rim.position.set(-8,4,-6); scene.add(rim);
  const fill=new THREE.DirectionalLight(0xdfe8ff,0.35); fill.position.set(-4,-3,8); scene.add(fill);
  const ground=new THREE.Mesh(new THREE.CircleGeometry(9,64),new THREE.ShadowMaterial({opacity:0.16}));
  ground.rotation.x=-Math.PI/2; ground.position.y=-5.2; ground.receiveShadow=true; scene.add(ground);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(6.2,6.4,0.35,72),new THREE.MeshStandardMaterial({color:new THREE.Color(0xe9dfcf).convertSRGBToLinear(),roughness:0.9}));
  disc.position.y=-5.4; disc.receiveShadow=true;

  const root=new THREE.Group(); scene.add(root);
  const clip=new THREE.Plane(new THREE.Vector3(0,0,-1),100);
  const mat=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:0.42,metalness:0,clearcoat:0.55,clearcoatRoughness:0.35,clippingPlanes:[clip],sheen:0});
  const immU={uImm:{value:0},uVeinC:{value:new THREE.Color(0.35,0.04,0.08)},uBump:{value:0.4}};
  mat.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,immU);
    sh.vertexShader=sh.vertexShader.replace("#include <common>","#include <common>\nvarying vec3 vObj;").replace("#include <begin_vertex>","#include <begin_vertex>\nvObj=position;");
    sh.fragmentShader=sh.fragmentShader.replace("#include <common>",`#include <common>
varying vec3 vObj; uniform float uImm; uniform vec3 uVeinC; uniform float uBump;
float nz(vec3 p){ return sin(p.x*1.7+sin(p.y*2.3))*sin(p.y*1.9+sin(p.z*2.1))*sin(p.z*2.3+sin(p.x*1.3)); }
float wallH(vec3 p){ return 0.55*nz(p*2.4)+0.3*nz(p*5.3+3.0)+0.15*nz(p*11.0+7.0); }`)
    .replace("#include <color_fragment>",`#include <color_fragment>
if(uImm>0.5){ float a=nz(vObj*1.9+1.3), b=nz(vObj*4.3+9.0); float v=max(1.0-smoothstep(0.0,0.07,abs(a)),0.7*(1.0-smoothstep(0.0,0.05,abs(b))));
  float lum=dot(diffuseColor.rgb,vec3(0.33)); float pale=1.0-smoothstep(0.35,0.7,lum); diffuseColor.rgb=mix(diffuseColor.rgb*(1.0-0.22*pale)*(1.0+0.45*pale*nz(vObj*3.0)),uVeinC,v*0.6*pale); }`)
    .replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
if(uImm>0.5){ float h=wallH(vObj); vec3 dpx=dFdx(-vViewPosition), dpy=dFdy(-vViewPosition); float dhx=dFdx(h), dhy=dFdy(h);
  vec3 r1=cross(dpy,normal), r2=cross(normal,dpx); float det=dot(dpx,r1); vec3 g=sign(det)*(dhx*r1+dhy*r2); normal=normalize(abs(det)*normal-g*uBump); }`);
  };
  mat.customProgramCacheKey=()=>"imm1";
  const capMat=new THREE.MeshStandardMaterial({color:0xb4463f,roughness:0.62,metalness:0,stencilWrite:true,stencilRef:0,stencilFunc:THREE.NotEqualStencilFunc,stencilFail:THREE.ReplaceStencilOp,stencilZFail:THREE.ReplaceStencilOp,stencilZPass:THREE.ReplaceStencilOp,side:THREE.DoubleSide});
  const cap=new THREE.Mesh(new THREE.PlaneGeometry(30,30),capMat); cap.renderOrder=1.1;
  cap.onAfterRender=r=>r.clearStencil();
  const stBase={depthWrite:false,depthTest:false,colorWrite:false,stencilWrite:true,stencilFunc:THREE.AlwaysStencilFunc,clippingPlanes:[clip]};
  const backM=new THREE.MeshBasicMaterial({...stBase,side:THREE.BackSide,stencilFail:THREE.IncrementWrapStencilOp,stencilZFail:THREE.IncrementWrapStencilOp,stencilZPass:THREE.IncrementWrapStencilOp});
  const frontM=new THREE.MeshBasicMaterial({...stBase,side:THREE.FrontSide,stencilFail:THREE.DecrementWrapStencilOp,stencilZFail:THREE.DecrementWrapStencilOp,stencilZPass:THREE.DecrementWrapStencilOp});
  let mesh=null, backMesh=null, frontMesh=null;
  root.add(cap); cap.visible=false;

  /* blood particles */
  const MAXP=900;
  const pGeo=new THREE.BufferGeometry();
  const pPos=new Float32Array(MAXP*3), pCol=new Float32Array(MAXP*3);
  pGeo.setAttribute("position",new THREE.BufferAttribute(pPos,3)); pGeo.setAttribute("color",new THREE.BufferAttribute(pCol,3));
  const spr=document.createElement("canvas"); spr.width=spr.height=64; { const g=spr.getContext("2d"); const gr=g.createRadialGradient(32,32,2,32,32,30); gr.addColorStop(0,"rgba(255,255,255,1)"); gr.addColorStop(.45,"rgba(255,255,255,.95)"); gr.addColorStop(1,"rgba(255,255,255,0)"); g.fillStyle=gr; g.fillRect(0,0,64,64); }
  const pMat=new THREE.PointsMaterial({size:0.42,vertexColors:true,map:new THREE.CanvasTexture(spr),transparent:true,depthWrite:false,alphaTest:0.25,clippingPlanes:[clip],sizeAttenuation:true});
  const points=new THREE.Points(pGeo,pMat); points.renderOrder=3; root.add(points);
  let flows=[], parts=[];

  const state={imm:false, spin:true, cut:false, labels:[], focus:[], showLabels:false, cutN:[0,0,-1], cutD:0.25, time:0, flowOn:true, extraAngle:0, spinT:0};
  let anchors={}, lastField=null, lastModel=null;


  /* ============ modo inmersivo: estar DENTRO del órgano ============ */
  const imm={yaw:0,pitch:0,dragYaw:0,gyro:false,gyroHave:false,gyroOff:0,recenter:false,move:0,vel:0,go:null,saved:null,base:null,t:0};
  const IPD=0.2, MARGIN=0.1, FOV=75;
  const immCam=new THREE.PerspectiveCamera(FOV,1,0.04,80); immCam.rotation.order="YXZ";
  const rig=new THREE.Group(); rig.add(immCam);
  const lamp=new THREE.PointLight(0xff9f80,0.35,9,1.3); immCam.add(lamp);
  const torch=new THREE.SpotLight(0xffe2c8,1.6,16,0.62,0.75,1.4); torch.position.set(0,0,0); torch.target.position.set(0,0,-1); immCam.add(torch,torch.target);
  const immAmb=new THREE.HemisphereLight(0xff9d84,0x4a1414,0.18);
  const IMM_BG=new THREE.Color("#2a0a0a"), IMM_FOG=new THREE.FogExp2(0x2a0808,0.1);
  function mkDust(N,H,size,op,add,sp){ const pos=new Float32Array(N*3), vel=new Float32Array(N*3);
    for(let i=0;i<N*3;i++){ pos[i]=(Math.random()*2-1)*H; vel[i]=(Math.random()*2-1)*sp; }
    const g=new THREE.BufferGeometry(); g.setAttribute("position",new THREE.BufferAttribute(pos,3));
    const m=new THREE.PointsMaterial({size,map:pMat.map,color:0xff6e5e,transparent:true,opacity:op,depthWrite:false,sizeAttenuation:true,blending:add?THREE.AdditiveBlending:THREE.NormalBlending});
    const pts=new THREE.Points(g,m); pts.frustumCulled=false; return {pts,pos,vel,N,H,g}; }
  const dustA=mkDust(300,2.8,0.09,0.9,false,0.14), dustB=mkDust(70,3.2,0.7,0.16,true,0.05);
  const dustL=[dustA,dustB];
  const fval=(x,y,z)=>lastField?lastField.f(x,y,z):1;
  const DIRS=(()=>{ const a=[]; const N=14; for(let i=0;i<N;i++){ const y=1-2*(i+.5)/N, r=Math.sqrt(1-y*y), t=i*2.39996; a.push([Math.cos(t)*r,y,Math.sin(t)*r]); } return a; })();
  function rayFree(p,d,maxD){ let t=0; for(let i=0;i<28&&t<maxD;i++){ const v=fval(p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t); if(v<0.02) return t; t+=Math.max(v,0.06); } return maxD; }
  function enclosed(p){ let hit=0; for(const d of DIRS) if(rayFree(p,d,6)<6) hit++; return hit/DIRS.length; }
  const okAt=(x,y,z)=>fval(x,y,z)>MARGIN && enclosed([x,y,z])>=0.6;
  function findFree(p){ if(!lastField||okAt(p[0],p[1],p[2])) return p; let best=null,bv=-1e9;
    for(let r=0.15;r<=1.5&&!best;r+=0.15) for(const d of DIRS){ const q=[p[0]+d[0]*r,p[1]+d[1]*r,p[2]+d[2]*r]; const v=fval(q[0],q[1],q[2]); if(v>MARGIN&&v>bv&&enclosed(q)>=0.6){ bv=v; best=q; } }
    return best||p; }
  function autoStation(){
    const c=[]; (lastModel?.holes||[]).forEach(h=>{ if(h.k==="t") c.push(h.pts[Math.floor(h.pts.length/2)]); else if(h.c) c.push(h.c); });
    const mn=lastField.mn, mx=lastField.mx; c.push(mn.map((v,i)=>(v+mx[i])/2));
    let best=null,bv=-1e9; for(const q of c){ const v=fval(q[0],q[1],q[2]); if(v>bv&&enclosed(q)>=0.6){ bv=v; best=q; } }
    if(!best) best=c[0];
    let bd=DIRS[0],bl=-1; for(const d of DIRS){ const l=rayFree(best,d,8); if(l>bl){ bl=l; bd=d; } }
    return {p:best,l:[best[0]+bd[0]*2,best[1]+bd[1]*2,best[2]+bd[2]*2]};
  }
  function organStation(focus,base){
    const b=base||(state.imm&&imm.base)||autoStation(); const skip=b.skip||[]; const a=(focus||[]).filter(k=>!skip.includes(k)).map(k=>lastModel?.anchors?.[k]).find(Boolean);
    return {p:b.p,skip:b.skip,l:(a&&V3.len(V3.sub(a,b.p))>0.5)?a:b.l};
  }
  function lookAngles(p,l){ const d=V3.sub(l,p), L=V3.len(d)||1; return {yaw:Math.atan2(-d[0],-d[2]), pitch:Math.asin(clampN(d[1]/L,-1,1))}; }
  const clampN=(v,a,b)=>Math.max(a,Math.min(b,v));
  const wrapPi=a=>{ while(a>Math.PI) a-=2*Math.PI; while(a<-Math.PI) a+=2*Math.PI; return a; };
  const sstep=t=>t*t*(3-2*t);
  const _v=new THREE.Vector3(), _q=new THREE.Quaternion(), _Y=new THREE.Vector3(0,1,0);
  function fwd(){ immCam.updateWorldMatrix(true,false); return immCam.getWorldDirection(_v); }
  function tryMove(dx,dy,dz){
    const p=rig.position;
    if(okAt(p.x+dx,p.y+dy,p.z+dz)){ p.x+=dx; p.y+=dy; p.z+=dz; return true; }
    let moved=false;
    for(const [ax,ay,az] of [[dx,0,0],[0,dy,0],[0,0,dz]]) if((ax||ay||az)&&okAt(p.x+ax,p.y+ay,p.z+az)){ p.x+=ax; p.y+=ay; p.z+=az; moved=true; }
    return moved;
  }
  function nudge(d){ const f=fwd(); tryMove(f.x*d,f.y*d,f.z*d); }
  /* gyroscope */
  const devQ=new THREE.Quaternion(), _e=new THREE.Euler(), _q1=new THREE.Quaternion(-Math.sqrt(0.5),0,0,Math.sqrt(0.5)), _q0=new THREE.Quaternion(), _Z=new THREE.Vector3(0,0,1);
  function onDev(e){
    if(e.alpha==null&&e.beta==null) return; imm.gyroHave=true;
    const r=Math.PI/180, o=((screen.orientation&&screen.orientation.angle)||window.orientation||0)*r;
    _e.set((e.beta||0)*r,(e.alpha||0)*r,-(e.gamma||0)*r,"YXZ"); devQ.setFromEuler(_e); devQ.multiply(_q1); devQ.multiply(_q0.setFromAxisAngle(_Z,-o));
  }
  function immGyro(on){
    if(!on){ window.removeEventListener("deviceorientation",onDev,true); imm.gyro=false; imm.gyroHave=false; return Promise.resolve("off"); }
    const DOE=window.DeviceOrientationEvent; if(!DOE) return Promise.resolve("na");
    const start=()=>{ window.addEventListener("deviceorientation",onDev,true); imm.gyro=true; imm.recenter=true; return "ok"; };
    if(typeof DOE.requestPermission==="function") return DOE.requestPermission().then(r=>r==="granted"?start():"denied").catch(()=>"denied");
    return Promise.resolve(start());
  }
  /* drag / pinch / wheel */
  { const el=renderer.domElement, ptrs=new Map(); let pd=0;
    el.addEventListener("pointerdown",ev=>{ if(!state.imm) return; try{ el.setPointerCapture(ev.pointerId); }catch(e){} ptrs.set(ev.pointerId,{x:ev.clientX,y:ev.clientY}); if(ptrs.size===2){ const [a,b]=[...ptrs.values()]; pd=Math.hypot(a.x-b.x,a.y-b.y); } });
    el.addEventListener("pointermove",ev=>{ if(!state.imm||!ptrs.has(ev.pointerId)) return; const o=ptrs.get(ev.pointerId), dx=ev.clientX-o.x, dy=ev.clientY-o.y; o.x=ev.clientX; o.y=ev.clientY;
      if(ptrs.size===1){ const k=0.0055; if(imm.gyro&&imm.gyroHave) imm.dragYaw+=dx*k; else { imm.yaw+=dx*k; imm.pitch=clampN(imm.pitch+dy*k,-1.45,1.45); } }
      else if(ptrs.size===2){ const [a,b]=[...ptrs.values()]; const d=Math.hypot(a.x-b.x,a.y-b.y); nudge((d-pd)*0.012); pd=d; } });
    const up=ev=>{ ptrs.delete(ev.pointerId); pd=0; };
    el.addEventListener("pointerup",up); el.addEventListener("pointercancel",up);
    el.addEventListener("wheel",ev=>{ if(!state.imm) return; ev.preventDefault(); nudge(-ev.deltaY*0.004); },{passive:false});
  }
  function immEnter(st,th){
    if(state.imm||!lastField) return false;
    const S=imm.saved={spin:state.spin,rotY:root.rotation.y,clipC:clip.constant,capVis:cap.visible,bg:scene.background,fog:scene.fog,side:mat.side,cc:mat.clearcoat,psz:pMat.size,exp:renderer.toneMappingExposure,touch:renderer.domElement.style.touchAction,
      ground:ground.visible,backVis:backMesh?backMesh.visible:true,frontVis:frontMesh?frontMesh.visible:true,cast:mesh?mesh.castShadow:true,camPos:camera.position.clone(),camQ:camera.quaternion.clone(),camZoom:camera.zoom,target:controls.target.clone()};
    state.imm=true; state.spin=false; root.rotation.y=0; controls.enabled=false; renderer.domElement.style.touchAction="none";
    clip.constant=100; cap.visible=false; if(backMesh) backMesh.visible=frontMesh.visible=false; if(mesh) mesh.castShadow=false;
    ground.visible=false; mat.side=THREE.DoubleSide; mat.clearcoat=0.1; pMat.size=0.17; pMat.opacity=0.8; pMat.blending=THREE.AdditiveBlending; pMat.alphaTest=0; pMat.needsUpdate=true; mat.needsUpdate=true;
    [hemi,key,rim,fill].forEach(l=>l.visible=false);
    th=th||{}; IMM_BG.set(th.bg||'#2a0810'); IMM_FOG.color.set(th.fog||'#2a0810'); imm.dens=th.dens||0.1; IMM_FOG.density=imm.dens; lamp.color.set(th.lamp||'#ff9f80'); torch.color.set(th.spot||'#ffe2c8'); dustL.forEach(D=>D.pts.material.color.set(th.dust||'#ff6e5e')); immU.uVeinC.value.set(...(th.vein||[0.35,0.04,0.08])); immU.uImm.value=1;
    scene.background=IMM_BG; scene.fog=IMM_FOG; scene.add(rig,immAmb,...dustL.map(d=>d.pts));
    imm.base=st||autoStation(); const p=findFree(imm.base.p); rig.position.set(p[0],p[1],p[2]);
    const a=lookAngles(p,imm.base.l); imm.yaw=a.yaw; imm.pitch=a.pitch; imm.dragYaw=0; imm.go=null; imm.vel=0; imm.move=0; imm.recenter=true;
    immCam.position.set(0,0,0);
    const cp=Math.cos(a.pitch), fw=[-Math.sin(a.yaw)*cp,Math.sin(a.pitch),-Math.cos(a.yaw)*cp];
    const p0=new THREE.Vector3(p[0]-fw[0]*7,p[1]-fw[1]*7,p[2]-fw[2]*7); rig.position.copy(p0);
    imm.go={t:0,dur:2.4,p0,p1:new THREE.Vector3(p[0],p[1],p[2]),y0:a.yaw,y1:a.yaw,a0:a.pitch,a1:a.pitch,fly:true}; immCam.fov=FOV+30; immCam.updateProjectionMatrix();
    return true;
  }
  function immGoto(st){
    if(!state.imm) return; const p=findFree(st.p), a=lookAngles(p,st.l);
    imm.base=st; imm.go={t:0,dur:1.1,p0:rig.position.clone(),p1:new THREE.Vector3(p[0],p[1],p[2]),y0:imm.yaw,y1:imm.yaw+wrapPi(a.yaw-imm.yaw),a0:imm.pitch,a1:a.pitch};
    if(imm.gyro&&imm.gyroHave){ imm.yaw=a.yaw; imm.dragYaw=0; imm.recenter=true; }
  }
  function immExit(){
    if(!state.imm) return; immGyro(false);
    const S=imm.saved; state.imm=false; immCam.fov=FOV; immCam.updateProjectionMatrix(); scene.remove(rig,immAmb,...dustL.map(d=>d.pts)); immU.uImm.value=0;
    [hemi,key,rim,fill].forEach(l=>l.visible=true);
    scene.background=S.bg; scene.fog=S.fog; mat.side=S.side; mat.clearcoat=S.cc; pMat.size=S.psz; pMat.opacity=1; pMat.blending=THREE.NormalBlending; pMat.alphaTest=0.25; pMat.needsUpdate=true; mat.needsUpdate=true; ground.visible=S.ground;
    clip.constant=S.clipC; cap.visible=S.capVis; if(backMesh){ backMesh.visible=S.backVis; frontMesh.visible=S.frontVis; } if(mesh) mesh.castShadow=S.cast;
    root.rotation.y=S.rotY; state.spin=S.spin; controls.enabled=true; renderer.domElement.style.touchAction=S.touch;
    camera.position.copy(S.camPos); camera.quaternion.copy(S.camQ); camera.zoom=S.camZoom; camera.updateProjectionMatrix(); controls.target.copy(S.target); controls.update();
    resize(); last=performance.now(); imm.saved=null;
    const ctx=overlay.getContext("2d"); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,overlay.width,overlay.height);
  }
  function immUpdate(dt){
    imm.t+=dt;
    if(imm.go){ const g=imm.go; g.t+=dt/g.dur; const k=sstep(Math.min(1,g.t)); rig.position.lerpVectors(g.p0,g.p1,k);
      if(!(imm.gyro&&imm.gyroHave)){ imm.yaw=g.y0+(g.y1-g.y0)*k; imm.pitch=g.a0+(g.a1-g.a0)*k; } if(g.fly){ immCam.fov=FOV+30*(1-k); immCam.updateProjectionMatrix(); IMM_FOG.density=imm.dens*(0.35+0.65*k); } if(g.t>=1){ if(g.fly){ immCam.fov=FOV; immCam.updateProjectionMatrix(); IMM_FOG.density=imm.dens; } imm.go=null; } }
    else { const mv=imm.move; imm.vel+=(mv*1.5-imm.vel)*Math.min(1,dt*6); if(Math.abs(imm.vel)>0.01) nudge(imm.vel*dt); }
    {
      if(imm.gyro&&imm.gyroHave){
        if(imm.recenter){ const f=_v.set(0,0,-1).applyQuaternion(devQ); imm.gyroOff=imm.yaw-Math.atan2(-f.x,-f.z); imm.dragYaw=0; imm.recenter=false; }
        _q.setFromAxisAngle(_Y,imm.gyroOff+imm.dragYaw); immCam.quaternion.copy(_q).multiply(devQ);
      } else immCam.rotation.set(imm.pitch,imm.yaw,0);
    }
    const rp=rig.position;
    dustL.forEach(D=>{ for(let i=0;i<D.N;i++){ for(let a=0;a<3;a++){ const j=i*3+a; D.pos[j]+=D.vel[j]*dt; const d=D.pos[j]-rp.getComponent(a); if(d>D.H) D.pos[j]-=2*D.H; else if(d<-D.H) D.pos[j]+=2*D.H; } } D.g.attributes.position.needsUpdate=true; });
    lamp.intensity=0.35+0.18*Math.pow(Math.max(0,Math.sin(imm.t*6.5)),3);
    placeParticles();
  }
  function immRender(){
    const w=W(), h=Hh(); const ctx=overlay.getContext("2d"); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,overlay.width,overlay.height);
    immCam.aspect=w/h; immCam.updateProjectionMatrix(); renderer.render(scene,immCam);
  }

  function setMesh(pos,idx,colors){
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(pos,3));
    g.setAttribute("color",new THREE.BufferAttribute(colors,3));
    g.setIndex(idx); g.computeVertexNormals();
    if(mesh){ root.remove(mesh,backMesh,frontMesh); mesh.geometry.dispose(); }
    mesh=new THREE.Mesh(g,mat); mesh.castShadow=true; mesh.renderOrder=2;
    backMesh=new THREE.Mesh(g,backM); backMesh.renderOrder=1;
    frontMesh=new THREE.Mesh(g,frontM); frontMesh.renderOrder=1;
    backMesh.visible=frontMesh.visible=!state.imm; mesh.castShadow=!state.imm;
    root.add(backMesh,frontMesh,mesh);
  }
  function build(model,h){
    const field=makeField(model);
    const {pos,idx}=polygonize(field,h);
    const col=new Float32Array(pos.length); const cache=new Map();
    const foc=new Set(state.focus);
    for(let i=0;i<pos.length;i+=3){
      const hex=field.color(pos[i],pos[i+1],pos[i+2]);
      let c=cache.get(hex); if(!c){ c=hexRGB(hex).map(v=>Math.pow(v,2.2)); cache.set(hex,c); }
      col[i]=c[0]; col[i+1]=c[1]; col[i+2]=c[2];
    }
    if(foc.size){ // brighten focused components
      for(let i=0;i<pos.length;i+=3){ const o=field.owner(pos[i],pos[i+1],pos[i+2]); if(o&&foc.has(o.id)){ col[i]=Math.min(1,col[i]*1.25+0.06); col[i+1]=Math.min(1,col[i+1]*1.25+0.05); col[i+2]=Math.min(1,col[i+2]*1.2+0.03);} }
    }
    setMesh(pos,idx,col); lastField=field; lastModel=model;
    anchors=model.anchors||{}; flows=model.flows||[]; parts=model.partNames||{};
    if(model.capColor) capMat.color.set(model.capColor).convertSRGBToLinear();
    return {verts:pos.length/3};
  }
  function setCut(on,n,d){
    state.cut=on; if(n) state.cutN=n; if(d!=null) state.cutD=d;
    clip.normal.set(...state.cutN); clip.constant = (on&&!state.imm)? state.cutD : 100;
    cap.visible=on&&!state.imm;
    const nn=new THREE.Vector3(...state.cutN);
    cap.position.copy(nn.clone().multiplyScalar(-state.cutD));
    cap.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),nn.clone().negate());
  }
  function placeParticles(){
    let n=0;
    const tt=state.time;
    for(const fl of flows){
      const cnt=Math.round(fl.count||0); if(!cnt) continue;
      const L=fl.len||(fl.len=pathLen(fl.pts)); let c=hexRGB(fl.color).map(v=>Math.pow(v*0.62,2.2)); if(state.imm){ const h=hexRGB(fl.color); c=h[2]>h[0]? [0.34,0.3,0.8] : [0.85,0.1,0.08]; }
      for(let i=0;i<cnt && n<MAXP;i++){
        const u= state.phase!=null ? ((i+state.phase*3)/cnt)%1 : ((i/cnt)+tt*(fl.speed||0.12)*(6/L))%1;
        const p=pathAt(fl.pts,L,u); const j=(i*7919)%13/13-0.5, jj=(i*104729)%11/11-0.5;
        pPos[n*3]=p[0]+j*0.18; pPos[n*3+1]=p[1]+jj*0.18; pPos[n*3+2]=p[2]+(j*jj)*0.3;
        pCol[n*3]=c[0]; pCol[n*3+1]=c[1]; pCol[n*3+2]=c[2]; n++;
      }
    }
    pGeo.setDrawRange(0,state.flowOn?n:0); pGeo.attributes.position.needsUpdate=true; pGeo.attributes.color.needsUpdate=true;
  }
  function project(p){ const v=new THREE.Vector3(...p); root.localToWorld(v); v.project(camera); return [(v.x*.5+.5), (-v.y*.5+.5), v.z]; }
  function drawLabels(ctx,w,h,scale=1,capture=false){
    if(!capture && w/scale<640) scale*=0.82;
    const RM=capture?10:62;
    const show=state.showLabels? Object.keys(anchors) : state.focus.filter(k=>anchors[k]);
    const pulse=0.5+0.5*Math.sin(state.time*4);
    const items=show.map(k=>{ const p=project(anchors[k]); return {k,x:p[0]*w,y:p[1]*h,name:(parts[k]||k)}; });
    // place label boxes to the side the anchor is on
    const left=items.filter(i=>i.x<w/2).sort((a,b)=>a.y-b.y), right=items.filter(i=>i.x>=w/2).sort((a,b)=>a.y-b.y);
    ctx.save(); ctx.font=`600 ${13*scale}px Inter, system-ui, sans-serif`; ctx.textBaseline="middle";
    const lay=(arr,side)=>{ let lastY=-1e9; const gap=26*scale;
      arr.forEach(it=>{ let y=Math.max(it.y,lastY+gap); y=Math.min(Math.max(y,22*scale),h-22*scale); lastY=y;
        const tw=ctx.measureText(it.name).width+18*scale, bh=22*scale;
        const bx= side<0 ? Math.max(10*scale, Math.min(it.x-60*scale-tw, w*0.22-tw/2)) : Math.min(w-RM*scale-tw, Math.max(it.x+60*scale, w*0.78-tw/2));
        const ex= side<0? bx+tw : bx;
        const foc=state.focus.includes(it.k);
        ctx.strokeStyle= foc? "rgba(217,95,30,.95)":"rgba(40,32,24,.55)"; ctx.lineWidth=1.4*scale;
        ctx.beginPath(); ctx.moveTo(it.x,it.y); ctx.lineTo(ex,y); ctx.stroke();
        ctx.fillStyle= foc? "#d95f1e":"rgba(40,32,24,.8)"; ctx.beginPath(); ctx.arc(it.x,it.y,(foc?3.5+2*pulse:3)*scale,0,7); ctx.fill();
        if(foc){ ctx.strokeStyle=`rgba(217,95,30,${0.5-0.4*pulse})`; ctx.lineWidth=2*scale; ctx.beginPath(); ctx.arc(it.x,it.y,(9+8*pulse)*scale,0,7); ctx.stroke(); }
        ctx.fillStyle= foc? "#d95f1e":"rgba(255,252,246,.94)"; roundRect(ctx,bx,y-bh/2,tw,bh,bh/2); ctx.fill();
        if(!foc){ ctx.strokeStyle="rgba(40,32,24,.18)"; ctx.lineWidth=1*scale; ctx.stroke(); }
        ctx.fillStyle= foc? "#fff":"#2a2118"; ctx.fillText(it.name,bx+9*scale,y+0.5*scale);
      }); };
    lay(left,-1); lay(right,1); ctx.restore();
  }
  function roundRect(c,x,y,w,h,r){ c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r); c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r); c.arcTo(x,y,x+w,y,r); c.closePath(); }
  function resize(){ const w=W(), h=Hh(); if(!w||!h) return; renderer.setSize(w,h,false); renderer.domElement.style.width=w+"px"; renderer.domElement.style.height=h+"px"; camera.aspect=w/h; camera.zoom=Math.min(1,(w/h)/1.05); camera.updateProjectionMatrix();
    const dpr=Math.min(2,window.devicePixelRatio||1); overlay.width=w*dpr; overlay.height=h*dpr; overlay.style.width=w+"px"; overlay.style.height=h+"px"; }
  new ResizeObserver(resize).observe(host); resize();
  window.addEventListener('resize',resize); window.addEventListener('orientationchange',()=>{ resize(); setTimeout(resize,150); setTimeout(resize,500); });
  let last=performance.now(), paused=false, userBusy=false;
  controls.addEventListener("start",()=>{ userBusy=true; });
  controls.addEventListener("end",()=>{ setTimeout(()=>userBusy=false,2500); });
  const hooks=[];
  function frame(now){
    requestAnimationFrame(frame);
    if(paused) return;
    const dt=Math.min(0.05,(now-last)/1000); last=now; state.time+=dt;
    hooks.forEach(fn=>fn(dt));
    if(state.imm){ immUpdate(dt); immRender(); return; }
    if(state.spin && !userBusy){ state.spinT+=dt; root.rotation.y = 0.32*Math.sin(state.spinT*0.45); }
    controls.update(); placeParticles(); renderer.render(scene,camera);
    const ctx=overlay.getContext("2d"); const dpr=overlay.width/Math.max(1,W()); ctx.setTransform(1,0,0,1,0,0); ctx.clearRect(0,0,overlay.width,overlay.height);
    drawLabels(ctx,overlay.width,overlay.height,dpr);
  }
  requestAnimationFrame(frame);
  function pathLen(pts){ let L=0; for(let i=1;i<pts.length;i++) L+=V3.len(V3.sub(pts[i],pts[i-1])); return L; }
  function pathAt(pts,L,u){ let d=u*L; for(let i=1;i<pts.length;i++){ const s=V3.len(V3.sub(pts[i],pts[i-1])); if(d<=s) return V3.lerp(pts[i-1],pts[i],d/s); d-=s; } return pts[pts.length-1]; }

  /* offline frame rendering for exports */
  let capSave=null;
  function beginCapture(w,h){ paused=true; capSave={a:root.rotation.y,t:state.time,w:W(),h:Hh()}; renderer.setPixelRatio(1); renderer.setSize(w,h,false); camera.aspect=w/h; camera.updateProjectionMatrix(); }
  function captureFrame(w,h,{angle=null,time=null,phase=null,into=null}={}){
    if(angle!=null) root.rotation.y=angle; if(time!=null) state.time=time; state.phase=phase;
    controls.update(); placeParticles(); renderer.render(scene,camera);
    const c=into||document.createElement("canvas"); c.width=w; c.height=h; const x=c.getContext("2d");
    x.drawImage(renderer.domElement,0,0,w,h); drawLabels(x,w,h,w/900,true); return c;
  }
  function endCapture(){ if(!capSave) return; state.phase=null; renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1)); renderer.setSize(capSave.w,capSave.h,false); camera.aspect=capSave.w/capSave.h; camera.updateProjectionMatrix(); root.rotation.y=capSave.a; state.time=capSave.t; capSave=null; paused=false; last=performance.now(); }
  const immAPI={enter:immEnter,exit:immExit,goto:immGoto,gyro:immGyro,hold:d=>{ imm.move=d; },organStation,
    info:()=>({gyro:imm.gyro&&imm.gyroHave,flying:!!(imm.go&&imm.go.fly),pos:rig.position.toArray(),yaw:imm.yaw,pitch:imm.pitch}),nudge,probe:(p)=>({free:fval(p[0],p[1],p[2]),enc:enclosed(p)}),stationFree:findFree};
  return {imm:immAPI,state,build,setCut,renderer,camera,controls,root,beginCapture,captureFrame,endCapture,hooks,
    pause:v=>{paused=v; last=performance.now();},
    resetView:()=>{ camera.position.set(0,1.2,19); controls.target.set(0,0.4,0); root.rotation.y=0; state.spinT=0; controls.update(); },
    setCam:(p,t)=>{ camera.position.set(...p); if(t) controls.target.set(...t); controls.update(); },
    canvas:renderer.domElement, frameCanvas:(w,h)=>{ const c=document.createElement("canvas"); c.width=w; c.height=h; const x=c.getContext("2d"); x.drawImage(renderer.domElement,0,0,w,h); x.drawImage(overlay,0,0,w,h); return c; }};
}
