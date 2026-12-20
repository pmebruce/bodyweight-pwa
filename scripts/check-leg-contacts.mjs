import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/movement3d/assets/three.module.js';
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';
import {createNaturalRig} from '../public/movement3d/natural-rig.js';

const parts=Array.from({length:10},(_,i)=>
  readFileSync(new URL('../public/movement3d/assets/human-0'+i+'.bin',import.meta.url)));
const data=gunzipSync(Buffer.concat(parts));
const body=new T.Group();
body.scale.setScalar(1.8/1.680323797);
body.add((await new GLTFLoader().parseAsync(
  data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene);
const rig=createNaturalRig(body);
const pos=b=>b.getWorldPosition(new T.Vector3());
for(const name of ['jumpsquat','lunge','dbrevlunge','sideleg','buttkick']){
  rig.setExercise(name);
  const frames=[];
  for(let i=0;i<=200;i++){
    rig.pose(i/200);
    const ankles=['Left','Right'].map(side=>pos(rig.bones[side+'Foot']));
    const hip=pos(rig.bones.Hips);
    frames.push({hip,ankles});
    if(name==='jumpsquat'){
      const [a,b]=ankles;
      assert(Math.abs(a.y-b.y)<.001&&Math.abs(a.z-b.z)<.001,'Feet should take off and land together');
      if(i<94||i>=170)assert(a.distanceTo(frames[0].ankles[0])<.001,'Flat feet must remain planted');
    }else{
      for(const [j,a] of ankles.entries()){
        const start=frames[0].ankles[j];
        if(a.y<.079)assert(Math.hypot(a.x-start.x,a.z-start.z)<.025||
          (name==='lunge'&&Math.abs(a.z-start.z-.93)<.025),name+' sliding foot at '+i);
      }
    }
  }
  if(name==='jumpsquat'){
    assert(frames[134].hip.y>frames[110].hip.y+.14,'Missing flight');
    assert(frames[177].hip.y<frames[158].hip.y-.15,'Missing landing compression');
  }
  assert(frames[0].hip.distanceTo(frames[200].hip)<.001,name+' pelvis seam');
  console.log('PASS',name);
}
