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
import {attachDumbbells,updateDumbbells,plateSize} from '../public/movement3d/dumbbells.js'
import {createBodyFullness} from '../public/movement3d/body-fullness.js'
import {applyBody,slimArms} from '../public/movement3d/appearance.js'
createBodyFullness(body).setFull(true)
applyBody(body,'male')
slimArms(body,'male')
const rig=createNaturalRig(body),v=new T.Vector3(),u=v.clone()
// Require actual plate geometry. Ignore only shallow surface contact (5 mm).
let failures=0,checked=0
for(const [name,m] of Object.entries(MOTIONS)){
 if(!m.db||(process.argv.length>2&&!process.argv.slice(2).includes(name)))continue
 for(const kg of (process.env.GEAR_PREVIEW?[60]:[2,8,24,60])){
  const gear=attachDumbbells(rig,body,m.db,name,kg),{r,len}=plateSize(kg)
  assert(gear.length>0,name+' missing dumbbell')
  checked++
  rig.setExercise(name)
  let worst=0,total=0,at,region
  const frames=process.env.GEAR_PREVIEW?16:32
  for(let i=0;i<frames;i++){
   rig.pose(i/frames)
   updateDumbbells(gear,rig,body)
   body.updateMatrixWorld(true)
   const transforms=gear.map(g=>[g.matrixWorld.clone().invert(),Math.abs(g.children[1].position.x)-len/2])
   assert(transforms.every(([mat,half])=>half>0&&Number.isFinite(half)&&mat.elements.every(Number.isFinite)),name+' invalid grip')
   let max=0
   for(const mesh of rig.meshes){
    mesh.skeleton.update()
    for(let j=0;j<mesh.geometry.attributes.position.count;j+=process.env.GEAR_PREVIEW?7:1){
     mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld)
     for(const [mat,half] of transforms){
      u.copy(v).applyMatrix4(mat)
      const x=Math.abs(u.x)-half
      if(x<0||x>len)continue
      const depth=Math.min(x,len-x,Math.cos(Math.PI/8)*r-Math.hypot(u.y,u.z))
      if(depth>max)max=depth
      if(depth>worst){worst=depth;at=i/frames;region=mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(j)].name}
     }
    }
   }
   if(max>.005)total++
  }
  console.log(name,kg,Math.round(worst*1000),at,region,total)
  if(total)failures++
  gear.forEach(g=>g.removeFromParent())
 }
}
assert(checked>0,'No exercises checked')
assert.equal(failures,0,'Plate penetration deeper than 5 mm')
