import * as THREE from 'three'

export interface CarSpec {
  name: string; type: string; color: number; maxSpeed: number; acceleration: number; grip: number; brake: number
  length: number; width: number; height: number; clearance: number; mass: number; aero: number
}
export const CARS: CarSpec[] = [
  {name:'Sports Coupe',type:'Performance',color:0x27b9b0,maxSpeed:285,acceleration:8.2,grip:1.12,brake:12,length:4.5,width:1.88,height:1.34,clearance:.19,mass:1450,aero:.12},
  {name:'Muscle Car',type:'Torque / Drift',color:0xc96c39,maxSpeed:260,acceleration:9,grip:.91,brake:10,length:4.9,width:1.95,height:1.4,clearance:.21,mass:1800,aero:.07},
  {name:'Executive Sedan',type:'Grand Touring',color:0x8598af,maxSpeed:245,acceleration:6.3,grip:1.02,brake:10.5,length:4.9,width:1.84,height:1.48,clearance:.2,mass:1700,aero:.08},
  {name:'Off-Road SUV',type:'All Terrain',color:0x87995c,maxSpeed:205,acceleration:5.5,grip:.93,brake:9,length:4.65,width:2,height:1.85,clearance:.35,mass:2050,aero:.05},
  {name:'Hypercar',type:'Aero / Extreme',color:0xe0b84f,maxSpeed:390,acceleration:12,grip:1.32,brake:15,length:4.65,width:2.02,height:1.14,clearance:.14,mass:1300,aero:.28}
]

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x=0,y=0,z=0) {
  const m=new THREE.Mesh(geo,mat); m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; parent.add(m); return m
}
function box(parent: THREE.Object3D, mat: THREE.Material, x:number,y:number,z:number,a:number,b:number,c:number) {
  return mesh(new THREE.BoxGeometry(a,b,c),mat,parent,x,y,z)
}
function rod(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3,b: THREE.Vector3,r:number) {
  const d=b.clone().sub(a), m=mesh(new THREE.CylinderGeometry(r,r,d.length(),8),mat,parent)
  m.position.copy(a).addScaledVector(d,.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize()); return m
}
// Smooth cross sections along the length give the body a continuous stamped surface.
function loft(sections: {z:number; w:number; bottom:number; top:number}[]) {
  const v:number[]=[], index:number[]=[], n=24
  for(const s of sections) for(let j=0;j<n;j++) {
    const t=j/n*Math.PI*2, co=Math.cos(t), si=Math.sin(t)
    v.push(Math.sign(co)*Math.pow(Math.abs(co),.48)*s.w,
      (s.top+s.bottom)/2+Math.sign(si)*Math.pow(Math.abs(si),.55)*(s.top-s.bottom)/2,s.z)
  }
  for(let i=0;i<sections.length-1;i++) for(let j=0;j<n;j++) {
    const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n
    index.push(a,b,c,b,d,c)
  }
  for(let j=1;j<n-1;j++) { index.push(0,j+1,j); const k=(sections.length-1)*n; index.push(k,k+j,k+j+1) }
  const g=new THREE.BufferGeometry(); g.setIndex(index); g.setAttribute('position',new THREE.Float32BufferAttribute(v,3)); g.computeVertexNormals(); return g
}

