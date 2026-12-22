import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BoneData,
  BoneHandleEnd,
  CameraPreset,
  EditElementMode,
  IKChainData,
  MeshObjectData,
  MeshSubMode,
  ProportionalFalloff,
  RigSubMode,
  SculptBrush,
  ShadingMode,
  SliceAxis,
  TransformTool,
  Vec3Tuple,
  WeightBrushMode,
  WireframeSettings,
  WorkspaceMode,
} from '../studio/types';
import {
  computePosedBoneWorldTransforms,
  getVertexBoneWeight,
  preserveSkinWeights,
  weightToHeatmapRGB,
} from '../studio/rigOps';
import {
  buildAdjacency,
  computeFaceCenter,
  edgeKeyOf,
  ensureFaces,
  findEdgeLoop,
  findEdgeRing,
  parseEdgeKey,
} from '../studio/topology';
import { evaluateMeshModifiers, hasActiveModifiers } from '../studio/modifiers';
import type { SelectionTransformDelta } from '../studio/modelingOps';
import {
  applyQuadWireframeShader,
  buildWireframeRenderGeometry,
  updateQuadWireframeUniforms,
} from '../studio/wireShader';

export interface Viewport3DHandle {
  setCameraPreset: (preset: CameraPreset) => void;
  frameScene: () => void;
}

export interface SlicePreviewConfig {
  active: boolean;
  axis: SliceAxis;
  offset: number;
}

export interface Viewport3DProps {
  meshes: MeshObjectData[];
  bones: BoneData[];
  ikChains: IKChainData[];
  workspaceMode: WorkspaceMode;
  meshSubMode: MeshSubMode;
  editElementMode: EditElementMode;
  rigSubMode: RigSubMode;
  transformTool: TransformTool;
  shadingMode: ShadingMode;
  wireSettings: WireframeSettings;
  showBones: boolean;
  showBonesXRay: boolean;
  showWeightPaint: boolean;
  showGrid: boolean;
  symmetryX: boolean;
  loopCutActive: boolean;
  boxSelectActive: boolean;
  proportionalEnabled: boolean;
  proportionalRadius: number;
  proportionalFalloff: ProportionalFalloff;
  slicePreview: SlicePreviewConfig;
  sculptBrush: SculptBrush;
  sculptRadius: number;
  weightBrushMode: WeightBrushMode;
  weightBrushRadius: number;
  ikEnabled: boolean;
  selectedIKChainId: string | null;
  selectedBoneHandle: BoneHandleEnd | null;
  selectedMeshId: string | null;
  selectedBoneId: string | null;
  selectedVertices: number[];
  selectedEdges: string[];
  selectedFaces: number[];
  activePoseMap: Map<string, { rotation: Vec3Tuple; position: Vec3Tuple }> | null;
  isPlaying: boolean;
  onSelectMesh: (id: string | null) => void;
  onSelectBone: (id: string | null) => void;
  onSelectBoneHandle: (boneId: string, handle: BoneHandleEnd | null) => void;
  onSelectIKChain: (chainId: string | null) => void;
  onSelectVertices: (indices: number[]) => void;
  onSelectEdges: (edgeKeys: string[]) => void;
  onSelectFaces: (faceIndices: number[]) => void;
  onMeshTransform: (id: string, pos: Vec3Tuple, rot: Vec3Tuple, scale: Vec3Tuple, commit: boolean) => void;
  onBoneTransform: (id: string, rot: Vec3Tuple, pos: Vec3Tuple, mode: RigSubMode, commit: boolean) => void;
  onMoveBoneJoint: (boneId: string, handle: BoneHandleEnd, worldPos: Vec3Tuple, commit: boolean) => void;
  onSolveIKTarget: (chainId: string, worldTarget: Vec3Tuple, commit: boolean) => void;
  onSelectionTransform: (
    meshId: string,
    vertexIndices: number[],
    delta: SelectionTransformDelta,
    pivotLocal: Vec3Tuple,
    phase: 'start' | 'update' | 'commit'
  ) => void;
  onLoopCutClick: (edgeKey: string) => void;
  onSculptStroke: (
    meshId: string,
    hitLocal: Vec3Tuple,
    normalLocal: Vec3Tuple,
    grabDeltaLocal: Vec3Tuple,
    commit: boolean
  ) => void;
  onWeightPaintStroke: (meshId: string, hitLocal: Vec3Tuple, commit: boolean) => void;
}

function createMatCapTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const grad = ctx.createRadialGradient(cx * 0.72, cy * 0.62, 10, cx, cy, size * 0.5);
  grad.addColorStop(0, '#f3d9c6');
  grad.addColorStop(0.28, '#c98866');
  grad.addColorStop(0.65, '#7a4532');
  grad.addColorStop(0.92, '#3a221c');
  grad.addColorStop(1, '#261714');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const rim = ctx.createRadialGradient(cx * 1.25, cy * 0.45, 5, cx * 1.25, cy * 0.45, size * 0.35);
  rim.addColorStop(0, 'rgba(255, 240, 224, 0.35)');
  rim.addColorStop(1, 'rgba(255, 240, 224, 0)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(0, 0, 0, 0.48)');
  g.addColorStop(0.45, 'rgba(0, 0, 0, 0.2)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function createOctahedralBoneGeometry(): THREE.BufferGeometry {
  const mid = 0.22;
  const r = 0.085;
  const positions = new Float32Array([
    0, 0, 0,   r, mid, 0,   0, mid, r,
    0, 0, 0,   0, mid, r,  -r, mid, 0,
    0, 0, 0,  -r, mid, 0,   0, mid, -r,
    0, 0, 0,   0, mid, -r,  r, mid, 0,
    0, 1, 0,   0, mid, r,   r, mid, 0,
    0, 1, 0,  -r, mid, 0,   0, mid, r,
    0, 1, 0,   0, mid, -r, -r, mid, 0,
    0, 1, 0,   r, mid, 0,   0, mid, -r,
  ]);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.computeVertexNormals();
  return geom;
}

function createBrushRingGeometry(segments = 40): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a), Math.sin(a), 0));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

const _up = new THREE.Vector3(0, 1, 0);
const _zAxis = new THREE.Vector3(0, 0, 1);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _vPos = new THREE.Vector3();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _invMat = new THREE.Matrix4();
const _normalMat = new THREE.Matrix3();
const _plane = new THREE.Plane();
const _planeHit = new THREE.Vector3();

function collectVerticesForEditSelection(
  data: MeshObjectData,
  mode: EditElementMode,
  verts: number[],
  edges: string[],
  faces: number[]
): number[] {
  const set = new Set<number>();
  if (mode === 'vertex') {
    for (const v of verts) set.add(v);
  } else if (mode === 'edge') {
    for (const ek of edges) {
      const [u, v] = parseEdgeKey(ek);
      set.add(u);
      set.add(v);
    }
  } else {
    const polyFaces = ensureFaces(data.geometry);
    for (const fi of faces) {
      const f = polyFaces[fi];
      if (!f) continue;
      for (const v of f) set.add(v);
    }
  }
  return Array.from(set);
}

function findNearestEdgeOnFace(
  positions: number[],
  face: number[],
  localHit: THREE.Vector3
): string | null {
  if (face.length < 2) return null;
  let bestKey: string | null = null;
  let bestDistSq = Infinity;
  const line = new THREE.Line3();
  const closest = new THREE.Vector3();

  for (let i = 0; i < face.length; i++) {
    const u = face[i];
    const v = face[(i + 1) % face.length];
    _vA.set(positions[u * 3], positions[u * 3 + 1], positions[u * 3 + 2]);
    _vB.set(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    line.set(_vA, _vB);
    line.closestPointToPoint(localHit, true, closest);
    const dSq = closest.distanceToSquared(localHit);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestKey = edgeKeyOf(u, v);
    }
  }
  return bestKey;
}

function fastSkinChecksum(weights?: number[]): number {
  if (!weights || weights.length === 0) return 0;
  let sum = 0;
  const step = Math.max(1, Math.floor(weights.length / 64));
  for (let i = 0; i < weights.length; i += step) {
    sum += weights[i] * ((i % 13) + 1);
  }
  return Math.round(sum * 1000);
}

function weightBrushColorHex(mode: WeightBrushMode): number {
  switch (mode) {
    case 'add':
      return 0xe87d2f;
    case 'subtract':
      return 0xef4444;
    case 'smooth':
      return 0x38bdf8;
    case 'mix':
      return 0x22c55e;
  }
}

const WIRE_MODE_SETTINGS: WireframeSettings = {
  enabled: true,
  opacity: 0.92,
  lineWidth: 1.05,
  colorMode: 'light',
};

