import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createSwordfishTextureBundle,
  type SwordfishTextureBundle,
} from '../swordfish/textureAtlas';
import { buildGiantSwordfishRig, type SwordfishRig } from '../swordfish/geometryBuilder';
import {
  exportSwordfishGLB,
  exportSwordfishOBJ,
  exportTextureAtlasPNG,
} from '../swordfish/exporters';
import {
  REFERENCE_SHEET_URL,
  type AnatomyPartId,
  type AnimationMode,
  type CameraPreset,
  type FocusedPart,
  type MeshStats,
} from '../swordfish/types';

export interface SwordfishViewportHandle {
  exportGLB: () => Promise<string>;
  exportOBJ: () => string;
  exportTexturePNG: () => string;
  resetCamera: () => void;
}

interface SwordfishViewportProps {
  animationMode: AnimationMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: CameraPreset; rev: number };
  onSelectPart: (part: FocusedPart) => void;
  onAtlasReady: (dataUrl: string, stats: MeshStats) => void;
}

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  hero: { pos: [5.5, 3.2, 6.4], target: [0.3, 1.8, 0] },
  front: { pos: [9.4, 1.9, 0.02], target: [0.4, 1.78, 0] },
  right: { pos: [0.35, 1.92, 9.8], target: [0.35, 1.78, 0] },
  left: { pos: [0.35, 1.92, -9.8], target: [0.35, 1.78, 0] },
  back: { pos: [-9.4, 1.9, 0.02], target: [0.1, 1.78, 0] },
};

// Module-scoped reusable vectors to guarantee zero GC inside the render loop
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

/** Procedural bright architectural blueprint drafting mat texture */
function createDraftingMatTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean drafting paper surface
  ctx.fillStyle = '#F4F7FA';
  ctx.fillRect(0, 0, size, size);

  // Subtle minor millimeter grid (32px intervals)
  ctx.strokeStyle = '#E1EAF2';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= size; i += 32) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  // Major blueprint ruler grid (128px intervals)
  ctx.strokeStyle = '#C7D7E6';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i <= size; i += 128) {
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, size);
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(size, i + 0.5);
  }
  ctx.stroke();

  // Center axes
  const cx = size / 2;
  const cy = size / 2;
  ctx.strokeStyle = '#9BB4CC';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, 64);
  ctx.lineTo(cx, size - 64);
  ctx.moveTo(64, cy);
  ctx.lineTo(size - 64, cy);
  ctx.stroke();

  // Turntable drafting compass ring & degree tick marks
  const outerR = 310;
  const innerR = 230;
  ctx.strokeStyle = '#B5C8DC';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = '#C5D5E4';
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Compass degree ticks
  ctx.strokeStyle = '#8FA9C2';
  for (let deg = 0; deg < 360; deg += 15) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 45 === 0;
    const r0 = outerR - (isMajor ? 14 : 7);
    const r1 = outerR + (isMajor ? 4 : 0);
    ctx.lineWidth = isMajor ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * r0, cy + Math.sin(rad) * r0);
    ctx.lineTo(cx + Math.cos(rad) * r1, cy + Math.sin(rad) * r1);
    ctx.stroke();
  }

  // Subtle architectural orientation labels matching the model sheet views
  ctx.fillStyle = '#6D87A0';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FRONT', cx + outerR + 46, cy);
  ctx.fillText('BACK', cx - outerR - 42, cy);
  ctx.fillText('RIGHT', cx, cy + outerR + 30);
  ctx.fillText('LEFT', cx, cy - outerR - 30);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 8);
  tex.needsUpdate = true;
  return tex;
}

