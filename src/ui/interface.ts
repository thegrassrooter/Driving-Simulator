import { CARS, type CarSpec } from '../vehicles/Vehicle'
import type { DrivingPhysics } from '../game/DrivingPhysics'
import type { Road } from '../world/terrain'
import { location } from '../world/terrain'

const icons:Record<string,string>={
  drive:'<path d="m8 5 11 7-11 7z" fill="currentColor" stroke="none"/>',
  garage:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M6 20v-7h12v7M8 16h8"/>',
  quality:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  controls:'<rect x="2" y="6" width="20" height="13" rx="2"/><path d="M6 10h1m3 0h1m3 0h1m3 0h1M6 13h1m3 0h1m3 0h1m3 0h1M8 16h8"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  sound:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  camera:'<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="4"/>'
}
function icon(name:string) {return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]??''}</svg>`}
const logo=`<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M5 32 16 8h8L13 32H5Zm15 0L31 8h5L25 32h-5Z" fill="currentColor"/><path d="m18 25 3-6h4l-3 6z" fill="currentColor"/></svg>`
export type Mode='menu'|'driving'|'paused'
export type Quality='Low'|'Medium'|'High'
export type Panel='garage'|'quality'|'controls'|null
export interface Actions {
  drive:()=>void; resume:()=>void; menu:()=>void; select:(i:number)=>void; quality:(q:Quality)=>void; sound:()=>boolean; panel:(p:Panel)=>void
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
  constructor(root:HTMLElement, roads:Road[], actions:Actions) {
    this.root=root;this.roads=roads;this.actions=actions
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
          </div>
        </div>
        <div class="vehicle-tag"><span class="tag-index">VEHICLE <b class="car-index">01</b> / 05</span><strong class="car-name">Sports Coupe</strong><span class="tag-type">Performance</span></div>
        <footer class="menu-footer"><span>GRASSROOTER STUDIOS <i></i> EMINH</span><span>ISLAND DRIVING EXPERIENCE <i></i> V1.0</span></footer>
      </section>
      <section class="hud hidden">
        <div class="hud-top"><div class="hud-location"><span class="hud-mark">${icon('pin')}</span><span><small>CURRENT LOCATION</small><b class="location-name">Downtown City</b></span></div>
        <div class="hud-actions"><button data-action="sound" title="Toggle sound">${icon('sound')}</button><button data-action="camera" title="Camera (C)">C <span>Camera</span></button><button data-action="pause">ESC <span>Pause</span></button></div></div>
        <div class="map-panel"><div class="map-heading"><span>ISLAND MAP</span><b>N ↑</b></div><canvas width="260" height="220"></canvas></div>
        <div class="instrument"><div class="instrument-top"><span>TRANSMISSION</span><b class="gear">1</b></div>
          <div class="speed"><b>0</b><span>KM/H</span></div><div class="rpm"><div></div></div><div class="rpm-label"><span>ENGINE RPM</span><b>900</b></div>
        </div>
        <div class="hud-hint">W / S <span>Throttle / brake</span> &nbsp; A / D <span>Steer</span> &nbsp; SPACE <span>Handbrake</span></div>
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
      if(el.dataset.car!==undefined) {this.actions.select(Number(el.dataset.car));this.setCar(Number(el.dataset.car));this.renderPanel()}
      if(el.dataset.quality) {this.actions.quality(el.dataset.quality as Quality);this.setQuality(el.dataset.quality as Quality);this.renderPanel()}
      switch(el.dataset.action) {
        case 'drive':this.actions.drive();break
        case 'close':this.open(null);break
        case 'resume':this.actions.resume();break
        case 'menu':this.actions.menu();break
        case 'sound':this.soundOn=this.actions.sound();el.classList.toggle('muted',!this.soundOn);break
        case 'camera':root.dispatchEvent(new CustomEvent('togglecamera'));break
        case 'pause':root.dispatchEvent(new CustomEvent('pausegame'));break
      }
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
    if(mode==='paused') this.pause.innerHTML=`<div class="dialog pause-dialog"><div class="eyebrow"><span class="line"></span> SESSION</div><h2>Paused</h2><p>Your drive is paused.</p><button class="primary" data-action="resume">Resume drive ${icon('arrow')}</button><button class="secondary" data-action="menu">Return to main menu</button></div>`
    if(mode!=='menu' && this.panel) this.open(null)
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
    const content=this.panel==='garage'? this.garage() : this.panel==='quality'?
      `<p>Adjust rendering detail to suit your device.</p><div class="quality-list">${(['Low','Medium','High'] as Quality[]).map((q,i)=>`<button class="choice ${q===this.quality?'selected':''}" data-quality="${q}"><b>${q}</b><small>${['Reduced shadows and effects','Balanced resolution and lighting','Full shadows and bloom'][i]}</small></button>`).join('')}</div>` :
      `<p>Keyboard driving controls</p><div class="control-list">${[
        ['W / ↑','Throttle'],['S / ↓','Brake / hold to reverse'],['A D / ← →','Steer'],['SPACE','Handbrake'],['SHIFT','Sport mode'],['C','Switch camera'],['L','Headlights'],['R','Reset on road'],['ESC','Pause / resume']
      ].map(([k,v])=>`<div><kbd>${k}</kbd><span>${v}</span></div>`).join('')}</div>`
    this.modal.innerHTML=`<div class="dialog"><button class="close" data-action="close" aria-label="Close">${icon('close')}</button><div class="eyebrow"><span class="line"></span> ${this.panel==='garage'?'VEHICLE COLLECTION':'SETTINGS'}</div><h2>${this.panel==='garage'?'Vehicle Garage':this.panel==='quality'?'Graphics Quality':'Controls'}</h2>${content}</div>`
  }
  private garage() {
    return `<p>Select a vehicle to preview it on the island.</p><div class="garage-list">${CARS.map((c,i)=>`<button class="choice ${i===this.selected?'selected':''}" data-car="${i}"><span class="swatch" style="background:#${c.color.toString(16).padStart(6,'0')}"></span><span><b>${c.name}</b><small>${c.type} · ${c.maxSpeed} km/h</small></span><em>${i===this.selected?'SELECTED':'SELECT'}</em></button>`).join('')}</div>${this.stats(CARS[this.selected])}`
  }
  private stats(c:CarSpec) {return `<div class="stats"><span>0–100 estimate <b>${(27.78/(c.acceleration*.86)).toFixed(1)} s</b></span><span>Grip <b>${Math.round(c.grip*100)}%</b></span><span>Braking <b>${c.brake.toFixed(1)} m/s²</b></span></div>`}
  update(p:DrivingPhysics) {
    this.hud.querySelector('.location-name')!.textContent=location(p.x,p.z)
    this.hud.querySelector('.speed b')!.textContent=String(Math.round(Math.abs(p.u)*3.6))
    this.hud.querySelector('.gear')!.textContent=p.gear===-1?'R':p.gear===0?'N':String(p.gear)
    this.hud.querySelector<HTMLElement>('.rpm div')!.style.width=`${p.rpm/7200*100}%`
    this.hud.querySelector('.rpm-label b')!.textContent=String(Math.round(p.rpm/10)*10)
    this.drawMap(p)
  }
  private drawMap(p?:DrivingPhysics) {
    const ctx=this.map.getContext('2d')!
    const w=this.map.width,h=this.map.height, x=(v:number)=>w/2+v/1000*(w-12),z=(v:number)=>h/2+v/800*(h-12)
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#172d37';ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#364d43';ctx.beginPath();ctx.ellipse(w/2,h/2,480/1000*(w-12),390/800*(h-12),0,0,Math.PI*2);ctx.fill()
    ctx.lineWidth=1.5;ctx.strokeStyle='#91a6a5'
    for(const r of this.roads) {ctx.beginPath();r.points.forEach((pt,i)=>i?ctx.lineTo(x(pt.x),z(pt.z)):ctx.moveTo(x(pt.x),z(pt.z)));ctx.stroke()}
    if(p) {ctx.save();ctx.translate(x(p.x),z(p.z));ctx.rotate(p.yaw);ctx.fillStyle='#c8ffdd';ctx.beginPath();ctx.moveTo(0,-8);ctx.lineTo(5,5);ctx.lineTo(0,3);ctx.lineTo(-5,5);ctx.closePath();ctx.fill();ctx.restore()}
  }
}