interface MarqueeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  props,
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<Viewport3DProps>(props);
  propsRef.current = props;

  const [webglError, setWebglError] = useState<string | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);

  const apiRef = useRef<{
    syncScene: () => void;
    syncPoseOnly: () => void;
    syncWireUniformsOnly: () => void;
    setCameraPreset: (preset: CameraPreset) => void;
    frameScene: () => void;
    requestRender: () => void;
  } | null>(null);

  useImperativeHandle(ref, () => ({
    setCameraPreset: (preset: CameraPreset) => apiRef.current?.setCameraPreset(preset),
    frameScene: () => apiRef.current?.frameScene(),
  }));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.setAttribute('data-testid', 'viewport-canvas');
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('Graphics context paused. Reload to resume the 3D viewport.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      apiRef.current?.requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    const bgHex = 0x26282c;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 14, 34);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      40,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.05,
      100
    );
    camera.position.set(2.05, 1.52, 3.05);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.94, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.7;
    controls.maxDistance = 18;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setSize(0.72);
    transformControls.setSpace('local');
    const transformHelper = transformControls.getHelper();
    scene.add(transformHelper);

    // 3-point warm/cool studio lighting
    scene.add(new THREE.HemisphereLight(0xdce6f5, 0x3b3532, 0.88));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
    keyLight.position.set(3.8, 5.5, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      const d = 3.2;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9fc5f8, 1.05);
    rimLight.position.set(-4.0, 3.2, -3.8);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xd8e0ec, 0.5);
    fillLight.position.set(-3.2, 1.6, 3.0);
    scene.add(fillLight);

    // Ground grid & axis lines
    const gridGroup = new THREE.Group();
    const grid = new THREE.GridHelper(24, 24, 0x454952, 0x34373e);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.7;
    });
    gridGroup.add(grid);

    const xAxis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-12, 0.003, 0),
        new THREE.Vector3(12, 0.003, 0),
      ]),
      new THREE.LineBasicMaterial({ color: 0xbf4d55 })
    );
    const zAxis = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.003, -12),
        new THREE.Vector3(0, 0.003, 12),
      ]),
      new THREE.LineBasicMaterial({ color: 0x4a7ec4 })
    );
    gridGroup.add(xAxis, zAxis);
    scene.add(gridGroup);

    const contactShadowTex = createContactShadowTexture();
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.006;
    scene.add(contactShadow);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.ShadowMaterial({ opacity: 0.22 })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.002;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const matCapTex = createMatCapTexture();
    const dotCanvas = document.createElement('canvas');
    dotCanvas.width = 32;
    dotCanvas.height = 32;
    const dCtx = dotCanvas.getContext('2d')!;
    dCtx.beginPath();
    dCtx.arc(16, 16, 11, 0, Math.PI * 2);
    dCtx.fillStyle = '#ffffff';
    dCtx.fill();
    dCtx.lineWidth = 3;
    dCtx.strokeStyle = 'rgba(0,0,0,0.65)';
    dCtx.stroke();
    const vertexDotTex = new THREE.CanvasTexture(dotCanvas);
    const boneOctaGeom = createOctahedralBoneGeometry();
    const jointSphereGeom = new THREE.SphereGeometry(0.028, 10, 8);
    const ikDiamondGeom = new THREE.OctahedronGeometry(0.052, 0);
    const ikPoleGeom = new THREE.SphereGeometry(0.022, 8, 8);

    // Interactive Sculpt / Weight Paint brush ring cursors (primary + symmetry mirror)
    const brushRingGeom = createBrushRingGeometry(40);
    const brushRingMat = new THREE.LineBasicMaterial({
      color: 0xe87d2f,
      depthTest: false,
      transparent: true,
      opacity: 0.92,
    });
    const brushRing = new THREE.LineLoop(brushRingGeom, brushRingMat);
    brushRing.visible = false;
    brushRing.renderOrder = 40;
    scene.add(brushRing);

    const brushMirrorRingMat = new THREE.LineBasicMaterial({
      color: 0x4fa3e0,
      depthTest: false,
      transparent: true,
      opacity: 0.65,
    });
    const brushMirrorRing = new THREE.LineLoop(brushRingGeom, brushMirrorRingMat);
    brushMirrorRing.visible = false;
    brushMirrorRing.renderOrder = 39;
    scene.add(brushMirrorRing);

    // Proportional Editing Falloff Sphere Visual
    const propSphereGeom = new THREE.SphereGeometry(1, 20, 14);
    const propSphereEdges = new THREE.EdgesGeometry(propSphereGeom, 12);
    const propSphereMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      depthTest: false,
    });
    const propFalloffSphere = new THREE.LineSegments(propSphereEdges, propSphereMat);
    propFalloffSphere.visible = false;
    propFalloffSphere.renderOrder = 32;
    scene.add(propFalloffSphere);

    // Hover edge / Loop Cut preview line overlay
    const hoverLineGeom = new THREE.BufferGeometry();
    const hoverLineMat = new THREE.LineBasicMaterial({
      color: 0x45d6ff,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    });
    const hoverLines = new THREE.LineSegments(hoverLineGeom, hoverLineMat);
    hoverLines.visible = false;
    hoverLines.renderOrder = 35;
    scene.add(hoverLines);

    // Knife slice cutting plane preview
    const slicePlaneGeom = new THREE.PlaneGeometry(2.6, 2.6);
    const slicePlaneMat = new THREE.MeshBasicMaterial({
      color: 0xe87d2f,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const slicePlaneMesh = new THREE.Mesh(slicePlaneGeom, slicePlaneMat);
    slicePlaneMesh.visible = false;
    slicePlaneMesh.renderOrder = 25;
    const sliceBorder = new THREE.LineSegments(
      new THREE.EdgesGeometry(slicePlaneGeom),
      new THREE.LineBasicMaterial({ color: 0xe87d2f, transparent: true, opacity: 0.72 })
    );
    slicePlaneMesh.add(sliceBorder);
    scene.add(slicePlaneMesh);

    // Scene containers
    const armatureRoot = new THREE.Group();
    scene.add(armatureRoot);
    const meshRoot = new THREE.Group();
    scene.add(meshRoot);
    const boneVisualRoot = new THREE.Group();
    scene.add(boneVisualRoot);
    const ikOverlayRoot = new THREE.Group();
    scene.add(ikOverlayRoot);
    const editOverlayRoot = new THREE.Group();
    scene.add(editOverlayRoot);

    // Dedicated Gizmo Proxy Objects
    const selectionProxy = new THREE.Object3D();
    scene.add(selectionProxy);
    const boneHandleProxy = new THREE.Object3D();
    scene.add(boneHandleProxy);
    const ikTargetProxy = new THREE.Object3D();
    scene.add(ikTargetProxy);

    let boneObjects = new Map<string, THREE.Bone>();
    let boneOrder: THREE.Bone[] = [];
    let skeleton: THREE.Skeleton | null = null;
    let meshObjects = new Map<string, THREE.Mesh | THREE.SkinnedMesh>();
    let meshTriToFace = new Map<string, number[]>();
    let meshHasVertexColors = new Map<string, boolean>();
    let boneVisuals = new Map<
      string,
      {
        group: THREE.Group;
        octa: THREE.Mesh;
        headJoint: THREE.Mesh;
        tailJoint: THREE.Mesh;
        mat: THREE.MeshStandardMaterial;
        headMat: THREE.MeshStandardMaterial;
        tailMat: THREE.MeshStandardMaterial;
      }
    >();
    let ikVisuals = new Map<
      string,
      {
        targetMesh: THREE.Mesh;
        targetMat: THREE.MeshStandardMaterial;
        poleMesh: THREE.Mesh;
        poleLine: THREE.Line;
      }
    >();
    let vertexPoints: THREE.Points | null = null;
    let sceneDisposables: { dispose: () => void }[] = [];

    let lastGeometrySignature = '';
    let cameraAnimating = false;
    let isDraggingGizmo = false;
    let pointerDownPos = { x: 0, y: 0 };

    // Edit-mode selection gizmo drag start snapshot
    let editDragStartWorld = new THREE.Vector3();
    let editDragStartPivotLocal: Vec3Tuple = [0, 0, 0];
    let editDragVerts: number[] = [];

    // Sculpt / Weight Paint stroke state
    let isSculpting = false;
    let isWeightPainting = false;
    let activeStrokeMeshId: string | null = null;
    let sculptGrabStartLocal = new THREE.Vector3();
    let sculptGrabNormalLocal = new THREE.Vector3(0, 1, 0);
    let sculptLastWorld = new THREE.Vector3();

    // Box Select marquee state
    let isMarqueeDragging = false;
    let marqueeStart = { x: 0, y: 0 };
    let marqueeCurr = { x: 0, y: 0 };

    // Paced on-demand rendering
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let unmounted = false;

    const afterDraw = (cb: () => void) => {
      if (unmounted) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (unmounted) {
          gl.deleteSync(sync);
          return;
        }
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 6);
    };

    const requestRender = () => {
      if (unmounted) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (unmounted) return;
        renderDirty = false;

        if (cameraAnimating) {
          const factor = isSoftwareGl ? 1 : 0.16;
          camera.position.lerp(_camGoalPos, factor);
          controls.target.lerp(_camGoalTarget, factor);
          if (
            camera.position.distanceTo(_camGoalPos) < 0.02 &&
            controls.target.distanceTo(_camGoalTarget) < 0.02
          ) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            cameraAnimating = false;
          } else {
            renderDirty = true;
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    controls.addEventListener('start', () => {
      cameraAnimating = false;
    });
    controls.addEventListener('change', requestRender);

    const disposeDynamicScene = () => {
      transformControls.detach();
      while (armatureRoot.children.length > 0) armatureRoot.remove(armatureRoot.children[0]);
      while (meshRoot.children.length > 0) meshRoot.remove(meshRoot.children[0]);
      while (boneVisualRoot.children.length > 0) boneVisualRoot.remove(boneVisualRoot.children[0]);
      while (ikOverlayRoot.children.length > 0) ikOverlayRoot.remove(ikOverlayRoot.children[0]);
      while (editOverlayRoot.children.length > 0) editOverlayRoot.remove(editOverlayRoot.children[0]);
      skeleton?.dispose();
      skeleton = null;
      sceneDisposables.forEach((d) => d.dispose());
      sceneDisposables = [];
      boneObjects.clear();
      boneOrder = [];
      meshObjects.clear();
      meshTriToFace.clear();
      meshHasVertexColors.clear();
      boneVisuals.clear();
      ikVisuals.clear();
      vertexPoints = null;
    };

    const syncWireUniformsOnly = () => {
      const p = propsRef.current;
      const isWireMode = p.shadingMode === 'wireframe';
      for (const m of p.meshes) {
        const obj = meshObjects.get(m.id);
        if (!obj) continue;
        const mat = obj.material as THREE.Material;
        const activeSettings = isWireMode ? WIRE_MODE_SETTINGS : p.wireSettings;
        updateQuadWireframeUniforms(
          mat,
          activeSettings,
          isWireMode ? '#22252b' : m.material.color,
          meshHasVertexColors.get(m.id) ?? false
        );
      }
      requestRender();
    };

    const syncSlicePreview = () => {
      const p = propsRef.current;
      const show =
        p.workspaceMode === 'mesh' &&
        p.meshSubMode === 'edit' &&
        p.slicePreview.active &&
        Boolean(p.selectedMeshId);
      slicePlaneMesh.visible = show;
      if (!show || !p.selectedMeshId) return;
      const mData = p.meshes.find((m) => m.id === p.selectedMeshId);
      if (!mData) {
        slicePlaneMesh.visible = false;
        return;
      }
      slicePlaneMesh.rotation.set(0, 0, 0);
      slicePlaneMesh.position.set(mData.position[0], mData.position[1] + 0.95, mData.position[2]);
      if (p.slicePreview.axis === 'y') {
        slicePlaneMesh.rotation.x = Math.PI / 2;
        slicePlaneMesh.position.y = mData.position[1] + p.slicePreview.offset;
      } else if (p.slicePreview.axis === 'x') {
        slicePlaneMesh.rotation.y = Math.PI / 2;
        slicePlaneMesh.position.x = mData.position[0] + p.slicePreview.offset;
      } else {
        slicePlaneMesh.position.z = mData.position[2] + p.slicePreview.offset;
      }
    };

    const syncIKVisualTransforms = () => {
      const p = propsRef.current;
      const showIK =
        p.ikEnabled &&
        !p.isPlaying &&
        ((p.workspaceMode === 'rig' && p.rigSubMode === 'pose') || p.workspaceMode === 'animate') &&
        p.ikChains.length > 0;
      ikOverlayRoot.visible = showIK;
      if (!showIK) return;

      const posed = computePosedBoneWorldTransforms(p.bones, p.activePoseMap);
      for (const chain of p.ikChains) {
        const vis = ikVisuals.get(chain.id);
        if (!vis) continue;
        const lowerPose = posed.get(chain.lowerBoneId);
        const upperPose = posed.get(chain.upperBoneId);
        const visible = chain.enabled && Boolean(lowerPose) && Boolean(upperPose);
        vis.targetMesh.visible = visible;
        vis.poleMesh.visible = visible;
        vis.poleLine.visible = visible;
        if (!visible || !lowerPose || !upperPose) continue;

        vis.targetMesh.position.copy(lowerPose.worldTail);
        const isSel = p.selectedIKChainId === chain.id;
        vis.targetMat.color.setHex(isSel ? 0xffb347 : 0xe87d2f);
        vis.targetMat.emissive.setHex(isSel ? 0x803908 : 0x3b1904);
        vis.targetMesh.scale.setScalar(isSel ? 1.25 : 0.95);

        const polePos = lowerPose.worldHead
          .clone()
          .add(new THREE.Vector3(chain.poleOffset[0], chain.poleOffset[1], chain.poleOffset[2]));
        vis.poleMesh.position.copy(polePos);
        const lineAttr = vis.poleLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        lineAttr.setXYZ(0, lowerPose.worldHead.x, lowerPose.worldHead.y, lowerPose.worldHead.z);
        lineAttr.setXYZ(1, polePos.x, polePos.y, polePos.z);
        lineAttr.needsUpdate = true;
      }
    };

    const syncBoneVisualTransforms = () => {
      const p = propsRef.current;
      const isRigEdit = p.workspaceMode === 'rig' && p.rigSubMode === 'edit';
      boneVisualRoot.visible =
        (p.showBones || p.workspaceMode === 'rig') && p.workspaceMode !== 'mesh';
      const selectedBoneId = p.selectedBoneId;

      for (const boneData of p.bones) {
        const tb = boneObjects.get(boneData.id);
        const vis = boneVisuals.get(boneData.id);
        if (!tb || !vis) continue;
        tb.updateWorldMatrix(true, false);
        tb.getWorldPosition(_vPos);
        vis.group.visible = boneData.visible;
        vis.group.position.copy(_vPos);

        _targetPos
          .set(boneData.tailOffset[0], boneData.tailOffset[1], boneData.tailOffset[2])
          .applyMatrix4(tb.matrixWorld);
        _dir.subVectors(_targetPos, _vPos);
        const len = Math.max(0.06, _dir.length());
        _dir.normalize();
        _quat.setFromUnitVectors(_up, _dir);

        vis.octa.quaternion.copy(_quat);
        vis.octa.scale.set(len, len, len);

        const isSel = boneData.id === selectedBoneId;
        vis.mat.color.set(isSel ? 0xe87d2f : 0x7cb8e8);
        vis.mat.emissive.set(isSel ? 0x5c2b08 : 0x16283a);
        vis.mat.emissiveIntensity = isSel ? 0.65 : 0.25;
        vis.mat.depthTest = !p.showBonesXRay;
        vis.mat.opacity = isSel ? 0.94 : p.showBonesXRay ? 0.62 : 0.88;

        // Head joint sphere
        const isHeadSel = isRigEdit && isSel && p.selectedBoneHandle === 'head';
        vis.headMat.color.setHex(isHeadSel ? 0xffb347 : isSel ? 0xe87d2f : 0x90caf9);
        vis.headMat.depthTest = !p.showBonesXRay;
        vis.headJoint.scale.setScalar(isHeadSel ? 1.55 : isRigEdit ? 1.18 : isSel ? 1.25 : 0.85);

        // Tail joint sphere (distinct clickable handle in Rig Edit mode)
        vis.tailJoint.visible = isRigEdit;
        if (isRigEdit) {
          vis.tailJoint.position.copy(_targetPos).sub(_vPos);
          const isTailSel = isSel && p.selectedBoneHandle === 'tail';
          vis.tailMat.color.setHex(isTailSel ? 0x38bdf8 : 0xdbeafe);
          vis.tailMat.emissive.setHex(isTailSel ? 0x0c4a6e : 0x1e293b);
          vis.tailMat.depthTest = !p.showBonesXRay;
          vis.tailJoint.scale.setScalar(isTailSel ? 1.55 : 1.05);
        }
      }

      syncIKVisualTransforms();
    };

    const syncPoseOnly = () => {
      const p = propsRef.current;
      for (const boneData of p.bones) {
        const tb = boneObjects.get(boneData.id);
        if (!tb) continue;
        const animPose = p.activePoseMap?.get(boneData.id);
        const rx = animPose ? animPose.rotation[0] : boneData.poseRotation[0];
        const ry = animPose ? animPose.rotation[1] : boneData.poseRotation[1];
        const rz = animPose ? animPose.rotation[2] : boneData.poseRotation[2];
        const px = animPose ? animPose.position[0] : boneData.posePosition[0];
        const py = animPose ? animPose.position[1] : boneData.posePosition[1];
        const pz = animPose ? animPose.position[2] : boneData.posePosition[2];

        if (p.workspaceMode === 'rig' && (p.rigSubMode === 'edit' || p.rigSubMode === 'weight')) {
          tb.position.set(boneData.restPosition[0], boneData.restPosition[1], boneData.restPosition[2]);
          tb.rotation.set(boneData.restRotation[0], boneData.restRotation[1], boneData.restRotation[2]);
        } else {
          tb.position.set(
            boneData.restPosition[0] + px,
            boneData.restPosition[1] + py,
            boneData.restPosition[2] + pz
          );
          tb.rotation.set(
            boneData.restRotation[0] + rx,
            boneData.restRotation[1] + ry,
            boneData.restRotation[2] + rz
          );
        }
      }
      armatureRoot.updateMatrixWorld(true);
      syncBoneVisualTransforms();
      requestRender();
    };

    const attachGizmo = () => {
      const p = propsRef.current;
      if (isDraggingGizmo || isSculpting || isWeightPainting || isMarqueeDragging) return;

      propFalloffSphere.visible = false;

      if (
        p.isPlaying ||
        (p.workspaceMode === 'mesh' && p.meshSubMode === 'sculpt') ||
        (p.workspaceMode === 'rig' && p.rigSubMode === 'weight') ||
        (p.workspaceMode === 'mesh' && p.meshSubMode === 'edit' && (p.loopCutActive || p.boxSelectActive))
      ) {
        transformControls.detach();
        return;
      }

      // 1. IK Target Dragging in Rig Pose / Animate Mode
      if (
        p.ikEnabled &&
        p.selectedIKChainId &&
        ((p.workspaceMode === 'rig' && p.rigSubMode === 'pose') || p.workspaceMode === 'animate')
      ) {
        const chain = p.ikChains.find((c) => c.id === p.selectedIKChainId && c.enabled);
        if (chain) {
          const posed = computePosedBoneWorldTransforms(p.bones, p.activePoseMap);
          const lowerPose = posed.get(chain.lowerBoneId);
          if (lowerPose) {
            ikTargetProxy.position.copy(lowerPose.worldTail);
            ikTargetProxy.rotation.set(0, 0, 0);
            ikTargetProxy.scale.set(1, 1, 1);
            transformControls.setMode('translate');
            transformControls.setSpace('world');
            transformControls.attach(ikTargetProxy);
            return;
          }
        }
      }

      // 2. Rig Edit Direct Head / Tail Handle Dragging
      if (p.workspaceMode === 'rig' && p.rigSubMode === 'edit' && p.selectedBoneId && p.selectedBoneHandle) {
        const tb = boneObjects.get(p.selectedBoneId);
        const boneData = p.bones.find((b) => b.id === p.selectedBoneId);
        if (tb && boneData) {
          tb.updateWorldMatrix(true, false);
          if (p.selectedBoneHandle === 'head') {
            tb.getWorldPosition(boneHandleProxy.position);
          } else {
            boneHandleProxy.position
              .set(boneData.tailOffset[0], boneData.tailOffset[1], boneData.tailOffset[2])
              .applyMatrix4(tb.matrixWorld);
          }
          boneHandleProxy.rotation.set(0, 0, 0);
          boneHandleProxy.scale.set(1, 1, 1);
          transformControls.setMode('translate');
          transformControls.setSpace('world');
          transformControls.attach(boneHandleProxy);
          return;
        }
      }

      if (p.transformTool === 'select') {
        transformControls.detach();
        return;
      }

      const mode =
        p.transformTool === 'translate'
          ? 'translate'
          : p.transformTool === 'rotate'
            ? 'rotate'
            : 'scale';
      transformControls.setMode(mode);
      transformControls.setSpace('local');

      // 3. Edit Mode Full Selection Transform Gizmo (Move / Rotate / Scale + Proportional Sphere)
      if (p.workspaceMode === 'mesh' && p.meshSubMode === 'edit' && p.selectedMeshId) {
        const mData = p.meshes.find((m) => m.id === p.selectedMeshId);
        const mObj = meshObjects.get(p.selectedMeshId);
        if (mData && mObj) {
          const verts = collectVerticesForEditSelection(
            mData,
            p.editElementMode,
            p.selectedVertices,
            p.selectedEdges,
            p.selectedFaces
          );
          if (verts.length > 0) {
            let cx = 0,
              cy = 0,
              cz = 0;
            for (const vi of verts) {
              cx += mData.geometry.positions[vi * 3] ?? 0;
              cy += mData.geometry.positions[vi * 3 + 1] ?? 0;
              cz += mData.geometry.positions[vi * 3 + 2] ?? 0;
            }
            const localCentroid: Vec3Tuple = [cx / verts.length, cy / verts.length, cz / verts.length];
            _vPos.set(localCentroid[0], localCentroid[1], localCentroid[2]);
            mObj.updateMatrixWorld(true);
            _vPos.applyMatrix4(mObj.matrixWorld);
            selectionProxy.position.copy(_vPos);
            selectionProxy.rotation.set(0, 0, 0);
            selectionProxy.scale.set(1, 1, 1);
            editDragStartWorld.copy(_vPos);
            editDragStartPivotLocal = localCentroid;
            editDragVerts = verts;
            transformControls.setMode(mode);
            transformControls.setSpace('world');
            transformControls.attach(selectionProxy);

            if (p.proportionalEnabled) {
              propFalloffSphere.visible = true;
              propFalloffSphere.position.copy(_vPos);
              propFalloffSphere.scale.setScalar(Math.max(0.05, p.proportionalRadius));
            }
            return;
          }
        }
        transformControls.detach();
        return;
      }

      // 4. Standard FK Bone Gizmo (Rig Pose / Rig Edit whole bone / Animate)
      if ((p.workspaceMode === 'rig' || p.workspaceMode === 'animate') && p.selectedBoneId) {
        const tb = boneObjects.get(p.selectedBoneId);
        if (tb) {
          transformControls.attach(tb);
          return;
        }
      }

      // 5. Object Mode Mesh Transform Gizmo
      if (p.workspaceMode === 'mesh' && p.meshSubMode === 'object' && p.selectedMeshId) {
        const mObj = meshObjects.get(p.selectedMeshId);
        if (mObj) {
          transformControls.attach(mObj);
          return;
        }
      }

      transformControls.detach();
    };

    const rebuildSceneIfNeeded = () => {
      const p = propsRef.current;
      gridGroup.visible = p.showGrid;
      contactShadow.visible = p.showGrid;
      syncSlicePreview();

      const showBrushCursor =
        (p.workspaceMode === 'mesh' && p.meshSubMode === 'sculpt') ||
        (p.workspaceMode === 'rig' && p.rigSubMode === 'weight');
      if (!showBrushCursor) {
        brushRing.visible = false;
        brushMirrorRing.visible = false;
      }
      if (!(p.workspaceMode === 'mesh' && p.meshSubMode === 'edit')) {
        hoverLines.visible = false;
      }

      const selectedBoneIndex = p.selectedBoneId
        ? p.bones.findIndex((b) => b.id === p.selectedBoneId)
        : -1;
      const effectiveWeightPaint =
        p.workspaceMode === 'rig' && (p.showWeightPaint || p.rigSubMode === 'weight');

      const sig = JSON.stringify({
        meshIds: p.meshes.map((m) => [
          m.id,
          m.visible,
          m.geometry.positions.length,
          m.geometry.indices.length,
          m.geometry.faces?.length ?? 0,
          m.geometry.positions[0],
          m.geometry.positions[Math.floor(m.geometry.positions.length / 2)],
          m.geometry.positions[m.geometry.positions.length - 1],
          m.geometry.flatShading,
          m.material,
          m.modifiers ?? [],
          m.skin?.bound ?? false,
          m.skin?.falloff ?? 0,
          effectiveWeightPaint ? fastSkinChecksum(m.skin?.skinWeights) : 0,
          Boolean(m.geometry.colors),
        ]),
        boneIds: p.bones.map((b) => [b.id, b.parentId, b.restPosition, b.tailOffset, b.visible]),
        ikIds: p.ikChains.map((c) => [c.id, c.upperBoneId, c.lowerBoneId, c.enabled, c.poleOffset]),
        shadingMode: p.shadingMode,
        effectiveWeightPaint,
        selectedBoneIndex: effectiveWeightPaint ? selectedBoneIndex : -1,
        meshSubMode: p.meshSubMode,
        editElementMode: p.editElementMode,
        rigSubMode: p.rigSubMode,
        workspaceMode: p.workspaceMode,
        selectedMeshId: p.selectedMeshId,
        selVerts: p.meshSubMode === 'edit' && p.editElementMode === 'vertex' ? p.selectedVertices : [],
        selEdges: p.meshSubMode === 'edit' && p.editElementMode === 'edge' ? p.selectedEdges : [],
        selFaces: p.meshSubMode === 'edit' && p.editElementMode === 'face' ? p.selectedFaces : [],
      });

      if (sig === lastGeometrySignature) {
        for (const m of p.meshes) {
          const obj = meshObjects.get(m.id);
          if (!obj) continue;
          if (!isDraggingGizmo) {
            obj.position.set(m.position[0], m.position[1], m.position[2]);
            obj.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
            obj.scale.set(m.scale[0], m.scale[1], m.scale[2]);
          }
          obj.visible = m.visible;
        }
        syncWireUniformsOnly();
        syncPoseOnly();
        attachGizmo();
        requestRender();
        return;
      }

      lastGeometrySignature = sig;
      disposeDynamicScene();

      // 1. Bone hierarchy
      for (const b of p.bones) {
        const tb = new THREE.Bone();
        tb.name = b.name;
        tb.userData.boneId = b.id;
        tb.position.set(b.restPosition[0], b.restPosition[1], b.restPosition[2]);
        tb.rotation.set(b.restRotation[0], b.restRotation[1], b.restRotation[2]);
        boneObjects.set(b.id, tb);
        boneOrder.push(tb);
      }
      for (const b of p.bones) {
        const tb = boneObjects.get(b.id)!;
        if (b.parentId && boneObjects.has(b.parentId)) {
          boneObjects.get(b.parentId)!.add(tb);
        } else {
          armatureRoot.add(tb);
        }
      }
      armatureRoot.updateMatrixWorld(true);
      if (boneOrder.length > 0) skeleton = new THREE.Skeleton(boneOrder);

      // 2. Build Meshes using Quad-Clean Wireframe Shader Geometry & Non-Destructive Modifiers
      const isWireMode = p.shadingMode === 'wireframe';

      for (const m of p.meshes) {
        const isEditingThisMesh =
          p.workspaceMode === 'mesh' && p.meshSubMode === 'edit' && m.id === p.selectedMeshId;
        const activeMods = hasActiveModifiers(m.modifiers);
        // Edit Mode edits the base cage directly; other modes display live evaluated modifiers!
        const displayGeometry =
          activeMods && !isEditingThisMesh
            ? evaluateMeshModifiers(m.geometry, m.modifiers)
            : m.geometry;
        const displaySkin =
          activeMods && !isEditingThisMesh && m.skin?.bound
            ? preserveSkinWeights(m.geometry, m.skin, displayGeometry, true)
            : m.skin;

        const vCount = Math.floor(displayGeometry.positions.length / 3);
        const canSkin =
          Boolean(skeleton) &&
          Boolean(displaySkin?.bound) &&
          displaySkin!.skinIndices.length === vCount * 4 &&
          p.workspaceMode !== 'mesh' &&
          !(p.workspaceMode === 'rig' && p.rigSubMode === 'weight');

        const useWeightPaint =
          effectiveWeightPaint && selectedBoneIndex >= 0 && Boolean(displaySkin?.bound);

        let overrideColors: Float32Array | undefined;
        if (useWeightPaint && displaySkin) {
          overrideColors = new Float32Array(vCount * 3);
          for (let i = 0; i < vCount; i++) {
            const w = getVertexBoneWeight(displaySkin, i, selectedBoneIndex);
            const [r, g, b] = weightToHeatmapRGB(w);
            overrideColors[i * 3] = r;
            overrideColors[i * 3 + 1] = g;
            overrideColors[i * 3 + 2] = b;
          }
        }

        const built = buildWireframeRenderGeometry(displayGeometry, {
          skin: canSkin ? displaySkin : undefined,
          overrideColors,
        });
        const geom = built.geometry;
        meshTriToFace.set(m.id, built.triToFace);

        const hasColors = Boolean(geom.getAttribute('color')) && !isWireMode;
        meshHasVertexColors.set(m.id, hasColors);

        const activeWireSettings = isWireMode ? WIRE_MODE_SETTINGS : p.wireSettings;
        let mat: THREE.MeshStandardMaterial | THREE.MeshMatcapMaterial;

        if (p.shadingMode === 'matcap' && !useWeightPaint) {
          mat = applyQuadWireframeShader(
            new THREE.MeshMatcapMaterial({
              matcap: matCapTex,
              color: 0xffffff,
              flatShading: false,
            }),
            activeWireSettings,
            '#c98866',
            false,
            `matcap_${canSkin ? 'sk' : 'st'}`
          );
        } else if (isWireMode) {
          mat = applyQuadWireframeShader(
            new THREE.MeshStandardMaterial({
              color: new THREE.Color('#22252b'),
              roughness: 0.92,
              metalness: 0.02,
              side: m.primitive === 'plane' ? THREE.DoubleSide : THREE.FrontSide,
            }),
            WIRE_MODE_SETTINGS,
            '#22252b',
            false,
            `wire_${canSkin ? 'sk' : 'st'}`
          );
        } else {
          mat = applyQuadWireframeShader(
            new THREE.MeshStandardMaterial({
              color: useWeightPaint || hasColors ? 0xffffff : new THREE.Color(m.material.color),
              roughness: useWeightPaint ? 0.65 : m.material.roughness,
              metalness: useWeightPaint ? 0.05 : m.material.metalness,
              vertexColors: useWeightPaint || hasColors,
              side: m.primitive === 'plane' ? THREE.DoubleSide : THREE.FrontSide,
            }),
            activeWireSettings,
            m.material.color,
            useWeightPaint || hasColors,
            `std_${canSkin ? 'sk' : 'st'}_${hasColors ? 'vc' : 'nc'}`
          );
        }

        sceneDisposables.push(geom, mat);

        let obj: THREE.Mesh | THREE.SkinnedMesh;
        if (canSkin && skeleton) {
          const skinned = new THREE.SkinnedMesh(geom, mat);
          skinned.position.set(m.position[0], m.position[1], m.position[2]);
          skinned.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
          skinned.scale.set(m.scale[0], m.scale[1], m.scale[2]);
          meshRoot.add(skinned);
          skinned.updateMatrixWorld(true);
          skinned.bind(skeleton);
          obj = skinned;
        } else {
          const mesh = new THREE.Mesh(geom, mat);
          mesh.position.set(m.position[0], m.position[1], m.position[2]);
          mesh.rotation.set(m.rotation[0], m.rotation[1], m.rotation[2]);
          mesh.scale.set(m.scale[0], m.scale[1], m.scale[2]);
          meshRoot.add(mesh);
          obj = mesh;
        }

        obj.castShadow = !isSoftwareGl && !isWireMode;
        obj.receiveShadow = !isSoftwareGl && !isWireMode;
        obj.visible = m.visible;
        obj.userData.meshId = m.id;
        meshObjects.set(m.id, obj);

        // When editing a mesh that has active modifiers, show a subtle translucent ghost of the live modifier result!
        if (isEditingThisMesh && activeMods && m.visible) {
          const evalPreviewGeom = evaluateMeshModifiers(m.geometry, m.modifiers);
          const builtPrev = buildWireframeRenderGeometry(evalPreviewGeom);
          const prevMat = new THREE.MeshStandardMaterial({
            color: 0x61afef,
            roughness: 0.55,
            metalness: 0.1,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          const prevMesh = new THREE.Mesh(builtPrev.geometry, prevMat);
          prevMesh.position.copy(obj.position);
          prevMesh.rotation.copy(obj.rotation);
          prevMesh.scale.copy(obj.scale);
          prevMesh.renderOrder = 15;
          editOverlayRoot.add(prevMesh);
          sceneDisposables.push(builtPrev.geometry, prevMat);
        }

        // Edit Mode selection overlays (Vertex / Edge / Face)
        if (isEditingThisMesh) {
          const polyFaces = ensureFaces(m.geometry);

          if (p.editElementMode === 'vertex') {
            const selSet = new Set(p.selectedVertices);
            const ptsGeom = new THREE.BufferGeometry();
            ptsGeom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.geometry.positions), 3));
            const colors = new Float32Array(vCount * 3);
            for (let i = 0; i < vCount; i++) {
              const isSel = selSet.has(i);
              colors[i * 3] = isSel ? 1.0 : 0.9;
              colors[i * 3 + 1] = isSel ? 0.52 : 0.92;
              colors[i * 3 + 2] = isSel ? 0.14 : 0.96;
            }
            ptsGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            const ptsMat = new THREE.PointsMaterial({
              size: 5.5,
              sizeAttenuation: false,
              vertexColors: true,
              map: vertexDotTex,
              alphaTest: 0.35,
              transparent: true,
              depthTest: true,
            });
            const pts = new THREE.Points(ptsGeom, ptsMat);
            pts.position.copy(obj.position);
            pts.rotation.copy(obj.rotation);
            pts.scale.copy(obj.scale);
            pts.renderOrder = 22;
            editOverlayRoot.add(pts);
            vertexPoints = pts;
            sceneDisposables.push(ptsGeom, ptsMat);
          }

          if (p.editElementMode === 'edge' && p.selectedEdges.length > 0) {
            const posArr: number[] = [];
            for (const ek of p.selectedEdges) {
              const [u, v] = parseEdgeKey(ek);
              if (u * 3 + 2 >= m.geometry.positions.length || v * 3 + 2 >= m.geometry.positions.length) continue;
              posArr.push(
                m.geometry.positions[u * 3],
                m.geometry.positions[u * 3 + 1],
                m.geometry.positions[u * 3 + 2],
                m.geometry.positions[v * 3],
                m.geometry.positions[v * 3 + 1],
                m.geometry.positions[v * 3 + 2]
              );
            }
            const eGeom = new THREE.BufferGeometry();
            eGeom.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
            const eMat = new THREE.LineBasicMaterial({
              color: 0xff8c2b,
              depthTest: false,
              transparent: true,
              opacity: 0.96,
            });
            const eLines = new THREE.LineSegments(eGeom, eMat);
            eLines.position.copy(obj.position);
            eLines.rotation.copy(obj.rotation);
            eLines.scale.copy(obj.scale);
            eLines.renderOrder = 30;
            editOverlayRoot.add(eLines);
            sceneDisposables.push(eGeom, eMat);
          }

          if (p.editElementMode === 'face' && p.selectedFaces.length > 0) {
            const fillPos: number[] = [];
            const borderPos: number[] = [];
            for (const fi of p.selectedFaces) {
              const f = polyFaces[fi];
              if (!f || f.length < 3) continue;
              for (let i = 1; i < f.length - 1; i++) {
                for (const vi of [f[0], f[i], f[i + 1]]) {
                  fillPos.push(
                    m.geometry.positions[vi * 3],
                    m.geometry.positions[vi * 3 + 1],
                    m.geometry.positions[vi * 3 + 2]
                  );
                }
              }
              for (let i = 0; i < f.length; i++) {
                const u = f[i];
                const v = f[(i + 1) % f.length];
                borderPos.push(
                  m.geometry.positions[u * 3],
                  m.geometry.positions[u * 3 + 1],
                  m.geometry.positions[u * 3 + 2],
                  m.geometry.positions[v * 3],
                  m.geometry.positions[v * 3 + 1],
                  m.geometry.positions[v * 3 + 2]
                );
              }
            }
            const fGeom = new THREE.BufferGeometry();
            fGeom.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3));
            const fMat = new THREE.MeshBasicMaterial({
              color: 0xe87d2f,
              transparent: true,
              opacity: 0.42,
              side: THREE.DoubleSide,
              depthWrite: false,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -2,
            });
            const fMesh = new THREE.Mesh(fGeom, fMat);
            fMesh.position.copy(obj.position);
            fMesh.rotation.copy(obj.rotation);
            fMesh.scale.copy(obj.scale);
            fMesh.renderOrder = 21;
            editOverlayRoot.add(fMesh);

            const bGeom = new THREE.BufferGeometry();
            bGeom.setAttribute('position', new THREE.Float32BufferAttribute(borderPos, 3));
            const bMat = new THREE.LineBasicMaterial({ color: 0xffa64d, depthTest: false });
            const bLines = new THREE.LineSegments(bGeom, bMat);
            bLines.position.copy(obj.position);
            bLines.rotation.copy(obj.rotation);
            bLines.scale.copy(obj.scale);
            bLines.renderOrder = 28;
            editOverlayRoot.add(bLines);
            sceneDisposables.push(fGeom, fMat, bGeom, bMat);
          }
        }
      }

      // 3. Octahedral Bone Visuals + Separate Head & Tail Joint Handles
      for (const b of p.bones) {
        const group = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({
          color: 0x7cb8e8,
          roughness: 0.35,
          metalness: 0.25,
          transparent: true,
          opacity: 0.72,
          depthTest: !p.showBonesXRay,
        });
        const headMat = new THREE.MeshStandardMaterial({
          color: 0x90caf9,
          roughness: 0.3,
          metalness: 0.2,
          transparent: true,
          opacity: 0.92,
          depthTest: !p.showBonesXRay,
        });
        const tailMat = new THREE.MeshStandardMaterial({
          color: 0xdbeafe,
          roughness: 0.28,
          metalness: 0.2,
          transparent: true,
          opacity: 0.92,
          depthTest: !p.showBonesXRay,
        });
        const octa = new THREE.Mesh(boneOctaGeom, mat);
        octa.renderOrder = 10;
        octa.userData = { boneId: b.id };

        const headJoint = new THREE.Mesh(jointSphereGeom, headMat);
        headJoint.renderOrder = 12;
        headJoint.userData = { boneId: b.id, boneHandle: 'head' as BoneHandleEnd };

        const tailJoint = new THREE.Mesh(jointSphereGeom, tailMat);
        tailJoint.renderOrder = 13;
        tailJoint.userData = { boneId: b.id, boneHandle: 'tail' as BoneHandleEnd };

        group.add(octa, headJoint, tailJoint);
        boneVisualRoot.add(group);
        boneVisuals.set(b.id, { group, octa, headJoint, tailJoint, mat, headMat, tailMat });
        sceneDisposables.push(mat, headMat, tailMat);
      }

      // 4. IK Target Diamond Handles & Pole Hints
      for (const chain of p.ikChains) {
        const targetMat = new THREE.MeshStandardMaterial({
          color: 0xe87d2f,
          emissive: 0x3b1904,
          roughness: 0.25,
          metalness: 0.35,
          depthTest: false,
          transparent: true,
          opacity: 0.94,
        });
        const targetMesh = new THREE.Mesh(ikDiamondGeom, targetMat);
        targetMesh.renderOrder = 36;
        targetMesh.userData = { ikChainId: chain.id };

        const poleMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          depthTest: false,
          transparent: true,
          opacity: 0.78,
        });
        const poleMesh = new THREE.Mesh(ikPoleGeom, poleMat);
        poleMesh.renderOrder = 34;

        const lineGeom = new THREE.BufferGeometry();
        lineGeom.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
        const lineMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.42,
          depthTest: false,
        });
        const poleLine = new THREE.Line(lineGeom, lineMat);
        poleLine.renderOrder = 33;

        ikOverlayRoot.add(targetMesh, poleMesh, poleLine);
        ikVisuals.set(chain.id, { targetMesh, targetMat, poleMesh, poleLine });
        sceneDisposables.push(targetMat, poleMat, lineGeom, lineMat);
      }

      syncPoseOnly();
      attachGizmo();
      requestRender();
    };

    // TransformControls event handlers
    const emitTransform = (phase: 'start' | 'update' | 'commit') => {
      const p = propsRef.current;
      const obj = transformControls.object;
      if (!obj) return;
      const commit = phase === 'commit';

      // A. IK Target Dragging
      if (obj === ikTargetProxy && p.selectedIKChainId) {
        if (phase === 'start') return;
        p.onSolveIKTarget(
          p.selectedIKChainId,
          [ikTargetProxy.position.x, ikTargetProxy.position.y, ikTargetProxy.position.z],
          commit
        );
        return;
      }

      // B. Rig Edit Head / Tail Handle Dragging
      if (obj === boneHandleProxy && p.selectedBoneId && p.selectedBoneHandle) {
        if (phase === 'start') return;
        p.onMoveBoneJoint(
          p.selectedBoneId,
          p.selectedBoneHandle,
          [boneHandleProxy.position.x, boneHandleProxy.position.y, boneHandleProxy.position.z],
          commit
        );
        return;
      }

      // C. Edit Mode Full Selection Transform (Move / Rotate / Scale + Proportional Falloff)
      if (obj === selectionProxy && p.workspaceMode === 'mesh' && p.meshSubMode === 'edit' && p.selectedMeshId) {
        const mObj = meshObjects.get(p.selectedMeshId);
        if (!mObj) return;
        if (phase === 'start') {
          editDragStartWorld.copy(selectionProxy.position);
          p.onSelectionTransform(
            p.selectedMeshId,
            editDragVerts,
            {},
            editDragStartPivotLocal,
            'start'
          );
          return;
        }

        mObj.updateMatrixWorld(true);
        const deltaWorld = new THREE.Vector3().subVectors(selectionProxy.position, editDragStartWorld);
        const scl = new THREE.Vector3().setFromMatrixScale(mObj.matrixWorld);
        const invQ = new THREE.Quaternion().setFromEuler(mObj.rotation).invert();
        const deltaLocal = deltaWorld
          .clone()
          .applyQuaternion(invQ)
          .set(
            deltaWorld.x / (scl.x || 1),
            deltaWorld.y / (scl.y || 1),
            deltaWorld.z / (scl.z || 1)
          );
        deltaLocal.copy(deltaWorld).applyQuaternion(invQ);
        deltaLocal.set(
          deltaLocal.x / (scl.x || 1),
          deltaLocal.y / (scl.y || 1),
          deltaLocal.z / (scl.z || 1)
        );

        const delta: SelectionTransformDelta = {
          translate: [deltaLocal.x, deltaLocal.y, deltaLocal.z],
          rotateEuler: [selectionProxy.rotation.x, selectionProxy.rotation.y, selectionProxy.rotation.z],
          scale: [selectionProxy.scale.x, selectionProxy.scale.y, selectionProxy.scale.z],
        };

        if (propFalloffSphere.visible) {
          propFalloffSphere.position.copy(selectionProxy.position);
        }

        p.onSelectionTransform(
          p.selectedMeshId,
          editDragVerts,
          delta,
          editDragStartPivotLocal,
          phase
        );
        return;
      }

      if (phase === 'start') return;

      // D. Standard Bone Gizmo
      if (obj.userData.boneId) {
        const boneId = obj.userData.boneId as string;
        const boneData = p.bones.find((b) => b.id === boneId);
        if (!boneData) return;
        if (p.rigSubMode === 'edit' && p.workspaceMode === 'rig') {
          p.onBoneTransform(
            boneId,
            [obj.rotation.x, obj.rotation.y, obj.rotation.z],
            [obj.position.x, obj.position.y, obj.position.z],
            'edit',
            commit
          );
        } else {
          p.onBoneTransform(
            boneId,
            [
              obj.rotation.x - boneData.restRotation[0],
              obj.rotation.y - boneData.restRotation[1],
              obj.rotation.z - boneData.restRotation[2],
            ],
            [
              obj.position.x - boneData.restPosition[0],
              obj.position.y - boneData.restPosition[1],
              obj.position.z - boneData.restPosition[2],
            ],
            'pose',
            commit
          );
        }
        syncBoneVisualTransforms();
        return;
      }

      // E. Object Mode Mesh Gizmo
      if (obj.userData.meshId) {
        p.onMeshTransform(
          obj.userData.meshId as string,
          [obj.position.x, obj.position.y, obj.position.z],
          [obj.rotation.x, obj.rotation.y, obj.rotation.z],
          [obj.scale.x, obj.scale.y, obj.scale.z],
          commit
        );
      }
    };

    transformControls.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean(event.value);
      isDraggingGizmo = dragging;
      controls.enabled = !dragging;
      if (dragging) emitTransform('start');
      else emitTransform('commit');
    });
    transformControls.addEventListener('objectChange', () => {
      if (!isDraggingGizmo) return;
      emitTransform('update');
      requestRender();
    });

    // Raycasting helpers
    const raycaster = new THREE.Raycaster();
    raycaster.params.Points.threshold = 0.08;
    const pointerNdc = new THREE.Vector2();

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
    };

    const raycastSelectedMesh = () => {
      const p = propsRef.current;
      const targetId = p.selectedMeshId ?? p.meshes[0]?.id ?? null;
      if (!targetId) return null;
      const obj = meshObjects.get(targetId);
      const data = p.meshes.find((m) => m.id === targetId);
      if (!obj || !data || !obj.visible) return null;
      const hits = raycaster.intersectObject(obj, false);
      if (hits.length === 0) return null;
      const hit = hits[0];
      obj.updateMatrixWorld(true);
      _invMat.copy(obj.matrixWorld).invert();
      const localPoint = hit.point.clone().applyMatrix4(_invMat);
      _normalMat.getNormalMatrix(obj.matrixWorld);
      const worldNormal = hit.face
        ? hit.face.normal.clone().applyMatrix3(_normalMat).normalize()
        : new THREE.Vector3(0, 1, 0);
      const localNormal = hit.face ? hit.face.normal.clone().normalize() : new THREE.Vector3(0, 1, 0);
      const triToFace = meshTriToFace.get(data.id);
      const polyFaceIdx = hit.faceIndex != null && triToFace ? triToFace[hit.faceIndex] : -1;
      return { hit, obj, data, localPoint, worldNormal, localNormal, polyFaceIdx };
    };

    const updateHoverLoopPreview = (e: PointerEvent) => {
      const p = propsRef.current;
      if (
        !(
          p.workspaceMode === 'mesh' &&
          p.meshSubMode === 'edit' &&
          !p.boxSelectActive &&
          (p.loopCutActive || p.editElementMode === 'edge')
        )
      ) {
        hoverLines.visible = false;
        return;
      }
      updatePointerNdc(e);
      const res = raycastSelectedMesh();
      if (!res || res.polyFaceIdx < 0) {
        if (hoverLines.visible) {
          hoverLines.visible = false;
          requestRender();
        }
        return;
      }
      const polyFaces = ensureFaces(res.data.geometry);
      const face = polyFaces[res.polyFaceIdx];
      if (!face) {
        hoverLines.visible = false;
        return;
      }
      const ek = findNearestEdgeOnFace(res.data.geometry.positions, face, res.localPoint);
      if (!ek) {
        hoverLines.visible = false;
        return;
      }

      const linePos: number[] = [];
      if (p.loopCutActive) {
        const ring = findEdgeRing(polyFaces, ek);
        const ringSet = new Set(ring);
        const adj = buildAdjacency(polyFaces);
        for (const f of polyFaces) {
          if (f.length !== 4) continue;
          const eKeys = [
            edgeKeyOf(f[0], f[1]),
            edgeKeyOf(f[1], f[2]),
            edgeKeyOf(f[2], f[3]),
            edgeKeyOf(f[3], f[0]),
          ];
          const midOf = (u: number, v: number) => [
            (res.data.geometry.positions[u * 3] + res.data.geometry.positions[v * 3]) * 0.5,
            (res.data.geometry.positions[u * 3 + 1] + res.data.geometry.positions[v * 3 + 1]) * 0.5,
            (res.data.geometry.positions[u * 3 + 2] + res.data.geometry.positions[v * 3 + 2]) * 0.5,
          ];
          if (ringSet.has(eKeys[0]) && ringSet.has(eKeys[2])) {
            const a = midOf(f[0], f[1]);
            const b = midOf(f[2], f[3]);
            linePos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          } else if (ringSet.has(eKeys[1]) && ringSet.has(eKeys[3])) {
            const a = midOf(f[1], f[2]);
            const b = midOf(f[3], f[0]);
            linePos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          }
        }
        void adj;
        hoverLineMat.color.setHex(0x45d6ff);
      } else {
        const [u, v] = parseEdgeKey(ek);
        linePos.push(
          res.data.geometry.positions[u * 3],
          res.data.geometry.positions[u * 3 + 1],
          res.data.geometry.positions[u * 3 + 2],
          res.data.geometry.positions[v * 3],
          res.data.geometry.positions[v * 3 + 1],
          res.data.geometry.positions[v * 3 + 2]
        );
        hoverLineMat.color.setHex(0x7cc8ff);
      }

      hoverLineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
      hoverLines.position.copy(res.obj.position);
      hoverLines.rotation.copy(res.obj.rotation);
      hoverLines.scale.copy(res.obj.scale);
      hoverLines.visible = linePos.length > 0;
      requestRender();
    };

    const updateBrushCursor = (e: PointerEvent) => {
      const p = propsRef.current;
      const isSculptMode = p.workspaceMode === 'mesh' && p.meshSubMode === 'sculpt';
      const isWeightMode = p.workspaceMode === 'rig' && p.rigSubMode === 'weight';
      if (!isSculptMode && !isWeightMode) {
        brushRing.visible = false;
        brushMirrorRing.visible = false;
        return;
      }
      updatePointerNdc(e);
      const res = raycastSelectedMesh();
      if (!res) {
        if (brushRing.visible) {
          brushRing.visible = false;
          brushMirrorRing.visible = false;
          requestRender();
        }
        return;
      }

      const activeRadius = isWeightMode ? p.weightBrushRadius : p.sculptRadius;
      brushRingMat.color.setHex(isWeightMode ? weightBrushColorHex(p.weightBrushMode) : 0xe87d2f);
      brushRing.visible = true;
      brushRing.position.copy(res.hit.point).addScaledVector(res.worldNormal, 0.008);
      brushRing.quaternion.setFromUnitVectors(_zAxis, res.worldNormal);
      brushRing.scale.setScalar(activeRadius);

      if (p.symmetryX && Math.abs(res.localPoint.x) > 0.015) {
        brushMirrorRing.visible = true;
        const mirrorLocal = res.localPoint.clone();
        mirrorLocal.x = -mirrorLocal.x;
        const mirrorWorld = mirrorLocal.applyMatrix4(res.obj.matrixWorld);
        const mirrorN = res.localNormal.clone();
        mirrorN.x = -mirrorN.x;
        mirrorN.applyMatrix3(_normalMat).normalize();
        brushMirrorRing.position.copy(mirrorWorld).addScaledVector(mirrorN, 0.008);
        brushMirrorRing.quaternion.setFromUnitVectors(_zAxis, mirrorN);
        brushMirrorRing.scale.setScalar(activeRadius);
      } else {
        brushMirrorRing.visible = false;
      }
      requestRender();
    };

    const executeBoxSelect = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      addKey: boolean,
      subKey: boolean
    ) => {
      const p = propsRef.current;
      if (!p.selectedMeshId) return;
      const mData = p.meshes.find((m) => m.id === p.selectedMeshId);
      const mObj = meshObjects.get(p.selectedMeshId);
      if (!mData || !mObj) return;

      const rect = renderer.domElement.getBoundingClientRect();
      const left = Math.min(x1, x2);
      const right = Math.max(x1, x2);
      const top = Math.min(y1, y2);
      const bottom = Math.max(y1, y2);

      const minNdcX = ((left - rect.left) / rect.width) * 2 - 1;
      const maxNdcX = ((right - rect.left) / rect.width) * 2 - 1;
      const minNdcY = -((bottom - rect.top) / rect.height) * 2 + 1;
      const maxNdcY = -((top - rect.top) / rect.height) * 2 + 1;

      mObj.updateMatrixWorld(true);
      const inBox = (lx: number, ly: number, lz: number) => {
        _vPos.set(lx, ly, lz).applyMatrix4(mObj.matrixWorld).project(camera);
        return (
          _vPos.z >= -1 &&
          _vPos.z <= 1 &&
          _vPos.x >= minNdcX &&
          _vPos.x <= maxNdcX &&
          _vPos.y >= minNdcY &&
          _vPos.y <= maxNdcY
        );
      };

      const pos = mData.geometry.positions;
      const faces = ensureFaces(mData.geometry);

      if (p.editElementMode === 'vertex') {
        const vCount = Math.floor(pos.length / 3);
        const hitVerts: number[] = [];
        for (let i = 0; i < vCount; i++) {
          if (inBox(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])) hitVerts.push(i);
        }
        if (addKey) p.onSelectVertices(Array.from(new Set([...p.selectedVertices, ...hitVerts])));
        else if (subKey) {
          const drop = new Set(hitVerts);
          p.onSelectVertices(p.selectedVertices.filter((v) => !drop.has(v)));
        } else p.onSelectVertices(hitVerts);
        return;
      }

      if (p.editElementMode === 'edge') {
        const adj = buildAdjacency(faces);
        const hitEdges: string[] = [];
        for (const ek of adj.edgeToFaces.keys()) {
          const [a, b] = parseEdgeKey(ek);
          const mx = (pos[a * 3] + pos[b * 3]) * 0.5;
          const my = (pos[a * 3 + 1] + pos[b * 3 + 1]) * 0.5;
          const mz = (pos[a * 3 + 2] + pos[b * 3 + 2]) * 0.5;
          if (inBox(mx, my, mz)) hitEdges.push(ek);
        }
        if (addKey) p.onSelectEdges(Array.from(new Set([...p.selectedEdges, ...hitEdges])));
        else if (subKey) {
          const drop = new Set(hitEdges);
          p.onSelectEdges(p.selectedEdges.filter((ek) => !drop.has(ek)));
        } else p.onSelectEdges(hitEdges);
        return;
      }

      // Face mode
      const hitFaces: number[] = [];
      for (let fi = 0; fi < faces.length; fi++) {
        const c = computeFaceCenter(pos, faces[fi]);
        if (inBox(c[0], c[1], c[2])) hitFaces.push(fi);
      }
      if (addKey) p.onSelectFaces(Array.from(new Set([...p.selectedFaces, ...hitFaces])));
      else if (subKey) {
        const drop = new Set(hitFaces);
        p.onSelectFaces(p.selectedFaces.filter((f) => !drop.has(f)));
      } else p.onSelectFaces(hitFaces);
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = propsRef.current;

      if (isMarqueeDragging) {
        const rect = renderer.domElement.getBoundingClientRect();
        marqueeCurr = { x: e.clientX, y: e.clientY };
        setMarqueeRect({
          x: Math.min(marqueeStart.x, marqueeCurr.x) - rect.left,
          y: Math.min(marqueeStart.y, marqueeCurr.y) - rect.top,
          w: Math.abs(marqueeCurr.x - marqueeStart.x),
          h: Math.abs(marqueeCurr.y - marqueeStart.y),
        });
        return;
      }

      if (isWeightPainting && activeStrokeMeshId && p.workspaceMode === 'rig' && p.rigSubMode === 'weight') {
        updatePointerNdc(e);
        const res = raycastSelectedMesh();
        if (res) {
          brushRing.visible = true;
          brushRing.position.copy(res.hit.point).addScaledVector(res.worldNormal, 0.008);
          brushRing.quaternion.setFromUnitVectors(_zAxis, res.worldNormal);
          brushRing.scale.setScalar(p.weightBrushRadius);
          p.onWeightPaintStroke(
            activeStrokeMeshId,
            [res.localPoint.x, res.localPoint.y, res.localPoint.z],
            false
          );
        }
        return;
      }

      if (isSculpting && activeStrokeMeshId && p.workspaceMode === 'mesh' && p.meshSubMode === 'sculpt') {
        updatePointerNdc(e);
        const obj = meshObjects.get(activeStrokeMeshId);
        if (!obj) return;
        obj.updateMatrixWorld(true);
        _invMat.copy(obj.matrixWorld).invert();

        if (p.sculptBrush === 'grab') {
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          _plane.setFromNormalAndCoplanarPoint(camDir, sculptLastWorld);
          if (raycaster.ray.intersectPlane(_plane, _planeHit)) {
            const deltaWorld = _planeHit.clone().sub(sculptLastWorld);
            const invQ = new THREE.Quaternion().setFromEuler(obj.rotation).invert();
            const deltaLocal = deltaWorld.clone().applyQuaternion(invQ);
            sculptLastWorld.copy(_planeHit);
            p.onSculptStroke(
              activeStrokeMeshId,
              [sculptGrabStartLocal.x, sculptGrabStartLocal.y, sculptGrabStartLocal.z],
              [sculptGrabNormalLocal.x, sculptGrabNormalLocal.y, sculptGrabNormalLocal.z],
              [deltaLocal.x, deltaLocal.y, deltaLocal.z],
              false
            );
            sculptGrabStartLocal.add(deltaLocal);
            brushRing.position.copy(_planeHit);
          }
          return;
        }

        const res = raycastSelectedMesh();
        if (res) {
          brushRing.position.copy(res.hit.point).addScaledVector(res.worldNormal, 0.008);
          brushRing.quaternion.setFromUnitVectors(_zAxis, res.worldNormal);
          brushRing.scale.setScalar(p.sculptRadius);
          p.onSculptStroke(
            activeStrokeMeshId,
            [res.localPoint.x, res.localPoint.y, res.localPoint.z],
            [res.localNormal.x, res.localNormal.y, res.localNormal.z],
            [0, 0, 0],
            false
          );
        }
        return;
      }

      if (
        (p.workspaceMode === 'mesh' && p.meshSubMode === 'sculpt') ||
        (p.workspaceMode === 'rig' && p.rigSubMode === 'weight')
      ) {
        updateBrushCursor(e);
      } else if (p.workspaceMode === 'mesh' && p.meshSubMode === 'edit') {
        updateHoverLoopPreview(e);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      const p = propsRef.current;
      if (e.button !== 0 || isDraggingGizmo) return;

      // Box / Marquee Selection drag start
      if (p.workspaceMode === 'mesh' && p.meshSubMode === 'edit' && p.boxSelectActive) {
        isMarqueeDragging = true;
        marqueeStart = { x: e.clientX, y: e.clientY };
        marqueeCurr = { x: e.clientX, y: e.clientY };
        controls.enabled = false;
        const rect = renderer.domElement.getBoundingClientRect();
        setMarqueeRect({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          w: 0,
          h: 0,
        });
        return;
      }

      // Weight Paint brush stroke start
      if (p.workspaceMode === 'rig' && p.rigSubMode === 'weight') {
        updatePointerNdc(e);
        const res = raycastSelectedMesh();
        if (res) {
          isWeightPainting = true;
          activeStrokeMeshId = res.data.id;
          controls.enabled = false;
          p.onWeightPaintStroke(
            res.data.id,
            [res.localPoint.x, res.localPoint.y, res.localPoint.z],
            false
          );
        }
        return;
      }

      // Sculpt brush stroke start
      if (p.workspaceMode === 'mesh' && p.meshSubMode === 'sculpt') {
        updatePointerNdc(e);
        const res = raycastSelectedMesh();
        if (res) {
          isSculpting = true;
          activeStrokeMeshId = res.data.id;
          sculptGrabStartLocal.copy(res.localPoint);
          sculptGrabNormalLocal.copy(res.localNormal);
          sculptLastWorld.copy(res.hit.point);
          controls.enabled = false;
          if (p.sculptBrush !== 'grab') {
            p.onSculptStroke(
              res.data.id,
              [res.localPoint.x, res.localPoint.y, res.localPoint.z],
              [res.localNormal.x, res.localNormal.y, res.localNormal.z],
              [0, 0, 0],
              false
            );
          }
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const p = propsRef.current;

      if (isMarqueeDragging) {
        isMarqueeDragging = false;
        controls.enabled = true;
        setMarqueeRect(null);
        if (Math.hypot(e.clientX - marqueeStart.x, e.clientY - marqueeStart.y) >= 6) {
          executeBoxSelect(marqueeStart.x, marqueeStart.y, e.clientX, e.clientY, e.shiftKey, e.altKey);
          return;
        }
      }

      if (isWeightPainting && activeStrokeMeshId) {
        isWeightPainting = false;
        controls.enabled = true;
        p.onWeightPaintStroke(activeStrokeMeshId, [0, 0, 0], true);
        activeStrokeMeshId = null;
        return;
      }

      if (isSculpting && activeStrokeMeshId) {
        isSculpting = false;
        controls.enabled = true;
        p.onSculptStroke(
          activeStrokeMeshId,
          [sculptGrabStartLocal.x, sculptGrabStartLocal.y, sculptGrabStartLocal.z],
          [sculptGrabNormalLocal.x, sculptGrabNormalLocal.y, sculptGrabNormalLocal.z],
          [0, 0, 0],
          true
        );
        activeStrokeMeshId = null;
        return;
      }

      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 5 || isDraggingGizmo) return;

      updatePointerNdc(e);

      // 1. Mesh Edit Mode (Loop Cut, Vertex, Edge + Alt Loop / Ctrl+Alt Ring, Face)
      if (p.workspaceMode === 'mesh' && p.meshSubMode === 'edit' && p.selectedMeshId) {
        if (p.loopCutActive) {
          const res = raycastSelectedMesh();
          if (res && res.polyFaceIdx >= 0) {
            const polyFaces = ensureFaces(res.data.geometry);
            const f = polyFaces[res.polyFaceIdx];
            if (f) {
              const ek = findNearestEdgeOnFace(res.data.geometry.positions, f, res.localPoint);
              if (ek) {
                p.onLoopCutClick(ek);
                hoverLines.visible = false;
              }
            }
          }
          return;
        }

        if (p.editElementMode === 'vertex' && vertexPoints) {
          const hits = raycaster.intersectObject(vertexPoints, false);
          if (hits.length > 0 && hits[0].index !== undefined) {
            const idx = hits[0].index;
            if (e.shiftKey) {
              const next = p.selectedVertices.includes(idx)
                ? p.selectedVertices.filter((v) => v !== idx)
                : [...p.selectedVertices, idx];
              p.onSelectVertices(next);
            } else {
              p.onSelectVertices([idx]);
            }
          } else {
            p.onSelectVertices([]);
          }
          return;
        }

        if (p.editElementMode === 'edge') {
          const res = raycastSelectedMesh();
          if (res && res.polyFaceIdx >= 0) {
            const polyFaces = ensureFaces(res.data.geometry);
            const f = polyFaces[res.polyFaceIdx];
            const ek = f ? findNearestEdgeOnFace(res.data.geometry.positions, f, res.localPoint) : null;
            if (ek) {
              if (e.altKey && (e.ctrlKey || e.metaKey)) {
                const ring = findEdgeRing(polyFaces, ek);
                p.onSelectEdges(ring);
              } else if (e.altKey) {
                const loop = findEdgeLoop(polyFaces, ek);
                p.onSelectEdges(loop);
              } else if (e.shiftKey) {
                const next = p.selectedEdges.includes(ek)
                  ? p.selectedEdges.filter((k) => k !== ek)
                  : [...p.selectedEdges, ek];
                p.onSelectEdges(next);
              } else {
                p.onSelectEdges([ek]);
              }
              return;
            }
          }
          p.onSelectEdges([]);
          return;
        }

        if (p.editElementMode === 'face') {
          const res = raycastSelectedMesh();
          if (res && res.polyFaceIdx >= 0) {
            const fi = res.polyFaceIdx;
            if (e.shiftKey) {
              const next = p.selectedFaces.includes(fi)
                ? p.selectedFaces.filter((x) => x !== fi)
                : [...p.selectedFaces, fi];
              p.onSelectFaces(next);
            } else {
              p.onSelectFaces([fi]);
            }
            return;
          }
          p.onSelectFaces([]);
          return;
        }
      }

      // 2. IK Target Diamond Selection (Rig Pose / Animate)
      if (
        p.ikEnabled &&
        !p.isPlaying &&
        ((p.workspaceMode === 'rig' && p.rigSubMode === 'pose') || p.workspaceMode === 'animate')
      ) {
        const ikPickables: THREE.Object3D[] = [];
        ikVisuals.forEach((v) => {
          if (v.targetMesh.visible) ikPickables.push(v.targetMesh);
        });
        const ikHits = raycaster.intersectObjects(ikPickables, false);
        if (ikHits.length > 0) {
          const chainId = ikHits[0].object.userData.ikChainId as string | undefined;
          if (chainId) {
            p.onSelectIKChain(chainId);
            return;
          }
        }
      }

      // 3. Rig / Animate Bone & Head/Tail Handle Selection
      if (p.workspaceMode === 'rig' || p.workspaceMode === 'animate') {
        const isRigEdit = p.workspaceMode === 'rig' && p.rigSubMode === 'edit';
        const handlePickables: THREE.Object3D[] = [];
        const bonePickables: THREE.Object3D[] = [];
        boneVisuals.forEach((v) => {
          if (!v.group.visible) return;
          if (isRigEdit) {
            handlePickables.push(v.headJoint, v.tailJoint);
          }
          bonePickables.push(v.octa, v.headJoint);
        });

        if (isRigEdit && handlePickables.length > 0) {
          const handleHits = raycaster.intersectObjects(handlePickables, false);
          if (handleHits.length > 0) {
            const boneId = handleHits[0].object.userData.boneId as string | undefined;
            const handle = handleHits[0].object.userData.boneHandle as BoneHandleEnd | undefined;
            if (boneId && handle) {
              p.onSelectBoneHandle(boneId, handle);
              return;
            }
          }
        }

        const boneHits = raycaster.intersectObjects(bonePickables, false);
        if (boneHits.length > 0) {
          const boneId = boneHits[0].object.userData.boneId as string | undefined;
          if (boneId) {
            p.onSelectIKChain(null);
            p.onSelectBoneHandle(boneId, null);
            p.onSelectBone(boneId);
            return;
          }
        }
      }

      // 4. Mesh object selection
      const meshesList = Array.from(meshObjects.values()).filter((o) => o.visible);
      const meshHits = raycaster.intersectObjects(meshesList, false);
      if (meshHits.length > 0) {
        const mId = meshHits[0].object.userData.meshId as string | undefined;
        if (mId) p.onSelectMesh(mId);
      } else if (p.workspaceMode === 'mesh' && p.meshSubMode === 'object') {
        p.onSelectMesh(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const setCameraPreset = (preset: CameraPreset) => {
      _camGoalTarget.set(0, 0.92, 0);
      switch (preset) {
        case 'front':
          _camGoalPos.set(0, 1.02, 3.45);
          break;
        case 'side':
          _camGoalPos.set(3.45, 1.02, 0);
          break;
        case 'top':
          _camGoalPos.set(0, 4.6, 0.08);
          break;
        case 'persp':
        default:
          _camGoalPos.set(2.05, 1.52, 3.05);
          break;
      }
      cameraAnimating = true;
      requestRender();
    };

    const frameScene = () => {
      const box = new THREE.Box3();
      meshObjects.forEach((o) => {
        if (o.visible) box.expandByObject(o);
      });
      if (box.isEmpty()) {
        setCameraPreset('persp');
        return;
      }
      const center = new THREE.Vector3();
      const size = new THREE.Vector3();
      box.getCenter(center);
      box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z, 1.2);
      const dist = maxDim * 2.15;
      _camGoalTarget.copy(center);
      _camGoalPos.set(center.x + dist * 0.56, center.y + dist * 0.34, center.z + dist * 0.78);
      cameraAnimating = true;
      requestRender();
    };

    const resizeObserver = new ResizeObserver(() => {
      if (unmounted) return;
      const w = container.clientWidth || 1;
      const h = container.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    apiRef.current = {
      syncScene: rebuildSceneIfNeeded,
      syncPoseOnly,
      syncWireUniformsOnly,
      setCameraPreset,
      frameScene,
      requestRender,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    rebuildSceneIfNeeded();

    return () => {
      unmounted = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      disposeDynamicScene();
      boneOctaGeom.dispose();
      jointSphereGeom.dispose();
      ikDiamondGeom.dispose();
      ikPoleGeom.dispose();
      brushRingGeom.dispose();
      brushRingMat.dispose();
      brushMirrorRingMat.dispose();
      propSphereGeom.dispose();
      propSphereEdges.dispose();
      propSphereMat.dispose();
      hoverLineGeom.dispose();
      hoverLineMat.dispose();
      slicePlaneGeom.dispose();
      slicePlaneMat.dispose();
      matCapTex.dispose();
      vertexDotTex.dispose();
      contactShadowTex.dispose();
      envTarget.dispose();
      transformControls.dispose();
      controls.dispose();
      renderer.dispose();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.syncScene();
  }, [
    props.meshes,
    props.bones,
    props.ikChains,
    props.workspaceMode,
    props.meshSubMode,
    props.editElementMode,
    props.rigSubMode,
    props.transformTool,
    props.shadingMode,
    props.showBones,
    props.showBonesXRay,
    props.showWeightPaint,
    props.showGrid,
    props.loopCutActive,
    props.boxSelectActive,
    props.proportionalEnabled,
    props.proportionalRadius,
    props.ikEnabled,
    props.selectedIKChainId,
    props.selectedBoneHandle,
    props.slicePreview.active,
    props.slicePreview.axis,
    props.slicePreview.offset,
    props.selectedMeshId,
    props.selectedBoneId,
    props.selectedVertices,
    props.selectedEdges,
    props.selectedFaces,
    props.isPlaying,
  ]);

  useEffect(() => {
    apiRef.current?.syncWireUniformsOnly();
  }, [props.wireSettings]);

  useEffect(() => {
    apiRef.current?.syncPoseOnly();
  }, [props.activePoseMap]);

  if (webglError) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#26282c] text-center p-6">
        <div className="max-w-sm border border-[#38383c] bg-[#202023] p-6 rounded-lg">
          <p className="text-sm font-medium text-[#e6e6e9]">{webglError}</p>
          <p className="mt-2 text-xs text-[#9a9aa2]">
            Enable hardware acceleration or try a modern WebGL-capable browser to inspect and edit the 3D scene.
          </p>
        </div>
      </div>
    );
  }

  const cursorClass =
    (props.workspaceMode === 'mesh' && props.meshSubMode === 'sculpt') ||
    (props.workspaceMode === 'rig' && props.rigSubMode === 'weight') ||
    props.boxSelectActive
      ? 'cursor-crosshair'
      : props.loopCutActive
        ? 'cursor-cell'
        : 'cursor-default';

  return (
    <div className="relative h-full w-full">
      <div ref={mountRef} className={`h-full w-full touch-none select-none ${cursorClass}`} />
      {marqueeRect && marqueeRect.w > 2 && marqueeRect.h > 2 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-30 border border-dashed border-[#e87d2f] bg-[#e87d2f]/15"
          style={{
            left: `${marqueeRect.x}px`,
            top: `${marqueeRect.y}px`,
            width: `${marqueeRect.w}px`,
            height: `${marqueeRect.h}px`,
          }}
        />
      )}
    </div>
  );
});
