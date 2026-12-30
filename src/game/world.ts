import * as THREE from 'three';
import type { SodorTrackData } from './track';
import { LANE_OFFSET } from './track';
import type { TextureLibrary } from './textures';
import type { StationDef, TrackLane } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface StationVisual {
  def: StationDef;
  signalArm: THREE.Object3D;
  signalLight: THREE.Mesh;
  stopMarker: THREE.Mesh;
  stopMarkerMat: THREE.MeshBasicMaterial;
  passengers: THREE.Object3D[];
}

export interface StarCollectible {
  mesh: THREE.Group;
  u: number;
  lane: TrackLane;
  collected: boolean;
  baseY: number;
  phase: number;
}

export interface TrackAnimal {
  mesh: THREE.Group;
  u: number;
  lane: TrackLane;
  kind: 'sheep' | 'cow';
  sideDir: number;
  basePos: THREE.Vector3;
  rightVec: THREE.Vector3;
  state: 'on_track' | 'clearing' | 'cleared' | 'bumped';
  clearProgress: number;
  respawnTimer: number;
  phase: number;
}

export interface TroublesomeTruck {
  mesh: THREE.Group;
  u: number;
  lane: TrackLane;
  speed: number; // negative = heading opposite to Thomas
  phase: number;
}

export interface SodorWorld {
  root: THREE.Group;
  skyDome: THREE.Mesh;
  clouds: THREE.Group[];
  windmillSails: THREE.Object3D;
  waterMesh: THREE.Mesh;
  seaMesh: THREE.Mesh;
  sailboats: { mesh: THREE.Group; baseX: number; baseZ: number; phase: number }[];
  stationVisuals: StationVisual[];
  stars: StarCollectible[];
  animals: TrackAnimal[];
  trucks: TroublesomeTruck[];
  updateAmbient: (dt: number, elapsed: number, textures: TextureLibrary) => void;
  dispose: () => void;
}

function createTreeGroup(
  colors: number[],
  rng: () => number
): { trunkGeo: THREE.BufferGeometry; canopyGeo: THREE.BufferGeometry; colorList: number[] } {
  // Handled via InstancedMesh directly in builder
  return {
    trunkGeo: new THREE.CylinderGeometry(0.28, 0.44, 3.2, 6),
    canopyGeo: new THREE.IcosahedronGeometry(2.4, 1),
    colorList: colors,
  };
  void rng;
}

function createCottage(
  textures: TextureLibrary,
  useStone: boolean,
  roofUseTile: boolean
): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({
    map: useStone ? textures.plaster : textures.brick,
    roughness: 0.85,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: roofUseTile ? textures.roofTile : textures.roofSlate,
    roughness: 0.78,
  });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffe8a6,
    emissive: 0x5c4212,
    emissiveIntensity: 0.25,
    roughness: 0.25,
  });
  const doorMat = new THREE.MeshStandardMaterial({ color: 0x6e3a20, roughness: 0.75 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(8.5, 5.2, 6.4), wallMat);
  body.position.y = 2.6;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Gabled prism roof
  const rShape = new THREE.Shape();
  rShape.moveTo(-3.8, 0);
  rShape.lineTo(0, 3.1);
  rShape.lineTo(3.8, 0);
  rShape.closePath();
  const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 9.2, bevelEnabled: false });
  rGeo.translate(0, 0, -4.6);
  rGeo.rotateY(Math.PI / 2);
  const roof = new THREE.Mesh(rGeo, roofMat);
  roof.position.y = 5.15;
  roof.castShadow = true;
  g.add(roof);

  // Chimney
  const chim = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.2, 1.1),
    new THREE.MeshStandardMaterial({ map: textures.brick, roughness: 0.85 })
  );
  chim.position.set(2.4, 7.2, -1.0);
  chim.castShadow = true;
  g.add(chim);

  // Door & windows
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.3, 0.2), doorMat);
  door.position.set(0, 1.15, 3.22);
  g.add(door);
  for (const wx of [-2.4, 2.4]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.25, 0.16), winMat);
    win.position.set(wx, 3.0, 3.22);
    g.add(win);
  }
  return g;
}

