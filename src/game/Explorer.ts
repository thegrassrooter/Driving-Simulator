import * as THREE from 'three'
import type { World } from '../world/World'
import { inside } from '../world/terrain'

export class Explorer {
  x=0;z=0;y=0;yaw=0;pitch=0
  private clear(x:number,z:number,world:World) {
    const r=.32
    if(!inside(x,z))return false
    return !world.obstacles.some(o=>{
      const dx=x-THREE.MathUtils.clamp(x,o.x-o.hx,o.x+o.hx)
      const dz=z-THREE.MathUtils.clamp(z,o.z-o.hz,o.z+o.hz)
      return dx*dx+dz*dz<r*r
    })
  }
  exit(x:number,z:number,yaw:number,world:World) {
    const sn=Math.sin(yaw),cs=Math.cos(yaw)
    for(const [side,forward] of [[-2.1,0],[2.1,0],[-2.1,-1],[2.1,-1],[0,-3.5],[0,3.5]]) {
      const px=x+cs*side+sn*forward,pz=z+sn*side-cs*forward
      if(this.clear(px,pz,world)) {
        this.x=px;this.z=pz;this.y=world.walkHeight(px,pz);this.yaw=yaw;this.pitch=0
        return true
      }
    }
    return false
  }
  step(dt:number,keys:Set<string>,world:World) {
    const has=(...codes:string[])=>codes.some(k=>keys.has(k))
    const f=Number(has('KeyW','ArrowUp'))-Number(has('KeyS','ArrowDown'))
    const r=Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft'))
    const len=Math.hypot(f,r)||1,speed=has('ShiftLeft','ShiftRight')?6:3.2
    const dx=(Math.sin(this.yaw)*f+Math.cos(this.yaw)*r)/len*speed*dt
    const dz=(-Math.cos(this.yaw)*f+Math.sin(this.yaw)*r)/len*speed*dt
    // Separate axes allow sliding along walls and through open doorways.
    if(this.clear(this.x+dx,this.z,world))this.x+=dx
    if(this.clear(this.x,this.z+dz,world))this.z+=dz
    this.y=THREE.MathUtils.damp(this.y,world.walkHeight(this.x,this.z),14,dt)
  }
}
