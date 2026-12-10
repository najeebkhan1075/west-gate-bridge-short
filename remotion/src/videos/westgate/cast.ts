// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so townsfolk in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, INK, bodyFront, bodySide, swingKid, soldier, townsfolk, OFFICER, KID, PARENT, fxNote, fxBurst, fxPuff, fxStars, fxCreak, fxRing, fxBlob, fxShadow, fxContact, fxPlank, fxDrum, fxSplash,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, POND_AT, SHOTS, smooth, clamp01, EXPLODE,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const SOLDIER = [0, 1, 2, 3].map((v) => soldier(v));
const BARE = [0, 1, 2, 3].map((v) => soldier(v, { hat: null }));
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = { 6: [22.427], 8: [33.062], 9: [36.701] };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };


// West Gate cast: construction workers (yellow caps), engineers (white caps),
// commission members and memorial visitors. Respectful: nobody is shown on the
// falling span; workers watch from the bank / safe deck, heads bowed after.
const SKINS2=["#e8b48c","#c98a5e","#8a5a3b","#f0c49c"];
const WORKER=(v=0):Outfit=>({jacket:["#2f5f8f","#c96a2e","#3f7a5a","#5a6a7a"][v%4],pants:"#3b3f52",boots:"#3a2a20",hat:"cap",cap:"#e8b93a",skin:SKINS2[v%4]});
const ENGINEER=(v=0):Outfit=>({jacket:["#f0e6d2","#d9d3c3"][v%2],pants:"#4a4238",boots:"#3a2a20",hat:"cap",cap:"#f7f2e4",skin:SKINS2[(v+1)%4]});
const VISITOR=(v=0):Outfit=>({jacket:["#7a3b4a","#2f5f6a","#5d7a3a","#7b5ac9"][v%4],pants:"#3b3f52",boots:"#3a2a20",hat:"hair",hair:["#241a14","#5a3b2a","#8a8a8a","#1a1210"][v%4],skin:SKINS2[v%4]});
const put=(t:number,cam:CamInfo,out:Stage,i:number,o:Outfit,okey:string,x:number,y:number,z:number,expr:any,mode:any="stand",scaleIn=1.0,wave?:number,roll=0,phaseOff=0)=>{
  const scale=scaleIn*1.08;
  out.places.push({...person(cam,{i,o,okey},x,y,z,{side:false,mirror:false},
    {mode,expr,blink:lidAt(t,i),look:0,phase:((t*1.15+phaseOff)%1+1)%1,...(wave!==undefined?{wave}:{})},{},scale),roll});
  if(y<0.15&&mode!=="sit") blob(out,x,y,z,scale);
};
const crew=(t:number,cam:CamInfo,out:Stage,list:[number,number,number][],exprs:any[],scale=1.0,mode:any="stand")=>{
  list.forEach(([x,y,z],i)=>put(t,cam,out,100+i,WORKER(i),`work${i%4}`,x,y,z,exprs[i%exprs.length],mode,scale,undefined,0,i*0.13));
};
const groundCrew=(t:number,cam:CamInfo,out:Stage,exprs:any[])=>crew(t,cam,out,[[-2.2,0,2.3],[0,0,2.7],[2.2,0,2.3]],exprs,1.05);
export const stage=(id:number,t:number,cam:CamInfo,_x:number):Stage=>{
  const out:Stage={places:[],fx:[]};const s=SHOTS[id-1],tau=s.tau(t);LNAME=s.light;findSun(cam,SUN);
  if(id===1){ // hook: fallen span behind, workers in shock on the bank
    groundCrew(t,cam,out,["shock","nervous","shock"]);
    put(t,cam,out,201,ENGINEER(0),"eng0",3.6,0,1.2,"shock","stand",1.05,Math.sin(t*5)*0.4+0.5);
  } else if(id===2){ // setting: bridge rising, crew at work
    groundCrew(t,cam,out,["smile","neutral","smile_closed"]);
    crew(t,cam,out,[[-1.9,3.75,-3.1],[1.9,3.75,-3.1]],["neutral","smile"],0.52);
    put(t,cam,out,201,ENGINEER(0),"eng0",-3.6,0,1.0,"smile","stand",1.05,Math.sin(t*4)*0.4+0.5);
  } else if(id===3){ // half-spans meet, one side higher
    crew(t,cam,out,[[-2.2,3.75,-3.1],[2.2,4.05,-3.1]],["nervous","neutral"],0.55);
    put(t,cam,out,201,ENGINEER(0),"eng0",0,0,2.6,"stern","stand",1.1,Math.sin(t*5)*0.4+0.5);
    crew(t,cam,out,[[-2.9,0,2.2],[2.9,0,2.2]],["neutral","nervous"],1.0);
  } else if(id===4){ // ten concrete blocks placed
    groundCrew(t,cam,out,["neutral","nervous","neutral"]);
    crew(t,cam,out,[[-2.4,3.75,-3.1]],["neutral"],0.52);
    put(t,cam,out,202,ENGINEER(1),"eng1",3.6,0,1.2,"stern","stand",1.05);
  } else if(id===5){ // buckle: warning
    groundCrew(t,cam,out,["nervous","shock","nervous"]);
    put(t,cam,out,201,ENGINEER(0),"eng0",0,0,3.1,"shock","stand",1.12,Math.sin(t*6)*0.5+0.5);
  } else if(id===6){ // luckily plan / unluckily bolts
    const unlucky=tau>24.695;
    groundCrew(t,cam,out,unlucky?["nervous","shock","nervous"]:["relief","neutral","relief"]);
    put(t,cam,out,201,ENGINEER(0),"eng0",-3.6,0,1.0,unlucky?"nervous":"smile","stand",1.05,Math.sin(t*4)*0.4+0.5);
  } else if(id===7){ // bolts removed from splice plate
    crew(t,cam,out,[[-3.1,0,1.6],[3.1,0,1.6]],["nervous","stern"],1.05);
    put(t,cam,out,201,ENGINEER(0),"eng0",0,0,3.0,"nervous","stand",1.1);
  } else if(id===8){ // span falls: crew safe on bank, watching in shock
    groundCrew(t,cam,out,["shock","shock","nervous"]);
    put(t,cam,out,201,ENGINEER(0),"eng0",3.6,0,1.0,"shock","stand",1.05);
  } else if(id===9){ // thirty-five killed: heads bowed, quiet
    groundCrew(t,cam,out,["pained","dazed","pained"]);
    put(t,cam,out,201,ENGINEER(0),"eng0",-3.6,0,1.0,"pained","stand",1.05);
    const u=(t*0.3)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:0,y:2.6+u*1.4,z:-3.5,w:2.4+u*1.6,h:2.4+u*1.6,soft:true});
  } else if(id===10){ // bent ruler analogy
    crew(t,cam,out,[[-2.9,0,2.0],[2.9,0,2.0]],["neutral","nervous"],1.05);
    put(t,cam,out,201,ENGINEER(0),"eng0",0,0,3.0,"stern","stand",1.1,Math.sin(t*4)*0.4+0.5);
  } else if(id===11){ // stored force tears apart
    groundCrew(t,cam,out,["shock","nervous","shock"]);
  } else if(id===12){ // Royal Commission
    for(let i=0;i<3;i++) put(t,cam,out,301+i,VISITOR(i),`vis${i%4}`,-2.4+i*2.4,0.35,-0.9,"stern","sit",1.08);
    put(t,cam,out,201,ENGINEER(0),"eng0",3.7,0,1.6,"nervous","stand",1.05);
  } else if(id===13){ // redesigned, reopened 1978, cars crossing
    groundCrew(t,cam,out,["relief","smile","relief"]);
    put(t,cam,out,201,ENGINEER(0),"eng0",-3.6,0,1.0,"smile","stand",1.05,Math.sin(t*5)*0.5+0.5);
  } else if(id===14){ // memorial golden
    for(let i=0;i<3;i++) put(t,cam,out,401+i,VISITOR(i),`vis${i%4}`,-1.9+i*1.9,0,2.4,["neutral","pained","neutral"][i],"stand",1.08);
    const u=(t*0.35)%1; out.fx.push({key:`puff${q(u,24)}`,cw:300,ch:300,draw:(p)=>fxPuff(p,q(u,24)),x:2.2,y:2.8+u*1.5,z:1.8,w:1.4+u,h:1.4+u,soft:true});
  }
  return out;
};
export const splashFx=(_tau:number,_out:Stage)=>{};
export const sparkFx=(_tau:number,_out:Stage,_bx:number)=>{};
export { FPS };
