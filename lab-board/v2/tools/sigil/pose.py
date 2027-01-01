import bpy,sys,json,math,random
from mathutils import Vector,Matrix
from bpy_extras.object_utils import world_to_camera_view as w2c
a=sys.argv[sys.argv.index('--')+1:]; OUT=a[0]; W,H,SPP=int(a[1]),int(a[2]),int(a[3])
sc=bpy.context.scene; rig=bpy.data.objects['Arm_R']; arm=bpy.data.objects['ArmMesh_R']
FN={1:'thumb',2:'index',3:'middle',4:'ring',5:'pinky'}; JN=('mcp','pip','dip')
def N(k,i): return f'{FN[k]}_{("cmc","mcp","ip")[i-1] if k==1 else JN[i-1]}_R'
rig.hide_viewport=False; P=rig.pose.bones; up=bpy.context.view_layer.update
for o in bpy.data.objects:
    if o not in (rig,arm): o.hide_render=True
for b in P: b.rotation_mode='QUATERNION'; b.matrix_basis=Matrix()
up()
def rest(n): return rig.data.bones[n]
# turn about an axis given in armature space at rest, so angles mean the same on every finger
def turn(n,rs):
    L=rest(n).matrix_local.to_3x3(); q=Matrix.Identity(3)
    for ax,d in rs: q=Matrix.Rotation(math.radians(d),3,ax)@q
    P[n].rotation_quaternion=(L.inverted()@q@L).to_quaternion()
X=Vector((1,0,0)); Z=Vector((0,0,1)); Y=Vector((0,1,0))
def finger(k,c,sp=0):
    for i in range(3): turn(N(k,i+1),[(X,c[i])]+([(Z,sp)] if i==0 else []))
SGN=float(a[4]) if len(a)>4 else 1
finger(3,[SGN*8,SGN*12,SGN*8],0); finger(4,[SGN*6,SGN*14,SGN*9],-7); finger(5,[SGN*4,SGN*14,SGN*10],-15)
# thumb and index meet: a small search over their joints
def tip(k,o): b=P[f'{FN[k]}_tip_R']; d=(b.tail-b.head).normalized(); return b.head+d*.004, d
t1=rest(N(1,3)); 
def setv(v):
    finger(2,[SGN*v[0],SGN*v[1],SGN*v[2]],v[3])
    turn(N(1,1),[(X,v[4]),(Y,v[5]),(Z,v[6])]); ax=(rest(N(1,2)).tail_local-rest(N(1,2)).head_local).cross(Z).normalized(); 
    turn(N(1,2),[(ax,v[7])]); turn(N(1,3),[(ax,v[8])]); up()
def cost(v):
    setv(v); p,d=tip(2,0); q,e=tip(1,0); dist=(p-q).length
    return abs(dist-.014)*900+ max(0,d.dot(e)-.35)*6 + sum((x-y)**2 for x,y in zip(v,V0))/5200 
V0=[48,42,22,0,0,0,0,10,10]; lim=[(20,70),(20,75),(8,42),(-6,6),(-38,38),(-38,38),(-38,38),(-35,35),(-45,45)]
random.seed(4); best=V0[:]; bc=cost(best); step=14
arm.hide_viewport=True
for i in range(2600):
    v=[min(l[1],max(l[0],x+random.gauss(0,step)*(random.random()<.45))) for x,l in zip(best,lim)]; c=cost(v)
    if c<bc: best,bc=v,c
    if i%500==499: step*=.55
setv(best); arm.hide_viewport=False; up(); print('BEST',round(bc,3),[round(x) for x in best],'tips mm',round((tip(2,0)[0]-tip(1,0)[0]).length*1000,1))
for m in arm.modifiers:
    if m.type=='SUBSURF': m.render_levels=3
if not any(m.type=='SUBSURF' for m in arm.modifiers): s=arm.modifiers.new('s','SUBSURF'); s.levels=1; s.render_levels=3
for p in arm.data.polygons: p.use_smooth=True
# camera from the palm side, fingers up
M=rig.matrix_world; c=M@Vector((.108,.315,-.01)); cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co
yaw=math.radians(float(a[5]) if len(a)>5 else 0); d=Vector((math.sin(yaw),float(a[6]) if len(a)>6 else .12,-math.cos(yaw))).normalized(); co.location=c+d*1.1; z=d; x=Vector((0,1,0)).cross(z).normalized(); y=z.cross(x); co.matrix_world=Matrix.Translation(co.location)@Matrix((x,y,z)).transposed().to_4x4()
cam.lens=110; cam.sensor_width=36
def light(name,rel,size,power,col=(1,1,1)):
    l=bpy.data.lights.new(name,'AREA'); l.size=size; l.energy=power; l.color=col; o=bpy.data.objects.new(name,l); sc.collection.objects.link(o); o.location=c+x*rel[0]+y*rel[1]+z*rel[2]; o.rotation_euler=(o.location-c).to_track_quat('Z','Y').to_euler()
light('key',(-.55,.6,.55),.35,9); light('fill',(.8,-.1,.6),.9,2.2); light('rim',(.45,.5,-.5),.3,6)
w=sc.world or bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND'); bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=.35
sc.render.engine='CYCLES'; sc.cycles.samples=SPP; sc.cycles.use_denoising=True; sc.render.film_transparent=True
pr=bpy.context.preferences.addons['cycles'].preferences
try:
    pr.compute_device_type='OPTIX'; pr.get_devices(); [setattr(v,'use',True) for v in pr.devices]; sc.cycles.device='GPU'
except Exception as e: print('CPU',e)
sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'
sc.render.resolution_x=W; sc.render.resolution_y=H; sc.render.resolution_percentage=100; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=OUT+'.png'
up(); L=[]
def pt(v): q=w2c(sc,co,M@v); L.append([q.x*W,(1-q.y)*H])
pt(P['wrist_R'].head); pt(P[N(1,1)].head); pt(P[N(1,2)].head); pt(P[N(1,3)].head); pt(P['thumb_tip_R'].head)
for k in (2,3,4,5):
    for i in (1,2,3): pt(P[N(k,i)].head)
    pt(P[f'{FN[k]}_tip_R'].head)
json.dump(L,open(OUT+'.json','w')); bpy.ops.render.render(write_still=True); print('SAVED')
