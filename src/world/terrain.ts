import * as THREE from 'three'

export const RX=480, RZ=390
export function height(x:number,z:number) {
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
  const gx=THREE.MathUtils.clamp((x+520)/5.2,0,199.99999)
  const gz=THREE.MathUtils.clamp((z+430)/(860/166),0,165.99999)
  const ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz
  const x0=-520+ix*5.2,z0=-430+iz*(860/166),dz=860/166
  const a=height(x0,z0),b=height(x0,z0+dz),d=height(x0+5.2,z0)
  if(u+v<=1) return a+(d-a)*u+(b-a)*v
  const c=height(x0+5.2,z0+dz)
  return c+(b-c)*(1-u)+(d-c)*(1-v)
}
export function inside(x:number,z:number) {return (x/450)**2+(z/365)**2<1}
export function location(x:number,z:number) {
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
    points.forEach(p=>p.y=terrainHeight(p.x,p.z)+.13)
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
    return terrainHeight(x,z)+.13*(1-THREE.MathUtils.smoothstep(field,0,1.2))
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
