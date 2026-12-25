import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export interface CarSpec {
  name:string;type:string;color:number;maxSpeed:number;acceleration:number;grip:number;brake:number
  length:number;width:number;height:number;clearance:number;mass:number;aero:number
}
export type SignalMode='off'|'left'|'hazard'|'right'
export const CARS:CarSpec[]=[
  {name:'Sports Coupe',type:'Performance',color:0x27b9b0,maxSpeed:285,acceleration:8.2,grip:1.12,brake:12,length:4.5,width:1.88,height:1.34,clearance:.19,mass:1450,aero:.12},
  {name:'Muscle Car',type:'Torque / Drift',color:0xc96c39,maxSpeed:260,acceleration:9,grip:.91,brake:10,length:4.9,width:1.95,height:1.4,clearance:.21,mass:1800,aero:.07},
  {name:'Executive Sedan',type:'Grand Touring',color:0x8598af,maxSpeed:245,acceleration:6.3,grip:1.02,brake:10.5,length:4.9,width:1.84,height:1.48,clearance:.2,mass:1700,aero:.08},
  {name:'Off-Road SUV',type:'All Terrain',color:0x87995c,maxSpeed:205,acceleration:5.5,grip:.93,brake:9,length:4.65,width:2,height:1.85,clearance:.35,mass:2050,aero:.05},
  {name:'Hypercar',type:'Aero / Extreme',color:0xe0b84f,maxSpeed:390,acceleration:12,grip:1.32,brake:15,length:4.65,width:2.02,height:1.14,clearance:.14,mass:1300,aero:.28}
]

const V=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z)
function mesh(g:THREE.BufferGeometry,m:THREE.Material,p:THREE.Object3D) {
  const o=new THREE.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;p.add(o);return o
}
function rounded(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,r=.035) {
  const o=mesh(new RoundedBoxGeometry(w,h,d,2,Math.min(r,w/3,h/3,d/3)),m,p)
  o.position.set(x,y,z);return o
}
function tube(p:THREE.Object3D,m:THREE.Material,points:THREE.Vector3[],r:number) {
  return mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),Math.max(8,points.length*5),r,8,false),m,p)
}
function surface(p:THREE.Object3D,m:THREE.Material,nu:number,nv:number,fn:(u:number,v:number)=>THREE.Vector3) {
  const pos:number[]=[],idx:number[]=[],uv:number[]=[]
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++) {
    const q=fn(i/nu,j/nv);pos.push(q.x,q.y,q.z);uv.push(i/nu,j/nv)
    if(i<nu&&j<nv){const a=j*(nu+1)+i;idx.push(a,a+nu+1,a+1,a+1,a+nu+1,a+nu+2)}
  }
  const g=new THREE.BufferGeometry();g.setIndex(idx)
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals()
  return mesh(g,m,p)
}
// Cubic interpolation through design stations keeps the shoulder line continuous.
function profile(values:number[],t:number) {
  const f=THREE.MathUtils.clamp(t,0,.999999)*(values.length-1),i=Math.floor(f),u=f-i
  const a=values[Math.max(0,i-1)],b=values[i],c=values[Math.min(i+1,values.length-1)],d=values[Math.min(i+2,values.length-1)]
  return .5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u)
}

