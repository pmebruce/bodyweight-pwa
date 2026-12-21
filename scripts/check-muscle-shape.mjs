import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/movement3d/assets/three.module.js';
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';
import {createNaturalRig} from '../public/movement3d/natural-rig.js';
import {MOTIONS} from '../public/movement3d/motion-library.js';
import {createShapeDriver,belly,performanceAt,effortTime} from "../public/movement3d/muscle-shape.js";

const parts=Array.from({length:10},(_,i)=>
  readFileSync(new URL('../public/movement3d/assets/human-0'+i+'.bin',import.meta.url)));
const data=gunzipSync(Buffer.concat(parts));
const body=new T.Group();
body.scale.setScalar(1.8/1.680323797);
body.add((await new GLTFLoader().parseAsync(
  data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene);
const rig=createNaturalRig(body);

for(const end of [-.1,0,.06,.93,1,1.1])assert.equal(belly(end,.54,.216),0);
assert.equal(belly(.54,.54,.216),1);
assert(belly(.23,.54,.216)<1);
let frames=0;
for(const [name,meta] of Object.entries(MOTIONS)){
  rig.setExercise(name);
  const driver=createShapeDriver(name,meta);
  function sample(t,kg){
    const state=performanceAt(t,t*meta.duration,meta.phases);
    rig.pose(meta.db?t:effortTime(t,meta.phases));
    driver.update(rig.bones,kg,state.effort);
    return Object.values(driver.uniforms).flatMap(u=>u.value.flatMap(v=>v.toArray()));
  }
  rig.setHighlight(true);
  const first=sample(.31,8);
  let previous;
  for(let i=0;i<128;i++){
    const values=sample(i/128,meta.db?60:0);
    assert.equal(values.length,24);
    assert(values.every(x=>Number.isFinite(x)&&x>=-.25&&x<=1.25),name+' invalid deformation');
    if(previous)assert(values.every((v,j)=>Math.abs(v-previous[j])<.65),name+' abrupt shape change '+i);
    previous=values;
    frames++;
  }
  rig.setHighlight(false);
  assert.deepEqual(sample(.31,8),first,name+' depends on playback order or tint');
  rig.setHighlight(true);
  const peak=sample(.4,18),start=sample(0,18);
  if(name==='dbcurl'){
    assert(peak[0]>start[0]+.9 && peak[1]<start[1]);
    assert(sample(.4,60)[0]>sample(.4,2)[0]);
  }
  if(name==='dbhammer')assert(Math.abs(sample(.2,8)[0]-sample(.2,8)[4])>.7);
  if(name==='dbpress')assert(peak[1]>start[1]+.65 && peak[2]>start[2]+.55);
  if(name==='squat')assert(peak[8]>start[8]+.35);
  if(name==='dbcalf')assert(peak[10]>start[10]+.65);
  if(name==='dbbridge')assert(peak[11]>start[11]+.65);
  if(name==='dbfloorpress')assert(peak[16]>start[16]+.65);
  if(name==='crunch')assert(peak[17]>start[17]+.5);
  if(name==='dbrow')assert(peak[19]>start[19]+.3);
}
console.log('PASS muscle shape',Object.keys(MOTIONS).length,'movements',frames,'frames');

for(const {phases} of Object.values(MOTIONS)){
  for(const {a,b} of phases||[]){
    assert.equal(effortTime(a,phases),a);
    assert.equal(effortTime(b,phases),b);
  }
  let prior=-1;
  for(let i=0;i<=512;i++){
    const t=i/512,p=effortTime(t,phases);
    assert(p>prior);
    prior=p;
    const {air,blink,effort}=performanceAt(t,t*16,phases);
    for(const v of [air,blink,effort])assert(v>=0&&v<=1);
  }
}
assert(performanceAt(0,1.4,null).air>.8);
assert.equal(performanceAt(.5,2.91,null).blink,1);
assert.equal(performanceAt(.5,3.06,null).blink,0);
