from lib import *
import struct
def out(name,p,center=False):
    P,Nn,U,I=p['P'],p['N'],p['U'],p['I'];P=P.copy()
    # weld identical vertices
    k=np.round(np.concatenate([P*2e4,U*4096],1)).astype('i8');_,ix,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.reshape(-1);P,Nn,U,I=P[ix],Nn[ix],U[ix],inv[I].astype('u4')
    if center: P-=[*((P[:,[0]].max(0)+P[:,[0]].min(0))/2),0,*((P[:,[2]].max(0)+P[:,[2]].min(0))/2)]
    np.concatenate([P,Nn,U],1).astype('f4').tofile(f'raw/{name}.v');I.astype('u4').tofile(f'raw/{name}.i');print(name,len(P),len(I),P.min(0).round(2),P.max(0).round(2))
os.makedirs('raw',exist_ok=True)
for f,ks in {'n1/fern_02':[0,1],'n1/anthurium_botany_01':[0,1,3],'n1/calathea_orbifolia_01':[0,1],'n5/rock_moss_set_01':[0,2,3,4]}.items():
    m,d=load(glob.glob(Z+f+'/1k/*.gltf')[0]);k=list(m)
    for i in ks: out(f.split('/')[1].split('_')[0]+str(i),m[k[i]][0],'rock' in f)