function createSignalPost(side: number): {
  group: THREE.Group;
  arm: THREE.Object3D;
  light: THREE.Mesh;
} {
  const group = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e4, roughness: 0.65 });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b3f47, roughness: 0.7 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xd92624, roughness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.1, 0.65), baseMat);
  base.position.y = 0.55;
  group.add(base);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 7.2, 0.28), postMat);
  post.position.y = 4.2;
  post.castShadow = true;
  group.add(post);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), redMat);
  finial.position.y = 7.95;
  group.add(finial);

  const armPivot = new THREE.Group();
  armPivot.position.set(0, 6.9, 0.2);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.12), redMat);
  arm.position.x = -side * 1.05;
  armPivot.add(arm);

  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.44, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xfaf6eb, roughness: 0.5 })
  );
  stripe.position.x = -side * 1.45;
  armPivot.add(stripe);
  group.add(armPivot);

  const light = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xff4444,
      emissive: 0xff2222,
      emissiveIntensity: 1.6,
    })
  );
  light.position.set(0, 6.9, 0.36);
  group.add(light);

  return { group, arm: armPivot, light };
}

function createStarPickup(): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const spikes = 5;
  const outer = 1.05;
  const inner = 0.48;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geo.center();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd93d,
    emissive: 0xffaa00,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.78,
  });
  const star = new THREE.Mesh(geo, mat);
  star.castShadow = true;
  g.add(star);

  // Subtle floating halo ring below star for crisp track-lane readability
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.7, 0.96, 18),
    new THREE.MeshBasicMaterial({
      color: 0xffe670,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -1.2;
  g.add(ring);

  return g;
}

function createAnimalMesh(kind: 'sheep' | 'cow'): THREE.Group {
  const g = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x383432, roughness: 0.8 });

  if (kind === 'sheep') {
    const woolMat = new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.92 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.82, 12, 10), woolMat);
    body.scale.set(1.0, 0.88, 1.3);
    body.position.y = 1.05;
    body.castShadow = true;
    g.add(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), darkMat);
    head.scale.set(0.88, 0.85, 1.2);
    head.position.set(0, 1.35, 1.05);
    g.add(head);

    for (const [lx, lz] of [
      [-0.36, 0.55],
      [0.36, 0.55],
      [-0.36, -0.55],
      [0.36, -0.55],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.72, 6), darkMat);
      leg.position.set(lx, 0.36, lz);
      g.add(leg);
    }
  } else {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.75 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x3c2c22, roughness: 0.78 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xe6a5a5, roughness: 0.7 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.28, 2.45), whiteMat);
    body.position.y = 1.48;
    body.castShadow = true;
    g.add(body);

    const spot1 = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.65, 0.8), spotMat);
    spot1.position.set(0, 1.65, 0.35);
    g.add(spot1);
    const spot2 = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.55, 0.7), spotMat);
    spot2.position.set(0, 1.35, -0.75);
    g.add(spot2);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.82, 0.92), whiteMat);
    head.position.set(0, 1.92, 1.52);
    head.castShadow = true;
    g.add(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.3), pinkMat);
    snout.position.set(0, 1.72, 2.02);
    g.add(snout);

    for (const [lx, lz] of [
      [-0.45, 0.82],
      [0.45, 0.82],
      [-0.45, -0.82],
      [0.45, -0.82],
    ]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.9, 6), whiteMat);
      leg.position.set(lx, 0.45, lz);
      g.add(leg);
    }
  }
  return g;
}

function createTroublesomeTruck(textures: TextureLibrary): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wood,
    color: 0x8e7c6a,
    roughness: 0.78,
  });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.6 });
  const coalMat = new THREE.MeshStandardMaterial({ map: textures.coal, roughness: 0.88 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd24d,
    emissive: 0xff8c00,
    emissiveIntensity: 1.5,
  });

  // Wheels
  const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wz of [-1.45, 1.45]) {
    for (const xs of [-0.88, 0.88]) {
      const w = new THREE.Mesh(wheelGeo, ironMat);
      w.position.set(xs, 0.48, wz);
      g.add(w);
    }
  }

  // Freight body
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 4.6), ironMat);
  chassis.position.y = 0.72;
  g.add(chassis);

  const box = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.35, 4.4), woodMat);
  box.position.y = 1.52;
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);

  // Mound of coal/stone
  const load = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), coalMat);
  load.scale.set(1.05, 0.55, 1.75);
  load.position.y = 2.28;
  g.add(load);

  // Cheeky warning face / bright amber warning lamp at front & back so trucks telegraph clearly!
  for (const zDir of [-1, 1]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), lanternMat);
    lamp.position.set(0, 1.75, zDir * 2.38);
    g.add(lamp);
  }

  return g;
}

