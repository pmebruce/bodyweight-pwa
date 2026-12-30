import {floorRig} from './floor.js'
import * as T from '../assets/three.module.js'
import {GLTFLoader} from '../assets/GLTFLoader.js'
export async function rig(buffer){
 const {scene,animations}=await new GLTFLoader().parseAsync(buffer,'')
 let body
 scene.traverse(o=>{if(o.isSkinnedMesh)body=o})
 const floor=floorRig(body)
 const mixer=new T.AnimationMixer(scene)
 const act=animations.map(c=>mixer.clipAction(c))
 // Compare the uploaded float matrices, never an approximate pose angle.
 const previous=new Float32Array(body.skeleton.boneMatrices.length)
 let key=-1
 function pose(index,t){
  const changed=key!==index
  if(changed){
   mixer.stopAllAction()
   if(key>=3)floor.reset()
   if(index<3)act[index].play()
   key=index
  }
  if(index<3)mixer.setTime(t)
  else {floor.reset();floor.pose(index,t)}
  scene.updateMatrixWorld(true);body.skeleton.update()
  const current=body.skeleton.boneMatrices
  if(changed||current.some((x,i)=>x!==previous[i])){
   previous.set(current)
   return true
  }
  return false
 }
 const {position,normal,skinWeight,skinIndex}=body.geometry.attributes
 // The software renderer owns its buffers. WebGL only needs the skeleton.
 function skinInto(data){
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
 return {scene,body,pose,setSupport:floor.setSupport,skinInto,animations}
}
