import * as THREE from 'three'

export const RX = 480, RZ = 390
export function height(x: number, z: number): number {
  const r = Math.sqrt((x / RX) ** 2 + (z / RZ) ** 2)
  const coast = THREE.MathUtils.smoothstep(r, .89, 1.02)
  const mountain = 61 * Math.exp(-(((x - 175) / 115) ** 2 + ((z + 65) / 145) ** 2))
  const hills = 2.2 * Math.sin(x * .025) * Math.cos(z * .026) * THREE.MathUtils.smoothstep(x, -80, 120)
  return (mountain + hills) * (1 - coast) - 5 * coast
}
export function inside(x: number, z: number) { return (x / 450) ** 2 + (z / 365) ** 2 < 1 }
export function location(x: number, z: number) {
  if (x < -145 && z < 85 && z > -180) return 'Downtown City'
  if (x < -100 && z >= 85) return 'Harbor District'
  if (x > 65 && z < 105 && z > -210) return 'Lookout Ridge'
  if (z > 110) return 'Coastal Beach Town'
  return 'Perimeter Highway'
}
export function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
}
export interface Road { points: THREE.Vector3[]; width: number; closed: boolean }
export function makeRoads(): Road[] {
  const out: Road[] = []
  function add(coords: number[][], width: number, closed = false) {
    const curve = new THREE.CatmullRomCurve3(coords.map(([x,z]) => new THREE.Vector3(x,0,z)), closed, 'catmullrom', .35)
    const pts = curve.getSpacedPoints(Math.ceil(curve.getLength() / 3))
    pts.forEach(p => p.y = height(p.x,p.z) + .19)
    out.push({ points: pts, width, closed })
  }
  add(Array.from({length:24}, (_,i) => { const a=i/24*Math.PI*2; return [408*Math.cos(a), 320*Math.sin(a)] }), 22, true)
  for (const z of [-135,-55,25,105]) add([[-390,z],[-315,z],[-235,z],[-155,z],[-85,z]], 13)
  for (const x of [-345,-265,-185]) add([[x,-175],[x,-135],[x,-55],[x,25],[x,105],[x,160]], 12)
  add([[-85,-135],[-30,-120],[15,-100],[65,-75],[108,-15],[155,30],[215,30],[265,-10],[255,-60],[180,-100],[135,-145],[180,-185],[260,-195],[335,-170],[385,-120]], 10)
  add([[-85,25],[-35,70],[15,125],[90,165],[175,185],[255,160],[330,125],[380,95]], 12)
  add([[-300,155],[-240,205],[-145,245],[-45,255],[55,245],[135,230],[220,220]], 11)
  return out
}
