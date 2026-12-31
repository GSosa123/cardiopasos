/* ============ app ============ */
const LIB = {gifenc:"%GIFENC%", pptx:"%PPTX%"};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const norm=s=>String(s||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
const store={ get(k,d){ try{ const v=localStorage.getItem(k); return v?JSON.parse(v):d; }catch(e){ return d; } }, set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} } };
function toast(m,ms=3400){ const t=document.createElement("div"); t.className="toast"; t.textContent=m; document.body.appendChild(t); setTimeout(()=>t.remove(),ms); }
function loadScript(src){ return new Promise((res,rej)=>{ const s=document.createElement("script"); s.src=src; s.onload=res; s.onerror=()=>rej(new Error("No se pudo cargar "+src)); document.head.appendChild(s); }); }
const IN_CLAUDE = !!(window.claude && window.claude.use);
let samplePromise=null;
function getSample(){ if(!IN_CLAUDE) return Promise.resolve(null); if(!samplePromise) samplePromise=window.claude.use("sample").catch(()=>null); return samplePromise; }
async function saveBlob(name,blob){
  if(IN_CLAUDE){ try{ const dl=await window.claude.use("downloads"); await dl.save({filename:name,data:blob}); return true; }catch(e){ if(e&&e.code==="declined"){ toast("Descarga cancelada"); return false; } } }
  const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },4000); return true;
}
const slug=s=>norm(s).replace(/[^\w]+/g,"-").replace(/^-|-$/g,"")||"modelo";

/* ---------- state ---------- */
let mine=store.get("cardiopasos3d.decks",[]);
const allDecks=()=>BUILT.concat(mine);
const findDeck=id=>allDecks().find(d=>d.id===id);
const saveMine=()=>store.set("cardiopasos3d.decks",mine);
let deck=null, idx=0, maxReached=0, editing=false;
let viewer=null, curFig=null, tween=null;
function isHeart(d){ return (d||deck)?.model==="heart"; }
function organSpec(d){ const m=(d||deck).model; return typeof m==="string"? ORGANS[m] : m; }

/* ---------- home ---------- */
const CHIPS=["Corazón normal","CIV grande","Tetralogía de Fallot","Coartación de aorta","Ductus persistente","CIV con estenosis pulmonar","Pulmones","Riñón","Cerebro","Ojo"];
function cardHTML(d){ return `<button class="card" type="button" data-id="${esc(d.id)}"><span class="ic">${esc(d.icon||"🧩")}</span><span><span class="n">${d.steps.length} pasos · 3D</span><h3>${esc(d.title)}</h3><p>${esc(d.subtitle||"")}</p></span></button>`; }
function renderHome(){
  $("#cardsBuilt").innerHTML=BUILT.map(cardHTML).join("");
  $("#cardsMine").innerHTML=mine.length? mine.map(cardHTML).join("") : `<div class="empty">Aquí quedan los modelos que pidas en el buscador y las clases que edites (se guardan en este navegador).</div>`;
  document.querySelectorAll(".card").forEach(c=>c.onclick=()=>{ location.hash="ver-"+c.dataset.id; });
}
$("#qChips").innerHTML=CHIPS.map(c=>`<button class="chip" type="button">${esc(c)}</button>`).join("");
$("#qChips").querySelectorAll(".chip").forEach(c=>c.onclick=()=>{ $("#qIn").value=c.textContent; $("#qForm").requestSubmit(); });

/* ---------- understanding what the person typed ---------- */
function parseHeart(q){
  const t=norm(q); const f={}; const hit=[];
  const has=re=>re.test(t);
  const sev=(base)=> has(/peque|leve|restrict/)? base*0.45 : has(/grande|sever|amplia|critic/)? Math.min(1,base*1.15) : base;
  if(has(/fallot|tetralog|\btof\b|\bt4f\b/)){ Object.assign(f,{vsd:.8,ps:.75,ov:1,rvh:1}); hit.push("fallot"); }
  if(has(/\bciv\b|interventric|\bvsd\b/)){ f.vsd=sev(.8); hit.push("civ"); }
  if(has(/estenosis (de la )?(valvula )?pulmonar|\bep\b|atresia pulmonar|obstruccion.*(salida|tsvd)|infundibul/)){ f.ps=has(/atresia/)?1:sev(.7); hit.push("ps"); }
  if(has(/coartac|\bcoa\b/)){ f.coa=sev(.8); hit.push("coa"); }
  if(has(/ductus|\bdap\b|\bpca\b|conducto arterioso/)){ f.pda=sev(.75); hit.push("dap"); }
  if(has(/hipertrofia|\bhvd\b|engros/)){ f.rvh=.85; hit.push("rvh"); }
  if(has(/cabalg/)){ f.ov=1; hit.push("ov"); }
  if(has(/parche|operad|corregid|reparad|post ?op|cirugia|cerrad/)){ f.patch=1; if(!f.vsd) f.vsd=.8; hit.push("patch"); }
  if(has(/crisis|hipox|spell|cianosis brusca/)){ f.spell=1; f.ps=1; hit.push("spell"); }
  const heart= hit.length || has(/corazon|cardi|cardiaco|cardiopat|ventricul|auricul|valvul|aorta|normal/);
  return heart? {f,hit} : null;
}
function parseOrgan(q){ const t=norm(q);
  if(/pulmon|bronqu|traquea|via aerea|respirat/.test(t)) return "pulmones";
  if(/rinon|renal|nefro|ureter/.test(t)) return "rinon";
  if(/cerebr|encefal|neuro|cerebelo/.test(t)) return "cerebro";
  if(/\bojo|ocular|retina|cristalino|cornea/.test(t)) return "ojo";
  return null; }
function cap1(s){ s=String(s).trim(); return s.charAt(0).toUpperCase()+s.slice(1); }

