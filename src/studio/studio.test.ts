import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMannequinGeometry,
  buildMechaGeometry,
  buildQuadrupedGeometry,
  computeBoundingBox,
  computeMeshStats,
  createPrimitiveGeometryData,
  deformGeometry,
  extrudeTopCap,
  mirrorGeometryX,
  moveVertexProportional,
  subdivideGeometry,
} from './meshOps';
import {
  applySculptBrush,
  bevelEdges,
  bevelFaces,
  buildAdjacency,
  buildQuadBox,
  buildQuadSphere,
  buildQuadTorus,
  catmullClarkSubdivide,
  edgeKeyOf,
  ensureFaces,
  extrudeEdges,
  extrudeFaces,
  findEdgeLoop,
  findEdgeRing,
  insetFaces,
  knifeSlicePlane,
  loopCutEdge,
  triangulateFaces,
} from './topology';
import { buildWireframeRenderGeometry } from './wireShader';
import {
  applyWeightPaintBrush,
  buildDefaultIKChains,
  buildHumanoidBones,
  buildQuadrupedBones,
  collectBoneSubtreeIds,
  computeAutoSkinWeights,
  computeBoneHeatSkinWeights,
  computeBoneRestSegments,
  computePosedBoneWorldTransforms,
  findMirroredBoneIndex,
  getVertexBoneWeight,
  mirrorBoneX,
  moveBoneJointInWorld,
  pointToSegmentDistance,
  preserveSkinWeights,
  reparentBone,
  solveTwoBoneIK,
  weightToHeatmapRGB,
} from './rigOps';
import {
  bridgeEdgeLoops,
  computeSelectionCentroid,
  deleteSelectedElements,
  dissolveSelectedElements,
  evaluateProportionalFalloff,
  fillSelection,
  growOrShrinkSelection,
  invertSelection,
  mergeByDistance,
  recalculateNormalsOutside,
  selectAllElements,
  selectLinkedElements,
  transformSelectedVertices,
} from './modelingOps';
import { createDefaultModifier, evaluateMeshModifiers } from './modifiers';
import {
  buildHumanoidPresetClips,
  buildThreeAnimationClip,
  deleteKeyframe,
  evaluateClipPose,
  evaluateTrackAtFrame,
  upsertKeyframe,
} from './animOps';
import { buildPresetProject, isValidProject, parseProjectJson } from './serialization';

test('primitive geometry sits grounded near Y=0 and emits clean quads', () => {
  const cube = createPrimitiveGeometryData('cube', { size: 1, segments: 6 });
  const stats = computeMeshStats(cube);
  const bounds = computeBoundingBox(cube);
  assert.equal(stats.vertices, 8);
  assert.equal(stats.edges, 12);
  assert.equal(stats.faces, 6);
  assert.equal(stats.quads, 6);
  assert.equal(stats.triangles, 0);
  assert.equal(stats.triCountRendered, 12);
  assert.ok(Math.abs(bounds.min[1]) < 0.001, `cube min Y should be 0, got ${bounds.min[1]}`);
  assert.ok(Math.abs(bounds.max[1] - 1) < 0.001, `cube max Y should be 1, got ${bounds.max[1]}`);

  // All-quad cube-sphere has ZERO triangles (no pole pinching!)
  const sphere = createPrimitiveGeometryData('sphere', { size: 1, segments: 12 });
  const sStats = computeMeshStats(sphere);
  assert.equal(sStats.triangles, 0);
  assert.equal(sStats.quads, sStats.faces);
});

test('Catmull-Clark subdivide multiplies face count by 4 and outputs 100% pure quads', () => {
  const cube = createPrimitiveGeometryData('cube', { size: 1, segments: 6 });
  const before = computeMeshStats(cube);
  const sub = subdivideGeometry(cube, 0.25);
  const after = computeMeshStats(sub);
  assert.equal(after.faces, before.faces * 4);
  assert.equal(after.quads, after.faces);
  assert.equal(after.triangles, 0);
  assert.ok(after.vertices > before.vertices);

  const direct = catmullClarkSubdivide(buildQuadBox(1, 1, 1, 1, 1, 1));
  assert.equal(direct.faces?.length, 24);
});

test('ensureFaces migrates legacy triangle-only cube into 6 clean quads', () => {
  const box = buildQuadBox(1, 1, 1, 1, 1, 1);
  const legacy = { positions: box.positions, indices: box.indices, flatShading: true };
  const recovered = ensureFaces(legacy);
  assert.equal(recovered.length, 6);
  for (const f of recovered) assert.equal(f.length, 4);
});

