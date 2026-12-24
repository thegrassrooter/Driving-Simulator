import * as THREE from 'three'
import type { CarSpec } from '../vehicles/Vehicle'
import type { World } from '../world/World'
import { height, inside } from '../world/terrain'

export interface Input { throttle: boolean; brake: boolean; left: boolean; right: boolean; handbrake: boolean; sport: boolean }
const clamp=THREE.MathUtils.clamp
const approach=(a:number,b:number,k:number,dt:number)=>THREE.MathUtils.damp(a,b,k,dt)

export class DrivingPhysics {
  x=-265; z=105; yaw=0; u=0; lateral=0; yawRate=0; steer=0; rpm=900; gear=1
  roll=0; pitch=0; spin=0; acceleration=0; slip=0
  private shiftTimer=0
  private reverseTimer=0
  reset(world:World, nearX=-265, nearZ=105) {
    let best=Infinity, bx=-265,bz=105,angle=0
    for(const road of world.roads) for(let i=0;i<road.points.length-1;i++) {
      const p=road.points[i],q=road.points[i+1],d=(p.x-nearX)**2+(p.z-nearZ)**2
      if(d<best) {best=d;bx=p.x;bz=p.z;angle=Math.atan2(q.x-p.x,-(q.z-p.z))}
    }
    this.x=bx;this.z=bz;this.yaw=angle;this.u=0;this.lateral=0;this.yawRate=0;this.steer=0
    this.rpm=900;this.gear=1;this.roll=0;this.pitch=0;this.slip=0;this.reverseTimer=0;this.shiftTimer=0
  }
  step(dt:number, input:Input, car:CarSpec, world:World, sensitivity=.65) {
    const speed=Math.abs(this.u)
    const steerMax=.58/(1+speed*.018)
    const target=(Number(input.right)-Number(input.left))*steerMax*Math.min(1.35,sensitivity)
    this.steer=approach(this.steer,target,5+5*sensitivity,dt)
    if(input.brake && speed<.65 && !input.throttle) this.reverseTimer+=dt
    else this.reverseTimer=0
    if(this.reverseTimer>.35) this.gear=-1
    if(input.throttle && this.gear===-1 && speed<1) {this.gear=1;this.reverseTimer=0}
    if(this.gear===0 && input.throttle) this.gear=1
    if(this.gear>0 && speed<.25 && !input.throttle && !input.brake) this.gear=0
    const reverse=this.gear===-1
    const ratios=[0,3.3,2.25,1.65,1.28,1,.79]
    const rpmScale=5650/((car.maxSpeed/3.6)*.79)
    if(!reverse && this.gear>0 && this.shiftTimer<=0) {
      const ratio=ratios[this.gear]||3.3
      const raw=850+speed*ratio*rpmScale
      if(raw>6500 && this.gear<6) {this.gear++;this.shiftTimer=.3}
      else if(raw<2100 && this.gear>1) {this.gear--;this.shiftTimer=.22}
    }
    this.shiftTimer=Math.max(0,this.shiftTimer-dt)
    const ratio=reverse?3.1:ratios[this.gear]||0
    const rpmTarget=clamp(850+speed*ratio*rpmScale+(input.throttle&&speed<2?500:0),850,7200)
    this.rpm=approach(this.rpm,rpmTarget,7,dt)
    const torque=.74+.26*Math.sin(clamp((this.rpm-850)/6500,0,1)*Math.PI)
    let drive=(reverse?-Number(input.brake):Number(input.throttle))*car.acceleration*torque*(input.sport?1.16:1)
    if(this.shiftTimer>0) drive*=.35
    const braking=(!reverse && input.brake)|| (reverse && input.throttle)
    const max=car.maxSpeed/3.6
    const resistance=.12+speed*speed*(car.acceleration*.74-.12)/(max*max)
    const brakeForce=braking?car.brake:input.handbrake?car.brake*.45:0
    const sign=Math.sign(this.u)
    let longitudinal=drive-sign*(resistance+brakeForce)
    if(speed<.3 && !drive) {this.u=0;longitudinal=0}
    if(this.u>=max && longitudinal>0) longitudinal=0
    const wheelbase=car.length*.62, lf=wheelbase*.47, lr=wheelbase-lf
    let lateralAccel=0
    if(speed<3 || reverse) {
      this.yawRate=approach(this.yawRate,this.u*Math.tan(this.steer)/wheelbase,10,dt)
      this.lateral=approach(this.lateral,0,8,dt)
      this.slip=0
    } else {
      const mass=car.mass, g=9.81
      const transfer=clamp(longitudinal*.055,-.22,.22)
      const frontLoad=mass*g*(lr/wheelbase-transfer), rearLoad=mass*g*(lf/wheelbase+transfer)
      const frontSlip=this.steer-Math.atan2(this.lateral+lf*this.yawRate,speed)
      const rearSlip=-Math.atan2(this.lateral-lr*this.yawRate,speed)
      const mu=car.grip*(1+car.aero*speed*speed/1000)
      const f=clamp(65000*frontSlip,-mu*frontLoad,mu*frontLoad)
      const r=clamp(70000*rearSlip,-mu*rearLoad*(input.handbrake?.23:1),mu*rearLoad*(input.handbrake?.23:1))
      lateralAccel=(f+r)/mass
      this.lateral=clamp(this.lateral+(lateralAccel-this.u*this.yawRate)*dt,-speed*.85,speed*.85)
      this.yawRate=clamp(this.yawRate+(lf*f-lr*r)/(mass*wheelbase*wheelbase*.24)*dt,-2.4,2.4)
      this.slip=Math.abs(this.lateral)/Math.max(speed,1)
    }
    const old=this.u
    this.u+= (longitudinal+this.lateral*this.yawRate)*dt
    if(!drive && Math.sign(old)!==Math.sign(this.u)) this.u=0
    this.u=clamp(this.u,-12,max)
    this.acceleration=longitudinal
    this.yaw+=this.yawRate*dt
    const sn=Math.sin(this.yaw),cs=Math.cos(this.yaw)
    let vx=sn*this.u+cs*this.lateral, vz=-cs*this.u+sn*this.lateral
    this.x+=vx*dt; this.z+=vz*dt
    const collide=(nx:number,nz:number,depth:number)=>{
      this.x+=nx*depth;this.z+=nz*depth
      const dot=vx*nx+vz*nz
      if(dot<0) {vx-=1.18*dot*nx;vz-=1.18*dot*nz}
      this.u=vx*sn-vz*cs;this.lateral=vx*cs+vz*sn
      this.yawRate*=.6
    }
    if(!inside(this.x,this.z)) {
      const nx=-this.x/(450*450),nz=-this.z/(365*365),len=Math.hypot(nx,nz)||1
      collide(nx/len,nz/len,Math.max(.1,speed*dt*1.5))
      // Project back inside the coastal boundary.
      const r=Math.sqrt((this.x/450)**2+(this.z/365)**2)
      if(r> .998) {this.x*=.998/r;this.z*=.998/r}
    }
    const radius=car.width*.48
    for(const o of world.drivingObstacles) {
      const dx=this.x-o.x,dz=this.z-o.z,px=clamp(dx,-o.hx,o.hx),pz=clamp(dz,-o.hz,o.hz)
      const ax=dx-px,az=dz-pz,d=Math.hypot(ax,az)
      if(d<radius) {
        if(d>1e-5) collide(ax/d,az/d,radius-d+.01)
        else if(o.hx-Math.abs(dx)<o.hz-Math.abs(dz)) collide(dx<0?-1:1,0,o.hx-Math.abs(dx)+radius)
        else collide(0,dz<0?-1:1,o.hz-Math.abs(dz)+radius)
      }
    }
    for(const b of world.barriers) {
      const dx=this.x-b.x,dz=this.z-b.z
      if(Math.abs(dx)>b.half+radius || Math.abs(dz)>b.half+radius) continue
      const t=clamp(dx*b.dx+dz*b.dz,-b.half,b.half)
      const ax=dx-b.dx*t,az=dz-b.dz*t,d=Math.hypot(ax,az)
      if(d<radius+.12 && d>1e-5) collide(ax/d,az/d,radius+.12-d)
    }
    this.roll=approach(this.roll,clamp(-lateralAccel*.012,-.11,.11),5,dt)
    this.pitch=approach(this.pitch,clamp(-longitudinal*.009,-.075,.075),5,dt)
    this.spin-=this.u*dt/.34
  }
  get y() { return height(this.x,this.z)+.29 }
}
