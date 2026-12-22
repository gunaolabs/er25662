import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildMercusuarRig, type MercusuarRig } from '../mercusuar/geometryBuilder';
import { exportMercusuarGLB, exportMercusuarOBJ } from '../mercusuar/exporters';
import {
  MERCUSUAR_REFERENCE_SHEET_URL,
  type FocusedMercusuarPart,
  type MercusuarAnimMode,
  type MercusuarCameraPreset,
  type MercusuarExportTarget,
  type MercusuarMeshStats,
  type MercusuarPartId,
} from '../mercusuar/types';

export interface MercusuarViewportHandle {
  exportGLB: (target: MercusuarExportTarget) => Promise<string>;
  exportOBJ: (target: MercusuarExportTarget) => string;
  resetCamera: () => void;
}

interface MercusuarViewportProps {
  animationMode: MercusuarAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  showWaterline: boolean;
  cutawayEnabled: boolean;
  focusedPart: FocusedMercusuarPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: MercusuarCameraPreset; rev: number };
  onSelectPart: (part: FocusedMercusuarPart) => void;
  onStatsReady: (stats: MercusuarMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  MercusuarCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [14.2, 11.4, 15.8], target: [0.35, 6.25, 0.0] },
  cutaway: { pos: [0.12, 7.2, 16.8], target: [0.12, 6.65, 0.0] },
  lantern: { pos: [5.4, 12.15, 6.2], target: [0.0, 10.65, 0.0] },
  porch: { pos: [8.4, 4.55, 5.4], target: [2.75, 2.75, 0.0] },
  top: { pos: [0.3, 25.5, 4.6], target: [0.3, 4.2, 0.0] },
};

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

