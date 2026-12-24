import * as THREE from 'three'
import type { World } from '../world/World'

export class Explorer {
  x=0;z=0;y=0;yaw=0;pitch=0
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
    const dx=(Math.sin(this.yaw)*f+Math.cos(this.yaw)*r)/len*speed*dt
    const dz=(-Math.cos(this.yaw)*f+Math.sin(this.yaw)*r)/len*speed*dt
    if(clear(this.x+dx,this.z))this.x+=dx
    if(clear(this.x,this.z+dz))this.z+=dz
    this.y=THREE.MathUtils.damp(this.y,world.walkHeight(this.x,this.z),14,dt)
  }
}
