import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBlockyCoralsPackRig, type CoralPackRig } from '../corals/geometryBuilder';
import { exportCoralPackGLB, exportCoralPackOBJ } from '../corals/exporters';
import {
  CORALS_REFERENCE_SHEET_URL,
  type CoralPackAnimMode,
  type CoralPackCameraPreset,
  type CoralPackExportTarget,
  type CoralPackMeshStats,
  type CoralPackPartId,
  type FocusedCoralPackPart,
} from '../corals/types';

export interface CoralsViewportHandle {
  exportGLB: (target?: CoralPackExportTarget) => Promise<string>;
  exportOBJ: (target?: CoralPackExportTarget) => string;
  resetCamera: () => void;
}

interface CoralsViewportProps {
  animationMode: CoralPackAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedCoralPackPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: CoralPackCameraPreset; rev: number };
  onSelectPart: (part: FocusedCoralPackPart) => void;
  onStatsReady: (stats: CoralPackMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  CoralPackCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [10.4, 7.6, 10.6], target: [0, 0.9, 0.0] },
  front: { pos: [0.02, 3.6, 13.8], target: [0, 0.9, 0.2] },
  side: { pos: [14.2, 3.6, 0.02], target: [0, 0.9, 0.0] },
  top: { pos: [0.02, 16.4, 0.15], target: [0, 0.6, 0.0] },
  closeup: { pos: [6.4, 4.2, 8.2], target: [-0.8, 0.9, 1.8] },
};

// Pre-allocated vectors for zero-GC render loop
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface BayDescriptor {
  code: string;
  label: string;
  x: number;
  z: number;
  isVariation: boolean;
}

const PACK_BAYS: BayDescriptor[] = [
  // Row 0 (front, z = +3.1) — Core 01–04
  { code: '01', label: 'STAGHORN', x: -4.65, z: 3.1, isVariation: false },
  { code: '02', label: 'HOLLOW TUBE', x: -1.55, z: 3.1, isVariation: false },
  { code: '03', label: 'LAYERED TABLE', x: 1.55, z: 3.1, isVariation: false },
  { code: '04', label: 'BRAIN MOUND', x: 4.65, z: 3.1, isVariation: false },
  // Row 1 (mid, z = 0.0) — Core 05–06 + Var 07–08
  { code: '05', label: 'SEA FAN', x: -4.65, z: 0.0, isVariation: false },
  { code: '06', label: 'IVORY SKELETON', x: -1.55, z: 0.0, isVariation: false },
  { code: '07', label: 'SUNSET STAG', x: 1.55, z: 0.0, isVariation: true },
  { code: '08', label: 'TWIN SPIRE', x: 4.65, z: 0.0, isVariation: true },
  // Row 2 (back, z = -3.1) — Var 09–12
  { code: '09', label: 'TEAL SHELF', x: -4.65, z: -3.1, isVariation: true },
  { code: '10', label: 'ABYSSAL BRAIN', x: -1.55, z: -3.1, isVariation: true },
  { code: '11', label: 'GOLDEN FAN', x: 1.55, z: -3.1, isVariation: true },
  { code: '12', label: 'BUBBLE POLYP', x: 4.65, z: -3.1, isVariation: true },
];

