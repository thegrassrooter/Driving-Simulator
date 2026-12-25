import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { World } from '../world/World'
import { height } from '../world/terrain'
import { CARS, Vehicle, type SignalMode } from '../vehicles/Vehicle'
import { DrivingPhysics, type Input } from './DrivingPhysics'
import { Explorer } from './Explorer'
import { DriverMotion } from './DriverMotion'
import { Navigation } from './Navigation'
import { Race } from './Race'
import { WASH, type Ride } from '../world/Archipelago'
import { EngineAudio } from '../audio/EngineAudio'
import { Interface, type Mode, type Quality, type Sensitivity, type SensitivityKey } from '../ui/interface'

export class Game {
  private scene=new THREE.Scene()
  private camera=new THREE.PerspectiveCamera(62,1,.06,5500)
  private rearCamera=new THREE.PerspectiveCamera(48,256/96,.12,1600)
  private rearTarget=new THREE.WebGLRenderTarget(256,96)
  private lastMirror=-1
  private renderer:THREE.WebGLRenderer
  private composer:EffectComposer
  private bloom:UnrealBloomPass
  private sun:THREE.DirectionalLight
  private world:World
  private navigation:Navigation
  private race:Race
  private ride:Ride|null=null
  private rideTime=0
  private dirt=.12
  private washing=false
  private vehicle=new Vehicle(CARS[0])
  private physics=new DrivingPhysics()
  private explorer=new Explorer()
  private motion=new DriverMotion(this.scene)
  private exploring=false
  private audio=new EngineAudio()
  private ui:Interface
  private mode:Mode='menu'
  private quality:Quality='High'
  private selected=0
  private cockpit=false
  private lights=false
  private signal:SignalMode='off'
  private sensitivity:Sensitivity={steering:.65,look:.75}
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
    this.navigation=new Navigation(this.world)
    this.race=new Race(this.world)
    this.scene.add(this.vehicle.root,this.camera)
    this.bindMirrors()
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
    this.ui=new Interface(uiRoot,this.world.roads,this.world.landmarks,{
      drive:()=>this.drive(),resume:()=>this.drive(),menu:()=>this.menu(),
      select:i=>this.select(i),quality:q=>this.setQuality(q),
      sensitivity:(key,value)=>this.setSensitivity(key,value),signal:s=>this.toggleSignal(s),
      navigate:i=>{
        const ok=this.navigation.setDestination(this.world.landmarks[i])
        this.navigation.update(this.physics)
        this.ui.setRoute(this.navigation.route)
        if(!ok&&i>=0)this.ui.notice('No accessible parking route found.')
        return ok
      },
      sound:()=>this.audio.toggle(),panel:()=>{this.keys.clear()}
    })
    uiRoot.addEventListener('togglecamera',()=>this.toggleCamera())
    uiRoot.addEventListener('toggleheadlights',()=>this.toggleHeadlights())
    uiRoot.addEventListener('pausegame',()=>this.pause())
    uiRoot.addEventListener('interactgame',()=>this.interact())
    uiRoot.addEventListener('racegame',()=>this.toggleRace())
    uiRoot.addEventListener('activitygame',()=>this.interactActivity())
    let q:Quality='High'
    try {
      const stored=localStorage.getItem('ds-quality'); if(stored==='Low'||stored==='Medium'||stored==='High') q=stored
      const saved=JSON.parse(localStorage.getItem('ds-sensitivity')??'{}') as Partial<Sensitivity>
      for(const key of ['steering','look'] as SensitivityKey[])
        if(typeof saved[key]==='number'&&Number.isFinite(saved[key]))this.sensitivity[key]=THREE.MathUtils.clamp(saved[key]!, .25,1.5)
    } catch {}
    this.ui.setSensitivity(this.sensitivity)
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
      if(this.mode==='driving'&&this.exploring) {
        this.explorer.yaw+=dx*.0045*this.sensitivity.look
        this.explorer.pitch=THREE.MathUtils.clamp(this.explorer.pitch-dy*.0045*this.sensitivity.look,-1.35,1.35)
      } else {
        if(this.mode==='menu') this.orbit-=dx*.006*this.sensitivity.look
        else this.look=THREE.MathUtils.clamp(this.look+dx*.006*this.sensitivity.look,-1.8,1.8)
        this.lookY=THREE.MathUtils.clamp(this.lookY-dy*.0045*this.sensitivity.look,-.5,.8)
      }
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
    this.scene.remove(this.vehicle.root)
    this.vehicle.root.traverse(o=>{
      if(o instanceof THREE.Mesh) o.geometry.dispose()
    })
    this.selected=i;this.vehicle=new Vehicle(CARS[i]);this.motion.reset()
    this.scene.add(this.vehicle.root)
    this.bindMirrors()
    this.ui.setCar(i)
  }
  private bindMirrors() {
    this.rearTarget.texture.repeat.x=-1
    this.rearTarget.texture.offset.x=1
    this.vehicle.mirrorMaterial.map=this.rearTarget.texture
    this.vehicle.mirrorMaterial.needsUpdate=true
    this.lastMirror=-1
  }
  private updateMirrors() {
    if(this.mode==='menu'||!this.cockpit||this.exploring||this.elapsed-this.lastMirror<.2)return
    this.lastMirror=this.elapsed
    const car=this.vehicle, q=car.root.quaternion
    this.rearCamera.position.copy(new THREE.Vector3(0,car.spec.height*.83,0).applyQuaternion(q).add(car.root.position))
    this.rearCamera.up.set(0,1,0).applyQuaternion(q)
    this.rearCamera.lookAt(new THREE.Vector3(0,car.spec.height*.83,20).applyQuaternion(q).add(car.root.position))
    const target=this.renderer.getRenderTarget(), shadows=this.renderer.shadowMap.autoUpdate
    car.root.visible=false;this.renderer.shadowMap.autoUpdate=false
    this.renderer.setRenderTarget(this.rearTarget);this.renderer.render(this.scene,this.rearCamera)
    this.renderer.setRenderTarget(target);this.renderer.shadowMap.autoUpdate=shadows;car.root.visible=true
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
  private setSensitivity(key:SensitivityKey,value:number) {
    this.sensitivity[key]=THREE.MathUtils.clamp(value,.25,1.5)
    try {localStorage.setItem('ds-sensitivity',JSON.stringify(this.sensitivity))} catch {}
  }
  private toggleSignal(s:Exclude<SignalMode,'off'>) {
    if(this.mode!=='driving'||this.exploring)return
    this.signal=this.signal===s?'off':s
    this.ui.setSignal(this.signal)
  }
  private nearbyRide() {
    return this.world.rides.find(r=>Math.hypot(r.board.x-this.explorer.x,r.board.z-this.explorer.z)<5)
  }
  private interactActivity() {
    if(this.mode!=='driving'||this.ui.activePanel||!this.exploring)return
    if(this.ride){this.ride=null;this.rideTime=0;return}
    const r=this.nearbyRide()
    if(r){this.ride=r;this.rideTime=0;this.keys.clear()}
  }
  private toggleRace() {
    if(this.mode!=='driving'||this.exploring||this.motion.transitioning)return
    this.race.toggle(this.physics)
    if(this.race.message)this.ui.notice(this.race.message)
  }
  private toggleHeadlights() {
    if(this.mode!=='driving'||this.exploring)return
    this.lights=!this.lights
    this.ui.setHeadlights(this.lights)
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
    this.motion.reset();this.vehicle.door.rotation.y=0
    this.navigation.clear();this.ui.setRoute(null);this.race.reset();this.ride=null;this.rideTime=0
    this.exploring=false;this.ui.setExploring(false)
    this.signal='off';this.lights=false;this.ui.setSignal('off');this.ui.setHeadlights(false)
    this.physics.reset(this.world)
    this.ui.setMode(this.mode);this.ui.open(null);this.initialized=false
  }
  private toggleCamera() {
    if(this.mode!=='driving'||this.exploring)return
    this.cockpit=!this.cockpit;this.look=0;this.lookY=0;this.initialized=false
  }
  private interact() {
    if(this.mode!=='driving'||this.ui.activePanel||this.motion.transitioning||this.ride)return
    const p=this.physics
    if(this.motion.state==='walking') {
      if(!this.motion.beginEnter(this.vehicle,this.world,p.yaw,this.explorer)) {
        this.ui.notice('Move to the driver’s door to enter.');return
      }
    } else {
      if(Math.abs(p.u)>1.5) {this.ui.notice('Stop the car before exiting.');return}
      if(!this.motion.beginExit(this.vehicle,this.world,p.yaw)) {this.ui.notice('No room to open the driver’s door.');return}
      p.u=0;p.lateral=0;p.yawRate=0
    }
    this.keys.clear();this.initialized=false
  }
  private key(e:KeyboardEvent,down:boolean) {
    const k=e.code
    if(!down) {this.keys.delete(k);return}
    if(this.ui.activePanel) {
      if(!e.repeat&&(k==='Escape'||k==='KeyM'))this.ui.open(null)
      return
    }
    if(this.mode==='driving' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'].includes(k)) e.preventDefault()
    this.keys.add(k)
    if(e.repeat)return
    if(k==='Escape') {
      if(this.ui.activePanel) this.ui.open(null)
      else if(this.mode==='driving') this.pause()
      else if(this.mode==='paused') this.drive()
    }
    if(this.mode!=='driving')return
    if(k==='KeyP')this.interact()
    if(k==='KeyE')this.interactActivity()
    if(k==='KeyM')this.ui.openAtlas()
    if(k==='KeyT')this.toggleRace()
    if(k==='KeyV')this.toggleCamera()
    if(k==='KeyZ')this.toggleSignal('left')
    if(k==='KeyX')this.toggleSignal('hazard')
    if(k==='KeyC')this.toggleSignal('right')
    if(k==='KeyL')this.toggleHeadlights()
    if(k==='KeyR'&&!this.exploring) {this.physics.reset(this.world,this.physics.x,this.physics.z);this.initialized=false}
  }
  private input():Input {
    const has=(...k:string[])=>k.some(v=>this.keys.has(v))
    return {throttle:has('KeyW','ArrowUp'),brake:has('KeyS','ArrowDown'),left:has('KeyA','ArrowLeft'),
      right:has('KeyD','ArrowRight'),handbrake:has('Space'),sport:has('ShiftLeft','ShiftRight')}
  }
  private cameraUpdate(dt:number) {
    const p=this.physics, car=this.vehicle, speed=Math.abs(p.u)
    const pos=car.root.position
    if(this.mode!=='menu'&&this.ride){
      const view=this.ride.camera(this.rideTime)
      this.camera.position.copy(view.position);this.camera.up.set(0,1,0);this.camera.lookAt(view.target)
      this.camera.fov=65;this.camera.updateProjectionMatrix();this.initialized=false;return
    }
    if(this.mode!=='menu'&&(this.motion.transitioning||this.exploring)) {
      const driver=this.motion.driver.root
      let desired:THREE.Vector3,target:THREE.Vector3
      if(this.motion.transitioning) {
        desired=car.body.localToWorld(new THREE.Vector3(-car.spec.width/2-3,1.65,car.spec.length*.55))
        target=driver.position.clone().add(new THREE.Vector3(0,.25*car.driverScale,0))
      } else {
        const f=this.explorer,forward=new THREE.Vector3(Math.sin(f.yaw),0,-Math.cos(f.yaw))
        target=driver.position.clone().addScaledVector(forward,.65).add(new THREE.Vector3(0,.40*car.driverScale+Math.sin(f.pitch)*1.8,0))
        desired=driver.position.clone().addScaledVector(forward,-3.3*Math.cos(f.pitch)).add(new THREE.Vector3(0,.65-Math.sin(f.pitch)*2,0))
        desired.y=Math.max(desired.y,height(desired.x,desired.z)+.4)
      }
      if(!this.initialized){this.camPos.copy(this.camera.position);this.camTarget.copy(target);this.initialized=true}
      this.camPos.lerp(desired,1-Math.exp(-6*dt));this.camTarget.lerp(target,1-Math.exp(-8*dt))
      this.camera.position.copy(this.camPos);this.camera.up.set(0,1,0);this.camera.lookAt(this.camTarget)
      this.camera.fov=60;this.camera.updateProjectionMatrix();return
    }
    if(this.mode!=='menu' && this.cockpit) {
      // The camera sits inside the actual furnished cabin.
      const q=car.body.getWorldQuaternion(new THREE.Quaternion())
      this.camera.position.copy(car.body.localToWorld(car.seatAnchor.clone().add(new THREE.Vector3(0,.68*car.driverScale,-.12*car.driverScale))))
      const direction=new THREE.Vector3(Math.sin(this.look),this.lookY,-Math.cos(this.look)).applyQuaternion(q)
      this.camera.up.set(0,1,0).applyQuaternion(q)
      this.camera.lookAt(this.camera.position.clone().add(direction))
      this.camera.fov=68;this.camera.updateProjectionMatrix()
      this.initialized=false
      return
    }
    this.camera.up.set(0,1,0)
    let desired:THREE.Vector3, target:THREE.Vector3
    if(this.mode==='menu') {
      this.orbit+=dt*.075
      const r=7.4, a=this.orbit
      desired=new THREE.Vector3(pos.x+Math.sin(a)*r,pos.y+2.15+this.lookY*3,pos.z+Math.cos(a)*r)
      const right=new THREE.Vector3(Math.cos(a),0,-Math.sin(a))
      target=pos.clone().addScaledVector(right,-1.45).add(new THREE.Vector3(0,.73,0))
      this.camera.fov=48
    } else {
      const a=p.yaw+this.look, f=new THREE.Vector3(Math.sin(a),0,-Math.cos(a))
      desired=pos.clone().addScaledVector(f,-(6.3+speed*.075)).add(new THREE.Vector3(0,2.55+speed*.012+this.lookY*3,0))
      desired.y-=this.lookY*6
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
    if(this.mode==='driving'&&!this.ui.activePanel&&!this.ride&&this.motion.state==='walking') {
      this.explorer.step(dt,this.keys,this.world,{x:this.physics.x,z:this.physics.z,yaw:this.physics.yaw,width:this.vehicle.spec.width,length:this.vehicle.spec.length})
    } else if(this.mode==='driving'&&!this.ui.activePanel&&this.motion.state==='seated') {
      this.accumulator+=dt
      while(this.accumulator>=1/120) {this.physics.step(1/120,input,CARS[this.selected],this.world,this.sensitivity.steering);this.accumulator-=1/120}
    } else this.accumulator=0
    const p=this.physics,car=this.vehicle
    car.ground(p.x,p.z,p.yaw,(x,z)=>this.world.network.ground(x,z))
    car.animate(p.steer,p.roll,p.pitch,p.spin,input.brake,this.lights,p.rpm,p.u,dt,this.signal,Math.floor(this.elapsed*2)%2===0)
    this.motion.update(this.mode==='paused'?0:dt,car,this.world,p.yaw,this.explorer,this.keys,this.mode!=='menu'&&this.cockpit)
    const walking=this.motion.state==='walking'
    if(walking!==this.exploring){this.exploring=walking;this.ui.setExploring(walking);this.initialized=false}
    if(this.mode==='driving'&&!walking){
      const old=this.navigation.route
      this.navigation.update(p)
      if(old!==this.navigation.route)this.ui.setRoute(this.navigation.route)
    }
    if(this.mode==='driving'&&!this.ui.activePanel&&!walking&&!this.motion.transitioning) {
      this.race.update(dt,p)
      const pit=this.world.network.hits(p.x,p.z).find(h=>h.road===15)
      const track=this.world.network.hits(p.x,p.z).find(h=>h.road===14)
      if(pit&&pit.distance<pit.half&&(!track||pit.distance<track.distance))p.u=THREE.MathUtils.clamp(p.u,-16.7,16.7)
    }
    if(this.ride&&this.mode==='driving'&&!this.ui.activePanel){
      this.rideTime+=dt
      if(this.rideTime>=this.ride.duration){this.ride=null;this.rideTime=0}
    }
    const inWash=Math.abs(p.x-WASH.x)<10&&Math.abs(p.z-WASH.z)<4.5
    this.washing=inWash&&!walking&&!this.motion.transitioning&&this.mode==='driving'
    if(this.mode==='driving'&&!walking&&!this.motion.transitioning){
      if(this.washing) this.dirt=Math.max(0,this.dirt-dt*.45)
      else {
        const offroad=this.world.network.field(p.x,p.z)>3
        const dust=p.x>1700&&p.z>400?.0012:offroad?.0015:.00012
        this.dirt=Math.min(1,this.dirt+Math.abs(p.u)*dt*dust)
      }
      car.setDirt(this.dirt)
    }
    this.world.update(this.elapsed,this.washing)
    const rideNear=walking?this.nearbyRide():undefined
    this.ui.setActivity(this.ride?this.ride.name+' · E leave ride':rideNear?rideNear.name+' · E ride':
      this.washing?'Car wash · '+Math.round((1-this.dirt)*100)+'% clean · Drive slowly':'')
    this.sun.position.set(p.x-65,car.root.position.y+90,p.z-65)
    this.sun.target.position.copy(car.root.position)
    this.cameraUpdate(dt)
    this.updateMirrors()
    this.audio.update(p.rpm,input.throttle,this.mode==='driving'&&!this.exploring)
    if(this.mode==='driving' && (this.hudTimer+=dt)>.09) {this.ui.update(p,this.exploring?this.explorer:undefined);this.ui.setRace(this.exploring?'':this.race.status(p));this.hudTimer=0}
    if(this.quality==='High') this.composer.render()
    else this.renderer.render(this.scene,this.camera)
    requestAnimationFrame(n=>this.frame(n))
  }
}
