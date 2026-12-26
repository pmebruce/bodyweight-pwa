import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/movement3d/assets/three.module.js';
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';
import {createNaturalRig} from '../public/movement3d/natural-rig.js';
import {MOTIONS} from '../public/movement3d/motion-library.js';

const parts=Array.from({length:10},(_,i)=>
  readFileSync(new URL('../public/movement3d/assets/human-0'+i+'.bin',import.meta.url)));
const data=gunzipSync(Buffer.concat(parts));
const body=new T.Group();
body.scale.setScalar(1.8/1.680323797);
body.add((await new GLTFLoader().parseAsync(
  data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene);
const rig=createNaturalRig(body), report=[]
// Regression envelopes for this rig, in degrees. Relative mesh rotation
// includes bind-pose offsets. These are not clinical joint limits.
const limits={
 invertedrow:{wrist:32,elbow:105,shoulder:90},
 pullup:{wrist:27},chinup:{wrist:26,shoulder:166,roll:46},
 sideplank:{roll:16},birddog:{elbow:55},jack:{elbow:55},
 stepjack:{elbow:55},dbrdl:{elbow:55},dbfarmer:{ankle:46,hip:63},
 burpee:{ankle:55},superman:{ankle:55},
}
const pos=b=>b.getWorldPosition(new T.Vector3())
const delta=b=>b.getWorldQuaternion(new T.Quaternion()).multiply(rig.rest.get(b).wq.clone().invert())
const rad=180/Math.PI
for(const name of Object.keys(MOTIONS)){
 rig.setExercise(name)
 for(const mirrored of [false,true]){
  if(mirrored)rig.flipSide()
  const max={},at={}
  const track=(key,value,t)=>{if(!(key in max)||value>max[key]){max[key]=value;at[key]=t}}
  for(let i=0;i<128;i++){
   const t=i/128
   rig.pose(t)
   for(const h of rig.hands){
    const {upper:a,lower:b,end:c,side}=h
    const fore=pos(c).sub(pos(b)),arm=pos(b).sub(pos(a))
    const bend=fore.angleTo(arm)*rad
    const wrist=fore.angleTo(pos(rig.bones[side+'HandMiddle1']).sub(pos(c)))*rad
    const elbow=delta(a).angleTo(delta(b))*rad
    track('wrist',wrist,t)
    track('roll',delta(b).angleTo(delta(c))*rad,t)
    track('elbow',elbow,t)
    track('twist',elbow-bend,t)
    track('shoulder',delta(a).angleTo(delta(a.parent))*rad,t)
    track('collar',delta(a.parent).angleTo(delta(a.parent.parent))*rad,t)
   }
   for(const {upper,lower,foot} of rig.feet){
    const a=pos(lower).sub(pos(upper)),b=pos(foot).sub(pos(lower))
    track('knee',delta(upper).angleTo(delta(lower))*rad,t)
    track('kneeTwist',delta(upper).angleTo(delta(lower))*rad-a.angleTo(b)*rad,t)
    track('ankle',delta(lower).angleTo(delta(foot))*rad,t)
    track('hip',delta(upper).angleTo(delta(upper.parent))*rad,t)
   }
   for(const key of ['Spine','Spine1','Spine2','Neck','Head']){
    const b=rig.bones[key];track(key,delta(b).angleTo(delta(b.parent))*rad,t)
   }
  }
  const checks={elbow:130,shoulder:170,knee:155,kneeTwist:10,Spine:34,Spine1:28,Spine2:26,Neck:30,Head:32,...limits[name]}
  for(const [key,value] of Object.entries(max)){
   assert(Number.isFinite(value),name+' invalid '+key)
   if(key in checks)assert(value<checks[key],name+' '+key+' '+value+' at '+at[key]+' mirrored='+mirrored)
  }
  report.push({name,mirrored,max,at})
 }
}
if(process.env.JOINT_REPORT)console.log(JSON.stringify(report))
console.log('PASS',report.length,'pose cycles,',report.length*128,'samples')
