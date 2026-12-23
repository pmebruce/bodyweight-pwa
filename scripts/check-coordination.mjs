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
const rig=createNaturalRig(body);
const position=bone=>bone.getWorldPosition(new T.Vector3());

// Check the intended motion of each exercise, not only bone lengths.
// Keys are landmarks and axes. Minimum excursions are in model metres.
const groups=[
  ['widepush inclinepush declinepush kneepush','Hips.y .09 LeftArm.y .17'],
  ['pikepush','Hips.y .09 Head.y .12'],
  ['bulgarian sumosquat','Hips.y .28 Neck.y .22'],
  ['singlebridge','Hips.y .16 RightFoot.y .20'],
  ['singlecalf','Hips.y .07 LeftFoot.y .07'],
  ['chinup','Hips.y .51 Neck.y .48'],
  ['scappull','Hips.y .038 Neck.y .038'],
  ['invertedrow','Hips.y .20 LeftArm.y .30'],
  ['pushup diamond','Hips.y .14 LeftArm.y .23'],
  ['squat dbgoblet jumpsquat','Hips.y .24 Neck.z-Hips.z .10'],
  ['lunge dbrevlunge','Hips.y .34 LeftArm.z-RightArm.z .025'],
  ['plank sideplank wallsit','hold'],
  ['burpee','Hips.y .55 Neck.y .6'],
  ['climber','LeftLeg.z .72 LeftArm.y-RightArm.y .03'],
  ['bridge dbbridge','Hips.y .15 Neck.y-Hips.y .15'],
  ['situp','Neck.y .48 Neck.z .38'],
  ['crunch','Neck.y .17 Neck.z .04'],
  ['jack','LeftFoot.x .17 LeftHand.y .85'],
  ['superman','Neck.y .065 LeftFoot.y .045'],
  ['dips','Hips.y .19 Neck.y .18'],
  ['highknees march','LeftFoot.y .19 RightArm.z-LeftArm.z .07'],
  ['pullup','Hips.y .23 Neck.y .24'],
  ['birddog','LeftFoot.y .24 RightHand.z .48 RightArm.z .018'],
  ['bicycle','LeftLeg.z .4 LeftArm.y-RightArm.y .29'],
  ['buttkick','LeftFoot.y .52 RightArm.z-LeftArm.z .06'],
  ['kickclap','LeftFoot.y .45 LeftHand.y .28'],
  ['punch uppercut','LeftArm.z-RightArm.z .15 LeftHand.z .09'],
  ['armcircle','LeftHand.y .16 LeftHand.z .15'],
  ['stepjack','LeftFoot.x .27 LeftHand.y .95'],
  ['steptouch','Hips.x .3 LeftFoot.x .18'],
  ['sideleg','LeftFoot.x .32 Hips.x .14'],
  ['sidecrunch','Neck.x-Hips.x .31 LeftFoot.y .22'],
  ['hula','Hips.x .25 Neck.x-Hips.x .2'],
  ['sidelunge','Hips.x .61 Hips.z .14 Neck.z-Hips.z .15'],
  ['skihop','Hips.x .32 Hips.y .13'],
  ['sidebend','Neck.x-Hips.x .26 LeftHand.y .8'],
  ['dbrdl','Hips.z .1 Neck.z-Hips.z .4'],
  ['dbrow','LeftHand.y .15 LeftArm.y .014'],
  ['dbfloorpress','LeftHand.y .16 LeftForeArm.y .1'],
  ['dbpress dblateral','LeftHand.y .32 LeftArm.y .012'],
  ['dbcurl dbhammer','LeftHand.y .24 RightHand.y .24'],
  ['dbtricep','LeftHand.y .18 RightHand.y .18'],
  ['dbrenegade','LeftHand.y .35 LeftArm.y .016'],
  ['dbfarmer','Hips.z .9 LeftArm.z-RightArm.z .65'],
  ['dbcalf','Hips.y .06 Neck.y .06']
];
const checked=new Set();
for(const [names,spec] of groups)for(const name of names.split(' ')){
  rig.setExercise(name);
  const frames=Array.from({length:48},(_,i)=>{
    rig.pose(i/48);
    // Measure the signed bend in the thigh's frame, even for prone and
    // supine poses. A length check cannot detect a mirrored shin.
    for(const {side,upper,lower,foot} of rig.feet){
      const knee=position(lower),ankle=position(foot);
      const thigh=knee.clone().sub(position(upper)).normalize();
      const shin=ankle.clone().sub(knee).normalize();
      const frame=upper.getWorldQuaternion(new T.Quaternion())
        .multiply(rig.rest.get(upper).wq.clone().invert());
      const hinge=new T.Vector3(1,0,0).applyQuaternion(frame);
      const bend=Math.atan2(thigh.clone().cross(shin).dot(hinge),thigh.dot(shin));
      assert(bend>=-.035,name+' reversed '+side+' knee at '+i);
      if(['pullup','chinup','scappull'].includes(name)){
        assert(knee.z-ankle.z>.15 && bend>.35 && bend<1.08,'Keep heels behind bent knees');
        assert(ankle.y>.15,'Hanging feet must clear floor');
      }
    }
    return Object.fromEntries(Object.entries(rig.bones).map(([k,v])=>[k,position(v)]));
  });
  const range=fn=>{
    const a=frames.map(fn);
    return Math.max(...a)-Math.min(...a);
  };
  const at=(f,key)=>{const [k,d]=key.split('.');return f[k][d];};
  const fixed=(key,list=frames)=>assert(list.every(f=>f[key].distanceTo(list[0][key])<.003),name+' drifting '+key);
  if(spec==='hold'){
    fixed('Hips');
    // The wall sit includes a 0.8 degree breathing cycle.
    assert(frames.every(f=>f.Neck.distanceTo(frames[0].Neck)<(name==='wallsit'?.01:.003)),name+' unstable hold');
  }else{
    const tests=spec.split(' ');
    while(tests.length){
      const [a,b]=tests.shift().split('-'),min=Number(tests.shift());
      const excursion=range(f=>at(f,a)-(b?at(f,b):0));
      assert(excursion>=min,name+' '+a+' excursion '+excursion+' < '+min);
    }
  }
  if(['pullup','chinup'].includes(name)){
    fixed('LeftHand');fixed('RightHand');
    const angle=(f,a,b,c)=>f[b].clone().sub(f[a]).angleTo(f[c].clone().sub(f[b]));
    assert(angle(frames[0],'LeftArm','LeftForeArm','LeftHand')<.4,'Elbows should extend in hang');
    assert(range(f=>angle(f,'LeftUpLeg','LeftLeg','LeftFoot'))>.15,'Rigid legs');
    assert(range(f=>f.Hips.y)>.5 && frames[22].Head.y>2.17,'Incomplete pull-up');
    for(const f of frames){
      if(f.Head.y>1.91)assert(f.Head.z<-.15,'Face intersects bar path');
    }
  }
  if(['widepush','kneepush','inclinepush','declinepush','pikepush','invertedrow','scappull'].includes(name)){
    fixed('LeftHand');fixed('RightHand');
    const support=name==='invertedrow'?.853:name==='inclinepush'?.411:name==='scappull'?1.989:.031;
    assert(frames.every(f=>Math.abs(f.LeftHand.y-support)<.003),name+' unsupported grip');
  }
  if(name==='scappull')assert(range(f=>f.Hips.y)<.055 && range(f=>f.LeftArm.y)<.005,'Elbow pull instead of scapular glide');
  if(name==='kneepush')fixed('LeftLeg');
  if(name==='sumosquat'||name==='bulgarian'){fixed('LeftFoot');fixed('RightFoot');}
  if(['bulgarian','singlebridge','singlecalf'].includes(name)){
    rig.flipSide();
    for(const i of [0,12,22,36]){
      rig.pose(i/48);
      const target=frames[i].LeftFoot.clone();target.x*=-1;
      assert(target.distanceTo(position(rig.bones.RightFoot))<.006,name+' mirror mismatch');
    }
    rig.flipSide();
  }
  if(name==='climber'){fixed('LeftHand');fixed('RightHand');fixed('Hips');}
  if(['birddog','dbrenegade'].includes(name)){
    fixed('Hips');
    const left=name==='birddog'?'LeftHand':'RightHand';
    fixed(left,frames.slice(0,24));
    fixed(left==='LeftHand'?'RightHand':'LeftHand',frames.slice(24));
  }
  if(name==='sidelunge'){
    fixed('LeftFoot');fixed('RightFoot');
    for(const [i,side] of [[12,'Left'],[36,'Right']]){
      const f=frames[i];
      assert(Math.abs(f[side+'Leg'].x-f[side+'Foot'].x)<.045,'loaded knee alignment');
    }
  }
  if(['highknees','march','buttkick'].includes(name)){
    for(const f of frames){
      const lift=f.LeftFoot.y-f.RightFoot.y;
      if(Math.abs(lift)>.15)assert((f.RightArm.z-f.LeftArm.z)*lift*(name==='buttkick'?-1:1)>0,name+' shoulder timing');
    }
  }
  checked.add(name);
}
assert.deepEqual(checked,new Set(Object.keys(MOTIONS)));
console.log('PASS coordination',checked.size);
