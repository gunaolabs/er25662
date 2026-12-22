import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTwoHeadedSerpentRig, type SerpentFishRig } from '../serpentfish/geometryBuilder';
import { exportSerpentFishGLB, exportSerpentFishOBJ } from '../serpentfish/exporters';
import {
  SERPENT_FISH_REFERENCE_SHEET_URL,
  type FocusedSerpentFishPart,
  type SerpentFishAnimMode,
  type SerpentFishCameraPreset,
  type SerpentFishExportTarget,
  type SerpentFishMeshStats,
  type SerpentFishPartId,
} from '../serpentfish/types';

export interface SerpentFishViewportHandle {
  exportGLB: (target?: SerpentFishExportTarget) => Promise<string>;
  exportOBJ: (target?: SerpentFishExportTarget) => string;
  resetCamera: () => void;
}

interface SerpentFishViewportProps {
  animationMode: SerpentFishAnimMode;
  isPlaying: boolean;
  animSpeed: number;
  explodeAmount: number;
  focusedPart: FocusedSerpentFishPart;
  showEdges: boolean;
  showGrid: boolean;
  cameraRequest: { preset: SerpentFishCameraPreset; rev: number };
  onSelectPart: (part: FocusedSerpentFishPart) => void;
  onStatsReady: (stats: SerpentFishMeshStats) => void;
}

const CAMERA_PRESETS: Record<
  SerpentFishCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  hero: { pos: [9.4, 5.2, 9.2], target: [0.1, 2.3, 0.35] },
  side: { pos: [17.2, 2.6, 0.1], target: [0, 2.35, 0.1] },
  front: { pos: [0.02, 2.7, 13.4], target: [0, 2.4, 2.6] },
  back: { pos: [0.02, 3.1, -13.8], target: [0, 2.35, -0.8] },
  top: { pos: [0.02, 18.6, 0.15], target: [0, 2.3, 0.05] },
  bottom: { pos: [0.02, -13.8, 0.15], target: [0, 2.25, 0.05] },
};

const _vecA = new THREE.Vector3();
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

