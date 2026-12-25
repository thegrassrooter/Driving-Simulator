import * as THREE from 'three'
import { ISLAND2, height, surfaceHeight, terrainHeight, rng, RoadNetwork, type Road } from './terrain'
import type { Obstacle } from './World'
import type { Landmark } from './Landmarks'

type Box=(key:string,mat:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,color?:THREE.Color,yaw?:number,shadow?:boolean)=>void
export type Plot=Obstacle&{front?:number}
const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z)
export function buildIslandWorks(group:THREE.Group,box:Box,network:RoadNetwork,obstacles:Obstacle[],blocks:Obstacle[],plots:Plot[],sites:Landmark[]) {
  const random=rng(831),cx=ISLAND2.x
  const orange=new THREE.MeshStandardMaterial({color:0xb64b24,metalness:.48,roughness:.47})
  const dark=new THREE.MeshStandardMaterial({color:0x35434b,metalness:.65,roughness:.46})
  const concrete=new THREE.MeshStandardMaterial({color:0x89928d,roughness:.92})
  const wall=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.76})
  const glass=new THREE.MeshPhysicalMaterial({color:0x32596b,metalness:.35,roughness:.2,clearcoat:1})
  const light=new THREE.MeshStandardMaterial({color:0xffe2a3,emissive:0xffc477,emissiveIntensity:1.5})
  const paint=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.55})
  const terrain=new THREE.PlaneGeometry(820,700,164,140);terrain.rotateX(-Math.PI/2);terrain.translate(cx,0,0)
  const pos=terrain.attributes.position,colors:number[]=[]
  const grass=new THREE.Color(0x738653),sand=new THREE.Color(0xc5aa75)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),r=Math.hypot((x-cx)/360,z/300)
    pos.setY(i,height(x,z))
    const c=grass.clone().lerp(sand,THREE.MathUtils.smoothstep(r,.81,1)).multiplyScalar(.9+random()*.15)
    colors.push(c.r,c.g,c.b)
  }
  terrain.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));terrain.computeVertexNormals()
  const land=new THREE.Mesh(terrain,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}))
  land.receiveShadow=true;group.add(land)

  // Suspension bridge: towers, cable bundles, hangers, stiffening trusses and walkways.
  const rods:THREE.Matrix4[]=[],dummy=new THREE.Object3D()
  function rod(a:THREE.Vector3,b:THREE.Vector3,r:number) {
    const d=b.clone().sub(a)
    dummy.position.copy(a).addScaledVector(d,.5)
    dummy.quaternion.setFromUnitVectors(V(0,1,0),d.clone().normalize())
    dummy.scale.set(r,d.length(),r);dummy.updateMatrix();rods.push(dummy.matrix.clone())
  }
  const towers=[590,780],deck=(x:number)=>surfaceHeight(x,0)
  for(const x of towers){
    const y=deck(x),top=y+66
    for(const z of [-13,13]){
      box('bridgeFoot',concrete,x,-1,z,11,10,9)
      box('bridgeTower',orange,x,(top+2)/2,z,4.5,top-2,4.2)
      box('bridgeCap',orange,x,top+.8,z,5.3,1.6,5)
      for(let k=0;k<4;k++)box('towerRib',orange,x-2.35,10+k*17,z,.35,12,4.7)
      box('bridgeBeacon',light,x,top+2,z,1,1.2,1,undefined,0,false)
    }
    for(const h of [10,28,46,63]){
      box('towerCross',orange,x,y+h,0,4.2,2.4,28)
      if(h<60){
        rod(V(x,y+h+1,-11),V(x,y+h+16,11),.68)
        rod(V(x,y+h+1,11),V(x,y+h+16,-11),.68)
      }
    }
  }
  function cableY(x:number) {
    const y1=deck(590)+66,y2=deck(780)+66
    if(x<590){const t=(x-485)/105;return THREE.MathUtils.lerp(deck(485)+2,y1,t*t)}
    if(x>780){const t=Math.max(0,(875-x)/95);return THREE.MathUtils.lerp(deck(875)+2,y2,t*t)}
    const t=(x-590)/190
    return THREE.MathUtils.lerp(y1,y2,t)-38*4*t*(1-t)
  }
  for(let x=485;x<940;x+=5) {
    const b=Math.min(940,x+5),y=deck(x),yb=deck(b),mid=(x+b)/2
    box('bridgeUnderdeck',dark,mid,(y+yb)/2-1.15,0,b-x+.08,1.8,27)
    for(const z of [-12.7,12.7]){
      rod(V(x,y-.3,z),V(b,yb-.3,z),.19)
      rod(V(x,y-2.1,z),V(b,yb-2.1,z),.22)
      rod(V(x,y-2,z),V(b,yb-.3,z),.13)
      // The outer pedestrian rail starts beyond the ramp merge.
      if(x>=505&&x<900){
        rod(V(x,y+.2,z),V(x,y+1.3,z),.075)
        rod(V(x,y+1.3,z),V(b,yb+1.3,z),.09)
      }
      if(x<875){
        rod(V(x,cableY(x),z),V(b,cableY(b),z),.38)
        if((x-485)%10===0)rod(V(x,y+.5,z),V(x,cableY(x),z),.12)
      }
    }
    if((x-485)%20===0)for(const z of [-11.7,11.7]){
      rod(V(x,y,z),V(x,y+5.5,z),.11)
      box('bridgeLamp',light,x,y+5.5,z,.85,.22,.85,undefined,0,false)
    }
  }
  // Curved viaduct ramps merge tangentially into the highway.
  for(const road of network.roads.slice(24,26))for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
    const yaw=Math.atan2(dx,dz),x=(a.x+b.x)/2,z=(a.z+b.z)/2
    box('rampDeck',dark,x,(a.y+b.y)/2-1,z,road.width+1.2,1.5,len+.3,undefined,yaw)
    if(i%12===0&&x>415)box('rampPier',concrete,x,(a.y-5)/2,z,2,a.y+5,2)
  }
  // Southwater Bridge: an independent arched viaduct with piers below the deck.
  const south=network.roads[42]
  for(let i=1;i<south.points.length;i++){
    const a=south.points[i-1],b=south.points[i],dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz)||1
    const x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2,yaw=Math.atan2(dx,dz)
    if(x<385||x>945)continue
    box('southDeck',dark,x,y-1,z,17.2,1.5,len+.25,undefined,yaw)
    const nx=-dz/len,nz=dx/len
    for(const side of [-1,1]){
      // Decorative arch ribs stay entirely below the road surface.
      const arch=(px:number)=>-2.2-8*Math.sin(Math.PI*((px-385)%80)/80)
      rod(V(a.x+nx*7.8*side,a.y+arch(a.x),a.z+nz*7.8*side),
        V(b.x+nx*7.8*side,b.y+arch(b.x),b.z+nz*7.8*side),.26)
    }
    if(i%35===0)box('southPier',concrete,x,(y-7)/2,z,4,y+7,9,undefined,yaw)
  }
  // The walkway follows the deck grade on both sides.
  const walkVerts:number[]=[]
  for(let x=505;x<900;x+=2)for(const side of [-1,1]){
    const b=Math.min(940,x+2)
    const pts=[[x,side*10.05],[b,side*10.05],[b,side*12.5],[x,side*12.5]]
    for(const i of [0,1,2,0,2,3]){const [px,pz]=pts[i];walkVerts.push(px,surfaceHeight(px,pz)+.2,pz)}
  }
  const wg=new THREE.BufferGeometry();wg.setAttribute('position',new THREE.Float32BufferAttribute(walkVerts,3));wg.computeVertexNormals()
  const walkway=new THREE.Mesh(wg,new THREE.MeshStandardMaterial({color:0x98988b,roughness:1,side:THREE.DoubleSide}))
  walkway.receiveShadow=true;group.add(walkway)
  const rodMesh=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,8),orange,rods.length)
  rods.forEach((m,i)=>rodMesh.setMatrixAt(i,m));rodMesh.castShadow=true;group.add(rodMesh)

  function building(name:string,description:string,x:number,z:number,hx:number,hz:number,h:number,col:number,front=1,garage=false) {
    if(network.field(x,z)<Math.max(hx,hz)+5)return
    if([...obstacles,...blocks].some(o=>Math.abs(x-o.x)<hx+o.hx+3&&Math.abs(z-o.z)<hz+o.hz+3))return
    const y=terrainHeight(x,z)+.12,c=new THREE.Color(col),door=garage?3.2:1.55,doorH=garage?4:3
    box('apexFoundation',concrete,x,y-.12,z,hx*2+1,.24,hz*2+1)
    const wallBlock=(px:number,pz:number,ax:number,az:number)=>{
      const o={x:px,z:pz,hx:ax,hz:az};obstacles.push(o);blocks.push(o)
    }
    for(const side of [-1,1]){
      box('apexWalls',wall,x+side*(hx-.18),y+h/2,z,.36,h,hz*2,c)
      wallBlock(x+side*(hx-.18),z,.18,hz)
      const span=hx-door,px=x+side*(door+span/2)
      box('apexWalls',wall,px,y+h/2,z+front*(hz-.18),span,h,.36,c)
      wallBlock(px,z+front*(hz-.18),span/2,.18)
      box('apexWindows',glass,px,y+2.4,z+front*(hz+.04),Math.min(span-1,3),1.4,.09)
    }
    box('apexWalls',wall,x,y+h/2,z-front*(hz-.18),hx*2,h,.36,c)
    wallBlock(x,z-front*(hz-.18),hx,.18)
    box('apexWalls',wall,x,y+doorH+(h-doorH)/2,z+front*(hz-.18),door*2,h-doorH,.36,c)
    box('apexRoof',dark,x,y+h+.2,z,hx*2+.8,.45,hz*2+.8)
    box('apexAwning',dark,x,y+h+.05,z+front*(hz+.55),door*2+1,.18,1.5)
    box('apexCeilingLight',light,x,y+h-.12,z,door*2,.06,1.2,undefined,0,false)
    if(!garage)for(let i=-1;i<=1;i++)
      box('interiorDisplay',glass,x+i*2,y+.52,z-front*(hz-1.2),1.4,1,1)
    plots.push({x,z,hx,hz,front})
    sites.push({name,description,x,z,hx,hz,floor:y,front})
  }
  // Pit garages and paddock facilities face the pit lane.
  for(let i=0;i<6;i++){
    const x=cx-83+i*29,z=128,y=terrainHeight(x,z),c=new THREE.Color(i%2?0x697b84:0x869394)
    building('Pit Garage '+(i+1),'A team garage beside the circuit pit lane.',x,z,12,9,5.5,i%2?0x697b84:0x869394,-1,true)
    box('garageShutter',dark,x,y+4.75,z-9.12,7,.9,.14)
    for(let k=0;k<3;k++)box('shutterSlat',wall,x,y+4.4+k*.28,z-9.22,6.8,.08,.08,c)
  }
  building('Race Control','Circuit timing and race operations.',cx+153,115,15,11,9,0x536d7b)
  building('Paddock Workshop','A workshop in the racing paddock.',cx-205,104,15,11,7,0x8a7763)
  building('Apex Driving School','A driving school beside the paddock.',cx+205,70,10,8,5,0x627779)
  building('Timing Pavilion','A viewing pavilion for the circuit.',cx-50,168,12,8,6,0x8f755d)
  building('Island Service Garage','A service stop on the island ring.',cx+265,40,12,9,5,0x78847a)
  building('Service Depot','A service bay on the east coast.',cx+259,-78,10,9,5.5,0x718d91,1,true)
  building('Harbor Clubhouse','A waterfront gathering place.',cx+220,155,14,10,6,0x86715d)
  building('West Coast Lodge','A lodge overlooking the bridge.',cx-257,-80,13,10,6,0x88715d)
  for(const [dx,dz] of [[-240,90],[-210,155],[-125,175],[-55,186],[20,182],[95,181],[165,165],
    [250,95],[260,-65],[190,-175],[105,-221],[5,-225],[-85,-218],[-200,-155]]){
    const n=sites.filter(s=>s.name.startsWith('Coast Cottage')).length+1
    building('Coast Cottage '+n,'A small home on Apex Island.',cx+dx,dz,5,4,3.8,random()>.5?0xb29c7e:0x8e9d91)
  }
  // Grandstand terraces, safety fencing, start lights and trackside equipment.
  for(let i=0;i<7;i++){
    const z=145+i*1.8,y=terrainHeight(cx+30,z)
    box('standSteps',concrete,cx+30,y+.4+i*.48,z,45,.8+i*.96,1.9)
    box('standSeats',paint,cx+30,y+.88+i*.96,z,42,.12,.65,new THREE.Color(i%2?0x306d93:0xa6b6b8))
  }
  const sy=terrainHeight(cx+30,151)
  obstacles.push({x:cx+30,z:151,hx:23,hz:7});blocks.push({x:cx+30,z:151,hx:23,hz:7})
  for(const z of [62,88])box('gantryPost',dark,cx-10,terrainHeight(cx-10,z)+4,z,.48,8,.48)
  box('gantryBeam',orange,cx-10,terrainHeight(cx-10,75)+8,75,.65,.65,27)
  for(let i=0;i<5;i++)box('startLight',light,cx-10,terrainHeight(cx-10,75)+7,71+i*1.2,.45,.6,.65)
  // Checkered start line across the circuit and pit boxes along the lane.
  for(let i=-6;i<=6;i++)for(let j=0;j<2;j++){
    const x=cx-10+j*.9,z=75+i*.9
    box('startPaint',paint,x,terrainHeight(x,z)+.18,z,.88,.025,.88,new THREE.Color((i+j)%2?0xe9e9da:0x303a3d),0,false)
  }
  for(let i=0;i<8;i++){
    const x=cx-75+i*18,z=104,y=terrainHeight(x,z)
    box('pitBox',paint,x,y+.17,z,6,.035,.13,new THREE.Color(0xe7d89c),0,false)
    for(const dx of [-2.9,2.9])box('pitBox',paint,x+dx,y+.17,z-1,.13,.035,2,new THREE.Color(0xe7d89c),0,false)
  }
  // Parking practice bays beside the access road.
  const lotX=cx+242,lotZ=53,lotY=terrainHeight(lotX,lotZ)
  box('practiceApron',concrete,lotX,lotY+.035,lotZ,34,.10,30)
  for(let i=0;i<5;i++){
    const z=lotZ-12+i*6,x=lotX-11
    box('bayPaint',paint,x,terrainHeight(x,z)+.17,z,7,.03,.18,new THREE.Color(0xf0dc9f),0,false)
    box('bayPaint',paint,x-3.4,terrainHeight(x-3.4,z)+.17,z+3,.18,.03,6,new THREE.Color(0xf0dc9f),0,false)
  }
  sites.push({name:'Parking Practice Lot',description:'Practice lining up in the marked bays and time a parking run.',
    x:lotX-11,z:lotZ+3,hx:5,hz:5,floor:lotY,scenic:true})
  // Cone slalom on the acceleration strip, with open runoff on both sides.
  const coneGeo=new THREE.CylinderGeometry(.055,.23,.68,12)
  const cones=new THREE.InstancedMesh(coneGeo,orange,12)
  for(let i=0;i<12;i++){
    const x=2090-105+i*18,z=720+(i%2?4:-4)
    dummy.position.set(x,terrainHeight(x,z)+.35,z);dummy.quaternion.identity();dummy.scale.set(1,1,1);dummy.updateMatrix()
    cones.setMatrixAt(i,dummy.matrix)
  }
  cones.castShadow=true;group.add(cones)
  return {standHeight:sy}
}

