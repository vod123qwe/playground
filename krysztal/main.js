// Cycles renders projected onto the real crystal mesh. Edges move as true geometry; between two
// renders the shader finds, per pixel, how deep the visible detail sits, so the inside does not double.
// Close up the stone eases to the nearest 3600 px render while the spot being looked at stays put.
const STONES=[
  {id:'kwarc',name:'Kwarc',alt:'Zielony kwarc ze świecącą błyskawicą w środku'},
  {id:'ametyst',name:'Ametyst',alt:'Fioletowy ametyst ze świecącym księżycem w środku'},
  {id:'akwamaryn',name:'Akwamaryn',alt:'Niebieski akwamaryn z płomieniem w środku'}];
const V=new URL(import.meta.url).search, $=s=>document.querySelector(s), cv=$('canvas'), nav=$('nav'), zb=$('#zoom');
const gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
const fail=t=>{const p=document.createElement('p');p.textContent=t;document.body.append(p)};
if(!gl) fail('Ta przeglądarka nie obsługuje grafiki 3D (WebGL 2).'); else start().catch(e=>{console.error(e);fail('Nie udało się wczytać kryształu. Odśwież stronę.')});

async function start(){
const params=new URLSearchParams(location.search), still=matchMedia('(prefers-reduced-motion: reduce)').matches, phone=matchMedia('(pointer: coarse)').matches, rad=Math.PI/180;

// ---------- shader ----------
const VS=`#version 300 es
layout(location=0) in vec3 a; uniform mat3 R; uniform vec4 P; uniform vec2 O; uniform float S; out vec3 p;
void main(){ p=a/S; vec3 q=R*p; float d=q.y+P.x; gl_Position=vec4(q.x*P.y+O.x*d,q.z*P.z+O.y*d,(d-9.5)/4.*d*2.-d,d); }`;
const FS=`#version 300 es
precision highp float; precision highp sampler2D;
in vec3 p; out vec4 o; uniform vec3 C; uniform mat3 F[4]; uniform float W[4]; uniform vec4 K; uniform sampler2D t0,t1,t2,t3,t4; uniform float solo,det,lit;
vec2 uv(int i,vec3 q){ vec3 r=F[i]*q; float d=r.y+K.x; vec2 u=vec2(r.x*K.y,r.z*K.z)/d*.5+.5; return vec2(u.x,1.-u.y); }
vec3 tx(int i,vec2 u,float b){ return i==0?texture(t0,u,b).rgb:i==1?texture(t1,u,b).rgb:i==2?texture(t2,u,b).rgb:texture(t3,u,b).rgb; }
vec3 nrm(vec3 v){ vec3 n=normalize(cross(dFdx(p),dFdy(p))); return dot(n,v)>0.?-n:n; }
vec3 color(){
  vec3 v=normalize(p-C);
  if(solo>.5){
    vec2 u0=uv(0,p); vec3 b=texture(t0,u0,-.5).rgb; if(det<=0.) return b;
    return mix(b,texture(t4,u0,-.5).rgb,det);
  }
  vec3 n=nrm(v); float w[4]; float s=0.;
  for(int i=0;i<4;i++){ vec3 e=vec3(0.,-K.x,0.)*F[i]; w[i]=W[i]*(.02+smoothstep(.0,.16,dot(n,normalize(e-p)))); s+=w[i]; }
  if(s<1e-5) return texture(t0,uv(0,p)).rgb;
  vec3 acc=vec3(0.); float tot=0.;
  for(int k=0;k<6;k++){
    float d=float(k)*.13; vec3 q=p+v*d, m=vec3(0.), m2=vec3(0.), c=vec3(0.);
    for(int i=0;i<4;i++){ if(w[i]<=0.) continue; vec2 u=uv(i,q); vec3 l=tx(i,u,2.7); float g=w[i]/s; m+=g*l; m2+=g*l*l; c+=g*tx(i,u,-.4); }
    float e=dot(max(m2-m*m,0.),vec3(1.)); float z=exp(-e*2000.-float(k)*.10)+1e-6; acc+=c*z; tot+=z;
  }
  return acc/tot;
}
void main(){ o=vec4(color()*lit,1.); }`;
const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x};
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
const u={};for(const n of ['R','P','O','S','C','F','W','K','solo','det','lit'])u[n]=gl.getUniformLocation(pr,n);
['t0','t1','t2','t3','t4'].forEach((n,i)=>gl.uniform1i(gl.getUniformLocation(pr,n),i));
const vb=gl.createBuffer(), ib=gl.createBuffer(); gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.clearColor(0,0,0,1);

