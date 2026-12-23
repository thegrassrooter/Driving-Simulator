import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { World } from '../world/World'
import { height } from '../world/terrain'
import { CARS, Vehicle } from '../vehicles/Vehicle'
import { DrivingPhysics, type Input } from './DrivingPhysics'
import { EngineAudio } from '../audio/EngineAudio'
import { Interface, type Mode, type Quality } from '../ui/interface'

export class Game {
  private scene=new THREE.Scene()
  private camera=new THREE.PerspectiveCamera(62,1,.06,5500)
  private renderer:THREE.WebGLRenderer
  private composer:EffectComposer
  private bloom:UnrealBloomPass
  private sun:THREE.DirectionalLight
  private world:World
  private vehicle=new Vehicle(CARS[0])
  private physics=new DrivingPhysics()
  private audio=new EngineAudio()
  private ui:Interface
  private mode:Mode='menu'
  private quality:Quality='High'
  private selected=0
  private cockpit=false
  private lights=false
  private keys=new Set<string>()
  private last=0
  private elapsed=0
  private accumulator=0
  private orbit=2.38
  private look=0
  private lookY=0
  private dragging=false
  private pointerX=0
  private pointerY=0
  private camPos=new THREE.Vector3()
  private camTarget=new THREE.Vector3()
  private initialized=false
  private hudTimer=0
  private resizeObserver:ResizeObserver