export function buildSodorWorld(
  track: SodorTrackData,
  textures: TextureLibrary
): SodorWorld {
  const root = new THREE.Group();
  root.name = 'island_of_sodor_world';
  const rng = mulberry32(2009);

  // 1. Bright 2009 storybook Sky Dome (warm sun horizon -> crisp bright blue zenith)
  const skyGeo = new THREE.SphereGeometry(460, 24, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x2f85e8) },
      midColor: { value: new THREE.Color(0x7ac0fa) },
      bottomColor: { value: new THREE.Color(0xcce6ff) },
      sunDir: { value: new THREE.Vector3(0.55, 0.42, 0.7).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 bottomColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(bottomColor, midColor, smoothstep(0.0, 0.24, h));
        col = mix(col, topColor, smoothstep(0.24, 0.85, h));
        float sunAmt = max(dot(dir, sunDir), 0.0);
        col += vec3(1.0, 0.96, 0.82) * pow(sunAmt, 16.0) * 0.28;
        col += vec3(1.0, 0.99, 0.92) * smoothstep(0.996, 0.999, sunAmt) * 0.8;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  root.add(skyDome);

  // 2. Puffy 2009 CGI low-poly cloud clusters drifting across the sky
  const clouds: THREE.Group[] = [];
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.0,
    emissive: 0xdceeff,
    emissiveIntensity: 0.28,
  });
  const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 18; i++) {
    const cGroup = new THREE.Group();
    const angle = (i / 18) * Math.PI * 2 + rng() * 0.25;
    const dist = 175 + rng() * 145;
    cGroup.position.set(
      Math.cos(angle) * dist,
      62 + rng() * 44,
      Math.sin(angle) * dist
    );
    const puffCount = 4 + Math.floor(rng() * 3);
    for (let p = 0; p < puffCount; p++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      const sx = 9 + rng() * 10;
      const sy = 5.5 + rng() * 4.5;
      const sz = 7 + rng() * 8;
      m.scale.set(sx, sy, sz);
      m.position.set((p - puffCount * 0.5) * 8.5, (rng() - 0.5) * 3.5, (rng() - 0.5) * 5);
      cGroup.add(m);
    }
    root.add(cGroup);
    clouds.push(cGroup);
  }

  // 3. Rolling Green Island of Sodor Terrain (580x580 extending cleanly into fog horizon)
  const terrainSize = 580;
  const terrainSegs = 128;
  const tGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  tGeo.rotateX(-Math.PI / 2);

  const posAttr = tGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = track.groundHeightAt(x, z);
    posAttr.setY(i, y);

    if (y < 0.2) {
      // Sandy river bank / coastal shore
      cTmp.setHex(0xd6c48c);
    } else if (y < 4.5) {
      // Bright lush valley meadow
      cTmp.setHex(0x8be068).lerp(new THREE.Color(0x69c44c), rng() * 0.25);
    } else if (y < 14) {
      // Sunny rolling hillside emerald
      cTmp.setHex(0x70c74d).lerp(new THREE.Color(0x56ab3e), (y - 4.5) / 14);
    } else {
      // Soft distant upland green
      cTmp.setHex(0x5ca847).lerp(new THREE.Color(0x82b86a), Math.min(1, (y - 14) / 22));
    }
    colors[i * 3 + 0] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // 4. Sparkling Valley River & Coastal Sodor Sea
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.water,
    color: 0x3da5eb,
    roughness: 0.16,
    metalness: 0.18,
    emissive: 0x0b3966,
    emissiveIntensity: 0.15,
  });
  const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 290), waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.35, -75);
  waterMesh.receiveShadow = true;
  root.add(waterMesh);

  const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(660, 220), waterMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, -0.32, 232);
  root.add(seaMesh);

  // Charming Sailboats bobbing in Sodor Sea Bay
  const sailboats: { mesh: THREE.Group; baseX: number; baseZ: number; phase: number }[] = [];
  const hullMat = new THREE.MeshStandardMaterial({ color: 0xb93c28, roughness: 0.55 });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.7, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.0, 6.2), hullMat);
    hull.position.y = 0.4;
    boat.add(hull);
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 6.2, 6),
      new THREE.MeshStandardMaterial({ color: 0x6b4628 })
    );
    mast.position.y = 3.5;
    boat.add(mast);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.4), sailMat);
    sail.position.set(0.2, 3.8, -0.6);
    sail.rotation.y = Math.PI * 0.4;
    boat.add(sail);
    const bx = -75 + i * 52;
    const bz = 168 + (i % 2) * 28;
    boat.position.set(bx, -0.25, bz);
    boat.rotation.y = rng() * Math.PI;
    root.add(boat);
    sailboats.push({ mesh: boat, baseX: bx, baseZ: bz, phase: rng() * Math.PI * 2 });
  }

  // Striped Red & White Sodor Lighthouse overlooking the coastal bay
  const lhGroup = new THREE.Group();
  const lhX = 112;
  const lhZ = 148;
  const lhY = Math.max(0.4, track.groundHeightAt(lhX, lhZ));
  lhGroup.position.set(lhX, lhY, lhZ);
  for (let s = 0; s < 5; s++) {
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4 - s * 0.24, 2.65 - s * 0.24, 3.2, 14),
      new THREE.MeshStandardMaterial({
        color: s % 2 === 0 ? 0xfaf5eb : 0xd62d28,
        roughness: 0.6,
      })
    );
    seg.position.y = 1.6 + s * 3.1;
    seg.castShadow = true;
    lhGroup.add(seg);
  }
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(1.3, 1.3, 2.0, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff5bb,
      emissive: 0xffd56a,
      emissiveIntensity: 0.9,
    })
  );
  lantern.position.y = 17.5;
  lhGroup.add(lantern);
  const lhCap = new THREE.Mesh(
    new THREE.ConeGeometry(1.8, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: 0x26323e, roughness: 0.5 })
  );
  lhCap.position.y = 19.6;
  lhGroup.add(lhCap);
  root.add(lhGroup);

  // 5. Iconic Multi-Arch Stone Viaduct spanning the river valley!
  const viaductGroup = new THREE.Group();
  viaductGroup.name = 'maron_stone_viaduct';
  const stoneMat = new THREE.MeshStandardMaterial({ map: textures.stone, roughness: 0.86 });
  const [vStart, vEnd] = track.viaductRange;
  const vSteps = 22;
  const vp = new THREE.Vector3();
  const vt = new THREE.Vector3();
  const vr = new THREE.Vector3();

  for (let i = 0; i <= vSteps; i++) {
    const u = THREE.MathUtils.lerp(vStart, vEnd, i / vSteps);
    track.sampleAtU(u, 0, vp, vt, vr);
    const yaw = Math.atan2(vt.x, vt.z);

    // Tall deck parapet walls on both sides of the double track
    const segLen = (track.length * (vEnd - vStart)) / vSteps + 0.6;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(LANE_OFFSET * 2 + 5.2, 1.65, segLen), stoneMat);
    deck.position.set(vp.x, vp.y - 0.72, vp.z);
    deck.rotation.y = yaw;
    deck.castShadow = true;
    deck.receiveShadow = true;
    viaductGroup.add(deck);

    // Low stone parapet rails
    for (const ps of [-1, 1]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, segLen), stoneMat);
      parapet.position.set(
        vp.x + vr.x * ps * (LANE_OFFSET + 2.35),
        vp.y + 0.6,
        vp.z + vr.z * ps * (LANE_OFFSET + 2.35)
      );
      parapet.rotation.y = yaw;
      viaductGroup.add(parapet);
    }

    // Tall tapering stone piers reaching cleanly down into the valley floor/riverbed
    if (i % 3 === 0) {
      const pierH = Math.max(4, vp.y + 3.2);
      const pier = new THREE.Mesh(
        new THREE.BoxGeometry(LANE_OFFSET * 2 + 4.8, pierH, 2.4),
        stoneMat
      );
      pier.position.set(vp.x, vp.y - 1.2 - pierH * 0.5, vp.z);
      pier.rotation.y = yaw;
      pier.castShadow = true;
      pier.receiveShadow = true;
      viaductGroup.add(pier);
    }
  }
  root.add(viaductGroup);

  // 6. Stations with authentic landmarks, semaphore signals, platforms, stop zones, and waving passengers
  const stationVisuals: StationVisual[] = [];
  const brickMat = new THREE.MeshStandardMaterial({ map: textures.brick, roughness: 0.84 });
  const plasterMat = new THREE.MeshStandardMaterial({ map: textures.plaster, roughness: 0.82 });
  const slateMat = new THREE.MeshStandardMaterial({ map: textures.roofSlate, roughness: 0.75 });
  const greenAwningMat = new THREE.MeshStandardMaterial({ color: 0x26744c, roughness: 0.65 });
  const platformMat = new THREE.MeshStandardMaterial({ color: 0xc2b8a3, roughness: 0.88 });
  const yellowLineMat = new THREE.MeshStandardMaterial({ color: 0xf4c842, roughness: 0.7 });

  const passColors = [0xd63636, 0x2574c4, 0xf2b724, 0x4ca64c, 0x9949b0, 0xee7c2e];

  for (const st of track.stations) {
    const stGroup = new THREE.Group();
    stGroup.name = `station_${st.id}`;

    const sp = new THREE.Vector3();
    const sTan = new THREE.Vector3();
    const sRight = new THREE.Vector3();
    track.sampleAtU(st.u, 0, sp, sTan, sRight);
    const yaw = Math.atan2(sTan.x, sTan.z);

    // Platform sits outside the target track lane
    const platLat = st.platformSide * (LANE_OFFSET + 4.35);
    const platGroup = new THREE.Group();
    platGroup.position.set(
      sp.x + sRight.x * platLat,
      sp.y,
      sp.z + sRight.z * platLat
    );
    platGroup.rotation.y = yaw;

    // Platform deck
    const plat = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.35, 30), platformMat);
    plat.position.y = 0.58;
    plat.receiveShadow = true;
    plat.castShadow = true;
    platGroup.add(plat);

    // Yellow safety stripe facing the tracks
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 29.4), yellowLineMat);
    stripe.position.set(-st.platformSide * 2.55, 1.28, 0);
    platGroup.add(stripe);

    // Station building behind platform
    const bldDepth = 6.2;
    const bldWidth = st.id === 'knapford' ? 26 : 16;
    const bldHeight = st.id === 'knapford' ? 7.8 : 5.6;
    const bld = new THREE.Mesh(
      new THREE.BoxGeometry(bldDepth, bldHeight, bldWidth),
      st.id === 'wellsworth' ? plasterMat : brickMat
    );
    bld.position.set(st.platformSide * 4.8, 1.2 + bldHeight * 0.5, 0);
    bld.castShadow = true;
    bld.receiveShadow = true;
    platGroup.add(bld);

    // Pitched awning / canopy overhanging platform
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(6.8, 0.35, st.id === 'knapford' ? 28 : 19),
      st.id === 'knapford' ? slateMat : greenAwningMat
    );
    canopy.position.set(st.platformSide * 0.6, 5.4, 0);
    canopy.rotation.z = st.platformSide * 0.16;
    canopy.castShadow = true;
    platGroup.add(canopy);

    // Knapford iconic Clock Tower!
    if (st.id === 'knapford') {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(4.4, 15.5, 4.4), brickMat);
      tower.position.set(st.platformSide * 5.2, 8.2, -10.5);
      tower.castShadow = true;
      platGroup.add(tower);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 5.5, 4), slateMat);
      spire.rotation.y = Math.PI / 4;
      spire.position.set(st.platformSide * 5.2, 18.6, -10.5);
      platGroup.add(spire);

      const clockMat = new THREE.MeshStandardMaterial({
        map: textures.clockFace,
        roughness: 0.4,
      });
      const clock = new THREE.Mesh(new THREE.CircleGeometry(1.55, 20), clockMat);
      clock.position.set(st.platformSide * 2.95, 13.4, -10.5);
      clock.rotation.y = -st.platformSide * (Math.PI / 2);
      platGroup.add(clock);
    }

    // Station nameboard sign facing the train
    const signTex = textures.stationSigns[st.name];
    if (signTex) {
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 1.5, 6.2),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.45 })
      );
      signBoard.position.set(-st.platformSide * 1.9, 4.5, 0);
      platGroup.add(signBoard);
    }

    // Vintage lamp posts along platform
    for (const lz of [-11, 0, 11]) {
      const lPost = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, 4.2, 6),
        new THREE.MeshStandardMaterial({ color: 0x26323d })
      );
      lPost.position.set(-st.platformSide * 1.8, 3.2, lz);
      platGroup.add(lPost);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 8, 6),
        new THREE.MeshStandardMaterial({
          color: 0xfff5c0,
          emissive: 0xffd26a,
          emissiveIntensity: 0.9,
        })
      );
      bulb.position.set(-st.platformSide * 1.8, 5.4, lz);
      platGroup.add(bulb);
    }

    // Charming colorful passengers waiting on the platform (they hop happily when Thomas stops!)
    const passengers: THREE.Object3D[] = [];
    for (let pi = 0; pi < 6; pi++) {
      const pGroup = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({
        color: passColors[(pi + st.order) % passColors.length],
        roughness: 0.72,
      });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c7a4, roughness: 0.75 });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 1.15, 8), coatMat);
      torso.position.y = 0.72;
      pGroup.add(torso);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), skinMat);
      head.position.y = 1.52;
      pGroup.add(head);
      pGroup.position.set(-st.platformSide * (0.4 + rng() * 1.1), 1.25, -10 + pi * 4.0);
      platGroup.add(pGroup);
      passengers.push(pGroup);
    }

    stGroup.add(platGroup);

    // Glowing stopping-zone marker right on the target track lane
    const markerPos = new THREE.Vector3();
    track.sampleAtU(st.u, st.lane * LANE_OFFSET, markerPos);
    const stopMarkerMat = new THREE.MeshBasicMaterial({
      color: 0x45e87c,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const stopMarker = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, st.stopLength * 1.65),
      stopMarkerMat
    );
    stopMarker.rotation.order = 'YXZ';
    stopMarker.rotation.x = -Math.PI / 2;
    stopMarker.rotation.y = yaw;
    stopMarker.position.set(markerPos.x, markerPos.y + 0.56, markerPos.z);
    stGroup.add(stopMarker);

    // Semaphore signal post just ahead of each station
    const sigU = (st.u + 18 / track.length) % 1;
    const sigPos = new THREE.Vector3();
    const sigTan = new THREE.Vector3();
    const sigRight = new THREE.Vector3();
    track.sampleAtU(sigU, st.platformSide * (LANE_OFFSET + 3.2), sigPos, sigTan, sigRight);
    const sig = createSignalPost(st.platformSide);
    sig.group.position.copy(sigPos);
    sig.group.rotation.y = Math.atan2(sigTan.x, sigTan.z);
    stGroup.add(sig.group);

    root.add(stGroup);
    stationVisuals.push({
      def: st,
      signalArm: sig.arm,
      signalLight: sig.light,
      stopMarker,
      stopMarkerMat,
      passengers,
    });
  }

  // 7. Iconic Tidmouth Sheds (classic curved red-brick engine roundhouse near start/finish!)
  const shedsGroup = new THREE.Group();
  shedsGroup.position.set(22, 2.0, 82);
  shedsGroup.rotation.y = Math.PI * 0.08;
  for (let i = 0; i < 4; i++) {
    const bayAngle = -0.36 + i * 0.24;
    const bay = new THREE.Group();
    bay.rotation.y = bayAngle;
    const shedWall = new THREE.Mesh(new THREE.BoxGeometry(6.8, 7.2, 14.5), brickMat);
    shedWall.position.set(0, 3.6, -15);
    shedWall.castShadow = true;
    shedWall.receiveShadow = true;
    bay.add(shedWall);
    const shedDoor = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 5.2, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, roughness: 0.9 })
    );
    shedDoor.position.set(0, 2.6, -7.75);
    bay.add(shedDoor);
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.6, 15.2), slateMat);
    shedRoof.position.set(0, 7.45, -15);
    bay.add(shedRoof);
    shedsGroup.add(bay);
  }
  root.add(shedsGroup);

  // 8. Iconic Elsbridge Windmill perched on a sunny hill!
  const wmGroup = new THREE.Group();
  const wmX = -98;
  const wmZ = 6;
  const wmY = track.groundHeightAt(wmX, wmZ);
  wmGroup.position.set(wmX, wmY - 0.5, wmZ);
  const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 4.4, 15, 12), brickMat);
  wmTower.position.y = 7.5;
  wmTower.castShadow = true;
  wmGroup.add(wmTower);
  const wmCap = new THREE.Mesh(
    new THREE.SphereGeometry(2.75, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    new THREE.MeshStandardMaterial({ color: 0xf6f0e2, roughness: 0.7 })
  );
  wmCap.position.y = 14.8;
  wmGroup.add(wmCap);

  const windmillSails = new THREE.Group();
  windmillSails.position.set(0, 14.8, 3.1);
  const sailWoodMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.8 });
  const sailClothMat = new THREE.MeshStandardMaterial({ color: 0xfff8e4, roughness: 0.8, side: THREE.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    blade.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.32, 9.8, 0.22), sailWoodMat);
    spar.position.y = 4.9;
    blade.add(spar);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 7.2), sailClothMat);
    cloth.position.set(1.05, 5.8, 0.08);
    blade.add(cloth);
    windmillSails.add(blade);
  }
  wmGroup.add(windmillSails);
  wmGroup.rotation.y = Math.PI * 0.65;
  root.add(wmGroup);

  // 9. Cozy Sodor Countryside Cottages scattered across hills
  const cottageCoords = [
    { x: 64, z: 54, r: 0.4, stone: false, tile: true },
    { x: 82, z: -26, r: 2.1, stone: true, tile: false },
    { x: -64, z: 42, r: -0.6, stone: true, tile: true },
    { x: -48, z: -56, r: 1.2, stone: false, tile: false },
    { x: 46, z: -48, r: -1.4, stone: true, tile: true },
    { x: -172, z: -12, r: 1.5, stone: false, tile: true },
    { x: 175, z: 22, r: -1.5, stone: true, tile: false },
    { x: -82, z: 132, r: 0.2, stone: true, tile: true },
  ];
  for (const cc of cottageCoords) {
    const cot = createCottage(textures, cc.stone, cc.tile);
    const cy = track.groundHeightAt(cc.x, cc.z);
    if (cy > 0.6) {
      cot.position.set(cc.x, cy - 0.25, cc.z);
      cot.rotation.y = cc.r;
      root.add(cot);
    }
  }

  // 10. Instanced Lush 2009-style Broadleaf Trees & Pines (hundreds of charming trees, 1 draw call per part!)
  const { trunkGeo, canopyGeo } = createTreeGroup([0x4da83a, 0x62be44, 0x3f9638], rng);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });

  // Build coarse track points to prevent placing trees on rails or platforms
  const checkPts: { x: number; z: number }[] = [];
  for (let i = 0; i < 160; i++) {
    const p = track.curve.getPointAt(i / 160);
    checkPts.push({ x: p.x, z: p.z });
  }

  const maxTrees = 300;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, maxTrees * 2);
  trunkInst.castShadow = true;
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const treePalette = [0x4ea836, 0x67c447, 0x3d8f34, 0x76c94e, 0x4b9e42];
  const colorObj = new THREE.Color();
  let tIdx = 0;
  let cIdx = 0;

  for (let attempt = 0; attempt < 950 && tIdx < maxTrees; attempt++) {
    const tx = (rng() - 0.5) * 440;
    const tz = (rng() - 0.5) * 420;
    if (tz > 128) continue; // Keep out of the sea
    if (Math.hypot(tx - 22, tz - 68) < 28) continue; // Keep Tidmouth Sheds clear
    if (Math.hypot(tx - wmX, tz - wmZ) < 16) continue; // Keep Windmill clear

    const ty = track.groundHeightAt(tx, tz);
    if (ty < 0.8) continue; // Keep out of river/coast

    // Distance check to track spline
    let tooClose = false;
    for (let i = 0; i < checkPts.length; i++) {
      const dx = tx - checkPts[i].x;
      const dz = tz - checkPts[i].z;
      if (dx * dx + dz * dz < 16.5 * 16.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const sc = 0.85 + rng() * 0.55;
    dummy.position.set(tx, ty + 1.45 * sc, tz);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, dummy.matrix);

    // Lower main foliage puff
    dummy.position.set(tx, ty + 3.9 * sc, tz);
    dummy.scale.set(sc * (0.95 + rng() * 0.25), sc * (0.85 + rng() * 0.2), sc * (0.95 + rng() * 0.25));
    dummy.updateMatrix();
    canopyInst.setMatrixAt(cIdx, dummy.matrix);
    colorObj.setHex(treePalette[Math.floor(rng() * treePalette.length)]);
    canopyInst.setColorAt(cIdx, colorObj);
    cIdx++;

    // Secondary offset puff for organic silhouette
    dummy.position.set(
      tx + (rng() - 0.5) * 1.4 * sc,
      ty + 5.2 * sc,
      tz + (rng() - 0.5) * 1.4 * sc
    );
    dummy.scale.set(sc * 0.72, sc * 0.65, sc * 0.72);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(cIdx, dummy.matrix);
    colorObj.offsetHSL(0, 0, 0.04);
    canopyInst.setColorAt(cIdx, colorObj);
    cIdx++;

    tIdx++;
  }
  trunkInst.count = tIdx;
  canopyInst.count = cIdx;
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  root.add(trunkInst, canopyInst);

  // Wildflower clusters scattered in the meadows (instanced low-poly dots of cheerful yellow, white & poppy red)
  const flowerGeo = new THREE.SphereGeometry(0.32, 6, 5);
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, 220);
  const fColors = [0xffdf42, 0xffffff, 0xf2645a, 0xffd07a];
  let fIdx = 0;
  for (let i = 0; i < 420 && fIdx < 220; i++) {
    const fx = (rng() - 0.5) * 320;
    const fz = (rng() - 0.5) * 260;
    const fy = track.groundHeightAt(fx, fz);
    if (fy < 1.1 || fz > 120) continue;
    let onTrack = false;
    for (let k = 0; k < checkPts.length; k += 2) {
      if ((fx - checkPts[k].x) ** 2 + (fz - checkPts[k].z) ** 2 < 9.5 * 9.5) {
        onTrack = true;
        break;
      }
    }
    if (onTrack) continue;
    dummy.position.set(fx, fy + 0.14, fz);
    dummy.scale.set(1 + rng() * 0.6, 0.55, 1 + rng() * 0.6);
    dummy.updateMatrix();
    flowerInst.setMatrixAt(fIdx, dummy.matrix);
    colorObj.setHex(fColors[Math.floor(rng() * fColors.length)]);
    flowerInst.setColorAt(fIdx, colorObj);
    fIdx++;
  }
  flowerInst.count = fIdx;
  flowerInst.instanceMatrix.needsUpdate = true;
  if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
  flowerInst.computeBoundingSphere();
  root.add(flowerInst);

  // 11. Collectible Golden Sodor Stars in playful track arcs
  const stars: StarCollectible[] = [];
  const starPlacements: { uStart: number; count: number; lane: TrackLane }[] = [
    { uStart: 0.08, count: 4, lane: 1 },
    { uStart: 0.15, count: 3, lane: -1 },
    { uStart: 0.27, count: 5, lane: 1 },
    { uStart: 0.35, count: 4, lane: -1 },
    { uStart: 0.44, count: 5, lane: 1 }, // Sparkling across the viaduct!
    { uStart: 0.54, count: 3, lane: -1 },
    { uStart: 0.70, count: 4, lane: 1 },
    { uStart: 0.83, count: 4, lane: -1 },
    { uStart: 0.94, count: 4, lane: 1 },
  ];
  const tmpPos = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpRight = new THREE.Vector3();

  for (const arc of starPlacements) {
    for (let i = 0; i < arc.count; i++) {
      const su = (arc.uStart + i * 0.0115) % 1;
      track.sampleAtU(su, arc.lane * LANE_OFFSET, tmpPos, tmpTan, tmpRight);
      const starMesh = createStarPickup();
      const baseY = tmpPos.y + 2.35;
      starMesh.position.set(tmpPos.x, baseY, tmpPos.z);
      root.add(starMesh);
      stars.push({
        mesh: starMesh,
        u: su,
        lane: arc.lane,
        collected: false,
        baseY,
        phase: i * 0.7 + arc.uStart * 20,
      });
    }
  }

  // 12. Interactive Farm Animals (Sleepy Sheep & Cows on one track — whistle early to clear them for a bonus!)
  const animals: TrackAnimal[] = [];
  const animalConfigs: { u: number; lane: TrackLane; kind: 'sheep' | 'cow' }[] = [
    { u: 0.125, lane: -1, kind: 'sheep' },
    { u: 0.315, lane: 1, kind: 'cow' },
    { u: 0.585, lane: -1, kind: 'sheep' },
    { u: 0.725, lane: -1, kind: 'cow' },
    { u: 0.855, lane: 1, kind: 'sheep' },
  ];
  for (const ac of animalConfigs) {
    const pos = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    track.sampleAtU(ac.u, ac.lane * LANE_OFFSET, pos, tan, right);
    const mesh = createAnimalMesh(ac.kind);
    mesh.position.set(pos.x, pos.y + 0.38, pos.z);
    mesh.rotation.y = Math.atan2(right.x, right.z) * (ac.lane);
    root.add(mesh);
    animals.push({
      mesh,
      u: ac.u,
      lane: ac.lane,
      kind: ac.kind,
      sideDir: ac.lane,
      basePos: pos.clone(),
      rightVec: right.clone(),
      state: 'on_track',
      clearProgress: 0,
      respawnTimer: 0,
      phase: rng() * Math.PI * 2,
    });
  }

  // 13. Oncoming Troublesome Trucks patrolling opposite lanes (clearly lit with amber warning lamp!)
  const trucks: TroublesomeTruck[] = [];
  const truckConfigs: { u: number; lane: TrackLane; speed: number }[] = [
    { u: 0.39, lane: -1, speed: -9.5 },
    { u: 0.76, lane: 1, speed: -10.5 },
  ];
  for (const tc of truckConfigs) {
    const mesh = createTroublesomeTruck(textures);
    root.add(mesh);
    trucks.push({
      mesh,
      u: tc.u,
      lane: tc.lane,
      speed: tc.speed,
      phase: rng() * Math.PI * 2,
    });
  }

  const updateAmbient = (dt: number, elapsed: number, tex: TextureLibrary) => {
    // Drift clouds gently across the sunny Sodor sky
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.position.x += dt * (1.2 + (i % 4) * 0.45);
      if (c.position.x > 310) c.position.x = -310;
    }

    // Rotate Elsbridge Windmill sails
    windmillSails.rotation.z -= dt * 0.72;

    // Gentle water shimmer scroll
    tex.water.offset.x = (elapsed * 0.015) % 1;
    tex.water.offset.y = (elapsed * 0.01) % 1;

    // Bob coastal sailboats
    for (const b of sailboats) {
      b.mesh.position.y = -0.25 + Math.sin(elapsed * 1.6 + b.phase) * 0.14;
      b.mesh.rotation.z = Math.sin(elapsed * 1.2 + b.phase) * 0.06;
    }

    // Spin uncollected Golden Stars
    for (const s of stars) {
      if (s.collected) continue;
      s.mesh.rotation.y = elapsed * 2.2 + s.phase;
      s.mesh.position.y = s.baseY + Math.sin(elapsed * 3.1 + s.phase) * 0.28;
    }
  };

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  };

  return {
    root,
    skyDome,
    clouds,
    windmillSails,
    waterMesh,
    seaMesh,
    sailboats,
    stationVisuals,
    stars,
    animals,
    trucks,
    updateAmbient,
    dispose,
  };
}
