import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createTextureLibrary, type TextureLibrary } from './textures';
import { createSodorTrack, LANE_OFFSET, RAIL_TOP_HEIGHT, type SodorTrackData } from './track';
import { createCoach, createThomasLocomotive, type CoachRig, type ThomasRig } from './thomas';
import { buildSodorWorld, type SodorWorld } from './world';
import { SodorAudio } from './audio';
import {
  loadRecords,
  saveRecords,
  type CameraMode,
  type GameMode,
  type GamePhase,
  type HudSnapshot,
  type ThomasExpression,
  type TrackLane,
} from './types';

interface PuffParticle {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  vel: THREE.Vector3;
  startScale: number;
  endScale: number;
}

interface SparkParticle {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  vel: THREE.Vector3;
}

const EXPRESS_TIME_LIMIT = 150; // generous 2m30s for 5 scenic stops
const MAX_FORWARD_SPEED = 24.5; // m/s (~55 mph display scale)
const BOOST_SPEED = 32.5;
const MAX_REVERSE_SPEED = -9.5;
const COACH_GAP_1 = 9.0; // meters behind Thomas to Annie
const COACH_GAP_2 = 16.9; // meters behind Thomas to Clarabel
const STATION_STOP_HOLD_SEC = 1.15;

// Reusable module-scope math temporaries (zero allocations inside tick)
const _vPos = new THREE.Vector3();
const _vTan = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vLook = new THREE.Vector3();
const _vCamTarget = new THREE.Vector3();
const _vCamLook = new THREE.Vector3();
const _vEmitter = new THREE.Vector3();
const _vTmp = new THREE.Vector3();

function wrapU(u: number): number {
  const m = u % 1;
  return m < 0 ? m + 1 : m;
}