$("#qForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const q=$("#qIn").value.trim(); if(!q) return;
  const st=$("#qStatus");
  let heart=parseHeart(q); const organ=(heart&&(heart.hit.length||/corazon|cardi/.test(norm(q))))?null:parseOrgan(q); if(organ) heart=null;
  if(organ){ const d=BUILT.find(x=>x.model===organ); location.hash="ver-"+d.id; return; }
  if(heart){
    const H=heart.hit.sort().join("+");
    const exact={"":"normal","civ":"civ","fallot":"fallot","coa":"coa","dap":"dap"}[H];
    if(exact && !/\bcon\b|y /.test(norm(q).replace(/^corazon (con|normal)/,""))){ location.hash="ver-"+exact; return; }
    const d={id:"u"+Date.now().toString(36),icon:"🫀",model:"heart",title:cap1(q),subtitle:"Modelo pedido en el buscador",cover:0,
      steps:[{title:"Así se ve",text:"Modelo armado a partir de lo que escribiste. Gíralo y usa el corte para ver por dentro.",facts:[],fig:normFig({...heart.f,labels:1})}]};
    mine.unshift(d); saveMine(); location.hash="ver-"+d.id;
    const sample=await getSample();
    if(sample) generateHeartLesson(d,q,sample);
    return;
  }
  const sample=await getSample();
  if(!sample){ st.innerHTML=`Por ahora sin internet de Claude tengo listos: <b>corazón</b> (normal y cardiopatías), <b>pulmones</b>, <b>riñón</b>, <b>cerebro</b> y <b>ojo</b>. Otros órganos los arma Claude en la versión dentro de Claude.`; return; }
  st.innerHTML=`Claude está armando <b>${esc(q)}</b> en 3D…`;
  try{
    const j=await sample.json(ORGAN_PROMPT(q),{modelTier:"default",onText:({text})=>{ st.innerHTML=`Claude está armando <b>${esc(q)}</b> en 3D… ${Math.round(text.length/40)} %`; }});
    const d=cleanOrganDeck(j,q); mine.unshift(d); saveMine(); st.textContent=""; location.hash="ver-"+d.id;
  }catch(err){ st.textContent=errMsg(err); }
});
function errMsg(err){ return err?.code==="not_granted"?"Sin permiso para usar Claude en esta página.": err?.code==="rate_limited"?"Demasiadas solicitudes seguidas, prueba en un minuto.":"No se pudo armar: "+(err?.message||"error"); }

const HEART_PROMPT=(tema)=>`Eres cardiólogo pediatra y docente. Diseña una clase didáctica, paso a paso, sobre: "${tema}". Público: estudiantes de medicina y residentes.
La clase se muestra sobre UN modelo 3D del corazón que cambia en cada paso. Parámetros (0 a 1): vsd (tamaño CIV), ps (estenosis pulmonar/TSVD), ov (aorta cabalgante), rvh (hipertrofia VD), coa (coartación), pda (ductus), patch (parche que cierra la CIV), spell (crisis hipoxémica), labels (1 = nombres de todas las partes), flow (1 = sangre en movimiento), cut (1 = corte que muestra el interior, 0 = vista exterior).
focus: partes a resaltar, entre: ${Object.keys(PARTS).join(", ")}.
Si el tema no se dibuja exactamente, usa la aproximación más cercana y acláralo en el texto.
Reglas: 5 a 8 pasos; el primero muestra la anatomía de referencia; cada paso cambia algo visible; título de 2 a 5 palabras; "text" máximo 2 frases (45 palabras), tan claro que lo entienda un niño pero correcto; 0 a 4 "facts" con cifras clínicas reales y conservadoras. Español.
Responde SOLO JSON: {"title":"...","subtitle":"...","steps":[{"title":"...","text":"...","facts":[["dato","valor"]],"fig":{"vsd":0,"ps":0,"ov":0,"rvh":0,"coa":0,"pda":0,"patch":0,"spell":0,"labels":0,"flow":1,"cut":1,"focus":["ra"]}}]}`;
async function generateHeartLesson(d,q,sample){
  const st=$("#sEye"); const old=st.textContent;
  toast("Claude está escribiendo los pasos de la clase…");
  try{
    const j=await sample.json(HEART_PROMPT(q),{modelTier:"default"});
    if(!Array.isArray(j?.steps)||!j.steps.length) throw new Error("sin pasos");
    d.title=String(j.title||d.title).slice(0,90); d.subtitle=String(j.subtitle||"").slice(0,140);
    d.steps=j.steps.slice(0,10).map(s=>({title:String(s.title||"Paso").slice(0,60),text:String(s.text||"").slice(0,420),facts:cleanFacts(s.facts),fig:normFig(s.fig)}));
    saveMine(); if(deck===d){ idx=0; maxReached=0; renderView(true); } toast("Clase lista: "+d.steps.length+" pasos");
  }catch(e){ toast("No se pudieron generar los pasos ("+(e?.message||"error")+"). El modelo sigue disponible."); }
}
const cleanFacts=a=>(Array.isArray(a)?a:[]).slice(0,5).map(r=>[String(r?.[0]??"").slice(0,60),String(r?.[1]??"").slice(0,80)]).filter(r=>r[0]);