// row-major 3x3; uploaded transposed
const mul=(a,b)=>{const r=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)r.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return r};
let M,L; const rot=(az,ti)=>{const c=Math.cos(az*rad),s=Math.sin(az*rad),d=Math.cos(ti*rad),e=Math.sin(ti*rad);return mul([1,0,0,0,d,-e,0,e,d],mul(L,[c,-s,0,s,c,0,0,0,1]))};

// ---------- stones ----------
const cache={}, get=(id,f,t)=>fetch(id+'/data/'+f+V).then(r=>{if(!r.ok)throw Error(f+' '+r.status);return r[t]()});
const fetchStone=id=>cache[id]??=Promise.all([get(id,'meta.json','json'),get(id,'mesh.bin','arrayBuffer'),get(id,'frames.json','json'),get(id,'detail.json','json'),get(id,'base.json','json'),get(id,'base.bin','arrayBuffer')]).catch(e=>{delete cache[id];throw e});
const NA=90, SA=4, T0=-30, ST=6, NT=11; let B0=0,B1=0, asp=1, cur='', gen=0, have=new Set(), sharp=[], blobs=new Map(), tex=new Map(), busy=new Set(), bad=new Map(), base=[], small=[], ready=[], active=0;
let fine=null, fineBusy='', fineOn=0;
const MAXT=phone?22:44, bmp=b=>createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'});
const wrap=i=>((i%NA)+NA)%NA, dA=(a,b)=>{const d=Math.abs(wrap(a)-wrap(b));return Math.min(d,NA-d)};
function mount(id,[m,buf,list,det,bi,bb]){
  gen++; cur=id; M=m; asp=M.w/M.h; const l=M.lean*rad; L=[Math.cos(l),0,Math.sin(l),0,1,0,-Math.sin(l),0,Math.cos(l)];
  for(const f of [...tex.values(),...base]) gl.deleteTexture(f.t); if(fine) gl.deleteTexture(fine.t); for(const r of ready) r[1].close(); for(const s of small) s[2].close();
  tex=new Map();base=[];small=[];ready=[];blobs=new Map();busy=new Set();bad=new Map();fine=null;fineBusy='';fineOn=0;active=0;
  have=new Set(list.map(([i,j])=>i+'_'+j)); sharp=det;
  const rows=Array(NT).fill(0); list.forEach(([,j])=>rows[j]++); let lo=(NT-1)/2, hi=lo; while(rows[lo-1]===NA)lo--; while(rows[hi+1]===NA)hi++; B0=T0+lo*ST;B1=T0+hi*ST; // how far it may tilt
  gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Int16Array(buf,0,M.verts*3),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,false,0,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(buf,(M.verts*3+(M.verts*3)%2)*2,M.tris*3),gl.STATIC_DRAW);
  gl.uniform1f(u.S,M.scale);gl.uniform4f(u.K,M.dist,1/(M.tan*asp),1/M.tan,0);
  // whole turn in low resolution: covers fast spins until the sharp frames arrive
  const g=gen, q=bi.slice().sort((x,y)=>dist({i:x[0],j:x[1]},fa(),ft())-dist({i:y[0],j:y[1]},fa(),ft()));
  (async()=>{ for(let n=0;n<q.length&&g===gen;n+=6){ await Promise.all(q.slice(n,n+6).map(async([i,j,o,z])=>{const b=await bmp(new Blob([bb.slice(o,o+z)],{type:'image/webp'})); if(g===gen)small.push([i,j,b]);else b.close()})); wake() } })().catch(console.error);
}

