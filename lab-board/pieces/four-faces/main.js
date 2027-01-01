import * as THREE from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {DRACOLoader} from './vendor/DRACOLoader.js';
import POLA,{szumTekstura} from './pola.glsl.js?v=myd93qix';
import MATERIALY from './materialy.glsl.js?v=myd93qix';
import {iskry} from './iskry.js?v=myd93qix';

const plotno=document.querySelector('#scena'), S=[...document.querySelectorAll('section')], H=S.map(s=>s.querySelector('h2')), zegar=document.querySelector('#zegar');
const spokojnie=matchMedia('(prefers-reduced-motion: reduce)').matches;
const KAFEL=new URLSearchParams(location.search).has('thumb'); let reka=false; if(KAFEL)document.body.classList.add('kafel');   // kafel w labie: stoi na Świcie, pod ręką obraca się przez całą dobę i wraca
const r=new THREE.WebGLRenderer({canvas:plotno,antialias:true,powerPreference:'high-performance'});
r.shadowMap.enabled=true; r.shadowMap.type=THREE.PCFSoftShadowMap; r.toneMapping=THREE.ACESFilmicToneMapping;
const sc=new THREE.Scene(), kam=new THREE.PerspectiveCamera(24,1,.03,20), sr=1.475;   // wysokość środka kadru w modelu
const obrot=new THREE.Group(); sc.add(obrot);

// --- światło: słońce wędruje dookoła, księżyc świeci tylko w nocy, otoczenie zmienia kolor
const slonce=new THREE.DirectionalLight(0xffffff,1); slonce.castShadow=true; slonce.shadow.mapSize.set(2048,2048); slonce.shadow.bias=-.0002; slonce.shadow.normalBias=.0015; slonce.shadow.radius=2.5;
Object.assign(slonce.shadow.camera,{left:-.34,right:.34,top:.38,bottom:-.34,near:1,far:5}); slonce.target.position.y=0; sc.add(slonce,slonce.target);
const kontra=new THREE.DirectionalLight(0xffffff,1); sc.add(kontra,kontra.target); const niebo=new THREE.HemisphereLight(0xffffff,0x000000,1); sc.add(niebo);

// pory: kierunek światła (azymut od przodu w prawo, wysokość), kolory, tło góra / środek / dół
const P=[
 {g:18, az:-52,el:17,  k:'#ffa469',m:4.9, kaz:140,kel:25,kk:'#7f8fe6',km:2.2, nk:'#a07c96',nd:'#38242a',nm:.72, t:['#1d1a30','#6a3f52','#2a1a1f']},
 {g:24, az:-142,el:34,k:'#a9c4ff',m:5.5, kaz:62,kel:38,kk:'#8fb0f0',km:3.4, nk:'#33456e',nd:'#1a0b05',nm:.26, t:['#010102','#0c0706','#170803']},
 {g:30, az:-298,el:20, k:'#ffb7a0',m:3.3, kaz:-150,kel:30,kk:'#8fb4ff',km:1.3, nk:'#9fb0cf',nd:'#4b3b45',nm:.62, t:['#5d7096','#d9a79a','#6d5560']},
 {g:36, az:-346,el:66, k:'#fff1d0',m:4.9, kaz:-165,kel:40,kk:'#ffe6b0',km:2.2, nk:'#cfd9e6',nd:'#a98a5a',nm:.85, t:['#b9b7a6','#efe0b8','#b79a62']},
];
const ATR=['#f4ece0','#e6ecfa','#fff4ea','#33261a']; P.forEach((p,i)=>p.at=ATR[i]); P.push({...P[0],g:42,az:P[0].az-360}); /* azymut słońca maleje stale: pełne koło na dobę */  const C=h=>new THREE.Color(h); for(const p of P){for(const k of['k','kk','nk','nd','at'])p[k]=C(p[k]); p.t=p.t.map(C);}
const kier=(az,el,o,v)=>{az*=Math.PI/180;el*=Math.PI/180;return v.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)).multiplyScalar(o)};
const rozn=(a,b)=>((b-a+540)%360)-180, mix=THREE.MathUtils.lerp, gladko=x=>{x=Math.min(1,Math.max(0,x));return x*x*x*(x*(6*x-15)+10)};

