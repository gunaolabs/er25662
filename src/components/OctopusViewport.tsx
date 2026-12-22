import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildGiantOctopusRig, type OctopusRig } from '../octopus/geometryBuilder';
import { exportOctopusGLB, exportOctopusOBJ } from '../octopus/exporters';
import {
  OCTOPUS_REFERENCE_SHEET_URL,
  type FocusedOctopusPart,
  type OctopusAnimMode,
  type OctopusCameraPreset,
  type OctopusMeshStats,
  type OctopusPartId,
} from '../octopus/types';

export interface OctopusViewportHandle {
  exportGLB: () => Promise<string>;
  exportOBJ: () => string;
  resetCamera: () => void;
}

interface OctopusViewportProps {
  animationMode: OctopusAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedOctopusPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: OctopusCameraPreset; rev: number };
  onSelectPart: (part: FocusedOctopusPart) => void;
  onStatsReady: (stats: OctopusMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  OctopusCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [5.6, 3.8, 6.2], target: [0, 1.55, -0.15] },
  side: { pos: [9.8, 2.05, -0.1], target: [0, 1.65, -0.25] },
  front: { pos: [0.02, 2.0, 9.8], target: [0, 1.6, 0] },
  back: { pos: [0.02, 2.05, -10.0], target: [0, 1.65, -0.2] },
  top: { pos: [0.02, 11.2, 0.35], target: [0, 1.2, -0.15] },
  bottom: { pos: [0.02, -9.4, 0.35], target: [0, 0.9, 0.1] },
};

// Reusable vectors for zero-GC render loop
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

