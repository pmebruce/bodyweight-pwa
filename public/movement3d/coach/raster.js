export function read(buffer){
 const size=new DataView(buffer).getUint32(12,true),data=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,size)))
 const [p,n,c,ix]=data.bufferViews.map((view,i)=>{let T=[Float32Array,Float32Array,Uint8Array,Uint32Array][i];return new T(buffer,28+size+view.byteOffset,view.byteLength/T.BYTES_PER_ELEMENT)})
 const rgb=new Float32Array(p.length)
 for(let i=0;i<p.length;i++)rgb[i]=255*Math.pow(c[(i/3|0)*4+i%3]/255,1/2.2)
 return {p,n,c,ix,rgb,v:new Float32Array(p.length)}
}
export function render({p,n,ix,v,rgb},w,h,yaw,pitch,zoom,cy,red=true){
const pix=new Uint8ClampedArray(w*h*4),depth=new Float32Array(w*h).fill(Infinity)
let s=Math.sin(yaw),c=Math.cos(yaw),b=Math.sin(pitch),d=Math.cos(pitch)
for(let i=0;i<p.length;i+=3){
 let x=p[i],y=p[i+1]-cy,z=p[i+2],f=s*x+c*z
 v[i]=w/2+(c*x-s*z)*zoom;v[i+1]=h/2-(d*y-b*f)*zoom;v[i+2]=-d*f-b*y
}
 for(let t=0;t<ix.length;t+=3){
 let i=ix[t]*3,j=ix[t+1]*3,k=ix[t+2]*3,y=v[i+1],Y=v[j+1],l=v[k+1]
 // Most projected triangles never cross a pixel row. Reject these before reading X.
 let top=Math.max(0,Math.ceil(Math.min(y,Y,l))),bottom=Math.min(h-1,Math.floor(Math.max(y,Y,l)))
 if(bottom<top)continue
 let x=v[i],X=v[j],u=v[k]
 let left=Math.max(0,Math.ceil(Math.min(x,X,u))),right=Math.min(w-1,Math.floor(Math.max(x,X,u)))
 if(right<left)continue
 let dx=X-x,dy=Y-y,du=u-x,dv=l-y,det=dx*dv-dy*du
 if(Math.abs(det)<1e-7)continue
 for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
 let B=((col-x)*dv-(row-y)*du)/det,C=(dx*(row-y)-dy*(col-x))/det,A=1-B-C
 if(A<0||B<0||C<0)continue
 let z=v[i+2]*A+v[j+2]*B+v[k+2]*C,o=row*w+col
 if(z>=depth[o])continue
 depth[o]=z
 let nx=A*n[i]+B*n[j]+C*n[k],ny=A*n[i+1]+B*n[j+1]+C*n[k+1],nz=A*n[i+2]+B*n[j+2]+C*n[k+2]
 let inv=1/Math.max(.01,Math.sqrt(nx*nx+ny*ny+nz*nz))
 let vx=(c*nx-s*nz)*inv,vy=(d*ny-b*(s*nx+c*nz))*inv,vz=(b*ny+d*(s*nx+c*nz))*inv
 let light=.72+.34*Math.max(0,-.47*vx+.42*vy+.78*vz)+.12*Math.max(0,.66*vx+.5*vy)
 o*=4;for(let l=0;l<3;l++)pix[o+l]=(A*rgb[i+l]+B*rgb[j+l]+C*rgb[k+l])*light
 if(!red&&pix[o]-pix[o+1]>15)pix[o+1]=pix[o+2]=pix[o]
 pix[o+3]=255
 }
}
return pix
}