// --- tło: pionowe przejście z poświatą za głową
const tlo=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{a:{value:C('#000')},b:{value:C('#000')},c:{value:C('#000')},pr:{value:1},cz:{value:0}},
 vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,1.,1.);}',
 fragmentShader:`varying vec2 u;uniform vec3 a,b,c;uniform float pr;float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 void main(){vec2 q=(u-vec2(.5,.56))*vec2(pr,1.);float d=length(q*vec2(.8,1.));vec3 k=mix(c,a,smoothstep(0.,1.,u.y));k=mix(k,b,exp(-d*d*5.));gl_FragColor=vec4(k,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(h(gl_FragCoord.xy)-.5)/200.;
 }`})); tlo.renderOrder=-1; tlo.frustumCulled=false; sc.add(tlo);

// --- rzeźba; kolor wierzchołków: R wnętrze szczelin świtu, G surowy przełom przy szwie, B zacienienie, A Północ; uv i uv1: maski z materialy.glsl.js
const N3={value:szumTekstura(THREE)}, swit={value:0}, czas={value:0}, NOC={value:0}, wej={v:0};
const material=nr=>{const mat=new THREE.MeshPhysicalMaterial({color:0xffffff,roughness:.62,metalness:0,clearcoat:1,clearcoatRoughness:.14}); mat.customProgramCacheKey=()=>'strefa'+nr;
mat.onBeforeCompile=s=>{s.uniforms.swit=swit; s.uniforms.czas=czas; s.uniforms.noc=NOC; s.uniforms.N3=N3;
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 color;attribute vec2 uv1;varying vec4 vS,vM;varying vec3 vP,vNo;').replace('#include <begin_vertex>','#include <begin_vertex>\nvS=color;vM=vec4(uv,uv1);vP=vec3(position.x,-position.z,position.y);vNo=vec3(normal.x,-normal.z,normal.y);');
 const f=(a,b)=>{if(!s.fragmentShader.includes(a))throw Error('brak '+a); s.fragmentShader=s.fragmentShader.replace(a,b)};
 f('#include <common>','#include <common>\nvarying vec4 vS,vM;varying vec3 vP,vNo;uniform float swit,czas,noc;uniform mat3 normalMatrix;\n#define STREFA '+nr+'\n'+POLA+MATERIALY+'\nMat M;float polnoc;vec2 nach;vec3 osT,osB;');
 f('#include <color_fragment>',`
#if STREFA!=6
if(strefa(vP,vS,vM)!=STREFA)discard;
#endif
polnoc=STREFA==1?1.:0.;{vec3 n0=normalize(vNo),Dv=transpose(normalMatrix)*(-normalize(vViewPosition));Dv=vec3(Dv.x,-Dv.z,Dv.y);float fw=length(fwidth(vP)),e=clamp(fw*.5,.00005,.0006),s0=ogien(vP);
  osT=normalize(cross(n0,abs(n0.z)<.9?vec3(0,0,1):vec3(1,0,0)));osB=cross(n0,osT);vec3 w=vec3(0.);
  for(int i=0;i<3;i++){Mat X=calosc(vP+(i==1?osT*e:i==2?osB*e:vec3(0.)),fw,s0,czas,vM,vS,Dv,i==0);if(i==0){M=X;w.x=X.h;}else if(i==1)w.y=X.h;else w.z=X.h;}
  nach=clamp((w.yz-w.x)/e,-1.6,1.6);diffuseColor.rgb=M.k;}`);
 f('#include <roughnessmap_fragment>','diffuseColor.rgb*=mix(1.,.42,noc*(1.-polnoc));float roughnessFactor=clamp(M.r,.08,1.);');
 f('#include <metalnessmap_fragment>','float metalnessFactor=clamp(M.met,0.,1.);');
 f('#include <normal_fragment_maps>','{vec3 n1=normalize(normalize(vNo)-osT*nach.x-osB*nach.y);normal=normalize(normalMatrix*vec3(n1.x,n1.z,-n1.y));}');
 f('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.clearcoat=clamp(M.cc,0.,1.);');
 f('#include <emissivemap_fragment>',`
#if STREFA==3
totalEmissiveRadiance+=vec3(1.,.60,.34)*vS.r*vS.r*swit;
#endif
{float q=clamp(M.zar*polnoc,0.,1.6);totalEmissiveRadiance+=vec3(1.,.13,.010)*q*q*3.2+vec3(1.,.52,.10)*q*q*q*q*3.;}`);
 f('#include <aomap_fragment>','float zac=STREFA==6?mix(.60,1.,vS.b):vS.b;reflectedLight.indirectDiffuse*=zac*zac;reflectedLight.indirectSpecular*=zac*zac;reflectedLight.directDiffuse*=mix(.35,1.,smoothstep(.05,.75,zac));reflectedLight.directSpecular*=zac;reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.9,.98,.52),clamp(M.sss.r*.55,0.,1.));{vec3 L=directionalLights[0].direction,V=normalize(vViewPosition);float nl=dot(normal,L),ow=max(0.,pow(clamp((nl+.45)/1.45,0.,1.),2.)-clamp(nl,0.,1.)),tyl=pow(clamp(dot(-V,L)*.5+.5,0.,1.),3.)*.30;reflectedLight.directDiffuse+=M.sss*diffuseColor.rgb*directionalLights[0].color*(ow+tyl)*.3183*mix(.3,1.,zac);}');
}; return mat;};
// podział siatki: trójkąt trafia do każdej strefy, która może w nim wygrać
const oddech=()=>new Promise(r=>setTimeout(r));
async function strefy(geo){const c=geo.attributes.color,a=geo.attributes.uv,b=geo.attributes.uv1,p=geo.attributes.position,I=geo.index.array,n=p.count,M=new Uint8Array(n);
 for(let i=0;i<n;i++){const P=c.getW(i),x=a.getX(i),y=a.getY(i),z=-p.getZ(i),h=p.getY(i); let m=0; if(P>.25)m|=1; if(P<.75){if(h<1.120)m|=16; if(h>1.1165||b.getX(i)>.4){if(x>.25)m|=2; if(y>.25)m|=8; if(x<.75&&y<.75)m|=4;}} M[i]=m;}
 const W=[]; for(let nr=0;nr<5;nr++){await oddech(); const bit=1<<nr; let ile=0; for(let i=0;i<I.length;i+=3)if((M[I[i]]|M[I[i+1]]|M[I[i+2]])&bit)ile+=3; const J=new Uint32Array(ile); let j=0; for(let i=0;i<I.length;i+=3)if((M[I[i]]|M[I[i+1]]|M[I[i+2]])&bit){J[j++]=I[i];J[j++]=I[i+1];J[j++]=I[i+2];}
  const g=new THREE.BufferGeometry(); for(const k of Object.keys(geo.attributes))g.setAttribute(k,geo.attributes[k]); g.setIndex(new THREE.BufferAttribute(J,1)); g.boundingSphere=geo.boundingSphere; const o=new THREE.Mesh(g,material(nr+1)); o.castShadow=o.receiveShadow=true; W.push(o);} return W;}
