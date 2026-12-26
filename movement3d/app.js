import {paintTrainingMap,pickMuscle} from './training-map.js';
import {armCirclePhase,lessons,stages,joints as jointsByName} from './lessons.js';
import {createShapeDriver,belly,performanceAt,effortTime} from './muscle-shape.js';
import * as T from './assets/three.module.js';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {createNaturalRig,loadedPhase} from './natural-rig.js';
import {createBodyFullness} from './body-fullness.js';
import {softenFace} from './soften-face.js';
import {MOTIONS} from './motion-library.js';
import {createProps} from './scene-props.js';
import {attachDumbbells,setDumbbellKg,updateDumbbells} from './dumbbells.js';
import {addWarrior,loadPortrait} from './warrior.js';
let portraitTexture,loops=0;
const blink={value:0};
import {SKINS,readAvatar,applyBody,slimArms,addHair,applySkin} from './appearance.js';
import {normalizeKg} from './weight-range.js';
import {cameraPresets,cameraDistance} from './camera-presets.js';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),exercise=params.get('exercise'),meta=MOTIONS[exercise];
const portraitPreview=params.get('preview')==='1';
const trainingMap=params.get('preview')==='map'&&exercise==='jack';
if(trainingMap){
  document.title='肌群訓練地圖';
  $('viewport').setAttribute('aria-label','肌群訓練地圖');
  $('loading').textContent='載入肌群地圖中…';
}
if(portraitPreview||trainingMap)document.querySelector('.top').style.display='none';
let bodyModel;let dumbbells=[],kg=normalizeKg(params.has('kg')?params.get('kg'):8),rig,renderer,playing=params.get('playing')==='true',speed=1,time=params.has('t')?(+params.get('t')%1+1)%1:.05,raf=0,disposed=false,highlighted=!portraitPreview&&!trainingMap,needsRender=true,lastPose=NaN;
const post=type=>parent.postMessage({type},location.origin);
function fail(error){console.error(error);$('loading').hidden=true;$('error').hidden=false;$('error').textContent='示範暫時無法載入，請重新整理再試一次。';post('movement3d-error');}
if(!meta){fail('Unknown exercise');throw Error('Unknown exercise');}
try{renderer=new T.WebGLRenderer({antialias:true,alpha:true});}catch(e){fail(e);throw e;}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.setClearColor(0,0);renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;$('viewport').appendChild(renderer.domElement);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,40);let angle=portraitPreview||trainingMap?'front':meta.front?'front':exercise==='pushup'?'side':'three';const bounds=new T.Box3(new T.Vector3(-.6,0,-.8),new T.Vector3(.6,1.9,.8));
// Studio lighting. Transparent canvas keeps the backdrop continuous behind the HUD.
document.body.style.background='radial-gradient(ellipse at 50% 39%, #fff 0%, #eef3f4 53%, #c9d7db 110%)';
scene.add(new T.HemisphereLight(0xfffaf3,0xcbdbe6,1.11));
const key=new T.DirectionalLight(0xfff1de,2.64);
const raisedArms=['kickclap','armcircle','stepjack','jack','dbpress','dblateral','dbtricep'].includes(exercise);
if(raisedArms)key.position.set(-2.2,4.2,4.9);
else key.position.set(-3.7,5.6,3.65);
key.castShadow=true;
key.shadow.mapSize.set(1024,1024);
Object.assign(key.shadow.camera,{left:-2,right:2,top:2.6,bottom:-2,near:.5,far:12});
key.shadow.normalBias=.009;
key.shadow.bias=-.00015;
key.shadow.radius=4.5;
scene.add(key);
const rim=new T.DirectionalLight(0xd7edff,2.38);
rim.position.set(1.4,1.85,-4.8);
const fill=new T.DirectionalLight(0xf2f7ff,exercise==='armcircle'?.54:.63);
fill.position.set(3,.85,3.2);
scene.add(rim,fill);
const floor=new T.Mesh(new T.PlaneGeometry(40,40),new T.ShadowMaterial({color:0x243e46,opacity:.064,depthWrite:false}));
floor.rotation.x=-Math.PI/2;
floor.position.y=-.003;
floor.receiveShadow=true;
scene.add(floor);

