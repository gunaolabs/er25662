import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildIronFishingBoatRig, type IronFishingBoatRig } from '../fishingboat/geometryBuilder';
import { exportFishingBoatGLB, exportFishingBoatOBJ } from '../fishingboat/exporters';
import {
  FISHING_BOAT_REFERENCE_SHEET_URL,
  type FishingBoatAnimMode,
  type FishingBoatCameraPreset,
  type FishingBoatExportTarget,
  type FishingBoatMeshStats,
  type FishingBoatPartId,
  type FocusedFishingBoatPart,
} from '../fishingboat/types';

export interface FishingBoatViewportHandle {
  exportGLB: (target: FishingBoatExportTarget) => Promise<string>;
  exportOBJ: (target: FishingBoatExportTarget) => string;
  resetCamera: () => void;
}

interface FishingBoatViewportProps {
  animationMode: FishingBoatAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  showWaterline: boolean;
  focusedPart: FocusedFishingBoatPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: FishingBoatCameraPreset; rev: number };
  onSelectPart: (part: FocusedFishingBoatPart) => void;
  onStatsReady: (stats: FishingBoatMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  FishingBoatCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [-6.8, 4.15, 7.2], target: [-0.1, 1.55, 0.0] },
  side: { pos: [-0.15, 1.78, 10.6], target: [-0.15, 1.52, 0.0] },
  top: { pos: [-0.1, 10.2, 0.02], target: [-0.1, 1.15, 0.0] },
  cockpit: { pos: [1.55, 2.72, 1.72], target: [-0.92, 1.48, -0.05] },
  stern: { pos: [5.4, 2.42, 3.05], target: [2.25, 1.12, 0.05] },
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

