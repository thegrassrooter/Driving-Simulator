import { ISLAND2 } from '../world/terrain'
import type { World } from '../world/World'
import type { DrivingPhysics } from './DrivingPhysics'

type Point={x:number;z:number}
type Course={name:string;gates:Point[];park?:boolean}
const dist=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.z-b.z)
export class Race {
  private courses:Course[]
  private active:Course|null=null
  private next=1
  private elapsed=0
  private lastGate=0
  private driftScore=0
  private best=new Map<string,number>()
  message=''
  private messageTime=0
  constructor(world:World) {
    const at=(road:number,x:number,z:number)=>world.roads[road].points.reduce((a,b)=>
      dist(a,{x,z})<dist(b,{x,z})?a:b)
    const x=ISLAND2.x
    const circuit=world.roads[14].points
    const start=at(14,x-10,75),idx=circuit.indexOf(start)
    const lap:Point[]=[start]
    for(let i=1;i<4;i++)lap.push(circuit[(idx+Math.round((circuit.length-1)*i/4))%(circuit.length-1)])
    lap.push(start)
    this.courses=[
      {name:'Apex Circuit',gates:lap},
      {name:'Acceleration Strip',gates:[at(20,2090-150,720),at(20,2090+150,720)]},
      {name:'Parking Challenge',park:true,gates:[at(23,x+245,35),{x:x+231,z:56}]},
      {name:'Summit Loop',gates:[0,.25,.5,.75,1].map(t=>world.roads[39].points[Math.round(t*(world.roads[39].points.length-1))])},
      {name:'Canyon Run',gates:[0,.25,.5,.75,1].map(t=>world.roads[41].points[Math.round(t*(world.roads[41].points.length-1))])},
      {name:'Boardwalk Sprint',gates:[0,.25,.5,.75,1].map(t=>world.roads[37].points[Math.round(t*(world.roads[37].points.length-1))])},
      {name:'Alpine Hill Run',gates:[0,.25,.5,.75,1].map(t=>world.roads[33].points[Math.round(t*(world.roads[33].points.length-1))])},
      {name:'Dune Stunt Run',gates:[0,.25,.5,.75,1].map(t=>world.roads[36].points[Math.round(t*(world.roads[36].points.length-1))])},
      {name:'Handling Pad',gates:[0,.25,.5,.75,1].map(t=>world.roads[21].points[Math.round(t*(world.roads[21].points.length-1))])}
    ]
  }
  reset(){this.active=null;this.elapsed=0;this.next=1;this.message='';this.messageTime=0;this.lastGate=0;this.driftScore=0}
  private nearby(p:Point) {
    return this.courses.filter(c=>dist(c.gates[0],p)<24).sort((a,b)=>dist(a.gates[0],p)-dist(b.gates[0],p))[0]
  }
  toggle(p:Point) {
    if(this.active){this.reset();this.message='Run cancelled';this.messageTime=4;return}
    const c=this.nearby(p)
    if(!c){this.message='Drive to a course start to begin';this.messageTime=4;return}
    this.active=c;this.next=1;this.elapsed=0;this.lastGate=0;this.driftScore=0;this.message=''
  }
  update(dt:number,p:DrivingPhysics) {
    if(this.messageTime>0){this.messageTime-=dt;if(this.messageTime<=0)this.message=''}
    if(!this.active)return
    this.elapsed+=dt
    if(this.active.name==='Handling Pad'&&Math.abs(p.u)>5&&p.slip>.08)
      this.driftScore+=p.slip*Math.abs(p.u)*dt*10
    if(this.elapsed-this.lastGate<.8)return
    if(dist(p,this.active.gates[this.next])>(this.active.park?2.8:9))return
    if(this.active.park&&Math.abs(p.u)>1)return
    this.lastGate=this.elapsed;this.next++
    if(this.next>=this.active.gates.length){
      const c=this.active,time=this.elapsed,old=this.best.get(c.name)??Infinity
      this.best.set(c.name,Math.min(old,time))
      this.message=c.name+' · '+time.toFixed(2)+' s'+(time<old?' · Personal best':'')+(c.name==='Handling Pad'?' · Drift '+Math.round(this.driftScore):'')
      this.messageTime=6;this.active=null;this.elapsed=0;this.next=1
    }
  }
  status(p:Point) {
    if(this.active)return this.active.name+' · '+this.elapsed.toFixed(2)+' s'+(this.active.name==='Handling Pad'?' · Drift '+Math.round(this.driftScore):'')+' · Gate '+this.next+'/'+(this.active.gates.length-1)+' · T cancel'
    const c=this.nearby(p)
    return c?c.name+' · T start'+(this.best.has(c.name)?' · Best '+this.best.get(c.name)!.toFixed(2)+' s':''):this.message
  }
}