/** Signed shortest normalized distance (target - current) along closed loop in [-0.5, 0.5] */
function signedLoopDelta(fromU: number, toU: number): number {
  let d = wrapU(toU) - wrapU(fromU);
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  return d;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas').getContext('webgl2');
    if (!probe) return true;
    const ext = probe.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
    const gpu = String(probe.getParameter(param) || '');
    probe.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class SodorGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onContextLost: () => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;

  private textures: TextureLibrary;
  private track: SodorTrackData;
  private world: SodorWorld;
  private thomas: ThomasRig;
  private annie: CoachRig;
  private clarabel: CoachRig;
  private audio: SodorAudio;

  // Particle pools
  private puffs: PuffParticle[] = [];
  private sparks: SparkParticle[] = [];
  private puffGeo: THREE.SphereGeometry;
  private sparkGeo: THREE.OctahedronGeometry;

  // Simulation state
  private phase: GamePhase = 'title';
  private mode: GameMode = 'express';
  private cameraMode: CameraMode = 'chase';
  private elapsed = 0;
  private playElapsed = 0;
  private timeRemaining = EXPRESS_TIME_LIMIT;

  private trainU = 0.08;
  private lane: TrackLane = 1;
  private lateralOffset = LANE_OFFSET;
  private speed = 10.5;
  private wheelAngle = 0;
  private lastChuffQuarter = 0;
  private lastClackDist = 0;
  private steamPuffTimer = 0;
  private brakeHissCooldown = 0;

  private steam = 75;
  private boosting = false;
  private whistleCooldown = 0;
  private whistleAnimTimer = 0;
  private happyAnimTimer = 0;
  private surprisedAnimTimer = 0;
  private hitstopTimer = 0;
  private shakeAmp = 0;

  private score = 0;
  private bestScore = 0;
  private starsCollected = 0;
  private combo = 0;
  private comboTimer = 0;
  private lapsCompleted = 0;

  private stopOrderIndex = 0;
  private stopHoldTimer = 0;
  private completedStationIds = new Set<string>();

  private toastMessage = '';
  private toastTone: 'gold' | 'blue' | 'warn' = 'blue';
  private toastId = 0;
  private toastTimer = 0;

  // Camera smooth state & interactive orbit/zoom
  private camPos = new THREE.Vector3();
  private camLook = new THREE.Vector3();
  private camInitialized = false;
  private orbitYaw = 0; // 0 = directly behind Thomas, PI = directly in front
  private orbitPitch = 0.44; // radians above horizontal (higher default view!)
  private orbitDist = 20.5;
  private targetOrbitYaw = 0;
  private targetOrbitPitch = 0.44;
  private targetOrbitDist = 20.5;
  private userOrbitedOnTitle = false;
  private isDraggingCam = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private heldKeys = new Set<string>();
  private touchThrottle = 0;
  private touchBoost = false;

  // Loop management
  private frameId = 0;
  private lastTime = 0;
  private hudEmitTimer = 0;
  private disposed = false;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleBlurBound: () => void;
  private handleContextLostBound: (e: Event) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: () => void;
  private handleWheelBound: (e: WheelEvent) => void;
  private handleDoubleClickBound: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onContextLost: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onContextLost = onContextLost;
    this.audio = new SodorAudio();
    this.bestScore = loadRecords().bestScore;

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & bright sunny 2009 Sodor atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9ed0ff);
    this.scene.fog = new THREE.Fog(0xbadbff, 135, 390);

    // Mandatory studio reflection environment map (RoomEnvironment via PMREM)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.25, 620);

    // Balanced warm/cool 3-point outdoor lighting rig
    const hemi = new THREE.HemisphereLight(0xc2e4ff, 0x5f9a44, 0.85);
    hemi.position.set(0, 120, 0);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1cc, 1.55);
    this.sunLight.position.set(60, 82, 54);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const sd = 48;
    this.sunLight.shadow.camera.left = -sd;
    this.sunLight.shadow.camera.right = sd;
    this.sunLight.shadow.camera.top = sd;
    this.sunLight.shadow.camera.bottom = -sd;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 220;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0xaad6ff, 0.42);
    rimLight.position.set(-70, 38, -65);
    this.scene.add(rimLight);

    // Build textures, track, world, Thomas & coaches
    this.textures = createTextureLibrary(this.renderer.capabilities.getMaxAnisotropy());
    this.track = createSodorTrack();
    this.scene.add(this.track.buildTrackMeshes(this.textures));

    this.world = buildSodorWorld(this.track, this.textures);
    this.scene.add(this.world.root);

    this.thomas = createThomasLocomotive(this.textures);
    this.scene.add(this.thomas.root);

    this.annie = createCoach(this.textures.annieSide, 'annie_coach');
    this.clarabel = createCoach(this.textures.clarabelSide, 'clarabel_coach');
    this.scene.add(this.annie.root, this.clarabel.root);

    // Pooled billowing steam puffs & golden sparkles
    this.puffGeo = new THREE.SphereGeometry(0.65, 9, 8);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xecf4ff,
        emissiveIntensity: 0.2,
        roughness: 0.95,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.puffGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.puffs.push({
        mesh,
        active: false,
        age: 0,
        life: 1.5,
        vel: new THREE.Vector3(),
        startScale: 0.4,
        endScale: 2.2,
      });
    }

    this.sparkGeo = new THREE.OctahedronGeometry(0.32, 0);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffe042,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparks.push({
        mesh,
        active: false,
        age: 0,
        life: 0.65,
        vel: new THREE.Vector3(),
      });
    }

    // Place train on rails immediately
    this.syncTrainTransforms(0);
    this.updateCamera(1, true);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Wire events
    this.handleResizeBound = () => this.onResize();
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handleBlurBound = () => this.clearHeldInputs();
    this.handleContextLostBound = (e) => {
      e.preventDefault();
      this.onContextLost();
    };
    this.handlePointerDownBound = (e) => {
      if (e.button !== 0 && e.button !== 2 && e.pointerType === 'mouse') return;
      this.isDraggingCam = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.renderer.domElement.style.cursor = 'grabbing';
    };
    this.handlePointerMoveBound = (e) => {
      if (!this.isDraggingCam) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 0) {
        if (this.phase === 'title') this.userOrbitedOnTitle = true;
        this.targetOrbitYaw -= dx * 0.0068;
        this.targetOrbitPitch = THREE.MathUtils.clamp(
          this.targetOrbitPitch + dy * 0.0058,
          0.08,
          1.42
        );
      }
    };
    this.handlePointerUpBound = () => {
      this.isDraggingCam = false;
      this.renderer.domElement.style.cursor = 'grab';
    };
    this.handleWheelBound = (e) => {
      e.preventDefault();
      if (this.phase === 'title') this.userOrbitedOnTitle = true;
      const zoomFactor = 1 + Math.sign(e.deltaY) * Math.min(0.22, Math.abs(e.deltaY) * 0.0014);
      this.targetOrbitDist = THREE.MathUtils.clamp(this.targetOrbitDist * zoomFactor, 6.8, 56);
    };
    this.handleDoubleClickBound = () => {
      this.resetCameraOrbit();
    };

    this.renderer.domElement.style.cursor = 'grab';
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener('wheel', this.handleWheelBound, { passive: false });
    this.renderer.domElement.addEventListener('dblclick', this.handleDoubleClickBound);

    // Emit initial snapshot & begin loop
    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private onResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private clearHeldInputs(): void {
    this.heldKeys.clear();
    this.touchThrottle = 0;
    this.touchBoost = false;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    const wasHeld = this.heldKeys.has(code);
    this.heldKeys.add(code);

    if (wasHeld) return; // Ignore auto-repeat for edge-triggered actions

    this.audio.unlock();

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (code === 'KeyC') {
      this.cycleCamera();
      return;
    }

    if (code === 'KeyR') {
      this.resetCameraOrbit();
      return;
    }

    if (code === 'Equal' || code === 'NumpadAdd') {
      this.zoomCamera(-1);
      return;
    }

    if (code === 'Minus' || code === 'NumpadSubtract') {
      this.zoomCamera(1);
      return;
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startGame(this.mode);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'victory' || this.phase === 'timeout') {
      if (code === 'Enter') {
        this.startGame(this.mode);
      }
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      this.switchLane(-1);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.switchLane(1);
    } else if (code === 'Space' || code === 'KeyE') {
      this.triggerWhistle();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.heldKeys.delete(e.code);
  }

  public startGame(mode: GameMode): void {
    this.audio.unlock();
    this.mode = mode;
    this.phase = 'playing';
    this.playElapsed = 0;
    this.timeRemaining = EXPRESS_TIME_LIMIT;
    this.trainU = 0.04; // Start on the scenic sunny straight right after Tidmouth Sheds facing Knapford!
    this.lane = 1;
    this.lateralOffset = LANE_OFFSET;
    this.speed = 6.0;
    this.steam = 75;
    this.boosting = false;
    this.whistleCooldown = 0;
    this.whistleAnimTimer = 0;
    this.happyAnimTimer = 1.6;
    this.surprisedAnimTimer = 0;
    this.hitstopTimer = 0;
    this.shakeAmp = 0;
    this.score = 0;
    this.starsCollected = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.lapsCompleted = 0;
    this.stopOrderIndex = 0;
    this.stopHoldTimer = 0;
    this.completedStationIds.clear();

    // Reset collectibles & animals
    for (const st of this.world.stars) {
      st.collected = false;
      st.mesh.visible = true;
    }
    for (const a of this.world.animals) {
      a.state = 'on_track';
      a.clearProgress = 0;
      a.respawnTimer = 0;
      a.mesh.position.set(a.basePos.x, a.basePos.y + 0.38, a.basePos.z);
      a.mesh.rotation.y = Math.atan2(a.rightVec.x, a.rightVec.z) * a.sideDir;
      a.mesh.visible = true;
    }

    this.camInitialized = false;
    this.applyCameraPreset(this.cameraMode);
    this.syncTrainTransforms(0);
    this.updateCamera(1, true);
    this.audio.playWhistle();
    this.showToast(
      mode === 'express'
        ? 'Next stop: Knapford Station!'
        : 'All aboard! Explore the Island of Sodor!',
      'blue'
    );
    this.emitHud();
  }

  public returnToTitle(): void {
    this.phase = 'title';
    this.userOrbitedOnTitle = false;
    this.clearHeldInputs();
    this.boosting = false;
    this.camInitialized = false;
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.clearHeldInputs();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.toggleMute();
    this.emitHud();
  }

  private applyCameraPreset(mode: CameraMode): void {
    if (mode === 'chase') {
      this.targetOrbitYaw = 0;
      this.targetOrbitPitch = 0.46;
      this.targetOrbitDist = 20.5;
    } else if (mode === 'hero') {
      this.targetOrbitYaw = Math.PI - 0.5;
      this.targetOrbitPitch = 0.28;
      this.targetOrbitDist = 12.2;
    } else {
      this.targetOrbitYaw = 0.65;
      this.targetOrbitPitch = 1.1;
      this.targetOrbitDist = 38;
    }
  }

  public cycleCamera(): void {
    const order: CameraMode[] = ['chase', 'hero', 'overview'];
    const idx = order.indexOf(this.cameraMode);
    this.cameraMode = order[(idx + 1) % order.length];
    this.userOrbitedOnTitle = false;
    this.applyCameraPreset(this.cameraMode);
    this.emitHud();
  }

  public zoomCamera(direction: -1 | 1): void {
    if (this.phase === 'title') this.userOrbitedOnTitle = true;
    const factor = direction < 0 ? 0.8 : 1.24;
    this.targetOrbitDist = THREE.MathUtils.clamp(this.targetOrbitDist * factor, 6.8, 56);
  }

  public resetCameraOrbit(): void {
    this.userOrbitedOnTitle = false;
    if (this.phase === 'title') {
      this.targetOrbitYaw = Math.PI - 0.56;
      this.targetOrbitPitch = 0.34;
      this.targetOrbitDist = 17.5;
    } else {
      this.applyCameraPreset(this.cameraMode);
    }
  }

  public switchLane(targetLane: TrackLane): void {
    if (this.phase !== 'playing') return;
    if (this.lane === targetLane) return;
    this.lane = targetLane;
    this.audio.playTrackSwitch();
    this.emitHud();
  }

  public setTouchThrottle(val: number): void {
    this.audio.unlock();
    this.touchThrottle = THREE.MathUtils.clamp(val, -1, 1);
  }

  public setTouchBoost(active: boolean): void {
    this.audio.unlock();
    this.touchBoost = active;
  }

  public triggerWhistle(): void {
    if (this.phase !== 'playing') return;
    if (this.whistleCooldown > 0) return;
    this.audio.unlock();
    this.audio.playWhistle();
    this.whistleCooldown = 1.1;
    this.whistleAnimTimer = 0.85;

    // Big cheerful steam burst from Thomas's brass whistle!
    this.thomas.whistleTip.getWorldPosition(_vEmitter);
    for (let i = 0; i < 7; i++) {
      this.spawnPuff(_vEmitter, 0.35, 1.8, 3.8 + i * 0.55, 1.25);
    }

    // Clear nearby animals on the tracks ahead with a joyful moo/baa & bonus!
    for (const a of this.world.animals) {
      if (a.state !== 'on_track') continue;
      const dist = signedLoopDelta(this.trainU, a.u) * this.track.length;
      if (dist > -4 && dist < 58) {
        a.state = 'clearing';
        a.clearProgress = 0;
        this.audio.playAnimalClear(a.kind === 'cow');
        this.score += 150;
        this.steam = Math.min(100, this.steam + 16);
        this.happyAnimTimer = 1.3;
        this.showToast(
          a.kind === 'cow' ? 'Moo! Track cleared! +150' : 'Baa! Track cleared! +150',
          'gold'
        );
        this.spawnSparkBurst(a.mesh.position, 8);
      }
    }
    this.emitHud();
  }

  private showToast(msg: string, tone: 'gold' | 'blue' | 'warn'): void {
    this.toastMessage = msg;
    this.toastTone = tone;
    this.toastId += 1;
    this.toastTimer = 2.6;
  }

  private spawnPuff(
    origin: THREE.Vector3,
    startScale: number,
    endScale: number,
    upSpeed: number,
    life: number
  ): void {
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.life = life;
        p.startScale = startScale;
        p.endScale = endScale;
        p.mesh.position.copy(origin);
        p.vel.set(
          (Math.random() - 0.5) * 1.4,
          upSpeed + Math.random() * 1.0,
          (Math.random() - 0.5) * 1.4
        );
        p.mesh.scale.setScalar(startScale);
        p.mesh.visible = true;
        (p.mesh.material as THREE.MeshStandardMaterial).opacity = 0.85;
        return;
      }
    }
  }

  private spawnSparkBurst(origin: THREE.Vector3, count: number): void {
    let spawned = 0;
    for (let i = 0; i < this.sparks.length && spawned < count; i++) {
      const s = this.sparks[i];
      if (!s.active) {
        s.active = true;
        s.age = 0;
        s.life = 0.5 + Math.random() * 0.35;
        s.mesh.position.copy(origin);
        const angle = (spawned / count) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 4.0 + Math.random() * 4.5;
        s.vel.set(Math.cos(angle) * spd, 3.0 + Math.random() * 3.5, Math.sin(angle) * spd);
        s.mesh.visible = true;
        s.mesh.scale.setScalar(1);
        (s.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
        spawned++;
      }
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.phase !== 'paused') {
      this.elapsed += dt;
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.stepSimulation(dt);
      }
      this.world.updateAmbient(dt, this.elapsed, this.textures);
      this.updateParticles(dt);
    }

    this.updateCamera(dt, false);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  }

  private stepSimulation(dt: number): void {
    // Decrement timers
    if (this.whistleCooldown > 0) this.whistleCooldown = Math.max(0, this.whistleCooldown - dt);
    if (this.whistleAnimTimer > 0) this.whistleAnimTimer = Math.max(0, this.whistleAnimTimer - dt);
    if (this.happyAnimTimer > 0) this.happyAnimTimer = Math.max(0, this.happyAnimTimer - dt);
    if (this.surprisedAnimTimer > 0)
      this.surprisedAnimTimer = Math.max(0, this.surprisedAnimTimer - dt);
    if (this.brakeHissCooldown > 0) this.brakeHissCooldown -= dt;
    if (this.toastTimer > 0) this.toastTimer = Math.max(0, this.toastTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.shakeAmp > 0) this.shakeAmp = Math.max(0, this.shakeAmp - dt * 2.8);

    const prevU = this.trainU;
    let throttleInput = 0;
    let wantsBoost = false;

    if (this.phase === 'title') {
      // Peaceful scenic live cruise on Title Screen!
      this.speed = THREE.MathUtils.damp(this.speed, 11.2, 2.5, dt);
      this.lane = 1;
    } else if (this.phase === 'playing') {
      this.playElapsed += dt;
      this.audio.maybePlayBirdChirp(this.elapsed);

      if (this.mode === 'express') {
        this.timeRemaining = Math.max(0, this.timeRemaining - dt);
        if (this.timeRemaining <= 0) {
          this.phase = 'timeout';
          this.saveBestIfNeeded();
          this.emitHud();
          return;
        }
      }

      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) throttleInput += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) throttleInput -= 1;
      if (Math.abs(this.touchThrottle) > 0.05) throttleInput = this.touchThrottle;

      wantsBoost =
        (this.heldKeys.has('ShiftLeft') ||
          this.heldKeys.has('ShiftRight') ||
          this.touchBoost) &&
        throttleInput >= 0;

      if (wantsBoost && this.steam > 6) {
        if (!this.boosting) {
          this.boosting = true;
          this.audio.playBoost();
          this.shakeAmp = Math.max(this.shakeAmp, 0.25);
        }
        this.steam = Math.max(0, this.steam - dt * 24);
      } else {
        this.boosting = false;
        this.steam = Math.min(100, this.steam + dt * 5.2);
      }

      const topSpd = this.boosting ? BOOST_SPEED : MAX_FORWARD_SPEED;
      if (throttleInput > 0) {
        const accel = this.boosting ? 22 : 11.8;
        this.speed = Math.min(topSpd, this.speed + accel * throttleInput * dt);
      } else if (throttleInput < 0) {
        if (this.speed > 1.2) {
          this.speed = Math.max(0, this.speed + 20.5 * throttleInput * dt);
          if (this.brakeHissCooldown <= 0 && this.speed > 6) {
            this.audio.playBrakeHiss();
            this.brakeHissCooldown = 0.65;
          }
        } else {
          this.speed = Math.max(MAX_REVERSE_SPEED, this.speed + 9.0 * throttleInput * dt);
        }
      } else {
        // Natural gentle steam coasting drag
        this.speed = THREE.MathUtils.damp(this.speed, 0, 0.65, dt);
      }
    } else {
      // Victory / timeout slow glide to a stop
      this.speed = THREE.MathUtils.damp(this.speed, 0, 1.5, dt);
      this.boosting = false;
    }

    // Advance along spline & track laps
    const deltaU = (this.speed * dt) / this.track.length;
    this.trainU = wrapU(this.trainU + deltaU);
    if (prevU > 0.9 && this.trainU < 0.1 && this.speed > 0 && this.phase === 'playing') {
      this.lapsCompleted += 1;
      if (this.mode === 'freeroam') {
        this.showToast(`Lap ${this.lapsCompleted} around Sodor!`, 'gold');
        this.audio.playStationComplete();
        // Respawn golden stars for endless joyful roaming!
        for (const st of this.world.stars) {
          st.collected = false;
          st.mesh.visible = true;
        }
      }
    }

    // Smooth lateral lane transition
    const targetLat = this.lane * LANE_OFFSET;
    const prevLat = this.lateralOffset;
    this.lateralOffset = THREE.MathUtils.damp(this.lateralOffset, targetLat, 8.5, dt);
    const latVel = (this.lateralOffset - prevLat) / dt;

    // Rotate wheels in exact kinematic sync (wheelRadius = 0.72m)
    const wheelDelta = (this.speed * dt) / 0.72;
    this.wheelAngle += wheelDelta;

    // Rhythmic steam chuffs (4 chuffs per revolution) & rail clackety-clack
    if (this.phase === 'playing' && Math.abs(this.speed) > 0.6) {
      const quarter = Math.floor(Math.abs(this.wheelAngle) / (Math.PI * 0.5));
      if (quarter !== this.lastChuffQuarter) {
        this.lastChuffQuarter = quarter;
        const sr = Math.min(1, Math.abs(this.speed) / MAX_FORWARD_SPEED);
        this.audio.playChuff(this.boosting ? 1.0 : Math.abs(throttleInput) * 0.8 + 0.25, sr);
      }
      this.lastClackDist += Math.abs(this.speed * dt);
      if (this.lastClackDist >= 11.5) {
        this.lastClackDist = 0;
        this.audio.playRailClack(Math.min(1, Math.abs(this.speed) / MAX_FORWARD_SPEED));
      }
    }

    // Emit billowing white steam puffs from funnel
    const sr = Math.min(1, Math.abs(this.speed) / MAX_FORWARD_SPEED);
    this.steamPuffTimer -= dt;
    const puffInterval = this.boosting ? 0.055 : Math.max(0.09, 0.34 - sr * 0.22);
    if (this.steamPuffTimer <= 0) {
      this.steamPuffTimer = puffInterval;
      this.thomas.funnelTip.getWorldPosition(_vEmitter);
      this.spawnPuff(
        _vEmitter,
        this.boosting ? 0.58 : 0.42,
        this.boosting ? 2.65 : 1.95,
        this.boosting ? 4.8 : 3.2,
        this.boosting ? 1.45 : 1.35
      );
    }

    // Sync Thomas & coaches meshes
    this.syncTrainTransforms(dt, latVel, throttleInput);

    // Update Troublesome Trucks patrolling opposite lanes
    for (const tr of this.world.trucks) {
      tr.u = wrapU(tr.u + (tr.speed * dt) / this.track.length);
      this.track.sampleAtU(tr.u, tr.lane * LANE_OFFSET, _vPos, _vTan, _vRight);
      tr.mesh.position.set(_vPos.x, _vPos.y + RAIL_TOP_HEIGHT, _vPos.z);
      _vLook.copy(tr.mesh.position).add(_vTan);
      tr.mesh.lookAt(_vLook);
      tr.mesh.rotation.z = Math.sin(this.elapsed * 4.5 + tr.phase) * 0.035;
    }

    // Update farm animals clearing / respawning
    for (const a of this.world.animals) {
      if (a.state === 'on_track') {
        a.mesh.position.y = a.basePos.y + 0.38 + Math.abs(Math.sin(this.elapsed * 1.8 + a.phase)) * 0.06;
      } else if (a.state === 'clearing') {
        a.clearProgress = Math.min(1, a.clearProgress + dt * 1.4);
        const hop = Math.abs(Math.sin(a.clearProgress * Math.PI * 3)) * 0.65;
        const offsetDist = a.clearProgress * 7.8;
        a.mesh.position.set(
          a.basePos.x + a.rightVec.x * a.sideDir * offsetDist,
          a.basePos.y + 0.38 + hop,
          a.basePos.z + a.rightVec.z * a.sideDir * offsetDist
        );
        if (a.clearProgress >= 1) {
          a.state = 'cleared';
          a.respawnTimer = 20;
        }
      } else if (a.state === 'cleared') {
        a.respawnTimer -= dt;
        if (a.respawnTimer <= 0 && Math.abs(signedLoopDelta(this.trainU, a.u)) * this.track.length > 100) {
          a.state = 'on_track';
          a.mesh.position.set(a.basePos.x, a.basePos.y + 0.38, a.basePos.z);
        }
      }
    }

    if (this.phase === 'playing') {
      this.checkGameplayInteractions(dt);
    }

    // Keep shadow camera centered around Thomas for crisp shadows everywhere!
    this.sunLight.position.set(
      this.thomas.root.position.x + 52,
      this.thomas.root.position.y + 78,
      this.thomas.root.position.z + 46
    );
    this.sunLight.target.position.copy(this.thomas.root.position);
  }

  private syncTrainTransforms(dt: number, latVel = 0, throttleInput = 0): void {
    // Thomas
    this.track.sampleAtU(this.trainU, this.lateralOffset, _vPos, _vTan, _vRight);
    this.thomas.root.position.set(_vPos.x, _vPos.y + RAIL_TOP_HEIGHT, _vPos.z);
    _vLook.copy(this.thomas.root.position).add(_vTan);
    this.thomas.root.lookAt(_vLook);

    const sr = Math.min(1, Math.abs(this.speed) / MAX_FORWARD_SPEED);
    let expr: ThomasExpression = 'smile';
    if (this.whistleAnimTimer > 0) expr = 'whistle';
    else if (this.surprisedAnimTimer > 0) expr = 'surprised';
    else if (this.boosting) expr = 'excited';
    else if (this.happyAnimTimer > 0) expr = 'happy';
    else if (throttleInput < -0.5 && this.speed > 4) expr = 'brake';

    const eyeX = THREE.MathUtils.clamp(latVel * 0.16, -1, 1);
    const lean = THREE.MathUtils.clamp(-latVel * 0.015, -0.09, 0.09);
    this.thomas.update(dt, this.wheelAngle, sr, expr, eyeX, lean, this.boosting ? 1.5 : 1.0);

    // Annie trailing smoothly along spline
    const u1 = wrapU(this.trainU - COACH_GAP_1 / this.track.length);
    this.track.sampleAtU(u1, this.lateralOffset * 0.92, _vPos, _vTan, _vRight);
    this.annie.root.position.set(_vPos.x, _vPos.y + RAIL_TOP_HEIGHT, _vPos.z);
    _vLook.copy(this.annie.root.position).add(_vTan);
    this.annie.root.lookAt(_vLook);
    this.annie.update(this.wheelAngle, Math.sin(this.elapsed * 3.8) * 0.02 * sr);

    // Clarabel trailing smoothly behind Annie
    const u2 = wrapU(this.trainU - COACH_GAP_2 / this.track.length);
    this.track.sampleAtU(u2, this.lateralOffset * 0.85, _vPos, _vTan, _vRight);
    this.clarabel.root.position.set(_vPos.x, _vPos.y + RAIL_TOP_HEIGHT, _vPos.z);
    _vLook.copy(this.clarabel.root.position).add(_vTan);
    this.clarabel.root.lookAt(_vLook);
    this.clarabel.update(this.wheelAngle, Math.sin(this.elapsed * 3.8 + 1.2) * 0.022 * sr);
  }

  private checkGameplayInteractions(dt: number): void {
    // 1. Collect Golden Sodor Stars
    for (const s of this.world.stars) {
      if (s.collected) continue;
      const du = Math.abs(signedLoopDelta(this.trainU, s.u)) * this.track.length;
      if (du < 4.5 && Math.abs(this.lateralOffset - s.lane * LANE_OFFSET) < 1.85) {
        s.collected = true;
        s.mesh.visible = false;
        this.starsCollected += 1;
        this.combo += 1;
        this.comboTimer = 4.2;
        const pts = 50 + Math.min(5, this.combo - 1) * 15;
        this.score += pts;
        this.steam = Math.min(100, this.steam + 11);
        this.happyAnimTimer = 0.7;
        this.audio.playStarPickup(this.combo);
        this.spawnSparkBurst(s.mesh.position, 6);
      }
    }

    // 2. Check farm animal collisions
    for (const a of this.world.animals) {
      if (a.state !== 'on_track') continue;
      const du = Math.abs(signedLoopDelta(this.trainU, a.u)) * this.track.length;
      if (du < 4.4 && Math.abs(this.lateralOffset - a.lane * LANE_OFFSET) < 1.65) {
        a.state = 'clearing';
        a.clearProgress = 0.15;
        this.speed *= 0.36;
        this.combo = 0;
        this.surprisedAnimTimer = 1.2;
        this.hitstopTimer = 0.055;
        this.shakeAmp = 0.55;
        this.audio.playBump();
        this.audio.playAnimalClear(a.kind === 'cow');
        this.showToast('Whistle early to clear the track!', 'warn');
        this.thomas.funnelTip.getWorldPosition(_vEmitter);
        this.spawnPuff(_vEmitter, 0.7, 2.8, 4.5, 1.1);
      }
    }

    // 3. Check oncoming Troublesome Trucks
    for (const tr of this.world.trucks) {
      const du = Math.abs(signedLoopDelta(this.trainU, tr.u)) * this.track.length;
      if (du < 5.6 && Math.abs(this.lateralOffset - tr.lane * LANE_OFFSET) < 1.8) {
        this.speed = -4.5;
        this.combo = 0;
        this.surprisedAnimTimer = 1.2;
        this.hitstopTimer = 0.06;
        this.shakeAmp = 0.65;
        this.audio.playBump();
        this.showToast('Troublesome Truck! Switch tracks with A / D', 'warn');
        // Push truck back slightly so we never stick together
        tr.u = wrapU(tr.u - 16 / this.track.length);
      }
    }

    // 4. Station Stop Visuals & Progress (Express mode)
    const nextStation = this.track.stations[this.stopOrderIndex % this.track.stations.length];
    for (const sv of this.world.stationVisuals) {
      const isTarget = this.mode === 'express' && sv.def.id === nextStation.id;
      const isDone = this.completedStationIds.has(sv.def.id);

      // Highlight stop zone marker cleanly
      sv.stopMarker.visible = this.mode === 'express' ? isTarget : true;
      if (isTarget) {
        sv.stopMarkerMat.color.setHex(0x42e876);
        sv.stopMarkerMat.opacity = 0.42 + Math.sin(this.elapsed * 5.0) * 0.16;
      } else if (isDone) {
        sv.stopMarkerMat.color.setHex(0x88ccff);
        sv.stopMarkerMat.opacity = 0.18;
      } else {
        sv.stopMarkerMat.opacity = 0.28;
      }

      // Semaphore signal drops to green when station is target or done
      const targetArmAngle = isTarget || isDone ? sv.def.platformSide * 0.62 : 0;
      sv.signalArm.rotation.z = THREE.MathUtils.damp(
        sv.signalArm.rotation.z,
        targetArmAngle,
        5.0,
        dt
      );
      const lMat = sv.signalLight.material as THREE.MeshStandardMaterial;
      if (isTarget || isDone) {
        lMat.color.setHex(0x44ff77);
        lMat.emissive.setHex(0x22ee55);
      } else {
        lMat.color.setHex(0xff4444);
        lMat.emissive.setHex(0xff2222);
      }

      // Happy waiting passengers gently bounce when Thomas is near
      const sd = Math.abs(signedLoopDelta(this.trainU, sv.def.u)) * this.track.length;
      if (sd < 35) {
        for (let pi = 0; pi < sv.passengers.length; pi++) {
          sv.passengers[pi].position.y =
            1.25 + Math.abs(Math.sin(this.elapsed * 6.5 + pi * 1.1)) * (isTarget ? 0.36 : 0.14);
        }
      }
    }

    if (this.mode === 'express' && this.stopOrderIndex < this.track.stations.length) {
      const distToTarget = Math.abs(signedLoopDelta(this.trainU, nextStation.u)) * this.track.length;
      const onLane = Math.abs(this.lateralOffset - nextStation.lane * LANE_OFFSET) < 1.9;
      if (distToTarget < nextStation.stopLength && onLane && Math.abs(this.speed) < 2.2) {
        this.stopHoldTimer += dt;
        if (this.stopHoldTimer >= STATION_STOP_HOLD_SEC) {
          this.stopHoldTimer = 0;
          this.completedStationIds.add(nextStation.id);
          this.stopOrderIndex += 1;
          this.score += 500;
          this.steam = 100;
          this.happyAnimTimer = 2.2;
          this.audio.playStationComplete();
          this.spawnSparkBurst(this.thomas.root.position, 14);

          if (this.stopOrderIndex >= this.track.stations.length) {
            // Completed all 5 Sodor stations! Victory!
            this.score += Math.round(this.timeRemaining * 12);
            this.phase = 'victory';
            this.saveBestIfNeeded();
            this.audio.playVictoryFanfare();
            this.showToast('Really Useful Engine! All stations complete!', 'gold');
          } else {
            const upcoming = this.track.stations[this.stopOrderIndex];
            this.showToast(
              `${nextStation.name} complete! +500 · Next: ${upcoming.name}`,
              'gold'
            );
          }
          this.emitHud();
        }
      } else {
        this.stopHoldTimer = Math.max(0, this.stopHoldTimer - dt * 1.8);
      }
    }
  }

  private computeRank(): 'Gold' | 'Silver' | 'Bronze' {
    if (this.score >= 3400 || this.timeRemaining >= 55) return 'Gold';
    if (this.score >= 2500 || this.timeRemaining >= 25) return 'Silver';
    return 'Bronze';
  }

  private saveBestIfNeeded(): void {
    const records = loadRecords();
    let changed = false;
    if (this.score > records.bestScore) {
      records.bestScore = this.score;
      this.bestScore = this.score;
      changed = true;
    }
    if (this.phase === 'victory') {
      if (records.bestTime === null || this.playElapsed < records.bestTime) {
        records.bestTime = this.playElapsed;
        changed = true;
      }
      const rank = this.computeRank();
      const rankVal = { Bronze: 1, Silver: 2, Gold: 3 };
      if (!records.bestRank || rankVal[rank] > rankVal[records.bestRank]) {
        records.bestRank = rank;
        changed = true;
      }
    }
    if (changed) saveRecords(records);
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const t = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.x *= 0.96;
      p.vel.z *= 0.96;
      p.vel.y = Math.max(0.8, p.vel.y - dt * 1.2);
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(t, 0.72));
      p.mesh.scale.setScalar(sc);
      (p.mesh.material as THREE.MeshStandardMaterial).opacity = (1 - t) * 0.78;
    }

    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const t = s.age / s.life;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.y -= dt * 12;
      s.mesh.rotation.x += dt * 8;
      s.mesh.rotation.y += dt * 6;
      s.mesh.scale.setScalar(1 - t * 0.8);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - t;
    }
  }

  private updateCamera(dt: number, instant: boolean): void {
    this.track.sampleAtU(this.trainU, this.lateralOffset, _vPos, _vTan, _vRight);
    const speedRatio = Math.min(1, Math.abs(this.speed) / MAX_FORWARD_SPEED);

    // Subtle wide-angle speed sensation on boost
    const targetFov = this.phase === 'title' ? 50 : this.boosting ? 65 : 56 + speedRatio * 4;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.phase === 'title' && !this.userOrbitedOnTitle) {
      // Gentle heroic 2009 showcase orbit showing Thomas's smiling face, headlamp & sunny hills
      this.targetOrbitYaw = Math.PI - 0.56 + Math.sin(this.elapsed * 0.28) * 0.28;
      this.targetOrbitPitch = 0.34 + Math.cos(this.elapsed * 0.24) * 0.05;
      this.targetOrbitDist = 17.5;
    }

    // Smoothly damp spherical orbit coordinates
    if (instant || !this.camInitialized) {
      this.orbitYaw = this.targetOrbitYaw;
      this.orbitPitch = this.targetOrbitPitch;
      this.orbitDist = this.targetOrbitDist;
    } else {
      const orbitDamp = this.isDraggingCam ? 16 : 7.5;
      this.orbitYaw = THREE.MathUtils.damp(this.orbitYaw, this.targetOrbitYaw, orbitDamp, dt);
      this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, this.targetOrbitPitch, orbitDamp, dt);
      this.orbitDist = THREE.MathUtils.damp(this.orbitDist, this.targetOrbitDist, 8.5, dt);
    }

    // Convert spherical orbit (yaw=0 behind Thomas, PI=in front, high pitch up to 81°) into world offset
    const cosP = Math.cos(this.orbitPitch);
    const sinP = Math.sin(this.orbitPitch);
    const dist = this.orbitDist + (this.phase === 'playing' ? speedRatio * 1.4 : 0);
    const fwdOff = -Math.cos(this.orbitYaw) * cosP * dist;
    const rightOff = Math.sin(this.orbitYaw) * cosP * dist;
    const upOff = sinP * dist + 2.4;

    _vCamTarget
      .copy(_vPos)
      .addScaledVector(_vTan, fwdOff)
      .addScaledVector(_vRight, rightOff);
    _vCamTarget.y += upOff;

    // Look slightly ahead of Thomas when chasing, or centered on Thomas when inspecting closely/from front
    const lookLead = Math.max(-1.0, Math.cos(this.orbitYaw) * (this.orbitDist > 16 ? 5.5 : 1.2));
    _vCamLook.copy(_vPos).addScaledVector(_vTan, lookLead);
    _vCamLook.y += 2.35;

    // Keep camera safely above hills
    const minGround = this.track.groundHeightAt(_vCamTarget.x, _vCamTarget.z) + 2.2;
    if (_vCamTarget.y < minGround) _vCamTarget.y = minGround;

    if (instant || !this.camInitialized) {
      this.camPos.copy(_vCamTarget);
      this.camLook.copy(_vCamLook);
      this.camInitialized = true;
    } else {
      const dampAmt = this.isDraggingCam ? 14 : 6.2;
      this.camPos.x = THREE.MathUtils.damp(this.camPos.x, _vCamTarget.x, dampAmt, dt);
      this.camPos.y = THREE.MathUtils.damp(this.camPos.y, _vCamTarget.y, dampAmt, dt);
      this.camPos.z = THREE.MathUtils.damp(this.camPos.z, _vCamTarget.z, dampAmt, dt);

      this.camLook.x = THREE.MathUtils.damp(this.camLook.x, _vCamLook.x, 8.0, dt);
      this.camLook.y = THREE.MathUtils.damp(this.camLook.y, _vCamLook.y, 8.0, dt);
      this.camLook.z = THREE.MathUtils.damp(this.camLook.z, _vCamLook.z, 8.0, dt);
    }

    // Decaying camera shake
    _vTmp.copy(this.camPos);
    if (this.shakeAmp > 0.01) {
      _vTmp.x += (Math.random() - 0.5) * this.shakeAmp;
      _vTmp.y += (Math.random() - 0.5) * this.shakeAmp * 0.7;
    }

    this.camera.position.copy(_vTmp);
    this.camera.lookAt(this.camLook);
  }

  private emitHud(): void {
    const nextIdx = Math.min(this.stopOrderIndex, this.track.stations.length - 1);
    const nextSt = this.track.stations[nextIdx];
    const distToStation = Math.round(
      Math.max(0, Math.abs(signedLoopDelta(this.trainU, nextSt.u)) * this.track.length)
    );
    const onLane = Math.abs(this.lateralOffset - nextSt.lane * LANE_OFFSET) < 1.9;
    const inStopZone =
      this.mode === 'express' &&
      this.stopOrderIndex < this.track.stations.length &&
      distToStation < nextSt.stopLength &&
      onLane;

    // Detect closest hazard ahead for telegraph icon
    let hazardAhead = false;
    let hazardLane: TrackLane = 1;
    let hazardDistance = 999;
    let whistlePrompt = false;

    for (const a of this.world.animals) {
      if (a.state !== 'on_track') continue;
      const d = signedLoopDelta(this.trainU, a.u) * this.track.length;
      if (d > 2 && d < 62 && d < hazardDistance) {
        hazardAhead = true;
        hazardLane = a.lane;
        hazardDistance = Math.round(d);
        whistlePrompt = true;
      }
    }
    for (const tr of this.world.trucks) {
      const d = signedLoopDelta(this.trainU, tr.u) * this.track.length;
      if (d > 2 && d < 68 && d < hazardDistance) {
        hazardAhead = true;
        hazardLane = tr.lane;
        hazardDistance = Math.round(d);
        whistlePrompt = false;
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      speedMph: Math.round(Math.abs(this.speed) * 2.24),
      maxSpeedMph: Math.round(MAX_FORWARD_SPEED * 2.24),
      throttle: THREE.MathUtils.clamp(this.speed / MAX_FORWARD_SPEED, -1, 1),
      steam: Math.round(this.steam),
      boosting: this.boosting,
      whistleCooldown: Math.min(1, this.whistleCooldown / 1.1),
      lane: this.lane,
      score: this.score,
      bestScore: Math.max(this.bestScore, this.score),
      starsCollected: this.starsCollected,
      totalStars: this.world.stars.length,
      combo: this.combo,
      stopsCompleted: this.stopOrderIndex,
      totalStops: this.track.stations.length,
      nextStationName: nextSt.name,
      nextStationDistance: distToStation,
      nextStationLane: nextSt.lane,
      inStopZone,
      stopHoldProgress: Math.min(1, this.stopHoldTimer / STATION_STOP_HOLD_SEC),
      timeRemaining: Math.ceil(this.timeRemaining),
      elapsedTime: this.playElapsed,
      rank: this.computeRank(),
      toastMessage: this.toastTimer > 0 ? this.toastMessage : '',
      toastTone: this.toastTone,
      toastId: this.toastId,
      hazardAhead,
      hazardLane,
      hazardDistance,
      whistlePrompt,
      lapsCompleted: this.lapsCompleted,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheelBound);
    this.renderer.domElement.removeEventListener('dblclick', this.handleDoubleClickBound);

    this.puffGeo.dispose();
    this.sparkGeo.dispose();
    for (const p of this.puffs) (p.mesh.material as THREE.Material).dispose();
    for (const s of this.sparks) (s.mesh.material as THREE.Material).dispose();

    this.thomas.dispose();
    this.annie.dispose();
    this.clarabel.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.audio.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