/** Bright Roblox 1-Stud blueprint drafting mat calibrated to the 4×3 Blocky Corals pack grid */
function createCoralsBlueprintMat(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const worldSpan = 24;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EEF4F9';
  ctx.fillRect(0, 0, size, size);

  const toCanvas = (val: number) => ((val + worldSpan / 2) / worldSpan) * size;

  // Minor 1-stud grid lines
  ctx.strokeStyle = '#DCE7F1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= size; i += 32) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  // Major 4-stud divisions
  ctx.strokeStyle = '#C4D7E8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= size; i += 128) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  // Outer pack blueprint frame covering all 12 bays
  const frameX0 = toCanvas(-6.2);
  const frameX1 = toCanvas(6.2);
  const frameY0 = toCanvas(-4.7);
  const frameY1 = toCanvas(4.7);

  ctx.strokeStyle = '#9EB8D1';
  ctx.lineWidth = 2;
  ctx.strokeRect(frameX0, frameY0, frameX1 - frameX0, frameY1 - frameY0);

  // Individual architectural display bays for each of the 12 corals
  const bayHalfWorld = 1.24;
  const baySizePx = (bayHalfWorld * 2 / worldSpan) * size;

  for (const bay of PACK_BAYS) {
    const cx = toCanvas(bay.x);
    const cy = toCanvas(bay.z);
    const x0 = cx - baySizePx / 2;
    const y0 = cy - baySizePx / 2;

    // Subtle matte fill inside each bay
    ctx.fillStyle = bay.isVariation ? 'rgba(235, 118, 128, 0.045)' : 'rgba(14, 165, 164, 0.045)';
    ctx.fillRect(x0, y0, baySizePx, baySizePx);

    // Bay border
    ctx.strokeStyle = bay.isVariation ? '#D3BCC4' : '#B5CDDF';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, y0, baySizePx, baySizePx);

    // Corner registration ticks
    const tick = 10;
    ctx.strokeStyle = bay.isVariation ? '#D46E7A' : '#1E7A8C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x0, y0 + tick);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + tick, y0);
    // Top-right
    ctx.moveTo(x0 + baySizePx - tick, y0);
    ctx.lineTo(x0 + baySizePx, y0);
    ctx.lineTo(x0 + baySizePx, y0 + tick);
    // Bottom-left
    ctx.moveTo(x0, y0 + baySizePx - tick);
    ctx.lineTo(x0, y0 + baySizePx);
    ctx.lineTo(x0 + tick, y0 + baySizePx);
    // Bottom-right
    ctx.moveTo(x0 + baySizePx - tick, y0 + baySizePx);
    ctx.lineTo(x0 + baySizePx, y0 + baySizePx);
    ctx.lineTo(x0 + baySizePx, y0 + baySizePx - tick);
    ctx.stroke();

    // Soft radial contact shadow embedded neatly inside each bay
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, baySizePx * 0.44);
    grad.addColorStop(0, 'rgba(24, 38, 54, 0.16)');
    grad.addColorStop(0.6, 'rgba(24, 38, 54, 0.06)');
    grad.addColorStop(1, 'rgba(24, 38, 54, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, baySizePx * 0.44, 0, Math.PI * 2);
    ctx.fill();

    // Bay label along front edge
    ctx.fillStyle = bay.isVariation ? '#8B4A58' : '#3E607A';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${bay.code} · ${bay.label}`, cx, y0 + baySizePx + 11);
  }

  // Header & footer sheet annotations
  ctx.fillStyle = '#526C86';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BLOCKY CORALS MODEL PACK · 01–06 MASTER SHEET + 07–12 VARIATIONS', size / 2, frameY1 + 36);
  ctx.fillText('SCALE: 1 STUD · GRID: 1×1 STUDS · UNIFIED 12-ASSET PACK', size / 2, frameY0 - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export const CoralsViewport = forwardRef<CoralsViewportHandle, CoralsViewportProps>(
  function CoralsViewport(
    {
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      focusedPart,
      showEdges,
      showGrid,
      cameraRequest,
      onSelectPart,
      onStatsReady,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    const stateRef = useRef({
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      focusedPart,
      showEdges,
      showGrid,
    });
    stateRef.current = {
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      focusedPart,
      showEdges,
      showGrid,
    };

    const callbacksRef = useRef({ onSelectPart, onStatsReady });
    callbacksRef.current = { onSelectPart, onStatsReady };

    const sceneRefs = useRef<{
      rig: CoralPackRig | null;
      draftingFloor: THREE.Mesh | null;
      setCameraPreset: (preset: CoralPackCameraPreset) => void;
    }>({
      rig: null,
      draftingFloor: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: CoralPackExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Blocky Corals Model Pack is not ready yet.');
          const node =
            target === 'core6'
              ? rig.core6ExportRoot
              : target === 'bonus6'
                ? rig.bonus6ExportRoot
                : rig.exportRoot;
          return exportCoralPackGLB(node, target);
        },
        exportOBJ: (target: CoralPackExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Blocky Corals Model Pack is not ready yet.');
          const node =
            target === 'core6'
              ? rig.core6ExportRoot
              : target === 'bonus6'
                ? rig.bonus6ExportRoot
                : rig.exportRoot;
          return exportCoralPackOBJ(node, target);
        },
        resetCamera: () => {
          sceneRefs.current.setCameraPreset('hero');
        },
      }),
      []
    );

    useEffect(() => {
      if (cameraRequest.rev > 0) {
        sceneRefs.current.setCameraPreset(cameraRequest.preset);
      }
    }, [cameraRequest]);

    useEffect(() => {
      const rig = sceneRefs.current.rig;
      if (!rig) return;
      for (const e of rig.edgeMeshes) e.visible = showEdges;
    }, [showEdges]);

    useEffect(() => {
      const rig = sceneRefs.current.rig;
      if (!rig) return;
      const partIds: CoralPackPartId[] = ['staghorn', 'tube', 'table', 'brain', 'seafan', 'skeleton'];
      for (const pid of partIds) {
        const isSelected = focusedPart === 'all' || focusedPart === pid;
        for (const mat of rig.partMaterials[pid]) {
          mat.transparent = !isSelected;
          mat.opacity = isSelected ? 1.0 : 0.14;
          mat.depthWrite = isSelected;
          mat.needsUpdate = true;
        }
      }
    }, [focusedPart]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const width = container.clientWidth || window.innerWidth;
      const height = container.clientHeight || window.innerHeight;

      renderer.setSize(width, height);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EEF4F9');
      scene.fog = new THREE.Fog('#EEF4F9', 26, 62);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.45;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 130);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.2;
      controls.maxDistance = 32;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      // Bright daylight drafting studio lighting to make vibrant reef corals pop cleanly
      const hemiLight = new THREE.HemisphereLight(0xf9fcff, 0xd8e5f1, 1.18);
      hemiLight.position.set(0, 16, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff9f0, 1.72);
      keyLight.position.set(9.5, 14.5, 8.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 40;
      keyLight.shadow.camera.left = -9.5;
      keyLight.shadow.camera.right = 9.5;
      keyLight.shadow.camera.top = 9.5;
      keyLight.shadow.camera.bottom = -9.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 2.5;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc2e8fa, 0.88);
      rimLight.position.set(-9.5, 7.5, -8.5);
      scene.add(rimLight);

      const fillLight = new THREE.DirectionalLight(0xfef3eb, 0.52);
      fillLight.position.set(-6.0, 4.0, 9.0);
      scene.add(fillLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // 1-Stud Blueprint Drafting Mat with 12 Labeled Coral Bays
      const floorTex = createCoralsBlueprintMat(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(24, 24);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.94,
        metalness: 0.0,
      });
      const draftingFloor = new THREE.Mesh(floorGeo, floorMat);
      draftingFloor.rotation.x = -Math.PI / 2;
      draftingFloor.position.y = 0;
      draftingFloor.receiveShadow = true;
      scene.add(draftingFloor);

      // Build 12-Model Blocky Corals Pack Rig
      const rig = buildBlockyCoralsPackRig();
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: CoralPackCameraPreset) => {
        const cfg = CAMERA_PRESETS[preset];
        _targetCamPos.set(...cfg.pos);
        _targetLookAt.set(...cfg.target);
        camTransitionActive = true;
      };

      const onControlStart = () => {
        camTransitionActive = false;
      };
      controls.addEventListener('start', onControlStart);

      sceneRefs.current = {
        rig,
        draftingFloor,
        setCameraPreset,
      };

      callbacksRef.current.onStatsReady(rig.stats);

      // Click-to-isolate coral family raycasting
      let downX = 0;
      let downY = 0;
      const onPointerDown = (ev: PointerEvent) => {
        downX = ev.clientX;
        downY = ev.clientY;
      };
      const onPointerUp = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 5) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObjects(rig.exportRoot.children, true);
        const meshHit = hits.find((h) => h.object instanceof THREE.Mesh && h.object.userData?.partId);
        if (meshHit) {
          const pid = meshHit.object.userData.partId as CoralPackPartId;
          callbacksRef.current.onSelectPart(stateRef.current.focusedPart === pid ? 'all' : pid);
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };
      const onContextRestored = () => setWebglUnavailable(false);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const resizeObserver = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      let disposed = false;
      let frameId = 0;
      let lastTime = performance.now();
      let animTime = 0;
      let turntableAngle = 0;
      let currentExplode = stateRef.current.explodeAmount;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const tick = () => {
        if (disposed) return;

        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const st = stateRef.current;

        if (st.isPlaying && st.animationMode !== 'static' && !prefersReducedMotion) {
          animTime += dt * st.animSpeed;
          if (st.animationMode === 'turntable') {
            turntableAngle += dt * 0.36 * st.animSpeed;
          }
        }

        currentExplode = THREE.MathUtils.damp(currentExplode, st.explodeAmount, 7.5, dt);
        if (Math.abs(currentExplode - st.explodeAmount) < 0.0005) {
          currentExplode = st.explodeAmount;
        }

        const motionBlend = 1 - currentExplode * 0.7;
        const dampRate = 7.5;

        // 1. Pack-level turntable rotation (damps smoothly back to 0 outside turntable mode)
        if (st.animationMode !== 'turntable') {
          turntableAngle = THREE.MathUtils.damp(turntableAngle, 0, 5.2, dt);
        }
        rig.exportRoot.rotation.y = turntableAngle;
        draftingFloor.rotation.z = turntableAngle;

        // 2. Per-coral reef current sway, pulse, or traveling wave
        for (const item of rig.animatedCorals) {
          let targetRotX = 0;
          let targetRotZ = 0;
          let targetScaleY = 1;

          if (st.animationMode === 'sway' || st.animationMode === 'turntable') {
            const w = animTime * 1.45 + item.phase;
            const amp = st.animationMode === 'turntable' ? 0.65 : 1.0;
            targetRotZ = Math.sin(w) * item.swayStrength * amp * motionBlend;
            targetRotX = Math.cos(w * 0.78) * item.swayStrength * 0.65 * amp * motionBlend;
            targetScaleY = 1 + Math.sin(w * 1.15) * item.pulseStrength * amp * motionBlend;
          } else if (st.animationMode === 'wave') {
            const wavePhase = animTime * 2.15 - (item.gridX * 0.42 + item.gridZ * 0.36);
            const flex = Math.max(0.032, item.swayStrength * 1.65);
            targetRotZ = Math.sin(wavePhase) * flex * motionBlend;
            targetRotX = Math.cos(wavePhase * 0.9) * (flex * 0.7) * motionBlend;
            targetScaleY = 1 + Math.sin(wavePhase + 0.5) * Math.max(0.025, item.pulseStrength * 1.55) * motionBlend;
          }

          item.group.rotation.x = THREE.MathUtils.damp(item.group.rotation.x, targetRotX, dampRate, dt);
          item.group.rotation.z = THREE.MathUtils.damp(item.group.rotation.z, targetRotZ, dampRate, dt);
          item.group.scale.y = THREE.MathUtils.damp(item.group.scale.y, targetScaleY, dampRate, dt);
        }

        // 3. Exploded Pack Separation & Dashed Blueprint Guides
        for (const node of rig.explodables) {
          node.object.position.set(
            node.restPos.x + node.explodeDelta.x * currentExplode,
            node.restPos.y + node.explodeDelta.y * currentExplode,
            node.restPos.z + node.explodeDelta.z * currentExplode
          );
        }

        rig.exportRoot.updateMatrixWorld(true);
        const showGuides = currentExplode > 0.015;
        for (const node of rig.explodables) {
          if (!node.guideLine) continue;
          node.guideLine.visible = showGuides;
          if (showGuides && node.object.parent) {
            _vecA.copy(node.restPos).applyMatrix4(node.object.parent.matrixWorld);
            _vecB.copy(node.object.position).applyMatrix4(node.object.parent.matrixWorld);
            const posAttr = node.guideLine.geometry.attributes.position as THREE.BufferAttribute;
            posAttr.setXYZ(0, _vecA.x, _vecA.y, _vecA.z);
            posAttr.setXYZ(1, _vecB.x, _vecB.y, _vecB.z);
            posAttr.needsUpdate = true;
            node.guideLine.computeLineDistances();
          }
        }

        // 4. Damped Camera Presets
        if (camTransitionActive) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 6.5, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 6.5, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 6.5, dt);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 6.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 6.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 6.5, dt);

          if (
            camera.position.distanceTo(_targetCamPos) < 0.025 &&
            controls.target.distanceTo(_targetLookAt) < 0.02
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            camTransitionActive = false;
          }
        }

        controls.update();

        draftingFloor.visible = st.showGrid;

        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      frameId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        rig.dispose();
        floorTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        envRT.dispose();
        renderer.dispose();
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#EEF4F9] p-8">
          <div className="max-w-lg w-full bg-white border border-[#D5E0EA] rounded-xl p-6 text-center shadow-sm">
            <img
              src={CORALS_REFERENCE_SHEET_URL}
              alt="Blocky Corals Master Model Sheet Reference"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#EEF4F9] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 12-model Blocky Corals Pack.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Blocky Corals 12-Model Pack Viewport"
      />
    );
  }
);