const ORGAN_PROMPT=(q)=>`Eres médico docente y artista 3D. Construye un modelo 3D didáctico de: "${q}", para una clase de medicina.
El modelo se dibuja combinando formas simples que se funden suavemente, como plastilina. Coordenadas en un cubo de -4 a 4; y hacia arriba, z hacia el observador, x hacia la derecha del observador. El objeto debe ocupar casi todo el cubo.
Formas (shape):
- "ellipsoid": c:[x,y,z], r:[rx,ry,rz], rot:[ax,ay,az] en radianes (opcional)
- "tube": pts:[[x,y,z],...] (2 a 8 puntos), r: número o lista con un radio por punto
- "torus": c, R (radio mayor), r (grosor), rot
- "box": c, h:[medio ancho, medio alto, medio fondo], rad (redondeo), rot
Cada parte: id corto sin espacios, name en español, shape, color hex realista y didáctico. Opcionales: hollow (grosor de pared: la parte queda hueca, útil para vasos, cámaras, vísceras huecas), lining (color del interior hueco), hole:true (cavidad o conducto que se resta del tejido: luces, cavidades, conductos), bump (0 a 0.08, rugosidad, ej. circunvoluciones), anchor:[x,y,z] (punto para la etiqueta).
Usa 6 a 18 partes. cut: plano de corte que muestra el interior: {"n":[nx,ny,nz],"d":número}; se conserva lo que cumple n·p + d ≥ 0 (para ver de frente por dentro usa {"n":[0,0,-1],"d":0}). capColor: color del tejido cortado.
Luego 4 a 7 pasos que enseñen el tema: title (2 a 5 palabras), text (máximo 2 frases claras), facts [[dato, valor]] con cifras reales y conservadoras (0 a 3), fig: {"focus":[ids a resaltar], "hide":[ids ocultos], "cut":0 o 1, "labels":0 o 1}. Empieza con la vista exterior y termina con todas las etiquetas.
Responde SOLO JSON: {"title":"...","subtitle":"...","icon":"un emoji","model":{"name":"...","parts":[...],"cut":{"n":[0,0,-1],"d":0},"capColor":"#..."},"steps":[...]}`;
function cleanOrganDeck(j,q){
  const m=j?.model; if(!m||!Array.isArray(m.parts)||!m.parts.length) throw new Error("La respuesta no traía un modelo");
  const num=(v,a,b,d)=>{ v=+v; return Number.isFinite(v)? clamp(v,a,b) : d; };
  const v3=(v,d=[0,0,0])=>Array.isArray(v)&&v.length>=3? v.slice(0,3).map((x,i)=>num(x,-6,6,d[i])) : d;
  const col=c=>/^#[0-9a-f]{6}$/i.test(c||"")?c:"#d9a08f";
  const parts=m.parts.slice(0,24).map((p,i)=>{
    const o={id:String(p.id||"p"+i).replace(/\W/g,"").slice(0,20)||"p"+i, name:String(p.name||p.id||"Parte").slice(0,40), shape:["ellipsoid","tube","torus","box"].includes(p.shape)?p.shape:"ellipsoid", color:col(p.color)};
    if(o.shape==="tube"){ o.pts=(Array.isArray(p.pts)?p.pts:[]).slice(0,8).map(x=>v3(x)); if(o.pts.length<2) o.pts=[[0,-1,0],[0,1,0]]; o.r=Array.isArray(p.r)? o.pts.map((_,k)=>num(p.r[Math.min(k,p.r.length-1)],0.03,3,0.3)) : num(p.r,0.03,3,0.3); }
    else { o.c=v3(p.c); if(o.shape==="ellipsoid") o.r=Array.isArray(p.r)? v3(p.r,[1,1,1]).map(x=>clamp(Math.abs(x),0.05,4.5)) : [1,1,1].map(()=>num(p.r,0.05,4.5,1));
      if(o.shape==="torus"){ o.R=num(p.R,0.1,4,1); o.r=num(p.r,0.03,2,0.2); }
      if(o.shape==="box"){ o.h=v3(p.h,[1,1,1]).map(x=>clamp(Math.abs(x),0.02,4.5)); o.rad=num(p.rad,0,1,0.1); }
      if(Array.isArray(p.rot)) o.rot=v3(p.rot); }
    if(p.hollow) o.hollow=num(p.hollow,0.03,1.5,0.15); if(p.lining) o.lining=col(p.lining); if(p.hole) o.hole=true;
    if(p.bump) o.bump=num(p.bump,0,0.1,0); if(Array.isArray(p.anchor)) o.anchor=v3(p.anchor);
    return o; });
  const ids=new Set(parts.map(p=>p.id));
  const cut=m.cut&&Array.isArray(m.cut.n)? {n:v3(m.cut.n,[0,0,-1]),d:num(m.cut.d,-5,5,0)} : {n:[0,0,-1],d:0};
  const L=Math.hypot(...cut.n)||1; cut.n=cut.n.map(x=>x/L);
  const steps=(Array.isArray(j.steps)?j.steps:[]).slice(0,10).map(s=>({title:String(s.title||"Paso").slice(0,60),text:String(s.text||"").slice(0,420),facts:cleanFacts(s.facts),
    fig:{focus:(s.fig?.focus||[]).filter(x=>ids.has(x)),hide:(s.fig?.hide||[]).filter(x=>ids.has(x)),cut:s.fig?.cut?1:0,labels:s.fig?.labels?1:0}}));
  if(!steps.length) steps.push({title:"Vista general",text:"",facts:[],fig:{cut:0,labels:1}});
  return {id:"u"+Date.now().toString(36),icon:String(j.icon||"🧩").slice(0,4),title:String(j.title||cap1(q)).slice(0,90),subtitle:String(j.subtitle||"Modelo armado por Claude").slice(0,140),
    model:{name:String(m.name||q).slice(0,60),parts,cut,capColor:col(m.capColor)},cover:0,steps};
}

