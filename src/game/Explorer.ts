import * as THREE from 'three'
import type { World } from '../world/World'

export class Explorer {
  x=0;z=0;y=0;yaw=0;pitch=0;bodyYaw=0;speed=0
  step(dt:number,keys:Set<string>,world:World,car:{x:number;z:number;yaw:number;width:number;length:number}) {
    const has=(...codes:string[])=>codes.some(k=>keys.has(k))
    const clear=(x:number,z:number)=>{
      if(!world.canWalk(x,z))return false
      const dx=x-car.x,dz=z-car.z,c=Math.cos(car.yaw),s=Math.sin(car.yaw)
      const side=c*dx+s*dz,forward=s*dx-c*dz
      return Math.abs(side)>car.width/2+.3||Math.abs(forward)>car.length/2+.3
    }
    const f=Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown'))
    const r=Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft'))
    const len=Math.hypot(f,r)||1,speed=has('ShiftLeft','ShiftRight')?6:3.2
    const wishX=(Math.sin(this.yaw)*f+Math.cos(this.yaw)*r)/len
    const wishZ=(-Math.cos(this.yaw)*f+Math.sin(this.yaw)*r)/len
    if(f||r) {
      const desired=Math.atan2(wishX,-wishZ)
      const delta=Math.atan2(Math.sin(desired-this.bodyYaw),Math.cos(desired-this.bodyYaw))
      this.bodyYaw+=THREE.MathUtils.clamp(delta,-9*dt,9*dt)
    }
    const alignment=(f||r)?Math.max(0,Math.cos(Math.atan2(
      Math.sin(Math.atan2(wishX,-wishZ)-this.bodyYaw),Math.cos(Math.atan2(wishX,-wishZ)-this.bodyYaw)))):0
    const dx=Math.sin(this.bodyYaw)*speed*alignment*dt,dz=-Math.cos(this.bodyYaw)*speed*alignment*dt
    const ox=this.x,oz=this.z
    if(clear(this.x+dx,this.z+dz)){this.x+=dx;this.z+=dz}
    this.speed=Math.hypot(this.x-ox,this.z-oz)/Math.max(dt,.001)
    this.y=THREE.MathUtils.damp(this.y,world.walkHeight(this.x,this.z),14,dt)
  }
}
