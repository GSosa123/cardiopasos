/* ============ organ models ============ */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const NUM = ["vsd","ps","ov","rvh","coa","pda","patch","spell","labels","flow","cut"];
const FIG0 = {vsd:0,ps:0,ov:0,rvh:0,coa:0,pda:0,patch:0,spell:0,labels:0,flow:1,cut:1,focus:[]};
const PARTS = {
  ra:"Aurícula derecha", la:"Aurícula izquierda", rv:"Ventrículo derecho", lv:"Ventrículo izquierdo",
  pa:"Arteria pulmonar", ao:"Aorta", svc:"Vena cava superior", ivc:"Vena cava inferior",
  pv:"Venas pulmonares", rvot:"Salida del VD", vsd:"CIV", septum:"Tabique", pda:"Ductus",
  coa:"Coartación", rvh:"Pared del VD", patch:"Parche", tv:"Tricúspide", mv:"Mitral"
};
function normFig(f){ const o={...FIG0,...(f||{})}; NUM.forEach(k=>{ if(typeof f?.[k]==="boolean") o[k]=f[k]?1:0; o[k]=clamp(+o[k]||0,0,1); }); if(f&&f.cut==null) o.cut=1; if(f&&f.flow==null) o.flow=1;
  o.focus=Array.isArray(o.focus)?o.focus.filter(x=>PARTS[x]):[]; return o; }

function physio(f){
  const vsd = f.vsd*(1-f.patch);
  const n = vsd>0.15 ? clamp((f.ps-0.45)/0.55,0,1)*clamp(vsd/0.5,0,1) : 0;
  let lr = vsd>0.15 && n<0.02 ? Math.max(0, vsd*(1-1.5*f.ps)) : 0;
  const lrP = f.pda*(n>0.02?0:0.4);
  const venous = 70 - 8*f.spell;
  const rvSat = Math.min(90, venous + 18*lr);
  const paSat = Math.min(92, rvSat + 10*lrP);
  const aoSat = 98 - 30*n - 12*f.spell*(n>0?1:0);
  const qpqs = n>0.02 ? Math.max(0.3, 1 - 0.45*n - 0.2*f.spell) : 1 + 1.6*lr + 1.3*lrP;
  const bigVsd = vsd>0.4;
  let pRV = (bigVsd && (f.ps>0.4 || lr>0.45)) ? 100 : 25 + 75*f.ps + 50*lr;
  pRV = Math.min(pRV, 110) + 4*f.rvh*(f.ps>0.2?1:0);
  const pPA = f.ps>0.4 ? Math.max(12, 25-12*f.ps) : (bigVsd ? Math.min(pRV,100) : 25 + 50*lr) + 30*lrP;
  const grad = 60*f.coa;
  return {vsd,n,lr,lrP,venous,rvSat,paSat,aoSat,qpqs,pRV,pPA,grad};
}
function readouts(f){ const P=physio(f); const r=[["SatO₂ aorta",Math.round(P.aoSat)+" %"],["SatO₂ AP",Math.round(P.paSat)+" %"],["Qp:Qs",P.qpqs.toFixed(1).replace(".",",")],["P sist. VD",Math.round(P.pRV)+" mmHg"],["P sist. AP",Math.round(P.pPA)+" mmHg"]];
  if(f.coa>0.05) r.push(["Gradiente CoA",Math.round(P.grad)+" mmHg"]); return r; }

