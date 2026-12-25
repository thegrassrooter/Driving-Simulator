import * as THREE from 'three'
import { EXTRA_ISLANDS, height, terrainHeight, surfaceHeight, rng, type RoadNetwork } from './terrain'
import type { Obstacle } from './World'
import type { Plot } from './IslandWorks'
import type { Landmark } from './Landmarks'

type Box=(key:string,mat:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,color?:THREE.Color,yaw?:number,shadow?:boolean)=>void
export type Ride={name:string;board:THREE.Vector3;duration:number;camera:(t:number)=>{position:THREE.Vector3;target:THREE.Vector3}}
export const WASH={x:1160,z:910}
const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z)
export function buildArchipelago(group:THREE.Group,box:Box,network:RoadNetwork,obstacles:Obstacle[],blocks:Obstacle[],plots:Plot[],sites:Landmark[]) {
  const random=rng(9012),rides:Ride[]=[],animate:((t:number,washing:boolean)=>void)[]=[]
  const mat=(color:number,roughness=.72,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness})
  const steel=mat(0x52616a,.4,.65),cream=mat(0xe4d4a3),red=mat(0xc64c39,.45,.25)
  const gold=mat(0xe1a74d,.5,.4),blue=mat(0x288ac0,.4,.3),glass=mat(0x46778b,.22,.42)
  const rock=mat(0xffffff,1),wood=mat(0x806249,.95),leaf=mat(0xffffff,.95)
  const glow=new THREE.MeshStandardMaterial({color:0xffe4a8,emissive:0xffbd58,emissiveIntensity:1.3})
  function mesh(g:THREE.BufferGeometry,m:THREE.Material,p:THREE.Object3D=group) {
    const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;p.add(o);return o
  }
  const batches=new Map<string,{geo:THREE.BufferGeometry;mat:THREE.Material;matrices:THREE.Matrix4[];colors:THREE.Color[]}>()
  const dummy=new THREE.Object3D()
  function instance(key:string,geo:THREE.BufferGeometry,m:THREE.Material,p:THREE.Vector3,s:THREE.Vector3,q=new THREE.Quaternion(),c=0xffffff){
    let b=batches.get(key);if(!b){b={geo,mat:m,matrices:[],colors:[]};batches.set(key,b)}
    dummy.position.copy(p);dummy.scale.copy(s);dummy.quaternion.copy(q);dummy.updateMatrix()
    b.matrices.push(dummy.matrix.clone());b.colors.push(new THREE.Color(c))
  }
  const cyl=new THREE.CylinderGeometry(1,1,1,8),cone=new THREE.ConeGeometry(1,1,7)
  const sphere=new THREE.IcosahedronGeometry(1,1),crag=new THREE.IcosahedronGeometry(1,2)
  function rod(a:THREE.Vector3,b:THREE.Vector3,r:number,m=steel,key='steelRods'){
    const d=b.clone().sub(a),q=new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize())
    instance(key,cyl,m,a.clone().addScaledVector(d,.5),V(r,d.length(),r),q)
  }
  function block(x:number,z:number,hx:number,hz:number){const o={x,z,hx,hz};obstacles.push(o);blocks.push(o)}
  function landmark(name:string,description:string,x:number,z:number,hx:number,hz:number,scenic=true){
    sites.push({name,description,x,z,hx,hz,floor:terrainHeight(x,z),scenic})
  }
  for(const island of EXTRA_ISLANDS) {
    const geo=new THREE.PlaneGeometry(820,700,164,140);geo.rotateX(-Math.PI/2);geo.translate(island.x,0,island.z)
    const pos=geo.attributes.position,colors:number[]=[]
    const land=new THREE.Color(island.biome==='alpine'?0x657369:island.biome==='desert'?0xbd8550:0x718e50)
    const shore=new THREE.Color(island.biome==='desert'?0xd8b17a:0xbeb08a),snow=new THREE.Color(0xe9f1ef)
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),y=height(x,z),r=Math.hypot((x-island.x)/island.rx,(z-island.z)/island.rz)
      pos.setY(i,y)
      const c=land.clone().lerp(shore,THREE.MathUtils.smoothstep(r,.8,1))
      if(island.biome==='alpine')c.lerp(snow,THREE.MathUtils.smoothstep(y,24,42))
      c.multiplyScalar(.91+random()*.16);colors.push(c.r,c.g,c.b)
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals()
    const landMesh=mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}))
    landMesh.castShadow=false
  }
  // Low viaducts link the islands, with rails and piles beneath the road deck.
  for(const road of network.roads.slice(26,30))for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
    const nx=-dz/len,nz=dx/len,x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2
    box('linkDeck',steel,x,y-.7,z,15,1.1,len+.2,undefined,Math.atan2(dx,dz))
    for(const s of [-1,1]){
      rod(V(a.x+nx*7*s,a.y+.9,a.z+nz*7*s),V(b.x+nx*7*s,b.y+.9,b.z+nz*7*s),.1)
      if(i%4===0)rod(V(a.x+nx*7*s,a.y-.2,a.z+nz*7*s),V(a.x+nx*7*s,a.y+.9,a.z+nz*7*s),.09)
    }
    if(i%12===0)box('linkPile',steel,x,(y-6)/2,z,2,y+6,2)
  }
  // Paved pedestrian paths inside the amusement park.
  function path(coords:number[][],width=3.5) {
    const curve=new THREE.CatmullRomCurve3(coords.map(([x,z])=>V(x,0,z)))
    const pts=curve.getSpacedPoints(Math.ceil(curve.getLength()/2)),v:number[]=[]
    for(let i=1;i<pts.length;i++){
      const a=pts[i-1],b=pts[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
      const nx=-dz/len*width/2,nz=dx/len*width/2
      const p=[[a.x+nx,a.z+nz],[b.x+nx,b.z+nz],[b.x-nx,b.z-nz],[a.x-nx,a.z-nz]]
      for(const k of [0,1,2,0,2,3]){const [x,z]=p[k];v.push(x,terrainHeight(x,z)+.19,z)}
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(v,3));g.computeVertexNormals()
    mesh(g,new THREE.MeshStandardMaterial({color:0xbca991,roughness:1,side:THREE.DoubleSide}))
  }
  path([[1170,945],[1180,865],[1235,770]])
  path([[1180,865],[1140,830],[1130,806]])
  path([[1180,865],[1120,820],[1105,765]])
  path([[1235,790],[1300,830],[1380,900]])
  // Ferris wheel with independently upright gondolas.
  const wheel=new THREE.Group(),wx=1235,wz=740,wy=terrainHeight(wx,wz)+27
  wheel.position.set(wx,wy,wz);group.add(wheel)
  for(const side of [-1,1]){
    rod(V(wx-13,terrainHeight(wx-13,wz),wz+side*5),V(wx,wy,wz+side*2),.65,red,'wheelRed')
    rod(V(wx+13,terrainHeight(wx+13,wz),wz+side*5),V(wx,wy,wz+side*2),.65,red,'wheelRed')
  }
  for(const zz of [-1.2,1.2]){
    const rim=mesh(new THREE.TorusGeometry(23,.34,8,72),gold,wheel);rim.position.z=zz
    for(let j=0;j<16;j++){
      const a=j*Math.PI*2/16
      const spoke=mesh(new THREE.CylinderGeometry(.12,.12,23,6),cream,wheel)
      spoke.position.set(Math.cos(a)*11.5,Math.sin(a)*11.5,zz);spoke.rotation.z=a-Math.PI/2
    }
  }
  const cabins:THREE.Group[]=[]
  for(let j=0;j<16;j++){
    const a=j*Math.PI*2/16,c=new THREE.Group();c.position.set(Math.cos(a)*23,Math.sin(a)*23,0);wheel.add(c);cabins.push(c)
    const floor=mesh(new THREE.BoxGeometry(2.7,.35,2.5),j%2?red:blue,c);floor.position.y=-2.5
    const roof=mesh(new THREE.BoxGeometry(3,.3,2.8),cream,c);roof.position.y=-.5
    for(const x of [-1.2,1.2])for(const z of [-1.1,1.1]){
      const post=mesh(new THREE.CylinderGeometry(.06,.06,2,6),gold,c);post.position.set(x,-1.5,z)
    }
  }
  animate.push(t=>{wheel.rotation.z=t*.105;cabins.forEach(c=>c.rotation.z=-wheel.rotation.z)})
  block(wx,wz,13,6)
  landmark('Skywheel','Ride the illuminated observation wheel.',wx,wz,12,8)
  rides.push({name:'Skywheel',board:V(wx,0,wz+8),duration:60,camera:t=>{
    const a=t/60*Math.PI*2
    const p=V(wx+Math.sin(a)*23,wy-Math.cos(a)*23-1,wz+1)
    return {position:p,target:p.clone().add(V(Math.sin(a)*5,1,-25))}
  }})
  // Roller coaster: two rails, cross ties, supports and a moving train.
  const cp=Array.from({length:32},(_,i)=>{
    const a=i*Math.PI*2/32,x=1240+135*Math.cos(a),z=760+85*Math.sin(a)
    return V(x,terrainHeight(x,z)+15+7*Math.sin(a*3)+3*Math.cos(a*2),z)
  })
  const coaster=new THREE.CatmullRomCurve3(cp,true,'catmullrom',.5)
  for(const side of [-1,1]){
    const rail=Array.from({length:241},(_,i)=>{
      const t=i/240,p=coaster.getPointAt(t),d=coaster.getTangentAt(t)
      return p.addScaledVector(V(-d.z,0,d.x).normalize(),side*.8)
    })
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail,true),240,.22,6,true),red)
  }
  for(let i=0;i<160;i++){
    const t=i/160,p=coaster.getPointAt(t),d=coaster.getTangentAt(t),n=V(-d.z,0,d.x).normalize()
    rod(p.clone().addScaledVector(n,-1),p.clone().addScaledVector(n,1),.09,steel)
    if(i%5===0)rod(V(p.x,terrainHeight(p.x,p.z),p.z),p,.28,steel)
  }
  const train=new THREE.Group();group.add(train)
  for(let j=0;j<5;j++){
    const car=mesh(new THREE.BoxGeometry(1.5,1,1.6),j?blue:gold,train);car.position.z=j*2
  }
  animate.push(t=>{
    // The train follows the same path as the rider camera.
    for(let j=0;j<train.children.length;j++){
      const t0=(t*.022-j*.004%1+1)%1,p=coaster.getPointAt(t0),d=coaster.getTangentAt(t0)
      const car=train.children[j];car.position.copy(p).add(V(0,.7,0));car.quaternion.setFromUnitVectors(V(0,0,1),d)
    }
  })
  const station=coaster.getPointAt(.5)
  landmark('Comet Coaster','Take a ride around the park on the elevated coaster.',station.x,station.z,8,8)
  rides.push({name:'Comet Coaster',board:V(station.x,0,station.z+5),duration:45,camera:t=>{
    const u=(.5+t/45)%1,p=coaster.getPointAt(u).add(V(0,1.7,0)),d=coaster.getPointAt((u+.012)%1).add(V(0,1.4,0))
    return {position:p,target:d}
  }})
  // Carousel pavilion with striped canopy and rotating mounts.
  const carousel=new THREE.Group(),cx=1130,cz=795,cy=terrainHeight(cx,cz)
  carousel.position.set(cx,cy,cz);group.add(carousel)
  const platform=mesh(new THREE.CylinderGeometry(10,10,.7,48),gold,carousel);platform.position.y=.35
  const pole=mesh(new THREE.CylinderGeometry(.55,.8,7,16),gold,carousel);pole.position.y=3.7
  const canopy=mesh(new THREE.ConeGeometry(10.5,4,32),red,carousel);canopy.position.y=8.1
  const rim=mesh(new THREE.CylinderGeometry(10.5,10.5,.5,32),gold,carousel);rim.position.y=6.15
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,x=Math.sin(a)*7,z=Math.cos(a)*7
    const p=mesh(new THREE.CylinderGeometry(.075,.075,5.7,8),gold,carousel);p.position.set(x,3.4,z)
    const mount=mesh(new THREE.IcosahedronGeometry(1,1),i%2?cream:blue,carousel)
    mount.scale.set(.42,.65,1.05);mount.position.set(x,2.2,z)
    const neck=mesh(new THREE.IcosahedronGeometry(1,1),i%2?cream:blue,carousel)
    neck.scale.set(.28,.57,.35);neck.position.set(x,2.8,z-.62)
  }
  animate.push(t=>carousel.rotation.y=t*.42)
  block(cx,cz,9,9);landmark('Carousel Pavilion','Ride the rotating carousel.',cx,cz,10,10)
  rides.push({name:'Carousel Pavilion',board:V(cx,0,cz+11),duration:25,camera:t=>{
    const a=t*.42,p=V(cx+Math.sin(a)*7,cy+3.1,cz+Math.cos(a)*7)
    return {position:p,target:V(cx+Math.sin(a+.3)*16,cy+3,cz+Math.cos(a+.3)*16)}
  }})
  // Drop tower and swinging ship, with rideable camera paths.
  const tx=1295,tz=805,ty=terrainHeight(tx,tz)
  const base=mesh(new THREE.CylinderGeometry(6,7,.7,32),steel);base.position.set(tx,ty+.35,tz)
  for(const dx of [-1.4,1.4])for(const dz of [-1.4,1.4])
    rod(V(tx+dx,ty,tz+dz),V(tx+dx,ty+39,tz+dz),.22,steel,'towerSteel')
  for(let y=3;y<39;y+=3){
    rod(V(tx-1.4,ty+y,tz-1.4),V(tx+1.4,ty+y+3,tz-1.4),.12,gold,'towerGold')
    rod(V(tx-1.4,ty+y,tz+1.4),V(tx+1.4,ty+y+3,tz+1.4),.12,gold,'towerGold')
  }
  const gondola=mesh(new THREE.CylinderGeometry(4.6,4.6,1.4,32),blue)
  const drop=(t:number)=>{const u=(t*.14)%1;return u<.68?THREE.MathUtils.smoothstep(u,0,.68):
    1-THREE.MathUtils.smoothstep(u,.68,.86)}
  animate.push(t=>gondola.position.set(tx,ty+2+drop(t)*35,tz))
  block(tx,tz,5,5);landmark('Thunder Drop','Ride the drop tower above the park.',tx,tz,5,5)
  rides.push({name:'Thunder Drop',board:V(tx,0,tz+7),duration:30,camera:t=>{
    const p=V(tx,ty+3.5+drop(t)*35,tz+2.5)
    return {position:p,target:p.clone().add(V(0,-2,20))}
  }})
  const sx=1185,sz=795,sy=terrainHeight(sx,sz)
  for(const dz of [-3.5,3.5])for(const dx of [-7,7])
    rod(V(sx+dx,sy,sz+dz),V(sx,sy+16,sz+dz),.5,red,'shipSteel')
  const swing=new THREE.Group();swing.position.set(sx,sy+16,sz);group.add(swing)
  const hull=mesh(new THREE.SphereGeometry(1,28,12),wood,swing)
  hull.scale.set(8,1.6,3);hull.position.y=-11
  for(const dx of [-3,3]){
    const strut=mesh(new THREE.CylinderGeometry(.22,.22,11,8),gold,swing);strut.position.set(dx,-5.5,0)
  }
  const angle=(t:number)=>Math.sin(t*1.15)*.86
  animate.push(t=>{swing.rotation.z=angle(t)})
  block(sx,sz,9,3.5);landmark('Harbor Swing','A swinging ship ride over the boardwalk.',sx,sz,9,5)
  rides.push({name:'Harbor Swing',board:V(sx,0,sz+6),duration:30,camera:t=>{
    const a=angle(t),p=V(sx+Math.sin(a)*11,sy+16-Math.cos(a)*11+1,sz+1)
    return {position:p,target:p.clone().add(V(0,0,22))}
  }})
  // Fountain plaza with animated water jets.
  const fx=1260,fz=845,fy=terrainHeight(fx,fz)
  const basin=mesh(new THREE.CylinderGeometry(8,8.5,.65,48),cream);basin.position.set(fx,fy+.32,fz)
  const water=mesh(new THREE.CircleGeometry(7.5,48),glass);water.rotation.x=-Math.PI/2;water.position.set(fx,fy+.67,fz)
  const jets:THREE.Mesh[]=[]
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6,o=mesh(new THREE.CylinderGeometry(.04,.12,1,8),glass)
    o.position.set(fx+Math.cos(a)*5,fy+1,fz+Math.sin(a)*5);jets.push(o)
  }
  animate.push(t=>jets.forEach((o,i)=>{const h=1.7+.8*Math.sin(t*2+i*.5);o.scale.y=h;o.position.y=fy+.7+h/2}))
  block(fx,fz,7.5,7.5);landmark('Fountain Plaza','A fountain and gathering place in the park.',fx,fz,8,8)
  path([[1180,865],[1260,855],[1295,815]])
  path([[1180,865],[1185,815],[1185,802]])
  // Boardwalk lamps and banners.
  for(let i=0;i<28;i++){
    const a=i/28*Math.PI*2,x=1240+163*Math.cos(a),z=760+111*Math.sin(a),y=terrainHeight(x,z)
    rod(V(x,y,z),V(x,y+4,z),.10,steel,'lampSteel')
    instance('parkLights',sphere,glow,V(x,y+4,z),V(.38,.48,.38))
  }
  // Boardwalk entrance arch and striped carnival carts.
  const ey=terrainHeight(1200,884)
  for(const x of [1192,1208]){
    box('entrancePost',red,x,ey+3.7,884,.7,7.4,.7)
    box('entranceCap',gold,x,ey+7.5,884,1.1,.4,1.1)
  }
  box('entranceBeam',blue,1200,ey+7.1,884,17,.85,1)
  function sign(text:string,x:number,y:number,z:number,width:number) {
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96
    const c=canvas.getContext('2d')!;c.fillStyle='#225b83';c.fillRect(0,0,512,96)
    c.fillStyle='#ffe6a4';c.font='bold 38px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(text,256,49,490)
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace
    const plate=mesh(new THREE.PlaneGeometry(width,width*96/512),new THREE.MeshStandardMaterial({map:tex,side:THREE.DoubleSide}))
    plate.position.set(x,y,z);return plate
  }
  sign('MIRAGE BOARDWALK',1200,ey+7.1,884.55,15)
  for(let i=0;i<5;i++){
    const x=1230+i*10,z=880,y=terrainHeight(x,z)
    box('cartBody',cream,x,y+.85,z,3.6,1.4,2.2)
    for(const dx of [-1.5,1.5])box('cartPost',steel,x+dx,y+2.3,z,.13,3,.13)
    for(let j=0;j<6;j++)box('cartCanopy',j%2?red:cream,x-1.5+j*.6,y+3.85,z,.61,.2,2.8)
    block(x,z,1.8,1.1)
  }
  path([[1200,884],[1230,884],[1270,884]])
  {
  // Spiral water slide and landing pool at the west end of the boardwalk.
  const ax=1025,az=790,ay=terrainHeight(ax,az)
  const pool=mesh(new THREE.CylinderGeometry(15,15,.55,48),cream);pool.position.set(ax,ay+.27,az)
  const poolWater=mesh(new THREE.CircleGeometry(14.2,48),new THREE.MeshPhysicalMaterial({
    color:0x3dbed0,roughness:.18,metalness:.12,clearcoat:1
  }))
  poolWater.rotation.x=-Math.PI/2;poolWater.position.set(ax,ay+.57,az)
  const slidePoints=Array.from({length:65},(_,i)=>{
    const u=i/64,a=u*Math.PI*3.8,r=9+u*3
    return V(ax+Math.cos(a)*r,ay+21*(1-u)+1.4,az+Math.sin(a)*r)
  })
  const slide=new THREE.CatmullRomCurve3(slidePoints)
  mesh(new THREE.TubeGeometry(slide,160,1.12,12,false),blue)
  const slideWater=mesh(new THREE.TubeGeometry(slide,160,.70,8,false),glass)
  slideWater.position.y=.45
  for(let i=0;i<=16;i++){
    const p=slide.getPointAt(i/16)
    rod(V(p.x,ay,p.z),V(p.x,p.y-.7,p.z),.18,steel,'slideSupports')
  }
  const platform=mesh(new THREE.CylinderGeometry(3.5,3.5,.5,24),gold)
  platform.position.set(slidePoints[0].x,ay+21,slidePoints[0].z)
  for(let i=0;i<22;i++){
    const x=ax-17+i*.55
    box('slideStairs',steel,x,ay+i*.94+.3,az,1.1,.35,3)
  }
  block(ax,az,14,14)
  landmark('Lagoon Spiral','Ride the spiral water slide into the lagoon.',ax,az,15,15)
  rides.push({name:'Lagoon Spiral',board:V(ax-18,0,az),duration:16,camera:t=>{
    const u=THREE.MathUtils.clamp(t/16,0,.999),p=slide.getPointAt(u).add(V(0,.8,0))
    return {position:p,target:slide.getPointAt(Math.min(1,u+.025)).add(V(0,.6,0))}
  }})
  path([[1105,765],[1060,765],[1007,790]])
  }
  // Small shops and plazas with open doorways and road access.
  function lodge(name:string,x:number,z:number,hx:number,hz:number,h:number,color:number){
    if(network.field(x,z)<Math.max(hx,hz)+5||[...obstacles,...blocks].some(o=>
      Math.abs(x-o.x)<hx+o.hx+3&&Math.abs(z-o.z)<hz+o.hz+3))return
    const y=terrainHeight(x,z)+.13,c=new THREE.Color(color)
    box('islandFloor',wood,x,y-.1,z,hx*2,.2,hz*2)
    for(const s of [-1,1]){
      box('islandWall',cream,x+s*(hx-.2),y+h/2,z,.4,h,hz*2,c)
      block(x+s*(hx-.2),z,.2,hz)
      const w=hx-1.8
      box('islandWall',cream,x+s*(1.8+w/2),y+h/2,z+hz-.2,w,h,.4,c)
      block(x+s*(1.8+w/2),z+hz-.2,w/2,.2)
      box('islandWindow',glass,x+s*(hx*.65),y+h*.55,z+hz+.04,2,1.5,.1)
    }
    box('islandWall',cream,x,y+h/2,z-hz+.2,hx*2,h,.4,c);block(x,z-hz+.2,hx,.2)
    box('islandWall',cream,x,y+3+(h-3)/2,z+hz-.2,3.6,h-3,.4,c)
    box('islandRoof',steel,x,y+h+.18,z,hx*2+.8,.36,hz*2+.8)
    box('islandLight',glow,x,y+h-.12,z,3,.06,1,undefined,0,false)
    plots.push({x,z,hx,hz,front:1});sites.push({name,description:'Explore this island stop.',x,z,hx,hz,floor:y})
  }
  lodge('Boardwalk Arcade',1370,860,12,8,5.5,0x8a604b)
  lodge('Adventure Visitor Hall',1200,900,12,8,5,0x718c75)
  lodge('Festival Market',1320,900,10,7,4.5,0xa78152)
  lodge('Frostpeak Lodge',1900,55,15,10,7,0x786047)
  lodge('Summit Visitor Station',2085,-190,10,7,5,0x667d85)
  lodge('Alpine Service Stop',2240,95,10,8,5,0x6e7864)
  lodge('Dune Rally Camp',1900,870,12,8,5,0x9e7048)
  lodge('Canyon Service Garage',2290,895,12,9,5.5,0x986945)
  // Alpine cable lift with moving cabins.
  const ca=V(1900,terrainHeight(1900,85)+14,85),cb=V(2085,terrainHeight(2085,-205)+12,-205)
  const liftPoint=(u:number)=>ca.clone().lerp(cb,u).add(V(0,Math.sin(u*Math.PI)*28,0))
  for(let i=0;i<32;i++)rod(liftPoint(i/32),liftPoint((i+1)/32),.12,steel)
  for(let i=0;i<=5;i++){
    const p=liftPoint(i/5)
    rod(V(p.x,terrainHeight(p.x,p.z),p.z),p,.48,steel)
  }
  const lift:THREE.Mesh[]=[]
  for(let i=0;i<6;i++){
    const c=mesh(new THREE.BoxGeometry(2.4,2.2,2),red);lift.push(c)
  }
  animate.push(t=>lift.forEach((c,i)=>{const u=(t*.018+i/6)%1;c.position.copy(liftPoint(u));c.position.y-=1.6}))
  landmark('Frostpeak Lift','A cable lift climbs the snowy ridge.',1900,85,8,8)
  rides.push({name:'Frostpeak Lift',board:V(1900,0,85),duration:55,camera:t=>{
    const u=Math.min(1,t/55),p=liftPoint(u).add(V(0,-1.2,0))
    return {position:p,target:liftPoint(Math.min(1,u+.06)).add(V(0,-2,0))}
  }})
  // Summit lookout and alpine thermal pools.
  const lx=2090,lz=-75,ly=terrainHeight(lx,lz)
  const lookout=mesh(new THREE.CylinderGeometry(6,7,.8,12),steel)
  lookout.position.set(lx,ly+9,lz)
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3,x=lx+Math.cos(a)*4,z=lz+Math.sin(a)*4
    rod(V(x,terrainHeight(x,z),z),V(x,ly+9,z),.32,steel,'lookoutSteel')
    rod(V(x,ly+9,z),V(x,ly+10.4,z),.09,gold,'lookoutGold')
    const b=(i+1)*Math.PI/3
    rod(V(x,ly+10.4,z),V(lx+Math.cos(b)*4,ly+10.4,lz+Math.sin(b)*4),.09,gold,'lookoutGold')
  }
  block(lx,lz,5,5);landmark('Summit Lookout','A viewing platform above the alpine loop.',lx,lz,6,6)
  for(const [px,pz] of [[2200,115],[2222,120],[2210,135]]){
    const y=terrainHeight(px,pz)
    const rim=mesh(new THREE.CylinderGeometry(8,9,.7,32),cream);rim.position.set(px,y+.25,pz)
    const pool=mesh(new THREE.CircleGeometry(7.3,32),glass);pool.rotation.x=-Math.PI/2;pool.position.set(px,y+.63,pz)
    block(px,pz,7,7)
  }
  landmark('Frost Springs','Warm pools beneath the snowy ridge.',2210,125,12,12)
  const vaporMat=new THREE.MeshBasicMaterial({color:0xe0f0ef,transparent:true,opacity:.12,depthWrite:false})
  const vapor:THREE.Mesh[]=[]
  for(let i=0;i<18;i++)vapor.push(mesh(new THREE.SphereGeometry(1,8,6),vaporMat))
  animate.push(t=>vapor.forEach((v,i)=>{
    const k=(t*.12+i/18)%1,a=i*2.4
    v.position.set(2210+Math.cos(a)*5+k*3,terrainHeight(2210,125)+1+k*6,125+Math.sin(a)*5)
    v.scale.set(1+k*2,.4+k,1+k*2)
  }))
  // Roadside boards identify timed starts from the driver's seat.
  for(const [ri,title] of [[20,'ACCELERATION STRIP'],[33,'ALPINE HILL RUN'],[36,'DUNE STUNT RUN'],
    [37,'BOARDWALK SPRINT'],[39,'SUMMIT LOOP'],[41,'CANYON RUN']] as const){
    const road=network.roads[ri],a=road.points[0],b=road.points[2],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
    const x=a.x-dz/len*(road.width/2+4),z=a.z+dx/len*(road.width/2+4),y=terrainHeight(x,z)
    rod(V(x,y,z),V(x,y+3.6,z),.13,steel,'signPosts')
    const board=sign(title,x,y+3.5,z,6)
    board.rotation.y=Math.atan2(-dx,-dz)
  }
  // Desert sandstone fins and arches, placed away from the driving surface.
  for(let i=0;i<90;i++){
    const x=2090+(random()-.5)*570,z=790+(random()-.5)*450
    if(network.field(x,z)<16||[...obstacles,...blocks].some(o=>Math.abs(x-o.x)<o.hx+5&&Math.abs(z-o.z)<o.hz+5))continue
    const y=terrainHeight(x,z),h=3+random()*15
    instance('sandstone',crag,rock,V(x,y+h*.32,z),V(2+random()*5,h*.7,2+random()*4),
      new THREE.Quaternion(),[0xa95f3c,0xc78351,0x9c5738][i%3])
  }
  const archX=1990,archZ=850,ay=terrainHeight(archX,archZ)
  const archCurve=new THREE.CatmullRomCurve3([V(archX,ay,archZ-14),V(archX,ay+13,archZ-12),
    V(archX,ay+22,archZ),V(archX,ay+12,archZ+12),V(archX,ay,archZ+14)])
  mesh(new THREE.TubeGeometry(archCurve,32,3.4,8,false),mat(0xb76c43,1))
  block(archX,archZ-14,3,3);block(archX,archZ+14,3,3)
  landmark('Canyon Arch','A sandstone arch above the desert trails.',archX,archZ,15,8)
  // Biome vegetation is instanced and kept away from roads and buildings.
  for(const island of EXTRA_ISLANDS)for(let i=0;i<430;i++){
    const x=island.x+(random()-.5)*620,z=island.z+(random()-.5)*500
    const r=Math.hypot((x-island.x)/island.rx,(z-island.z)/island.rz)
    if(island.biome==='park'&&Math.hypot((x-1240)/165,(z-760)/110)<1.1)continue
    if(r>.87||network.field(x,z)<5||[...obstacles,...blocks].some(o=>Math.abs(x-o.x)<o.hx+3&&Math.abs(z-o.z)<o.hz+3))continue
    const y=terrainHeight(x,z),h=3+random()*5
    if(island.biome==='alpine'){
      instance('pine',cone,leaf,V(x,y+h*.53,z),V(h*.26,h,h*.26),undefined,random()>.5?0x31564a:0x42675a)
      instance('pineTop',cone,leaf,V(x,y+h*.85,z),V(h*.18,h*.7,h*.18),undefined,0x526f61)
    }else if(island.biome==='desert'){
      instance('cactus',cyl,leaf,V(x,y+h*.35,z),V(.42,h*.7,.42),undefined,0x697b45)
      if(i%3===0)rod(V(x,y+h*.35,z),V(x+1.1,y+h*.55,z),.24,leaf,'cactusArms')
    }else{
      instance('parkTreeTrunk',cyl,wood,V(x,y+h*.3,z),V(.22,h*.6,.22))
      instance('parkTreeCrown',sphere,leaf,V(x,y+h*.75,z),V(h*.35,h*.4,h*.35),undefined,0x598a44)
    }
  }
  // Drive-through wash: the lane remains open and spray only runs around a car.
  const wx2=WASH.x,wz2=WASH.z,by=surfaceHeight(wx2,wz2)
  for(const x of [wx2-8,wx2+8])for(const z of [wz2-5.5,wz2+5.5]){
    box('washColumn',blue,x,by+2.6,z,.55,5.2,.55)
    box('washFoot',steel,x,by+.12,z,1.1,.24,1.1)
  }
  box('washRoof',blue,wx2,by+5.4,wz2,19,.65,12.5)
  box('washLight',glow,wx2,by+5.04,wz2,14,.08,1.5,undefined,0,false)
  const brushes:THREE.Group[]=[]
  for(const z of [wz2-3.7,wz2+3.7]){
    const brush=new THREE.Group();group.add(brush)
    brush.position.set(wx2,by+2,z);brushes.push(brush)
    mesh(new THREE.CylinderGeometry(.53,.53,3.5,18),blue,brush)
    const bristles=new THREE.InstancedMesh(new THREE.BoxGeometry(.32,.20,.20),red,12*9)
    const part=new THREE.Object3D()
    for(let j=0;j<9;j++)for(let i=0;i<12;i++){
      const a=(i+j*.5)*Math.PI/6
      part.position.set(Math.cos(a)*.63,-1.55+j*.39,Math.sin(a)*.63)
      part.rotation.y=-a;part.updateMatrix();bristles.setMatrixAt(j*12+i,part.matrix)
    }
    brush.add(bristles)
  }
  sign('MIRAGE CAR WASH',wx2,by+5.4,wz2+6.3,12)
  const spray=new THREE.InstancedMesh(new THREE.SphereGeometry(.07,5,4),
    new THREE.MeshBasicMaterial({color:0xa6e9ff,transparent:true,opacity:.65}),140)
  spray.frustumCulled=false;group.add(spray)
  const drops=Array.from({length:140},()=>[random(),random(),random()])
  animate.push((t,washing)=>{
    spray.visible=washing
    if(washing)drops.forEach(([a,b,c],i)=>{
      const phase=(a+t*1.8)%1
      dummy.position.set(wx2+(b-.5)*14,by+5-phase*4.7,wz2+(c-.5)*9)
      dummy.scale.set(1,2.3,1);dummy.quaternion.identity();dummy.updateMatrix();spray.setMatrixAt(i,dummy.matrix)
    })
    spray.instanceMatrix.needsUpdate=true
    brushes.forEach((b,i)=>{
      b.rotation.y=t*8
      b.position.z=wz2+(i?1:-1)*(washing?1.8:3.7)
    })
  })
  landmark('Mirage Car Wash','Drive slowly through the wash bay to clean your car.',wx2,wz2,8,6)
  for(const [key,b] of batches){
    const m=new THREE.InstancedMesh(b.geo,b.mat,b.matrices.length)
    b.matrices.forEach((v,i)=>{m.setMatrixAt(i,v);m.setColorAt(i,b.colors[i])})
    m.name=key;m.castShadow=true;m.receiveShadow=true;group.add(m)
  }
  for(const ride of rides){
    const site=sites.find(s=>s.name===ride.name)
    if(site)site.entry={x:ride.board.x,z:ride.board.z}
  }
  return {rides,update:(t:number,washing:boolean)=>animate.forEach(f=>f(t,washing))}
}