/* ---------- viewer ---------- */
function ensureViewer(){
  if(viewer) return viewer;
  viewer=createViewer($("#stage"),$("#ov"));
  viewer.hooks.push(tick);
  return viewer;
}
function figFor(i){ const s=deck.steps[i]; return isHeart()? normFig(s.fig) : {focus:[],hide:[],cut:0,labels:0,...(s.fig||{})}; }
function buildNow(fig,coarse){
  const v=viewer;
  v.state.focus=fig.focus||[]; v.state.showLabels=!!fig.labels;
  const model= isHeart()? heartModel(fig) : organModel(organSpec(),fig);
  v.build(model, coarse? 0.24 : (isHeart()?0.11:0.1));
  v.setCut(!!fig.cut && toolCut, model.cut.n, model.cut.d);
  v.state.flowOn=toolFlow && !!fig.flow;
  return model;
}
let toolCut=true, toolFlow=true;
function lerpFig(a,b,t){ const o={...b}; NUM.forEach(k=>{ if(k!=="labels"&&k!=="cut"&&k!=="flow") o[k]=a[k]+(b[k]-a[k])*t; }); return o; }
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function tick(dt){
  if(!tween) return;
  tween.t+=dt/tween.dur; const t=Math.min(1,tween.t);
  tween.acc+=dt; if(tween.acc<0.06 && t<1) return; tween.acc=0;
  if(t>=1){ buildNow(tween.to,false); curFig=tween.to; tween=null; $("#busy").hidden=true; return; }
  buildNow(lerpFig(tween.from,tween.to,ease(t)),true);
}
function showStep(i,animate){
  idx=i; maxReached=Math.max(maxReached,i);
  const fig=figFor(i);
  ensureViewer();
  const changed = !curFig || !isHeart() || NUM.some(k=>k!=="labels"&&k!=="flow"&&k!=="cut"&&Math.abs((curFig[k]||0)-(fig[k]||0))>0.01);
  if(animate && isHeart() && curFig && changed){ tween={from:curFig,to:fig,t:0,dur:1.3,acc:1}; }
  else { tween=null; buildNow(fig,false); curFig=fig; }
  renderText(); renderSteps(); syncTools(fig);
  if(editing) renderEditor();
}
function renderSteps(){
  $("#steps").innerHTML=deck.steps.map((s,i)=>{ const cls=i===idx?"on":i<=maxReached?"done":i===maxReached+1?"next":"";
    const dis=!editing && i>maxReached+1; return `<button class="pill ${cls}" data-i="${i}" ${dis?"disabled":""}><span class="k">${i<maxReached&&i!==idx?"✓":i+1}</span>${esc(s.title)}</button>`; }).join("");
  $("#steps").querySelectorAll(".pill").forEach(b=>b.onclick=()=>showStep(+b.dataset.i,true));
  $("#steps .on")?.scrollIntoView({block:"nearest",inline:"center",behavior:"smooth"});
  $("#bPrev").disabled=idx===0; $("#bNext").disabled=idx>=deck.steps.length-1;
  $("#mPrev").disabled=idx===0; $("#mNext").disabled=idx>=deck.steps.length-1;
  $("#mSel").innerHTML=deck.steps.map((s,i)=>`<option value="${i}" ${i===idx?"selected":""} ${!editing&&i>maxReached+1?"disabled":""}>${i+1}/${deck.steps.length} · ${esc(s.title)}</option>`).join("");
}
function renderText(){
  const s=deck.steps[idx];
  $("#pStep").textContent=`Paso ${idx+1} de ${deck.steps.length}`;
  $("#tTitle").textContent=s.title; $("#tText").textContent=s.text||"";
  $("#tFacts").innerHTML=(s.facts||[]).map(r=>`<li><span>${esc(r[0])}</span><span>${esc(r[1])}</span></li>`).join("");
  $("#tReads").innerHTML= isHeart()? readouts(normFig(s.fig)).map(r=>`<div class="read">${esc(r[0])}<b>${esc(r[1])}</b></div>`).join("") : "";
  $("#sEye").textContent=`Paso ${idx+1} / ${deck.steps.length}`; $("#sTitle").textContent=s.title;
}
function syncTools(fig){
  $("#tCut").setAttribute("aria-pressed",String(!!fig.cut&&toolCut));
  $("#tLab").setAttribute("aria-pressed",String(!!viewer.state.showLabels));
  $("#tFlow").hidden=!isHeart(); $("#tFlow").setAttribute("aria-pressed",String(viewer.state.flowOn));
  $("#tSpin").setAttribute("aria-pressed",String(viewer.state.spin));
}
function openDeck(id){
  const d=findDeck(id); if(!d){ location.hash="inicio"; return; }
  deck=d; idx=0; maxReached=0; curFig=null; tween=null; editing=false; $("#editor").hidden=true; $("#bEdit").textContent="✎ Editar";
  renderView(true);
}
function renderView(){
  $("#dTitle").innerHTML=`${esc(deck.title)}<small>${esc(deck.subtitle||"")}</small>`;
  ensureViewer(); viewer.resetView(); toolCut=true; toolFlow=true;
  const cam=!isHeart()&&organSpec()?.cam; if(cam) viewer.setCam(cam);
  $("#mIn").value=deck.title; renderLinks(deck.title); $("#mThumbs").innerHTML=""; $("#mOut").innerHTML="";
  showStep(0,false);
}
$("#bPrev").onclick=()=>idx>0&&showStep(idx-1,true);
$("#bNext").onclick=()=>idx<deck.steps.length-1&&showStep(idx+1,true);
$("#mPrev").onclick=()=>idx>0&&showStep(idx-1,true);
$("#mNext").onclick=()=>idx<deck.steps.length-1&&showStep(idx+1,true);
$("#mSel").onchange=e=>showStep(+e.target.value,true);
$("#bBack").onclick=()=>{ location.hash="inicio"; };
$("#tCut").onclick=()=>{ const f=curFig||figFor(idx); if(!f.cut){ f.cut=1; toolCut=true; } else toolCut=!toolCut; buildNow(f,false); syncTools(f); };
$("#tSpin").onclick=()=>{ viewer.state.spin=!viewer.state.spin; syncTools(curFig); };
$("#tLab").onclick=()=>{ viewer.state.showLabels=!viewer.state.showLabels; if(curFig) curFig.labels=viewer.state.showLabels?1:0; syncTools(curFig); };
$("#tFlow").onclick=()=>{ toolFlow=!toolFlow; viewer.state.flowOn=toolFlow&&!!curFig?.flow; if(toolFlow&&curFig&&!curFig.flow){ curFig.flow=1; buildNow(curFig,false); } syncTools(curFig); };
$("#tReset").onclick=()=>{ viewer.resetView(); const cam=!isHeart()&&organSpec()?.cam; if(cam) viewer.setCam(cam); };
$("#tFull").onclick=()=>{ const st=$("#stage"); if(document.fullscreenElement) document.exitFullscreen?.().catch(()=>{}); else (st.requestFullscreen?.()||Promise.reject()).catch(()=>toast("Pantalla completa no disponible aquí")); };
document.addEventListener("keydown",e=>{ if(!deck||$("#vView").hidden||/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; if(e.key==="ArrowRight") $("#bNext").click(); if(e.key==="ArrowLeft") $("#bPrev").click(); });


/* ---------- modo inmersivo ---------- */
let immSaved=null;
const IMM_THEME={
  heart:{bg:"#2a0810",fog:"#2a0810",dens:0.1,spot:"#ffdcc2",lamp:"#ff8f6f",dust:"#ff6e5e",vein:[0.35,0.04,0.08]},
  ojo:{bg:"#050e18",fog:"#050e18",dens:0.06,spot:"#d6ebff",lamp:"#7fb4ff",dust:"#cfe8ff",vein:[0.5,0.06,0.06]},
  pulmones:{bg:"#2a1218",fog:"#2a1218",dens:0.08,spot:"#ffe4e4",lamp:"#ff9fb0",dust:"#ffc4cc",vein:[0.5,0.2,0.3]},
  rinon:{bg:"#260a0a",fog:"#260a0a",dens:0.1,spot:"#ffd8b8",lamp:"#ff9060",dust:"#ff9a70",vein:[0.3,0.05,0.05]},
  cerebro:{bg:"#180f22",fog:"#180f22",dens:0.08,spot:"#f0e4ff",lamp:"#b090ff",dust:"#e2ccff",vein:[0.45,0.2,0.35]}
};
const immTheme=()=>IMM_THEME[isHeart()?"heart":(typeof deck.model==="string"?deck.model:"heart")]||IMM_THEME.heart;
function curStation(){ const f=figFor(idx); if(!isHeart()&&idx===0&&organSpec()?.imm?.first) return viewer.imm.organStation([],organSpec().imm); return isHeart()? heartStation(f.focus) : viewer.imm.organStation(f.focus,organSpec()?.imm); }
function immLabel(){
  const s=deck.steps[idx], f=figFor(idx), k=(f.focus||[])[0];
  const nm= k? (isHeart()? PARTS[k] : (organSpec()?.parts||[]).find(p=>p.id===k)?.name) : "";
  $("#iEye").textContent=`Paso ${idx+1} de ${deck.steps.length} · ${s.title}`; const fst=!isHeart()&&idx===0&&organSpec()?.imm?.first; $("#iName").textContent=fst||nm||deck.title; $("#iCap").textContent=s.text||"";
}
function setImmUI(on){ $("#stage").classList.toggle("imm",on); $("#imx").hidden=!on; document.documentElement.classList.toggle("imm-on",on); }
function fsEnter(){ const st=$("#stage"); try{ const f=st.requestFullscreen||st.webkitRequestFullscreen; if(f){ const p=f.call(st); p&&p.catch&&p.catch(()=>{}); } }catch(e){} }
function fsExit(){ try{ if(document.fullscreenElement||document.webkitFullscreenElement){ const p=(document.exitFullscreen||document.webkitExitFullscreen).call(document); p&&p.catch&&p.catch(()=>{}); } }catch(e){} }
function enterImm(){
  if(!deck) return; ensureViewer(); if(viewer.state.imm) return;
  if(tween){ tween=null; buildNow(figFor(idx),false); curFig=figFor(idx); $("#busy").hidden=true; }
  immSaved={idx,scroll:window.scrollY};
  if(!viewer.imm.enter(curStation(),immTheme())) return toast("El modelo aún no está listo");
  setImmUI(true); immLabel(); fsEnter();
  $("#iGyro").hidden=!(window.DeviceOrientationEvent&&("ontouchstart" in window)); $("#iGyro").setAttribute("aria-pressed","false"); $("#iGyro").style.background="";
  requestAnimationFrame(()=>window.dispatchEvent(new Event("resize")));
}
function exitImm(){
  if(!viewer||!viewer.state.imm) return;
  fsExit(); viewer.imm.exit(); setImmUI(false);
  window.scrollTo(0,immSaved.scroll);
  if(idx!==immSaved.idx) showStep(immSaved.idx,false);
  immSaved=null;
}
function immStep(d){ const n=idx+d; if(n<0||n>=deck.steps.length) return; showStep(n,true); viewer.imm.goto(curStation()); immLabel(); }
$("#bEnter").onclick=enterImm;
$("#iExit").onclick=exitImm;
$("#iPrev").onclick=()=>immStep(-1);
$("#iNext").onclick=()=>immStep(1);
[["#iFwd",1],["#iBack",-1]].forEach(([sel,dir])=>{ const b=$(sel); let t0=0;
  b.addEventListener("pointerdown",e=>{ e.preventDefault(); t0=performance.now(); viewer.imm.hold(dir); });
  const up=()=>{ const w=Math.max(0,260-(performance.now()-t0)); setTimeout(()=>viewer.imm.hold(0),w); };
  ["pointerup","pointerleave","pointercancel"].forEach(ev=>b.addEventListener(ev,up));
  b.addEventListener("contextmenu",e=>e.preventDefault()); });
$("#iGyro").onclick=()=>{ const b=$("#iGyro"), on=b.getAttribute("aria-pressed")!=="true";
  if(on){ viewer.imm.gyro(true).then(r=>{ if(r==="ok"){ b.setAttribute("aria-pressed","true"); b.style.background="rgba(217,95,30,.95)"; toast("Mueve el teléfono para mirar",2200); } else toast(r==="denied"?"Sin permiso para el giroscopio":"Este equipo no tiene giroscopio"); }); }
  else { viewer.imm.gyro(false); b.setAttribute("aria-pressed","false"); b.style.background=""; } };
document.addEventListener("keydown",e=>{ if(e.key==="Escape") exitImm(); });

/* ---------- editor ---------- */
const SLIDERS=[["vsd","CIV"],["ps","Estenosis pulmonar"],["ov","Aorta cabalgante"],["rvh","Hipertrofia VD"],["coa","Coartación"],["pda","Ductus"],["patch","Parche"],["spell","Crisis hipoxémica"]];
function ensureMine(){ if(mine.includes(deck)) return; const c=JSON.parse(JSON.stringify(deck)); c.id="u"+Date.now().toString(36); c.title=deck.title+" (mi versión)"; mine.unshift(c); saveMine(); deck=c; history.replaceState(null,"","#ver-"+c.id); $("#dTitle").innerHTML=`${esc(c.title)}<small>${esc(c.subtitle||"")}</small>`; }
function renderEditor(){
  const s=deck.steps[idx]; const e=$("#editor");
  e.innerHTML=`<h3>Editar paso ${idx+1}</h3>
  <label>Título</label><input type="text" id="eT" value="${esc(s.title)}">
  <label>Explicación</label><textarea id="eX">${esc(s.text||"")}</textarea>
  ${isHeart()? `<label>Corazón en este paso</label>`+SLIDERS.map(([k,n])=>`<div class="sl"><span>${n}</span><input type="range" min="0" max="1" step="0.05" data-k="${k}" value="${normFig(s.fig)[k]}"><span>${Math.round(normFig(s.fig)[k]*100)}</span></div>`).join(""):""}
  <div class="row"><button class="btn sm" id="eAdd">＋ Paso después</button><button class="btn sm" id="eDel">🗑 Borrar paso</button>${mine.includes(deck)?`<button class="btn sm" id="eDelDeck">Borrar clase</button>`:""}</div>`;
  const upd=()=>{ ensureMine(); const st=deck.steps[idx]; st.title=$("#eT").value; st.text=$("#eX").value; saveMine(); renderText(); renderSteps(); };
  $("#eT").oninput=upd; $("#eX").oninput=upd;
  e.querySelectorAll("input[type=range]").forEach(r=>r.oninput=()=>{ ensureMine(); const st=deck.steps[idx]; st.fig=normFig({...st.fig,[r.dataset.k]:+r.value}); r.nextElementSibling.textContent=Math.round(r.value*100); saveMine(); clearTimeout(r._t); r._t=setTimeout(()=>{ const f=figFor(idx); buildNow(f,false); curFig=f; renderText(); },120); });
  $("#eAdd").onclick=()=>{ ensureMine(); const c=JSON.parse(JSON.stringify(deck.steps[idx])); c.title="Nuevo paso"; c.text=""; deck.steps.splice(idx+1,0,c); saveMine(); showStep(idx+1,false); };
  $("#eDel").onclick=()=>{ if(deck.steps.length<2) return toast("La clase necesita al menos un paso"); ensureMine(); deck.steps.splice(idx,1); saveMine(); showStep(Math.max(0,idx-1),false); };
  const dd=$("#eDelDeck"); if(dd) dd.onclick=()=>{ if(dd.dataset.ok){ mine=mine.filter(x=>x!==deck); saveMine(); location.hash="inicio"; } else { dd.dataset.ok=1; dd.textContent="¿Seguro? Toca otra vez"; } };
}
$("#bEdit").onclick=()=>{ editing=!editing; $("#editor").hidden=!editing; $("#bEdit").textContent=editing?"✓ Listo":"✎ Editar"; renderSteps(); if(editing) renderEditor(); };

/* ---------- exports for PowerPoint ---------- */
let busyX=false;
function prog(p){ const el=$("#xProg"); el.hidden=p==null; if(p!=null) el.firstElementChild.style.width=Math.round(p*100)+"%"; }
async function withBtn(btn,fn){ if(busyX) return toast("Espera, estoy exportando…"); busyX=true; const old=btn.innerHTML; btn.disabled=true;
  try{ await fn(t=>{ btn.innerHTML=t; }); }catch(e){ console.error(e); toast(e?.message||"No se pudo exportar"); } finally{ busyX=false; btn.disabled=false; btn.innerHTML=old; prog(null); } }
let gifMod=null;
async function gifenc(){ if(!gifMod) gifMod=await import(LIB.gifenc); return gifMod; }
async function makeGIF(w,h,frames,onP){
  const {GIFEncoder,quantize,applyPalette}=await gifenc();
  const v=viewer, base=0, enc=GIFEncoder();
  const c=document.createElement("canvas");
  v.beginCapture(w,h);
  try{
    for(let i=0;i<frames;i++){
      const ph=i/frames;
      v.captureFrame(w,h,{angle:base+0.3*Math.sin(ph*Math.PI*2),time:ph*Math.PI/2*4,phase:ph,into:c});
      const data=c.getContext("2d",{willReadFrequently:true}).getImageData(0,0,w,h).data;
      const pal=quantize(data,256,{format:"rgb565"}); const ix=applyPalette(data,pal,"rgb565");
      enc.writeFrame(ix,w,h,{palette:pal,delay:80});
      onP&&onP((i+1)/frames); if(i%4===3) await new Promise(r=>setTimeout(r,0));
    }
  } finally { v.endCapture(); }
  enc.finish(); return new Blob([enc.bytes()],{type:"image/gif"});
}
const fileBase=()=>slug(deck.title)+"-paso-"+(idx+1);
$("#xGif").onclick=e=>withBtn(e.currentTarget,async set=>{ await waitTween(); set("Grabando…"); prog(0); const b=await makeGIF(720,540,40,p=>prog(p)); await saveBlob(fileBase()+".gif",b) && toast("GIF listo. En PowerPoint: Insertar → Imágenes."); });
$("#xPng").onclick=e=>withBtn(e.currentTarget,async()=>{ await waitTween(); const c=snap(1800,1350); const b=await new Promise(r=>c.toBlob(r,"image/png")); await saveBlob(fileBase()+".png",b) && toast("Imagen lista"); });
$("#xCopy").onclick=e=>withBtn(e.currentTarget,async()=>{ await waitTween(); const c=snap(1600,1200); const b=await new Promise(r=>c.toBlob(r,"image/png"));
  try{ await navigator.clipboard.write([new ClipboardItem({"image/png":b})]); toast("Imagen copiada. Pégala en tu slide (Ctrl/Cmd + V)."); }catch(err){ toast("Tu navegador no deja copiar imágenes aquí. Usa “Imagen” y arrástrala a la slide."); } });
function snap(w,h){ const v=viewer; v.beginCapture(w,h); try{ return v.captureFrame(w,h,{}); } finally{ v.endCapture(); } }
function waitTween(){ return new Promise(r=>{ const t=()=>tween?setTimeout(t,80):r(); t(); }); }
$("#xVid").onclick=e=>withBtn(e.currentTarget,async set=>{
  await waitTween();
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream) throw new Error("Este navegador no graba video. Usa el GIF.");
  const types=["video/mp4;codecs=avc1.42E01E","video/mp4;codecs=avc1","video/mp4","video/webm;codecs=vp9","video/webm"];
  const type=types.find(t=>MediaRecorder.isTypeSupported(t)); const ext=type&&type.startsWith("video/mp4")?"mp4":"webm";
  const W=1280,H=960, c=document.createElement("canvas"); c.width=W; c.height=H;
  const stream=c.captureStream(30); const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6e6}); const chunks=[];
  rec.ondataavailable=ev=>ev.data.size&&chunks.push(ev.data);
  const v=viewer, base=0, DUR=6000; v.beginCapture(W,H);
  const done=new Promise(r=>rec.onstop=r); rec.start(200); const t0=performance.now();
  await new Promise(res=>{ const step=()=>{ const el=performance.now()-t0; const ph=Math.min(1,el/DUR);
      v.captureFrame(W,H,{angle:base+0.6*Math.sin(ph*Math.PI*2),time:el/1000,into:c}); prog(ph); set(`Grabando ${Math.ceil((DUR-el)/1000)} s…`);
      if(el<DUR) requestAnimationFrame(step); else res(); }; step(); });
  v.endCapture(); rec.stop(); await done;
  const b=new Blob(chunks,{type:type||"video/webm"});
  await saveBlob(fileBase()+"."+ext,b) && toast(ext==="mp4"?"Video MP4 listo. En PowerPoint: Insertar → Video.":"Video listo (.webm). Si tu PowerPoint no lo abre, usa el GIF.",5000);
});
$("#xPptx").onclick=e=>withBtn(e.currentTarget,async set=>{
  await waitTween();
  if(!window.PptxGenJS){ set("Cargando…"); await loadScript(LIB.pptx); }
  const pptx=new PptxGenJS(); pptx.layout="LAYOUT_WIDE"; pptx.title=deck.title;
  const INK="2A2118", MUT="7A6E60", ACC="D95F1E", BG="F6F1E8";
  const keep={idx,max:maxReached};
  const toB64=b=>new Promise(r=>{ const fr=new FileReader(); fr.onload=()=>r(fr.result); fr.readAsDataURL(b); });
  const n=deck.steps.length;
  // cover
  showStep(Math.min(deck.cover||0,n-1),false);
  const coverGif=await toB64(await makeGIF(640,480,32));
  let s=pptx.addSlide(); s.background={color:BG};
  s.addImage({data:coverGif,x:6.6,y:0.75,w:6.4,h:4.8});
  s.addText("CLASE 3D",{x:0.6,y:1.7,w:6,h:0.4,fontFace:"Arial",fontSize:12,color:ACC,bold:true,charSpacing:3});
  s.addText(deck.title,{x:0.6,y:2.1,w:6,h:1.5,fontFace:"Arial",fontSize:38,bold:true,color:INK,valign:"top"});
  s.addText(deck.subtitle||"",{x:0.6,y:3.6,w:6,h:0.7,fontFace:"Arial",fontSize:18,color:MUT,valign:"top"});
  for(let i=0;i<n;i++){
    set(`Paso ${i+1} de ${n}…`); prog(i/n);
    showStep(i,false); const st=deck.steps[i];
    const gif=await toB64(await makeGIF(640,480,32));
    s=pptx.addSlide(); s.background={color:"FFFFFF"};
    s.addShape(pptx.ShapeType.roundRect,{x:0.35,y:0.6,w:7.3,h:5.6,fill:{color:"F3ECE0"},line:{color:"E6DCCB"},rectRadius:0.25});
    s.addImage({data:gif,x:0.45,y:0.7,w:7.1,h:5.33});
    s.addText(`PASO ${i+1} / ${n}`,{x:7.95,y:0.6,w:5,h:0.35,fontFace:"Arial",fontSize:11,color:ACC,bold:true,charSpacing:2});
    s.addText(st.title,{x:7.95,y:0.95,w:5,h:0.9,fontFace:"Arial",fontSize:26,bold:true,color:INK,valign:"top"});
    s.addText(st.text||"",{x:7.95,y:1.9,w:5,h:1.8,fontFace:"Arial",fontSize:15,color:INK,valign:"top"});
    const rows=(st.facts||[]).map(r=>[{text:r[0],options:{color:MUT}},{text:r[1]||"",options:{bold:true,color:INK}}]);
    if(rows.length) s.addTable(rows,{x:7.95,y:3.75,w:5,colW:[2.2,2.8],fontFace:"Arial",fontSize:11,border:{type:"solid",color:"E6DCCB",pt:0.5}});
    if(isHeart()){ const rd=readouts(normFig(st.fig)); s.addText(rd.map(r=>r[0]+": "+r[1]).join("   ·   "),{x:7.95,y:6.2,w:5,h:0.8,fontFace:"Arial",fontSize:10,color:MUT,valign:"top"}); }
    s.addNotes((st.text||"")+"\n\n"+(st.facts||[]).map(r=>r[0]+": "+r[1]).join("\n"));
  }
  showStep(keep.idx,false); maxReached=keep.max; renderSteps();
  set("Guardando…"); const blob=await pptx.write({outputType:"blob"});
  await saveBlob(slug(deck.title)+".pptx",blob) && toast("PowerPoint listo: cada slide trae su animación.");
});