test('triangulateFaces hides internal quad diagonals and preserves all perimeter edges', () => {
  const quad = [[0, 1, 2, 3]];
  const { indices, edgeMasks, triToFace } = triangulateFaces(quad);
  assert.equal(indices.length, 6);
  assert.deepEqual(triToFace, [0, 0]);
  // Triangle 0 (0,1,2): edge 0-2 (slot 1) is internal diagonal -> mask 1
  assert.deepEqual(edgeMasks.slice(0, 3), [0, 1, 0]);
  // Triangle 1 (0,2,3): edge 0-2 (slot 2) is internal diagonal -> mask 1
  assert.deepEqual(edgeMasks.slice(3, 6), [0, 0, 1]);
});

test('buildWireframeRenderGeometry attaches barycentric, edgeMask, and skin attributes', () => {
  const project = buildPresetProject('mannequin');
  const m = project.meshes[0];
  const built = buildWireframeRenderGeometry(m.geometry, { skin: m.skin });
  assert.ok(built.geometry.getAttribute('aBarycentric'));
  assert.ok(built.geometry.getAttribute('aEdgeMask'));
  assert.ok(built.geometry.getAttribute('skinIndex'));
  assert.ok(built.geometry.getAttribute('skinWeight'));
  assert.equal(built.triToFace.length, built.triCount);
  built.geometry.dispose();
});

test('findEdgeLoop and findEdgeRing walk quad topology accurately', () => {
  const torus = buildQuadTorus(0.5, 0.2, 8, 6);
  const faces = ensureFaces(torus);
  const adj = buildAdjacency(faces);
  const firstEdge = Array.from(adj.edgeVertices.keys())[0];
  const ring = findEdgeRing(faces, firstEdge);
  const loop = findEdgeLoop(faces, firstEdge);
  assert.ok(ring.length >= 6, `expected ring >= 6, got ${ring.length}`);
  assert.ok(loop.length >= 6, `expected loop >= 6, got ${loop.length}`);
});

test('extrudeFaces, extrudeEdges, insetFaces, bevelEdges, bevelFaces preserve quads', () => {
  const box = buildQuadBox(1, 1, 1, 1, 1, 1);

  const exF = extrudeFaces(box, [0], 0.3);
  const exFStats = computeMeshStats(exF.geometry);
  assert.equal(exFStats.faces, 10); // 5 untouched + 4 walls + 1 cap
  assert.equal(exFStats.quads, 10);
  assert.equal(exF.newFaceIndices.length, 1);

  const firstEdge = Array.from(buildAdjacency(ensureFaces(box)).edgeVertices.keys())[0];
  const exE = extrudeEdges(box, [firstEdge], 0.25);
  assert.equal(computeMeshStats(exE.geometry).faces, 7);

  const ins = insetFaces(box, [0], 0.28);
  const insStats = computeMeshStats(ins.geometry);
  assert.equal(insStats.faces, 10);
  assert.equal(insStats.quads, 10);

  const bevE = bevelEdges(box, [firstEdge], 0.08);
  assert.equal(computeMeshStats(bevE).faces, 7);

  const bevF = bevelFaces(box, [0], 0.08);
  assert.equal(computeMeshStats(bevF.geometry).faces, 10);
});

test('loopCutEdge splits a quad ring cleanly and knifeSlicePlane splits along axis', () => {
  const box = buildQuadBox(1, 1, 1, 1, 1, 1);
  const eKey = edgeKeyOf(0, 1);
  const cut = loopCutEdge(box, eKey, 0);
  const cutStats = computeMeshStats(cut.geometry);
  assert.equal(cutStats.faces, 10); // 4 ring quads split into 8 + 2 untouched = 10
  assert.equal(cutStats.quads, 10);
  assert.equal(cut.newLoopEdgeKeys.length, 4);

  const sliced = knifeSlicePlane(box, 'y', 0);
  const sliceStats = computeMeshStats(sliced);
  assert.equal(sliceStats.faces, 10);
  assert.equal(sliceStats.quads, 10);
});