const COL={vent:"#c24a43", atr:"#d4766c", ao:"#d63b36", pa:"#4f6fd0", vein:"#5468c2", pv:"#d4473f", fat:"#e6c48a", patch:"#f4efe4"};
function heartModel(f){
  const {E,T,S}=P3; const P=physio(f);
  const vsd=f.vsd*(1-f.patch), ps=f.ps, ov=f.ov, rvh=f.rvh, coa=f.coa, pda=f.pda;
  const rootX=0.35-0.62*ov;
  const VSDC=[0.12,0.15,0.2];
  const aoPts=[[rootX,0.6,-0.05],[rootX-0.12,2.3,0.15],[0.2,3.85,-0.25],[1.15,4.5,-1.15],[2.0,4.1,-2.15],[2.25,2.6,-2.75],[2.3,-0.4,-2.8]];
  const cw=1-0.6*coa;
  const solids=[
    E("lv",[1.25,-0.95,-0.35],[2.0,2.85,2.0],[0,0,0.55],COL.vent),
    E("rv",[-0.85,-0.6,0.45],[1.95*(1+0.05*rvh),2.5,1.7*(1+0.08*rvh)],[0,0,0.45],COL.vent),
    E("ra",[-2.3,1.45,0.1],[1.45,1.35,1.35],null,COL.atr),
    E("la",[1.05,1.75,-0.7],[1.55,1.15,1.25],null,COL.atr),
    T("rvot",[[-0.95,0.0,0.75],[-0.55,0.8,1.2]],0.78,COL.vent),
    T("ao",aoPts,[0.78,0.76,0.72,0.68,0.62*cw,0.62,0.6],COL.ao),
    T("pa",[[-0.55,0.7,1.2],[0.0,2.45,1.3],[0.7,3.35,0.5]],[0.7,0.68,0.66],COL.pa),
    T("pa",[[0.7,3.35,0.5],[1.85,3.45,-0.5],[2.7,3.2,-0.9]],[0.5,0.46,0.42],COL.pa),
    T("pa",[[0.7,3.35,0.5],[-0.3,3.45,-0.95],[-1.7,3.25,-1.0]],[0.5,0.46,0.42],COL.pa),
    T("svc",[[-2.45,4.4,0.0],[-2.4,2.2,0.05]],0.52,COL.vein),
    T("ivc",[[-2.2,-2.4,-0.25],[-2.3,0.4,0.0]],0.56,COL.vein),
    T("pv",[[2.95,2.3,-1.5],[1.9,1.95,-1.05]],0.3,COL.pv), T("pv",[[2.95,1.3,-1.45],[1.9,1.5,-1.0]],0.3,COL.pv),
    T("pv",[[-0.75,2.35,-1.6],[0.25,1.95,-1.1]],0.3,COL.pv), T("pv",[[-0.75,1.35,-1.55],[0.25,1.5,-1.05]],0.3,COL.pv)
  ];
  if(pda>0.04) solids.push(T("pda",[[1.55,3.5,-0.25],[1.95,3.95,-1.75]],0.14+0.2*pda,COL.ao));
  if(f.patch>0.05 && f.vsd>0.05) solids.push(S("patch",VSDC,0.22+0.32*f.vsd,COL.patch));
  const ext=(a,b,s=0.6)=>{ const d=V3.sub(b,a), L=V3.len(d)||1; return V3.add(b,V3.mul(d,s/L)); };
  const lvC=satColor(98), rvC=satColor(P.rvSat), vC=satColor(P.venous), aoC=satColor(P.aoSat), paC=satColor(P.paSat);
  const rvotR=0.52*(1-0.75*ps);
  const holes=[
    E("lv",[1.35,-1.05,-0.35],[1.15,2.1,1.15],[0,0,0.55],lvC),
    E("rv",[-1.05,-0.62,0.5],[1.32-0.42*rvh,1.95-0.3*rvh,1.12-0.38*rvh],[0,0,0.45],rvC),
    E("ra",[-2.3,1.45,0.1],[1.08,0.98,0.98],null,vC),
    E("la",[1.05,1.75,-0.7],[1.18,0.82,0.92],null,lvC),
    T("tv",[[-1.95,0.95,0.25],[-1.35,0.15,0.45]],0.5,vC),
    T("mv",[[0.95,1.2,-0.6],[1.15,0.35,-0.45]],0.5,lvC),
    T("rvot",[[-1.05,-0.05,0.72],[-0.6,0.8,1.2],[-0.35,1.35,1.25]],[0.55*(1-0.4*ps),rvotR,0.5*(1-0.55*ps)],rvC),
    T("pa",[[-0.35,1.35,1.25],[0.0,2.45,1.3],[0.7,3.35,0.5]],[0.5*(1-0.55*ps),0.5,0.48],paC),
    T("pa",[[0.7,3.35,0.5],[1.85,3.45,-0.5],ext([1.85,3.45,-0.5],[2.7,3.2,-0.9])],[0.32,0.3,0.28],paC),
    T("pa",[[0.7,3.35,0.5],[-0.3,3.45,-0.95],ext([-0.3,3.45,-0.95],[-1.7,3.25,-1.0])],[0.32,0.3,0.28],paC),
    T("ao",[[0.95,-0.15,-0.2],[rootX,0.6,-0.05]],0.5,aoC),
    T("ao",[...aoPts.slice(0,6),ext(aoPts[5],aoPts[6])],[0.56,0.55,0.52,0.48,0.44*(1-0.72*coa),0.42,0.42],aoC),
    T("svc",[[-2.45,4.9,0.0],[-2.35,1.6,0.1]],0.36,vC),
    T("ivc",[[-2.18,-2.9,-0.25],[-2.3,1.0,0.05]],0.38,vC),
    T("pv",[[3.4,2.45,-1.65],[1.6,1.9,-0.95]],0.18,lvC), T("pv",[[3.4,1.25,-1.6],[1.6,1.55,-0.95]],0.18,lvC),
    T("pv",[[-1.2,2.4,-1.75],[0.5,1.9,-1.0]],0.18,lvC), T("pv",[[-1.2,1.3,-1.7],[0.5,1.55,-1.0]],0.18,lvC)
  ];
  if(ov>0.25) holes.push(T("ao",[[-0.55,-0.25,0.35],[rootX,0.6,-0.05]],0.3+0.2*ov,aoC));
  if(vsd>0.04) holes.push(S("vsd",VSDC,0.16+0.42*vsd,satColor((P.n>0.02?P.venous:98)*0.5+P.rvSat*0.5)));
  if(pda>0.04) holes.push(T("pda",[[1.4,3.45,-0.05],[2.05,4.05,-2.0]],0.05+0.13*pda,paC));
  const paint=[];
  // flows
  const venPath=(start)=>[...start,[-2.3,1.3,0.12],[-1.75,0.65,0.3],[-1.25,-0.5,0.5],[-1.2,-1.4,0.5],[-0.9,-0.6,0.6],[-0.85,0.25,0.85],[-0.4,1.4,1.25],[0.0,2.45,1.3],[0.7,3.35,0.5]];
  const kV=f.flow? 1:0;
  const flows=[
    {pts:venPath([[-2.42,4.8,0.0],[-2.4,2.4,0.05]]),color:vC,count:kV*70*Math.max(.35,1-0.6*P.n),speed:0.13},
    {pts:venPath([[-2.18,-2.8,-0.25],[-2.28,0.2,0.0]]),color:vC,count:kV*55*Math.max(.35,1-0.6*P.n),speed:0.13},
    {pts:[[0.7,3.35,0.5],[1.85,3.45,-0.5],[2.7,3.2,-0.9]],color:paC,count:kV*16*Math.max(.3,P.qpqs/1.6),speed:0.1},
    {pts:[[0.7,3.35,0.5],[-0.3,3.45,-0.95],[-1.7,3.25,-1.0]],color:paC,count:kV*16*Math.max(.3,P.qpqs/1.6),speed:0.1},
    {pts:[[3.3,2.4,-1.6],[1.05,1.75,-0.7],[1.05,0.8,-0.5],[1.4,-0.6,-0.3],[1.8,-2.2,-0.35],[1.2,-0.9,-0.3],[0.9,-0.1,-0.15],[rootX,0.65,-0.05],...aoPts.slice(1)],color:aoC,count:kV*85*Math.min(1.6,0.7+0.3*P.qpqs),speed:0.13},
    {pts:[[-1.1,1.3,-1.7],[1.05,1.75,-0.7],[1.05,0.8,-0.5],[1.4,-0.6,-0.3],[1.8,-2.2,-0.35],[1.2,-0.9,-0.3],[0.9,-0.1,-0.15],[rootX,0.65,-0.05],...aoPts.slice(1)],color:aoC,count:kV*40,speed:0.13}
  ];
  if(P.lr>0.02) flows.push({pts:[[1.4,-1.2,-0.3],[0.9,-0.2,0.0],VSDC,[-0.7,-0.1,0.6],[-0.85,0.25,0.85],[-0.4,1.4,1.25],[0.0,2.45,1.3],[0.7,3.35,0.5]],color:lvC,count:kV*60*P.lr,speed:0.16});
  if(P.n>0.02) flows.push({pts:[[-1.2,-1.3,0.5],[-0.6,-0.4,0.4],VSDC,[rootX,0.65,-0.05],...aoPts.slice(1)],color:vC,count:kV*80*P.n,speed:0.14});
  if(P.lrP>0.02) flows.push({pts:[[2.0,4.1,-2.15],[1.95,3.95,-1.75],[1.55,3.5,-0.25],[0.7,3.35,0.5],[-0.3,3.45,-0.95]],color:aoC,count:kV*30*P.lrP/0.4,speed:0.12});
  const anchors={ra:[-2.5,1.45,0.2],la:[1.1,1.85,-0.4],rv:[-1.2,-1.0,0.3],lv:[1.6,-1.4,-0.2],ao:[0.3,3.95,-0.25],pa:[0.05,2.55,1.25],
    svc:[-2.45,3.8,0.0],ivc:[-2.25,-1.9,-0.1],pv:[2.7,2.2,-1.4],rvot:[-0.65,0.7,1.0],septum:[0.25,-1.1,0.15],tv:[-1.65,0.55,0.35],mv:[1.05,0.75,-0.5],rvh:[-2.45,-0.8,0.45]};
  if(vsd>0.04||f.patch>0.05) anchors.vsd=VSDC;
  if(f.patch>0.05) anchors.patch=VSDC;
  if(pda>0.04) anchors.pda=[1.75,3.75,-1.0];
  if(coa>0.04) anchors.coa=[2.0,4.1,-2.15];
  return {solids,holes,paint,flows,anchors,partNames:PARTS,k:0.42,kh:0.16,capColor:"#dd9a8c",cut:{n:[0,0,-1],d:0.22}};
}

