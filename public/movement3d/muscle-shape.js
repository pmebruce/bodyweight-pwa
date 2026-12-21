// Illustrative shape controls, not measurements of muscle force. Use only
// the current pose so reverse scrubbing and a paused frame are reproducible.
import * as T from './assets/three.module.js';
const smooth=T.MathUtils.smoothstep;
const point=bone=>new T.Vector3().setFromMatrixPosition(bone.matrixWorld);
const bell=x=>Math.exp(-x*x);

export function createShapeDriver(name,meta){
  const weights={};
  for(const k of meta.targets.s)weights[k]=.57;
  for(const k of meta.targets.p)weights[k]=1;
  const focus=(...keys)=>Math.max(...keys.map(k=>weights[k]||0));
  const pull=focus('biceps','lats'),press=focus('triceps','chest');
  const shoulder=focus('delts','frontDelt','rearDelt'),grip=focus('forearm');
  const thigh=focus('quads','adductors','hipFlexors'),hip=focus('glutes','abductors');
  const ham=focus('hamstrings'),calf=focus('calves');
  const chest=focus('chest'),abs=focus('abs'),side=focus('obliques'),back=focus('lats','lowerBack','traps');
  const bridge=name==='bridge'||name==='dbbridge';
  const hinge=name==='dbrdl';
  const focusBack=name==='dbrow'||name==='dbrenegade';
  const curl=name==='crunch'||name==='situp'||name==='bicycle';
  const arms=[new T.Vector4(),new T.Vector4()],legs=[new T.Vector4(),new T.Vector4()],trunk=[new T.Vector4(),new T.Vector4()];
  const uniforms={armDrive:{value:arms},legDrive:{value:legs},trunkDrive:{value:trunk}};
  function update(b,kg){
    const torso=point(b.Neck).sub(point(b.Hips)).normalize();
    const across=point(b.LeftUpLeg).sub(point(b.RightUpLeg)).normalize();
    const load=meta.db ? .78+.42*Math.sqrt(T.MathUtils.clamp(kg,0,60)/60) : 1;
    for(const [i,key] of ['Left','Right'].entries()){
      const direction=(a,c)=>point(b[key+c]).sub(point(b[key+a])).normalize();
      const arm=direction('Arm','ForeArm'),fore=direction('ForeArm','Hand');
      const leg=direction('UpLeg','Leg'),shin=direction('Leg','Foot'),foot=direction('Foot','ToeBase');
      const flex=smooth(1-arm.dot(fore),.035,1.60);
      const raise=smooth(1+torso.dot(arm),.02,1.33);
      const knee=smooth(1-leg.dot(shin),.024,1.45);
      const fold=1+torso.dot(leg);
      const bend=smooth(fold,.01,1.12);
      const toe=smooth(shin.dot(foot),.16,.75);
      // A negative coefficient flattens the belly when lengthened. Do not
      // expand the entire segment or move the joints, hands or foot contacts.
      arms[i].set(
        (.16+.84*pull*load)*(1.13*flex-.13),
        (.10+.90*press*load)*(.94-1.07*flex),
        (.17+.83*shoulder*load)*raise,
        (.11+.89*grip)*(meta.db ? load*(.38+.55*flex) : flex));
      const extension=bridge ? 1-smooth(fold,.01,.37) : 1-bend;
      const drive=4*knee*(1-knee);
      legs[i].set(
        (.12+.88*thigh*load)*(.16+.55*drive+.42*knee),
        (.1+.9*ham*load)*(hinge ? extension-.16 : bridge ? extension : knee-.1),
        (.08+.92*calf*load)*(toe-.10),
        hip*load*(bridge||hinge ? extension-.12 : .14+.49*drive+.32*bend));
      const tilt=smooth(torso.dot(across)*(i ? -1 : 1),-.34,.34);
      const row=focusBack ? smooth(-torso.dot(arm),.28,.97) : flex;
      const crunch=curl ? smooth(fold,.25,.68) : .34+.26*bend;
      trunk[i].set(
        chest*load*(.96-1.1*flex),
        abs*(.14+.86*crunch),
        side*(.15+.70*tilt+.15*crunch),
        back*load*(hinge ? .28+.62*bend : .14+.65*row+.19*raise));
    }
  }
  return {uniforms,update};
}

// A short peak and broad, shallow negative shoulders redistribute the
// silhouette along a segment. Fade to exactly zero at the joint seams.
export function belly(u,center,width){
  if(u<=.065||u>=.93)return 0;
  const x=(u-center)/width;
  return smooth(u,.065,.23)*(1-smooth(u,.74,.93))*
    (1.24*bell(x)-.24*bell(x*.51));
}
