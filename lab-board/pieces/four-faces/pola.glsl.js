// Pola węgla i drewna: TE SAME wzory co w src/pola.py (zmiana tu = zmiana tam). p w metrach, układ Blendera (Z w górę).
export default /* glsl */`
uniform highp sampler3D N3;   // gotowe wartości pcg, patrz szumTekstura
vec3 pcg(vec3 i){return texelFetch(N3,ivec3(i)&ivec3(63,63,255),0).xyz;}
vec3 szum3(vec3 q){vec3 i=floor(q),f=q-i;f=f*f*(3.-2.*f);return textureLod(N3,(i+f+.5)/vec3(64.,64.,256.),0.).xyz*2.-1.;}
vec3 fbm3(vec3 q){return (szum3(q)+.5*szum3(q*2.03+7.1)+.25*szum3(q*4.1+3.7))/1.75;}
vec2 komorki(vec3 p,float s,vec3 an,float ziarno,float war){vec3 q=p/(s*an)+ziarno;q+=war*szum3(q*.9+5.3)+.3*war*szum3(q*3.1);vec3 b=floor(q),c1=vec3(0),c2=vec3(0);float d1=9.,d2=9.,l=0.;
 for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){vec3 g=b+vec3(x,y,z),h=pcg(g),c=g+.5+(h-.5)*.78,e=c-q;float d=dot(e,e);if(d<d1){d2=d1;c2=c1;d1=d;c1=c;l=h.y;}else if(d<d2){d2=d;c2=c;}}
 return vec2((d2-d1)/(2.*max(length(c2-c1),1e-5))*s,l);}
float ogien(vec3 p){vec3 n1=fbm3(p/.030+2.),n2=fbm3(p/.007+9.);float u=p.y,z=p.z,n=n1.x*.020+n2.y*.0045;   // metry za czołem ognia
 return .060-length(vec2(u*.95-.008,(z-1.447)*.80))+.020*(1.-smoothstep(1.37,1.40,z))+.36*clamp(u-.018,0.,.05)+n;}
float spal(vec3 p){return smoothstep(-.006,.010,ogien(p));}
// --- drewno: słoje wokół rdzenia, włókna, pory, pęknięcia od suszenia
float sloj(vec3 p,out float id){vec3 w=szum3(p/vec3(.05,.05,.16)+4.)*.0045+szum3(p/vec3(.014,.014,.05)+1.)*.0008;float r=length(p.xy-vec2(.022,-.034)+w.xy)/.0031+w.z*120.;id=floor(r);return fract(r);}
float kropki0(vec3 p,float s){vec3 q=p/s,i=floor(q),h=pcg(i);return step(.55,h.z)*(1.-smoothstep(.16,.34,length(q-i-.5-(h-.5)*.3)));}
struct Mat{float h;vec3 k;float r;float zar;float pop;float met;float cc;vec3 sss;};
Mat materia(vec3 p,float fw,float s,float czas,bool pelny){Mat m;m.k=vec3(0.);m.r=.6;m.zar=0.;m.pop=0.;m.met=0.;m.cc=0.;m.sss=vec3(0.);float b=smoothstep(-.006,.010,s),id,f=sloj(p,id);
 float poz=smoothstep(.35,.90,f)*(1.-smoothstep(.90,1.,f))*clamp(.45+.65*szum3(vec3(id*.73,p.z*9.,p.y*14.)).x+.35*szum3(p/.019).y,0.,1.),g1=1.-smoothstep(.00012,.0006,fw),g2=1.-smoothstep(.0003,.0016,fw);
 vec3 wl=szum3(p/vec3(.00022,.00022,.0045)+3.)*g1, wg=szum3(p/vec3(.0007,.0007,.011)+6.)*g2;
 float por=smoothstep(.42,.75,szum3(p/vec3(.00042,.00042,.0036)+8.).x)*(1.-poz)*g1; vec3 ry=szum3(p/vec3(.0125,.0125,.115)+11.); float rysa=exp(-pow(ry.x/.013,2.))*smoothstep(.05,.45,ry.y)*(.25+.75*g2);
 float wlr=1.-2.*abs(wl.x),wgr=1.-2.*abs(wg.x),hd=.00018*poz+.00015*f*g2+.00013*wlr*g1+.00017*wgr*g2-.00024*por-.0012*rysa;   // ostre grzbiety włókien, próg na każdym słoju
 // węgiel: duża kostka (ta sama co w siatce), drobna kostka w środku, resztki słojów
 vec2 A=komorki(p,.0105,vec3(1.,1.,1.5),3.,.30), B=komorki(p,.0031,vec3(1.,1.,1.35),21.,.34); float w=.00085+.0004*A.y, sA=exp(-pow(A.x/w,2.)), sB=exp(-pow(B.x/.00019,2.))*(.35+.65*smoothstep(.3,.6,B.y))*g2;
 float hw=-.0009*sA-.00034*sB+.30*min(A.x,.0017)+.50*min(B.x,.00050)*g2+(B.y-.5)*.00034*g2+.00018*poz+.00014*wlr*g1+.00018*wgr*g2-.00016*kropki0(p,.0007)*g1+.00012*szum3(p/.0011).y*g2;
 m.h=mix(hd,hw,b); if(!pelny)return m;
 vec3 jas=mix(vec3(.315,.178,.080),vec3(.40,.245,.120),.5+.5*szum3(vec3(id,id*.37,2.)).x), cie=vec3(.135,.060,.024); vec3 kd=mix(jas,cie,poz*.85+.10*wg.y); kd*=1.-.55*por-.85*rysa+.12*wl.y; kd*=.84+.36*fbm3(p/.045).x+.10*wg.x; kd=mix(kd,vec3(.20,.18,.165),.38*smoothstep(-.1,.5,fbm3(p/vec3(.03,.03,.09)+17.).y));
 float osm=smoothstep(-.040,-.002,s+.008*wg.x); kd=mix(kd,kd*vec3(.34,.24,.19),smoothstep(0.,.6,osm)); kd=mix(kd,vec3(.012,.010,.009),smoothstep(.45,1.,osm));
 vec3 kw=vec3(.030,.031,.034)*(1.+.9*wg.y+.5*wl.y)+.010*poz; 
 float kraw=smoothstep(w*.9,w*1.5,A.x)*(1.-smoothstep(w*1.6,w*3.2,A.x)), pl=fbm3(p/.013+31.).x; m.pop=b*clamp(kraw*smoothstep(-.25,.35,pl)*.75+smoothstep(.18,.62,pl+.25*szum3(p/.0016).z*g2)*.85+.35*sB*smoothstep(-.1,.3,pl),0.,1.)*smoothstep(.004,.016,s);
 kw=mix(kw,vec3(.36,.345,.33)*(.75+.35*szum3(p/.0005).x*g1),m.pop*.80); m.k=mix(kd,kw,b);
 m.r=mix(mix(.50,.68,poz)-.10*osm+.45*rysa,mix(.27+.26*abs(wl.x)+.16*B.y,.95,m.pop),b);
 float ust=exp(-pow(length(p-vec3(.105,0.,1.447))/.050,2.)), fala=.5+.5*fbm3(p/.022+vec3(0.,0.,-czas*.10)).x+.18*szum3(p/.006+vec3(0.,czas*.35,-czas*.5)).y;
 float cz=exp(-pow((s-.0035)/.0028,2.)); m.zar=b*(sA*(.16+.70*ust+.55*(1.-smoothstep(0.,.026,s)))*smoothstep(.50,.92,fala+.20*ust)+.50*sB*smoothstep(.62,.95,fala)*(ust+.3))+cz*smoothstep(.56,.90,fala)*(.35+.65*smoothstep(-.1,.4,wg.z));
 {float gd=(.10+.75*smoothstep(.45,.85,.5+.5*fbm3(p/.016-vec3(0.,0.,czas*.12)).x))*(1.-smoothstep(.052,.092,p.x))*(1.-smoothstep(1.50,1.58,p.z))*(1.-smoothstep(.034,.048,abs(p.y))),pe=max(sA,.85*sB),po=smoothstep(.05,.30,szum3(p/.0024+4.).y+.35*szum3(p/.0008).x*g1);m.zar+=gd*(.34+1.0*pe)*(1.-.72*po*(1.-pe));m.k=mix(m.k,vec3(.30,.285,.27),.55*po*smoothstep(.15,.6,gd)*(1.-pe));}   // żar w gardle siedzi w szczelinach, na wierzchu popiół
 return m;}
`;
// tablica losowa 64x64x256: x i y od -32 do 31, z od 0 do 255, dalej się powtarza (tak samo w src/pola.py)
export function szumTekstura(T){const d=new Uint16Array(64*64*256*4),I=Math.imul,hf=T.DataUtils.toHalfFloat;let n=0;
 for(let c=0;c<256;c++)for(let b=0;b<64;b++)for(let a=0;a<64;a++){let x=I(a<32?a:a-64,1664525)+1013904223|0,y=I(b<32?b:b-64,1664525)+1013904223|0,z=I(c,1664525)+1013904223|0;
  x=x+I(y,z)|0;y=y+I(z,x)|0;z=z+I(x,y)|0;x^=x>>>16;y^=y>>>16;z^=z>>>16;x=x+I(y,z)|0;y=y+I(z,x)|0;z=z+I(x,y)|0;
  d[n++]=hf((x>>>0)/4294967296);d[n++]=hf((y>>>0)/4294967296);d[n++]=hf((z>>>0)/4294967296);d[n++]=15360;}
 const t=new T.Data3DTexture(d,64,64,256);t.format=T.RGBAFormat;t.type=T.HalfFloatType;t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.needsUpdate=true;return t;}