/* ---------- generic organ models (built-in presets and Claude-built specs) ---------- */
function organModel(spec,fig){
  const hide=new Set(fig?.hide||[]);
  const solids=[], holes=[], anchors={}, names={};
  for(const p of spec.parts||[]){
    if(hide.has(p.id)) continue;
    names[p.id]=p.name||p.id;
    const o={bump:p.bump||0,bf:p.bf||5};
    let prim;
    const rot=p.rot?p.rot.map(Number):null;
    if(p.shape==="tube") prim=P3.T(p.id,p.pts,p.r,p.color,o);
    else if(p.shape==="torus") prim=P3.O(p.id,p.c,p.R||1,p.r||0.2,rot,p.color,o);
    else if(p.shape==="box") prim=P3.B(p.id,p.c,p.h||[1,1,1],p.rad||0.1,rot,p.color,o);
    else prim=P3.E(p.id,p.c,p.r,rot,p.color,o);
    (p.hole?holes:solids).push(prim);
    if(p.hollow && !p.hole){
      const t=+p.hollow, lin=p.lining||shade(p.color,-0.25);
      let h=null;
      if(prim.k==="t"){ const rs=prim.rs.map(r=>Math.max(0.05,r-t)); h=P3.T(p.id,extendTube(p.pts,0.4),[rs[0],...rs,rs[rs.length-1]],lin); }
      else if(prim.k==="e") h=P3.E(p.id,p.c,prim.r.map(r=>Math.max(0.08,r-t)),rot,lin);
      if(h) holes.push(h);
    }
    anchors[p.id]=p.anchor||labelPoint(p);
  }
  return {solids,holes,paint:spec.paint||[],flows:[],anchors,partNames:names,k:spec.k||0.25,kh:0.12,capColor:spec.capColor||"#c98e7c",cut:spec.cut||{n:[0,0,-1],d:0}};
}
function extendTube(pts,s){ if(pts.length<2) return pts; const a=pts[0],b=pts[1],y=pts[pts.length-2],z=pts[pts.length-1];
  const d0=V3.sub(a,b),L0=V3.len(d0)||1, d1=V3.sub(z,y),L1=V3.len(d1)||1; return [V3.add(a,V3.mul(d0,s/L0)),...pts,V3.add(z,V3.mul(d1,s/L1))]; }
