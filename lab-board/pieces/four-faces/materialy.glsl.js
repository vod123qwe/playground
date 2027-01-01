// Materiały Zmierzchu, Świtu i Południa. m: x Zmierzch, y Południe, z wosk albo żywica, w złota żyła (w Północy ząb). Każda skaza ma powód: ręka, upadek, ogień, czas.
export default /* glsl */`
float lod(float s,float fw){return 1.-smoothstep(s*.35,s*1.3,fw);}
float kropki(vec3 p,float s,float ile,float z){vec3 q=p/s+z,i=floor(q),h=pcg(i),g=pcg(i+vec3(13.,5.,91.));float R=.07+.27*g.x*g.x*g.x;vec3 c=.5+(h-.5)*(1.-2.*R),d=q-i-c;return step(1.-ile,g.y)*(1.-smoothstep(R*.55,R,length(d)*(1.+.25*(g.z-.5))));}
float odprysk(vec3 p,float s,float prog,float z){vec2 c=komorki(p,s,vec3(1.),z,.38);return smoothstep(prog,prog+.015,c.y)*smoothstep(.0002,.0016,c.x);}
Mat mm(Mat a,Mat b,float t){Mat m;m.h=mix(a.h,b.h,t);m.k=mix(a.k,b.k,t);m.r=mix(a.r,b.r,t);m.zar=0.;m.pop=0.;m.met=mix(a.met,b.met,t);m.cc=mix(a.cc,b.cc,t);m.sss=mix(a.sss,b.sss,t);return m;}
float rysy(vec3 p,vec3 a,vec3 b,float w,float z){return exp(-pow(szum3(vec3(dot(p,a)/w,dot(p,b)/.030,dot(p,cross(a,b))/.030)+z).x/.022,2.))*smoothstep(.10,.50,szum3(vec3(dot(p,a)/(w*2.),dot(p,b)/.018,z)).y);}

// pojedyncze ziarna jak kopułki; id: los ziarna
float ziarna(vec3 p,float s,float ile,float z,out float id){vec3 q=mat3(.36,.48,-.80,-.80,.60,0.,.48,.64,.60)*p/s+z;q+=.62*szum3(q*.47+3.)+.25*szum3(q*1.3);vec3 i=floor(q),h=pcg(i),g=pcg(i+vec3(13.,5.,91.));float R=.13+.36*g.x*g.x+.05*g.z;   // obrót i wygięcie, żeby nie było widać kratki
 vec3 c=.5+(h-.5)*(1.-2.*R),d=q-i-c;id=g.z;return step(1.-ile,g.y)*sqrt(max(1.-dot(d,d)/(R*R),0.));}
Mat glina(vec3 p,float fw,float ao,bool pelny){Mat m;vec3 a=fbm3(p/.011+5.),s=szum3(p/.0026+a);float i1,i2,i3,l1=lod(.0026,fw),l2=lod(.0012,fw),l3=lod(.0005,fw),g1=ziarna(p+.0005*a,.0021,.42,3.,i1)*l1,g2=ziarna(p.yzx+.0004*s,.00092,.70,7.,i2)*l2,g3=ziarna(p.zxy,.00040,.85,2.,i3)*l3,po=kropki(p,.0031,.34,8.)*l1;
 m.h=.00052*g1+.00026*g2+.00010*g3-.00060*po-.00045*abs(s.x)+.0004*a.y;if(!pelny)return m;vec3 k=mix(vec3(.53,.375,.235),vec3(.40,.25,.145),.5+.8*a.x);k*=mix(1.,.55+.55*max(g2,.8*g3),l2);
 vec3 z1=i1>.72?vec3(.80,.75,.66):i1>.50?vec3(.13,.065,.040):i1>.25?vec3(.46,.20,.085):vec3(.62,.48,.33);k=mix(k,z1,smoothstep(.05,.45,g1)*.92);k=mix(k,i2>.80?vec3(.78,.72,.62):i2<.16?vec3(.14,.07,.045):k,smoothstep(.1,.5,g2)*.8);k*=1.-.75*po;k*=mix(.55,1.,smoothstep(.15,.7,ao));
 m.k=k;m.r=.94-.35*step(.72,i1)*g1;m.met=0.;m.cc=0.;m.sss=vec3(0.);m.zar=0.;m.pop=0.;return m;}

// Zmierzch pod woskiem: stary marmur, obłupany, z rysami dłuta, porami i brudem w zagłębieniach
Mat marmur(vec3 p,float fw,float ao,bool pelny){Mat m;vec3 a=fbm3(p/.05+4.),b=fbm3(p/.018+a*1.6+2.),s1=szum3(p/.00045)*lod(.0008,fw),s2=szum3(p/.0016+3.)*lod(.0026,fw);
 float O=odprysk(p,.024,.80,51.),pory=max(kropki(p,.0042,.30*smoothstep(-.1,.45,a.y),3.),kropki(p,.0019,.22*smoothstep(0.,.4,a.z),9.)*lod(.0016,fw)),kie=dot(p,vec3(.50,.45,.80))+.0016*b.z;
 float dl=pow(.5+.5*sin(kie/.00046+2.2*s2.z+3.*b.x),2.)*smoothstep(.16,.42,fbm3(p/.022+21.).x+.15*s2.x)*lod(.0030,fw)*(1.-O),ry=rysy(p,normalize(vec3(.6,.4,.69)),normalize(vec3(-.75,.1,.59)),.0042,5.)*lod(.0016,fw);
 float j1,j2,cu=max(ziarna(p,.0013,.8,5.,j1)*lod(.0016,fw),.6*ziarna(p.yzx,.0006,.8,9.,j2)*lod(.0008,fw));
 m.h=.00005*s1.x+.00007*(1.-2.*abs(s2.y))-.00045*pory-.00013*dl-.00024*ry+O*(.00045*s2.z+.00030*b.x+.00030*cu);if(!pelny)return m;
 float zy=exp(-pow(b.x/.05,2.)),zo=exp(-pow(b.y/.04,2.))*smoothstep(0.,.4,a.z);vec3 k=mix(vec3(.64,.60,.545),vec3(.47,.455,.44),.5+.6*a.x);k=mix(k,vec3(.19,.185,.20),zy*.55);k=mix(k,vec3(.43,.27,.12),zo*.45);k=mix(k,vec3(.78,.755,.72)*(.72+.34*cu+.12*s1.z),O);
 float brud=clamp(1.1*(1.-smoothstep(.25,.80,ao))+.55*smoothstep(.05,.55,szum3(p/vec3(.007,.007,.085)+9.).x)*(1.-O)+.35*dl*(.5+b.z),0.,1.);k=mix(k,vec3(.125,.092,.060),brud*.72);k*=1.-.65*pory-.45*ry;
 m.k=k;m.r=mix(mix(.42,.74,smoothstep(-.3,.4,a.z)),.86,max(O,brud))+.08*s2.y;m.zar=0.;m.pop=0.;m.met=0.;m.cc=0.;m.sss=vec3(.30,.23,.17)*(1.-brud);return m;}

// odcisk palca wgnieciony w miękki wosk
float palec(vec2 q,float kat,float z){float c=cos(kat),s=sin(kat);q=mat2(c,s,-s,c)*q;float e=1.-smoothstep(.55,1.,length(q/vec2(.0078,.0112)));vec3 n=szum3(vec3(q/.0040,z));q+=n.xy*.0007;float r=length(vec2(q.x*1.25,(q.y+.002)*.85+.35*abs(q.x)));return e*(.5+.5*sin(r/.000115))*smoothstep(-.75,-.1,n.z+.3*szum3(vec3(q/.0009,z)).x);}
Mat wosk(vec3 p,float fw,float ao,bool pelny){Mat m;vec3 a=fbm3(p/.028+14.),s1=szum3(p/.0006+2.)*lod(.0009,fw),s2=szum3(p/.0021+7.)*lod(.0032,fw);
 float gp=lod(.0015,fw),od=(palec(p.xz-vec2(-.036,1.503),.35,1.)+palec(p.xz-vec2(-.012,1.588),-.5,2.)+palec(p.xz-vec2(-.030,1.470),.9,3.)+palec(p.xz-vec2(-.052,1.545),-.2,4.))*gp;
 float wgl=exp(-dot(p.xz-vec2(-.036,1.503),p.xz-vec2(-.036,1.503))/.00005)+exp(-dot(p.xz-vec2(-.012,1.588),p.xz-vec2(-.012,1.588))/.00005);
 float war=p.z+.0035*a.x+.0012*s2.y,wr=abs(fract(war/.0062)-.5),warst=smoothstep(.10,.0,wr)*smoothstep(-.2,.4,a.y)*lod(.003,fw),bab=kropki(p,.0052,.16*smoothstep(-.1,.4,a.z)+.03,5.),pek=exp(-pow(fbm3(p/.026+33.).x/.0045,2.))*smoothstep(.22,.42,a.z)*lod(.0016,fw);
 m.h=.00022*a.y+.00007*s2.x+.00002*s1.x-.00011*od-.00045*wgl+.00007*warst-.00040*bab-.00030*pek;if(!pelny)return m;
 vec3 k=mix(vec3(.80,.55,.22),vec3(.62,.33,.090),.5+.7*a.x);float nal=smoothstep(.16,.52,a.y+.18*s2.x);k=mix(k,vec3(.84,.74,.55),nal*.45);k=mix(k,vec3(.30,.17,.07),.75*pek+.35*(1.-smoothstep(.3,.75,ao))+.30*bab+.22*od);
 float py=kropki(p,.0030,.14*smoothstep(-.2,.35,a.y)+.02,19.)*lod(.0026,fw);k=mix(k,vec3(.07,.05,.035),py*.85);k*=1.-.30*smoothstep(.25,.6,szum3(p/vec3(.012,.012,.05)+3.).x);
 m.k=k;m.r=mix(.27,.55,nal)+.12*od+.06*s1.y+.2*py;m.zar=0.;m.pop=0.;m.met=0.;m.cc=.45*(1.-nal);m.sss=vec3(1.9,.86,.34);return m;}

// Świt: szkliwiona porcelana, siateczka spękań z herbacianym osadem, odpryski do surowej gliny, kropki żelaza, starty kobalt; pęknięcia sklejone złotem na czerwonej lace
Mat porcelana(vec3 p,float fw,float ao,float zl,float wn,float pw,bool pelny){Mat m;vec3 a=fbm3(p/.040+8.),s1=szum3(p/.0005+5.)*lod(.0008,fw),s2=szum3(p/.0019+1.)*lod(.003,fw);
 vec2 oc=komorki(p,.019,vec3(1.),81.,.38);float kr=oc.x+.00030*szum3(p/.0011).x+.00012*s1.y,od=smoothstep(.905,.910,oc.y),wp=max(wn*1.6,pw)+.10*s2.x+.05*s1.x,Od=od*smoothstep(0.,.00010,kr),Ow=smoothstep(.13,.17,wp),O=max(Od,Ow),sk=max(Od*(1.-smoothstep(.00050,.00062,kr+.0001*s2.z)),Ow*(1.-smoothstep(.36,.42,wp))),lip=max(od*exp(-pow(kr/.00016,2.)),exp(-pow((wp-.13)/.035,2.)));   // sk: biały przełom skorupy, lip: brzeg szkliwa
 Mat G;if(O>.002)G=glina(p,fw,ao,pelny);vec2 C=komorki(p,.0070,vec3(1.,1.,1.15),71.,.34),B=komorki(p,.0027,vec3(1.),76.,.30);float w=max(.00007,fw*.40),c1=exp(-pow(C.x/w,2.))*min(1.,.00012/w+.25),c2=exp(-pow(B.x/w,2.))*min(1.,.00010/w)*smoothstep(0.,.35,a.y);
 float gl=smoothstep(.38,.60,zl),la=smoothstep(.19,.31,zl+.05*s2.x)*(1.-gl);
 m.h=.00022*a.x+.00004*s2.y-(.00008*c1+.00005*c2)*(1.-O)+.00007*lip-O*.00040-O*(1.-sk)*.00030+O*sk*.00010*s1.x+(O>.002?O*(1.-sk)*G.h:0.)+gl*(.00030*s2.z+.00014*s1.y);if(!pelny)return m;
 vec3 k=mix(vec3(.765,.765,.735),vec3(.66,.70,.70),.5+.6*a.x);k=mix(k,vec3(.52,.63,.66),.55*(1.-smoothstep(.45,.85,ao)));
 // malowany kobalt: dwie obręcze i gałązka na szyi, wytarte
 float kt=atan(p.x,p.y),zz=p.z+.0007*s2.x+.0011*a.z,ko=0.;ko=max(ko,smoothstep(.0021,.0014,abs(zz-1.3520)));ko=max(ko,smoothstep(.0008,.0004,abs(zz-1.3468)));ko=max(ko,smoothstep(.0021,.0014,abs(zz-1.2840)));
 {float u=kt*.100/.0200,i=floor(u),st=mod(i,2.)*2.-1.;vec2 q=vec2((fract(u)-.5)*.0200,zz-1.3180-.0050*sin(u*1.5708));ko=max(ko,smoothstep(.0011,.0005,abs(q.y)));vec2 l=q-vec2(0.,st*.0090);float cs=.80,sn=.60*st;l=mat2(cs,-sn,sn,cs)*l;float li=length(l/vec2(.0046,.0098));ko=max(ko,smoothstep(1.,.86,li)*(.45+.55*smoothstep(.10,.30,abs(l.x)/.0046)));}
 ko*=smoothstep(-.62,-.15,a.y+.3*s2.y)*(.62+.38*s2.z+.25*a.z);k=mix(k,vec3(.022,.060,.245),clamp(ko,0.,1.)*.92);
 float os=.35+.65*smoothstep(-.1,.45,fbm3(p/.03+27.).x);k=mix(k,vec3(.27,.15,.065),clamp(c1*os+c2*.5*os,0.,.9));float pl=smoothstep(.05,.5,fbm3(p/.055+41.).x);k=mix(k,k*vec3(.90,.78,.58),pl*.60);
 float ze=max(kropki(p,.0062,.20*smoothstep(-.2,.4,a.z)+.03,12.),.8*kropki(p,.0027,.10*smoothstep(0.,.45,a.x)+.01,44.)*lod(.0022,fw));k=mix(k,vec3(.10,.045,.02),ze*.9);k=mix(k,vec3(.22,.115,.055),lip*(1.-O)*.75);if(O>.002)k=mix(k,mix(G.k,vec3(.84,.80,.72)*(.86+.16*s1.z),sk),O);
 float sm=smoothstep(.05,.45,szum3(p/vec3(.009,.009,.018)+6.).z);m.met=0.;m.r=mix(.20+.14*sm,O>.002?mix(G.r,.62,sk):.9,O);m.cc=(1.-O)*(1.-.55*sm)*(1.-.5*ze);m.sss=vec3(.15,.115,.09)*(1.-O);
 k=mix(k,vec3(.20,.022,.012),la*.9);m.r=mix(m.r,.34,la);vec3 zk=mix(vec3(.98,.68,.27),vec3(.70,.40,.12),.5+.6*s2.x);float dz=smoothstep(.42,.60,szum3(p/.0021+50.).y);k=mix(k,mix(zk,vec3(.20,.022,.012),dz),gl);m.met=gl*(1.-dz);m.r=mix(m.r,.26+.20*abs(s2.z)+.10*s1.x,gl);m.cc*=1.-gl;m.k=k;m.zar=0.;m.pop=0.;return m;}

// Południe: kute złoto płatkowe na czerwonej glince; starte tam, gdzie dotykała ręka, z rysami, zakładkami płatków i patyną
Mat zloto(vec3 p,float fw,float ao,bool pelny){Mat m;vec3 a=fbm3(p/.045+3.),s1=szum3(p/.0004+5.)*lod(.0007,fw),s2=szum3(p/.0017+8.)*lod(.0028,fw);vec2 K=komorki(p,.0078,vec3(1.),61.,.35),k2=komorki(p,.0021,vec3(1.),91.,.35);
 float gk=lod(.0034,fw),kt=atan(p.y,-p.x)*.11,sz=min(abs(fract(p.z/.047+.06*a.x+.5*floor(kt/.052+.05*a.y))-.5)*.047,abs(fract(kt/.052+.05*a.y)-.5)*.052),zak=exp(-pow(sz/.00022,2.));
 float ry=max(rysy(p,normalize(vec3(.2,.7,.68)),normalize(vec3(.1,-.70,.70)),.0068,3.),rysy(p,normalize(vec3(.1,-.5,.86)),normalize(vec3(.2,.84,.5)),.0052,9.))*lod(.0014,fw);
 float dr=fbm3(p/.0150+17.).x+.20*s2.x+.07*s1.y+.20*exp(-pow(sz/.0016,2.))+.13*(1.-smoothstep(0.,.0012,K.x))-.10*a.z,T=smoothstep(.392,.408,dr),zgi=(exp(-pow(szum3(p/.0056+1.5*a).x/.045,2.))+.7*exp(-pow(szum3(p/.0021+a.zxy).y/.07,2.))*gk)*smoothstep(-.35,.25,a.y+.4*s2.z),m3=kropki(p,.0034,.12*smoothstep(-.1,.4,a.x)+.01,2.)*lod(.003,fw);
 m.h=-.085*min(K.x,.0021)*(.4+K.y)-.10*min(k2.x,.00055)*k2.y*gk+.00009*zgi+.00008*zak-.00015*ry-.00017*T+.00006*exp(-pow((dr-.375)/.018,2.))+.00005*s1.x*(1.+T)+.00006*s2.y*(.3+T)-.00014*m3;if(!pelny)return m;
 vec3 k=mix(vec3(1.,.735,.335),vec3(.90,.57,.215),.5+.7*a.y);k*=.90+.20*K.y;vec3 gln=mix(vec3(.25,.060,.030),vec3(.14,.040,.022),.5+s2.z);float pat=clamp(.72*(1.-smoothstep(.20,.72,ao))+.55*smoothstep(.12,.55,fbm3(p/vec3(.014,.014,.045)+51.).x)+.16*(1.-smoothstep(0.,.0009,K.x)),0.,1.);
 k=mix(k,vec3(.145,.085,.035),pat*.78);k=mix(k,vec3(.13,.19,.13),.45*smoothstep(.55,.95,pat)*smoothstep(0.,.3,a.x));k=mix(k,gln,T);k=mix(k,vec3(.05,.03,.02),m3*.8);
 m.k=k;m.met=(1.-T)*(1.-.62*pat)*(1.-m3);m.r=mix(mix(.20,.40,smoothstep(-.3,.4,a.z))+.10*s2.x+.16*ry+.34*pat+.06*s1.y,.78,T);m.cc=0.;m.sss=vec3(0.);m.zar=0.;m.pop=0.;return m;}
Mat bursztyn(vec3 p,float fw,vec3 D,float ao,bool pelny){Mat m;vec3 a=fbm3(p/.012+6.),s2=szum3(p/.0014+4.)*lod(.0024,fw);float sk=smoothstep(.22,.50,a.x+.3*s2.x);m.h=.00016*a.y+.00003*s2.y+sk*(.00012*s2.z);if(!pelny)return m;
 float ba=0.,pa=0.,mg=0.;for(int i=1;i<4;i++){vec3 q=p+D*(.0011*float(i));float o=1.-.22*float(i);ba+=o*smoothstep(.56,.72,szum3(q/.0010+2.).x);pa+=o*smoothstep(.60,.74,szum3(q/vec3(.0009,.0009,.0032)+31.).y);mg+=.33*fbm3(q/.0055+9.).z;}
 vec3 k=mix(vec3(.60,.19,.012),vec3(.20,.030,.003),clamp(.45+1.2*mg,0.,1.));k=mix(k,vec3(.95,.55,.14),clamp(ba,0.,1.)*.35);k=mix(k,vec3(.035,.016,.008),clamp(pa,0.,1.)*.9);k=mix(k,vec3(.52,.33,.15),sk*.60);
 m.k=k;m.r=mix(.16,.68,sk);m.cc=1.-.85*sk;m.met=0.;m.sss=vec3(1.3,.55,.12);m.zar=0.;m.pop=0.;return m;}
// kłos: t wzdłuż łuski albo ości, rodz 0 ziarno, .5 źdźbło, 1 ość i liść. Plewa papierowa, u nasady ciemniejsza, końce spłowiałe od słońca, miejscami szara pleśń
Mat klos(vec3 p,float fw,float ao,float t,float rodz,bool pelny){Mat m;vec3 s=szum3(p/.00034+4.)*lod(.0006,fw),s2=szum3(p/.0013+8.)*lod(.0022,fw),a=fbm3(p/.014+2.);float oc=smoothstep(.75,.95,rodz),py=kropki(p,.0016,.22*smoothstep(0.,.4,a.z)+.03,3.)*lod(.0016,fw);
 m.h=.00003*s.x+.00004*(1.-2.*abs(s2.x))-.00005*py;if(!pelny)return m;vec3 k=mix(vec3(.66,.41,.135),vec3(.95,.74,.37),smoothstep(.05,.80,t+.25*s2.y));k=mix(k,vec3(.90,.67,.31)*(.85+.3*t),oc);k*=.86+.34*a.x+.12*s.y;
 k=mix(k,vec3(.40,.37,.15),.35*smoothstep(.1,.5,a.y)*(1.-t));k=mix(k,vec3(.30,.27,.22),.45*smoothstep(.28,.55,a.z+.2*s2.z));k=mix(k,vec3(.10,.060,.030),py*.8);k*=mix(vec3(.50,.40,.30),vec3(1.),smoothstep(.02,.55,ao));
 m.k=k;m.r=.52+.14*s2.z+.10*s.z;m.met=0.;m.cc=0.;m.sss=vec3(.85,.52,.17)*(.6+.7*oc);m.zar=0.;m.pop=0.;return m;}
Mat oko(vec3 p,vec3 c,float fw,bool pelny){Mat m;vec3 d=normalize(p-c),s=szum3(p/.0007)*lod(.0012,fw);float r=length(d.yz-vec2(0.,.045))*.0125,kt=atan(d.z-.045,d.y);float wk=exp(-pow(fbm3(p/.0055+c*90.).x/.022,2.))*lod(.0012,fw);m.h=-.00006*wk*step(.0052,r);if(!pelny)return m;
 vec3 b=mix(vec3(.70,.64,.52),vec3(.50,.31,.17),smoothstep(.0055,.0115,r)*.8);b=mix(b,vec3(.20,.10,.05),wk*.75);float pr=.5+.5*szum3(vec3(kt*9.,r/.0016,c.y*100.)).x;vec3 t=mix(vec3(.95,.47,.06),vec3(.32,.075,.010),smoothstep(.0020,.0052,r)*.75+.35*pr);t=mix(vec3(.008),t,smoothstep(.0019,.0023,r));t*=1.-.8*smoothstep(.0044,.0054,r);
 m.k=mix(t,b,smoothstep(.0052,.0057,r));m.r=.22;m.met=0.;m.cc=1.;m.sss=vec3(.5,.25,.12);m.zar=0.;m.pop=0.;return m;}
Mat kamien(vec3 p,float fw,float ao,bool pelny){Mat m;vec3 a=fbm3(p/.030+1.),s1=szum3(p/.0006+3.)*lod(.001,fw),s2=szum3(p/.0024+5.)*lod(.0036,fw);float por=smoothstep(.45,.66,s2.x),O=odprysk(p,.021,.84,12.);m.h=.00010*s1.x+.00022*s2.y-.00060*por+.0009*a.x+O*.0004*s2.z;if(!pelny)return m;
 vec3 k=mix(vec3(.060,.058,.060),vec3(.105,.098,.092),.5+.7*a.y);k=mix(k,vec3(.17,.16,.15),O*.7);k=mix(k,vec3(.30,.27,.23),.38*smoothstep(.0,.5,a.z)*smoothstep(1.116,1.1178,p.z));k*=1.-.7*por;m.k=k;m.r=.72+.15*s1.y;m.met=0.;m.cc=0.;m.sss=vec3(0.);m.zar=0.;m.pop=0.;return m;}

const vec3 OKO1=vec3(-.11681342,-.03285695,1.54008646),OKO2=vec3(-.11661835,.03298413,1.54007589);
// ząb: kość nadpalona od dziąsła, podłużne pęknięcia
Mat zab(vec3 p,float fw,bool pelny){Mat m;vec3 s=szum3(p/vec3(.0006,.0006,.005)+3.)*lod(.0011,fw),a=fbm3(p/.006+2.);float pk=exp(-pow(s.x/.10,2.))*smoothstep(-.1,.3,a.x);m.h=-.00018*pk+.00005*s.y;if(!pelny)return m;float sp=smoothstep(.0,.030,abs(abs(p.z-1.447)-.004)+.012*a.y);m.k=mix(vec3(.66,.52,.33),vec3(.035,.024,.018),smoothstep(.35,.95,sp));m.k*=1.-.7*pk;m.k*=.85+.3*a.z;m.r=.36+.3*sp;m.met=0.;m.cc=.4*(1.-sp);m.sss=vec3(.4,.25,.12);m.zar=0.;m.pop=0.;return m;}
// Rzeźba jest podzielona na strefy, każda ma własny program (STREFA): 1 Północ, 2 Zmierzch, 3 Świt, 4 Południe, 5 kamień podstawy. Piksel rysuje tylko strefa, która w nim wygrywa.
int strefa(vec3 p,vec4 vs,vec4 m){vec3 n=szum3(p/.0016)*.17+szum3(p/.0005+9.)*.06;if(vs.a+n.x>.5)return 1;if(p.z+.0006*n.y<1.1177&&m.z<.5)return 5;if(m.x+n.y>.5)return 2;if(m.y+n.z>.5)return 4;return 3;}
Mat calosc(vec3 p,float fw,float s,float czas,vec4 m,vec4 vs,vec3 D,bool pelny){Mat A;float ao=vs.b,wx=smoothstep(.35,.65,m.z);
#if STREFA==6
 return klos(p,fw,ao,vs.r,vs.g,pelny);
#elif STREFA==1
 A=materia(p,fw,s,czas,pelny);float zb=smoothstep(.35,.65,m.w);if(zb>.002){float z=A.zar;A=mm(A,zab(p,fw,pelny),zb);A.zar=z*(1.-zb);}return A;
#else
#if STREFA==2
 if(wx<.998){A=marmur(p,fw,ao,pelny);if(wx>.002)A=mm(A,wosk(p,fw,ao,pelny),wx);}else A=wosk(p,fw,ao,pelny);
#elif STREFA==3
 A=porcelana(p,fw,ao,m.w,vs.r,vs.g,pelny);
#elif STREFA==4
 {float o1=length(p-OKO1),o2=length(p-OKO2);if(min(o1,o2)<.01305&&wx<.5)A=oko(p,o1<o2?OKO1:OKO2,fw,pelny);else if(wx<.998){A=zloto(p,fw,ao,pelny);if(wx>.002)A=mm(A,bursztyn(p,fw,D,ao,pelny),wx);}else A=bursztyn(p,fw,D,ao,pelny);}
#else
 A=kamien(p,fw,ao,pelny);
#endif
 if(pelny){ // dym od Północy: sadza osiada na sąsiadach smugami do góry
  vec3 s3=fbm3(p/vec3(.011,.011,.060)+71.);float sa=smoothstep(.002,.078,p.x+.034*s3.x+.012*fbm3(p/vec3(.0035,.0035,.012)+5.).y+.10*max(0.,p.z-1.50))*(.80+.35*s3.y)*(.90+.20*szum3(p/.0007).x*lod(.0012,fw))*step(1.118,p.z);sa=clamp(sa,0.,.92);
  A.k=mix(A.k,vec3(.020,.018,.017),sa);A.r=mix(A.r,.82,sa);A.cc*=1.-sa;A.met*=1.-.8*sa;A.sss*=1.-sa;}
 return A;
#endif
}
`;