test('applySculptBrush supports grab, smooth, inflate, crease with Mirror X symmetry', () => {
  const sphere = buildQuadSphere(0.5, 4);
  const targetIdx = sphere.positions.findIndex((_, i) => i % 3 === 0 && sphere.positions[i] > 0.35);
  const vIdx = Math.floor(targetIdx / 3);
  const hit: [number, number, number] = [
    sphere.positions[vIdx * 3],
    sphere.positions[vIdx * 3 + 1],
    sphere.positions[vIdx * 3 + 2],
  ];

  for (const brush of ['grab', 'smooth', 'inflate', 'crease'] as const) {
    const out = applySculptBrush(sphere, brush, hit, [1, 0, 0], [0.25, 0.05, 0], 0.45, 0.85, true);
    assert.notDeepEqual(out.positions, sphere.positions, `${brush} brush should mutate vertices`);

    // Verify mirrored vertex on -X side also moved when mirrorX is enabled
    let movedLeft = false;
    for (let i = 0; i < out.positions.length / 3; i++) {
      if (out.positions[i * 3] < -0.2) {
        const dx = Math.abs(out.positions[i * 3] - sphere.positions[i * 3]);
        const dy = Math.abs(out.positions[i * 3 + 1] - sphere.positions[i * 3 + 1]);
        const dz = Math.abs(out.positions[i * 3 + 2] - sphere.positions[i * 3 + 2]);
        if (dx + dy + dz > 0.001) {
          movedLeft = true;
          break;
        }
      }
    }
    assert.ok(movedLeft, `${brush} brush with mirrorX should deform opposite -X hemisphere`);
  }
});

test('extrudeTopCap lifts bounding box max Y by requested amount', () => {
  const cyl = createPrimitiveGeometryData('cylinder', { size: 1, segments: 8 });
  const before = computeBoundingBox(cyl);
  const extruded = extrudeTopCap(cyl, 0.5);
  const after = computeBoundingBox(extruded);
  assert.ok(Math.abs(after.max[1] - (before.max[1] + 0.5)) < 0.001);
});

test('deformGeometry taper, twist, inflate, and mirrorX produce valid mutated geometry', () => {
  const cyl = createPrimitiveGeometryData('cylinder', { size: 1, segments: 8 });
  const tapered = deformGeometry(cyl, 'taper', 0.6);
  const twisted = deformGeometry(cyl, 'twist', 1.2);
  const inflated = deformGeometry(cyl, 'inflate', 0.15);
  const mirrored = mirrorGeometryX(cyl);

  assert.equal(tapered.positions.length, cyl.positions.length);
  assert.notDeepEqual(tapered.positions, cyl.positions);
  assert.notDeepEqual(twisted.positions, cyl.positions);
  assert.notDeepEqual(inflated.positions, cyl.positions);
  assert.equal(mirrored.indices.length, cyl.indices.length * 2);
});

test('moveVertexProportional moves target vertex and affects neighbors within brush radius', () => {
  const plane = createPrimitiveGeometryData('plane', { size: 1, segments: 6 });
  const moved = moveVertexProportional(plane, 0, [plane.positions[0], 0.8, plane.positions[2]], 0.9);
  assert.ok(Math.abs(moved.positions[1] - 0.8) < 0.001);
  let liftedCount = 0;
  for (let i = 1; i < moved.positions.length / 3; i++) {
    if (moved.positions[i * 3 + 1] > plane.positions[i * 3 + 1] + 0.01) liftedCount++;
  }
  assert.ok(liftedCount > 0);
});

test('all built-in character presets are quad-dominant (>= 75% quads) and grounded at Y=0', () => {
  for (const [label, geom] of [
    ['mannequin', buildMannequinGeometry()],
    ['mecha', buildMechaGeometry()],
    ['quadruped', buildQuadrupedGeometry()],
  ] as const) {
    const bounds = computeBoundingBox(geom);
    const stats = computeMeshStats(geom);
    const quadRatio = stats.quads / Math.max(1, stats.faces);
    assert.ok(quadRatio >= 0.75, `${label} quad ratio too low: ${(quadRatio * 100).toFixed(1)}%`);
    assert.ok(Math.abs(bounds.min[1]) < 0.03, `${label} feet minY=${bounds.min[1]}`);
  }
});

test('pointToSegmentDistance calculates exact perpendicular and endpoint distances', () => {
  assert.equal(pointToSegmentDistance([0, 1, 0], [0, 0, 0], [2, 0, 0]), 1);
  assert.equal(pointToSegmentDistance([-3, 0, 0], [0, 0, 0], [2, 0, 0]), 3);
  assert.equal(pointToSegmentDistance([5, 0, 0], [0, 0, 0], [2, 0, 0]), 3);
});

