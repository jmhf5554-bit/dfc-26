import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { matchAudio } from './audio';
import {
  createBallTexture,
  createContactShadowTexture,
  createPlayerSpriteSheet,
  createTurfArrowTexture,
  PlayerKitSpec,
} from './pixelSprites';
import {
  buildStadium,
  GOAL_DEPTH,
  GOAL_HALF_W,
  GOAL_HEIGHT,
  GOAL_LINE_Z,
  PITCH_HALF_L,
  PITCH_HALF_W,
  StadiumRig,
} from './stadiumBuilder';
import {
  CameraPreset,
  MatchSettings,
  MatchSnapshot,
  PlayerHudTag,
  StadiumAtmosphere,
  TeamId,
} from './types';

interface SimPlayer {
  id: string;
  name: string;
  ovr: number;
  number: number;
  team: TeamId;
  role: 'ST' | 'LW' | 'RW' | 'CM' | 'CB' | 'GK';
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  homePos: THREE.Vector3;
  facingAngle: number;
  animTime: number;
  kickCooldown: number;
  diveTimer: number;
  diveDir: number;
  mesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  texture: THREE.CanvasTexture;
  material: THREE.MeshLambertMaterial;
}

// Pre-allocated zero-GC scratch vectors
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3(0, 1.4, -35);
const _proj = new THREE.Vector3();

export class PixelMatchEngine {
  private container: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private orbitControls!: OrbitControls;
  private stadium!: StadiumRig;
  private isSoftwareGl = false;

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  private players: SimPlayer[] = [];
  private controlledId = 'home-9';
  private lastTouchTeam: TeamId = 'home';
  private lastTouchName = 'SILVA';

  private ballMesh!: THREE.Mesh;
  private ballShadow!: THREE.Mesh;
  private ballPos = new THREE.Vector3(0, 0.22, 18);
  private ballVel = new THREE.Vector3(0, 0, -2.5);
  private ballRadius = 0.22;

  private turfArrowMesh!: THREE.Mesh;
  private ballTargetRing!: THREE.Mesh;

  private settings: MatchSettings = {
    cameraPreset: 'pro',
    pixelPreset: '1080p',
    atmosphere: 'night',
    autoPlay: false,
    muted: false,
  };

  private homeScore = 1;
  private awayScore = 0;
  private matchSeconds = 75 * 60 + 18;
  private stamina = 96;
  private shotCharge = 0;
  private isChargingShot = false;
  private goalResetTimer = 0;
  private goalBanner: { scorer: string; team: TeamId } | null = null;
  private crowdAnimTimer = 0;
  private crowdFrame = 0;

  // Input tracking
  private keys = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualSprint = false;
  private idleDemoTimer = 0;
  private hasUserInteracted = false;

  private frameId = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private tagEmitAccum = 0;
  private warmupTimer = 0;
  private slowFrameCount = 0;
  private lowPowerActive = false;
  private lastSnapshotKey = '';

  private onSnapshot: (snap: MatchSnapshot) => void;
  private tagListeners = new Set<(tags: PlayerHudTag[]) => void>();
  private webglError: string | null = null;
  private disposed = false;

  private extraDisposables: { dispose: () => void }[] = [];