/** Soft elliptical contact shadow grounding plane beneath the suspended Giant Swordfish */
function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, 0.42);
  const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, w * 0.44);
  grad.addColorStop(0, 'rgba(22, 36, 54, 0.34)');
  grad.addColorStop(0.52, 'rgba(30, 62, 96, 0.16)');
  grad.addColorStop(1, 'rgba(30, 62, 96, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, w * 0.46, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const SwordfishViewport = forwardRef<SwordfishViewportHandle, SwordfishViewportProps>(
  function SwordfishViewport(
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
      onAtlasReady,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Refs synced with React state so the WebGL lifecycle never remounts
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

    const callbacksRef = useRef({ onSelectPart, onAtlasReady });
    callbacksRef.current = { onSelectPart, onAtlasReady };

    const sceneRefs = useRef<{
      rig: SwordfishRig | null;
      textures: SwordfishTextureBundle | null;
      draftingFloor: THREE.Mesh | null;
      setCameraPreset: (preset: CameraPreset) => void;
    }>({
      rig: null,
      textures: null,
      draftingFloor: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async () => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('3D model is not ready yet.');
          return exportSwordfishGLB(rig.exportRoot);
        },
        exportOBJ: () => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('3D model is not ready yet.');
          return exportSwordfishOBJ(rig.exportRoot);
        },
        exportTexturePNG: () => {
          const tex = sceneRefs.current.textures;
          if (!tex) throw new Error('Texture atlas is not ready yet.');
          return exportTextureAtlasPNG(tex.diffuseCanvas);
        },
        resetCamera: () => {
          sceneRefs.current.setCameraPreset('hero');
        },
      }),
      []
    );

    // Trigger damped camera transition when preset button is clicked
    useEffect(() => {
      if (cameraRequest.rev > 0) {
        sceneRefs.current.setCameraPreset(cameraRequest.preset);
      }
    }, [cameraRequest]);

    // Sync voxel edges & blueprint floor visibility immediately
    useEffect(() => {
      const rig = sceneRefs.current.rig;
      if (rig) {
        const edges = (rig.edgeLinesGroup.userData.edgeMeshes ?? []) as THREE.LineSegments[];
        for (const e of edges) e.visible = showEdges;
      }
    }, [showEdges]);

    useEffect(() => {
      const floor = sceneRefs.current.draftingFloor;
      if (floor) floor.visible = showGrid;
    }, [showGrid]);

    // Sync anatomy part highlight / dimming when a part tab is selected
    useEffect(() => {
      const rig = sceneRefs.current.rig;
      if (!rig) return;
      const partIds: AnatomyPartId[] = ['head', 'bill', 'torso', 'rear', 'fins'];
      for (const pid of partIds) {
        const mat = rig.partMaterials[pid];
        const isSelected = focusedPart === 'all' || focusedPart === pid;
        mat.transparent = !isSelected;
        mat.opacity = isSelected ? 1.0 : 0.24;
        mat.depthWrite = isSelected;
        mat.needsUpdate = true;
      }
    }, [focusedPart]);

    // Primary WebGL lifecycle (initialized once on mount)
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
      scene.background = new THREE.Color('#F4F7FA');
      scene.fog = new THREE.Fog('#F4F7FA', 18, 42);

      // Mandatory studio reflections via RoomEnvironment on all devices
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.55;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.minDistance = 3.2;
      controls.maxDistance = 20;
      controls.maxPolarAngle = Math.PI * 0.495;
      controls.update();

      // Balanced 3-Point Bright Blueprint Drafting Studio Lighting
      const hemiLight = new THREE.HemisphereLight(0xf2f8ff, 0xd8e2ec, 1.15);
      hemiLight.position.set(0, 14, 0);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfffbf2, 1.75);
      keyLight.position.set(6.5, 11.5, 7.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.camera.left = -7;
      keyLight.shadow.camera.right = 7;
      keyLight.shadow.camera.top = 7;
      keyLight.shadow.camera.bottom = -7;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0xc2e9f7, 0.92);
      rimLight.position.set(-7.5, 6.0, -7.0);
      scene.add(rimLight);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Bright Architectural Blueprint Drafting Floor
      const matTexture = createDraftingMatTexture(maxAniso);
      const floorGeo = new THREE.PlaneGeometry(24, 24);
      const floorMat = new THREE.MeshStandardMaterial({
        map: matTexture,
        roughness: 0.92,
        metalness: 0.0,
      });
      const draftingFloor = new THREE.Mesh(floorGeo, floorMat);
      draftingFloor.rotation.x = -Math.PI / 2;
      draftingFloor.position.y = 0;
      draftingFloor.receiveShadow = true;
      draftingFloor.visible = stateRef.current.showGrid;
      scene.add(draftingFloor);

      // Soft Contact Shadow Grounding Plane (offset +0.025 on Y to avoid coplanar Z-fighting)
      const shadowTex = createContactShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(9.6, 4.6);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0.2, 0.025, 0);
      scene.add(contactShadow);

      // Build Procedural Crisp Minecraft-Style Pixel Texture Atlas & Blocky Giant Swordfish Rig
      const textures = createSwordfishTextureBundle(maxAniso);
      const rig = buildGiantSwordfishRig(textures);
      scene.add(rig.root);

      // Apply initial edges visibility
      const edges = (rig.edgeLinesGroup.userData.edgeMeshes ?? []) as THREE.LineSegments[];
      for (const e of edges) e.visible = stateRef.current.showEdges;

      // Pre-warm shaders on GPU
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // Camera transition state
      let camTransitionActive = false;
      const setCameraPreset = (preset: CameraPreset) => {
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
        textures,
        draftingFloor,
        setCameraPreset,
      };

      callbacksRef.current.onAtlasReady(textures.previewDataUrl, rig.stats);

      // Pointer click-to-inspect anatomy parts (ignores OrbitControls drags)
      let downX = 0;
      let downY = 0;
      const onPointerDown = (ev: PointerEvent) => {
        downX = ev.clientX;
        downY = ev.clientY;
      };
      const onPointerUp = (ev: PointerEvent) => {
        const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
        if (dist > 5) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        _pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObjects(rig.exportRoot.children, true);
        const meshHit = hits.find((h) => h.object instanceof THREE.Mesh && h.object.userData?.partId);
        if (meshHit) {
          const pid = meshHit.object.userData.partId as AnatomyPartId;
          callbacksRef.current.onSelectPart(
            stateRef.current.focusedPart === pid ? 'all' : pid
          );
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // WebGL context-loss recovery
      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglUnavailable(true);
      };
      const onContextRestored = () => {
        setWebglUnavailable(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      // Resize handler
      const resizeObserver = new ResizeObserver(() => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // Animation & Damping Loop (software WebGL safe with afterDraw pacing)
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

        // 1. Advance Animation Phase
        if (st.isPlaying && st.animationMode !== 'static' && !prefersReducedMotion) {
          animTime += dt * st.animSpeed;
        }

        // 2. Smoothly Damp Exploded View Offset (0..1)
        currentExplode = THREE.MathUtils.damp(currentExplode, st.explodeAmount, 7.5, dt);
        if (Math.abs(currentExplode - st.explodeAmount) < 0.0005) {
          currentExplode = st.explodeAmount;
        }

        // 3. Apply Hierarchical Skeletal Kinematics
        const p = rig.pivots;
        // Scale down swimming bend when exploded so parts stay cleanly readable
        const motionBlend = 1 - currentExplode * 0.72;

        let targetHeadYaw = 0;
        let targetAftYaw = 0;
        let targetRearYaw = 0;
        let targetPedYaw = 0;
        let targetTailYaw = 0;
        let targetBodyY = 1.85;
        let targetBodyRoll = 0;
        let targetBodyPitch = 0;
        let targetBodyX = -0.25;
        let targetPecFlap = 0;
        let targetJawOpen = 0;

        if (st.animationMode === 'swim') {
          const w = animTime * 3.1;
          targetBodyY = 1.85 + Math.sin(w * 0.5) * 0.1 * motionBlend;
          targetBodyRoll = Math.sin(w) * 0.045 * motionBlend;
          targetHeadYaw = Math.sin(w + 0.55) * 0.05 * motionBlend;
          targetAftYaw = Math.sin(w - 0.55) * 0.1 * motionBlend;
          targetRearYaw = Math.sin(w - 1.15) * 0.16 * motionBlend;
          targetPedYaw = Math.sin(w - 1.75) * 0.22 * motionBlend;
          targetTailYaw = Math.sin(w - 2.35) * 0.34 * motionBlend;
          targetPecFlap = Math.sin(w * 0.5 + 0.4) * 0.09 * motionBlend;
          targetJawOpen = (Math.sin(w * 0.5) * 0.5 + 0.5) * 0.03 * motionBlend;
        } else if (st.animationMode === 'idle') {
          const w = animTime * 1.45;
          targetBodyY = 1.88 + Math.sin(w) * 0.12 * motionBlend;
          targetBodyPitch = Math.cos(w) * 0.025 * motionBlend;
          targetHeadYaw = Math.sin(w * 0.8 + 0.4) * 0.03 * motionBlend;
          targetAftYaw = Math.sin(w - 0.4) * 0.05 * motionBlend;
          targetRearYaw = Math.sin(w - 0.9) * 0.08 * motionBlend;
          targetPedYaw = Math.sin(w - 1.4) * 0.12 * motionBlend;
          targetTailYaw = Math.sin(w - 1.9) * 0.18 * motionBlend;
          targetPecFlap = Math.sin(w + 0.5) * 0.14 * motionBlend;
        } else if (st.animationMode === 'lunge') {
          const cycle = (animTime * 0.85) % 1;
          // 0..0.45 coil up, 0.45..0.68 explosive forward strike, 0.68..1.0 recover
          let thrust = 0;
          let whip = 0;
          if (cycle < 0.45) {
            const u = cycle / 0.45;
            thrust = -0.35 * Math.sin(u * Math.PI * 0.5);
            whip = Math.sin(u * Math.PI) * 0.32;
          } else if (cycle < 0.68) {
            const u = (cycle - 0.45) / 0.23;
            thrust = -0.35 + 1.05 * Math.sin(u * Math.PI * 0.5);
            whip = -Math.sin(u * Math.PI) * 0.48;
          } else {
            const u = (cycle - 0.68) / 0.32;
            thrust = 0.7 * (1 - u);
            whip = Math.sin(u * Math.PI * 2) * 0.15 * (1 - u);
          }
          targetBodyX = -0.25 + thrust * 0.55 * motionBlend;
          targetBodyY = 1.85 + Math.abs(thrust) * 0.08 * motionBlend;
          targetBodyPitch = -thrust * 0.04 * motionBlend;
          targetHeadYaw = -whip * 0.16 * motionBlend;
          targetAftYaw = whip * 0.34 * motionBlend;
          targetRearYaw = whip * 0.5 * motionBlend;
          targetPedYaw = whip * 0.62 * motionBlend;
          targetTailYaw = whip * 0.85 * motionBlend;
          targetPecFlap = -Math.max(0, thrust) * 0.24 * motionBlend;
          targetJawOpen = Math.max(0, thrust) * 0.14 * motionBlend;
        }

        const dampRate = 9.0;
        rig.exportRoot.position.x = THREE.MathUtils.damp(rig.exportRoot.position.x, targetBodyX, dampRate, dt);
        rig.exportRoot.position.y = THREE.MathUtils.damp(rig.exportRoot.position.y, targetBodyY, dampRate, dt);
        p.bodyRoot.rotation.x = THREE.MathUtils.damp(p.bodyRoot.rotation.x, targetBodyRoll, dampRate, dt);
        p.bodyRoot.rotation.z = THREE.MathUtils.damp(p.bodyRoot.rotation.z, targetBodyPitch, dampRate, dt);
        p.head.rotation.y = THREE.MathUtils.damp(p.head.rotation.y, targetHeadYaw, dampRate, dt);
        p.aftTorso.rotation.y = THREE.MathUtils.damp(p.aftTorso.rotation.y, targetAftYaw, dampRate, dt);
        p.rearBody.rotation.y = THREE.MathUtils.damp(p.rearBody.rotation.y, targetRearYaw, dampRate, dt);
        p.peduncle.rotation.y = THREE.MathUtils.damp(p.peduncle.rotation.y, targetPedYaw, dampRate, dt);
        p.tailFin.rotation.y = THREE.MathUtils.damp(p.tailFin.rotation.y, targetTailYaw, dampRate, dt);
        p.jaw.rotation.z = THREE.MathUtils.damp(p.jaw.rotation.z, -targetJawOpen, dampRate, dt);
        p.pecRight.rotation.x = THREE.MathUtils.damp(p.pecRight.rotation.x, 0.74 + targetPecFlap, dampRate, dt);
        p.pecLeft.rotation.x = THREE.MathUtils.damp(p.pecLeft.rotation.x, -0.74 - targetPecFlap, dampRate, dt);

        // Keep contact shadow aligned underneath the swordfish
        contactShadow.position.x = rig.exportRoot.position.x + 0.42;
        const heightScale = THREE.MathUtils.clamp(1.12 - (rig.exportRoot.position.y - 1.85) * 0.18, 0.85, 1.2);
        contactShadow.scale.set(heightScale + currentExplode * 0.25, heightScale, 1);

        // 4. Update Exploded Positions & Blueprint Dashed Connector Lines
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

        // 5. Damped Camera Preset Transitions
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
        textures.dispose();
        matTexture.dispose();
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
        <div className="w-full h-full flex items-center justify-center bg-[#F4F7FA] p-8">
          <div className="max-w-lg w-full bg-white border border-[#D5E0EA] rounded-xl p-6 text-center shadow-sm">
            <img
              src={REFERENCE_SHEET_URL}
              alt="Giant Swordfish Blocky Model Sheet Reference"
              referrerPolicy="no-referrer"
              className="w-full h-64 object-contain rounded-lg bg-[#F4F7FA] mb-4"
            />
            <h2 className="font-display text-lg font-semibold text-[#162436]">
              3D WebGL viewport is temporarily unavailable
            </h2>
            <p className="text-sm text-[#52677D] mt-1">
              Your browser graphics context was interrupted. Reload the page or enable hardware acceleration to inspect the 3D Giant Swordfish mesh.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing select-none"
        aria-label="Interactive 3D Giant Swordfish Blocky Mesh Viewport"
      />
    );
  }
);
