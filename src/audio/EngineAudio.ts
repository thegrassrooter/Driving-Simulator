export class EngineAudio {
  private ctx?: AudioContext
  private motor?: OscillatorNode
  private harmonic?: OscillatorNode
  private gain?: GainNode
  private filter?: BiquadFilterNode
  private enabled=true
  async start() {
    if(!this.ctx) {
      this.ctx=new AudioContext()
      this.gain=this.ctx.createGain();this.gain.gain.value=0
      this.filter=this.ctx.createBiquadFilter();this.filter.type='lowpass';this.filter.frequency.value=500
      this.motor=this.ctx.createOscillator();this.motor.type='sawtooth'
      this.harmonic=this.ctx.createOscillator();this.harmonic.type='triangle'
      const h=this.ctx.createGain();h.gain.value=.28
      this.motor.connect(this.filter);this.harmonic.connect(h);h.connect(this.filter)
      this.filter.connect(this.gain);this.gain.connect(this.ctx.destination)
      this.motor.start();this.harmonic.start()
    }
    if(this.ctx.state==='suspended') await this.ctx.resume()
  }
  toggle() {this.enabled=!this.enabled;return this.enabled}
  update(rpm:number, throttle:boolean, playing:boolean) {
    if(!this.ctx || !this.motor || !this.harmonic || !this.gain || !this.filter) return
    const t=this.ctx.currentTime, f=35+rpm/60*1.9
    this.motor.frequency.setTargetAtTime(f,t,.06)
    this.harmonic.frequency.setTargetAtTime(f*2.01,t,.06)
    this.filter.frequency.setTargetAtTime(240+rpm*.12,t,.1)
    this.gain.gain.setTargetAtTime(this.enabled&&playing?(throttle?.047:.022):0,t,.12)
  }
}
