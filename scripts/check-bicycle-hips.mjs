import fs from 'node:fs';import zlib from 'node:zlib';import assert from 'node:assert/strict';import * as T from '../public/movement3d/assets/three.module.js';import {GLTFLoader} from '../public/movement3d/assets/GLTFLoader.js';import {createNaturalRig} from '../public/movement3d/natural-rig.js';import {createBodyFullness} from '../public/movement3d/body-fullness.js';globalThis.ProgressEvent=class{};
const root=new URL('../public/movement3d/',import.meta.url).pathname,raw=zlib.gunzipSync(Buffer.concat(Array.from({length:10},(_,i)=>fs.readFileSync(root+'assets/human-'+String(i).padStart(2,'0')+'.bin')))),g=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');const body=new T.Group();body.scale.setScalar(1.8/1.680323797);body.add(g.scene);createBodyFullness(body).setFull(true);const rig=createNaturalRig(body);rig.setExercise('bicycle');let previous,maxStep=0,minAlignment=1,minY=Infinity;
for(let i=0;i<=120;i++){
 rig.pose(i/120);const frame=rig.bones.Hips.getWorldQuaternion(new T.Quaternion()).multiply(rig.rest.get(rig.bones.Hips).wq.clone().invert());const pelvisRight=new T.Vector3(1,0,0).applyQuaternion(frame);const rotations=[];
 const point=name=>rig.bones[name].getWorldPosition(new T.Vector3());
 const rise=point('RightArm').y-point('LeftArm').y;
 const phase=Math.cos(2*Math.PI*i/120);
 assert(Math.abs(rise-.18*phase)<.04,'Shoulders must alternate in sync with opposite knees');
 if(i%60===0){
   const [upper,lower]=phase>0?['Right','Left']:['Left','Right'];
   assert(point(upper+'ForeArm').distanceTo(point(lower+'Leg'))<.35,'Opposite elbow must approach tucked knee');
 }
 for(const name of ['LeftUpLeg','LeftLeg','RightUpLeg','RightLeg']){const bone=rig.bones[name],q=bone.getWorldQuaternion(new T.Quaternion()),delta=q.clone().multiply(rig.rest.get(bone).wq.clone().invert());const alignment=new T.Vector3(1,0,0).applyQuaternion(delta).dot(pelvisRight);minAlignment=Math.min(minAlignment,alignment);rotations.push(q);}
 if(previous)for(let k=0;k<rotations.length;k++)maxStep=Math.max(maxStep,rotations[k].angleTo(previous[k]));previous=rotations;
 for(const m of rig.meshes){m.skeleton.update();assert(m.skeleton.boneMatrices.every(Number.isFinite));if(i%30===0)for(let v=0;v<m.geometry.attributes.position.count;v++){const p=m.getVertexPosition(v,new T.Vector3()).applyMatrix4(m.matrixWorld);assert(p.toArray().every(Number.isFinite));minY=Math.min(minY,p.y);}}
}
assert(minAlignment>.95,'Thighs must not roll inside out relative to pelvis');assert(maxStep<.15,'No leg roll jumps');assert(minY>-.006,'Skin must remain above floor');console.log({minAlignment,maxStepDegrees:maxStep*180/Math.PI,minY});
