import * as THREE from 'three';
import type { StationDef, TrackLane } from './types';
import type { TextureLibrary } from './textures';

export const LANE_OFFSET = 2.15; // Lateral offset from centerline to inner (-1) or outer (+1) track center
export const TRACK_GAUGE = 1.48; // Distance between the two steel rails of one track
export const RAIL_TOP_HEIGHT = 0.44; // Height of rail top above track bed base (ballast + sleeper)

export interface SodorTrackData {
  curve: THREE.CatmullRomCurve3;
  length: number;
  stations: StationDef[];
  samples: THREE.Vector3[];
  tangents: THREE.Vector3[];
  rights: THREE.Vector3[];
  sampleCount: number;
  viaductRange: [number, number]; // Normalized u range of the tall stone viaduct
  groundHeightAt: (x: number, z: number) => number;
  isOnViaduct: (u: number) => boolean;
  sampleAtU: (
    u: number,
    lateralOffset: number,
    outPos: THREE.Vector3,
    outTan?: THREE.Vector3,
    outRight?: THREE.Vector3
  ) => void;
  buildTrackMeshes: (textures: TextureLibrary) => THREE.Group;
}

function wrapU(u: number): number {
  const m = u % 1;
  return m < 0 ? m + 1 : m;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Returns the exact height of the river valley bed running under the Maron viaduct.
 */
export function riverCenterZ(x: number): number {
  return -24 + Math.sin(x * 0.022) * 26;
}

export function createSodorTrack(): SodorTrackData {
  // Control points laid out clockwise (increasing u moves forward cleanly)
  // Carefully sculpted so stations are straight/flat and viaduct spans the valley straight.
  const controlPoints = [
    new THREE.Vector3(0, 2.0, 108),       // 0.00 - Tidmouth Sheds / Start straight
    new THREE.Vector3(58, 2.0, 108),      // 0.06 - Coastal straight heading east
    new THREE.Vector3(114, 2.0, 96),      // 0.12 - Approaching Knapford
    new THREE.Vector3(136, 2.0, 56),      // 0.17 - Knapford Station approach
    new THREE.Vector3(138, 2.0, 8),       // 0.22 - Knapford Station straight
    new THREE.Vector3(132, 3.6, -42),     // 0.28 - Gordon's Hill climb start
    new THREE.Vector3(106, 6.2, -88),     // 0.35 - Gordon's Hill crest
    new THREE.Vector3(56, 6.6, -112),     // 0.42 - East viaduct approach
    new THREE.Vector3(0, 6.6, -114),      // 0.48 - Viaduct center span (over river)
    new THREE.Vector3(-56, 6.6, -112),    // 0.54 - West viaduct exit
    new THREE.Vector3(-108, 5.6, -86),    // 0.61 - Maron Station curve
    new THREE.Vector3(-136, 5.2, -40),    // 0.67 - Maron straight
    new THREE.Vector3(-138, 3.4, 14),     // 0.73 - Elsbridge Windmill descent
    new THREE.Vector3(-118, 2.2, 68),     // 0.79 - Elsbridge Station
    new THREE.Vector3(-76, 2.0, 98),      // 0.86 - Wellsworth approach
    new THREE.Vector3(-38, 2.0, 108),     // 0.93 - Wellsworth / Tidmouth return
  ];

  // Reverse so Thomas travels visually counterclockwise (Left->Right in front of Knapford? Either direction works,
  // clockwise puts coastal bay & rolling hills in the best scenic forward framing.)
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.45);
  const length = curve.getLength();

  const sampleCount = 520;
  const samples: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const rights: THREE.Vector3[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < sampleCount; i++) {
    const u = i / sampleCount;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u).normalize();
    const r = new THREE.Vector3().crossVectors(t, up).normalize();
    samples.push(p);
    tangents.push(t);
    rights.push(r);
  }

  // Viaduct sits over the north-central river valley
  const viaductRange: [number, number] = [0.405, 0.555];

  const isOnViaduct = (u: number): boolean => {
    const wu = wrapU(u);
    return wu >= viaductRange[0] && wu <= viaductRange[1];
  };

  // Stations in sequential route order for Express Delivery mode
  const stations: StationDef[] = [
    {
      id: 'knapford',
      name: 'KNAPFORD',
      u: 0.21,
      lane: 1,
      platformSide: 1,
      stopLength: 14,
      order: 1,
    },
    {
      id: 'maron',
      name: 'MARON',
      u: 0.65,
      lane: -1,
      platformSide: -1,
      stopLength: 14,
      order: 2,
    },
    {
      id: 'elsbridge',
      name: 'ELSBRIDGE',
      u: 0.78,
      lane: 1,
      platformSide: 1,
      stopLength: 14,
      order: 3,
    },
    {
      id: 'wellsworth',
      name: 'WELLSWORTH',
      u: 0.89,
      lane: -1,
      platformSide: -1,
      stopLength: 14,
      order: 4,
    },
    {
      id: 'tidmouth',
      name: 'TIDMOUTH',
      u: 0.015,
      lane: 1,
      platformSide: 1,
      stopLength: 16,
      order: 5,
    },
  ];

  // Fast coarse lookup for distance to track spline (used by terrain generator)
  const coarseCount = 260;
  const coarseX = new Float32Array(coarseCount);
  const coarseY = new Float32Array(coarseCount);
  const coarseZ = new Float32Array(coarseCount);
  const coarseViaduct = new Uint8Array(coarseCount);
  for (let i = 0; i < coarseCount; i++) {
    const u = i / coarseCount;
    const p = curve.getPointAt(u);
    coarseX[i] = p.x;
    coarseY[i] = p.y;
    coarseZ[i] = p.z;
    coarseViaduct[i] = isOnViaduct(u) ? 1 : 0;
  }

  // Deterministic terrain height function across the whole Island of Sodor
  const groundHeightAt = (x: number, z: number): number => {
    // Rolling lush green hills in classic 2009 Sodor style
    const hill1 = Math.sin(x * 0.018 + 0.4) * Math.cos(z * 0.016 - 0.2) * 7.5;
    const hill2 = Math.sin(x * 0.036 - z * 0.025 + 1.2) * 3.4;
    const hill3 = Math.cos(x * 0.011 + z * 0.013) * 5.2;

    // Gentle central meadow mound & taller outer ring hills for cozy scenic framing
    const radialDist = Math.hypot(x * 0.9, z * 1.05);
    const outerRise = smoothstep(145, 255, radialDist) * 26;
    const innerMound = (1 - smoothstep(15, 85, radialDist)) * 10.5;

    let h = 2.6 + hill1 + hill2 + hill3 + outerRise + innerMound;

    // Carve coastal bay on the south-east side (z > 125)
    const coastStart = 124 + Math.sin(x * 0.025) * 14;
    if (z > coastStart - 16) {
      const t = smoothstep(coastStart - 16, coastStart + 26, z);
      h = THREE.MathUtils.lerp(h, -3.2, t);
    }

    // Carve sparkling valley river running North-South right underneath the viaduct center (x ~ 0)
    const rx = Math.sin(z * 0.018) * 16;
    const riverDist = Math.abs(x - rx);
    if (z < 68 && z > -210) {
      const northFade = smoothstep(-215, -175, z);
      const southFade = 1 - smoothstep(42, 72, z);
      const riverMask = northFade * southFade;
      const bank = 1 - smoothstep(11, 30, riverDist);
      h = THREE.MathUtils.lerp(h, -2.0, bank * riverMask);
    }

    // Find closest track point and smoothly grade terrain to the embankment level
    // (skip grading under the viaduct so the valley & river stay deep beneath the arches!)
    let bestDistSq = Infinity;
    let bestIdx = 0;
    for (let i = 0; i < coarseCount; i++) {
      const dx = x - coarseX[i];
      const dz = z - coarseZ[i];
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }

    const bestDist = Math.sqrt(bestDistSq);
    if (coarseViaduct[bestIdx] === 0) {
      // Grade terrain smoothly to sit just under the ballast bed (rail top sits at track.y + RAIL_TOP_HEIGHT)
      const trackFlatBlend = 1 - smoothstep(6.2, 18.5, bestDist);
      if (trackFlatBlend > 0) {
        const targetY = coarseY[bestIdx] - 0.14;
        h = THREE.MathUtils.lerp(h, targetY, trackFlatBlend);
      }
    } else {
      // Keep the ends of the viaduct embankment natural
      const valleyFloor = Math.min(h, 0.8);
      const distFactor = 1 - smoothstep(8, 22, bestDist);
      h = THREE.MathUtils.lerp(h, Math.min(valleyFloor, coarseY[bestIdx] - 5.2), distFactor * 0.5);
    }

    return h;
  };

  const sampleAtU = (
    u: number,
    lateralOffset: number,
    outPos: THREE.Vector3,
    outTan?: THREE.Vector3,
    outRight?: THREE.Vector3
  ): void => {
    const wu = wrapU(u);
    const fIdx = wu * sampleCount;
    const i0 = Math.floor(fIdx) % sampleCount;
    const i1 = (i0 + 1) % sampleCount;
    const alpha = fIdx - Math.floor(fIdx);

    const p0 = samples[i0];
    const p1 = samples[i1];
    outPos.lerpVectors(p0, p1, alpha);

    const r0 = rights[i0];
    const r1 = rights[i1];
    const rx = THREE.MathUtils.lerp(r0.x, r1.x, alpha);
    const ry = THREE.MathUtils.lerp(r0.y, r1.y, alpha);
    const rz = THREE.MathUtils.lerp(r0.z, r1.z, alpha);
    const rLen = Math.hypot(rx, ry, rz) || 1;
    const nrx = rx / rLen;
    const nry = ry / rLen;
    const nrz = rz / rLen;

    outPos.x += nrx * lateralOffset;
    outPos.y += nry * lateralOffset;
    outPos.z += nrz * lateralOffset;

    if (outTan) {
      outTan.lerpVectors(tangents[i0], tangents[i1], alpha).normalize();
    }
    if (outRight) {
      outRight.set(nrx, nry, nrz);
    }
  };

  const buildTrackMeshes = (textures: TextureLibrary): THREE.Group => {
    const group = new THREE.Group();
    group.name = 'sodor_double_track';

    // Helper to build a continuous ribbon BufferGeometry along the closed loop
    const buildRibbon = (
      halfWidth: number,
      yOffset: number,
      latCenter: number,
      sideDrop = 0.0,
      uvRepeat = 1
    ): THREE.BufferGeometry => {
      const segs = sampleCount;
      // 4 verts per cross-section: bottom-left, top-left, top-right, bottom-right
      const cols = sideDrop > 0 ? 4 : 2;
      const positions = new Float32Array((segs + 1) * cols * 3);
      const uvs = new Float32Array((segs + 1) * cols * 2);
      const indices: number[] = [];

      const p = new THREE.Vector3();
      const right = new THREE.Vector3();

      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        sampleAtU(u, latCenter, p, undefined, right);
        const vCoord = u * uvRepeat;
        const base = i * cols;

        if (cols === 4) {
          const dropOuter = halfWidth + sideDrop * 1.1;
          // bottom-left
          positions[(base + 0) * 3 + 0] = p.x - right.x * dropOuter;
          positions[(base + 0) * 3 + 1] = p.y + yOffset - sideDrop;
          positions[(base + 0) * 3 + 2] = p.z - right.z * dropOuter;
          uvs[(base + 0) * 2 + 0] = 0;
          uvs[(base + 0) * 2 + 1] = vCoord;

          // top-left
          positions[(base + 1) * 3 + 0] = p.x - right.x * halfWidth;
          positions[(base + 1) * 3 + 1] = p.y + yOffset;
          positions[(base + 1) * 3 + 2] = p.z - right.z * halfWidth;
          uvs[(base + 1) * 2 + 0] = 0.25;
          uvs[(base + 1) * 2 + 1] = vCoord;

          // top-right
          positions[(base + 2) * 3 + 0] = p.x + right.x * halfWidth;
          positions[(base + 2) * 3 + 1] = p.y + yOffset;
          positions[(base + 2) * 3 + 2] = p.z + right.z * halfWidth;
          uvs[(base + 2) * 2 + 0] = 0.75;
          uvs[(base + 2) * 2 + 1] = vCoord;

          // bottom-right
          positions[(base + 3) * 3 + 0] = p.x + right.x * dropOuter;
          positions[(base + 3) * 3 + 1] = p.y + yOffset - sideDrop;
          positions[(base + 3) * 3 + 2] = p.z + right.z * dropOuter;
          uvs[(base + 3) * 2 + 0] = 1;
          uvs[(base + 3) * 2 + 1] = vCoord;
        } else {
          positions[(base + 0) * 3 + 0] = p.x - right.x * halfWidth;
          positions[(base + 0) * 3 + 1] = p.y + yOffset;
          positions[(base + 0) * 3 + 2] = p.z - right.z * halfWidth;
          uvs[(base + 0) * 2 + 0] = 0;
          uvs[(base + 0) * 2 + 1] = vCoord;

          positions[(base + 1) * 3 + 0] = p.x + right.x * halfWidth;
          positions[(base + 1) * 3 + 1] = p.y + yOffset;
          positions[(base + 1) * 3 + 2] = p.z + right.z * halfWidth;
          uvs[(base + 1) * 2 + 0] = 1;
          uvs[(base + 1) * 2 + 1] = vCoord;
        }

        if (i < segs) {
          const next = (i + 1) * cols;
          for (let c = 0; c < cols - 1; c++) {
            const a = base + c;
            const b = base + c + 1;
            const d = next + c;
            const e = next + c + 1;
            indices.push(a, b, d, b, e, d);
          }
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    };

    // Wide crushed-gravel ballast embankment covering both inner & outer tracks
    const ballastMat = new THREE.MeshStandardMaterial({
      map: textures.ballast,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const ballastGeo = buildRibbon(LANE_OFFSET + 2.35, 0.14, 0, 1.35, 1.0);
    const ballastMesh = new THREE.Mesh(ballastGeo, ballastMat);
    ballastMesh.receiveShadow = true;
    ballastMesh.castShadow = false;
    group.add(ballastMesh);

    // Subtle dark oil-stained centerline strip under sleepers for 2009 railway contrast
    const stripMat = new THREE.MeshStandardMaterial({
      color: 0x5c534a,
      roughness: 0.96,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    });
    for (const lane of [-1, 1] as TrackLane[]) {
      const strip = new THREE.Mesh(buildRibbon(1.1, 0.17, lane * LANE_OFFSET, 0, 1), stripMat);
      strip.receiveShadow = true;
      group.add(strip);
    }

    // 4 Continuous glossy steel rails (2 per lane)
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xaab4bf,
      roughness: 0.32,
      metalness: 0.88,
      side: THREE.DoubleSide,
    });
    const railSideMat = new THREE.MeshStandardMaterial({
      color: 0x625a52,
      roughness: 0.65,
      metalness: 0.6,
      side: THREE.DoubleSide,
    });
    for (const lane of [-1, 1] as TrackLane[]) {
      const center = lane * LANE_OFFSET;
      for (const railSide of [-1, 1]) {
        const lat = center + railSide * (TRACK_GAUGE * 0.5);
        // Top shiny running rail
        const topRail = new THREE.Mesh(
          buildRibbon(0.085, RAIL_TOP_HEIGHT, lat, 0.14, 1),
          railMat
        );
        topRail.castShadow = false;
        topRail.receiveShadow = true;
        group.add(topRail);

        // Inner flange shadow line
        const baseRail = new THREE.Mesh(
          buildRibbon(0.115, 0.25, lat, 0, 1),
          railSideMat
        );
        group.add(baseRail);
      }
    }

    // Instanced oak wooden sleepers along both tracks
    const sleeperSpacing = 1.35;
    const sleeperCountPerLane = Math.floor(length / sleeperSpacing);
    const sleeperGeo = new THREE.BoxGeometry(2.55, 0.14, 0.36);
    const sleeperMat = new THREE.MeshStandardMaterial({
      map: textures.wood,
      roughness: 0.88,
      metalness: 0.02,
      color: 0x9c7f62,
    });
    const sleepers = new THREE.InstancedMesh(
      sleeperGeo,
      sleeperMat,
      sleeperCountPerLane * 2
    );
    sleepers.receiveShadow = true;
    sleepers.castShadow = false;

    const dummy = new THREE.Object3D();
    const pos = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const right = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();
    let idx = 0;

    for (let i = 0; i < sleeperCountPerLane; i++) {
      const u = i / sleeperCountPerLane;
      for (const lane of [-1, 1] as TrackLane[]) {
        sampleAtU(u, lane * LANE_OFFSET, pos, tan, right);
        dummy.position.set(pos.x, pos.y + 0.22, pos.z);
        lookTarget.copy(dummy.position).add(tan);
        dummy.lookAt(lookTarget);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sleepers.setMatrixAt(idx++, dummy.matrix);
      }
    }
    sleepers.instanceMatrix.needsUpdate = true;
    sleepers.computeBoundingSphere();
    group.add(sleepers);

    // Painted white & brown wooden post-and-rail countryside fences along non-station, non-viaduct stretches
    const fencePosts: { x: number; y: number; z: number; yaw: number }[] = [];
    const fenceRails: { x: number; y: number; z: number; yaw: number }[] = [];
    const fenceCount = Math.floor(length / 5.5);

    const isNearStation = (u: number) => {
      for (const st of stations) {
        let du = Math.abs(wrapU(u) - st.u);
        if (du > 0.5) du = 1 - du;
        if (du * length < st.stopLength + 12) return true;
      }
      return false;
    };

    for (let i = 0; i < fenceCount; i++) {
      const u = i / fenceCount;
      if (isOnViaduct(u)) continue;
      const nearSt = isNearStation(u);

      for (const side of [-1, 1]) {
        // Keep platform side open at stations
        if (nearSt) continue;
        sampleAtU(u, side * (LANE_OFFSET + 4.35), pos, tan, right);
        const yaw = Math.atan2(tan.x, tan.z);
        fencePosts.push({ x: pos.x, y: pos.y, z: pos.z, yaw });

        const uNext = (i + 1) / fenceCount;
        if (!isOnViaduct(uNext) && !isNearStation(uNext)) {
          const pNext = new THREE.Vector3();
          sampleAtU(uNext, side * (LANE_OFFSET + 4.35), pNext);
          fenceRails.push({
            x: (pos.x + pNext.x) * 0.5,
            y: (pos.y + pNext.y) * 0.5,
            z: (pos.z + pNext.z) * 0.5,
            yaw: Math.atan2(pNext.x - pos.x, pNext.z - pos.z),
          });
        }
      }
    }

    const postGeo = new THREE.BoxGeometry(0.2, 1.28, 0.2);
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0xe8dfd0,
      map: textures.wood,
      roughness: 0.85,
    });
    const postInst = new THREE.InstancedMesh(postGeo, fenceMat, fencePosts.length);
    for (let i = 0; i < fencePosts.length; i++) {
      const fp = fencePosts[i];
      dummy.position.set(fp.x, fp.y + 0.5, fp.z);
      dummy.rotation.set(0, fp.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    postInst.computeBoundingSphere();
    group.add(postInst);

    const railBeamGeo = new THREE.BoxGeometry(0.11, 0.14, 5.75);
    const beamInst = new THREE.InstancedMesh(railBeamGeo, fenceMat, fenceRails.length * 2);
    let bIdx = 0;
    for (let i = 0; i < fenceRails.length; i++) {
      const fr = fenceRails[i];
      for (const hOff of [0.46, 0.88]) {
        dummy.position.set(fr.x, fr.y + hOff, fr.z);
        dummy.rotation.set(0, fr.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        beamInst.setMatrixAt(bIdx++, dummy.matrix);
      }
    }
    beamInst.instanceMatrix.needsUpdate = true;
    beamInst.computeBoundingSphere();
    group.add(beamInst);

    // Charming vintage British wooden telegraph poles on the outer side of the railway
    const poleCount = Math.floor(length / 32);
    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.2, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x62442c, roughness: 0.9 });
    const crossGeo = new THREE.BoxGeometry(1.7, 0.14, 0.14);
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    const crossInst = new THREE.InstancedMesh(crossGeo, poleMat, poleCount);
    let pIdx = 0;
    for (let i = 0; i < poleCount; i++) {
      const u = i / poleCount;
      if (isOnViaduct(u) || isNearStation(u)) continue;
      sampleAtU(u, -(LANE_OFFSET + 6.3), pos, tan, right);
      const gy = groundHeightAt(pos.x, pos.z);
      const yaw = Math.atan2(tan.x, tan.z);
      dummy.position.set(pos.x, gy + 3.0, pos.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(pIdx, dummy.matrix);

      dummy.position.set(pos.x, gy + 5.65, pos.z);
      dummy.rotation.set(0, yaw + Math.PI * 0.5, 0);
      dummy.updateMatrix();
      crossInst.setMatrixAt(pIdx, dummy.matrix);
      pIdx++;
    }
    poleInst.count = pIdx;
    crossInst.count = pIdx;
    poleInst.instanceMatrix.needsUpdate = true;
    crossInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    crossInst.computeBoundingSphere();
    group.add(poleInst, crossInst);

    return group;
  };

  return {
    curve,
    length,
    stations,
    samples,
    tangents,
    rights,
    sampleCount,
    viaductRange,
    groundHeightAt,
    isOnViaduct,
    sampleAtU,
    buildTrackMeshes,
  };
}
