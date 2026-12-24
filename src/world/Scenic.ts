import * as THREE from 'three'
import { inside, terrainHeight, type RoadNetwork, rng } from './terrain'
import type { Landmark } from './Landmarks'
import type { Obstacle } from './World'

export function makeScenic(group:THREE.Group,network:RoadNetwork,obstacles:Obstacle[],blocks:Obstacle[]) {
  const random=rng(744),sites:Landmark[]=[],animated:((t:number)=>void)[]=[]
  const rock=new THREE.MeshStandardMaterial({color:0x807c69,roughness:1,flatShading:true,vertexColors:true})
  const basalt=new THREE.MeshStandardMaterial({color:0x494c4b,roughness:1,flatShading:true})
  const pale=new THREE.MeshStandardMaterial({color:0xd9c8a3,roughness:.84})
  const red=new THREE.MeshStandardMaterial({color:0xa24b38,roughness:.8})
  const metal=new THREE.MeshStandardMaterial({color:0x53646b,metalness:.6,roughness:.42,side:THREE.DoubleSide})
  const white=new THREE.MeshStandardMaterial({color:0xd9e1de,metalness:.18,roughness:.48,side:THREE.DoubleSide})
  const glow=new THREE.MeshStandardMaterial({color:0xffdb88,emissive:0xffa94d,emissiveIntensity:1.5})
  function mesh(parent:THREE.Object3D,g:THREE.BufferGeometry,m:THREE.Material,x=0,y=0,z=0) {
    const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o
  }
  function cylinder(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,top:number,bottom:number,h:number) {
    return mesh(p,new THREE.CylinderGeometry(top,bottom,h,24),m,x,y,z)
  }
  function bar(p:THREE.Object3D,m:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,r:number) {
    const d=b.clone().sub(a),o=mesh(p,new THREE.CylinderGeometry(r,r,d.length(),8),m)
    o.position.copy(a).addScaledVector(d,.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize())
  }
  const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z)
  function boulder(p:THREE.Object3D,x:number,y:number,z:number,sx:number,sy:number,sz:number) {
    const g=new THREE.IcosahedronGeometry(1,2),pos=g.attributes.position,cols:number[]=[]
    for(let i=0;i<pos.count;i++){
      const a=pos.getX(i),b=pos.getY(i),c=pos.getZ(i)
      const k=1+.15*Math.sin(a*13+c*9)*Math.cos(b*11-a*5)
      pos.setXYZ(i,a*k,b*k,c*k)
      const shade=.75+.18*Math.sin(b*12+a*4)+.06*Math.cos(c*15)
      cols.push(shade,shade*.96,shade*.88)
    }
    g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals()
    const o=mesh(p,g,rock,x,y,z);o.scale.set(sx,sy,sz);return o
  }
  const plans=[
    {name:'Sentinel Lighthouse',description:'A coastal beacon with a rotating lantern.',x:-335,z:235,r:10,type:0},
    {name:'Gullstone Arch',description:'Walk beneath a weathered natural sandstone arch.',x:345,z:145,r:19,type:1},
    {name:'Silverfall Cascades',description:'A waterfall spilling down the ridge.',x:115,z:-85,r:17,type:2},
    {name:'Windward Turbines',description:'An elevated wind farm with turning rotors.',x:225,z:120,r:20,type:3},
    {name:'Ridge Radio Array',description:'A sweeping radio dish overlooking the island.',x:165,z:-155,r:13,type:4},
    {name:'Basalt Columns',description:'A cluster of towering volcanic rock columns.',x:335,z:-75,r:14,type:5},
  ]
  for(const plan of plans) {
    let spot:{x:number;z:number}|undefined
    for(let rad=0;rad<=80&&!spot;rad+=4)for(let j=0;j<Math.max(1,Math.ceil(rad*1.4));j++){
      const a=j/Math.max(1,Math.ceil(rad*1.4))*Math.PI*2,x=plan.x+Math.cos(a)*rad,z=plan.z+Math.sin(a)*rad,r=plan.r
      if(!inside(x,z)||!inside(x+r,z)||!inside(x-r,z)||!inside(x,z+r)||!inside(x,z-r))continue
      if([...obstacles,...blocks].some(o=>Math.abs(x-o.x)<o.hx+r+2&&Math.abs(z-o.z)<o.hz+r+2))continue
      let clear=true
      for(let dx=-r;dx<=r;dx+=3)for(let dz=-r;dz<=r;dz+=3)
        if(network.field(x+dx,z+dz)<3)clear=false
      if(clear){spot={x,z};break}
    }
    if(!spot)continue
    const {x,z}=spot,y=terrainHeight(x,z),site=new THREE.Group()
    site.position.set(x,y,z);group.add(site)
    sites.push({name:plan.name,description:plan.description,x,z,hx:plan.r,hz:plan.r,floor:y,scenic:true})
    blocks.push({x,z,hx:plan.r,hz:plan.r})
    const block=(dx:number,dz:number,hx:number,hz:number)=>obstacles.push({x:x+dx,z:z+dz,hx,hz})
    if(plan.type===0) {
      cylinder(site,pale,0,.15,0,5.5,5.7,.6)
      for(let k=0;k<6;k++){
        const t=k/6,rad=3.5-t*1.4
        cylinder(site,k%2?red:pale,0,1.8+k*2.8,0,rad-.23,rad,2.8)
      }
      cylinder(site,metal,0,18.1,0,3.15,2.3,.45)
      cylinder(site,glow,0,19.5,0,1.65,1.65,2.4)
      cylinder(site,red,0,21.0,0,.28,2.3,1.2)
      const beacon=new THREE.Group();beacon.position.y=19.5;site.add(beacon)
      const beam=mesh(beacon,new THREE.ConeGeometry(.75,5,16,1,true),glow,0,0,-3.3)
      beam.rotation.x=-Math.PI/2
      animated.push(t=>beacon.rotation.y=t*.45)
      block(0,0,4,4)
    } else if(plan.type===1) {
      // A continuous irregular rock arch, with a walkable opening.
      const curve=new THREE.CatmullRomCurve3([V(-12,0,0),V(-11,8,0),V(-5,15,0),V(3,16,0),V(10,10,0),V(12,0,0)])
      const g=new THREE.TubeGeometry(curve,48,3.2,12,false),p=g.attributes.position,cols:number[]=[]
      for(let i=0;i<p.count;i++){
        const a=p.getX(i),b=p.getY(i),c=p.getZ(i),n=.82+.13*Math.sin(a*1.7+b*.9+c*2)
        p.setXYZ(i,a+n*Math.sin(b*2),b+n*Math.cos(c*2),c+n*Math.sin(a*2))
        cols.push(.86,.73,.59)
      }
      g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals();mesh(site,g,rock)
      boulder(site,-12,1,0,5,5,5);boulder(site,12,1,0,5,5,5)
      block(-12,0,4,4);block(12,0,4,4)
    } else if(plan.type===2) {
      boulder(site,0,2,-3,12,12,7)
      for(const s of [-1,1])for(let j=0;j<3;j++)boulder(site,s*(8+j*2),0,2+j,4,5+j,4)
      const canvas=document.createElement('canvas');canvas.width=64;canvas.height=256
      const c=canvas.getContext('2d')!;c.fillStyle='#4195ac';c.fillRect(0,0,64,256)
      for(let i=0;i<120;i++){c.fillStyle='rgba(198,239,242,'+(.12+random()*.45)+')';c.fillRect(random()*64,random()*256,1+random()*3,8+random()*44)}
      const tex=new THREE.CanvasTexture(canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace
      const water=new THREE.MeshPhysicalMaterial({map:tex,roughness:.19,metalness:.1,side:THREE.DoubleSide})
      const fall=mesh(site,new THREE.PlaneGeometry(6,15,8,12),water,0,7.3,4.6)
      fall.rotation.x=-.12
      const pool=mesh(site,new THREE.CircleGeometry(8,32),water,0,.14,7);pool.rotation.x=-Math.PI/2
      animated.push(t=>tex.offset.y=-t*.45)
      block(0,-3,10,5)
    } else if(plan.type===3) {
      for(const [dx,dz] of [[-10,-7],[10,-7],[0,12]]) {
        const ground=terrainHeight(x+dx,z+dz)-y
        cylinder(site,metal,dx,ground+.15,dz,2.2,2.5,.5)
        cylinder(site,white,dx,ground+9,dz,.45,1.05,18)
        const rotor=new THREE.Group();rotor.position.set(dx,ground+18,dz+1);site.add(rotor)
        cylinder(rotor,white,0,0,0,.55,.55,.7).rotation.x=Math.PI/2
        for(let i=0;i<3;i++){
          const blade=new THREE.Group();blade.rotation.z=i*Math.PI*2/3;rotor.add(blade)
          const shape=new THREE.Shape();shape.moveTo(-.18,.4);shape.quadraticCurveTo(-.65,2,-.26,7)
          shape.lineTo(.06,7.8);shape.quadraticCurveTo(.5,2,.18,.4);shape.closePath()
          mesh(blade,new THREE.ExtrudeGeometry(shape,{depth:.08,bevelEnabled:false}),white)
        }
        animated.push(t=>rotor.rotation.z=t*.65+dx)
        block(dx,dz,1.8,1.8)
      }
    } else if(plan.type===4) {
      cylinder(site,pale,0,.25,0,6,6.5,.7);cylinder(site,metal,0,2,0,1.3,2,3.5)
      const dish=new THREE.Group();dish.position.y=4;dish.rotation.x=.55;site.add(dish)
      const points:THREE.Vector2[]=[]
      for(let i=0;i<=24;i++){const r=i/24*5;points.push(new THREE.Vector2(r,r*r*.075))}
      mesh(dish,new THREE.LatheGeometry(points,40),white)
      for(let i=0;i<3;i++){const a=i*Math.PI*2/3;bar(dish,metal,V(Math.sin(a)*4.5,1.5,Math.cos(a)*4.5),V(0,5,0),.075)}
      cylinder(dish,metal,0,5,0,.3,.3,.8)
      animated.push(t=>{dish.rotation.y=Math.sin(t*.08)*.6})
      block(0,0,2.2,2.2)
    } else {
      for(let i=0;i<22;i++){
        const a=i*2.39996,r=2+Math.sqrt(i)*2,dx=Math.cos(a)*r*.7,dz=Math.sin(a)*r*.7,h=4+random()*11
        const col=mesh(site,new THREE.CylinderGeometry(1.2,1.55,h,6),basalt,dx,h/2-1,dz)
        col.rotation.y=a;block(dx,dz,1.15,1.15)
      }
    }
  }
  return {sites,update:(t:number)=>animated.forEach(fn=>fn(t))}
}
