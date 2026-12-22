import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGiantLeviathanRig, type LeviathanRig } from '../leviathan/geometryBuilder';
import { exportLeviathanGLB, exportLeviathanOBJ } from '../leviathan/exporters';
import {
  LEVIATHAN_REFERENCE_SHEET_URL,
  type FocusedLeviathanPart,
  type LeviathanAnimMode,
  type LeviathanCameraPreset,
  type LeviathanExportTarget,
  type LeviathanMeshStats,
  type LeviathanPartId,
} from '../leviathan/types';

export interface LeviathanViewportHandle {
  exportGLB: (target?: LeviathanExportTarget) => Promise<string>;
  exportOBJ: (target?: LeviathanExportTarget) => string;
  resetCamera: () => void;
}

interface LeviathanViewportProps {
  animationMode: LeviathanAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedLeviathanPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: LeviathanCameraPreset; rev: number };
  onSelectPart: (part: FocusedLeviathanPart) => void;
  onStatsReady: (stats: LeviathanMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  LeviathanCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [9.8, 5.4, 9.6], target: [0, 2.45, 0.25] },
  side: { pos: [17.8, 2.8, -0.15], target: [0, 2.55, -0.15] },
  front: { pos: [0.02, 2.9, 13.8], target: [0, 2.65, 2.2] },
  back: { pos: [0.02, 3.3, -14.4], target: [0, 2.55, -1.2] },
  top: { pos: [0.02, 18.8, 0.1], target: [0, 2.5, -0.15] },
  bottom: { pos: [0.02, -14.2, 0.1], target: [0, 2.4, -0.15] },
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

