import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWoodenFishingRodRig, type FishingRodRig } from '../rod/geometryBuilder';
import { exportRodGLB, exportRodOBJ } from '../rod/exporters';
import {
  ROD_REFERENCE_SHEET_URL,
  type FocusedRodPart,
  type RodAnimMode,
  type RodCameraPreset,
  type RodMeshStats,
  type RodPartId,
} from '../rod/types';

export interface RodViewportHandle {
  exportGLB: () => Promise<string>;
  exportOBJ: () => string;
  resetCamera: () => void;
}

interface RodViewportProps {
  animationMode: RodAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedRodPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: RodCameraPreset; rev: number };
  onSelectPart: (part: FocusedRodPart) => void;
  onStatsReady: (stats: RodMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  RodCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [7.6, 3.65, 8.2], target: [0.0, 2.85, 0.2] },
  front: { pos: [0.02, 2.95, 11.4], target: [0.0, 2.85, 0.2] },
  side: { pos: [11.4, 2.95, 0.2], target: [0.0, 2.85, 0.2] },
  back: { pos: [0.02, 2.95, -11.2], target: [0.0, 2.85, 0.2] },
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

/** Clean bright studio grid floor matching the Roblox 3D Model Reference Sheet */
function createRodStudioFloor(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F2F5F8';
  ctx.fillRect(0, 0, size, size);

  // Subtle floor grid tiles
  ctx.strokeStyle = '#E1E7EE';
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

  ctx.strokeStyle = '#C3D0DD';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#B2C3D4';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, 128);
  ctx.lineTo(cx, size - 128);
  ctx.moveTo(128, cy);
  ctx.lineTo(size - 128, cy);
  ctx.stroke();

  ctx.fillStyle = '#6B8299';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FRONT', cx, cy + 275);
  ctx.fillText('BACK', cx, cy - 275);
  ctx.fillText('SIDE', cx + 280, cy);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

function createRodContactShadow(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size * 0.44);
  grad.addColorStop(0, 'rgba(30, 38, 48, 0.36)');
  grad.addColorStop(0.55, 'rgba(30, 38, 48, 0.14)');
  grad.addColorStop(1, 'rgba(30, 38, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const RodViewport = forwardRef<RodViewportHandle, RodViewportProps>(function RodViewport(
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
    rig: FishingRodRig | null;
    floor: THREE.Mesh | null;
    setCameraPreset: (preset: RodCameraPreset) => void;
  }>({
    rig: null,
    floor: null,
    setCameraPreset: () => {},
  });

  useImperativeHandle(
    ref,
    () => ({
      exportGLB: async () => {
        const rig = sceneRefs.current.rig;
        if (!rig) throw new Error('Fishing rod 3D model is not ready yet.');
        return exportRodGLB(rig.exportRoot);
      },
      exportOBJ: () => {
        const rig = sceneRefs.current.rig;
        if (!rig) throw new Error('Fishing rod 3D model is not ready yet.');
        return exportRodOBJ(rig.exportRoot);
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
    const rig = sceneRefs.current.rig;
    if (!rig) return;
    const partIds: RodPartId[] = ['handle', 'shaft', 'reel', 'guides', 'line'];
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
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#F2F5F8');
    scene.fog = new THREE.Fog('#F2F5F8', 18, 42);

    // Studio RoomEnvironment for crisp metallic reel & guide ring highlights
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
    controls.minDistance = 2.8;
    controls.maxDistance = 20;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();

    // 3-Point Bright Drafting Studio Lighting
    const hemi = new THREE.HemisphereLight(0xf8fbff, 0xd8e0e8, 1.12);
    hemi.position.set(0, 14, 0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf2, 1.75);
    keyLight.position.set(7.5, 11.5, 7.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 7.5;
    keyLight.shadow.camera.bottom = -2.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    keyLight.shadow.radius = 3;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcde6f8, 0.9);
    rimLight.position.set(-7.0, 6.5, -6.5);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Studio Grid Floor
    const floorTex = createRodStudioFloor(maxAniso);
    const floorGeo = new THREE.PlaneGeometry(24, 24);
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

    // Contact Shadow Grounding Plane (offset +0.02 to prevent Z-fighting)
    const shadowTex = createRodContactShadow();
    const shadowGeo = new THREE.PlaneGeometry(2.6, 2.6);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.set(0.05, 0.02, -0.1);
    scene.add(contactShadow);

    // Build Low-Poly Wooden Fishing Rod
    const rig = buildWoodenFishingRodRig(maxAniso);
    scene.add(rig.root);

    for (const e of rig.edgeMeshes) e.visible = stateRef.current.showEdges;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let camTransitionActive = false;
    const setCameraPreset = (preset: RodCameraPreset) => {
      const cfg = CAMERA_PRESETS[preset];
      _targetCamPos.set(...cfg.pos);
      _targetLookAt.set(...cfg.target);
      camTransitionActive = true;
    };

    const onControlStart = () => {
      camTransitionActive = false;
    };
    controls.addEventListener('start', onControlStart);

    sceneRefs.current = { rig, floor, setCameraPreset };
    callbacksRef.current.onStatsReady(rig.stats);

    // Click-to-isolate part inspection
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
        const pid = meshHit.object.userData.partId as RodPartId;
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
      const dampRate = 9.0;

      // 1. Rod Shaft Flex & Reel Crank Rotation
      let flexExtra = 0;
      let swayZ = 0;

      if (st.animationMode === 'idle') {
        flexExtra = Math.sin(animTime * 1.8) * 0.045 * motionBlend;
        swayZ = Math.sin(animTime * 1.1) * 0.025 * motionBlend;
      } else if (st.animationMode === 'reel') {
        // Active reeling: smooth crank rotation + steady moderate rod tension!
        flexExtra = (0.09 + Math.sin(animTime * 6.0) * 0.025) * motionBlend;
        swayZ = Math.sin(animTime * 3.0) * 0.015 * motionBlend;
        if (st.isPlaying && !prefersReducedMotion) {
          p.reelCrank.rotation.x -= dt * st.animSpeed * 5.2;
          p.reelSpool.rotation.x -= dt * st.animSpeed * 7.5;
        }
      } else if (st.animationMode === 'bite') {
        // Dramatic fish tugging on the line!
        const tug =
          Math.pow(Math.max(0, Math.sin(animTime * 3.2)), 2) * 0.28 +
          Math.sin(animTime * 11.5) * 0.055;
        flexExtra = (0.08 + tug) * motionBlend;
        swayZ = Math.sin(animTime * 7.2) * 0.04 * motionBlend;
        if (st.isPlaying && !prefersReducedMotion) {
          p.reelCrank.rotation.x -= dt * st.animSpeed * 2.4;
          p.reelSpool.rotation.x -= dt * st.animSpeed * 3.6;
        }
      }

      for (const seg of p.shaftSegments) {
        const targetX = seg.restRotX + flexExtra * seg.flexWeight;
        const targetZ = swayZ * seg.flexWeight;
        seg.pivot.rotation.x = THREE.MathUtils.damp(seg.pivot.rotation.x, targetX, dampRate, dt);
        seg.pivot.rotation.z = THREE.MathUtils.damp(seg.pivot.rotation.z, targetZ, dampRate, dt);
      }

      // 2. Exploded View Offsets & Blueprint Guide Lines
      for (const node of rig.explodables) {
        node.object.position.set(
          node.restPos.x + node.explodeDelta.x * currentExplode,
          node.restPos.y + node.explodeDelta.y * currentExplode,
          node.restPos.z + node.explodeDelta.z * currentExplode
        );
      }

      // 3. Re-thread Fishing Line cleanly through every moving guide ring eyelet!
      rig.updateFishingLine();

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
      <div className="w-full h-full flex items-center justify-center bg-[#F2F5F8] p-8">
        <div className="max-w-lg w-full bg-white border border-[#D5E0EA] rounded-xl p-6 text-center shadow-sm">
          <img
            src={ROD_REFERENCE_SHEET_URL}
            alt="Wooden Fishing Rod Reference Sheet"
            referrerPolicy="no-referrer"
            className="w-full h-64 object-contain rounded-lg bg-[#F2F5F8] mb-4"
          />
          <h2 className="font-display text-lg font-semibold text-[#162436]">
            3D WebGL viewport is temporarily unavailable
          </h2>
          <p className="text-sm text-[#52677D] mt-1">
            Reload the page or enable graphics acceleration to inspect the 3D Wooden Fishing Rod mesh.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D Wooden Fishing Rod Low-Poly Mesh Viewport"
    />
  );
});