// otoczenie do odbić: kilka dużych, miękkich paneli
{const e=new THREE.Scene(), pan=(x,y,z,w,h,m)=>{const q=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({side:2,color:new THREE.Color(m,m,m)}));q.position.set(x,y,z);q.lookAt(0,0,0);e.add(q)}; e.background=new THREE.Color(.05,.05,.055); pan(-4,2,2,2,5,5); pan(4,3,-1,2,4,3); pan(0,5,0,5,5,2); pan(0,-3,4,6,1,.8); const g=new THREE.PMREMGenerator(r); sc.environment=g.fromScene(e,.03).texture;}
// ogień: światło z ust i od ogniska pod rzeźbą, tylko nocą
const zust=new THREE.PointLight(0xff6a1e,0,.6,2), ognisko=new THREE.SpotLight(0xff7a30,0,3,.62,.6,2); zust.position.set(.158,1.425-sr,0); obrot.add(zust); ognisko.position.set(.10,-.34,.46); ognisko.castShadow=true; ognisko.shadow.mapSize.set(1536,1536); ognisko.shadow.bias=-.0004; ognisko.shadow.normalBias=.0012; ognisko.shadow.radius=5; ognisko.shadow.camera.near=.1; sc.add(ognisko,ognisko.target); const pyl=iskry(THREE); sc.add(pyl.grupa);
const dr=new DRACOLoader(); dr.setDecoderPath('./vendor/'); let gotowe=false;
const siatka=async p=>{const g=await new GLTFLoader().setDRACOLoader(dr).loadAsync(p); let geo; g.scene.traverse(o=>{if(o.isMesh)geo=o.geometry}); geo.computeBoundingSphere(); return geo;};
Promise.all([siatka('doba.glb?v=myd93qix'),siatka('klosy.glb?v=myd93qix')]).then(async([geo,kg])=>{const bryla=new THREE.Group(), klosy=new THREE.Mesh(kg,material(6)); klosy.castShadow=klosy.receiveShadow=true; bryla.add(...await strefy(geo),klosy); bryla.position.y=-sr; const t0=performance.now(); await r.compileAsync(bryla,kam,sc); window.__komp=Math.round(performance.now()-t0); obrot.add(bryla); gotowe=true; document.documentElement.dataset.gotowe='1';});