// Sample the rest pose once. Fabric boundaries move with the skinned mesh,
// independently of which muscle group or form correction is active.
// Per-side pose factors. Every value is derived from the current pose so
// scrubbing, slow playback and offline replay share exactly the same shape.
const shapeDriver=createShapeDriver(exercise,meta),ribLift={value:0};
const armCenters={value:Array.from({length:4},()=>new T.Vector3())};
function updateShape(){
  const b=rig.bones;
  const hold=['plank','sideplank','wallsit'].includes(exercise);
  const state=performanceAt(time,(loops+time)*duration,phases,hold);
  shapeDriver.update(b,kg,state.effort);
  blink.value=state.blink;
  ribLift.value=state.air;
  for(const [i,side] of ['Left','Right'].entries()){
    armCenters.value[2*i].setFromMatrixPosition(b[side+'Arm'].matrixWorld);
    armCenters.value[2*i+1].setFromMatrixPosition(b[side+'ForeArm'].matrixWorld);
  }

}
// This mesh has duplicate vertices at UV and material seams. Combine the
// normals only at coincident positions. Keep hard edges around eyes and lips.
function smoothSkin(g){
  const {position:p,normal:n}=g.attributes,groups=new Map();
  for(let i=0;i<p.count;i++){
    const key=Math.round(p.getX(i)*1e5)+','+Math.round(p.getY(i)*1e5)+','+Math.round(p.getZ(i)*1e5);
    const group=groups.get(key);
    if(group)group.push(i);else groups.set(key,[i]);
  }
  const sum=new T.Vector3(),v=new T.Vector3();
  for(const ids of groups.values()){
    if(ids.length<2)continue;
    sum.setScalar(0);
    for(const i of ids)sum.add(v.fromBufferAttribute(n,i));
    sum.normalize();
    for(const i of ids)if(v.fromBufferAttribute(n,i).dot(sum)>.52)n.setXYZ(i,sum.x,sum.y,sum.z);
  }
  n.needsUpdate=true;
}
function styleAthlete(mesh){
  const g=mesh.geometry, pos=g.attributes.position;
  const correction=new Float32Array(pos.count*3),tone=new Float32Array(pos.count*2);

  const coords=new Float32Array(pos.count*3),profile=new Float32Array(pos.count*4);
  const sides=new Float32Array(pos.count*2);
  const legs=new Float32Array(pos.count*4),trunk=new Float32Array(pos.count*4);
  const axes=['Left','Right'].map(side=>{
    const at=n=>rig.rest.get(rig.bones[side+n]).wp;
    const segment=(a,b)=>({a:at(a),v:at(b).clone().sub(at(a))});
    return [segment('Arm','ForeArm'),segment('UpLeg','Leg'),segment('ForeArm','Hand'),segment('Leg','Foot')];
  });
  const p=new T.Vector3(), inv=mesh.matrixWorld.clone().invert();
  // Use an analytic outward direction shared by both sides of UV seams.
  const bulgeAxis=new Float32Array(pos.count*3),toLocal=new T.Matrix3().setFromMatrix4(inv);
  const radial=new T.Vector3(),hipAxis=new T.Vector3();
  const bell=x=>Math.exp(-x*x);
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
    // Across the top of the shoulder, let the clavicle carry the trapezius.
    // Pulling the inner vertices with the humerus pinches the neckline.
    if(raisedArms&&p.y>1.40&&Math.abs(p.x)<.28){
      const {skinIndex,skinWeight}=g.attributes;
      let humerus=-1,collar=-1;
      for(let j=i*4;j<i*4+4;j++){
        const n=mesh.skeleton.bones[skinIndex.array[j]].name;
        if(n.startsWith('upperarm_'))humerus=j;
        if(n.startsWith('clavicle_'))collar=j;
      }
      if(humerus>=0&&collar>=0){
        const w=skinWeight.array[humerus]*.82*T.MathUtils.smoothstep(p.y,1.40,1.50)*
          (1-T.MathUtils.smoothstep(Math.abs(p.x),.135,.265));
        skinWeight.array[humerus]-=w;
        skinWeight.array[collar]+=w;
      }
    }
    let core=0,leg=0,calf=0,arm=0,forearm=0,digit=0,toes=0;
    for(let j=0;j<4;j++){
      const name=mesh.skeleton.bones[g.attributes.skinIndex.array[4*i+j]].name;
      const w=g.attributes.skinWeight.array[4*i+j];
      if(/^(pelvis|spine_)/.test(name))core+=w;
      if(/^thigh_/.test(name))leg+=w;
      if(name.startsWith('calf_'))calf+=w;
      if(/^upperarm_/.test(name))arm+=w;
      if(name.startsWith('lowerarm_'))forearm+=w;
      if(name.startsWith('ball_'))toes+=w;
      if(/^(index|middle|ring|pinky|thumb)_/.test(name))digit+=w;
    }
    const h=p.y;
    coords.set([Math.abs(p.x),h,core+leg],3*i);
    // Leave room at the waist while folding the torso over the hips.
    if(exercise==='situp'||exercise==='crunch'){
      const belt=core*bell((h-1.103)/.107);
      p.x*=1+.075*belt;
      p.z*=1+.084*belt;
    }
    // Gentle athletic taper and a little more volume over the upper thighs.
    p.x*=1+core*(.045*bell((h-1.39)/.12)-.045*bell((h-1.12)/.105));
    p.z*=1+.028*core*bell((h-1.37)/.08);
    const cloth=(core+leg)*T.MathUtils.smoothstep(h,.705,.74)*(1-T.MathUtils.smoothstep(h,1.02,1.055));
    p.x*=1+.024*cloth;
    p.z*=1+.043*cloth;
    // Sculpt shallow paired forms in the bind pose. These follow the torso
    // through skinning and never depend on the selected highlight colour.
    const x=Math.abs(p.x),frontMask=core*T.MathUtils.smoothstep(p.z,.01,.082);
    if(raisedArms){
      const cap=bell((x-.204)/.052)*T.MathUtils.smoothstep(h,1.421,1.502);
      p.y+=(['stepjack','kickclap'].includes(exercise)?.010:.018)*cap;
    }
    const pec=bell((x-.083)/.074)*bell((h-1.355)/.061);
    const line=bell(x/.010)*bell((h-1.27)/.19);
    const abs=bell((x-.042)/.038)*(bell((h-1.243)/.034)+bell((h-1.169)/.033)+.74*bell((h-1.097)/.037));
    p.z+=frontMask*(.013*pec+.0055*abs-.002*line);
    // Broad occlusion in the folds, kept in bind space so it follows the skin.
    const underPec=bell((h-1.29-.014*bell(x/.055))/.018)*bell((x-.088)/.076);
    const serratus=bell((x-.133)/.044)*bell((h-1.245)/.104);
    let shade=frontMask*(.072*pec+.069*abs-.094*line-.136*underPec-.055*serratus);
    const dorsal=core*(1-T.MathUtils.smoothstep(p.z,-.092,-.026));
    shade+=dorsal*bell((h-1.31)/.21)*(.067*bell((x-.084)/.058)-.145*bell(x/.021));
    shade-=.092*arm*bell((h-1.378)/.067)*bell((x-.18)/.053);
    shade-=.068*calf*bell((h-.365)/.058);
    if(leg>0){
      const quad=bell((h-.644)/.105)*bell((x-.155)/.062)*leg*T.MathUtils.smoothstep(p.z,.034,.085);
      p.z+=.006*quad;
      shade+=.075*quad-.08*leg*bell((x-.071)/.05)*bell((h-.72)/.19);
    }
    if(toes>0){
      // Soft separation in the four toe webs, preserving sole height.
      const web=bell((x-.192)/.003)+bell((x-.212)/.003)+bell((x-.229)/.003)+bell((x-.244)/.003);
      const tip=toes*T.MathUtils.smoothstep(p.z,.15,.182);
      shade-=.22*web*tip;
      p.z-=.002*web*tip;
    }
    tone.set([shade,digit+toes],2*i);
    // Bell-shaped displacements in metres, tapered to zero at joint seams.
    const side=p.x>0?0:1;
    sides[2*i]=side;
    if(arm+forearm>0){
      const axis=axes[side][0],offset=p.clone().sub(axis.a);
      const shoulder=bell(offset.length()/.108)*Math.sqrt(arm);
      const joint=offset.clone().sub(axis.v),elbow=bell(joint.length()/.065)*(arm+forearm);
      // Approximate outward radial direction, with less lift in the inner crease.
      const lift=offset.normalize().multiplyScalar(.022*shoulder);
      lift.addScaledVector(joint.normalize(),.012*elbow*(1-.8*Math.max(0,joint.z)));
      lift.applyMatrix3(toLocal).toArray(correction,3*i);
    }
    const frontAir=T.MathUtils.smoothstep(p.z,.005,.085);
    const ribs=bell((h-1.32)/.122),diaphragm=bell((h-1.17)/.10);
    sides[2*i+1]=core*(frontAir*(.004*ribs+.0024*diaphragm)
      +.0017*ribs*bell((x-.139)/.051)*T.MathUtils.smoothstep(p.z,-.06,.02));
    // Keep chest and back displacements on opposite sides of the torso.
    const back=core*(1-T.MathUtils.smoothstep(p.z,-.095,-.025));
    const waist=bell((h-1.155)/.108);
    trunk.set([.010*pec*frontMask*T.MathUtils.smoothstep(x,0,.042),
      .006*abs*frontMask,
      .005*waist*core*bell((x-.132)/.045)*T.MathUtils.smoothstep(p.z,-.06,.055),
      .009*back*bell((x-.108)/.071)*bell((h-1.278)/.139)],4*i);
    radial.set(p.x*.48,0,p.z+.014);
    const largest=Math.max(arm,leg,forearm,calf);
    if(largest>0){
      const index=largest===arm?0:largest===leg?1:largest===forearm?2:3;
      const {a,v}=axes[side][index];
      const u=p.clone().sub(a).dot(v)/v.lengthSq();
      radial.copy(p).sub(a).addScaledVector(v,-u);
      const front=T.MathUtils.smoothstep(radial.z,-.032,.032);
      if(index===0){
        profile.set([.014*arm*front*belly(u,.54,.216),
          .010*arm*(1-front)*belly(u,.46,.262),
          .007*arm*belly(u,.225,.156),0],4*i);
      }else if(index===1){
        legs[4*i]=.011*leg*(.28+.72*front)*belly(u,.54,.276);
        legs[4*i+1]=.009*leg*(1-front)*belly(u,.46,.27);
      }else if(index===2)profile[4*i+3]=.0045*forearm*belly(u,.32,.24);
      else legs[4*i+2]=.008*calf*(1-front)*belly(u,.363,.216);
    }
    // Soften the hip transition and keep floor-facing surfaces anchored.
    const glute=(core+leg)*bell((x-.10)/.08)*bell((h-.933)/.074)*
      (1-T.MathUtils.smoothstep(p.z,-.128,-.062));
    legs[4*i+3]=.007*glute;
    if(glute>.001)radial.lerp(hipAxis.set(p.x*.42,0,-.13),Math.min(1,glute));
    radial.normalize().applyMatrix3(toLocal).toArray(bulgeAxis,3*i);
    p.applyMatrix4(inv);
    pos.setXYZ(i,p.x,p.y,p.z);
  }
  if(raisedArms)g.attributes.skinWeight.needsUpdate=true;
  pos.needsUpdate=true;
  g.computeVertexNormals();
  smoothSkin(g);
  g.setAttribute('jointLift',new T.BufferAttribute(correction,3));
  g.setAttribute('skinTone',new T.BufferAttribute(tone,2));
  g.computeBoundingSphere();
  g.setAttribute('restFit',new T.BufferAttribute(coords,3));
  g.setAttribute('bulgeAxis',new T.BufferAttribute(bulgeAxis,3));
  g.setAttribute('muscleShape',new T.BufferAttribute(profile,4));
  g.setAttribute('legShape',new T.BufferAttribute(legs,4));
  g.setAttribute('trunkShape',new T.BufferAttribute(trunk,4));
  g.setAttribute('bodySide',new T.BufferAttribute(sides,2));
  const mat=mesh.material;
  mat.roughness=raisedArms?.7:.64;
  mat.customProgramCacheKey=()=>['stepjack','kickclap'].includes(exercise)?'stepjack':raisedArms?'overhead':'base';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.shorten=contraction;
    Object.assign(shader.uniforms,{armCenters,ribLift},shapeDriver.uniforms);
    shader.vertexShader=`
      uniform vec3 armCenters[4];
      uniform vec4 armDrive[2],legDrive[2],trunkDrive[2];
      attribute vec4 legShape,trunkShape;
      varying float contour;
      uniform float ribLift;
      attribute vec3 jointLift;
      attribute vec2 skinTone;
      varying vec2 surfaceTone;
      attribute vec3 bulgeAxis;
      attribute vec4 muscleShape;
      attribute vec2 bodySide;
      attribute vec3 restFit;
      varying vec3 fit;
    `+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      fit=restFit;
      surfaceTone=skinTone;
      float side=bodySide.x;
      float displacement=dot(mix(armDrive[0],armDrive[1],side),muscleShape)
        +dot(mix(legDrive[0],legDrive[1],side),legShape)
        +dot(mix(trunkDrive[0],trunkDrive[1],side),trunkShape);
      float bulge=clamp(displacement,-.003,.016);
      contour=bulge*70.;
      transformed+=bulgeAxis*(bulge+bodySide.y*ribLift);
      // Restore volume where blending rotated bones compressed the surface.
      vec3 lift=mat3(skinMatrix)*jointLift;
      float retained=length(lift)/max(length(jointLift),.000001);
      transformed+=jointLift*clamp(3.0*(1.0-retained),0.0,1.65);
    `).replace('#include <skinning_vertex>',`#include <skinning_vertex>
      // Soften the transition between upper and lower arm normals in the
      // posed frame. Restrict it to outer surfaces of the joint itself.
      ${raisedArms?`
      // Blend out the clavicle crease only as the arm rises.
      float elevation=smoothstep(-.09,.102,armCenters[1].y-armCenters[0].y);
      float outer=abs((modelMatrix*vec4(transformed,1.)).x);
      ${['stepjack','kickclap'].includes(exercise)?`
        // Track the torso while it shifts over the support foot.
        outer=abs((modelMatrix*vec4(transformed,1.)).x-.5*(armCenters[0].x+armCenters[2].x));
        float peak=mix(.184,.161,smoothstep(.10,.25,armCenters[1].y-armCenters[0].y));
        float collar=.015*(1.-smoothstep(.0,.057,abs(outer-peak)));
      `:`
        float collar=.009*(1.-smoothstep(.0,.048,abs(outer-.178)));
      `}
      transformed+=mat3(bindMatrixInverse)*vec3(0.,collar*elevation*smoothstep(1.42,1.49,fit.y),0.);
      `:''}
      if(dot(jointLift,jointLift)>1.e-12){
        vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
        vec3 upper=wp-mix(armCenters[0],armCenters[2],bodySide.x);
        vec3 lower=wp-mix(armCenters[1],armCenters[3],bodySide.x);
        vec3 outward=length(upper)<length(lower)?upper:lower;
        float amount=length(upper)<length(lower)?
          ${raisedArms?'.31':'.68'}*(1.-smoothstep(.071,.135,length(upper))):
          .83*(1.-smoothstep(.050,.092,length(lower)));
        vec3 target=normalize(mat3(viewMatrix)*outward);
        vNormal=normalize(mix(vNormal,target,amount*smoothstep(-.4,.44,dot(vNormal,target))));
      }
    `);
    shader.fragmentShader='varying float contour; varying vec2 surfaceTone; uniform float shorten; varying vec3 fit;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb*=1.+.085*contour;
        float muscle=smoothstep(.55,.95,diffuseColor.r-diffuseColor.g);
        float neutral=1.-smoothstep(.35,.72,diffuseColor.r-diffuseColor.g);
        diffuseColor.rgb*=1.+neutral*(surfaceTone.x+surfaceTone.y*vec3(.032,-.018,-.023));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.016,.009),muscle*shorten*.63);
        float hem=fit.y-.722+.017*smoothstep(.14,.21,fit.x);
        float waist=${exercise==='situp'||exercise==='crunch'?'1.063':'1.036'}-fit.y-.012*smoothstep(.09,.18,fit.x);
        float fabric=smoothstep(-.003,.003,min(hem,waist))*smoothstep(.35,.65,fit.z);
        vec3 navy=mix(vec3(.012,.024,.046),vec3(.032,.067,.097),smoothstep(.155,.186,fit.x));
        navy*=mix(.52,1.,smoothstep(.032,.036,waist));
        float trim=1.-smoothstep(.002,.006,abs(hem-.014));
        navy=mix(navy,vec3(.07,.58,.5),trim);
        float heat=smoothstep(.76,.94,diffuseColor.r)*(1.-smoothstep(.14,.29,diffuseColor.b));
        ${trainingMap?'heat=max(heat,smoothstep(.28,.55,diffuseColor.b));':''}
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(navy,diffuseColor.rgb,heat*.72${exercise==='situp'||exercise==='crunch'?'*smoothstep(.114,.164,waist)':''}),fabric);
      `).replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
        // Blend the deformed surface normal into the smooth skin normal.
        vec3 surface=cross(dFdx(vViewPosition),dFdy(vViewPosition));
        surface*=inversesqrt(max(dot(surface,surface),1.e-20));
        normal=normalize(mix(normal,surface,.19*clamp(abs(contour),0.,1.)*max(0.,dot(normal,surface))));
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
        roughnessFactor=mix(clamp(roughnessFactor+.06*surfaceTone.y-.06*contour,.56,.78),.9,fabric);
      `).replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
        // Warm diffuse bounce on unmarked skin, including the shadow side.
        float skin=neutral*(1.-fabric)*(1.-heat);
        float wrap=1.-max(dot(normal,normalize(vViewPosition)),0.);
        reflectedLight.indirectDiffuse+=skin*diffuseColor.rgb*vec3(.096,.048,.031)*(.36+wrap*wrap);
        reflectedLight.directSpecular*=mix(1.,.77,skin);`);
  };
}
// Feather just the active overlay, preserving the original neutral skin and fault colours.
function softenOverlay(mesh){
  const index=mesh.geometry.index?.array;
  if(!index)return;
  const colours=mesh.userData.muscleProfiles[exercise];
  const count=colours.length/3;
  const sum=new Float32Array(colours.length), degree=new Uint16Array(count);
  for(let i=0;i<index.length;i+=3){
    for(let j=0;j<3;j++){
      const a=index[i+j], b=index[i+(j+1)%3];
      degree[a]++;degree[b]++;
      for(let c=0;c<3;c++){
        sum[a*3+c]+=colours[b*3+c];
        sum[b*3+c]+=colours[a*3+c];
      }
    }
  }
  for(let i=0;i<colours.length;i++){
    const n=degree[Math.floor(i/3)];
    if(n)colours[i]=.45*colours[i]+.55*sum[i]/n;
  }
}