function createMercusuarBlueprintFloor(maxAnisotropy: number): THREE.CanvasTexture {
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
  ctx.arc(cx, cy, 390, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#AEC4D8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, 64);
  ctx.lineTo(cx, size - 64);
  ctx.moveTo(64, cy);
  ctx.lineTo(size - 64, cy);
  ctx.stroke();

  ctx.fillStyle = '#6B8299';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIER & PORCH (+X)', size - 138, cy - 22);
  ctx.fillText('CLIFF (-X)', 124, cy - 22);
  ctx.fillText('CUTAWAY (+Z)', cx, size - 46);
  ctx.fillText('NORTH (-Z)', cx, 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 8);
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

  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(22, 36, 54, 0.28)');
  grad.addColorStop(0.62, 'rgba(22, 36, 54, 0.12)');
  grad.addColorStop(1, 'rgba(22, 36, 54, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const MercusuarViewport = forwardRef<MercusuarViewportHandle, MercusuarViewportProps>(
  function MercusuarViewport(
    {
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      showWaterline,
      cutawayEnabled,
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
    const rigRef = useRef<MercusuarRig | null>(null);
    const floorMatMeshRef = useRef<THREE.Mesh | null>(null);
    const cameraAnimRef = useRef<{
      active: boolean;
      pos: THREE.Vector3;
      target: THREE.Vector3;
    }>({
      active: false,
      pos: new THREE.Vector3(...CAMERA_PRESETS.hero.pos),
      target: new THREE.Vector3(...CAMERA_PRESETS.hero.target),
    });

    const propsRef = useRef({
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      showWaterline,
      cutawayEnabled,
      focusedPart,
      showEdges,
      showGrid,
    });
    propsRef.current = {
      animationMode,
      isPlaying,
      animSpeed,
      explodeAmount,
      showWaterline,
      cutawayEnabled,
      focusedPart,
      showEdges,
      showGrid,
    };

    const onSelectPartRef = useRef(onSelectPart);
    onSelectPartRef.current = onSelectPart;
    const onStatsReadyRef = useRef(onStatsReady);
    onStatsReadyRef.current = onStatsReady;

    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Helper: temporarily normalize rig transforms (closed cutaway, zero explode, intact turntable) for clean export
    const withNormalizedRig = <T,>(fn: (rig: MercusuarRig) => T): T | null => {
      const rig = rigRef.current;
      if (!rig) return null;

      const prevRotY = rig.root.rotation.y;
      const prevWaterVis = rig.waterGroup.visible;
      const prevCutVis = rig.cutawayEntries.map((e) => ({
        visible: e.object.visible,
        pos: e.object.position.clone(),
      }));
      const prevExplodePos = rig.explodables.map((e) => e.object.position.clone());

      rig.root.rotation.y = 0;
      rig.waterGroup.visible = true;
      for (const e of rig.cutawayEntries) {
        e.object.visible = true;
        e.object.position.copy(e.basePos);
      }
      for (const e of rig.explodables) {
        e.object.position.copy(e.basePos);
      }

      try {
        return fn(rig);
      } finally {
        rig.root.rotation.y = prevRotY;
        rig.waterGroup.visible = prevWaterVis;
        rig.cutawayEntries.forEach((e, i) => {
          e.object.visible = prevCutVis[i].visible;
          e.object.position.copy(prevCutVis[i].pos);
        });
        rig.explodables.forEach((e, i) => {
          e.object.position.copy(prevExplodePos[i]);
        });
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: MercusuarExportTarget) => {
          let promise: Promise<string> | null = null;
          withNormalizedRig((rig) => {
            const source =
              target === 'complete'
                ? rig.completeExportRoot
                : target === 'tower'
                  ? rig.towerExportRoot
                  : rig.lanternExportRoot;
            promise = exportMercusuarGLB(source, target);
          });
          if (!promise) throw new Error('Mercusuar rig not ready');
          return promise;
        },
        exportOBJ: (target: MercusuarExportTarget) => {
          const result = withNormalizedRig((rig) => {
            const source =
              target === 'complete'
                ? rig.completeExportRoot
                : target === 'tower'
                  ? rig.towerExportRoot
                  : rig.lanternExportRoot;
            return exportMercusuarOBJ(source, target);
          });
          if (!result) throw new Error('Mercusuar rig not ready');
          return result;
        },
        resetCamera: () => {
          const p = CAMERA_PRESETS.hero;
          cameraAnimRef.current.pos.set(...p.pos);
          cameraAnimRef.current.target.set(...p.target);
          cameraAnimRef.current.active = true;
        },
      }),
      []
    );

    // Apply camera presets smoothly when requested
    useEffect(() => {
      if (cameraRequest.rev === 0) return;
      const p = CAMERA_PRESETS[cameraRequest.preset] ?? CAMERA_PRESETS.hero;
      cameraAnimRef.current.pos.set(...p.pos);
      cameraAnimRef.current.target.set(...p.target);
      cameraAnimRef.current.active = true;
    }, [cameraRequest]);

    // Sync edges, grid, waterbase, and part-isolation dimming
    useEffect(() => {
      const rig = rigRef.current;
      if (!rig) return;

      for (const line of rig.edgeMeshes) {
        line.visible = showEdges;
      }
      if (floorMatMeshRef.current) {
        floorMatMeshRef.current.visible = showGrid;
      }
      rig.waterGroup.visible = showWaterline;

      const partKeys: MercusuarPartId[] = [
        'foundation',
        'tower',
        'interior',
        'gallery',
        'lantern',
        'roof',
        'coastal',
      ];
      for (const key of partKeys) {
        const isFocused = focusedPart === 'all' || focusedPart === key;
        for (const mat of rig.partMaterials[key]) {
          if (mat instanceof THREE.MeshStandardMaterial || mat instanceof THREE.MeshPhysicalMaterial) {
            const baseOpacity: number = mat.userData.baseOpacity ?? 1;
            const baseTransparent: boolean = mat.userData.baseTransparent ?? false;
            if (isFocused) {
              mat.opacity = baseOpacity;
              mat.transparent = baseTransparent;
            } else {
              mat.opacity = Math.min(baseOpacity, 0.16);
              mat.transparent = true;
            }
            mat.needsUpdate = true;
          }
        }
      }
    }, [showEdges, showGrid, showWaterline, focusedPart]);

    // Main Three.js WebGL scene setup & animation loop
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

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#F2F6FA');
      scene.fog = new THREE.Fog('#F2F6FA', 42, 92);

      // Mandatory RoomEnvironment studio reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        38,
        (container.clientWidth || 1) / (container.clientHeight || 1),
        0.1,
        160
      );
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.minDistance = 4.2;
      controls.maxDistance = 46;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      const onControlStart = () => {
        cameraAnimRef.current.active = false;
      };
      controls.addEventListener('start', onControlStart);

      // Bright 3-Point Architectural Drafting Studio Lighting
      const hemiLight = new THREE.HemisphereLight(0xf2f7fc, 0x9aaec2, 1.05);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff5e4, 1.85);
      keyLight.position.set(16, 26, 18);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.near = 4;
        keyLight.shadow.camera.far = 56;
        keyLight.shadow.camera.left = -12;
        keyLight.shadow.camera.right = 12;
        keyLight.shadow.camera.top = 18;
        keyLight.shadow.camera.bottom = -8;
        keyLight.shadow.bias = -0.0005;
        keyLight.shadow.normalBias = 0.025;
      }
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xd2e4f8, 0.72);
      fillLight.position.set(-16, 12, -10);
      scene.add(fillLight);

      const rimLight = new THREE.DirectionalLight(0xffffff, 0.52);
      rimLight.position.set(-6, 18, -18);
      scene.add(rimLight);

      // Architectural Drafting Blueprint Floor Mat + Contact Shadow
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const blueprintTex = createMercusuarBlueprintFloor(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(34, 34);
      const floorMat = new THREE.MeshStandardMaterial({
        map: blueprintTex,
        roughness: 0.94,
        metalness: 0.0,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.02;
      floorMesh.receiveShadow = true;
      floorMesh.visible = propsRef.current.showGrid;
      scene.add(floorMesh);
      floorMatMeshRef.current = floorMesh;

      const contactTex = createContactShadow();
      const contactGeo = new THREE.PlaneGeometry(17.5, 17.5);
      const contactMat = new THREE.MeshBasicMaterial({
        map: contactTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.72,
      });
      const contactMesh = new THREE.Mesh(contactGeo, contactMat);
      contactMesh.rotation.x = -Math.PI / 2;
      contactMesh.position.y = -0.005;
      scene.add(contactMesh);

      // Build Mercusuar Tower Rig
      const rig = buildMercusuarRig(maxAniso, isSoftwareGl);
      rigRef.current = rig;
      scene.add(rig.root);

      // Initial edge/water visibility sync
      for (const line of rig.edgeMeshes) line.visible = propsRef.current.showEdges;
      rig.waterGroup.visible = propsRef.current.showWaterline;
      onStatsReadyRef.current(rig.stats);

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Click-to-isolate part raycasting (distinguished from orbit drag)
      let downX = 0;
      let downY = 0;
      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObjects(rig.completeExportRoot.children, true);
        for (const hit of hits) {
          if (!hit.object.visible) continue;
          const partId = hit.object.userData?.partId as MercusuarPartId | undefined;
          if (partId) {
            const current = propsRef.current.focusedPart;
            onSelectPartRef.current(current === partId ? 'all' : partId);
            return;
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };
      const onContextRestored = () => {
        setWebglUnavailable(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const onResize = () => {
        if (!container) return;
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      // Animation state & software-WebGL paced loop
      let disposed = false;
      let frameId = 0;
      let lastTime = performance.now();
      let simTime = 0;
      let explodeMix = 0;
      let cutawayMix = propsRef.current.cutawayEnabled ? 1 : 0;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;

        const now = performance.now();
        const dt = Math.min((now - lastTime) / 1000, 0.08);
        lastTime = now;

        const { animationMode: mode, isPlaying: playing, animSpeed: speed, explodeAmount: targetExplode, cutawayEnabled: wantCutaway } =
          propsRef.current;

        // Smooth camera preset damping
        if (cameraAnimRef.current.active) {
          _targetCamPos.copy(cameraAnimRef.current.pos);
          _targetLookAt.copy(cameraAnimRef.current.target);
          const alpha = 1 - Math.exp(-7.5 * dt);
          camera.position.lerp(_targetCamPos, alpha);
          controls.target.lerp(_targetLookAt, alpha);
          if (
            camera.position.distanceToSquared(_targetCamPos) < 0.002 &&
            controls.target.distanceToSquared(_targetLookAt) < 0.002
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            cameraAnimRef.current.active = false;
          }
        }

        // Smooth explode displacement damping
        explodeMix = THREE.MathUtils.damp(explodeMix, targetExplode, 7.5, dt);
        rig.guideGroup.visible = explodeMix > 0.03;
        for (const item of rig.explodables) {
          item.object.position.set(
            item.basePos.x + item.explodeOffset.x * explodeMix,
            item.basePos.y + item.explodeOffset.y * explodeMix,
            item.basePos.z + item.explodeOffset.z * explodeMix
          );
        }

        // Smooth Cutaway cross-section damping (slides front 3 facets outward & hides cleanly)
        const targetCutaway = wantCutaway ? 1 : 0;
        cutawayMix = THREE.MathUtils.damp(cutawayMix, targetCutaway, 9.0, dt);
        for (const entry of rig.cutawayEntries) {
          entry.object.visible = cutawayMix < 0.72;
          entry.object.position.set(
            entry.basePos.x + entry.slideOffset.x * cutawayMix,
            entry.basePos.y + entry.slideOffset.y * cutawayMix,
            entry.basePos.z + entry.slideOffset.z * cutawayMix
          );
        }

        // Landmark mechanical & coastal motion
        if (playing && mode !== 'static') {
          const step = dt * speed;
          simTime += step;

          // Rotating Fresnel Lens + counter-meshing Pinion Gear (exact 20:10 = 2:1 ratio)
          const lensOmega = mode === 'breeze' ? 1.05 : 0.72;
          rig.fresnelAssembly.rotation.y += step * lensOmega;
          rig.pinionGear.rotation.y -= step * lensOmega * 2.0;

          // Subtle warm beacon & porch wall-lantern glow modulation
          rig.fresnelCoreMat.emissiveIntensity = 1.78 + Math.sin(simTime * 2.6) * 0.24;
          rig.wallLanternMat.emissiveIntensity = 1.42 + Math.sin(simTime * 5.2) * 0.14;

          // Coastal water UV wave drift
          const waterRate = mode === 'breeze' ? 0.14 : 0.06;
          rig.textures.coastalWater.offset.x = (simTime * waterRate) % 1;
          rig.textures.coastalWater.offset.y = Math.sin(simTime * 0.8) * 0.06;

          // Gentle rooftop weathervane wind sway
          const vaneAmp = mode === 'breeze' ? 0.65 : 0.22;
          rig.weatherVane.rotation.y = Math.sin(simTime * 1.4) * vaneAmp + Math.cos(simTime * 0.6) * 0.15;

          // Turntable rotation if selected
          if (mode === 'turntable') {
            rig.root.rotation.y += step * 0.34;
          } else {
            rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, 0, 5.0, dt);
          }
        } else if (mode === 'static') {
          rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, 0, 5.0, dt);
        }

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        window.removeEventListener('resize', onResize);
        controls.removeEventListener('start', onControlStart);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.dispose();
        rig.dispose();
        blueprintTex.dispose();
        contactTex.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        contactGeo.dispose();
        contactMat.dispose();
        envTex.dispose();
        renderer.dispose();
        rigRef.current = null;
        floorMatMeshRef.current = null;
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-[#F2F6FA] p-8 text-center">
          <img
            src={MERCUSUAR_REFERENCE_SHEET_URL}
            alt="Mercusuar Tower Lighthouse Roblox Building Specification Sheet"
            referrerPolicy="no-referrer"
            className="max-w-[540px] w-full rounded-xl border border-[#D5E0EA] shadow-sm mb-4"
          />
          <p className="text-sm font-semibold text-[#162436]">
            WebGL 3D context is temporarily unavailable
          </p>
          <p className="text-xs text-[#52677D] mt-1">
            Displaying the Mercusuar Tower specification sheet while the 3D canvas recovers.
          </p>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Mercusuar Tower Lighthouse viewport"
      />
    );
  }
);
