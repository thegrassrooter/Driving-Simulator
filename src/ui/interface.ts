import { CARS, type CarSpec, type SignalMode } from '../vehicles/Vehicle'
import type { DrivingPhysics } from '../game/DrivingPhysics'
import type { Road } from '../world/terrain'
import { location, ISLAND2, EXTRA_ISLANDS } from '../world/terrain'
import type { Landmark } from '../world/Landmarks'
import type { Explorer } from '../game/Explorer'
import type { Route } from '../game/Navigation'

const icons:Record<string,string>={
  drive:'<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  garage:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M6 20v-7h12v7M8 16h8"/>',
  quality:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  controls:'<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M6 10h1m3 0h1m3 0h1m3 0h1M6 13h1m3 0h1m3 0h1m3 0h1M8 16h8"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  camera:'<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="4"/>',
  headlight:'<path d="M14 5c5 0 8 3 8 7s-3 7-8 7H9V5h5zM2 6l5-2M2 11l5-2M2 16l5-2M2 21l5-2"/>'
}
function icon(name:string) {return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]??''}</svg>`}
const logo=`<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M5 32 16 8h8L13 32H5Zm15 0L31 8h5L25 32h-5Z" fill="currentColor"/><path d="m18 25 3-6h4l-3 6z" fill="currentColor"/></svg>`
export type Mode='menu'|'driving'|'paused'
export type Quality='Low'|'Medium'|'High'
export type Panel='garage'|'quality'|'controls'|'atlas'|'settings'|null
export type SensitivityKey='steering'|'look'
export type Sensitivity=Record<SensitivityKey,number>
export interface Actions {
  navigate:(i:number)=>boolean
  drive:()=>void; resume:()=>void; menu:()=>void; select:(i:number)=>void; quality:(q:Quality)=>void; sound:()=>boolean; panel:(p:Panel)=>void
  sensitivity:(key:SensitivityKey,value:number)=>void; signal:(s:Exclude<SignalMode,'off'>)=>void
}

