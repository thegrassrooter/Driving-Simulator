import * as THREE from 'three'
import { inside, height, terrainHeight, surfaceHeight, BRIDGE_APPROACH, sidewalkHeight, makeRoads, RoadNetwork, rng, RX, RZ, type Road } from './terrain'
import { buildRoadSurface } from './RoadSurface'
import { buildArchipelago, type Ride } from './Archipelago'
import { buildIslandWorks, connectPlots, type Plot } from './IslandWorks'
import { makeScenic } from './Scenic'
import { makeLandmarks, interiorHeight, type Landmark } from './Landmarks'

export interface Obstacle { x: number; z: number; hx: number; hz: number }
export interface Barrier { x: number; z: number; dx: number; dz: number; half: number }
type Instance = { p: THREE.Vector3; s: THREE.Vector3; q?: THREE.Quaternion; c?: THREE.Color }

export class World {
  readonly group = new THREE.Group()
  readonly roads: Road[] = makeRoads()
  readonly network=new RoadNetwork(this.roads)
  readonly obstacles: Obstacle[] = []
  readonly carBlocks: Obstacle[] = []
  readonly landmarks:Landmark[]
  readonly rides:Ride[]
  private archUpdate:(t:number,washing:boolean)=>void
  readonly drivingObstacles:Obstacle[]
  readonly barriers: Barrier[] = []
  readonly ocean: THREE.ShaderMaterial
  private walkCells=new Map<string,Obstacle[]>()
  private scenicUpdate:(t:number)=>void
  private random = rng(42)
  private cube = new THREE.BoxGeometry(1,1,1)
  private batches = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; items: Instance[]; shadow: boolean }>()

  constructor(scene: THREE.Scene) {
    scene.add(this.group)
    this.makeTerrain()
    this.ocean = this.makeOcean()
    this.makeSky(scene)
    this.landmarks=makeLandmarks({group:this.group,network:this.network,obstacles:this.obstacles,carBlocks:this.carBlocks,box:this.box.bind(this)})
    this.makeCity()
    this.makePort()
    this.makeCoast()
    const plots:Plot[]=this.obstacles.filter(o=>o.hx>=6&&o.hz>=5)
    plots.push(...this.landmarks.filter(s=>!s.scenic).map(s=>({x:s.x,z:s.z,hx:s.hx,hz:s.hz})))
    buildIslandWorks(this.group,this.box.bind(this),this.network,this.obstacles,this.carBlocks,plots,this.landmarks)
    const arch=buildArchipelago(this.group,this.box.bind(this),this.network,this.obstacles,this.carBlocks,plots,this.landmarks)
    this.rides=arch.rides;this.archUpdate=arch.update
    const scenic=makeScenic(this.group,this.network,this.obstacles,this.carBlocks)
    this.landmarks.push(...scenic.sites);this.scenicUpdate=scenic.update
    for(const [name,x,z] of [
      ['Golden Passage Bridge',675,0],['Southwater Bridge',680,166],['Apex Circuit',1230,75],
      ['Acceleration Strip',1940,720],['Handling Pad',2204,845],
      ['Alpine Hill Run',1805,0],['Dune Stunt Run',2375,790],['Boardwalk Sprint',1465,815],
      ['Summit Loop',2126,-75],['Canyon Run',1960,945]
    ] as const)this.landmarks.push({name,description:'Drive to this island attraction.',x,z,hx:8,hz:8,floor:0,scenic:true})
    connectPlots(this.roads,plots,this.obstacles,this.carBlocks)
    this.network=new RoadNetwork(this.roads)
    this.makeRoads()
    for(const road of this.roads.slice(26,30))for(let i=8;i<road.points.length-1;i+=3){
      const p=road.points[i],q=road.points[i+1],dx=q.x-p.x,dz=q.z-p.z,len=Math.hypot(dx,dz)||1
      for(const side of [-1,1])this.barriers.push({x:p.x-dz/len*7*side,z:p.z+dx/len*7*side,dx:dx/len,dz:dz/len,half:3.1})
    }
    this.makeNature()
    this.drivingObstacles=[...this.obstacles,...this.carBlocks]
    for(const o of this.obstacles) {
      for(let x=Math.floor((o.x-o.hx-3)/16);x<=Math.floor((o.x+o.hx+3)/16);x++)
        for(let z=Math.floor((o.z-o.hz-3)/16);z<=Math.floor((o.z+o.hz+3)/16);z++){
          const key=x+','+z,list=this.walkCells.get(key)??[];list.push(o);this.walkCells.set(key,list)
        }
    }
    this.flush()
  }

  private batch(key: string, geo: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, s: THREE.Vector3, c?: THREE.Color, yaw=0, shadow=true) {
    let b=this.batches.get(key)
    if(!b) { b={geo,mat,items:[],shadow}; this.batches.set(key,b) }
    b.items.push({p,s,c,q:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw)})
  }
  private box(key: string, mat: THREE.Material, x:number,y:number,z:number, sx:number,sy:number,sz:number, color?:THREE.Color, yaw=0, shadow=true) {
    this.batch(key,this.cube,mat,new THREE.Vector3(x,y,z),new THREE.Vector3(sx,sy,sz),color,yaw,shadow)
  }
  private flush() {
    const m=new THREE.Matrix4()
    for(const b of this.batches.values()) {
      const mesh=new THREE.InstancedMesh(b.geo,b.mat,b.items.length)
      b.items.forEach((it,i)=>{ m.compose(it.p,it.q ?? new THREE.Quaternion(),it.s); mesh.setMatrixAt(i,m); if(it.c) mesh.setColorAt(i,it.c) })
      mesh.castShadow=b.shadow; mesh.receiveShadow=true
      this.group.add(mesh)
    }
  }
  private makeTerrain() {
    const geo=new THREE.PlaneGeometry(1040,860,200,166)
    geo.rotateX(-Math.PI/2)
    const pos=geo.attributes.position, colors=[]
    const grass=new THREE.Color(0x638052), sand=new THREE.Color(0xc7ae7f), rock=new THREE.Color(0x737568)
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), z=pos.getZ(i), y=height(x,z)
      pos.setY(i,y)
      const r=Math.sqrt((x/RX)**2+(z/RZ)**2)
      const c=grass.clone().lerp(sand,THREE.MathUtils.smoothstep(r,.84,.97)).lerp(rock,THREE.MathUtils.smoothstep(y,34,60)*.72)
      c.multiplyScalar(.88+this.random()*.19); colors.push(c.r,c.g,c.b)
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); geo.computeVertexNormals()
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}))
    mesh.receiveShadow=true; this.group.add(mesh)
  }
  private makeOcean() {
    const mat=new THREE.ShaderMaterial({
      uniforms:{time:{value:0},sunDir:{value:new THREE.Vector3(-.5,.65,-.5).normalize()},fogColor:{value:new THREE.Color(0xb9d7df)}},
      vertexShader:`
        uniform float time; varying vec3 wp; varying float dist;
        void main(){ vec3 p=position; p.y += sin(p.x*.045+time*.65)*.19+cos(p.z*.064+time*.8)*.13;
          vec4 w=modelMatrix*vec4(p,1.); wp=w.xyz; vec4 mv=viewMatrix*w; dist=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader:`
        uniform float time; uniform vec3 sunDir; uniform vec3 fogColor; varying vec3 wp; varying float dist;
        void main(){
          float a=sin(wp.x*.31+wp.z*.17+time*1.1); float b=cos(wp.z*.38-wp.x*.12+time*.8);
          vec3 n=normalize(vec3(a*.10,1.,b*.12)); vec3 v=normalize(cameraPosition-wp);
          float fres=pow(1.-max(dot(n,v),0.),3.); float spec=pow(max(dot(reflect(-sunDir,n),v),0.),95.);
          vec3 col=mix(vec3(.025,.20,.24),vec3(.26,.52,.57),fres)+spec*vec3(1.,.84,.57)*1.8;
          col+=.012*(a+b); col=mix(col,fogColor,1.-exp(-dist*dist*.0000007)); gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })
    const geo=new THREE.PlaneGeometry(6000,6000,100,100); geo.rotateX(-Math.PI/2)
    const mesh=new THREE.Mesh(geo,mat); mesh.position.y=-.7; this.group.add(mesh); return mat
  }
  private makeSky(scene: THREE.Scene) {
    scene.background=new THREE.Color(0xb9d7df)
    scene.fog=new THREE.FogExp2(0xb9d7df,.00095)
    const sky=new THREE.Mesh(new THREE.SphereGeometry(3500,32,16),new THREE.ShaderMaterial({
      side:THREE.BackSide, depthWrite:false,
      uniforms:{sun:{value:new THREE.Vector3(-.5,.65,-.5).normalize()}},
      vertexShader:`varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 sun; varying vec3 dir; void main(){vec3 d=normalize(dir);
        vec3 c=mix(vec3(.49,.68,.73),vec3(.075,.25,.43),pow(max(d.y,0.),.65));
        float s=max(dot(d,sun),0.); c+=vec3(1.,.74,.40)*(.23*pow(s,18.)+2.*smoothstep(.9992,.9997,s));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }))
    scene.add(sky)
  }
  private makeRoads() {
    buildRoadSurface(this.group,this.roads,this.network)
    const metal=new THREE.MeshStandardMaterial({color:0x83949a,metalness:.7,roughness:.4})
    // Highway and bridge rails share the same edge geometry and collision segments.
    // Leave openings wherever another road joins the carriageway.
    const rails:THREE.Matrix4[]=[]
    const up=new THREE.Vector3(0,0,1)
    for(const ri of [0,12,24,42]){
      const road=this.roads[ri],pts=road.points,last=pts.length-1
      const edge=(i:number,side:number)=>{
        const p=pts[i],prev=pts[i>0?i-1:road.closed?last-1:0]
        const next=pts[i<last?i+1:road.closed?1:last]
        const dx=next.x-prev.x,dz=next.z-prev.z,len=Math.hypot(dx,dz)||1
        const x=p.x-dz/len*(road.width/2+.55)*side,z=p.z+dx/len*(road.width/2+.55)*side
        return new THREE.Vector3(x,surfaceHeight(x,z),z)
      }
      for(const side of [-1,1])for(let i=0;i<last;i+=3){
        const j=Math.min(last,i+3),a=edge(i,side),b=edge(j,side)
        // Keep the full merge area clear on both the highway and the ramp.
        // The same decision controls the visible rail and its collider.
        const mid=a.clone().lerp(b,.5)
        if(ri===0 && Math.hypot(mid.x-BRIDGE_APPROACH[0][0],mid.z-BRIDGE_APPROACH[0][1])<42)continue
        if(ri===24 && (i<24 || j>last-12))continue
        if(ri===12 && mid.x<510)continue
        // The second bridge has broad, unobstructed merge zones at both ends.
        if(ri===42 && (i<28||j>last-28))continue
        if(ri===0 && Math.hypot(mid.x-408*Math.sqrt(1-(245/320)**2),mid.z-245)<65)continue
        let open=true
        for(const t of [0,.25,.5,.75,1]){
          const p=a.clone().lerp(b,t)
          if(this.network.hits(p.x,p.z,ri).some(h=>h.distance<h.half+2)){open=false;break}
        }
        if(!open)continue
        const d=b.clone().sub(a),length=d.length(),flat=Math.hypot(d.x,d.z)
        if(flat<.01)continue
        const center=a.clone().addScaledVector(d,.5)
        this.box('bridgeRoadPost',metal,a.x,a.y+.5,a.z,.14,1,.14)
        const q=new THREE.Quaternion().setFromUnitVectors(up,d.clone().normalize())
        rails.push(new THREE.Matrix4().compose(center.clone().add(new THREE.Vector3(0,.85,0)),q,new THREE.Vector3(.16,.22,length+.04)))
        this.barriers.push({x:center.x,z:center.z,dx:d.x/flat,dz:d.z/flat,half:flat/2})
      }
    }
    const railMesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),metal,rails.length)
    rails.forEach((m,i)=>railMesh.setMatrixAt(i,m))
    railMesh.castShadow=true;railMesh.receiveShadow=true;this.group.add(railMesh)
    const kerb=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9})
    // Circuit kerbs and safety barriers leave every road connection open.
    for(const ri of [13,14]) {
      const road=this.roads[ri]
      for(let i=1;i<road.points.length-1;i++){
        const p=road.points[i],a=road.points[i-1],b=road.points[i+1]
        const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
        const nx=-dz/len,nz=dx/len,yaw=Math.atan2(dx,dz)
        for(const side of [-1,1]){
          const x=p.x+nx*(road.width/2-.4)*side,z=p.z+nz*(road.width/2-.4)*side
          if(this.network.hits(x,z,ri).some(h=>h.distance<h.half+2))continue
          const y=surfaceHeight(x,z)
          if(ri===14)this.box('circuitKerbs',kerb,x,y+.17,z,.7,.09,1.95,
            new THREE.Color(i%4<2?0xd94d39:0xe8e5d8),yaw,false)
          if(i%3!==0)continue
          const bx=p.x+nx*(road.width/2+1.6)*side,bz=p.z+nz*(road.width/2+1.6)*side
          if(this.network.hits(bx,bz,ri).some(h=>h.distance<h.half+4))continue
          const by=surfaceHeight(bx,bz)
          this.box('apexRailPost',metal,bx,by+.5,bz,.14,1,.14)
          this.box('apexRail',metal,bx,by+.85,bz,.14,.24,6.1,undefined,yaw)
          this.barriers.push({x:bx,z:bz,dx:dx/len,dz:dz/len,half:3.05})
        }
      }
    }
    const lamp=new THREE.MeshStandardMaterial({color:0x38474d,metalness:.65,roughness:.45})
    const glow=new THREE.MeshStandardMaterial({color:0xffe1ad,emissive:0xffc476,emissiveIntensity:1.5})
    const placed:THREE.Vector3[]=[]
    for(const road of this.roads.slice(1,9))for(let i=3;i<road.points.length-3;i+=12) {
      const p=road.points[i],a=road.points[i-1],b=road.points[i+1],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
      for(const side of [-1,1]) {
        const x=p.x-dz/len*(road.width/2+1.5)*side,z=p.z+dx/len*(road.width/2+1.5)*side
        const d=this.network.field(x,z)
        if(d<2.35||d>2.9||placed.some(q=>Math.hypot(q.x-x,q.z-z)<17))continue
        const y=sidewalkHeight(x,z,this.network)
        if(y===undefined)continue
        placed.push(new THREE.Vector3(x,y,z))
        this.box('lampPole',lamp,x,y+2.7,z,.14,5.4,.14)
        this.box('lampGlow',glow,x,y+5.4,z,.52,.16,.52,undefined,0,false)
      }
    }
  }
  private facade(columns=12,rows=26) {
    const canvas=document.createElement('canvas'); canvas.width=384; canvas.height=768
    const ctx=canvas.getContext('2d')!
    const lit=document.createElement('canvas'); lit.width=384; lit.height=768
    const light=lit.getContext('2d')!
    light.fillStyle='#000';light.fillRect(0,0,384,768)
    ctx.fillStyle='#48575d';ctx.fillRect(0,0,384,768)
    const cw=384/columns,ch=768/rows
    for(let row=0;row<rows;row++)for(let col=0;col<columns;col++) {
      const x=col*cw+2,y=row*ch+2,w=cw-4,h=ch*.72
      const v=Math.floor(48+this.random()*28+(1-row/rows)*20),on=this.random()<.09
      const grad=ctx.createLinearGradient(x,y,x+w,y+h)
      grad.addColorStop(0,on?'#bfa378':`rgb(${v+12},${v+30},${v+38})`)
      grad.addColorStop(1,on?'#786649':`rgb(${v-8},${v+6},${v+15})`)
      ctx.fillStyle=grad;ctx.fillRect(x,y,w,h)
      if(on){light.fillStyle='#be9560';light.fillRect(x,y,w,h)}
      ctx.fillStyle='rgba(181,210,215,.34)';ctx.fillRect(x,y,w,1)
    }
    const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace
    const emissive=new THREE.CanvasTexture(lit); emissive.colorSpace=THREE.SRGBColorSpace
    return new THREE.MeshStandardMaterial({map:tex,emissiveMap:emissive,emissive:0xffffff,emissiveIntensity:.45,roughness:.35,metalness:.32})
  }
  private makeCity() {
    const facades=[this.facade(8,8),this.facade(10,16),this.facade(12,26)]
    const concrete=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.8})
    const roof=new THREE.MeshStandardMaterial({color:0x46535b,roughness:.75,metalness:.2})
    const storefront=new THREE.MeshStandardMaterial({color:0x28454f,metalness:.5,roughness:.22})
    const paving=new THREE.MeshStandardMaterial({color:0x8b918a,roughness:1})
    for(const bx of [-305,-225,-135])for(const bz of [-95,-15,65]) {
      for(const ox of [-16,16])for(const oz of [-16,16]) {
        const x=bx+ox,z=bz+oz,sx=20+this.random()*5,sz=20+this.random()*5
        if(this.footprintOnRoad(x,z,sx/2+1,sz/2+1)||this.occupied(x,z,sx/2+1,sz/2+1))continue
        const h=12+this.random()**1.3*(bx===-135?48:83),y=terrainHeight(x,z)
        const col=new THREE.Color().setHSL(.52+this.random()*.09,.06+this.random()*.13,.58+this.random()*.32)
        this.box('buildingPaving',paving,x,y+.025,z,sx+2,.08,sz+2)
        this.box('cityPodium',facades[0],x,y+2,z,sx+1,4,sz+1,col)
        const setback=h>48?.78:1
        const tier=h<30?0:h<55?1:2
        this.box('facades'+tier,facades[tier],x,y+4+(h-4)/2,z,sx*setback,h-4,sz*setback,col)
        this.box('entryGlass',storefront,x,y+1.5,z+sz/2+.54,2.1,2.9,.10)
        this.box('entryCanopy',roof,x,y+3.15,z+sz/2+.76,3.5,.16,1.1)
        this.box('roof',roof,x,y+h+.35,z,sx*setback+.8,.7,sz*setback+.8)
        this.box('plantRoom',concrete,x,y+h+1.5,z,sx*.32,2.3,sz*.34,new THREE.Color(0x617078))
        for(let level=12;level<h-2;level+=12)
          this.box('floorBands',roof,x,y+level,z,sx*setback+.25,.19,sz*setback+.25,undefined,0,false)
        if(h>60)this.box('antenna',roof,x,y+h+5,z,.22,7,.22)
        this.obstacles.push({x,z,hx:sx/2+1,hz:sz/2+1})
      }
    }
  }
  private makePort() {
    const wall=new THREE.MeshStandardMaterial({color:0x77848a,roughness:.8})
    const roof=new THREE.MeshStandardMaterial({color:0x354b56,metalness:.35,roughness:.6})
    const container=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.25,roughness:.65})
    for(const [x,z] of [[-325,154],[-215,155],[-315,196],[-216,205]]) {
      if(this.footprintOnRoad(x,z,16,10)||this.occupied(x,z,16,10))continue
      const y=terrainHeight(x,z)
      this.box('warehouse',wall,x,y+5,z,30,10,18)
      this.box('warehouseRoof',roof,x,y+10,z,31,1,19)
      this.obstacles.push({x,z,hx:16,hz:10})
    }
    const colors=[0xad563c,0x476f7b,0x9a8b59,0x65846f]
    for(let i=0;i<9;i++) for(let j=0;j<4;j++) {
      const x=-350+i*12,z=140+j*10
      if(this.footprintOnRoad(x,z,4.5,2.5)||this.occupied(x,z,5,3))continue
      const y=terrainHeight(x,z),levels=1+Math.floor(this.random()*2)
      for(let k=0;k<levels;k++)this.box('containers',container,x,y+1.25+k*2.5,z,9,2.5,4,new THREE.Color(colors[Math.floor(this.random()*4)]))
      this.obstacles.push({x,z,hx:4.5,hz:2})
    }
  }

  private makeCoast() {
    const mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.85})
    const roof=new THREE.MeshStandardMaterial({color:0x79554a,roughness:.9})
    const glass=new THREE.MeshStandardMaterial({color:0x456779,metalness:.4,roughness:.25})
    for(let i=0;i<18;i++) {
      const x=-160+(i%9)*34,z=195+Math.floor(i/9)*80
      if((x/RX)**2+(z/RZ)**2>.78 || this.footprintOnRoad(x,z,8,7) || this.occupied(x,z,8,7)) continue
      const y=height(x,z), h=5+this.random()*5
      this.box('town',mat,x,y+h/2,z,13,h,11,new THREE.Color().setHSL(.08+this.random()*.07,.25,.52+this.random()*.2))
      this.box('townRoof',roof,x,y+h+.45,z,14,.9,12)
      this.box('townGlass',glass,x,y+h*.58,z+5.55,8,1.8,.1)
      this.obstacles.push({x,z,hx:7,hz:6})
    }
  }
  private footprintOnRoad(x:number,z:number,hx:number,hz:number) {
    for(let dx=-hx;dx<=hx+3;dx+=3)for(let dz=-hz;dz<=hz+3;dz+=3)
      if(this.network.field(x+Math.min(dx,hx),z+Math.min(dz,hz))<3)return true
    return false
  }
  private occupied(x:number,z:number,hx:number,hz:number) {
    return [...this.obstacles,...this.carBlocks].some(o=>Math.abs(x-o.x)<o.hx+hx+1&&Math.abs(z-o.z)<o.hz+hz+1)
  }
  canWalk(x:number,z:number,r=.32) {
    if(!inside(x,z))return false
    const nearby=this.walkCells.get(Math.floor(x/16)+','+Math.floor(z/16))??[]
    return !nearby.some(o=>{
      const dx=x-THREE.MathUtils.clamp(x,o.x-o.hx,o.x+o.hx)
      const dz=z-THREE.MathUtils.clamp(z,o.z-o.hz,o.z+o.hz)
      return dx*dx+dz*dz<r*r
    })
  }
  walkHeight(x:number,z:number) {
    if(x>=485&&x<=940&&Math.abs(z)>=10&&Math.abs(z)<=12.6)return surfaceHeight(x,z)+.2
    const interior=interiorHeight(x,z,this.landmarks)
    if(interior!==undefined)return interior
    const walk=sidewalkHeight(x,z,this.network)
    if(walk!==undefined)return walk
    return this.network.ground(x,z)
  }
  private nearRoad(x:number,z:number,r:number) {
    return this.network.field(x,z)<r
  }
  private makeNature() {
    const bark=new THREE.MeshStandardMaterial({color:0x65513d,roughness:1})
    const leaf=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95})
    const trunk=new THREE.CylinderGeometry(.65,1,1,6), crown=new THREE.IcosahedronGeometry(1,1)
    for(let i=0;i<1250;i++) {
      const x=(this.random()*2-1)*450,z=(this.random()*2-1)*360
      if((x/RX)**2+(z/RZ)**2>.88 || this.nearRoad(x,z,3)) continue
      if(this.occupied(x,z,3,3)) continue
      if(x < -100 && z<110 && z>-180 && this.random()<.8) continue
      const y=terrainHeight(x,z), h=3+this.random()*5
      this.batch('trunks',trunk,bark,new THREE.Vector3(x,y+h*.35,z),new THREE.Vector3(.24,h*.7,.24))
      const col=new THREE.Color().setHSL(.22+this.random()*.1,.28+this.random()*.16,.24+this.random()*.13)
      this.batch('crowns',crown,leaf,new THREE.Vector3(x,y+h*.82,z),new THREE.Vector3(h*.24,h*.30,h*.24),col)
      for(let j=0;j<6;j++) {
        const a=j*Math.PI/3+this.random()*.35,rr=h*(.15+this.random()*.07)
        const shade=col.clone().multiplyScalar(.85+this.random()*.26)
        this.batch('crowns',crown,leaf,new THREE.Vector3(x+Math.cos(a)*rr,y+h*(.72+this.random()*.16),z+Math.sin(a)*rr),
          new THREE.Vector3(h*.19,h*.22,h*.19),shade)
      }
    }
    // Coastal palms with radial fronds.
    for(let i=0;i<75;i++) {
      const a=this.random()*Math.PI*2,x=Math.cos(a)*(380+this.random()*32),z=Math.sin(a)*(295+this.random()*24)
      if(this.nearRoad(x,z,3)||this.occupied(x,z,2,2)) continue
      const y=height(x,z),h=5+this.random()*3
      this.batch('palmTrunk',trunk,bark,new THREE.Vector3(x,y+h/2,z),new THREE.Vector3(.24,h,.24))
      for(let j=0;j<7;j++) {
        const t=j/7*Math.PI*2
        this.batch('palmLeaf',crown,leaf,new THREE.Vector3(x+Math.sin(t)*1.1,y+h,z+Math.cos(t)*1.1),new THREE.Vector3(.42,.32,1.65),new THREE.Color(0x527e48),t)
      }
    }
  }
  update(t:number,washing=false) { this.ocean.uniforms.time.value=t;this.scenicUpdate(t);this.archUpdate(t,washing) }
}