// ---------- frames: blobs kept compressed, a small set lives on the GPU ----------
async function load(k,gpu){
  if(busy.has(k)||tex.has(k)||(bad.get(k)||0)>3) return; const g=gen; busy.add(k); active++;
  try{ let b=blobs.get(k); if(!b){const r=await fetch(cur+'/frames/'+k+'.webp'+V); if(!r.ok) throw Error(r.status); b=await r.blob(); if(g!==gen)return; blobs.set(k,b)}
    if(gpu){const m=await bmp(b); if(g!==gen){m.close();return} ready.push([k,m])} else busy.delete(k) }
  catch(e){ if(g===gen){busy.delete(k); bad.set(k,(bad.get(k)||0)+1)} }
  if(g===gen) active--; wake();
}
function toGPU(bm){ const t=gl.createTexture(); gl.activeTexture(gl.TEXTURE0+7); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,bm); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  bm.close(); return t }
function upload(){
  const b=small.shift(); if(b) base.push({t:toGPU(b[2]),i:b[0],j:b[1],born:0});
  const a=fa(),t=ft(); while(ready.length){ const [k,bm]=ready.shift(), [i,j]=k.split('_').map(Number); busy.delete(k);
    if(dist({i,j},a,t)>5+Math.abs(vaz)*.05){bm.close();continue} tex.set(k,{t:toGPU(bm),i,j,k,born:performance.now()}); break }
}
const fa=()=>az/SA, ft=()=>(Math.max(B0,Math.min(B1,ti))-T0)/ST, dist=(o,a,t)=>Math.hypot(dA(o.i,a),(o.j-t)*1.4);
function stream(){
  const a=fa()+vaz*.16/SA, t=Math.max(0,Math.min(NT-1,ft()+vti*.16/ST)), want=[], D=x=>Math.hypot(x.i-a,(x.j-t)*1.4);
  const ra=phone?3:5, rt=2; for(let i=Math.floor(a)-ra;i<=Math.ceil(a)+ra;i++)for(let j=Math.max(0,Math.floor(t)-rt);j<=Math.min(NT-1,Math.ceil(t)+rt);j++){const k=wrap(i)+'_'+j;if(have.has(k)&&!tex.has(k)&&!busy.has(k))want.push({i,j,k})}
  want.sort((x,y)=>D(x)-D(y)); const near=want.filter(x=>D(x)<(phone?3.2:4.6)); for(const x of near){if(active>=10)break;load(x.k,true)}
  if(!near.length&&active<4&&!fineBusy){ for(let n=0;n<NA;n++){const s=n%2?-(n+1)/2:n/2,k=wrap(Math.round(a)+s)+'_5';if(have.has(k)&&!blobs.has(k)&&!busy.has(k)&&!((bad.get(k)||0)>3)){load(k,false);if(active>=4)break}} }
  if(tex.size>MAXT){ const l=[...tex.values()].sort((x,y)=>dist(y,a,t)-dist(x,a,t)); while(tex.size>MAXT){const x=l.shift();gl.deleteTexture(x.t);tex.delete(x.k)} }
}
const closest=(a,t)=>{let b=null,bd=99;for(const x of sharp){const d=dist({i:x[0],j:x[1]},a,t);if(d<bd){bd=d;b=x}}return b};
async function loadFine(b){ // the 3600 px render of a view
  const k=b.join('_'); if(fine?.k===k||fineBusy===k||(bad.get('d'+k)||0)>2) return; const g=gen; fineBusy=k;
  try{ const r=await fetch(cur+'/detail/'+k+'.webp'+V); if(!r.ok) throw Error(r.status); const m=await bmp(await r.blob()); if(g!==gen||fineBusy!==k){m.close();return}
    if(fine) gl.deleteTexture(fine.t); fineOn=0; fine={t:toGPU(m),i:b[0],j:b[1],k}; }
  catch(e){ if(g===gen) bad.set('d'+k,(bad.get('d'+k)||0)+1) }
  if(g===gen&&fineBusy===k) fineBusy=''; wake();
}
function pick(now){
  const a=fa(), t=ft(), i=Math.floor(a+1e-6), j=Math.min(NT-1,Math.floor(t+1e-6)), x=Math.max(0,a-i), y=Math.max(0,t-j), out=[];
  let s=0; for(const [di,dj,w] of [[0,0,(1-x)*(1-y)],[1,0,x*(1-y)],[0,1,(1-x)*y],[1,1,x*y]]){ if(w<.004)continue; const f=tex.get(wrap(i+di)+'_'+(j+dj)); if(f){const g=Math.min(1,(now-f.born)/160+.02);out.push([f,w*g]);s+=w*g} }
  if(s<.97){ const l=[...tex.values(),...base].filter(f=>!out.some(o=>o[0]===f)).sort((p,q)=>dist(p,a,t)-dist(q,a,t)).slice(0,Math.min(3,4-out.length)); let r=0; const e=l.map(f=>1/(.05+dist(f,a,t)**4)); e.forEach(v=>r+=v); l.forEach((f,n)=>out.push([f,(1-s)*e[n]/r])) }
  out.sort((p,q)=>q[1]-p[1]); return out;
}

