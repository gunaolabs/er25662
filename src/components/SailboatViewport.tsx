import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWoodenSailboatRig, type WoodenSailboatRig } from '../sailboat/geometryBuilder';
import { exportSailboatGLB, exportSailboatOBJ } from '../sailboat/exporters';
import {
  SAILBOAT_REFERENCE_SHEET_URL,
  type FocusedSailboatPart,
  type SailboatAnimMode,
  type SailboatCameraPreset,
  type SailboatExportTarget,
  type SailboatMeshStats,
  type SailboatPartId,
} from '../sailboat/types';

export interface SailboatViewportHandle {
  exportGLB: (target: SailboatExportTarget) => Promise<string>;
  exportOBJ: (target: SailboatExportTarget) => string;
  resetCamera: () => void;
}

interface SailboatViewportProps {
  animationMode: SailboatAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  showWaterline: boolean;
  focusedPart: FocusedSailboatPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: SailboatCameraPreset; rev: number };
  onSelectPart: (part: FocusedSailboatPart) => void;
  onStatsReady: (stats: SailboatMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  SailboatCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [-7.8, 5.1, 8.6], target: [-0.2, 2.7, 0.0] },
  side: { pos: [-0.15, 2.8, 12.8], target: [-0.15, 2.65, 0.0] },
  top: { pos: [0.05, 12.2, 0.02], target: [0.05, 1.5, 0.0] },
  cockpit: { pos: [-1.1, 3.65, 2.5], target: [0.95, 1.58, 0.05] },
  stern: { pos: [5.4, 2.8, 2.9], target: [2.5, 1.58, 0.1] },
};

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

