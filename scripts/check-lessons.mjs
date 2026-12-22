import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import * as T from '../public/movement3d/assets/three.module.js';
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';
import {createNaturalRig} from '../public/movement3d/natural-rig.js';
import {MOTIONS} from '../public/movement3d/motion-library.js';
import {lessons,stages,joints} from '../public/movement3d/lessons.js';

const bytes=gunzipSync(Buffer.concat(Array.from({length:10},(_,i)=>
  readFileSync(new URL('../public/movement3d/assets/human-0'+i+'.bin',import.meta.url)))));
const body=new T.Group();
body.scale.setScalar(1.8/1.680323797);
body.add((await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene);
const rig=createNaturalRig(body);
for(const [name,lesson] of Object.entries(lessons)){
  const meta=MOTIONS[name],steps=stages(meta.phases);
  assert.deepEqual(steps.times.map(steps.index),[0,1,2,3]);
  assert.equal(lesson.labels.length,4);
  assert.equal(lesson.cues.length,4);
  rig.setExercise(name);
  const position=key=>(rig.bones['Left'+key]??rig.bones[key]).getWorldPosition(new T.Vector3());
  const snapshot=(t,bad)=>{
    rig.setFault(+bad,bad?(meta.fault??lesson.fault).bones:null);
    rig.pose(t);
    for(const joint of lesson.angles){
      const [a,b,c]=joints[joint].map(position);
      assert(Number.isFinite(a.sub(b).angleTo(c.sub(b))));
    }
    return Object.values(rig.bones).map(b=>b.getWorldPosition(new T.Vector3()));
  };
  let deviation=0;
  for(const t of steps.times){
    const good=snapshot(t,false),bad=snapshot(t,true),again=snapshot(t,false);
    good.forEach((p,i)=>{
      deviation=Math.max(deviation,p.distanceTo(bad[i]));
      assert(p.distanceTo(again[i])<.0001,name+' changed after comparison');
    });
  }
  assert(deviation>.015,name+' missing fault');
  console.log('PASS',name,lesson.angles.join('/'));
}