test('auto-skinning produces normalized weights summing to 1.0 and clean pelvis separation', () => {
  const geom = buildMannequinGeometry();
  const bones = buildHumanoidBones();
  const skin = computeAutoSkinWeights(geom, bones, [0, 0, 0], [1, 1, 1], 4.2);
  assert.equal(skin.bound, true);
  const vCount = geom.positions.length / 3;
  assert.equal(skin.skinIndices.length, vCount * 4);
  assert.equal(skin.skinWeights.length, vCount * 4);

  for (let v = 0; v < vCount; v++) {
    const sum =
      skin.skinWeights[v * 4] +
      skin.skinWeights[v * 4 + 1] +
      skin.skinWeights[v * 4 + 2] +
      skin.skinWeights[v * 4 + 3];
    assert.ok(Math.abs(sum - 1) < 0.01, `vertex ${v} weights sum to ${sum}`);
  }

  const segments = computeBoneRestSegments(bones);
  assert.equal(segments.length, bones.length);
  const headSeg = segments.find((s) => s.boneId === 'b_head');
  assert.ok(headSeg && headSeg.head[1] > 1.4);

  const armBoneIndices = new Set(
    bones
      .map((b, idx) => (b.name.toLowerCase().includes('arm') ? idx : -1))
      .filter((idx) => idx >= 0)
  );
  for (let v = 0; v < vCount; v++) {
    const x = geom.positions[v * 3];
    const y = geom.positions[v * 3 + 1];
    if (Math.abs(x) < 0.2 && y > 0.88 && y < 1.04) {
      let armW = 0;
      for (let k = 0; k < 4; k++) {
        if (armBoneIndices.has(skin.skinIndices[v * 4 + k])) armW += skin.skinWeights[v * 4 + k];
      }
      assert.ok(armW < 0.05, `pelvis vertex ${v} had excessive arm weight ${armW}`);
    }
  }
});

test('bone mirrorX and subtree collection work accurately', () => {
  const bones = buildHumanoidBones();
  const customLeft = {
    id: 'b_l_wing',
    name: 'LeftWing',
    parentId: 'b_chest',
    restPosition: [0.2, 0.2, -0.1] as [number, number, number],
    restRotation: [0, 0.3, 0.2] as [number, number, number],
    tailOffset: [0.6, 0.1, -0.1] as [number, number, number],
    poseRotation: [0, 0, 0] as [number, number, number],
    posePosition: [0, 0, 0] as [number, number, number],
    visible: true,
  };
  const mirrored = mirrorBoneX(customLeft, [...bones, customLeft]);
  assert.ok(mirrored);
  assert.equal(mirrored.name, 'RightWing');
  assert.equal(mirrored.restPosition[0], -0.2);

  const armSubtree = collectBoneSubtreeIds(bones, 'b_l_shoulder');
  assert.equal(armSubtree.size, 3);
  assert.ok(armSubtree.has('b_l_upper_arm'));
  assert.ok(armSubtree.has('b_l_lower_arm'));
});

test('heatmap RGB values stay in valid [0,1] range across weights', () => {
  for (const w of [0, 0.15, 0.4, 0.7, 1.0]) {
    const [r, g, b] = weightToHeatmapRGB(w);
    assert.ok(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1);
  }
});

test('animation keyframe interpolation supports linear, smooth, and step modes', () => {
  const kfs = [
    { frame: 0, rotation: [0, 0, 0] as [number, number, number], position: [0, 0, 0] as [number, number, number] },
    { frame: 10, rotation: [1, 0, 0] as [number, number, number], position: [0, 2, 0] as [number, number, number] },
  ];
  const lin = evaluateTrackAtFrame(kfs, 5, 'linear');
  assert.ok(Math.abs(lin.rotation[0] - 0.5) < 0.001);
  assert.ok(Math.abs(lin.position[1] - 1.0) < 0.001);

  const step = evaluateTrackAtFrame(kfs, 5, 'step');
  assert.equal(step.rotation[0], 0);

  const smooth = evaluateTrackAtFrame(kfs, 2.5, 'smooth');
  assert.ok(smooth.rotation[0] < 0.25, 'smoothstep should ease in below linear');
});

test('upsertKeyframe, deleteKeyframe, preset clips, and Three.js AnimationClip conversion', () => {
  const clips = buildHumanoidPresetClips();
  assert.ok(clips.length >= 4);
  const walk = clips.find((c) => c.name === 'Walk')!;
  const pose = evaluateClipPose(walk, 8);
  assert.ok(pose.has('b_hips'));
  assert.ok(pose.has('b_l_upper_leg'));

  let edited = upsertKeyframe(walk, 'b_head', 10, [0.4, 0.2, 0]);
  assert.ok(edited.tracks.find((t) => t.boneId === 'b_head')!.keyframes.some((k) => k.frame === 10));
  edited = deleteKeyframe(edited, 'b_head', 10);
  assert.ok(!edited.tracks.find((t) => t.boneId === 'b_head')!.keyframes.some((k) => k.frame === 10));

  const bones = buildHumanoidBones();
  const threeClip = buildThreeAnimationClip(walk, bones);
  assert.equal(threeClip.name, 'Walk');
  assert.ok(threeClip.tracks.length > 0);
});

