import './ui/style.css'
import { Game } from './game/Game'

const root=document.querySelector<HTMLElement>('#app')!
try {
  new Game(root)
} catch (error) {
  console.error(error)
  root.innerHTML='<div style="position:absolute;inset:0;display:grid;place-items:center;background:#17252a;color:white;font:16px system-ui;padding:24px;text-align:center">Driving Simulator requires WebGL. Please enable hardware acceleration in your browser.</div>'
}