  constructor(container: HTMLElement, onSnapshot: (snap: MatchSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.init();
  }

  public subscribeTags(cb: (tags: PlayerHudTag[]) => void): () => void {
    this.tagListeners.add(cb);
    return () => {
      this.tagListeners.delete(cb);
    };
  }

  private detectSoftwareGl(): boolean {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private init() {
    this.isSoftwareGl = this.detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch {
      this.webglError = 'WebGL indisponível neste navegador.';
      this.emitSnapshot(true);
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const canvas = this.renderer.domElement;
    canvas.className = 'crisp-canvas w-full h-full block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.imageRendering = 'auto';
    this.container.appendChild(canvas);

    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.5, 290);
    this.camera.position.set(0, 4.6, 30);

    this.orbitControls = new OrbitControls(this.camera, canvas);
    this.orbitControls.enableDamping = !this.isSoftwareGl;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.orbitControls.minDistance = 8;
    this.orbitControls.maxDistance = 120;
    this.orbitControls.enabled = false;

    // 3-Point Lightweight Stadium Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x60a5fa, 0x102819, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.9);
    this.keyLight.position.set(28, 54, 24);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 130;
    const d = 44;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.85);
    this.rimLight.position.set(-30, 34, -45);
    this.scene.add(this.rimLight);

    // Build Stadium
    this.stadium = buildStadium();
    this.scene.add(this.stadium.group);

    // Build Ball + Shadow + Ground Indicators
    this.buildBallAndIndicators();

    // Spawn Players
    this.spawnPlayers();

    // Apply initial atmosphere & pixel resolution
    this.applyAtmosphere(this.settings.atmosphere);
    this.updateSize();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private buildBallAndIndicators() {
    const ballTex = createBallTexture();
    const ballGeo = new THREE.SphereGeometry(this.ballRadius, 10, 8);
    const ballMat = new THREE.MeshLambertMaterial({ map: ballTex });
    this.ballMesh = new THREE.Mesh(ballGeo, ballMat);
    this.ballMesh.castShadow = !this.isSoftwareGl;
    this.ballMesh.position.copy(this.ballPos);
    this.scene.add(this.ballMesh);

    const shadowTex = createContactShadowTexture();
    const ballShadowGeo = new THREE.PlaneGeometry(0.65, 0.45);
    ballShadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.ballShadow = new THREE.Mesh(ballShadowGeo, shadowMat);
    this.ballShadow.position.set(this.ballPos.x, 0.03, this.ballPos.z);
    this.scene.add(this.ballShadow);

    // Dribble / Pass direction chevrons on pitch (like Ref 2)
    const arrowTex = createTurfArrowTexture();
    const arrowGeo = new THREE.PlaneGeometry(3.2, 1.3);
    arrowGeo.rotateX(-Math.PI / 2);
    const arrowMat = new THREE.MeshBasicMaterial({
      map: arrowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.turfArrowMesh = new THREE.Mesh(arrowGeo, arrowMat);
    this.turfArrowMesh.position.set(0, 0.04, 15);
    this.scene.add(this.turfArrowMesh);

    // Subtle yellow target ring under ball (like Ref 1)
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 16);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.ballTargetRing = new THREE.Mesh(ringGeo, ringMat);
    this.ballTargetRing.position.set(0, 0.035, 18);
    this.scene.add(this.ballTargetRing);

    this.extraDisposables.push(
      ballTex,
      ballGeo,
      ballMat,
      shadowTex,
      ballShadowGeo,
      shadowMat,
      arrowTex,
      arrowGeo,
      arrowMat,
      ringGeo,
      ringMat,
    );
  }

  private spawnPlayers() {
    const shadowTex = createContactShadowTexture();
    const playerGeo = new THREE.PlaneGeometry(1.75, 2.2);
    const shadowGeo = new THREE.PlaneGeometry(1.4, 0.85);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    this.extraDisposables.push(shadowTex, playerGeo, shadowGeo, shadowMat);

    const roster: {
      id: string;
      name: string;
      ovr: number;
      team: TeamId;
      role: SimPlayer['role'];
      pos: [number, number];
      kit: PlayerKitSpec;
    }[] = [
      // Home Team (Sky Blue / Royal Blue attacking North Goal -Z)
      {
        id: 'home-9',
        name: 'SILVA',
        ovr: 86,
        team: 'home',
        role: 'ST',
        pos: [0.6, 19.5],
        kit: {
          jerseyPrimary: '#0369a1',
          jerseySecondary: '#7dd3fc',
          striped: false,
          shorts: '#0c4a6e',
          socks: '#f8fafc',
          cleats: '#ef4444',
          skin: '#ebb894',
          hair: '#334155',
          hairStyle: 'fade',
          number: 9,
        },
      },
      {
        id: 'home-7',
        name: 'RENZIN',
        ovr: 72,
        team: 'home',
        role: 'RW',
        pos: [9.5, 11.0],
        kit: {
          jerseyPrimary: '#38bdf8',
          jerseySecondary: '#ffffff',
          striped: false,
          shorts: '#ffffff',
          socks: '#38bdf8',
          cleats: '#ef4444',
          skin: '#f5cfa8',
          hair: '#facc15',
          hairStyle: 'blonde',
          number: 7,
        },
      },
      {
        id: 'home-11',
        name: 'LUCAS',
        ovr: 81,
        team: 'home',
        role: 'LW',
        pos: [-11.5, 13.0],
        kit: {
          jerseyPrimary: '#0369a1',
          jerseySecondary: '#7dd3fc',
          striped: false,
          shorts: '#0c4a6e',
          socks: '#f8fafc',
          cleats: '#22c55e',
          skin: '#c68b59',
          hair: '#0f172a',
          hairStyle: 'curly',
          number: 11,
        },
      },
      {
        id: 'home-8',
        name: 'PAIVA',
        ovr: 79,
        team: 'home',
        role: 'CM',
        pos: [-3.5, 29.0],
        kit: {
          jerseyPrimary: '#0369a1',
          jerseySecondary: '#7dd3fc',
          striped: false,
          shorts: '#0c4a6e',
          socks: '#f8fafc',
          cleats: '#facc15',
          skin: '#eab68c',
          hair: '#451a03',
          hairStyle: 'short',
          number: 8,
        },
      },
      // Away Team (Striped Black & White defending North Goal -Z)
      {
        id: 'away-2',
        name: 'LEITE',
        ovr: 77,
        team: 'away',
        role: 'CB',
        pos: [-2.8, 12.5],
        kit: {
          jerseyPrimary: '#1e293b',
          jerseySecondary: '#f1f5f9',
          striped: true,
          shorts: '#0f172a',
          socks: '#f8fafc',
          cleats: '#f8fafc',
          skin: '#b87a52',
          hair: '#451a03',
          hairStyle: 'curly',
          number: 2,
        },
      },
      {
        id: 'away-4',
        name: 'SUTALO',
        ovr: 78,
        team: 'away',
        role: 'CB',
        pos: [3.4, -22.0],
        kit: {
          jerseyPrimary: '#1e293b',
          jerseySecondary: '#f1f5f9',
          striped: true,
          shorts: '#0f172a',
          socks: '#f8fafc',
          cleats: '#ef4444',
          skin: '#f2c59f',
          hair: '#1e293b',
          hairStyle: 'short',
          number: 4,
        },
      },
      {
        id: 'away-5',
        name: 'KONE',
        ovr: 76,
        team: 'away',
        role: 'CB',
        pos: [-7.0, -24.5],
        kit: {
          jerseyPrimary: '#1e293b',
          jerseySecondary: '#f1f5f9',
          striped: true,
          shorts: '#0f172a',
          socks: '#f8fafc',
          cleats: '#38bdf8',
          skin: '#7c4a2d',
          hair: '#090d16',
          hairStyle: 'fade',
          number: 5,
        },
      },
      {
        id: 'away-6',
        name: 'DIAS',
        ovr: 80,
        team: 'away',
        role: 'CM',
        pos: [6.8, -6.0],
        kit: {
          jerseyPrimary: '#1e293b',
          jerseySecondary: '#f1f5f9',
          striped: true,
          shorts: '#0f172a',
          socks: '#f8fafc',
          cleats: '#facc15',
          skin: '#e0a97d',
          hair: '#1e293b',
          hairStyle: 'short',
          number: 6,
        },
      },
      // Away Goalkeeper
      {
        id: 'away-1',
        name: 'COSTA',
        ovr: 82,
        team: 'away',
        role: 'GK',
        pos: [0, -48.5],
        kit: {
          jerseyPrimary: '#eab308',
          jerseySecondary: '#0f172a',
          striped: false,
          shorts: '#0f172a',
          socks: '#eab308',
          cleats: '#f8fafc',
          skin: '#efc29b',
          hair: '#334155',
          hairStyle: 'short',
          number: 1,
        },
      },
    ];

    roster.forEach((spec) => {
      const texture = createPlayerSpriteSheet(spec.kit);
      texture.repeat.set(0.25, 0.5);
      texture.offset.set(0, 0.5);

      const mat = new THREE.MeshLambertMaterial({
        map: texture,
        alphaTest: 0.4,
        side: THREE.DoubleSide,
      });

      const mesh = new THREE.Mesh(playerGeo, mat);
      mesh.position.set(spec.pos[0], 1.1, spec.pos[1]);
      mesh.castShadow = !this.isSoftwareGl;
      this.scene.add(mesh);

      const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.set(spec.pos[0], 0.03, spec.pos[1]);
      this.scene.add(shadowMesh);

      this.extraDisposables.push(texture, mat);

      this.players.push({
        id: spec.id,
        name: spec.name,
        ovr: spec.ovr,
        number: spec.kit.number,
        team: spec.team,
        role: spec.role,
        pos: new THREE.Vector3(spec.pos[0], 0, spec.pos[1]),
        vel: new THREE.Vector3(),
        homePos: new THREE.Vector3(spec.pos[0], 0, spec.pos[1]),
        facingAngle: spec.team === 'home' ? Math.PI : 0,
        animTime: Math.random() * 4,
        kickCooldown: 0,
        diveTimer: 0,
        diveDir: 0,
        mesh,
        shadowMesh,
        texture,
        material: mat,
      });
    });
  }

  public setSettings(partial: Partial<MatchSettings>) {
    const prevPixel = this.settings.pixelPreset;
    const prevAtmo = this.settings.atmosphere;
    const prevCam = this.settings.cameraPreset;

    this.settings = { ...this.settings, ...partial };
    matchAudio.setMuted(this.settings.muted);

    if (partial.pixelPreset && partial.pixelPreset !== prevPixel) {
      this.updateSize();
    }
    if (partial.atmosphere && partial.atmosphere !== prevAtmo) {
      this.applyAtmosphere(this.settings.atmosphere);
    }
    if (partial.cameraPreset && partial.cameraPreset !== prevCam) {
      this.orbitControls.enabled = this.settings.cameraPreset === 'orbit';
      if (this.settings.cameraPreset === 'orbit') {
        const controlled = this.getControlledPlayer();
        this.orbitControls.target.set(controlled.pos.x, 1.5, controlled.pos.z - 12);
        this.orbitControls.update();
      }
    }
    this.emitSnapshot();
  }

  private applyAtmosphere(atmo: StadiumAtmosphere) {
    this.stadium.setAtmosphere(atmo);

    if (atmo === 'night') {
      this.scene.background = new THREE.Color(0x0c1e3e);
      this.scene.fog = new THREE.FogExp2(0x10264c, 0.0036);
      this.keyLight.color.setHex(0xfff9eb);
      this.keyLight.intensity = 2.05;
      this.hemiLight.color.setHex(0x60a5fa);
      this.hemiLight.groundColor.setHex(0x123320);
      this.hemiLight.intensity = 0.92;
      this.rimLight.color.setHex(0xbae6fd);
      this.rimLight.intensity = 0.95;
    } else {
      this.scene.background = new THREE.Color(0xc5e3ff);
      this.scene.fog = new THREE.FogExp2(0xc5e3ff, 0.0026);
      this.keyLight.color.setHex(0xfff7e6);
      this.keyLight.intensity = 2.65;
      this.hemiLight.color.setHex(0xdbeafe);
      this.hemiLight.groundColor.setHex(0x1b4d2e);
      this.hemiLight.intensity = 1.15;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.5;
    }
  }

  public resetPlay() {
    matchAudio.unlock();
    matchAudio.playWhistle();
    this.goalBanner = null;
    this.goalResetTimer = 0;
    this.shotCharge = 0;
    this.isChargingShot = false;
    this.controlledId = 'home-9';

    this.players.forEach((p) => {
      p.pos.copy(p.homePos);
      p.vel.set(0, 0, 0);
      p.diveTimer = 0;
      p.kickCooldown = 0;
    });

    this.ballPos.set(0.4, this.ballRadius, 18.2);
    this.ballVel.set(0, 0, -1.8);
    this.stamina = 98;
    this.emitSnapshot();
  }

  public setVirtualInput(x: number, z: number, sprint: boolean) {
    if (Math.abs(x) > 0.05 || Math.abs(z) > 0.05) {
      this.hasUserInteracted = true;
      this.idleDemoTimer = 0;
    }
    this.virtualMoveX = x;
    this.virtualMoveZ = z;
    this.virtualSprint = sprint;
  }

  public triggerPass() {
    matchAudio.unlock();
    this.hasUserInteracted = true;
    this.idleDemoTimer = 0;
    const player = this.getControlledPlayer();
    if (player.pos.distanceTo(this.ballPos) < 2.6 && player.kickCooldown <= 0) {
      this.performPass(player);
    } else {
      // Switch to player closest to ball when defending
      this.switchToClosestHomePlayer();
    }
  }

  public startShotCharge() {
    matchAudio.unlock();
    this.hasUserInteracted = true;
    this.idleDemoTimer = 0;
    if (!this.isChargingShot) {
      this.isChargingShot = true;
      this.shotCharge = 0.15;
    }
  }

  public releaseShot() {
    if (!this.isChargingShot) return;
    const power = Math.min(1, Math.max(0.25, this.shotCharge));
    this.isChargingShot = false;
    this.shotCharge = 0;

    const player = this.getControlledPlayer();
    if (player.pos.distanceTo(this.ballPos) < 2.8 && player.kickCooldown <= 0) {
      this.performShot(player, power);
    }
  }

  private getControlledPlayer(): SimPlayer {
    return this.players.find((p) => p.id === this.controlledId) || this.players[0];
  }

  private switchToClosestHomePlayer() {
    let best: SimPlayer | null = null;
    let bestDist = Infinity;
    for (const p of this.players) {
      if (p.team !== 'home') continue;
      const d = p.pos.distanceTo(this.ballPos);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    if (best) this.controlledId = best.id;
  }

  private performPass(passer: SimPlayer) {
    // Pick best forward/open teammate
    let target: SimPlayer | null = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.team !== 'home' || mate.id === passer.id) continue;
      const dist = mate.pos.distanceTo(passer.pos);
      const forwardBias = (passer.pos.z - mate.pos.z) * 1.4;
      const score = forwardBias - dist * 0.35;
      if (score > bestScore) {
        bestScore = score;
        target = mate;
      }
    }
    if (!target) return;

    _v1.copy(target.pos).addScaledVector(target.vel, 0.45).sub(this.ballPos);
    _v1.y = 0;
    const dist = Math.max(1, _v1.length());
    _v1.normalize();

    const speed = Math.min(26, 13 + dist * 0.55);
    this.ballVel.set(_v1.x * speed, 1.8, _v1.z * speed);
    passer.kickCooldown = 0.45;
    this.lastTouchTeam = passer.team;
    this.lastTouchName = passer.name;
    this.controlledId = target.id;
    matchAudio.playKick(0.45);
  }

  private performShot(shooter: SimPlayer, power: number) {
    // Aim toward North Goal with directional curve from input
    const aimOffset = this.getMoveVector().x * 3.1;
    const targetX = THREE.MathUtils.clamp(aimOffset, -GOAL_HALF_W + 0.35, GOAL_HALF_W - 0.35);
    _v1.set(targetX - this.ballPos.x, 0, -GOAL_LINE_Z - this.ballPos.z).normalize();

    const speed = 22 + power * 18;
    const loft = 2.6 + power * 5.2;
    this.ballVel.set(_v1.x * speed, loft, _v1.z * speed);
    shooter.kickCooldown = 0.55;
    this.lastTouchTeam = shooter.team;
    this.lastTouchName = shooter.name;
    matchAudio.playKick(power);
  }

  private getMoveVector(): { x: number; z: number; sprint: boolean } {
    let x = this.virtualMoveX;
    let z = this.virtualMoveZ;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;

    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }

    const sprint = this.virtualSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    return { x, z, sprint };
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    matchAudio.unlock();
    this.keys.add(e.code);

    if (
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)
    ) {
      this.hasUserInteracted = true;
      this.idleDemoTimer = 0;
    }

    if (e.code === 'Space' || e.code === 'KeyX') {
      this.triggerPass();
    } else if (e.code === 'KeyF' || e.code === 'KeyE') {
      this.startShotCharge();
    } else if (e.code === 'KeyR') {
      this.resetPlay();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyF' || e.code === 'KeyE') {
      this.releaseShot();
    }
  };

