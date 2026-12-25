import * as THREE from 'three'

export const RX=480, RZ=390
export const ISLAND2={x:1240,z:0,rx:360,rz:300}
export const EXTRA_ISLANDS=[
  {x:1240,z:790,rx:350,rz:290,name:'Mirage Adventure Island',biome:'park'},
  {x:2090,z:0,rx:350,rz:290,name:'Frostpeak Alpine Island',biome:'alpine'},
  {x:2090,z:790,rx:350,rz:290,name:'Dune Rally Island',biome:'desert'},
]
export const LINKS=[
  [{x:1240,z:240},{x:1240,z:560}],
  [{x:1540,z:0},{x:1805,z:0}],
  [{x:1525,z:790},{x:1805,z:790}],
  [{x:2090,z:230},{x:2090,z:560}],
]
export function segmentPoint(x:number,z:number,a:{x:number;z:number},b:{x:number;z:number}) {
  const dx=b.x-a.x,dz=b.z-a.z,t=THREE.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1)
  return {x:a.x+dx*t,z:a.z+dz*t,t}
}
// One two-way approach peels away from the highway and joins the bridge
// tangentially. The opposite side of the highway remains uninterrupted.
export const BRIDGE_APPROACH=[
  [408*Math.sqrt(1-(160/320)**2),160],
  [408*Math.sqrt(1-(145/320)**2),145],
  [408*Math.sqrt(1-(130/320)**2),130],
  [378,115],[390,96],[410,74],[435,45],[458,20],[475,5],[485,0]
]
// A separate southern crossing connects the two islands well away from
// Golden Passage. Its ends follow their respective ring roads.
export const SOUTH_APPROACH=[
  [408*Math.sqrt(1-(245/320)**2),245],
  [408*Math.sqrt(1-(225/320)**2),225],
  [408*Math.sqrt(1-(205/320)**2),205],
  [345,195],[400,190],[520,180],[700,165],[850,150],[940,145],[1000,144]
]
function southPoint(x:number,z:number) {
  let best={x:0,z:0,d:Infinity}
  for(let i=1;i<SOUTH_APPROACH.length;i++){
    const [ax,az]=SOUTH_APPROACH[i-1],[bx,bz]=SOUTH_APPROACH[i]
    const q=segmentPoint(x,z,{x:ax,z:az},{x:bx,z:bz}),d=Math.hypot(x-q.x,z-q.z)
    if(d<best.d)best={x:q.x,z:q.z,d}
  }
  return best
}
function approachPoint(x:number,z:number) {
  let best={x:0,z:0,d:Infinity}
  for(let i=1;i<BRIDGE_APPROACH.length;i++){
    const [ax,az]=BRIDGE_APPROACH[i-1],[bx,bz]=BRIDGE_APPROACH[i]
    const q=segmentPoint(x,z,{x:ax,z:az},{x:bx,z:bz}),d=Math.hypot(x-q.x,z-q.z)
    if(d<best.d)best={x:q.x,z:q.z,d}
  }
  return best
}
export function surfaceHeight(x:number,z:number) {
  const base=terrainHeight(x,z)
  const ramp=x>=350&&x<=485&&z>=-18&&z<=180&&approachPoint(x,z).d<19
  const span=x>=485&&x<=940&&Math.abs(z)<16
  if(ramp||span){
    const top=1+10*THREE.MathUtils.smoothstep(x,390,550)*(1-THREE.MathUtils.smoothstep(x,800,940))
    return Math.max(base,top)
  }
  if(x>=260&&x<=1005&&z>=120&&z<=265&&southPoint(x,z).d<17) {
    const lift=THREE.MathUtils.smoothstep(x,340,415)*(1-THREE.MathUtils.smoothstep(x,900,1000))
    return Math.max(base,THREE.MathUtils.lerp(base,6,lift))
  }
  for(const [a,b] of LINKS){
    const q=segmentPoint(x,z,a,b)
    if(Math.hypot(x-q.x,z-q.z)>15)continue
    const len=Math.hypot(b.x-a.x,b.z-a.z),edge=Math.min(1,q.t*len/30,(1-q.t)*len/30)
    const top=THREE.MathUtils.lerp(terrainHeight(a.x,a.z),terrainHeight(b.x,b.z),q.t)+
      1.5*Math.sin(q.t*Math.PI)
    return Math.max(base,THREE.MathUtils.lerp(base,top,THREE.MathUtils.smoothstep(edge,0,1)))
  }
  // Raised jump crests on the desert stunt straight.
  if(x>1960&&x<2160&&Math.abs(z-945)<13){
    const bump=(center:number)=>Math.max(0,1-((x-center)/15)**2)**2
    return base+2.1*(bump(2010)+bump(2110))
  }
  return base
}
export function height(x:number,z:number) {
  for(const island of EXTRA_ISLANDS) {
    const a=x-island.x,b=z-island.z
    if(Math.abs(a)>410||Math.abs(b)>350)continue
    const r=Math.hypot(a/island.rx,b/island.rz),coast=THREE.MathUtils.smoothstep(r,.86,1.02)
    const hills=island.biome==='alpine'?72*Math.exp(-((a/125)**2+((b+75)/125)**2)):
      island.biome==='desert'?7+4*Math.sin(a*.035+b*.013)*Math.cos(b*.027):3+Math.sin(a*.025)*Math.cos(b*.03)
    return Math.max(1.2,2.4+hills)*(1-coast)-5*coast
  }
  if(x>700) {
    if(Math.abs(x-ISLAND2.x)>410||Math.abs(z)>350)return -5
    const a=x-ISLAND2.x,b=z-ISLAND2.z,r=Math.hypot(a/ISLAND2.rx,b/ISLAND2.rz)
    const coast=THREE.MathUtils.smoothstep(r,.87,1.02)
    const hills=8*Math.exp(-(((a-125)/110)**2+((b+155)/95)**2))+1.2*Math.sin(a*.025)*Math.cos(b*.023)
    return Math.max(1.1,2.5+hills)*(1-coast)-5*coast
  }
  if(Math.abs(x)>520||Math.abs(z)>430)return -5
  const r=Math.hypot(x/RX,z/RZ)
  const coast=THREE.MathUtils.smoothstep(r,.89,1.02)
  const mountain=61*Math.exp(-(((x-175)/115)**2+((z+65)/145)**2))
  const hills=2.2*Math.sin(x*.025)*Math.cos(z*.026)*THREE.MathUtils.smoothstep(x,-80,120)
  // Keep inland valleys above the water plane, including beneath roads.
  const raw=mountain+hills, floor=.85
  const land=.5*(raw+floor+Math.sqrt((raw-floor)**2+.16))
  return land*(1-coast)-5*coast
}
// Match the triangles of the terrain mesh so tires meet the rendered surface.
export function terrainHeight(x:number,z:number) {
  for(const island of EXTRA_ISLANDS) {
    if(Math.abs(x-island.x)>410||Math.abs(z-island.z)>350)continue
    const gx=THREE.MathUtils.clamp((x-island.x+410)/5,0,163.99999)
    const gz=THREE.MathUtils.clamp((z-island.z+350)/5,0,139.99999)
    const ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz
    const x0=island.x-410+ix*5,z0=island.z-350+iz*5
    const a=height(x0,z0),b=height(x0,z0+5),d=height(x0+5,z0)
    if(u+v<=1)return a+(d-a)*u+(b-a)*v
    const c=height(x0+5,z0+5);return c+(b-c)*(1-u)+(d-c)*(1-v)
  }
  if(x>700) {
    if(Math.abs(x-ISLAND2.x)>410||Math.abs(z)>350)return -5
    const gx=THREE.MathUtils.clamp((x-(ISLAND2.x-410))/5,0,163.99999)
    const gz=THREE.MathUtils.clamp((z+350)/5,0,139.99999)
    const ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz
    const x0=ISLAND2.x-410+ix*5,z0=-350+iz*5
    const a=height(x0,z0),b=height(x0,z0+5),d=height(x0+5,z0)
    if(u+v<=1)return a+(d-a)*u+(b-a)*v
    const c=height(x0+5,z0+5);return c+(b-c)*(1-u)+(d-c)*(1-v)
  }
  const gx=THREE.MathUtils.clamp((x+520)/5.2,0,199.99999)
  const gz=THREE.MathUtils.clamp((z+430)/(860/166),0,165.99999)
  const ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz
  const x0=-520+ix*5.2,z0=-430+iz*(860/166),dz=860/166
  const a=height(x0,z0),b=height(x0,z0+dz),d=height(x0+5.2,z0)
  if(u+v<=1) return a+(d-a)*u+(b-a)*v
  const c=height(x0+5.2,z0+dz)
  return c+(b-c)*(1-u)+(d-c)*(1-v)
}
export function inside(x:number,z:number) {
  if((x/450)**2+(z/365)**2<1||((x-ISLAND2.x)/338)**2+(z/280)**2<1)return true
  if(EXTRA_ISLANDS.some(i=>((x-i.x)/(i.rx-22))**2+((z-i.z)/(i.rz-20))**2<1))return true
  if(x>=350&&x<=490&&z>=-18&&z<=180&&approachPoint(x,z).d<10)return true
  if(x>=485&&x<=945&&Math.abs(z)<12.6)return true
  if(x>=260&&x<=1010&&z>=125&&z<=265&&southPoint(x,z).d<9.5)return true
  return LINKS.some(([a,b])=>{const q=segmentPoint(x,z,a,b);return Math.hypot(x-q.x,z-q.z)<11})
}
export function contain(x:number,z:number) {
  const ellipse=(cx:number,cz:number,rx:number,rz:number)=>{
    const r=Math.hypot((x-cx)/rx,(z-cz)/rz)||1
    return {x:cx+(x-cx)*Math.min(1,.998/r),z:cz+(z-cz)*Math.min(1,.998/r)}
  }
  const options=[ellipse(0,0,450,365),ellipse(ISLAND2.x,ISLAND2.z,338,280),
    ...EXTRA_ISLANDS.map(i=>ellipse(i.x,i.z,i.rx-22,i.rz-20)),
    {x:THREE.MathUtils.clamp(x,485,945),z:THREE.MathUtils.clamp(z,-12.55,12.55)}]
  const south=southPoint(x,z),sx=x-south.x,sz=z-south.z,sl=Math.hypot(sx,sz)||1,sk=Math.min(1,9.45/sl)
  options.push({x:south.x+sx*sk,z:south.z+sz*sk})
  const ramp=approachPoint(x,z),rx=x-ramp.x,rz=z-ramp.z,rl=Math.hypot(rx,rz)||1,rk=Math.min(1,9.95/rl)
  options.push({x:ramp.x+rx*rk,z:ramp.z+rz*rk})
  for(const [a,b] of LINKS){
    const q=segmentPoint(x,z,a,b),dx=x-q.x,dz=z-q.z,len=Math.hypot(dx,dz)||1,k=Math.min(1,10.9/len)
    options.push({x:q.x+dx*k,z:q.z+dz*k})
  }
  return options.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b)
}
export function location(x:number,z:number) {
  const extra=EXTRA_ISLANDS.find(i=>Math.hypot((x-i.x)/i.rx,(z-i.z)/i.rz)<1.1)
  if(extra)return extra.name
  if(x>1650)return 'Island Connector'
  if(x>950)return z< -70?'Apex Circuit':'Apex Island'
  if(x>450&&z>110)return 'Southwater Bridge'
  if(x>450)return 'Golden Passage Bridge'
  if(x< -130 && z<85 && z> -180) return 'Downtown City'
  if(x< -125 && z>=85) return 'Harbor District'
  if(x>65 && z<105 && z> -210) return 'Lookout Ridge'
  if(z>110) return 'Coastal Beach Town'
  return 'Perimeter Highway'
}
export function rng(seed:number) {
  return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
}
export interface Road {points:THREE.Vector3[];width:number;closed:boolean}
export function makeRoads():Road[] {
  const roads:Road[]=[]
  function add(coords:number[][],width:number,closed=false) {
    const curve=new THREE.CatmullRomCurve3(coords.map(([x,z])=>new THREE.Vector3(x,0,z)),closed,'catmullrom',.35)
    const points=curve.getSpacedPoints(Math.ceil(curve.getLength()/2))
    points.forEach(p=>p.y=surfaceHeight(p.x,p.z)+.13)
    roads.push({points,width,closed})
  }
  add(Array.from({length:64},(_,i)=>{const a=i/64*Math.PI*2;return [408*Math.cos(a),320*Math.sin(a)]}),22,true)
  const west=(z:number)=>-408*Math.sqrt(1-(z/320)**2)
  for(const z of [-135,-55,25,105]) add([[west(z),z],[-300,z],[-185,z],[-85,z]],13)
  for(const x of [-345,-265,-185,-85]) add([[x,-135],[x,-55],[x,25],[x,105]],12)
  add([[-85,-135],[-20,-145],[40,-110],[95,-30],[150,20],[215,5],[250,-45],[205,-95],[135,-140],[185,-180],[260,-200],[333,-185]],10)
  add([[-85,105],[0,150],[90,180],[170,190],[240,210],[270,240]],12)
  add([[-265,105],[-265,160],[-265,320*Math.sqrt(1-(265/408)**2)]],11)
  // Snap the two highway connections precisely to the ring.
  for(const p of [roads[9].points.at(-1)!,roads[10].points.at(-1)!,roads[11].points.at(-1)!]) {
    const r=Math.hypot(p.x/408,p.z/320)
    p.x/=r;p.z/=r;p.y=terrainHeight(p.x,p.z)+.13
  }
  // Bridge joins both ring roads at their east and west ends.
  add([[485,0],[560,0],[700,0],[840,0],[940,0]],20)
  const cx=ISLAND2.x
  add(Array.from({length:48},(_,i)=>{const a=Math.PI+i/48*Math.PI*2;return [cx+300*Math.cos(a),240*Math.sin(a)]}),18,true)
  // Circuit and pit lane, with separate entry and exit.
  add([[cx-190,-75],[cx-105,-155],[cx+65,-170],[cx+190,-105],[cx+205,-10],
    [cx+120,65],[cx-40,75],[cx-160,35]],14,true)
  add([[cx-135,52],[cx-95,94],[cx+65,100],[cx+125,61]],8)
  add([[940,0],[995,55],[1020,125],[1110,132],[cx-95,94]],12)
  add([[cx+290,-60],[cx+275,-75],[cx+280,-55],[cx+296,-40]],10)
  add([[cx-95,94],[cx-130,150],[cx-170,205]],10)
  add([[cx+65,100],[cx+110,155],[cx+180,192]],10)
  // Independent rally facilities on Dune Rally Island.
  const dx=2090,dz=790
  add([[dx-271,dz-70],[dx-150,dz-70],[dx+150,dz-70],[dx+271,dz-70]],12)
  add(Array.from({length:32},(_,i)=>{const a=i*Math.PI*2/32;return [dx+90+24*Math.cos(a),dz+55+24*Math.sin(a)]}),12,true)
  add([[dx+114,dz+55],[dx+175,dz+70],[dx+263,dz+78]],9)
  add([[cx+296,-40],[cx+260,15],[cx+245,55],[cx+270,105]],12)
  // A single wide, two-way flyover approach joins the ring tangentially.
  add(BRIDGE_APPROACH,14)
  // Reserve the second approach slot to keep the other road IDs stable.
  roads.push({points:[],width:0,closed:false})
  // Join pit access to the circuit centerline.
  const circuit=roads[14].points
  for(const p of [roads[15].points[0],roads[15].points.at(-1)!]) {
    const q=circuit.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b)
    p.copy(q)
  }
  for(const ri of [17,18,19,23]) {
    const p=roads[ri].points.at(-1)!,ring=roads[13].points
    const q=ring.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b)
    p.copy(q)
  }
  // Snap the public pit access to the pit lane, not the circuit.
  const pit=roads[15].points,p=roads[16].points.at(-1)!
  p.copy(pit.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b))
  // Causeways and themed island roads retain fixed indices after the bridge ramps.
  for(const [a,b] of LINKS)add([[a.x,a.z],[b.x,b.z]],14)
  const ring=(i:number)=>{const q=EXTRA_ISLANDS[i];add(Array.from({length:48},(_,j)=>{
    const a=j/48*Math.PI*2;return [q.x+285*Math.cos(a),q.z+230*Math.sin(a)]}),16,true)}
  ring(0)
  add([[955,790],[1070,910],[1170,945],[1330,945],[1450,870],[1525,790]],12)
  ring(1)
  add([[1805,0],[1870,-100],[1950,-155],[2020,-100],[1980,-25],[2060,35],[2150,-35],[2110,-115],[2210,-150],[2300,-65],[2375,0]],11)
  ring(2)
  // Wash lane is a straight, separate service road inside the park.
  add([[1070,910],[1100,910],[1160,910],[1200,910],[1250,945]],10)
  // Stunt loop on the desert island, away from the circuit.
  add([[2375,790],[2310,870],[2200,940],[2160,945],[1960,945],[1890,920],[1810,790]],12)
  // A separate driving oval and access spur on Mirage Island.
  add(Array.from({length:32},(_,i)=>{const a=i*Math.PI*2/32;return [1430+35*Math.cos(a),815+24*Math.sin(a)]}),10,true)
  add([[1525,790],[1490,800],[1465,815]],10)
  // Summit loop and its climb from the alpine pass.
  add(Array.from({length:32},(_,i)=>{const a=i*Math.PI*2/32;return [2090+36*Math.cos(a),-75+28*Math.sin(a)]}),10,true)
  add([[2060,35],[2075,-5],[2090,-47]],9)
  // Canyon trail passes through the sandstone arch on Dune Island.
  add([[1960,945],[1915,880],[1950,835],[1990,850],[2030,890],[2090,945]],11)
  add(SOUTH_APPROACH,16)
  return roads
}
export interface RoadHit {distance:number;road:number;half:number}
export class RoadNetwork {
  private cells=new Map<string,{a:THREE.Vector3;b:THREE.Vector3;road:number;half:number}[]>()
  private readonly cell=24
  constructor(readonly roads:Road[]) {
    roads.forEach((r,road)=>{
      for(let i=1;i<r.points.length;i++) {
        const a=r.points[i-1],b=r.points[i],pad=r.width/2+24
        for(let x=Math.floor((Math.min(a.x,b.x)-pad)/this.cell);x<=Math.floor((Math.max(a.x,b.x)+pad)/this.cell);x++)
          for(let z=Math.floor((Math.min(a.z,b.z)-pad)/this.cell);z<=Math.floor((Math.max(a.z,b.z)+pad)/this.cell);z++) {
            const key=x+','+z,arr=this.cells.get(key)??[]
            arr.push({a,b,road,half:r.width/2});this.cells.set(key,arr)
          }
      }
    })
  }
  hits(x:number,z:number,exclude=-1):RoadHit[] {
    const list=this.cells.get(Math.floor(x/this.cell)+','+Math.floor(z/this.cell))??[]
    const best=new Map<number,RoadHit>()
    for(const s of list) {
      if(s.road===exclude)continue
      const dx=s.b.x-s.a.x,dz=s.b.z-s.a.z
      const t=THREE.MathUtils.clamp(((x-s.a.x)*dx+(z-s.a.z)*dz)/(dx*dx+dz*dz||1),0,1)
      const d=Math.hypot(x-s.a.x-t*dx,z-s.a.z-t*dz),old=best.get(s.road)
      if(!old||d<old.distance) best.set(s.road,{distance:d,road:s.road,half:s.half})
    }
    return [...best.values()]
  }
  field(x:number,z:number) {
    let d=100
    // Round the corners where two road corridors meet.
    for(const hit of this.hits(x,z)) {
      const b=hit.distance-hit.half,k=4,h=THREE.MathUtils.clamp(.5+.5*(b-d)/k,0,1)
      d=THREE.MathUtils.lerp(b,d,h)-k*h*(1-h)
    }
    return d
  }
  ground(x:number,z:number) {
    const field=this.field(x,z)
    return surfaceHeight(x,z)+.13*(1-THREE.MathUtils.smoothstep(field,0,1.2))
  }
}

export function sidewalkTop(x:number,z:number) {
  let ramp=1
  for(const jx of [-345,-265,-185,-85])for(const jz of [-135,-55,25,105]) {
    const dx=Math.abs(x-jx),dz=Math.abs(z-jz)
    // Lower the curb at the ends of each pedestrian crossing.
    const near=Math.min(Math.hypot(dx-10,dz-6.5),Math.hypot(dx-6,dz-10))
    ramp=Math.min(ramp,THREE.MathUtils.smoothstep(near,1.2,3.2))
  }
  return terrainHeight(x,z)+.15+.085*ramp
}
export function sidewalkHeight(x:number,z:number,network:RoadNetwork) {
  const d=network.field(x,z)
  if(x< -420||x> -74||z< -146||z>116||d<.05||d>3.2)return undefined
  return sidewalkTop(x,z)
}