// --- scroll: każda sekcja to ćwierć obrotu; przy twarzy jest postój, między twarzami płynny ruch
let cel=0, t=-1, mx=0,my=0,sx=0,sy=0,wiatr=0,daleko=1, stary=0;
const czytaj=()=>{if(KAFEL)return; const d=document.documentElement, m=d.scrollHeight-innerHeight; cel=m>0?Math.min(4,Math.max(0,scrollY/m*4)):0;};
const postoj=x=>{const i=Math.min(3,Math.floor(x)), f=x-i; return i+gladko((f-.17)/.66)};
function rozmiar(){const w=innerWidth,h=plotno.clientHeight,pr=w/h; r.setPixelRatio(Math.min(devicePixelRatio,2)); r.setSize(w,h,false); kam.aspect=pr; const wys=Math.max(.56,.50/pr); daleko=wys/2/Math.tan(kam.fov*Math.PI/360); kam.position.set(0,.02,daleko); if(pr<.8)kam.setViewOffset(w,h,0,h*(KAFEL?.035:.05),w,h); else kam.clearViewOffset(); kam.updateProjectionMatrix(); tlo.material.uniforms.pr.value=pr; czytaj();}
addEventListener('scroll',czytaj,{passive:true}); addEventListener('resize',rozmiar); addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1}},{passive:true});

if(KAFEL){plotno.addEventListener('pointermove',()=>{reka=true}); plotno.addEventListener('pointerleave',()=>{reka=false;mx=my=0});}

// --- oglądanie z bliska: prawy przycisk (na telefonie dwa stuknięcia) podjeżdża do punktu pod kursorem i obraca go do widza.
// Kółko lub dwa palce: bliżej i dalej. Przeciąganie: obrót i góra-dół. Jeszcze raz prawy, Esc albo mocne oddalenie: powrót.
const F={on:false,v:0,kat:0,y:0,h:.11,z:.1,kk:0,ky:0,kh:.11,kz:.1,zajety:false,ost:0}, HMIN=.042, HMAX=.30;
const pikRT=new THREE.WebGLRenderTarget(1,1,{type:THREE.FloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}), pikKam=new THREE.PerspectiveCamera(), pikMat=new THREE.ShaderMaterial({vertexShader:'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',fragmentShader:'varying vec3 w;void main(){gl_FragColor=vec4(w,1.);}'});
async function punkt(x,y){   // miejsce na rzeźbie pod pikselem, w układzie świata; null, gdy obok
  const w=innerWidth,h=plotno.clientHeight, o=kam.view&&kam.view.enabled?kam.view.offsetY:0; pikKam.copy(kam); pikKam.setViewOffset(w,h,x,y+o,1,1);
  const pv=pyl.grupa.visible, ck=r.getClearColor(new THREE.Color()).clone(), ca=r.getClearAlpha(); tlo.visible=pyl.grupa.visible=false; sc.overrideMaterial=pikMat; r.shadowMap.autoUpdate=false; r.setClearColor(0,0); r.setRenderTarget(pikRT); r.clear(); r.render(sc,pikKam); r.setRenderTarget(null); r.setClearColor(ck,ca); r.shadowMap.autoUpdate=true; sc.overrideMaterial=null; tlo.visible=true; pyl.grupa.visible=pv;
  const b=new Float32Array(4); await r.readRenderTargetPixelsAsync(pikRT,0,0,1,1,b); return b[3]>.5?{x:b[0],y:b[1],z:b[2]}:null;}
async function wejdz(x,y){if(!gotowe||F.zajety)return; F.zajety=true; const p=await punkt(x,y); F.zajety=false; if(!p)return; if(F.v<.02){F.kat=0;F.y=kam.position.y;F.z=Math.hypot(p.x,p.z);F.h=.2;}
  F.kk=-Math.atan2(p.x,p.z)+(F.on?F.kat:(spokojnie?0:sx*.10)); F.ky=p.y; F.kz=Math.hypot(p.x,p.z); F.kh=F.on?F.kh*.6:.11; F.on=true; plotno.style.touchAction='none'; document.body.classList.add('blisko');}
