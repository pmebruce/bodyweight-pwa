import * as T from '../assets/three.module.js'
export function stage(model){
 const g=new T.CylinderGeometry(.011,.011,1.27,32).rotateZ(Math.PI/2).translate(0,2.158,.180)
 const bar=new T.Mesh(g,new T.MeshStandardMaterial({color:0x39575b,metalness:.22,roughness:.46}))
 model.scene.add(bar)
 // Reserve one contiguous set of buffers for the body and optional bar.
 // Body-only frames use subarrays over the same memory.
 let display,bodyOnly
 function allocateFallback(){
  const mesh=model.body.geometry
  const size=mesh.attributes.position.count*3
  const total=size+g.attributes.position.array.length
  const ix=new Uint32Array(mesh.index.count+g.index.count)
  ix.set(mesh.index.array)
  for(let j=0;j<g.index.count;j++)ix[mesh.index.count+j]=g.index.array[j]+size/3
  display={ix}
  bodyOnly={ix:mesh.index.array}
  for(const name of ['p','n','rgb','v']){
   display[name]=new Float32Array(total)
   bodyOnly[name]=display[name].subarray(0,size)
  }
  display.p.set(g.attributes.position.array,size)
  display.n.set(g.attributes.normal.array,size)
  for(let i=size;i<total;i+=3)display.rgb.set([57,87,91],i)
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
   if(key===0){
    main=Math.max(leg?spot(.123,.747,.095,.185)*gate(z+.012):0,(leg||trunk)?spot(.082,.912,.116,.121)*gate(-z-.058):0)
    assist=leg?spot(.124,.72,.091,.149)*gate(-z-.055):0
   }else if(key===1){
    main=trunk?Math.max(0,Math.min(1,(r-b-7)/44)):0
    assist=arm?spot(.235,1.35,.079,.116)*gate(-z-.044):0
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
 return {paint,bar,frame(key,t){
  bar.visible=key===2
  return model.pose(key,t)
 },cpu(key){
  if(!display)allocateFallback()
  model.skinInto(bodyOnly)
  return key===2?display:bodyOnly
 }}
}