function labelPoint(p){ if(p.shape==="tube"){ const m=p.pts[Math.floor(p.pts.length/2)]; return m; } const r=Array.isArray(p.r)?p.r:[p.r,p.r,p.r]; return [p.c[0],p.c[1]+0.3*r[1],p.c[2]+0.75*(r[2]||r[0])]; }
function shade(hex,amt){ const c=hexRGB(hex||"#cccccc").map(v=>clamp(v+(amt<0?v*amt:(1-v)*amt),0,1)); return "#"+c.map(v=>Math.round(v*255).toString(16).padStart(2,"0")).join(""); }

const ORGANS = {
  pulmones:{name:"Pulmones y vía aérea",imm:{p:[0,4.7,0.2],l:[0,2.4,0.1]},cut:{n:[0,0,-1],d:0},capColor:"#e3a1a3",k:0.3,parts:[
    {id:"pd",name:"Pulmón derecho",shape:"ellipsoid",c:[-1.95,0,0],r:[1.55,2.9,1.5],rot:[0,0,-0.08],color:"#e9959a",bump:0.04,bf:4},
    {id:"pi",name:"Pulmón izquierdo",shape:"ellipsoid",c:[1.95,-0.1,0],r:[1.4,2.8,1.45],rot:[0,0,0.08],color:"#e48c92",bump:0.04,bf:4},
    {id:"tra",name:"Tráquea",shape:"tube",pts:[[0,5.2,0.2],[0,2.7,0.1]],r:0.38,color:"#efe2cc",hollow:0.12,lining:"#d98b86"},
    {id:"bpd",name:"Bronquio principal derecho",shape:"tube",pts:[[0,2.7,0.1],[-1.1,1.8,0.1],[-1.8,0.9,0.05]],r:[0.3,0.26,0.2],color:"#efe2cc",hollow:0.09,lining:"#d98b86"},
    {id:"bpi",name:"Bronquio principal izquierdo",shape:"tube",pts:[[0,2.7,0.1],[1.2,1.95,0.1],[1.85,0.8,0.05]],r:[0.28,0.24,0.19],color:"#efe2cc",hollow:0.09,lining:"#d98b86"},
    {id:"br1",name:"Bronquios lobares",shape:"tube",pts:[[-1.8,0.9,0.05],[-2.4,-0.6,0.1],[-2.5,-1.8,0.1]],r:[0.17,0.13,0.09],color:"#f1e6d4",hole:true},
    {id:"br2",name:"Bronquios lobares",shape:"tube",pts:[[1.85,0.8,0.05],[2.3,-0.7,0.05],[2.4,-1.8,0.05]],r:[0.16,0.12,0.08],color:"#f1e6d4",hole:true},
    {id:"br3",name:"Bronquio superior",shape:"tube",pts:[[-1.6,1.2,0.05],[-2.3,2.0,0.05]],r:[0.14,0.09],color:"#f1e6d4",hole:true},
    {id:"br4",name:"Bronquio superior",shape:"tube",pts:[[1.7,1.1,0.05],[2.2,2.0,0.05]],r:[0.13,0.08],color:"#f1e6d4",hole:true},
    {id:"fis",name:"Cisura oblicua",shape:"box",c:[-2.0,-0.2,0],h:[1.8,0.02,1.8],rad:0.02,rot:[0,0,0.55],color:"#b56c70",hole:true}]},
  rinon:{name:"Riñón",cut:{n:[0,0,-1],d:0},capColor:"#9c3b35",k:0.35,parts:[
    {id:"cor",name:"Corteza renal",shape:"ellipsoid",c:[0.4,0,0],r:[1.7,2.7,1.15],color:"#a8433b"},
    {id:"hil",name:"Hilio",shape:"ellipsoid",c:[-1.75,0,0],r:[0.95,1.15,1.6],color:"#a8433b",hole:true},
    {id:"pel",name:"Pelvis renal",shape:"ellipsoid",c:[-0.35,0,0],r:[0.75,0.95,0.42],color:"#ecd27f",hole:true},
    {id:"cal1",name:"Cálices",shape:"tube",pts:[[-0.3,0.4,0],[0.5,1.5,0]],r:[0.3,0.22],color:"#ecd27f",hole:true},
    {id:"cal2",name:"Cálices",shape:"tube",pts:[[-0.3,-0.4,0],[0.5,-1.5,0]],r:[0.3,0.22],color:"#ecd27f",hole:true},
    {id:"cal3",name:"Cálices",shape:"tube",pts:[[0,0,0],[0.9,0.1,0]],r:[0.3,0.22],color:"#ecd27f",hole:true},
    {id:"ure",name:"Uréter",shape:"tube",pts:[[-0.9,-0.4,0],[-1.6,-1.6,0.1],[-1.7,-4.4,0.2]],r:[0.3,0.2,0.18],color:"#efd99a",hollow:0.07},
    {id:"art",name:"Arteria renal",shape:"tube",pts:[[-0.7,0.55,0.25],[-2.4,0.8,0.4],[-3.9,0.7,0.4]],r:[0.24,0.22,0.22],color:"#d63b36"},
    {id:"ven",name:"Vena renal",shape:"tube",pts:[[-0.7,0.1,0.45],[-2.4,0.15,0.7],[-3.9,0.0,0.7]],r:[0.3,0.28,0.28],color:"#4f68c6"},
    {id:"sup",name:"Glándula suprarrenal",shape:"ellipsoid",c:[0.6,2.75,-0.1],r:[1.0,0.45,0.55],rot:[0,0,-0.25],color:"#e0a24a"}]},
  cerebro:{name:"Cerebro",cut:{n:[0,0,-1],d:0.3},capColor:"#d9b3a6",k:0.3,parts:[
    {id:"hd",name:"Hemisferio derecho",shape:"ellipsoid",c:[-1.05,0.7,0],r:[1.15,1.75,2.5],color:"#e7b0aa",bump:0.07,bf:5.5},
    {id:"hi",name:"Hemisferio izquierdo",shape:"ellipsoid",c:[1.05,0.7,0],r:[1.15,1.75,2.5],color:"#e2a8a2",bump:0.07,bf:5.5},
    {id:"cer",name:"Cerebelo",shape:"ellipsoid",c:[0,-1.0,-1.75],r:[1.65,0.85,0.95],color:"#d79891",bump:0.03,bf:9},
    {id:"tro",name:"Tronco encefálico",shape:"tube",pts:[[0,0.2,-0.4],[0,-1.2,-0.9],[0,-3.0,-1.2]],r:[0.55,0.45,0.38],color:"#e9c3b2"},
    {id:"vl",name:"Ventrículos laterales",shape:"ellipsoid",c:[-0.55,0.95,0.1],r:[0.22,0.32,1.25],color:"#8fc1e6",hole:true},
    {id:"vl2",name:"Ventrículos laterales",shape:"ellipsoid",c:[0.55,0.95,0.1],r:[0.22,0.32,1.25],color:"#8fc1e6",hole:true},
    {id:"cc",name:"Cuerpo calloso",shape:"tube",pts:[[0,1.25,1.4],[0,1.55,0],[0,1.3,-1.3]],r:0.2,color:"#f3ece2"}]},
  ojo:{name:"Ojo",paint:[{c:[0,0.6,0.8],r:0.95,color:"#e2cf94"}],imm:{p:[0,0.6,-1.2],l:[0,0.6,1.6],skip:["esc","vit"],first:"Cristalino"},cut:{n:[-1,0,0],d:0},cam:[12,1.5,10],capColor:"#efe6d8",k:0.2,parts:[
    {id:"esc",name:"Esclera",shape:"ellipsoid",c:[0,0.6,0],r:[2.2,2.2,2.25],color:"#f3eee6"},
    {id:"ret",name:"Retina",shape:"ellipsoid",c:[0,0.6,-0.6],r:[1.9,1.9,1.37],color:"#c4502f",hole:true},
    {id:"cor",name:"Córnea",shape:"ellipsoid",c:[0,0.6,1.75],r:[1.0,1.0,0.75],color:"#b9d6ee"},
    {id:"iris",name:"Iris",shape:"torus",c:[0,0.6,1.62],R:0.8,r:0.12,rot:[Math.PI/2,0,0],color:"#4f8a6a"},
    {id:"cri",name:"Cristalino",shape:"ellipsoid",c:[0,0.6,1.15],r:[0.78,0.78,0.38],color:"#efe0a0"},
    {id:"vit",name:"Humor vítreo",shape:"ellipsoid",c:[0,0.6,-0.45],r:[1.75,1.75,1.2],color:"#d6e7ef",hole:true},
    {id:"nop",name:"Nervio óptico",shape:"tube",pts:[[0,0.4,-2.0],[0.3,0.2,-3.0],[0.7,0.0,-4.4]],r:0.48,color:"#ead2b2"},
    {id:"mus",name:"Músculo recto superior",shape:"tube",pts:[[0,2.75,0.8],[0,2.9,-1.0],[0.3,1.6,-3.6]],r:[0.22,0.3,0.25],color:"#b84a42"}]}
};

