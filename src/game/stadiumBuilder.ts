import * as THREE from 'three';
import {
  createClubCrestTexture,
  createCrowdTexture,
  createFloodlightPanelTexture,
  createGoalNetTexture,
  createLedBoardTexture,
  createPitchTexture,
  createSkyGradientTexture,
} from './pixelSprites';

export interface StadiumRig {
  group: THREE.Group;
  ledTexture: THREE.CanvasTexture;
  crowdTextures: [THREE.CanvasTexture, THREE.CanvasTexture];
  crowdMaterials: THREE.MeshStandardMaterial[];
  floodlightGlowMaterials: THREE.MeshBasicMaterial[];
  floodlightSpotLights: THREE.SpotLight[];
  floodlightBeamMeshes: THREE.Mesh[];
  roofLights: THREE.PointLight[];
  setAtmosphere: (mode: 'night' | 'day') => void;
  dispose: () => void;
}

export const PITCH_HALF_W = 34;
export const PITCH_HALF_L = 52.5;
export const GOAL_LINE_Z = 50.5; // matches the drawn pitch line inside padding
export const GOAL_HALF_W = 3.66;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.2;

function buildCompositeGoal(netMat: THREE.Material, postMat: THREE.Material, supportMat: THREE.Material): THREE.Group {
  const goal = new THREE.Group();
  const postRadius = 0.08;

  // Left & right upright posts (bottom-center grounded at y=0)
  const postGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HEIGHT, 8);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
  leftPost.castShadow = true;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, 0);
  rightPost.castShadow = true;

  // Crossbar
  const crossbarGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HALF_W * 2 + postRadius * 2, 8);
  crossbarGeo.rotateZ(Math.PI / 2);
  const crossbar = new THREE.Mesh(crossbarGeo, postMat);
  crossbar.position.set(0, GOAL_HEIGHT, 0);
  crossbar.castShadow = true;

  // Rear ground frame & angled net stanchions
  const rearBarGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_HALF_W * 2, 6);
  rearBarGeo.rotateZ(Math.PI / 2);
  const rearBar = new THREE.Mesh(rearBarGeo, supportMat);
  rearBar.position.set(0, 0.05, -GOAL_DEPTH);

  const sideBaseGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_DEPTH, 6);
  sideBaseGeo.rotateX(Math.PI / 2);
  const leftBase = new THREE.Mesh(sideBaseGeo, supportMat);
  leftBase.position.set(-GOAL_HALF_W, 0.05, -GOAL_DEPTH / 2);
  const rightBase = new THREE.Mesh(sideBaseGeo, supportMat);
  rightBase.position.set(GOAL_HALF_W, 0.05, -GOAL_DEPTH / 2);

  // Top rear support bars
  const topDepthGeo = new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH * 0.85, 6);
  topDepthGeo.rotateX(Math.PI / 2);
  const leftTop = new THREE.Mesh(topDepthGeo, supportMat);
  leftTop.position.set(-GOAL_HALF_W, GOAL_HEIGHT - 0.05, -(GOAL_DEPTH * 0.85) / 2);
  const rightTop = new THREE.Mesh(topDepthGeo, supportMat);
  rightTop.position.set(GOAL_HALF_W, GOAL_HEIGHT - 0.05, -(GOAL_DEPTH * 0.85) / 2);

  // Angled rear vertical supports
  const diagLen = Math.hypot(GOAL_HEIGHT, GOAL_DEPTH * 0.15);
  const diagGeo = new THREE.CylinderGeometry(0.04, 0.04, diagLen, 6);
  const leftDiag = new THREE.Mesh(diagGeo, supportMat);
  leftDiag.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH * 0.92);
  leftDiag.rotation.x = 0.15;
  const rightDiag = new THREE.Mesh(diagGeo, supportMat);
  rightDiag.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH * 0.92);
  rightDiag.rotation.x = 0.15;

  // Net panels (back, top, left, right)
  const backNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_HEIGHT);
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(0, GOAL_HEIGHT / 2, -GOAL_DEPTH);

  const topNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH);
  topNetGeo.rotateX(-Math.PI / 2);
  const topNet = new THREE.Mesh(topNetGeo, netMat);
  topNet.position.set(0, GOAL_HEIGHT, -GOAL_DEPTH / 2);

  const sideNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT);
  const leftNet = new THREE.Mesh(sideNetGeo, netMat);
  leftNet.rotation.y = Math.PI / 2;
  leftNet.position.set(-GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);

  const rightNet = new THREE.Mesh(sideNetGeo, netMat);
  rightNet.rotation.y = -Math.PI / 2;
  rightNet.position.set(GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);

  goal.add(
    leftPost,
    rightPost,
    crossbar,
    rearBar,
    leftBase,
    rightBase,
    leftTop,
    rightTop,
    leftDiag,
    rightDiag,
    backNet,
    topNet,
    leftNet,
    rightNet,
  );
  return goal;
}

