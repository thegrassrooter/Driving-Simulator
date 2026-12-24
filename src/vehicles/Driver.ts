import * as THREE from 'three'

const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
const skin=new THREE.MeshStandardMaterial({color:0xa86e50,roughness:.72,side:THREE.DoubleSide})
const jacket=new THREE.MeshStandardMaterial({color:0x304752,roughness:.88,side:THREE.DoubleSide})
const seam=new THREE.MeshStandardMaterial({color:0x739298,roughness:.9})
const pants=new THREE.MeshStandardMaterial({color:0x292e3b,roughness:.95,side:THREE.DoubleSide})
const shoe=new THREE.MeshStandardMaterial({color:0x252727,roughness:.72,side:THREE.DoubleSide})
const hair=new THREE.MeshStandardMaterial({color:0x28201c,roughness:.91,side:THREE.DoubleSide})
function add(parent:THREE.Object3D,geo:THREE.BufferGeometry,mat:THREE.Material) {
  const m=new THREE.Mesh(geo,mat);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m
}
function grid(parent:THREE.Object3D,mat:THREE.Material,nu:number,nv:number,fn:(u:number,v:number)=>THREE.Vector3) {
  const p:number[]=[],idx:number[]=[]
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const q=fn(i/nu,j/nv);p.push(q.x,q.y,q.z)
    if(i<nu&&j<nv){const k=j*(nu+1)+i;idx.push(k,k+1,k+nu+1,k+1,k+nu+2,k+nu+1)}
  }
  const g=new THREE.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals()
  return add(parent,g,mat)
}
function line(parent:THREE.Object3D,mat:THREE.Material,pts:THREE.Vector3[],r:number) {
  return add(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),Math.max(8,pts.length*3),r,6,false),mat)
}
function sample(a:number[],t:number) {
  const f=THREE.MathUtils.clamp(t,0,.999999)*(a.length-1),i=Math.floor(f),u=f-i
  const p=a[Math.max(0,i-1)],q=a[i],r=a[Math.min(a.length-1,i+1)],s=a[Math.min(a.length-1,i+2)]
  return .5*(2*q+(-p+r)*u+(2*p-5*q+4*r-s)*u*u+(-p+3*q-3*r+s)*u*u*u)
}
// A continuous tapered surface, updated along an articulated centerline.
class Sweep {
  readonly mesh:THREE.Mesh
  private n=12
  private m=16
  constructor(parent:THREE.Object3D,mat:THREE.Material) {
    const g=new THREE.BufferGeometry(),idx:number[]=[],p=new Float32Array((this.n+1)*(this.m+1)*3)
    for(let j=0;j<this.n;j++)for(let i=0;i<this.m;i++){
      const k=j*(this.m+1)+i;idx.push(k,k+1,k+this.m+1,k+1,k+this.m+2,k+this.m+1)
    }
    g.setIndex(idx);g.setAttribute('position',new THREE.BufferAttribute(p,3))
    this.mesh=add(parent,g,mat);this.mesh.frustumCulled=false
  }
  set(points:THREE.Vector3[],radii:number[],flatten=1) {
    const curve=new THREE.CatmullRomCurve3(points),g=this.mesh.geometry,p=g.attributes.position
    let normal=V(1,0,0)
    for(let j=0;j<=this.n;j++){
      const t=j/this.n,c=curve.getPoint(t),tangent=curve.getTangent(t).normalize()
      normal.addScaledVector(tangent,-normal.dot(tangent))
      if(normal.lengthSq()<.0001)normal=V(0,0,1).cross(tangent)
      normal.normalize()
      const bin=new THREE.Vector3().crossVectors(tangent,normal).normalize(),r=sample(radii,t)
      for(let i=0;i<=this.m;i++){
        const a=i/this.m*Math.PI*2,q=c.clone().addScaledVector(normal,Math.cos(a)*r).addScaledVector(bin,Math.sin(a)*r*flatten)
        p.setXYZ(j*(this.m+1)+i,q.x,q.y,q.z)
      }
    }
    p.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere()
  }
}
function twoBone(a:THREE.Vector3,end:THREE.Vector3,pole:THREE.Vector3,l1:number,l2:number) {
  const axis=end.clone().sub(a),dist=Math.max(.001,axis.length());axis.normalize()
  const d=THREE.MathUtils.clamp(dist,Math.abs(l1-l2)+.001,l1+l2-.001)
  const along=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-along*along))
  const bend=pole.clone().sub(a);bend.addScaledVector(axis,-bend.dot(axis)).normalize()
  return a.clone().addScaledVector(axis,along).addScaledVector(bend,h)
}
export class Driver {
  // Root is the pelvis; meshes use metres in the driver's local frame.
  readonly root=new THREE.Group()
  private torso=new THREE.Group()
  private head=new THREE.Group()
  private arms:Sweep[]=[]
  private legs:Sweep[]=[]
  private hands:THREE.Group[]=[]
  private feet:THREE.Group[]=[]
  private upper=new THREE.Group()
  constructor() {
    this.root.add(this.torso,this.upper)
    const ys=[-.075,.015,.14,.29,.42,.48,.51],ws=[.14,.16,.135,.17,.198,.16,.075],ds=[.10,.105,.085,.10,.105,.085,.062]
    grid(this.torso,jacket,32,24,(u,v)=>{
      const a=u*Math.PI*2,y=sample(ys,v),w=sample(ws,v),d=sample(ds,v)
      return V(Math.sin(a)*w,y,-Math.cos(a)*d-.09*v)
    })
    line(this.torso,seam,[V(0,.02,-.105),V(0,.23,-.15),V(0,.43,-.18),V(0,.51,-.15)],.003)
    for(const s of [-1,1])line(this.torso,seam,[V(s*.075,.49,-.14),V(s*.16,.43,-.15),V(s*.19,.37,-.10)],.003)
    const neck=new Sweep(this.torso,skin)
    neck.set([V(0,.47,-.09),V(0,.53,-.105),V(0,.57,-.11)],[.061,.054,.052])
    this.head.position.set(0,.55,-.105);this.torso.add(this.head)
    const hw=[.038,.063,.077,.083,.086,.084,.071,.03],hd=[.053,.071,.079,.084,.088,.085,.067,.025]
    const face=(u:number,v:number)=>{
      const a=u*Math.PI*2,y=v*.235,w=sample(hw,v),d=sample(hd,v)
      const x=Math.sin(a)*w,front=Math.max(0,Math.cos(a)),g=(cx:number,cy:number,sx:number,sy:number)=>Math.exp(-(((x-cx)/sx)**2)-(((y-cy)/sy)**2))
      const sculpt=.030*g(0,.105,.022,.034)+.011*g(0,.068,.032,.012)
        +.008*(g(-.044,.104,.028,.027)+g(.044,.104,.028,.027))
        -.009*(g(-.034,.145,.025,.015)+g(.034,.145,.025,.015))
        +.008*(g(-.035,.169,.035,.012)+g(.035,.169,.035,.012))
      return V(x,y,-Math.cos(a)*d-front**8*sculpt)
    }
    grid(this.head,skin,48,36,face)
    const eyeWhite=new THREE.MeshStandardMaterial({color:0xc7b9a5,roughness:.48,side:THREE.DoubleSide})
    const iris=new THREE.MeshStandardMaterial({color:0x302b20,roughness:.35,side:THREE.DoubleSide})
    const lip=new THREE.MeshStandardMaterial({color:0x794638,roughness:.8})
    for(const s of [-1,1]) {
      grid(this.head,eyeWhite,16,4,(u,v)=>{
        const x=s*.034+(u-.5)*.039,y=.145+(v-.5)*.013*Math.sin(Math.PI*u)
        return V(x,y,-.079+Math.abs(x)*.11-.002*Math.sin(Math.PI*u))
      })
      grid(this.head,iris,16,4,(u,v)=>{
        const a=u*Math.PI*2,r=v*.006
        return V(s*.034+Math.cos(a)*r,.145+Math.sin(a)*r,-.083)
      })
      line(this.head,hair,[V(s*.014,.166,-.083),V(s*.035,.173,-.081),V(s*.056,.168,-.070)],.004)
      // Ear shell with a raised outer helix.
      grid(this.head,skin,20,8,(u,v)=>{
        const a=u*Math.PI*2
        return V(s*(.081+.014*Math.sin(v*Math.PI)),.118+Math.cos(a)*.029*v,Math.sin(a)*.015*v)
      })
    }
    line(this.head,lip,[V(-.025,.067,-.071),V(0,.064,-.084),V(.025,.067,-.071)],.0025)
    grid(this.head,hair,40,16,(u,v)=>{
      const a=u*Math.PI*2,front=Math.cos(a),bottom=.154+.034*front
      const y=THREE.MathUtils.lerp(bottom,.239,v),k=Math.sqrt(Math.max(.001,1-v*v))
      return V(Math.sin(a)*.092*k,y,-Math.cos(a)*.095*k)
    })
    for(let i=0;i<28;i++){
      const a=i/28*Math.PI*2,pts:THREE.Vector3[]=[]
      for(let j=0;j<=5;j++){const t=j/5,b=a+t*.33,k=Math.sqrt(1-t*t*.95)
        pts.push(V(Math.sin(b)*.093*k,THREE.MathUtils.lerp(.157+.034*Math.cos(a),.24,t),-Math.cos(b)*.096*k))}
      line(this.head,hair,pts,.0018)
    }
    for(const s of [-1,1]) {
      this.arms.push(new Sweep(this.upper,jacket))
      this.legs.push(new Sweep(this.root,pants))
      const hand=new THREE.Group();this.upper.add(hand);this.hands.push(hand)
      const palm=new Sweep(hand,skin)
      palm.set([V(0,-.041,.036),V(0,-.015,.012),V(0,.012,0)],[.024,.034,.027],.6)
      for(let f=0;f<4;f++){
        const x=(f-1.5)*.014
        const finger=new Sweep(hand,skin)
        finger.set([V(x,.009,0),V(x,.018,-.017),V(x,-.002,-.027)],[.008,.007,.005])
      }
      const thumb=new Sweep(hand,skin)
      thumb.set([V(s*.023,-.025,.015),V(s*.034,-.002,-.003),V(s*.018,.004,-.020)],[.011,.009,.006])
      const foot=new THREE.Group();this.root.add(foot);this.feet.push(foot)
      grid(foot,shoe,20,16,(u,v)=>{
        const a=u*Math.PI*2,z=THREE.MathUtils.lerp(.055,-.21,v)
        const width=sample([.032,.049,.052,.047,.025],v)
        return V(Math.sin(a)*width,-.045+Math.cos(a)*sample([.035,.06,.045,.03,.018],v),z)
      })
    }
  }
  setCockpit(value:boolean) {this.torso.visible=!value}
  setScale(scale:number) {this.root.scale.setScalar(scale)}
  get scale() {return this.root.scale.x}
  // Wheel targets are in world space; IK is solved in the pelvis frame.
  pose(sit:number,wheel:THREE.Object3D|undefined,grip:number,phase:number,walk:number,lean=0,feetWorld?:THREE.Vector3[],doorHand?:THREE.Vector3,doorReach=0) {
    this.torso.rotation.x=-.045-lean
    this.torso.rotation.z=walk*Math.sin(phase)*.025
    this.head.rotation.y=walk*Math.sin(phase*.5)*.035
    this.root.updateWorldMatrix(true,false)
    const inv=this.root.matrixWorld.clone().invert()
    for(let i=0;i<2;i++){
      const s=i===0?-1:1
      const hip=V(s*.092,0,0),ankle=V(s*.105,THREE.MathUtils.lerp(-.76,-.39,sit),THREE.MathUtils.lerp(walk*Math.sin(phase+i*Math.PI)*.23,-.40,sit))
      ankle.y+=walk*(1-sit)*Math.max(0,Math.cos(phase+i*Math.PI))*.075
      if(feetWorld)ankle.copy(feetWorld[i]).applyMatrix4(inv)
      const knee=twoBone(hip,ankle,V(s*.12,-.32,-.7),.42,.40)
      this.legs[i].set([hip,hip.clone().lerp(knee,.45),knee,knee.clone().lerp(ankle,.55),ankle],[.105,.105,.077,.064,.041],.92)
      this.feet[i].position.copy(ankle);this.feet[i].rotation.x=sit*.12
      const shoulder=V(s*.177,.425,-.077).applyQuaternion(this.torso.quaternion)
      let target=V(s*.19,.02,walk*Math.sin(phase+i*Math.PI)*.18-.015)
      const hand=this.hands[i]
      const neutralQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(.3,0,s*.12))
      hand.quaternion.copy(neutralQ)
      if(wheel&&grip>0){
        wheel.updateWorldMatrix(true,false)
        const wp=V(s*.142,.052,0).applyMatrix4(wheel.matrixWorld).applyMatrix4(inv)
        target.lerp(wp,grip)
        const wq=wheel.getWorldQuaternion(new THREE.Quaternion())
        const rq=this.root.getWorldQuaternion(new THREE.Quaternion()).invert()
        hand.quaternion.slerp(rq.multiply(wq),grip)
      }
      if(i===0&&doorHand&&doorReach>0){
        target.lerp(doorHand.clone().applyMatrix4(inv),doorReach)
        hand.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(.5,0,-.3)),doorReach)
      }
      hand.position.copy(target)
      const wrist=V(0,-.037,.032).applyQuaternion(hand.quaternion).add(target)
      const elbow=twoBone(shoulder,wrist,V(s*.30,.12,.10),.30,.29)
      this.arms[i].set([shoulder,shoulder.clone().lerp(elbow,.45),elbow,elbow.clone().lerp(wrist,.5),wrist],[.070,.065,.052,.049,.037])
    }
  }
}
