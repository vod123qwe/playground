// Cycles renders projected onto the real crystal mesh. Edges move as true geometry; between two
// renders the shader finds, per pixel, how deep the visible detail sits, so the inside does not double.
const V=new URL(import.meta.url).search;
const cv=document.querySelector('canvas'), gl=cv.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'});
const fail=t=>{const p=document.createElement('p');p.textContent=t;document.body.append(p)};
if(!gl) fail('Ta przeglądarka nie obsługuje grafiki 3D (WebGL 2).'); else start().catch(e=>{console.error(e);fail('Nie udało się wczytać kryształu. Odśwież stronę.')});

async function start(){
const [M,buf,list]=await Promise.all([fetch('data/meta.json'+V).then(r=>r.json()),fetch('data/mesh.bin'+V).then(r=>r.arrayBuffer()),fetch('data/frames.json'+V).then(r=>r.json())]), base=[];
const NA=M.az, SA=360/NA, [T0,T9,ST]=M.tilt, NT=(T9-T0)/ST+1, asp=M.w/M.h, rad=Math.PI/180;
const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
const params=new URLSearchParams(location.search);

const rows=Array(NT).fill(0); list.forEach(([,j])=>rows[j]++); let lo=(NT-1)/2, hi=lo; while(rows[lo-1]===NA)lo--; while(rows[hi+1]===NA)hi++;
const B0=T0+lo*ST, B1=T0+hi*ST; // how far it may tilt
const VS=`#version 300 es
layout(location=0) in vec3 a; uniform mat3 R; uniform vec4 P; uniform vec2 O; uniform float S; out vec3 p;
void main(){ p=a/S; vec3 q=R*p; float d=q.y+P.x; gl_Position=vec4(q.x*P.y+O.x*d,q.z*P.z+O.y*d,(d-9.5)/4.*d*2.-d,d); }`;
const FS=`#version 300 es
precision highp float; precision highp sampler2D;
in vec3 p; out vec4 o; uniform vec3 C; uniform mat3 F[4]; uniform float W[4]; uniform vec4 K; uniform sampler2D t0,t1,t2,t3; uniform float solo;
vec2 uv(int i,vec3 q){ vec3 r=F[i]*q; float d=r.y+K.x; vec2 u=vec2(r.x*K.y,r.z*K.z)/d*.5+.5; return vec2(u.x,1.-u.y); }
vec3 tx(int i,vec2 u,float b){ return i==0?texture(t0,u,b).rgb:i==1?texture(t1,u,b).rgb:i==2?texture(t2,u,b).rgb:texture(t3,u,b).rgb; }
void main(){
  if(solo>.5){ o=vec4(texture(t0,uv(0,p),-.5).rgb,1.); return; }
  vec3 n=normalize(cross(dFdx(p),dFdy(p))), v=normalize(p-C); if(dot(n,v)>0.) n=-n;
  float w[4]; float s=0.;
  for(int i=0;i<4;i++){ vec3 e=vec3(0.,-K.x,0.)*F[i]; w[i]=W[i]*(.02+smoothstep(.0,.16,dot(n,normalize(e-p)))); s+=w[i]; }
  if(s<1e-5){ o=vec4(texture(t0,uv(0,p)).rgb,1.); return; }
  vec3 acc=vec3(0.); float tot=0.;
  for(int k=0;k<6;k++){
    float d=float(k)*.13; vec3 q=p+v*d, m=vec3(0.), m2=vec3(0.), c=vec3(0.);
    for(int i=0;i<4;i++){ if(w[i]<=0.) continue; vec2 u=uv(i,q); vec3 l=tx(i,u,2.7); float g=w[i]/s; m+=g*l; m2+=g*l*l; c+=g*tx(i,u,-.4); }
    float e=dot(max(m2-m*m,0.),vec3(1.)); float z=exp(-e*2000.-float(k)*.10)+1e-6; acc+=c*z; tot+=z;
  }
  o=vec4(acc/tot,1.);
}`;
const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));return x};
const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);
if(!gl.getProgramParameter(pr,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
const U=n=>gl.getUniformLocation(pr,n), u={R:U('R'),P:U('P'),O:U('O'),S:U('S'),C:U('C'),F:U('F'),W:U('W'),K:U('K'),solo:U('solo')};
['t0','t1','t2','t3'].forEach((n,i)=>gl.uniform1i(U(n),i));
gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Int16Array(buf,0,M.verts*3),gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.SHORT,false,0,0);
const off=(M.verts*3+(M.verts*3)%2)*2; gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(buf,off,M.tris*3),gl.STATIC_DRAW);
gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.clearColor(0,0,0,1);
gl.uniform1f(u.S,M.scale);gl.uniform4f(u.K,M.dist,1/(M.tan*asp),1/M.tan,0);

