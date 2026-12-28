from lib import *
import sys
tiles={}
def put(n,parts,box,S=2048,out=512): tiles[n]=shrink(*render(parts,box,S),out)
def bb(ts,pad=.02,sq=True,base=None):
    P=np.concatenate([t[...,:2].reshape(-1,2) for t in ts]);lo,hi=P.min(0),P.max(0);c=(lo+hi)/2;s=(hi-lo).max()/2*(1+pad)
    return (c[0]-s,c[0]+s,c[1]-s,c[1]+s) if base is None else (c[0]-s,c[0]+s,lo[1],lo[1]+2*s)
KS=3
def crown(path,leafkey,mats,rad,tint,names,seed=0,yaw=(0,1.9)):
    m,d=load(Z+path);pr=list(m.values())[0];lf=[p for p in pr if 'leaves' in p['mat']][0];cen=lf['P'][lf['I']].mean(1)
    rng=np.random.default_rng(seed);cand=cen[rng.integers(0,len(cen),60)];sub=cen[rng.integers(0,len(cen),40000)]
    cnt=np.array([(np.linalg.norm(sub-c,axis=1)<rad).sum() for c in cand]);order=np.argsort(-cnt)
    lt=tex(d,mats[0],leafkey);bt=tex(d,mats[1])
    for k,n in enumerate(names):
        c=cand[order[k*KS]];ts=[]
        for p in pr:
            q=p['P'][p['I']].mean(1);mask=(np.linalg.norm((q-c)*[1,1.12,1],axis=1)<rad*(1 if p is lf else .8))
            if not mask.any(): continue
            t=tris(p,mask);t[...,:3]-=c.astype('f4');ts.append((rot(t,Rx(.35)@Ry(yaw[k%2])),lt if p is lf else bt,tint if p is lf else (.8,.8,.8)))
        put(n,ts,(-rad*1.02,rad*1.02,-rad*1.02,rad*1.02))
        print(n,cnt[order[k*KS]],sum(len(t[0]) for t in ts),'cover',tiles[n][2].mean().round(2))
crown('n3/jacaranda_tree/1k/jacaranda_tree_1k.gltf',24,('leaves','branches'),1.5,(.78,.92,.62),['jac1','jac2'])
crown('n2/island_tree_02/1k/island_tree_02_1k.gltf',24,('leaves','branches'),.36,(.62,.86,.6),['isl1','isl2'],1)
crown('n5/tree_small_02/1k/tree_small_02_1k.gltf',24,('leaves','branch'),.36,(.72,.9,.55),['sml1','sml2'],2)
m,d=load(Z+'n3/pachira_aquatica_01/1k/pachira_aquatica_01_1k.gltf');lt=tex(d,'leaves');bt=tex(d,'bark')
LN={'d':'Cylinder.051','c':'Cylinder.092'};BN={'d':'Circle','c':'Circle.001'}
for n,k,R in [('pac1','d',Rx(.2)),('pac2','c',Rx(.9))]:
    l=rot(tris(m[LN[k]][0]),R);b=rot(tris(m[BN[k]][0]),R)
    bx=bb([l]);put(n,[(l,lt,(1.15,1.15,.95)),(b,bt,(.9,.9,.9))],bx)
def one(n,path,names,R,tint=(1,1,1),base=1):
    m,d=load(Z+path);tx=tex(d,'')
    ts=[rot(tris(m[k][0]),R) for k in names];put(n,[(t,tx,tint) for t in ts],bb(ts,base=base))
import json as J
for f in ['n1/anthurium_botany_01','n1/fern_02','n5/shrub_02','n5/searsia_lucida','n2/grass_medium_01','n5/rock_moss_set_01']: print(f,list(load(Z+f+'/1k/'+f.split('/')[1]+'_1k.gltf')[0].keys()))
def fernkey(t):
    c=t[...,:3].astype('f4');bg=np.array([78,99,46],'f4')
    q=c[200:560,600:700].reshape(-1,3);h,e=np.histogramdd(c[::3,::3].reshape(-1,3),bins=[range(60,100,2),range(80,115,2),range(30,65,2)]);k=np.unravel_index(h.argmax(),h.shape);bg=np.array([60+2*k[0]+1,80+2*k[1]+1,30+2*k[2]+1],'f4');print('bg',bg)
    d=np.linalg.norm(c-bg,axis=2);red=c[...,0]>c[...,1]*1.0;yel=np.linalg.norm(c-np.array([105,112,44],'f4'),axis=2)<13;a=((d>7.5)&~red&~yel).astype('f4');a=cv2.GaussianBlur(a,(3,3),0.8)
    n,l,st,_=cv2.connectedComponentsWithStats((a>.5).astype('u1'));keep=np.isin(l,np.where(st[:,4]>60)[0][1:]);a=((a>.45)&keep).astype('u1')*255
    t=t.copy();t[...,3]=a;return t