function wyjdz(){if(!F.on)return; F.on=false; F.kk=0; F.kat-=Math.round(F.kat/2/Math.PI)*2*Math.PI; plotno.style.touchAction=''; document.body.classList.remove('blisko');}
const pal=new Map(); let ruch=0, bylo=false, stuk=0, rozst=0;
addEventListener('contextmenu',e=>e.preventDefault()); addEventListener('keydown',e=>{if(e.key==='Escape')wyjdz()});
plotno.addEventListener('pointerdown',e=>{pal.set(e.pointerId,[e.clientX,e.clientY]); ruch=0; bylo=F.on; rozst=0; if(F.on)try{plotno.setPointerCapture(e.pointerId)}catch{} if(e.button===2&&!F.on)wejdz(e.clientX,e.clientY);});
plotno.addEventListener('pointermove',e=>{const p=pal.get(e.pointerId); if(!p)return; const dx=e.clientX-p[0],dy=e.clientY-p[1]; p[0]=e.clientX;p[1]=e.clientY; ruch+=Math.abs(dx)+Math.abs(dy); if(!F.on||ruch<5)return;
  if(pal.size>1){const q=[...pal.values()],d=Math.hypot(q[0][0]-q[1][0],q[0][1]-q[1][1]); if(rozst)F.kh=Math.min(HMAX,Math.max(HMIN,F.kh*rozst/d)); rozst=d; return;}
  const m=F.h/plotno.clientHeight; F.kk+=dx*m/Math.max(.06,F.z); F.ky=Math.min(.20,Math.max(-.34,F.ky+dy*m));});
const puszcz=e=>{if(!pal.delete(e.pointerId)||e.type!=='pointerup'||ruch>=6)return; if(e.button===2&&bylo)wyjdz(); if(e.pointerType==='touch'){const n=performance.now(); if(n-stuk<330){F.on?wyjdz():wejdz(e.clientX,e.clientY); stuk=0;}else stuk=n;}};
plotno.addEventListener('pointerup',puszcz); plotno.addEventListener('pointercancel',puszcz);
addEventListener('wheel',e=>{if(!F.on)return; e.preventDefault(); F.kh*=Math.exp(Math.max(-120,Math.min(120,e.deltaY*(e.deltaMode?30:1)))*.0028); if(F.kh>HMAX){F.kh=HMAX;wyjdz();} F.kh=Math.max(HMIN,F.kh);},{passive:false});

