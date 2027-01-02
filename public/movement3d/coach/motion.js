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
 let savedWeights,ankleMap
 function ankleWeights(active){
  if(ankleMap&&active===!!savedWeights)return
  const weights=skinWeight.array
  if(!ankleMap){
   // Build the ankle map once, before any pose changes vertex heights.
   const offsets=[],values=[],target=[]
   for(const i of ankleIds){
    const y=position.getY(i)
    if(y<=.062||y>=.27)continue
    const k=i*4
    const u=T.MathUtils.smoothstep(y,.066,.157)
    const w=Math.round(255*u)
    if(weights[k]===w)continue
    offsets.push(k);values.push(weights[k],weights[k+1])
    target.push(w)
   }
   ankleMap={offsets:Uint32Array.from(offsets),values:Uint8Array.from(values),target:Uint8Array.from(target)}
  }
  if(active){
   savedWeights=ankleMap
   const {offsets,target}=ankleMap
   offsets.forEach((k,i)=>{weights[k]=target[i];weights[k+1]=255-target[i]})
  }else{
   if(!savedWeights)return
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
  return {candidates:[],hip:bone('Thigh'),knee:bone('Knee'),ankle:bone('Ankle'),last:0,deep:0}
 })
 function prepareKnee(leg){
  const size=leg.candidates.length
  const offsets=new Uint32Array(size),w0=new Uint8Array(size)
  const z0=new Float32Array(size),dz=new Float32Array(size),fill=new Float32Array(size),dw=new Float32Array(size)
  const {smoothstep,clamp}=T.MathUtils
  for(let j=0;j<size;j++){
   const i=leg.candidates[j],y=position.getY(i),z=position.getZ(i)
   const k=i*4,second=body.skeleton.bones[skinIndex.array[k+1]]
   const rear=smoothstep(-z,.018,.089),w=skinWeight.array[k]
   const blend=second===leg.hip?w/255:second===leg.knee?
    clamp((y-.418)/.14,0,1):clamp((y-.558)/.13,0,1)
   offsets[j]=i;z0[j]=z;w0[j]=w
   dz[j]=rear*(.021*bell(y,.566,.084)-.009*bell(y,.667,.051))
   fill[j]=rear*(.027*bell(y,.552,.10)+.011*bell(y,.648,.069))
   dw[j]=(255*blend-w)*rear
  }
  Object.assign(leg,{offsets,z0,dz,fill,w0,dw,candidates:null})
 }
 function bell(y,center,width){return Math.exp(-(((y-center)/width)**2))}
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
 // Wide press only. Tighten the Roll/Hand blend around the wrist and
 // distribute contact across the heel without stretching the finger bones.
 let palm
 function palmWeights(active){
  if(active===!!palm)return
  const weights=skinWeight.array
  if(active){
   const offsets=palmIds,original=new Uint8Array(offsets.length),xs=new Float32Array(offsets.length)
   const {smoothstep}=T.MathUtils
   const ns=new Float32Array(offsets.length*3),n=new T.Vector3()
   // The transverse profile is flat away from the two transition bands.
   // Interior finger vertices only need knuckle flexion.
   function outer(x){return 1-smoothstep(Math.abs(x),.394,.428)}
   function pressOffset(part,u,y){
    if(part==='Thumb')return .007*smoothstep(y,.873,.923)
    const knuckle=.0054*smoothstep(y,.797,.819)*(1-smoothstep(y,.872,.908))
    if(y<=.86)return knuckle*(part==='Roll'?1-u:1)
    const heel=.018*Math.exp(-(((y-.949)/.023)**2))*u
    const arch=.013*(1-smoothstep(y,.906,.968))*(1-u)
    const taper=smoothstep(y,.86,.905)*(1-smoothstep(y,.985,1.025))
    return knuckle*(part==='Roll'?1-u:1)+(heel+arch)*taper
   }
   for(let j=0;j<offsets.length;j++){
    const i=offsets[j],k=i*4,y=position.getY(i)
    const part=parts[skinIndex.array[k]]
    const w=part==='Roll'?Math.round(255*smoothstep(y,.936,.982)):weights[k]
    const x=position.getX(i),u=outer(x),shift=pressOffset(part,u,y)
    // Inverse transpose of the local deformation. Sample the slope at +/- 1 mm.
    const flat=part==='Thumb'||Math.abs(x)>=.429||Math.abs(x)<=.393
    const dx=flat?0:
     (pressOffset(part,outer(x+.001),y)-pressOffset(part,outer(x-.001),y))*Math.sign(x)*500
    const dy=(pressOffset(part,u,y+.001)-pressOffset(part,u,y-.001))*Math.sign(x)*500
    n.fromBufferAttribute(normal,i)
    n.toArray(ns,3*j)
    n.x/=1-dx
    n.y+=dy*n.x
    n.normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    position.setX(i,x-Math.sign(x)*shift)
    original[j]=weights[k];xs[j]=x
    weights[k]=w;weights[k+1]=255-w
   }
   palm={ns,offsets,original,xs}
  }else{
   const {offsets,original,xs}=palm
   offsets.forEach((i,j)=>{
    normal.setXYZ(i,palm.ns[3*j],palm.ns[3*j+1],palm.ns[3*j+2])
    position.setX(i,xs[j])
    weights[i*4]=original[j];weights[i*4+1]=255-original[j]
   })
   palm=null
  }
  normal.needsUpdate=true
  position.needsUpdate=true
  skinWeight.needsUpdate=true
 }
 // A linear blend of two rotations loses squared radius by
 // 4*w*(1-w)*sin²(angle/2) perpendicular to the relative rotation axis.
 // Recover only part of this loss. Keep axial length, anchors and IK intact.
 // Values are onset (degrees), gain and maximum displacement (metres).
 const profiles={
  Head:[15,.20,.002],Neck:[12,.19,.0025],Chest:[10,.22,.003],
  Spine:[10,.22,.003],Lumbar:[10,.22,.003],Collar:[15,.18,.003],
  Arm:[90,.14,.005],Hinge:[12,.43,.006],Elbow:[12,.43,.006],
  Roll:[18,.18,.003],Hand:[28,.18,.004],
  HipFold:[14,.21,.005],Hem:[14,.21,.005],Thigh:[14,.21,.005],
  Ankle:[14,.24,.003]
 }
 const skeleton=body.skeleton,bones=skeleton.bones
 const rest=bones.map((_,i)=>new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()))
 // Partition by bone pair in one mesh pass. Do not scan the entire body
 // separately for each ankle, knee or hand. The lists store indices only.
 const parts=bones.map(b=>b.name.slice(1))
 const ankleIds=[],palmIds=[]
 const groups=[]
 function prepareVolume(){
  let twoBones=true
  const pairs=new Array(bones.length*bones.length)
  const index=skinIndex.array,weights=skinWeight.array,xyz=position.array
  for(let i=0;i<position.count;i++){
   const k=i*4,a=index[k],b=index[k+1]
   if(weights[k+2]||weights[k+3])twoBones=false
   const key=a*bones.length+b
   if(pairs[key]===undefined){
    const joint=bones[a].parent===bones[b]?a:b
    const name=bones[joint].name.replace(/^[LR](?=[A-Z])/,'')
    const profile=profiles[name]
    const knee=knees.find(leg=>bones[b]===leg.hip||bones[b]===leg.knee||bones[b].name===leg.hip.name[0]+'Patella')
    const palm=['Roll','Hand','Fingers','Tips','Thumb'].includes(parts[a])
    const ankle=parts[a]==='Knee'&&parts[b]==='Ankle'
    pairs[key]={knee,palm,ankle}
    if(profile){
     const [start,gain,limit]=profile
     const group={a,b,joint,name,gain,limit,lo:Math.sin(start*Math.PI/360)**2,ids:[],active:false}
     pairs[key].group=group
     groups.push(group)
    }
   }
   const pair=pairs[key],g=pair.group,y=xyz[3*i+1]
   if(pair.knee&&y>=.34&&y<=.8&&xyz[3*i+2]<-.018)pair.knee.candidates.push(i)
   if(pair.palm&&y>.79&&y<1.025)palmIds.push(i)
   if(pair.ankle&&y>.062&&y<.27)ankleIds.push(i)
   if(!g)continue
   // Knee contour and floor contact have independent corrective shapes.
   if(g.name==='Ankle'){
    if(xyz[i*3+1]<.088||xyz[i*3+1]>.24)continue
   }else if(!weights[k]||!weights[k+1])continue
   g.ids.push(i)
  }
  // Three normally samples four matrices per vertex. With verified zero
  // Z/W weights, compile out those texture reads. Preserve Three's own
  // position, normal, tangent and bind-matrix math and all lighting.
  if(twoBones){
   const chunk=T.ShaderChunk.skinbase_vertex
    .replace('getBoneMatrix( skinIndex.z )','mat4( 0.0 )')
    .replace('getBoneMatrix( skinIndex.w )','mat4( 0.0 )')
   body.material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <skinbase_vertex>',chunk)
   }
  }
  for(const g of groups){
   g.ids=Uint32Array.from(g.ids)
   g.base=new Float32Array(g.ids.length*3)
   const {ids,base}=g
   for(let j=0,h=0;j<ids.length;j++,h+=3){
    const i=ids[j]*3
    base[h]=xyz[i];base[h+1]=xyz[i+1];base[h+2]=xyz[i+2]
   }
  }
 }
 const qa=new T.Quaternion(),qb=new T.Quaternion(),mat=new T.Matrix4()
 function shapeVolume(press){
  const p=position.array,w=skinWeight.array,m=skeleton.boneMatrices
  let dirty=false
  for(const g of groups){
   const {a,b,joint,name,gain,limit,lo,ids,base}=g
   if(!ids.length)continue
   // Positions for the wide press are owned by the palm corrective.
   if(press&&name==='Hand'&&!g.active)continue
   // Hand scaling affects the skin, but wrist volume depends on rotation alone.
   const scaled=name==='Hand'
   mat.fromArray(m,16*a)
   if(scaled)mat.extractRotation(mat)
   qa.setFromRotationMatrix(mat)
   mat.fromArray(m,16*b)
   if(scaled)mat.extractRotation(mat)
   qb.setFromRotationMatrix(mat)
   qa.invert().multiply(qb).normalize()
   const loss=Math.max(0,1-qa.w*qa.w)
   const height=bones[joint].matrixWorld.elements[13]
   const support=name==='Ankle'?T.MathUtils.smoothstep(height,.075,.101):
    T.MathUtils.smoothstep(height,.08,.17)
   const amount=press&&name==='Hand'?0:gain*support*Math.max(0,loss-lo)/(1-lo)
   if(!amount&&!g.active)continue
   g.active=amount>0
   const r=loss>0?1/Math.sqrt(loss):0,u=qa.x*r,v=qa.y*r,t=qa.z*r
   const center=rest[joint]
   for(let j=0;j<ids.length;j++){
    const i=ids[j],k=i*3,h=j*3
    const x=base[h]-center.x,y=base[h+1]-center.y,z=base[h+2]-center.z
    const d=x*u+y*v+z*t,dx=x-d*u,dy=y-d*v,dz=z-d*t
    const f=w[4*i]/255
    const scale=amount*4*f*(1-f)
    const stretch=scale/Math.sqrt(1+scale*scale*(dx*dx+dy*dy+dz*dz)/(limit*limit))
    p[k]=base[h]+dx*stretch
    p[k+1]=base[h+1]+dy*stretch
    p[k+2]=base[h+2]+dz*stretch
   }
   position.addUpdateRange(3*ids[0],3*(ids[ids.length-1]-ids[0]+1))
   dirty=true
  }
  if(dirty)position.needsUpdate=true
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
  if(index<3){
   mixer.setTime(t)
   if(changed||index===1)floor.authoredPress(index===1)
  }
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
  if(!moved)return false
  position.clearUpdateRanges()
  shapeKnees()
  if(changed&&index!==10)palmWeights(false)
  shapeVolume(index===10)
  if(changed&&index===10)palmWeights(true)
  if(changed)position.clearUpdateRanges()
  if(skinWeight.version!==ankleVersion&&changed)skinWeight.clearUpdateRanges()
  return moved
 }
 const {position,normal,skinWeight,skinIndex}=body.geometry.attributes
 prepareVolume()
 // The software renderer owns its buffers. WebGL only needs the skeleton.
 function skinInto(data){
  const m=body.skeleton.boneMatrices,p=position.array,n=normal.array
  const w=skinWeight.array,id=skinIndex.array,out=data.p,norm=data.n
  // Each vertex in this asset has at most two influences. Keep the
  // original operation order for exact agreement at triangle edges.
  for(let i=0,l=0;i<p.length;i+=3,l+=4){
   const weight=w[l+1],a=id[l]*16,b=id[l+1]*16
   const px=p[i],py=p[i+1],pz=p[i+2],nx=n[i],ny=n[i+1],nz=n[i+2]
   if(weight===0||weight===255){
    const k=weight?b:a
    for(let j=0;j<3;j++){
     const u=k+j,x=m[u],y=m[u+4],z=m[u+8]
     out[i+j]=px*x+py*y+pz*z+m[u+12]
     norm[i+j]=nx*x+ny*y+nz*z
    }
   }else{
    const f=weight/255,g=1-f
    for(let j=0;j<3;j++){
     const u=a+j,v=b+j,x=m[u]*g+m[v]*f,y=m[u+4]*g+m[v+4]*f,z=m[u+8]*g+m[v+8]*f
     out[i+j]=px*x+py*y+pz*z+m[u+12]*g+m[v+12]*f
     norm[i+j]=nx*x+ny*y+nz*z
    }
   }
  }
  return data
 }
 body.frustumCulled=false
 return {scene,body,pose,setSupport:floor.setSupport,skinInto,animations}
}
