import * as THREE from 'three'
import { height, makeRoads, rng, RX, RZ, type Road } from './terrain'
import { asphalt } from './materials'

export interface Obstacle { x: number; z: number; hx: number; hz: number }
export interface Barrier { x: number; z: number; dx: number; dz: number; half: number }
type Instance = { p: THREE.Vector3; s: THREE.Vector3; q?: THREE.Quaternion; c?: THREE.Color }

export class World {
  readonly group = new THREE.Group()
  readonly roads: Road[] = makeRoads()
  readonly obstacles: Obstacle[] = []
  readonly barriers: Barrier[] = []
  readonly ocean: THREE.ShaderMaterial
  private random = rng(42)
  private cube = new THREE.BoxGeometry(1,1,1)
  private batches = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; items: Instance[]; shadow: boolean }>()

  constructor(scene: THREE.Scene) {
    scene.add(this.group)
    this.makeTerrain()
    this.ocean = this.makeOcean()
    this.makeSky(scene)
    this.makeRoads()
    this.makeCity()
    this.makePort()
    this.makeCoast()
    this.makeNature()
    this.flush()
  }

  private batch(key: string, geo: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, s: THREE.Vector3, c?: THREE.Color, yaw=0, shadow=true) {
    let b=this.batches.get(key)
    if(!b) { b={geo,mat,items:[],shadow}; this.batches.set(key,b) }
    b.items.push({p,s,c,q:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw)})
  }
  private box(key: string, mat: THREE.Material, x:number,y:number,z:number, sx:number,sy:number,sz:number, color?:THREE.Color, yaw=0, shadow=true) {
    this.batch(key,this.cube,mat,new THREE.Vector3(x,y,z),new THREE.Vector3(sx,sy,sz),color,yaw,shadow)
  }
  private flush() {
    const m=new THREE.Matrix4()
    for(const b of this.batches.values()) {
      const mesh=new THREE.InstancedMesh(b.geo,b.mat,b.items.length)
      b.items.forEach((it,i)=>{ m.compose(it.p,it.q ?? new THREE.Quaternion(),it.s); mesh.setMatrixAt(i,m); if(it.c) mesh.setColorAt(i,it.c) })
      mesh.castShadow=b.shadow; mesh.receiveShadow=true
      this.group.add(mesh)
    }
  }
  private makeTerrain() {
    const geo=new THREE.PlaneGeometry(1040,860,200,166)
    geo.rotateX(-Math.PI/2)
    const pos=geo.attributes.position, colors=[]
    const grass=new THREE.Color(0x638052), sand=new THREE.Color(0xc7ae7f), rock=new THREE.Color(0x737568)
    for(let i=0;i<pos.count;i++) {
      const x=pos.getX(i), z=pos.getZ(i), y=height(x,z)
      pos.setY(i,y)
      const r=Math.sqrt((x/RX)**2+(z/RZ)**2)
      const c=grass.clone().lerp(sand,THREE.MathUtils.smoothstep(r,.84,.97)).lerp(rock,THREE.MathUtils.smoothstep(y,34,60)*.72)
      c.multiplyScalar(.88+this.random()*.19); colors.push(c.r,c.g,c.b)
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); geo.computeVertexNormals()
    const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}))
    mesh.receiveShadow=true; this.group.add(mesh)
  }
  private makeOcean() {
    const mat=new THREE.ShaderMaterial({
      uniforms:{time:{value:0},sunDir:{value:new THREE.Vector3(-.5,.65,-.5).normalize()},fogColor:{value:new THREE.Color(0xb9d7df)}},
      vertexShader:`
        uniform float time; varying vec3 wp; varying float dist;
        void main(){ vec3 p=position; p.y += sin(p.x*.045+time*.65)*.19+cos(p.z*.064+time*.8)*.13;
          vec4 w=modelMatrix*vec4(p,1.); wp=w.xyz; vec4 mv=viewMatrix*w; dist=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader:`
        uniform float time; uniform vec3 sunDir; uniform vec3 fogColor; varying vec3 wp; varying float dist;
        void main(){ float a=sin(wp.x*.31+wp.z*.17+time*1.1); float b=cos(wp.z*.38-wp.x*.12+time*.8);
          vec3 n=normalize(vec3(a*.10,1.,b*.12)); vec3 v=normalize(cameraPosition-wp);
          float fres=pow(1.-max(dot(n,v),0.),3.); float spec=pow(max(dot(reflect(-sunDir,n),v),0.),95.);
          vec3 col=mix(vec3(.025,.20,.24),vec3(.26,.52,.57),fres)+spec*vec3(1.,.84,.57)*1.8;
          col+=.012*(a+b); col=mix(col,fogColor,1.-exp(-dist*dist*.0000007)); gl_FragColor=vec4(col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    })
    const geo=new THREE.PlaneGeometry(6000,6000,100,100); geo.rotateX(-Math.PI/2)
    const mesh=new THREE.Mesh(geo,mat); mesh.position.y=-.7; this.group.add(mesh); return mat
  }
  private makeSky(scene: THREE.Scene) {
    scene.background=new THREE.Color(0xb9d7df)
    scene.fog=new THREE.FogExp2(0xb9d7df,.00095)
    const sky=new THREE.Mesh(new THREE.SphereGeometry(3500,32,16),new THREE.ShaderMaterial({
      side:THREE.BackSide, depthWrite:false,
      uniforms:{sun:{value:new THREE.Vector3(-.5,.65,-.5).normalize()}},
      vertexShader:`varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform vec3 sun; varying vec3 dir; void main(){vec3 d=normalize(dir);
        vec3 c=mix(vec3(.49,.68,.73),vec3(.075,.25,.43),pow(max(d.y,0.),.65));
        float s=max(dot(d,sun),0.); c+=vec3(1.,.74,.40)*(.23*pow(s,18.)+2.*smoothstep(.9992,.9997,s));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    }))
    scene.add(sky)
  }
  private makeRoads() {
    const roadMat=asphalt()
    const paint=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.85})
    const metal=new THREE.MeshStandardMaterial({color:0x83949a,metalness:.7,roughness:.4})
    const curb=new THREE.MeshStandardMaterial({color:0x999b92,roughness:.95})
    for(const [ri,road] of this.roads.entries()) {
      const pts=road.points, w=road.width/2
      const verts:number[]=[], uv:number[]=[], idx:number[]=[]
      let distance=0
      for(let i=0;i<pts.length;i++) {
        const p=pts[i], before=pts[Math.max(0,i-1)], after=pts[Math.min(pts.length-1,i+1)]
        const dx=after.x-before.x,dz=after.z-before.z, len=Math.hypot(dx,dz)||1
        const nx=-dz/len,nz=dx/len
        if(i) distance+=p.distanceTo(pts[i-1])
        for(const side of [-1,1]) {
          const x=p.x+nx*w*side,z=p.z+nz*w*side
          verts.push(x,height(x,z)+.27+ri*.012,z); uv.push(side===-1?0:road.width/5,distance/5)
        }
        if(i<pts.length-1) { const k=i*2; idx.push(k,k+1,k+2,k+1,k+3,k+2) }
        const yaw=Math.atan2(dx,dz)
        if(i%3===0 && i<pts.length-1) {
          for(const offset of road.width>=20?[-5,0,5]:[0]) {
            const x=p.x+nx*offset,z=p.z+nz*offset
            this.box('lane',paint,x,height(x,z)+.34+ri*.012,z,.13,.025,2.7,new THREE.Color(offset===0?0xf3d890:0xe2e5d8),yaw,false)
          }
        }
        if(ri===0 && i%2===0 && i<pts.length-1) {
          for(const side of [-1,1]) {
            const x=p.x+nx*(w+.5)*side,z=p.z+nz*(w+.5)*side,y=height(x,z)
            // Leave openings where city and coastal roads meet the highway.
            const junction=this.roads.slice(1).some(r=>r.points.some(q=>
              (q.x-x)**2+(q.z-z)**2 < (r.width/2+4)**2))
            if(!junction) {
              this.box('railpost',metal,x,y+.5,z,.12,1,.12)
              this.box('rail',metal,x,y+.85,z,.12,.22,6.1,undefined,yaw)
              this.barriers.push({x,z,dx:Math.sin(yaw),dz:Math.cos(yaw),half:3.05})
            }
          }
        }
      }
      const g=new THREE.BufferGeometry()
      g.setIndex(idx); g.setAttribute('position',new THREE.Float32BufferAttribute(verts,3))
      g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.computeVertexNormals()
      const mesh=new THREE.Mesh(g,roadMat); mesh.receiveShadow=true; this.group.add(mesh)
    }
    const lamp=new THREE.MeshStandardMaterial({color:0x38474d,metalness:.65,roughness:.45})
    const glow=new THREE.MeshStandardMaterial({color:0xffe1ad,emissive:0xffc476,emissiveIntensity:1.5})
    for(const z of [-135,-55,25,105]) for(let x=-385;x<=-90;x+=25) {
      const y=height(x,z)
      this.box('lampPole',lamp,x,y+3,z+8,.16,6,.16)
      this.box('lampArm',lamp,x,y+5.9,z+7.2,.16,.15,1.8)
      this.box('lampGlow',glow,x,y+5.8,z+6.5,.55,.13,1.1,undefined,0,false)
      this.box('walk',curb,x,y+.11,z+8,24,.18,2.3,undefined,0,false)
    }
  }
  private facade() {
    const canvas=document.createElement('canvas'); canvas.width=128; canvas.height=256
    const ctx=canvas.getContext('2d')!
    const lit=document.createElement('canvas'); lit.width=128; lit.height=256
    const light=lit.getContext('2d')!
    light.fillStyle='#000'; light.fillRect(0,0,128,256)
    ctx.fillStyle='#65717a'; ctx.fillRect(0,0,128,256)
    for(let y=3;y<256;y+=16) for(let x=3;x<128;x+=16) {
      const v=Math.floor(55+this.random()*35)
      const on=this.random()<.13
      ctx.fillStyle=on?'#c5ad7c':`rgb(${v},${v+20},${v+31})`
      ctx.fillRect(x,y,12,12)
      if(on) {light.fillStyle='#d4a56c';light.fillRect(x,y,12,12)}
      ctx.fillStyle='rgba(195,220,227,.23)'; ctx.fillRect(x,y,12,2)
    }
    const tex=new THREE.CanvasTexture(canvas); tex.colorSpace=THREE.SRGBColorSpace
    const emissive=new THREE.CanvasTexture(lit); emissive.colorSpace=THREE.SRGBColorSpace
    return new THREE.MeshStandardMaterial({map:tex,emissiveMap:emissive,emissive:0xffffff,emissiveIntensity:.45,roughness:.35,metalness:.32})
  }
  private makeCity() {
    const facade=this.facade(), concrete=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.8})
    const roof=new THREE.MeshStandardMaterial({color:0x46535b,roughness:.75,metalness:.2})
    for(const x of [-374,-305,-225,-145]) for(const z of [-155,-95,-15,65]) {
      const sx=24+this.random()*13, sz=24+this.random()*12
      const h=12+this.random()**1.6*(x>-330?86:52), y=height(x,z)
      this.box('facades',facade,x,y+h/2,z,sx,h,sz,new THREE.Color().setHSL(.55+this.random()*.05,.08,.67+this.random()*.26))
      this.box('roof',roof,x,y+h+.4,z,sx+1,.8,sz+1)
      this.box('plantRoom',concrete,x,y+h+1.8,z,sx*.38,3,sz*.4,new THREE.Color(0x617078))
      this.obstacles.push({x,z,hx:sx/2+1,hz:sz/2+1})
      if(h>65) this.box('antenna',roof,x,y+h+6,z,.25,9,.25)
    }
  }
  private makePort() {
    const wall=new THREE.MeshStandardMaterial({color:0x77848a,roughness:.8})
    const roof=new THREE.MeshStandardMaterial({color:0x354b56,metalness:.35,roughness:.6})
    const container=new THREE.MeshStandardMaterial({color:0xffffff,metalness:.25,roughness:.65})
    for(const x of [-365,-322]) {
      const z=188,y=height(x,z)
      this.box('warehouse',wall,x,y+5,z,30,10,18)
      this.box('warehouseRoof',roof,x,y+10,z,31,1,19)
      this.obstacles.push({x,z,hx:16,hz:10})
    }
    const colors=[0xad563c,0x476f7b,0x9a8b59,0x65846f]
    for(let i=0;i<6;i++) for(let j=0;j<3;j++) {
      const x=-365+i*10,z=212+j*4.5,y=height(x,z)
      const levels=1+Math.floor(this.random()*2)
      for(let k=0;k<levels;k++) this.box('containers',container,x,y+1.25+k*2.5,z,9,2.5,4,new THREE.Color(colors[Math.floor(this.random()*4)]))
      this.obstacles.push({x,z,hx:4.5,hz:2})
    }
  }
  private makeCoast() {
    const mat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.85})
    const roof=new THREE.MeshStandardMaterial({color:0x79554a,roughness:.9})
    const glass=new THREE.MeshStandardMaterial({color:0x456779,metalness:.4,roughness:.25})
    for(let i=0;i<18;i++) {
      const x=-160+(i%9)*34,z=195+Math.floor(i/9)*80
      if((x/RX)**2+(z/RZ)**2>.78 || this.nearRoad(x,z,13)) continue
      const y=height(x,z), h=5+this.random()*5
      this.box('town',mat,x,y+h/2,z,13,h,11,new THREE.Color().setHSL(.08+this.random()*.07,.25,.52+this.random()*.2))
      this.box('townRoof',roof,x,y+h+.45,z,14,.9,12)
      this.box('townGlass',glass,x,y+h*.58,z+5.55,8,1.8,.1)
      this.obstacles.push({x,z,hx:7,hz:6})
    }
  }
  private nearRoad(x:number,z:number,r:number) {
    return this.roads.some(road=>road.points.some(p=>(p.x-x)**2+(p.z-z)**2 < (road.width/2+r)**2))
  }
  private makeNature() {
    const bark=new THREE.MeshStandardMaterial({color:0x65513d,roughness:1})
    const leaf=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95})
    const trunk=new THREE.CylinderGeometry(.65,1,1,6), crown=new THREE.IcosahedronGeometry(1,1)
    for(let i=0;i<1250;i++) {
      const x=(this.random()*2-1)*450,z=(this.random()*2-1)*360
      if((x/RX)**2+(z/RZ)**2>.88 || this.nearRoad(x,z,3)) continue
      if(this.obstacles.some(o=>Math.abs(x-o.x)<o.hx+3 && Math.abs(z-o.z)<o.hz+3)) continue
      if(x < -100 && z<110 && z>-180 && this.random()<.8) continue
      const y=height(x,z), h=3+this.random()*5
      this.batch('trunks',trunk,bark,new THREE.Vector3(x,y+h*.35,z),new THREE.Vector3(.24,h*.7,.24))
      const col=new THREE.Color().setHSL(.22+this.random()*.1,.28+this.random()*.16,.24+this.random()*.13)
      this.batch('crowns',crown,leaf,new THREE.Vector3(x,y+h*.82,z),new THREE.Vector3(h*.38,h*.46,h*.38),col)
    }
    // Coastal palms with radial fronds.
    for(let i=0;i<75;i++) {
      const a=this.random()*Math.PI*2,x=Math.cos(a)*(380+this.random()*32),z=Math.sin(a)*(295+this.random()*24)
      if(this.nearRoad(x,z,2)) continue
      const y=height(x,z),h=5+this.random()*3
      this.batch('palmTrunk',trunk,bark,new THREE.Vector3(x,y+h/2,z),new THREE.Vector3(.24,h,.24))
      for(let j=0;j<7;j++) {
        const t=j/7*Math.PI*2
        this.batch('palmLeaf',crown,leaf,new THREE.Vector3(x+Math.sin(t)*1.1,y+h,z+Math.cos(t)*1.1),new THREE.Vector3(.42,.32,1.65),new THREE.Color(0x527e48),t)
      }
    }
  }
  update(t:number) { this.ocean.uniforms.time.value=t }
}