test('preset projects serialize, migrate legacy triangles, and validate cleanly', () => {
  for (const preset of ['mannequin', 'mecha', 'quadruped'] as const) {
    const project = buildPresetProject(preset);
    assert.ok(isValidProject(project));
    const json = JSON.stringify(project);
    const parsed = parseProjectJson(json);
    assert.ok(parsed);
    assert.equal(parsed.name, project.name);
    assert.ok(parsed.meshes[0].skin?.bound);
    assert.ok((parsed.meshes[0].geometry.faces?.length ?? 0) > 100);
    assert.ok((parsed.ikChains?.length ?? 0) >= 4, `${preset} should have default IK chains`);
  }
  assert.equal(parseProjectJson('not json'), null);
});

test('bone-heat diffusion produces normalized weights with clean lateral and island isolation', () => {
  const geom = buildMannequinGeometry();
  const bones = buildHumanoidBones();
  const skin = computeBoneHeatSkinWeights(geom, bones, [0, 0, 0], [1, 1, 1], 4.2, 6);
  assert.equal(skin.bound, true);
  assert.equal(skin.method, 'heat');
  assert.equal(skin.weightsStale, false);

  const vCount = geom.positions.length / 3;
  const leftLegIdx = bones.findIndex((b) => b.name === 'LeftUpperLeg');
  const rightLegIdx = bones.findIndex((b) => b.name === 'RightUpperLeg');
  assert.ok(leftLegIdx >= 0 && rightLegIdx >= 0);

  for (let v = 0; v < vCount; v++) {
    const sum =
      skin.skinWeights[v * 4] +
      skin.skinWeights[v * 4 + 1] +
      skin.skinWeights[v * 4 + 2] +
      skin.skinWeights[v * 4 + 3];
    assert.ok(Math.abs(sum - 1) < 0.01, `vertex ${v} heat sum ${sum}`);

    // Right thigh vertices (-X) must not bleed heavily onto LeftUpperLeg (+X)
    const x = geom.positions[v * 3];
    const y = geom.positions[v * 3 + 1];
    if (x < -0.06 && y > 0.45 && y < 0.85) {
      const wrongSideW = getVertexBoneWeight(skin, v, leftLegIdx);
      assert.ok(wrongSideW < 0.08, `right thigh vert ${v} bled onto LeftUpperLeg: ${wrongSideW}`);
    }
  }
});

test('preserveSkinWeights retains hand-painted weights and transfers across topology edits', () => {
  const box = buildQuadBox(0.8, 1.4, 0.4, 2, 3, 2);
  const bones = buildHumanoidBones();
  const skin = computeBoneHeatSkinWeights(box, bones, [0, 0.7, 0], [1, 1, 1], 4.2, 4);

  // Hand-paint vertex 0 to 100% bone 3 (Chest)
  const painted = {
    ...skin,
    skinIndices: [...skin.skinIndices],
    skinWeights: [...skin.skinWeights],
  };
  painted.skinIndices[0] = 3;
  painted.skinIndices[1] = 0;
  painted.skinIndices[2] = 0;
  painted.skinIndices[3] = 0;
  painted.skinWeights[0] = 1;
  painted.skinWeights[1] = 0;
  painted.skinWeights[2] = 0;
  painted.skinWeights[3] = 0;

  // Extrude face -> adds new vertices while keeping vertex 0
  const extruded = extrudeFaces(box, [0], 0.25).geometry;
  const preserved = preserveSkinWeights(box, painted, extruded, true);
  assert.ok(preserved);
  assert.equal(preserved.weightsStale, true);
  assert.equal(preserved.skinWeights.length, (extruded.positions.length / 3) * 4);
  assert.ok(Math.abs(getVertexBoneWeight(preserved, 0, 3) - 1) < 0.001, 'vertex 0 painted weight must survive');

  // Verify every newly created vertex has valid normalized weights
  const vCount = extruded.positions.length / 3;
  for (let v = 0; v < vCount; v++) {
    const sum =
      preserved.skinWeights[v * 4] +
      preserved.skinWeights[v * 4 + 1] +
      preserved.skinWeights[v * 4 + 2] +
      preserved.skinWeights[v * 4 + 3];
    assert.ok(Math.abs(sum - 1) < 0.01, `transferred vert ${v} weight sum ${sum}`);
  }
});