export function buildStadium(): StadiumRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Outer Stadium Ground Apron (eliminates void)
  const apronGeo = new THREE.PlaneGeometry(180, 210);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMat = new THREE.MeshStandardMaterial({
    color: 0x13261b,
    roughness: 0.95,
    metalness: 0.0,
  });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.y = -0.04;
  apron.receiveShadow = true;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  // Track/turf technical border around pitch
  const trackGeo = new THREE.PlaneGeometry(82, 118);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0x143347,
    roughness: 0.88,
    metalness: 0.05,
  });
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.position.y = -0.02;
  track.receiveShadow = true;
  group.add(track);
  disposables.push(trackGeo, trackMat);

  // 2. Main Pixel-Art Pitch
  const pitchTex = createPitchTexture();
  const pitchGeo = new THREE.PlaneGeometry(72, 109);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: pitchTex,
    roughness: 0.86,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.position.y = 0;
  pitch.receiveShadow = true;
  group.add(pitch);
  disposables.push(pitchTex, pitchGeo, pitchMat);

  // 3. Composite Goals (North Target Goal at z = -GOAL_LINE_Z, South Goal at z = +GOAL_LINE_Z)
  const netTex = createGoalNetTexture();
  netTex.repeat.set(6, 3);
  const netMat = new THREE.MeshStandardMaterial({
    map: netTex,
    transparent: true,
    side: THREE.DoubleSide,
    alphaTest: 0.15,
    roughness: 0.7,
    depthWrite: false,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.35,
    metalness: 0.45,
  });
  const supportMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.5,
    metalness: 0.6,
  });
  disposables.push(netTex, netMat, postMat, supportMat);

  const northGoal = buildCompositeGoal(netMat, postMat, supportMat);
  northGoal.position.set(0, 0, -GOAL_LINE_Z);
  group.add(northGoal);

  const southGoal = buildCompositeGoal(netMat, postMat, supportMat);
  southGoal.position.set(0, 0, GOAL_LINE_Z);
  southGoal.rotation.y = Math.PI;
  group.add(southGoal);

  // 4. Corner Flags
  const flagPoleGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5);
  const flagClothGeo = new THREE.PlaneGeometry(0.45, 0.3);
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, side: THREE.DoubleSide, roughness: 0.6 });
  disposables.push(flagPoleGeo, flagClothGeo, flagMat);
  const corners: [number, number][] = [
    [-31.9, -50.5],
    [31.9, -50.5],
    [-31.9, 50.5],
    [31.9, 50.5],
  ];
  corners.forEach(([cx, cz]) => {
    const flagGroup = new THREE.Group();
    const pole = new THREE.Mesh(flagPoleGeo, postMat);
    pole.position.y = 0.75;
    const cloth = new THREE.Mesh(flagClothGeo, flagMat);
    cloth.position.set(0.22, 1.32, 0);
    flagGroup.add(pole, cloth);
    flagGroup.position.set(cx, 0, cz);
    group.add(flagGroup);
  });

  // 5. Scrolling LED Perimeter Boards
  const ledTexture = createLedBoardTexture();
  ledTexture.repeat.set(4, 1);
  const ledMat = new THREE.MeshStandardMaterial({
    map: ledTexture,
    emissiveMap: ledTexture,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.65,
    roughness: 0.4,
  });
  const ledBackMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });
  disposables.push(ledTexture, ledMat, ledBackMat);

  const addLedWall = (w: number, x: number, z: number, rotY: number) => {
    const geo = new THREE.BoxGeometry(w, 1.15, 0.35);
    const mesh = new THREE.Mesh(geo, [ledBackMat, ledBackMat, ledBackMat, ledBackMat, ledMat, ledBackMat]);
    mesh.position.set(x, 0.58, z);
    mesh.rotation.y = rotY;
    group.add(mesh);
    disposables.push(geo);
  };
  addLedWall(72, 0, -54.8, 0);
  addLedWall(72, 0, 54.8, Math.PI);
  addLedWall(108, -36.8, 0, Math.PI / 2);
  addLedWall(108, 36.8, 0, -Math.PI / 2);

  // 6. Tiered Grandstands + Animated Pixel Crowd + Stadium Roof Trusses
  const crowdTexA = createCrowdTexture(0);
  const crowdTexB = createCrowdTexture(1);
  crowdTexA.repeat.set(5, 2);
  crowdTexB.repeat.set(5, 2);

  const crowdMatEnd = new THREE.MeshStandardMaterial({
    map: crowdTexA,
    roughness: 0.9,
    metalness: 0.05,
  });
  const crowdMatSide = new THREE.MeshStandardMaterial({
    map: crowdTexA,
    roughness: 0.9,
    metalness: 0.05,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
    metalness: 0.1,
  });
  const steelRoofMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    roughness: 0.45,
    metalness: 0.55,
  });
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.5,
    metalness: 0.6,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x0c2340,
    emissiveIntensity: 0.4,
    roughness: 0.6,
  });
  const crestTex = createClubCrestTexture();
  const crestMat = new THREE.MeshStandardMaterial({
    map: crestTex,
    emissiveMap: crestTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.35,
    roughness: 0.5,
  });

  disposables.push(
    crowdTexA,
    crowdTexB,
    crowdMatEnd,
    crowdMatSide,
    concreteMat,
    steelRoofMat,
    steelDarkMat,
    bannerMat,
    crestTex,
    crestMat,
  );

  const buildStand = (
    length: number,
    posX: number,
    posZ: number,
    rotY: number,
    isNorthEnd: boolean,
  ) => {
    const stand = new THREE.Group();
    stand.position.set(posX, 0, posZ);
    stand.rotation.y = rotY;

    // Lower tier concrete base + sloped crowd
    const lowerSlopeGeo = new THREE.PlaneGeometry(length, 15);
    const lowerCrowd = new THREE.Mesh(lowerSlopeGeo, isNorthEnd || rotY === Math.PI ? crowdMatEnd : crowdMatSide);
    lowerCrowd.rotation.x = -Math.PI / 3.1;
    lowerCrowd.position.set(0, 4.4, -6.5);
    stand.add(lowerCrowd);
    disposables.push(lowerSlopeGeo);

    // Mid-tier dividing wall & club fascia banner
    const fasciaGeo = new THREE.BoxGeometry(length, 1.8, 1.2);
    const fascia = new THREE.Mesh(fasciaGeo, bannerMat);
    fascia.position.set(0, 9.2, -13.2);
    stand.add(fascia);
    disposables.push(fasciaGeo);

    // Upper tier crowd
    const upperSlopeGeo = new THREE.PlaneGeometry(length, 16);
    const upperCrowd = new THREE.Mesh(upperSlopeGeo, isNorthEnd || rotY === Math.PI ? crowdMatEnd : crowdMatSide);
    upperCrowd.rotation.x = -Math.PI / 3.4;
    upperCrowd.position.set(0, 14.5, -20.5);
    stand.add(upperCrowd);
    disposables.push(upperSlopeGeo);

    // Rear stadium shell wall
    const backWallGeo = new THREE.BoxGeometry(length + 2, 22, 1.5);
    const backWall = new THREE.Mesh(backWallGeo, concreteMat);
    backWall.position.set(0, 11, -28);
    stand.add(backWall);
    disposables.push(backWallGeo);

    // Cantilever stadium roof canopy + dramatic steel trusses (like Stamford Bridge in Ref 1)
    const canopyGeo = new THREE.BoxGeometry(length + 4, 0.5, 22);
    const canopy = new THREE.Mesh(canopyGeo, steelRoofMat);
    canopy.position.set(0, 23.2, -17.5);
    canopy.rotation.x = 0.08;
    stand.add(canopy);
    disposables.push(canopyGeo);

    const trussCount = Math.max(6, Math.floor(length / 9));
    const trussGeo = new THREE.BoxGeometry(0.45, 1.1, 22.5);
    disposables.push(trussGeo);
    for (let i = 0; i <= trussCount; i++) {
      const tx = -length / 2 + (i / trussCount) * length;
      const truss = new THREE.Mesh(trussGeo, steelDarkMat);
      truss.position.set(tx, 22.3, -17.3);
      truss.rotation.x = 0.08;
      stand.add(truss);
    }

    // North End extras: Big Pixel Club Crest (Ref 2) + Hanging VIP Press Box (Ref 1)
    if (isNorthEnd) {
      const crestGeo = new THREE.PlaneGeometry(7.5, 7.5);
      const crestMesh = new THREE.Mesh(crestGeo, crestMat);
      crestMesh.position.set(17.5, 6.2, -8.2);
      stand.add(crestMesh);
      disposables.push(crestGeo);

      const pressBoxGeo = new THREE.BoxGeometry(14, 3.2, 4.2);
      const pressBox = new THREE.Mesh(pressBoxGeo, concreteMat);
      pressBox.position.set(-10, 18.8, -14.5);
      stand.add(pressBox);
      disposables.push(pressBoxGeo);

      const pressWinGeo = new THREE.PlaneGeometry(12.5, 1.4);
      const pressWinMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
      const pressWin = new THREE.Mesh(pressWinGeo, pressWinMat);
      pressWin.position.set(-10, 18.8, -12.35);
      stand.add(pressWin);
      disposables.push(pressWinGeo, pressWinMat);
    }

    group.add(stand);
  };

  buildStand(90, 0, -58, 0, true);
  buildStand(90, 0, 58, Math.PI, false);
  buildStand(116, -42, 0, Math.PI / 2, false);
  buildStand(116, 42, 0, -Math.PI / 2, false);

  // 7. Procedural High-Contrast Sky Dome (Day & Night Gradients)
  const skyNightTex = createSkyGradientTexture('night');
  const skyDayTex = createSkyGradientTexture('day');
  const skyGeo = new THREE.SphereGeometry(225, 32, 20);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyNightTex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.renderOrder = -10;
  group.add(skyDome);
  disposables.push(skyNightTex, skyDayTex, skyGeo, skyMat);

  // 8. 4 Corner Floodlight Towers (Crisp silhouette in corner plazas, zero roof clipping)
  const floodlightGlowMaterials: THREE.MeshBasicMaterial[] = [];
  const floodlightSpotLights: THREE.SpotLight[] = [];
  const floodlightBeamMeshes: THREE.Mesh[] = [];
  const roofLights: THREE.PointLight[] = [];

  const floodLitTex = createFloodlightPanelTexture(true);
  const floodOffTex = createFloodlightPanelTexture(false);

  const plinthGeo = new THREE.BoxGeometry(3.4, 2.4, 3.4);
  const lowerMastGeo = new THREE.BoxGeometry(1.5, 22, 1.5);
  const upperMastGeo = new THREE.BoxGeometry(1.05, 13.5, 1.05);
  const braceGeo = new THREE.BoxGeometry(2.1, 0.4, 2.1);
  const armGeo = new THREE.BoxGeometry(8.8, 0.55, 0.9);
  const floodHousingGeo = new THREE.BoxGeometry(8.2, 4.4, 1.1);
  const visorTopGeo = new THREE.BoxGeometry(8.4, 0.28, 1.7);
  const visorSideGeo = new THREE.BoxGeometry(0.28, 4.6, 1.7);
  const floodPanelGeo = new THREE.PlaneGeometry(7.6, 3.8);
  const beamGeo = new THREE.ConeGeometry(13.5, 34, 10, 1, true);
  beamGeo.translate(0, -17, 0);
  beamGeo.rotateX(-Math.PI / 2);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.045,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  disposables.push(
    floodLitTex,
    floodOffTex,
    plinthGeo,
    lowerMastGeo,
    upperMastGeo,
    braceGeo,
    armGeo,
    floodHousingGeo,
    visorTopGeo,
    visorSideGeo,
    floodPanelGeo,
    beamGeo,
    beamMat,
  );

  const towerPositions: [number, number][] = [
    [-53.5, -67.5],
    [53.5, -67.5],
    [-53.5, 67.5],
    [53.5, 67.5],
  ];

  towerPositions.forEach(([tx, tz]) => {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);
    tower.lookAt(0, 0, 0);

    // Grounded concrete corner plinth
    const plinth = new THREE.Mesh(plinthGeo, concreteMat);
    plinth.position.y = 1.2;
    tower.add(plinth);

    // Tapered two-stage steel mast + structural collars for clean architectural silhouette
    const lowerMast = new THREE.Mesh(lowerMastGeo, steelDarkMat);
    lowerMast.position.y = 12.2;
    tower.add(lowerMast);

    const upperMast = new THREE.Mesh(upperMastGeo, steelRoofMat);
    upperMast.position.y = 29.2;
    tower.add(upperMast);

    [16, 23, 30].forEach((by) => {
      const brace = new THREE.Mesh(braceGeo, steelDarkMat);
      brace.position.y = by;
      tower.add(brace);
    });

    // Horizontal cross-arm mount
    const arm = new THREE.Mesh(armGeo, steelDarkMat);
    arm.position.set(0, 35.4, 0.45);
    tower.add(arm);

    // Floodlight head assembly with dark crisp visors
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 36.2, 0.95);
    headGroup.rotation.x = 0.42;

    const housing = new THREE.Mesh(floodHousingGeo, steelDarkMat);
    headGroup.add(housing);

    const topVisor = new THREE.Mesh(visorTopGeo, steelDarkMat);
    topVisor.position.set(0, 2.25, 0.35);
    headGroup.add(topVisor);

    const leftVisor = new THREE.Mesh(visorSideGeo, steelDarkMat);
    leftVisor.position.set(-4.15, 0, 0.35);
    headGroup.add(leftVisor);

    const rightVisor = new THREE.Mesh(visorSideGeo, steelDarkMat);
    rightVisor.position.set(4.15, 0, 0.35);
    headGroup.add(rightVisor);

    const glowMat = new THREE.MeshBasicMaterial({
      map: floodLitTex,
      color: 0xffffff,
    });
    const panel = new THREE.Mesh(floodPanelGeo, glowMat);
    panel.position.set(0, 0, 0.58);
    headGroup.add(panel);

    // Subtle volumetric floodlight beam cone
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 0, 0.7);
    headGroup.add(beam);
    floodlightBeamMeshes.push(beam);

    tower.add(headGroup);
    floodlightGlowMaterials.push(glowMat);
    disposables.push(glowMat);

    // Aimed SpotLight illuminating the pitch from each corner tower
    const spot = new THREE.SpotLight(0xeef6ff, 110, 175, Math.PI / 3.4, 0.55, 1.15);
    spot.position.set(tx * 0.92, 35.5, tz * 0.92);
    spot.target.position.set(tx * 0.2, 0, tz * 0.2);
    group.add(spot);
    group.add(spot.target);
    floodlightSpotLights.push(spot);

    // Soft canopy bounce fill
    const pLight = new THREE.PointLight(0xdbeafe, 0.85, 130, 1.1);
    pLight.position.set(tx * 0.8, 27, tz * 0.8);
    group.add(pLight);
    roofLights.push(pLight);

    group.add(tower);
  });

  const setAtmosphere = (mode: 'night' | 'day') => {
    const isNight = mode === 'night';
    skyMat.map = isNight ? skyNightTex : skyDayTex;
    skyMat.needsUpdate = true;

    floodlightGlowMaterials.forEach((m) => {
      m.map = isNight ? floodLitTex : floodOffTex;
      m.color.setHex(isNight ? 0xffffff : 0xcbd5e1);
      m.needsUpdate = true;
    });

    floodlightBeamMeshes.forEach((b) => {
      b.visible = isNight;
    });

    floodlightSpotLights.forEach((s) => {
      s.intensity = isNight ? 115 : 8;
    });

    roofLights.forEach((l) => {
      l.intensity = isNight ? 0.95 : 0.15;
    });
  };

  return {
    group,
    ledTexture,
    crowdTextures: [crowdTexA, crowdTexB],
    crowdMaterials: [crowdMatEnd, crowdMatSide],
    floodlightGlowMaterials,
    floodlightSpotLights,
    floodlightBeamMeshes,
    roofLights,
    setAtmosphere,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
