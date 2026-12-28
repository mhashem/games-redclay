import {MeshoptSimplifier as S} from 'meshoptimizer/simplifier';import fs from 'fs';await S.ready;
const jobs={fern0:[1100],fern1:[1000],anthurium0:[1500],anthurium1:[1300],anthurium3:[1000],calathea0:[1100],calathea1:[800],rock0:[900,160],rock2:[700,140],rock3:[800,150],rock4:[900,160]};const out={};
const area=(p,I)=>{let a=0;for(let i=0;i<I.length;i+=3){const g=k=>[p[I[i+k]*3],p[I[i+k]*3+1],p[I[i+k]*3+2]],[A,B,C]=[g(0),g(1),g(2)],u=B.map((v,j)=>v-A[j]),v=C.map((q,j)=>q-A[j]);a+=Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2}return a};
for(const n in jobs){const rd=f=>{const b=fs.readFileSync(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},V=new Float32Array(rd(`raw/${n}.v`)),I=new Uint32Array(rd(`raw/${n}.i`)),N=V.length/8,P=new Float32Array(N*3),A=new Float32Array(N*5);
for(let i=0;i<N;i++){P.set(V.subarray(i*8,i*8+3),i*3);A.set(V.subarray(i*8+3,i*8+8),i*5)}
jobs[n].forEach((t,k)=>{let [R,e]=S.simplifyWithAttributes(I,P,3,A,5,[.15,.15,.15,.6,.6],null,Math.min(I.length,t*3),.6,n[0]=='r'?[]:['Prune']);if(R.length>t*3*1.4)[R,e]=S.simplify(I,P,3,t*3,1,n[0]=='r'?[]:['Prune']);
if(R.length>t*3*1.4&&S.simplifySloppy){[R,e]=S.simplifySloppy(I,P,3,t*3,1)}
const map=new Map(),vv=[],ii=[];for(const i of R){if(!map.has(i)){map.set(i,vv.length/8);for(let q=0;q<8;q++)vv.push(V[i*8+q])}ii.push(map.get(i))}
out[n+(k?'_low':'')]={v:vv,i:ii};console.log(n,k,R.length/3,vv.length/8,'err',e.toFixed(3),'area kept',(area(P,R)/area(P,I)).toFixed(2))})}
fs.writeFileSync('simp.json',JSON.stringify(out));
