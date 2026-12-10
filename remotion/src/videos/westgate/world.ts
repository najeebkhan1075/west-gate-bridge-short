// West Gate Bridge Collapse (Melbourne, 1970): Yarra River bridge under
// construction, 11 cm mismatch, ten 8-tonne blocks, buckle, bolts removed,
// span falls, Royal Commission, rebuilt 1978, memorial. Respectful: nobody
// shown on the falling span, no bodies, no captions.
// Bridge look values unchanged (day az75/el48, golden az6/el7).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 128 - 128, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {}; // locked look: day az75/el48, golden az6/el7 from lights.ts
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private bridge = new THREE.Group(); private span = new THREE.Group(); private blocks = new THREE.Group();
  private buckle: THREE.Mesh | null = null; private craneArm: THREE.Group | null = null; private crane: THREE.Group | null = null;
  private plate = new THREE.Group(); private bolts: THREE.Mesh[] = [];
  private ruler = new THREE.Group(); private rulerL = new THREE.Group(); private rulerR = new THREE.Group();
  private commission = new THREE.Group(); private gavel: THREE.Group | null = null;
  private memorial = new THREE.Group(); private cars: THREE.Group[] = []; private dust: THREE.Mesh[] = [];
  private birds: THREE.Mesh[] = [];
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }

    const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream=M("cream","#f0d9a8"), white=M("white","#f7f2e4"), stone=M("stone","#b8ab94");
    const wood=lam("woodBeam",()=>({map:beam()})), planks=lam("planksHD",()=>({map:planksHD()}));
    const glass=M("glass","#7fb6c9"), red=M("red","#c0353a"), terra=M("terra","#b85c38");
    const grass=M("grass","#6f9a48"), grassD=M("grassD","#527a38"), sand=M("sand","#d9bd8a");
    const lakeM=M("lake","#3a86b8"), hillM=M("hill","#5d8a4a"), thatch=M("thatch","#c9a45a");
    const dark=M("dark","#3a2f28"), blackboard=M("board","#2e6a4a"), blue=M("blue","#2f5f8f");
    const yellow=M("yellow","#e8b93a"), green=M("green","#2f7a3e"), steel=M("steel","#8d949c");

    // ---------- West Gate Bridge set: Yarra River, towers, deck, falling span ----------
    const steel2=M("steel2","#7d8894"), steelD=M("steelD","#4c565f"), conc=M("conc","#c9c2b2"), concD=M("concD","#a39a86");
    const road=M("road","#4a4d52"), riverM=M("river","#3a86b8"), bank=M("bank","#7a9a52"), dirt=M("yardDirt","#a37c52");
    const orange=M("orange","#d97a2e"), creamB=M("creamB","#e8dcc0");
    {
      const G=this.bridge;
      G.add(bx(bank,-45,-0.08,-1.2,45,0,42));            // near bank (foreground)
      G.add(bx(dirt,-16,0,-1.2,16,0.05,20));                // work yard
      G.add(bx(riverM,-60,-0.06,-13,60,0.02,-1.2));      // Yarra River
      for(let i=0;i<9;i++){const w=sph(white,1,-26+i*6.5,0.07,-3-(i%3)*3.2,2.0,0.09,0.45);w.castShadow=false;G.add(w);}
      G.add(bx(bank,-60,-0.08,-42,60,0,-13));            // far bank
      // Melbourne skyline far behind
      const skyCols=["#9db3c4","#b8c4cc","#8fa8bc","#c4b49a"];
      for(let i=0;i<13;i++){const h=2.6+((i*37)%5)*0.85,x=-30+i*5.0,zz=-27-(i%3)*3;
        G.add(bx(M("sky"+(i%4),skyCols[i%4]),x-1.5,0,zz,x+1.5,h,zz+2));
        for(let wy=0.7;wy<h-0.4;wy+=0.85) G.add(bx(glass,x-1.1,wy,zz+2,x+1.1,wy+0.4,zz+2.08));}
      // fixed side decks + road + railings
      for(const sx of [-1,1]){
        const x0=sx<0?-13:3.2, x1=sx<0?-3.2:13;
        G.add(bx(steel2,x0,3.05,-5.3,x1,3.62,-2.7));
        G.add(bx(road,x0,3.62,-5.15,x1,3.75,-2.85));
        G.add(bx(white,x0,3.75,-4.06,x1,3.79,-3.94));
        G.add(bx(steelD,x0,4.25,-2.85,x1,4.38,-2.72));
        for(let i=0;i<8;i++){const x=x0+0.6+i*((x1-x0-1.2)/7);G.add(bx(steelD,x-0.05,3.75,-2.84,x+0.05,4.3,-2.74));}
        // pier
        G.add(bx(conc,sx*3.9-0.55,0,-4.9,sx*3.9+0.55,3.1,-3.1));
        G.add(bx(concD,sx*3.9-0.85,2.7,-5.2,sx*3.9+0.85,3.12,-2.8));
      }
      // twin towers with crossbeams + stay cables
      for(const sx of [-1,1]){
        for(const zz of [-5.0,-3.0]) G.add(bx(conc,sx*4.8-0.42,0,zz-0.42,sx*4.8+0.42,10.2,zz+0.42));
        G.add(bx(conc,sx*4.8-0.5,9.5,-5.4,sx*4.8+0.5,10.25,-2.6));
        G.add(bx(conc,sx*4.8-0.5,4.6,-5.4,sx*4.8+0.5,5.15,-2.6));
        for(let i=0;i<4;i++){
          const dx=sx*(1.2+i*1.15);
          G.add(cableBetween(steelD,V(sx*4.8,9.9,-4),V(dx,3.8,-4),0.05));
          G.add(cableBetween(steelD,V(sx*4.8,9.9,-4),V(sx*(7.4+i*1.3),3.8,-4),0.05));
        }
      }
      // crane on the left bank
      const crane=new THREE.Group(); crane.position.set(5.6,0,1.8); crane.rotation.y=Math.PI;
      crane.add(bx(orange,-0.7,0,-0.7,0.7,0.8,0.7));
      crane.add(bx(orange,-0.22,0.8,-0.22,0.22,6.4,0.22));
      const arm=new THREE.Group(); arm.position.set(0,6.4,0);
      arm.add(bx(orange,-1.9,-0.16,-0.16,4.2,0.16,0.16));
      arm.add(cableBetween(steelD,V(4.6,0,0),V(4.6,-2.6,0),0.035));
      arm.add(bx(concD,4.15,-3.3,-0.45,5.05,-2.6,0.45));
      crane.add(arm); this.craneArm=arm; this.crane=crane; G.add(crane);
      // trees + bushes on banks
      const b=new Batch();
      for(const [x,z,h] of [[-8.6,0.5,5],[8.6,0.5,5.4],[-9,-15,7],[9.5,-15,6.5],[-14,-14,8],[14,-14,7]] as const) prop(b,kit,"tree_oak",x,0,z,h);
      b.build(G,false);
      R.add(G);
    }
    // ---------- animated mid span (the 112 m section that fell) ----------
    {
      const S=this.span; S.position.set(0,3.35,-4);
      S.add(bx(steel2,-3.2,-0.3,-1.3,3.2,0.28,1.3));
      S.add(bx(road,-3.2,0.28,-1.15,3.2,0.4,1.15));
      S.add(bx(white,-3.2,0.4,-0.06,3.2,0.44,0.06));
      S.add(bx(steelD,-3.2,0.9,1.15,3.2,1.03,1.28));
      for(let i=0;i<7;i++){const x=-3+i;S.add(bx(steelD,x-0.05,0.4,1.16,x+0.05,0.95,1.26));}
      // girder ribs on the front face
      for(let i=0;i<6;i++){const x=-2.7+i*1.08;S.add(bx(steelD,x-0.09,-0.3,1.3,x+0.09,0.28,1.42));}
      // buckle bulge (grows in shot 5)
      const bk=sph(M("buckle","#9aa4ae"),0.62,0.7,0,1.38,1.5,0.85,0.55); bk.scale.set(0.01,0.01,0.01);
      this.buckle=bk; S.add(bk);
      // ten 8-tonne concrete blocks on the higher (right) half
      const B=this.blocks;
      for(let i=0;i<10;i++){const x=0.55+(i%5)*0.56, y=0.4+Math.floor(i/5)*0.52;
        B.add(bx(i%2?conc:concD,x-0.25,y,-0.55,x+0.25,y+0.5,0.35));}
      B.visible=false; S.add(B);
      R.add(S);
    }
    // ---------- splice plate close-up (shot 7) ----------
    {
      const P=this.plate; P.position.set(0,0,-0.8);
      P.add(bx(steel2,-2.3,1.1,-0.25,2.3,4.5,0.25));
      P.add(bx(steelD,-2.3,2.62,0.25,2.3,2.98,0.42));
      const bk2=sph(M("buckle2","#9aa4ae"),0.8,0.9,2.8,0.35,1.6,0.7,0.5); P.add(bk2);
      for(let r2=0;r2<3;r2++) for(let c=0;c<6;c++){
        const bolt=cyl(steelD,0.17,0.17,0.5,-1.85+c*0.74,1.65+r2*0.95,0.45,10);
        bolt.rotation.x=Math.PI/2; this.bolts.push(bolt); P.add(bolt);
        const nut=cyl(M("nut","#c9a13a"),0.24,0.24,0.22,-1.85+c*0.74,1.65+r2*0.95,0.62,6);
        nut.rotation.x=Math.PI/2; this.bolts.push(nut); P.add(nut);
      }
      P.visible=false; R.add(P);
    }
    // ---------- bent ruler analogy (shots 10-11) ----------
    {
      const Ru=this.ruler; Ru.position.set(0,2.5,-1.6);
      const woodR=M("ruler","#e8c47a");
      const mkHalf=(dir:number)=>{
        const H=new THREE.Group();
        for(let i=0;i<4;i++) H.add(bx(woodR,dir*(i*0.95),-0.28,-0.09,dir*((i+1)*0.95),0.28,0.09));
        for(let i=0;i<12;i++) H.add(bx(dark,dir*(0.3+i*0.3)-0.03,0.08,0.09,dir*(0.3+i*0.3)+0.03,0.28,0.13));
        Ru.add(H); return H;
      };
      this.rulerL=mkHalf(-1); this.rulerR=mkHalf(1);
      for(const sx of [-1,1]){
        const screw=cyl(steelD,0.3,0.3,0.35,sx*2.6,0,0.25,12); screw.rotation.x=Math.PI/2; Ru.add(screw);
        Ru.add(bx(dark,sx*2.6-0.42,0.62,-0.15,sx*2.6+0.42,1.5,0.15)); // pressing block above
      }
      Ru.visible=false; R.add(Ru);
    }
    // ---------- Royal Commission table (shot 12) ----------
    {
      const C=this.commission;
      C.add(bx(wood,-3.6,0.95,0.2,3.6,1.14,1.7));
      for(const sx of [-1,1]) C.add(bx(dark,sx*3.3-0.14,0,0.1,sx*3.3+0.14,0.95,1.2));
      for(let i=0;i<5;i++) C.add(bx(white,-2.8+i*1.35,1.14,0.25,-1.9+i*1.35,1.2,1.05));
      const gav=new THREE.Group(); gav.position.set(0.4,1.32,0.7); gav.rotation.z=-0.5;
      gav.add(cyl(wood,0.07,0.07,0.85,0,0,0,8));
      const gh=cyl(wood,0.17,0.17,0.55,0,0.45,0,10); gh.rotation.z=Math.PI/2; gav.add(gh);
      C.add(gav); this.gavel=gav;
      C.visible=false; R.add(C);
    }
    // ---------- memorial + cars + dust + birds ----------
    {
      const Mm=this.memorial; Mm.position.set(0,0,-0.6); Mm.scale.setScalar(0.82);
      for(const sx of [-1,1]) Mm.add(bx(conc,sx*2.15-0.32,0,-0.3,sx*2.15+0.32,2.7,0.3));
      Mm.add(bx(concD,-2.5,2.55,-0.36,2.5,2.95,0.36));
      Mm.add(bx(M("plaque","#5a6a72"),-1.35,0.75,0.18,1.35,2.15,0.34)); // blank plaque, no text
      for(let i=0;i<9;i++) Mm.add(sph(M("flw"+(i%3),["#e86e78","#e8b93a","#f7f2e4"][i%3]),0.17,-1.9+i*0.48,0.2,0.75));
      Mm.visible=false; R.add(Mm);
      const carCols=["#c0353a","#2f5f8f","#e8b93a","#f0e6d2"];
      for(let i=0;i<4;i++){
        const car=new THREE.Group();
        car.add(bx(M("car"+i,carCols[i]),-0.85,0.22,-0.42,0.85,0.62,0.42));
        car.add(bx(glass,-0.45,0.62,-0.36,0.45,0.95,0.36));
        for(const wx of [-0.55,0.55]) for(const wz of [-0.42,0.42]){
          const wh=cyl(dark,0.2,0.2,0.14,wx,0.2,wz,12); wh.rotation.x=Math.PI/2; car.add(wh);}
        car.visible=false; this.cars.push(car); R.add(car);
      }
      for(let i=0;i<7;i++){
        const d=mesh(new THREE.SphereGeometry(1,16,12),
          new THREE.MeshBasicMaterial({color:"#cfc4ae",transparent:true,opacity:0.55,depthWrite:false}),
          -3+i,0.8,-3.4+(i%3)*0.7);
        d.castShadow=false; d.visible=false; this.dust.push(d); R.add(d);
      }
      for(let i=0;i<5;i++){
        const bd=mesh(new THREE.ConeGeometry(0.22,0.85,6),dark,0,0,0);
        bd.castShadow=false; this.birds.push(bd); R.add(bd);
      }
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = ![3,4,5,9,10,11].includes(id);
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    this.plate.visible = id===7;
    this.ruler.visible = id===10 || id===11;
    this.commission.visible = id===12;
    this.memorial.visible = id===14;
    this.blocks.visible = id>=4 && id<=8;
    // span state: fallen hook/aftermath, intact construction, falling shot 8, rebuilt 13-14
    const fallU = id===8 ? smooth((tau-33.06)/1.5) : 0;
    if(id===1 || id===9 || id===12){
      this.span.position.set(0,0.55,-3.6); this.span.rotation.set(0.16,0.08,-0.34);
    } else if(id===8){
      this.span.position.set(0,3.35-2.8*fallU*fallU,-4+0.4*fallU);
      this.span.rotation.set(0.16*fallU,0.08*fallU,-0.34*fallU);
    } else {
      const lift = id===3 ? 0.16*smooth((tau-11.0)/1.2) : 0; // right half higher
      const sag = id===4 ? -0.07*smooth((tau-14.6)/2.2) : id===5||id===6||id===7 ? -0.07 : 0;
      const tremor = id===6 && tau>24.7 ? Math.sin(t*40)*0.012 : id===5 ? Math.sin(t*26)*0.008 : 0;
      this.span.position.set(0,3.35+sag+tremor,-4);
      this.span.rotation.set(0,0,lift+tremor);
    }
    // buckle grows under the blocks (shot 5), stays through the bolt work
    const bkU = id<5 ? 0 : id===5 ? smooth((tau-17.8)/1.6) : id<=8 ? 1 : 0;
    this.buckle?.scale.set(Math.max(0.01,1.5*bkU),Math.max(0.01,0.85*bkU),Math.max(0.01,0.55*bkU));
    // blocks drop in one by one in shot 4 (scale-in), ride the span in shot 8
    this.blocks.children.forEach((c,i)=>{
      const u=id===4?smooth((tau-13.4-i*0.34)/0.35):1;
      c.scale.setScalar(Math.max(0.01,u));
    });
    // crane arm slowly slews while building
    if(this.crane) this.crane.visible=id>=2&&id<=6;
    if(this.craneArm) this.craneArm.rotation.y = (id<=4? Math.sin(t*0.35)*0.35 : 0.2);
    // splice bolts unscrew / drop out in shot 7
    this.bolts.forEach((bolt,i)=>{
      const pair=Math.floor(i/2), u=id===7?smooth((tau-28.6-pair*0.16)/0.8):0;
      bolt.position.z=(i%2?0.62:0.45)+u*0.85;
      bolt.position.y=(1.65+Math.floor(pair/6)*0.95)-u*u*0.55;
      bolt.rotation.z=u*2.4;
    });
    // bent ruler: pressed flat, then screws release and it springs (shot 11)
    if(id===10){
      const bend=0.34*smooth((tau-42.6)/1.8);
      this.rulerL.rotation.z=bend; this.rulerR.rotation.z=-bend;
      this.ruler.position.y=2.5;
    } else if(id===11){
      const rel=smooth((tau-46.7)/0.55);
      const bend=0.34*(1-rel)+Math.sin(rel*9)*0.1*(1-rel);
      this.rulerL.rotation.z=bend-rel*0.22; this.rulerR.rotation.z=-bend+rel*0.22;
      this.rulerL.position.x=-rel*0.7; this.rulerR.position.x=rel*0.7;
      this.ruler.position.y=2.5+rel*0.5;
    }
    // gavel taps in shot 12
    if(this.gavel) this.gavel.rotation.z = id===12 ? -0.5+Math.max(0,Math.sin((tau-50.8)*3.2))*0.45 : -0.5;
    // cars cross the rebuilt bridge (13-14)
    this.cars.forEach((car,i)=>{
      car.visible=id>=13; car.scale.setScalar(1.45);
      if(!car.visible) return;
      const dir=i%2?1:-1, cyc=((t*0.055)+i*0.27)%1;
      car.position.set(dir*(-11+cyc*22),3.79,dir>0?-4.65:-3.35);
      car.rotation.y=dir>0?0:Math.PI;
    });
    // dust after the fall (8-9)
    this.dust.forEach((d,i)=>{
      const u=id===8?smooth((tau-34.2)/1.6):id===9?1-smooth((tau-38.5)/3.5)*0.7:0;
      d.visible=u>0.02;
      if(!d.visible) return;
      const sc=(0.7+u*1.5)*(0.8+(i%3)*0.25);
      d.scale.set(sc,sc*0.62,sc);
      d.position.y=0.8+u*1.1;
      (d.material as THREE.MeshBasicMaterial).opacity=0.5*u;
    });
    this.birds.forEach((bd,i)=>{
      bd.visible=id===13||id===14;
      if(!bd.visible) return;
      const cyc=((t*0.07)+i/5)%1;
      bd.position.set(-14+cyc*28, 8.2+Math.sin(t*2+i*2)*0.35+(i%3)*0.6, -12-i*1.4);
      bd.rotation.set(0,0,-Math.PI/2+Math.sin(t*7+i)*0.25);
    });

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