function createSerpentBlueprintMat(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#EEF4F9';
  ctx.fillRect(0, 0, size, size);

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

  ctx.strokeStyle = '#96B2CB';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(cx, 56);
  ctx.lineTo(cx, size - 56);
  ctx.moveTo(56, cy);
  ctx.lineTo(size - 56, cy);
  ctx.stroke();

  ctx.strokeStyle = '#AFC6DC';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(cx - 210, cy - 390, 420, 780);

  ctx.setLineDash([8, 7]);
  ctx.strokeStyle = '#C0D4E5';
  ctx.beginPath();
  ctx.arc(cx, cy, 325, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#557592';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FRONT · TWIN HEADS', cx, cy + 422);
  ctx.fillText('AFT · SERPENT TAIL', cx, cy - 422);
  ctx.fillText('LENGTH ~96 STUDS', cx + 286, cy - 22);
  ctx.fillText('SCALE: 1 STUD', cx - 286, cy - 22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(Math.max(maxAnisotropy, 1), 8);
  tex.needsUpdate = true;
  return tex;
}

function createSerpentContactShadow(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(0.54, 1.18);
  const grad = ctx.createRadialGradient(0, 0, 22, 0, 0, size * 0.42);
  grad.addColorStop(0, 'rgba(20, 42, 54, 0.28)');
  grad.addColorStop(0.55, 'rgba(24, 54, 68, 0.12)');
  grad.addColorStop(1, 'rgba(24, 54, 68, 0)');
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

export const SerpentFishViewport = forwardRef<SerpentFishViewportHandle, SerpentFishViewportProps>(
  function SerpentFishViewport(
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
      rig: SerpentFishRig | null;
      draftingFloor: THREE.Mesh | null;
      contactShadow: THREE.Mesh | null;
      setCameraPreset: (preset: SerpentFishCameraPreset) => void;
    }>({
      rig: null,
      draftingFloor: null,
      contactShadow: null,
      setCameraPreset: () => {},
    });

    useImperativeHandle(
      ref,
      () => ({
        exportGLB: async (target: SerpentFishExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Two-Headed Serpent Fish 3D model is not ready yet.');
          const node =
            target === 'heads'
              ? rig.headsExportRoot
              : target === 'tail'
                ? rig.tailExportRoot
                : rig.exportRoot;
          return exportSerpentFishGLB(node, target);
        },
        exportOBJ: (target: SerpentFishExportTarget = 'full') => {
          const rig = sceneRefs.current.rig;
          if (!rig) throw new Error('Two-Headed Serpent Fish 3D model is not ready yet.');
          const node =
            target === 'heads'
              ? rig.headsExportRoot
              : target === 'tail'
                ? rig.tailExportRoot
                : rig.exportRoot;
          return exportSerpentFishOBJ(node, target);
        },
        resetCamera: () => sceneRefs.current.setCameraPreset('hero'),
      }),
      []
    );

    useEffect(() => {
      if (cameraRequest.rev > 0) {
        sceneRefs.current.setCameraPreset(cameraRequest.preset);
      }
    }, [cameraRequest.preset, cameraRequest.rev]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const maxDpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(maxDpr);
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.06;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#EEF4F9');

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;

      const camera = new THREE.PerspectiveCamera(
        38,
        Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1),
        0.1,
        140
      );
      camera.position.set(...CAMERA_PRESETS.hero.pos);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.065;
      controls.minDistance = 4.2;
      controls.maxDistance = 36;
      controls.maxPolarAngle = Math.PI * 0.94;
      controls.target.set(...CAMERA_PRESETS.hero.target);
      controls.update();

      // Crisp bright oceanic studio lighting so teal armor, pale steel belly & cyan glow read vividly
      const hemi = new THREE.HemisphereLight('#FFFFFF', '#B7CCE0', 0.92);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#FFFDF7', 1.48);
      keyLight.position.set(11, 15, 11);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(2048, 2048);
        keyLight.shadow.camera.near = 2;
        keyLight.shadow.camera.far = 42;
        keyLight.shadow.camera.left = -10;
        keyLight.shadow.camera.right = 10;
        keyLight.shadow.camera.top = 10;
        keyLight.shadow.camera.bottom = -10;
        keyLight.shadow.bias = -0.0004;
      }
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#BCEBFF', 0.85);
      rimLight.position.set(-10, 8, -11);
      scene.add(rimLight);

      const underFill = new THREE.DirectionalLight('#D8ECF5', 0.55);
      underFill.position.set(2, -9, 6);
      scene.add(underFill);

      // Drafting Blueprint Floor & Contact Shadow
      const floorTex = createSerpentBlueprintMat(renderer.capabilities.getMaxAnisotropy());
      const floorGeo = new THREE.PlaneGeometry(24, 24);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.94,
        metalness: 0.02,
      });
      const draftingFloor = new THREE.Mesh(floorGeo, floorMat);
      draftingFloor.rotation.x = -Math.PI / 2;
      draftingFloor.position.y = 0;
      draftingFloor.receiveShadow = true;
      draftingFloor.visible = stateRef.current.showGrid;
      scene.add(draftingFloor);

      const shadowTex = createSerpentContactShadow();
      const shadowGeo = new THREE.PlaneGeometry(14.8, 16.2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      });
      const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
      contactShadow.rotation.x = -Math.PI / 2;
      contactShadow.position.set(0.15, 0.015, 0.05);
      scene.add(contactShadow);

      // Build the Two-Headed Serpent Fish Rig
      const rig = buildTwoHeadedSerpentRig(renderer.capabilities.getMaxAnisotropy(), isSoftwareGl);
      scene.add(rig.root);
      callbacksRef.current.onStatsReady(rig.stats);

      // Camera transition state
      let isTransitioning = false;
      const setCameraPreset = (preset: SerpentFishCameraPreset) => {
        const def = CAMERA_PRESETS[preset];
        _targetCamPos.set(...def.pos);
        _targetLookAt.set(...def.target);
        isTransitioning = true;
      };

      sceneRefs.current = {
        rig,
        draftingFloor,
        contactShadow,
        setCameraPreset,
      };

      const onControlStart = () => {
        isTransitioning = false;
      };
      controls.addEventListener('start', onControlStart);

      // Click-to-isolate anatomy part raycasting
      let downX = 0;
      let downY = 0;
      const onPointerDown = (ev: PointerEvent) => {
        downX = ev.clientX;
        downY = ev.clientY;
      };
      const onPointerUp = (ev: PointerEvent) => {
        if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 6) return;
        const rect = renderer.domElement.getBoundingClientRect();
        _pointerNdc.set(
          ((ev.clientX - rect.left) / rect.width) * 2 - 1,
          -((ev.clientY - rect.top) / rect.height) * 2 + 1
        );
        _raycaster.setFromCamera(_pointerNdc, camera);
        const hits = _raycaster.intersectObject(rig.creatureRoot, true);
        const meshHit = hits.find((h) => h.object instanceof THREE.Mesh && h.object.userData?.partId);
        if (meshHit) {
          const clicked = meshHit.object.userData.partId as SerpentFishPartId;
          const next: FocusedSerpentFishPart =
            stateRef.current.focusedPart === clicked ? 'all' : clicked;
          callbacksRef.current.onSelectPart(next);
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Resize observer
      const ro = new ResizeObserver(() => {
        if (!container) return;
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      ro.observe(container);

      // Animation loop
      let rafId = 0;
      let lastTime = performance.now();
      let animClock = 0;
      let smoothExplode = stateRef.current.explodeAmount;
      let prevFocused: FocusedSerpentFishPart = 'all';
      let prevEdges = !stateRef.current.showEdges;
      let prevGrid = !stateRef.current.showGrid;
      const allPartIds: SerpentFishPartId[] = ['heads', 'torso', 'dorsal', 'fins', 'tail'];

      const applyPartFocus = (focus: FocusedSerpentFishPart) => {
        for (const pid of allPartIds) {
          const dimmed = focus !== 'all' && focus !== pid;
          for (const mat of rig.partMaterials[pid]) {
            const baseOp = (mat.userData.baseOpacity as number) ?? 1;
            const baseTrans = (mat.userData.baseTransparent as boolean) ?? false;
            mat.transparent = dimmed ? true : baseTrans;
            mat.opacity = dimmed ? Math.min(baseOp, 0.18) : baseOp;
            mat.depthWrite = dimmed ? false : !baseTrans || baseOp > 0.75;
            mat.needsUpdate = true;
          }
        }
      };

      const animate = (now: number) => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;

        const st = stateRef.current;

        if (st.showEdges !== prevEdges) {
          prevEdges = st.showEdges;
          for (const line of rig.edgeMeshes) line.visible = st.showEdges;
        }
        if (st.showGrid !== prevGrid) {
          prevGrid = st.showGrid;
          draftingFloor.visible = st.showGrid;
        }
        if (st.focusedPart !== prevFocused) {
          prevFocused = st.focusedPart;
          applyPartFocus(st.focusedPart);
        }

        // Smooth exploded-view interpolation
        smoothExplode = THREE.MathUtils.lerp(smoothExplode, st.explodeAmount, 1 - Math.exp(-dt * 9));
        for (const ex of rig.explodables) {
          _vecA.copy(ex.basePos).addScaledVector(ex.explodeOffset, smoothExplode);
          ex.object.position.copy(_vecA);
        }

        // Advance biological animation clock
        if (st.isPlaying && st.animationMode !== 'static') {
          animClock += dt * st.animSpeed;
        }

        // Reset / Drive Serpent Fish Animation Modes
        if (st.animationMode === 'static') {
          rig.creatureRoot.position.set(0, 2.35, 0.35);
          rig.creatureRoot.rotation.set(0, 0, 0);
          for (const h of rig.heads) {
            h.rootPivot.rotation.set(h.basePitch, h.baseYaw, 0);
            h.jawPivot.rotation.x = h.baseJawOpen;
          }
          for (const seg of rig.tailSegments) {
            seg.pivot.rotation.set(seg.basePitch, seg.baseYaw, 0);
          }
          rig.caudalFinPivot.rotation.set(0, 0, 0);
          rig.pecPivotL.rotation.set(0.08, 0.06, 0.54);
          rig.pecPivotR.rotation.set(0.08, -0.06, -0.54);
          rig.pelvPivotL.rotation.set(0.06, 0.08, 0.48);
          rig.pelvPivotR.rotation.set(0.06, -0.08, -0.48);
          rig.eyeMat.emissiveIntensity = 1.75;
          rig.bioNodeMat.emissiveIntensity = 1.25;
        } else if (st.animationMode === 'strike') {
          // Fierce predatory surge with alternating twin-head lunges & snapping jaws!
          const t = animClock * 3.1;
          const surge = Math.sin(t) * 0.45;
          rig.creatureRoot.position.set(Math.sin(t * 0.5) * 0.16, 2.35 + Math.sin(t * 2) * 0.12, 0.35 + surge);
          rig.creatureRoot.rotation.set(Math.sin(t) * 0.05, Math.sin(t * 0.5) * 0.08, Math.cos(t) * 0.04);

          for (const h of rig.heads) {
            const phase = h.side < 0 ? 0 : Math.PI * 0.85;
            const snapWave = Math.max(0, Math.sin(t + phase));
            const biteOpen = 0.08 + Math.pow(snapWave, 1.4) * 0.56;
            h.rootPivot.rotation.set(
              h.basePitch - Math.sin(t + phase) * 0.14,
              h.baseYaw + h.side * 0.12 + Math.cos(t + phase) * 0.12,
              h.side * Math.sin(t + phase) * 0.08
            );
            h.jawPivot.rotation.x = biteOpen;
          }

          // Tight powerful S-coil whip down all 12 tail segments
          for (const seg of rig.tailSegments) {
            const k = seg.index;
            const amp = THREE.MathUtils.lerp(0.14, 0.32, k / 11);
            seg.pivot.rotation.y = seg.baseYaw * 0.65 + Math.sin(t * 1.4 - k * 0.55) * amp;
            seg.pivot.rotation.x = seg.basePitch + Math.cos(t * 1.4 - k * 0.4) * 0.04;
          }
          rig.caudalFinPivot.rotation.y = Math.sin(t * 1.4 - 6.8) * 0.42;

          // Aggressive fin flare
          const flare = Math.sin(t) * 0.24;
          rig.pecPivotL.rotation.set(0.08 + flare * 0.4, 0.12 + flare * 0.5, 0.48 - flare * 0.45);
          rig.pecPivotR.rotation.set(0.08 + flare * 0.4, -0.12 - flare * 0.5, -0.48 + flare * 0.45);
          rig.pelvPivotL.rotation.set(0.06, 0.08 - flare * 0.3, 0.48 + flare * 0.3);
          rig.pelvPivotR.rotation.set(0.06, -0.08 + flare * 0.3, -0.48 - flare * 0.3);

          rig.eyeMat.emissiveIntensity = 1.9 + Math.abs(Math.sin(t * 1.5)) * 1.1;
          rig.bioNodeMat.emissiveIntensity = 1.25 + Math.abs(Math.sin(t)) * 0.85;
        } else {
          // 'swim' (traveling sinusoidal S-wave) or 'prowl' (deep abyssal glide)
          const isProwl = st.animationMode === 'prowl';
          const freq = isProwl ? 1.35 : 2.35;
          const t = animClock * freq;
          const waveMult = isProwl ? 0.72 : 1.0;

          rig.creatureRoot.position.set(
            Math.sin(t) * 0.18 * waveMult,
            2.35 + Math.sin(t * 1.3) * 0.14,
            0.35 + Math.cos(t * 0.6) * 0.08
          );
          rig.creatureRoot.rotation.set(
            Math.sin(t * 1.3) * 0.03,
            Math.cos(t) * 0.065 * waveMult,
            Math.sin(t) * 0.045 * waveMult
          );

          // Twin heads counter-swaying with living staggered jaw respiration
          for (const h of rig.heads) {
            const phase = h.side < 0 ? 0 : 1.35;
            h.rootPivot.rotation.set(
              h.basePitch + Math.sin(t * 0.9 + phase) * 0.06,
              h.baseYaw + Math.sin(t + phase * 0.5) * 0.09 * waveMult,
              Math.cos(t + phase) * 0.04
            );
            h.jawPivot.rotation.x = h.baseJawOpen + Math.sin(t * 1.2 + phase) * 0.11;
          }

          // Traveling sinusoidal swim wave down all 12 nested tail segments
          for (const seg of rig.tailSegments) {
            const k = seg.index;
            const amp = THREE.MathUtils.lerp(0.11, 0.27, k / 11) * waveMult;
            const wave = Math.sin(t - k * 0.52);
            seg.pivot.rotation.y = seg.baseYaw * 0.55 + wave * amp;
            seg.pivot.rotation.x = seg.basePitch + Math.sin(t * 0.8 - k * 0.38) * 0.025;
          }
          rig.caudalFinPivot.rotation.y = Math.sin(t - 6.4) * 0.34 * waveMult;

          // Graceful underwater pectoral & pelvic fin feathering
          const strokeL = Math.sin(t - 0.6) * 0.18 * waveMult;
          const strokeR = Math.sin(t - 0.6 + (isProwl ? 0.25 : 0)) * 0.18 * waveMult;
          rig.pecPivotL.rotation.set(0.08 + strokeL * 0.5, 0.06 + strokeL * 0.4, 0.54 + strokeL);
          rig.pecPivotR.rotation.set(0.08 + strokeR * 0.5, -0.06 - strokeR * 0.4, -0.54 - strokeR);
          rig.pelvPivotL.rotation.set(0.06 - strokeL * 0.4, 0.08, 0.48 - strokeL * 0.6);
          rig.pelvPivotR.rotation.set(0.06 - strokeR * 0.4, -0.08, -0.48 + strokeR * 0.6);

          // Gentle rhythmic bioluminescence pulse
          const pulse = 0.5 + 0.5 * Math.sin(t * 0.9);
          rig.eyeMat.emissiveIntensity = 1.65 + pulse * 0.45;
          rig.bioNodeMat.emissiveIntensity = 1.05 + pulse * 0.6;
        }

        // Damped camera preset glide
        if (isTransitioning) {
          const alpha = 1 - Math.exp(-dt * 7.5);
          camera.position.lerp(_targetCamPos, alpha);
          controls.target.lerp(_targetLookAt, alpha);
          if (
            camera.position.distanceTo(_targetCamPos) < 0.03 &&
            controls.target.distanceTo(_targetLookAt) < 0.03
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetLookAt);
            isTransitioning = false;
          }
        }

        controls.update();
        renderer.render(scene, camera);
      };

      rafId = window.requestAnimationFrame(animate);

      return () => {
        window.cancelAnimationFrame(rafId);
        ro.disconnect();
        controls.removeEventListener('start', onControlStart);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        controls.dispose();
        rig.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        floorTex.dispose();
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        envTexture.dispose();
        pmrem.dispose();
        renderer.dispose();
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-[#EEF4F9] p-8">
          <div className="max-w-lg bg-white border border-[#D5E0EA] rounded-xl p-6 text-center shadow-sm">
            <img
              src={SERPENT_FISH_REFERENCE_SHEET_URL}
              alt="Two-Headed Serpent Fish Master Model Sheet"
              className="w-full h-auto rounded-lg border border-[#E5EDF4] mb-4"
            />
            <p className="text-sm font-semibold text-[#162436]">WebGL Preview Unavailable</p>
            <p className="text-xs text-[#52677D] mt-1">
              Enable hardware or WebGL2 graphics in your browser to inspect the interactive 3D Two-Headed Serpent Fish mesh.
            </p>
          </div>
        </div>
      );
    }

    return <div ref={mountRef} className="w-full h-full select-none cursor-grab active:cursor-grabbing" />;
  }
);
