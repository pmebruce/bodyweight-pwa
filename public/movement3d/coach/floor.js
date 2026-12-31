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
 // Spread both thumbs toward the index side. Account for the higher plank wrist.
 function floorThumb(s,sign,plank=false){
  B[s+'Thumb'].rotation.set(-.30,0,sign*(plank ? .205 : .255))
 }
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
 // Anchor the shoulder girdle before solving the feet and hands.
 function bridge(single,side,f){
  const rise=ramp(f,.025,.36)*(1-ramp(f,.61,.98))
  const root=B.Pelvis
  root.quaternion.copy(rx(-1.56-.55*rise))
  B.Lumbar.rotation.x= .02*(1-rise)
  B.Chest.rotation.x=.19*rise
  B.Neck.rotation.x=-.35+.63*rise
  root.position.set(0,0,0)
  root.updateMatrixWorld(true)
  const shoulder=point(B.RArm)
  root.position.set(0,.14-shoulder.y,-.436-shoulder.z)
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   if(single&&s!==side){
    const a=rx(-2.22-.095*rise)
    for(const part of ['Thigh','Knee','Patella'])orient(B[s+part],a)
    orient(B[s+'Ankle'],rx(-2.04-.095*rise))
    orient(B[s+'HipFold'],turn(root).slerp(a,.3))
   }else legs(s,v(sign*.122,.105,.335),v(sign*.02,1,.22),rx(-1.45),rx(0))
   arms(s,v(sign*.304,.0292,.033),v(sign*.5,-1,0),rx(-1.5),new T.Quaternion(-.445,-sign*.55,sign*.445,.55).normalize())
   floorThumb(s,sign)
  }
 }
 function prone(plank,rep,f){
  const root=B.Pelvis
  const angle=plank?1.509:1.359+.176*rep
  root.quaternion.copy(rx(angle))
  const offset=B.RThigh.position.clone().add(B.RKnee.position).add(B.RAnkle.position).applyQuaternion(root.quaternion)
  root.position.set(0,.2315-offset.y,-.795-offset.z)
  B.Neck.rotation.x=-.048
  if(plank)B.Neck.rotation.x+=.01*Math.sin(2*Math.PI*f)
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   orient(B[s+'Ankle'],rx(1.117))
   const wrist=new T.Quaternion(-.445,-sign*.55,sign*.445,.55).normalize()
   if(plank){
    const upper=B[s+'Arm'],lower=B[s+'Elbow']
    aim(upper,lower.position,v(sign*.055,-1,0),rx(0))
    aim(lower,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),v(-sign*.18,-.092,1),rx(-1.5))
    orient(B[s+'Hinge'],turn(upper).slerp(turn(lower),.5))
    orient(B[s+'Hand'],wrist)
   }else arms(s,v(sign*.391,.0292,.475),v(sign*.85,0,-1),rx(.1),wrist)
   floorThumb(s,sign,plank)
  }
 }
 function sumo(rep){
  const root=B.Pelvis
  root.position.set(0,.893-.365*rep,-.036-.06*rep)
  root.quaternion.copy(rx(.055+.335*rep))
  B.Neck.rotation.x=-.27*rep
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   legs(s,v(sign*.347,.105,-.084),v(sign*(.65+.95*rep),0,1),rx(-.8*rep),q().setFromAxisAngle(v(0,1,0),sign*.49))
   const chest=turn(B.Chest)
   const target=point(B.Chest).add(v(sign*.046,.045,.255).applyQuaternion(chest))
   arms(s,target,v(sign*.39,-1,.06).applyQuaternion(chest),chest.clone().multiply(rx(-.7)))
   const hand=B[s+'Hand']
   const direction=v(sign*.028,-.14,.017).applyQuaternion(turn(hand)).normalize()
   const up=v(-sign*.065,1,.36).normalize().applyQuaternion(chest)
   orient(hand,q().setFromUnitVectors(direction,up).multiply(turn(hand)))
  }
 }
 // Both halves of the cycle use the same kinematics with mirrored supports.
 function standing(id,f){
  const march=id===12,raise=id===13,crunch=id===14,sway=id===15,jack=id===16
  const phase=2*Math.PI*f,beat=f*2%1,side=f<.5?-1:1
  const lift=ramp(beat,.07,.44)*(1-ramp(beat,.56,.95))
  const shift=Math.sin(phase)
  const open=ramp(beat,.035,.43)*(1-ramp(beat,.57,.965))
  const root=B.Pelvis
  const width=march?.122:jack?.104:crunch?.213:raise?.148:.242
  const dx=(raise||crunch?Math.tanh(1.85*shift)/Math.tanh(1.85):shift)*(sway?.087:crunch?.194:raise?.161:jack?.048:.095)
  const height=sway?.879-.013*Math.cos(phase*2):jack?.926-.057*open:crunch?.915+.013*lift:.929+.005*lift
  root.position.set(dx,height,-.035)
  const bend=crunch?-side*lift*.48:raise?shift*.12:sway?shift*.18:shift*.045
  root.rotation.set(march?.06:0,march?shift*.085:0,sway?-.11*shift:0)
  B.Lumbar.rotation.z=bend*.29
  B.Spine.rotation.z=bend*.4
  B.Chest.rotation.z=bend*.31
  B.Chest.rotation.y=march?-.23*shift:sway?.13*Math.sin(phase-.55):0
  B.Neck.rotation.z=-bend*.33
  B.Neck.rotation.y=march?.1*shift:0
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L',active=sign===side
   const foot=v(sign*width,.105,-.025)
   const pole=v(sign*.085,0,1)
   let ankle=rx(0),basis=rx(-.24)
   if(active&&march){
    foot.y+=.326*lift
    foot.z+=.29*lift
    basis=rx(-.24-1.04*lift)
    ankle=rx(.19*lift)
   }else if(active&&raise){
    const hip=point(B[s+'Thigh'])
    const a=.06+.61*lift
    const target=hip.add(v(sign*.84*Math.sin(a),-.84*Math.cos(a),.013))
    foot.lerp(target,ramp(beat,.07,.26)*(1-ramp(beat,.75,.95)))
    ankle.setFromAxisAngle(v(0,0,1),sign*.53*lift)
   }else if(active&&crunch){
    foot.y+=.423*lift
    foot.x+=sign*.076*lift
    foot.z+=.14*lift
    pole.x+=sign*1.32*lift
    basis=rx(-.24-1.04*lift)
    ankle=rx(.38*lift)
   }else if(active&&jack){
    foot.x+=sign*.285*open
    foot.y+=.061*4*open*(1-open)
   }
   legs(s,foot,pole,basis,ankle)
   const chest=turn(B.Chest),arm=B[s+'Arm'],elbow=B[s+'Elbow']
   if(march){
    const swing=sign*Math.sin(phase-.15)
    const upper=v(sign*.27,-1,.86*swing)
    aim(arm,elbow.position,upper,rx(-.5*swing))
    aim(elbow,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),v(-sign*.24,.12+.76*swing,1),rx(-1.48-.58*swing))
    orient(B[s+'Hinge'],turn(arm).slerp(turn(elbow),.5))
   }else if(raise||crunch){
    const target=crunch?point(B.Head).add(v(sign*.122,-.028,-.06).applyQuaternion(turn(B.Head))):point(root).add(v(sign*.184,.115,.003))
    arms(s,target,v(sign,crunch?-.48:.21,crunch?.17+(active?.5*lift:0):-.57).applyQuaternion(chest),chest)
    const hand=B[s+'Hand']
    aim(hand,v(sign*.028,-.14,.017),crunch?v(-sign*.46,.38,-.7).applyQuaternion(chest):v(-sign*.25,-.85,.52),turn(hand))
   }else{
    const wave=phase+sign*.9
    const a=jack?.29+2.61*open:1.49+.24*Math.sin(wave)
    const fore=jack?a-.1-.16*open:1.43+.33*Math.sin(wave-.76)
    B[s+'Collar'].rotation.z=sign*(jack?.4*open:.13+.05*Math.sin(wave))
    const dir=(angle,z)=>v(sign*Math.sin(angle),-Math.cos(angle),z)
    const rot=angle=>q().setFromAxisAngle(v(0,0,1),sign*(angle-.41))
    aim(arm,elbow.position,dir(a,.09),rot(a))
    aim(elbow,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),dir(fore,.24),rot(fore))
    orient(B[s+'Hinge'],turn(arm).slerp(turn(elbow),.5))
    aim(B[s+'Hand'],v(sign*.028,-.14,.017),dir(fore+(sway?.18*Math.sin(wave-1.4):0),.22),rot(fore))
   }
  }
 }
 let support='L'
 return {reset,setSupport(side){support=side==='Right'?'R':'L'},pose(id,t){
  const f=(t%4)/4,rep=ramp(f,.04,.46)*(1-ramp(f,.54,.98))
  if(id>=12)return standing(id,f)
  if(id===7||id===8)return bridge(id===8,support,f)
  if(id===9||id===10)return prone(id===9,rep,f)
  if(id===11)return sumo(rep)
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
    floorThumb(s,sign)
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