test('applyWeightPaintBrush supports add, subtract, smooth, mix, auto-normalize, and Mirror X', () => {
  const geom = buildMannequinGeometry();
  const bones = buildHumanoidBones();
  const baseSkin = computeBoneHeatSkinWeights(geom, bones, [0, 0, 0], [1, 1, 1], 4.2, 4);
  const leftArmIdx = bones.findIndex((b) => b.name === 'LeftUpperArm');
  const rightArmIdx = findMirroredBoneIndex(bones, leftArmIdx);
  assert.ok(leftArmIdx >= 0 && rightArmIdx >= 0 && leftArmIdx !== rightArmIdx);

  // Pick a vertex on the left upper arm (+X)
  let targetV = -1;
  for (let v = 0; v < geom.positions.length / 3; v++) {
    const x = geom.positions[v * 3];
    const y = geom.positions[v * 3 + 1];
    if (x > 0.28 && y > 1.2 && y < 1.45) {
      targetV = v;
      break;
    }
  }
  assert.ok(targetV >= 0, 'should locate a left arm vertex');
  const hit: [number, number, number] = [
    geom.positions[targetV * 3],
    geom.positions[targetV * 3 + 1],
    geom.positions[targetV * 3 + 2],
  ];

  // Subtract then Add with Mirror X
  const subbed = applyWeightPaintBrush(geom, baseSkin, bones, leftArmIdx, 'subtract', hit, 0.25, 0.9, 0, {
    autoNormalize: true,
    mirrorX: true,
  });
  assert.ok(getVertexBoneWeight(subbed, targetV, leftArmIdx) < getVertexBoneWeight(baseSkin, targetV, leftArmIdx));

  const added = applyWeightPaintBrush(geom, subbed, bones, leftArmIdx, 'add', hit, 0.25, 0.9, 1, {
    autoNormalize: true,
    mirrorX: true,
  });
  assert.ok(getVertexBoneWeight(added, targetV, leftArmIdx) > getVertexBoneWeight(subbed, targetV, leftArmIdx));

  // Verify Mirror X also affected a right-arm (-X) vertex on RightUpperArm
  let rightChanged = false;
  for (let v = 0; v < geom.positions.length / 3; v++) {
    if (geom.positions[v * 3] < -0.25 && geom.positions[v * 3 + 1] > 1.15) {
      if (Math.abs(getVertexBoneWeight(added, v, rightArmIdx) - getVertexBoneWeight(subbed, v, rightArmIdx)) > 0.05) {
        rightChanged = true;
        break;
      }
    }
  }
  assert.ok(rightChanged, 'Mirror X weight paint must update opposite RightUpperArm');

  // Smooth & Mix modes remain normalized
  const mixed = applyWeightPaintBrush(geom, added, bones, leftArmIdx, 'mix', hit, 0.25, 1.0, 0.5, {
    autoNormalize: true,
    mirrorX: false,
  });
  const smoothed = applyWeightPaintBrush(geom, mixed, bones, leftArmIdx, 'smooth', hit, 0.3, 0.6, 1.0, {
    autoNormalize: true,
    mirrorX: false,
  });
  const sum =
    smoothed.skinWeights[targetV * 4] +
    smoothed.skinWeights[targetV * 4 + 1] +
    smoothed.skinWeights[targetV * 4 + 2] +
    smoothed.skinWeights[targetV * 4 + 3];
  assert.ok(Math.abs(sum - 1) < 0.01);
});

test('analytical 2-bone IK reaches reachable targets accurately and handles quadruped chains', () => {
  const bones = buildHumanoidBones();
  const chains = buildDefaultIKChains(bones);
  assert.equal(chains.length, 4);

  const rHand = chains.find((c) => c.name === 'Right Hand')!;
  assert.ok(rHand);
  const target: [number, number, number] = [-0.42, 1.38, 0.28];
  const sol = solveTwoBoneIK(bones, rHand, target, null);
  assert.ok(sol);

  // Apply solved pose rotations and check posed lower bone tail world position matches target
  const posedBones = bones.map((b) => {
    if (b.id === sol.upperBoneId) return { ...b, poseRotation: sol.upperPoseRotation };
    if (b.id === sol.lowerBoneId) return { ...b, poseRotation: sol.lowerPoseRotation };
    return b;
  });
  const posed = computePosedBoneWorldTransforms(posedBones, null);
  const lowerWorld = posed.get(sol.lowerBoneId)!;
  const err = Math.hypot(
    lowerWorld.worldTail.x - target[0],
    lowerWorld.worldTail.y - target[1],
    lowerWorld.worldTail.z - target[2]
  );
  assert.ok(err < 0.04, `IK effector reach error too large: ${err.toFixed(4)}`);

  // Quadruped also builds 4 leg IK chains cleanly
  const quadChains = buildDefaultIKChains(buildQuadrupedBones());
  assert.equal(quadChains.length, 4);
});

