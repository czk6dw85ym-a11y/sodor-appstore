import * as THREE from 'three';
import type { TextureLibrary } from './textures';
import type { ThomasExpression } from './types';

export interface ThomasRig {
  root: THREE.Group;
  bodyGroup: THREE.Group; // For squash/stretch, tilt & gentle chuff bounce
  funnelTip: THREE.Object3D;
  whistleTip: THREE.Object3D;
  headlampGlow: THREE.Mesh;
  update: (
    dt: number,
    wheelAngle: number,
    speedRatio: number,
    expression: ThomasExpression,
    eyeTargetX: number,
    turnLean: number,
    bounceAmp: number
  ) => void;
  dispose: () => void;
}

export interface CoachRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  update: (wheelAngle: number, sway: number) => void;
  dispose: () => void;
}

/**
 * Builds an authentic hollow 2009 CGI flanged spoked railway wheel with
 * lathe-turned steel tire, real see-through spokes, counterweight crescent,
 * axle boss, and crankpin.
 */
function makeCgiWheel(
  radius: number,
  thickness: number,
  rimMat: THREE.Material,
  blueMat: THREE.Material,
  hubMat: THREE.Material,
  brassMat: THREE.Material,
  spokeCount: number,
  hasCounterweight: boolean,
  isRightSide: boolean
): THREE.Group {
  const wheel = new THREE.Group();
  const halfT = thickness * 0.5;
  const innerR = radius * 0.84;
  const flangeSign = isRightSide ? 1 : -1; // Inner flange sits inward toward rail gauge centerline

  // Lathe-turned flanged steel tire (cross section in XY, revolved around Y, then rotated onto X axle)
  const tirePts = [
    new THREE.Vector2(innerR, -halfT),
    new THREE.Vector2(radius, -halfT),
    new THREE.Vector2(radius, halfT),
    new THREE.Vector2(radius + 0.085, halfT + 0.025), // Real wheel flange
    new THREE.Vector2(radius + 0.085, halfT + 0.075),
    new THREE.Vector2(radius - 0.02, halfT + 0.08),
    new THREE.Vector2(innerR, halfT + 0.04),
    new THREE.Vector2(innerR, -halfT),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 28);
  tireGeo.rotateZ(flangeSign * (Math.PI / 2));
  const tire = new THREE.Mesh(tireGeo, rimMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Inner painted rim hoop (open center so light shines right through!)
  const rimPts = [
    new THREE.Vector2(innerR - 0.085, -halfT + 0.02),
    new THREE.Vector2(innerR + 0.01, -halfT + 0.02),
    new THREE.Vector2(innerR + 0.01, halfT - 0.01),
    new THREE.Vector2(innerR - 0.085, halfT - 0.01),
    new THREE.Vector2(innerR - 0.085, -halfT + 0.02),
  ];
  const rimGeo = new THREE.LatheGeometry(rimPts, 24);
  rimGeo.rotateZ(Math.PI / 2);
  const rimHoop = new THREE.Mesh(rimGeo, blueMat);
  wheel.add(rimHoop);

  // Real radiating see-through spokes
  const spokeLen = innerR - 0.12;
  const spokeGeo = new THREE.BoxGeometry(thickness * 0.56, spokeLen, 0.068);
  for (let i = 0; i < spokeCount; i++) {
    const angle = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, blueMat);
    spoke.rotation.x = angle;
    spoke.position.set(
      0,
      Math.cos(angle) * (spokeLen * 0.5 + 0.04),
      Math.sin(angle) * (spokeLen * 0.5 + 0.04)
    );
    spoke.castShadow = true;
    wheel.add(spoke);
  }

  // Classic half-moon counterweight block opposite the crankpin
  if (hasCounterweight) {
    const cwShape = new THREE.Shape();
    cwShape.absarc(0, 0, innerR - 0.04, Math.PI * 0.68, Math.PI * 1.32, false);
    cwShape.absarc(0, 0, innerR * 0.54, Math.PI * 1.32, Math.PI * 0.68, true);
    cwShape.closePath();
    const cwGeo = new THREE.ExtrudeGeometry(cwShape, {
      depth: thickness * 0.72,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    cwGeo.translate(0, 0, -thickness * 0.36);
    cwGeo.rotateY(Math.PI / 2);
    const cw = new THREE.Mesh(cwGeo, blueMat);
    cw.castShadow = true;
    wheel.add(cw);
  }

  // Center cast axle hub boss
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.28, radius * 0.31, thickness + 0.1, 16),
    hubMat
  );
  hub.rotation.z = Math.PI / 2;
  hub.castShadow = true;
  wheel.add(hub);

  const axleCap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.14, radius * 0.14, thickness + 0.18, 12),
    brassMat
  );
  axleCap.rotation.z = Math.PI / 2;
  wheel.add(axleCap);

  // Raised crankpin boss & brass nut (aligned at z = +radius*0.5 to match side coupling rods)
  if (hasCounterweight) {
    const boss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.17, thickness + 0.1, 12),
      blueMat
    );
    boss.rotation.z = Math.PI / 2;
    boss.position.set(0, 0, radius * 0.49);
    wheel.add(boss);

    const pin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.085, 0.085, thickness + 0.3, 12),
      rimMat
    );
    pin.rotation.z = Math.PI / 2;
    pin.position.set(0, 0, radius * 0.5);
    wheel.add(pin);

    const pinCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, 0.06, 8),
      brassMat
    );
    pinCap.rotation.z = Math.PI / 2;
    pinCap.position.set(isRightSide ? halfT + 0.15 : -halfT - 0.15, 0, radius * 0.5);
    wheel.add(pinCap);
  }

  return wheel;
}

