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
const position=bone=>bone.getWorldPosition(new T.Vector3());
const mesh=rig.meshes[0],g=mesh.geometry.attributes,v=new T.Vector3();
const groups=['ft_l','ft_r','hd_l','hd_r','body','head','elbow'];
const idx=Array.from({length:g.position.count},(_,i)=>{
 let k=0;for(let j=1;j<4;j++)if(g.skinWeight.array[i*4+j]>g.skinWeight.array[i*4+k])k=j;
 let n=mesh.skeleton.bones[g.skinIndex.array[i*4+k]].name;
 return /^(foot|ball)_/.test(n)?+n.endsWith('_r'):/^(hand|thumb|index|middle|pinky|ring)_/.test(n)?2+(+n.endsWith('_r')):n==='head'?5:/arm_/.test(n)?6:4
})
// Sample skinned surfaces in metres, including the loop seam.
for(const name of ['march','steptouch','highknees','sidecrunch','dbcalf','dips','bridge','pullup','birddog','bicycle','situp','crunch']){
  rig.setExercise(name);
  let previous;
  for(let j=0;j<=32;j++){
    rig.pose((j%32)/32);
    mesh.skeleton.update();
    const h=groups.map(()=>Infinity);
    for(let i=0;i<idx.length;i++){
      const y=mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld).y;
      h[idx[i]]=Math.min(h[idx[i]],y);
    }
    const label=name+' frame '+j;
    assert(Math.min(...h)>-.003,label+' below floor');
    if(name==='situp'||name==='crunch'){
      assert(h[4]<.004,label+' seat floating');
      assert(Math.max(h[0],h[1])<.004,label+' heel lifted');
      // Distances are between bone landmarks, not skin surfaces.
      if(name==='situp')for(const side of ['Left','Right']){
        const at=key=>position(rig.bones[side+key]);
        const thigh=new T.Line3(at('UpLeg'),at('Leg'));
        const elbow=at('ForeArm');
        const closest=thigh.closestPointToPoint(elbow,true,new T.Vector3());
        assert(closest.distanceTo(elbow)>.16,label+' elbow crowded against thigh');
      }
      const neck=position(rig.bones.Neck),hips=position(rig.bones.Hips);
      if(j===16){
        assert(neck.z<hips.z,label+' torso folded past pelvis');
        assert(name==='situp'?neck.y>.55:neck.y<.48,label+' wrong curl height');
      }
    }
    if(name==='bicycle'||name==='birddog'){
      assert((name==='bicycle'?h[4]:Math.min(h[2],h[3]))<.004,label+' missing support');
      continue;
    }
    if(name!=='pullup')assert(Math.min(h[0],h[1])<.004,label+' feet floating');
    const points=['Left','Right'].map((side,i)=>{
      const foot=rig.bones[side+'Foot'],p=position(foot);
      if(name==='pullup'){
        const grip=position(rig.bones[side+'Hand']).lerp(position(rig.bones[side+'HandMiddle1']),.74);
        assert(Math.hypot(grip.y-2.075,grip.z+.02)<.004,label+' off bar');
      }
      if(name==='dips')assert(Math.abs(h[i+2]-.570)<.004,label+' chair contact');
      if(name==='bridge')assert(h[i+2]<.007,label+' palm floating');
      if(name==='dbcalf'){
        const rotation=foot.getWorldQuaternion(new T.Quaternion()).multiply(rig.rest.get(foot).wq.clone().invert());
        p.add(new T.Vector3(0,-.074,.191).applyQuaternion(rotation));
      }
      if(previous&&Math.max(h[i],previous.h[i])<.004){
        const last=previous.points[i];
        assert(Math.hypot(p.x-last.x,p.z-last.z)<.005,label+' planted foot drift');
      }
      return p;
    });
    previous={points,h};
  }
  console.log('PASS support',name);
}