// ---------- view ----------
const ZMAX=5; let q=1, slow=0, az=+(params.get('az')??0), ti=+(params.get('tilt')??0), vaz=0, vti=0, zoom=1, zt=1, ox=0,oy=0,otx=0,oty=0, W=0,H=0, fit=1, up0=0, last=0, raf=0, idle=0, rest=0, spin=!still&&!params.has('az'), spinK=spin?1:0, lit=0, litT=1, swap=null, near=false;
function size(){ const d=Math.min(devicePixelRatio||1,3)*q, w=cv.clientWidth, h=cv.clientHeight; W=Math.round(w*d);H=Math.round(h*d); if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H} frame(); wake() }
function frame(){ const h=cv.clientHeight, A=cv.clientWidth/h, bar=h>520?112:84; fit=Math.min((h-bar)/h*.97,.92*A/asp); up0=bar/h*.8 }  // leaves room for the stone picker
function draw(now){
  const f=pick(now); if(!f.length) return false; const R=rot(az,ti), A=W/H, k=fit*zoom*(.9+.1*lit), sy=k/M.tan, sx=sy/A;
  gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(u.R,true,R);gl.uniform4f(u.P,M.dist,sx,sy,0);gl.uniform2f(u.O,ox,oy+up0);
  gl.uniform3f(u.C,-R[3]*M.dist,-R[4]*M.dist,-R[5]*M.dist);
  const F=[],w=[0,0,0,0];for(let n=0;n<4;n++){const e=f[n]||f[0];gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,e[0].t);F.push(...rot(e[0].i*SA,T0+e[0].j*ST));if(f[n])w[n]=e[1]}
  const solo=f.length===1||w[0]>.996, d=fine||f[0][0]; gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,d.t);
  gl.uniformMatrix3fv(u.F,true,F);gl.uniform1fv(u.W,w);gl.uniform1f(u.solo,solo?1:0);gl.uniform1f(u.det,fine&&solo?fineOn:0);gl.uniform1f(u.lit,lit*lit*(3-2*lit));
  gl.drawElements(gl.TRIANGLES,M.tris*3,gl.UNSIGNED_SHORT,0); return true;
}
// point of the stone in the middle of the screen, and moving the picture so that it stays there
function lookAt(){ const k=fit*zoom/M.tan, x=-ox*(W/H)/k*M.dist, z=-(oy+up0)/k*M.dist, y=-Math.sqrt(Math.max(0,.5-x*x)), d=(y+M.dist)/M.dist, w=[x*d,y,z*d], R=rot(az,ti); return [0,1,2].map(i=>R[i]*w[0]+R[3+i]*w[1]+R[6+i]*w[2]) }
function follow(p){ const R=rot(az,ti), q=[0,1,2].map(i=>R[i*3]*p[0]+R[i*3+1]*p[1]+R[i*3+2]*p[2]), k=fit*zoom/M.tan/(q[1]+M.dist), dx=-q[0]*k/(W/H)-ox, dy=-q[2]*k-up0-oy; ox+=dx;oy+=dy;otx+=dx;oty+=dy }
const damp=(a,b,l,dt)=>b+(a-b)*Math.exp(-l*dt);
function clampPan(){ const lx=Math.max(0,fit*zt*asp*H/W*.62-.25), ly=Math.max(0,fit*zt*.62-.25); otx=Math.max(-lx,Math.min(lx,otx));oty=Math.max(-ly,Math.min(ly,oty)); if(zt<=1.001)otx=oty=0 }
function zoomAt(z,cx,cy){ z=Math.max(1,Math.min(ZMAX,z)); const fx=cx/innerWidth*2-1, fy=1-cy/innerHeight*2-up0; otx=fx-(fx-otx)*z/zt; oty=fy-(fy-oty)*z/zt; zt=z; clampPan(); mark(); wake() }
function mark(){ const n=zt>1.25; if(n!==near){near=n;document.body.classList.toggle('near',n);zb.setAttribute('aria-label',n?'Oddal':'Przybliż')} if(n) stop() }
function tick(now){
  raf=0; const dt=Math.min(.05,(now-last)/1000||.016); last=now; let moving=ready.length>0||active>0||small.length>0;
  upload(); if(!phone) upload(); let settled=false;
  if(!ptr.size){
    spinK=damp(spinK,spin?1:0,spin?1.2:6,dt);
    if(spinK>.002){ vaz=damp(vaz,-13*spinK,3,dt); ti=damp(ti,0,.7*spinK,dt); vti=damp(vti,0,4,dt); moving=true }
    else { const f=Math.exp(-(near?5:2.6)*dt); vaz*=f; vti*=f }
    az+=vaz*dt; ti+=vti*dt;
    const lim=Math.max(B0,Math.min(B1,ti)); if(lim!==ti){ti=damp(ti,lim,9,dt);vti*=Math.exp(-14*dt);moving=true}
    if(!spin&&Math.abs(vaz)<5&&Math.abs(vti)<5){ let ga=Math.round((az+vaz*.2)/SA)*SA, gt=Math.max(B0,Math.min(B1,Math.round((ti+vti*.2)/ST)*ST)); const pin=near&&lookAt();
      if(near&&sharp.length){ const c=closest((az+vaz*.2)/SA,(Math.max(B0,Math.min(B1,ti))-T0)/ST); if(dist({i:c[0],j:c[1]},ga/SA,(gt-T0)/ST)<3.2){ ga=c[0]*SA+Math.round((az-c[0]*SA)/360)*360; gt=T0+c[1]*ST; loadFine(c) } } vaz=damp(vaz,0,8,dt);vti=damp(vti,0,8,dt); az=damp(az,ga,5,dt);ti=damp(ti,gt,5,dt); if(Math.abs(az-ga)+Math.abs(ti-gt)<.006){az=ga;ti=gt;vaz=vti=0;settled=true}else moving=true; if(pin) follow(pin) }
    else moving=true;
    if(!spin&&!still&&!params.has('az')&&!near){ idle+=dt; moving=true; if(idle>9) spin=true }
  } else moving=true;
  if(Math.abs(zoom-zt)+Math.abs(ox-otx)+Math.abs(oy-oty)>.0006){zoom=damp(zoom,zt,13,dt);ox=damp(ox,otx,13,dt);oy=damp(oy,oty,13,dt);moving=true}else{zoom=zt;ox=otx;oy=oty}
  // the sharpest render joins once the stone rests and the screen can show more than 1200 px of it
  rest=settled?rest+dt:0; const here=settled&&sharp.find(([i,j])=>dist({i,j},fa(),ft())<.01); if(here&&fit*zoom*H/M.h>1.2){ if(rest>.18||near) loadFine(here); else moving=true }
  const fo=here&&fine?.k===here.join('_')?1:0; if(fo!==fineOn){fineOn=fo?Math.min(1,fineOn+dt/.28):0;moving=true} if(fineBusy)moving=true;
  if(lit!==litT){ lit=litT>lit?Math.min(litT,lit+dt/.55):Math.max(litT,lit-dt/.22); moving=true; if(!litT&&!lit&&swap){const s=swap;swap=null;s()} }
  const fast=ptr.size>0||Math.abs(vaz)+Math.abs(vti)>1; if(fast&&dt<.05) slow=slow*.9+.1*dt;
  const nq=!fast?1:slow>.034?.5:slow>.022?.7:slow<.014?1:q; if(nq!==q&&(!fast||nq<q)){q=nq;size()}
  stream(); if(!draw(now)) {gl.clear(gl.COLOR_BUFFER_BIT); moving=true}
  if([...tex.values()].some(f=>now-f.born<220)) moving=true;
  if(moving) wake();
}
function wake(){ if(!raf&&M&&!document.hidden) raf=requestAnimationFrame(tick) }

