import * as THREE from 'three'

export const RX=480, RZ=390
export const ISLAND2={x:1240,z:0,rx:360,rz:300}
export function bridgeDeck(x:number,z:number) {
  if(x<408||x>940||Math.abs(z)>16)return 0
  return 16*THREE.MathUtils.smoothstep(x,408,550)*(1-THREE.MathUtils.smoothstep(x,800,940))
}
export function surfaceHeight(x:number,z:number) {return terrainHeight(x,z)+bridgeDeck(x,z)}
export function height(x:number,z:number) {
  if(x>700) {
    const a=x-ISLAND2.x,b=z-ISLAND2.z,r=Math.hypot(a/ISLAND2.rx,b/ISLAND2.rz)
    const coast=THREE.MathUtils.smoothstep(r,.87,1.02)
    const hills=8*Math.exp(-(((a-125)/110)**2+((b+155)/95)**2))+1.2*Math.sin(a*.025)*Math.cos(b*.023)
    return Math.max(1.1,2.5+hills)*(1-coast)-5*coast
  }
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
  if(x>700) {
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
  return (x/450)**2+(z/365)**2<1 ||
    ((x-ISLAND2.x)/338)**2+((z-ISLAND2.z)/280)**2<1 ||
    (x>=400&&x<=945&&Math.abs(z)<12.6)
}
export function contain(x:number,z:number) {
  const ellipse=(cx:number,cz:number,rx:number,rz:number)=>{
    const r=Math.hypot((x-cx)/rx,(z-cz)/rz)||1
    return {x:cx+(x-cx)*Math.min(1,.998/r),z:cz+(z-cz)*Math.min(1,.998/r)}
  }
  const options=[ellipse(0,0,450,365),ellipse(ISLAND2.x,ISLAND2.z,338,280),
    {x:THREE.MathUtils.clamp(x,400,945),z:THREE.MathUtils.clamp(z,-12.55,12.55)}]
  return options.reduce((a,b)=>Math.hypot(a.x-x,a.z-z)<Math.hypot(b.x-x,b.z-z)?a:b)
}
export function location(x:number,z:number) {
  if(x>950)return z< -70?'Apex Circuit':'Apex Island'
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
  add([[408,0],[520,0],[700,0],[840,0],[940,0]],20)
  const cx=ISLAND2.x
  add(Array.from({length:48},(_,i)=>{const a=Math.PI+i/48*Math.PI*2;return [cx+300*Math.cos(a),240*Math.sin(a)]}),18,true)
  // Circuit and pit lane, with separate entry and exit.
  add([[cx-190,-75],[cx-105,-155],[cx+65,-170],[cx+190,-105],[cx+205,-10],
    [cx+120,65],[cx-40,75],[cx-160,35]],14,true)
  add([[cx-135,52],[cx-95,94],[cx+65,100],[cx+125,61]],8)
  add([[940,0],[1000,0],[cx-190,-75]],12)
  add([[cx+205,-10],[cx+270,-35],[cx+296,-40]],10)
  add([[cx-95,94],[cx-130,150],[cx-170,205]],10)
  add([[cx+65,100],[cx+110,155],[cx+180,192]],10)
  // A straight acceleration strip and a circular handling pad.
  add([[cx-190,-75],[cx-135,-100],[cx+120,-100],[cx+190,-105]],12)
  add(Array.from({length:32},(_,i)=>{const a=i*Math.PI*2/32;return [cx+45+24*Math.cos(a),-36+24*Math.sin(a)]}),12,true)
  add([[cx+69,-36],[cx+105,-25],[cx+150,-8],[cx+205,-10]],9)
  // Practice lot access connects the circuit to the island ring.
  add([[cx+205,-10],[cx+230,20],[cx+245,55],[cx+270,105]],12)
  // Join pit access to the circuit centerline.
  const circuit=roads[14].points
  for(const p of [roads[15].points[0],roads[15].points.at(-1)!]) {
    const q=circuit.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b)
    p.copy(q)
  }
  return roads
  for(const ri of [17,18,19,23]) {
    const p=roads[ri].points.at(-1)!,ring=roads[13].points
    const q=ring.reduce((a,b)=>Math.hypot(a.x-p.x,a.z-p.z)<Math.hypot(b.x-p.x,b.z-p.z)?a:b)
    p.copy(q)
  }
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