/* ---------- find material ---------- */
const SRC=[["🖼️ Imágenes","https://www.google.com/search?tbm=isch&q="],["▶️ YouTube","https://www.youtube.com/results?search_query="],["🏛️ Wikimedia","https://commons.wikimedia.org/w/index.php?title=Special:MediaSearch&type=image&search="],
  ["🎨 Servier (libres)","https://smart.servier.com/?s="],["🩻 Radiopaedia","https://radiopaedia.org/search?q="],["📚 PubMed","https://pubmed.ncbi.nlm.nih.gov/?term="],["🎓 Académico","https://scholar.google.com/scholar?q="]];
function renderLinks(q){ const e=encodeURIComponent(q); $("#mLinks").innerHTML=SRC.map(([n,u])=>`<a href="${u}${e}" target="_blank" rel="noopener">${n}</a>`).join(""); }
$("#mForm").onsubmit=async ev=>{ ev.preventDefault(); const q=$("#mIn").value.trim(); if(!q) return; renderLinks(q); commons(q); };
async function commons(q){
  const box=$("#mThumbs"); box.innerHTML="";
  try{
    const u="https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=9&prop=imageinfo&iiprop=url&iiurlwidth=240&gsrsearch="+encodeURIComponent(q+" filetype:bitmap|drawing");
    const r=await fetch(u); const j=await r.json(); const pages=Object.values(j?.query?.pages||{});
    box.innerHTML=pages.filter(p=>p.imageinfo).map(p=>`<a href="${esc(p.imageinfo[0].descriptionurl)}" target="_blank" rel="noopener" title="${esc(p.title)}"><img src="${esc(p.imageinfo[0].thumburl)}" alt="${esc(p.title.replace(/^File:/,""))}" loading="lazy"></a>`).join("");
  }catch(e){ box.innerHTML=""; }
}
$("#mIdeas").onclick=async()=>{
  const out=$("#mOut"); const sample=await getSample();
  const q=$("#mIn").value.trim()||deck.title;
  if(!sample){ out.innerHTML=`<p class="tip">Las ideas con Claude funcionan dentro de Claude. Aquí usa los botones de búsqueda de arriba.</p>`; return; }
  out.innerHTML=`<p class="tip">Claude está pensando ideas para “${esc(q)}”…</p>`;
  try{
    const j=await sample.json(`Eres cardiólogo pediatra y docente. Para una presentación sobre "${q}" a estudiantes y residentes, responde SOLO JSON: {"claves":["5 mensajes clave, 1 frase cada uno"],"imagenes":["4 términos de búsqueda en inglés para imágenes o esquemas clásicos"],"videos":["3 términos de búsqueda para videos o animaciones"],"preguntas":["2 preguntas para hacer a la audiencia"]}. Español salvo los términos de búsqueda. Sé correcto y conservador.`,{modelTier:"default"});
    const li=(a,fn)=>(Array.isArray(a)?a:[]).slice(0,6).map(fn).join("");
    const lk=(t,u)=>`<li><a href="${u}${encodeURIComponent(t)}" target="_blank" rel="noopener">${esc(t)}</a></li>`;
    out.innerHTML=`<b>Mensajes clave</b><ul>${li(j.claves,x=>`<li>${esc(x)}</li>`)}</ul><b>Buscar imágenes</b><ul>${li(j.imagenes,t=>lk(t,SRC[0][1]))}</ul><b>Buscar videos</b><ul>${li(j.videos,t=>lk(t,SRC[1][1]))}</ul><b>Preguntas para la clase</b><ul>${li(j.preguntas,x=>`<li>${esc(x)}</li>`)}</ul><p class="tip">Revisa siempre las cifras antes de presentarlas.</p>`;
  }catch(err){ out.innerHTML=`<p class="tip">${esc(errMsg(err))}</p>`; }
};