export class Interface {
  readonly root:HTMLElement
  private menu:HTMLElement
  private hud:HTMLElement
  private modal:HTMLElement
  private pause:HTMLElement
  private map:HTMLCanvasElement
  private panel:Panel=null
  private selected=0
  private quality:Quality='High'
  private soundOn=true
  private roads:Road[]
  private actions:Actions
  private landmarks:Landmark[]
  private waypoint=-1
  private route:Route|null=null
  private exploring=false
  private noticeTimer=0
  private sensitivity:Sensitivity={steering:.65,look:.75}
  constructor(root:HTMLElement, roads:Road[], landmarks:Landmark[], actions:Actions) {
    this.root=root;this.roads=roads;this.landmarks=landmarks;this.actions=actions
    root.innerHTML=`
      <div class="menu-shade"></div>
      <section class="menu-screen">
        <header class="topbar">
          <div class="brand"><span class="brand-mark">${logo}</span><span>GRASSROOTER <b>INTERACTIVE</b></span></div>
          <div class="top-meta"><span class="live-dot"></span> OPEN WORLD <i></i> ISLAND 01</div>
        </header>
        <div class="menu-content">
          <div class="eyebrow"><span class="line"></span> FREE DRIVE EXPERIENCE</div>
          <h1>Driving<br>Simulator<span class="title-dot">.</span></h1>
          <p class="byline">by grassrooter Studios &amp; Eminh</p>
          <button class="primary" data-action="drive"><span class="play-icon">${icon('drive')}</span><span>Drive now</span><span class="primary-arrow">${icon('arrow')}</span></button>
          <div class="menu-options">
            <button data-panel="garage"><span class="option-icon">${icon('garage')}</span><span><b>Vehicle Garage</b><small>Choose your ride</small></span><em>↗</em></button>
            <button data-panel="quality"><span class="option-icon">${icon('quality')}</span><span><b>Graphics Quality</b><small class="quality-label">High</small></span><em>↗</em></button>
            <button data-panel="controls"><span class="option-icon">${icon('controls')}</span><span><b>Controls</b><small>Driving guide</small></span><em>↗</em></button>
            <button data-panel="settings"><span class="option-icon">${icon('quality')}</span><span><b>Settings</b><small>Control sensitivity</small></span><em>↗</em></button>
          </div>
        </div>
        <div class="vehicle-tag"><span class="tag-index">VEHICLE <b class="car-index">01</b> / 05</span><strong class="car-name">Sports Coupe</strong><span class="tag-type">Performance</span></div>
        <footer class="menu-footer"><span>GRASSROOTER STUDIOS <i></i> EMINH</span><span>ISLAND DRIVING EXPERIENCE <i></i> V1.0</span></footer>
      </section>
      <section class="hud hidden">
        <div class="hud-top"><div class="hud-location"><span class="hud-mark">${icon('pin')}</span><span><small>CURRENT LOCATION</small><b class="location-name">Downtown City</b></span></div></div>
        <div class="hud-actions"><button data-panel="atlas" title="Island atlas (M)">M <span>Atlas</span></button><button class="interact-button" data-action="interact">P <span>Exit car</span></button><button data-action="sound" title="Toggle sound">${icon('sound')}</button><button data-action="camera" title="Camera (V)">V <span>Camera</span></button><button data-panel="settings" title="Settings">⚙ <span>Settings</span></button><button data-action="pause">ESC <span>Pause</span></button></div>
        <div class="signal-controls" aria-label="Vehicle lights">
          <button data-signal="left" aria-pressed="false">← <kbd>Z</kbd></button>
          <button data-signal="hazard" aria-label="Hazard lights" aria-pressed="false">△ <kbd>X</kbd></button>
          <button data-signal="right" aria-pressed="false">→ <kbd>C</kbd></button>
          <button class="headlight-toggle" data-action="headlights" title="Headlights (L)" aria-label="Headlights" aria-pressed="false">${icon('headlight')} <span>Headlights</span> <kbd>L</kbd></button>
        </div>
        <div class="map-panel"><div class="map-heading"><span>ISLAND MAP</span><b>N ↑</b></div><canvas width="260" height="220"></canvas></div>
        <div class="instrument"><div class="instrument-top"><span>TRANSMISSION</span><b class="gear">1</b></div>
          <div class="speed"><b>0</b><span>KM/H</span></div><div class="rpm"><div></div></div><div class="rpm-label"><span>ENGINE RPM</span><b>900</b></div>
        </div>
        <button class="activity-readout hidden" data-action="activity"></button>
        <button class="race-readout hidden" data-action="race"></button>
        <div class="waypoint-readout hidden"></div><div class="notice hidden" role="status"></div><div class="foot-hint hidden">W A S D <span>Walk</span> &nbsp; SHIFT <span>Run</span> &nbsp; DRAG <span>Look</span> &nbsp; P <span>Enter car nearby</span></div>
        <div class="hud-hint">P <span>Exit car</span> &nbsp; M <span>Atlas</span> &nbsp; W / S <span>Throttle / brake</span> &nbsp; A / D <span>Steer</span> &nbsp; SPACE <span>Handbrake</span></div>
      </section>
      <div class="modal-wrap hidden"></div>
      <div class="pause-wrap hidden"></div>
    `
    this.menu=root.querySelector('.menu-screen')!;this.hud=root.querySelector('.hud')!
    this.modal=root.querySelector('.modal-wrap')!;this.pause=root.querySelector('.pause-wrap')!
    this.map=root.querySelector('canvas')!
    root.addEventListener('click',e=>{
      const el=(e.target as HTMLElement).closest<HTMLElement>('button')
      if(!el) return
      if(el.dataset.panel) this.open(el.dataset.panel as Panel)
      if(el.dataset.signal) this.actions.signal(el.dataset.signal as Exclude<SignalMode,'off'>)
      if(el.dataset.waypoint!==undefined) {const i=Number(el.dataset.waypoint);this.waypoint=this.actions.navigate(i)?i:-1;this.open(null)}
      if(el.dataset.car!==undefined) {this.actions.select(Number(el.dataset.car));this.setCar(Number(el.dataset.car));this.renderPanel()}
      if(el.dataset.quality) {this.actions.quality(el.dataset.quality as Quality);this.setQuality(el.dataset.quality as Quality);this.renderPanel()}
      switch(el.dataset.action) {
        case 'drive':this.actions.drive();break
        case 'reset-sensitivity':
          for(const key of ['steering','look'] as SensitivityKey[]) {
            const value=key==='steering'?.65:.75
            this.sensitivity[key]=value;this.actions.sensitivity(key,value)
          }
          this.renderPanel();break
        case 'activity':root.dispatchEvent(new CustomEvent('activitygame'));break
        case 'race':root.dispatchEvent(new CustomEvent('racegame'));break
        case 'interact':root.dispatchEvent(new CustomEvent('interactgame'));break
        case 'close':this.open(null);break
        case 'resume':this.actions.resume();break
        case 'menu':this.actions.menu();break
        case 'sound':this.soundOn=this.actions.sound();el.classList.toggle('muted',!this.soundOn);break
        case 'camera':root.dispatchEvent(new CustomEvent('togglecamera'));break
        case 'headlights':root.dispatchEvent(new CustomEvent('toggleheadlights'));break
        case 'pause':root.dispatchEvent(new CustomEvent('pausegame'));break
      }
    })
    root.addEventListener('input',e=>{
      const input=e.target
      if(!(input instanceof HTMLInputElement)||!input.dataset.sensitivity)return
      const key=input.dataset.sensitivity as SensitivityKey,value=Number(input.value)/100
      this.sensitivity[key]=value
      input.parentElement!.querySelector('output')!.textContent=input.value+'%'
      this.actions.sensitivity(key,value)
    })
    this.drawMap()
  }
  get activePanel() {return this.panel}
  open(p:Panel) {this.panel=p;this.actions.panel(p);this.renderPanel()}
  setMode(mode:Mode) {
    this.menu.classList.toggle('hidden',mode!=='menu')
    this.root.querySelector('.menu-shade')!.classList.toggle('hidden',mode!=='menu')
    this.hud.classList.toggle('hidden',mode==='menu')
    this.pause.classList.toggle('hidden',mode!=='paused')
    if(mode==='paused') this.pause.innerHTML=`<div class="dialog pause-dialog"><div class="eyebrow"><span class="line"></span> SESSION</div><h2>Paused</h2><p>Your drive is paused.</p><button class="primary" data-action="resume">Resume drive ${icon('arrow')}</button><button class="secondary" data-panel="settings">Settings</button><button class="secondary" data-action="menu">Return to main menu</button></div>`
    if(mode!=='menu' && this.panel) this.open(null)
  }
  setExploring(value:boolean) {
    this.exploring=value
    this.root.querySelector('.instrument')!.classList.toggle('hidden',value)
    this.root.querySelector('.hud-hint')!.classList.toggle('hidden',value)
    this.root.querySelector('.foot-hint')!.classList.toggle('hidden',!value)
    this.root.querySelector('.interact-button span')!.textContent=value?'Enter car':'Exit car'
    this.root.querySelector('[data-action="camera"]')!.classList.toggle('hidden',value)
    this.root.querySelector('.signal-controls')!.classList.toggle('hidden',value)
  }
  setActivity(text:string) {
    const el=this.root.querySelector<HTMLButtonElement>('.activity-readout')!
    if(el.textContent!==text)el.textContent=text
    el.classList.toggle('hidden',!text)
  }
  setRace(text:string) {
    const el=this.root.querySelector<HTMLButtonElement>('.race-readout')!
    if(el.textContent!==text)el.textContent=text
    el.classList.toggle('hidden',!text)
  }
  setRoute(route:Route|null) {this.route=route;this.drawMap()}
  setSignal(s:SignalMode) {
    this.root.querySelectorAll<HTMLButtonElement>('[data-signal]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.signal===s)))
  }
  setHeadlights(on:boolean) {
    this.root.querySelector('.headlight-toggle')!.setAttribute('aria-pressed',String(on))
  }
  setSensitivity(s:Sensitivity) {this.sensitivity={...s}}
  notice(message:string) {
    const el=this.root.querySelector<HTMLElement>('.notice')!
    el.textContent=message;el.classList.remove('hidden')
    window.clearTimeout(this.noticeTimer)
    this.noticeTimer=window.setTimeout(()=>el.classList.add('hidden'),3200)
  }
  setCar(i:number) {
    this.selected=i
    this.root.querySelector('.car-name')!.textContent=CARS[i].name
    this.root.querySelector('.tag-type')!.textContent=CARS[i].type
    this.root.querySelector('.car-index')!.textContent=String(i+1).padStart(2,'0')
  }
  setQuality(q:Quality) {this.quality=q;this.root.querySelector('.quality-label')!.textContent=q}
  private renderPanel() {
    this.modal.classList.toggle('hidden',!this.panel)
    if(!this.panel) {this.modal.innerHTML='';return}
    const content=this.panel==='settings'?`<p>Adjust how quickly steering and camera movement respond.</p>
      <div class="sensitivity-list">${(['steering','look'] as SensitivityKey[]).map(key=>`
        <label><span>${key==='steering'?'Steering sensitivity':'Look sensitivity'} <output>${Math.round(this.sensitivity[key]*100)}%</output></span>
        <input type="range" min="25" max="150" step="5" value="${Math.round(this.sensitivity[key]*100)}" data-sensitivity="${key}"></label>`).join('')}
      <button class="secondary" data-action="reset-sensitivity">Restore defaults</button></div>`:
      this.panel==='atlas'?this.atlas():this.panel==='garage'? this.garage() : this.panel==='quality'?
      `<p>Adjust rendering detail to suit your device.</p><div class="quality-list">${(['Low','Medium','High'] as Quality[]).map((q,i)=>`<button class="choice ${q===this.quality?'selected':''}" data-quality="${q}"><b>${q}</b><small>${['Reduced shadows and effects','Balanced resolution and lighting','Full shadows and bloom'][i]}</small></button>`).join('')}</div>` :
      `<p>Keyboard driving controls</p><div class="control-list">${[
        ['W / ↑','Throttle'],['S / ↓','Brake / hold to reverse'],['A D / ← →','Steer'],['SPACE','Handbrake'],['SHIFT','Sport / run on foot'],['P','Exit / enter car'],['E','Board / leave a nearby ride on foot'],['T','Start / cancel timed course'],['M','Island atlas'],['V','Switch camera'],['Z / X / C','Left / hazard / right indicators'],['L','Headlights'],['R','Reset on road'],['ESC','Pause / resume']
      ].map(([k,v])=>`<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div>`
    this.modal.innerHTML=`<div class="dialog"><button class="close" data-action="close" aria-label="Close">${icon('close')}</button><div class="eyebrow"><span class="line"></span> ${this.panel==='atlas'?'ISLAND DIRECTORY':this.panel==='garage'?'VEHICLE COLLECTION':'SETTINGS'}</div><h2>${this.panel==='atlas'?'Island Atlas':this.panel==='garage'?'Vehicle Garage':this.panel==='quality'?'Graphics Quality':this.panel==='settings'?'Control Settings':'Controls'}</h2>${content}</div>`
  }
  openAtlas() {this.open('atlas')}
  private atlas() {
    return `<p>Choose a destination for road guidance. Bright blue arrows lead to parking; gold dots show the walking route. Press P near the driver’s door to explore.</p><div class="garage-list">${this.landmarks.map((s,i)=>`<button class="choice ${i===this.waypoint?'selected':''}" data-waypoint="${i}"><span class="option-icon">${icon('pin')}</span><span><b>${s.name}</b><small>${s.description}</small></span><em>MARK</em></button>`).join('')}<button class="choice" data-waypoint="-1">Clear waypoint</button></div>`
  }
  private garage() {
    return `<p>Select a vehicle to preview it on the island.</p><div class="garage-list">${CARS.map((c,i)=>`<button class="choice ${i===this.selected?'selected':''}" data-car="${i}"><span class="swatch" style="background:#${c.color.toString(16).padStart(6,'0')}"></span><span><b>${c.name}</b><small>${c.type} · ${c.maxSpeed} km/h</small></span><em>${i===this.selected?'SELECTED':'SELECT'}</em></button>`).join('')}</div>${this.stats(CARS[this.selected])}`
  }
  private stats(c:CarSpec) {return `<div class="stats"><span>0–100 estimate <b>${(27.78/(c.acceleration*.86)).toFixed(1)} s</b></span><span>Grip <b>${Math.round(c.grip*100)}%</b></span><span>Braking <b>${c.brake.toFixed(1)} m/s²</b></span></div>`}
  update(p:DrivingPhysics,foot?:Explorer) {
    const pos=foot??p
    const site=this.landmarks.find(s=>Math.abs(s.x-pos.x)<s.hx&&Math.abs(s.z-pos.z)<s.hz)
    this.hud.querySelector('.location-name')!.textContent=site?.name??location(pos.x,pos.z)
    const readout=this.root.querySelector<HTMLElement>('.waypoint-readout')!,target=this.landmarks[this.waypoint]
    readout.classList.toggle('hidden',!target)
    if(target&&this.route){
      const near=Math.hypot(this.route.parking.x-pos.x,this.route.parking.z-pos.z)
      const remaining=foot?Math.hypot(target.x-pos.x,target.z-pos.z):this.route.distance+Math.hypot(this.route.drive[0].x-pos.x,this.route.drive[0].z-pos.z)
      readout.textContent=target.name+' · '+(foot?'Walk':near<12?'Park here, then press P':'Drive')+' · '+Math.round(remaining)+' m'
    }
    this.hud.querySelector('.speed b')!.textContent=String(Math.round(Math.abs(p.u)*3.6))
    this.hud.querySelector('.gear')!.textContent=p.gear===-1?'R':p.gear===0?'N':String(p.gear)
    this.hud.querySelector<HTMLElement>('.rpm div')!.style.width=`${p.rpm/7200*100}%`
    this.hud.querySelector('.rpm-label b')!.textContent=String(Math.round(p.rpm/10)*10)
    this.drawMap(p,foot)
  }
  private drawMap(p?:DrivingPhysics,foot?:Explorer) {
    const ctx=this.map.getContext('2d')!
    const w=this.map.width,h=this.map.height,scale=(w-12)/3050
    const x=(v:number)=>6+(v+500)*scale,z=(v:number)=>h/2+(v-350)*scale
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#172d37';ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#364d43';ctx.beginPath();ctx.ellipse(x(0),z(0),480*scale,390*scale,0,0,Math.PI*2);ctx.fill()
    ctx.beginPath();ctx.ellipse(x(ISLAND2.x),z(0),360*scale,300*scale,0,0,Math.PI*2);ctx.fill()
    for(const i of EXTRA_ISLANDS){ctx.beginPath();ctx.ellipse(x(i.x),z(i.z),i.rx*scale,i.rz*scale,0,0,Math.PI*2);ctx.fill()}
    ctx.lineWidth=1.5;ctx.strokeStyle='#91a6a5'
    for(const r of this.roads) {ctx.beginPath();r.points.forEach((pt,i)=>i?ctx.lineTo(x(pt.x),z(pt.z)):ctx.moveTo(x(pt.x),z(pt.z)));ctx.stroke()}
    if(this.route){
      const draw=(points:{x:number;z:number}[],color:string,dashed:boolean)=>{
        if(!points.length)return
        ctx.strokeStyle=color;ctx.lineWidth=2.7;ctx.setLineDash(dashed?[2,3]:[])
        ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(x(p.x),z(p.z)):ctx.moveTo(x(p.x),z(p.z)));ctx.stroke();ctx.setLineDash([])
      }
      draw(this.route.drive,'#168cff',false);draw(this.route.walk,'#ffd480',true)
      const p=this.route.parking;ctx.strokeStyle='#ffd480';ctx.strokeRect(x(p.x)-3,z(p.z)-4,6,8)
    }
    this.landmarks.forEach((s,i)=>{
      ctx.fillStyle=i===this.waypoint?'#f4c76f':'#8de0c1'
      ctx.beginPath();ctx.arc(x(s.x),z(s.z),i===this.waypoint?4:2.5,0,Math.PI*2);ctx.fill()
    })
    if(foot&&p) {ctx.fillStyle='#e7c58a';ctx.fillRect(x(p.x)-2.5,z(p.z)-2.5,5,5)}
    const marker=foot??p
    if(marker) {ctx.save();ctx.translate(x(marker.x),z(marker.z));ctx.rotate(marker.yaw);ctx.fillStyle='#c8ffdd';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,5);ctx.lineTo(0,3);ctx.lineTo(-5,5);ctx.closePath();ctx.fill();ctx.restore()}
  }
}