  constructor(root:HTMLElement) {
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'})
    this.renderer.domElement.className='scene'
    root.appendChild(this.renderer.domElement)
    this.renderer.outputColorSpace=THREE.SRGBColorSpace
    this.renderer.toneMapping=THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure=1.12
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=THREE.PCFShadowMap
    this.scene.add(new THREE.HemisphereLight(0xd0e8ff,0x817660,1.8))
    this.sun=new THREE.DirectionalLight(0xffe4bd,3.1)
    this.sun.castShadow=true
    this.sun.shadow.mapSize.set(2048,2048)
    const sc=this.sun.shadow.camera
    sc.left=sc.bottom=-48;sc.right=sc.top=48;sc.near=1;sc.far=260;sc.updateProjectionMatrix()
    this.sun.shadow.bias=-.0003;this.sun.shadow.normalBias=.035
    this.scene.add(this.sun,this.sun.target)
    this.makeEnvironment()
    this.world=new World(this.scene)
    this.scene.add(this.vehicle.root,this.camera)
    this.camera.add(this.vehicle.cockpit)
    this.composer=new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.scene,this.camera))
    this.bloom=new UnrealBloomPass(new THREE.Vector2(1,1),.28,.45,.9)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    const uiRoot=document.createElement('div')
    uiRoot.style.cssText='position:absolute;inset:0;pointer-events:none'
    root.appendChild(uiRoot)
    // The overlay owns pointer events; the canvas remains available for camera dragging.
    uiRoot.className='ui-root'
    this.ui=new Interface(uiRoot,this.world.roads,{
      drive:()=>this.drive(),resume:()=>this.drive(),menu:()=>this.menu(),
      select:i=>this.select(i),quality:q=>this.setQuality(q),
      sound:()=>this.audio.toggle(),panel:()=>{}
    })
    uiRoot.addEventListener('togglecamera',()=>this.toggleCamera())
    uiRoot.addEventListener('pausegame',()=>this.pause())
    let q:Quality='High'
    try { const stored=localStorage.getItem('ds-quality'); if(stored==='Low'||stored==='Medium'||stored==='High') q=stored } catch {}
    this.setQuality(q)
    this.resizeObserver=new ResizeObserver(()=>this.resize())
    this.resizeObserver.observe(root)
    this.resize()
    window.addEventListener('keydown',e=>this.key(e,true))
    window.addEventListener('keyup',e=>this.key(e,false))
    window.addEventListener('blur',()=>{this.keys.clear();this.dragging=false;if(this.mode==='driving')this.pause()})
    const canvas=this.renderer.domElement
    canvas.addEventListener('pointerdown',e=>{
      if(this.mode==='paused'||this.ui.activePanel) return
      this.dragging=true;this.pointerX=e.clientX;this.pointerY=e.clientY;canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove',e=>{
      if(!this.dragging)return
      const dx=e.clientX-this.pointerX,dy=e.clientY-this.pointerY
      if(this.mode==='menu') this.orbit-=dx*.006
      else this.look=THREE.MathUtils.clamp(this.look-dx*.008,-1.8,1.8)
      this.lookY=THREE.MathUtils.clamp(this.lookY+dy*.006,-.5,.8)
      this.pointerX=e.clientX;this.pointerY=e.clientY
    })
    canvas.addEventListener('pointerup',()=>this.dragging=false)
    canvas.addEventListener('pointercancel',()=>this.dragging=false)
    requestAnimationFrame(t=>this.frame(t))
  }
  private makeEnvironment() {
    const w=256,h=128,data=new Float32Array(w*h*4)
    const sun=new THREE.Vector3(-.5,.65,-.5).normalize()
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const phi=(y+.5)/h*Math.PI,theta=(x+.5)/w*Math.PI*2
      const d=new THREE.Vector3(-Math.sin(phi)*Math.cos(theta),Math.cos(phi),Math.sin(phi)*Math.sin(theta))
      const a=Math.max(0,d.y),s=Math.pow(Math.max(0,d.dot(sun)),400)*12,k=(y*w+x)*4
      data[k]=(.45*(1-a)+.12*a)*(d.y<0?.35:1)+s
      data[k+1]=(.62*(1-a)+.32*a)*(d.y<0?.3:1)+s*.8
      data[k+2]=(.7*(1-a)+.55*a)*(d.y<0?.25:1)+s*.55
      data[k+3]=1
    }
    const tex=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.FloatType)
    tex.mapping=THREE.EquirectangularReflectionMapping;tex.needsUpdate=true
    const pmrem=new THREE.PMREMGenerator(this.renderer)
    this.scene.environment=pmrem.fromEquirectangular(tex).texture
    this.scene.environmentIntensity=.72
    tex.dispose();pmrem.dispose()
  }
  private select(i:number) {
    if(i===this.selected)return
    this.camera.remove(this.vehicle.cockpit)
    this.scene.remove(this.vehicle.root)
    this.vehicle.root.traverse(o=>{
      if(o instanceof THREE.Mesh) o.geometry.dispose()
    })
    this.selected=i;this.vehicle=new Vehicle(CARS[i])
    this.scene.add(this.vehicle.root);this.camera.add(this.vehicle.cockpit)
    this.ui.setCar(i)
  }
  private setQuality(q:Quality) {
    this.quality=q
    this.renderer.shadowMap.enabled=q!=='Low'
    const size=q==='High'?2048:1024
    if(this.sun.shadow.mapSize.x!==size) {
      this.sun.shadow.map?.dispose();this.sun.shadow.map=null
      this.sun.shadow.mapSize.set(size,size)
    }
    this.bloom.enabled=q==='High'
    this.ui?.setQuality(q)
    try {localStorage.setItem('ds-quality',q)} catch {}
    this.resize()
  }
  private resize() {
    const w=window.innerWidth,h=window.innerHeight
    const ratio=Math.min(window.devicePixelRatio,this.quality==='High'?1.75:this.quality==='Medium'?1.25:1)
    this.renderer.setPixelRatio(ratio);this.renderer.setSize(w,h)
    this.composer.setPixelRatio(ratio);this.composer.setSize(w,h)
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
  }
  private drive() {
    this.mode='driving';this.ui.setMode(this.mode);this.keys.clear();this.initialized=false
    this.look=0;this.lookY=0
    void this.audio.start().catch(()=>{})
  }
  private pause() {
    if(this.mode!=='driving')return
    this.mode='paused';this.keys.clear();this.ui.setMode(this.mode)
  }
  private menu() {
    this.mode='menu';this.keys.clear();this.cockpit=false;this.look=0;this.lookY=0
    this.physics.reset(this.world)
    this.ui.setMode(this.mode);this.ui.open(null);this.initialized=false
  }
  private toggleCamera() {
    if(this.mode!=='driving')return
    this.cockpit=!this.cockpit;this.look=0;this.lookY=0;this.initialized=false
  }
  private key(e:KeyboardEvent,down:boolean) {
    const k=e.code
    if(this.mode==='driving' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'].includes(k)) e.preventDefault()
    if(!down) {this.keys.delete(k);return}
    this.keys.add(k)
    if(e.repeat)return
    if(k==='Escape') {
      if(this.ui.activePanel) this.ui.open(null)
      else if(this.mode==='driving') this.pause()
      else if(this.mode==='paused') this.drive()
    }
    if(this.mode!=='driving')return
    if(k==='KeyC')this.toggleCamera()
    if(k==='KeyL')this.lights=!this.lights
    if(k==='KeyR') {this.physics.reset(this.world,this.physics.x,this.physics.z);this.initialized=false}
  }
  private input():Input {
    const has=(...k:string[])=>k.some(v=>this.keys.has(v))
    return {throttle:has('KeyW','ArrowUp'),brake:has('KeyS','ArrowDown'),left:has('KeyA','ArrowLeft'),
      right:has('KeyD','ArrowRight'),handbrake:has('Space'),sport:has('ShiftLeft','ShiftRight')}
  }
  private cameraUpdate(dt:number) {
    const p=this.physics, car=this.vehicle, speed=Math.abs(p.u)
    const pos=car.root.position
    let desired:THREE.Vector3, target:THREE.Vector3
    if(this.mode==='menu') {
      this.orbit+=dt*.075
      const r=7.4, a=this.orbit
      desired=new THREE.Vector3(pos.x+Math.sin(a)*r,pos.y+2.15+this.lookY*3,pos.z+Math.cos(a)*r)
      const right=new THREE.Vector3(Math.cos(a),0,-Math.sin(a))
      target=pos.clone().addScaledVector(right,-1.45).add(new THREE.Vector3(0,.73,0))
      this.camera.fov=48
    } else if(this.cockpit) {
      const yaw=p.yaw, f=new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw)),right=new THREE.Vector3(Math.cos(yaw),0,Math.sin(yaw))
      desired=pos.clone().addScaledVector(right,-.35).addScaledVector(f,.12).add(new THREE.Vector3(0,car.spec.height*.79,0))
      const a=yaw-this.look
      target=desired.clone().add(new THREE.Vector3(Math.sin(a),this.lookY,-Math.cos(a)).multiplyScalar(10))
      this.camera.fov=70
    } else {
      const a=p.yaw+this.look, f=new THREE.Vector3(Math.sin(a),0,-Math.cos(a))
      desired=pos.clone().addScaledVector(f,-(6.3+speed*.075)).add(new THREE.Vector3(0,2.55+speed*.012+this.lookY*3,0))
      desired.y=Math.max(desired.y,height(desired.x,desired.z)+1)
      target=pos.clone().addScaledVector(f,2.4+speed*.045).add(new THREE.Vector3(0,.72,0))
      this.camera.fov=62+Math.min(speed*.13,12)
    }
    if(!this.initialized || this.mode==='menu'||this.cockpit) {this.camPos.copy(desired);this.camTarget.copy(target);this.initialized=true}
    else {this.camPos.lerp(desired,1-Math.exp(-5*dt));this.camTarget.lerp(target,1-Math.exp(-7*dt))}
    this.camera.position.copy(this.camPos);this.camera.lookAt(this.camTarget);this.camera.updateProjectionMatrix()
  }
  private frame(t:number) {
    const dt=this.last?Math.min((t-this.last)/1000,.08):1/60
    this.last=t;this.elapsed+=dt
    const input=this.input()
    if(this.mode==='driving') {
      this.accumulator+=dt
      while(this.accumulator>=1/120) {this.physics.step(1/120,input,CARS[this.selected],this.world);this.accumulator-=1/120}
    } else this.accumulator=0
    const p=this.physics,car=this.vehicle
    car.root.position.set(p.x,p.y,p.z);car.root.rotation.y=-p.yaw
    car.animate(-p.steer,p.roll,p.pitch,p.spin,input.brake,this.lights)
    car.gaugeNeedle.rotation.z=2.4-p.rpm/7200*4.8
    car.cockpit.visible=this.mode!=='menu'&&this.cockpit
    car.root.visible=!(this.mode!=='menu'&&this.cockpit)
    this.camera.remove(car.cockpit) // Reattach after root visibility changes; cockpit is camera local.
    this.camera.add(car.cockpit)
    this.world.update(this.elapsed)
    this.sun.position.set(p.x-65,p.y+90,p.z-65)
    this.sun.target.position.set(p.x,p.y,p.z)
    this.cameraUpdate(dt)
    this.audio.update(p.rpm,input.throttle,this.mode==='driving')
    if(this.mode==='driving' && (this.hudTimer+=dt)>.09) {this.ui.update(p);this.hudTimer=0}
    if(this.quality==='High') this.composer.render()
    else this.renderer.render(this.scene,this.camera)
    requestAnimationFrame(n=>this.frame(n))
  }
}