  private handleResize = () => {
    this.updateSize();
  };

  private updateSize() {
    if (!this.renderer || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const canvas = this.renderer.domElement;

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    if (this.settings.pixelPreset === '1080p') {
      const rawDpr = Math.min(window.devicePixelRatio || 1, 2);
      // Cap effective internal resolution at 1080p so weak HiDPI laptops don't render 4K
      const cappedDpr = h > 0 ? Math.max(1, Math.min(rawDpr, 1080 / h)) : rawDpr;
      this.renderer.setPixelRatio(this.isSoftwareGl || this.lowPowerActive ? 1 : cappedDpr);
      this.renderer.setSize(w, h, false);
      canvas.style.imageRendering = 'auto';
      canvas.classList.remove('pixelated-canvas');
      canvas.classList.add('crisp-canvas');
    } else if (this.settings.pixelPreset === '720p') {
      this.renderer.setPixelRatio(1);
      const scale = 0.67;
      const targetW = Math.max(320, Math.round(w * scale));
      const targetH = Math.max(180, Math.round(h * scale));
      this.renderer.setSize(targetW, targetH, false);
      canvas.style.imageRendering = 'auto';
      canvas.classList.remove('pixelated-canvas');
      canvas.classList.add('crisp-canvas');
    } else {
      this.renderer.setPixelRatio(1);
      const pixelH = 240;
      const pixelW = Math.max(160, Math.round((pixelH * w) / h));
      this.renderer.setSize(pixelW, pixelH, false);
      canvas.style.imageRendering = 'pixelated';
      canvas.classList.remove('crisp-canvas');
      canvas.classList.add('pixelated-canvas');
    }

    canvas.style.width = '100%';
    canvas.style.height = '100%';
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.webglError = 'Contexto WebGL perdido. Tentando restaurar...';
    this.emitSnapshot(true);
  };

  private handleContextRestored = () => {
    this.webglError = null;
    this.lastTime = performance.now();
    this.scheduleNextTick();
  };

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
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

  private tick() {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTime) / 1000);
    const dt = Math.min(0.05, rawDt);
    this.lastTime = now;