const v=new THREE.Vector3(), K=new THREE.Color();
function klatka(ms){requestAnimationFrame(klatka); const dt=Math.min(.05,(ms-stary)/1000||.016); stary=ms;
  if(KAFEL){if(t<0)t=2; if(gotowe){if(reka)t+=dt/2.6; else{const d=2+4*Math.round((t-2)/4)-t; t+=Math.sign(d)*Math.min(Math.abs(d),dt*1.7);} if(t>=4)t-=4;} cel=t; wej.v=1; window.__still=!reka&&Math.abs(t-2)<.02&&Math.abs(sx)<.012;}
  if(t<0)t=cel; if(!F.on)t+=(cel-t)*(spokojnie?1:1-Math.exp(-dt*7));   // z bliska rzeźba czeka w miejscu
  {const e=x=>spokojnie?1:1-Math.exp(-dt*x); F.v+=((F.on?1:0)-F.v)*e(F.on?3.2:3.8); if(F.v<.0005)F.v=0; F.kat+=(F.kk-F.kat)*e(F.on?5:3.8); F.y+=(F.ky-F.y)*e(6); F.h+=(F.kh-F.h)*e(5); F.z+=(F.kz-F.z)*e(5);
   if(F.on&&F.v>.9&&!F.zajety&&ms-F.ost>110){F.ost=ms; F.zajety=true; punkt(innerWidth/2,plotno.clientHeight/2).then(p=>{F.zajety=false; if(p&&F.on)F.kz=p.z;});}}
  const fv=F.v*F.v*(3-2*F.v);   // ostrość trzyma stałą odległość od powierzchni
  sx+=(mx-sx)*(1-Math.exp(-dt*4)); sy+=(my-sy)*(1-Math.exp(-dt*4));
  const u=postoj(t), i=Math.min(3,Math.floor(u)), f=u-i, a=P[i], b=P[i+1];
  obrot.rotation.y=-u*Math.PI/2+(spokojnie?0:sx*.10*(1-fv))+F.kat; obrot.rotation.x=spokojnie?0:sy*.025*(1-fv);
  slonce.position.copy(kier(mix(a.az,b.az,f)+sx*(16+34*fv),mix(a.el,b.el,f)-sy*(7+11*fv),3,v)); {const q=mix(.34,Math.min(.34,Math.max(.07,F.h*1.1)),fv), c=slonce.shadow.camera; slonce.target.position.set(0,F.y*fv,F.z*fv); slonce.position.add(slonce.target.position); if(Math.abs(c.right-q)>1e-4){c.left=c.bottom=-q; c.right=q; c.top=q*1.118; c.updateProjectionMatrix(); slonce.shadow.normalBias=.0015*Math.max(.25,q/.34); slonce.shadow.bias=-.0002*Math.max(.3,q/.34);}}   // z bliska cień słońca liczy się tylko wokół detalu, więc jest ostry
  slonce.color.lerpColors(a.k,b.k,f); slonce.intensity=mix(a.m,b.m,f);
  kontra.position.copy(kier(a.kaz+rozn(a.kaz,b.kaz)*f,mix(a.kel,b.kel,f),3,v)); kontra.color.lerpColors(a.kk,b.kk,f); kontra.intensity=mix(a.km,b.km,f);
  niebo.color.lerpColors(a.nk,b.nk,f); niebo.groundColor.lerpColors(a.nd,b.nd,f); niebo.intensity=mix(a.nm,b.nm,f)*1.4*(1+.7*Math.sin(Math.PI*f));
  const U=tlo.material.uniforms; U.a.value.lerpColors(a.t[0],b.t[0],f); U.b.value.lerpColors(a.t[1],b.t[1],f); U.c.value.lerpColors(a.t[2],b.t[2],f);
  const noc=gladko(1-Math.abs(u-1)*1.35), T=ms/1000, mig=.80+.13*Math.sin(T*7.3)+.09*Math.sin(T*12.7+1)+.06*Math.sin(T*23.1); czas.value=spokojnie?4:T;
  NOC.value=noc; zust.intensity=noc*.040*mig; ognisko.intensity=noc*.62*(.35+.65*mig); ognisko.position.x=.10+(spokojnie?0:.03*Math.sin(T*5.1)); if(gotowe)wej.v=Math.min(1,wej.v+dt/1.6); const we=spokojnie?1:gladko(wej.v); for(const l of[slonce,kontra,niebo,zust,ognisko])l.intensity*=we; sc.environmentIntensity=mix(.32,.30,noc)*we;   // rzeźba wyłania się z mroku, gdy materiały są gotowe
   wiatr+=((cel-t)*.9-wiatr)*(1-Math.exp(-dt*3)); {const wa=i=>gladko(1-Math.abs(u-i)*1.25); pyl.pory(wa(0)+wa(4),wa(2),wa(3),v.copy(slonce.position).sub(slonce.target.position));} pyl.klatka(spokojnie?4:T,noc,wiatr,r.getPixelRatio()*plotno.clientHeight);
  swit.value=2.8*Math.max(0,1-Math.abs(u-2)*1.25);
  H.forEach((h,n)=>{const o=Math.max(0,1-Math.abs(u-n)*3.2); h.style.opacity=o; h.style.transform=`translateY(${(n-u)*60}px)`; h.style.visibility=o?'visible':'hidden'});
  document.body.style.color='#'+K.lerpColors(a.at,b.at,f).getHexString();
  const min=Math.round(mix(a.g,b.g,f)*60/5)*5%1440; zegar.textContent=`${Math.floor(min/60)}:${String(min%60).padStart(2,'0')}`;
  const nr=Math.round(t), bl=gladko(1-Math.abs(t-nr)/.30); kam.position.z=daleko*(1-(kam.aspect<.8?.05:[.16,.27,.20,.13,.16][nr])*bl); kam.position.y=.02+[.022,.004,.022,.030,.022][nr]*bl*(kam.aspect<.8?.3:1);   // przy każdym postoju kamera podjeżdża do detalu
  if(F.v){kam.position.y=mix(kam.position.y,F.y,fv); kam.position.z=mix(kam.position.z,F.z+F.h/2/Math.tan(kam.fov*Math.PI/360),fv);}
  if(window.__kadr){const k=window.__kadr; kam.clearViewOffset(); kam.position.set(k.x||0,k.y,k.h/2/Math.tan(kam.fov*Math.PI/360)+(k.z||0)); kam.updateProjectionMatrix();}
  r.render(sc,kam); if(gotowe&&wej.v>=1)window.__ready=true; window.__doba={t,u,gotowe,r,sc,kam,F};
}
rozmiar(); requestAnimationFrame(klatka);
