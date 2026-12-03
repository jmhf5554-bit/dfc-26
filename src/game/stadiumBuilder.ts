import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
  crowdMaterials: THREE.MeshLambertMaterial[];
  floodlightGlowMaterials: THREE.MeshBasicMaterial[];
  floodlightBeamMeshes: THREE.Mesh[];
  setAtmosphere: (mode: 'night' | 'day') => void;
  dispose: () => void;
}

export const PITCH_HALF_W = 34;
export const PITCH_HALF_L = 52.5;
export const GOAL_LINE_Z = 50.5;
export const GOAL_HALF_W = 3.66;
export const GOAL_HEIGHT = 2.44;
export const GOAL_DEPTH = 2.2;

function buildCompositeGoal(
  netMat: THREE.Material,
  postMat: THREE.Material,
  supportMat: THREE.Material,
  disposables: { dispose: () => void }[],
): THREE.Group {
  const goal = new THREE.Group();
  const postRadius = 0.08;

  // Merge white front frame (posts + crossbar) into 1 draw call
  const leftPostGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HEIGHT, 6);
  leftPostGeo.translate(-GOAL_HALF_W, GOAL_HEIGHT / 2, 0);

  const rightPostGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HEIGHT, 6);
  rightPostGeo.translate(GOAL_HALF_W, GOAL_HEIGHT / 2, 0);

  const crossbarGeo = new THREE.CylinderGeometry(postRadius, postRadius, GOAL_HALF_W * 2 + postRadius * 2, 6);
  crossbarGeo.rotateZ(Math.PI / 2);
  crossbarGeo.translate(0, GOAL_HEIGHT, 0);

  const frontFrameGeo = mergeGeometries([leftPostGeo, rightPostGeo, crossbarGeo]);
  leftPostGeo.dispose();
  rightPostGeo.dispose();
  crossbarGeo.dispose();
  const frontFrame = new THREE.Mesh(frontFrameGeo, postMat);
  goal.add(frontFrame);
  disposables.push(frontFrameGeo);

  // Merge rear stanchions into 1 draw call
  const rearBarGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_HALF_W * 2, 5);
  rearBarGeo.rotateZ(Math.PI / 2);
  rearBarGeo.translate(0, 0.05, -GOAL_DEPTH);

  const leftBaseGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_DEPTH, 5);
  leftBaseGeo.rotateX(Math.PI / 2);
  leftBaseGeo.translate(-GOAL_HALF_W, 0.05, -GOAL_DEPTH / 2);

  const rightBaseGeo = new THREE.CylinderGeometry(0.05, 0.05, GOAL_DEPTH, 5);
  rightBaseGeo.rotateX(Math.PI / 2);
  rightBaseGeo.translate(GOAL_HALF_W, 0.05, -GOAL_DEPTH / 2);

  const leftTopGeo = new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH * 0.85, 5);
  leftTopGeo.rotateX(Math.PI / 2);
  leftTopGeo.translate(-GOAL_HALF_W, GOAL_HEIGHT - 0.05, -(GOAL_DEPTH * 0.85) / 2);

  const rightTopGeo = new THREE.CylinderGeometry(0.045, 0.045, GOAL_DEPTH * 0.85, 5);
  rightTopGeo.rotateX(Math.PI / 2);
  rightTopGeo.translate(GOAL_HALF_W, GOAL_HEIGHT - 0.05, -(GOAL_DEPTH * 0.85) / 2);

  const diagLen = Math.hypot(GOAL_HEIGHT, GOAL_DEPTH * 0.15);
  const leftDiagGeo = new THREE.CylinderGeometry(0.04, 0.04, diagLen, 5);
  leftDiagGeo.rotateX(0.15);
  leftDiagGeo.translate(-GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH * 0.92);

  const rightDiagGeo = new THREE.CylinderGeometry(0.04, 0.04, diagLen, 5);
  rightDiagGeo.rotateX(0.15);
  rightDiagGeo.translate(GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH * 0.92);

  const supportGeo = mergeGeometries([
    rearBarGeo,
    leftBaseGeo,
    rightBaseGeo,
    leftTopGeo,
    rightTopGeo,
    leftDiagGeo,
    rightDiagGeo,
  ]);
  rearBarGeo.dispose();
  leftBaseGeo.dispose();
  rightBaseGeo.dispose();
  leftTopGeo.dispose();
  rightTopGeo.dispose();
  leftDiagGeo.dispose();
  rightDiagGeo.dispose();

  const supports = new THREE.Mesh(supportGeo, supportMat);
  goal.add(supports);
  disposables.push(supportGeo);

  // Merge net panels into 1 draw call
  const backNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_HEIGHT);
  backNetGeo.translate(0, GOAL_HEIGHT / 2, -GOAL_DEPTH);

  const topNetGeo = new THREE.PlaneGeometry(GOAL_HALF_W * 2, GOAL_DEPTH);
  topNetGeo.rotateX(-Math.PI / 2);
  topNetGeo.translate(0, GOAL_HEIGHT, -GOAL_DEPTH / 2);

  const leftNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT);
  leftNetGeo.rotateY(Math.PI / 2);
  leftNetGeo.translate(-GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);

  const rightNetGeo = new THREE.PlaneGeometry(GOAL_DEPTH, GOAL_HEIGHT);
  rightNetGeo.rotateY(-Math.PI / 2);
  rightNetGeo.translate(GOAL_HALF_W, GOAL_HEIGHT / 2, -GOAL_DEPTH / 2);

  const mergedNetGeo = mergeGeometries([backNetGeo, topNetGeo, leftNetGeo, rightNetGeo]);
  backNetGeo.dispose();
  topNetGeo.dispose();
  leftNetGeo.dispose();
  rightNetGeo.dispose();

  const netMesh = new THREE.Mesh(mergedNetGeo, netMat);
  goal.add(netMesh);
  disposables.push(mergedNetGeo);

  return goal;
}

