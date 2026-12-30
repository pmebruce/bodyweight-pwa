import * as T from '../assets/three.module.js'
export function stage(model){
 const g=new T.CylinderGeometry(.011,.011,1.27,32).rotateZ(Math.PI/2).translate(0,2.158,.180)
 const bar=new T.Mesh(g,new T.MeshStandardMaterial({color:0x39575b,metalness:.22,roughness:.46}))
 model.scene.add(bar)
 const data=model.cpu()
 const athleteCount=data.p.length
 const extra=g.attributes.position.array.length
 const display={}
 for(const name of ['p','n','rgb','v'])display[name]=new Float32Array(athleteCount+extra)
 display.p.set(g.attributes.position.array,athleteCount)
 display.n.set(g.attributes.normal.array,athleteCount)
 for(let i=athleteCount;i<display.rgb.length;i+=3)display.rgb.set([57,87,91],i)
 const ix=new Uint32Array(data.ix.length+g.index.count)
 ix.set(data.ix);ix.set(Array.from(g.index.array,i=>i+athleteCount/3),data.ix.length)
 display.ix=ix
 const colors=model.body.geometry.attributes.color
 const origin=colors.array.slice()
 let prev=''
 function paint(key,red){
  if(prev===key+':'+red)return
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
   for(let j=0;j<3;j++){colors.array[4*i+j]=Math.round(255*col[j]);data.rgb[3*i+j]=255*col[j]**(1/2.2)}
  }
  colors.needsUpdate=true
 }
 return {paint,bar,frame(key,t){
  model.pose(key,t);bar.visible=key===2
 },cpu(key){
  model.cpu()
  if(key!==2)return data
  for(const name of ['p','n','rgb'])display[name].set(data[name])
  return display
 }}
}
