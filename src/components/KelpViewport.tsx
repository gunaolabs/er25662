import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildBlockySeaKelpPackRig, type KelpPackRig } from '../kelp/geometryBuilder';
import { exportKelpPackGLB, exportKelpPackOBJ } from '../kelp/exporters';
import {
  KELP_REFERENCE_SHEET_URL,
  type FocusedKelpPackPart,
  type KelpPackAnimMode,
  type KelpPackCameraPreset,
  type KelpPackExportTarget,
  type KelpPackMeshStats,
  type KelpPackPartId,
} from '../kelp/types';

export interface KelpViewportHandle {
  exportGLB: (target?: KelpPackExportTarget) => Promise<string>;
  exportOBJ: (target?: KelpPackExportTarget) => string;
  resetCamera: () => void;
}

interface KelpViewportProps {
  animationMode: KelpPackAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedKelpPackPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: KelpPackCameraPreset; rev: number };
  onSelectPart: (part: FocusedKelpPackPart) => void;
  onStatsReady: (stats: KelpPackMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  KelpPackCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [10.4, 7.2, 10.8], target: [0, 1.05, 0.0] },
  front: { pos: [0.02, 3.6, 14.8], target: [0, 1.05, 0.2] },
  side: { pos: [15.4, 3.6, 0.02], target: [0, 1.05, 0.0] },
  top: { pos: [0.02, 17.6, 0.15], target: [0, 0.7, 0.0] },
  closeup: { pos: [5.6, 3.8, 8.8], target: [0.0, 1.1, 1.8] },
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

const KELP_PACK_BAYS: BayDescriptor[] = [
  // Front Row (z = +2.1) — Core 01–05 Master Sheet Species (No Holdfast 06)
  { code: '01', label: 'GIANT KELP', x: -5.6, z: 2.1, isVariation: false },
  { code: '02', label: 'SEAWEED BUSH', x: -2.8, z: 2.1, isVariation: false },
  { code: '03', label: 'RIBBON GRASS', x: 0.0, z: 2.1, isVariation: false },
  { code: '04', label: 'GLOWING BULB', x: 2.8, z: 2.1, isVariation: false },
  { code: '05', label: 'RED DULSE', x: 5.6, z: 2.1, isVariation: false },
  // Back Row (z = -2.1) — Bonus 06–10 Variations
  { code: '06', label: 'TWIN KELP', x: -5.6, z: -2.1, isVariation: true },
  { code: '07', label: 'LIME FERN', x: -2.8, z: -2.1, isVariation: true },
  { code: '08', label: 'SWIRL GRASS', x: 0.0, z: -2.1, isVariation: true },
  { code: '09', label: 'LANTERN KELP', x: 2.8, z: -2.1, isVariation: true },
  { code: '10', label: 'CRIMSON FAN', x: 5.6, z: -2.1, isVariation: true },
];