// ---------- picker ----------
let wish='';
async function show(id,first){
  if(wish===id) return; wish=id; [...nav.children].forEach(b=>{const on=b.dataset.id===id;b.setAttribute('aria-checked',on);b.tabIndex=on?0:-1}); cv.setAttribute('aria-label',STONES.find(s=>s.id===id).alt+'. Obracaj przeciąganiem albo strzałkami, przybliżaj szczypaniem albo klawiszami plus i minus.');
  if(!first){ history.replaceState(null,'','#'+id); zt=1;otx=oty=0;mark(); litT=0; vaz+=still?0:-150; wake() }
  let d; try{ d=await fetchStone(id) }catch(e){ if(first) throw e; console.error(e); if(wish===id){wish='';litT=1;show(cur)} return }
  if(wish!==id) return; const go=()=>{ if(wish!==id)return; if(cur!==id)mount(id,d); size(); litT=1; document.body.classList.add('on'); wake() };
  if(first||(!lit&&!litT)) go(); else swap=go; wake();
}
for(const s of STONES){ const b=document.createElement('button'); b.dataset.id=s.id; b.setAttribute('role','radio'); b.innerHTML=`<img alt="" src="${s.id}/thumb.webp${V}" width="56" height="56" draggable="false"><span>${s.name}</span>`; b.onclick=()=>show(s.id); b.onpointerenter=()=>fetchStone(s.id).catch(()=>{}); nav.append(b) }
nav.addEventListener('keydown',e=>{const d={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.key];if(!d)return;e.preventDefault();const n=STONES.length,b=nav.children[(STONES.findIndex(s=>s.id===wish)+d+n)%n];b.focus();show(b.dataset.id)});
zb.onclick=()=>{stop();near?zoomAt(1,innerWidth/2,innerHeight/2):zoomAt(3,innerWidth/2,innerHeight*(.5-up0/2))};