A='n1/anthurium_botany_01/1k/anthurium_botany_01_1k.gltf';ma,_=load(Z+A);ka=list(ma)
one('anth',A,[ka[0]],Rx(.15),(1.35,1.4,1.1))
F='n1/fern_02/1k/fern_02_1k.gltf';mf,_=load(Z+F);kf=list(mf)
_,df=load(Z+F);tf=fernkey(tex(df,''));ftint=(1.5,1.5,1.2)
for n,R,ba in [('fern',Rx(.25),1),('fernt',Rx(1.45),None)]:
    ts=[rot(tris(mf[kf[0]][0]),R)];put(n,[(ts[0],tf,ftint)],bb(ts,base=ba))
S='n1/calathea_orbifolia_01/1k/calathea_orbifolia_01_1k.gltf';ms,_=load(Z+S);ks=list(ms);one('shrub',S,[ks[0]],Rx(.25),(1.1,1.15,.9))
# straight from the photo sheets: palm frond (a fern frond, widened) and single leaves
def sheet(n,tx,mask,crop,rotk=0,flip=False,tint=(1,1,1)):
    x0,y0,x1,y1=crop;c=tx[y0:y1,x0:x1,:3].astype('f4')*np.array(tint,'f4');a=mask[y0:y1,x0:x1].astype('f4')/255
    if rotk: c=np.rot90(c,rotk).copy();a=np.rot90(a,rotk).copy()
    c=cv2.resize(c,(512,512),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(512,512),interpolation=cv2.INTER_AREA)
    a[:4]=0;a[:,:4]=0;a[:,-4:]=0
    g=cv2.GaussianBlur(c.mean(2),(0,0),1.5);nx=-cv2.Sobel(g,5,1,0)/60;ny=cv2.Sobel(g,5,0,1)/60;N=np.dstack([nx,ny,np.ones_like(nx)]);N/=np.linalg.norm(N,axis=2)[...,None]
    tiles[n]=(bleed(c,a),bleed(N.astype('f4'),a),a)
def uvmask(prims,S=1024):
    M=np.zeros((S,S),'u1')
    for p in prims:
        u=(p['U'][p['I']]*S*16).round().astype('i4')
        for t in u: cv2.fillConvexPoly(M,t,255,cv2.LINE_8,4)
    return M
Mf=np.minimum(uvmask([p for v in mf.values() for p in v]),tf[...,3])
_,da=load(Z+A);ta=tex(da,'');Ma=uvmask([p for v in ma.values() for p in v]);cv2.imwrite('ma.png',Ma)
Mp=uvmask([p for k,v in m.items() for p in v if 'leaves' in p['mat']]);cv2.imwrite('mp.png',Mp)
sheet('palm',tf,Mf,(330,150,462,640),tint=(1.35,1.4,1.0));sheet('banana',ta,Ma,(112,782,735,985),1,tint=(1.4,1.45,1.05))
dg=Z+'n2/grass_medium_01/1k';tg=tex(dg,'',58);sheet('grass',tg,tg[...,3],(195,765,490,918),tint=(.9,1.0,.7))
np.savez_compressed('masks.npz',fern=Mf,anth=Ma,pac=Mp)
order=['jac1','jac2','isl1','isl2','sml1','sml2','pac1','pac2','anth','fern','fernt','shrub','palm','banana','grass','jac1']
col=np.zeros((2048,2048,3),'f4');nm=np.zeros((2048,2048,3),'f4')
for i,n in enumerate(order):
    C,Nn,Al=tiles[n];y,x=(i//4)*512,(i%4)*512;col[y:y+512,x:x+512]=C
    nm[y:y+512,x:x+512,0]=Nn[...,0]*127+128;nm[y:y+512,x:x+512,1]=Al*255;nm[y:y+512,x:x+512,2]=Nn[...,1]*127+128
np.savez_compressed('cards.npz',col=col.clip(0,255).astype('u1'),nm=nm.clip(0,255).astype('u1'))
np.save('fa.npy',tf)
v=col.copy();v=v*(nm[...,1:2]/255)+np.array([90,90,120])*(1-nm[...,1:2]/255);cv2.imwrite('preview.png',cv2.resize(v[...,::-1],(1400,1400),interpolation=cv2.INTER_AREA))
