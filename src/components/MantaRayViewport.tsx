import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGiantMantaRayRig, type MantaRayRig } from '../mantaray/geometryBuilder';
import { exportMantaRayGLB, exportMantaRayOBJ } from '../mantaray/exporters';
import {
  MANTA_RAY_REFERENCE_SHEET_URL,
  type FocusedMantaRayPart,
  type MantaRayAnimMode,
  type MantaRayCameraPreset,
  type MantaRayExportTarget,
  type MantaRayMeshStats,
  type MantaRayPartId,
} from '../mantaray/types';

export interface MantaRayViewportHandle {
  exportGLB: (target?: MantaRayExportTarget) => Promise<string>;
  exportOBJ: (target?: MantaRayExportTarget) => string;
  resetCamera: () => void;
}

interface MantaRayViewportProps {
  animationMode: MantaRayAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedMantaRayPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: MantaRayCameraPreset; rev: number };
  onSelectPart: (part: FocusedMantaRayPart) => void;
  onStatsReady: (stats: MantaRayMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  MantaRayCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [7.6, 5.4, 7.8], target: [0, 2.05, -0.35] },
  side: { pos: [12.4, 2.55, -0.45], target: [0, 2.1, -0.45] },
  front: { pos: [0.02, 2.55, 11.4], target: [0, 2.15, 0.35] },
  back: { pos: [0.02, 2.95, -12.4], target: [0, 2.15, -0.45] },
  top: { pos: [0.02, 14.2, 0.25], target: [0, 2.0, -0.45] },
  bottom: { pos: [0.02, -10.8, 0.25], target: [0, 1.9, -0.35] },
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