// Add short, clear driveways to every occupied building plot.
export function connectPlots(roads:Road[],plots:Plot[],obstacles:Obstacle[],blocks:Obstacle[]) {
  const base=roads.slice(),all=[...obstacles,...blocks],network=new RoadNetwork(base)
  const cells=new Map<string,Obstacle[]>()
  for(const o of all)for(let x=Math.floor((o.x-o.hx-3)/16);x<=Math.floor((o.x+o.hx+3)/16);x++)
    for(let z=Math.floor((o.z-o.hz-3)/16);z<=Math.floor((o.z+o.hz+3)/16);z++){
      const k=x+','+z,list=cells.get(k)??[];list.push(o);cells.set(k,list)
    }
  const clear=(a:{x:number;z:number},b:{x:number;z:number})=>{
    const steps=Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/1.5)
    for(let i=0;i<=steps;i++){
      const t=steps?i/steps:0,x=a.x+(b.x-a.x)*t,z=a.z+(b.z-a.z)*t
      if(network.hits(x,z).some(h=>h.road===14&&h.distance<h.half+2.5))return false
      if((cells.get(Math.floor(x/16)+','+Math.floor(z/16))??[]).some(o=>
        Math.abs(x-o.x)<o.hx+2.3&&Math.abs(z-o.z)<o.hz+2.3))return false
    }
    return true
  }
  function detour(end:{x:number;z:number}) {
    // Search outward from the entrance when a direct driveway is blocked.
    type Cell={x:number;z:number;parent:number}
    const queue:Cell[]=[{x:0,z:0,parent:-1}],seen=new Set<string>(['0,0']),step=2.5
    const point=(x:number,z:number)=>({x:end.x+x*step,z:end.z+z*step})
    for(let i=0;i<queue.length&&i<22000;i++){
      const c=queue[i],p=point(c.x,c.z)
      if(network.hits(p.x,p.z).some(h=>h.road!==14&&h.distance<h.half-1)) {
        const path:{x:number;z:number}[]=[p];let k=i
        while(queue[k].parent>=0){k=queue[k].parent;path.push(point(queue[k].x,queue[k].z))}
        const smooth=[path[0]];let at=0
        while(at<path.length-1){let next=path.length-1
          while(next>at+1&&!clear(path[at],path[next]))next--
          smooth.push(path[next]);at=next
        }
        return smooth
      }
      for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
        if(!dx&&!dz)continue
        const x=c.x+dx,z=c.z+dz,key=x+','+z
        if(Math.abs(x)>65||Math.abs(z)>65||seen.has(key))continue
        if(!clear(p,point(x,z)))continue
        seen.add(key);queue.push({x,z,parent:i})
      }
    }
    return undefined
  }
  for(const plot of plots){
    const {x,z,hx,hz}=plot
    const ends=plot.front?[{x,z:z+plot.front*(hz+3.3)}]:
      [{x:x+hx+3.3,z},{x:x-hx-3.3,z},{x,z:z+hz+3.3},{x,z:z-hz-3.3}]
    const candidates:{a:THREE.Vector3;b:{x:number;z:number};cost:number}[]=[]
    for(const [ri,road] of base.entries())for(let i=0;i<road.points.length;i+=4){
      if(ri===14)continue
      const a=road.points[i]
      for(const b of ends){const d=Math.hypot(a.x-b.x,a.z-b.z)
        if(d<130)candidates.push({a,b,cost:d})}
    }
    candidates.sort((a,b)=>a.cost-b.cost)
    let path:{x:number;z:number}[]|undefined
    for(const c of candidates.slice(0,120)){
      if(clear(c.a,c.b)){path=[c.a,c.b];break}
      for(const mid of [{x:c.a.x,z:c.b.z},{x:c.b.x,z:c.a.z}])
        if(clear(c.a,mid)&&clear(mid,c.b)){path=[c.a,mid,c.b];break}
      if(path)break
    }
    if(!path)for(const end of ends){path=detour(end);if(path)break}
    if(!path)continue
    const points:THREE.Vector3[]=[]
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],n=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/2))
      for(let j=i===1?0:1;j<=n;j++){
        const t=j/n,px=a.x+(b.x-a.x)*t,pz=a.z+(b.z-a.z)*t
        points.push(V(px,surfaceHeight(px,pz)+.13,pz))
      }
    }
    if(points.length>1)roads.push({points,width:4.6,closed:false})
  }
}
