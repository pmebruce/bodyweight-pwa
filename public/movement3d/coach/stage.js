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
   if(key>=32){
    const shoulder=(arm||trunk)?spot(.195,1.432,.078,.094):0
    const tri=arm?spot(.235,1.35,.079,.116)*gate(-z-.044):0
    const bi=arm?spot(.238,1.316,.068,.099)*gate(z-.004):0
    const pec=trunk?Math.max(0,Math.min(1,(r-b-7)/44)):0
    const lat=trunk?spot(.134+.21*(y-1.26),1.267,.077,.167)*gate(-z-.046):0
    const abs=trunk?spot(.04,1.16,.114,.168)*gate(z-.045):0
    const oblique=trunk?spot(.122,1.126,.052,.131)*gate(z+.05):0
    const hip=(leg||trunk)?spot(.105,.921,.077,.092)*gate(z-.015):0
    const butt=(leg||trunk)?spot(.082,.912,.116,.121)*gate(-z-.058):0
    const quad=leg?spot(.123,.747,.095,.185)*gate(z+.012):0
    const ham=leg?spot(.124,.72,.091,.149)*gate(-z-.055):0
    const back=trunk?spot(.07,1.116,.13,.15)*gate(-z):0
    const fore=arm?spot(.33,1.09,.073,.118):0
    switch(key){
     case 32:case 33:case 51:main=pec;assist=Math.max(tri,shoulder);break
     case 34:case 52:case 53:main=shoulder;assist=key===53?fore:tri;break
     case 35:case 60:main=leg?spot(.13,.36,.086,.13)*gate(-z-.044):0;assist=quad;break
     case 36:main=Math.max(lat,bi);assist=fore;break
     case 37:main=trunk?spot(.09,1.379,.106,.128)*gate(-z-.024):0;assist=lat;break
     case 38:case 50:main=lat;assist=bi;break
     case 39:main=Math.max(quad,butt,abs);assist=shoulder;break
     case 40:main=Math.max(hip,abs);assist=shoulder;break
     case 41:main=Math.max(back,butt);assist=ham;break
     case 42:main=oblique;assist=shoulder;break
     case 43:case 56:main=tri;assist=shoulder;break
     case 44:main=Math.max(pec,tri);assist=shoulder;break
     case 45:main=Math.max(abs,butt);assist=back;break
     case 46:main=Math.max(oblique,abs);assist=hip;break
     case 47:main=hip;assist=quad;break
     case 48:case 57:main=Math.max(quad,butt);assist=ham;break
     case 49:main=Math.max(ham,butt);assist=back;break
     case 54:case 55:main=key===55?Math.max(bi,fore):bi;assist=key===55?shoulder:fore;break
     case 58:main=Math.max(lat,abs);assist=bi;break
     case 59:main=Math.max(fore,abs);assist=quad;break
     case 61:main=butt;assist=ham;break
    }
   }else if(key===27||key===28){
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
 // The same prop transforms are used by WebGL and the software renderer.
 const bones=Object.fromEntries(model.body.skeleton.bones.map(b=>[b.name,b]))
 const equipment=new T.Group()
 model.scene.add(equipment)
 const steel=new T.MeshStandardMaterial({color:0x859aa8,metalness:.3})
 const rubber=new T.MeshStandardMaterial({color:0x243843})
 const trim=new T.MeshStandardMaterial({color:0xde7341})
 const unit=new T.Vector3(1,0,0)
 const world=name=>bones[name].getWorldPosition(new T.Vector3())
 function part(parent,geo,material,x,y,z){
  const mesh=new T.Mesh(geo,material)
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
 }
 function cylinder(group,r,l,x,mat){
  part(group,new T.CylinderGeometry(r,r,l,16).rotateZ(Math.PI/2),mat,x,0,0)
 }
 function build(key){
  equipment.traverse(o=>o.geometry?.dispose())
  equipment.clear()
  const box=(x,y,z,w,h,d)=>part(equipment,new T.BoxGeometry(w,h,d),steel,x,y,z)
  if(key===32)box(0,.158,.485,.89,.316,.428)
  if(key===33)box(0,.105,-.875,.74,.21,.456)
  if(key===43){
   box(0,.416,-.566,.78,.056,.502)
   for(const x of [-.312,.312])for(const z of [-.76,-.373])box(x,.194,z,.048,.388,.048)
  }
  if(key>=36&&key<=38){
   const row=key===38,h=row?.944:2.12,z=row?-.305:0
   const rod=new T.Group()
   equipment.add(rod)
   rod.position.set(0,h,z)
   cylinder(rod,.018,1.36,0,steel)
   if(row)for(const x of [-.62,.62]){
    box(x,h/2,z,.046,h,.046);box(x,.025,z,.09,.05,.57)
   }
  }
  if(key<48)return
  for(const side of [48,56,61].includes(key)?['both']:['L','R']){
   const db=new T.Group(),half=key===61?.239:key===56?.104:.075
   db.name=side
   cylinder(db,.017,2*half,0,steel)
   for(const sign of [-1,1]){
    cylinder(db,.067,.074,sign*(half+.037),rubber)
    cylinder(db,.048,.007,sign*(half+.077),trim)
    cylinder(db,.023,.011,sign*(half+.081),steel)
   }
   equipment.add(db)
  }
 }
 function place(key){
  if(key<48)return
  for(const db of equipment.children){
   const s=db.name
   if(s==='both'){
    db.position.copy(world('LHand')).lerp(world('RHand'),.5)
    if(key===61){
     db.position.y-=.024
     db.position.z+=.048
    }else if(key===56){
     db.position.lerp(world('LFingers').lerp(world('RFingers'),.5),.77)
    }
    else{
     db.rotation.z=Math.PI/2
     if(key===48)db.position.z+=.033

    }
   }else{
    const dir=new T.Vector3(0,0,1).applyQuaternion(bones[s+'Hand'].getWorldQuaternion(new T.Quaternion()))
    db.position.copy(world(s+'Hand')).lerp(world(s+'Fingers'),.84)
    if(key===58){
     db.position.y=Math.max(.067,world(s+'Hand').y-.09)
     db.position.z=world(s+'Hand').z
     dir.set(0,0,1)
    }
    db.quaternion.setFromUnitVectors(unit,dir)
   }
  }
 }
 let extra
 function withEquipment(){
  if(!equipment.children.length)return bodyOnly
  equipment.updateMatrixWorld(true)
  const parts=[]
  equipment.traverse(o=>{if(o.isMesh)parts.push(o)})
  if(!extra){
   const n=parts.reduce((n,o)=>n+o.geometry.attributes.position.count,bodyOnly.p.length/3)
   const ix=new Uint32Array(parts.reduce((n,o)=>n+o.geometry.index.count,bodyOnly.ix.length))
   ix.set(bodyOnly.ix)
   let offset=bodyOnly.ix.length,base=bodyOnly.p.length/3
   extra={ix}
   for(const name of ['p','n','rgb','v'])extra[name]=new Float32Array(3*n)
   for(const o of parts){
    for(const i of o.geometry.index.array)ix[offset++]=base+i
    base+=o.geometry.attributes.position.count
   }
  }
  for(const name of ['p','n','rgb'])extra[name].set(bodyOnly[name])
  let offset=bodyOnly.p.length
  const tmp=new T.Vector3()
  for(const o of parts){
   const attr=o.geometry.attributes,col=o.material.color.clone().convertLinearToSRGB().multiplyScalar(255)
   for(let i=0;i<attr.position.count;i++){
    tmp.fromBufferAttribute(attr.position,i).applyMatrix4(o.matrixWorld).toArray(extra.p,offset)
    tmp.fromBufferAttribute(attr.normal,i).transformDirection(o.matrixWorld).toArray(extra.n,offset)
    col.toArray(extra.rgb,offset)
    offset+=3
   }
  }
  return extra
 }
 return {paint,bar,wall,faceCamera,frame(key,t){
  if(active!==key){active=key;faceCamera(0);build(key);extra=null}
  bench.visible=key===19
  bar.visible=key===2
  const changed=model.pose(key,t)
  place(key)
  return changed
 },cpu(key){
  const prop=key===19?block:key===6?panel:g
  if(display?.prop!==prop)allocateFallback(prop)
  model.skinInto(bodyOnly)
  if(key>=32)return withEquipment()
  return key===2||wall.visible||bench.visible?display:bodyOnly
 }}
}