export class Vehicle {
  readonly root=new THREE.Group()
  readonly paint:THREE.MeshPhysicalMaterial
  private cleanColor:THREE.Color
  readonly body=new THREE.Group()
  readonly door=new THREE.Group()
  readonly seatAnchor=new THREE.Vector3()
  readonly exitAnchor=new THREE.Vector3()
  readonly driverScale:number
  readonly wheels:{steer:THREE.Group;spin:THREE.Group;x:number;z:number}[]=[]
  readonly steering=new THREE.Group()
  readonly brakeMat=new THREE.MeshStandardMaterial({color:0x8c101b,emissive:0xff1424,emissiveIntensity:.4})
  readonly lightMat=new THREE.MeshStandardMaterial({color:0xd7f4ff,emissive:0xa8eaff,emissiveIntensity:1})
  private signalMats=[
    new THREE.MeshStandardMaterial({color:0x8d4b13,emissive:0xff9b24,emissiveIntensity:.08}),
    new THREE.MeshStandardMaterial({color:0x8d4b13,emissive:0xff9b24,emissiveIntensity:.08})
  ]
  readonly beams=new THREE.Group()
  readonly mirrorMaterial=new THREE.MeshBasicMaterial({color:0xffffff})
  private dialCanvas=document.createElement('canvas')
  private dialTexture:THREE.CanvasTexture
  private dialTime=0
  private radius:number
  private front:number
  private track:number
  readonly spec:CarSpec
  constructor(spec:CarSpec) {
    this.spec=spec
    const l=spec.length/2,w=spec.width/2,h=spec.height,base=spec.clearance
    const suv=spec.name==='Off-Road SUV',hyper=spec.name==='Hypercar',muscle=spec.name==='Muscle Car',sedan=spec.name==='Executive Sedan'
    this.radius=suv?.43:.34;this.front=l*.62;this.track=w-.075
    const paint=new THREE.MeshPhysicalMaterial({color:spec.color,metalness:.58,roughness:.23,clearcoat:1,clearcoatRoughness:.11,side:THREE.DoubleSide})
    this.paint=paint;this.cleanColor=new THREE.Color(spec.color)
    const trim=new THREE.MeshStandardMaterial({color:0x171d22,roughness:.48,metalness:.38,side:THREE.DoubleSide})
    const grainData=new Uint8Array(64*64*4)
    for(let i=0;i<64*64;i++) {
      const n=155+Math.floor((Math.sin(i*127.1+311.7)*43758.5453%1+1)*24)
      grainData.set([n,n,n,255],i*4)
    }
    const grain=new THREE.DataTexture(grainData,64,64)
    grain.wrapS=grain.wrapT=THREE.RepeatWrapping;grain.repeat.set(12,12);grain.needsUpdate=true
    const leather=new THREE.MeshStandardMaterial({color:0x35383c,roughness:.88,bumpMap:grain,bumpScale:.001,side:THREE.DoubleSide})
    const inset=new THREE.MeshStandardMaterial({color:0x393e40,roughness:.9,side:THREE.DoubleSide})
    const metal=new THREE.MeshStandardMaterial({color:0xa8b4b9,metalness:.85,roughness:.26,side:THREE.DoubleSide})
    const glass=new THREE.MeshPhysicalMaterial({color:0x8daab5,metalness:.12,roughness:.09,transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide,clearcoat:1})
    const rubber=new THREE.MeshStandardMaterial({color:0x14171a,roughness:.93})
    this.root.add(this.body)
    // Nose, wheel shoulders, waist and tail are separate design stations.
    const widths=suv?[.93,1,1,1,1,1,1,1,.96]
      :hyper?[.61,.90,1,.94,.85,.93,1.06,1,.72]
      :muscle?[.86,.98,1,1,.96,.96,1.04,1,.91]
      :sedan?[.82,.93,.98,1,1,1,1,.97,.88]:[.73,.92,1,.98,.94,.98,1.02,.96,.80]
    const belt=base+(h-base)*(suv?.53:hyper?.43:muscle?.5:.48)
    const shoulder=suv?[.91,.98,1,1,1,1,1,1,.96]
      :hyper?[.70,.90,1.10,1.02,.92,.98,1.12,1.07,.90]
      :muscle?[.91,1.01,1.04,1.01,.98,1,1.08,1.05,.95]
      :sedan?[.86,.98,1.01,1,1,1,1,.98,.92]:[.80,.97,1.04,1.02,1,1.04,1.04,.98,.86]
    for(let i=0;i<shoulder.length;i++)shoulder[i]*=belt
    const width=(t:number)=>w*profile(widths,t)
    const sy=(t:number)=>profile(shoulder,t)
    const zAt=(t:number)=>-l+2*l*t
    const cowl=muscle?.36:suv?.23:hyper?.32:sedan?.30:.27
    const rear=sedan?.81:suv?.94:muscle?.88:hyper?.77:.73
    const doorRear=cowl+(rear-cowl)*.53
    const leaf=new THREE.Group()
    this.door.position.set(-w*.94,0,zAt(cowl))
    this.body.add(this.door);this.door.add(leaf);leaf.position.copy(this.door.position).negate()
    this.driverScale=THREE.MathUtils.clamp((h-base-.36)/.84,.74,1.08)
    this.seatAnchor.set(-w*.39,base+.32,zAt(cowl)+.95)
    this.exitAnchor.set(-w-.75,0,zAt(cowl)+1.02)
    const top=(t:number,u:number)=>sy(t)+(.04+(hyper?.02:.035))*(1-u*u)
      +.035*Math.exp(-Math.pow((Math.abs(u)-.82)/.18,2))*(Math.exp(-Math.pow((t-.19)/.12,2))+Math.exp(-Math.pow((t-.81)/.12,2)))
    const arch=(z:number)=>{
      let y=base
      for(const axle of [-this.front,this.front]) {
        const d=Math.abs(z-axle),r=this.radius+.055
        if(d<r)y=Math.max(y,this.radius+Math.sqrt(Math.max(0,r*r-d*d)))
        else if(d<r+.08)y=Math.max(y,THREE.MathUtils.lerp(this.radius,base,THREE.MathUtils.smoothstep(d,r,r+.08)))
      }
      return y
    }
    // Side panels are cut around the tires, rather than intersecting them.
    for(const s of [-1,1]) {
      const sidePanel=(parent:THREE.Object3D,start:number,end:number)=>{
        surface(parent,paint,64,8,(u,v)=>{
        const t=THREE.MathUtils.lerp(start,end,u)
        const z=zAt(t),bottom=arch(z),y=THREE.MathUtils.lerp(bottom,top(t,s),v)
        const bulge=.025*Math.sin(v*Math.PI)
        return V(s*(width(t)+bulge-.025*(1-v)),y,z)
        })
      }
      if(s<0){sidePanel(this.body,0,cowl);sidePanel(leaf,cowl,doorRear);sidePanel(this.body,doorRear,1)}
      else sidePanel(this.body,0,1)
      const edge:THREE.Vector3[]=[]
      for(const axle of [-this.front,this.front]) {
        edge.length=0
        for(let i=0;i<=24;i++) {
          const a=Math.PI*i/24,z=axle+Math.cos(a)*(this.radius+.055),t=(z+l)/(2*l)
          edge.push(V(s*(width(t)+.006),this.radius+Math.sin(a)*(this.radius+.055),z))
        }
        tube(this.body,suv?trim:paint,[...edge],suv?.035:.017)
      }
      const sill:THREE.Vector3[]=[]
      for(let i=0;i<=8;i++) {const z=THREE.MathUtils.lerp(-this.front+this.radius+.09,this.front-this.radius-.09,i/8);sill.push(V(s*width((z+l)/(2*l)),base+.045,z))}
      tube(this.body,trim,sill,.036)
    }
    // Hood and rear deck; the center of the passenger cell is open.
    surface(this.body,paint,32,36,(u,v)=>{const t=v*cowl,a=u*2-1;return V(a*width(t),top(t,a),zAt(t))})
    surface(this.body,paint,32,24,(u,v)=>{const t=rear+v*(1-rear),a=u*2-1;return V(a*width(t),top(t,a),zAt(t))})
    for(const s of [-1,1]) {
      const shoulderStrip=(parent:THREE.Object3D,start:number,end:number)=>surface(parent,paint,32,5,(u,v)=>{
        const t=THREE.MathUtils.lerp(start,end,u),a=s*(.79+.21*v)
        return V(a*width(t),top(t,a),zAt(t))
      })
      if(s<0){shoulderStrip(leaf,cowl,doorRear);shoulderStrip(this.body,doorRear,rear)}
      else shoulderStrip(this.body,cowl,rear)
      const seam:THREE.Vector3[]=[]
      for(let i=0;i<=12;i++) {
        const t=cowl*i/12,a=s*(.65+.07*i/12)
        seam.push(V(a*width(t),top(t,a)+.002,zAt(t)))
      }
      tube(this.body,trim,seam,.006)
      const beltline:THREE.Vector3[]=[]
      for(let i=0;i<=28;i++){const t=.09+.82*i/28;beltline.push(V(s*(width(t)+.012),sy(t)-.07,zAt(t)))}
      tube(this.body,paint,beltline,.012)
      // Door shut lines and recessed handles.
      for(const t of [cowl+.035,rear-.07]) {
        const z=zAt(t),x=s*(width(t)+.026)
        tube(s<0&&t<doorRear?leaf:this.body,trim,[V(x,sy(t)-.01,z),V(x,base+.19,z+.035),V(x,base+.06,z-.04)],.006)
      }
      rounded(s<0?leaf:this.body,metal,s*(w+.015),belt-.09,zAt(s<0?doorRear-.035:rear-.15),.025,.035,.19,.012)
    }
    rounded(this.body,trim,0,base+.06,0,spec.width*.82,.13,spec.length*.78)
    // Shaped fascia panels close the shell at the nose and tail.
    for(const end of [0,1])surface(this.body,paint,32,8,(u,v)=>{
      const a=u*2-1,t=end,y=THREE.MathUtils.lerp(base,top(t,a),v)
      return V(a*width(t),y,zAt(t)+(end?1:-1)*.025*(1-a*a)*Math.sin(v*Math.PI))
    })
    // Recessed rear valance, diffuser fins and a separate number plate.
    surface(this.body,trim,32,6,(u,v)=>{
      const a=(u*2-1)*.93
      return V(a*width(1),base+.015+v*(belt*.40+.035*(1-a*a)),l+.032+.022*(1-a*a))
    })
    for(let i=-2;i<=2;i++)
      rounded(this.body,trim,i*w*.29,base+.035,l-.02,.025,.10,.25,.01)
    const plate=document.createElement('canvas');plate.width=256;plate.height=64
    const pc=plate.getContext('2d')!
    pc.fillStyle='#e0e4d7';pc.fillRect(0,0,256,64)
    pc.fillStyle='#3b7773';pc.fillRect(0,0,15,64)
    pc.fillStyle='#182a30';pc.font='bold 32px monospace';pc.textAlign='center';pc.textBaseline='middle'
    pc.fillText('ISL  018',136,34)
    const plateTex=new THREE.CanvasTexture(plate);plateTex.colorSpace=THREE.SRGBColorSpace
    rounded(this.body,trim,0,belt*.52,l+.056,.39,.115,.035,.012)
    const plateFace=mesh(new THREE.PlaneGeometry(.35,.09),new THREE.MeshBasicMaterial({map:plateTex}),this.body)
    plateFace.position.set(0,belt*.52,l+.076)
    const grilleWidth=w*(suv?1.12:sedan?1.48:muscle?1.35:.92)
    const grilleHeight=suv?.34:sedan?.25:muscle?.24:hyper?.11:.16
    rounded(this.body,trim,0,belt*.66,-l-.024,grilleWidth,grilleHeight,.055,.045)
    if(suv||sedan) {
      for(let i=-4;i<=4;i++)rounded(this.body,metal,i*grilleWidth/10,belt*.66,-l-.058,.018,grilleHeight*.83,.018,.006)
    } else {
      for(let i=0;i<3;i++)rounded(this.body,metal,0,belt*.66+(i-1)*grilleHeight/4,-l-.058,grilleWidth*.88,.008,.012,.003)
    }
    for(const s of [-1,1]) {
      if(suv) {
        rounded(this.body,trim,s*w*.73,belt*.72,-l-.016,.32,.27,.08)
        rounded(this.body,this.lightMat,s*w*.73,belt*.72,-l-.064,.24,.19,.04)
      } else if(muscle) {
        for(const xx of [.55,.80]) {
          const bezel=mesh(new THREE.CylinderGeometry(.135,.135,.08,24),trim,this.body)
          bezel.rotation.x=Math.PI/2;bezel.position.set(s*w*xx,belt*.71,-l-.02)
          const lens=mesh(new THREE.SphereGeometry(.095,16,10),this.lightMat,this.body)
          lens.scale.z=.35;lens.position.set(s*w*xx,belt*.71,-l-.07)
        }
      } else {
        // Swept light lenses follow the fender; the hypercar uses a sharper hook.
        surface(this.body,trim,16,4,(u,v)=>{
          const t=.012+u*(hyper?.16:sedan?.075:.105),a=s*(.41+v*.49)
          return V(a*width(t),top(t,a)+.009,zAt(t))
        })
        const led:THREE.Vector3[]=[]
        for(let i=0;i<=12;i++){
          const t=.019+i/12*(hyper?.13:sedan?.06:.082),a=s*(.48+i/12*.35)
          led.push(V(a*width(t),top(t,a)+.023,zAt(t)))
        }
        tube(this.body,this.lightMat,led,.018)
      }
      rounded(this.body,this.brakeMat,s*width(1)*.61,belt*.69,l+.025,width(1)*.64,.075,.045,.025)
      rounded(this.body,trim,s*w*.65,base+.08,l+.025,.19,.075,.10)
      const amber=this.signalMats[s<0?0:1]
      rounded(this.body,amber,s*width(0)*.89,belt*.69,-l-.026,.12,.065,.045,.015)
      rounded(this.body,amber,s*width(1)*.91,belt*.70,l+.045,.13,.065,.035,.012)
      rounded(this.body,amber,s*(w+.26),belt*1.08,-l*.40,.035,.035,.10,.01)
    }
    const roofFront=suv?.31:muscle?.51:hyper?.46:sedan?.44:.43
    const roofRear=sedan?.68:suv?.87:muscle?.67:hyper?.57:.63
    const roofY=h*.985, roofW=w*(suv?.88:hyper?.60:muscle?.73:.72),lowW=w*(suv?.91:hyper?.68:.80)
    const zC=zAt(cowl),zF=zAt(roofFront),zR=zAt(roofRear),zB=zAt(rear)
    const lowY=top(cowl,.76)+.01,backY=top(rear,.76)+.01
    // Curved transparent glazing surrounds a furnished passenger compartment.
    surface(this.body,glass,24,12,(u,v)=>{
      const a=u*2-1
      return V(a*THREE.MathUtils.lerp(lowW,roofW,v),THREE.MathUtils.lerp(lowY,roofY,v)+.025*(1-a*a),
        THREE.MathUtils.lerp(zC,zF,v)-.055*(1-a*a)*Math.sin(v*Math.PI))
    })
    surface(this.body,glass,24,12,(u,v)=>{
      const a=u*2-1
      return V(a*THREE.MathUtils.lerp(roofW,lowW,v),THREE.MathUtils.lerp(roofY,backY,v)+.025*(1-a*a),THREE.MathUtils.lerp(zR,zB,v))
    })
    surface(this.body,paint,24,16,(u,v)=>{
      const a=u*2-1
      return V(a*roofW,roofY+.045*(1-a*a)+.012*Math.sin(v*Math.PI),THREE.MathUtils.lerp(zF,zR,v))
    })
    surface(this.body,leather,16,12,(u,v)=>V((u*2-1)*roofW,roofY-.025,THREE.MathUtils.lerp(zF,zR,v)))
    for(const s of [-1,1]) {
      const bottom=(v:number)=>V(s*lowW,THREE.MathUtils.lerp(lowY,backY,v),THREE.MathUtils.lerp(zC,zB,v))
      const upper=(v:number)=>V(s*roofW,roofY,THREE.MathUtils.lerp(zF,zR,v))
      if(s<0) {
        surface(leaf,glass,16,8,(u,v)=>bottom(u*.53).lerp(upper(u*.53),v))
        surface(this.body,glass,16,8,(u,v)=>bottom(.53+u*.47).lerp(upper(.53+u*.47),v))
      } else surface(this.body,glass,24,8,(u,v)=>bottom(u).lerp(upper(u),v))
      tube(this.body,paint,[bottom(0),upper(0)],.04)
      tube(this.body,paint,[upper(1),bottom(1)],suv?.055:.065)
      if(s<0) {tube(leaf,trim,[bottom(0),bottom(.265),bottom(.53)],.022);tube(this.body,trim,[bottom(.53),bottom(.76),bottom(1)],.022)}
      else tube(this.body,trim,[bottom(0),bottom(.5),bottom(1)],.022)
      tube(this.body,paint,[upper(0),upper(.5),upper(1)],.032)
      tube(this.body,trim,[bottom(.53),upper(.53)],.035)
      const mpos=V(s*(w+.16),lowY+.06,zC+.16)
      const mirrorParent=s<0?leaf:this.body
      tube(mirrorParent,trim,[V(s*w*.91,lowY-.03,zC+.22),mpos],.035)
      const mirror=mesh(new THREE.SphereGeometry(1,24,12),paint,mirrorParent)
      mirror.position.copy(mpos);mirror.scale.set(.16,.09,.22)
      rounded(mirrorParent,trim,mpos.x,mpos.y,mpos.z+.16,.24,.14,.035,.025)
      rounded(mirrorParent,this.mirrorMaterial,mpos.x,mpos.y,mpos.z+.225,.20,.10,.012,.02)
    }
    if(hyper||muscle) {
      rounded(this.body,trim,0,belt+.17,l*.86,spec.width*.96,.045,.29)
      for(const s of [-1,1])rounded(this.body,trim,s*w*.57,belt+.08,l*.86,.05,.18,.11)
    }
    if(hyper||spec.name==='Sports Coupe'||muscle)for(const s of [-1,1]) {
      const t=.16
      const vent=rounded(this.body,trim,s*w*.47,top(t,.47)+.008,zAt(t),.15,.025,.37)
      vent.rotation.x=-.04
      if(hyper)rounded(this.body,trim,s*w*.965,belt*.72,l*.30,.045,.20,.57)
    }
    if(suv)for(const s of [-1,1]) {
      tube(this.body,trim,[V(s*roofW*.8,roofY+.07,zF),V(s*roofW*.8,roofY+.11,(zF+zR)/2),V(s*roofW*.8,roofY+.07,zR)],.038)
    }
    if(suv) {
      // Upright rear spare, running boards and a transverse roof rack.
      const spare=mesh(new THREE.CylinderGeometry(.39,.39,.22,32),rubber,this.body)
      spare.rotation.x=Math.PI/2;spare.position.set(0,belt*.91,l+.10)
      const cover=mesh(new THREE.CylinderGeometry(.25,.25,.24,24),metal,this.body)
      cover.rotation.x=Math.PI/2;cover.position.copy(spare.position)
      for(const s of [-1,1])rounded(this.body,trim,s*w,base+.04,0,.22,.12,l*.92)
      for(const z of [zF+.2,zR-.2])rounded(this.body,trim,0,roofY+.095,z,roofW*1.8,.06,.08)
    } else if(muscle) {
      // Long power dome, quarter panel stripes and twin exhausts.
      rounded(this.body,paint,0,top(.19,0)+.045,zAt(.19),w*.58,.14,l*.34,.065)
      rounded(this.body,trim,0,top(.19,0)+.08,zAt(.11),w*.39,.085,.09)
      for(const s of [-1,1]) {
        for(const x of [s*w*.48,s*w*.67]) {
          const tip=mesh(new THREE.CylinderGeometry(.064,.064,.20,20),metal,this.body)
          tip.rotation.x=Math.PI/2;tip.position.set(x,base+.08,l+.06)
        }
        rounded(this.body,metal,s*(w+.02),belt*.75,l*.12,.025,.045,l*.65)
      }
    } else if(hyper) {
      rounded(this.body,trim,0,base+.02,-l*.96,w*2.07,.05,.34)
      for(const s of [-1,1]) {
        const intake=rounded(this.body,trim,s*w*.96,belt*.75,l*.31,.07,.25,.78,.03)
        intake.rotation.y=s*.12
        tube(this.body,paint,[V(s*roofW,roofY,zR),V(s*w*.77,roofY*.9,zR+.3),V(s*w*.92,belt*1.08,l*.75)],.068)
        rounded(this.body,trim,s*w*.60,belt+.12,l*.84,.05,.24,.15)
      }
      rounded(this.body,trim,0,belt+.26,l*.84,w*1.94,.065,.40)
      for(let i=-2;i<=2;i++)rounded(this.body,trim,i*w*.26,base+.06,l*.93,.035,.15,.36)
    } else if(sedan) {
      for(const s of [-1,1]) {
        tube(this.body,metal,[V(s*lowW,lowY,zC),V(s*roofW,roofY,zF),V(s*roofW,roofY,zR),V(s*lowW,backY,zB)],.019)
        rounded(this.body,metal,s*w*.67,belt*.70,l+.025,w*.51,.025,.035)
      }
    } else {
      rounded(this.body,paint,0,belt*.98,l*.87,w*1.66,.07,.23)
      for(const s of [-1,1])rounded(this.body,trim,s*w*.63,belt*.80,l+.015,w*.40,.08,.045)
    }
    // Tire sidewalls, alloy barrels, brake discs and split spokes.
    for(const z of [-this.front,this.front])for(const s of [-1,1]) {
      const steer=new THREE.Group(),spin=new THREE.Group(),x=s*this.track
      steer.position.set(x,this.radius,z);this.root.add(steer);steer.add(spin)
      const tire=mesh(new THREE.CylinderGeometry(this.radius*.97,this.radius*.97,.22,36,1),rubber,spin)
      tire.rotation.z=Math.PI/2
      for(const side of [-1,1]) {
        const wall=mesh(new THREE.TorusGeometry(this.radius*.83,this.radius*.17,10,36),rubber,spin)
        wall.rotation.y=Math.PI/2;wall.position.x=side*.078
      }
      const rim=mesh(new THREE.CylinderGeometry(this.radius*.65,this.radius*.65,.235,32),metal,spin)
      rim.rotation.z=Math.PI/2
      const disc=mesh(new THREE.CylinderGeometry(this.radius*.52,this.radius*.52,.242,24),trim,spin)
      disc.rotation.z=Math.PI/2
      const count=suv?6:muscle?5:sedan?12:hyper?8:10
      for(let i=0;i<count;i++) {
        const a=i*Math.PI*2/count,sp=rounded(spin,metal,s*.128,Math.cos(a)*this.radius*.39,Math.sin(a)*this.radius*.39,.025,this.radius*.45,suv||muscle?.075:.027,.009)
        sp.rotation.x=a
      }
      const hub=mesh(new THREE.CylinderGeometry(.065,.065,.27,16),metal,spin);hub.rotation.z=Math.PI/2
      this.wheels.push({steer,spin,x,z})
    }
    // Interior: floor, door cards, seats, dashboard, console and wheel.
    rounded(this.body,leather,0,base+.12,(zC+zB)/2,spec.width*.78,.12,zB-zC)
    for(const s of [-1,1]) {
      if(s<0) {
        rounded(leaf,leather,s*w*.77,belt*.76,(zC+zAt(doorRear))/2,.12,belt*.46,zAt(doorRear)-zC)
        rounded(leaf,inset,s*w*.72,belt*.85,(zC+zAt(doorRear))/2,.10,.07,.5)
        rounded(this.body,leather,s*w*.77,belt*.76,(zAt(doorRear)+zB)/2,.12,belt*.46,zB-zAt(doorRear))
      } else {
        rounded(this.body,leather,s*w*.77,belt*.76,(zC+zB)/2,.12,belt*.46,zB-zC)
        rounded(this.body,inset,s*w*.72,belt*.85,.12,.10,.07,.62)
      }
      const seatX=s*w*.39,seatZ=zC+.95
      rounded(this.body,leather,seatX,base+.28,seatZ,.49,.16,.55,.07)
      const back=rounded(this.body,leather,seatX,belt*.96,seatZ+.23,.49,h*.42,.16,.065);back.rotation.x=-.12
      rounded(this.body,inset,seatX,belt*.97,seatZ+.13,.32,h*.30,.045,.02)
      rounded(this.body,leather,seatX,h*.89,seatZ+.25,.29,.17,.13,.05)
    }
    rounded(this.body,leather,0,lowY-.09,zC+.11,spec.width*.79,.19,.37,.075)
    tube(this.body,inset,[V(-w*.72,lowY-.012,zC+.11),V(0,lowY+.002,zC+.08),V(w*.72,lowY-.012,zC+.11)],.009)
    for(const x of [-w*.66,w*.47,w*.65]) {
      rounded(this.body,trim,x,lowY+.005,zC+.15,.14,.035,.13,.015)
      for(let j=-2;j<=2;j++)rounded(this.body,metal,x,lowY+.024,zC+.15+j*.022,.105,.009,.007,.003)
    }
    rounded(this.body,trim,0,belt*.65,(zC+zB)/2,.22,.24,(zB-zC)*.72,.07)
    const nav=document.createElement('canvas');nav.width=256;nav.height=128
    const nc=nav.getContext('2d')!
    nc.fillStyle='#13272d';nc.fillRect(0,0,256,128)
    nc.strokeStyle='#46616a';nc.lineWidth=3
    for(let i=-2;i<8;i++){nc.beginPath();nc.moveTo(i*40,24);nc.lineTo(i*40+55,128);nc.stroke()}
    for(let i=0;i<4;i++){nc.beginPath();nc.moveTo(0,38+i*25);nc.lineTo(256,28+i*29);nc.stroke()}
    nc.strokeStyle='#83e6bd';nc.lineWidth=5;nc.beginPath();nc.moveTo(65,121);nc.lineTo(98,78);nc.lineTo(148,70);nc.lineTo(179,32);nc.stroke()
    nc.fillStyle='#bcead5';nc.font='bold 13px system-ui';nc.fillText('NAV  /  ISLAND',10,18)
    const navTex=new THREE.CanvasTexture(nav);navTex.colorSpace=THREE.SRGBColorSpace
    const screenMat=new THREE.MeshBasicMaterial({map:navTex})
    rounded(this.body,trim,.12,lowY-.005,zC+.25,.25,.15,.055)
    const screen=mesh(new THREE.PlaneGeometry(.21,.11),screenMat,this.body)
    screen.position.set(.12,lowY+.005,zC+.285)
    this.steering.position.set(-w*.39,lowY-.10,zC+.48)
    this.steering.rotation.x=-.20;this.body.add(this.steering)
    const rim:THREE.Vector3[]=[]
    for(let i=0;i<=48;i++) {
      const a=i/48*Math.PI*2
      rim.push(V(Math.cos(a)*.17,Math.max(-.135,Math.sin(a)*.17),0))
    }
    tube(this.steering,leather,rim,.025)
    for(const s of [-1,1]) {
      rounded(this.steering,metal,s*.105,.018,-.035,.035,.12,.018,.008)
      tube(this.steering,inset,[V(s*.14,.08,.018),V(s*.16,.02,.021),V(s*.15,-.055,.018)],.004)
    }
    for(const a of [Math.PI/2,-Math.PI/2,Math.PI]) {
      const spoke=rounded(this.steering,trim,Math.sin(a)*.083,Math.cos(a)*.083,0,.052,.14,.025,.012)
      spoke.rotation.z=-a
      const insert=rounded(this.steering,metal,Math.sin(a)*.105,Math.cos(a)*.105,.014,.024,.075,.012,.006)
      insert.rotation.z=-a
    }
    rounded(this.steering,leather,0,0,.012,.12,.095,.07,.025)
    this.dialCanvas.width=256;this.dialCanvas.height=128
    this.dialTexture=new THREE.CanvasTexture(this.dialCanvas);this.dialTexture.colorSpace=THREE.SRGBColorSpace
    const dialMat=new THREE.MeshBasicMaterial({map:this.dialTexture,side:THREE.DoubleSide})
    const dial=mesh(new THREE.PlaneGeometry(.34,.17),dialMat,this.body)
    dial.position.set(-w*.39,lowY+.015,zC+.30)
    rounded(this.body,trim,0,roofY-.12,zF+.03,.25,.075,.055)
    rounded(this.body,this.mirrorMaterial,0,roofY-.12,zF+.06,.21,.05,.012)
    for(const s of [-1,1]) {
      const light=new THREE.SpotLight(0xd8efff,0,65,.36,.5,1.5)
      light.position.set(s*w*.57,belt*.85,-l);light.target.position.set(s*w*.5,0,-l-20)
      this.beams.add(light,light.target)
    }
    this.root.add(this.beams);this.beams.visible=false
  }
  setDirt(amount:number) {
    this.paint.color.copy(this.cleanColor).lerp(new THREE.Color(0x84745a),amount*.58)
    this.paint.roughness=.23+amount*.48
    this.paint.clearcoat=1-amount*.65
  }
  // Fit the chassis to all four contact patches and independently compress each spring.
  ground(x:number,z:number,yaw:number,ground:(x:number,z:number)=>number) {
    const sn=Math.sin(yaw),cs=Math.cos(yaw),f=this.front,r=this.track
    const at=(side:number,forward:number)=>ground(x+cs*side+sn*forward,z+sn*side-cs*forward)
    const fl=at(-r,f),fr=at(r,f),rl=at(-r,-f),rr=at(r,-f)
    const forward=V(sn,((fl+fr)-(rl+rr))/(4*f),-cs).normalize()
    const right=V(cs,((fr+rr)-(fl+rl))/(4*r),sn).normalize()
    const back=forward.clone().negate(),up=new THREE.Vector3().crossVectors(back,right).normalize()
    const axisRight=new THREE.Vector3().crossVectors(up,back).normalize()
    this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(axisRight,up,back))
    this.root.position.set(x,(fl+fr+rl+rr)/4,z)
    for(const w of this.wheels) {
      const foot=V(w.x,0,w.z).applyQuaternion(this.root.quaternion).add(this.root.position)
      const compression=THREE.MathUtils.clamp((ground(foot.x,foot.z)-foot.y)/Math.max(up.y,.5),-.22,.22)
      w.steer.position.y=this.radius+compression
    }
  }
  animate(steer:number,roll:number,pitch:number,spin:number,braking:boolean,lights:boolean,rpm:number,speed:number,dt:number,signal:SignalMode,blink:boolean) {
    this.body.rotation.z=roll;this.body.rotation.x=pitch
    this.wheels.forEach((w,i)=>{w.steer.rotation.y=i<2?-steer:0;w.spin.rotation.x=spin})
    this.steering.rotation.z=THREE.MathUtils.clamp(-steer*2.7,-1.35,1.35)
    this.brakeMat.emissiveIntensity=braking?3:lights?.9:.15
    this.lightMat.emissiveIntensity=lights?4:.18
    this.signalMats[0].emissiveIntensity=(signal==='left'||signal==='hazard')&&blink?4:.08
    this.signalMats[1].emissiveIntensity=(signal==='right'||signal==='hazard')&&blink?4:.08
    this.beams.visible=lights
    this.beams.children.forEach(c=>{if(c instanceof THREE.SpotLight)c.intensity=110})
    this.dialTime+=dt
    if(this.dialTime>.1) {
      this.dialTime=0
      const c=this.dialCanvas.getContext('2d')!
      c.fillStyle='#10191d';c.fillRect(0,0,256,128)
      for(const [cx,value,label] of [[64,Math.abs(speed)*3.6,'KM/H'],[192,rpm/1000,'RPM']] as const) {
        c.strokeStyle='#536b71';c.lineWidth=3;c.beginPath();c.arc(cx,65,48,Math.PI*.75,Math.PI*2.25);c.stroke()
        for(let i=0;i<=12;i++) {
          const a=Math.PI*(.75+1.5*i/12)
          c.strokeStyle=i>10?'#e66e55':'#c2d7d2';c.beginPath();c.moveTo(cx+40*Math.cos(a),65+40*Math.sin(a));c.lineTo(cx+46*Math.cos(a),65+46*Math.sin(a));c.stroke()
        }
        const a=Math.PI*(.75+1.5*THREE.MathUtils.clamp(label==='RPM'?value/7.2:value/400,0,1))
        c.strokeStyle='#a8f4c4';c.beginPath();c.moveTo(cx,65);c.lineTo(cx+37*Math.cos(a),65+37*Math.sin(a));c.stroke()
        c.fillStyle='#d9f5e5';c.font='bold 17px system-ui';c.textAlign='center';c.fillText(String(Math.round(value)),cx,91)
        c.font='10px system-ui';c.fillText(label,cx,108)
      }
      this.dialTexture.needsUpdate=true
    }
  }
}
