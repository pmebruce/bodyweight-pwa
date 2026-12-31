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
 // WebGL pads boneMatrices to fit a square texture after the first draw.
 // Only the first 16 floats per bone describe the pose.
 const previous=new Float32Array(body.skeleton.bones.length*16)
 // The authored ankle weights extend far up the calf. For bridges and standing drills
 // concentrate the bend around the joint, keeping the sole rigid.
 let savedWeights
 function ankleWeights(active){
  if(active===!!savedWeights)return
  const weights=skinWeight.array
  if(active){
   const offsets=[],values=[]
   for(let i=0;i<position.count;i++){
    const y=position.getY(i)
    if(y<=.062||y>=.27)continue
    const k=i*4
    const a=body.skeleton.bones[skinIndex.array[k]]
    const b=body.skeleton.bones[skinIndex.array[k+1]]
    if(!a.name.endsWith('Knee')||!b.name.endsWith('Ankle'))continue
    const u=T.MathUtils.smoothstep(y,.066,.157)
    const w=Math.round(255*u)
    if(weights[k]===w)continue
    offsets.push(k);values.push(weights[k],weights[k+1])
    weights[k]=w;weights[k+1]=255-w
   }
   savedWeights={offsets:Uint32Array.from(offsets),values:Uint8Array.from(values)}
  }else{
   const {offsets,values}=savedWeights
   offsets.forEach((k,i)=>{weights[k]=values[2*i];weights[k+1]=values[2*i+1]})
   savedWeights=null
  }
  skinWeight.needsUpdate=true
 }
 let key=-1
 function pose(index,t){
  const changed=key!==index
  if(changed){
   ankleWeights(index===7||index===8||index>=12)
   mixer.stopAllAction()
   if(key>=3)floor.reset()
   if(index<3)act[index].play()
   key=index
  }
  if(index<3)mixer.setTime(t)
  else {floor.reset();floor.pose(index,t)}
  scene.updateMatrixWorld(true);body.skeleton.update()
  const current=body.skeleton.boneMatrices
  let moved=changed
  for(let i=0;i<previous.length;i++){
   if(previous[i]!==current[i]){
    previous[i]=current[i]
    moved=true
   }
  }
  return moved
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
