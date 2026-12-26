import * as T from './assets/three.module.js';
export function createProps(exercise){const group=new T.Group(),material=new T.MeshStandardMaterial({color:0x8caaa0,roughness:.9});const box=(x,y,z,w,h,d)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;group.add(m);};
 if(exercise==='dips'){box(0,.53,-.8,.78,.08,.70);for(const x of [-.31,.31])for(const z of [-1.08,-.52])box(x,.25,z,.05,.5,.05);}
 if(exercise==='wallsit')box(0,.84,-.60,.95,1.68,.045);
 if(exercise==='inclinepush')box(0,.19,.076,.88,.38,.422);
 if(exercise==='declinepush')box(0,.12,-1.13,.72,.24,.46);
 if(exercise==='bulgarian')box(0,.145,-.63,.56,.29,.36);
 if(exercise==='invertedrow'){
   box(0,.939,-.22,1.24,.04,.04);
   for(const x of [-.6,.6]){box(x,.46,-.22,.044,.92,.044);box(x,.025,-.22,.1,.05,.65);}
 }
 if(['chinup','scappull','pullup'].includes(exercise)){
   if(exercise==='chinup'){
     const bar=new T.Mesh(new T.CylinderGeometry(.016,.016,1.36,24),material);
     bar.rotation.z=Math.PI/2;
     bar.position.y=2.075;
     bar.castShadow=bar.receiveShadow=true;
     group.add(bar);
   }else box(0,2.075,0,1.36,.045,.045);
   for(const x of [-.66,.66]){box(x,exercise==='chinup'?1.0375:1.025,0,.045,exercise==='chinup'?2.075:2.05,.045);box(x,.025,0,.10,.05,.70);}}
 group.updateMatrixWorld(true);return group;}