/** Procedural bright blueprint drafting floor (matching Giant Octopus Master Model Sheet) */
function createOctopusBlueprintMat(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EEF4F9';
  ctx.fillRect(0, 0, size, size);

  // Minor stud drafting grid (32px)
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

  // Major blueprint divisions (128px)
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
  ctx.strokeStyle = '#99B5CE';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, 64);
  ctx.lineTo(cx, size - 64);
  ctx.moveTo(64, cy);
  ctx.lineTo(size - 64, cy);
  ctx.stroke();

  // Concentric 56-stud reference circles
  const outerR = 320;
  const innerR = 190;
  ctx.strokeStyle = '#B2C8DD';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([7, 7]);
  ctx.strokeStyle = '#C0D4E5';
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 8-arm radial reference ticks (every 45° + 22.5° arm axes)
  for (let deg = 0; deg < 360; deg += 22.5) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 45 === 0;
    ctx.strokeStyle = isMajor ? '#88A6C2' : '#B8CDE0';
    ctx.lineWidth = isMajor ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (outerR - (isMajor ? 16 : 8)), cy + Math.sin(rad) * (outerR - (isMajor ? 16 : 8)));
    ctx.lineTo(cx + Math.cos(rad) * (outerR + 4), cy + Math.sin(rad) * (outerR + 4));
    ctx.stroke();
  }

  ctx.fillStyle = '#6A86A2';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FRONT', cx, cy + outerR + 34);
  ctx.fillText('BACK', cx, cy - outerR - 34);
  ctx.fillText('SIDE R', cx + outerR + 50, cy);
  ctx.fillText('SIDE L', cx - outerR - 50, cy);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createRadialContactShadow(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.46);
  grad.addColorStop(0, 'rgba(42, 24, 22, 0.32)');
  grad.addColorStop(0.55, 'rgba(30, 56, 84, 0.14)');
  grad.addColorStop(1, 'rgba(30, 56, 84, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const OctopusViewport = forwardRef<OctopusViewportHandle, OctopusViewportProps>(
  function OctopusViewport(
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
      rig: OctopusRig | null;
      draftingFloor: THREE.Mesh | null;
      contactShadow: THREE.Mesh | null;
      setCameraPreset: (preset: OctopusCameraPreset) => void;
    }>({
      rig: null,
      draftingFloor: null,
      contactShadow: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async () => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Octopus 3D model is not ready yet.');
          return exportOctopusGLB(rig.exportRoot);
        },
        exportOBJ: () => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Octopus 3D model is not ready yet.');
          return exportOctopusOBJ(rig.exportRoot);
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
      const partIds: OctopusPartId[] = ['mantle', 'eyes', 'mouth', 'tentacles', 'suckers'];
      for (const pid of partIds) {
        const isSelected = focusedPart === 'all' || focusedPart === pid;
        for (const mat of rig.partMaterials[pid]) {
          mat.transparent = !isSelected;
          mat.opacity = isSelected ? 1.0 : 0.18;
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
      scene.fog = new THREE.Fog('#EEF4F9', 20, 44);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.48;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.2;
      controls.maxDistance = 22;
      // Allow full 360° vertical orbit underneath so users can inspect the built 3D ventral mouth & suction cups!
      controls.maxPolarAngle = Math.PI * 0.96;
      controls.update();

      // Balanced 3-point bright blueprint drafting lighting + soft underside bounce so the Bottom View mouth shines clearly!
      const hemiLight = new THREE.HemisphereLight(0xf6faff, 0xd8e3ee, 1.15);
      hemiLight.position.set(0, 14, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.72);
      keyLight.position.set(7.5, 11.5, 7.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      keyLight.shadow.camera.left = -7.5;
      keyLight.shadow.camera.right = 7.5;
      keyLight.shadow.camera.top = 7.5;
      keyLight.shadow.camera.bottom = -7.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xcbe8f8, 0.85);
      rimLight.position.set(-7.5, 5.5, -7.5);
      scene.add(rimLight);

      // Gentle upward fill light specifically illuminating the built 3D ventral mouth & suction cups from below
      const ventralFill = new THREE.DirectionalLight(0xfdf8ef, 0.65);
      ventralFill.position.set(2.0, -9.0, 2.5);
      scene.add(ventralFill);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Blueprint Drafting Floor (fades out gracefully when orbiting below y = 0 for Bottom View!)
      const floorTex = createOctopusBlueprintMat(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(24, 24);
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

      // Grounding Contact Shadow (also hides when camera inspects from underneath)
      const shadowTex = createRadialContactShadow();
      const shadowGeo = new THREE.PlaneGeometry(8.8, 8.8);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0, 0.025, 0);
      scene.add(contactShadow);

      // Build Pure Solid-Color Blocky Giant Octopus Rig (ZERO image textures!)
      const rig = buildGiantOctopusRig();
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: OctopusCameraPreset) => {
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

      // Pointer click-to-inspect parts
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
          const pid = meshHit.object.userData.partId as OctopusPartId;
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
        const motionBlend = 1 - currentExplode * 0.72;
        const dampRate = 8.0;

        // 1. Mantle breathing, siphon pulse, and ventral beak subtle motion
        let targetBodyY = 0.62;
        let targetMantlePitch = -0.56;
        let targetMantleScale = 1.0;
        let targetBeakAngle = 0.0;

        if (st.animationMode === 'drift') {
          const w = animTime * 1.9;
          targetBodyY = 0.68 + Math.sin(w) * 0.12 * motionBlend;
          targetMantlePitch = -0.56 + Math.sin(w - 0.5) * 0.055 * motionBlend;
          targetMantleScale = 1.0 + Math.sin(w) * 0.028 * motionBlend;
          targetBeakAngle = (Math.sin(w * 1.2) * 0.5 + 0.5) * 0.12 * motionBlend;
        } else if (st.animationMode === 'wave') {
          const w = animTime * 2.5;
          targetBodyY = 0.7 + Math.sin(w * 0.8) * 0.1 * motionBlend;
          targetMantlePitch = -0.56 + Math.sin(w) * 0.07 * motionBlend;
          targetMantleScale = 1.0 + Math.sin(w * 0.9) * 0.035 * motionBlend;
          targetBeakAngle = (Math.sin(w) * 0.5 + 0.5) * 0.16 * motionBlend;
        } else if (st.animationMode === 'curl') {
          const w = animTime * 2.1;
          const pulse = Math.sin(w) * 0.5 + 0.5;
          targetBodyY = 0.65 + pulse * 0.24 * motionBlend;
          targetMantlePitch = -0.52 - pulse * 0.14 * motionBlend;
          targetMantleScale = 1.0 + pulse * 0.045 * motionBlend;
          targetBeakAngle = pulse * 0.22 * motionBlend;
        }

        rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, targetBodyY, dampRate, dt);
        p.mantlePivot.rotation.x = THREE.MathUtils.damp(p.mantlePivot.rotation.x, targetMantlePitch, dampRate, dt);
        const curScale = THREE.MathUtils.damp(p.mantlePivot.scale.x, targetMantleScale, dampRate, dt);
        p.mantlePivot.scale.set(curScale, curScale, 1 + (curScale - 1) * 0.7);
        p.beakUpper.rotation.x = THREE.MathUtils.damp(p.beakUpper.rotation.x, targetBeakAngle, dampRate, dt);
        p.beakLower.rotation.x = THREE.MathUtils.damp(p.beakLower.rotation.x, -targetBeakAngle, dampRate, dt);

        // 2. Articulated 8-Tentacle Traveling Waves
        for (const chain of p.tentacles) {
          const armPhase = chain.armIndex * 0.785;
          for (const j of chain.joints) {
            let dPitch = 0;
            let dYaw = 0;
            const tipFactor = (j.segIndex + 1) / 10;

            if (st.animationMode === 'drift') {
              const wave = Math.sin(animTime * 1.9 + armPhase - j.segIndex * 0.42);
              dPitch = wave * 0.075 * tipFactor * motionBlend;
              dYaw = Math.cos(animTime * 1.5 + armPhase - j.segIndex * 0.35) * 0.055 * tipFactor * motionBlend;
            } else if (st.animationMode === 'wave') {
              const wave = Math.sin(animTime * 2.9 + armPhase * 1.5 - j.segIndex * 0.55);
              dPitch = wave * 0.14 * tipFactor * motionBlend;
              dYaw = Math.sin(animTime * 2.1 + armPhase - j.segIndex * 0.4) * 0.11 * tipFactor * motionBlend;
            } else if (st.animationMode === 'curl') {
              const pulse = Math.sin(animTime * 2.1 - j.segIndex * 0.22);
              dPitch = (-0.11 + pulse * 0.16) * tipFactor * motionBlend;
              dYaw = pulse * 0.14 * chain.curlSign * tipFactor * motionBlend;
            }

            j.pivot.rotation.x = THREE.MathUtils.damp(j.pivot.rotation.x, j.restRotX + dPitch, dampRate, dt);
            j.pivot.rotation.y = THREE.MathUtils.damp(j.pivot.rotation.y, j.restRotY + dYaw, dampRate, dt);
          }
        }

        // 3. Exploded View Offsets & Blueprint Guide Lines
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

        // Automatically hide floor & contact shadow when camera inspects from underneath (Bottom View!)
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
              src={OCTOPUS_REFERENCE_SHEET_URL}
              alt="Giant Octopus Master Model Sheet Reference"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#EEF4F9] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 3D Giant Octopus mesh.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Giant Octopus Blocky Mesh Viewport"
      />
    );
  }
);