export function createThomasLocomotive(textures: TextureLibrary): ThomasRig {
  const root = new THREE.Group();
  root.name = 'thomas_tank_engine';

  // Soft contact shadow decal directly beneath locomotive for grounded weight
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  sg.addColorStop(0, 'rgba(15, 22, 14, 0.58)');
  sg.addColorStop(0.65, 'rgba(15, 22, 14, 0.26)');
  sg.addColorStop(1, 'rgba(15, 22, 14, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.1, 9.6),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // Materials calibrated for charming 2009 CGI glossy painted toy-metal look
  const bluePaint = new THREE.MeshStandardMaterial({
    color: 0x167be5,
    roughness: 0.28,
    metalness: 0.22,
  });
  const blueTankMat = new THREE.MeshStandardMaterial({
    map: textures.thomasSideTank,
    roughness: 0.26,
    metalness: 0.18,
  });
  const blueCabMat = new THREE.MeshStandardMaterial({
    map: textures.thomasCabSide,
    roughness: 0.28,
    metalness: 0.18,
  });
  const blackMetal = new THREE.MeshStandardMaterial({
    color: 0x1e242c,
    roughness: 0.36,
    metalness: 0.62,
  });
  const redPaint = new THREE.MeshStandardMaterial({
    color: 0xd92624,
    roughness: 0.34,
    metalness: 0.18,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf0be42,
    roughness: 0.22,
    metalness: 0.88,
  });
  const steelRodMat = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    roughness: 0.24,
    metalness: 0.9,
  });
  const rimSteelMat = new THREE.MeshStandardMaterial({
    color: 0xbac4cf,
    roughness: 0.28,
    metalness: 0.84,
  });
  const cabGlassMat = new THREE.MeshStandardMaterial({
    color: 0x8ec5ea,
    roughness: 0.12,
    metalness: 0.35,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x2f353d,
    roughness: 0.55,
    metalness: 0.2,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    map: textures.coal,
    color: 0x262930,
    roughness: 0.82,
    metalness: 0.12,
  });
  const headlampLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff8cc,
    emissive: 0xffd56a,
    emissiveIntensity: 1.4,
    roughness: 0.15,
    metalness: 0.1,
  });

  // Materials for sculpted 3D CGI Face
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd0d4da,
    roughness: 0.46,
    metalness: 0.05,
  });
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xd6c4c6,
    roughness: 0.52,
    metalness: 0.02,
  });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xfbfcfd,
    roughness: 0.12,
    metalness: 0.05,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x161a22,
    roughness: 0.1,
    metalness: 0.2,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const browMat = new THREE.MeshStandardMaterial({
    color: 0x2c323b,
    roughness: 0.55,
    metalness: 0.08,
  });
  const mouthCavityMat = new THREE.MeshStandardMaterial({
    color: 0x4f1e22,
    roughness: 0.7,
    metalness: 0.0,
  });
  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0xc96166,
    roughness: 0.65,
    metalness: 0.0,
  });
  const teethMat = new THREE.MeshStandardMaterial({
    color: 0xf6f6f2,
    roughness: 0.25,
    metalness: 0.0,
  });
  const lampWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf6f2e8,
    roughness: 0.34,
    metalness: 0.12,
  });

  // 6 True Hollow 12-Spoke CGI Wheels & Coupling Rods (outside bodyGroup bounce!)
  const wheelRadius = 0.72;
  const wheelZs = [-2.25, 0.0, 2.25];
  const wheels: THREE.Group[] = [];
  const brakeShoeGeo = new THREE.BoxGeometry(0.18, 0.42, 0.16);
  for (const wz of wheelZs) {
    for (const side of [-1, 1]) {
      const w = makeCgiWheel(
        wheelRadius,
        0.28,
        rimSteelMat,
        bluePaint,
        bluePaint,
        brassMat,
        12,
        true,
        side > 0
      );
      w.position.set(side * 0.94, wheelRadius, wz);
      root.add(w);
      wheels.push(w);

      // Cast-iron brake shoe tucked neatly beside each wheel tread
      const shoe = new THREE.Mesh(brakeShoeGeo, blackMetal);
      shoe.position.set(side * 0.94, wheelRadius - 0.1, wz + wheelRadius + 0.08);
      shoe.rotation.x = 0.2;
      root.add(shoe);
    }
    // Solid steel wheel axle joining left & right wheels underneath
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 1.9, 10),
      blackMetal
    );
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, wheelRadius, wz);
    root.add(axle);
  }

  // Fluted side coupling rods connecting all 3 wheel crankpins on each side
  const leftRod = new THREE.Group();
  const rightRod = new THREE.Group();
  const rodBeamGeo = new THREE.BoxGeometry(0.09, 0.19, 4.72);
  const rodFluteGeo = new THREE.BoxGeometry(0.115, 0.08, 4.2);
  const rodBossGeo = new THREE.CylinderGeometry(0.165, 0.165, 0.15, 14);
  rodBossGeo.rotateZ(Math.PI / 2);

  for (const [rodGroup, xSign] of [
    [leftRod, -1],
    [rightRod, 1],
  ] as const) {
    const beam = new THREE.Mesh(rodBeamGeo, steelRodMat);
    beam.castShadow = true;
    rodGroup.add(beam);
    const flute = new THREE.Mesh(rodFluteGeo, blackMetal);
    rodGroup.add(flute);
    for (const bz of wheelZs) {
      const boss = new THREE.Mesh(rodBossGeo, steelRodMat);
      boss.position.z = bz;
      rodGroup.add(boss);
      const oilCup = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.1, 0.08),
        brassMat
      );
      oilCup.position.set(0, 0.18, bz);
      rodGroup.add(oilCup);
    }
    rodGroup.position.set(xSign * 1.16, wheelRadius, 0);
    root.add(rodGroup);
  }

  // Dark inner chassis frame between the wheels
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.85, 6.95), blackMetal);
  chassis.position.set(0, 0.98, 0.0);
  chassis.castShadow = true;
  root.add(chassis);

  // Body group (bounces gently with steam chuffs & leans subtly on track switches)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  // Running plate / footplate (classic curved Thomas silhouette)
  const footplate = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.24, 7.65), blackMetal);
  footplate.position.set(0, 1.48, 0.0);
  footplate.castShadow = true;
  footplate.receiveShadow = true;
  bodyGroup.add(footplate);

  // Scarlet red side valance running right under the footplate
  for (const side of [-1, 1]) {
    const valance = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 7.68), redPaint);
    valance.position.set(side * 1.32, 1.3, 0.0);
    bodyGroup.add(valance);
  }

  // Iconic dipped front apron curve behind front buffer beam
  const frontStep = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.42, 0.72), blackMetal);
  frontStep.position.set(0, 1.24, 3.68);
  bodyGroup.add(frontStep);

  // Front & Rear Scarlet Buffer Beams
  const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.62, 0.34), redPaint);
  frontBeam.position.set(0, 1.02, 3.92);
  frontBeam.castShadow = true;
  bodyGroup.add(frontBeam);

  const rearBeam = new THREE.Mesh(new THREE.BoxGeometry(2.82, 0.62, 0.34), redPaint);
  rearBeam.position.set(0, 1.02, -3.92);
  rearBeam.castShadow = true;
  bodyGroup.add(rearBeam);

  // Buffers (4 twin cylindrical buffers + flat steel faces)
  const bufStemGeo = new THREE.CylinderGeometry(0.13, 0.17, 0.48, 12);
  bufStemGeo.rotateX(Math.PI / 2);
  const bufCapGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14);
  bufCapGeo.rotateX(Math.PI / 2);

  for (const zDir of [-1, 1]) {
    for (const xSide of [-1, 1]) {
      const stem = new THREE.Mesh(bufStemGeo, blackMetal);
      stem.position.set(xSide * 0.96, 1.02, zDir * 4.22);
      bodyGroup.add(stem);
      const cap = new THREE.Mesh(bufCapGeo, rimSteelMat);
      cap.position.set(xSide * 0.96, 1.02, zDir * 4.46);
      bodyGroup.add(cap);
    }
    // Center coupling hook
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 8, 12), blackMetal);
    hook.rotation.y = Math.PI / 2;
    hook.position.set(0, 0.96, zDir * 4.18);
    bodyGroup.add(hook);
  }

  // Front Railway Headlamp mounted cleanly on the RIGHT side (facing Thomas: +X above right front buffer)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.76, 1.88, 3.68);
  // Iron bracket resting flush on front footplate
  const lampBracket = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), blackMetal);
  lampBracket.position.y = -0.26;
  lampGroup.add(lampBracket);
  const lampBody = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.48, 0.36), lampWhiteMat);
  lampBody.castShadow = true;
  lampGroup.add(lampBody);
  // Brass corner/top rim & vent dome
  const lampTopTrim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.07, 0.4), brassMat);
  lampTopTrim.position.y = 0.24;
  lampGroup.add(lampTopTrim);
  const lampRoof = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.23, 0.2, 12), brassMat);
  lampRoof.position.y = 0.34;
  lampGroup.add(lampRoof);
  const lampHandle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.024, 8, 12, Math.PI), brassMat);
  lampHandle.position.y = 0.42;
  lampGroup.add(lampHandle);
  // Brass front bezel & bright glowing forward glass lens (+Z)
  const lampBezel = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.036, 10, 18), brassMat);
  lampBezel.position.z = 0.185;
  lampGroup.add(lampBezel);
  const headlampGlow = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), headlampLensMat);
  headlampGlow.position.z = 0.19;
  lampGroup.add(headlampGlow);
  bodyGroup.add(lampGroup);

  // Main Boiler Barrel (bright NWR blue)
  const boiler = new THREE.Mesh(
    new THREE.CylinderGeometry(1.06, 1.06, 3.6, 20),
    bluePaint
  );
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 2.58, 0.55);
  boiler.castShadow = true;
  boiler.receiveShadow = true;
  bodyGroup.add(boiler);

  // Glossy black boiler bands with thin red trim rings
  for (const bz of [1.45, 0.45, -0.55]) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(1.065, 0.035, 8, 24),
      redPaint
    );
    band.position.set(0, 2.58, bz);
    bodyGroup.add(band);
  }

  // Glossy Black Smokebox Barrel (at front of boiler)
  const smokebox = new THREE.Mesh(
    new THREE.CylinderGeometry(1.12, 1.12, 1.45, 22),
    blackMetal
  );
  smokebox.rotation.x = Math.PI / 2;
  smokebox.position.set(0, 2.58, 2.65);
  smokebox.castShadow = true;
  smokebox.receiveShadow = true;
  bodyGroup.add(smokebox);

  // Classic curved black smokebox saddle underneath
  const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.1, 1.38), blackMetal);
  saddle.position.set(0, 1.98, 2.65);
  saddle.castShadow = true;
  bodyGroup.add(saddle);

  // TRUE Sculpted 3D 2009 CGI Face mounted proud of smokebox front cap (z = 3.375)
  const faceGroup = new THREE.Group();
  faceGroup.position.set(0, 2.58, 3.38);
  bodyGroup.add(faceGroup);

  // Outer sleek black smokebox collar rim
  const faceCollar = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.055, 12, 32), blackMetal);
  faceCollar.position.z = 0.01;
  faceGroup.add(faceCollar);

  // Convex rounded sculpted CGI face shell (local Y is pole axis, squashed before rotation onto +Z)
  const faceShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.03, 30, 24, 0, Math.PI * 2, 0, Math.PI * 0.52),
    skinMat
  );
  faceShell.scale.set(1.0, 0.34, 1.0);
  faceShell.rotation.x = Math.PI / 2;
  faceShell.castShadow = true;
  faceShell.receiveShadow = true;
  faceGroup.add(faceShell);

  // Soft chubby 3D CGI cheeks with subtle blush warmth
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.29, 14, 12), cheekMat);
    cheek.scale.set(1.18, 0.85, 0.42);
    cheek.position.set(side * 0.48, -0.14, 0.25);
    cheek.receiveShadow = true;
    faceGroup.add(cheek);
  }

  // Soft rounded 3D chin
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 12), skinMat);
  chin.scale.set(1.3, 0.72, 0.44);
  chin.position.set(0, -0.68, 0.22);
  faceGroup.add(chin);

  // Sculpted 3D CGI button nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 14), skinMat);
  nose.scale.set(0.95, 1.02, 1.15);
  nose.position.set(0, -0.02, 0.44);
  nose.castShadow = true;
  faceGroup.add(nose);

  // Real 3D Glossy Eyeballs + Moving Pupils + Animated Upper Eyelids + Sculpted Brows
  const eyePupils: THREE.Group[] = [];
  const upperLids: THREE.Mesh[] = [];
  const brows: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    // Eye socket rim
    const socket = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.045, 10, 20), skinMat);
    socket.position.set(side * 0.34, 0.22, 0.28);
    faceGroup.add(socket);

    // Glossy white 3D eyeball
    const eyePivot = new THREE.Group();
    eyePivot.position.set(side * 0.34, 0.22, 0.2);
    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.235, 18, 16), eyeWhiteMat);
    eyePivot.add(eyeball);

    // Pupil + bright glossy CGI catchlight
    const pupilGroup = new THREE.Group();
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 12), pupilMat);
    pupil.scale.set(1, 1, 0.45);
    pupil.position.z = 0.215;
    pupilGroup.add(pupil);

    const catchlight = new THREE.Mesh(new THREE.CircleGeometry(0.036, 10), catchlightMat);
    catchlight.position.set(-0.035, 0.042, 0.268);
    pupilGroup.add(catchlight);
    eyePivot.add(pupilGroup);
    eyePupils.push(pupilGroup);

    // Animated upper sculpted eyelid hemisphere (rotates forward +X to close cleanly over pupil)
    const lidGeo = new THREE.SphereGeometry(0.258, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const lid = new THREE.Mesh(lidGeo, skinMat);
    lid.rotation.x = -Math.PI * 0.44; // Wide open by default
    eyePivot.add(lid);
    upperLids.push(lid);

    faceGroup.add(eyePivot);

    // Sculpted 3D curved eyebrow
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.29, 6, 10), browMat);
    brow.rotation.z = Math.PI / 2 - side * 0.14;
    brow.position.set(side * 0.34, 0.54, 0.29);
    brow.castShadow = true;
    faceGroup.add(brow);
    brows.push(brow);
  }

  // Expressive 3D Sculpted Mouth Variants (smooth visibility switch by expression!)
  // 1. Classic warm smiling mouth
  const mouthSmile = new THREE.Group();
  mouthSmile.position.set(0, -0.35, 0.31);
  const smileArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.042, 10, 20, Math.PI * 0.72),
    browMat
  );
  smileArc.rotation.z = Math.PI * 1.14;
  smileArc.scale.set(1.0, 0.78, 0.65);
  mouthSmile.add(smileArc);
  faceGroup.add(mouthSmile);

  // 2. Wide cheerful open grin (happy / excited)
  const mouthHappy = new THREE.Group();
  mouthHappy.position.set(0, -0.39, 0.31);
  const happyBg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), mouthCavityMat);
  happyBg.scale.set(1.22, 0.76, 0.24);
  mouthHappy.add(happyBg);
  const happyTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.08), teethMat);
  happyTeeth.position.set(0, 0.08, 0.05);
  mouthHappy.add(happyTeeth);
  const happyTongue = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), tongueMat);
  happyTongue.scale.set(1.15, 0.55, 0.4);
  happyTongue.position.set(0, -0.1, 0.05);
  mouthHappy.add(happyTongue);
  mouthHappy.visible = false;
  faceGroup.add(mouthHappy);

  // 3. Round whistling "O" mouth
  const mouthWhistle = new THREE.Group();
  mouthWhistle.position.set(0, -0.4, 0.33);
  const whistleHole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.12, 14), mouthCavityMat);
  whistleHole.rotation.x = Math.PI / 2;
  mouthWhistle.add(whistleHole);
  const whistleLip = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.045, 10, 18), skinMat);
  whistleLip.position.z = 0.04;
  mouthWhistle.add(whistleLip);
  mouthWhistle.visible = false;
  faceGroup.add(mouthWhistle);

  // 4. Determined brake grimace
  const mouthBrake = new THREE.Group();
  mouthBrake.position.set(0, -0.45, 0.31);
  const brakeBar = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.38, 6, 10), browMat);
  brakeBar.rotation.z = Math.PI / 2;
  mouthBrake.add(brakeBar);
  mouthBrake.visible = false;
  faceGroup.add(mouthBrake);

  // Funnel (Chimney) with flared black cap & brass rim
  const funnelBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.44, 0.28, 16), blackMetal);
  funnelBase.position.set(0, 3.72, 2.55);
  bodyGroup.add(funnelBase);
  const funnelShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.28, 0.92, 16), blackMetal);
  funnelShaft.position.set(0, 4.22, 2.55);
  funnelShaft.castShadow = true;
  bodyGroup.add(funnelShaft);
  const funnelRim = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.06, 10, 18), brassMat);
  funnelRim.rotation.x = Math.PI / 2;
  funnelRim.position.set(0, 4.66, 2.55);
  bodyGroup.add(funnelRim);

  const funnelTip = new THREE.Object3D();
  funnelTip.position.set(0, 4.78, 2.55);
  bodyGroup.add(funnelTip);

  // Shiny Brass Steam Dome on top of boiler
  const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.46, 18), brassMat);
  domeBase.position.set(0, 3.68, 0.65);
  domeBase.castShadow = true;
  bodyGroup.add(domeBase);
  const domeCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
    brassMat
  );
  domeCap.position.set(0, 3.9, 0.65);
  domeCap.castShadow = true;
  bodyGroup.add(domeCap);

  // Iconic Side Water Tanks (with crisp yellow "1" & red lining!)
  const tankGeo = new THREE.BoxGeometry(0.68, 1.48, 3.35);
  const tankMaterials = [
    blueTankMat, // +X outer right
    blueTankMat, // -X outer left
    bluePaint,   // +Y top
    bluePaint,   // -Y bottom
    bluePaint,   // +Z front
    bluePaint,   // -Z back
  ];
  for (const side of [-1, 1]) {
    const tank = new THREE.Mesh(tankGeo, tankMaterials);
    tank.position.set(side * 1.03, 2.34, 0.42);
    tank.castShadow = true;
    tank.receiveShadow = true;
    bodyGroup.add(tank);

    // Rounded top filler cap on each water tank
    const filler = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 10), blackMetal);
    filler.position.set(side * 1.06, 3.14, 1.3);
    bodyGroup.add(filler);
  }

  // Twin Brass Safety Valves / Whistle right in front of the cab
  const whistleBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.34), brassMat);
  whistleBase.position.set(0, 3.62, -0.78);
  bodyGroup.add(whistleBase);
  for (const wx of [-0.14, 0.14]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.58, 10), brassMat);
    pipe.position.set(wx, 3.96, -0.78);
    pipe.castShadow = true;
    bodyGroup.add(pipe);
  }
  const whistleTip = new THREE.Object3D();
  whistleTip.position.set(0, 4.3, -0.78);
  bodyGroup.add(whistleTip);

  // Driver's Cab (NWR blue walls, red lining, brass spectacle windows, curved roof)
  const cabGeo = new THREE.BoxGeometry(2.68, 2.18, 1.92);
  const cabMats = [
    blueCabMat,
    blueCabMat,
    roofMat,
    bluePaint,
    bluePaint,
    bluePaint,
  ];
  const cab = new THREE.Mesh(cabGeo, cabMats);
  cab.position.set(0, 2.66, -1.96);
  cab.castShadow = true;
  cab.receiveShadow = true;
  bodyGroup.add(cab);

  // Side cab windows
  for (const side of [-1, 1]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.82, 0.96), cabGlassMat);
    win.position.set(side * 1.35, 3.04, -1.96);
    bodyGroup.add(win);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.94, 1.08), brassMat);
    frame.position.set(side * 1.335, 3.04, -1.96);
    bodyGroup.add(frame);
  }

  // Classic front round brass spectacle plate windows above the boiler
  for (const wx of [-0.68, 0.68]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.055, 8, 16), brassMat);
    ring.position.set(wx, 3.32, -0.99);
    bodyGroup.add(ring);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.26, 14), cabGlassMat);
    glass.position.set(wx, 3.32, -0.98);
    bodyGroup.add(glass);
  }

  // Curved Arched Cab Roof overhanging slightly
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(1.56, 1.56, 2.24, 18, 1, false, -Math.PI * 0.34, Math.PI * 0.68),
    roofMat
  );
  roof.rotation.z = Math.PI / 2;
  roof.rotation.x = Math.PI / 2;
  // Build clean arched box cap instead for guaranteed upright orientation
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.46, 0);
  roofShape.quadraticCurveTo(0, 0.56, 1.46, 0);
  roofShape.lineTo(1.46, -0.14);
  roofShape.quadraticCurveTo(0, 0.4, -1.46, -0.14);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 2.38,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -1.19);
  const archRoof = new THREE.Mesh(roofGeo, roofMat);
  archRoof.position.set(0, 3.74, -1.96);
  archRoof.castShadow = true;
  bodyGroup.add(archRoof);
  // Remove unused temp mesh geometry reference
  roof.geometry.dispose();

  // Rear Coal Bunker filled with lumpy coal mound
  const bunker = new THREE.Mesh(new THREE.BoxGeometry(2.54, 1.42, 1.02), bluePaint);
  bunker.position.set(0, 2.28, -3.38);
  bunker.castShadow = true;
  bodyGroup.add(bunker);

  const coalMound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), coalMat);
  coalMound.scale.set(1.16, 0.46, 0.52);
  coalMound.position.set(0, 3.04, -3.38);
  bodyGroup.add(coalMound);

  // Subtle rear red lining strip on bunker
  const bunkerStripe = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.12, 1.06), redPaint);
  bunkerStripe.position.set(0, 2.84, -3.38);
  bodyGroup.add(bunkerStripe);

  // Warm headlamp cone glow projecting FORWARD (+Z) directly from right-side headlamp lens
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff5c0,
    transparent: true,
    opacity: 0.11,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1.45, 5.4, 16, 1, true), beamMat);
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0.76, 1.88, 3.88 + 2.7);
  bodyGroup.add(beam);

  let blinkTimer = 3.2;
  let isBlinking = false;
  let currentBounce = 0;
  let currentLean = 0;
  let smoothEyeYaw = 0;
  let smoothLidAngle = -Math.PI * 0.48;
  let smoothBrowLift = 0;

  const update = (
    dt: number,
    wheelAngle: number,
    speedRatio: number,
    expression: ThomasExpression,
    eyeTargetX: number,
    turnLean: number,
    bounceAmp: number
  ) => {
    // Rotate all 6 spoked CGI wheels in exact sync with track travel
    for (const w of wheels) {
      w.rotation.x = wheelAngle;
    }

    // Orbit side coupling rods horizontally matching wheel crankpin radius (0.36)
    const crankR = wheelRadius * 0.5;
    const rodY = wheelRadius + Math.sin(-wheelAngle) * crankR;
    const rodZ = Math.cos(-wheelAngle) * crankR;
    leftRod.position.y = rodY;
    leftRod.position.z = rodZ;
    rightRod.position.y = rodY;
    rightRod.position.z = rodZ;

    // Gentle charming steam-chuff body bounce & lane-switch roll
    const targetBounce = Math.sin(wheelAngle * 2) * 0.045 * Math.min(1, speedRatio + 0.15) * bounceAmp;
    currentBounce = THREE.MathUtils.damp(currentBounce, targetBounce, 14, dt);
    bodyGroup.position.y = currentBounce;

    currentLean = THREE.MathUtils.damp(currentLean, turnLean, 9, dt);
    bodyGroup.rotation.z = currentLean;

    // Natural eye blinking
    blinkTimer -= dt;
    if (blinkTimer <= 0) {
      if (!isBlinking) {
        isBlinking = true;
        blinkTimer = 0.14;
      } else {
        isBlinking = false;
        blinkTimer = 2.6 + Math.random() * 2.5;
      }
    }

    // Animate 3D pupils looking left/right smoothly
    const targetEyeYaw = THREE.MathUtils.clamp(eyeTargetX * 0.34, -0.36, 0.36);
    smoothEyeYaw = THREE.MathUtils.damp(smoothEyeYaw, targetEyeYaw, 10, dt);
    for (const p of eyePupils) {
      p.rotation.y = smoothEyeYaw;
    }

    // Animate 3D upper eyelids for blinking / happy squint / brake glare
    const targetLid = isBlinking
      ? Math.PI * 0.42
      : expression === 'brake'
        ? -Math.PI * 0.12
        : expression === 'happy'
          ? -Math.PI * 0.24
          : -Math.PI * 0.44;
    smoothLidAngle = THREE.MathUtils.damp(smoothLidAngle, targetLid, 18, dt);
    for (const lid of upperLids) {
      lid.rotation.x = smoothLidAngle;
    }

    // Animate 3D sculpted eyebrows
    const targetBrowLift =
      expression === 'whistle' || expression === 'surprised'
        ? 0.09
        : expression === 'happy' || expression === 'excited'
          ? 0.06
          : expression === 'brake'
            ? -0.05
            : 0;
    smoothBrowLift = THREE.MathUtils.damp(smoothBrowLift, targetBrowLift, 12, dt);
    brows[0].position.y = 0.54 + smoothBrowLift;
    brows[1].position.y = 0.54 + smoothBrowLift;
    brows[0].rotation.z =
      Math.PI / 2 + (expression === 'brake' ? -0.22 : 0.14);
    brows[1].rotation.z =
      Math.PI / 2 + (expression === 'brake' ? 0.22 : -0.14);

    // Swap sculpted 3D mouth expression cleanly
    const isHappy = expression === 'happy' || expression === 'excited';
    const isWhistle = expression === 'whistle' || expression === 'surprised';
    const isBrake = expression === 'brake';
    mouthSmile.visible = !isHappy && !isWhistle && !isBrake;
    mouthHappy.visible = isHappy;
    mouthWhistle.visible = isWhistle;
    mouthBrake.visible = isBrake;
  };

  const dispose = () => {
    shadowTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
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
    bodyGroup,
    funnelTip,
    whistleTip,
    headlampGlow,
    update,
    dispose,
  };
}

