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
   clasp(s,sign)
  }
 }
 function clasp(s,sign){
   const chest=turn(B.Chest)
   const target=point(B.Chest).add(v(sign*.046,.045,.255).applyQuaternion(chest))
   arms(s,target,v(sign*.39,-1,.06).applyQuaternion(chest),chest.clone().multiply(rx(-.7)))
   const hand=B[s+'Hand']
   const direction=v(sign*.028,-.14,.017).applyQuaternion(turn(hand)).normalize()
   const up=v(-sign*.065,1,.36).normalize().applyQuaternion(chest)
   orient(hand,q().setFromUnitVectors(direction,up).multiply(turn(hand)))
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
 // Wide stance with the far leg just short of full extension.
 function lateral(f){
  const root=B.Pelvis,shift=Math.sin(2*Math.PI*f)
  const load=shift*shift
  const dx=.292*shift,dz=-.035-.20*load
  root.rotation.set(.08+.47*load,0,-.085*shift)
  root.position.set(dx,.86,dz)
  root.updateMatrixWorld(true)
  const hip=point(B[shift>0?'RThigh':'LThigh'])
  const horizontal=(hip.x+(shift>0?.495:-.495))**2+(hip.z+.035)**2
  const limit=.105+Math.sqrt(.845**2-horizontal)-hip.y+.86
  root.position.y=Math.min(.835-.255*load,limit)
  B.Neck.rotation.x=-.32*load
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L'
   const toe=q().setFromAxisAngle(v(0,1,0),sign*.21)
   legs(s,v(sign*.495,.105,-.035),v(sign*.28,0,1),rx(-.32-.92*Math.max(0,sign*shift)),toe)
   clasp(s,sign)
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
  root.updateMatrixWorld(true)
  for(const sign of [-1,1]){
   const s=sign<0?'R':'L',front=sign===lead
   const foot=v(sign*.122,.105,fixed?.365:.445)
   let ankle=rx(0)
   if(front){
    if(!reverse&&!fixed){foot.z=-.54+.985*step;foot.y+=.104*swing}
   }else if(fixed){
    foot.set(sign*.122,.492,-.353)
    ankle=rx(2)
   }else{
    const a=1.25*roll
    ankle=rx(a)
    foot.z=(reverse?.445-.985*step:-.54)+.186*(1-Math.cos(a))+.103*Math.sin(a)
    foot.y=soleHeight(a)
    if(reverse)foot.y+=.095*swing
   }
   legs(s,foot,v(sign*.04,0,1),rx(front?-.16-1.14*bend-.47*swing:.2),ankle)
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
  root.updateMatrixWorld(true)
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
  root.updateMatrixWorld(true)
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
   root.position.set(0,.874-.055*open+.101*ramp(u,0,.38)+.078*air,-.038)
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
  root.updateMatrixWorld(true)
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
  root.updateMatrixWorld(true)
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
  root.updateMatrixWorld(true)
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
 let support='L'
 return {reset,setSupport(side){support=side==='Right'?'R':'L'},pose(id,t){
  const f=(t%4)/4,rep=ramp(f,.04,.46)*(1-ramp(f,.54,.98))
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
