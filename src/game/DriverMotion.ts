import * as THREE from 'three'
import { Driver } from '../vehicles/Driver'
import type { Vehicle } from '../vehicles/Vehicle'
import type { Explorer } from './Explorer'
import type { World } from '../world/World'

type State='seated'|'exiting'|'walking'|'entering'
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z)
const smooth=(a:number,b:number,t:number)=>THREE.MathUtils.smoothstep(t,a,b)
export class DriverMotion {
  readonly driver=new Driver()
  state:State='seated'
  private time=0
  private phase=0
  private door=0
  private seat=V()
  private outside=V()
  private approach=V()
  private seatQ=new THREE.Quaternion()
  private outQ=new THREE.Quaternion()
  private approachQ=new THREE.Quaternion()
  private walkAmount=0
  constructor(scene:THREE.Scene) {scene.add(this.driver.root)}
  get transitioning(){return this.state==='exiting'||this.state==='entering'}
  reset(){this.state='seated';this.time=0;this.door=0;this.walkAmount=0}
  private anchors(car:Vehicle,world:World,yaw:number) {
    car.body.updateWorldMatrix(true,false)
    this.seat.copy(car.body.localToWorld(car.seatAnchor.clone()))
    this.seatQ.copy(car.body.getWorldQuaternion(new THREE.Quaternion()))
    this.outside.copy(car.body.localToWorld(car.exitAnchor.clone()))
    this.outside.y=world.walkHeight(this.outside.x,this.outside.z)+.85*car.driverScale
    this.outQ.setFromAxisAngle(V(0,1,0),-yaw+Math.PI/2)
  }
  beginExit(car:Vehicle,world:World,yaw:number) {
    if(this.state!=='seated')return false
    this.anchors(car,world,yaw)
    if(!worldWalkClear(this.outside.x,this.outside.z,world))return false
    // Check the door's swing and the space needed to step out.
    for(let i=1;i<=6;i++){
      const a=-1.15*i/6,hinge=car.door.position
      for(const d of [.3,.7,1.1]){
        const q=V(0,0,d).applyAxisAngle(V(0,1,0),a).add(hinge)
        car.body.localToWorld(q)
        if(!worldWalkClear(q.x,q.z,world,.12))return false
      }
    }
    this.state='exiting';this.time=0;return true
  }
  beginEnter(car:Vehicle,world:World,yaw:number,explorer:Explorer) {
    if(this.state!=='walking')return false
    this.anchors(car,world,yaw)
    if(Math.hypot(explorer.x-this.outside.x,explorer.z-this.outside.z)>2.5)return false
    const local=car.body.worldToLocal(V(explorer.x,explorer.y,explorer.z))
    if(local.x> -car.spec.width/2+.15)return false
    this.approach.copy(this.driver.root.position)
    this.approachQ.copy(this.driver.root.quaternion)
    for(let i=0;i<=10;i++){
      const p=this.approach.clone().lerp(this.outside,i/10)
      if(!worldWalkClear(p.x,p.z,world))return false
    }
    this.state='entering';this.time=0;return true
  }
  update(dt:number,car:Vehicle,world:World,yaw:number,explorer:Explorer,keys:Set<string>,cockpit:boolean) {
    this.driver.setScale(car.driverScale)
    let sit=1,grip=1,lean=0,walk=0
    let feet:THREE.Vector3[]|undefined,doorHand:THREE.Vector3|undefined,doorReach=0
    if(this.state==='seated') {
      this.anchors(car,world,yaw)
      this.driver.root.position.copy(this.seat);this.driver.root.quaternion.copy(this.seatQ)
      this.door=0
    } else if(this.state==='walking') {
      const moving=explorer.speed>.12
      this.walkAmount=THREE.MathUtils.damp(this.walkAmount,moving?Math.min(1,explorer.speed/2.8):0,10,dt)
      this.phase+=dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?11:8)*this.walkAmount
      this.driver.root.position.set(explorer.x,explorer.y+.85*car.driverScale,explorer.z)
      this.driver.root.rotation.set(0,-explorer.bodyYaw,0)
      sit=grip=0;walk=this.walkAmount;this.door=0
    } else {
      this.time+=dt
      this.anchors(car,world,yaw)
      const entering=this.state==='entering',duration=entering?3.2:2.6,t=Math.min(1,this.time/duration)
      if(entering&&t<.22){
        const a=smooth(0,.22,t)
        this.driver.root.position.copy(this.approach).lerp(this.outside,a)
        this.driver.root.quaternion.copy(this.approachQ).slerp(this.outQ,a)
        this.phase+=dt*8;walk=Math.sin(a*Math.PI);sit=grip=0;this.door=0
      } else {
        const p=entering?1-(t-.22)/.78:t
        const progress=THREE.MathUtils.clamp(p,0,1)
        const move=smooth(.26,.78,progress),rise=smooth(.59,.91,progress)
        this.door=smooth(0,.20,progress)*(1-smooth(.84,1,progress))
        this.driver.root.position.copy(this.seat).lerp(this.outside,move)
        this.driver.root.position.y=THREE.MathUtils.lerp(this.seat.y,this.outside.y,rise)
        this.driver.root.quaternion.copy(this.seatQ).slerp(this.outQ,smooth(.12,.55,progress))
        sit=1-smooth(.48,.90,progress);grip=1-smooth(.08,.43,progress)
        lean=Math.sin(progress*Math.PI)*.38
        // Lift each foot over the sill in sequence, then plant it on the ground.
        // Reverse the same planted steps when entering.
        feet=[-1,1].map((side,i)=>{
          const start=V(side*.105,-.39,-.40).multiplyScalar(car.driverScale).applyQuaternion(this.seatQ).add(this.seat)
          const end=V(side*.105,-.76,0).multiplyScalar(car.driverScale).applyQuaternion(this.outQ).add(this.outside)
          const step=smooth(i===0?.16:.37,i===0?.64:.88,progress)
          const foot=start.lerp(end,step)
          foot.y+=Math.sin(step*Math.PI)*.22*car.driverScale
          return foot
        })
        doorReach=smooth(.01,.13,progress)*(1-smooth(.26,.48,progress))
      }
      if(t>=1){
        if(entering) {this.state='seated';this.door=0;sit=grip=1}
        else {
          this.state='walking';this.door=0
          explorer.x=this.outside.x;explorer.z=this.outside.z
          explorer.y=world.walkHeight(explorer.x,explorer.z);explorer.yaw=yaw-Math.PI/2;explorer.bodyYaw=explorer.yaw;explorer.pitch=0;explorer.speed=0
          sit=grip=0
        }
      }
    }
    car.door.rotation.y=-1.15*this.door
    if(doorReach>0) {
      car.door.updateWorldMatrix(true,false)
      doorHand=car.door.localToWorld(V(-.04,car.seatAnchor.y+.16,.80))
    }
    this.driver.setCockpit(cockpit&&this.state==='seated')
    this.driver.pose(sit,car.steering,grip,this.phase,walk,lean,feet,doorHand,doorReach)
  }
}
function worldWalkClear(x:number,z:number,world:World,r=.32) {
  return world.canWalk(x,z,r)
}