/* ---------- install as app ---------- */
let deferredInstall=null;
window.addEventListener("beforeinstallprompt",e=>{ e.preventDefault(); deferredInstall=e; $("#bInstall").hidden=false; });
$("#bInstall").onclick=async()=>{ if(!deferredInstall) return; deferredInstall.prompt(); await deferredInstall.userChoice.catch(()=>{}); deferredInstall=null; $("#bInstall").hidden=true; };
if(!IN_CLAUDE && /iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) $("#installHelp").innerHTML="📲 Para tenerla como app en el iPhone: toca <b>Compartir</b> y luego <b>Agregar a pantalla de inicio</b>.";
if("serviceWorker" in navigator && !IN_CLAUDE && location.protocol==="https:"){
  const had=!!navigator.serviceWorker.controller; let rl=false;
  navigator.serviceWorker.addEventListener("controllerchange",()=>{ if(had&&!rl){ rl=true; location.reload(); } });
  navigator.serviceWorker.register("sw.js",{updateViaCache:"none"}).then(r=>r.update()).catch(()=>{});
}

/* ---------- routing ---------- */
function route(){
  exitImm();
  const h=location.hash.slice(1);
  if(h.startsWith("ver-")){ $("#vHome").hidden=true; $("#vView").hidden=false; window.scrollTo(0,0); requestAnimationFrame(()=>openDeck(h.slice(4))); }
  else { $("#vView").hidden=true; $("#vHome").hidden=false; deck=null; renderHome(); if(viewer) viewer.pause(true); }
  if(viewer && h.startsWith("ver-")) viewer.pause(false);
}
window.addEventListener("hashchange",route); route();
