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
 // Correct only the posterior knee. Use each leg's flexion independently,
 // even when the whole skeleton is horizontal or rotated in world space.
 const knees=['L','R'].map(side=>{
  const bone=name=>body.skeleton.bones.find(b=>b.name===side+name)
  return {hip:bone('Thigh'),knee:bone('Knee'),ankle:bone('Ankle'),last:0,deep:0}
 })
 function prepareKnee(leg){
  const offsets=[],z0=[],dz=[],fill=[],w0=[],dw=[]
  const {smoothstep,clamp}=T.MathUtils
  for(let i=0;i<position.count;i++){
   const y=position.getY(i),z=position.getZ(i)
   if(y<.34||y>.8||z>=-.018)continue
   const k=i*4,second=body.skeleton.bones[skinIndex.array[k+1]]
   if(second!==leg.hip&&second!==leg.knee&&second.name!==leg.hip.name[0]+'Patella')continue
   const rear=smoothstep(-z,.018,.089),w=skinWeight.array[k]
   const blend=second===leg.hip?w/255:second===leg.knee?
    clamp((y-.418)/.14,0,1):clamp((y-.558)/.13,0,1)
   const bell=(center,width)=>Math.exp(-(((y-center)/width)**2))
   offsets.push(i);z0.push(z);w0.push(w)
   dz.push(rear*(.021*bell(.566,.084)-.009*bell(.667,.051)))
   fill.push(rear*(.027*bell(.552,.10)+.011*bell(.648,.069)))
   dw.push((255*blend-w)*rear)
  }
  Object.assign(leg,{offsets:Uint32Array.from(offsets),z0:Float32Array.from(z0),
   dz:Float32Array.from(dz),fill:Float32Array.from(fill),w0:Uint8Array.from(w0),dw:Float32Array.from(dw)})
 }
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
 function shapeKnees(){
  let moved=false,reweighted=false
  for(const leg of knees){
   a.setFromMatrixPosition(leg.hip.matrixWorld)
   b.setFromMatrixPosition(leg.knee.matrixWorld)
   c.setFromMatrixPosition(leg.ankle.matrixWorld)
   const flex=a.sub(b).angleTo(b.sub(c))
   // Ease off at deep flexion to avoid packing tissue into a closed joint.
   const amount=T.MathUtils.smoothstep(flex,.115,.335)*(1-T.MathUtils.smoothstep(flex,1.81,2.21))
   const deep=T.MathUtils.smoothstep(flex,.63,1.68)*(1-T.MathUtils.smoothstep(flex,1.68,2.23))
   if(amount===leg.last&&deep===leg.deep)continue
   if(!leg.offsets)prepareKnee(leg)
   moved=true
   const updateWeight=amount!==leg.last
   reweighted ||= updateWeight
   leg.last=amount;leg.deep=deep
   const {offsets,z0,dz,fill,w0,dw}=leg
   for(let j=0;j<offsets.length;j++){
    const i=offsets[j]
    position.array[3*i+2]=z0[j]-amount*dz[j]-deep*fill[j]
    if(!updateWeight)continue
    const w=Math.round(w0[j]+amount*dw[j])
    skinWeight.array[4*i]=w
    skinWeight.array[4*i+1]=255-w
   }
  }
  // Include both sides if several poses are evaluated before a WebGL draw.
  function upload(attr,stride){
   attr.clearUpdateRanges()
   for(const {offsets} of knees){
    if(!offsets?.length)continue
    const start=offsets[0],count=offsets[offsets.length-1]-start+1
    attr.addUpdateRange(stride*start,stride*count)
   }
   attr.needsUpdate=true
  }
  if(moved)upload(position,3)
  if(reweighted)upload(skinWeight,4)
 }
 let key=-1
 function pose(index,t){
  const changed=key!==index
  const ankleVersion=skinWeight.version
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
  shapeKnees()
  if(skinWeight.version!==ankleVersion&&changed)skinWeight.clearUpdateRanges()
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