function createSailboatBlueprintFloor(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F2F6FA';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#DCE6F0';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let i = 0; i <= size; i += 64) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  const cx = size / 2;
  const cy = size / 2;

  ctx.strokeStyle = '#BDD0E2';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 310, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#AEC4D8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, 96);
  ctx.lineTo(cx, size - 96);
  ctx.moveTo(96, cy);
  ctx.lineTo(size - 96, cy);
  ctx.stroke();

  ctx.fillStyle = '#6B8299';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BOW', 120, cy - 22);
  ctx.fillText('STERN', size - 120, cy - 22);
  ctx.fillText('PORT', cx, cy + 345);
  ctx.fillText('STARBOARD', cx, cy - 345);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createWaterSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6DB7D8';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(235, 249, 255, 0.36)';
  ctx.lineWidth = 4;
  for (let row = 0; row < 8; row++) {
    const y = row * 32 + 14;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const wy = y + Math.sin((x / size) * Math.PI * 4 + row * 0.9) * 5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  for (let i = 0; i < 16; i++) {
    const rx = (i * 47) % size;
    const ry = (i * 61) % size;
    ctx.fillRect(rx, ry, 28, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.4, 1.4);
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createContactShadow(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.45);
  grad.addColorStop(0, 'rgba(24, 38, 52, 0.3)');
  grad.addColorStop(0.6, 'rgba(24, 38, 52, 0.12)');
  grad.addColorStop(1, 'rgba(24, 38, 52, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const SailboatViewport = forwardRef<SailboatViewportHandle, SailboatViewportProps>(
  function SailboatViewport(
    {
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      showWaterline,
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
      showWaterline,
      focusedPart,
      showEdges,
      showGrid,
    });
    stateRef.current = {
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      showWaterline,
      focusedPart,
      showEdges,
      showGrid,
    };

    const callbacksRef = useRef({ onSelectPart, onStatsReady });
    callbacksRef.current = { onSelectPart, onStatsReady };

    const sceneRefs = useRef<{
      rig: WoodenSailboatRig | null;
      floor: THREE.Mesh | null;
      waterGroup: THREE.Group | null;
      setCameraPreset: (preset: SailboatCameraPreset) => void;
    }>({
      rig: null,
      floor: null,
      waterGroup: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: SailboatExportTarget) => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Wooden Sailboat 3D model is not ready yet.');
          const source = target === 'rig' ? rig.rigExportRoot : rig.exportRoot;
          return exportSailboatGLB(source, target);
        },
        exportOBJ: (target: SailboatExportTarget) => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Wooden Sailboat 3D model is not ready yet.');
          const source = target === 'rig' ? rig.rigExportRoot : rig.exportRoot;
          return exportSailboatOBJ(source, target);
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
      const floor = sceneRefs.current.floor;
      if (floor) floor.visible = showGrid;
    }, [showGrid]);

    useEffect(() => {
      const wg = sceneRefs.current.waterGroup;
      if (wg) wg.visible = showWaterline && explodeAmount < 0.08;
    }, [showWaterline, explodeAmount]);

    useEffect(() => {
      const rig = sceneRefs.current.rig;
      if (!rig) return;
      const partIds: SailboatPartId[] = ['hull', 'sails', 'rigging', 'interior', 'cargo'];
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
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#F2F6FA');
      scene.fog = new THREE.Fog('#F2F6FA', 22, 56);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.72;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 2.6;
      controls.maxDistance = 26;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      // Bright Blueprint Drafting Studio Lighting
      const hemi = new THREE.HemisphereLight(0xf8fbff, 0xd4e0ec, 1.15);
      hemi.position.set(0, 16, 0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.78);
      keyLight.position.set(-8.5, 13.5, 8.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 34;
      keyLight.shadow.camera.left = -7.5;
      keyLight.shadow.camera.right = 7.5;
      keyLight.shadow.camera.top = 9.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc8e4fa, 0.9);
      rimLight.position.set(9.0, 8.5, -7.5);
      scene.add(rimLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Blueprint Drafting Floor
      const floorTex = createSailboatBlueprintFloor(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(28, 28);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.92,
        metalness: 0.0,
      });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0;
      floor.receiveShadow = true;
      floor.visible = stateRef.current.showGrid;
      scene.add(floor);

      // Contact Shadow Grounding Plane
      const shadowTex = createContactShadow();
      const shadowGeo = new THREE.PlaneGeometry(8.8, 4.4);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0.05, 0.015, 0);
      scene.add(contactShadow);

      // Stylized Translucent Waterline Plinth (reveals submerged Keel/Centerboard & Rudder!)
      const waterGroup = new THREE.Group();
      waterGroup.name = 'SailboatWaterlineDiorama';
      waterGroup.visible = stateRef.current.showWaterline;
      scene.add(waterGroup);

      const waterTex = createWaterSurfaceTexture(maxAniso);
      const waterSlabGeo = new THREE.BoxGeometry(9.0, 1.24, 4.4);
      const waterSlabMat = new THREE.MeshStandardMaterial({
        map: waterTex,
        color: new THREE.Color('#78C3E2'),
        transparent: true,
        opacity: 0.44,
        roughness: 0.24,
        metalness: 0.08,
        depthWrite: false,
      });
      const waterSlab = new THREE.Mesh(waterSlabGeo, waterSlabMat);
      waterSlab.position.set(0.05, 0.68, 0);
      waterGroup.add(waterSlab);

      const waterBaseGeo = new THREE.BoxGeometry(9.04, 0.06, 4.44);
      const waterBaseMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#8E6E4E'),
        roughness: 0.85,
        metalness: 0.02,
      });
      const waterBase = new THREE.Mesh(waterBaseGeo, waterBaseMat);
      waterBase.position.set(0.05, 0.035, 0);
      waterBase.receiveShadow = true;
      waterGroup.add(waterBase);

      // Build Detailed Wooden Sailboat Rig
      const rig = buildWoodenSailboatRig(maxAniso);
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: SailboatCameraPreset) => {
        const cfg = CAMERA_PRESETS[preset];
        _targetCamPos.set(...cfg.pos);
        _targetLookAt.set(...cfg.target);
        camTransitionActive = true;
      };

      const onControlStart = () => {
        camTransitionActive = false;
      };
      controls.addEventListener('start', onControlStart);

      sceneRefs.current = { rig, floor, waterGroup, setCameraPreset };
      callbacksRef.current.onStatsReady(rig.stats);

      // Click-to-isolate module inspection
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
          const pid = meshHit.object.userData.partId as SailboatPartId;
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

        waterGroup.visible = st.showWaterline && currentExplode < 0.08;

        const p = rig.pivots;
        const motionBlend = 1 - currentExplode * 0.9;

        let boatBobY = 0.86;
        let boatPitchZ = 0;
        let boatRollX = 0;
        let boomYaw = 0;
        let rudderYaw = 0;
        let sailBillowZ = 1.0;

        if (st.animationMode === 'sail') {
          // Graceful 28 SPS broad reach under wind: windward heel, boom eased, billowing sails!
          boatBobY = 0.87 + Math.sin(animTime * 2.0) * 0.05 * motionBlend;
          boatPitchZ = (-0.022 + Math.sin(animTime * 1.85 + 0.5) * 0.02) * motionBlend;
          boatRollX = (0.095 + Math.sin(animTime * 1.45) * 0.032) * motionBlend;
          boomYaw = (0.24 + Math.sin(animTime * 1.1) * 0.06) * motionBlend;
          rudderYaw = Math.sin(animTime * 0.9) * 0.2 * motionBlend;
          sailBillowZ = 1.05 + Math.sin(animTime * 2.8) * 0.14 * motionBlend;

          if (st.isPlaying && !prefersReducedMotion) {
            p.ropeWinch.rotation.y += dt * st.animSpeed * 0.65;
            waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.42) % 1;
          }
        } else if (st.animationMode === 'tack') {
          // Active tack maneuver: rudder swings, boom & mainsail sweep across, heel flips!
          const tackWave = Math.sin(animTime * 0.95);
          boatBobY = 0.87 + Math.sin(animTime * 2.3) * 0.045 * motionBlend;
          boatPitchZ = Math.sin(animTime * 1.9) * 0.024 * motionBlend;
          boatRollX = tackWave * 0.14 * motionBlend;
          boomYaw = tackWave * 0.44 * motionBlend;
          rudderYaw = -Math.cos(animTime * 0.95) * 0.48 * motionBlend;
          sailBillowZ = (0.85 + Math.abs(tackWave) * 0.45) * (tackWave >= 0 ? 1 : -1);

          if (st.isPlaying && !prefersReducedMotion) {
            p.ropeWinch.rotation.y += dt * st.animSpeed * 2.8 * Math.cos(animTime * 0.95);
            waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.34) % 1;
          }
        } else if (st.animationMode === 'drift') {
          // Gentle harbor anchorage bobbing
          boatBobY = 0.86 + Math.sin(animTime * 1.35) * 0.03 * motionBlend;
          boatPitchZ = Math.sin(animTime * 1.05) * 0.015 * motionBlend;
          boatRollX = Math.sin(animTime * 1.2 + 0.6) * 0.022 * motionBlend;
          boomYaw = Math.sin(animTime * 0.75) * 0.07 * motionBlend;
          sailBillowZ = 0.65 + Math.sin(animTime * 1.8) * 0.08 * motionBlend;

          if (st.isPlaying && !prefersReducedMotion) {
            waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.08) % 1;
          }
        }

        // Warm bow lantern shimmer
        p.lanternMat.emissiveIntensity =
          st.animationMode === 'static'
            ? 0.72
            : 0.72 + Math.sin(animTime * 7.5) * 0.08 + Math.sin(animTime * 13.0) * 0.05;

        // Damped hull, boom, rudder & billowing canvas sail animation
        rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, boatBobY, 7.5, dt);
        rig.exportRoot.rotation.z = THREE.MathUtils.damp(rig.exportRoot.rotation.z, boatPitchZ, 7.5, dt);
        rig.exportRoot.rotation.x = THREE.MathUtils.damp(rig.exportRoot.rotation.x, boatRollX, 6.5, dt);

        p.boomGroup.rotation.y = THREE.MathUtils.damp(p.boomGroup.rotation.y, boomYaw, 6.0, dt);
        p.rudderAssembly.rotation.y = THREE.MathUtils.damp(p.rudderAssembly.rotation.y, rudderYaw, 8.0, dt);
        p.mainsailMesh.scale.z = THREE.MathUtils.damp(p.mainsailMesh.scale.z, sailBillowZ, 6.0, dt);
        p.jibGroup.scale.z = THREE.MathUtils.damp(p.jibGroup.scale.z, sailBillowZ * 0.9, 6.0, dt);

        // Exploded View Offsets
        for (const node of rig.explodables) {
          node.object.position.set(
            node.restPos.x + node.explodeDelta.x * currentExplode,
            node.restPos.y + node.explodeDelta.y * currentExplode,
            node.restPos.z + node.explodeDelta.z * currentExplode
          );
        }

        // Update dynamic mainsheet block tackle & topping lift!
        rig.updateDynamicRigging();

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

        // Damped Camera Presets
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
        waterTex.dispose();
        shadowTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        waterSlabGeo.dispose();
        waterSlabMat.dispose();
        waterBaseGeo.dispose();
        waterBaseMat.dispose();
        envRT.dispose();
        renderer.dispose();
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#F2F6FA] p-8">
          <div className="max-w-lg w-full bg-white border border-[#D5E0EA] rounded-xl p-6 text-center shadow-sm">
            <img
              src={SAILBOAT_REFERENCE_SHEET_URL}
              alt="Sail Small Boat Vehicle Specification Sheet"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#F2F6FA] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 3D Wooden Small Sailboat mesh.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Wooden Small Sailboat Watercraft Low-Poly Mesh Viewport"
      />
    );
  }
);