/** Bright oceanic blueprint drafting mat calibrated to the ~64-stud wingspan */
function createMantaBlueprintMat(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EEF4F9';
  ctx.fillRect(0, 0, size, size);

  // Minor 1-stud blueprint grid (32px)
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

  // Major 4-stud divisions (128px)
  ctx.strokeStyle = '#C2D5E6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= size; i += 128) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  const cx = size / 2;
  const cy = size / 2;

  // Crosshair axes
  ctx.strokeStyle = '#96B2CB';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, 56);
  ctx.lineTo(cx, size - 56);
  ctx.moveTo(56, cy);
  ctx.lineTo(size - 56, cy);
  ctx.stroke();

  // Concentric ~64-stud wingspan reference rings
  const outerR = 365;
  const innerR = 215;
  ctx.strokeStyle = '#AFC6DC';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 7]);
  ctx.strokeStyle = '#C0D4E5';
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#627E9B';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FRONT · HEAD', cx, cy + outerR + 34);
  ctx.fillText('BACK · TAIL', cx, cy - outerR - 34);
  ctx.fillText('WING L (+32 STUDS)', cx + outerR + 40, cy - 22);
  ctx.fillText('WING R (-32 STUDS)', cx - outerR - 40, cy - 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createMantaContactShadow(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Soft diamond-wing shadow silhouette
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(1.15, 0.78);
  const grad = ctx.createRadialGradient(0, 0, 18, 0, 0, size * 0.42);
  grad.addColorStop(0, 'rgba(22, 42, 66, 0.28)');
  grad.addColorStop(0.55, 'rgba(30, 56, 84, 0.12)');
  grad.addColorStop(1, 'rgba(30, 56, 84, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.44, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const MantaRayViewport = forwardRef<MantaRayViewportHandle, MantaRayViewportProps>(
  function MantaRayViewport(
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
      rig: MantaRayRig | null;
      draftingFloor: THREE.Mesh | null;
      contactShadow: THREE.Mesh | null;
      setCameraPreset: (preset: MantaRayCameraPreset) => void;
    }>({
      rig: null,
      draftingFloor: null,
      contactShadow: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: MantaRayExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Giant Manta Ray 3D model is not ready yet.');
          const node =
            target === 'head'
              ? rig.headExportRoot
              : target === 'wings'
                ? rig.wingsExportRoot
                : rig.exportRoot;
          return exportMantaRayGLB(node, target);
        },
        exportOBJ: (target: MantaRayExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Giant Manta Ray 3D model is not ready yet.');
          const node =
            target === 'head'
              ? rig.headExportRoot
              : target === 'wings'
                ? rig.wingsExportRoot
                : rig.exportRoot;
          return exportMantaRayOBJ(node, target);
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
      const partIds: MantaRayPartId[] = ['body', 'head', 'wings', 'gills', 'tail'];
      for (const pid of partIds) {
        const isSelected = focusedPart === 'all' || focusedPart === pid;
        for (const mat of rig.partMaterials[pid]) {
          mat.transparent = !isSelected;
          mat.opacity = isSelected ? 1.0 : 0.16;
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
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EEF4F9');
      scene.fog = new THREE.Fog('#EEF4F9', 24, 52);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.52;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.6;
      controls.maxDistance = 28;
      // Full vertical orbit underneath so users can inspect the ventral gill slits & belly markings!
      controls.maxPolarAngle = Math.PI * 0.96;
      controls.update();

      // Balanced studio 3-point rig + bright underside bounce light for Bottom View ventral inspection
      const hemiLight = new THREE.HemisphereLight(0xf6faff, 0xd4e2f0, 1.18);
      hemiLight.position.set(0, 16, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.72);
      keyLight.position.set(8.5, 13.0, 8.0);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 36;
      keyLight.shadow.camera.left = -8.5;
      keyLight.shadow.camera.right = 8.5;
      keyLight.shadow.camera.top = 8.5;
      keyLight.shadow.camera.bottom = -8.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xcbe8f8, 0.92);
      rimLight.position.set(-9.0, 6.0, -8.5);
      scene.add(rimLight);

      const ventralFill = new THREE.DirectionalLight(0xf4f9ff, 0.85);
      ventralFill.position.set(1.5, -10.5, 2.5);
      scene.add(ventralFill);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Blueprint Drafting Floor (automatically hides when orbiting below y = 0 for Bottom View!)
      const floorTex = createMantaBlueprintMat(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(28, 28);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.94,
        metalness: 0.0,
        transparent: true,
        opacity: 1,
      });
      const draftingFloor = new THREE.Mesh(floorGeo, floorMat);
      draftingFloor.rotation.x = -Math.PI / 2;
      draftingFloor.position.y = 0;
      draftingFloor.receiveShadow = true;
      scene.add(draftingFloor);

      // Soft Contact Shadow beneath the hovering manta
      const shadowTex = createMantaContactShadow();
      const shadowGeo = new THREE.PlaneGeometry(11.5, 9.5);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0, 0.025, -0.35);
      scene.add(contactShadow);

      // Build Detailed Giant Manta Ray Rig
      const rig = buildGiantMantaRayRig(maxAniso);
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: MantaRayCameraPreset) => {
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
        contactShadow,
        setCameraPreset,
      };

      callbacksRef.current.onStatsReady(rig.stats);

      // Click-to-isolate part raycasting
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
          const pid = meshHit.object.userData.partId as MantaRayPartId;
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
        }

        currentExplode = THREE.MathUtils.damp(currentExplode, st.explodeAmount, 7.5, dt);
        if (Math.abs(currentExplode - st.explodeAmount) < 0.0005) {
          currentExplode = st.explodeAmount;
        }

        const p = rig.pivots;
        const motionBlend = 1 - currentExplode * 0.78;
        const dampRate = 7.2;

        // 1. Body buoyancy, banking roll, pitch & yaw
        let targetBodyY = 2.05;
        let targetPitch = 0;
        let targetRoll = 0;
        let targetYaw = 0;
        let targetJawOpen = 0;
        let lobeSpread = 0;
        let lobePitchDelta = 0;

        if (st.animationMode === 'glide') {
          const w = animTime * 1.65;
          targetBodyY = 2.08 + Math.sin(w - 0.55) * 0.16 * motionBlend;
          targetPitch = Math.cos(w - 0.55) * 0.045 * motionBlend;
          targetRoll = Math.sin(w * 0.45) * 0.03 * motionBlend;
          targetJawOpen = (Math.sin(w * 0.5) * 0.5 + 0.5) * 0.06 * motionBlend;
          lobeSpread = Math.sin(w * 0.6) * 0.04 * motionBlend;
        } else if (st.animationMode === 'bank') {
          const w = animTime * 1.45;
          const bankWave = Math.sin(w * 0.62);
          targetBodyY = 2.12 + Math.sin(w * 1.2) * 0.14 * motionBlend;
          targetPitch = Math.sin(w * 1.2 + 0.5) * 0.06 * motionBlend;
          targetRoll = bankWave * 0.34 * motionBlend;
          targetYaw = -bankWave * 0.18 * motionBlend;
          lobeSpread = Math.abs(bankWave) * 0.06 * motionBlend;
        } else if (st.animationMode === 'feed') {
          const w = animTime * 1.85;
          targetBodyY = 2.10 + Math.sin(w * 0.85) * 0.10 * motionBlend;
          targetPitch = -0.06 * motionBlend + Math.sin(w * 0.85) * 0.03 * motionBlend;
          // Open mouth wide & unfurl cephalic lobes outward to funnel plankton!
          targetJawOpen = (0.34 + Math.sin(w * 1.1) * 0.07) * motionBlend;
          lobeSpread = (0.28 + Math.sin(w * 1.1) * 0.06) * motionBlend;
          lobePitchDelta = -0.10 * motionBlend;
        }

        rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, targetBodyY, dampRate, dt);
        rig.exportRoot.rotation.x = THREE.MathUtils.damp(rig.exportRoot.rotation.x, targetPitch, dampRate, dt);
        rig.exportRoot.rotation.z = THREE.MathUtils.damp(rig.exportRoot.rotation.z, targetRoll, dampRate, dt);
        rig.exportRoot.rotation.y = THREE.MathUtils.damp(rig.exportRoot.rotation.y, targetYaw, dampRate, dt);

        // Lower jaw & twin 2-segment cephalic lobe articulation
        p.lowerJawPivot.rotation.x = THREE.MathUtils.damp(p.lowerJawPivot.rotation.x, targetJawOpen, dampRate, dt);
        for (const lobe of p.cephalicLobes) {
          const targetBaseYaw = lobe.restBaseYaw + lobe.side * lobeSpread;
          const targetBasePitch = lobe.restBasePitch + lobePitchDelta;
          const targetTipYaw = lobe.restTipYaw + lobe.side * lobeSpread * 0.65;
          const targetTipPitch = lobe.restTipPitch + lobePitchDelta * 0.5;

          lobe.basePivot.rotation.y = THREE.MathUtils.damp(lobe.basePivot.rotation.y, targetBaseYaw, dampRate, dt);
          lobe.basePivot.rotation.x = THREE.MathUtils.damp(lobe.basePivot.rotation.x, targetBasePitch, dampRate, dt);
          lobe.tipPivot.rotation.y = THREE.MathUtils.damp(lobe.tipPivot.rotation.y, targetTipYaw, dampRate, dt);
          lobe.tipPivot.rotation.x = THREE.MathUtils.damp(lobe.tipPivot.rotation.x, targetTipPitch, dampRate, dt);
        }

        // 2. Traveling Oceanic Wave across both 4-segment Pectoral Wings!
        const allWingJoints = [...p.leftWingJoints, ...p.rightWingJoints];
        for (const wj of allWingJoints) {
          let flapDelta = 0;
          let sweepDelta = 0;
          const segScale = 0.72 + wj.segIndex * 0.16;

          if (st.animationMode === 'glide') {
            const phase = animTime * 1.65 - wj.segIndex * 0.68;
            flapDelta = Math.sin(phase) * 0.165 * segScale * motionBlend;
            sweepDelta = Math.cos(phase) * 0.025 * motionBlend;
          } else if (st.animationMode === 'bank') {
            const phase = animTime * 1.45 - wj.segIndex * 0.62;
            const bankBias = Math.sin(animTime * 0.9) * wj.side * 0.055;
            flapDelta = (Math.sin(phase) * 0.14 * segScale + bankBias) * motionBlend;
            sweepDelta = Math.cos(phase) * 0.03 * motionBlend;
          } else if (st.animationMode === 'feed') {
            const phase = animTime * 1.85 - wj.segIndex * 0.64;
            flapDelta = Math.sin(phase) * 0.115 * segScale * motionBlend;
            sweepDelta = Math.cos(phase) * 0.018 * motionBlend;
          }

          // For Left (+1): +Z lifts UP. For Right (-1): -Z lifts UP.
          const targetZ = wj.restRotZ + wj.side * flapDelta;
          const targetY = wj.restRotY - wj.side * sweepDelta;
          wj.pivot.rotation.z = THREE.MathUtils.damp(wj.pivot.rotation.z, targetZ, dampRate, dt);
          wj.pivot.rotation.y = THREE.MathUtils.damp(wj.pivot.rotation.y, targetY, dampRate, dt);
        }

        // 3. Fluid Trailing Wave along the 9-Segment Articulated Whip Tail
        for (const tj of p.tailJoints) {
          let dPitch = 0;
          let dYaw = 0;
          const tipWeight = 0.45 + (tj.segIndex / 8) * 0.85;

          if (st.animationMode === 'glide') {
            dPitch = Math.sin(animTime * 1.65 - tj.segIndex * 0.46) * 0.065 * tipWeight * motionBlend;
            dYaw = Math.sin(animTime * 1.15 - tj.segIndex * 0.42) * 0.048 * tipWeight * motionBlend;
          } else if (st.animationMode === 'bank') {
            const turnCurve = Math.sin(animTime * 0.9 - tj.segIndex * 0.28) * 0.105 * tipWeight;
            dPitch = Math.sin(animTime * 1.45 - tj.segIndex * 0.48) * 0.055 * tipWeight * motionBlend;
            dYaw = turnCurve * motionBlend;
          } else if (st.animationMode === 'feed') {
            dPitch = Math.sin(animTime * 1.85 - tj.segIndex * 0.44) * 0.048 * tipWeight * motionBlend;
            dYaw = Math.cos(animTime * 1.25 - tj.segIndex * 0.40) * 0.036 * tipWeight * motionBlend;
          }

          tj.pivot.rotation.x = THREE.MathUtils.damp(tj.pivot.rotation.x, tj.restRotX + dPitch, dampRate, dt);
          tj.pivot.rotation.y = THREE.MathUtils.damp(tj.pivot.rotation.y, tj.restRotY + dYaw, dampRate, dt);
        }

        // 4. Exploded View Separation & Blueprint Guide Lines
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

        // Automatically hide floor & contact shadow when orbiting underneath for Bottom View!
        const aboveFloor = camera.position.y > 0.15;
        draftingFloor.visible = st.showGrid && aboveFloor;
        contactShadow.visible = aboveFloor;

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
        shadowTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        envRT.dispose();
        renderer.dispose();
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#EEF4F9] p-8">
          <div className="max-w-lg w-full bg-white border border-[#D5E0EA] rounded-xl p-6 text-center shadow-sm">
            <img
              src={MANTA_RAY_REFERENCE_SHEET_URL}
              alt="Giant Manta Ray Master Model Sheet Reference"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#EEF4F9] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 3D Giant Manta Ray mesh.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Giant Manta Ray Mesh Viewport"
      />
    );
  }
);