export class Vehicle {
  readonly root=new THREE.Group()
  readonly body=new THREE.Group()
  readonly wheels: { steer: THREE.Group; spin: THREE.Group }[]=[]
  readonly brakeMat=new THREE.MeshStandardMaterial({color:0x9c1520,emissive:0xff1525,emissiveIntensity:.35})
  readonly lightMat=new THREE.MeshStandardMaterial({color:0xd9f9ff,emissive:0xbbeeff,emissiveIntensity:1})
  readonly beams=new THREE.Group()
  readonly cockpit=new THREE.Group()
  readonly wheelCockpit=new THREE.Group()
  readonly gaugeNeedle=new THREE.Group()
  readonly spec: CarSpec
  constructor(spec: CarSpec) {
    this.spec=spec
    const paint=new THREE.MeshPhysicalMaterial({color:spec.color,metalness:.62,roughness:.23,clearcoat:1,clearcoatRoughness:.12,side:THREE.DoubleSide})
    const dark=new THREE.MeshStandardMaterial({color:0x182026,metalness:.35,roughness:.6,side:THREE.DoubleSide})
    const glass=new THREE.MeshPhysicalMaterial({color:0x294554,metalness:.45,roughness:.13,clearcoat:1,side:THREE.DoubleSide})
    const alloy=new THREE.MeshStandardMaterial({color:0xb2bdc1,metalness:.85,roughness:.25})
    const rubber=new THREE.MeshStandardMaterial({color:0x171a1d,roughness:.94})
    this.root.add(this.body)
    const l=spec.length/2,w=spec.width/2, base=spec.clearance, h=spec.height
    const belt=base+(h-base)*.47
    const shape=[[-1,.72,.78],[-.93,.89,.88],[-.72,1,1],[-.35,1,1.04],[.18,1,1.04],[.63,1,1],[.91,.92,.91],[1,.79,.8]]
    mesh(loft(shape.map(([z,ww,hh])=>({z:z*l,w:ww*w,bottom:base,top:base+(belt-base)*hh}))),paint,this.body)
    box(this.body,dark,0,base+.04,0,spec.width*.8,.12,spec.length*.88)
    const roofFront=spec.name==='Off-Road SUV'?-.35:-.20, roofRear=spec.name==='Executive Sedan'?.43:.38
    const cab=[{z:-.48*l,w:.84*w,bottom:belt*.98,top:belt*1.04},
      {z:roofFront*l,w:.72*w,bottom:belt,top:h*.96},
      {z:roofRear*l,w:.7*w,bottom:belt,top:h},
      {z:.72*l,w:.83*w,bottom:belt,top:belt*1.04}]
    mesh(loft(cab),glass,this.body)
    mesh(loft([{z:roofFront*l-.03,w:.69*w,bottom:h*.94,top:h*.98},{z:roofRear*l,w:.69*w,bottom:h*.96,top:h*1.015}]),paint,this.body)
    for(const side of [-1,1]) {
      const v=(x:number,y:number,z:number)=>new THREE.Vector3(x*side,y,z)
      rod(this.body,paint,v(.83*w,belt,-.48*l),v(.69*w,h*.96,roofFront*l),.045)
      rod(this.body,paint,v(.7*w,h*.98,roofRear*l),v(.83*w,belt,.72*l),.075)
      rod(this.body,dark,v(.78*w,belt,.12*l),v(.7*w,h*.99,.12*l),.042)
      box(this.body,alloy,side*w*.99,belt*.93,.26*l,.025,.045,.27)
      box(this.body,dark,side*w*1.02,belt*1.03,-.35*l,.24,.07,.1)
      const mirror=mesh(new THREE.SphereGeometry(1,16,8),paint,this.body,side*w*1.16,belt*1.08,-.35*l)
      mirror.scale.set(.16,.085,.23)
      box(this.body,this.lightMat,side*w*.57,belt*.88,-l*.971,w*.48,.09,.08)
      box(this.body,this.brakeMat,side*w*.58,belt*.88,l*.976,w*.5,.1,.075)
    }
    box(this.body,dark,0,belt*.74,-l*.997,w*.83,.15,.04)
    box(this.body,alloy,0,belt*.61,-l*1.004,w*1.1,.025,.04)
    if(spec.name==='Hypercar'||spec.name==='Muscle Car') {
      box(this.body,dark,0,belt*1.12,l*.82,spec.width*.96,.055,.3)
      for(const s of [-1,1]) box(this.body,dark,s*w*.57,belt*.98,l*.82,.05,.22,.12)
    }
    if(spec.name==='Muscle Car') {
      box(this.body,dark,0,belt*1.045,-l*.67,.35,.13,.52)
      for(const s of [-1,1]) box(this.body,alloy,s*.18,belt*1.045,-l*.75,.075,.015,.7)
    } else if(spec.name==='Off-Road SUV') {
      for(const s of [-1,1]) {
        box(this.body,dark,s*w*.55,h*1.03,.08*l,.055,.07,l*.82)
        for(const z of [-.25*l,.4*l]) box(this.body,dark,s*w*.55,h*.99,z,.08,.1,.12)
      }
      const spare=mesh(new THREE.CylinderGeometry(.36,.36,.2,24),rubber,this.body,0,belt*.94,l*1.04)
      spare.rotation.x=Math.PI/2
      const cover=mesh(new THREE.CylinderGeometry(.23,.23,.21,20),alloy,this.body,0,belt*.94,l*1.04)
      cover.rotation.x=Math.PI/2
    } else if(spec.name==='Hypercar') {
      box(this.body,dark,0,base+.025,-l*.98,spec.width*1.02,.045,.3)
      for(const s of [-1,1]) {
        box(this.body,dark,s*w*.91,belt*.79,l*.32,.055,.19,.65)
        box(this.body,dark,s*w*.43,belt*1.04,-l*.68,.18,.025,.37)
      }
    } else if(spec.name==='Executive Sedan') {
      box(this.body,alloy,0,belt*.82,-l*1.01,w*.83,.055,.05)
      for(const s of [-1,1]) box(this.body,alloy,s*w*.98,belt*1.015,0,.025,.025,l*1.25)
    } else {
      for(const s of [-1,1]) box(this.body,dark,s*w*.48,belt*1.045,-l*.69,.12,.02,.34)
    }
    const radius=spec.name==='Off-Road SUV'?.43:.34
    for(const z of [-l*.62,l*.62]) for(const side of [-1,1]) {
      const steer=new THREE.Group(), spin=new THREE.Group()
      steer.position.set(side*(w-.055),radius,z); this.root.add(steer); steer.add(spin)
      const tire=mesh(new THREE.CylinderGeometry(radius,radius,.23,28),rubber,spin)
      tire.rotation.z=Math.PI/2
      const rim=mesh(new THREE.CylinderGeometry(radius*.68,radius*.68,.242,24),alloy,spin)
      rim.rotation.z=Math.PI/2
      const hub=mesh(new THREE.CylinderGeometry(radius*.19,radius*.19,.25,12),dark,spin); hub.rotation.z=Math.PI/2
      for(let j=0;j<5;j++) {
        const a=j*Math.PI*2/5
        const spoke=box(spin,dark,side*.125,Math.cos(a)*radius*.4,Math.sin(a)*radius*.4,.015,radius*.36,.055)
        spoke.rotation.x=a
      }
      const arch=mesh(new THREE.TorusGeometry(radius*1.07,.045,6,24,Math.PI),dark,this.body,side*w,radius,z)
      arch.rotation.y=Math.PI/2
      this.wheels.push({steer,spin})
    }
    for(const side of [-1,1]) {
      const light=new THREE.SpotLight(0xd8efff,0,65,.36,.5,1.5)
      light.position.set(side*w*.57,belt*.9,-l)
      light.target.position.set(side*w*.5,0,-l-20); this.beams.add(light,light.target)
    }
    this.root.add(this.beams); this.beams.visible=false
    // Cockpit is camera-local, so it remains stable while the chassis moves.
    box(this.cockpit,dark,0,-.36,-.55,1.45,.26,.55)
    box(this.cockpit,paint,0,-.49,-.75,1.5,.09,.52)
    mesh(loft([
      {z:-1.65,w:.46,bottom:-.52,top:-.47},
      {z:-1.15,w:.62,bottom:-.52,top:-.42},
      {z:-.74,w:.68,bottom:-.54,top:-.40}
    ]),paint,this.cockpit)
    const screen=new THREE.MeshStandardMaterial({color:0x163e47,emissive:0x1b6270,emissiveIntensity:.65})
    box(this.cockpit,screen,.16,-.205,-.57,.23,.12,.015)
    this.wheelCockpit.position.set(-.34,-.29,-.27)
    mesh(new THREE.TorusGeometry(.145,.018,10,32),dark,this.wheelCockpit)
    box(this.wheelCockpit,alloy,0,0,0,.21,.027,.022)
    box(this.wheelCockpit,dark,0,0,0,.065,.06,.035)
    this.cockpit.add(this.wheelCockpit)
    const dial=new THREE.MeshStandardMaterial({color:0x132126,emissive:0x16383a,emissiveIntensity:.4})
    const needle=new THREE.MeshStandardMaterial({color:0x94ffd0,emissive:0x69eab5,emissiveIntensity:1})
    const face=mesh(new THREE.CircleGeometry(.065,32),dial,this.cockpit,-.34,-.19,-.49)
    face.castShadow=false
    mesh(new THREE.TorusGeometry(.065,.005,8,32),alloy,this.cockpit,-.34,-.19,-.485)
    this.gaugeNeedle.position.set(-.34,-.19,-.48)
    box(this.gaugeNeedle,needle,0,.025,0,.006,.052,.006)
    this.cockpit.add(this.gaugeNeedle)
    for(const side of [-1,1]) {
      box(this.cockpit,dark,side*.69,-.17,-.55,.16,.105,.04)
      box(this.cockpit,glass,side*.69,-.17,-.525,.135,.08,.01)
    }
    this.cockpit.traverse(o=>{if(o instanceof THREE.Mesh){o.castShadow=false;o.receiveShadow=false}})
    this.cockpit.visible=false
  }
  animate(steer:number, roll:number, pitch:number, spin:number, braking:boolean, lights:boolean) {
    this.body.rotation.z=roll; this.body.rotation.x=pitch
    this.wheels.forEach((w,i)=>{w.steer.rotation.y=i<2?steer:0; w.spin.rotation.x=spin})
    this.brakeMat.emissiveIntensity=braking?3:.35
    this.lightMat.emissiveIntensity=lights?4:1
    this.beams.visible=lights
    this.beams.children.forEach(c=>{if(c instanceof THREE.SpotLight)c.intensity=110})
    this.wheelCockpit.rotation.z=steer*2.6
  }
}