export function createCoach(
  sideTexture: THREE.CanvasTexture,
  name: string
): CoachRig {
  const root = new THREE.Group();
  root.name = name;

  const ochreMat = new THREE.MeshStandardMaterial({
    color: 0xd88228,
    roughness: 0.42,
    metalness: 0.08,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    map: sideTexture,
    roughness: 0.36,
    metalness: 0.1,
  });
  const creamMat = new THREE.MeshStandardMaterial({
    color: 0xf2e4bd,
    roughness: 0.48,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x5c646d,
    roughness: 0.58,
    metalness: 0.12,
  });
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x22262d,
    roughness: 0.48,
    metalness: 0.45,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xc82a26,
    roughness: 0.4,
    metalness: 0.15,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xb2bcc7,
    roughness: 0.3,
    metalness: 0.85,
  });

  // Soft contact shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sctx = shadowCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  sg.addColorStop(0, 'rgba(15, 22, 14, 0.5)');
  sg.addColorStop(1, 'rgba(15, 22, 14, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 8.6),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.65 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.04;
  root.add(contactShadow);

  // 4 Hollow Spoked Flanged CGI Coach Wheels with cast-iron axle boxes
  const wheelR = 0.52;
  const wheels: THREE.Group[] = [];
  for (const wz of [-2.25, 2.25]) {
    for (const side of [-1, 1]) {
      const w = makeCgiWheel(
        wheelR,
        0.24,
        steelMat,
        blackMat,
        blackMat,
        steelMat,
        8,
        false,
        side > 0
      );
      w.position.set(side * 0.88, wheelR, wz);
      root.add(w);
      wheels.push(w);

      // Axle box & leaf spring frame right outside each wheel
      const axleBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.34), blackMat);
      axleBox.position.set(side * 1.12, wheelR, wz);
      root.add(axleBox);
    }
  }

  // Chassis
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.36, 6.9), blackMat);
  frame.position.set(0, 0.82, 0);
  frame.castShadow = true;
  root.add(frame);

  // Buffers front & rear
  const bufGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.4, 10);
  bufGeo.rotateX(Math.PI / 2);
  for (const zDir of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.44, 0.26), redMat);
    beam.position.set(0, 0.86, zDir * 3.48);
    root.add(beam);
    for (const xs of [-0.9, 0.9]) {
      const buf = new THREE.Mesh(bufGeo, steelMat);
      buf.position.set(xs, 0.86, zDir * 3.7);
      root.add(buf);
    }
  }

  // Body group (gentle charming sway)
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const body = new THREE.Mesh(new THREE.BoxGeometry(2.62, 2.18, 6.65), [
    sideMat,
    sideMat,
    creamMat,
    ochreMat,
    ochreMat,
    ochreMat,
  ]);
  body.position.set(0, 2.1, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  bodyGroup.add(body);

  // Curved coach roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-1.42, 0);
  roofShape.quadraticCurveTo(0, 0.52, 1.42, 0);
  roofShape.lineTo(1.42, -0.1);
  roofShape.quadraticCurveTo(0, 0.38, -1.42, -0.1);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 6.95,
    bevelEnabled: false,
  });
  roofGeo.translate(0, 0, -3.475);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.set(0, 3.22, 0);
  roof.castShadow = true;
  bodyGroup.add(roof);

  // Roof ventilators
  const ventGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.24, 8);
  for (const vz of [-2.1, -0.7, 0.7, 2.1]) {
    const vent = new THREE.Mesh(ventGeo, blackMat);
    vent.position.set(0, 3.62, vz);
    bodyGroup.add(vent);
  }

  const update = (wheelAngle: number, sway: number) => {
    for (const w of wheels) {
      w.rotation.x = wheelAngle * (0.72 / wheelR);
    }
    bodyGroup.rotation.z = sway;
  };

  const dispose = () => {
    shadowTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  };

  return { root, bodyGroup, update, dispose };
}
