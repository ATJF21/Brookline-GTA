import * as THREE from 'three';
import { STREET } from '../data/street';
import { CITY_LAMPS } from './city';
import type { Lights } from './lights';
import { material } from './materials';
/** Time of day. One hour in the game takes two minutes. Late autumn: the sun is up from 6:40 to 16:35 and stays low. */
const ZERO = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), S = THREE.MathUtils;
export class Clock {
  /** Hours since the first midnight. */ time = 13.5; /** Sunrise, sunset, and how high the sun gets. */ rise = 6.67; set = 16.58; high = .6; /** Overcast, and thick with snow: 0 to 1. */ cloud = 0; fall = 0; rate = 1 / 120; private sun: THREE.DirectionalLight; private dome: THREE.Mesh; private bulbs: THREE.MeshStandardMaterial; private shown = -1; dark = 0; private c = new THREE.Color();
  constructor(private scene: THREE.Scene, private lights: Lights) {
    const s = this.sun = new THREE.DirectionalLight(0xffe2bd, 4.2); s.target.position.set(0, 0, -14); s.castShadow = true; s.shadow.mapSize.set(4096, 4096); Object.assign(s.shadow.camera, { left: -40, right: 40, top: 32, bottom: -30, near: 5, far: 160 }); s.shadow.bias = -.0004; s.shadow.normalBias = .035; scene.add(s, s.target);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(380, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: { night: { value: 0 }, dusk: { value: 0 }, cloud: { value: new THREE.Color() }, over: { value: 0 }, west: { value: new THREE.Vector3(-1, 0, 0) } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}',
      fragmentShader: `varying vec3 d;uniform float night,dusk,over;uniform vec3 cloud;uniform vec3 west;float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
        void main(){vec3 n=normalize(d);float up=max(n.y,0.);vec3 sky=mix(vec3(.045,.05,.075),vec3(.008,.012,.03),pow(up,.5));sky+=vec3(.05,.03,.012)*exp(-up*7.);vec3 c=floor(n*150.);float s=step(.9965,h(c))*smoothstep(.12,.4,up);vec3 q=fract(n*150.)-.5;sky+=s*h(c+3.)*smoothstep(.32,.0,length(q))*vec3(.8,.85,1.);
        vec3 glow=mix(vec3(1.,.42,.16),vec3(.32,.3,.5),smoothstep(0.,.45,up));float toward=.35+.65*max(0.,dot(normalize(vec3(n.x,0.,n.z)),west));float a=dusk*.75*toward*(1.-smoothstep(.1,.9,up));
        vec3 cc=cloud*(.92+.22*up);float ca=over;vec3 b=mix(glow,sky,night);float ba=max(night,a);float al=ca+ba*(1.-ca);gl_FragColor=vec4(al>0.?(cc*ca+b*ba*(1.-ca))/al:cc,al);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); this.dome.renderOrder = -1; this.dome.frustumCulled = false; scene.add(this.dome);
    this.bulbs = new THREE.MeshStandardMaterial({ color: 0xf3ead2, emissive: 0xffc98a, emissiveIntensity: 0 });
    for (const [i, [x, z, side, ang = 0]] of [...STREET.lamps, ...CITY_LAMPS].entries()) { const m = new THREE.Mesh(new THREE.BoxGeometry(.2, .03, .5), this.bulbs); const bx = x + Math.sin(ang) * side * 1.35, bz = z + Math.cos(ang) * side * 1.35; m.position.set(bx, 6.755, bz); m.rotation.y = ang; scene.add(m); lights.add({ id: `street${i}`, at: new THREE.Vector3(bx, 6.6, bz), color: 0xffc48a, power: 95, range: 19, on: false }); }
  }
  get hour() { return this.time % 24; } get day() { return Math.floor(this.time / 24); }
  get text() { const h = this.hour, H = Math.floor(h), m = Math.floor((h - H) * 60); return `${H % 12 || 12}:${String(m).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; }
  /** Jump forward to an hour of the day. */
  to(hour: number) { let d = hour - this.hour; if (d <= 0) d += 24; this.time += d; this.shown = -1; }
  refresh() { this.shown = -1; }
  step(dt: number) { this.time += dt * this.rate; }
  private at = new THREE.Vector3(); private from = new THREE.Vector3(); private eye = new THREE.Matrix4(); private back = new THREE.Matrix4();
  /** The shadows cover the ground round one place. It moves in whole texels, so that edges do not crawl. */
  follow(p: THREE.Vector3) { const s = this.sun, t = 80 / 4096; this.eye.lookAt(this.from, ZERO, UP); this.back.copy(this.eye).invert(); const q = this.at.copy(p).applyMatrix4(this.back); q.x = Math.round(q.x / t) * t; q.y = Math.round(q.y / t) * t; q.z = Math.round(q.z / t) * t; q.applyMatrix4(this.eye); s.target.position.copy(q); s.position.copy(q).add(this.from); }
  draw(near: THREE.Vector3) {
    this.sky(); this.follow(near);
  }
  private sky() {
    const key = Math.floor(this.time * 30); if (key === this.shown) return; this.shown = key;
    const h = this.hour, RISE = this.rise, SET = this.set, day = (h - RISE) / (SET - RISE), up = h > RISE && h < SET, a = up ? day : ((h - SET + 24) % 24) / (24 - SET + RISE), el = Math.sin(a * Math.PI) * (up ? this.high : .9), az = Math.PI * a; // east, through south, to west
    const low = S.smoothstep(Math.sin(day * Math.PI) * .6, 0, .3), light = up ? low : 0; this.dark = 1 - S.smoothstep(h < 12 ? h : 24 - h, h < 12 ? RISE - .8 : 24 - SET - .9, h < 12 ? RISE + .5 : 24 - SET + .5);
    const e = Math.max(.1, el); this.from.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)).multiplyScalar(75);
    if (up) this.sun.color.setHex(0xff9a55).lerp(this.c.setHex(0xffe2bd), low); else this.sun.color.setHex(0x8fa8d8); const C = this.cloud, F = this.fall; this.sun.intensity = (up ? 4.4 * light : .32 * S.smoothstep(this.dark, .8, 1)) * (1 - .93 * C);
    const k = 1 - this.dark; this.scene.environmentIntensity = (.035 + .715 * k) * (1 + C * .12); this.scene.backgroundIntensity = .02 + .88 * k;
    const u = (this.dome.material as THREE.ShaderMaterial).uniforms; u.night.value = S.smoothstep(this.dark, .35, 1); u.dusk.value = Math.max(0, 1 - Math.abs(this.dark - .45) / .45); u.west.value.set(h > 12 ? -1 : 1, 0, .25).normalize(); this.dome.visible = u.night.value > 0 || u.dusk.value > 0;
    u.cloud.value.setHex(0x9aa3ac).lerp(this.c.setHex(F > .1 ? 0x252a33 : 0x14181f), this.dark); u.over.value = S.smoothstep(C, .15, .95); if (C > .1) this.dome.visible = true; const fog = this.scene.fog as THREE.Fog; fog.color.setHex(0xb9c6d2).lerp(this.c.copy(u.cloud.value), C).lerp(this.c.setHex(0x0d1119), this.dark * (1 - C)); fog.near = 90 - 84 * F; fog.far = 330 - 40 * C - 195 * F;
    const lit = this.dark > .45; material('lit').emissiveIntensity = lit ? .55 * (h > 22.5 || h < 5.5 ? .3 : 1) : 0; this.bulbs.emissiveIntensity = lit ? 6 : 0; for (const l of this.lights.lamps) if (l.id.startsWith('street')) l.on = lit;
  }
}
