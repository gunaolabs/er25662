import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWoodenSmallBoatRig, type WoodenBoatRig } from '../boat/geometryBuilder';
import { exportBoatGLB, exportBoatOBJ } from '../boat/exporters';
import {
  BOAT_REFERENCE_SHEET_URL,
  type BoatAnimMode,
  type BoatCameraPreset,
  type BoatExportTarget,
  type BoatMeshStats,
  type BoatPartId,
  type FocusedBoatPart,
} from '../boat/types';

export interface BoatViewportHandle {
  exportGLB: (target: BoatExportTarget) => Promise<string>;
  exportOBJ: (target: BoatExportTarget) => string;
  resetCamera: () => void;
}

interface BoatViewportProps {
  animationMode: BoatAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  showWaterline: boolean;
  focusedPart: FocusedBoatPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: BoatCameraPreset; rev: number };
  onSelectPart: (part: FocusedBoatPart) => void;
  onStatsReady: (stats: BoatMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  BoatCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [-6.1, 3.85, 6.2], target: [0.05, 0.88, 0.0] },
  side: { pos: [0.1, 1.35, 9.6], target: [0.1, 0.9, 0.0] },
  top: { pos: [0.05, 9.8, 0.02], target: [0.05, 0.8, 0.0] },
  cockpit: { pos: [-1.45, 2.65, 2.35], target: [1.05, 0.85, -0.18] },
  motor: { pos: [5.2, 2.15, 2.35], target: [2.95, 0.85, 0.0] },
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