test('moveBoneJointInWorld edits head/tail with connected children & mirrorX, and reparentBone prevents cycles', () => {
  const bones = buildHumanoidBones();
  const lUpper = bones.find((b) => b.name === 'LeftUpperArm')!;
  const newTail: [number, number, number] = [0.62, 1.12, 0.08];

  const edited = moveBoneJointInWorld(bones, lUpper.id, 'tail', newTail, {
    keepChildrenConnected: true,
    mirrorX: true,
  });
  const segs = computeBoneRestSegments(edited);
  const lUpperSeg = segs.find((s) => s.boneId === lUpper.id)!;
  const lLowerSeg = segs.find((s) => s.boneId === 'b_l_lower_arm')!;
  const rUpperSeg = segs.find((s) => s.boneId === 'b_r_upper_arm')!;

  assert.ok(Math.hypot(lUpperSeg.tail[0] - 0.62, lUpperSeg.tail[1] - 1.12, lUpperSeg.tail[2] - 0.08) < 0.01);
  // Connected child head moved with parent tail
  assert.ok(Math.hypot(lLowerSeg.head[0] - lUpperSeg.tail[0], lLowerSeg.head[1] - lUpperSeg.tail[1], lLowerSeg.head[2] - lUpperSeg.tail[2]) < 0.01);
  // Mirrored RightUpperArm tail mirrored to -0.62
  assert.ok(Math.abs(rUpperSeg.tail[0] - -0.62) < 0.01);

  // Cycle prevention: reparenting Hips under Head must be a no-op
  const cycleAttempt = reparentBone(bones, 'b_hips', 'b_head');
  assert.equal(cycleAttempt.find((b) => b.id === 'b_hips')?.parentId, 'b_root');

  // Valid reparenting preserves world head position
  const beforeHead = computeBoneRestSegments(bones).find((s) => s.boneId === 'b_head')!.head;
  const reparented = reparentBone(bones, 'b_head', 'b_spine');
  assert.equal(reparented.find((b) => b.id === 'b_head')?.parentId, 'b_spine');
  const afterHead = computeBoneRestSegments(reparented).find((s) => s.boneId === 'b_head')!.head;
  assert.ok(Math.hypot(afterHead[0] - beforeHead[0], afterHead[1] - beforeHead[1], afterHead[2] - beforeHead[2]) < 0.01);
});

test('transformSelectedVertices applies rotate, scale, proportional falloff, and mirrorX', () => {
  assert.equal(evaluateProportionalFalloff(0, 'smooth'), 1);
  assert.equal(evaluateProportionalFalloff(1, 'smooth'), 0);
  assert.ok(evaluateProportionalFalloff(0.5, 'sharp') < evaluateProportionalFalloff(0.5, 'linear'));
  assert.ok(evaluateProportionalFalloff(0.5, 'sphere') > evaluateProportionalFalloff(0.5, 'linear'));

  const sphere = buildQuadSphere(0.5, 3);
  let targetV = -1;
  for (let v = 0; v < sphere.positions.length / 3; v++) {
    if (sphere.positions[v * 3] > 0.45) {
      targetV = v;
      break;
    }
  }
  assert.ok(targetV >= 0);
  const pivot = computeSelectionCentroid(sphere, [targetV])!;
  const moved = transformSelectedVertices(
    sphere,
    [targetV],
    { translate: [0.2, 0.1, 0] },
    {
      pivot,
      mirrorX: true,
      proportionalEnabled: true,
      proportionalRadius: 0.45,
      proportionalFalloff: 'smooth',
    }
  );
  assert.ok(Math.abs(moved.positions[targetV * 3] - (sphere.positions[targetV * 3] + 0.2)) < 0.01);

  // Count how many vertices moved (proportional neighbors + mirrored side should exceed 2)
  let changed = 0;
  for (let v = 0; v < sphere.positions.length / 3; v++) {
    const d =
      Math.abs(moved.positions[v * 3] - sphere.positions[v * 3]) +
      Math.abs(moved.positions[v * 3 + 1] - sphere.positions[v * 3 + 1]) +
      Math.abs(moved.positions[v * 3 + 2] - sphere.positions[v * 3 + 2]);
    if (d > 0.005) changed++;
  }
  assert.ok(changed >= 6, `proportional + mirrorX should move neighbor vertices, got ${changed}`);
});