export function buildStadium(): StadiumRig {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];

  // 1. Outer Stadium Ground Apron & Track (cheap MeshLambertMaterial for 70%+ screen pixels)
  const apronGeo = new THREE.PlaneGeometry(180, 210);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMat = new THREE.MeshLambertMaterial({ color: 0x13261b });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.y = -0.04;
  group.add(apron);
  disposables.push(apronGeo, apronMat);

  const trackGeo = new THREE.PlaneGeometry(82, 118);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshLambertMaterial({ color: 0x143347 });
  const track = new THREE.Mesh(trackGeo, trackMat);
  track.position.y = -0.02;
  track.receiveShadow = true;
  group.add(track);
  disposables.push(trackGeo, trackMat);

  // 2. Main Pixel-Art Pitch (Lambert + baked floodlight vignette = ultra fast & crisp)
  const pitchTex = createPitchTexture();
  const pitchGeo = new THREE.PlaneGeometry(72, 109);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshLambertMaterial({
    map: pitchTex,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.position.y = 0;
  pitch.receiveShadow = true;
  group.add(pitch);
  disposables.push(pitchTex, pitchGeo, pitchMat);

  // 3. Composite Goals (merged to 3 draw calls per goal)
  const netTex = createGoalNetTexture();
  netTex.repeat.set(6, 3);
  const netMat = new THREE.MeshLambertMaterial({
    map: netTex,
    transparent: true,
    side: THREE.DoubleSide,
    alphaTest: 0.15,
    depthWrite: false,
  });
  const postMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const supportMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  disposables.push(netTex, netMat, postMat, supportMat);

  const northGoal = buildCompositeGoal(netMat, postMat, supportMat, disposables);
  northGoal.position.set(0, 0, -GOAL_LINE_Z);
  group.add(northGoal);

  const southGoal = buildCompositeGoal(netMat, postMat, supportMat, disposables);
  southGoal.position.set(0, 0, GOAL_LINE_Z);
  southGoal.rotation.y = Math.PI;
  group.add(southGoal);

  // 4. Corner Flags (merged poles & merged flags = 2 draw calls total)
  const flagMat = new THREE.MeshLambertMaterial({ color: 0xfacc15, side: THREE.DoubleSide });
  const cornerCoords: [number, number][] = [
    [-31.9, -50.5],
    [31.9, -50.5],
    [-31.9, 50.5],
    [31.9, 50.5],
  ];
  const poleGeos: THREE.BufferGeometry[] = [];
  const clothGeos: THREE.BufferGeometry[] = [];
  cornerCoords.forEach(([cx, cz]) => {
    const pg = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 5);
    pg.translate(cx, 0.75, cz);
    poleGeos.push(pg);

    const cg = new THREE.PlaneGeometry(0.45, 0.3);
    cg.translate(cx + 0.22, 1.32, cz);
    clothGeos.push(cg);
  });
  const mergedPoles = mergeGeometries(poleGeos);
  const mergedCloths = mergeGeometries(clothGeos);
  poleGeos.forEach((g) => g.dispose());
  clothGeos.forEach((g) => g.dispose());
  group.add(new THREE.Mesh(mergedPoles, postMat), new THREE.Mesh(mergedCloths, flagMat));
  disposables.push(flagMat, mergedPoles, mergedCloths);

  // 5. Scrolling LED Perimeter Boards
  const ledTexture = createLedBoardTexture();
  ledTexture.repeat.set(4, 1);
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTexture });
  const ledBackMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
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

  // 6. Tiered Grandstands + Animated Pixel Crowd + Instanced Roof Trusses
  const crowdTexA = createCrowdTexture(0);
  const crowdTexB = createCrowdTexture(1);
  crowdTexA.repeat.set(5, 2);
  crowdTexB.repeat.set(5, 2);

  const crowdMatEnd = new THREE.MeshLambertMaterial({ map: crowdTexA });
  const crowdMatSide = new THREE.MeshLambertMaterial({ map: crowdTexA });
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const steelRoofMat = new THREE.MeshLambertMaterial({ color: 0xdbeafe });
  const steelDarkMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
  const bannerMat = new THREE.MeshLambertMaterial({
    color: 0x1d4ed8,
    emissive: 0x0c2340,
    emissiveIntensity: 0.45,
  });
  const crestTex = createClubCrestTexture();
  const crestMat = new THREE.MeshBasicMaterial({ map: crestTex });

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

  // Collect all truss transforms so all 48 roof trusses render in 1 single InstancedMesh draw call
  const trussTransforms: THREE.Matrix4[] = [];
  const trussDummy = new THREE.Object3D();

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

    const lowerSlopeGeo = new THREE.PlaneGeometry(length, 15);
    const lowerCrowd = new THREE.Mesh(lowerSlopeGeo, isNorthEnd || rotY === Math.PI ? crowdMatEnd : crowdMatSide);
    lowerCrowd.rotation.x = -Math.PI / 3.1;
    lowerCrowd.position.set(0, 4.4, -6.5);
    stand.add(lowerCrowd);
    disposables.push(lowerSlopeGeo);

    const fasciaGeo = new THREE.BoxGeometry(length, 1.8, 1.2);
    const fascia = new THREE.Mesh(fasciaGeo, bannerMat);
    fascia.position.set(0, 9.2, -13.2);
    stand.add(fascia);
    disposables.push(fasciaGeo);

    const upperSlopeGeo = new THREE.PlaneGeometry(length, 16);
    const upperCrowd = new THREE.Mesh(upperSlopeGeo, isNorthEnd || rotY === Math.PI ? crowdMatEnd : crowdMatSide);
    upperCrowd.rotation.x = -Math.PI / 3.4;
    upperCrowd.position.set(0, 14.5, -20.5);
    stand.add(upperCrowd);
    disposables.push(upperSlopeGeo);

    const backWallGeo = new THREE.BoxGeometry(length + 2, 22, 1.5);
    const backWall = new THREE.Mesh(backWallGeo, concreteMat);
    backWall.position.set(0, 11, -28);
    stand.add(backWall);
    disposables.push(backWallGeo);

    const canopyGeo = new THREE.BoxGeometry(length + 4, 0.5, 22);
    const canopy = new THREE.Mesh(canopyGeo, steelRoofMat);
    canopy.position.set(0, 23.2, -17.5);
    canopy.rotation.x = 0.08;
    stand.add(canopy);
    disposables.push(canopyGeo);

    // Record world matrices for trusses
    stand.updateMatrixWorld(true);
    const trussCount = Math.max(6, Math.floor(length / 9));
    for (let i = 0; i <= trussCount; i++) {
      const tx = -length / 2 + (i / trussCount) * length;
      trussDummy.position.set(tx, 22.3, -17.3);
      trussDummy.rotation.set(0.08, 0, 0);
      trussDummy.updateMatrix();
      const worldMat = new THREE.Matrix4().multiplyMatrices(stand.matrixWorld, trussDummy.matrix);
      trussTransforms.push(worldMat);
    }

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

  // Single InstancedMesh for all stadium roof trusses
  const trussGeo = new THREE.BoxGeometry(0.45, 1.1, 22.5);
  const trussInstanced = new THREE.InstancedMesh(trussGeo, steelDarkMat, trussTransforms.length);
  trussTransforms.forEach((mat, idx) => trussInstanced.setMatrixAt(idx, mat));
  trussInstanced.instanceMatrix.needsUpdate = true;
  trussInstanced.computeBoundingSphere();
  group.add(trussInstanced);
  disposables.push(trussGeo);

  // 7. Procedural High-Contrast Sky Dome (Day & Night Gradients)
  const skyNightTex = createSkyGradientTexture('night');
  const skyDayTex = createSkyGradientTexture('day');
  const skyGeo = new THREE.SphereGeometry(225, 24, 16);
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

  // 8. 4 Corner Floodlight Towers (Merged geometry per tower + zero expensive dynamic SpotLights)
  const floodlightGlowMaterials: THREE.MeshBasicMaterial[] = [];
  const floodlightBeamMeshes: THREE.Mesh[] = [];

  const floodLitTex = createFloodlightPanelTexture(true);
  const floodOffTex = createFloodlightPanelTexture(false);

  // Build reusable merged dark steel frame + light mast geometries once
  const plinthGeo = new THREE.BoxGeometry(3.4, 2.4, 3.4);
  plinthGeo.translate(0, 1.2, 0);

  const lowerMastGeo = new THREE.BoxGeometry(1.5, 22, 1.5);
  lowerMastGeo.translate(0, 12.2, 0);

  const b1 = new THREE.BoxGeometry(2.1, 0.4, 2.1);
  b1.translate(0, 16, 0);
  const b2 = new THREE.BoxGeometry(2.1, 0.4, 2.1);
  b2.translate(0, 23, 0);
  const b3 = new THREE.BoxGeometry(2.1, 0.4, 2.1);
  b3.translate(0, 30, 0);

  const armGeo = new THREE.BoxGeometry(8.8, 0.55, 0.9);
  armGeo.translate(0, 35.4, 0.45);

  const housingGeo = new THREE.BoxGeometry(8.2, 4.4, 1.1);
  housingGeo.rotateX(0.42);
  housingGeo.translate(0, 36.2, 0.95);

  const topVisorGeo = new THREE.BoxGeometry(8.4, 0.28, 1.7);
  topVisorGeo.translate(0, 2.25, 0.35);
  topVisorGeo.rotateX(0.42);
  topVisorGeo.translate(0, 36.2, 0.95);

  const leftVisorGeo = new THREE.BoxGeometry(0.28, 4.6, 1.7);
  leftVisorGeo.translate(-4.15, 0, 0.35);
  leftVisorGeo.rotateX(0.42);
  leftVisorGeo.translate(0, 36.2, 0.95);

  const rightVisorGeo = new THREE.BoxGeometry(0.28, 4.6, 1.7);
  rightVisorGeo.translate(4.15, 0, 0.35);
  rightVisorGeo.rotateX(0.42);
  rightVisorGeo.translate(0, 36.2, 0.95);

  const mergedTowerDarkGeo = mergeGeometries([
    plinthGeo,
    lowerMastGeo,
    b1,
    b2,
    b3,
    armGeo,
    housingGeo,
    topVisorGeo,
    leftVisorGeo,
    rightVisorGeo,
  ]);
  [plinthGeo, lowerMastGeo, b1, b2, b3, armGeo, housingGeo, topVisorGeo, leftVisorGeo, rightVisorGeo].forEach((g) =>
    g.dispose(),
  );

  const upperMastGeo = new THREE.BoxGeometry(1.05, 13.5, 1.05);
  upperMastGeo.translate(0, 29.2, 0);

  const floodPanelGeo = new THREE.PlaneGeometry(7.6, 3.8);
  const beamGeo = new THREE.ConeGeometry(13.5, 34, 8, 1, true);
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

  disposables.push(floodLitTex, floodOffTex, mergedTowerDarkGeo, upperMastGeo, floodPanelGeo, beamGeo, beamMat);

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

    tower.add(new THREE.Mesh(mergedTowerDarkGeo, steelDarkMat));
    tower.add(new THREE.Mesh(upperMastGeo, steelRoofMat));

    const glowMat = new THREE.MeshBasicMaterial({
      map: floodLitTex,
      color: 0xffffff,
    });
    const panel = new THREE.Mesh(floodPanelGeo, glowMat);
    panel.position.set(0, 36.2, 0.95);
    panel.rotation.x = 0.42;
    panel.translateZ(0.58);
    tower.add(panel);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, 36.2, 0.95);
    beam.rotation.x = 0.42;
    beam.translateZ(0.7);
    tower.add(beam);
    floodlightBeamMeshes.push(beam);

    floodlightGlowMaterials.push(glowMat);
    disposables.push(glowMat);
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
  };

  return {
    group,
    ledTexture,
    crowdTextures: [crowdTexA, crowdTexB],
    crowdMaterials: [crowdMatEnd, crowdMatSide],
    floodlightGlowMaterials,
    floodlightBeamMeshes,
    setAtmosphere,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