/** Bright oceanic fossil blueprint drafting mat calibrated to the ~96-stud serpentine skeleton */
function createLeviathanBlueprintMat(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EEF4F9';
  ctx.fillRect(0, 0, size, size);

  // Minor grid lines (32px)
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

  // Major divisions (128px)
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

  // Spine centerline & cross axes
  ctx.strokeStyle = '#96B2CB';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, 56);
  ctx.lineTo(cx, size - 56);
  ctx.moveTo(56, cy);
  ctx.lineTo(size - 56, cy);
  ctx.stroke();

  // Longitudinal fossil survey frame
  ctx.strokeStyle = '#AFC6DC';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - 190, cy - 390, 380, 780);

  ctx.setLineDash([8, 7]);
  ctx.strokeStyle = '#C0D4E5';
  ctx.beginPath();
  ctx.arc(cx, cy, 320, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#627E9B';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FRONT · SKULL', cx, cy + 422);
  ctx.fillText('AFT · CAUDAL TAIL', cx, cy - 422);
  ctx.fillText('LENGTH ~96 STUDS', cx + 275, cy - 22);
  ctx.fillText('ABYSSAL REMAINS', cx - 275, cy - 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createLeviathanContactShadow(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(0.46, 1.18);
  const grad = ctx.createRadialGradient(0, 0, 20, 0, 0, size * 0.42);
  grad.addColorStop(0, 'rgba(30, 42, 54, 0.28)');
  grad.addColorStop(0.55, 'rgba(30, 48, 66, 0.12)');
  grad.addColorStop(1, 'rgba(30, 48, 66, 0)');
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

export const LeviathanViewport = forwardRef<LeviathanViewportHandle, LeviathanViewportProps>(
  function LeviathanViewport(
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
      rig: LeviathanRig | null;
      draftingFloor: THREE.Mesh | null;
      contactShadow: THREE.Mesh | null;
      setCameraPreset: (preset: LeviathanCameraPreset) => void;
    }>({
      rig: null,
      draftingFloor: null,
      contactShadow: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: LeviathanExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Giant Leviathan Skeleton 3D model is not ready yet.');
          const node =
            target === 'skull'
              ? rig.skullExportRoot
              : target === 'ribcage'
                ? rig.ribcageExportRoot
                : rig.exportRoot;
          return exportLeviathanGLB(node, target);
        },
        exportOBJ: (target: LeviathanExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Giant Leviathan Skeleton 3D model is not ready yet.');
          const node =
            target === 'skull'
              ? rig.skullExportRoot
              : target === 'ribcage'
                ? rig.ribcageExportRoot
                : rig.exportRoot;
          return exportLeviathanOBJ(node, target);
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
      const partIds: LeviathanPartId[] = ['skull', 'ribcage', 'tail', 'coral', 'foliage'];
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
      scene.fog = new THREE.Fog('#EEF4F9', 30, 68);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.48;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 140);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 4.2;
      controls.maxDistance = 36;
      // Full vertical orbit underneath for Bottom View inspection of hollow jaw & ventral spine!
      controls.maxPolarAngle = Math.PI * 0.96;
      controls.update();

      // Balanced warm/cool studio lighting + upward ventral bounce for hollow ribcage & skull underside
      const hemiLight = new THREE.HemisphereLight(0xf8fbff, 0xd4e2ee, 1.15);
      hemiLight.position.set(0, 18, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff7e8, 1.78);
      keyLight.position.set(10.5, 15.0, 9.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 42;
      keyLight.shadow.camera.left = -11;
      keyLight.shadow.camera.right = 11;
      keyLight.shadow.camera.top = 11;
      keyLight.shadow.camera.bottom = -11;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc2e6f6, 0.94);
      rimLight.position.set(-10.5, 7.0, -9.5);
      scene.add(rimLight);

      const ventralFill = new THREE.DirectionalLight(0xf4f9ff, 0.80);
      ventralFill.position.set(2.0, -11.5, 3.0);
      scene.add(ventralFill);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Blueprint Drafting Floor (hides automatically when orbiting below y = 0 for Bottom View!)
      const floorTex = createLeviathanBlueprintMat(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(34, 34);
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

      // Elongated soft contact shadow under the giant remains
      const shadowTex = createLeviathanContactShadow();
      const shadowGeo = new THREE.PlaneGeometry(11.5, 16.5);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0, 0.025, 0.15);
      scene.add(contactShadow);

      // Build Detailed Giant Leviathan Skeleton Rig
      const rig = buildGiantLeviathanRig(maxAniso);
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: LeviathanCameraPreset) => {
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

      // Click-to-isolate raycasting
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
          const pid = meshHit.object.userData.partId as LeviathanPartId;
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

        // 1. Body pose & hinged mandible articulation
        let targetBodyY = 2.48;
        let targetPitch = 0;
        let targetRoll = 0;
        let targetYaw = 0;
        let targetJaw = p.restJawPitch;

        if (st.animationMode === 'current') {
          // Resting abyssal remains with very gentle buoyancy hum
          targetBodyY = 2.48 + Math.sin(animTime * 0.85) * 0.03 * motionBlend;
          targetJaw = p.restJawPitch + Math.sin(animTime * 0.9) * 0.025 * motionBlend;
        } else if (st.animationMode === 'drift') {
          // Ethereal undulating skeletal drift through deep ocean currents
          const w = animTime * 1.25;
          targetBodyY = 2.54 + Math.sin(w) * 0.16 * motionBlend;
          targetPitch = Math.cos(w) * 0.045 * motionBlend;
          targetRoll = Math.sin(w * 0.6) * 0.065 * motionBlend;
          targetYaw = Math.sin(w * 0.55) * 0.07 * motionBlend;
          targetJaw = p.restJawPitch + (Math.sin(w * 0.9) * 0.10 + 0.06) * motionBlend;
        } else if (st.animationMode === 'jaw') {
          // Dramatic jaw hinge cycle & cranial tilt to showcase teeth & mandible
          const w = animTime * 1.95;
          const snap = Math.pow(Math.sin(w) * 0.5 + 0.5, 1.5);
          targetBodyY = 2.52 + Math.sin(w) * 0.07 * motionBlend;
          targetPitch = -0.05 * snap * motionBlend;
          targetJaw = (0.08 + snap * 0.52) * motionBlend + p.restJawPitch * (1 - motionBlend);
        }

        rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, targetBodyY, dampRate, dt);
        rig.exportRoot.rotation.x = THREE.MathUtils.damp(rig.exportRoot.rotation.x, targetPitch, dampRate, dt);
        rig.exportRoot.rotation.z = THREE.MathUtils.damp(rig.exportRoot.rotation.z, targetRoll, dampRate, dt);
        rig.exportRoot.rotation.y = THREE.MathUtils.damp(rig.exportRoot.rotation.y, targetYaw, dampRate, dt);
        p.jawPivot.rotation.x = THREE.MathUtils.damp(p.jawPivot.rotation.x, targetJaw, dampRate, dt);

        // 2. Serpentine 18-Vertebra Caudal Tail Spine Undulation
        for (const tj of p.tailJoints) {
          let dPitch = 0;
          let dYaw = 0;
          const tipWeight = 0.25 + (tj.segIndex / 17) * 0.95;

          if (st.animationMode === 'current') {
            dYaw = Math.sin(animTime * 0.9 - tj.segIndex * 0.28) * 0.014 * tipWeight * motionBlend;
            dPitch = Math.cos(animTime * 0.75 - tj.segIndex * 0.26) * 0.008 * tipWeight * motionBlend;
          } else if (st.animationMode === 'drift') {
            dYaw = Math.sin(animTime * 1.45 - tj.segIndex * 0.34) * 0.072 * tipWeight * motionBlend;
            dPitch = Math.sin(animTime * 1.25 - tj.segIndex * 0.30) * 0.042 * tipWeight * motionBlend;
          } else if (st.animationMode === 'jaw') {
            dYaw = Math.sin(animTime * 1.8 - tj.segIndex * 0.32) * 0.048 * tipWeight * motionBlend;
            dPitch = Math.cos(animTime * 1.6 - tj.segIndex * 0.28) * 0.025 * tipWeight * motionBlend;
          }

          tj.pivot.rotation.x = THREE.MathUtils.damp(tj.pivot.rotation.x, tj.restRotX + dPitch, dampRate, dt);
          tj.pivot.rotation.y = THREE.MathUtils.damp(tj.pivot.rotation.y, tj.restRotY + dYaw, dampRate, dt);
        }

        // 3. Fluid Abyssal Current Sway along all 7 Hanging Kelp Strands
        for (const kj of p.kelpJoints) {
          let swayX = 0;
          let swayZ = 0;
          if (st.animationMode !== 'static') {
            const amp = st.animationMode === 'drift' ? 0.14 : 0.11;
            const phase = animTime * 1.55 - kj.segIndex * 0.55 + kj.strandIndex * 0.9;
            const segWeight = 0.55 + kj.segIndex * 0.18;
            swayZ = Math.sin(phase) * amp * segWeight * motionBlend;
            swayX = Math.cos(phase * 0.8) * (amp * 0.65) * segWeight * motionBlend;
          }
          kj.pivot.rotation.x = THREE.MathUtils.damp(kj.pivot.rotation.x, kj.restRotX + swayX, dampRate, dt);
          kj.pivot.rotation.z = THREE.MathUtils.damp(kj.pivot.rotation.z, kj.restRotZ + swayZ, dampRate, dt);
        }

        // 4. Micro-sway on Reef Coral tips
        for (const cc of p.coralClusters) {
          let micro = 0;
          if (st.animationMode !== 'static') {
            micro = Math.sin(animTime * 1.2 + cc.phase) * 0.015 * motionBlend;
          }
          cc.group.rotation.z = THREE.MathUtils.damp(cc.group.rotation.z, cc.restRotZ + micro, dampRate, dt);
        }

        // 5. Exploded View Separation & Dashed Blueprint Guides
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

        // 6. Damped Camera Presets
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

        // Hide floor & contact shadow cleanly when orbiting underneath for Bottom View!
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
              src={LEVIATHAN_REFERENCE_SHEET_URL}
              alt="Giant Leviathan Skeleton Master Model Sheet Reference"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#EEF4F9] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 3D Giant Leviathan Skeleton mesh.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Giant Leviathan Skeleton Mesh Viewport"
      />
    );
  }
);