// ---------- hands ----------
const ptr=new Map(); let pd=0,pc=null,tap=0,moved=0,lt=0; function stop(){spin=false;spinK=0;idle=0}
const pair=()=>{const[a,b]=[...ptr.values()];return[Math.hypot(a[0]-b[0],a[1]-b[1]),(a[0]+b[0])/2,(a[1]+b[1])/2]};
cv.addEventListener('pointerdown',e=>{if(e.button>0)return;try{cv.setPointerCapture(e.pointerId)}catch{}ptr.set(e.pointerId,[e.clientX,e.clientY]);stop();vaz=vti=0;if(ptr.size===1)moved=0;lt=performance.now();cv.classList.add('drag');if(ptr.size===2){pc=pair();pd=pc[0]}wake()});
cv.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;
  if(ptr.size>=2){const c=pair();otx+=(c[1]-pc[1])/innerWidth*2;oty-=(c[2]-pc[2])/innerHeight*2;if(pd>0)zoomAt(zt*c[0]/pd,c[1],c[2]);pd=c[0];pc=c;moved=99;wake();return}
  const k=150/Math.min(innerWidth,innerHeight*.62)/Math.max(1,zoom*.9), n=performance.now(), dt=Math.max(4,n-lt)/1000; lt=n; moved+=Math.abs(dx)+Math.abs(dy);
  const out=ti>B1?ti-B1:ti<B0?B0-ti:0, r=1/(1+out*1.4), da=dx*k, dtg=dy*k*r; az+=da; ti+=dtg; vaz=vaz*.7+.3*da/dt; vti=vti*.7+.3*dtg/dt; wake()});