// row-major 3x3; uploaded transposed
const mul=(a,b)=>{const r=[];for(let i=0;i<3;i++)for(let j=0;j<3;j++)r.push(a[i*3]*b[j]+a[i*3+1]*b[3+j]+a[i*3+2]*b[6+j]);return r};
const L=(l=>[Math.cos(l),0,Math.sin(l),0,1,0,-Math.sin(l),0,Math.cos(l)])(M.lean*rad);
const rot=(az,ti)=>{const c=Math.cos(az*rad),s=Math.sin(az*rad),d=Math.cos(ti*rad),e=Math.sin(ti*rad);return mul([1,0,0,0,d,-e,0,e,d],mul(L,[c,-s,0,s,c,0,0,0,1]))};

// ---------- frames: blobs kept compressed, a small set lives on the GPU ----------
const thin=+(params.get('thin')||1); const have=new Set(list.filter(([i])=>i%thin===0).map(([i,j])=>i+'_'+j)), blobs=new Map(), tex=new Map(), busy=new Set(), bad=new Map();
const phone=matchMedia('(pointer: coarse)').matches, MAXT=phone?22:44; let active=0, ready=[];
const aniso=gl.getExtension('EXT_texture_filter_anisotropic');
const wrap=i=>((i%NA)+NA)%NA, dA=(a,b)=>{const d=Math.abs(wrap(a)-wrap(b));return Math.min(d,NA-d)};
async function load(k,gpu){
  if(busy.has(k)||tex.has(k)||(bad.get(k)||0)>3) return; busy.add(k); active++;
  try{ let b=blobs.get(k); if(!b){const r=await fetch('frames/'+k+'.webp'); if(!r.ok) throw Error(r.status); b=await r.blob(); blobs.set(k,b)}
    if(gpu) ready.push([k,await createImageBitmap(b,{premultiplyAlpha:'none',colorSpaceConversion:'none'})]); else busy.delete(k) }
  catch(e){ busy.delete(k); bad.set(k,(bad.get(k)||0)+1) }
  active--; wake();
}
const small=[]; // whole turn in low resolution: covers fast spins until the sharp frames arrive
Promise.all([fetch('data/base.json'+V).then(r=>r.json()),fetch('data/base.bin'+V).then(r=>r.arrayBuffer())]).then(async([l,b])=>{
  l.sort((x,y)=>dist({i:x[0],j:x[1]},fa(),ft())-dist({i:y[0],j:y[1]},fa(),ft()));
  for(let n=0;n<l.length;n+=6){ await Promise.all(l.slice(n,n+6).map(async([i,j,o,z])=>small.push([i,j,await createImageBitmap(new Blob([b.slice(o,o+z)],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'})]))); wake() }
}).catch(()=>{});
function toGPU(bm){ const t=gl.createTexture(); gl.activeTexture(gl.TEXTURE0+7); gl.bindTexture(gl.TEXTURE_2D,t);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB8,gl.RGB,gl.UNSIGNED_BYTE,bm); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  bm.close(); return t }
function upload(){
  const b=small.shift(); if(b) base.push({t:toGPU(b[2]),i:b[0],j:b[1],born:0});
  const a=fa(),t=ft(); while(ready.length){ const [k,bm]=ready.shift(), [i,j]=k.split('_').map(Number); busy.delete(k);
    if(dist({i,j},a,t)>5+Math.abs(vaz)*.05){bm.close();continue} tex.set(k,{t:toGPU(bm),i,j,k,born:performance.now()}); break }
}
const fa=()=>az/SA, ft=()=>(Math.max(B0,Math.min(B1,ti))-T0)/ST;
const dist=(o,a,t)=>Math.hypot(dA(o.i,a),(o.j-t)*1.4);
function stream(){
  const a=fa()+vaz*.16/SA, t=Math.max(0,Math.min(NT-1,ft()+vti*.16/ST)), want=[];
  const ra=phone?3:5, rt=2; for(let i=Math.floor(a)-ra;i<=Math.ceil(a)+ra;i++)for(let j=Math.max(0,Math.floor(t)-rt);j<=Math.min(NT-1,Math.ceil(t)+rt);j++){const k=wrap(i)+'_'+j;if(have.has(k)&&!tex.has(k)&&!busy.has(k))want.push({i,j,k})}
  want.sort((x,y)=>Math.hypot(x.i-a,(x.j-t)*1.4)-Math.hypot(y.i-a,(y.j-t)*1.4));
  const near=want.filter(x=>Math.hypot(x.i-a,(x.j-t)*1.4)<(phone?3.2:4.6)); for(const x of near){if(active>=10)break;load(x.k,true)}
  if(!near.length&&active<4){ const j=Math.round((0-T0)/ST); for(let n=0;n<NA;n++){const s=n%2?-(n+1)/2:n/2,k=wrap(Math.round(a)+s)+'_'+j;if(have.has(k)&&!blobs.has(k)&&!busy.has(k)){load(k,false);if(active>=4)break}} }
  if(tex.size>MAXT){ const l=[...tex.values()].sort((x,y)=>dist(y,a,t)-dist(x,a,t)); while(tex.size>MAXT){const x=l.shift();gl.deleteTexture(x.t);tex.delete(x.k)} }
}
function pick(now){
  const a=fa()/thin, t=ft(), i=Math.floor(a+1e-6), j=Math.min(NT-1,Math.floor(t+1e-6)), x=Math.max(0,a-i), y=Math.max(0,t-j), out=[];
  let s=0; for(const [di,dj,w] of [[0,0,(1-x)*(1-y)],[1,0,x*(1-y)],[0,1,(1-x)*y],[1,1,x*y]]){ if(w<.004)continue; const f=tex.get(wrap((i+di)*thin)+'_'+(j+dj)); if(f){const g=Math.min(1,(now-f.born)/160+.02);out.push([f,w*g]);s+=w*g} }
  if(s<.97){ const g=a*thin, l=[...tex.values(),...base].filter(f=>!out.some(o=>o[0]===f)).sort((p,q)=>dist(p,g,t)-dist(q,g,t)).slice(0,Math.min(3,4-out.length)); let r=0; const e=l.map(f=>1/(.05+dist(f,g,t)**4)); e.forEach(v=>r+=v); l.forEach((f,n)=>out.push([f,(1-s)*e[n]/r])) }
  out.sort((p,q)=>q[1]-p[1]); return out;
}

// ---------- view ----------
let q=1, slow=0; let az=+(params.get('az')??0), ti=+(params.get('tilt')??0), vaz=0, vti=0, zoom=+(params.get('zoom')??1), zt=zoom, W=0,H=0, last=0, raf=0, idle=0, spin=!still&&!params.has('az'), shown=false, spinK=spin?1:0;
function size(){ const d=Math.min(devicePixelRatio||1,3)*q; W=Math.round(cv.clientWidth*d);H=Math.round(cv.clientHeight*d); if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H} wake() }
function draw(now){
  const f=pick(now); if(!f.length) return false; const R=rot(az,ti), A=W/H;
  const fit=Math.min(.86, .92*A/asp)*zoom, sy=fit/M.tan, sx=sy/A;                       // photo frame fits the screen
  gl.viewport(0,0,W,H);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(u.R,true,R);gl.uniform4f(u.P,M.dist,sx,sy,0);gl.uniform2f(u.O,0,0);
  gl.uniform3f(u.C,-R[3]*M.dist,-R[4]*M.dist,-R[5]*M.dist);
  const F=[],w=[0,0,0,0];for(let n=0;n<4;n++){const e=f[n]||f[0];gl.activeTexture(gl.TEXTURE0+n);gl.bindTexture(gl.TEXTURE_2D,e[0].t);F.push(...rot(e[0].i*SA,T0+e[0].j*ST));if(f[n])w[n]=e[1]}
  gl.uniformMatrix3fv(u.F,true,F);gl.uniform1fv(u.W,w);gl.uniform1f(u.solo,f.length===1||w[0]>.996?1:0);
  gl.drawElements(gl.TRIANGLES,M.tris*3,gl.UNSIGNED_SHORT,0); return true;
}
const damp=(a,b,l,dt)=>b+(a-b)*Math.exp(-l*dt);
function tick(now){
  raf=0; const dt=Math.min(.05,(now-last)/1000||.016); last=now; let moving=ready.length>0||active>0||small.length>0;
  upload(); if(!phone) upload();
  if(!ptr.size){
    spinK=damp(spinK,spin?1:0,spin?1.2:6,dt);
    if(spinK>.002){ vaz=damp(vaz,-13*spinK,3,dt); ti=damp(ti,0,.7*spinK,dt); vti=damp(vti,0,4,dt); moving=true }
    else { const f=Math.exp(-2.6*dt); vaz*=f; vti*=f }
    az+=vaz*dt; ti+=vti*dt;
    const lim=Math.max(B0,Math.min(B1,ti)); if(lim!==ti){ti=damp(ti,lim,9,dt);vti*=Math.exp(-14*dt);moving=true}
    if(!spin&&Math.abs(vaz)<5&&Math.abs(vti)<5){ const ga=Math.round((az+vaz*.2)/SA)*SA, gt=Math.max(B0,Math.min(B1,Math.round((ti+vti*.2)/ST)*ST)); vaz=damp(vaz,0,8,dt);vti=damp(vti,0,8,dt); az=damp(az,ga,5,dt);ti=damp(ti,gt,5,dt); if(Math.abs(az-ga)+Math.abs(ti-gt)<.006){az=ga;ti=gt;vaz=vti=0}else moving=true }
    else moving=true;
    if(!spin&&!still&&!params.has('az')){ idle+=dt; moving=true; if(idle>9&&zt<1.05) spin=true }
  } else moving=true;
  if(Math.abs(zoom-zt)>.0005){zoom=damp(zoom,zt,14,dt);moving=true}else zoom=zt;
  const fast=ptr.size>0||Math.abs(vaz)+Math.abs(vti)>1; if(fast&&dt<.05) slow=slow*.9+.1*dt;
  const nq=!fast?1:slow>.034?.5:slow>.022?.7:slow<.014?1:q; if(nq!==q&&(!fast||nq<q)){q=nq;size()}
  stream(); const ok=draw(now); if(ok&&!shown){shown=true;cv.classList.add('on')}
  if([...tex.values()].some(f=>now-f.born<220)) moving=true;
  if(moving) wake();
}
function wake(){ if(!raf&&!document.hidden) raf=requestAnimationFrame(tick) }

// ---------- hands ----------
const ptr=new Map(); let pd=0,tap=0,moved=0,lt=0;
const stop=()=>{spin=false;spinK=0;idle=0};
cv.addEventListener('pointerdown',e=>{if(e.button>0)return;cv.setPointerCapture(e.pointerId);ptr.set(e.pointerId,[e.clientX,e.clientY]);stop();vaz=vti=0;moved=0;lt=performance.now();cv.classList.add('drag');if(ptr.size===2){const[a,b]=[...ptr.values()];pd=Math.hypot(a[0]-b[0],a[1]-b[1])}wake()});
cv.addEventListener('pointermove',e=>{const p=ptr.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;
  if(ptr.size===2){const[a,b]=[...ptr.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pd)zt=Math.max(1,Math.min(2.6,zt*d/pd));pd=d;moved=99;wake();return}
  const k=150/Math.min(innerWidth,innerHeight*.62), n=performance.now(), dt=Math.max(4,n-lt)/1000; lt=n; moved+=Math.abs(dx)+Math.abs(dy);
  const out=ti>B1?ti-B1:ti<B0?B0-ti:0, r=1/(1+out*1.4); const da=dx*k, dtg=dy*k*r; az+=da; ti+=dtg; vaz=vaz*.7+.3*da/dt; vti=vti*.7+.3*dtg/dt; wake()});
const up=e=>{if(!ptr.delete(e.pointerId))return;pd=0;idle=0;const n=performance.now();if(!ptr.size)cv.classList.remove('drag');if(n-lt>70)vaz=vti=0;vaz=Math.max(-420,Math.min(420,vaz));vti=Math.max(-200,Math.min(200,vti));
  if(moved<6&&!ptr.size&&e.type==='pointerup'){if(n-tap<320){zt=zt>1.05?1:1.9;tap=0}else tap=n}wake()};
cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();idle=0;zt=Math.max(1,Math.min(2.6,zt*Math.exp(-e.deltaY*.0014)));wake()},{passive:false});
cv.addEventListener('keydown',e=>{const s={ArrowLeft:[-SA*2,0],ArrowRight:[SA*2,0],ArrowUp:[0,-ST],ArrowDown:[0,ST]}[e.key];if(s){stop();vaz=s[0]*6;vti=s[1]*6}else if(e.key==='+'||e.key==='=')zt=Math.min(2.6,zt*1.25);else if(e.key==='-')zt=Math.max(1,zt/1.25);else return;e.preventDefault();wake()});
document.addEventListener('visibilitychange',()=>{last=performance.now();wake()});
addEventListener('gesturestart',e=>e.preventDefault());
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();setTimeout(()=>location.reload(),400)});
new ResizeObserver(size).observe(cv); size();
window.__k={get s(){return{az,ti,vaz,vti,zoom,spin,q,base:base.length,ms:Math.round(slow*1000),tex:tex.size,active,blobs:blobs.size,ready:ready.length,bad:bad.size}},set(a,t){stop();spin=false;az=a;ti=t;vaz=vti=0;wake()},hold(a,t){stop();ptr.set(-1,[0,0]);az=a;ti=t;wake()},free(){ptr.delete(-1);wake()}};
}
