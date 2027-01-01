// Ogniki, żar i popiół nocą, a w pozostałych porach inny pył w powietrzu: wszystko liczy karta graficzna, tor każdej drobiny wynika z czasu i jej numeru
const WSP=/* glsl */`uniform float T,noc,wiatr,H;attribute vec4 a;attribute vec4 c;varying vec2 u;varying float k,z;
 vec3 tor(float f,float t){float w=a.y*6.2832,r=mix(.05,.42,a.z);vec3 p=vec3(cos(w)*r,mix(-.44,.52,f),sin(w)*r*.9+.06);float s=.35+f;
  p.x+=s*(.055*sin(t*.9+a.w*40.+f*7.)+.025*sin(t*2.3+a.x*60.+f*17.));p.z+=s*(.050*cos(t*.8+a.x*50.+f*6.)+.022*cos(t*2.1+a.w*70.+f*15.));p.x+=wiatr*f*(.3+a.z);return p;}`;
export function iskry(THREE){
 const grupa=new THREE.Group(), U={T:{value:0},noc:{value:0},wiatr:{value:0},H:{value:800}}, los=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
 const zbior=(n,vs,fs,opcje)=>{const g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3)); g.setIndex([0,1,2,0,2,3]); const A=new Float32Array(n*4),C=new Float32Array(n*4); for(let i=0;i<n*4;i++){A[i]=los();C[i]=los()} g.setAttribute('a',new THREE.InstancedBufferAttribute(A,4)); g.setAttribute('c',new THREE.InstancedBufferAttribute(C,4)); g.instanceCount=n;
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:U,vertexShader:WSP+vs,fragmentShader:fs,transparent:true,depthWrite:false,side:2,...opcje})); m.frustumCulled=false; grupa.add(m)};
 // iskra: smużka wzdłuż ruchu, stygnie od żółci przez pomarańcz do czerwieni
 zbior(360,`void main(){float zy=mix(2.6,6.5,a.x),f=fract(T/zy+a.w),d=.026;vec4 p=viewMatrix*vec4(tor(f,T),1.),q=viewMatrix*vec4(tor(f-d/zy,T-d),1.);vec2 v=p.xy-q.xy;float L=length(v);v=L>1e-6?v/L:vec2(0,1);float s=mix(.00045,.0024,pow(c.x,5.))*(1.-.5*f);
   u=position.xy;z=clamp(L*.5/(s*4.),0.,.72);float dl=s*4.+L*.5;p.xy+=v*position.y*dl+vec2(-v.y,v.x)*position.x*s*4.;
   float gas=mix(.35,1.,a.z*.5+c.y*.5);k=noc*smoothstep(0.,.05,f)*(1.-smoothstep(gas*.55,gas,f))*(.62+.38*sin(T*(9.+22.*c.z)+c.w*40.));z=z+floor((1.-f/gas)*63.);gl_Position=projectionMatrix*p;}`,
  `varying vec2 u;varying float k,z;void main(){float cie=clamp(floor(z)/63.,0.,1.),w=fract(z);float y=max(abs(u.y)-w,0.)/(1.-w),d=length(vec2(u.x,y));float r=exp(-d*d*15.)*1.9+exp(-d*d*3.5)*.26*(1.-d);if(d>1.)discard;r*=mix(.12,1.,smoothstep(-1.,.7,u.y));vec3 b=mix(vec3(1.,.13,.02),vec3(1.,.62,.22),cie*cie);gl_FragColor=vec4((b*r+vec3(1.,.85,.55)*exp(-d*d*34.)*(.35+cie)*1.3*smoothstep(-.6,.8,u.y))*k,1.);}`,{blending:THREE.AdditiveBlending});
 // pył i płatki popiołu: wolne, część blisko kamery rozmyta
 zbior(520,`void main(){float zy=mix(14.,34.,a.x),f=fract(T/zy+a.w);vec3 w=tor(f,T*.45);w.xz*=1.5;w.z+=step(.90,c.y)*.75;vec4 p=viewMatrix*vec4(w,1.);float bl=step(.90,c.y),s=mix(.0006,.0030,c.x*c.x*c.x)+bl*mix(.004,.011,c.z);float ob=T*(1.+3.*c.z)+c.w*30.;u=position.xy;vec2 o=position.xy*s*vec2(1.,mix(.45+.55*abs(sin(ob)),1.,bl));float kt=c.w*6.+T*.3;p.xy+=mat2(cos(kt),sin(kt),-sin(kt),cos(kt))*o;
   float og=exp(-pow(length(w-vec3(.05,-.30,.30))/.42,2.));z=og;k=noc*smoothstep(0.,.12,f)*(1.-smoothstep(.75,1.,f))*mix(.34*(.3+.7*abs(sin(ob))),.05,bl)*smoothstep(.10,.28,-p.z);gl_Position=projectionMatrix*p;}`,
  `varying vec2 u;varying float k,z;void main(){float d=length(u);if(d>1.)discard;gl_FragColor=vec4(mix(vec3(.30,.34,.44),vec3(1.,.55,.26),clamp(z*1.3,0.,1.)),k*(1.-smoothstep(.35,1.,d)));}`,{});
 // pył dnia: jedna chmura, trzy charaktery. Zmierzch: kurz w niskim, bocznym słońcu, prawie stoi. Świt: blade okruchy porcelany unoszą się i błyskają. Południe: złote plewy i pyłek lecą w bok z ciepłym powietrzem
 Object.assign(U,{por:{value:new THREE.Vector3()},sl:{value:new THREE.Vector3(0,1,0)}});
 zbior(620,`uniform vec3 por,sl;varying vec3 kol;varying vec2 kszt;void main(){float zm=por.x,sw=por.y,po=por.z,su=max(zm+sw+po,1e-3),bl=step(.93,c.y);
   float zy=mix(18.,40.,a.x)*(zm*1.5+sw+po*.55)/su,f=fract(T/zy+a.w),f0=f;vec3 p0=vec3(mix(-.72,.72,a.y),mix(-.46,.50,a.z),mix(-.45,.50,c.w));
   vec3 w=p0;w.y+=(-.16*zm+.30*sw+.10*po)/su*(f-.5)*2.;w.x+=(.05*zm+.04*sw+.46*po)/su*(f-.5)*2.+wiatr*.35*(.3+a.z);w+=vec3(sin(T*.31+a.w*40.),.7*sin(T*.23+a.x*50.),cos(T*.27+c.z*60.))*.022;w.y+=po/su*.03*sin(T*.9+a.y*30.);
   w.z+=bl*.75;vec4 p=viewMatrix*vec4(w,1.);float plewa=step(.72,c.z)*po/su*(1.-bl),s=mix(.00065,.0021,c.x*c.x*c.x)*(1.+.5*sw/su)+bl*mix(.004,.012,c.z)+plewa*.0016;float ob=T*(.5+1.6*c.z)+c.w*30.,bok=abs(sin(ob)),kt=c.w*6.+T*(.15+.5*plewa);
   u=position.xy;vec2 o=position.xy*s*mix(vec2(1.),vec2(1.9,.22+.5*bok),plewa);p.xy+=mat2(cos(kt),sin(kt),-sin(kt),cos(kt))*o;kszt=vec2(plewa,bl);
   float snop=exp(-pow(length(cross(w-vec3(0.,.06,.10),normalize(sl)))/.30,2.)),bly=pow(bok,14.)*1.8*sw/su*(1.-bl);   // drobiny świecą w snopie światła, poza nim gasną
   kol=(vec3(1.,.60,.34)*zm+vec3(1.,.90,.86)*sw+mix(vec3(1.,.83,.48),vec3(.50,.33,.11),step(.45,a.x))*po)/su*(1.+bly);
   k=min(su,1.)*smoothstep(0.,.14,f0)*(1.-smoothstep(.84,1.,f0))*mix((.16+.84*snop)*(.45+.55*bok)*(.62*zm+.60*sw+.85*po)/su+bly*.35,.060,bl)*smoothstep(.10,.28,-p.z);gl_Position=projectionMatrix*p;}`,
  `varying vec2 u;varying float k,z;varying vec3 kol;varying vec2 kszt;void main(){float d=length(u);if(d>1.)discard;gl_FragColor=vec4(kol,k*mix(exp(-d*d*3.2),1.-smoothstep(.55,1.,d),max(kszt.x,kszt.y*.8)));
 #include <colorspace_fragment>
 }`,{});
 return {grupa,pory(a,b,c,l){U.por.value.set(a,b,c);U.sl.value.copy(l);},klatka(t,noc,wiatr,H){U.T.value=t;U.noc.value=noc;U.wiatr.value=wiatr;U.H.value=H;[0,1].forEach(i=>grupa.children[i].visible=noc>.002);grupa.children[2].visible=noc<.998;}};
}