// Fade contact shading with distance from the floor. No additional shadow maps.
// Project a soft ellipse along each supporting segment. Fade the elevated
// endpoint independently so a raised heel cannot darken the whole sole.
const contacts=[];
function addContacts(bones){
  const plane=new T.PlaneGeometry(1,1);
  function patch(start,end,radius,offsetA,offsetB,opacity){
    const a=bones[start],b=bones[end];
    if(!a||!b)return;
    const mat=new T.ShaderMaterial({
      transparent:true,depthWrite:false,uniforms:{weight:{value:new T.Vector2()}},
      vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 v;uniform vec2 weight;
        void main(){
          float alpha=mix(weight.x,weight.y,smoothstep(-.19,.19,v.y));
          float d=dot(v,v);
          gl_FragColor=vec4(.067,.115,.14,alpha*(.39*exp(-22.*d)+.61*exp(-55.*d)));
        }`
    });
    const shade=new T.Mesh(plane,mat);
    shade.rotation.order='YXZ';
    shade.rotation.x=-Math.PI/2;
    shade.renderOrder=1;
    scene.add(shade);
    contacts.push({shade,a,b,radius,offsetA,offsetB,opacity});
  }
  for(const side of ['Left','Right']){
    patch(side+'Foot',side+'ToeBase',.355,.075,.032,.64);
    patch(side+'Hand',side+'HandMiddle1',.28,.038,.023,.46);
    patch(side+'ForeArm',side+'Hand',.34,.045,.038,.29);
    patch(side+'Leg',side+'Leg',.42,.065,.065,.43);
  }
  patch('Hips','Spine',.96,.133,.124,.4);
  patch('Spine1','Spine2',1.08,.135,.134,.36);
  patch('Head','HeadTop_End',.57,.09,.094,.32);
}
const contactA=new T.Vector3(),contactB=new T.Vector3();
function updateContacts(){
  for(const {shade,a,b,radius,offsetA,offsetB,opacity} of contacts){
    a.getWorldPosition(contactA);b.getWorldPosition(contactB);
    const h1=Math.max(0,contactA.y-offsetA),h2=Math.max(0,contactB.y-offsetB);
    const gap=Math.min(h1,h2);
    shade.visible=gap<.39;
    if(!shade.visible)continue;
    const dx=contactB.x-contactA.x,dz=contactB.z-contactA.z;
    shade.position.lerpVectors(contactA,contactB,.5);
    shade.position.y=-.001;
    shade.rotation.y=Math.atan2(-dx,-dz);
    const width=radius+gap*1.62;
    shade.scale.set(width,width+2.55*Math.hypot(dx,dz),1);
    const fade=h=>opacity*(.61*Math.exp(-34*h)+.39*Math.exp(-10*h));
    shade.material.uniforms.weight.value.set(fade(h1),fade(h2));
  }
}

// All measurements use world-space bones. The camera only projects the drawing.
const lesson=lessons[exercise],steps=lesson&&stages(meta.phases,lesson);
const paths=new Map(),contraction={value:0};
let teaching=false,focus=false,jointIndex=0;
const isLeg=['squat','dbgoblet'].includes(exercise);
function point(side,name){
  const bone=rig.bones[side+name]??rig.bones[name];
  return bone.getWorldPosition(new T.Vector3());
}
function currentJoint(){
  return lesson.checks ? lesson.checks[(steps.index(time)+jointIndex)%4] : lesson.angles[jointIndex];
}
function limb(side){
  return jointsByName[currentJoint()].map(name=>point(side,name));
}
function samplePath(key){
  if(!lesson||lesson.checks||paths.get(key)?.Left.length>=40)return;
  if(!paths.has(key))paths.set(key,{Left:[],Right:[],LeftWrist:[],RightWrist:[]});
  for(const side of ['Left','Right']){
    const db=lesson.track==='啞鈴' ? dumbbells[dumbbells.length===1||side==='Left'?0:1] : null;
    if(db)paths.get(key)[side+'Wrist'].push(point(side,'Hand'));
    paths.get(key)[side].push(db?db.getWorldPosition(new T.Vector3()):point(side,lesson.bone));
  }
}
const teach=document.createElement('button'),detail=document.createElement('button');
teach.textContent='教學';
detail.textContent='特寫';
teach.hidden=detail.hidden=true;
for(const button of [teach,detail])button.setAttribute('aria-pressed','false');
document.querySelector('.tops').prepend(teach,detail);
const readout=document.createElement('div');
readout.id='analysis-panel';
readout.hidden=true;
readout.innerHTML='<button aria-label="切換關節角度"></button><strong></strong><small></small>';
const angleButton=readout.firstElementChild;
angleButton.onclick=()=>{
  if(lesson.checks)strip.children[(steps.index(time)+1)%4].click();
  else jointIndex=1-jointIndex;
  needsRender=true;
};
const strip=document.createElement('div');
strip.id='keyframes';
strip.hidden=true;
strip.setAttribute('role','group');
strip.setAttribute('aria-label','點選姿勢並暫停');
for(const [i,label] of (lesson?.labels??[]).entries()){
  const button=document.createElement('button');
  button.textContent=label;
  button.onclick=()=>{
    playing=false;loops=0;time=prevTime=steps.times[i];lastPose=NaN;
    if(lesson.checks)setFocus(true);
    parent.postMessage({type:'movement3d-freeze',position:time},location.origin);
  };
  strip.append(button);
}
document.body.append(strip);
const overlay=document.createElement('canvas');
overlay.hidden=true;
overlay.setAttribute('aria-hidden','true');
overlay.style.cssText='position:absolute;inset:0;pointer-events:none';
$('viewport').append(overlay,readout);
function enableLessons(){
  teach.hidden=!lesson||!reportProgress;
  document.body.classList.toggle('lesson',!teach.hidden);
}
function setFocus(value){
  focus=value;
  detail.setAttribute('aria-pressed',String(value));
  detail.textContent=value?'全身':'特寫';
  needsRender=true;
}
detail.onclick=()=>{setFocus(!focus);view();};
teach.onclick=()=>{
  teaching=!teaching;
  document.body.classList.toggle('teaching',teaching);
  teach.setAttribute('aria-pressed',String(teaching));
  teach.textContent=teaching?'退出教學':'教學';
  $('muscle').textContent=teaching?'肌群':'出力肌群';
  overlay.hidden=readout.hidden=strip.hidden=detail.hidden=!teaching;
  faultOn=false;faultLoop=0;jointIndex=0;setFocus(false);
  applyFaultState();
};
const guided=params.get('support');
let workingSide=guided==='Right'?'Right':'Left';
if(['singlebridge','singlecalf','bulgarian'].includes(exercise)&&!guided&&!portraitPreview){
  const button=document.createElement('button');
  button.textContent='左腳';
  button.setAttribute('aria-label','切換支撐腳，目前左腳');
  button.onclick=()=>{
    if(!rig)return;
    workingSide=rig.flipSide()?'Right':'Left';
    button.textContent=workingSide==='Left'?'左腳':'右腳';
    button.setAttribute('aria-label','切換支撐腳，目前'+button.textContent);
    paths.clear();boundsCache.clear();fitBounds();lastPose=NaN;view();needsRender=true;
  };
  document.querySelector('.angles').append(button);
}
function nearSide(){
  if(['singlebridge','singlecalf','bulgarian'].includes(exercise))return workingSide;
  if(exercise==='sideplank')return workingSide;
  if(lesson.firstSide&&!(playing&&focus)){
    const first=lesson.firstSide;
    return time<.5?first:(first==='Left'?'Right':'Left');
  }
  const yaw=(orbit??presets[angle]).yaw;
  return Math.sin(yaw)>=0?'Left':'Right';
}
function paintLesson(){
  if(!teaching||!rig){contraction.value=0;return;}
  const bad=faultOn;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  if(overlay.width!==canvas.width||overlay.height!==canvas.height){
    overlay.width=canvas.width;overlay.height=canvas.height;
  }
  const ctx=overlay.getContext('2d');
  ctx.setTransform(overlay.width/w,0,0,overlay.height/h,0,0);
  ctx.clearRect(0,0,w,h);
  camera.updateMatrixWorld();
  const left=limb('Left'),right=limb('Right');
  const side=nearSide();
  const joints=side==='Left'?left:right;
  const [a,b,c]=joints;
  const jointDegrees=T.MathUtils.radToDeg(a.clone().sub(b).angleTo(c.clone().sub(b)));
  // Illustrative shortening only. No force or activation measurement.
  const primary=jointIndex?jointsByName[lesson.angles[0]].map(name=>point(side,name)):joints;
  const [base,pivot,end]=primary;
  const primaryAngle=T.MathUtils.radToDeg(base.clone().sub(pivot).angleTo(end.clone().sub(pivot)));
  const straight=T.MathUtils.smoothstep(primaryAngle,45,170);
  contraction.value=highlighted&&!bad&&['squat','pushup','situp','dbcurl','dbfloorpress'].includes(exercise)?(exercise==='dbcurl'||exercise==='situp'?1-straight:straight):0;
  readout.classList.toggle('bad',bad);
  const stage=steps.index(time);
  const joint=currentJoint();
  const angleLabel=joint+' '+Math.round(jointDegrees)+'° ⇄';
  if(angleButton.textContent!==angleLabel)angleButton.textContent=angleLabel;
  const labelKey=[bad,stage,highlighted,joint,kg,side].join('-');
  if(readout.dataset.state!==labelKey){
    readout.dataset.state=labelKey;
    const compareTip=exercise==='dbfloorpress'&&stage===2?'放下時留意雙肘外張':
      stage===0&&exercise==='squat'?'下蹲時留意膝蓋內夾':
      stage===0&&exercise==='situp'?'捲起時留意過度低頭':
      stage===0&&exercise==='dbcurl'?'彎舉時留意手肘前抬':lesson.bad??fault?.bad;
    readout.children[1].textContent=bad?'錯誤 · '+compareTip:lesson.cues[stage];
    const track=lesson.track==='啞鈴'&&!kg?'手腕':lesson.track;
    const prefix=lesson.firstSide?(side==='Left'?'左':'右'):'';
    readout.children[2].textContent=lesson.checks?'定姿觀察 · 點下方看局部特寫':
      prefix+track+'軌跡 · 點角度看'+lesson.angles[1-jointIndex]+'關節';
    [...strip.children].forEach((button,i)=>button.setAttribute('aria-pressed',String(stage===i)));
  }
  const xy=v=>{const p=v.clone().project(camera);return [(1+p.x)*w/2,(1-p.y)*h/2]};
  const ink=bad?'#b54d16':'#006a71';
  function line(points,colour,width,dash=[]){
    ctx.beginPath();
    points.forEach((p,i)=>i?ctx.lineTo(...xy(p)):ctx.moveTo(...xy(p)));
    ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.setLineDash(dash);ctx.stroke();
  }
  ctx.lineCap='round';ctx.lineJoin='round';
  if(exercise==='pushup'&&!jointIndex){
    const hip=rig.bones[side+'UpLeg'].getWorldPosition(new T.Vector3());
    const ankle=rig.bones[side+'Foot'].getWorldPosition(new T.Vector3());
    line([a,ankle],'#ffffffdc',3);
    line([a,ankle],'#406576',1.6,[5,5]);
    ctx.beginPath();ctx.arc(...xy(hip),4,0,2*Math.PI);
    ctx.fillStyle=ink;ctx.fill();ctx.setLineDash([]);ctx.strokeStyle='white';ctx.stroke();
  }
  if(isLeg && !jointIndex && Math.abs(Math.cos((orbit??presets[angle]).yaw))>.7){
    const farSide=side==='Left'?right:left;
    line(farSide,'#ffffffce',3.5);line(farSide,ink,1.5);
  }
  const trail=paths.get(bad?'bad':'normal')?.[side+(lesson.track==='啞鈴'&&!kg?'Wrist':'')];
  if(trail&&!lesson.checks){line(trail,'#ffffffcd',4);line(trail,ink,2,[4,5]);}
  line(joints,'#ffffffe0',4.5);line(joints,ink,2);
  for(const [i,v] of joints.entries()){
    ctx.beginPath();ctx.arc(...xy(v),i===1?5:3.5,0,2*Math.PI);
    ctx.fillStyle=ink;ctx.fill();ctx.strokeStyle='white';ctx.lineWidth=1.7;ctx.stroke();
  }
}

const prop=createProps(exercise);scene.add(prop);
// Keep the actual grip bar opaque. Fade just the foreground upright when
// it crosses the body in profile, including during free camera rotation.
const wall=exercise==='wallsit'?prop.children[0]:null;
if(wall)wall.material.transparent=true;
const uprights=['pullup','chinup','scappull','invertedrow'].includes(exercise)?prop.children.filter(o=>o.geometry.type==='BoxGeometry'&&o.geometry.parameters.height>.85):[];
for(const post of uprights){
  post.material=post.material.clone();
  post.material.transparent=true;
}
const presets=cameraPresets(exercise),boundsCache=new Map();
// Standard views keep vertical page scrolling. A horizontal drag or the
// fourth button unlocks both axes; a preset always restores the original fit.
if(trainingMap){
  presets.three={yaw:Math.PI,pitch:.08,label:'背面'};
  presets.front.pitch=.08;
}
const canvas=renderer.domElement;
const toolbar=document.querySelector('.angles');
const freeButton=document.createElement('button');
freeButton.textContent='自由';
freeButton.setAttribute('aria-label','自由視角，拖曳旋轉，雙指縮放，再按一次還原');
freeButton.setAttribute('aria-pressed','false');
toolbar.append(freeButton);
Object.assign(toolbar.style,{width:'min(96%, 320px)',boxSizing:'border-box'});
for(const button of toolbar.children){
  Object.assign(button.style,{flex:'1 1 auto',paddingInline:'4px',fontSize:'clamp(12px,3.65vw,15px)'});
}
const hint=document.createElement('div');
hint.textContent='拖曳旋轉 · 雙指縮放';
Object.assign(hint.style,{position:'absolute',bottom:'62px',left:'50%',transform:'translateX(-50%)',
  padding:'6px 12px',borderRadius:'18px',fontSize:'13px',whiteSpace:'nowrap',color:'white',
  background:'#203e38dd',pointerEvents:'none',display:'none'});
document.body.append(hint);
const pointers=new Map();
let orbit=null,hintTimer;
canvas.style.cursor='grab';
canvas.style.touchAction='pan-y';
canvas.style.webkitTouchCallout='none';
canvas.style.userSelect='none';
function unlock(){
  if(orbit)return;
  orbit={yaw:presets[angle].yaw,pitch:presets[angle].pitch,zoom:1};
  canvas.style.touchAction='none';
  freeButton.setAttribute('aria-pressed','true');
}
function selectPreset(name){
  pointers.clear();
  orbit=null;
  angle=name;
  canvas.style.cursor='grab';
  canvas.style.touchAction='pan-y';
  freeButton.setAttribute('aria-pressed','false');
  hint.style.display='none';
  view();
}
freeButton.onclick=()=>{
  if(orbit){selectPreset(angle);return;}
  unlock();
  view();
  hint.style.display='block';
  clearTimeout(hintTimer);
  hintTimer=setTimeout(()=>hint.style.display='none',1900);
};
function adjust(dx,dy,scale=1){
  unlock();
  hint.style.display='none';
  orbit.yaw-=dx*2*Math.PI/Math.max(canvas.clientWidth,280);
  orbit.pitch=T.MathUtils.clamp(orbit.pitch+dy*2.3/Math.max(canvas.clientHeight,180),0,1.47);
  orbit.zoom=T.MathUtils.clamp(orbit.zoom*scale,.75,3);
  view();
}
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||pointers.size>=2)return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,dragging:false});
  canvas.style.cursor='grabbing';
});
canvas.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId);
  if(!p)return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(pointers.size===2){
    const other=[...pointers.values()].find(v=>v!==p);
    const distance=(x,y)=>Math.max(12,Math.hypot(other.x-x,other.y-y));
    adjust(0,0,distance(e.clientX,e.clientY)/distance(p.x,p.y));
  }else{
    if(!p.dragging && Math.hypot(dx,dy)<5)return;
    if(!orbit && e.pointerType==='touch' && Math.abs(dy)>Math.abs(dx))return;
    p.dragging=true;
    adjust(dx,dy);
  }
  p.x=e.clientX;p.y=e.clientY;
});
function release(e){
  pointers.delete(e.pointerId);
  if(!pointers.size)canvas.style.cursor='grab';
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,release);
canvas.addEventListener('wheel',e=>{
  if(!orbit||e.ctrlKey)return;
  e.preventDefault();
  adjust(0,0,Math.exp(-e.deltaY*.0015));
},{passive:false});
freeButton.addEventListener('keydown',e=>{
  const move={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,12],ArrowDown:[0,-12],
    '+':[0,0,1.1],'-':[0,0,1/1.1]}[e.key];
  if(move){e.preventDefault();adjust(...move);}
  if(e.key==='Escape')selectPreset(angle);
});
function view(){
  needsRender=true;camera.zoom=orbit?.zoom??1;
  const {yaw,pitch}=orbit??presets[angle],target=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  const w=Math.max(1,$('viewport').clientWidth),h=Math.max(1,$('viewport').clientHeight);
  const bottom=document.querySelector('.angles').offsetHeight+12+(teaching?strip.offsetHeight+4:0);
  const top=portraitPreview||trainingMap?0:teaching?Math.max(58,readout.offsetHeight+10):(document.body.classList.contains('has-hud')?0:48);
  const usable=T.MathUtils.clamp(1-(top+bottom)/h,.40,.95);
  camera.setViewOffset(w,h,0,(bottom-top)/2,w,h);
  camera.aspect=w/h;camera.updateProjectionMatrix();let distance=cameraDistance(size,yaw,pitch,camera.aspect,usable);
  if(portraitPreview&&rig){
    target.copy(rig.bones.Head.getWorldPosition(new T.Vector3()));
    target.z-=.03*Math.sin(yaw)**2;
    distance=.63/usable;
  }
  if(teaching&&focus&&rig){
    target.copy(limb(nearSide())[1]);
    distance=Math.max(.72/(.63*usable),.72/(.63*camera.aspect))+.15;
  }
  if(wall){
    wall.material.opacity=T.MathUtils.smoothstep(Math.cos(yaw),-.42,-.02);
    wall.material.depthWrite=wall.material.opacity===1;
    wall.visible=wall.material.opacity>0;
  }
  for(const post of uprights){
    const near=post.position.x*Math.sin(yaw)>0;
    const across=Math.abs(post.position.x)*Math.cos(yaw);
    const fade=T.MathUtils.smoothstep(across,-.24,-.045)
      *(1-T.MathUtils.smoothstep(across,.38,.58));
    post.material.opacity=near?1-.9*fade:1;
    post.material.depthWrite=post.material.opacity===1;
  }
  camera.position.copy(target).add(new T.Vector3(Math.sin(yaw)*Math.cos(pitch)*distance,Math.sin(pitch)*distance,Math.cos(yaw)*Math.cos(pitch)*distance));camera.lookAt(target);
  document.querySelectorAll('[data-angle]').forEach(b=>{b.textContent=presets[b.dataset.angle].label;b.setAttribute('aria-pressed',String(!orbit&&b.dataset.angle===angle));});
}
const resize=new ResizeObserver(()=>{renderer.setSize($('viewport').clientWidth,$('viewport').clientHeight,false);view();});resize.observe($('viewport'));
document.querySelectorAll('[data-angle]').forEach(b=>b.onclick=()=>selectPreset(b.dataset.angle));$('muscle').onclick=()=>{highlighted=!highlighted;$('muscle').setAttribute('aria-pressed',String(highlighted));rig?.setHighlight(highlighted);needsRender=true;};
let levels={},selected=null;
if(trainingMap)canvas.addEventListener('pointerup',e=>{
  const point=pointers.get(e.pointerId);
  if(!rig||!point||point.dragging||pointers.size!==1)return;
  const rect=canvas.getBoundingClientRect();
  const key=pickMuscle(rig.meshes,camera,(e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height,levels);
  if(key)parent.postMessage({type:'muscle-picked',key},location.origin);
},true);
let reportProgress=false, lastReport=-Infinity;
addEventListener('keydown',e=>{if(e.key==='Escape' && reportProgress)post('movement3d-exit');});
addEventListener('message',e=>{
  if(e.source!==parent||e.origin!==location.origin)return;
  if(trainingMap){
    if(e.data?.type!=='training-map')return;
    levels=e.data.levels??{};
    selected=e.data.selected;
    if(rig)paintTrainingMap(rig.meshes,levels,selected);
    if(['front','three','side'].includes(e.data.angle))selectPreset(e.data.angle);
    needsRender=true;
    return;
  }
  if(e.data?.type==='movement3d-seek' && Number.isFinite(e.data.position)){
    playing=false;
    loops=0;
    time=T.MathUtils.clamp(e.data.position,0,1);
    prevTime=time;
    lastPose=NaN;
    return;
  }
  if(e.data?.type!=='movement3d-control')return;
  playing=!!e.data.playing;
  reportProgress=!!e.data.reportProgress;enableLessons();
  if([.25,.5,.75,1,1.25,1.5,2].includes(e.data.speed))speed=e.data.speed;
  if(typeof e.data.kg==='number'&&Number.isFinite(e.data.kg)&&normalizeKg(e.data.kg)!==kg){kg=normalizeKg(e.data.kg);if(dumbbells.length){setDumbbellKg(dumbbells,kg);rig.pose(posePhase(time));updateDumbbells(dumbbells,rig,bodyModel);view();needsRender=true;}}});
renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('WebGL context lost');});
async function load(){const parts=Array.from({length:10},(_,i)=>`assets/human-${String(i).padStart(2,'0')}.bin`);const chunks=await Promise.all(parts.map(async path=>{const r=await fetch(path);if(!r.ok)throw Error('Model fetch failed');return new Uint8Array(await r.arrayBuffer());}));const bytes=new Uint8Array(chunks.reduce((a,b)=>a+b.length,0));let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),gltf=await new GLTFLoader().parseAsync(raw,'');const avatar=readAvatar(params);
 // Load the portrait before the render loop can pose the skeleton.
 if(avatar.warrior)portraitTexture=await loadPortrait().catch(error=>{console.warn('Falling back to classic coach',error);return null;});
 if(disposed){portraitTexture?.dispose();return;}
 const body=new T.Group();body.scale.setScalar(1.8/1.680323797);body.add(gltf.scene);scene.add(body);bodyModel=body;softenFace(body);createBodyFullness(body).setFull(true);applyBody(body,avatar.body);slimArms(body,avatar.body);if(!portraitTexture)addHair(body,avatar.hair,avatar.skin);rig=createNaturalRig(body,trainingMap);applySkin(rig.meshes,avatar.skin);rig.meshes.forEach(styleAthlete);
 if(portraitTexture)addWarrior(body,rig.meshes[0],SKINS[avatar.skin],portraitTexture,blink);
 if(!trainingMap)rig.meshes.forEach(softenOverlay);addContacts(rig.bones);dumbbells=attachDumbbells(rig,body,meta.db,exercise,kg);rig.setExercise(exercise);if(workingSide==="Right")rig.flipSide();rig.setHighlight(highlighted);
 if(trainingMap){
   for(const mesh of rig.meshes){mesh.computeBoundingSphere();mesh.boundingBox=null;}
   paintTrainingMap(rig.meshes,levels,selected);
 }
 fitBounds();if(faultOn)applyFaultState();rig.pose(posePhase(time));updateDumbbells(dumbbells,rig,bodyModel);lastPose=time;updateHud();view();$("loading").hidden=true;post('movement3d-ready');}

// Eight circles per playback cycle. Ease into each reversal over 0.2 s.
// The bounds sampler still evaluates one complete geometric revolution.
function posePhase(t){
  if(trainingMap)return .154;
  if(meta.db)return loadedPhase(exercise,t,kg);
  if(exercise!=='armcircle')return effortTime(t,phases);
  return armCirclePhase(t);
}
function fitBounds(){
 if(!rig)return;
 if(trainingMap){
   rig.pose(posePhase(time));
   bodyModel.updateMatrixWorld(true);
   bounds.setFromObject(bodyModel,true).expandByScalar(.025);
   for(const mesh of rig.meshes)mesh.computeBoundingSphere();
   return;
 }
 // Keep the reference camera fixed when comparing two poses at the same time.
 if(teaching && boundsCache.has('normal')){
   bounds.copy(boundsCache.get('normal'));
   if(faultOn&&!lesson.checks&&!paths.has('bad')){
     for(let j=0;j<40;j++){rig.pose(j/40);updateDumbbells(dumbbells,rig,bodyModel);samplePath('bad');}
   }
   return;
 }
 const cacheKey=faultOn?(faultLoop%2===0?'bad':'good'):'normal';if(boundsCache.has(cacheKey)){bounds.copy(boundsCache.get(cacheKey));return;}bounds.makeEmpty();if(dumbbells.length)setDumbbellKg(dumbbells,60);
 for(let i=0;i<40;i++){rig.pose(i/40);updateDumbbells(dumbbells,rig,bodyModel);samplePath(cacheKey);bounds.union(new T.Box3().setFromObject(bodyModel,true));}
 if(dumbbells.length)setDumbbellKg(dumbbells,kg);
 bounds.expandByScalar(.039);bounds.min.y=Math.min(0,bounds.min.y);if(prop.children.length)bounds.union(new T.Box3().setFromObject(prop));boundsCache.set(cacheKey,bounds.clone());
}
load().catch(fail);
let last=performance.now();const duration=['squat','pushup'].includes(exercise)?5.6:['lunge','dbrevlunge'].includes(exercise)?7:exercise==='sidebend'?13:exercise==='birddog'?9:exercise==='burpee'?3.6:exercise==='stepjack'?3.2:exercise==='jack'?2.4:exercise==='armcircle'?8.4:exercise==='punch'?2.4:exercise==='uppercut'?3.2:meta.duration;
// Breathing + tempo HUD (strength reps only): 吸氣 while lowering, 停 on the pause, 吐氣 on the effort.
const phases=['lunge','dbrevlunge'].includes(exercise)?[0,.5].flatMap(start=>[
  {a:start+.125,b:start+.23,k:'ecc'},{a:start+.23,b:start+.27,k:'hold'},{a:start+.27,b:start+.375,k:'con'}
]):meta.phases,hud=$('hud');let hudKey='';
if(phases&&params.get('hud')!=='0'){
  const L=s=>s<.25?0:Math.max(1,Math.round(s)),sec=k=>phases.filter(p=>p.k===k).reduce((a,p)=>a+(p.b-p.a)*duration,0);
  $('tempo').textContent=`節奏 ${L(sec('ecc'))}-${L(sec('hold'))}-${L(sec('con'))}（下-停-上 秒）`;
  const bar=$('phasebar');let t0=0;for(const p of phases){if(p.a>t0+1e-3){const r=document.createElement('s');r.className='rest';r.style.width=(p.a-t0)*100+'%';bar.insertBefore(r,$('phasedot'));}const s=document.createElement('s');s.className=p.k;s.style.width=(p.b-p.a)*100+'%';bar.insertBefore(s,$('phasedot'));t0=p.b;}
  if(t0<1){const r=document.createElement('s');r.className='rest';r.style.width=(1-t0)*100+'%';bar.insertBefore(r,$('phasedot'));}
  hud.hidden=false;document.body.classList.add('has-hud');
}
function updateHud(){if(!phases||hud.hidden)return;const p=phases.find(p=>time>=p.a&&time<p.b),k=p?p.k:'rest';$('phasedot').style.left=`calc(${(time*100).toFixed(2)}% - 1px)`;if(k!==hudKey){hudKey=k;const b=$('breath');b.className=k;b.textContent=k==='con'?'吐氣 ↑ 用力':k==='ecc'?'吸氣 ↓ 控制':k==='hold'?'停一下':'準備';}}
// 常見錯誤 mode: one loop of the wrong form (faulty part tinted yellow) then one loop of the correct form, repeating.
const fault=meta.fault??lesson?.fault;let faultOn=params.get('fault')==='1',faultLoop=0,prevTime=time;
if(fault){$('fault').hidden=!meta.fault&&exercise!=='dbcurl';$('fault').onclick=()=>{faultOn=!faultOn;faultLoop=0;applyFaultState();};}
function applyFaultState(){
  $('fault').hidden=!fault||(!teaching&&!meta.fault&&exercise!=='dbcurl');
  $('fault').textContent=teaching?(faultOn?'看標準':'看錯誤'):'常見錯誤';
  $('fault').setAttribute('aria-pressed',String(faultOn));const cue=$('faultcue'),bad=faultOn&&faultLoop%2===0;
  if(!faultOn){cue.hidden=true;rig?.setFault(0,null);rig?.setHighlight(highlighted);document.querySelector('.legend').hidden=false;$('muscle').disabled=false;needsRender=true;lastPose=NaN;fitBounds();view();return;}
  cue.hidden=false;cue.className=bad?'bad':'good';cue.textContent=bad?`✗ 錯誤：${fault.bad}`:`✓ 正確：${fault.good}`;
  rig?.setFault(bad?1:0,bad?fault.bones:null);rig?.setHighlight(faultOn?false:highlighted);document.querySelector('.legend').hidden=faultOn;$('muscle').disabled=faultOn;lastPose=NaN;fitBounds();view();needsRender=true;
}
function frame(now){const dt=Math.min((now-last)/1000,.05);last=now;if(!document.hidden){if(playing&&rig){time+=dt*speed/duration;if(time>=1){loops++;time%=1;}if(faultOn&&!teaching&&time<prevTime){faultLoop++;applyFaultState();}prevTime=time;}if(reportProgress && playing && rig && now-lastReport>=50){
    parent.postMessage({type:'movement3d-progress',position:time},location.origin);
    lastReport=now;
  }
  if(rig&&lastPose!==time){rig.pose(posePhase(time));updateDumbbells(dumbbells,rig,bodyModel);lastPose=time;needsRender=true;updateHud();}if(needsRender){if(rig)updateShape();if(teaching&&focus&&rig)view();updateContacts();(headcam&&rig&&aimHead()),paintLesson(),renderer.render(scene,camera);needsRender=false;}}raf=requestAnimationFrame(frame);}view();raf=requestAnimationFrame(frame);
addEventListener('pagehide',()=>{disposed=true;portraitTexture?.dispose();cancelAnimationFrame(raf);resize.disconnect();scene.traverse(o=>{o.geometry?.dispose();for(const m of o.material?(Array.isArray(o.material)?o.material:[o.material]):[])m.dispose();});renderer.dispose();},{once:true});

addEventListener('storage',e=>{if(e.key==='bwfit:data:v1'&&!params.has('avatar')){const a=readAvatar(params);if(JSON.stringify(a)!==sessionStorage.getItem('m3d-avatar'))location.reload();}});
try{sessionStorage.setItem('m3d-avatar',JSON.stringify(readAvatar(params)));}catch{}

// debug: ?headcam=yawDeg,pitchDeg close-up of the head (used for hair checks)
const headcam=params.get('headcam');function aimHead(){const [y,p]=headcam.split(',').map(Number),h=rig.bones.Head.getWorldPosition(new T.Vector3()).add(new T.Vector3(0,.08,0)),Y=y*Math.PI/180,P=(p||0)*Math.PI/180;camera.position.copy(h).add(new T.Vector3(Math.sin(Y)*Math.cos(P),Math.sin(P),Math.cos(Y)*Math.cos(P)).multiplyScalar(.75));camera.lookAt(h);}
