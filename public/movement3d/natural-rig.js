import * as T from './assets/three.module.js';
import {MOTIONS,createMotion} from './motion-library.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const lerp=(a,b,t)=>a+(b-a)*t;
// Controlled lowering (~45% of the rep), a short pause at the bottom, a quicker drive up and a settle at the top.
export function depthAt(t){const smooth=x=>x*x*x*(x*(x*6-15)+10);if(t<.08)return 0;if(t<.56)return smooth((t-.08)/.48);if(t<.64)return 1;if(t<.93)return 1-smooth((t-.64)/.29);return 0;}
// Map time inside each effort only. Keep holds, left/right changes and the
// workout clock fixed. The quartic offset has zero slope at both endpoints.
export function loadedPhase(name,t,kg){
  const motion=MOTIONS[name];
  if(!motion.db || !(kg>0))return t;
  const load=Math.sqrt(Math.min(kg,60)/60);
  const warp=(v,a,b,gain)=>{
    if(v<=a||v>=b)return v;
    const u=(v-a)/(b-a);
    return v-(b-a)*gain*load*16*u*u*(1-u)*(1-u);
  };
  if(name==='dbfarmer'){
    const step=Math.floor(t*12)/12;
    return warp(t,step,step+1/12,.032);
  }
  if(['dbhammer','dbrenegade','dbrevlunge'].includes(name)){
    const start=t<.5?0:.5,u=t-start;
    const [a,b,c,d]=name==='dbhammer'?[.01,.20,.235,.495]:
      name==='dbrevlunge'?[.125,.23,.27,.375]:[0,.25,.25,.5];
    const reverse=name==='dbrevlunge';
    return start+warp(warp(u,a,b,reverse ? .043 : .112),c,d,reverse ? .112 : .043);
  }
  const phase=motion.phases?.find(p=>t>p.a && t<p.b);
  if(!phase || phase.k==='hold')return t;
  return warp(t,phase.a,phase.b,phase.k==='con' ? .112 : .043);
}
export function createNaturalRig(model,trainingMap=false){
  model.updateMatrixWorld(true);
  const aliases={pelvis:'Hips',spine_01:'Spine',spine_02:'Spine1',spine_03:'Spine2',neck_01:'Neck',head:'Head'};
  for(const [suffix,side] of [['l','Left'],['r','Right']])for(const [src,dst] of Object.entries({clavicle:'Shoulder',upperarm:'Arm',lowerarm:'ForeArm',hand:'Hand',middle_01:'HandMiddle1',thumb_01:'HandThumb1',thumb_02:'HandThumb2',thumb_03:'HandThumb3',thigh:'UpLeg',calf:'Leg',foot:'Foot',ball:'ToeBase'}))aliases[src+'_'+suffix]=side+dst;
  const bones={};model.traverse(o=>{if(o.isBone&&aliases[o.name])bones[aliases[o.name]]=o;});
  const headTip=new T.Bone();headTip.position.set(0,.12,0);bones.Head.add(headTip);bones.HeadTop_End=headTip;model.updateMatrixWorld(true);
  const rest=new Map();model.traverse(o=>{if(o.isBone)rest.set(o,{p:o.position.clone(),q:o.quaternion.clone(),wq:o.getWorldQuaternion(new T.Quaternion()),wp:o.getWorldPosition(V())});});
  const world=b=>b.getWorldPosition(V()),axis=(a,b)=>rest.get(bones[b]).wp.clone().sub(rest.get(bones[a]).wp).normalize();
  function rotateWorld(b,q){const parentQ=b.parent.getWorldQuaternion(new T.Quaternion());b.quaternion.copy(parentQ.invert().multiply(q));b.updateMatrixWorld(true);}
  function aim(a,b,dir){const bone=bones[a],delta=new T.Quaternion().setFromUnitVectors(axis(a,b),dir.clone().normalize());rotateWorld(bone,delta.multiply(rest.get(bone).wq));}
  function aimInFrame(a,b,dir,frame){
    const from=axis(a,b).applyQuaternion(frame),swing=new T.Quaternion().setFromUnitVectors(from,dir.clone().normalize());
    rotateWorld(bones[a],swing.multiply(frame.clone()).multiply(rest.get(bones[a]).wq));
  }
  const feet=['Right','Left'].map((side,i)=>{const upper=bones[side+'UpLeg'],lower=bones[side+'Leg'],foot=bones[side+'Foot'];return {side,s:i===0?-1:1,upper,lower,foot,L1:world(upper).distanceTo(world(lower)),L2:world(lower).distanceTo(world(foot)),target:V(i===0?-.18:.18,world(foot).y,-.048),footQ:rest.get(foot).wq.clone()};});
  const hands=['Right','Left'].map((side,i)=>({side,s:i===0?-1:1,upper:bones[side+'Arm'],lower:bones[side+'ForeArm'],end:bones[side+'Hand'],L1:world(bones[side+'Arm']).distanceTo(world(bones[side+'ForeArm'])),L2:world(bones[side+'ForeArm']).distanceTo(world(bones[side+'Hand'])),target:V()}));
  const handNormals={};
  for(const h of hands){
    const suffix=h.side==='Left'?'_l':'_r',index=[...rest.keys()].find(b=>b.name==='index_01'+suffix),pinky=[...rest.keys()].find(b=>b.name==='pinky_01'+suffix);
    const width=rest.get(index).wp.clone().sub(rest.get(pinky).wp),normal=width.cross(axis(h.side+'Hand',h.side+'HandMiddle1')).normalize();
    if(normal.dot(V(-h.s,0,0))<0)normal.negate();handNormals[h.side]=normal;
  }
  let faultAmt=0,faultRe=null,exercise='squat',flipped=false,highlighted=false,stanceWidth=.50;const motionCache=new Map(),handGuideCache=new Map();
  function solve(chain,C,pole,a,b,c){const A=world(chain.upper),d=C.clone().sub(A),D=T.MathUtils.clamp(d.length(),Math.abs(chain.L1-chain.L2)+.0001,chain.L1+chain.L2-.0001),u=d.clone().normalize();const along=(chain.L1**2-chain.L2**2+D**2)/(2*D);const h=Math.sqrt(Math.max(0,chain.L1**2-along**2));const n=pole.clone().addScaledVector(u,-pole.dot(u)).normalize();const B=A.clone().addScaledVector(u,along).addScaledVector(n,h);aim(a,b,B.clone().sub(A));aim(b,c,A.clone().addScaledVector(u,D).sub(world(chain.lower)));}
  function rootAt(p,up){const hips=bones.Hips;hips.position.copy(hips.parent.worldToLocal(p.clone()));rotateWorld(hips,new T.Quaternion().setFromUnitVectors(V(0,1,0),up.clone().normalize()).multiply(rest.get(hips).wq));model.updateMatrixWorld(true);}
  function torso(up,headUp=up){aim('Spine','Spine1',up);aim('Spine1','Spine2',up);aim('Spine2','Neck',up);aim('Neck','Head',headUp);aim('Head','HeadTop_End',headUp);}
  function crossedChestArms(up){
    const forward=V(1,0,0).cross(up).normalize(),chest=world(bones.Spine2);
    const sitting=exercise==='situp';
    for(const h of hands){
      // Keep the crossed arms above the thighs. Stagger the wrists so
      // the outer forearm clears the inner one near the sternum.
      const depth=sitting ? (h.s>0 ? .153:.115) : (h.s>0 ? .182:.141);
      const target=chest.clone().addScaledVector(up,(sitting ? .23:.170)+(h.s>0 ? .015:0))
        .addScaledVector(forward,depth).add(V(-h.s*.110,0,0));
      solve(h,target,V(h.s,0,0).addScaledVector(up,sitting?-.51:-.65).addScaledVector(forward,.12),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      // Constrain both finger direction AND palm normal in the chest frame.
      // A single-vector aim leaves wrist roll undetermined as the torso curls.
      const inward=sitting ? (h.s>0 ? -.31:-.2) : (h.s>0 ? -.19:-.07);
      const finger=V(-h.s*.77,0,0).addScaledVector(up,sitting ? .46:.64).addScaledVector(forward,inward).normalize();
      const palm=forward.clone().negate();palm.addScaledVector(finger,-palm.dot(finger)).normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',world(h.end).sub(world(h.lower)),palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);
      openHand(h.side,h.s,finger,palm);
    }
  }
  function orientSegment(a,b,dir,palm){
    const finger=dir.clone().normalize(),normal=palm.clone().addScaledVector(finger,-palm.dot(finger)).normalize();
    const restAxis=axis(a,b),restNormal=handNormals[a.startsWith('Left')?'Left':'Right'].clone();restNormal.addScaledVector(restAxis,-restNormal.dot(restAxis)).normalize();
    const basis=(f,n)=>new T.Matrix4().makeBasis(f,n,f.clone().cross(n).normalize());
    const delta=new T.Quaternion().setFromRotationMatrix(basis(finger,normal).multiply(basis(restAxis,restNormal).invert()));
    rotateWorld(bones[a],delta.multiply(rest.get(bones[a]).wq));
  }
  function stepTouchClap(t,up){
    const clap=.5+.5*Math.cos(4*Math.PI*t),forward=V(0,0,1),right=up.clone().cross(forward).normalize(),chest=world(bones.Spine2);
    for(const h of hands){
      h.target.copy(chest).addScaledVector(right,h.s*lerp(.40,.052,clap)).addScaledVector(up,lerp(.045,.17,clap)).addScaledVector(forward,lerp(.16,.32,clap));
      solve(h,h.target,right.clone().multiplyScalar(h.s*.065).addScaledVector(up,-1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const forearm=world(h.end).sub(world(h.lower)).normalize(),palm=right.clone().multiplyScalar(-h.s);
      // Forearm roll follows the palm; wrist flexion eases into upright palms.
      orientSegment(h.side+'ForeArm',h.side+'Hand',forearm,palm);
      const finger=forearm.clone().addScaledVector(right,-forearm.dot(right)*clap*.66).normalize();
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);
      openHand(h.side,h.s,finger,palm);
    }
  }
  function closeFist(h,palm,amount=1){
    const suffix=h.side==='Left'?'_l':'_r';
    for(const [b,r] of rest)if(/^(index|middle|ring|pinky)_/.test(b.name)&&b.name.endsWith(suffix))b.quaternion.copy(r.q);
    model.updateMatrixWorld(true);
    for(const name of ['index','middle','ring','pinky']){
      const joints=[1,2,3].map(i=>[...rest.keys()].find(b=>b.name===name+'_0'+i+suffix));
      const direction=world(joints[1]).sub(world(joints[0])).normalize(),hinge=direction.cross(palm).normalize();
      for(let i=0;i<3;i++){const b=joints[i];rotateWorld(b,new T.Quaternion().setFromAxisAngle(hinge,[1.05,1.45,.85][i]*amount).multiply(b.getWorldQuaternion(new T.Quaternion())));}
    }
    const index=[...rest.keys()].find(b=>b.name==='index_02'+suffix),thumb=bones[h.side+'HandThumb1'];
    const target=world(index).addScaledVector(palm,.012);
    if(exercise==='chinup'){
      // Close the thumb under the bar, opposite the curled fingers.
      orientSegment(h.side+'HandThumb1',h.side+'HandThumb2',V(-h.s*.55,.28,-1),palm);
      orientSegment(h.side+'HandThumb2',h.side+'HandThumb3',V(-h.s*.65,.92,-.32),palm);
      return;
    }
    orientSegment(h.side+'HandThumb1',h.side+'HandThumb2',target.sub(world(thumb)),palm);
    const tip=[...rest.keys()].find(b=>b.name==='index_03'+suffix);
    orientSegment(h.side+'HandThumb2',h.side+'HandThumb3',world(tip).addScaledVector(palm,.018).sub(world(bones[h.side+'HandThumb2'])),palm);
  }
  function straightPunch(t,up,headUp){
    const phase=(t*2)%1,smooth=x=>x*x*(3-2*x),extension=phase<.10?0:phase<.38?smooth((phase-.10)/.28):phase<.45?1:phase<.78?1-smooth((phase-.45)/.33):0;
    const active=t<.5?'Left':'Right',sign=active==='Left'?1:-1;
    const chest=bones.Spine2,twist=new T.Quaternion().setFromAxisAngle(up,-sign*extension*.25);
    rotateWorld(chest,twist.multiply(chest.getWorldQuaternion(new T.Quaternion())));
    aim('Neck','Head',headUp);aim('Head','HeadTop_End',headUp);
    const head=world(bones.Head);
    for(const h of hands){
      const e=h.side===active?extension:0,guard=head.clone().add(V(h.s*.14,-.10,.16)),end=guard.clone();end.x=head.x+h.s*.115;
      const shoulder=world(h.upper),reach=h.L1+h.L2-.008,dx=end.x-shoulder.x,dy=end.y-shoulder.y;
      end.z=shoulder.z+Math.sqrt(Math.max(.01,reach*reach-dx*dx-dy*dy));
      h.target.copy(guard).lerp(end,e);
      solve(h,h.target,V(h.s*.20,-1,-.10),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const forearm=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,0).lerp(up.clone().negate(),e).normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',forearm,palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',forearm,palm);
      closeFist(h,palm);
    }
  }
  function uppercut(t,up,headUp){
    const phase=(t*2)%1,smooth=x=>x*x*(3-2*x),active=t<.5?'Left':'Right',sign=active==='Left'?1:-1;
    const load=phase<.22?smooth(phase/.22):phase<.50?1:phase<.78?1-smooth((phase-.50)/.28):0;
    const strike=phase<.22?0:phase<.50?smooth((phase-.22)/.28):phase<.78?1-smooth((phase-.50)/.28):0;
    const chest=bones.Spine2;rotateWorld(chest,new T.Quaternion().setFromAxisAngle(up,-sign*strike*.25).multiply(chest.getWorldQuaternion(new T.Quaternion())));
    aim('Neck','Head',headUp);aim('Head','HeadTop_End',headUp);const head=world(bones.Head);
    for(const h of hands){
      const on=h.side===active,L=on?load:0,S=on?strike:0;
      h.target.copy(head).add(V(h.s*lerp(.14,.11,S),-.10-.33*L+.36*S,.16+.06*L+.17*S));
      solve(h,h.target,V(h.s*.16,-1,-.15),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,0).lerp(V(0,0,-1),S).normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);closeFist(h,palm);
    }
  }
  function resetDigits(h){for(const [b,r] of rest)if(/^(thumb|index|middle|ring|pinky)_/.test(b.name)&&b.name.endsWith(h.side==='Left'?'_l':'_r'))b.quaternion.copy(r.q);model.updateMatrixWorld(true);}
  // A held chest gesture needs its own targets; neutral wrist alignment alone
  // turns the old projected clasp into two forward-facing open palms.
  function chestHandsTogether(up){
    const right=up.clone().cross(V(0,0,1)).normalize(),forward=exercise==='sidelunge'?right.clone().cross(up).normalize():V(0,0,1),chest=world(bones.Spine2);
    for(const h of hands){
      h.target.copy(chest).addScaledVector(up,.17).addScaledVector(forward,.27).addScaledVector(right,h.s*.058);
      solve(h,h.target,right.clone().multiplyScalar(h.s*.065).addScaledVector(up,-1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const fore=world(h.end).sub(world(h.lower)).normalize(),palm=right.clone().multiplyScalar(-h.s),finger=fore.clone().addScaledVector(right,-fore.dot(right)*.60).normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);
      openHand(h.side,h.s,finger,palm);
    }
  }
  function relaxDigits(h,palm,amount=.18){
    resetDigits(h);const suffix=h.side==='Left'?'_l':'_r';
    for(const name of ['index','middle','ring','pinky']){
      const joints=[1,2,3].map(i=>[...rest.keys()].find(b=>b.name===name+'_0'+i+suffix));
      const curl=amount*({index:.78,middle:.94,ring:1.12,pinky:1.32}[name]);
      const hinge=world(joints[1]).sub(world(joints[0])).normalize().cross(palm).normalize();
      for(let i=0;i<3;i++)rotateWorld(joints[i],new T.Quaternion().setFromAxisAngle(hinge,[.7,1,.6][i]*curl).multiply(joints[i].getWorldQuaternion(new T.Quaternion())));
    }
    const finger=world(bones[h.side+'HandMiddle1']).sub(world(h.end)).normalize();
    orientSegment(h.side+'HandThumb1',h.side+'HandThumb2',finger.clone().addScaledVector(palm,.25),palm);
    orientSegment(h.side+'HandThumb2',h.side+'HandThumb3',finger,palm);
  }
  function handsBesideHead(){
    const frame=bones.Head.getWorldQuaternion(new T.Quaternion()).multiply(rest.get(bones.Head).wq.clone().invert());
    const right=V(1,0,0).applyQuaternion(frame),up=V(0,1,0).applyQuaternion(frame),forward=V(0,0,1).applyQuaternion(frame);
    for(const h of hands){
      h.target.copy(world(bones.Head)).addScaledVector(right,h.s*(exercise==='bicycle' ? .135:.116)).addScaledVector(up,exercise==='bicycle' ? .044:.005).addScaledVector(forward,-.013);
      solve(h,h.target,right.clone().multiplyScalar(h.s*.23).addScaledVector(forward,.9).addScaledVector(up,-.15),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const fore=world(h.end).sub(world(h.lower)).normalize(),finger=fore.clone().addScaledVector(right,-fore.dot(right)*.88).normalize(),palm=right.clone().multiplyScalar(-h.s);
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);openHand(h.side,h.s,finger,palm);
    }
  }
  function kickClap(t){
    const clap=Math.sin(2*Math.PI*t)**2,center=world(hands[0].end).add(world(hands[1].end)).multiplyScalar(.5);center.y+=.13*clap;
    center.x=lerp(center.x,world(feet[t<.5?1:0].foot).x,clap);
    for(const h of hands){
      h.target.copy(center).add(V(h.s*lerp(.28,.052,clap),0,0));solve(h,h.target,V(h.s*.25,-1,0),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,0),finger=fore.clone();finger.x*=1-clap;finger.normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);resetDigits(h);
      orientSegment(h.side+'HandThumb1',h.side+'HandThumb2',finger.clone().add(V(0,0,-.45)),palm);orientSegment(h.side+'HandThumb2',h.side+'HandThumb3',finger.clone().add(V(0,0,-.15)),palm);
    }
  }
  // Both hands on one dumbbell: goblet at the chest, triceps extension overhead, bridge on the hip bones.
  function sharedGrip(){
    if(exercise==='dbgoblet'){
      const chest=world(bones.Spine2),up=world(bones.Neck).sub(chest).normalize(),forward=V(1,0,0).cross(up).normalize();
      for(const h of hands){
        h.target.copy(chest).addScaledVector(up,.155).addScaledVector(forward,.225).add(V(h.s*.126,0,0));
        solve(h,h.target,V(h.s*.45,-1,.12),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
        const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s*.12,1,-.33).normalize(),finger=V(-h.s*.74,.24,.67);
        orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);closeFist(h,palm,.68);
      }
      return;
    }
    // Keep the wrists above the pelvis and route elbows around the ribs.
    const hip=world(bones.Hips);
    for(const h of hands){
      h.target.copy(hip).add(V(h.s*.095,.211,-.149));
      solve(h,h.target,V(h.s*.75,1,-.12),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const fore=world(h.end).sub(world(h.lower)).normalize();
      const finger=V(-h.s*.40,.155,.91).normalize(),palm=V(0,-.87,-.075).normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);
      closeFist(h,palm);
    }
  }
  function getSharedGrip(){
    if(!['dbgoblet','dbtricep','dbbridge'].includes(exercise))return null;
    if(exercise==='dbgoblet'){
      // Cup the underside with the curled fingers. The support lies inward
      // of the knuckles, not at the wrist or at the outside of the plate.
      const contacts=hands.map(h=>{
        const wrist=world(h.end),finger=world(bones[h.side+'HandMiddle1']).sub(wrist).normalize();
        return wrist.addScaledVector(finger,.08).add(V(-h.s*.03,.083,0));
      });
      return {center:contacts[0].clone().add(contacts[1]).multiplyScalar(.5).add(V(0,-.074,0)),contacts,axis:V(0,1,0),cup:true};
    }
    const centers=hands.map(h=>{const wrist=world(h.end),finger=world(bones[h.side+'HandMiddle1']).sub(wrist).normalize(),palm=finger.clone().cross(V(1,0,0)).normalize();return wrist.addScaledVector(finger,.09).addScaledVector(palm,exercise==="dbbridge"?-.015:.015);});
    return {center:centers[0].clone().add(centers[1]).multiplyScalar(.5),contacts:centers,axis:V(1,0,0)};
  }

  // One guide per complete cycle avoids a roll flip near an aim-axis singularity.
  function handGuides(){
    if(handGuideCache.has(exercise))return handGuideCache.get(exercise);
    const motion=motionCache.get(exercise),guides={};
    for(const h of hands){
      const dirs=[];let front=true;
      for(let i=0;i<64;i++){const f=motion.at(i/64),l=f['arm'+(h.side==='Left'?'N':'F')],xy=[l.end[0]-l.mid[0],l.end[1]-l.mid[1]];front=f.front;let z=l.ze-l.zm;if(front&&Math.abs(z)<1e-6&&l.fs<.99)z=Math.sqrt(Math.max(0,16**2-xy[0]**2-xy[1]**2));dirs.push(direction(f,xy,z).normalize());}
      const preferred=front?V(0,0,1):V(-h.s,0,0);let best,score=Infinity;
      for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1]){if(!x&&!y&&!z)continue;const n=V(x,y,z).normalize(),cost=Math.max(...dirs.map(d=>Math.abs(d.dot(n))))+.03*(1-n.dot(preferred));if(cost<score){score=cost;best=n;}}
      guides[h.side]=best;
    }
    handGuideCache.set(exercise,guides);return guides;
  }
  function finishHands(f,t){
    if(['punch','uppercut','steptouch','crunch','situp'].includes(exercise))return;
    if(['bicycle','sidecrunch'].includes(exercise)){handsBesideHead();return;}
    if(exercise==='kickclap'){kickClap(t);return;}
    if(exercise==='dbtricep'){overheadExtension(t);return;}
    if(['dbgoblet','dbbridge'].includes(exercise)){sharedGrip();return;}
    for(const h of hands){
      const l=f['arm'+(h.side==='Left'?'N':'F')],fore=world(h.end).sub(world(h.lower)).normalize();resetDigits(h);
      const contact=l.hand==='flat'?T.MathUtils.smoothstep(.36-world(h.end).y,0,.20):0;
      if(exercise==='dips'){
        orientSegment(h.side+'ForeArm',h.side+'Hand',fore,V(0,0,-1));
        floorHand(h);
      }else if(contact>0){
        const palm=handGuides()[h.side];orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);
        const neutral=h.end.getWorldQuaternion(new T.Quaternion());orientSegment(h.side+'Hand',h.side+'HandMiddle1',V(0,0,1),V(0,-1,0));
        const flat=h.end.getWorldQuaternion(new T.Quaternion());rotateWorld(h.end,neutral.slerp(flat,contact));
      }else{
        const hipHand=exercise==='sideleg';
        const palm=exercise==='skihop'?V(-h.s,-.22,0):hipHand?V(-h.s,0,0):l.hand==='fist'?V(-h.s,0,.15).normalize():handGuides()[h.side];
        orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);
        if(l.hand==='fist')closeFist(h,palm);else if(l.hand==='relax')relaxDigits(h,palm);else if(l.hand==='open')relaxDigits(h,palm,.115-.045*fore.y);
      }
    }
  }
  function standingArms(raise){for(const f of feet){aim(f.side+'Arm',f.side+'ForeArm',V(f.s*.12,-Math.cos(raise),Math.sin(raise)));aim(f.side+'ForeArm',f.side+'Hand',V(-f.s*.08,-Math.cos(raise+.32),Math.sin(raise+.32)));}}
  const floorSamples=[],sampleDirections=[];for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])if(x||y||z)sampleDirections.push([x,y,z]);
  model.traverse(m=>{if(!m.isSkinnedMesh)return;const buckets=new Map(),pos=m.geometry.attributes.position,weights=m.geometry.attributes.skinWeight,indices=m.geometry.attributes.skinIndex;for(let i=0;i<pos.count;i++){let joint=indices.array[i*4],highest=weights.array[i*4];for(let k=1;k<4;k++)if(weights.array[i*4+k]>highest){highest=weights.array[i*4+k];joint=indices.array[i*4+k];}const p=V().fromBufferAttribute(pos,i);let bucket=buckets.get(joint);if(!bucket){bucket=Array(26).fill(null);buckets.set(joint,bucket);}for(let k=0;k<26;k++){const d=sampleDirections[k],score=p.x*d[0]+p.y*d[1]+p.z*d[2];if(!bucket[k]||score>bucket[k].score)bucket[k]={i,score};}}floorSamples.push({mesh:m,indices:[...new Set([...buckets.values()].flat().filter(Boolean).map(x=>x.i))]});});
  // The contact patch moves across the pelvis as the legs alternate.
  const seatSamples=floorSamples.map(({mesh})=>{
    const {skinIndex}=mesh.geometry.attributes,indices=[];
    for(let i=0;i<skinIndex.count;i++)
      if(mesh.skeleton.bones[skinIndex.getX(i)]===bones.Hips)indices.push(i);
    return {mesh,indices};
  });
  function raiseAboveFloor(root,up){let min=Infinity;for(const {mesh,indices} of floorSamples)for(const i of indices)min=Math.min(min,mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld).y);if(min<.001){root.y+=.001-min;rootAt(root,up);}return root;}
  const pointScale=.017,rad=Math.PI/180;
  function direction(f,xy,z=0){return f.front?V(xy[0],-xy[1],z):V(0,-xy[1],xy[0]);}
  // Roll around the forefoot so lifting a heel does not drag the toes.
  function toePivot(angle){
    return V(0,.191*Math.sin(angle)+.074*(Math.cos(angle)-1),
      .191*(1-Math.cos(angle))+.074*Math.sin(angle));
  }
  // Signed ankle height from the sole envelope, sampled once in bind pose.
  // Use the same toe pivot for heel lifts, and a positive clearance in swing.
  const soles=feet.map(f=>{
    const ankle=rest.get(f.foot).wp,outline=[];
    for(const {mesh,indices} of floorSamples)for(const i of indices){
      const p=mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld).sub(ankle);
      if(Math.abs(p.x)<.095&&p.y<.005&&p.z>-.10&&p.z<.24)outline.push(p);
    }
    return outline;
  });
  function soleHeight(f,pitch){
    const sin=Math.sin(pitch),cos=Math.cos(pitch);
    let y=0;
    for(const p of soles[feet.indexOf(f)])y=Math.max(y,p.z*sin-p.y*cos);
    return y+.001;
  }
  const contactSteps=new Set(['march','highknees','steptouch','sidecrunch','dbcalf']);
  function stepTargets(t,root,up){
    const smooth=T.MathUtils.smoothstep;
    const calf=exercise==='dbcalf',tap=exercise==='steptouch',side=exercise==='sidecrunch';
    const fast=exercise==='highknees';
    const rise=calf?liftAt(t):0;
    if(calf)root.set(0,.944,-.034);
    let limit=Infinity;
    for(const f of feet){
      const swing=(t+(f.s<0?.5:0))%1;
      const lift=swing<.5?smooth(Math.min(swing,.5-swing),.01,.25):0;
      let x=.122,z=-.048,pitch=0,clearance=0;
      if(calf){
        pitch=.56*rise;
        const roll=toePivot(pitch);
        root.y=.944+soleHeight(f,pitch)-.074;
        root.z=-.034+roll.z;
        z+=roll.z;
      }else if(tap){
        const u=Math.min(swing,1-swing);
        const stride=smooth(u,.022,.236);
        x=lerp(-.041,.263,stride);
        pitch=.64*(1-stride);
        clearance=.071*Math.sin(Math.PI*stride);
        z+=toePivot(pitch).z;
      }else if(side){
        x=.137+.313*lift;z+=.142*lift;
        pitch=.52*lift;clearance=.327*lift;
      }else{
        pitch=fast?.42-.65*lift:.14*lift;
        z+=(fast?.345:.236)*lift*lift;
        clearance=(fast?.49:.211)*lift;
      }
      f.target.set(f.s*x,soleHeight(f,pitch)+clearance,z);
      f.contactPitch=pitch;
      const delta=f.target.clone().sub(world(f.upper));
      const reach=Math.sqrt(Math.max(0,(f.L1+f.L2-.006)**2-delta.x**2-delta.z**2));
      limit=Math.min(limit,f.target.y+reach-(world(f.upper).y-world(bones.Hips).y));
    }
    root.y=Math.min(root.y,limit);
    rootAt(root,up);
    for(const f of feet){
      const pole=V(f.s*(side?.62:.115),0,1);
      solve(f,f.target,pole,f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),f.contactPitch).multiply(f.footQ));
    }
  }
  function jumpSquatLegs(t,up){
    const smooth=T.MathUtils.smoothstep,start=.55,end=.79;
    const u=T.MathUtils.clamp((t-start)/(end-start),0,1);
    const air=4*u*(1-u),duration=MOTIONS.jumpsquat.duration;
    const height=9.81*((end-start)*duration)**2/8;
    const speed=4*height/(end-start);
    // Match vertical velocity at takeoff and contact, then compress and recover.
    const drive=(t-.38)/(start-.38),land=(t-end)/.095;
    const y=t<.38?lerp(.946,.545,smooth(t,.035,.38)):
      t<start?lerp(.545,.992,smooth(drive,0,1))+speed*.17*drive**2*(drive-1):
      t<end ? .992+height*air:
      t<.885?lerp(.992,.788,smooth(land,0,1))-speed*.095*land*(1-land)**2:
      lerp(.788,.946,smooth(t,.885,1));
    const depth=smooth(t,.035,.38)*(1-smooth(t,.38,start));
    const cushion=smooth(t,end,.885)*(1-smooth(t,.885,1));
    rootAt(V(0,y,-.035-.17*depth-.082*cushion),up);
    // Let the trunk absorb the landing with the knees, then recover.
    const recovery=smooth(t,end,.904)*(1-smooth(t,.904,1));
    const trunk=up.clone().applyAxisAngle(V(1,0,0),.087*cushion);
    torso(trunk,up.clone().applyAxisAngle(V(1,0,0),.042*recovery));
    const pitch=.44*(smooth(t,.47,start)-smooth(t,end,.85))+.18*air;
    for(const f of feet){
      const pos=V(f.s*.165,.074+height*air,-.048).add(toePivot(pitch));
      solve(f,pos,V(f.s*.105,0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),pitch).multiply(f.footQ));
    }
  }
  // Keep both bones in one bend plane. Independent shortest-arc aims can
  // counter-rotate the elbow skin by almost 180 degrees at lockout.
  function floorPress(t){
    const lift=liftAt(t);
    for(const h of hands){
      const {s,side}=h;
      const low=Math.asin(T.MathUtils.clamp((world(h.upper).y-.046)/h.L1,-.45,.45));
      const angle=lerp(Math.PI/2+low,.085,lift);
      const reach=Math.sin(angle);
      // In the comparison the elbows flare outward. Keep the forearms
      // vertical and the weights attached in both versions.
      const spread=.6+.38*faultAmt;
      const upper=V(s*spread*reach,Math.cos(angle),Math.sqrt(1-spread*spread)*reach);
      const fore=V(-s*.075*lift,1,-.045*lift).normalize();
      const palm=V(-s*.8,0,.6);
      palm.addScaledVector(fore,-palm.dot(fore)).normalize();
      const bend=new T.Quaternion().setFromUnitVectors(fore,upper);
      orientSegment(side+'Arm',side+'ForeArm',upper,palm.clone().applyQuaternion(bend));
      orientSegment(side+'ForeArm',side+'Hand',fore,palm);
      orientSegment(side+'Hand',side+'HandMiddle1',fore,palm);
      closeFist(h,palm);
    }
  }
  // Roll from the upper trunk first. The seat, not the ankles, sets pelvis
  // height. Keep the pelvis behind the rib cage as the thighs approach it.
  // Distribute thoracic motion without rotating the pelvis. Apply before
  // solving arm targets, keeping weight-bearing wrists in world space.
  function chestDrive(up,pitch,yaw,keepGaze=0){
    const axis=up.clone().normalize();
    for(const [bone,share] of [[bones.Spine,.12],[bones.Spine1,.38],[bones.Spine2,.5]]){
      const bend=new T.Quaternion().setFromAxisAngle(V(1,0,0),pitch*share);
      axis.applyQuaternion(bend);
      const turn=new T.Quaternion().setFromAxisAngle(axis,yaw*share);
      rotateWorld(bone,turn.multiply(bend).multiply(bone.getWorldQuaternion(new T.Quaternion())));
    }
    if(keepGaze){
      const counter=new T.Quaternion().setFromAxisAngle(axis,-yaw*keepGaze);
      rotateWorld(bones.Neck,counter.multiply(bones.Neck.getWorldQuaternion(new T.Quaternion())));
    }
  }
  function floorCurl(t){
    const full=exercise==='situp',peak=MOTIONS[exercise].phases[0].b;
    const u=t<peak?t/peak:(1-t)/(1-peak);
    const smooth=T.MathUtils.smoothstep;
    // Upper back starts first on the way up and settles last on return.
    const upper=smooth(u,0,full?.68:.90);
    const curl=smooth(u,.055,full?.76:1),rise=full?smooth(u,.14,1):0;
    // Uncurl the upper spine near the top. The remaining rotation comes
    // from the hips, keeping space between the rib cage and the thighs.
    const settle=smooth(u,.48,1)*rise;
    const pelvis=-1.57+.11*curl+1.04*rise-.025*settle;
    const pitch=a=>V(0,Math.cos(a),Math.sin(a));
    const up=pitch(pelvis),root=V(0,.108,-.085+.019*rise);
    rootAt(root,up);
    const frame=a=>new T.Quaternion().setFromAxisAngle(V(1,0,0),a);
    const turn=(key,a)=>rotateWorld(bones[key],frame(a).multiply(rest.get(bones[key]).wq));
    turn('Spine',pelvis+.09*curl+.04*rise-.024*settle);
    turn('Spine1',pelvis+.19*curl+.08*rise-.074*settle);
    const chest=pelvis-.025+.41*upper+.14*rise-.16*settle;
    turn('Spine2',chest);
    const tuck=full?faultAmt*curl:0;
    turn('Neck',chest-.267+.15*upper-.11*rise+.33*tuck);
    turn('Head',chest-.12+.36*curl-.10*rise+.68*tuck);
    crossedChestArms(pitch(chest+.11));
    function plant(){
      for(const f of feet){
        f.target.set(f.s*(full ? .149:.13),soleHeight(f,0),full ? .676:.476);
        solve(f,f.target,V(f.s*(full ? .10:.045),1,0),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
        const knee=world(f.lower);
        aimInFrame(f.side+'UpLeg',f.side+'Leg',knee.sub(world(f.upper)),frame(-2.35));
        aim(f.side+'Leg',f.side+'Foot',f.target.clone().sub(world(f.lower)));
        rotateWorld(f.foot,f.footQ);
      }
    }
    plant();
    const point=V();
    let seat=Infinity;
    for(const {mesh,indices} of seatSamples)for(const i of indices)
      seat=Math.min(seat,mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).y);
    if(Number.isFinite(seat))root.y+=.001-seat;
    rootAt(root,up);
    plant();
  }
  function lateralLunge(t){
    // Keep both soles fixed. Limit hip height by the reach of the long leg,
    // then guide the loaded knee forward in the direction of the toes.
    const wave=Math.sin(2*Math.PI*t),load=wave*wave;
    const root=V(.327*wave*load,.95,-.043-.165*load);
    const vertical=V(0,1,0),pitch=.035+.42*load;
    rootAt(root,vertical);
    for(const f of feet){
      f.target.set(f.s*.52,.074,-.048);
      const hip=world(f.upper),length=f.L1+f.L2-.006;
      const dy=Math.sqrt(length**2-(hip.x-f.target.x)**2-(hip.z-f.target.z)**2);
      root.y=Math.min(root.y,f.target.y+dy-(hip.y-.95));
    }
    rootAt(root,vertical);
    spinePitch(pitch,.13*load);
    for(const f of feet){
      solve(f,f.target,V(f.s*.20,0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(vertical,f.s*.20).multiply(f.footQ));
    }
    chestHandsTogether(world(bones.Neck).sub(world(bones.Spine2)).normalize());
  }
  // Support surfaces are in world metres. Solve the hanging end last so
  // the wrist or ankle never follows a moving torso through its support.
  function plantLeg(f,target,pole,pitch=0,yaw=0){
    const k=f.side;
    f.target.copy(target);
    solve(f,target,pole,k+'UpLeg',k+'Leg',k+'Foot');
    rotateWorld(f.foot,new T.Quaternion().setFromEuler(new T.Euler(pitch,yaw,0,'YXZ')).multiply(f.footQ));
  }
  function pushVariant(q){
    const wide=exercise==='widepush',incline=exercise==='inclinepush',decline=exercise==='declinepush';
    const knee=exercise==='kneepush',pike=exercise==='pikepush';
    const height=incline?.38:0,ankle=.199+(decline?.24:0);
    const width=wide?.377:pike?.225:.262;
    let y=lerp(wide?.366:.398,.216,q)+height*.65+(decline?.086:0);
    let up=V(0,(y-ankle)/.875,1).normalize(),z;
    if(knee){
      y=lerp(.279,.171,q);
      const a=Math.asin((y-.062)/feet[0].L1);
      up=V(0,Math.sin(a),Math.cos(a));
      z=-.799+feet[0].L1*Math.cos(a);
    }else{
      if(pike){y=.94-.106*q;up=V(0,-.81-.12*q,.586-.21*q).normalize();}
      rootAt(V(0,y,0),up);
      const hip=world(feet[0].upper),len=feet[0].L1+feet[0].L2-.001;
      z=(pike?-.91:-1.21)+Math.sqrt(len**2-(hip.y-ankle)**2-(hip.x+.10)**2)-hip.z;
    }
    rootAt(V(0,y,z),up);torso(up,up);
    for(const f of feet){
      if(knee){
        const kneePos=V(f.s*.112,.062,-.799);
        aim(f.side+'UpLeg',f.side+'Leg',kneePos.sub(world(f.upper)));
        aim(f.side+'Leg',f.side+'Foot',V(0,.48,-1));
        rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),1.43).multiply(f.footQ));
      }else plantLeg(f,V(f.s*.10,ankle,pike?-.91:-1.21),V(f.s*.05,-1,.35),.92);
    }
    for(const h of hands){
      const k=h.side;
      const shoulder=bones[k+'Shoulder'];
      rotateWorld(shoulder,new T.Quaternion().setFromAxisAngle(V(0,0,1),h.s*(.12*q-.055)).multiply(shoulder.getWorldQuaternion(new T.Quaternion())));
      h.target.set(h.s*width,.031+height,pike?-.19:incline?-.095:decline?.047:knee?-.045:.008);
      solve(h,h.target,V(h.s*(wide?1.12:.53),0,-1),k+'Arm',k+'ForeArm',k+'Hand');
      floorHand(h,V(h.s*.09,.083,1));
    }
  }
  function splitOrSumo(q){
    const split=exercise==='bulgarian',s=flipped?-1:1;
    const root=split?V(.071*s,.858-.316*q,.071+.067*q):V(0,.896-.343*q,-.045-.181*q);
    rootAt(root,V(0,1,0));spinePitch(.056+.27*q,.10*q);
    for(const f of feet){
      if(!split)plantLeg(f,V(f.s*.395,.074,-.048),V(f.s*.76,0,1),0,f.s*.59);
      else if(f.s===s)plantLeg(f,V(f.s*.136,.074,.484),V(f.s*.085,0,1));
      else plantLeg(f,V(f.s*.136,.501,-.593),V(f.s*.11,-.45,1),1.22);
    }
    if(split)for(const h of hands)hipHand(h);
    else chestHandsTogether(V(0,1,.14*q).normalize());
  }
  function oneCalf(q){
    const s=flipped?-1:1,pitch=.52*q,step=toePivot(pitch);
    rootAt(V(0,.943+soleHeight(feet[0],pitch)-.074,-.034+step.z),V(0,1,0));
    for(const f of feet){
      if(f.s===s)plantLeg(f,V(s*.107,soleHeight(f,pitch),-.048+step.z),V(.08*s,0,1),pitch);
      else plantLeg(f,V(-s*.128,.248+step.y,-.316+step.z),V(-s*.08,0,1),.58);
    }
    for(const h of hands)hipHand(h);
  }
  function oneBridge(t){
    // Retain the grounded shoulders and supporting heel of the two-leg lift.
    const name=exercise,phases=MOTIONS[name].phases;
    const idx=phases.findIndex(p=>t<=p.b);
    const phase=phases[idx],base=MOTIONS.bridge.phases[idx];
    const time=base.a+(base.b-base.a)*(t-phase.a)/(phase.b-phase.a);
    exercise='bridge';
    try{retarget(time);}finally{exercise=name;}
    const support=feet.find(f=>f.s===(flipped?-1:1));
    plantLeg(support,V(support.s*.12,.077,.306),V(support.s*.04,1,0));
    const f=feet.find(f=>f.s===(flipped?1:-1)),a=.57+.18*liftAt(t);
    aimInFrame(f.side+'UpLeg',f.side+'Leg',V(0,Math.sin(a),Math.cos(a)),new T.Quaternion().setFromAxisAngle(V(1,0,0),-2.2));
    aim(f.side+'Leg',f.side+'Foot',V(0,Math.sin(a-.16),Math.cos(a-.16)));
    rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),-1.67).multiply(f.footQ));
  }
  function lowRow(q){
    // Pivot about the heels; raise the chest towards a fixed low bar.
    const a=.224+.255*q,up=V(0,Math.sin(a),-Math.cos(a));
    rootAt(V(0,.077+.87*Math.sin(a),.98-.87*Math.cos(a)),up);torso(up);
    for(const f of feet)plantLeg(f,V(f.s*.118,.077,.98),V(f.s*.02,1,.25),-1.18);
    for(const h of hands){
      const k=h.side,palm=V(0,0,1);
      h.target.set(h.s*.265,.853,-.195);
      solve(h,h.target,V(h.s*.49,-.75,.85),k+'Arm',k+'ForeArm',k+'Hand');
      orientSegment(k+'ForeArm',k+'Hand',world(h.end).sub(world(h.lower)).normalize(),palm);
      orientSegment(k+'Hand',k+'HandMiddle1',V(0,1,-.45),palm);
      closeFist(h,palm);
    }
  }
  function pullUp(t){
    // Keep the bar fixed. Shoulder depression leads elbow flexion, then
    // the chest approaches the bar only once the face has cleared it.
    const scap=exercise==="scappull",chin=exercise==="chinup";
    const [,hold]=MOTIONS[exercise].phases,ss=T.MathUtils.smoothstep;
    const u=t<hold.a?t/hold.a:t>hold.b?(1-t)/(1-hold.b):1;
    const set=scap?ss(u,0,1):ss(u,0,.43),pull=scap?0:ss(u,.09,1),reach=ss(pull,.68,1);
    const back=ss(pull,0,.46);
    const y=(scap?.935:.939)+(scap?.044:.069)*set+.505*pull;
    const clearance=chin ? .082*ss(pull,0,.36)-.038*reach : 0;
    rootAt(V(0,y,-.057-.102*back+.014*reach-clearance),V(0,1,0));
    spinePitch(-.038-.146*back+.062*reach,-.12-.09*back+.17*reach);
    for(const h of hands){
      const {side,s}=h;
      collarMove(h,.35-(chin?.047*(1-pull):0)-(scap?.25:.21)*set-.19*pull,.08-.14*pull);
      // Supinated grip: the palm wraps from the far side of the bar.
      // Keep the elbow pole forward throughout the return, away from
      // the shoulder-to-wrist axis where the IK plane used to flip.
      h.target.set(s*(chin?.204:.29),1.989,chin?.014:-.02);
      solve(h,h.target,chin?V(s*.13,-pull,.95):scap?V(s*.72,0,-.43):V(s*(.52-.27*pull),-1.2*pull,.15),side+'Arm',side+'ForeArm',side+'Hand');
      resetDigits(h);
      const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(0,0,chin?-1:1);
      orientSegment(side+'ForeArm',side+'Hand',fore,palm);
      orientSegment(side+'Hand',side+'HandMiddle1',V(0,1,chin?.09:0),palm);
      closeFist(h,palm);
    }
    // Allow a small passive change in knee flexion with no leg kick.
    const follow=scap?0:ss(u,.18,1),thigh=.128+.078*back,shin=.89-.284*follow;
    for(const leg of feet){
      const {side,s}=leg;
      aim(side+'UpLeg',side+'Leg',V(-s*.042,-Math.cos(thigh),Math.sin(thigh)));
      aim(side+'Leg',side+'Foot',V(-s*.052,-Math.cos(shin),-Math.sin(shin)));
      rotateWorld(leg.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),shin+.036).multiply(leg.footQ));
      leg.target.copy(world(leg.foot));
    }
  }
  function retarget(t){
    if(exercise==='pullup'){pullUp(t);return;}
    if(exercise==='sidelunge'){lateralLunge(t);return;}
    if(exercise==='situp'||exercise==='crunch'){floorCurl(t);return;}
    if(!motionCache.has(exercise))motionCache.set(exercise,createMotion(exercise));
    const f=motionCache.get(exercise).at(t),up=direction(f,f.axis),headUp=direction(f,[Math.sin(f.headA*rad),Math.cos(f.headA*rad)]);
    const root=f.front?V((f.p[0]-100)*pointScale,(128-f.p[1])*pointScale,0):V(0,(128-f.p[1])*pointScale,(f.p[0]-100)*pointScale);
    // Anticipate foot lift, transferring weight to the opposite planted leg.
    // Move the pelvis before solving reach so both ankle targets stay fixed.
    if(['march','highknees','sidecrunch','steptouch'].includes(exercise)){
      const phase=2*Math.PI*t;
      if(exercise==='steptouch'){
        root.x=-.181*Math.cos(phase+.12);
      }else{
        const amplitude=exercise==='sidecrunch'?.085:exercise==='march'?.071:.049;
        const transfer=Math.sin(phase+.17);
        root.x=-amplitude*transfer*(1.32-.32*transfer**2);
        root.y-=.009*Math.cos(phase)**4;
      }
    }
    rootAt(root,up);torso(up,headUp);
    if(exercise==='bicycle'){
      // The near knee leads at t=0. Keep the pelvis planted and let the
      // upper back carry the neck and arms through each diagonal reach.
      const reach=Math.cos(2*Math.PI*t),curl=.04+.21*reach*reach;
      chestDrive(up,curl,.60*reach);
    }
    if(exercise==='march'||exercise==='highknees'){
      const fast=exercise==='highknees',drive=Math.sin(2*Math.PI*t);
      chestDrive(up,(fast?.043:.021)*drive**2,(fast?.151:.105)*drive,.82);
    }
    if(exercise==='dbrow'){
      const tilt=Math.atan2(up.z,up.y);
      spinePitch(tilt,tilt*.91);
      for(const h of hands){
        const shoulder=bones[h.side+'Shoulder'];
        const retract=.2*liftAt(t)-.10;
        const rotation=new T.Quaternion().setFromAxisAngle(up.clone().normalize(),h.s*retract);
        rotateWorld(shoulder,rotation.multiply(shoulder.getWorldQuaternion(new T.Quaternion())));
      }
    }
    if(exercise==='dbtricep'){
      spinePitch(0,0);
      for(const h of hands)collarMove(h,.415,.02);
    }
    const pelvisFrame=bones.Hips.getWorldQuaternion(new T.Quaternion()).multiply(rest.get(bones.Hips).wq.clone().invert());
    for(const [name,side] of [['N','Left'],['F','Right']])for(const [kind,a,b,c,source1,source2] of [['arm','Arm','ForeArm','Hand',20,16],['leg','UpLeg','Leg','Foot',26.5,26]]){
      if(kind==='leg'&&contactSteps.has(exercise))continue;
      if(exercise==='dbfloorpress'&&kind==='arm')continue;
      const l=f[kind+name],u=[l.mid[0]-l.root[0],l.mid[1]-l.root[1]],v=[l.end[0]-l.mid[0],l.end[1]-l.mid[1]];
      let zm=l.zm,ze=l.ze-l.zm;
      if(f.front){if(Math.abs(zm)<1e-6&&l.fu<.99)zm=Math.sqrt(Math.max(0,source1**2-u[0]**2-u[1]**2));if(Math.abs(ze)<1e-6&&l.fs<.99)ze=Math.sqrt(Math.max(0,source2**2-v[0]**2-v[1]**2));}
      if(exercise==='bicycle'&&kind==='leg'){
        // Keep the leg's roll relative to the lying pelvis. A world-space
        // shortest-arc aim can turn the thigh inside out when knees lift.
        aimInFrame(side+a,side+b,direction(f,u,zm),pelvisFrame);aimInFrame(side+b,side+c,direction(f,v,ze),pelvisFrame);
      }else{aim(side+a,side+b,direction(f,u,zm));aim(side+b,side+c,direction(f,v,ze));}
      if(kind==='leg'){
        const chain=feet.find(x=>x.side===side);chain.target.copy(world(chain.foot));
        const angle=f.front?l.toe*.85:T.MathUtils.clamp((90-l.ea)*rad,-1.2,1.3);
        rotateWorld(chain.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),angle).multiply(chain.footQ));
      }else{
        const finger=direction(f,[Math.sin(l.ea*rad)*l.fc,Math.cos(l.ea*rad)],f.front? .15:0);aim(side+'Hand',side+'HandMiddle1',finger);
      }
    }
    if(contactSteps.has(exercise)){
      stepTargets(t,root,up);
      if(exercise==='steptouch')stepTouchClap(t,up);
      finishHands(f,t);
      return;
    }
    if(exercise==='punch')straightPunch(t,up,headUp);
    if(exercise==='uppercut')uppercut(t,up,headUp);
    if(exercise==='jumpsquat'){jumpSquatLegs(t,up);finishHands(f,t);model.updateMatrixWorld(true);return;}
    if(exercise==='dbfloorpress')floorPress(t);
    if(exercise==='dbbridge')sharedGrip();
    // Keep the full skin above the floor, then restore planted support targets.
    raiseAboveFloor(root,up);
    for(const foot of feet){const l=f['leg'+(foot.side==='Left'?'N':'F')],height=(128-l.end[1])*pointScale;const planted=height<.13||(height<.25&&l.ea<65&&l.ea>0);if(!planted)continue;
      const toe=f.front?l.toe:T.MathUtils.clamp((90-l.ea)/75,0,1),ankleY=.074+.145*toe;
      const target=f.front?V((l.end[0]-100)*pointScale+foot.s*.035*f.pFwd[0],ankleY,l.ze*pointScale):V(foot.s*.12,ankleY,(l.end[0]-100)*pointScale);
      const pole=direction(f,[l.mid[0]-l.root[0],l.mid[1]-l.root[1]],l.zm).normalize();solve(foot,target,pole,foot.side+'UpLeg',foot.side+'Leg',foot.side+'Foot');foot.target.copy(target);
    }
    if(exercise==='dips'){
      root.y-=.045;rootAt(root,up);
      for(const foot of feet){solve(foot,foot.target,V(0,0,1),foot.side+'UpLeg',foot.side+'Leg',foot.side+'Foot');rotateWorld(foot.foot,foot.footQ);}
    }
    for(const h of hands){const l=f['arm'+(h.side==='Left'?'N':'F')],height=(128-l.end[1])*pointScale;if(height>.065||MOTIONS[exercise].prop)continue;h.target.copy(f.front?V((l.end[0]-100)*pointScale,.078,l.ze*pointScale):V(h.s*.24,.078,(l.end[0]-100)*pointScale));solve(h,h.target,V(h.s*.45,0,-1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');orientSegment(h.side+'Hand',h.side+'HandMiddle1',V(0,0,1),V(0,-1,0));}
    if(exercise==='dips'){
      for(const h of hands){
        h.target.set(h.s*.215,.602,-.495);
        solve(h,h.target,V(h.s*.2,0,-1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      }
    }
    if(exercise==='dbfloorpress')floorPress(t);
    else if(exercise==='bridge'){
      for(const h of hands){
        h.target.set(h.s*.247,.027,-.068);
        solve(h,h.target,V(h.s,-.07,0),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
        const dir=world(h.end).sub(world(h.lower));
        orientSegment(h.side+'ForeArm',h.side+'Hand',dir,V(0,-1,0));
        floorHand(h);
      }
    }else finishHands(f,t);
    model.updateMatrixWorld(true);
    if(exercise==='bicycle'){
      let floorY=Infinity;
      for(const {mesh,indices} of seatSamples)for(const i of indices)
        floorY=Math.min(floorY,mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld).y);
      if(Number.isFinite(floorY))root.y+=.001-floorY;
      rootAt(root,up);
    }else raiseAboveFloor(root,up);
    model.updateMatrixWorld(true);
  }
  // Whole-body strength poses replace projected 2D keyframes for these references.
  // Concentric-first movements hold the lifted position, then lower to rest.
  function liftAt(t){
    const [lift,,lower]=MOTIONS[exercise].phases;
    const smooth=T.MathUtils.smoothstep;
    return smooth(t,lift.a,lift.b)*(1-smooth(t,lower.a,lower.b));
  }
  function strengthDepth(t){
    const phases=MOTIONS[exercise].phases||[],smooth=x=>{x=T.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
    const p=phases.find(p=>t>=p.a&&t<p.b);if(!p)return 0;
    const u=smooth((t-p.a)/(p.b-p.a));return p.k==='ecc'?u:p.k==='hold'?1:1-u;
  }
  function carryPath(seconds){
    const period=10.8,lap=Math.floor(seconds/period),u=((seconds%period)+period)%period,ss=x=>x*x*(3-2*x);let z,yaw;
    if(u<3.6){z=lerp(-.6,.6,ss(u/3.6));yaw=0;}
    else if(u<5.4){z=.6;yaw=Math.PI*ss((u-3.6)/1.8);}
    else if(u<9){z=lerp(.6,-.6,ss((u-5.4)/3.6));yaw=Math.PI;}
    else{z=-.6;yaw=Math.PI+Math.PI*ss((u-9)/1.8);}
    return {z,yaw:yaw+lap*2*Math.PI};
  }
  function referencedStrength(t){
    const up=V(0,1,0),f0=feet[0],hp=rest.get(f0.upper).wp,hipOffset=hp.y-rest.get(bones.Hips).wp.y;
    const standingY=.074+Math.sqrt((f0.L1+f0.L2-.022)**2-.08**2)-hipOffset;
    if(exercise==='dbfarmer'){
      const seconds=t*10.8,path=carryPath(seconds),yawQ=new T.Quaternion().setFromAxisAngle(up,path.yaw),inverse=yawQ.clone().invert();
      let rootY=standingY;
      for(const f of feet){
        const offset=f.s>0? .5:0,cycle=seconds/1.8+offset,n=Math.floor(cycle),phase=cycle-n,start=(n-offset)*1.8;
        const contact=when=>{const p=carryPath(when+.54),v=V(f.s*.14,.074,0).applyAxisAngle(up,p.yaw);v.z+=p.z;return {point:v,yaw:p.yaw};};
        const a=contact(start),b=contact(start+1.8),swing=T.MathUtils.clamp((phase-.60)/.40,0,1),ease=swing*swing*swing*(10-15*swing+6*swing*swing);
        const p=a.point.clone().lerp(b.point,ease);p.y+=.065*Math.sin(Math.PI*swing);
        f.target.copy(p).sub(V(0,0,path.z)).applyQuaternion(inverse);f.carryYaw=lerp(a.yaw,b.yaw,ease)-path.yaw;
        const dx=f.target.x-rest.get(f.upper).wp.x,dz=f.target.z-(rest.get(f.upper).wp.z-rest.get(bones.Hips).wp.z);
        rootY=Math.min(rootY,f.target.y+Math.sqrt(Math.max(.01,(f.L1+f.L2-.015)**2-dx*dx-dz*dz))-hipOffset);
      }
      rootAt(V(0,rootY,0),up);torso(up);
      for(const f of feet){
        // Let the knee follow a planted foot during the turn. Preserve its contact point.
        const frame=new T.Quaternion().setFromAxisAngle(up,.64*f.carryYaw);
        solve(f,f.target,V(f.s*.10,0,1).applyQuaternion(frame),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
        const thigh=world(f.lower).sub(world(f.upper)),shin=world(f.foot).sub(world(f.lower));
        aimInFrame(f.side+'UpLeg',f.side+'Leg',thigh,frame);
        aimInFrame(f.side+'Leg',f.side+'Foot',shin,frame);
        rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(up,f.carryYaw).multiply(f.footQ));
      }
      for(const h of hands){const shoulder=world(h.upper);h.target.copy(shoulder).add(V(h.s*.02,-(h.L1+h.L2-.014),.015));solve(h,h.target,V(h.s*.2,0,1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,0);orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);closeFist(h,palm);}
      const hips=bones.Hips;hips.position.copy(hips.parent.worldToLocal(V(0,rootY,path.z)));rotateWorld(hips,yawQ.multiply(hips.getWorldQuaternion(new T.Quaternion())));model.updateMatrixWorld(true);return;
    }
    const q=strengthDepth(t),goblet=exercise==='dbgoblet',tilt=(goblet? .24:1.05)*q,root=V(0,goblet?lerp(standingY,.60,q):standingY-.065*q,goblet?-.14*q:-.15*q);
    const spineUp=V(0,Math.cos(tilt),Math.sin(tilt));rootAt(root,spineUp);
    if(!goblet){const hip=world(f0.upper),kneeZ=-.048+f0.L2*Math.sin(.10),kneeY=.074+f0.L2*Math.cos(.10),dz=hip.z-kneeZ,dx=hip.x-f0.s*.14;root.y+=kneeY+Math.sqrt(Math.max(.01,f0.L1*f0.L1-dz*dz-dx*dx))-hip.y;rootAt(root,spineUp);}
    torso(spineUp,V(0,Math.cos(tilt*.8),Math.sin(tilt*.8)));
    for(const f of feet){f.target.set(f.s*(goblet? .23:.14),.074,-.048);solve(f,f.target,V(f.s*(goblet? .24:.06),0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(up,goblet?f.s*.16:0).multiply(f.footQ));}
    if(goblet)sharedGrip();
    else for(const h of hands){const shoulder=world(h.upper);h.target.copy(shoulder).add(V(h.s*.025,-(h.L1+h.L2-.002),.035));solve(h,h.target,V(h.s*.2,0,1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,0);orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);closeFist(h,palm);}
    applyFault();model.updateMatrixWorld(true);
  }
  // Keep the HUD phase boundaries, with less dwell near the ends of each stroke.
  function repDepth(t){
    const ease=x=>.7*x*x*(3-2*x)+.3*x*x*x*(10+x*(-15+6*x));
    return t<.08?0:t<.56?ease((t-.08)/.48):t<.64?1:t<.93?1-ease((t-.64)/.29):0;
  }
  // Preserve the original spinal curves while pitching the trunk and gaze.
  function spinePitch(trunk,head){
    for(const [name,angle] of [['Spine',trunk],['Neck',head]]){
      const b=bones[name];
      rotateWorld(b,new T.Quaternion().setFromAxisAngle(V(1,0,0),angle).multiply(rest.get(b).wq));
    }
  }
  function collarMove(h,rise,forward){
    const bone=bones[h.side+'Shoulder'];
    const turn=new T.Quaternion().setFromEuler(new T.Euler(0,-h.s*forward,h.s*rise,'YZX'));
    rotateWorld(bone,turn.multiply(rest.get(bone).wq));
  }
  function standingWeights(t){
    const hammer=exercise==='dbhammer',press=exercise==='dbpress';
    const q=hammer?0:liftAt(t);
    rootAt(V(0,.943,-.04),V(0,1,0));
    for(const f of feet){
      f.target.set(f.s*.154,.074,-.048);
      solve(f,f.target,V(.12*f.s,0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,f.footQ);
    }
    for(const h of hands){
      const {s,side}=h;
      let upper,fore,palm=V(-s,0,0);
      if(hammer){
        const phase=(t+(s<0?.5:0))%1;
        const lift=T.MathUtils.smoothstep(phase,.01,.20)*(1-T.MathUtils.smoothstep(phase,.235,.495));
        const a=.15+2.24*lift;
        upper=V(s*.145,-1,.035+.083*lift+.56*lift*faultAmt);
        fore=V(.05*s,-Math.cos(a),Math.sin(a));
      }else if(press){
        collarMove(h,.035+.35*q,.084*(1-q));
        const a=.89+2.07*q;
        upper=V(s*.58*Math.sin(a),-Math.cos(a),.815*Math.sin(a));
        fore=V(-s*(.018+.121*q),1,.065-.15*q);
      }else{
        collarMove(h,.103*q,.047*q);
        const a=.135+1.445*q,b=a-.15*q;
        upper=V(s*Math.sin(a),-Math.cos(a),.135*q);
        fore=V(s*Math.sin(b),-Math.cos(b),.12+.18*q);
        palm=V(-s*Math.cos(b),-Math.sin(b),0);
      }
      aim(side+'Arm',side+'ForeArm',upper);
      orientSegment(side+'ForeArm',side+'Hand',fore,palm);
      orientSegment(side+'Hand',side+'HandMiddle1',fore,palm);
      closeFist(h,palm);
    }
    applyFault();model.updateMatrixWorld(true);
  }
  function curl(t){
    const [lift,hold]=MOTIONS.dbcurl.phases;
    const q=t<lift.b?T.MathUtils.smoothstep(t,0,lift.b):1-T.MathUtils.smoothstep(t,hold.b,1);
    const breath=Math.sin(2*Math.PI*t);
    const up=V(0,1,.009-.012*q+.004*breath).normalize();
    rootAt(V(0,.936,-.045-.012*Math.sin(Math.PI*q)),V(0,1,0));
    spinePitch(Math.atan2(up.z,up.y),.018*q);
    for(const f of feet){
      f.target.set(f.s*.145,.074,-.048);
      solve(f,f.target,V(.13*f.s,0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(0,1,0),f.s*.10).multiply(f.footQ));
    }
    for(const h of hands){
      const side=h.side, elbow=.055+.123*q*q+.62*q*faultAmt, angle=lerp(.23,2.31,q)+elbow-.51*q*faultAmt;
      aim(side+'Arm',side+'ForeArm',V(h.s*.17,-Math.cos(elbow),Math.sin(elbow)));
      const fore=V(h.s*(.07-.14*q),-Math.cos(angle),Math.sin(angle)).normalize();
      // Roll the palm toward the shoulder around the forearm, keeping the wrist neutral.
      const roll=.33+1.08*T.MathUtils.smoothstep(q,0,.68);
      const palm=V(-h.s*Math.cos(roll),Math.sin(angle)*Math.sin(roll),Math.cos(angle)*Math.sin(roll));
      orientSegment(side+'ForeArm',side+'Hand',fore,palm);
      orientSegment(side+'Hand',side+'HandMiddle1',fore,palm);
      closeFist(h,palm);
    }
    model.updateMatrixWorld(true);
  }
  // Keep floor contacts in model space instead of inferring them from 2D keyframes.
  function floorHand(h,dir=V(0,.083,1)){
    orientSegment(h.side+'Hand',h.side+'HandMiddle1',dir,V(0,-1,0));
    // The thumb in the relaxed bind pose points below a planted palm.
    for(const j of [1,2])aim(h.side+'HandThumb'+j,h.side+'HandThumb'+(j+1),V(-h.s*.84,-.075,.66));
  }
  function burpee(t){
    // Plant wrists before the feet leave, and release only after the feet return.
    const ss=T.MathUtils.smoothstep,down=ss(t,.01,.225)-ss(t,.655,.814);
    const back=ss(t,.225,.395)-ss(t,.465,.655);
    const air=ss(t,.79,.863)-ss(t,.863,.945);
    const land=ss(t,.929,.964)-ss(t,.964,1);
    const jump=ss(t,.668,.85)-ss(t,.85,1);
    const pass=Math.sin(Math.PI*back),hip=.94-.577*down+.043*back+.108*pass+.14*air-.073*land;
    const angle=1.23*down+.109*back+.215*pass+.09*land;
    const up=V(0,Math.cos(angle),Math.sin(angle));
    rootAt(V(0,hip,-.265*down-.074*back),up);torso(up);
    for(const f of feet){
      const y=.074+.125*back+.127*pass+.14*air;
      f.target.set(f.s*(.158-.045*back),y,-.048-1.162*back);
      solve(f,f.target,V(f.s*(.3-.22*back),-back,1-.72*back),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),.92*back+.68*pass).multiply(f.footQ));
    }
    for(const h of hands){
      // Raise from the pitched chest frame. An absolute world rotation
      // would snap the clavicle upright as the hands leave the floor.
      const collar=bones[h.side+'Shoulder'];
      const lift=new T.Quaternion().setFromAxisAngle(V(0,0,1),h.s*.26*jump);
      rotateWorld(collar,lift.multiply(collar.getWorldQuaternion(new T.Quaternion())));
      const a=.13+2.78*jump;
      const target=world(h.upper).add(V(h.s*.054,-.516*Math.cos(a),.516*Math.sin(a)));
      const plant=ss(down,.03,1);
      const contact=V(h.s*.244,.032,.167);
      if(t>.655 && t<.814){
        // Release by swinging from the planted direction. Interpolating
        // distant world targets pushed the elbow through full extension.
        const shoulder=world(h.upper),offset=contact.sub(shoulder);
        const release=ss(t,.655,.746);
        const start=Math.atan2(offset.z,-offset.y);
        const angle=lerp(start,a,release);
        const maxReach=Math.min(.516,h.L1+h.L2-.013);
        const radius=lerp(Math.min(maxReach,Math.hypot(offset.y,offset.z)),maxReach,release);
        target.copy(shoulder).add(V(lerp(offset.x,h.s*.054,release),
          -radius*Math.cos(angle),radius*Math.sin(angle)));
      }else target.lerp(contact,plant);
      solve(h,target,V(h.s*.55,-.9*Math.sin(a),-Math.cos(a)),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const dir=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,-.86*plant);
      orientSegment(h.side+'ForeArm',h.side+'Hand',dir,palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',dir,palm);
      const neutral=h.end.getWorldQuaternion(new T.Quaternion());
      floorHand(h);
      const flat=h.end.getWorldQuaternion(new T.Quaternion());
      rotateWorld(h.end,neutral.slerp(flat,ss(plant,0,.75)));
    }
  }
  function proneRaise(t){
    const lift=T.MathUtils.smoothstep(Math.min(t,1-t),.04,.32);
    const up=V(0,.014+.185*lift,1).normalize();
    rootAt(V(0,.128,0),V(0,0,1));torso(up);
    for(const f of feet){
      aim(f.side+'UpLeg',f.side+'Leg',V(f.s*.035,-.09+.246*lift,-1));
      aim(f.side+'Leg',f.side+'Foot',V(0,.014+.17*lift,-1));
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),2.41).multiply(f.footQ));
    }
    for(const h of hands){
      const dir=V(0,-.185+.388*lift,1).normalize();
      aim(h.side+'Arm',h.side+'ForeArm',dir);
      aim(h.side+'ForeArm',h.side+'Hand',dir);
      floorHand(h,V(0,.08+.116*lift,1));
    }
    model.updateMatrixWorld(true);
    let min=Infinity;
    for(const {mesh,indices} of floorSamples)for(const i of indices)min=Math.min(min,mesh.getVertexPosition(i,V()).applyMatrix4(mesh.matrixWorld).y);
    rootAt(V(0,.131-min,0),V(0,0,1));
  }
  function rowSupport(t){
    // The plate radius is in metres. The wrist sits above the grip centre.
    const radius=hands[0].end.children.find(o=>o.userData.rowRadius!=null)?.userData.rowRadius?? .046;
    const wrist=.117+radius,hip=.478+radius*.61,up=V(0,(hip-.199)/.84,1).normalize();
    rootAt(V(0,hip,0),up);torso(up);
    for(const f of feet){
      f.target.set(f.s*.311,.199,-Math.sqrt((f.L1+f.L2-.002)**2-(hip+.009-.199)**2-.198**2));
      solve(f,f.target,V(0,-1,.1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),.92).multiply(f.footQ));
    }
    for(const h of hands){
      const pull=Math.max(0,h.s*Math.sin(2*Math.PI*t))**2;
      const start=world(h.upper).add(V(h.s*.035,0,0));
      if(pull){
        const collar=bones[h.side+'Shoulder'];
        const retract=new T.Quaternion().setFromAxisAngle(V(0,0,1),h.s*.135*pull);
        rotateWorld(collar,retract.multiply(collar.getWorldQuaternion(new T.Quaternion())));
      }
      start.y=wrist;
      const end=world(h.upper).add(V(h.s*.093,-.094,-.29));
      h.target.copy(start.lerp(end,pull));
      solve(h,h.target,V(h.s*.27,.28,-1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,0,0);
      const grip=V(0,-1,0).lerp(fore,pull).normalize();
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',grip,palm);closeFist(h,palm);
    }
  }
  function hipHand(h){
    const target=world(bones.Hips).add(V(h.s*.19,.15,.022));
    solve(h,target,V(h.s,0,-.35),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
    const fore=world(h.end).sub(world(h.lower)).normalize(),palm=V(-h.s,-.3,0);
    orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);
    orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);relaxDigits(h,palm,.09);
  }
  function standingCycle(t){
    const phase=t*2%1,s=(t<.5)!==flipped?1:-1,ss=T.MathUtils.smoothstep;
    const arc=Math.sin(Math.PI*phase)**2;
    const reverse=exercise==='dbrevlunge',lunge=exercise==='lunge'||reverse,bend=exercise==='sidebend',butt=exercise==='buttkick';
    const step=ss(Math.min(phase,1-phase),.015,.255);
    const low=ss(Math.min(phase,1-phase),.25,.46);
    const lift=ss(Math.min(phase,1-phase),.08,.45);
    const reach=ss(Math.min(phase,1-phase),0,.36);
    const lean=bend?ss(Math.min(phase,1-phase),.15,.34):0;
    const tilt=bend?-.33*s*lean:lunge||butt?0:-s*.08*lift;
    const up=V(Math.sin(tilt),Math.cos(tilt),lunge? .10*low:0).normalize();
    // Transfer weight before the free foot leaves the ground. The stepping
    // leg switches in a reverse lunge, the front leg still receives the load.
    const balance=ss(Math.min(phase,1-phase),0,.18);
    const transfer=ss(Math.min(phase,1-phase),0,.12);
    const shift=reverse?.060*transfer:-.061*transfer*(1-step)+.029*low;
    const x=bend?s*.042*lean:lunge?s*shift:-s*(butt?.075*arc:.096*balance);
    const z=lunge?((reverse?-.48:.45)*step+.13*low*faultAmt):0;
    const y=lunge? .946-.139*step-.274*low:butt? .932+.019*arc:.945-.009*balance;
    rootAt(V(x,y,z),V(0,1,0));torso(up,up);
    if(butt)chestDrive(up,.034*arc,-.105*s*arc,.8);
    if(lunge)chestDrive(up,.059*low,.047*s*step,.8);
    for(const f of feet){
      const main=f.s===s,heel=lunge&&!main?step:0;
      const fwd=lunge&&(reverse?!main:main)?step:0;
      const stride=Math.sin(Math.PI*fwd);
      const pos=V(f.s*.138,.074+.095*stride**.72,-.048+(reverse?-.93:.93)*fwd);
      if(heel)pos.add(toePivot(.60*heel));
      if(!bend&&!lunge&&main){
        const rotation=(butt?2.08*arc:.64*lift);
        const hip=world(f.upper);
        const goal=butt?hip.add(V(0,-f.L1-f.L2*Math.cos(rotation),-f.L2*Math.sin(rotation))):
          hip.add(V(s*.885*Math.sin(rotation),-.885*Math.cos(rotation),-.03));
        // Lift before sweeping out, then place the foot back on its mark.
        const progress=butt?arc:lift;
        pos.lerp(goal,ss(progress,.055,.32));
        pos.y=Math.max(.074+(butt?.088:.034)*ss(progress,0,.38),pos.y);
      }
      solve(f,pos,V(f.s*.09,0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      const roll=butt&&main?1.75*arc*arc:.60*heel;
      const toe=new T.Quaternion().setFromAxisAngle(V(1,0,0),roll);
      if(main&&!butt&&!lunge&&!bend)toe.setFromAxisAngle(V(0,0,1),s*.64*lift);
      rotateWorld(f.foot,toe.multiply(f.footQ));
    }
    for(const h of hands){
      if(reverse){
        const dir=V(h.s*.025,-1,.09),palm=V(-h.s,0,0);
        aim(h.side+'Arm',h.side+'ForeArm',V(h.s*.16,-1,-.035));
        orientSegment(h.side+'ForeArm',h.side+'Hand',dir,palm);
        orientSegment(h.side+'Hand',h.side+'HandMiddle1',dir,palm);
        closeFist(h,palm);continue;
      }
      if(butt){
        const a=.1+s*h.s*.55*arc,dir=V(0,-Math.cos(a+1.46),Math.sin(a+1.46)),palm=V(-h.s,0,0);
        aim(h.side+'Arm',h.side+'ForeArm',V(h.s*.13,-Math.cos(a),Math.sin(a)));
        orientSegment(h.side+'ForeArm',h.side+'Hand',dir,palm);
        orientSegment(h.side+'Hand',h.side+'HandMiddle1',dir,palm);closeFist(h,palm);continue;
      }
      if(!bend||h.s!==s||reach===0){hipHand(h);continue;}
      // Sweep through the outside of the body, blending from the hip pose.
      hipHand(h);
      const baseArm=world(h.lower).sub(world(h.upper)).normalize();
      const baseFore=world(h.end).sub(world(h.lower)).normalize();
      const a=lerp(Math.atan2(s*baseArm.x,-baseArm.y),3.02,reach)+.32*lean;
      const b=lerp(Math.atan2(s*baseFore.x,-baseFore.y),3.17,reach)+.32*lean;
      // Rotate the original hip-hand normal with the reaching forearm before
      // opening the palm, so the guide never runs along the forearm.
      const swing=b-Math.atan2(s*baseFore.x,-baseFore.y);
      const palm=V(-s,-.3,0);
      palm.addScaledVector(baseFore,-palm.dot(baseFore)).normalize();
      const fore=V(s*Math.sin(b),-Math.cos(b),lerp(baseFore.z,.06,reach)).normalize();
      palm.applyAxisAngle(V(0,0,1),s*swing);
      palm.applyQuaternion(new T.Quaternion().setFromUnitVectors(
        baseFore.applyAxisAngle(V(0,0,1),s*swing),fore));
      const open=V(0,0,1).addScaledVector(fore,-fore.z).normalize();
      const roll=Math.atan2(fore.dot(palm.clone().cross(open)),palm.dot(open));
      palm.applyAxisAngle(fore,roll*T.MathUtils.smoothstep(reach,0,.95));
      aim(h.side+'Arm',h.side+'ForeArm',V(s*Math.sin(a),-Math.cos(a),lerp(baseArm.z,.04,reach)));
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);relaxDigits(h,palm,.09);
    }
  }
  function sideSupport(){
    const sign=flipped?-1:1;
    const up=V(sign,.287,0).normalize(),frame=new T.Quaternion().setFromUnitVectors(V(0,1,0),up);
    rootAt(V(0,.366,0),up);torso(up);
    for(const f of feet){
      const d=up.clone().negate().add(V(0,sign*f.s*.071,0));
      aimInFrame(f.side+'UpLeg',f.side+'Leg',d.clone().add(V(0,0,.033)),frame);
      aimInFrame(f.side+'Leg',f.side+'Foot',d.clone().add(V(0,0,-.033)),frame);
      rotateWorld(f.foot,frame.clone().multiply(f.footQ));
    }
    for(const h of hands){
      const support=sign*h.s>0;
      aimInFrame(h.side+'Arm',h.side+'ForeArm',V(0,-sign*h.s,0),frame);
      const fore=support?V(0,-.05,1):V(0,1,0);
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,support?V(0,-1,0):V(0,0,1));
      if(support)floorHand(h);
      else orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,V(0,0,1));
    }
  }
  function birdDog(t){
    const cycle=t*2,phase=cycle%1,side=cycle<1?-1:1;
    const k=T.MathUtils.smoothstep(Math.min(phase,1-phase),.035,.29);
    const up=V(0,.174,1).normalize();
    rootAt(V(0,.465,0),up);torso(up);
    for(const f of feet){
      const reach=f.s===side?0:k;
      const a=reach*1.56;
      aim(f.side+'UpLeg',f.side+'Leg',V(0,-Math.cos(a),-Math.sin(a)));
      const b=.032+.37*(1-reach)+.136*Math.sin(Math.PI*reach);
      aim(f.side+'Leg',f.side+'Foot',V(0,Math.sin(b),-Math.cos(b)));
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),1.07+.22*reach).multiply(f.footQ));
    }
    for(const h of hands){
      const reach=h.s===side?k:0;
      // Only the free shoulder follows the reach. The other palm stays fixed.
      if(reach){
        const collar=bones[h.side+'Shoulder'];
        const glide=new T.Quaternion().setFromAxisAngle(V(0,1,0),-h.s*.142*reach);
        rotateWorld(collar,glide.multiply(collar.getWorldQuaternion(new T.Quaternion())));
      }
      const a=reach*1.61,fore=V(0,-Math.cos(a+.064),Math.sin(a+.064));
      aim(h.side+'Arm',h.side+'ForeArm',V(h.s*.025,-Math.cos(a-.064),Math.sin(a-.064)));
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,V(0,-Math.sin(a+.064),-Math.cos(a+.064)));
      floorHand(h,V(0,.083+.03*reach,1));
    }
  }
  function overheadExtension(t){
    // Shared handle stays centred, with both elbows outside the head.
    const a=.12+1.98*strengthDepth(t);
    const finger=V(0,Math.cos(a),-Math.sin(a)),palm=finger.clone().cross(V(1,0,0)).normalize();
    for(const h of hands){
      const upper=V(-h.s*.048,Math.sqrt(h.L1**2-.048**2-.018**2),-.018);
      aim(h.side+'Arm',h.side+'ForeArm',upper);
      const x=h.s*.045-world(h.lower).x;
      const fore=finger.clone().multiplyScalar(Math.sqrt(h.L2**2-x*x));fore.x=x;
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);
      orientSegment(h.side+'Hand',h.side+'HandMiddle1',finger,palm);
      closeFist(h,palm);
    }
  }
  function plankPress(q,t=0){
    const plank=exercise==='plank',diamond=exercise==='diamond',climber=exercise==='climber';

    // Anchor the toes. Derive hip travel from the leg length and inclination.
    const ankle=.199,hipY=plank? .263:lerp(diamond? .385:.406,.216,q),sag=(climber?-.065:.062)*faultAmt;
    const up=V(0,(hipY-ankle)/.875,1).normalize();
    rootAt(V(0,hipY,0),up);
    const a=world(feet[0].upper),length=Math.min(...feet.map(f=>f.L1+f.L2))-.0002;
    const z=-1.21+Math.sqrt(length**2-(a.y-ankle)**2-(a.x+.10)**2)-a.z;
    if(sag)up.applyAxisAngle(V(1,0,0),-Math.atan2(sag,.52));
    rootAt(V(0,hipY-sag,z+sag*.3),up);
    torso(up,up);
    if(climber){
      const knee=Math.cos(2*Math.PI*t);
      chestDrive(up,.079*knee*knee,.048*knee*Math.abs(knee),.6);
    }
    for(const f of feet){
      const drive=climber?Math.max(0,f.s*Math.cos(2*Math.PI*t))**2:0;
      if(climber){
        // Use a continuous hip arc so the knee passes beside the torso, above the floor.
        const a=.267+2.54*drive,spread=.54*Math.sin(Math.PI*drive)-.015*(1-drive);
        const leg=V(f.s*spread,-Math.cos(spread)*Math.sin(a),-Math.cos(spread)*Math.cos(a));
        aim(f.side+'UpLeg',f.side+'Leg',leg);
        const knee=world(f.lower),dy=ankle+.04*drive-knee.y,dx=f.s*(.10+.06*drive)-knee.x;
        aim(f.side+'Leg',f.side+'Foot',V(dx,dy,-Math.sqrt(Math.max(.001,f.L2**2-dx**2-dy**2))));
        rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),.92).multiply(f.footQ));
        continue;
      }
      f.target.set(f.s*.10,ankle,-1.21);

      solve(f,f.target,V(f.s*.06,-1,.36),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(1,0,0),.92).multiply(f.footQ));
    }
    for(const h of hands){
      if(plank){
        aim(h.side+'Arm',h.side+'ForeArm',V(h.s*.025,-1,0));
        aim(h.side+'ForeArm',h.side+'Hand',V(-h.s*.16,-.068+.014*faultAmt,1));
        floorHand(h);continue;
      }
      if(!climber){
        // Scapular glide while the wrists stay planted.
        const shoulder=bones[h.side+'Shoulder'];
        const glide=new T.Quaternion().setFromAxisAngle(V(0,0,1),h.s*(.128*q-.068));
        rotateWorld(shoulder,glide.multiply(shoulder.getWorldQuaternion(new T.Quaternion())));
      }
      h.target.set(h.s*(diamond? .093:climber? .205:.292),.031,diamond? .04:climber? .115:.005);
      solve(h,h.target,V(h.s*(diamond? .24:.69-.14*q),0,-1),h.side+'Arm',h.side+'ForeArm',h.side+'Hand');
      floorHand(h,V(h.s*(diamond?-.34:.085),.083,1));
    }
  }
  const openFingers=Object.fromEntries(hands.map(({side})=>[side,
    ['index','middle','ring','pinky'].map(name=>[1,2,3].map(i=>
      [...rest.keys()].find(b=>b.name===name+'_0'+i+(side==='Left'?'_l':'_r'))))
  ]));
  function openHand(side,s,fore,palm){
    // Keep the digits together and almost straight, including on the downstroke.
    const across=fore.clone().cross(palm).multiplyScalar(-s);
    const fingerBones=openFingers[side];
    for(const [i,chain] of fingerBones.entries()){
      for(let j=0;j<2;j++){
        const bone=chain[j],dir=world(chain[j+1]).sub(world(bone)).normalize();
        const curl=exercise==='armcircle' ? .018+.009*i : 0;
        const target=fore.clone().addScaledVector(palm,.023+.047*j+.013*i+curl*(1+j)).addScaledVector(across,(1.5-i)*.032).normalize();
        const q=new T.Quaternion().setFromUnitVectors(dir,target);
        rotateWorld(bone,q.multiply(bone.getWorldQuaternion(new T.Quaternion())));
      }
    }
    aim(side+'HandThumb1',side+'HandThumb2',fore.clone().addScaledVector(across,.42).addScaledVector(palm,.22));
    aim(side+'HandThumb2',side+'HandThumb3',fore.clone().addScaledVector(across,.20).addScaledVector(palm,.11));
  }
  // Low-impact step jack: each half-cycle starts and ends with both
  // feet together. The supporting ankle stays fixed through the entire step.
  function stepJack(t){
    const phase=(2*t)%1,side=(t<.5)!==flipped?1:-1;
    const u=Math.min(phase,1-phase),smooth=T.MathUtils.smoothstep;
    const step=smooth(u,.052,.45),air=Math.sin(Math.PI*step);
    const open=.5-.5*Math.cos(phase*2*Math.PI);
    const load=smooth(u,.0,.175);
    const x=side*(-.060*load+.122*smooth(u,.20,.48));
    const y=.943-.039*step-.006*air;
    rootAt(V(x,y,-.035-.019*step),V(0,1,0));
    spinePitch(.017+.032*open,.01);
    for(const f of feet){
      const moving=f.s===side;
      f.target.set(f.s*(.092+(moving ? .318*step:0)),.074+(moving ? .042*air:0),-.048);
      solve(f,f.target,V(f.s*(.06+(moving ? .23*step:0)),0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
      rotateWorld(f.foot,f.footQ);
    }
    // Elevate both clavicles progressively. Keep the arm sweep slightly
    // forward of the frontal plane, without forcing the neck to follow.
    const a=.14+2.77*open,foreAngle=a+.055-.06*Math.sin(2*Math.PI*phase);
    for(const h of hands){
      const {s,side:name}=h;
      collarMove(h,.06*open+.205*smooth(open,.18,1),.065*Math.sin(a));
      const upper=V(s*Math.sin(a),-Math.cos(a),.18*Math.sin(a));
      const fore=V(s*Math.sin(foreAngle),-Math.cos(foreAngle),.09+.185*Math.sin(foreAngle)).normalize();
      const palm=V(0,0,1);
      aim(name+'Arm',name+'ForeArm',upper);
      orientSegment(name+'ForeArm',name+'Hand',fore,palm);
      orientSegment(name+'Hand',name+'HandMiddle1',fore,palm);
      relaxDigits(h,palm,.155-.073*open);
    }
    model.updateMatrixWorld(true);
  }
  // Transport the palm guide back across the bend. Reorient only the
  // upper arm about its axis, preserving the solved wrist and grip in world space.
  const coupledArms=new Set(['skihop','dbtricep','bicycle','dbpress','dbbridge',
    'chinup','scappull','invertedrow','burpee','sidebend','pullup','stepjack','jack','dbrdl','birddog','sideplank','dbcurl','dbgoblet']);
  const alignedArms=new Set(['invertedrow','jack','stepjack','dbrdl','birddog','sideplank','chinup','dbcurl','dbgoblet','sidebend']);
  const clearanceAngles={dbfarmer:.145,dbcalf:.10,dbrevlunge:.16,dbhammer:.09,dbcurl:.18,dbrow:.19,dbrdl:.16};
  function pose(t){
    poseBody(t);
    // Abduct about the shoulder, preserving elbow flexion and the wrist frame.
    const spread=clearanceAngles[exercise];
    if(spread){
      const axis=V(0,0,1);
      if(exercise==='dbfarmer')axis.applyAxisAngle(V(0,1,0),carryPath(t*10.8).yaw);
      for(const h of hands){
        const turn=new T.Quaternion().setFromAxisAngle(axis,h.s*spread);
        rotateWorld(h.upper,turn.multiply(h.upper.getWorldQuaternion(new T.Quaternion())));
      }
    }
    // Small world-space gaze adjustments on upright movements only.
    // Leave the neck base, floor contacts and fixed-gaze drills untouched.
    let nod=0;
    if(exercise==='burpee')nod=-.11*(T.MathUtils.smoothstep(t,.015,.23)-T.MathUtils.smoothstep(t,.66,.83));
    if(exercise==='dbpress'||exercise==='dblateral')nod=.026*liftAt(t);
    if(exercise==='dbcurl')nod=.036*(1-Math.cos(2*Math.PI*t));
    if(nod){
      const head=bones.Head;
      rotateWorld(head,new T.Quaternion().setFromAxisAngle(V(1,0,0),nod).multiply(head.getWorldQuaternion(new T.Quaternion())));
    }
    if(!coupledArms.has(exercise))return;
    for(const h of hands){
      const upper=world(h.lower).sub(world(h.upper)).normalize();
      const fore=world(h.end).sub(world(h.lower)).normalize();
      const q=h.lower.getWorldQuaternion(new T.Quaternion());
      const delta=q.clone().multiply(rest.get(h.lower).wq.clone().invert());
      if(alignedArms.has(exercise)){
        const aligned=axis(h.side+'Arm',h.side+'ForeArm').applyQuaternion(delta);
        const swing=new T.Quaternion().setFromUnitVectors(aligned,upper);
        // Share supination between the upper and lower arm without turning the grip.
        const roll=exercise==='chinup'?h.s*1.55*T.MathUtils.smoothstep(upper.y,-.5,.80):0;
        const grip=roll?h.end.getWorldQuaternion(new T.Quaternion()):null;
        if(roll){
          swing.premultiply(new T.Quaternion().setFromAxisAngle(upper,roll));
          q.premultiply(new T.Quaternion().setFromAxisAngle(fore,.39*roll));
        }
        rotateWorld(h.upper,swing.multiply(delta).multiply(rest.get(h.upper).wq));
        rotateWorld(h.lower,q);
        if(grip)rotateWorld(h.end,grip);
        continue;
      }
      const guide=handNormals[h.side].clone().applyQuaternion(delta);
      guide.addScaledVector(fore,-guide.dot(fore)).normalize();
      guide.applyQuaternion(new T.Quaternion().setFromUnitVectors(fore,upper));
      // Split overhead roll with the clavicle instead of folding the deltoid.
      const roll=exercise==='dbpress' ? .97+.7*upper.y:
        exercise==='dbtricep'?-.53:
        exercise==='burpee'?1.18*T.MathUtils.smoothstep(upper.y,-.55,.96):0;
      guide.applyAxisAngle(upper,h.s*roll);
      orientSegment(h.side+'Arm',h.side+'ForeArm',upper,guide);
      rotateWorld(h.lower,q);
    }
  }
  function poseBody(t){const q=exercise==='squat'||exercise==='pushup'?repDepth(t):depthAt(t);
    for(const [b,r] of rest){b.position.copy(r.p);b.quaternion.copy(r.q);}model.updateMatrixWorld(true);
    if(['widepush','inclinepush','declinepush','pikepush','kneepush'].includes(exercise)){pushVariant(strengthDepth(t));return;}
    if(exercise==='bulgarian'||exercise==='sumosquat'){splitOrSumo(strengthDepth(t));return;}
    if(exercise==='singlecalf'){oneCalf(liftAt(t));return;}
    if(exercise==='singlebridge'){oneBridge(t);return;}
    if(exercise==='chinup'||exercise==='scappull'){pullUp(t);return;}
    if(exercise==='invertedrow'){lowRow(liftAt(t));return;}
    if(exercise==='stepjack'){stepJack(t);return;}
    if(exercise==='superman'||exercise==='burpee'||exercise==='dbrenegade'){
      if(exercise==='burpee')burpee(t);
      else if(exercise==='superman')proneRaise(t);
      else rowSupport(t);
      model.updateMatrixWorld(true);return;
    }
    if(['sidebend','sideleg','buttkick','lunge','dbrevlunge'].includes(exercise)){
      standingCycle(t);model.updateMatrixWorld(true);return;
    }
    if(['plank','climber','diamond','sideplank','birddog'].includes(exercise)){
      if(exercise==='birddog')birdDog(t);
      else if(exercise==='sideplank')sideSupport();
      else plankPress(exercise==='diamond'?strengthDepth(t):0,t);
      model.updateMatrixWorld(true);return;
    }
    if(['dbhammer','dbpress','dblateral'].includes(exercise)){standingWeights(t);return;}
    if(exercise==='dbcurl'){curl(t);return;}
    if(['dbfarmer','dbgoblet','dbrdl'].includes(exercise)){referencedStrength(t);return;}
    if(!['squat','pushup','lunge','jack','armcircle','kickclap'].includes(exercise)){retarget(t);applyFault();secondaryHead(t);model.updateMatrixWorld(true);return;}
    if(exercise==='armcircle'){
      // Move both arms around a shoulder-height cone. The elbow flexes toward
      // the front of the body throughout, rather than reversing at the bottom.
      const a=2*Math.PI*t,up=V(0,1,0);
      const f0=feet[0],hp=rest.get(f0.upper).wp,rootRest=rest.get(bones.Hips).wp;
      const dx=.175-Math.abs(hp.x),dz=-.048-(hp.z-rootRest.z);
      const y=.074+Math.sqrt((f0.L1+f0.L2-.007)**2-dx*dx-dz*dz)-(hp.y-rootRest.y);
      // Preserve the authored thoracic and cervical curves. Aligning every
      // spine segment with world up pulled the head behind the shoulder line.
      rootAt(V(0,y,0),up);
      const rise=Math.cos(a),sweep=Math.sin(a);
      for(const f of feet){
        const {side,s}=f;
        f.target.set(s*.175,.074,-.048);
        solve(f,f.target,V(s*.12,0,1),side+'UpLeg',side+'Leg',side+'Foot');
        rotateWorld(f.foot,f.footQ);
        // The clavicle carries part of the reach before the upper arm rotates.
        const shoulder=bones[side+'Shoulder'];
        const glide=new T.Quaternion().setFromEuler(new T.Euler(0,-s*(.02+.112*sweep),s*(.095+.067*rise),'YZX'));
        rotateWorld(shoulder,glide.multiply(rest.get(shoulder).wq));
        const reach=V(s*Math.sqrt(1-.422**2),.422*rise,.422*sweep);
        reach.applyAxisAngle(up,-s*.115);
        // Small tangential lag keeps the elbow soft throughout the circle.
        const bend=V(0,-.012+.022*Math.sin(a),.052-.022*Math.cos(a));
        const upper=reach.clone().sub(bend).normalize(),fore=reach.clone().add(bend).normalize();
        aim(side+'Arm',side+'ForeArm',upper);
        const palm=V(0,-1,0).addScaledVector(fore,fore.y).normalize();
        orientSegment(side+'ForeArm',side+'Hand',fore,palm);
        orientSegment(side+'Hand',side+'HandMiddle1',fore,palm);
        openHand(side,s,fore,palm);
      }
    }else if(exercise==='kickclap'){
      // One kick per half loop. Weight shifts over the bent standing leg first, the kicking leg
      // swings almost straight from the hip to waist height, the trunk curls slightly forward, and the
      // arms sweep down from overhead so the hands clap above the knee at the kick peak.
      const ss=x=>{x=T.MathUtils.clamp(x,0,1);return x*x*x*(x*(x*6-15)+10);};
      const h=(t%.5)/.5,kickSide=(t<.5)!==flipped?-1:1;
      const prof=x=>x<.40?ss((x-.06)/.34):x<.52?1:ss(1-(x-.52)/.38);// up, brief peak hold, controlled lowering
      const k=prof(h),ka=Math.sin(Math.PI*h)**2;// arms use the whole half loop so the sweep stays smooth// arms trail slightly so the clap lands on the peak
      const shift=Math.sin(Math.PI*h),f0=feet[0],hp=rest.get(f0.upper).wp,rootRest=rest.get(bones.Hips).wp;
      const stance=.115,dx=stance-Math.abs(hp.x),dz=-.048-(hp.z-rootRest.z);
      const y0=.074+Math.sqrt((f0.L1+f0.L2-.008)**2-dx*dx-dz*dz)-(hp.y-rootRest.y);
      const lean=.13*ka,up=V(-kickSide*.035*shift,Math.cos(lean),Math.sin(lean)).normalize();// small crunch toward the knee as the arms descend
      const root=V(-kickSide*.040*shift,y0-.022*shift-.018*k,-.01*k);rootAt(root,up);torso(up,V(0,1,.12*ka).normalize());
      for(const f of feet){
        const G=V(f.s*stance,.074,-.048);
        if(f.s!==kickSide){f.target.copy(G);solve(f,f.target,V(f.s*.15,0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');rotateWorld(f.foot,f.footQ);continue;}// standing foot flat and straight
        const H=world(f.upper),Lm=f.L1+f.L2,th=1.30*k,reach=Lm*(.985-.07*Math.sin(Math.PI*k));
        const K=H.clone().add(V(f.s*.02*k,-Math.cos(th)*reach,Math.sin(th)*reach));
        const lift=ss(k*4);f.target.copy(G).lerp(K,lift);f.target.y=Math.max(f.target.y,.074+.069*Math.sin(Math.PI*lift));
        solve(f,f.target,V(f.s*.15*(1-lift),.15*lift,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
        // Ankle follows the shin (rest foot-to-shin angle kept), relaxing into ~12° of plantarflexion at the top;
        // blended from the flat floor pose as the foot peels off so it never twists or bends back through the shin.
        model.updateMatrixWorld(true);
        const restShin=rest.get(f.foot).wp.clone().sub(rest.get(f.lower).wp).normalize(),shin=world(f.foot).sub(world(f.lower)).normalize();
        const follow=new T.Quaternion().setFromUnitVectors(restShin,shin),lateral=V(1,0,0);
        const relaxed=new T.Quaternion().setFromAxisAngle(lateral,-.30*k).multiply(follow).multiply(f.footQ);
        rotateWorld(f.foot,f.footQ.clone().slerp(relaxed,ss(k*2.5)));
      }
      model.updateMatrixWorld(true);
      // Sweep above the raised knee. Prescribe a soft elbow throughout the
      // arc so an unreachable wrist target cannot lock or flip the elbow.
      const knee=world(feet.find(f=>f.s===kickSide).lower);
      for(const {side,s,L1,L2} of hands){
        collarMove({side,s},.32*(1-ka)**2,.065+.10*ka);
        const shoulder=world(bones[side+'Arm']);
        const angle=lerp(.06,Math.atan2(knee.z+.12-shoulder.z,knee.y+.265-shoulder.y),ka);
        const bend=.13+.12*ka;
        const wristX=lerp(shoulder.x+s*.06,root.x+s*.040,ka);
        const foreX=s*lerp(.03,-.25,ka);
        const upperX=(wristX-shoulder.x-L2*foreX)/L1;
        const direction=(x,a)=>V(x,Math.sqrt(1-x*x)*Math.cos(a),Math.sqrt(1-x*x)*Math.sin(a));
        const upper=direction(upperX,angle+bend),fore=direction(foreX,angle-bend);
        const palm=V(-s,0,0),finger=direction(foreX*(1-.64*ka),angle-bend);
        // Spread the overhead twist across the upper arm and forearm.
        // Return to facing palms before contact.
        const turn=s*(1-ka)**2;
        orientSegment(side+'Arm',side+'ForeArm',upper,palm.clone().applyAxisAngle(upper,2.15*turn));
        palm.applyAxisAngle(fore,1.38*turn);
        orientSegment(side+'ForeArm',side+'Hand',fore,palm);
        orientSegment(side+'Hand',side+'HandMiddle1',finger,palm);
        openHand(side,s,finger,palm);
      }
      model.updateMatrixWorld(true);raiseAboveFloor(root,up);
    }else if(exercise==='pushup'){
      plankPress(q);
    }else if(exercise==='jack'){
      // Hold each stance through compression, then travel only in flight.
      const ph=t*2%1,air=T.MathUtils.smoothstep(ph,.32,.68);
      const open=t%1<.5?air:1-air,footX=lerp(.11,.33,open),dx=footX-.09;
      const armOpen=.5-.5*Math.cos(2*Math.PI*(t-.035));
      const flight=T.MathUtils.clamp((ph-.32)/.36,0,1);
      const hop=.47*flight*(1-flight);
      // Ankles stay planted during compression and the next push-off.
      const contact=ph<.32?ph+.32:ph-.68;
      const land=contact<0?0:.066*(contact<.16?
        1-(1-contact/.16)**3:1-T.MathUtils.smoothstep(contact,.16,.64));
      rootAt(V(0,.074+hop-land+Math.sqrt((Math.min(...feet.map(f=>f.L1+f.L2))-.01)**2-dx*dx)+.005,-.015-.42*land),V(0,1,0));
      spinePitch(land*1.35,.28*land);
      for(const f of feet){
        f.target.set(f.s*footX,.074+hop,-.048);
        solve(f,f.target,V(f.s*(.07+.22*open),0,1),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
        rotateWorld(f.foot,f.footQ);
        const a=lerp(.13,2.96,armOpen),b=a+.08-.068*Math.sin(2*Math.PI*t);
        collarMove(f,.055*armOpen+.21*T.MathUtils.smoothstep(armOpen,.18,1),.071*Math.sin(a));
        aim(f.side+'Arm',f.side+'ForeArm',V(f.s*Math.sin(a),-Math.cos(a),.145*Math.sin(a)));
        aim(f.side+'ForeArm',f.side+'Hand',V(f.s*Math.sin(b),-Math.cos(b),.07+.17*Math.sin(b)));
      }
    }else{
      // Hips initiate the descent. Chest and gaze catch up after the reversal.
      const mid=Math.sin(q*Math.PI),lead=mid*(t<.56 ? .036 : .017);
      const hipDepth=repDepth((t+.012)%1),gaze=repDepth((t+.984)%1);
      const tilt=.033+.493*q+lead;
      const f0=feet[0],hp=rest.get(f0.upper).wp,rootRest=rest.get(bones.Hips).wp;
      const dx=stanceWidth/2-Math.abs(hp.x),dz=-.048-(-.055+hp.z-rootRest.z);
      const startY=.074+Math.sqrt((f0.L1+f0.L2-.008)**2-dx*dx-dz*dz)-(hp.y-rootRest.y);
      rootAt(V(0,lerp(startY,.577,q),lerp(-.055,-.266,hipDepth)-.65*lead),V(0,1,0));
      spinePitch(tilt,.02+.221*gaze+.014*mid);
      for(const f of feet){
        f.target.set(f.s*stanceWidth/2,.074,-.048);
        solve(f,f.target,V(f.s*(.18+.09*q-.42*faultAmt),0,1).normalize(),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');
        rotateWorld(f.foot,new T.Quaternion().setFromAxisAngle(V(0,1,0),f.s*.18).multiply(f.footQ));
      }
      const reach=repDepth((t+.98)%1),raise=.115+1.37*reach+.16*Math.sin(Math.PI*reach);
      for(const h of hands){
        // Forearms follow the shoulder through the change in direction.
        collarMove(h,.026*reach,.112*reach);
        const follow=repDepth((t+.966)%1);
        const bend=raise+.18+.12*mid+.65*(follow-reach);
        aim(h.side+'Arm',h.side+'ForeArm',V(h.s*.085,-Math.cos(raise),Math.sin(raise)));
        aim(h.side+'ForeArm',h.side+'Hand',V(-h.s*(.05+.21*reach),-Math.cos(bend),Math.sin(bend)));
      }
    }
    if(exercise!=='armcircle'&&exercise!=='pushup'&&exercise!=='kickclap')for(const h of hands){
      const fore=world(h.end).sub(world(h.lower)).normalize(),palm=exercise==='jack'?V(0,0,1):V(-h.s,0,0);
      orientSegment(h.side+'ForeArm',h.side+'Hand',fore,palm);orientSegment(h.side+'Hand',h.side+'HandMiddle1',fore,palm);
      if(exercise==='squat')relaxDigits(h,palm,.205-.108*q);else if(exercise==='jack')relaxDigits(h,palm,.145-.047*Math.cos(2*Math.PI*t));
    }
    applyFault();secondaryHead(t);
    model.updateMatrixWorld(true);
  }
  // Common-mistake overlays for retargeted demos (squat/lunge/push-up faults live in their branches).
  function applyFault(){
    if(!faultAmt)return;model.updateMatrixWorld(true);
    const flex=(name,ang)=>{const b=bones[name];rotateWorld(b,new T.Quaternion().setFromAxisAngle(V(1,0,0),ang).multiply(b.getWorldQuaternion(new T.Quaternion())));};
    if(exercise==='dbrow'||exercise==='dbrdl'){flex('Spine1',.28*faultAmt);flex('Spine2',.30*faultAmt);flex('Neck',-.35*faultAmt);}// rounded back, head craned up
    else if(exercise==='dbpress'){flex('Spine',-.16*faultAmt);flex('Spine1',-.20*faultAmt);flex('Neck',.25*faultAmt);}// lumbar arch, chest thrown back
    else if(exercise==='dbgoblet'){// knees cave in at depth: re-solve legs with an inward pole, feet unchanged
      for(const f of feet){const P=world(f.foot),Q=f.foot.getWorldQuaternion(new T.Quaternion()),bend=1-world(f.upper).distanceTo(P)/(f.L1+f.L2);solve(f,P,V(f.s*(.2-.42*Math.min(1,bend*6)*faultAmt),0,1).normalize(),f.side+'UpLeg',f.side+'Leg',f.side+'Foot');rotateWorld(f.foot,Q);}
    }
    model.updateMatrixWorld(true);
  }
  // Secondary motion: the head lags the trunk's vertical velocity a little and breathes slowly on long loops.
  function secondaryHead(t){
    if(['situp','crunch','armcircle','squat','pushup','jack','dbrow','dbtricep'].includes(exercise))return; // Head already follows the procedural torso.
    if(!motionCache.has(exercise))motionCache.set(exercise,createMotion(exercise));
    const m=motionCache.get(exercise),dur=MOTIONS[exercise].duration,dt=.02,a=m.at(t).p[1],b=m.at(t-dt).p[1];
    const vel=(a-b)/(dt*dur);// svg units per second (+ = moving down)
    let pitch=T.MathUtils.clamp(-vel*.0016,-.07,.07);
    const breaths=Math.round(dur/3.2);if(breaths>0)pitch+=.018*Math.sin(2*Math.PI*breaths*t);
    if(Math.abs(pitch)<1e-4)return;
    model.updateMatrixWorld(true);
    const side=V(1,0,0),q=new T.Quaternion().setFromAxisAngle(side,pitch);
    rotateWorld(bones.Head,q.multiply(bones.Head.getWorldQuaternion(new T.Quaternion())));
  }
  // yellow tint over the faulty body part (vertices mostly skinned to bones matching faultRe)
  const faultMasks=new Map();
  function tintFault(o){
    const key=o.uuid+String(faultRe);let mask=faultMasks.get(key);
    if(!mask){const re=new RegExp(faultRe),si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight;mask=[];for(let v=0;v<si.count;v++){let w=0;for(let k=0;k<4;k++)if(re.test(o.skeleton.bones[si.array[v*4+k]]?.name||''))w+=sw.array[v*4+k];if(w>.5)mask.push(v);}faultMasks.set(key,mask);}
    const c=o.geometry.attributes.color.array;for(const v of mask){c[v*3]=1;c[v*3+1]=.82;c[v*3+2]=.18;}
  }
  const meshes=[];
  model.traverse(o=>{if(!o.isSkinnedMesh)return;
    o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;meshes.push(o);
    o.material=new T.MeshStandardMaterial({color:0xffffff,roughness:.83,metalness:0,vertexColors:true});
    const count=o.geometry.attributes.position.count,skinI=o.geometry.attributes.skinIndex,skinW=o.geometry.attributes.skinWeight;
    const regionVertices=trainingMap ? (o.userData.regionVertices={}) : null;
    const plain=new Float32Array(count*3),profiles=Object.fromEntries((trainingMap?[]:Object.keys(MOTIONS)).map(k=>[k,new Float32Array(count*3)]));
    const skin=new T.Color(0xbd8d73),primary=new T.Color(0xff4938),secondary=new T.Color(0xf6ad45);
    const axes=o.skeleton.bones.map(bone=>{const a=bone.getWorldPosition(V()),child=bone.children.find(c=>c.isBone),b=child?child.getWorldPosition(V()):a.clone().add(V(0,-.1,0)),v=b.sub(a);return {name:bone.name,a,v,lenSq:Math.max(v.lengthSq(),1e-8)};});
    const segment=(p,re)=>{let weight=0,z=0,x=0;for(let k=0;k<4;k++){const bw=skinW.array[p.i*4+k],bone=axes[skinI.array[p.i*4+k]];if(!bw||!re.test(bone?.name||''))continue;weight+=bw;const {a,v,lenSq}=bone,t=T.MathUtils.clamp(((p.point.x-a.x)*v.x+(p.point.y-a.y)*v.y+(p.point.z-a.z)*v.z)/lenSq,0,1);z+=(a.z+v.z*t)*bw;x+=(a.x+v.x*t)*bw;}return {weight,z:z/Math.max(weight,1e-8),x:x/Math.max(weight,1e-8)};};
    for(let i=0;i<count;i++){
      const p=o.getVertexPosition(i,V()).applyMatrix4(o.matrixWorld),sample={i,point:p},thigh=segment(sample,/^thigh_/),calf=segment(sample,/^calf_/),arm=segment(sample,/^upperarm_/);
      const quads=thigh.weight>.48&&p.y>.53&&p.y<.96&&p.z>thigh.z+.012;
      const hamstrings=thigh.weight>.48&&p.y>.56&&p.y<.92&&p.z<thigh.z-.012;
      const glutes=p.y>.83&&p.y<1.05&&Math.abs(p.x)<.22&&p.z<-.045;
      const abductors=p.y>.90&&p.y<1.07&&Math.abs(p.x)>.12&&Math.abs(p.x)<.26&&p.z>-.14&&p.z<.07&&(thigh.weight+segment(sample,/^(pelvis|spine_01)$/).weight)>.65;
      const calves=calf.weight>.5&&p.y>.14&&p.y<.48&&p.z<calf.z+.015;
      const adductors=thigh.weight>.48&&p.y>.59&&p.y<.9&&Math.abs(p.x)<Math.abs(thigh.x)-.025;
      // Trunk masks must belong to the trunk, not an overlapping hand/arm.
      const trunk=segment(sample,/^(pelvis|spine_0[123])$/).weight>.65;
      const chest=trunk&&p.y>1.26&&p.y<1.46&&Math.abs(p.x)<.19&&p.z>.035;
      const delts=['Left','Right'].some(side=>p.distanceTo(rest.get(bones[side+'Arm']).wp)<.115);
      const frontDelts=delts&&p.z>.015;
      const triceps=arm.weight>.5&&!delts&&p.z<arm.z-.008;
      const abs=trunk&&p.y>1.04&&p.y<1.26&&Math.abs(p.x)<.135&&p.z>.035;
      const obliques=trunk&&p.y>1.02&&p.y<1.29&&Math.abs(p.x)>.105&&Math.abs(p.x)<.22&&p.z>-.03;
      const lats=trunk&&p.y>1.10&&p.y<1.43&&Math.abs(p.x)>.075&&p.z<-.035;
      const lowerBack=trunk&&p.y>.96&&p.y<1.19&&Math.abs(p.x)<.145&&p.z<-.04;
      const traps=trunk&&p.y>1.40&&p.y<1.55&&Math.abs(p.x)<.175&&p.z<.01;
      const rearDelt=delts&&p.z<.005,biceps=arm.weight>.5&&!delts&&p.z>arm.z+.008;
      const forearm=segment(sample,/^lowerarm_/).weight>.55;
      const hipFlexors=trunk&&p.y>.86&&p.y<1.02&&Math.abs(p.x)<.19&&p.z>.02;
      const regions={quads,hamstrings,glutes,abductors,calves,adductors,chest,delts,frontDelt:frontDelts,triceps,abs,obliques,lats,lowerBack,traps,rearDelt,biceps,forearm,hipFlexors};
      skin.toArray(plain,i*3);
      if(regionVertices){
        for(const key in regions)if(regions[key])(regionVertices[key]??=[]).push(i);
        continue;
      }
      for(const [name,meta] of Object.entries(MOTIONS)){const main=meta.targets.p.some(key=>regions[key]),assist=meta.targets.s.some(key=>regions[key]);(main?primary:assist?secondary:skin).toArray(profiles[name],i*3);}
    }
    o.userData.muscleProfiles=profiles;o.userData.plainColors=plain;o.geometry.setAttribute('color',new T.BufferAttribute(plain.slice(),3));
  });
  return {pose,feet,hands,meshes,bones,rest,getSharedGrip,setStance(width){stanceWidth=T.MathUtils.clamp(width,.42,.58);},setExercise(name){if(!MOTIONS[name])throw Error('Unknown exercise: '+name);exercise=name;flipped=false;this.setHighlight(highlighted);},flipSide(){flipped=!flipped;return flipped;},setFault(amount,re){faultAmt=amount;if(re!==undefined&&String(re)!==String(faultRe)){faultRe=re;this.setHighlight(highlighted);}},setHighlight(on){highlighted=on;meshes.forEach(o=>{o.geometry.attributes.color.array.set(on?o.userData.muscleProfiles[exercise]:o.userData.plainColors);if(faultRe)tintFault(o);o.geometry.attributes.color.needsUpdate=true;});},setWireframe(on){meshes.forEach(o=>o.material.wireframe=on);}};
}
