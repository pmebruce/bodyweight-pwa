import * as T from '../assets/three.module.js'
export function stage(model){
 const g=new T.CylinderGeometry(.011,.011,1.27,32).rotateZ(Math.PI/2).translate(0,2.158,.180)
 const bar=new T.Mesh(g,new T.MeshStandardMaterial({color:0x39575b,metalness:.22,roughness:.46}))
 model.scene.add(bar)
 const panel=new T.BoxGeometry(.92,1.51,.038).translate(0,.755,-.38)
 const wall=new T.Mesh(panel,new T.MeshStandardMaterial({color:0x98b8b8,roughness:.85}))
 wall.visible=false
 model.scene.add(wall)
 const block=new T.BoxGeometry(.66,.33,.36).translate(0,.165,-.61)
 const bench=new T.Mesh(block,new T.MeshStandardMaterial({color:0x486662,roughness:.75}))
 bench.visible=false
 model.scene.add(bench)
 function faceCamera(yaw){
  wall.visible=active===6&&Math.cos(yaw)>=-0.001
 }
 let active=-1
 // Reserve one contiguous set of buffers for the body and optional bar.
 // Body-only frames use subarrays over the same memory.
 let display,bodyOnly
 function allocateFallback(prop){
  const mesh=model.body.geometry
  const size=mesh.attributes.position.count*3
  const total=size+prop.attributes.position.array.length
  const ix=new Uint32Array(mesh.index.count+prop.index.count)
  ix.set(mesh.index.array)
  for(let j=0;j<prop.index.count;j++)ix[mesh.index.count+j]=prop.index.array[j]+size/3
  display={ix,prop}
  bodyOnly={ix:mesh.index.array}
  for(const name of ['p','n','rgb','v']){
   display[name]=new Float32Array(total)
   bodyOnly[name]=display[name].subarray(0,size)
  }
  display.p.set(prop.attributes.position.array,size)
  display.n.set(prop.attributes.normal.array,size)
  for(let i=size;i<total;i+=3)display.rgb.set(prop===block?[78,112,109]:prop===panel?[151,185,184]:[57,87,91],i)
  if(colorArgs)paint(...colorArgs)
  else for(let i=0;i<colors.count;i++)for(let j=0;j<3;j++)bodyOnly.rgb[3*i+j]=255*(colors.array[4*i+j]/255)**(1/2.2)
 }
 const colors=model.body.geometry.attributes.color
 const origin=colors.array.slice()
 let prev='',colorArgs
 function paint(key,red,refresh=false){
  const output=bodyOnly?.rgb
  if(!refresh&&prev===key+':'+red)return
  colorArgs=[key,red,true]
  prev=key+':'+red
  for(let i=0;i<colors.count;i++){
   const x=Math.abs(model.body.geometry.attributes.position.getX(i)),y=model.body.geometry.attributes.position.getY(i),z=model.body.geometry.attributes.position.getZ(i)
   const leg=i>=172384&&i<217296||i>=248304&&i<293216
   const trunk=i>=33792&&i<146176
   const arm=i>=146176&&i<172384||i>=222096&&i<248304
   const r=origin[i*4],b=origin[i*4+1]
   const gray=(r-b>8?Math.min(231,r*1.14):r)
   let main=0,assist=0
   const spot=(cx,cy,rx,ry)=>Math.min(1,Math.max(0,(1-((x-cx)/rx)**2-((y-cy)/ry)**2)*5))
   const gate=(d)=>Math.max(0,Math.min(1,d*40+.5))
   if(key===27||key===28){
    const shoulder=(arm||trunk)?spot(.195,1.432,.078,.094):0
    const waist=trunk?spot(.122,1.126,.052,.131)*gate(z+.05):0
    if(key===27){
     main=Math.max(shoulder,arm?spot(.235,1.35,.079,.116)*gate(-z-.044):0)
     assist=waist
    }else{
     main=arm?spot(.238,1.316,.068,.099)*gate(z-.004):0
     assist=Math.max(shoulder,waist)
    }
   }else if(key===29){
    main=leg?Math.max(spot(.126,.747,.084,.168)*gate(z+.012),spot(.064,.796,.052,.118)):0
    assist=(leg||trunk)?spot(.169,.946,.065,.112)*gate(-z+.04):0
   }else if(key===30){
    main=leg?spot(.13,.36,.086,.13)*gate(-z-.044):0
    assist=leg?spot(.133,.721,.075,.143)*gate(z+.018):0
   }else if(key===23){
    main=leg?spot(.121,.72,.092,.17)*gate(-z-.04):0
    assist=leg?spot(.13,.36,.086,.13)*gate(-z-.044):0
   }else if(key===24||key===25){
    main=(arm||trunk)?spot(.195,1.432,.078,.094):0
    if(key===24){
     if(leg)main=spot(.13,.36,.086,.13)*gate(-z-.044)
     assist=leg?spot(.133,.721,.075,.143)*gate(z+.018):0
    }else assist=trunk?spot(.081,1.467,.09,.09)*gate(-z-.04):0
   }else if(key===26){
    main=trunk?spot(.122,1.126,.052,.131)*gate(z+.05):0
    assist=trunk?spot(.149,1.28,.068,.14)*gate(-z-.046):0
   }else if(key===21){
    main=Math.max(leg?spot(.123,.715,.092,.165)*gate(-z-.04):0,(leg||trunk)?spot(.082,.912,.116,.121)*gate(-z-.058):0)
    assist=trunk?spot(.07,1.116,.13,.15)*gate(-z):0
   }else if(key===0||key===6||key===11||key===31||(key>=17&&key<=20)){
    main=Math.max(leg?spot(.123,.747,.095,.185)*gate(z+.012):0,(leg||trunk)?spot(.082,.912,.116,.121)*gate(-z-.058):0)
    assist=leg?spot(.124,.72,.091,.149)*gate(-z-.055):0
    if(key===18&&leg)assist=Math.max(assist,spot(.064,.796,.052,.118))
   }else if(key===1||key===3||key===10){
    main=trunk?Math.max(0,Math.min(1,(r-b-7)/44)):0
    assist=arm?spot(.235,1.35,.079,.116)*gate(-z-.044):0
   }else if(key===4||key===5||key===9){
    main=trunk?spot(0,1.16,.088,.168)*gate(z-.045):0
    assist=trunk?spot(.117,1.144,.05,.115)*gate(z-.018):0
   }else if(key===7||key===8){
    main=(trunk||leg)?spot(.08,.918,.114,.119)*gate(-z-.05):0
    assist=leg?spot(.126,.715,.095,.15)*gate(-z-.044):0
   }else if(key===12||key===22){
    main=(leg||trunk)?spot(.105,.921,.077,.092)*gate(z-.015):0
    assist=leg?spot(.123,.734,.092,.16)*gate(z+.01):0
   }else if(key===13){
    main=(leg||trunk)?spot(.169,.946,.065,.112)*gate(-z+.04):0
   }else if(key===14||key===15){
    main=trunk?spot(.122,1.126,.052,.131)*gate(z+.05):0
    assist=trunk?spot(.02,1.166,.08,.137)*gate(z-.04):0
   }else if(key===16){
    main=Math.max((arm||trunk)?spot(.195,1.432,.078,.094):0,leg?spot(.069,.808,.044,.108):0)
    assist=leg?spot(.133,.721,.075,.143)*gate(z+.018):0
   }else{
    main=trunk?spot(.134+.21*(y-1.26),1.267,.077,.167)*gate(-z-.046):0
    assist=arm?spot(.244,1.314,.067,.091)*gate(z+.012):0
   }
   const base=gray/255,hi=red&&(main||assist),a=hi?Math.min(1,.29+.79*base):base
   const strength=red?Math.max(main,assist):0
   const col=[a,hi?(main?.085:.47)*a:base,hi?.049*a:base].map(q=>base+(q-base)*strength)
   for(let j=0;j<3;j++){colors.array[4*i+j]=Math.round(255*col[j]);if(output)output[3*i+j]=255*col[j]**(1/2.2)}
  }
 colors.needsUpdate=true
 }
 return {paint,bar,wall,faceCamera,frame(key,t){
  if(active!==key){active=key;faceCamera(0)}
  bench.visible=key===19
  bar.visible=key===2
  return model.pose(key,t)
 },cpu(key){
  const prop=key===19?block:key===6?panel:g
  if(display?.prop!==prop)allocateFallback(prop)
  model.skinInto(bodyOnly)
  return key===2||wall.visible||bench.visible?display:bodyOnly
 }}
}
