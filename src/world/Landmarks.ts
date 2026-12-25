import * as THREE from 'three'
import { inside, terrainHeight, type RoadNetwork } from './terrain'
import type { Obstacle } from './World'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export interface Landmark {
  name:string;description:string;x:number;z:number;hx:number;hz:number;floor:number;scenic?:boolean;front?:number;entry?:{x:number;z:number}
}
type Box=(key:string,mat:THREE.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,color?:THREE.Color,yaw?:number,shadow?:boolean)=>void
interface SiteContext {
  group:THREE.Group;network:RoadNetwork;obstacles:Obstacle[];carBlocks:Obstacle[];box:Box
}
const sites=[
  {name:'Atlas Motor Museum',description:'A collection of automotive design exhibits.',x:-305,z:-95,style:0},
  {name:'Civic Library',description:'Reading galleries and a quiet public atrium.',x:-225,z:-15,style:1},
  {name:'Exchange Gallery',description:'A downtown exhibition hall with contemporary installations.',x:-145,z:65,style:2},
  {name:'Harbor Maritime Hall',description:'Explore the harbor collection and model vessels.',x:-310,z:175,style:3},
  {name:'Coastal Discovery Center',description:'An ocean science pavilion beside the beach.',x:35,z:207,style:4},
  {name:'Ridge Observatory',description:'A mountain visitor center and astronomy exhibit.',x:155,z:-105,style:5},
  {name:'Island Conservatory',description:'A botanical exhibition pavilion.',x:270,z:105,style:6},
  {name:'Bluewater Aquarium',description:'Marine tanks and an underwater viewing gallery.',x:75,z:230,style:7},
  {name:'Harbor Market',description:'A covered market with produce stalls.',x:-340,z:175,style:8},
  {name:'Skyline Planetarium',description:'A domed theater and celestial exhibits.',x:110,z:-205,style:9},
  {name:'Seabreeze Cafe',description:'A coastal cafe with tables and a serving counter.',x:190,z:255,style:10},
  {name:'Island Arts Workshop',description:'A studio with sculpture stands and workbenches.',x:-115,z:145,style:11},
]
const colors=[0x886950,0x526b77,0x866759,0x386b79,0x4e7868,0x67687d,0x67805e,0x317486,0x986b45,0x4d577c,0x927354,0x745e78]
export function makeLandmarks(ctx:SiteContext):Landmark[] {
  const result:Landmark[]=[]
  const stone=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.83})
  const trim=new THREE.MeshStandardMaterial({color:0x39494d,metalness:.5,roughness:.45})
  const floorMat=new THREE.MeshStandardMaterial({color:0xa8a49a,roughness:.72})
  const glow=new THREE.MeshStandardMaterial({color:0xe8d8ad,emissive:0xffcf86,emissiveIntensity:.65})
  const glass=new THREE.MeshPhysicalMaterial({color:0x609c9d,metalness:.25,roughness:.18,clearcoat:1})
  const tankGlass=new THREE.MeshPhysicalMaterial({color:0x45a7b5,transparent:true,opacity:.36,depthWrite:false,roughness:.12,side:THREE.DoubleSide})
  for(const site of sites) {
    const hx=12,hz=10
    let chosen:{x:number;z:number;floor:number}|undefined
    for(let rad=0;rad<=72&&!chosen;rad+=4) {
      for(let a=0;a<(rad?Math.ceil(rad*1.6):1);a++) {
        const angle=a/Math.max(1,Math.ceil(rad*1.6))*Math.PI*2
        const x=site.x+Math.cos(angle)*rad,z=site.z+Math.sin(angle)*rad
        if(!inside(x,z)||!inside(x+hx+3,z+hz+3)||!inside(x-hx-3,z-hz-3))continue
        if([...ctx.obstacles,...ctx.carBlocks].some(o=>Math.abs(o.x-x)<o.hx+hx+3&&Math.abs(o.z-z)<o.hz+hz+4))continue
        let clear=true,lo=Infinity,hi=-Infinity
        for(let dx=-hx-2;dx<=hx+2;dx+=2)for(let dz=-hz-2;dz<=hz+4;dz+=2) {
          if(ctx.network.field(x+dx,z+dz)<3)clear=false
          const y=terrainHeight(x+dx,z+dz);lo=Math.min(lo,y);hi=Math.max(hi,y)
        }
        if(clear&&hi-lo<1.1)chosen={x,z,floor:hi+.10}
      }
    }
    if(!chosen)continue
    const {x,z,floor:y}=chosen, color=new THREE.Color(colors[site.style])
    const box=ctx.box
    const block=(dx:number,dz:number,sx:number,sz:number)=>ctx.obstacles.push({x:x+dx,z:z+dz,hx:sx/2,hz:sz/2})
    result.push({...chosen,hx,hz,name:site.name,description:site.description})
    ctx.carBlocks.push({x,z,hx,hz})
    // Foundation and open doorway, with four separate solid wall sections.
    box('landFloor',floorMat,x,y-.16,z,hx*2,.32,hz*2)
    box('landStone',stone,x-hx+.2,y+2.1,z,.4,4.2,hz*2,color)
    box('landStone',stone,x+hx-.2,y+2.1,z,.4,4.2,hz*2,color)
    box('landStone',stone,x,y+2.1,z-hz+.2,hx*2,4.2,.4,color)
    for(const s of [-1,1]) {
      const width=hx-1.8
      box('landStone',stone,x+s*(1.8+width/2),y+2.1,z+hz-.2,width,4.2,.4,color)
      block(s*(hx-.2),0,.4,hz*2)
      block(s*(1.8+width/2),hz-.2,width,.4)
      box('doorTrim',trim,x+s*1.84,y+1.6,z+hz,.16,3.2,.3)
    }
    block(0,-hz+.2,hx*2,.4)
    box('landStone',stone,x,y+3.72,z+hz-.2,3.6,1,.4,color)
    box('landRoof',trim,x,y+4.32,z,hx*2+.5,.28,hz*2+.5)
    box('landLight',glow,x,y+3.98,z,8,.06,1)
    // Colonnade and glazed bays face the pedestrian entrance.
    box('landRoof',trim,x,y+3.95,z+hz+.65,9,.18,1.7)
    for(const s of [-1,1]) {
      box('landStone',stone,x+s*4.1,y+1.94,z+hz+1.25,.28,3.88,.28,color)
      block(s*4.1,hz+1.25,.28,.28)
      for(let j=0;j<3;j++) {
        box('landGlass',glass,x+s*(6+j*2),y+2.15,z+hz+.025,1.65,2.25,.07)
        box('landRoof',trim,x+s*(6+j*2),y+1,z+hz+.08,1.8,.09,.12)
      }
    }
    // Different roof silhouettes identify each destination from a distance.
    if(site.style===5||site.style===9) {
      const dome=new THREE.Mesh(new THREE.SphereGeometry(4.6,32,16,0,Math.PI*2,0,Math.PI/2),glass)
      dome.position.set(x,y+4.5,z-1);dome.castShadow=true;ctx.group.add(dome)
      if(site.style===9)for(let j=0;j<12;j++) {
        const a=j*Math.PI/6
        box('landRoof',trim,x+Math.cos(a)*4.8,y+4.5,z-1+Math.sin(a)*4.8,.22,.45,.22)
      }
    } else if(site.style===4||site.style===6||site.style===7) {
      box('landStone',stone,x,y+4.8,z-1,13,.7,11,color)
      box('landGlass',glass,x,y+5.3,z-1,11,.4,9)
      if(site.style===6)for(let j=-3;j<=3;j++)box('landRoof',trim,x+j*1.6,y+5.6,z-1,.12,.18,9)
    } else if(site.style===0||site.style===3) {
      box('landStone',stone,x,y+5.2,z-2,14,1.5,12,color)
      box('landGlass',glass,x,y+6,z-2,12,.35,10)
    } else {
      box('landStone',stone,x,y+5,z-3,16,1.2,10,color)
      box('landRoof',trim,x,y+5.65,z-3,16.4,.2,10.4)
    }
    // Interior plinths, exhibits, benches and ceiling lights.
    for(const s of [-1,1])for(let j=0;j<3;j++) {
      const dx=s*7,dz=-5+j*4.7
      if(site.style===7) {
        box('landPlinth',trim,x+dx,y+.22,z+dz,2.8,.44,3)
        box('tankGlass',tankGlass,x+dx,y+1.55,z+dz,2.6,2.2,2.8)
        block(dx,dz,2.8,3)
        for(let k=-1;k<=1;k++) {
          const fish=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),glow)
          fish.scale.set(.26,.12,.10);fish.position.set(x+dx+k*.55,y+1.35+(k%2)*.35,z+dz+.5)
          ctx.group.add(fish)
        }
        continue
      }
      if(site.style===8||site.style===10||site.style===11) {
        box('landPlinth',floorMat,x+dx,y+.43,z+dz,2.6,.86,2.6)
        block(dx,dz,2.6,2.6)
        box('landStone',stone,x+dx,y+.95,z+dz,2.8,.18,2.8,new THREE.Color(colors[site.style]))
        if(site.style===8) {
          for(let k=-1;k<=1;k++)box('landStone',stone,x+dx+k*.7,y+1.18,z+dz, .5,.3,1.8,new THREE.Color([0x8aab51,0xd98842,0xb34a39][k+1]))
        } else if(site.style===10) {
          box('landRoof',trim,x+dx,y+1.18,z+dz,.15,.4,.15)
          box('landStone',stone,x+dx,y+1.4,z+dz,1.5,.12,1.5,new THREE.Color(0x9a7451))
        } else {
          const sculpture=new THREE.Mesh(new THREE.TorusKnotGeometry(.42,.12,48,8),glass)
          sculpture.position.set(x+dx,y+1.55,z+dz);ctx.group.add(sculpture)
        }
        continue
      }
      box('landPlinth',floorMat,x+dx,y+.36,z+dz,2.2,.72,2.4)
      block(dx,dz,2.2,2.4)
      if(site.style===1) {
        box('landBooks',stone,x+dx,y+1.55,z+dz,2,1.7,.65,new THREE.Color(0x695449))
        for(let k=0;k<5;k++)box('bookSpines',stone,x+dx-.8+k*.4,y+1.55,z+dz+.34,.26,1.25,.12,new THREE.Color(colors[k]))
      } else if(site.style===0) {
        box('landGlass',glass,x+dx,y+1.05,z+dz,1.55,.55,1.8)
      } else if(site.style===3) {
        // Ship models sit on stands in the maritime collection.
        const hull=new THREE.Mesh(new THREE.SphereGeometry(1,16,8),trim)
        hull.scale.set(.42,.26,1);hull.position.set(x+dx,y+1.04,z+dz);ctx.group.add(hull)
        box('landRoof',trim,x+dx,y+1.53,z+dz,.07,.85,.07)
        box('landStone',stone,x+dx,y+1.66,z+dz,.65,.46,.05,new THREE.Color(0xe0d3ad))
      } else if(site.style===6) {
        box('landStone',stone,x+dx,y+.91,z+dz,.8,.35,.8,new THREE.Color(0x86634c))
        const plant=new THREE.Mesh(new THREE.IcosahedronGeometry(.66,1),
          new THREE.MeshStandardMaterial({color:0x548451,roughness:1}))
        plant.scale.y=1.45;plant.position.set(x+dx,y+1.72,z+dz);ctx.group.add(plant)
      } else {
        const exhibit=new THREE.Mesh(new THREE.IcosahedronGeometry(.72,1),glass)
        exhibit.position.set(x+dx,y+1.35,z+dz);exhibit.castShadow=true;ctx.group.add(exhibit)
      }
    }
    if(site.style===0) {
      // A full sized exhibit on a raised central turntable.
      box('landPlinth',floorMat,x,y+.15,z-3,4.4,.3,5.5)
      block(0,-3,4.4,5.5)
      const shell=new THREE.Mesh(new RoundedBoxGeometry(1.85,.56,4.1,4,.22),glass)
      shell.position.set(x,y+.98,z-3);ctx.group.add(shell)
      const cabin=new THREE.Mesh(new RoundedBoxGeometry(1.4,.55,1.75,4,.19),trim)
      cabin.position.set(x,y+1.4,z-2.8);ctx.group.add(cabin)
      const wheelGeo=new THREE.CylinderGeometry(.34,.34,.22,20)
      for(const side of [-1,1])for(const axle of [-1.25,1.25]) {
        const wheel=new THREE.Mesh(wheelGeo,trim)
        wheel.rotation.z=Math.PI/2;wheel.position.set(x+side*.91,y+.64,z-3+axle);ctx.group.add(wheel)
      }
    }
    if(site.style===5) {
      box('landPlinth',floorMat,x,y+.32,z-3,2.8,.64,2.8);block(0,-3,2.8,2.8)
      box('landRoof',trim,x,y+1.45,z-3,.32,1.6,.32)
      const telescope=new THREE.Mesh(new THREE.CylinderGeometry(.28,.38,2.1,24),glass)
      telescope.rotation.x=.8;telescope.position.set(x,y+2.25,z-3);ctx.group.add(telescope)
    }
    if(site.style===9) {
      box('landPlinth',trim,x,y+.28,z-4,3.4,.56,3.4)
      block(0,-4,3.4,3.4)
      const projector=new THREE.Mesh(new THREE.IcosahedronGeometry(.72,1),glow)
      projector.position.set(x,y+1.3,z-4);ctx.group.add(projector)
      for(let row=0;row<3;row++)for(let col=-2;col<=2;col++) {
        box('theaterSeats',trim,x+col*1.15,y+.43,z+row*1.55, .86,.86,.85)
        block(col*1.15,row*1.55,.86,.85)
      }
    }
    for(let j=0;j<3;j++)box('landLight',glow,x,y+4.08,z-6+j*6,5,.06,.35)
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=128
    const c=canvas.getContext('2d')!
    c.fillStyle='#26383c';c.fillRect(0,0,1024,128)
    c.fillStyle='#bde9d2';c.font='600 49px system-ui';c.textAlign='center';c.textBaseline='middle'
    c.fillText(site.name.toUpperCase(),512,66,970)
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace
    const sign=new THREE.Mesh(new THREE.PlaneGeometry(8,1),new THREE.MeshStandardMaterial({map:tex,roughness:.7}))
    sign.position.set(x,y+3.72,z+hz+.025);ctx.group.add(sign)
    // A short sloped threshold joins the interior floor to the ground.
    const ramp=new THREE.PlaneGeometry(3.6,2,1,1)
    ramp.rotateX(-Math.PI/2)
    const pos=ramp.attributes.position
    for(let i=0;i<pos.count;i++) {
      const px=x+pos.getX(i),pz=z+hz+1+pos.getZ(i)
      pos.setXYZ(i,px,pos.getZ(i)>0?terrainHeight(px,pz)+.03:y+.01,pz)
    }
    ramp.computeVertexNormals()
    const entry=new THREE.Mesh(ramp,floorMat);entry.receiveShadow=true;ctx.group.add(entry)
  }
  return result
}
export function interiorHeight(x:number,z:number,sites:Landmark[]) {
  for(const s of sites) {
    if(s.scenic)continue
    if(Math.abs(x-s.x)<=s.hx && Math.abs(z-s.z)<=s.hz)return s.floor
    const d=(z-(s.z+(s.front??1)*s.hz))*(s.front??1)
    if(d>=0&&d<=2&&Math.abs(x-s.x)<1.8)
      return THREE.MathUtils.lerp(s.floor,terrainHeight(x,z)+.03,d/2)
  }
  return undefined
}
