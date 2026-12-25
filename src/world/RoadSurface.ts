import * as THREE from 'three'
import { asphalt } from './materials'
import { surfaceHeight as terrainHeight, sidewalkTop, type Road, type RoadNetwork } from './terrain'

// Clip one shared surface to the union of all road corridors. Junctions are
// continuous asphalt and markings stop before crossing another road.
export function buildRoadSurface(group:THREE.Group, roads:Road[], network:RoadNetwork) {
  const step=2,cells=new Set<string>()
  for(const road of roads) for(const p of road.points) {
    const r=road.width/2+step*2
    for(let x=Math.floor((p.x-r)/step);x<=Math.floor((p.x+r)/step);x++)
      for(let z=Math.floor((p.z-r)/step);z<=Math.floor((p.z+r)/step);z++) cells.add(x+','+z)
  }
  type Sample={x:number;z:number;d:number}
  const cache=new Map<string,Sample>()
  function sample(x:number,z:number):Sample {
    const key=x+','+z
    let s=cache.get(key)
    if(!s){s={x:x*step,z:z*step,d:network.field(x*step,z*step)};cache.set(key,s)}
    return s
  }
  const positions:number[]=[],uv:number[]=[],normals:number[]=[]
  function vertex(p:Sample) {
    const y=terrainHeight(p.x,p.z)+.13
    positions.push(p.x,y,p.z);uv.push(p.x/5,p.z/5)
    const dx=terrainHeight(p.x+.35,p.z)-terrainHeight(p.x-.35,p.z)
    const dz=terrainHeight(p.x,p.z+.35)-terrainHeight(p.x,p.z-.35)
    const n=new THREE.Vector3(-dx,.7,-dz).normalize();normals.push(n.x,n.y,n.z)
  }
  function clip(tri:Sample[]) {
    const out:Sample[]=[]
    for(let i=0;i<3;i++) {
      const a=tri[i],b=tri[(i+1)%3]
      if(a.d<=0)out.push(a)
      if((a.d<=0)!==(b.d<=0)) {
        const t=a.d/(a.d-b.d)
        out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,d:0})
      }
    }
    for(let i=1;i<out.length-1;i++){vertex(out[0]);vertex(out[i]);vertex(out[i+1])}
  }
  for(const key of cells) {
    const [x,z]=key.split(',').map(Number)
    const a=sample(x,z),b=sample(x,z+1),c=sample(x+1,z+1),d=sample(x+1,z)
    clip([a,b,d]);clip([b,c,d])
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  const roadMesh=new THREE.Mesh(g,asphalt());roadMesh.receiveShadow=true;group.add(roadMesh)

  const lines:number[]=[],lineColors:number[]=[],walks:number[]=[]
  function quad(target:number[], corners:number[][],lift:number) {
    for(const i of [0,1,2,0,2,3]) {
      const [x,z]=corners[i];target.push(x,terrainHeight(x,z)+lift,z)
    }
  }
  function stripe(a:THREE.Vector3,b:THREE.Vector3,off:number,half:number) {
    const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1,nx=-dz/len,nz=dx/len
    quad(lines,[[a.x+nx*(off-half),a.z+nz*(off-half)],[a.x+nx*(off+half),a.z+nz*(off+half)],
      [b.x+nx*(off+half),b.z+nz*(off+half)],[b.x+nx*(off-half),b.z+nz*(off-half)]],.155)
    for(let i=0;i<6;i++)lineColors.push(.78,.79,.69)
  }
  for(const [ri,r] of roads.entries()) for(let i=1;i<r.points.length;i++) {
    const a=r.points[i-1],b=r.points[i],mx=(a.x+b.x)/2,mz=(a.z+b.z)/2
    const near=network.hits(mx,mz,ri).some(h=>h.distance<h.half+5)
    if(near||r.width<6||ri===14||ri===15||ri===20||ri===21)continue
    if(i%4<2) for(const off of r.width>18?[-5.2,0,5.2]:[0])stripe(a,b,off,.065)
  }
  // Build the sidewalk as a continuous band around the union of streets.
  // Clipping both edges rounds the corners and keeps every crossing clear.
  type WalkPoint={x:number;z:number;d:number}
  function clipBand(poly:WalkPoint[],level:number,keepAbove:boolean):WalkPoint[] {
    const out:WalkPoint[]=[]
    for(let i=0;i<poly.length;i++) {
      const a=poly[i],b=poly[(i+1)%poly.length]
      const ina=keepAbove?a.d>=level:a.d<=level,inb=keepAbove?b.d>=level:b.d<=level
      if(ina)out.push(a)
      if(ina!==inb) {
        const t=(level-a.d)/(b.d-a.d)
        out.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,d:level})
      }
    }
    return out
  }
  const curbs:number[]=[]
  const spacing=1
  const walkFields=new Map<string,number>()
  function walkSample(x:number,z:number) {
    const key=x+','+z
    let d=walkFields.get(key)
    if(d===undefined){d=network.field(x,z);walkFields.set(key,d)}
    return {x,z,d}
  }
  for(let x=-420;x< -74;x+=spacing)for(let z=-146;z<116;z+=spacing) {
    const a=walkSample(x,z),b=walkSample(x,z+spacing)
    const c=walkSample(x+spacing,z+spacing),d=walkSample(x+spacing,z)
    if(Math.min(a.d,b.d,c.d,d.d)>3.2||Math.max(a.d,b.d,c.d,d.d)<.05)continue
    for(const tri of [[a,b,d],[b,c,d]]) {
      const poly=clipBand(clipBand(tri,.05,true),3.2,false)
      for(let i=1;i<poly.length-1;i++)for(const p of [poly[0],poly[i],poly[i+1]])
        walks.push(p.x,sidewalkTop(p.x,p.z),p.z)
      for(let i=0;i<poly.length;i++) {
        const a=poly[i],b=poly[(i+1)%poly.length]
        if(Math.abs(a.d-.05)>.001||Math.abs(b.d-.05)>.001)continue
        const av=[a.x,sidewalkTop(a.x,a.z),a.z],bv=[b.x,sidewalkTop(b.x,b.z),b.z]
        const al=[a.x,terrainHeight(a.x,a.z)+.13,a.z],bl=[b.x,terrainHeight(b.x,b.z)+.13,b.z]
        curbs.push(...av,...al,...bl,...av,...bl,...bv)
      }
    }
  }
  // Crosswalks link the lowered corners without painting over intersections.
  for(const x of [-345,-265,-185,-85])for(const z of [-135,-55,25,105])
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const cx=x+dx*11,cz=z+dz*11
      if(network.field(cx,cz)>-3)continue
      for(let k=-3;k<=3;k++) {
        const px=cx-dz*k*1.25,pz=cz+dx*k*1.25
        const corners=[[-.95,-.29],[.95,-.29],[.95,.29],[-.95,.29]].map(([a,b])=>
          [px+dx*a-dz*b,pz+dz*a+dx*b])
        if(corners.some(([a,b])=>network.field(a,b)>-.2))continue
        quad(lines,corners,.165)
        for(let i=0;i<6;i++)lineColors.push(.82,.83,.74)
      }
    }
  function addFlat(v:number[],mat:THREE.Material,colors?:number[]) {
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3))
    if(colors)geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geo.computeVertexNormals()
    const mesh=new THREE.Mesh(geo,mat);mesh.receiveShadow=true;group.add(mesh)
  }
  addFlat(lines,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1}),lineColors)
  addFlat(walks,new THREE.MeshStandardMaterial({color:0x9a9b90,roughness:1,side:THREE.DoubleSide}))
  addFlat(curbs,new THREE.MeshStandardMaterial({color:0x85877d,roughness:1,side:THREE.DoubleSide}))
}
