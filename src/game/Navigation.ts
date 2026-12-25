import * as THREE from 'three'
import { inside, surfaceHeight as terrainHeight } from '../world/terrain'
import type { World } from '../world/World'
import type { Landmark } from '../world/Landmarks'

type Point={x:number;z:number}
type Edge={to:number;cost:number}
type Node=Point&{road:number;edges:Edge[];index:number}
export type Route={drive:Point[];walk:Point[];parking:Point;direction:Point;destination:Landmark;distance:number}
class Heap {
  private a:{id:number;cost:number}[]=[]
  push(id:number,cost:number) {
    const a=this.a;let i=a.length;a.push({id,cost})
    while(i>0){const p=(i-1)>>1;if(a[p].cost<=cost)break;a[i]=a[p];i=p}a[i]={id,cost}
  }
  pop() {
    const a=this.a;if(!a.length)return undefined
    const top=a[0],last=a.pop()!
    if(a.length){let i=0
      while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].cost<a[c].cost)c++
        if(a[c].cost>=last.cost)break;a[i]=a[c];i=c}a[i]=last}
    return top
  }
}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
const speed=(road:number,width:number)=>road===0||road===12?25:road===14?22:road===15?8:width<6?4:width>=12?13:10
export class Navigation {
  private nodes:Node[]=[]
  private next=new Int32Array()
  private destination?:Landmark
  private parking?:Point
  private direction?:Point
  private walking:Point[]=[]
  private lastStart=-1
  private lastPos:Point={x:Infinity,z:Infinity}
  private group=new THREE.Group()
  private arrowMat=new THREE.MeshBasicMaterial({color:new THREE.Color().setRGB(.008,.28,1.8),toneMapped:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3})
  private walkMat=new THREE.MeshBasicMaterial({color:0xffd480,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3})
  route:Route|null=null
  constructor(private world:World) {
    world.group.add(this.group)
    const cells=new Map<string,number[]>(),cell=4
    const key=(x:number,z:number)=>Math.floor(x/cell)+','+Math.floor(z/cell)
    world.roads.forEach((road,r)=>{
      let prev=-1
      road.points.forEach((p,i)=>{
        const id=this.nodes.length,n:Node={x:p.x,z:p.z,road:r,index:i,edges:[]}
        this.nodes.push(n)
        if(prev>=0)this.link(prev,id,distance(n,this.nodes[prev])/speed(r,road.width))
        prev=id
        const k=key(p.x,p.z),list=cells.get(k)??[];list.push(id);cells.set(k,list)
      })
    })
    // Join crossing road centerlines at their closest sampled junctions.
    for(let i=0;i<this.nodes.length;i++){
      const a=this.nodes[i],cx=Math.floor(a.x/cell),cz=Math.floor(a.z/cell)
      for(let x=cx-1;x<=cx+1;x++)for(let z=cz-1;z<=cz+1;z++)
        for(const j of cells.get(x+','+z)??[]){
          const b=this.nodes[j],d=distance(a,b)
          if(j>i&&a.road!==b.road&&d<3.15)this.link(i,j,d/9+.35)
        }
    }
  }
  private link(a:number,b:number,cost:number) {
    this.nodes[a].edges.push({to:b,cost});this.nodes[b].edges.push({to:a,cost})
  }
  private clearMeshes() {
    this.group.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();if(o instanceof THREE.InstancedMesh){if(o.userData.navigationRim)(o.material as THREE.Material).dispose();o.dispose()}}})
    this.group.clear()
  }
  clear() {
    this.destination=undefined;this.parking=undefined;this.route=null;this.lastStart=-1;this.lastPos={x:Infinity,z:Infinity};this.clearMeshes()
  }
  private nearest(p:Point) {
    let best=-1,d=Infinity
    this.nodes.forEach((n,i)=>{const v=distance(p,n);if(v<d){d=v;best=i}})
    return best
  }
  private parkable(p:Point,dir:Point) {
    for(const f of [-2.8,0,2.8])for(const side of [-1.15,0,1.15]){
      const x=p.x+dir.x*f-dir.z*side,z=p.z+dir.z*f+dir.x*side
      if(!inside(x,z)||this.world.network.field(x,z)>-.1)return false
      if(this.world.drivingObstacles.some(o=>Math.abs(x-o.x)<o.hx+.4&&Math.abs(z-o.z)<o.hz+.4))return false
    }
    return true
  }
  private lineClear(a:Point,b:Point) {
    const n=Math.ceil(distance(a,b)/.45)
    for(let i=0;i<=n;i++){
      const t=n?i/n:0
      if(!this.world.canWalk(a.x+(b.x-a.x)*t,a.z+(b.z-a.z)*t,.36))return false
    }
    return true
  }
  private footPath(start:Point,goal:Point):Point[]|null {
    if(this.lineClear(start,goal))return [start,goal]
    const step=1.8,limit=100, size=limit*2+1
    const id=(x:number,z:number)=>(z+limit)*size+x+limit
    const xy=(i:number)=>({x:i%size-limit,z:Math.floor(i/size)-limit})
    const world=(x:number,z:number)=>({x:start.x+x*step,z:start.z+z*step})
    const first=id(0,0),heap=new Heap(),cost=new Map<number,number>([[first,0]]),prev=new Map<number,number>()
    const closed=new Set<number>();heap.push(first,0)
    for(let k=0;k<6000;k++){
      const item=heap.pop();if(!item)return null
      if(closed.has(item.id))continue
      closed.add(item.id)
      const q=xy(item.id),p=world(q.x,q.z)
      if(distance(p,goal)<step*2&&this.lineClear(p,goal)){
        const path:Point[]=[goal,p];let cur=item.id
        while(prev.has(cur)){cur=prev.get(cur)!;const v=xy(cur);path.push(world(v.x,v.z))}
        path.reverse()
        // String pulling keeps the walking route clear of walls.
        const out=[path[0]];let at=0
        while(at<path.length-1){let end=path.length-1;while(end>at+1&&!this.lineClear(path[at],path[end]))end--
          out.push(path[end]);at=end}
        return out
      }
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        if(!dx&&!dz)continue
        const x=q.x+dx,z=q.z+dz;if(Math.abs(x)>limit||Math.abs(z)>limit)continue
        const j=id(x,z);if(closed.has(j))continue
        const v=world(x,z);if(!this.lineClear(p,v))continue
        const g=cost.get(item.id)!+Math.hypot(dx,dz)*step
        if(g>=(cost.get(j)??Infinity))continue
        cost.set(j,g);prev.set(j,item.id);heap.push(j,g+distance(v,goal))
      }
    }
    return null
  }
  setDestination(site?:Landmark) {
    this.clear()
    if(!site)return false
    const goal=site.entry??(site.scenic?{x:site.x,z:site.z}:{x:site.x,z:site.z+(site.front??1)*(site.hz+2.5)})
    // Scenic sites can be reached from any clear viewpoint near the feature.
    const goals:Point[]=[]
    if(this.world.canWalk(goal.x,goal.z,.4))goals.push(goal)
    if(!site.entry&&(site.scenic||!goals.length))for(let r=3;r<=Math.max(site.hx,site.hz)+8;r+=3)
      for(let i=0;i<16;i++){const a=i*Math.PI/8,p={x:site.x+Math.cos(a)*r,z:site.z+Math.sin(a)*r}
        if(this.world.canWalk(p.x,p.z,.5))goals.push(p)}
    if(!goals.length)return false
    const candidates:{p:Point;dir:Point;node:number;goal:Point;rank:number}[]=[]
    this.nodes.forEach((n,i)=>{
      if(n.index%4!==0||distance(n,site)>170)return
      const road=this.world.roads[n.road],a=road.points[Math.max(0,n.index-1)],b=road.points[Math.min(road.points.length-1,n.index+1)]
      const len=distance(a,b)||1,dir={x:(b.x-a.x)/len,z:(b.z-a.z)/len}
      if(this.world.network.hits(n.x,n.z,n.road).some(h=>h.distance<h.half+5))return
      for(const side of [-1,1]){
        const offset=(road.width/2-1.5)*side,p={x:n.x-dir.z*offset,z:n.z+dir.x*offset}
        if(!this.parkable(p,dir))continue
        const g=goals.reduce((best,v)=>distance(p,v)<distance(p,best)?v:best)
        candidates.push({p,dir,node:i,goal:g,rank:distance(p,g)})
      }
    })
    candidates.sort((a,b)=>a.rank-b.rank)
    let chosen:typeof candidates[number]|undefined,walk:Point[]|null=null
    for(const c of candidates.slice(0,12)){
      walk=this.footPath(c.p,c.goal)
      if(walk){chosen=c;break}
    }
    if(!chosen||!walk)return false
    this.destination=site;this.parking=chosen.p;this.direction=chosen.dir;this.walking=walk
    // One reverse Dijkstra tree serves every position of the moving car.
    const count=this.nodes.length,dist=new Float64Array(count).fill(Infinity)
    this.next=new Int32Array(count).fill(-1)
    const heap=new Heap();dist[chosen.node]=0;heap.push(chosen.node,0)
    while(true){const item=heap.pop();if(!item)break
      if(item.cost>dist[item.id])continue
      for(const e of this.nodes[item.id].edges){
        const d=item.cost+e.cost
        if(d<dist[e.to]){dist[e.to]=d;this.next[e.to]=item.id;heap.push(e.to,d)}
      }
    }
    return true
  }
  update(pos:Point) {
    if(!this.destination||!this.parking||!this.direction)return
    if(distance(pos,this.lastPos)<10)return
    this.lastPos={x:pos.x,z:pos.z}
    const start=this.nearest(pos)
    if(start===this.lastStart)return
    this.lastStart=start
    const drive:Point[]=[],seen=new Set<number>()
    let n=start
    while(n>=0&&!seen.has(n)){seen.add(n);drive.push(this.nodes[n]);n=this.next[n]??-1}
    if(!drive.length||distance(drive[drive.length-1],this.parking)>this.world.roads[this.nodes[drive.length?start:0].road].width+12){
      this.route=null;this.clearMeshes();return
    }
    drive.push(this.parking)
    let length=0
    for(let i=1;i<drive.length;i++)length+=distance(drive[i-1],drive[i])
    this.route={drive,walk:this.walking,parking:this.parking,direction:this.direction,destination:this.destination,distance:length}
    this.render()
  }
  private render() {
    this.clearMeshes()
    if(!this.route)return
    const {drive,walk,parking,direction}=this.route
    // Flat chevrons follow the terrain; each instance is aligned to its road segment.
    const shape=new THREE.Shape()
    shape.moveTo(-1.5,.3);shape.lineTo(0,-1.15);shape.lineTo(1.5,.3);shape.lineTo(1.5,1.35)
    shape.lineTo(0,-.05);shape.lineTo(-1.5,1.35);shape.closePath()
    const geo=new THREE.ShapeGeometry(shape);geo.rotateX(-Math.PI/2)
    const transforms:THREE.Matrix4[]=[],dummy=new THREE.Object3D()
    const align=(object:THREE.Object3D,x:number,z:number,yaw:number)=>{
      const dx=(terrainHeight(x+.5,z)-terrainHeight(x-.5,z))
      const dz=(terrainHeight(x,z+.5)-terrainHeight(x,z-.5))
      const normal=new THREE.Vector3(-dx,1,-dz).normalize()
      object.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),normal)
      object.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw))
    }
    let carry=3
    for(let i=1;i<drive.length;i++){
      const a=drive[i-1],b=drive[i],len=distance(a,b)
      if(!len)continue
      while(carry<len){
        const t=carry/len,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
        dummy.position.set(x,terrainHeight(x,z)+.19,z)
        align(dummy,x,z,Math.atan2(b.x-a.x,b.z-a.z))
        dummy.updateMatrix();transforms.push(dummy.matrix.clone());carry+=7
      }
      carry-=len
    }
    const rim=new THREE.InstancedMesh(geo.clone(),new THREE.MeshBasicMaterial({
      color:0x66d9ff,toneMapped:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2
    }),transforms.length)
    rim.userData.navigationRim=true
    transforms.forEach((m,i)=>{
      const r=m.clone().scale(new THREE.Vector3(1.18,1,1.18))
      rim.setMatrixAt(i,r)
    })
    this.group.add(rim)
    const arrows=new THREE.InstancedMesh(geo,this.arrowMat,transforms.length)
    transforms.forEach((m,i)=>arrows.setMatrixAt(i,m));this.group.add(arrows)
    const outline=new THREE.Shape()
    outline.moveTo(-1.25,-2.9);outline.lineTo(1.25,-2.9);outline.lineTo(1.25,2.9);outline.lineTo(-1.25,2.9);outline.closePath()
    const hole=new THREE.Path()
    hole.moveTo(-1.05,-2.7);hole.lineTo(-1.05,2.7);hole.lineTo(1.05,2.7);hole.lineTo(1.05,-2.7);hole.closePath();outline.holes.push(hole)
    const pg=new THREE.ShapeGeometry(outline);pg.rotateX(-Math.PI/2)
    const marker=new THREE.Mesh(pg,this.walkMat)
    marker.position.set(parking.x,terrainHeight(parking.x,parking.z)+.22,parking.z)
    align(marker,parking.x,parking.z,Math.atan2(direction.x,direction.z));this.group.add(marker)
    const dots:THREE.Matrix4[]=[]
    let gap=1
    for(let i=1;i<walk.length;i++){
      const a=walk[i-1],b=walk[i],len=distance(a,b)
      if(!len)continue
      while(gap<len){const t=gap/len,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
        dummy.position.set(x,this.world.walkHeight(x,z)+.11,z);dummy.rotation.set(0,0,0);dummy.updateMatrix()
        dots.push(dummy.matrix.clone());gap+=2}
      gap-=len
    }
    const dg=new THREE.CircleGeometry(.28,12);dg.rotateX(-Math.PI/2)
    const dm=new THREE.InstancedMesh(dg,this.walkMat,dots.length)
    dots.forEach((m,i)=>dm.setMatrixAt(i,m));this.group.add(dm)
  }
}
