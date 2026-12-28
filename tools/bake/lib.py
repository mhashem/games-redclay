import json,numpy as np,cv2,ctypes,glob,os
HERE=os.path.dirname(os.path.abspath(__file__))
WEB=os.path.join(HERE,'..','..','web','')
Z=os.environ.get('SCANS',os.path.join(HERE,'scans',''))
Z=os.path.join(Z,'')
L=ctypes.CDLL(os.path.join(HERE,'rast.so'))
CT={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}
def load(path):
    g=json.load(open(path));d=os.path.dirname(path);buf=[open(d+'/'+b['uri'],'rb').read() for b in g['buffers']]
    def acc(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']];t=CT[a['componentType']]
        return np.frombuffer(buf[v['buffer']],t,a['count']*n,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
    out={}
    for m in g['meshes']:
        pr=[]
        for p in m['primitives']:
            A=p['attributes'];pr.append(dict(P=acc(A['POSITION']).astype('f4'),N=acc(A['NORMAL']).astype('f4'),U=acc(A['TEXCOORD_0']).astype('f4'),I=acc(p['indices']).reshape(-1,3).astype('u4'),mat=g['materials'][p['material']]['name']))
        out[m['name']]=pr
    return out,d
def tex(d,name,key=None,kind='diff'):
    f=glob.glob(f'{d}/textures/*{name}*{kind}*.jpg')[0];im=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB)
    a=np.full(im.shape[:2]+(1,),255,'u1')
    if key: a=((cv2.GaussianBlur(im.max(2),(3,3),0)>key)*255).astype('u1')[...,None]
    return np.concatenate([im,a],2).copy()
def tris(p,mask=None):
    I=p['I'] if mask is None else p['I'][mask]
    return np.concatenate([p['P'][I],p['N'][I],p['U'][I]],2).astype('f4')
def rot(t,R):
    t=t.copy();t[...,:3]=t[...,:3]@R.T;t[...,3:6]=t[...,3:6]@R.T;return t
def Ry(a):c,s=np.cos(a),np.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]],'f4')
def Rx(a):c,s=np.cos(a),np.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]],'f4')
def render(parts,box,S=2048):
    # parts: [(tris, texRGBA, tint)], box=(x0,x1,y0,y1) in view units; y up
    z=np.full(S*S,-1e9,'f4');rgb=np.zeros(S*S*3,'u1');nr=np.zeros(S*S*3,'f4');a=np.zeros(S*S,'u1');x0,x1,y0,y1=box
    for t,tx,ti in parts:
        t=t.copy();t[...,0]=(t[...,0]-x0)/(x1-x0)*S;t[...,1]=(y1-t[...,1])/(y1-y0)*S;t=np.ascontiguousarray(t,'f4');tx=np.ascontiguousarray(tx)
        P=lambda q,c:q.ctypes.data_as(ctypes.POINTER(c));f=ctypes.c_float
        L.rast(P(t,f),ctypes.c_long(len(t)),P(tx,ctypes.c_ubyte),tx.shape[1],tx.shape[0],S,S,P(z,f),P(rgb,ctypes.c_ubyte),P(nr,f),P(a,ctypes.c_ubyte),f(ti[0]),f(ti[1]),f(ti[2]))
    return rgb.reshape(S,S,3),nr.reshape(S,S,3),a.reshape(S,S)
def shrink(rgb,nr,a,out):
    w=(a>0).astype('f4');S=a.shape[0];k=S//out
    A=cv2.resize(w,(out,out),interpolation=cv2.INTER_AREA);C=cv2.resize(rgb.astype('f4')*w[...,None],(out,out),interpolation=cv2.INTER_AREA)/np.maximum(A,1e-3)[...,None];Nn=cv2.resize(nr*w[...,None],(out,out),interpolation=cv2.INTER_AREA)/np.maximum(A,1e-3)[...,None]
    return bleed(C,A),bleed(Nn,A),A
def bleed(C,A):
    # spread colours into clear pixels so shrunken copies keep clean edges
    out=C*(A>.02)[...,None];w=(A>.02).astype('f4');acc=out.copy();cov=w.copy()
    for s in [3,9,27,81]:
        b=cv2.blur(out,(s,s));bw=cv2.blur(w,(s,s));m=(cov<.5)&(bw>1e-3);acc[m]=(b/np.maximum(bw,1e-4)[...,None])[m];cov[m]=1
    m=cov<.5;acc[m]=(out.sum((0,1))/max(w.sum(),1));return acc
