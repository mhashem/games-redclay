from lib import *
from PIL import Image
import base64
O=os.environ.get('OUT',WEB)+'/';OI=O+'img/';os.makedirs(OI,exist_ok=True)
def sv(n,a,q=82): Image.fromarray(a.clip(0,255).astype('u1')).save(OI+n,'WEBP',quality=q,method=5);print(n,a.shape,os.path.getsize(OI+n)//1024,'KB')
c=np.load('cards.npz');sv('cards_c.webp',c['col'],80);sv('cards_n.webp',c['nm'],84)
rd=lambda p:cv2.cvtColor(cv2.imread(p),cv2.COLOR_BGR2RGB)
M=np.load('masks.npz');fa=np.load('fa.npy')
def q(d,name,mask,tint):
    dd=glob.glob(Z+d+'/1k/textures')[0];C=rd(glob.glob(dd+f'/{name}_diff*')[0]).astype('f4')*tint;n=rd(glob.glob(dd+f'/{name}_nor*')[0]).astype('f4')
    if mask is not None: C=bleed(C*(mask>127)[...,None],(mask/255).astype('f4'))
    return C,np.dstack([n[...,0],mask if mask is not None else np.full(n.shape[:2],255),n[...,1]])
B=[q('n1/fern_02','fern_02',fa[...,3],(1.45,1.45,1.15)),q('n1/anthurium_botany_01','anthurium_botany_01',cv2.dilate(M['anth'],np.ones((3,3))),(1.45,1.5,1.15)),q('n1/calathea_orbifolia_01','calathea_orbifolia_01',None,(1.15,1.2,.95)),q('n5/rock_moss_set_01','rock_moss_set_01',None,(1.0,.93,.84))]
X=np.zeros((2048,2048,3),'f4');Y=X.copy()
for i,(a,b) in enumerate(B): y,x=(i//2)*1024,(i%2)*1024;X[y:y+1024,x:x+1024]=a;Y[y:y+1024,x:x+1024]=b
sv('plants_c.webp',X,80);sv('plants_n.webp',Y,84)
def grd(n,path,name,size=1024,cq=78,nq=82,tint=(1,1,1),nrm=True):
    C=rd(glob.glob(f'{Z}{path}/1k/{name}_diff*')[0]).astype('f4')*tint
    sv(n+'_c.webp',cv2.resize(C,(size,size),interpolation=cv2.INTER_AREA),cq);print(n,'mean',C.mean((0,1)).round())
    if nrm: N=rd(f'{Z}{path}/1k/{name}_nor_gl_1k.jpg');H=rd(f'{Z}{path}/1k/{name}_disp_1k.jpg')[...,0].astype('f4');lo,hi=np.percentile(H,[1,99]);H=((H-lo)/(hi-lo)*255).clip(0,255);sv(n+'_n.webp',cv2.resize(np.dstack([N[...,0],H,N[...,1]]).astype('f4'),(size,size),interpolation=cv2.INTER_AREA),nq)
grd('clay','g-4/red_mud_stones','red_mud_stones');grd('grit','g-4/red_dirt_mud_01','red_dirt_mud_01',nrm=False);grd('mud','g/brown_mud_03','brown_mud_03')
grd('litter','g-2/forest_leaves_02','forest_leaves_02');grd('moss','g/brown_mud_leaves_01','brown_mud_leaves_01',nrm=False);grd('bark','wood/bark_brown_02','bark_brown_02')
# sky
h=cv2.imread(Z+'sky/kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_2k.hdr',-1)[...,::-1];L_=h.mean(2);i=np.unravel_index(cv2.GaussianBlur(L_,(0,0),3).argmax(),L_.shape);H_,W_=L_.shape
print('sun at u',i[1]/W_,'elev deg',90-180*i[0]/H_,'max',L_.max(),'median sky',np.median(L_[:H_//2]))
top=h[:int(H_*.56)];e=0.62/np.median(L_[H_//4:H_//2]);x=top*e;x=x*(1+x/9)/(1+x);x=(x.clip(0,1)**(1/2.2)*255);sv('sky.webp',cv2.resize(x,(2048,int(2048*top.shape[0]/W_)),interpolation=cv2.INTER_AREA),86)
# meshes -> compact base64 (position float16-ish as int16, normal int8, uv uint16)
S=json.load(open('simp.json'));Q={'fern':(0,0),'anthurium':(.5,0),'calathea':(0,.5),'rock':(.5,.5)};out={}
RN=33;maps=[]
for k,o in S.items():
    v=np.array(o['v'],'f4').reshape(-1,8);I=np.array(o['i'],'u2');base=[b for b in Q if k.startswith(b)][0];ox,oy=Q[base];P=v[:,:3];sc=float(np.abs(P).max())
    uv=v[:,6:8]%1.0*.5*.998+.0005+[ox,oy]
    out[k]=dict(s=sc,p=base64.b64encode((P/sc*32767).round().astype('<i2').tobytes()).decode(),n=base64.b64encode((v[:,3:6]*127).round().clip(-127,127).astype('i1').tobytes()).decode(),u=base64.b64encode((uv*65535).round().astype('<u2').tobytes()).decode(),i=base64.b64encode(I.astype('<u2').tobytes()).decode())
# rock height maps: top surface seen from above, squeezed into a unit square, height 0..1
rocks=['rock0','rock2','rock3','rock4'];ext=[]
for k in rocks:
    v=np.array(S[k]['v'],'f4').reshape(-1,8);T=v[np.array(S[k]['i']).reshape(-1,3)][:,:,:3];lo,hi=v[:,:3].min(0),v[:,:3].max(0);cut=lo[1]+(hi[1]-lo[1])*.42;R_=max(-lo[0],hi[0],-lo[2],hi[2]);n=RN;Hh=np.zeros((n,n),'f4')
    for t in T:
        a,b,c=[((q[[0,2]]/R_*.5+.5)*(n-1)) for q in t];ar=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(ar)<1e-7: continue
        for y in range(max(0,int(np.floor(min(a[1],b[1],c[1])))),min(n-1,int(np.ceil(max(a[1],b[1],c[1]))))+1):
            for x in range(max(0,int(np.floor(min(a[0],b[0],c[0])))),min(n-1,int(np.ceil(max(a[0],b[0],c[0]))))+1):
                u=((b[0]-x)*(c[1]-y)-(c[0]-x)*(b[1]-y))/ar;w=((c[0]-x)*(a[1]-y)-(a[0]-x)*(c[1]-y))/ar
                if u<-.01 or w<-.01 or u+w>1.01: continue
                Hh[y,x]=max(Hh[y,x],(u*t[0][1]+w*t[1][1]+(1-u-w)*t[2][1]-cut)/(hi[1]-cut))
    maps.append([round(float(z),2) for z in Hh.reshape(-1)]);ext.append([round(float(R_),4),round(float(cut),4),round(float(hi[1]-cut),4)]);print(k,'cover',(Hh>.02).mean().round(2),'mean h',Hh[Hh>.02].mean().round(2))
open(O+'rocks.js','w').write('// Height maps of the four scanned rocks, seen from above, so the tyres climb the same shape you see.\n(function(root){root.ROCKS='+json.dumps(dict(n=RN,ext=ext,maps=maps),separators=(',',':'))+';})(typeof module==="object"?module.exports:window);\n')
open(O+'shapes.js','w').write('// Simplified scans (Poly Haven, CC0): positions, normals, texture coordinates and triangles as base64.\nwindow.SHAPES='+json.dumps(out,separators=(',',':'))+';\n')
print(os.path.getsize(O+'shapes.js')//1024,'KB shapes')