/* ---------- cámaras del modo inmersivo (dentro del corazón) ---------- */
const HEART_ST={
  rv:{p:[-1.0,-0.45,0.5],l:[-0.3,1.0,1.25]}, rvot:{p:[-0.9,0.0,0.75],l:[-0.1,2.3,1.3]},
  ra:{p:[-2.3,1.45,0.1],l:[-1.5,0.3,0.4]}, la:{p:[1.05,1.75,-0.7],l:[1.1,0.4,-0.5]},
  lv:{p:[1.3,-0.8,-0.35],l:[0.4,0.6,-0.05]}, ao:{p:[0.25,2.0,0.1],l:[0.3,3.8,-0.2]},
  pa:{p:[-0.05,2.15,1.3],l:[0.7,3.35,0.5]}, svc:{p:[-2.45,4.1,0.0],l:[-2.4,2.0,0.1]}, ivc:{p:[-2.25,-1.6,-0.2],l:[-2.3,0.6,0.0]},
  pv:{p:[1.0,1.7,-0.8],l:[2.9,1.9,-1.4]}, coa:{p:[1.15,4.5,-1.15],l:[2.0,4.1,-2.15]}
};
const HEART_ALIAS={rvh:"rv",septum:"rv",tv:"ra",mv:"la",vsd:"rv",patch:"rv",pda:"pa"};
function heartStation(focus){
  const f=focus||[]; const k=f.find(x=>HEART_ST[x]||HEART_ALIAS[x]); if(!k) return HEART_ST.rv;
  const st={...HEART_ST[HEART_ST[k]?k:HEART_ALIAS[k]]};
  const look={vsd:[0.12,0.15,0.2],patch:[0.12,0.15,0.2],septum:[0.25,-0.6,0.15],tv:[-1.65,0.55,0.35],mv:[1.05,0.75,-0.5],pda:[1.55,3.5,-0.25]}[k];
  if(look) st.l=look; return st;
}