function createBoatBlueprintFloor(maxAnisotropy: number): THREE.CanvasTexture {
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

/** Stylized Roblox turquoise water ripple texture matching the specification sheet waterline */
function createWaterSurfaceTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#6DB7D8';
  ctx.fillRect(0, 0, size, size);

  // Soft stylized wave crests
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

function createBoatContactShadow(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.45);
  grad.addColorStop(0, 'rgba(24, 38, 52, 0.32)');
  grad.addColorStop(0.6, 'rgba(24, 38, 52, 0.12)');
  grad.addColorStop(1, 'rgba(24, 38, 52, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const BoatViewport = forwardRef<BoatViewportHandle, BoatViewportProps>(function BoatViewport(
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
    rig: WoodenBoatRig | null;
    floor: THREE.Mesh | null;
    waterGroup: THREE.Group | null;
    setCameraPreset: (preset: BoatCameraPreset) => void;
  }>({
    rig: null,
    floor: null,
    waterGroup: null,
    setCameraPreset: () => {},
  });

  useImperativeHandle(
    ref,
    () => ({
      exportGLB: async (target: BoatExportTarget) => {
        const rig = sceneRefs.current.rig;
        if (!rig) throw new Error('Wooden Small Boat 3D model is not ready yet.');
        const source = target === 'motor' ? rig.motorExportRoot : rig.exportRoot;
        return exportBoatGLB(source, target);
      },
      exportOBJ: (target: BoatExportTarget) => {
        const rig = sceneRefs.current.rig;
        if (!rig) throw new Error('Wooden Small Boat 3D model is not ready yet.');
        const source = target === 'motor' ? rig.motorExportRoot : rig.exportRoot;
        return exportBoatOBJ(source, target);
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
    const partIds: BoatPartId[] = ['hull', 'interior', 'motor', 'rigging', 'cargo'];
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
    scene.fog = new THREE.Fog('#F2F6FA', 20, 50);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.72;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(...CAMERA_PRESETS.hero.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.hero.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.4;
    controls.maxDistance = 22;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    // Bright Blueprint Drafting Studio Lighting
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0xd4e0ec, 1.15);
    hemi.position.set(0, 14, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 1.78);
    keyLight.position.set(-7.5, 11.5, 7.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -6.5;
    keyLight.shadow.camera.right = 6.5;
    keyLight.shadow.camera.top = 6.5;
    keyLight.shadow.camera.bottom = -4.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 3;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xc8e4fa, 0.88);
    rimLight.position.set(8.0, 6.5, -7.0);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Blueprint Drafting Floor
    const floorTex = createBoatBlueprintFloor(maxAniso);
    const floorGeo = new THREE.PlaneGeometry(26, 26);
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
    const shadowTex = createBoatContactShadow();
    const shadowGeo = new THREE.PlaneGeometry(8.8, 4.4);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0.05, 0.015, 0);
    scene.add(contactShadow);

    // Stylized Translucent Roblox Waterline Plinth (matching 3/4 & Side views, NOT exported!)
    const waterGroup = new THREE.Group();
    waterGroup.name = 'StudioWaterlineDiorama';
    waterGroup.visible = stateRef.current.showWaterline;
    scene.add(waterGroup);

    const waterTex = createWaterSurfaceTexture(maxAniso);
    const waterSlabGeo = new THREE.BoxGeometry(8.9, 0.44, 4.3);
    const waterSlabMat = new THREE.MeshStandardMaterial({
      map: waterTex,
      color: new THREE.Color('#7AC4E2'),
      transparent: true,
      opacity: 0.52,
      roughness: 0.24,
      metalness: 0.08,
      depthWrite: false,
    });
    const waterSlab = new THREE.Mesh(waterSlabGeo, waterSlabMat);
    waterSlab.position.set(0.05, 0.27, 0);
    waterGroup.add(waterSlab);

    const waterBaseGeo = new THREE.BoxGeometry(8.94, 0.06, 4.34);
    const waterBaseMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#8E6E4E'),
      roughness: 0.85,
      metalness: 0.02,
    });
    const waterBase = new THREE.Mesh(waterBaseGeo, waterBaseMat);
    waterBase.position.set(0.05, 0.04, 0);
    waterBase.receiveShadow = true;
    waterGroup.add(waterBase);

    // Build Detailed Wooden Small Boat Rig
    const rig = buildWoodenSmallBoatRig(maxAniso);
    scene.add(rig.root);

    for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let camTransitionActive = false;
    const setCameraPreset = (preset: BoatCameraPreset) => {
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
        const pid = meshHit.object.userData.partId as BoatPartId;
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

      let boatBobY = 0.08;
      let boatPitchZ = 0;
      let boatRollX = 0;
      let steerAngle = 0;
      let throttleAngle = 0.16;
      let oarOutYaw = 0;
      let oarDipPitch = 0;
      let oarRowSweep = 0;

      if (st.animationMode === 'cruise') {
        // Lively 32 SPS utility cruise: gentle bow rise, ocean wave bob, prop spinning, gentle helm weave
        boatBobY = 0.09 + Math.sin(animTime * 2.4) * 0.045 * motionBlend;
        boatPitchZ = (-0.032 + Math.sin(animTime * 2.1 + 0.6) * 0.022) * motionBlend;
        boatRollX = Math.sin(animTime * 1.65) * 0.036 * motionBlend;
        steerAngle = Math.sin(animTime * 0.95) * 0.34 * motionBlend;
        throttleAngle = 0.42;

        if (st.isPlaying && !prefersReducedMotion) {
          p.propeller.rotation.x += dt * st.animSpeed * 18.0;
          waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.52) % 1;
        }
      } else if (st.animationMode === 'drift') {
        // Calm harbor idle bobbing
        boatBobY = 0.08 + Math.sin(animTime * 1.4) * 0.03 * motionBlend;
        boatPitchZ = Math.sin(animTime * 1.1) * 0.015 * motionBlend;
        boatRollX = Math.sin(animTime * 1.25 + 0.8) * 0.025 * motionBlend;
        throttleAngle = 0.05;

        if (st.isPlaying && !prefersReducedMotion) {
          p.propeller.rotation.x += dt * st.animSpeed * 3.2;
          waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.09) % 1;
        }
      } else if (st.animationMode === 'row') {
        // Synchronized twin-oar rowing stroke!
        const stroke = animTime * 2.5;
        boatBobY = 0.08 + Math.sin(stroke) * 0.028 * motionBlend;
        boatPitchZ = Math.cos(stroke) * 0.022 * motionBlend;
        oarOutYaw = 1.25 * motionBlend;
        oarRowSweep = Math.sin(stroke) * 0.42 * motionBlend;
        oarDipPitch = (0.28 + Math.cos(stroke) * 0.16) * motionBlend;
        throttleAngle = -0.1;

        if (st.isPlaying && !prefersReducedMotion) {
          waterTex.offset.x = (waterTex.offset.x - dt * st.animSpeed * 0.24) % 1;
        }
      }

      // Warm subtle bow lantern candle shimmer
      p.lanternMat.emissiveIntensity =
        st.animationMode === 'static'
          ? 0.72
          : 0.72 + Math.sin(animTime * 7.5) * 0.08 + Math.sin(animTime * 13.0) * 0.05;

      // Apply damped hull buoyancy, helm wheel, throttle & outboard rudder kinematics
      rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, boatBobY, 8, dt);
      rig.exportRoot.rotation.z = THREE.MathUtils.damp(rig.exportRoot.rotation.z, boatPitchZ, 8, dt);
      rig.exportRoot.rotation.x = THREE.MathUtils.damp(rig.exportRoot.rotation.x, boatRollX, 8, dt);

      p.motorSteer.rotation.y = THREE.MathUtils.damp(p.motorSteer.rotation.y, steerAngle, 8, dt);
      p.steeringWheel.rotation.x = THREE.MathUtils.damp(p.steeringWheel.rotation.x, steerAngle * 2.4, 8, dt);
      p.throttleLever.rotation.z = THREE.MathUtils.damp(p.throttleLever.rotation.z, throttleAngle, 8, dt);

      // Oar articulation (Port swings +Z outward, Starboard swings -Z outward)
      p.oarPort.rotation.y = THREE.MathUtils.damp(p.oarPort.rotation.y, -(oarOutYaw + oarRowSweep), 8, dt);
      p.oarPort.rotation.x = THREE.MathUtils.damp(p.oarPort.rotation.x, oarDipPitch, 8, dt);

      p.oarStarboard.rotation.y = THREE.MathUtils.damp(p.oarStarboard.rotation.y, oarOutYaw + oarRowSweep, 8, dt);
      p.oarStarboard.rotation.x = THREE.MathUtils.damp(p.oarStarboard.rotation.x, -oarDipPitch, 8, dt);

      // Exploded View Offsets & Blueprint Guide Lines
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
            src={BOAT_REFERENCE_SHEET_URL}
            alt="Wooden Small Boat Vehicle Specification Sheet"
            referrerPolicy="no-referrer"
            className="w-full h-64 object-contain rounded-lg bg-[#F2F6FA] mb-4"
          />
          <h2 className="font-display text-lg font-semibold text-[#162436]">
            3D WebGL viewport is temporarily unavailable
          </h2>
          <p className="text-sm text-[#52677D] mt-1">
            Reload the page or enable graphics acceleration to inspect the 3D Wooden Small Boat mesh.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D Wooden Small Boat Watercraft Low-Poly Mesh Viewport"
    />
  );
});
