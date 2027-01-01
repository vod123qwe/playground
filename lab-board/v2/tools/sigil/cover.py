"""Sigil tile (1.01.2027): the hand alone, pinching, with its 21 tracked points. Transparent, 1100 x 880 (tile 470 x 376)"""
import json,sys,math; from PIL import Image,ImageDraw,ImageFilter,ImageOps; import numpy as np
S=sys.argv[1]; OUT=sys.argv[2]; Q=2; W,H=1100*Q,880*Q; k=.83*Q*880/1060; ROT=math.radians(7); AC=(255,77,28)
im=Image.open(f'{S}/final.png').convert('RGBA'); L=json.load(open(f'{S}/final.json')); n=max(L,key=lambda p:-p[1])
cx,cy=L[9][0]+30,L[9][1]+30; X,Y=W*.5,H*.50           # the middle knuckle stands in the middle
c,s=math.cos(ROT),math.sin(ROT)
def T(p): x,y=(p[0]-cx)*k,(p[1]-cy)*k; return (X+x*c-y*s,Y+x*s+y*c)
inv=(c/k,s/k,cx-(X*c+Y*s)/k,-s/k,c/k,cy-(-X*s+Y*c)/k)
h=im.transform((W,H),Image.BICUBIC,inv) if False else im.resize((im.width,im.height)).transform((W,H),Image.Transform.AFFINE,inv,Image.Resampling.BICUBIC)
a=np.asarray(h).astype(float)/255; g=(a[...,:3]*[.9,.1,0]).sum(-1); A=a[...,3]
v=g[A>.9]; lo,hi=np.percentile(v,1),np.percentile(v,99.3); g=np.clip((g-lo)/(hi-lo),0,1)**.9*.60+.37     # black and white, as the camera in the piece, kept light
yy=np.linspace(0,1,H)[:,None]; A=A*np.clip((.99-yy)/.27,0,1)**1.4     # the arm runs out before the caption
rgb=np.stack([g*1.0,g*.99,g*.972],-1); out=Image.fromarray((np.dstack([np.clip(rgb,0,1),A])*255).round().astype('uint8'),'RGBA')
d=Image.new('RGBA',(W,H),(0,0,0,0)); D=ImageDraw.Draw(d); P=[T(p) for p in L]
pin=((P[4][0]+P[8][0])/2,(P[4][1]+P[8][1])/2)
B=[(0,1),(1,2),(2,3),(3,4),(0,5),(5,6),(6,7),(7,8),(5,9),(9,10),(10,11),(11,12),(9,13),(13,14),(14,15),(15,16),(13,17),(17,18),(18,19),(19,20),(0,17)]
ink=(27,28,32,255)
for i,j in B: D.line([P[i],P[j]],fill=ink,width=round(3*Q))
def dot(p,r,f): D.ellipse((p[0]-r*Q,p[1]-r*Q,p[0]+r*Q,p[1]+r*Q),fill=f)
for i,p in enumerate(P):
    if i in (4,8): continue
    dot(p,9.5,ink); dot(p,6.2,(255,255,255,255))
halo=Image.new('RGBA',(W,H),AC+(0,)); hd=ImageDraw.Draw(halo); r=34*Q; hd.ellipse((pin[0]-r,pin[1]-r,pin[0]+r,pin[1]+r),fill=AC+(46,))
d=Image.alpha_composite(halo,d); D=ImageDraw.Draw(d); dot(pin,15,AC+(255,))
out=Image.alpha_composite(out,d).resize((W//Q,H//Q),Image.LANCZOS); out.save(OUT,quality=92,method=6)
bg=Image.new('RGBA',out.size,(242,241,237,255)); bg.alpha_composite(out); bg.convert('RGB').save(S+'/prev.png')
