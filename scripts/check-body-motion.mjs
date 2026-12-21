import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../public/movement3d/assets/three.module.js';
import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';
import {createNaturalRig,loadedPhase} from '../public/movement3d/natural-rig.js';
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
const joints=Object.entries(rig.bones).filter(([key])=>!key.includes('Thumb')&&!key.endsWith('Middle1')&&!key.endsWith('End'));
const frames=160;
for(const [name,meta] of Object.entries(MOTIONS)){
  for(const kg of (meta.db?[0,60]:[0])){
    const gear=attachDumbbells(rig,body,meta.db,name,kg);
    rig.setExercise(name);
    let previous,turn=0,travel=0,worst='',moving='';
    for(let i=0;i<=frames;i++){
      const t=(i%frames)/frames;
      const phase=loadedPhase(name,t,kg);
      assert(phase>=0 && phase<=1,name+' phase out of range');
      if(i && i<frames)assert(phase>loadedPhase(name,(i-1)/frames,kg),name+' reversed time');
      rig.pose(phase);
      if(name==='jack'){
        const cycle=t*2%1;
        for(const f of rig.feet){
          const ankle=position(f.foot);
          if(cycle<=.32||cycle>=.68){
            const open=(t>=.5)!==(cycle>=.68);
            assert(Math.abs(ankle.y-.074)<.002 && Math.abs(ankle.x-f.s*(open ? .33 : .11))<.002,
              'jack foot drift at '+t);
          }
        }
      }
      const current=joints.map(([key,bone],j)=>{
        const p=position(bone),q=bone.getWorldQuaternion(new T.Quaternion());
        assert([...p.toArray(),...q.toArray()].every(Number.isFinite),name+' '+key+' non-finite');
        if(key!=='Hips' && rig.rest.has(bone.parent)){
          const length=rig.rest.get(bone).wp.distanceTo(rig.rest.get(bone.parent).wp);
          assert(Math.abs(p.distanceTo(position(bone.parent))-length)<.001,name+' segment stretched '+key);
        }
        if(previous){
          const a=q.angleTo(previous[j].q)*180/Math.PI,d=p.distanceTo(previous[j].p);
          if(a>turn){turn=a;worst=key+'@'+i;}
          if(d>travel){travel=d;moving=key+'@'+i;}
        }
        return {p,q};
      });
      previous=current;
    }
    // One loop includes the transition back to frame zero. The farmer walk
    // contains twelve steps in one loop, so allow for the longer sampling interval.
    const carry=name==='dbfarmer';
    assert(turn<(carry?36:27),name+' sudden rotation '+worst+' '+turn);
    assert(travel<(name==='burpee'||carry ? .19 : .135),name+' joint jump '+moving+' '+travel);
    if(meta.db){
      assert(loadedPhase(name,.173,60)!==loadedPhase(name,.173,0),name+' weight ignored');
      for(const part of meta.phases??[]){
        if(name==='dbrevlunge'){
          for(const t of [.125,.23,.27,.375,.625,.73,.77,.875])
            assert(Math.abs(loadedPhase(name,t,kg)-t)<1e-7,'alternating lunge cue drift');
          break;
        }
        for(const t of [part.a,part.b])assert(Math.abs(loadedPhase(name,t,kg)-t)<1e-7,name+' cue drift');
      }
    }
    console.log(name,kg,turn.toFixed(1),worst,travel.toFixed(3),moving);
    for(const db of gear)db.removeFromParent();
  }
}