    // Adaptive FPS guard for low-end PCs (ignores initial 1.5s warmup & tab-switch spikes)
    this.warmupTimer += dt;
    if (!this.isSoftwareGl && !this.lowPowerActive && this.warmupTimer > 1.5 && rawDt < 0.25) {
      if (rawDt > 0.036) {
        this.slowFrameCount++;
        if (this.slowFrameCount >= 24) {
          this.lowPowerActive = true;
          this.renderer.shadowMap.enabled = false;
          this.updateSize();
        }
      } else if (this.slowFrameCount > 0) {
        this.slowFrameCount--;
      }
    }

    this.stepSimulation(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    // Emit player screen coordinates directly to DOM overlay (zero React re-renders)
    this.tagEmitAccum += dt;
    if (this.tagEmitAccum >= 0.033) {
      this.tagEmitAccum = 0;
      this.emitTags();
    }

    // Only notify React HUD when discrete HUD values change
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitSnapshot();
    }

    this.scheduleNextTick();
  }

  private stepSimulation(dt: number) {
    // Match clock & scrolling stadium LEDs
    this.matchSeconds += dt * 4.5;
    this.stadium.ledTexture.offset.x = (this.stadium.ledTexture.offset.x + dt * 0.08) % 1;

    // Animated pixel crowd bounce
    this.crowdAnimTimer += dt;
    if (this.crowdAnimTimer > 0.36) {
      this.crowdAnimTimer = 0;
      this.crowdFrame = 1 - this.crowdFrame;
      const tex = this.stadium.crowdTextures[this.crowdFrame];
      this.stadium.crowdMaterials.forEach((m) => {
        if (m.map !== tex) {
          m.map = tex;
          m.needsUpdate = true;
        }
      });
    }

    // Goal celebration reset timer
    if (this.goalResetTimer > 0) {
      this.goalResetTimer -= dt;
      if (this.goalResetTimer <= 0) {
        this.resetPlay();
      }
    }

    // Shot charge meter
    if (this.isChargingShot) {
      this.shotCharge = Math.min(1, this.shotCharge + dt * 1.45);
    }

    const controlled = this.getControlledPlayer();
    const move = this.getMoveVector();
    const userMoving = Math.abs(move.x) > 0.05 || Math.abs(move.z) > 0.05;

    if (!userMoving && !this.hasUserInteracted) {
      this.idleDemoTimer += dt;
    }

    const useDemoAi = this.settings.autoPlay || (!this.hasUserInteracted && this.idleDemoTimer > 0.25);

    // Update all players
    for (const p of this.players) {
      if (p.kickCooldown > 0) p.kickCooldown -= dt;
      if (p.diveTimer > 0) p.diveTimer -= dt;

      const isControlled = p.id === this.controlledId && !useDemoAi;
      let targetVx = 0;
      let targetVz = 0;
      let maxSpeed = 6.2;

      if (isControlled) {
        const sprinting = move.sprint && this.stamina > 4 && userMoving;
        maxSpeed = sprinting ? 9.4 : 6.7;
        targetVx = move.x * maxSpeed;
        targetVz = move.z * maxSpeed;

        if (sprinting) {
          this.stamina = Math.max(0, this.stamina - dt * 20);
        } else {
          this.stamina = Math.min(100, this.stamina + dt * 14);
        }
      } else if (p.team === 'home') {
        // Home AI / Demo Striker
        const distToBall = p.pos.distanceTo(this.ballPos);
        const isBallCarrier = distToBall < 1.6;

        if (p.id === this.controlledId && useDemoAi) {
          if (distToBall > 1.35) {
            _v1.copy(this.ballPos).sub(p.pos).setY(0).normalize();
            maxSpeed = 7.4;
            targetVx = _v1.x * maxSpeed;
            targetVz = _v1.z * maxSpeed;
          } else {
            // Dribble toward North Goal with subtle slalom weave
            const weave = Math.sin(this.matchSeconds * 0.14) * 0.45;
            _v1.set(-p.pos.x * 0.08 + weave, 0, -1).normalize();
            maxSpeed = 7.1;
            targetVx = _v1.x * maxSpeed;
            targetVz = _v1.z * maxSpeed;

            // Shoot automatically when in prime shooting range!
            if (p.pos.z < -25 && p.kickCooldown <= 0 && this.goalResetTimer <= 0) {
              this.performShot(p, 0.72);
            } else if (p.pos.z < 5 && Math.random() < dt * 0.28 && p.kickCooldown <= 0) {
              this.performPass(p);
            }
          }
        } else if (isBallCarrier && useDemoAi) {
          _v1.set(-p.pos.x * 0.1, 0, -1).normalize();
          targetVx = _v1.x * 6.8;
          targetVz = _v1.z * 6.8;
          if (p.pos.z < -24 && p.kickCooldown <= 0 && this.goalResetTimer <= 0) {
            this.performShot(p, 0.78);
          }
        } else {
          // Teammate support runs alongside/ahead of ball
          const supportZ = THREE.MathUtils.clamp(this.ballPos.z - 8, -40, 25);
          const supportX = p.homePos.x;
          _v1.set(supportX - p.pos.x, 0, supportZ - p.pos.z);
          if (_v1.lengthSq() > 2.2) {
            _v1.normalize();
            targetVx = _v1.x * 6.0;
            targetVz = _v1.z * 6.0;
          }
        }
      } else if (p.role === 'GK') {
        // Goalkeeper tracks ball X across goal mouth and dives on fast shots
        const gkX = THREE.MathUtils.clamp(this.ballPos.x * 0.48, -GOAL_HALF_W + 0.6, GOAL_HALF_W - 0.6);
        const gkZ = -GOAL_LINE_Z + 1.5;
        _v1.set(gkX - p.pos.x, 0, gkZ - p.pos.z);
        if (_v1.length() > 0.2) {
          _v1.normalize();
          targetVx = _v1.x * 5.6;
          targetVz = _v1.z * 5.6;
        }
        // GK save check
        if (this.ballPos.distanceTo(p.pos) < 1.35 && this.ballVel.z < -6 && p.diveTimer <= 0) {
          p.diveTimer = 0.6;
          p.diveDir = Math.sign(this.ballPos.x - p.pos.x) || 1;
          this.ballVel.z = Math.abs(this.ballVel.z) * 0.45 + 6;
          this.ballVel.x += (Math.random() - 0.5) * 9;
          this.ballVel.y = 3.2;
          matchAudio.playKick(0.6);
        }
      } else {
        // Away Defenders jockey and press ball carrier
        const distBall = p.pos.distanceTo(this.ballPos);
        const press = distBall < 18 || p.role === 'CM';
        if (press && this.goalResetTimer <= 0) {
          // Jockey between ball and goal
          const targetX = this.ballPos.x * 0.8 + p.homePos.x * 0.2;
          const targetZ = this.ballPos.z - 2.4;
          _v1.set(targetX - p.pos.x, 0, targetZ - p.pos.z);
          if (_v1.length() > 0.5) {
            _v1.normalize();
            const spd = distBall < 7 ? 5.9 : 4.8;
            targetVx = _v1.x * spd;
            targetVz = _v1.z * spd;
          }
        } else {
          _v1.set(p.homePos.x - p.pos.x, 0, p.homePos.z - p.pos.z);
          if (_v1.length() > 1) {
            _v1.normalize();
            targetVx = _v1.x * 4.2;
            targetVz = _v1.z * 4.2;
          }
        }

        // Occasional defender tackle/clearance if very close
        if (distBall < 1.05 && p.kickCooldown <= 0 && this.goalResetTimer <= 0) {
          p.kickCooldown = 1.1;
          this.ballVel.set((Math.random() - 0.5) * 10, 2.2, 13);
          this.lastTouchTeam = 'away';
          this.lastTouchName = p.name;
          matchAudio.playKick(0.5);
        }
      }

      // Smooth acceleration
      p.vel.x = THREE.MathUtils.damp(p.vel.x, targetVx, 10, dt);
      p.vel.z = THREE.MathUtils.damp(p.vel.z, targetVz, 10, dt);
      p.pos.x = THREE.MathUtils.clamp(p.pos.x + p.vel.x * dt, -PITCH_HALF_W + 1, PITCH_HALF_W - 1);
      p.pos.z = THREE.MathUtils.clamp(p.pos.z + p.vel.z * dt, -GOAL_LINE_Z + 0.5, GOAL_LINE_Z - 0.5);

      const speed = Math.hypot(p.vel.x, p.vel.z);
      if (speed > 0.3) {
        p.facingAngle = Math.atan2(p.vel.x, p.vel.z);
        p.animTime += dt * (2.6 + speed * 0.9);
      }

      // Dribble physics when player touches ball
      if (p.team === 'home' && p.kickCooldown <= 0 && this.goalResetTimer <= 0) {
        const dBall = Math.hypot(this.ballPos.x - p.pos.x, this.ballPos.z - p.pos.z);
        if (dBall < 1.15 && this.ballPos.y < 1.1) {
          // Gentle football touch ahead of player's feet
          const dirX = speed > 0.4 ? p.vel.x / speed : 0;
          const dirZ = speed > 0.4 ? p.vel.z / speed : -1;
          const leadDist = 0.72 + speed * 0.04;
          const desiredX = p.pos.x + dirX * leadDist;
          const desiredZ = p.pos.z + dirZ * leadDist;
          this.ballVel.x = THREE.MathUtils.damp(this.ballVel.x, (desiredX - this.ballPos.x) * 11, 14, dt);
          this.ballVel.z = THREE.MathUtils.damp(this.ballVel.z, (desiredZ - this.ballPos.z) * 11, 14, dt);
          this.lastTouchTeam = p.team;
          this.lastTouchName = p.name;
          if (p.id !== this.controlledId && !useDemoAi) {
            this.controlledId = p.id;
          }
        }
      }

      // Sync 3D sprite billboard + UV run animation frame
      const diveDrop = p.diveTimer > 0 ? Math.sin((p.diveTimer / 0.6) * Math.PI) * 0.45 : 0;
      p.mesh.position.set(p.pos.x, 1.1 - diveDrop * 0.3, p.pos.z);
      p.mesh.rotation.y = Math.atan2(
        this.camera.position.x - p.pos.x,
        this.camera.position.z - p.pos.z,
      );
      p.mesh.rotation.z = p.diveTimer > 0 ? p.diveDir * 0.55 : 0;
      p.shadowMesh.position.set(p.pos.x, 0.03, p.pos.z);

      // Determine whether player faces away from camera (row 0) or toward camera (row 1)
      _v2.set(Math.sin(p.facingAngle), 0, Math.cos(p.facingAngle));
      _v3.set(p.pos.x - this.camera.position.x, 0, p.pos.z - this.camera.position.z).normalize();
      const dotCam = _v2.dot(_v3);
      const row = dotCam >= -0.15 ? 0 : 1; // row 0 = away (back number visible), row 1 = front
      const col = speed > 0.4 ? Math.floor(p.animTime) % 4 : 0;
      p.texture.offset.set(col * 0.25, row === 0 ? 0.5 : 0);
    }

    // Ball physics (gravity, bounce, turf friction, goalposts & goal detection)
    this.ballVel.y -= 17.5 * dt;
    this.ballPos.addScaledVector(this.ballVel, dt);

    if (this.ballPos.y < this.ballRadius) {
      this.ballPos.y = this.ballRadius;
      if (this.ballVel.y < -1.4) {
        this.ballVel.y = -this.ballVel.y * 0.52;
      } else {
        this.ballVel.y = 0;
      }
      // Grass rolling friction
      const friction = Math.exp(-1.75 * dt);
      this.ballVel.x *= friction;
      this.ballVel.z *= friction;
    } else {
      // Air drag
      const drag = Math.exp(-0.35 * dt);
      this.ballVel.x *= drag;
      this.ballVel.z *= drag;
    }

    // Goalpost & Crossbar collisions (North Goal)
    if (Math.abs(this.ballPos.z + GOAL_LINE_Z) < 0.35 && this.ballPos.y < GOAL_HEIGHT + 0.2) {
      if (
        Math.abs(Math.abs(this.ballPos.x) - GOAL_HALF_W) < 0.28 &&
        this.ballPos.y <= GOAL_HEIGHT
      ) {
        this.ballVel.z = Math.abs(this.ballVel.z) * 0.7;
        this.ballVel.x = -this.ballVel.x * 0.6;
        matchAudio.playPostClang();
      } else if (
        Math.abs(this.ballPos.x) <= GOAL_HALF_W &&
        Math.abs(this.ballPos.y - GOAL_HEIGHT) < 0.25
      ) {
        this.ballVel.z = Math.abs(this.ballVel.z) * 0.65;
        this.ballVel.y = Math.abs(this.ballVel.y) * 0.6;
        matchAudio.playPostClang();
      }
    }

    // Goal Detection (North Goal at z < -GOAL_LINE_Z)
    if (
      this.goalResetTimer <= 0 &&
      this.ballPos.z < -GOAL_LINE_Z - 0.15 &&
      this.ballPos.z > -GOAL_LINE_Z - GOAL_DEPTH - 0.5 &&
      Math.abs(this.ballPos.x) < GOAL_HALF_W - 0.12 &&
      this.ballPos.y < GOAL_HEIGHT - 0.08
    ) {
      this.homeScore += 1;
      this.goalBanner = {
        scorer: this.lastTouchName,
        team: 'home',
      };
      this.goalResetTimer = 2.6;
      this.ballVel.multiplyScalar(0.28);
      matchAudio.playGoalRoar();
      this.emitSnapshot();
    }

    // Keep ball inside stadium perimeter walls
    if (Math.abs(this.ballPos.x) > PITCH_HALF_W - 0.5) {
      this.ballPos.x = Math.sign(this.ballPos.x) * (PITCH_HALF_W - 0.5);
      this.ballVel.x = -this.ballVel.x * 0.65;
    }
    if (this.ballPos.z < -GOAL_LINE_Z - GOAL_DEPTH + 0.3) {
      this.ballPos.z = -GOAL_LINE_Z - GOAL_DEPTH + 0.3;
      this.ballVel.z = Math.abs(this.ballVel.z) * 0.35;
    }
    if (this.ballPos.z > GOAL_LINE_Z - 0.5) {
      this.ballPos.z = GOAL_LINE_Z - 0.5;
      this.ballVel.z = -Math.abs(this.ballVel.z) * 0.65;
    }

    // Sync ball mesh, spin, shadow, and ground chevrons
    this.ballMesh.position.copy(this.ballPos);
    this.ballMesh.rotation.x -= this.ballVel.z * dt * 2.2;
    this.ballMesh.rotation.z += this.ballVel.x * dt * 2.2;

    const heightRatio = THREE.MathUtils.clamp(1 - this.ballPos.y * 0.12, 0.35, 1);
    this.ballShadow.position.set(this.ballPos.x, 0.03, this.ballPos.z);
    this.ballShadow.scale.setScalar(heightRatio);

    this.ballTargetRing.position.set(this.ballPos.x, 0.035, this.ballPos.z);
    this.ballTargetRing.visible = this.ballPos.y < 1.2;

    // Position directional pixel chevrons (>>>) ahead of the ball toward goal / movement
    const dirAngle = Math.atan2(
      controlled.vel.lengthSq() > 0.3 ? controlled.vel.x : this.ballVel.x,
      controlled.vel.lengthSq() > 0.3 ? controlled.vel.z : this.ballVel.z,
    );
    const arrowAngle =
      Math.hypot(controlled.vel.x, controlled.vel.z) > 0.4 || Math.hypot(this.ballVel.x, this.ballVel.z) > 0.6
        ? dirAngle
        : Math.PI;
    const fx = Math.sin(arrowAngle);
    const fz = Math.cos(arrowAngle);
    this.turfArrowMesh.position.set(this.ballPos.x + fx * 2.3, 0.04, this.ballPos.z + fz * 2.3);
    // Plane points +X in texture space, so rotate around Y to align +X with (fx, fz)
    this.turfArrowMesh.rotation.y = Math.atan2(-fz, fx);
    this.turfArrowMesh.visible = this.ballPos.distanceTo(controlled.pos) < 3.5 && this.goalResetTimer <= 0;
  }

  private updateCamera(dt: number) {
    if (this.settings.cameraPreset === 'orbit') {
      this.orbitControls.update();
      return;
    }

    const p = this.getControlledPlayer();
    const speed = Math.hypot(p.vel.x, p.vel.z);

    if (this.settings.cameraPreset === 'pro') {
      const focusX = THREE.MathUtils.lerp(p.pos.x, this.ballPos.x, 0.45);
      const focusZ = THREE.MathUtils.lerp(p.pos.z, this.ballPos.z, 0.45);

      _camGoalPos.set(focusX * 0.88, 4.75, focusZ + 11.2);
      _camGoalLook.set(focusX * 0.42, 2.2, Math.min(focusZ - 26, -24));

      const targetFov = 55 + Math.min(6, speed * 0.55);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    } else if (this.settings.cameraPreset === 'pro-close') {
      const focusX = THREE.MathUtils.lerp(p.pos.x, this.ballPos.x, 0.52);
      const focusZ = THREE.MathUtils.lerp(p.pos.z, this.ballPos.z, 0.52);

      _camGoalPos.set(focusX * 0.94, 3.35, focusZ + 7.6);
      _camGoalLook.set(focusX * 0.55, 2.0, focusZ - 22);

      const targetFov = 58 + Math.min(5, speed * 0.45);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    } else {
      _camGoalPos.set(34, 15.5, this.ballPos.z + 10);
      _camGoalLook.set(0, 1.2, this.ballPos.z - 3);
      const nextFov = THREE.MathUtils.damp(this.camera.fov, 44, 4, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.02) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, 5.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, 5.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, 5.5, dt);

    _camLookCurrent.x = THREE.MathUtils.damp(_camLookCurrent.x, _camGoalLook.x, 6.5, dt);
    _camLookCurrent.y = THREE.MathUtils.damp(_camLookCurrent.y, _camGoalLook.y, 6.5, dt);
    _camLookCurrent.z = THREE.MathUtils.damp(_camLookCurrent.z, _camGoalLook.z, 6.5, dt);

    this.camera.lookAt(_camLookCurrent);
  }

  private emitTags() {
    if (this.tagListeners.size === 0) return;

    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    const tags: PlayerHudTag[] = [];

    for (const p of this.players) {
      _proj.set(p.pos.x, 2.55, p.pos.z);
      const dist = _proj.distanceTo(this.camera.position);
      if (dist >= 68) continue;

      _proj.project(this.camera);
      const visible = _proj.z > -1 && _proj.z < 1 && Math.abs(_proj.x) <= 1.04 && Math.abs(_proj.y) <= 1.02;
      if (!visible) continue;

      tags.push({
        id: p.id,
        name: p.name,
        ovr: p.ovr,
        number: p.number,
        team: p.team,
        isControlled: p.id === this.controlledId,
        hasBall: p.pos.distanceTo(this.ballPos) < 1.75,
        screenX: (_proj.x * 0.5 + 0.5) * w,
        screenY: (-_proj.y * 0.5 + 0.5) * h,
        visible,
        distance: dist,
      });
    }

    this.tagListeners.forEach((cb) => cb(tags));
  }

  private emitSnapshot(force = false) {
    const controlled = this.getControlledPlayer();
    const minute = Math.min(90, Math.floor(this.matchSeconds / 60));
    const stamina = Math.round(this.stamina);
    const shotStep = this.isChargingShot ? Math.round(this.shotCharge * 50) : 0;
    const key = `${this.homeScore}-${this.awayScore}-${minute}-${this.isChargingShot}-${shotStep}-${this.goalBanner?.scorer ?? ''}-${controlled.id}-${stamina}-${this.settings.autoPlay}-${this.webglError ?? ''}`;

    if (!force && key === this.lastSnapshotKey) return;
    this.lastSnapshotKey = key;

    this.onSnapshot({
      homeTeam: 'MCI',
      awayTeam: 'LAZ',
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      matchMinute: minute,
      competitionLabel: 'CAMPEÕES · LIGA J7/8',
      shotPower: this.shotCharge,
      isChargingShot: this.isChargingShot,
      goalBanner: this.goalBanner,
      controlledPlayerName: controlled.name,
      controlledPlayerOvr: controlled.ovr,
      stamina,
      playerTags: [],
      autoPlay: this.settings.autoPlay,
      webglError: this.webglError,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.handleContextLost);
      canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      canvas.remove();
      this.renderer.dispose();
    }

    this.orbitControls?.dispose();
    this.stadium?.dispose();
    this.extraDisposables.forEach((d) => d.dispose());
  }
}
