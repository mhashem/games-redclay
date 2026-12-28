// orthographic z-buffer rasteriser: tris[n][3][pos3 nor3 uv2], textured, alpha tested
#include <math.h>
#include <stdlib.h>
#include <string.h>
void rast(const float*t,long n,const unsigned char*tex,int tw,int th,int W,int H,float*z,unsigned char*rgb,float*nrm,unsigned char*a,float tr,float tg,float tb){
 for(long i=0;i<n;i++){const float*A=t+i*24,*B=A+8,*C=A+16;
  float ar=(B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1]);if(fabsf(ar)<1e-9)continue;
  int x0=floorf(fminf(A[0],fminf(B[0],C[0]))),x1=ceilf(fmaxf(A[0],fmaxf(B[0],C[0]))),y0=floorf(fminf(A[1],fminf(B[1],C[1]))),y1=ceilf(fmaxf(A[1],fmaxf(B[1],C[1])));
  if(x0<0)x0=0;if(y0<0)y0=0;if(x1>=W)x1=W-1;if(y1>=H)y1=H-1;
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px=x+.5f,py=y+.5f;
   float u=((B[0]-px)*(C[1]-py)-(C[0]-px)*(B[1]-py))/ar,v=((C[0]-px)*(A[1]-py)-(A[0]-px)*(C[1]-py))/ar,w=1-u-v;if(u<0||v<0||w<0)continue;
   float d=u*A[2]+v*B[2]+w*C[2];long q=(long)y*W+x;if(d<=z[q])continue;
   float s=u*A[6]+v*B[6]+w*C[6],r=u*A[7]+v*B[7]+w*C[7];s-=floorf(s);r-=floorf(r);int tx=(int)(s*tw)%tw,ty=(int)(r*th)%th;const unsigned char*c=tex+4*((long)ty*tw+tx);if(c[3]<110)continue;
   float nx=u*A[3]+v*B[3]+w*C[3],ny=u*A[4]+v*B[4]+w*C[4],nz=u*A[5]+v*B[5]+w*C[5],l=sqrtf(nx*nx+ny*ny+nz*nz)+1e-9;if(nz<0){nx=-nx;ny=-ny;nz=-nz;}
   z[q]=d;rgb[q*3]=fminf(255,c[0]*tr);rgb[q*3+1]=fminf(255,c[1]*tg);rgb[q*3+2]=fminf(255,c[2]*tb);nrm[q*3]=nx/l;nrm[q*3+1]=ny/l;nrm[q*3+2]=nz/l;a[q]=255;}}
}