function createFishingBoatBlueprintFloor(maxAnisotropy: number): THREE.CanvasTexture {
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

  ctx.fillStyle = '#68B2D4';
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
  tex.repeat.set(2.5, 1.4);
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
  grad.addColorStop(0, 'rgba(24, 38, 52, 0.32)');
  grad.addColorStop(0.6, 'rgba(24, 38, 52, 0.13)');
  grad.addColorStop(1, 'rgba(24, 38, 52, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const FishingBoatViewport = forwardRef<FishingBoatViewportHandle, FishingBoatViewportProps>(
  function FishingBoatViewport(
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
      rig: IronFishingBoatRig | null;
      floor: THREE.Mesh | null;
      waterGroup: THREE.Group | null;
      setCameraPreset: (preset: FishingBoatCameraPreset) => void;
    }>({
      rig: null,
      floor: null,
      waterGroup: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: FishingBoatExportTarget) => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Iron Fishing Boat 3D model is not ready yet.');
          const source =
            target === 'wheelhouse'
              ? rig.wheelhouseExportRoot
              : target === 'gear'
                ? rig.gearExportRoot
                : rig.exportRoot;
          return exportFishingBoatGLB(source, target);
        },
        exportOBJ: (target: FishingBoatExportTarget) => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Iron Fishing Boat 3D model is not ready yet.');
          const source =
            target === 'wheelhouse'
              ? rig.wheelhouseExportRoot
              : target === 'gear'
                ? rig.gearExportRoot
                : rig.exportRoot;
          return exportFishingBoatOBJ(source, target);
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
      const partIds: FishingBoatPartId[] = ['hull', 'wheelhouse', 'propulsion', 'helm', 'fishingGear'];
      for (const pid of partIds) {
        const isSelected = focusedPart === 'all' || focusedPart === pid;
        for (const mat of rig.partMaterials[pid]) {
          const isGlass = Boolean(mat.userData?.isGlass);
          if (isGlass) {
            mat.transparent = true;
            mat.opacity = isSelected ? 0.72 : 0.14;
            mat.depthWrite = false;
          } else {
            mat.transparent = !isSelected;
            mat.opacity = isSelected ? 1.0 : 0.18;
            mat.depthWrite = isSelected;
          }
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
      scene.background = new THREE.Color('#F2F6FA');
      scene.fog = new THREE.Fog('#F2F6FA', 22, 56);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.82;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 120);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 2.4;
      controls.maxDistance = 24;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      // Balanced Studio Lighting Rig for Brushed/Riveted Iron & Marine Brass
      const hemi = new THREE.HemisphereLight(0xf8fbff, 0xd2dfec, 1.12);
      hemi.position.set(0, 16, 0);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.85);
      keyLight.position.set(-8.5, 13.0, 8.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 34;
      keyLight.shadow.camera.left = -7.2;
      keyLight.shadow.camera.right = 7.2;
      keyLight.shadow.camera.top = 7.2;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc8e4fa, 0.96);
      rimLight.position.set(9.2, 8.2, -7.8);
      scene.add(rimLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Blueprint Drafting Floor
      const floorTex = createFishingBoatBlueprintFloor(maxAniso);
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
      const shadowGeo = new THREE.PlaneGeometry(9.2, 4.4);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(-0.1, 0.015, 0);
      scene.add(contactShadow);

      // Stylized Translucent Waterline Plinth (reveals Dark Red Lower Hull, Brass Prop & Rudder!)
      const waterGroup = new THREE.Group();
      waterGroup.name = 'FishingBoatWaterlineDiorama';
      waterGroup.visible = stateRef.current.showWaterline;
      scene.add(waterGroup);

      const waterTex = createWaterSurfaceTexture(maxAniso);
      const waterSlabGeo = new THREE.BoxGeometry(9.2, 0.92, 4.4);
      const waterSlabMat = new THREE.MeshStandardMaterial({
        map: waterTex,
        color: new THREE.Color('#74C1E0'),
        transparent: true,
        opacity: 0.44,
        roughness: 0.24,
        metalness: 0.08,
        depthWrite: false,
      });
      const waterSlab = new THREE.Mesh(waterSlabGeo, waterSlabMat);
      waterSlab.position.set(-0.1, 0.52, 0);
      waterGroup.add(waterSlab);

      const waterBaseGeo = new THREE.BoxGeometry(9.24, 0.06, 4.44);
      const waterBaseMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#9A5B56'),
        roughness: 0.82,
        metalness: 0.06,
      });
      const waterBase = new THREE.Mesh(waterBaseGeo, waterBaseMat);
      waterBase.position.set(-0.1, 0.035, 0);
      waterBase.receiveShadow = true;
      waterGroup.add(waterBase);

      // Build Detailed Small Fishing Boat (Iron) Rig
      const rig = buildIronFishingBoatRig(maxAniso);
      scene.add(rig.root);

      for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      let camTransitionActive = false;
      const setCameraPreset = (preset: FishingBoatCameraPreset) => {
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
        const meshHit = hits.find(
          (h) => h.object instanceof THREE.Mesh && h.object.userData?.partId && !h.object.userData?.excludeFromExport
        );
        if (meshHit) {
          const pid = meshHit.object.userData.partId as FishingBoatPartId;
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

        let boatBobY = 0.52;
        let boatPitchZ = 0;
        let boatRollX = 0;
        let rudderYaw = 0;
        let wheelRoll = 0;
        let throttlePitch = 0;
        let rodFlexA = -0.44;
        let rodFlexB = -0.44;
        let smokeRate = 0;

        if (st.animationMode === 'cruise') {
          // 26 SPS steaming out to fishing grounds: bow lift, fast spinning brass prop, active exhaust!
          boatBobY = 0.54 + Math.sin(animTime * 2.4) * 0.042 * motionBlend;
          boatPitchZ = (-0.032 + Math.sin(animTime * 2.1 + 0.5) * 0.018) * motionBlend;
          boatRollX = Math.sin(animTime * 1.45) * 0.032 * motionBlend;
          rudderYaw = Math.sin(animTime * 0.85) * 0.24 * motionBlend;
          wheelRoll = -rudderYaw * 2.2;
          throttlePitch = 0.42;
          rodFlexA = -0.44 + Math.sin(animTime * 3.1) * 0.035 * motionBlend;
          rodFlexB = -0.44 + Math.sin(animTime * 3.1 + 1.0) * 0.035 * motionBlend;
          smokeRate = 1.0;

          if (st.isPlaying && !prefersReducedMotion) {
            p.propeller.rotation.x += dt * st.animSpeed * 14.5;
            waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.46) % 1;
          }
        } else if (st.animationMode === 'trawl') {
          // Active trawling & net-hauling mode: spinning port net winch, bobbing rod tips, gentle rudder!
          boatBobY = 0.52 + Math.sin(animTime * 1.9) * 0.036 * motionBlend;
          boatPitchZ = (0.014 + Math.sin(animTime * 1.65) * 0.018) * motionBlend;
          boatRollX = (0.05 + Math.sin(animTime * 1.3) * 0.038) * motionBlend;
          rudderYaw = Math.sin(animTime * 0.65) * 0.16 * motionBlend;
          wheelRoll = -rudderYaw * 1.8;
          throttlePitch = 0.14;
          rodFlexA = -0.48 + Math.sin(animTime * 5.2) * 0.08 * motionBlend;
          rodFlexB = -0.46 + Math.sin(animTime * 4.4 + 1.7) * 0.095 * motionBlend;
          smokeRate = 0.72;

          if (st.isPlaying && !prefersReducedMotion) {
            p.propeller.rotation.x += dt * st.animSpeed * 6.5;
            p.netWinchDrum.rotation.x += dt * st.animSpeed * 2.9;
            waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.2) % 1;
          }
        } else if (st.animationMode === 'drift') {
          // Harbor idle / anchored drift
          boatBobY = 0.52 + Math.sin(animTime * 1.35) * 0.028 * motionBlend;
          boatPitchZ = Math.sin(animTime * 1.05) * 0.014 * motionBlend;
          boatRollX = Math.sin(animTime * 1.2 + 0.6) * 0.022 * motionBlend;
          throttlePitch = -0.15;
          rodFlexA = -0.44 + Math.sin(animTime * 1.6) * 0.02 * motionBlend;
          rodFlexB = -0.44 + Math.cos(animTime * 1.5) * 0.02 * motionBlend;
          smokeRate = 0.35;

          if (st.isPlaying && !prefersReducedMotion) {
            p.propeller.rotation.x += dt * st.animSpeed * 1.2;
            waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.06) % 1;
          }
        }

        // Emissive marine electronics & beacon pulse
        p.sonarMat.emissiveIntensity =
          st.animationMode === 'static' ? 0.76 : 0.72 + Math.sin(animTime * 3.8) * 0.18;
        p.beaconMat.emissiveIntensity =
          st.animationMode === 'static' ? 0.85 : 0.65 + (Math.sin(animTime * 4.5) * 0.5 + 0.5) * 0.65;
        p.spotlightMat.emissiveIntensity =
          st.animationMode === 'static' ? 0.82 : 0.82 + Math.sin(animTime * 6.0) * 0.06;

        // Rising diesel exhaust smoke puffs
        const showSmoke =
          smokeRate > 0.01 && currentExplode < 0.1 && (st.focusedPart === 'all' || st.focusedPart === 'wheelhouse');
        for (const puff of p.smokePuffs) {
          puff.mesh.visible = showSmoke;
          if (!showSmoke) continue;
          const age = (animTime * (0.45 + smokeRate * 0.45) + puff.phase) % 1;
          const driftX = 0.12 + age * (0.65 + smokeRate * 0.75);
          const riseY = 2.82 + age * (0.72 + smokeRate * 0.35);
          const swayZ = -0.46 + Math.sin(age * 6.0 + puff.phase * 9.0) * 0.08;
          puff.mesh.position.set(driftX, riseY, swayZ);
          const s = 0.45 + age * 1.45;
          puff.mesh.scale.setScalar(s);
          puff.material.opacity = Math.sin(age * Math.PI) * 0.36 * smokeRate;
        }

        // Damped hull, steering, rudder, throttle & rod kinematics
        rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, boatBobY, 7.5, dt);
        rig.exportRoot.rotation.z = THREE.MathUtils.damp(rig.exportRoot.rotation.z, boatPitchZ, 7.5, dt);
        rig.exportRoot.rotation.x = THREE.MathUtils.damp(rig.exportRoot.rotation.x, boatRollX, 6.5, dt);

        p.rudderAssembly.rotation.y = THREE.MathUtils.damp(p.rudderAssembly.rotation.y, rudderYaw, 8.0, dt);
        p.steeringWheel.rotation.x = THREE.MathUtils.damp(p.steeringWheel.rotation.x, wheelRoll, 8.0, dt);
        p.throttleLever.rotation.z = THREE.MathUtils.damp(p.throttleLever.rotation.z, throttlePitch, 7.0, dt);
        p.rodForward.rotation.z = THREE.MathUtils.damp(p.rodForward.rotation.z, rodFlexA, 9.0, dt);
        p.rodAft.rotation.z = THREE.MathUtils.damp(p.rodAft.rotation.z, rodFlexB, 9.0, dt);

        // Exploded View Offsets
        for (const node of rig.explodables) {
          node.object.position.set(
            node.restPos.x + node.explodeDelta.x * currentExplode,
            node.restPos.y + node.explodeDelta.y * currentExplode,
            node.restPos.z + node.explodeDelta.z * currentExplode
          );
        }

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
              src={FISHING_BOAT_REFERENCE_SHEET_URL}
              alt="Small Fishing Boat (Iron) Vehicle Specification Sheet"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#F2F6FA] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Reload the page or enable graphics acceleration to inspect the 3D Small Fishing Boat (Iron) mesh.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Small Fishing Boat Iron Watercraft Low-Poly Mesh Viewport"
      />
    );
  }
);