test('selection tools support selectLinked, grow/shrink, selectAll, and invertSelection', () => {
  const box = buildQuadBox(1, 1, 1, 2, 2, 2);
  const allF = selectAllElements(box, 'face');
  assert.equal(allF.faces.length, 24);

  const grown = growOrShrinkSelection(box, 'face', [], [], [0], 'grow');
  assert.ok(grown.faces.length > 1, 'grow should expand face selection');

  const shrunk = growOrShrinkSelection(box, 'face', [], [], grown.faces, 'shrink');
  assert.ok(shrunk.faces.length < grown.faces.length, 'shrink should reduce face selection');

  const inverted = invertSelection(box, 'face', [], [], [0, 1, 2]);
  assert.equal(inverted.faces.length, 21);
  assert.ok(!inverted.faces.includes(0));

  const linked = selectLinkedElements(box, 'face', [], [], [0]);
  assert.equal(linked.faces.length, 24);
});

test('modeling cleanup tools support fill, bridge, mergeByDistance, dissolve, delete, and recalcNormals', () => {
  const box = buildQuadBox(1, 1, 1, 1, 1, 1);

  // Delete top face, then Fill the open quad boundary loop back
  const deleted = deleteSelectedElements(box, 'face', [], [], [2]);
  assert.equal(deleted.deletedCount, 1);
  assert.equal(ensureFaces(deleted.geometry).length, 5);

  const delAdj = buildAdjacency(ensureFaces(deleted.geometry));
  const boundaryEdges = Array.from(delAdj.edgeToFaces.entries())
    .filter(([, fs]) => fs.length === 1)
    .map(([ek]) => ek);
  assert.equal(boundaryEdges.length, 4);

  const filled = fillSelection(deleted.geometry, [], boundaryEdges);
  assert.equal(filled.addedFaces, 1);
  assert.equal(ensureFaces(filled.geometry).length, 6);

  // Bridge two open quad rings (delete opposite faces of a box, bridge the remaining 2 loops)
  const tube = deleteSelectedElements(box, 'face', [], [], [0, 1]).geometry;
  const tubeAdj = buildAdjacency(ensureFaces(tube));
  const tubeOpenEdges = Array.from(tubeAdj.edgeToFaces.entries())
    .filter(([, fs]) => fs.length === 1)
    .map(([ek]) => ek);
  assert.equal(tubeOpenEdges.length, 8);
  const bridged = bridgeEdgeLoops(tube, tubeOpenEdges, []);
  assert.equal(bridged.addedQuads, 4);

  // Merge by distance welds duplicate vertices
  const dup = {
    positions: [...box.positions, box.positions[0] + 0.002, box.positions[1], box.positions[2]],
    indices: [...box.indices],
    faces: ensureFaces(box).map((f) => [...f]),
    flatShading: true,
  };
  const welded = mergeByDistance(dup, 0.01);
  assert.equal(welded.mergedCount, 1);

  // Dissolve edge on subdivided box reduces face count cleanly
  const sub = subdivideGeometry(box);
  const subAdj = buildAdjacency(ensureFaces(sub));
  const anyEdge = Array.from(subAdj.edgeToFaces.entries()).find(([, fs]) => fs.length === 2)![0];
  const dissolved = dissolveSelectedElements(sub, 'edge', [], [anyEdge], []);
  assert.equal(dissolved.dissolvedCount, 1);
  assert.equal(ensureFaces(dissolved.geometry).length, ensureFaces(sub).length - 1);

  // Recalculate normals outside flips inverted faces back outward
  const invertedFaces = ensureFaces(box).map((f, i) => (i === 0 ? [...f].reverse() : [...f]));
  const invertedBox = { ...box, faces: invertedFaces };
  const fixed = recalculateNormalsOutside(invertedBox);
  assert.ok(fixed.flippedCount >= 1);
});

test('non-destructive modifier stack evaluates Mirror (bisect + weld) and Subsurf cleanly', () => {
  // Build a box shifted slightly to +X so half sits on +X and crosses X=0
  const box = buildQuadBox(1, 1, 1, 1, 1, 1);
  const mirrorMod = createDefaultModifier('mirror', 'm1');
  const subsurfMod = createDefaultModifier('subsurf', 'm2');

  const evaluated = evaluateMeshModifiers(box, [mirrorMod, subsurfMod]);
  const stats = computeMeshStats(evaluated);
  assert.ok(stats.quads > 20, `mirror + subsurf should produce rich pure-quad mesh, got ${stats.quads}`);
  assert.equal(stats.triangles, 0, 'modifier output should remain 100% pure quads');

  // Verify symmetry across X=0
  const bounds = computeBoundingBox(evaluated);
  assert.ok(Math.abs(bounds.min[0] + bounds.max[0]) < 0.02, 'mirrored bounds must be symmetric around X=0');
});
