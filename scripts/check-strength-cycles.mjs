import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/movement3d/assets/three.module.js';
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';
import {createNaturalRig} from '../public/movement3d/natural-rig.js';
import {MOTIONS} from '../public/movement3d/motion-library.js';
import {attachDumbbells} from '../public/movement3d/dumbbells.js';

const parts=Array.from({length:10},(_,i)=>
  readFileSync(new URL('../public/movement3d/assets/human-0'+i+'.bin',import.meta.url)));
const data=gunzipSync(Buffer.concat(parts));
const body=new T.Group();
body.scale.setScalar(1.8/1.680323797);
body.add((await new GLTFLoader().parseAsync(
  data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene);
const rig=createNaturalRig(body);
const position=bone=>bone.getWorldPosition(new T.Vector3());
for(const name of ['jack','squat','pushup','diamond','dbpress','dblateral','dbrow','dbhammer','dbtricep','dbcurl']){
  rig.setExercise(name);
  const gear=attachDumbbells(rig,body,MOTIONS[name].db,name,8);
  const anchors=['squat','dbpress','dblateral','dbhammer','dbcurl'].includes(name)
    ?rig.feet.map(f=>f.foot):['pushup','diamond'].includes(name)?rig.hands.map(h=>h.end):[];
  let initial,previous;
  for(let i=0;i<=240;i++){
    rig.pose(i/240);
    const points=[...anchors,...rig.hands.flatMap(h=>[h.upper,h.lower,h.end])].map(position);
    initial??=points;
    points.forEach((point,j)=>{
      if(previous)assert(point.distanceTo(previous[j])<.045,name+' jumps at '+i);
      if(i===240||j<anchors.length)assert(point.distanceTo(initial[j])<.002,name+' anchor or loop drift');
    });
    previous=points;
  }
  if(['dbpress','dblateral','dbrow'].includes(name)){
    const hold=MOTIONS[name].phases.find(p=>p.k==='hold');
    rig.pose(hold.a);
    const start=rig.hands.map(h=>position(h.end));
    rig.pose(hold.b);
    rig.hands.forEach((h,i)=>assert(position(h.end).distanceTo(start[i])<.002,name+' hold drift'));
    if(name==='dblateral')for(const db of gear){
      const axis=new T.Vector3(1,0,0).transformDirection(db.matrixWorld);
      assert(Math.abs(axis.y)<.20,'Lateral raise handle should stay near horizontal');
    }
  }
  for(const db of gear)db.removeFromParent();
  console.log('PASS',name);
}
