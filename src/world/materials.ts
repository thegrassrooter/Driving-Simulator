import * as THREE from 'three'
import { rng } from './terrain'

export function asphalt() {
  const size=256, random=rng(9001)
  const color=new Uint8Array(size*size*4), normal=new Uint8Array(size*size*4), rough=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++) {
    const v=55+random()*24, k=i*4
    color.set([v*.91,v*.97,v,255],k)
    normal.set([120+random()*16,120+random()*16,250,255],k)
    const r=185+random()*55; rough.set([r,r,r,255],k)
  }
  function tex(data: Uint8Array, srgb=false) {
    const t=new THREE.DataTexture(data,size,size,THREE.RGBAFormat)
    t.wrapS=t.wrapT=THREE.RepeatWrapping
    t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipMapLinearFilter
    t.generateMipmaps=true
    if(srgb) t.colorSpace=THREE.SRGBColorSpace
    t.needsUpdate=true; return t
  }
  return new THREE.MeshStandardMaterial({map:tex(color,true),normalMap:tex(normal),normalScale:new THREE.Vector2(.32,.32),roughnessMap:tex(rough),roughness:1,metalness:.08})
}