/** Bright Roblox 1-Stud blueprint drafting mat calibrated to the 5×2 Blocky Sea Kelp & Seaweed pack grid */
function createKelpBlueprintMat(maxAnisotropy: number): THREE.CanvasTexture {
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

  // Outer pack blueprint frame covering all 10 flora bays (5×2)
  const frameX0 = toCanvas(-7.1);
  const frameX1 = toCanvas(7.1);
  const frameY0 = toCanvas(-3.8);
  const frameY1 = toCanvas(3.8);

  ctx.strokeStyle = '#9BB8AE';
  ctx.lineWidth = 2;
  ctx.strokeRect(frameX0, frameY0, frameX1 - frameX0, frameY1 - frameY0);

  const bayHalfWorld = 1.15;
  const baySizePx = ((bayHalfWorld * 2) / worldSpan) * size;

  for (const bay of KELP_PACK_BAYS) {
    const cx = toCanvas(bay.x);
    const cy = toCanvas(bay.z);
    const x0 = cx - baySizePx / 2;
    const y0 = cy - baySizePx / 2;

    // Subtle matte fill inside each bay
    ctx.fillStyle = bay.isVariation ? 'rgba(132, 166, 78, 0.055)' : 'rgba(54, 122, 92, 0.05)';
    ctx.fillRect(x0, y0, baySizePx, baySizePx);

    // Bay border
    ctx.strokeStyle = bay.isVariation ? '#BDD0A7' : '#AFCEBE';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(x0, y0, baySizePx, baySizePx);

    // Architectural corner registration ticks
    const tick = 9;
    ctx.strokeStyle = bay.isVariation ? '#6D8C3E' : '#3C6E47';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + tick);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x0 + tick, y0);
    ctx.moveTo(x0 + baySizePx - tick, y0);
    ctx.lineTo(x0 + baySizePx, y0);
    ctx.lineTo(x0 + baySizePx, y0 + tick);
    ctx.moveTo(x0, y0 + baySizePx - tick);
    ctx.lineTo(x0, y0 + baySizePx);
    ctx.lineTo(x0 + tick, y0 + baySizePx);
    ctx.moveTo(x0 + baySizePx - tick, y0 + baySizePx);
    ctx.lineTo(x0 + baySizePx, y0 + baySizePx);
    ctx.lineTo(x0 + baySizePx, y0 + baySizePx - tick);
    ctx.stroke();

    // Soft radial contact shadow embedded cleanly inside each bay
    const grad = ctx.createRadialGradient(cx, cy, 3, cx, cy, baySizePx * 0.42);
    grad.addColorStop(0, 'rgba(22, 38, 30, 0.16)');
    grad.addColorStop(0.6, 'rgba(22, 38, 30, 0.05)');
    grad.addColorStop(1, 'rgba(22, 38, 30, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, baySizePx * 0.42, 0, Math.PI * 2);
    ctx.fill();

    // Bay label along front edge
    ctx.fillStyle = bay.isVariation ? '#516B2D' : '#2E5A3C';
    ctx.font = '600 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${bay.code} · ${bay.label}`, cx, y0 + baySizePx + 11);
  }

  // Header & footer sheet annotations
  ctx.fillStyle = '#4B647D';
  ctx.font = '600 15.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BLOCKY SEA KELP & SEAWEED PACK · 01–05 CORE + 06–10 VARIATIONS', size / 2, frameY1 + 36);
  ctx.fillText('SCALE: 1 STUD · GRID: 1×1 STUDS · UNIFIED 10-ASSET FLORA PACK', size / 2, frameY0 - 28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

export const KelpViewport = forwardRef<KelpViewportHandle, KelpViewportProps>(
  function KelpViewport(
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
      rig: KelpPackRig | null;
      draftingFloor: THREE.Mesh | null;
      setCameraPreset: (preset: KelpPackCameraPreset) => void;
    }>({
      rig: null,
      draftingFloor: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: KelpPackExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Blocky Sea Kelp & Seaweed Pack is not ready yet.');
          const node =
            target === 'core5'
              ? rig.core5ExportRoot
              : target === 'bonus5'
                ? rig.bonus5ExportRoot
                : rig.exportRoot;
          return exportKelpPackGLB(node, target);
        },
        exportOBJ: (target: KelpPackExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Blocky Sea Kelp & Seaweed Pack is not ready yet.');
          const node =
            target === 'core5'
              ? rig.core5ExportRoot
              : target === 'bonus5'
                ? rig.bonus5ExportRoot
                : rig.exportRoot;
          return exportKelpPackOBJ(node, target);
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
      const partIds: KelpPackPartId[] = ['giantkelp', 'bush', 'seagrass', 'glowkelp', 'reddulse'];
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
      scene.fog = new THREE.Fog('#EEF4F9', 28, 66);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.44;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 130);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.2;
      controls.maxDistance = 34;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      // Bright studio lighting highlighting vibrant greens, crimson dulse & glowing golden bulbs
      const hemiLight = new THREE.HemisphereLight(0xf9fcff, 0xd8e6f0, 1.16);
      hemiLight.position.set(0, 16, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff9ee, 1.7);
      keyLight.position.set(10.0, 15.0, 9.0);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 42;
      keyLight.shadow.camera.left = -10.5;
      keyLight.shadow.camera.right = 10.5;
      keyLight.shadow.camera.top = 10.5;
      keyLight.shadow.camera.bottom = -10.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 2.5;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc2e9fa, 0.9);
      rimLight.position.set(-10.0, 7.5, -9.0);
      scene.add(rimLight);

      const fillLight = new THREE.DirectionalLight(0xf6fbf5, 0.52);
      fillLight.position.set(-6.0, 4.5, 9.5);
      scene.add(fillLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // 1-Stud Blueprint Drafting Mat with 10 Labeled Sea Kelp & Seaweed Bays
      const floorTex = createKelpBlueprintMat(maxAniso);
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

      // Build 10-Model Blocky Sea Kelp & Seaweed Pack Rig
      const rig = buildBlockySeaKelpPackRig();
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: KelpPackCameraPreset) => {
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

      // Click-to-isolate flora family raycasting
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
          const pid = meshHit.object.userData.partId as KelpPackPartId;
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
            turntableAngle += dt * 0.34 * st.animSpeed;
          }
        }

        currentExplode = THREE.MathUtils.damp(currentExplode, st.explodeAmount, 7.5, dt);
        if (Math.abs(currentExplode - st.explodeAmount) < 0.0005) {
          currentExplode = st.explodeAmount;
        }

        const motionBlend = 1 - currentExplode * 0.65;
        const dampRate = 7.4;

        // 1. Pack-level exhibition turntable rotation
        if (st.animationMode !== 'turntable') {
          turntableAngle = THREE.MathUtils.damp(turntableAngle, 0, 5.2, dt);
        }
        rig.exportRoot.rotation.y = turntableAngle;
        draftingFloor.rotation.z = turntableAngle;

        // 2. Fluid underwater sway across all kelp stalks, seaweed bushes, ribbon seagrass & dulse fans
        for (const fj of rig.floraJoints) {
          let swayX = 0;
          let swayZ = 0;

          if (st.animationMode === 'current' || st.animationMode === 'turntable') {
            const amp = (st.animationMode === 'turntable' ? 0.045 : 0.068) * fj.swayScale;
            const phase = animTime * 1.65 - fj.segIndex * 0.42 + fj.phase;
            const segWeight = 0.55 + fj.segIndex * 0.14;
            swayZ = Math.sin(phase) * amp * segWeight * motionBlend;
            swayX = Math.cos(phase * 0.85) * (amp * 0.65) * segWeight * motionBlend;
          } else if (st.animationMode === 'surge') {
            const surgePhase =
              animTime * 2.35 - (fj.gridX * 0.38 + fj.gridZ * 0.32) - fj.segIndex * 0.38;
            const amp = 0.115 * fj.swayScale;
            const segWeight = 0.6 + fj.segIndex * 0.18;
            swayZ = (Math.sin(surgePhase) * amp + amp * 0.25) * segWeight * motionBlend;
            swayX = Math.cos(surgePhase * 0.85) * (amp * 0.6) * segWeight * motionBlend;
          }

          fj.pivot.rotation.x = THREE.MathUtils.damp(fj.pivot.rotation.x, fj.restRotX + swayX, dampRate, dt);
          fj.pivot.rotation.z = THREE.MathUtils.damp(fj.pivot.rotation.z, fj.restRotZ + swayZ, dampRate, dt);
        }

        // 3. Soft bioluminescent pulse on Glowing Bulb Kelp lanterns
        for (const bp of rig.bulbPulses) {
          const targetEmissive =
            st.animationMode === 'static'
              ? bp.baseEmissive
              : bp.baseEmissive + Math.sin(animTime * 2.1 + bp.phase) * 0.26;
          bp.material.emissiveIntensity = THREE.MathUtils.damp(
            bp.material.emissiveIntensity,
            targetEmissive,
            6.0,
            dt
          );
        }

        // 4. Exploded Pack Separation & Dashed Blueprint Guides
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

        // 5. Damped Camera Presets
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
              src={KELP_REFERENCE_SHEET_URL}
              alt="Blocky Sea Kelp and Seaweed Master Model Sheet Reference"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#EEF4F9] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 10-model Blocky Sea Kelp & Seaweed Pack.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Blocky Sea Kelp and Seaweed 10-Model Pack Viewport"
      />
    );
  }
);
