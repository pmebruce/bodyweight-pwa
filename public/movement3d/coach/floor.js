import * as T from '../assets/three.module.js'
const v=(...args)=>new T.Vector3(...args)
const q=()=>new T.Quaternion()
const rx=a=>q().setFromAxisAngle(v(1,0,0),a)
const point=b=>b.getWorldPosition(v())
const turn=b=>b.getWorldQuaternion(q())
function orient(b,r){
 b.quaternion.copy(turn(b.parent).invert().multiply(r))
 b.updateMatrixWorld(true)
}
function aim(b,rest,dir,basis){
 const start=rest.clone().normalize().applyQuaternion(basis)
 orient(b,q().setFromUnitVectors(start,dir.clone().normalize()).multiply(basis))
}
function joint(a,c,u,w,pole){
 const axis=c.clone().sub(a),d=axis.length()
 axis.normalize()
 const along=(d*d+u*u-w*w)/(2*d)
 return a.clone().addScaledVector(axis,along).addScaledVector(
  pole.addScaledVector(axis,-pole.dot(axis)).normalize(),Math.sqrt(Math.max(0,u*u-along*along)))
}
const ease=t=>t*t*(3-2*t)
const ramp=(t,a,b)=>ease(T.MathUtils.clamp((t-a)/(b-a),0,1))
export function floorRig(body){
 const B=Object.fromEntries(body.skeleton.bones.map(b=>[b.name,b]))
 const bind=body.skeleton.bones.map(b=>[b,b.position.clone(),b.quaternion.clone()])
 function reset(){for(const [b,p,r] of bind){b.position.copy(p);b.quaternion.copy(r)}}
 function legs(s,foot,kneePole,basis,ankle){
  const thigh=B[s+'Thigh'],knee=B[s+'Knee'],shin=B[s+'Ankle']
  const hip=point(thigh)
  const k=joint(hip,foot,knee.position.length(),shin.position.length(),kneePole)
  aim(thigh,knee.position,k.clone().sub(hip),basis)
  aim(knee,shin.position,foot.clone().sub(k),rx(0))
  orient(shin,ankle)
  orient(B[s+'Patella'],turn(thigh).slerp(turn(knee),.5))
  orient(B[s+'HipFold'],turn(B.Pelvis).slerp(turn(thigh),.28))
 }
 function arms(s,hand,pole,basis,wrist){
  const upper=B[s+'Arm'],lower=B[s+'Elbow'],roll=B[s+'Roll']
  const shoulder=point(upper),fore=roll.position.clone().add(B[s+'Hand'].position)
  const e=joint(shoulder,hand,lower.position.length(),fore.length(),pole)
  aim(upper,lower.position,e.clone().sub(shoulder),basis)
  aim(lower,fore,hand.clone().sub(e),basis)
  orient(B[s+'Hinge'],turn(upper).slerp(turn(lower),.5))
  if(wrist)orient(B[s+'Hand'],wrist)
 }
 return {reset,pose(id,t){
  const f=(t%4)/4,rep=ramp(f,.04,.46)*(1-ramp(f,.54,.98))
  const wall=id===6,kneel=id===3,full=id===4
  const hip=full?1.00*ramp(f,.15,.49)*(1-ramp(f,.53,.86)):0
  const curl=ramp(f,.02,.37)*(1-ramp(f,.63,.99))
  const angle=kneel?1.12+.20*rep:wall?0:-Math.PI/2+hip
  const root=B.Pelvis
  root.quaternion.copy(rx(angle))
  if(kneel){
   const offset=B.RThigh.position.clone().add(B.RKnee.position).applyQuaternion(root.quaternion)
   root.position.set(0,.076-offset.y,-.355-offset.z)
   B.Neck.rotation.x=-.10
  }else if(wall){
   root.position.set(0,.55,-.22)
   B.Chest.rotation.x=.006*Math.sin(f*Math.PI*2)
  }else{
   const offset=B.RThigh.position.clone().applyQuaternion(root.quaternion)
   root.position.set(0,.1273-offset.y,.015-offset.z)
   B.Lumbar.rotation.x=.066+.10*curl
   B.Spine.rotation.x=.22*curl
   B.Chest.rotation.x=.19*curl
   B.Neck.rotation.x=.14*curl
   B.Head.rotation.x=.06*curl
  }
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   if(kneel){
    orient(B[s+'Knee'],rx(2.06))
    orient(B[s+'Patella'],rx((angle+2.06)/2))
    orient(B[s+'Ankle'],rx(1.7))
    arms(s,v(sign*.269,.0292,.46),v(sign*.55,0,-1),rx(.1),new T.Quaternion(-.445,-sign*.55,sign*.445,.55).normalize())
    B[s+'Thumb'].quaternion.set(0,0,1,0)
   }else{
    const foot=wall?v(sign*.162,.105,.146):v(sign*.15,.105,.575)
    legs(s,foot,wall?v(sign*.16,0,1):v(sign*.14,1,0),rx(-1.22),rx(0))
    const chest=turn(B.Chest)
    const target=point(B.Chest).add(v(-sign*.033,.03+sign*.044,.173-sign*.019).applyQuaternion(chest))
    arms(s,target,v(sign*.36,-1,.1).applyQuaternion(chest),chest.clone().multiply(rx(-.64)))
    const hand=B[s+'Hand']
    const reach=v(-sign,.34,-.32+sign*.1).normalize().applyQuaternion(chest)
    const direction=v(sign*.028,-.14,.017).applyQuaternion(turn(hand)).normalize()
    orient(hand,q().setFromUnitVectors(direction,reach).multiply(turn(hand)))
   }
  }
 }}
}
