import * as T from '../assets/three.module.js'
import {GLTFLoader} from '../assets/GLTFLoader.js'
export async function rig(buffer){
 const {scene,animations}=await new GLTFLoader().parseAsync(buffer,'')
 let body
 scene.traverse(o=>{if(o.isSkinnedMesh)body=o})
 const mixer=new T.AnimationMixer(scene)
 const act=animations.map(c=>mixer.clipAction(c))
 let key=-1
 function pose(index,t){
  if(key!==index){mixer.stopAllAction();act[index].play();key=index}
  mixer.setTime(t);scene.updateMatrixWorld(true);body.skeleton.update()
 }
 const {position,normal,skinWeight,skinIndex,color}=body.geometry.attributes
 const data={p:position.array.slice(),n:normal.array.slice(),v:new Float32Array(position.count*3),ix:body.geometry.index.array,rgb:new Float32Array(position.count*3)}
 for(let i=0;i<position.count;i++)for(let j=0;j<3;j++)data.rgb[3*i+j]=255*(color.array[4*i+j]/255)**(1/2.2)
 function cpu(){
 const m=body.skeleton.boneMatrices,p=position.array,n=normal.array,w=skinWeight.array,id=skinIndex.array
 for(let i=0,l=0;i<p.length;i+=3,l+=4){
 const a=id[l]*16,b=id[l+1]*16,f=w[l+1]/255,g=1-f
 for(let j=0;j<3;j++){
 const u=a+j,v=b+j,x=m[u]*g+m[v]*f,y=m[u+4]*g+m[v+4]*f,z=m[u+8]*g+m[v+8]*f
 data.p[i+j]=p[i]*x+p[i+1]*y+p[i+2]*z+m[u+12]*g+m[v+12]*f
 data.n[i+j]=n[i]*x+n[i+1]*y+n[i+2]*z
 }
 }
 return data
 }
 body.frustumCulled=false
 return {scene,body,pose,cpu,animations}
}