const up=e=>{if(!ptr.delete(e.pointerId))return;pd=0;idle=0;const n=performance.now();if(!ptr.size)cv.classList.remove('drag');if(n-lt>70||moved===99)vaz=vti=0;vaz=Math.max(-420,Math.min(420,vaz));vti=Math.max(-200,Math.min(200,vti));
  if(moved<8&&!ptr.size&&e.type==='pointerup'){if(n-tap<320){near?zoomAt(1,innerWidth/2,innerHeight/2):zoomAt(3,e.clientX,e.clientY);tap=0}else tap=n}wake()};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();idle=0;zoomAt(zt*Math.exp(-e.deltaY*(e.ctrlKey?.01:.0016)),e.clientX,e.clientY)},{passive:false});
cv.addEventListener('keydown',e=>{const s={ArrowLeft:[-SA*2,0],ArrowRight:[SA*2,0],ArrowUp:[0,-ST],ArrowDown:[0,ST]}[e.key],c=[innerWidth/2,innerHeight/2];if(s){stop();vaz=s[0]*6;vti=s[1]*6}else if(e.key==='+'||e.key==='=')zoomAt(zt*1.4,...c);else if(e.key==='-')zoomAt(zt/1.4,...c);else if(e.key==='Escape'||e.key==='0')zoomAt(1,...c);else return;e.preventDefault();wake()});
document.addEventListener('visibilitychange',()=>{last=performance.now();wake()});
addEventListener('gesturestart',e=>e.preventDefault());
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>location.reload(),400)});

window.__k={get s(){return{cur,az,ti,vaz,vti,zoom,ox,oy,spin,lit,q,ms:Math.round(slow*1000),tex:tex.size,base:base.length,active,blobs:blobs.size,ready:ready.length,bad:bad.size,fine:fine?.k,fineOn,B0,B1}},show,zoomAt,hold(a,t){stop();ptr.set(-1,[0,0]);az=a;ti=t;wake()},set(a,t){stop();az=a;ti=t;vaz=vti=0;wake()},free(){ptr.delete(-1);wake()}};
if(params.get('in')==='lab') document.body.classList.add('lab');
const h=location.hash.slice(1); await show(STONES.some(s=>s.id===h)?h:STONES[0].id,true); new ResizeObserver(size).observe(cv);
if(!navigator.connection?.saveData) setTimeout(()=>STONES.forEach(s=>fetchStone(s.id).catch(()=>{})),3500);   // the other stones open without waiting
}
