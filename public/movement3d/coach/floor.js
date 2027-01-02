import * as T from '../assets/three.module.js'
const v=(...args)=>new T.Vector3(...args)
const q=()=>new T.Quaternion()
const rx=a=>q().setFromAxisAngle(v(1,0,0),a)
// Three updates the queried bone and its parent chain on these reads.
// The scene updates all descendants once after the complete IK solve.
const point=b=>b.getWorldPosition(v())
const turn=b=>b.getWorldQuaternion(q())
function orient(b,r){
 b.quaternion.copy(turn(b.parent).invert().multiply(r))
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
export const handScale=.81
export function floorRig(body){
 const B=Object.fromEntries(body.skeleton.bones.map(b=>[b.name,b]))
 const bind=body.skeleton.bones.map(b=>[b,b.position.clone(),b.quaternion.clone()])
 // Scale the complete hand hierarchy once, including authored clips.
 B.LHand.scale.multiplyScalar(handScale)
 B.RHand.scale.multiplyScalar(handScale)
 const palmHeight=.0292*handScale
 function reset(){for(const [b,p,r] of bind){b.position.copy(p);b.quaternion.copy(r)}}
 const wrists=[B.LHand,B.RHand].map(b=>[b,b.position.clone()])
 function authoredPress(active){
  for(const [bone,rest] of wrists){
   bone.position.copy(rest)
   if(active)bone.position.add(v(0,-.028*(1-handScale),0).applyQuaternion(turn(bone.parent).invert()))
  }
 }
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
 function arms(s,hand,pole,basis,wrist,press=false){
  const upper=B[s+'Arm'],lower=B[s+'Elbow'],roll=B[s+'Roll']
  const shoulder=point(upper),fore=roll.position.clone().add(B[s+'Hand'].position)
  const e=joint(shoulder,hand,lower.position.length(),fore.length(),pole)
  aim(upper,lower.position,e.clone().sub(shoulder),basis)
  aim(lower,fore,hand.clone().sub(e),basis)
  if(press){
   // Share pronation along the forearm while keeping the IK endpoint fixed.
   const axis=fore.normalize()
   const width=v(0,0,1).projectOnPlane(axis).normalize()
   const target=width.clone().applyQuaternion(wrist).applyQuaternion(turn(lower).invert()).projectOnPlane(axis).normalize()
   const twist=Math.atan2(axis.dot(width.clone().cross(target)),width.dot(target))
   lower.quaternion.multiply(q().setFromAxisAngle(axis,twist*.67))
  }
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
  const shoulder=point(B.RArm)
  root.position.set(0,.14-shoulder.y,-.436-shoulder.z)
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   if(single&&s!==side){
    const a=rx(-2.22-.095*rise)
    for(const part of ['Thigh','Knee','Patella'])orient(B[s+part],a)
    orient(B[s+'Ankle'],rx(-2.04-.095*rise))
    orient(B[s+'HipFold'],turn(root).slerp(a,.3))
   }else legs(s,v(sign*.122,.105,.335),v(sign*.02,1,.22),rx(-1.45),rx(0))
   arms(s,v(sign*.304,palmHeight+.001,.033),v(sign*1.25,-1,0),rx(-1.5),new T.Quaternion(-.445,-sign*.55,sign*.445,.55).normalize())
   floorThumb(s,sign)
  }
 }
 function prone(plank,rep,f){
  const root=B.Pelvis
  const angle=plank?1.5087:1.359+.176*rep
  root.quaternion.copy(rx(angle))
  const offset=B.RThigh.position.clone().add(B.RKnee.position).add(B.RAnkle.position).applyQuaternion(root.quaternion)
  root.position.set(0,.2315-offset.y,-.795-offset.z)
  B.Neck.rotation.x=-.048
  if(plank)B.Neck.rotation.x+=.01*Math.sin(2*Math.PI*f)
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   orient(B[s+'Ankle'],rx(1.117))
   const wrist=new T.Quaternion(-.445,-sign*.55,sign*.445,.55).normalize()
   if(plank){
    const upper=B[s+'Arm'],lower=B[s+'Elbow']
    aim(upper,lower.position,v(sign*.055,-1,0),rx(0))
    aim(lower,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),v(-sign*.18,-.103,1),rx(-1.5))
    orient(B[s+'Hinge'],turn(upper).slerp(turn(lower),.5))
    orient(B[s+'Hand'],rx(.045).multiply(wrist))
    floorThumb(s,sign,true)
   }else{
    // Keep the elbow nearer the planted wrist. Counter-rotate the fingers
    // so the palm heel, thumb and fingertips share the same support plane.
    arms(s,v(sign*.391,.044*handScale,.475),v(sign*1.6,0,-.7),rx(.1),rx(.35).multiply(wrist),true)
    B[s+'Fingers'].rotation.z=sign*.544
    B[s+'Thumb'].rotation.set(-.30,0,sign*.509)
   }
  }
 }
 function sumo(rep){
  const root=B.Pelvis
  root.position.set(0,.893-.365*rep,-.036-.06*rep)
  root.quaternion.copy(rx(.055+.335*rep))
  B.Neck.rotation.x=-.27*rep
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   legs(s,v(sign*.347,.105,-.084),v(sign*(.65+.95*rep),0,1),rx(-.8*rep),q().setFromAxisAngle(v(0,1,0),sign*.49))
   chestHands(s,sign)
  }
 }
 // Keep both hands in chest space. Roll the forearms before aligning the fingers.
 function chestHands(s,sign){
  const chest=turn(B.Chest)
  const target=point(B.Chest).add(v(sign*0.037,0.012,0.235).applyQuaternion(chest))
  const wrist=chest.clone().multiply(rx(-2.74)).multiply(q().setFromAxisAngle(v(0,0,1),-sign*0.54))
  arms(s,target,v(sign*0.1,-1,.06).applyQuaternion(chest),chest.clone().multiply(rx(-.7)),wrist,true)
  B[s+'Fingers'].rotation.z=sign*.49
  B[s+'Thumb'].rotation.set(-.15,0,sign*.55)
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
 // Wide stance with the far leg just short of full extension.
 function lateral(f){
  const root=B.Pelvis,shift=Math.sin(2*Math.PI*f)
  const load=shift*shift
  const dx=.292*shift,dz=-.035-.20*load
  root.rotation.set(.08+.47*load,0,-.085*shift)
  root.position.set(dx,.86,dz)
  const hip=point(B[shift>0?'RThigh':'LThigh'])
  const horizontal=(hip.x+(shift>0?.495:-.495))**2+(hip.z+.035)**2
  const limit=.105+Math.sqrt(.845**2-horizontal)-hip.y+.86
  root.position.y=Math.min(.835-.255*load,limit)
  B.Neck.rotation.x=-.32*load
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L'
   const toe=q().setFromAxisAngle(v(0,1,0),sign*.21)
   legs(s,v(sign*.495,.105,-.035),v(sign*.28,0,1),rx(-.32-.92*Math.max(0,sign*shift)),toe)
   chestHands(s,sign)
  }
 }
 function soleHeight(a){
  // Height of the ankle above the lowest point of the rolling sole.
    const c=Math.cos(a),d=Math.sin(a)
    return .0016+Math.max(.1034*c+.1857*d,.0955*c+.2061*d,
      .0929*c+.2106*d,.0902*c+.213*d,.0876*c+.2143*d)
 }
 function split(id,f,side){
  const fixed=id===19,reverse=id===20
  const root=B.Pelvis
  const lead=fixed?(side==='L'?1:-1):(f<.5?-1:1)
  const u=fixed?f:f*2%1
  const t=Math.min(u,1-u)*2
  const step=fixed?1:ramp(t,.06,.55)
  const bend=fixed?ramp(t,.05,.92):ramp(t,.43,.94)
  const swing=4*step*(1-step)
  const roll=fixed?0:reverse?step:ramp(t,.21,.62)
  const drive=fixed?0:ramp(t,.08,.58)
  const shift=fixed?.046:reverse?.093*ramp(t,0,.23)-.05*bend:-.071*ramp(t,0,.14)+.115*drive
  const z=fixed?.223-.151*bend:reverse?.445-.285*drive-.03*bend:-.54+.61*drive+.06*bend
  const y=fixed?.924-.375*bend:.926-.163*drive-.16*bend
  root.position.set(lead*shift,y,z)
  root.rotation.set(.04+(fixed?.32:.11)*bend+.045*swing,lead*.045*swing,0)
  B.Neck.rotation.x=-.09*bend
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L',front=sign===lead
   const foot=v(sign*.122,.105,fixed?.365:.445)
   let ankle=rx(0)
   if(front){
    if(!reverse&&!fixed){foot.z=-.54+.985*step;foot.y+=.104*swing}
   }else if(fixed){
    foot.set(sign*.122,.492,-.408)
    ankle=rx(2)
   }else{
    const a=1.25*roll
    ankle=rx(a)
    foot.z=(reverse?.445-.985*step:-.54)+.186*(1-Math.cos(a))+.103*Math.sin(a)
    foot.y=soleHeight(a)
    if(reverse)foot.y+=.095*swing
   }
   // For the elevated rear foot, forward becomes almost parallel to
   // hip-to-ankle at depth. Use its sagittal perpendicular instead.
   let pole=v(sign*.04,0,1)
   if(fixed&&!front){
    const hip=point(B[s+'Thigh'])
    pole=v(0,foot.z-hip.z,hip.y-foot.y)
   }else if(!front){
    // Blend towards the sagittal plane only as the rear knee descends.
    // Keep a small outward component so the knee tracks near the rear foot.
    const hip=point(B[s+'Thigh'])
    const down=v(0,foot.z-hip.z,hip.y-foot.y).normalize()
    down.x=sign*.125
    pole.lerp(down,bend)
   }
   legs(s,foot,pole,rx(front?-.16-1.14*bend-.47*swing:.2),ankle)
   hipHand(s,sign)
  }
 }
 function hipHand(s,sign){
  const chest=turn(B.Chest)
  const target=point(B.Pelvis).add(v(sign*.184,.115,.003).applyQuaternion(turn(B.Pelvis)))
  arms(s,target,v(sign,.21,-.57).applyQuaternion(chest),chest)
  const hand=B[s+'Hand']
  aim(hand,v(sign*.028,-.14,.017),v(-sign*.25,-.85,.52).applyQuaternion(chest),turn(hand))
 }
 function hinge(rep,side){
  const root=B.Pelvis,lean=.05+1.32*rep,sign=side==='L'?1:-1
  root.position.set(sign*.105,.928-.124*rep,-.058-.162*rep)
  root.rotation.set(lean,0,0)
  B.Neck.rotation.x=-.12*rep
  for(const dir of [-1,1]){
   const s=dir<0?'R':'L'
   if(dir===sign){
    legs(s,v(dir*.122,.105,-.035),v(dir*.12,0,1),rx(-.32*rep),rx(0))
   }else{
    const a=.39+1.0*rep
    const target=point(B[s+'Thigh']).add(v(-dir*.025,-.838*Math.cos(a),-.838*Math.sin(a)))
    legs(s,target,v(0,-Math.sin(a),Math.cos(a)),rx(a),rx(.22+1.2*rep))
   }
   const arm=B[s+'Arm'],elbow=B[s+'Elbow']
   aim(arm,elbow.position,v(dir*.22,-1,.045),rx(0))
   aim(elbow,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),v(-dir*.09,-1,.23),rx(-.2))
   orient(B[s+'Hinge'],turn(arm).slerp(turn(elbow),.5))
   aim(B[s+'Hand'],v(dir*.028,-.14,.017),v(-dir*.08,-1,.11),turn(elbow))
  }
 }
 // Foot contact measured on the coach mesh, with the ankle rolling over the forefoot.
 function running(id,f){
  const kick=id===23,phase=f*2*Math.PI,wave=Math.sin(phase)
  const root=B.Pelvis
  const flight=Math.max(0,1-(wave/.45)**2)
  root.position.set(.055*wave,.908+.066*(1-wave*wave),-.017)
  root.rotation.set(kick?.108:.055,.095*wave,.027*wave)
  B.Chest.rotation.y=-.238*wave
  B.Neck.rotation.set(-.05,.105*wave,0)
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L',swing=sign*wave
   const lift=ramp(-swing,-.22,.99)
   const a=.065+.215*(1-ramp(swing,0,.91))
   const foot=v(sign*.115,soleHeight(a)+.033*flight,-.042+.186*(1-Math.cos(a))+.103*Math.sin(a))
   const hip=point(B[s+'Thigh'])
   if(kick){
    foot.lerp(hip.add(v(sign*.026,-.155,-.329)),lift)
   }else{
    foot.lerp(hip.add(v(sign*.02,-.414,.362)),lift)
   }
   legs(s,foot,v(sign*.075,0,1),rx(-.27-(kick?.03:1.21)*lift),rx(a+(kick?.74:.09)*lift))
   const arm=B[s+'Arm'],elbow=B[s+'Elbow']
   const drive=sign*Math.sin(phase-.12)*(kick?.69:1)
   aim(arm,elbow.position,v(sign*.25,-1,.99*drive),rx(-.65*drive))
   aim(elbow,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),v(-sign*.23,.13+.97*drive,1),rx(-1.48-.62*drive))
   orient(B[s+'Hinge'],turn(arm).slerp(turn(elbow),.5))
   B[s+'Fingers'].rotation.x=-.68
   B[s+'Tips'].rotation.x=-.67
  }
 }
 function cardio(id,f){
  const jack=id===24,circle=id===25
  const beat=f*2%1,half=f<.5?1:-1
  const u=2*Math.min(beat,1-beat)
  const travel=ramp(beat,.19,.81)
  const open=half>0?travel:1-travel
  const air=Math.max(0,1-((beat-.5)/.31)**2)
  const reach=ramp(u,.05,.6),bend=ramp(u,.35,.6)
  const angle=8*Math.PI*(1-Math.abs(2*f-1))
  const root=B.Pelvis
  if(jack){
   const push=ramp(u,0,.38)
   root.position.set(0,.911-.055*open+.064*push+.078*air,-.038-.066*(1-push))
   root.rotation.x=.115*(1-push)
   B.Neck.rotation.x=-root.rotation.x*.65
  }else if(circle){
   root.position.set(0,.914,-.035)
   B.Chest.rotation.x=.025*Math.cos(angle)
   B.Neck.rotation.x=-B.Chest.rotation.x
  }else{
   root.position.set(-half*.052*bend,.92,-.035)
   B.Lumbar.rotation.z=-half*.20*bend
   B.Spine.rotation.z=-half*.23*bend
   B.Chest.rotation.z=-half*.18*bend
   B.Neck.rotation.z=half*.15*bend
  }
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L'
   const roll=jack?.248*ramp(u,0,.46):0
   const width=jack?.091+.303*open:circle?.242:.177
   const foot=v(sign*width,soleHeight(roll)+.088*air*Number(jack),-.034+.186*(1-Math.cos(roll))+.103*Math.sin(roll))
   legs(s,foot,v(sign*(jack?.09+.32*open:.11),0,1),rx(-.28),rx(roll))
   let rest
   if(!jack&&!circle&&(sign===half||u<.19)){
    hipHand(s,sign)
    if(sign===half)continue
    rest=['Arm','Elbow','Hand','Hinge'].map(name=>{
     const bone=B[s+name]
     return [bone,bone.quaternion.clone()]
    })
   }
   const chest=turn(B.Chest)
   const sweep=jack?ramp(beat,.03,.97):reach
   const amount=jack?(half>0?sweep:1-sweep):reach
   const a=circle?1.57+.39*Math.sin(angle):.285+(jack?2.78:2.92)*amount
   const fore=circle?a-.065:jack?a-.08+.34*amount:a+.39*reach
   const z=circle?.41*Math.cos(angle):jack?.07:.115
   B[s+'Collar'].rotation.z=sign*(circle?.17+.065*Math.sin(angle):.39*amount)
   const dir=(x,d)=>v(sign*Math.sin(x),-Math.cos(x),d).applyQuaternion(chest)
   const rot=x=>chest.clone().multiply(q().setFromAxisAngle(v(0,0,1),sign*(x-.41)))
   const arm=B[s+'Arm'],elbow=B[s+'Elbow']
   aim(arm,elbow.position,dir(a,z),rot(a))
   aim(elbow,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),dir(fore,z+.105),rot(fore))
   orient(B[s+'Hinge'],turn(arm).slerp(turn(elbow),.5))
   aim(B[s+'Hand'],v(sign*.028,-.14,.017),dir(fore+(circle?0:.12*amount),z+.11),rot(fore))
   if(rest)for(const [bone,start] of rest)bone.quaternion.slerp(start,1-ramp(u,0,.19))
  }
 }
 function fist(s,sign){
  B[s+'Fingers'].rotation.z=-sign*1.48
  B[s+'Tips'].rotation.z=-sign*1.42
  B[s+'Distal'].rotation.z=-sign*.74
  B[s+'Thumb'].rotation.set(.48,sign*.74,-sign*.48)
 }
 function plant(s,sign,x,z,roll,lift,stance){
  const pivot=.186*(1-Math.cos(roll))+.103*Math.sin(roll)
  legs(s,v(x,soleHeight(roll)+lift,z+pivot),v(sign*stance,0,1),rx(-.48),rx(roll))
 }
 function boxing(id,f){
  const hook=id===28,beat=f*2%1,side=f<.5?1:-1
  const dip=hook?ramp(beat,0,.25)*(1-ramp(beat,.25,.53)):0
  const hit=ramp(beat,hook?.24:.12,.5)*(1-ramp(beat,.51,.91))
  const twist=side*(.15*dip-.41*hit)
  const root=B.Pelvis
  root.position.set(.027*side*(dip-hit),.887-.105*dip+.023*hit,-.03+.061*hit)
  root.rotation.set(.08+.08*dip,-.15+.44*twist,side*.06*dip)
  B.Spine.rotation.y=.28*twist
  B.Chest.rotation.y=.28*twist
  B.Neck.rotation.set(-.045,.15-twist,0)
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L',strike=sign===side?hit:0,load=sign===side?dip:0
   plant(s,sign,sign*.18,sign*.173-.03,sign<0?.08+.32*strike:0,0,.16)
   const shoulder=point(B[s+'Arm'])
   const target=point(B.Head).add(v(sign*.119,-.156,.182))
   target.lerp(shoulder.clone().add(v(sign*.011,-.235,.251)),load)
   target.lerp(shoulder.add(hook?v(-sign*.058,.087,.33):v(-sign*.093,.066,.481)),strike)
   arms(s,target,v(sign*.28,-1,-.32),rx(-1.35))
   const dir=target.clone().sub(point(B[s+'Elbow']))
   aim(B[s+'Hand'],v(sign*.028,-.09,.017),dir,turn(B[s+'Elbow']))
   fist(s,sign)
  }
 }
 function footwork(id,f){
  const step=id===29,ski=id===30,beat=ski||step?f*2%1:f
  const side=f<.5?1:-1,root=B.Pelvis
  const flight=Math.max(0,1-((beat-.5)/(ski?.26:.146))**2)
  const reach=ramp(beat,ski?.02:.065,ski?.24:.354)*(1-ramp(beat,ski?.76:.646,ski?.98:.935))
  const open=Math.sin(Math.PI*beat)**2
  const travel=side*(1-2*ramp(beat,.24,.76))
  const roll=step?0:(ski?.29:.37)*reach
  const lift=step?0:(ski?.084:.172)*flight
  const x=step?side*.249*(1-2*ramp(beat,.12,.88)):ski?.21*travel:0
  const y=step?.893-.034*open:ski?.807+.171*reach+lift:.535+.455*reach+lift
  root.position.set(x,y,step?-.06:ski?-.133+.111*reach:-.293+.261*reach)
  root.rotation.set(step?.085:ski?.34-.23*reach:.69-.65*reach,0,ski?travel*.094:0)
  B.Neck.rotation.x=-root.rotation.x*.7
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L'
   const move=sign===side?ramp(beat,.51,.95):ramp(beat,.05,.49)
   const dx=step?sign*.105+side*.249*(1-2*move):ski?x+sign*.093:sign*.207
   plant(s,sign,dx,-.035,roll,step?.212*move*(1-move):lift,step?.18:ski?.06:.21)
   const arm=B[s+'Arm'],elbow=B[s+'Elbow'],hand=B[s+'Hand']
   if(step){
    const target=v(x+sign*(.052+.57*open),1.36-.073*open,.365-.306*open)
    arms(s,target,v(sign*.42,-1,-.3),rx(-1.3))
    aim(hand,v(sign*.028,-.09,.017),v(sign*(open-.19),.42-.35*open,.62-.48*open),turn(elbow))
   }else{
    const a=ski?.54-1.24*reach:1.42-1.96*reach
    const b=ski?1.9-.99*reach:1.75-2.08*reach
    aim(arm,elbow.position,v(sign*.29,-Math.cos(a),Math.sin(a)),rx(-a))
    aim(elbow,B[s+'Roll'].position.clone().add(hand.position),v(-sign*.056,-Math.cos(b),Math.sin(b)),rx(-b))
    orient(B[s+'Hinge'],turn(arm).slerp(turn(elbow),.5))
    if(ski)fist(s,sign)
   }
  }
 }
 // Grip and support targets are in world coordinates.
 function pair(fn){fn('R',-1);fn('L',1)}
 function base(x,y,z,angle=0,yaw=0){
  B.Pelvis.position.set(x,y,z)
  B.Pelvis.rotation.set(angle,yaw,0,'YXZ')
 }
 function palm(s,d,p,pole=v(d*.48,0,-1),diamond=false){
  const wrist=new T.Quaternion(-.445,-d*.55,d*.445,.55).normalize()
  if(diamond)wrist.premultiply(q().setFromAxisAngle(v(0,1,0),-d*.33))
  arms(s,p,pole,rx(.15),wrist)
  floorThumb(s,d)
 }
 function grip(s,d,target,pole,basis,axis){
  arms(s,target,pole,basis)
  const dir=target.clone().sub(point(B[s+'Elbow'])).normalize()
  const across=axis.clone().addScaledVector(dir,-axis.dot(dir)).normalize()
  const hand=B[s+'Hand']
  const local=v(d*.028,-.09,.017).normalize()
  const rot=q().setFromUnitVectors(local,dir)
  const thumb=v(0,0,1).applyQuaternion(rot)
  thumb.addScaledVector(dir,-thumb.dot(dir)).normalize()
  rot.premultiply(q().setFromAxisAngle(dir,Math.atan2(dir.dot(thumb.clone().cross(across)),thumb.dot(across))))
  orient(hand,rot)
  fist(s,d)
 }
 function presses(id,f,r){
  const up=id===32,down=id===33,pike=id===34,climb=id===40,row=id===58
  const angle=up?1.123+.159*r:down?1.522+.173*r:pike?.57+.27*r:row?1.29:climb?1.368:1.38+.136*r
  const root=B.Pelvis
  root.quaternion.copy(rx(angle))
  const offset=B.RThigh.position.clone().add(B.RKnee.position).add(B.RAnkle.position).applyQuaternion(root.quaternion)
  root.position.set(0,.2315+(down?.21:0)-offset.y,(pike?-.59:-.795)-offset.z)
  B.Neck.rotation.x=pike?.52:-.045
  if(climb){
   root.rotation.x=1.54
   root.position.set(0,.49,-.026)
  }
  if(pike){
   root.rotation.x=2.43+.174*r
   root.position.set(0,.838-.034*r,-.081+.076*r)
   B.Neck.rotation.x=-.26
  }
  pair((s,d)=>{
   if(pike)legs(s,v(d*.145,.2315,-.59),v(d*.1,-.51,1),rx(.76),rx(1.117))
   const pull=Math.max(0,d*Math.sin(f*Math.PI*2))**2
   orient(B[s+'Ankle'],rx(1.117))
   if(climb){
    const thigh=rx(1.209-2.12*pull),shin=rx(1.220+.635*Math.sin(Math.PI*pull)+.471*pull)
    orient(B[s+'Thigh'],thigh)
    orient(B[s+'Knee'],shin)
    orient(B[s+'Patella'],thigh.clone().slerp(shin,.5))
    orient(B[s+'HipFold'],turn(root).slerp(thigh,.28))
    orient(B[s+'Ankle'],rx(1.117+.44*pull))
   }else if(row){
    const foot=v(d*.251,.2315,-.772)
    legs(s,foot,v(d*.24,-.84,.67),rx(angle),rx(1.117))
   }
   if(row){
    grip(s,d,v(d*.254,.067+.09*handScale+(.415-.09*handScale)*pull,.478-.291*pull),v(d*.37,0,-1),rx(0),v(0,0,1))
   }else{
    const width=id===44?.1065:climb?.212:.266
    const z=pike?.343:up?.322:down?.506:.465
    palm(s,d,v(d*width,palmHeight+(up?.316:0),z),v(d*(id===44?.25:.65),0,-1),id===44)
   }
  })
 }
 // Decompose the local hand rotation around the forearm axis. Move
 // pronation up the chain without changing wrist position or world grip.
 function shareGripTwist(s){
  const lower=B[s+'Elbow'],roll=B[s+'Roll'],hand=B[s+'Hand']
  const grip=turn(hand),axis=hand.position.clone().normalize()
  const r=hand.quaternion
  const angle=2*Math.atan2(axis.dot(r)*(r.w<0?-1:1),Math.abs(r.w))
  const fore=roll.position.clone().add(hand.position).normalize()
  lower.quaternion.multiply(q().setFromAxisAngle(fore,angle*.5))
  roll.quaternion.multiply(q().setFromAxisAngle(axis,angle*.3))
  orient(hand,grip)
 }
 function hanging(id,r){
  const chin=id===36,row=id===38
  if(row){
   const a=1.329-.293*r
   base(0,.15+.839*Math.cos(a),.963-.84*Math.sin(a),-a)
  }else{
   base(0,(chin?1.093:1.046)+(chin?.51:.041)*r,.002-(chin?.171:.008)*r,-.065-(chin?.066:0)*r)
   B.Neck.rotation.x=.06
   if(!chin)pair((s,d)=>{B[s+"Collar"].rotation.z=d*(.29-.276*r)})
  }
  pair((s,d)=>{
   if(row)orient(B[s+'Ankle'],rx(-.69))
   else {
    const hip=point(B[s+'Thigh'])
    legs(s,hip.add(v(d*.03,-.752,-.16-(chin?.063:0)*r)),v(d*.04,0,1),rx(-.29),rx(.42))
   }
   const z=row?-.305:0
   const target=v(d*(chin?.189:.265),row?.874:2.052,z)
   grip(s,d,target,v(d*(chin?.16:1),-.36,chin?.85:-.56),rx(-2.14),v(chin?-d:d,0,0))
   aim(B[s+'Hand'],v(d*.028,-.09,.017),v(0,1,0),turn(B[s+'Hand']))
   shareGripTwist(s)
  })
 }
 function core(id,f,r){
  const wave=Math.sin(Math.PI*2*f)
  if(id===41){
   B.Spine.rotation.x=-.24*r
   B.Neck.rotation.x=-.12*r
   base(0,.151,0,1.57-.12*r)
   pair((s,d)=>{
    const a=1.584+.234*r
    for(const part of ['Thigh','Knee','Patella'])orient(B[s+part],rx(a))
    orient(B[s+'Ankle'],rx(1.995+.344*r))
    const shoulder=point(B[s+'Arm'])
    arms(s,shoulder.add(v(d*.112,-.051+.206*r,.48)),v(d,0,0),rx(-1.55))
   })
  }else if(id===42){
   const side=support==='L'?1:-1
   const root=B.Pelvis
   root.rotation.set(-.175+.002*wave,-side*Math.PI/2,-side*Math.PI/2,'XYZ')
   root.position.set(0,.379,-.05)
   pair((s,d)=>{
    const u=B[s+'Arm'],e=B[s+'Elbow'],below=d===side
    const direction=v(0,below?-1:1,0)
    aim(u,e.position,direction,turn(root))
    aim(e,B[s+'Roll'].position.clone().add(B[s+'Hand'].position),below?v(-side,-.024,0):direction,turn(root))
    orient(B[s+'Hinge'],turn(u).slerp(turn(e),.5))
    if(!below)B[s+'Thigh'].rotation.z=side*.169
    orient(B[s+'Ankle'],turn(root).multiply(rx(.31)))
   })
  }else if(id===43){
   base(0,.433-.175*r,-.143,.04)
   pair((s,d)=>{
    legs(s,v(d*.148,.115,.595),v(d*.12,1,.2),rx(-1.3),rx(-.65))
    palm(s,d,v(d*.246,.444+palmHeight,-.352),v(d*.39,.1,-1))
   })
  }else if(id===45){
   const reach=ramp(Math.abs(wave),.04,.79)
   base(.025*wave,.475,-.024,1.515)
   pair((s,d)=>{
    const leg=d*wave>0?reach:0,arm=d*wave<0?reach:0
    const a=-.03+1.565*leg
    orient(B[s+'Thigh'],rx(a))
    orient(B[s+'Knee'],rx(1.58))
    orient(B[s+'Patella'],rx((a+1.58)/2))
    orient(B[s+'HipFold'],turn(B.Pelvis).slerp(rx(a),.28))
    orient(B[s+'Ankle'],rx(2.28+.31*Math.sin(Math.PI*leg)-.26*leg))
    const h=point(B[s+'Arm']),b=1.57*arm
    const target=h.add(v(d*.028,-.488*Math.cos(b),.493*Math.sin(b)))
    target.y=palmHeight+arm*(target.y-palmHeight)
    palm(s,d,target,v(d*.57,0,-1))
   })
  }else{
   B.Lumbar.rotation.x=.19
   B.Spine.rotation.x=.27
   B.Chest.rotation.set(.21,-.48*wave,0)
   B.Neck.rotation.x=.18
   base(0,.132,-.03,-1.57)
   pair((s,d)=>{
    const bend=.5+.5*d*wave
    legs(s,v(d*.134,.321+.105*bend,.77-.648*bend),v(d*.11,1,.02),rx(-1.86-1.1*bend),rx(-1.04))
    const h=point(B.Head).add(v(d*.133,-.052,-.035).applyQuaternion(turn(B.Head)))
    arms(s,h,v(d,1,-.21).applyQuaternion(turn(B.Chest)),turn(B.Chest))
   })
  }
 }
 function burpee(f){
  const u=2*Math.min(f,1-f)
  const squat=ramp(u,.16,.64),plantHands=ramp(u,.35,.64),back=ramp(u,.642,.925)
  const jump=Math.max(0,1-(u/.152)**2)
  const lift=1-ramp(u,.06,.48)
  const float=4*back*(1-back)
  const a=.07+1.19*squat+.112*back+.27*float
  base(0,.93+.157*jump-.63*squat+.111*back+.143*float,.205-.19*squat-.028*back,a)
  pair((s,d)=>{
   const roll=1.117*ramp(back,.19,1)
   legs(s,v(d*(.13+.076*squat-.065*back),soleHeight(roll)+.157*jump+.029*float,.225-1.02*back),
    v(d*(.48-.31*back),-.83*back,1-.74*back),rx(-1.72*squat+3.04*back),rx(roll))
   const angle=2.97*lift
   const target=point(B[s+'Arm']).add(v(d*(.123+.24*Math.sin(angle)),-.474*Math.cos(angle),.074+.15*Math.sin(angle)))
   target.lerp(v(d*.296,palmHeight,.459),plantHands)
   target.y+=.04*4*plantHands*(1-plantHands)
   palm(s,d,target)
   if(plantHands<1)B[s+'Hand'].quaternion.slerp(q(),1-ramp(plantHands,.08,.83))
  })
 }
 function walk(f){
  // Plan alternate foot placements around a closed path, pivoting in small steps.
  const path=t=>v(.373*Math.sin(2*Math.PI*t),0,.556*Math.cos(2*Math.PI*t))
  const heading=t=>Math.atan2(.373*Math.cos(2*Math.PI*t),-.556*Math.sin(2*Math.PI*t))
  const foot=(t,d)=>path(t).add(v(d*.117,0,0).applyAxisAngle(v(0,1,0),heading(t)))
  const t=f*16,j=Math.floor(t),u=t-j,d=j%2?1:-1
  const fixed=foot(j/16,-d),from=foot((j-1)/16,d),to=foot((j+1)/16,d)
  const middle=path(f).lerp(fixed,.34*Math.sin(u*Math.PI)**2)
  const yaw=heading(f)
  base(middle.x,.864+.048*Math.sin(Math.PI*u)**2,middle.z,.043,yaw)
  pair((s,sign)=>{
   const swing=sign===d,w=ramp(u,0,1)
   const p=swing?from.clone().lerp(to,w):fixed.clone()
   p.y=.105+(swing?.089*Math.sin(u*Math.PI)**2:0)
   const rot=q().setFromAxisAngle(v(0,1,0),heading((j+(swing?2*w-1:0))/16))
   legs(s,p,v(sign*.16,0,1).applyQuaternion(rot),rot,rot)
  })
 }
 function weights(id,f,r){
  const wave=Math.sin(2*Math.PI*f)
  const root=B.Pelvis
  if(id===61||id===51)bridge(false,support,id===61?f:0)
  else if(id===57)split(20,f,support)
  else if(id===59)walk(f)
  else{
   const calf=id===35||id===60,hinge=id===49?r:id===50?.69:0
   const squat=id===48?r:0,kick=id===47
   const rise=calf?.49*r:0
   const shift=id===35?(support==='L'?1:-1)*.114:kick?-.118*wave:0
   const lean=.032+.52*squat+1.16*hinge
   B.Neck.rotation.x=-lean*.57
   base(shift,.923-.373*squat-.103*hinge+soleHeight(rise)-.105,-.039-.213*squat-.256*hinge+.049*r*(calf?1:0),lean)
   pair((s,d)=>{
    if(id===35&&s!==support){
     legs(s,v(-shift*.38,.323+.093*r,-.364),v(d*.12,0,1),rx(-.25),rx(.64))
    }else if(kick&&d*wave>0){
     const a=1.43*wave**2
     const target=point(B[s+'Thigh']).add(v(d*.05,-.827*Math.cos(a),.827*Math.sin(a)))
     target.lerp(v(d*.146,.105,-.035),1-ramp(Math.abs(wave),0,.4))
     legs(s,target,v(d*.17,Math.sin(a),Math.cos(a)),rx(-a),rx(-a*.86))
    }else plant(s,d,d*(id===48?.229:id===35?.114:.146),-.035,rise,0,id===48?.56:.12)
   })
  }
  pair((s,d)=>{
   if(id===35)return hipHand(s,d)
   const shoulder=point(B[s+'Arm'])
   const upright=turn(root),forward=v(0,0,1)
   const local=offset=>offset.applyQuaternion(upright).add(shoulder)
   let h=shoulder.clone().add(v(d*.145,-.475,.013)),pole=v(d*.42,0,-1),basis=rx(0),axis=forward.clone()
   if(id===47){
    const a=1.55*(1-wave**2)
    h=shoulder.clone().add(v(-d*.132*Math.cos(a)+d*.006,.486*Math.sin(a)-.134*Math.cos(a),.45*Math.cos(a)))
    arms(s,h,v(d,0,-.29),rx(-1.56-a))
    aim(B[s+'Hand'],v(d*.028,-.09,.017),v(-d*.29,Math.sin(a),.9*Math.cos(a)),turn(B[s+'Elbow']))
    return
   }
   if(id===48){
    h=local(v(-d*.091,-.125,.252))
    pole=v(d*.43,-1,0);basis=rx(-1.47)
   }else if(id===49){
    h.add(v(-d*.068,.021,.157));axis=v(d,0,0)
   }else if(id===50){
    h=shoulder.clone().add(v(d*.133,-.468+.313*r,.028-.301*r))
    pole=v(d*.57,.6,-1)
   }else if(id===51){
    h=shoulder.clone().add(v(d*(.196-.167*r),.23+.261*r,.068))
    pole=v(d,-1,.35);basis=rx(-2.32);axis=v(d,0,0)
   }else if(id===52){
    h=shoulder.clone().add(v(d*(.182-.147*r),.127+.364*r,.075))
    pole=v(d,-1,0);basis=rx(-2.4)
   }else if(id===53){
    const a=.297+1.252*r
    h=shoulder.clone().add(v(d*.484*Math.sin(a),-.484*Math.cos(a),.054))
    pole=v(d,.42,-1)
   }else if(id===54||id===55){
    const angle=id===54?.45+2.14*r:.18+2.41*Math.max(0,d*wave)**2
    h=shoulder.clone().add(v(d*.106,-.196-.277*Math.cos(angle),.012+.277*Math.sin(angle)))
    pole=v(d*.08,-1,-.12);basis=rx(-angle*.5)
    axis=id===54?v(-d,0,0):v(0,Math.sin(angle),Math.cos(angle))
   }else if(id===56){
    const a=1.72*(1-r)
    h=shoulder.clone().add(v(-d*.103,.193+.264*Math.cos(a),-.069-.264*Math.sin(a)))
    pole=v(d*.45,1,.14);basis=rx(-3.16)
   }else if(id===59){
    h=local(v(d*.143,-.467,.044*d*Math.sin(16*Math.PI*f)))
    axis.applyQuaternion(upright);pole.applyQuaternion(upright);basis=upright
   }else if(id===61){
    h=point(root).add(v(d*.151,.183,-.132))
    pole=v(d,-1,0);basis=rx(-1.55);axis=v(d,0,0)
   }
   grip(s,d,h,pole,basis,axis)
   if(id===61)aim(B[s+'Hand'],v(d*.028,-.09,.017),v(-d*.22,-.49,1),turn(B[s+'Hand']))
  })
 }
 function extra(id,f,r){
  if(id===39)return burpee(f)
  if(id===35||id>=47&&id!==58)return weights(id,f,r)
  if(id>=36&&id<=38)return hanging(id,r)
  if(id<=34||id===40||id===44||id===58)return presses(id,f,r)
  return core(id,f,r)
 }
 let support='L'
 return {reset,authoredPress,setSupport(side){support=side==='Right'?'R':'L'},pose(id,t){
  const f=(t%4)/4,rep=ramp(f,.04,.46)*(1-ramp(f,.54,.98))
  if(id>=32)return extra(id,f,rep)
  if(id>=29)return footwork(id,f)
  if(id>=27)return boxing(id,f)
  if(id>=24)return cardio(id,f)
  if(id>=22)return running(id,f)
  if(id===21)return hinge(rep,support)
  if(id===18)return lateral(f)
  if(id>=17)return split(id,f,support)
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
  for(const sign of [-1,1]){
   const s=sign===-1?'R':'L'
   if(kneel){
    orient(B[s+'Knee'],rx(2.06))
    orient(B[s+'Patella'],rx((angle+2.06)/2))
    orient(B[s+'Ankle'],rx(1.7))
    arms(s,v(sign*.269,palmHeight,.46),v(sign*.55,0,-1),rx(.1),new T.Quaternion(-.445,-sign*.55,sign*.445,.55).normalize())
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
