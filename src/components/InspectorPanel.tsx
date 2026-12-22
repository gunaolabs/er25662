import {
  Eye,
  EyeOff,
  Trash2,
  Plus,
  Copy,
  FlipHorizontal2,
  Combine,
  RotateCcw,
  KeyRound,
  X,
  Scissors,
  ChevronUp,
  ChevronDown,
  Check,
  Target,
  Crosshair,
  AlertCircle,
} from 'lucide-react';
import {
  MATERIAL_PRESETS,
  type AnimationClipData,
  type BoneData,
  type BoneHandleEnd,
  type EditElementMode,
  type IKChainData,
  type InterpolationMode,
  type MeshModifier,
  type MeshObjectData,
  type MeshSubMode,
  type ProportionalFalloff,
  type RigSubMode,
  type SculptBrush,
  type SliceAxis,
  type Vec3Tuple,
  type WeightBrushMode,
  type WireframeSettings,
  type WorkspaceMode,
} from '../studio/types';
import { computeMeshStats } from '../studio/meshOps';
import { collectBoneSubtreeIds, computeBoneRestSegments } from '../studio/rigOps';

export interface InspectorPanelProps {
  open: boolean;
  onClose: () => void;
  workspaceMode: WorkspaceMode;
  meshSubMode: MeshSubMode;
  editElementMode: EditElementMode;
  rigSubMode: RigSubMode;
  meshes: MeshObjectData[];
  bones: BoneData[];
  ikChains: IKChainData[];
  clips: AnimationClipData[];
  activeClip: AnimationClipData | null;
  currentFrame: number;
  selectedMeshId: string | null;
  selectedBoneId: string | null;
  selectedBoneHandle: BoneHandleEnd | null;
  selectedIKChainId: string | null;
  selectedVertices: number[];
  selectedEdges: string[];
  selectedFaces: number[];
  activePoseMap: Map<string, { rotation: Vec3Tuple; position: Vec3Tuple }> | null;
  wireSettings: WireframeSettings;
  sculptBrush: SculptBrush;
  sculptRadius: number;
  sculptStrength: number;
  symmetryX: boolean;
  boxSelectActive: boolean;
  proportionalEnabled: boolean;
  proportionalRadius: number;
  proportionalFalloff: ProportionalFalloff;
  weldThreshold: number;
  extrudeAmount: number;
  insetAmount: number;
  bevelWidth: number;
  loopCutActive: boolean;
  loopCutSlide: number;
  knifeActive: boolean;
  knifeAxis: SliceAxis;
  knifeOffset: number;
  skinMethod: 'heat' | 'distance';
  skinFalloff: number;
  skinSmoothing: number;
  showWeightPaint: boolean;
  weightBrushMode: WeightBrushMode;
  weightBrushRadius: number;
  weightBrushStrength: number;
  weightBrushTarget: number;
  weightAutoNormalize: boolean;
  keepChildrenConnected: boolean;
  ikEnabled: boolean;
  onToggleWeightPaint: (v: boolean) => void;
  onChangeWireSettings: (next: WireframeSettings) => void;
  onChangeMeshSubMode: (m: MeshSubMode) => void;
  onChangeEditElementMode: (m: EditElementMode) => void;
  onChangeRigSubMode: (m: RigSubMode) => void;
  onChangeSculptBrush: (b: SculptBrush) => void;
  onChangeSculptRadius: (v: number) => void;
  onChangeSculptStrength: (v: number) => void;
  onToggleSymmetryX: () => void;
  onToggleBoxSelect: () => void;
  onToggleProportional: () => void;
  onChangeProportionalRadius: (v: number) => void;
  onChangeProportionalFalloff: (f: ProportionalFalloff) => void;
  onChangeWeldThreshold: (v: number) => void;
  onSelectLinked: () => void;
  onGrowSelection: () => void;
  onShrinkSelection: () => void;
  onSelectAll: () => void;
  onInvertSelection: () => void;
  onBridgeLoops: () => void;
  onFillSelection: () => void;
  onMergeByDistance: () => void;
  onDissolveSelection: () => void;
  onDeleteSelection: () => void;
  onRecalcNormals: () => void;
  onAddModifier: (type: 'mirror' | 'subsurf') => void;
  onUpdateModifier: (modId: string, patch: Partial<MeshModifier>) => void;
  onRemoveModifier: (modId: string) => void;
  onMoveModifier: (modId: string, dir: -1 | 1) => void;
  onApplyModifier: (modId: string) => void;
  onChangeExtrudeAmount: (v: number) => void;
  onChangeInsetAmount: (v: number) => void;
  onChangeBevelWidth: (v: number) => void;
  onToggleLoopCut: () => void;
  onChangeLoopCutSlide: (v: number) => void;
  onToggleKnife: () => void;
  onChangeKnifeAxis: (a: SliceAxis) => void;
  onChangeKnifeOffset: (v: number) => void;
  onApplyExtrude: () => void;
  onApplyInset: () => void;
  onApplyBevel: () => void;
  onApplyKnifeSlice: () => void;
  onChangeSkinMethod: (m: 'heat' | 'distance') => void;
  onChangeSkinFalloff: (v: number) => void;
  onChangeSkinSmoothing: (v: number) => void;
  onChangeWeightBrushMode: (m: WeightBrushMode) => void;
  onChangeWeightBrushRadius: (v: number) => void;
  onChangeWeightBrushStrength: (v: number) => void;
  onChangeWeightBrushTarget: (v: number) => void;
  onToggleWeightAutoNormalize: () => void;
  onSelectBoneHandle: (boneId: string, handle: BoneHandleEnd | null) => void;
  onToggleKeepChildrenConnected: () => void;
  onReparentBone: (boneId: string, newParentId: string | null) => void;
  onSnapBoneToMesh: () => void;
  onToggleIK: () => void;
  onSelectIKChain: (chainId: string | null) => void;
  onToggleIKChainEnabled: (chainId: string) => void;
  onBakeIKKeyframe: () => void;
  onSelectMesh: (id: string | null) => void;
  onSelectBone: (id: string | null) => void;
  onToggleMeshVisible: (id: string) => void;
  onToggleBoneVisible: (id: string) => void;
  onDeleteMesh: (id: string) => void;
  onDeleteBone: (id: string) => void;
  onRenameMesh: (id: string, name: string) => void;
  onRenameBone: (id: string, name: string) => void;
  onUpdateMeshTransform: (id: string, pos: Vec3Tuple, rot: Vec3Tuple, scale: Vec3Tuple) => void;
  onUpdateMeshMaterial: (id: string, color: string, roughness: number, metalness: number) => void;
  onToggleFlatShading: (id: string) => void;
  onSubdivide: () => void;
  onExtrudeTop: () => void;
  onDeform: (op: 'taper' | 'twist' | 'inflate' | 'mirrorX', amount: number) => void;
  onMergeAllMeshes: () => void;
  onMoveSelectedVertex: (pos: Vec3Tuple) => void;
  onAddChildBone: () => void;
  onMirrorBone: () => void;
  onAutoBindSkin: () => void;
  onAutoRigPreset: (kind: 'humanoid' | 'quadruped' | 'spine') => void;
  onUpdateBoneTransform: (id: string, rot: Vec3Tuple, pos: Vec3Tuple, mode: RigSubMode) => void;
  onResetPose: () => void;
  onInsertKeyframe: () => void;
  onDeleteKeyframeAtCurrent: () => void;
  onUpdateClipMeta: (clipId: string, patch: Partial<Pick<AnimationClipData, 'name' | 'durationFrames' | 'fps' | 'loop' | 'interpolation'>>) => void;
  onDuplicateClip: () => void;
  onDeleteClip: () => void;
  onCreateClip: () => void;
}

const radToDeg = (r: number) => Math.round((r * 180) / Math.PI * 10) / 10;
const degToRad = (d: number) => (d * Math.PI) / 180;
const fmt = (n: number) => Math.round(n * 100) / 100;

function Vec3Row({
  label,
  value,
  step = 0.05,
  isDegrees = false,
  onChange,
}: {
  label: string;
  value: Vec3Tuple;
  step?: number;
  isDegrees?: boolean;
  onChange: (next: Vec3Tuple) => void;
}) {
  const axes = ['X', 'Y', 'Z'] as const;
  const colors = ['text-[#e06c75]', 'text-[#89c07e]', 'text-[#61afef]'];
  return (
    <div className="space-y-1">
      <span className="block text-[11px] text-[#9a9aa2]">{label}</span>
      <div className="grid grid-cols-3 gap-1">
        {axes.map((axis, idx) => (
          <label
            key={axis}
            className="flex items-center gap-1 rounded border border-[#38383c] bg-[#1a1a1d] px-1.5 py-1 focus-within:border-[#e87d2f]"
          >
            <span className={`text-[10px] font-semibold ${colors[idx]}`}>{axis}</span>
            <input
              type="number"
              step={isDegrees ? 1 : step}
              value={isDegrees ? radToDeg(value[idx]) : fmt(value[idx])}
              onChange={(e) => {
                const raw = parseFloat(e.target.value);
                if (Number.isNaN(raw)) return;
                const next: Vec3Tuple = [...value];
                next[idx] = isDegrees ? degToRad(raw) : raw;
                onChange(next);
              }}
              className="studio-num w-full bg-transparent text-right font-mono text-[11px] tabular-nums text-[#e6e6e9] outline-none"
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function InspectorPanel(props: InspectorPanelProps) {
  if (!props.open) return null;

  const selectedMesh = props.meshes.find((m) => m.id === props.selectedMeshId) ?? null;
  const selectedBone = props.bones.find((b) => b.id === props.selectedBoneId) ?? null;
  const selectedStats = selectedMesh ? computeMeshStats(selectedMesh.geometry) : null;

  const hasKeyAtFrame = Boolean(
    props.activeClip &&
      selectedBone &&
      props.activeClip.tracks
        .find((t) => t.boneId === selectedBone.id)
        ?.keyframes.some((k) => k.frame === Math.round(props.currentFrame))
  );

  const selectionSummary =
    props.editElementMode === 'vertex'
      ? `${props.selectedVertices.length} vert${props.selectedVertices.length === 1 ? '' : 's'}`
      : props.editElementMode === 'edge'
        ? `${props.selectedEdges.length} edge${props.selectedEdges.length === 1 ? '' : 's'}`
        : `${props.selectedFaces.length} face${props.selectedFaces.length === 1 ? '' : 's'}`;

  return (
    <aside
      aria-label="Scene outliner and properties"
      className="flex w-[276px] max-w-[85vw] shrink-0 flex-col border-l border-[#38383c] bg-[#232326] h-full overflow-hidden z-20"
    >
      <div className="flex items-center justify-between border-b border-[#343438] px-3 py-1.5">
        <span className="text-[11px] font-semibold tracking-wide text-[#b4b4bc]">
          Outliner & Properties
        </span>
        <button
          type="button"
          onClick={props.onClose}
          aria-label="Hide inspector"
          className="rounded p-1 text-[#9a9aa2] hover:bg-[#323236] hover:text-white transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Outliner Section */}
        <section className="border-b border-[#343438] px-3 py-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <h2 className="text-[11px] font-semibold text-[#9a9aa2]">Scene Collection</h2>
            <span className="font-mono text-[10px] tabular-nums text-[#707078]">
              {props.meshes.length}m · {props.bones.length}b
            </span>
          </div>

          <div className="max-h-36 space-y-0.5 overflow-y-auto pr-0.5">
            {props.meshes.map((mesh) => {
              const sel = mesh.id === props.selectedMeshId && props.workspaceMode === 'mesh';
              return (
                <div
                  key={mesh.id}
                  className={`flex items-center justify-between rounded px-1.5 py-1 text-xs ${
                    sel ? 'bg-[#3a2a1e] text-[#f5a96e]' : 'text-[#d4d4dc] hover:bg-[#2d2d31]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => props.onSelectMesh(mesh.id)}
                    className="flex-1 truncate text-left"
                  >
                    {mesh.name}
                  </button>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => props.onToggleMeshVisible(mesh.id)}
                      aria-label={mesh.visible ? `Hide ${mesh.name}` : `Show ${mesh.name}`}
                      className="rounded p-0.5 text-[#9a9aa2] hover:text-white"
                    >
                      {mesh.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 opacity-50" />}
                    </button>
                    {props.meshes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => props.onDeleteMesh(mesh.id)}
                        aria-label={`Delete ${mesh.name}`}
                        className="rounded p-0.5 text-[#9a9aa2] hover:text-[#e06c75]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {props.bones.length > 0 && (
              <div className="mt-1 pt-1 border-t border-[#303034]">
                <div className="px-1.5 py-0.5 text-[10px] font-medium text-[#7cb8e8]">
                  Armature ({props.bones.length} bones)
                </div>
                {props.bones.map((bone) => {
                  const sel = bone.id === props.selectedBoneId && props.workspaceMode !== 'mesh';
                  let depth = 0;
                  let cursor: BoneData | undefined = bone;
                  while (cursor?.parentId && depth < 5) {
                    depth += 1;
                    const pid: string = cursor.parentId;
                    cursor = props.bones.find((b) => b.id === pid);
                  }
                  return (
                    <div
                      key={bone.id}
                      style={{ paddingLeft: `${8 + depth * 8}px` }}
                      className={`flex items-center justify-between rounded pr-1.5 py-0.5 text-[11px] ${
                        sel ? 'bg-[#3a2a1e] text-[#f5a96e]' : 'text-[#b8bac4] hover:bg-[#2d2d31]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => props.onSelectBone(bone.id)}
                        className="flex-1 truncate text-left"
                      >
                        {bone.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onToggleBoneVisible(bone.id)}
                        aria-label={bone.visible ? `Hide bone ${bone.name}` : `Show bone ${bone.name}`}
                        className="rounded p-0.5 text-[#7e808a] hover:text-white"
                      >
                        {bone.visible ? <Eye className="h-2.5 w-2.5" /> : <EyeOff className="h-2.5 w-2.5 opacity-45" />}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* MESH MODE PROPERTIES */}
        {props.workspaceMode === 'mesh' && (
          <div className="space-y-4 px-3 py-3">
            {/* Object / Edit / Sculpt 3-way switcher */}
            <div className="flex rounded bg-[#18181a] p-0.5 border border-[#323236]">
              {(
                [
                  { id: 'object', label: 'Object' },
                  { id: 'edit', label: 'Edit' },
                  { id: 'sculpt', label: 'Sculpt' },
                ] as { id: MeshSubMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => props.onChangeMeshSubMode(m.id)}
                  aria-pressed={props.meshSubMode === m.id}
                  className={`flex-1 rounded py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    props.meshSubMode === m.id
                      ? 'bg-[#38383d] text-white'
                      : 'text-[#9a9aa2] hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {!selectedMesh ? (
              <p className="text-xs text-[#9a9aa2]">
                Select a mesh in the viewport or outliner to edit its topology and material.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-[#9a9aa2]">Name</span>
                    <input
                      type="text"
                      value={selectedMesh.name}
                      onChange={(e) => props.onRenameMesh(selectedMesh.id, e.target.value)}
                      className="w-full rounded border border-[#38383c] bg-[#1a1a1d] px-2 py-1 text-xs text-[#e6e6e9] outline-none focus:border-[#e87d2f]"
                    />
                  </label>
                  {selectedStats && (
                    <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#9a9aa2]">
                      <span>{selectedStats.vertices.toLocaleString()} v</span>
                      <span>{selectedStats.edges.toLocaleString()} e</span>
                      <span className="text-[#d4d4dc]">{selectedStats.quads.toLocaleString()} quads</span>
                      <span>{selectedStats.triangles.toLocaleString()} tris</span>
                    </div>
                  )}
                </div>

                {/* Preserved Skin Weight Notice */}
                {selectedMesh.skin?.bound && selectedMesh.skin?.weightsStale && (
                  <div className="flex items-center justify-between gap-2 rounded border border-[#6e4621] bg-[#2e2015] px-2 py-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#f5a96e]" />
                      <span className="text-[10px] leading-tight text-[#f0cfa8]">
                        Weights auto-preserved after edit
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={props.onAutoBindSkin}
                      className="rounded bg-[#e87d2f] px-2 py-0.5 text-[10px] font-semibold text-[#18120c] hover:bg-[#f59042] whitespace-nowrap shrink-0"
                    >
                      Rebind Heat
                    </button>
                  </div>
                )}

                {/* OBJECT MODE */}
                {props.meshSubMode === 'object' && (
                  <>
                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Transform</h3>
                      <Vec3Row
                        label="Location"
                        value={selectedMesh.position}
                        onChange={(pos) =>
                          props.onUpdateMeshTransform(selectedMesh.id, pos, selectedMesh.rotation, selectedMesh.scale)
                        }
                      />
                      <Vec3Row
                        label="Rotation (deg)"
                        value={selectedMesh.rotation}
                        isDegrees
                        onChange={(rot) =>
                          props.onUpdateMeshTransform(selectedMesh.id, selectedMesh.position, rot, selectedMesh.scale)
                        }
                      />
                      <Vec3Row
                        label="Scale"
                        value={selectedMesh.scale}
                        onChange={(scale) =>
                          props.onUpdateMeshTransform(selectedMesh.id, selectedMesh.position, selectedMesh.rotation, scale)
                        }
                      />
                    </div>

                    {/* Non-Destructive Modifier Stack */}
                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <div className="flex items-center justify-between gap-1">
                        <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Modifier Stack</h3>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => props.onAddModifier('mirror')}
                            className="rounded border border-[#3d3e46] bg-[#2a2a30] px-1.5 py-0.5 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#383842] whitespace-nowrap shrink-0"
                          >
                            + Mirror
                          </button>
                          <button
                            type="button"
                            onClick={() => props.onAddModifier('subsurf')}
                            className="rounded border border-[#3d3e46] bg-[#2a2a30] px-1.5 py-0.5 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#383842] whitespace-nowrap shrink-0"
                          >
                            + Subsurf
                          </button>
                        </div>
                      </div>

                      {(!selectedMesh.modifiers || selectedMesh.modifiers.length === 0) ? (
                        <p className="text-[10px] text-[#7f818a]">
                          No active modifiers. Add non-destructive Mirror or Subsurf.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {selectedMesh.modifiers.map((mod, idx) => (
                            <div
                              key={mod.id}
                              className="space-y-2 border-t border-[#34343a] pt-2"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-medium text-[#e6e6e9] truncate">
                                  {mod.type === 'mirror' ? 'Mirror' : 'Subdivision Surface'}
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => props.onUpdateModifier(mod.id, { enabled: !mod.enabled })}
                                    aria-label={mod.enabled ? 'Disable modifier' : 'Enable modifier'}
                                    title={mod.enabled ? 'Hide Preview' : 'Show Preview'}
                                    className={`rounded p-0.5 transition-colors ${
                                      mod.enabled ? 'text-[#7be4ff]' : 'text-[#70727c]'
                                    }`}
                                  >
                                    {mod.enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => props.onMoveModifier(mod.id, -1)}
                                    aria-label="Move modifier up"
                                    className="rounded p-0.5 text-[#9a9aa2] hover:text-white disabled:opacity-30"
                                  >
                                    <ChevronUp className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === (selectedMesh.modifiers?.length ?? 1) - 1}
                                    onClick={() => props.onMoveModifier(mod.id, 1)}
                                    aria-label="Move modifier down"
                                    className="rounded p-0.5 text-[#9a9aa2] hover:text-white disabled:opacity-30"
                                  >
                                    <ChevronDown className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => props.onApplyModifier(mod.id)}
                                    aria-label={`Apply ${mod.type} modifier`}
                                    title="Apply to Base Mesh"
                                    className="rounded bg-[#2b3f30] px-1.5 py-0.5 text-[10px] font-medium text-[#9ce0ad] hover:bg-[#35523d]"
                                  >
                                    Apply
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => props.onRemoveModifier(mod.id)}
                                    aria-label={`Remove ${mod.type} modifier`}
                                    className="rounded p-0.5 text-[#9a9aa2] hover:text-[#e06c75]"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>

                              {mod.type === 'mirror' ? (
                                <div className="space-y-1.5 pl-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] text-[#9a9aa2]">Axis</span>
                                    <div className="flex gap-1">
                                      {(['x', 'y', 'z'] as SliceAxis[]).map((ax) => (
                                        <button
                                          key={ax}
                                          type="button"
                                          onClick={() => props.onUpdateModifier(mod.id, { axis: ax })}
                                          className={`rounded px-2 py-0.5 text-[10px] uppercase font-medium ${
                                            mod.axis === ax
                                              ? 'bg-[#e87d2f] text-[#18120c]'
                                              : 'bg-[#2a2a30] text-[#9a9aa2] hover:text-white'
                                          }`}
                                        >
                                          {ax}
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-[#9a9aa2]">Bisect & Clip</span>
                                    <button
                                      type="button"
                                      onClick={() => props.onUpdateModifier(mod.id, { bisect: !mod.bisect })}
                                      aria-pressed={mod.bisect}
                                      className={`rounded px-2 py-0.5 text-[10px] font-medium ${
                                        mod.bisect
                                          ? 'bg-[#263c4f] text-[#7cb8e8]'
                                          : 'bg-[#2a2a30] text-[#9a9aa2]'
                                      }`}
                                    >
                                      {mod.bisect ? 'On' : 'Off'}
                                    </button>
                                  </div>
                                  <div className="space-y-0.5">
                                    <div className="flex justify-between text-[10px]">
                                      <span className="text-[#9a9aa2]">Merge Seam</span>
                                      <span className="font-mono tabular-nums text-[#e6e6e9]">
                                        {mod.mergeThreshold.toFixed(3)}m
                                      </span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0.002}
                                      max={0.08}
                                      step={0.002}
                                      value={mod.mergeThreshold}
                                      onChange={(e) =>
                                        props.onUpdateModifier(mod.id, {
                                          mergeThreshold: parseFloat(e.target.value),
                                        })
                                      }
                                      className="studio-slider w-full"
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center justify-between pl-1">
                                  <span className="text-[10px] text-[#9a9aa2]">Levels (Catmull-Clark)</span>
                                  <div className="flex gap-1">
                                    {([1, 2] as const).map((lvl) => (
                                      <button
                                        key={lvl}
                                        type="button"
                                        onClick={() => props.onUpdateModifier(mod.id, { levels: lvl })}
                                        className={`rounded px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                                          mod.levels === lvl
                                            ? 'bg-[#e87d2f] text-[#18120c]'
                                            : 'bg-[#2a2a30] text-[#9a9aa2] hover:text-white'
                                        }`}
                                      >
                                        {lvl}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Topology Operators</h3>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={props.onSubdivide}
                          className="col-span-2 rounded border border-[#38383c] bg-[#2c2c31] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d] transition-colors"
                        >
                          Catmull-Clark Subdivide
                        </button>
                        <button
                          type="button"
                          onClick={props.onExtrudeTop}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          Extrude Top
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeform('mirrorX', 0)}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          Mirror X
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeform('taper', -0.45)}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          Taper
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeform('twist', 0.65)}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          Twist
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeform('inflate', 0.04)}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          Inflate
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onToggleFlatShading(selectedMesh.id)}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          {selectedMesh.geometry.flatShading ? 'Shade Smooth' : 'Shade Flat'}
                        </button>
                      </div>
                      {props.meshes.length > 1 && (
                        <button
                          type="button"
                          onClick={props.onMergeAllMeshes}
                          className="flex w-full items-center justify-center gap-1.5 rounded border border-[#38383c] bg-[#2e2e32] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#3c3c42]"
                        >
                          <Combine className="h-3.5 w-3.5" />
                          <span>Join All Meshes</span>
                        </button>
                      )}
                    </div>

                    {/* Quad Wireframe Overlay Display */}
                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Quad Wireframe Overlay</h3>
                        <button
                          type="button"
                          onClick={() =>
                            props.onChangeWireSettings({
                              ...props.wireSettings,
                              enabled: !props.wireSettings.enabled,
                            })
                          }
                          aria-pressed={props.wireSettings.enabled}
                          className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            props.wireSettings.enabled
                              ? 'bg-[#e87d2f] text-[#18120c]'
                              : 'bg-[#2e2e32] text-[#b4b4bc] hover:text-white'
                          }`}
                        >
                          {props.wireSettings.enabled ? 'On' : 'Off'}
                        </button>
                      </div>
                      {props.wireSettings.enabled && (
                        <div className="space-y-2">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-[#9a9aa2]">Opacity</span>
                              <span className="font-mono tabular-nums text-[#e6e6e9]">
                                {Math.round(props.wireSettings.opacity * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.12}
                              max={1}
                              step={0.02}
                              value={props.wireSettings.opacity}
                              onChange={(e) =>
                                props.onChangeWireSettings({
                                  ...props.wireSettings,
                                  opacity: parseFloat(e.target.value),
                                })
                              }
                              className="studio-slider w-full"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-[#9a9aa2]">Line Width</span>
                              <span className="font-mono tabular-nums text-[#e6e6e9]">
                                {props.wireSettings.lineWidth.toFixed(1)}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.7}
                              max={2.2}
                              step={0.1}
                              value={props.wireSettings.lineWidth}
                              onChange={(e) =>
                                props.onChangeWireSettings({
                                  ...props.wireSettings,
                                  lineWidth: parseFloat(e.target.value),
                                })
                              }
                              className="studio-slider w-full"
                            />
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {([
                              { id: 'auto', label: 'Auto' },
                              { id: 'dark', label: 'Dark' },
                              { id: 'light', label: 'Light' },
                              { id: 'accent', label: 'Amber' },
                            ] as const).map((cm) => (
                              <button
                                key={cm.id}
                                type="button"
                                onClick={() =>
                                  props.onChangeWireSettings({ ...props.wireSettings, colorMode: cm.id })
                                }
                                className={`rounded py-1 text-[10px] transition-colors ${
                                  props.wireSettings.colorMode === cm.id
                                    ? 'bg-[#3c3c44] text-white font-medium'
                                    : 'bg-[#28282c] text-[#9a9aa2] hover:text-white'
                                }`}
                              >
                                {cm.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Material Properties */}
                    <div className="space-y-2.5 border-t border-[#323236] pt-3">
                      <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Material</h3>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-[#9a9aa2]">Base Color</span>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <span className="font-mono text-[11px] text-[#b4b4bc]">
                            {selectedMesh.geometry.colors
                              ? 'Multi-part'
                              : selectedMesh.material.color.toUpperCase()}
                          </span>
                          <input
                            type="color"
                            value={selectedMesh.material.color}
                            aria-label="Base color"
                            onChange={(e) =>
                              props.onUpdateMeshMaterial(
                                selectedMesh.id,
                                e.target.value,
                                selectedMesh.material.roughness,
                                selectedMesh.material.metalness
                              )
                            }
                            className="h-5 w-7 cursor-pointer rounded border border-[#38383c] bg-transparent"
                          />
                        </label>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Roughness</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">
                            {selectedMesh.material.roughness.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={selectedMesh.material.roughness}
                          onChange={(e) =>
                            props.onUpdateMeshMaterial(
                              selectedMesh.id,
                              selectedMesh.material.color,
                              parseFloat(e.target.value),
                              selectedMesh.material.metalness
                            )
                          }
                          className="studio-slider w-full"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Metalness</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">
                            {selectedMesh.material.metalness.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={selectedMesh.material.metalness}
                          onChange={(e) =>
                            props.onUpdateMeshMaterial(
                              selectedMesh.id,
                              selectedMesh.material.color,
                              selectedMesh.material.roughness,
                              parseFloat(e.target.value)
                            )
                          }
                          className="studio-slider w-full"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-1 pt-1">
                        {MATERIAL_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              props.onUpdateMeshMaterial(
                                selectedMesh.id,
                                preset.material.color,
                                preset.material.roughness,
                                preset.material.metalness
                              )
                            }
                            className="flex items-center gap-1.5 rounded border border-[#38383c] bg-[#2a2a2e] px-1.5 py-1 text-[10px] text-[#d4d4dc] hover:bg-[#38383d] transition-colors"
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-sm border border-black/40"
                              style={{ backgroundColor: preset.material.color }}
                            />
                            <span className="truncate">{preset.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* EDIT MODE (Vertex / Edge / Face + Extrude / Inset / Bevel / Loop Cut / Knife) */}
                {props.meshSubMode === 'edit' && (
                  <div className="space-y-3 border-t border-[#323236] pt-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[#d4d4dc]">Selection Mode</span>
                        <span className="font-mono text-[10px] text-[#e87d2f]">{selectionSummary}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'vertex', label: 'Vertex' },
                            { id: 'edge', label: 'Edge' },
                            { id: 'face', label: 'Face' },
                          ] as { id: EditElementMode; label: string }[]
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => props.onChangeEditElementMode(mode.id)}
                            aria-pressed={props.editElementMode === mode.id}
                            className={`rounded py-1 text-[11px] font-medium transition-colors ${
                              props.editElementMode === mode.id
                                ? 'bg-[#e87d2f] text-[#18120c]'
                                : 'bg-[#2a2a2e] text-[#b4b4bc] hover:text-white'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                      <p className="text-[10px] leading-relaxed text-[#8a8c94]">
                        {props.editElementMode === 'edge'
                          ? 'Click edge, Alt+click for loop, Ctrl+Alt+click for ring.'
                          : props.editElementMode === 'face'
                            ? 'Click quad face to select, Shift+click or Box Select (M).'
                            : 'Click vertices or drag Box Select (M), transform with G/R/S.'}
                      </p>

                      {/* Selection Operations */}
                      <div className="grid grid-cols-3 gap-1 pt-1">
                        <button
                          type="button"
                          onClick={props.onToggleBoxSelect}
                          aria-pressed={props.boxSelectActive}
                          className={`rounded py-1 text-[10px] font-medium transition-colors whitespace-nowrap ${
                            props.boxSelectActive
                              ? 'bg-[#e87d2f] text-[#18120c]'
                              : 'border border-[#38383c] bg-[#2a2a2e] text-[#d4d4dc] hover:bg-[#38383d]'
                          }`}
                        >
                          Box (M)
                        </button>
                        <button
                          type="button"
                          onClick={props.onSelectLinked}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] py-1 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Linked (L)
                        </button>
                        <button
                          type="button"
                          onClick={props.onSelectAll}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] py-1 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          All (A)
                        </button>
                        <button
                          type="button"
                          onClick={props.onGrowSelection}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] py-1 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Grow +
                        </button>
                        <button
                          type="button"
                          onClick={props.onShrinkSelection}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] py-1 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Shrink -
                        </button>
                        <button
                          type="button"
                          onClick={props.onInvertSelection}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] py-1 text-[10px] font-medium text-[#d4d4dc] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Invert
                        </button>
                      </div>
                    </div>

                    {/* Proportional Editing */}
                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Proportional Edit (O)</h3>
                        <button
                          type="button"
                          onClick={props.onToggleProportional}
                          aria-pressed={props.proportionalEnabled}
                          className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            props.proportionalEnabled
                              ? 'bg-[#1f4d5e] text-[#66e0ff]'
                              : 'bg-[#2e2e32] text-[#b4b4bc] hover:text-white'
                          }`}
                        >
                          {props.proportionalEnabled ? 'On' : 'Off'}
                        </button>
                      </div>
                      {props.proportionalEnabled && (
                        <div className="space-y-2">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="text-[#9a9aa2]">Falloff Radius</span>
                              <span className="font-mono tabular-nums text-[#66e0ff]">
                                {props.proportionalRadius.toFixed(2)}m
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.05}
                              max={1.2}
                              step={0.03}
                              value={props.proportionalRadius}
                              onChange={(e) => props.onChangeProportionalRadius(parseFloat(e.target.value))}
                              className="studio-slider w-full"
                            />
                          </div>
                          <div className="grid grid-cols-4 gap-1">
                            {(
                              [
                                { id: 'smooth', label: 'Smooth' },
                                { id: 'sharp', label: 'Sharp' },
                                { id: 'linear', label: 'Linear' },
                                { id: 'sphere', label: 'Sphere' },
                              ] as { id: ProportionalFalloff; label: string }[]
                            ).map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => props.onChangeProportionalFalloff(c.id)}
                                className={`rounded py-1 text-[10px] transition-colors ${
                                  props.proportionalFalloff === c.id
                                    ? 'bg-[#1f4d5e] text-[#66e0ff] font-medium'
                                    : 'bg-[#28282c] text-[#9a9aa2] hover:text-white'
                                }`}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Extrude / Inset / Bevel Controls */}
                    <div className="space-y-2.5 border-t border-[#323236] pt-3">
                      <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Modeling Tools</h3>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Extrude Distance</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">{props.extrudeAmount.toFixed(2)}m</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.04}
                            max={0.6}
                            step={0.02}
                            value={props.extrudeAmount}
                            onChange={(e) => props.onChangeExtrudeAmount(parseFloat(e.target.value))}
                            className="studio-slider flex-1"
                          />
                          <button
                            type="button"
                            onClick={props.onApplyExtrude}
                            className="rounded border border-[#494a52] bg-[#2e2f36] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#3d3e47] whitespace-nowrap shrink-0"
                          >
                            Extrude
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Inset Thickness</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">{Math.round(props.insetAmount * 100)}%</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.08}
                            max={0.65}
                            step={0.02}
                            value={props.insetAmount}
                            onChange={(e) => props.onChangeInsetAmount(parseFloat(e.target.value))}
                            className="studio-slider flex-1"
                          />
                          <button
                            type="button"
                            onClick={props.onApplyInset}
                            className="rounded border border-[#494a52] bg-[#2e2f36] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#3d3e47] whitespace-nowrap shrink-0"
                          >
                            Inset
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Bevel Width</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">{props.bevelWidth.toFixed(2)}m</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.02}
                            max={0.22}
                            step={0.01}
                            value={props.bevelWidth}
                            onChange={(e) => props.onChangeBevelWidth(parseFloat(e.target.value))}
                            className="studio-slider flex-1"
                          />
                          <button
                            type="button"
                            onClick={props.onApplyBevel}
                            className="rounded border border-[#494a52] bg-[#2e2f36] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#3d3e47] whitespace-nowrap shrink-0"
                          >
                            Bevel
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Bridge, Fill, Weld & Cleanup */}
                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Topology & Cleanup</h3>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={props.onBridgeLoops}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Bridge Loops
                        </button>
                        <button
                          type="button"
                          onClick={props.onFillSelection}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Fill / Grid (F)
                        </button>
                        <button
                          type="button"
                          onClick={props.onDissolveSelection}
                          className="rounded border border-[#38383c] bg-[#2a2a2e] px-2 py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d] whitespace-nowrap"
                        >
                          Dissolve (X)
                        </button>
                        <button
                          type="button"
                          onClick={props.onDeleteSelection}
                          className="rounded border border-[#4a2f32] bg-[#332225] px-2 py-1.5 text-[11px] font-medium text-[#f09ca2] hover:bg-[#442a2e] whitespace-nowrap"
                        >
                          Delete Selected
                        </button>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Merge Distance</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">
                            {props.weldThreshold.toFixed(3)}m
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0.002}
                            max={0.12}
                            step={0.002}
                            value={props.weldThreshold}
                            onChange={(e) => props.onChangeWeldThreshold(parseFloat(e.target.value))}
                            className="studio-slider flex-1"
                          />
                          <button
                            type="button"
                            onClick={props.onMergeByDistance}
                            className="rounded border border-[#494a52] bg-[#2e2f36] px-2 py-1 text-[10px] font-medium text-white hover:bg-[#3d3e47] whitespace-nowrap shrink-0"
                          >
                            Merge
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={props.onRecalcNormals}
                        className="w-full rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] font-medium text-[#d4d4dc] hover:bg-[#38383d]"
                      >
                        Recalculate Normals Outside
                      </button>
                    </div>

                    {/* Loop Cut */}
                    <div className="space-y-1.5 border-t border-[#323236] pt-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Loop Cut (Ctrl+R)</h3>
                        <button
                          type="button"
                          onClick={props.onToggleLoopCut}
                          aria-pressed={props.loopCutActive}
                          className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            props.loopCutActive
                              ? 'bg-[#2a5c6d] text-[#7be4ff]'
                              : 'bg-[#2e2e32] text-[#b4b4bc] hover:text-white'
                          }`}
                        >
                          {props.loopCutActive ? 'Active' : 'Enable'}
                        </button>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Loop Slide</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">{props.loopCutSlide.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={-0.85}
                          max={0.85}
                          step={0.05}
                          value={props.loopCutSlide}
                          onChange={(e) => props.onChangeLoopCutSlide(parseFloat(e.target.value))}
                          className="studio-slider w-full"
                        />
                      </div>
                      {props.loopCutActive && (
                        <p className="text-[10px] text-[#7be4ff]">
                          Hover any quad edge to preview the ring, then click to cut.
                        </p>
                      )}
                    </div>

                    {/* Knife Plane Slice */}
                    <div className="space-y-2 border-t border-[#323236] pt-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Knife Slice (K)</h3>
                        <button
                          type="button"
                          onClick={props.onToggleKnife}
                          aria-pressed={props.knifeActive}
                          className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                            props.knifeActive
                              ? 'bg-[#5c361a] text-[#ffad66]'
                              : 'bg-[#2e2e32] text-[#b4b4bc] hover:text-white'
                          }`}
                        >
                          {props.knifeActive ? 'Preview On' : 'Preview'}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(['x', 'y', 'z'] as SliceAxis[]).map((ax) => (
                          <button
                            key={ax}
                            type="button"
                            onClick={() => props.onChangeKnifeAxis(ax)}
                            className={`rounded py-1 text-[11px] uppercase font-medium ${
                              props.knifeAxis === ax
                                ? 'bg-[#3c3c44] text-white'
                                : 'bg-[#28282c] text-[#9a9aa2] hover:text-white'
                            }`}
                          >
                            {ax} Axis
                          </button>
                        ))}
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-[#9a9aa2]">Plane Offset</span>
                          <span className="font-mono tabular-nums text-[#e6e6e9]">{props.knifeOffset.toFixed(2)}m</span>
                        </div>
                        <input
                          type="range"
                          min={props.knifeAxis === 'y' ? 0.05 : -0.8}
                          max={props.knifeAxis === 'y' ? 1.85 : 0.8}
                          step={0.02}
                          value={props.knifeOffset}
                          onChange={(e) => props.onChangeKnifeOffset(parseFloat(e.target.value))}
                          className="studio-slider w-full"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={props.onApplyKnifeSlice}
                        className="flex w-full items-center justify-center gap-1.5 rounded border border-[#5c361a] bg-[#3b2514] py-1.5 text-[11px] font-medium text-[#ffbd80] hover:bg-[#4a2e18] transition-colors"
                      >
                        <Scissors className="h-3.5 w-3.5" />
                        <span>Apply Knife Slice</span>
                      </button>
                    </div>

                    {props.editElementMode === 'vertex' && props.selectedVertices.length === 1 && (
                      <div className="border-t border-[#323236] pt-3">
                        <Vec3Row
                          label={`Vertex #${props.selectedVertices[0]}`}
                          value={[
                            selectedMesh.geometry.positions[props.selectedVertices[0] * 3] ?? 0,
                            selectedMesh.geometry.positions[props.selectedVertices[0] * 3 + 1] ?? 0,
                            selectedMesh.geometry.positions[props.selectedVertices[0] * 3 + 2] ?? 0,
                          ]}
                          step={0.02}
                          onChange={props.onMoveSelectedVertex}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* SCULPT MODE */}
                {props.meshSubMode === 'sculpt' && (
                  <div className="space-y-3 border-t border-[#323236] pt-3">
                    <div className="space-y-1.5">
                      <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Sculpt Brush</h3>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'grab', label: 'Grab' },
                            { id: 'smooth', label: 'Smooth' },
                            { id: 'inflate', label: 'Inflate' },
                            { id: 'crease', label: 'Crease' },
                          ] as { id: SculptBrush; label: string }[]
                        ).map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => props.onChangeSculptBrush(b.id)}
                            aria-pressed={props.sculptBrush === b.id}
                            className={`rounded py-1.5 text-xs font-medium transition-colors ${
                              props.sculptBrush === b.id
                                ? 'bg-[#e87d2f] text-[#18120c]'
                                : 'border border-[#38383c] bg-[#2a2a2e] text-[#d4d4dc] hover:bg-[#38383d]'
                            }`}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#9a9aa2]">Brush Radius</span>
                        <span className="font-mono tabular-nums text-[#e6e6e9]">{props.sculptRadius.toFixed(2)}m</span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={0.8}
                        step={0.02}
                        value={props.sculptRadius}
                        onChange={(e) => props.onChangeSculptRadius(parseFloat(e.target.value))}
                        className="studio-slider w-full"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#9a9aa2]">Strength</span>
                        <span className="font-mono tabular-nums text-[#e6e6e9]">{Math.round(props.sculptStrength * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0.05}
                        max={1}
                        step={0.05}
                        value={props.sculptStrength}
                        onChange={(e) => props.onChangeSculptStrength(parseFloat(e.target.value))}
                        className="studio-slider w-full"
                      />
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[#9a9aa2]">Symmetry X</span>
                      <button
                        type="button"
                        onClick={props.onToggleSymmetryX}
                        aria-pressed={props.symmetryX}
                        className={`rounded px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                          props.symmetryX
                            ? 'bg-[#263c4f] text-[#7cb8e8]'
                            : 'bg-[#2e2e32] text-[#9a9aa2] hover:text-white'
                        }`}
                      >
                        {props.symmetryX ? 'Mirrored' : 'Off'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={props.onSubdivide}
                      className="w-full rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] font-medium text-[#e6e6e9] hover:bg-[#38383d]"
                    >
                      Subdivide for Finer Detail
                    </button>
                    <p className="text-[10px] leading-relaxed text-[#8a8c94]">
                      Drag directly across the 3D surface to sculpt. Right-drag or middle-drag to orbit camera.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* RIG MODE PROPERTIES */}
        {props.workspaceMode === 'rig' && (() => {
          const anyStale = props.meshes.some((m) => m.skin?.bound && m.skin?.weightsStale);
          const restSegments = computeBoneRestSegments(props.bones);
          const selectedSeg = selectedBone
            ? restSegments.find((s) => s.boneId === selectedBone.id) ?? null
            : null;
          const invalidParents = selectedBone
            ? collectBoneSubtreeIds(props.bones, selectedBone.id)
            : new Set<string>();

          return (
            <div className="space-y-4 px-3 py-3">
              {/* 3-way Pose / Edit / Weight switcher */}
              <div className="flex rounded bg-[#18181a] p-0.5 border border-[#323236]">
                {(
                  [
                    { id: 'pose', label: 'Pose' },
                    { id: 'edit', label: 'Edit' },
                    { id: 'weight', label: 'Weight' },
                  ] as { id: RigSubMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => props.onChangeRigSubMode(m.id)}
                    aria-pressed={props.rigSubMode === m.id}
                    className={`flex-1 rounded py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      props.rigSubMode === m.id
                        ? 'bg-[#38383d] text-white'
                        : 'text-[#9a9aa2] hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* RIG → WEIGHT PAINT BRUSH SECTION */}
              {props.rigSubMode === 'weight' && (
                <div className="space-y-2.5 border-b border-[#323236] pb-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Weight Paint Brush</h3>
                    <span className="truncate max-w-[120px] text-[10px] font-medium text-[#e87d2f]">
                      {selectedBone ? selectedBone.name : 'Select bone'}
                    </span>
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: 'add', label: 'Add' },
                        { id: 'subtract', label: 'Sub' },
                        { id: 'smooth', label: 'Smooth' },
                        { id: 'mix', label: 'Mix' },
                      ] as { id: WeightBrushMode; label: string }[]
                    ).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => props.onChangeWeightBrushMode(b.id)}
                        aria-pressed={props.weightBrushMode === b.id}
                        className={`rounded py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                          props.weightBrushMode === b.id
                            ? 'bg-[#e87d2f] text-[#18120c]'
                            : 'border border-[#38383c] bg-[#2a2a2e] text-[#d4d4dc] hover:bg-[#38383d]'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#9a9aa2]">Brush Radius</span>
                      <span className="font-mono tabular-nums text-[#e6e6e9]">
                        {props.weightBrushRadius.toFixed(2)}m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={0.8}
                      step={0.02}
                      value={props.weightBrushRadius}
                      onChange={(e) => props.onChangeWeightBrushRadius(parseFloat(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#9a9aa2]">Strength</span>
                      <span className="font-mono tabular-nums text-[#e6e6e9]">
                        {Math.round(props.weightBrushStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={1}
                      step={0.05}
                      value={props.weightBrushStrength}
                      onChange={(e) => props.onChangeWeightBrushStrength(parseFloat(e.target.value))}
                      className="studio-slider w-full"
                    />
                  </div>

                  {props.weightBrushMode === 'mix' && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[#9a9aa2]">Target Weight</span>
                        <span className="font-mono tabular-nums text-[#e6e6e9]">
                          {props.weightBrushTarget.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={props.weightBrushTarget}
                        onChange={(e) => props.onChangeWeightBrushTarget(parseFloat(e.target.value))}
                        className="studio-slider w-full"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={props.onToggleWeightAutoNormalize}
                      aria-pressed={props.weightAutoNormalize}
                      className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-medium transition-colors ${
                        props.weightAutoNormalize
                          ? 'bg-[#263c4f] text-[#7cb8e8]'
                          : 'bg-[#2a2a2e] text-[#9a9aa2] hover:text-white'
                      }`}
                    >
                      {props.weightAutoNormalize && <Check className="h-3 w-3" />}
                      <span>Auto-Normalize</span>
                    </button>
                    <button
                      type="button"
                      onClick={props.onToggleSymmetryX}
                      aria-pressed={props.symmetryX}
                      className={`flex items-center justify-center gap-1 rounded py-1 text-[10px] font-medium transition-colors ${
                        props.symmetryX
                          ? 'bg-[#263c4f] text-[#7cb8e8]'
                          : 'bg-[#2a2a2e] text-[#9a9aa2] hover:text-white'
                      }`}
                    >
                      <FlipHorizontal2 className="h-3 w-3" />
                      <span>Mirror X</span>
                    </button>
                  </div>

                  <div className="space-y-1 pt-0.5">
                    <div
                      className="h-2 w-full rounded-sm"
                      style={{
                        background:
                          'linear-gradient(90deg, #0d33d9 0%, #0de6d9 25%, #33e61a 50%, #e6e61a 75%, #ff1f1a 100%)',
                      }}
                    />
                    <div className="flex justify-between text-[10px] text-[#9a9aa2] font-mono tabular-nums">
                      <span>0.0</span>
                      <span>0.5</span>
                      <span>1.0</span>
                    </div>
                  </div>
                  <p className="text-[10px] leading-relaxed text-[#8a8c94]">
                    Drag across the mesh to paint weights for the active bone. Mirror X paints the opposite Left/Right bone simultaneously.
                  </p>
                </div>
              )}

              {/* Skinning & Bone Heat Auto-Weighting */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Skinning & Bone Heat</h3>
                  {props.rigSubMode !== 'weight' && (
                    <button
                      type="button"
                      onClick={() => props.onToggleWeightPaint(!props.showWeightPaint)}
                      aria-pressed={props.showWeightPaint}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        props.showWeightPaint
                          ? 'bg-[#e87d2f] text-[#18120c]'
                          : 'bg-[#2e2e32] text-[#b4b4bc] hover:text-white'
                      }`}
                    >
                      Heatmap
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1">
                  {(
                    [
                      { id: 'heat', label: 'Bone Heat' },
                      { id: 'distance', label: 'Distance' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => props.onChangeSkinMethod(m.id)}
                      className={`rounded py-1 text-[10px] font-medium transition-colors ${
                        props.skinMethod === m.id
                          ? 'bg-[#38383d] text-white'
                          : 'bg-[#26262a] text-[#9a9aa2] hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#9a9aa2]">Weight Falloff</span>
                    <span className="font-mono tabular-nums text-[#e6e6e9]">
                      {props.skinFalloff.toFixed(1)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={0.2}
                    value={props.skinFalloff}
                    onChange={(e) => props.onChangeSkinFalloff(parseFloat(e.target.value))}
                    className="studio-slider w-full"
                  />
                </div>

                {props.skinMethod === 'heat' && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#9a9aa2]">Heat Diffusion</span>
                      <span className="font-mono tabular-nums text-[#e6e6e9]">
                        {props.skinSmoothing} steps
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={14}
                      step={1}
                      value={props.skinSmoothing}
                      onChange={(e) => props.onChangeSkinSmoothing(parseInt(e.target.value, 10))}
                      className="studio-slider w-full"
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={props.onAutoBindSkin}
                  className={`w-full rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    anyStale
                      ? 'bg-[#e87d2f] text-[#18120c] hover:bg-[#f59042]'
                      : 'bg-[#2d4860] text-[#d8ecff] hover:bg-[#365775]'
                  }`}
                >
                  {anyStale ? 'Rebind Bone Heat (Mesh Edited)' : 'Bind Bone Heat Weights'}
                </button>

                {props.showWeightPaint && props.rigSubMode !== 'weight' && (
                  <div className="space-y-1 pt-0.5">
                    <div
                      className="h-2 w-full rounded-sm"
                      style={{
                        background:
                          'linear-gradient(90deg, #0d33d9 0%, #0de6d9 25%, #33e61a 50%, #e6e61a 75%, #ff1f1a 100%)',
                      }}
                    />
                    <div className="flex justify-between text-[10px] text-[#9a9aa2] font-mono tabular-nums">
                      <span>0.0</span>
                      <span>0.5</span>
                      <span>1.0</span>
                    </div>
                  </div>
                )}
              </div>

              {/* RIG → POSE MODE: INVERSE KINEMATICS (IK) */}
              {props.rigSubMode === 'pose' && (
                <div className="space-y-2 border-t border-[#323236] pt-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Inverse Kinematics (IK)</h3>
                    <button
                      type="button"
                      onClick={props.onToggleIK}
                      aria-pressed={props.ikEnabled}
                      className={`rounded px-2 py-0.5 text-[10px] font-medium transition-colors ${
                        props.ikEnabled
                          ? 'bg-[#4f341b] text-[#ffb454]'
                          : 'bg-[#2e2e32] text-[#b4b4bc] hover:text-white'
                      }`}
                    >
                      {props.ikEnabled ? 'Targets On' : 'Off'}
                    </button>
                  </div>

                  {props.ikChains.length === 0 ? (
                    <p className="text-[10px] text-[#8a8c94]">
                      Generate a Humanoid or Quadruped rig for hand and foot IK targets.
                    </p>
                  ) : (
                    <>
                      <div className="space-y-1">
                        {props.ikChains.map((chain) => {
                          const isSel = props.selectedIKChainId === chain.id;
                          return (
                            <div
                              key={chain.id}
                              className={`flex items-center justify-between rounded px-1.5 py-1 text-[11px] ${
                                isSel
                                  ? 'bg-[#3a2a1e] text-[#ffb454]'
                                  : 'bg-[#1d1d21] text-[#d4d4dc] hover:bg-[#2a2a30]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (!props.ikEnabled) props.onToggleIK();
                                  props.onSelectIKChain(chain.id);
                                }}
                                className="flex flex-1 items-center gap-1.5 truncate text-left"
                              >
                                <Target className="h-3 w-3 shrink-0 text-[#f59e0b]" />
                                <span className="truncate">{chain.name}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => props.onToggleIKChainEnabled(chain.id)}
                                aria-label={`Toggle ${chain.name} IK`}
                                className={`rounded px-1.5 py-0.5 text-[10px] ${
                                  chain.enabled
                                    ? 'text-[#7be4ff]'
                                    : 'text-[#6c6e78]'
                                }`}
                              >
                                {chain.enabled ? 'On' : 'Off'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={props.onBakeIKKeyframe}
                        className="flex w-full items-center justify-center gap-1.5 rounded border border-[#5a451c] bg-[#332914] py-1.5 text-[11px] font-medium text-[#f5cf76] hover:bg-[#44361a] transition-colors"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>Key Active IK Limb</span>
                      </button>
                      <p className="text-[10px] leading-relaxed text-[#8a8c94]">
                        Click any amber diamond target in the viewport and drag with Move (G) to pose hands and feet.
                      </p>
                    </>
                  )}
                </div>
              )}

              {/* Active Bone Section */}
              <div className="space-y-2 border-t border-[#323236] pt-3">
                <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Active Bone</h3>
                {!selectedBone ? (
                  <p className="text-[11px] text-[#9a9aa2]">Click a bone in the viewport or outliner.</p>
                ) : (
                  <>
                    <input
                      type="text"
                      value={selectedBone.name}
                      onChange={(e) => props.onRenameBone(selectedBone.id, e.target.value)}
                      aria-label="Bone name"
                      className="w-full rounded border border-[#38383c] bg-[#1a1a1d] px-2 py-1 text-xs text-[#e6e6e9] outline-none focus:border-[#e87d2f]"
                    />
                    {props.rigSubMode === 'pose' && (
                      <>
                        <Vec3Row
                          label="Pose Rotation (deg)"
                          value={selectedBone.poseRotation}
                          isDegrees
                          onChange={(rot) =>
                            props.onUpdateBoneTransform(selectedBone.id, rot, selectedBone.posePosition, 'pose')
                          }
                        />
                        <Vec3Row
                          label="Pose Offset"
                          value={selectedBone.posePosition}
                          step={0.02}
                          onChange={(pos) =>
                            props.onUpdateBoneTransform(selectedBone.id, selectedBone.poseRotation, pos, 'pose')
                          }
                        />
                      </>
                    )}

                    {props.rigSubMode === 'edit' && (
                      <div className="space-y-2">
                        {/* Head / Tail Joint Handle Selector */}
                        <div className="space-y-1">
                          <span className="block text-[11px] text-[#9a9aa2]">Viewport Joint Handle</span>
                          <div className="grid grid-cols-2 gap-1">
                            {(
                              [
                                { id: 'head', label: 'Head Joint' },
                                { id: 'tail', label: 'Tail Joint' },
                              ] as { id: BoneHandleEnd; label: string }[]
                            ).map((end) => (
                              <button
                                key={end.id}
                                type="button"
                                onClick={() => props.onSelectBoneHandle(selectedBone.id, end.id)}
                                aria-pressed={props.selectedBoneHandle === end.id}
                                className={`rounded py-1 text-[11px] font-medium transition-colors ${
                                  props.selectedBoneHandle === end.id
                                    ? end.id === 'tail'
                                      ? 'bg-[#1f4d5e] text-[#7be4ff]'
                                      : 'bg-[#e87d2f] text-[#18120c]'
                                    : 'border border-[#38383c] bg-[#2a2a2e] text-[#d4d4dc] hover:bg-[#38383d]'
                                }`}
                              >
                                {end.label}
                              </button>
                            ))}
                          </div>
                          {selectedSeg && (
                            <div className="flex justify-between font-mono text-[10px] tabular-nums text-[#8e9098]">
                              <span>H: {selectedSeg.head.map((v) => v.toFixed(2)).join(', ')}</span>
                              <span>T: {selectedSeg.tail.map((v) => v.toFixed(2)).join(', ')}</span>
                            </div>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={props.onToggleSymmetryX}
                            aria-pressed={props.symmetryX}
                            className={`rounded py-1 text-[10px] font-medium transition-colors ${
                              props.symmetryX
                                ? 'bg-[#263c4f] text-[#7cb8e8]'
                                : 'bg-[#2a2a2e] text-[#9a9aa2] hover:text-white'
                            }`}
                          >
                            Mirror X {props.symmetryX ? 'On' : 'Off'}
                          </button>
                          <button
                            type="button"
                            onClick={props.onToggleKeepChildrenConnected}
                            aria-pressed={props.keepChildrenConnected}
                            className={`rounded py-1 text-[10px] font-medium transition-colors ${
                              props.keepChildrenConnected
                                ? 'bg-[#263c4f] text-[#7cb8e8]'
                                : 'bg-[#2a2a2e] text-[#9a9aa2] hover:text-white'
                            }`}
                          >
                            Connected {props.keepChildrenConnected ? 'On' : 'Off'}
                          </button>
                        </div>

                        <label className="block space-y-1">
                          <span className="text-[11px] text-[#9a9aa2]">Parent Bone</span>
                          <select
                            value={selectedBone.parentId ?? ''}
                            onChange={(e) =>
                              props.onReparentBone(
                                selectedBone.id,
                                e.target.value ? e.target.value : null
                              )
                            }
                            className="w-full rounded border border-[#38383c] bg-[#1a1a1d] px-2 py-1 text-xs text-[#e6e6e9] outline-none focus:border-[#e87d2f]"
                          >
                            <option value="">None (Root)</option>
                            {props.bones
                              .filter((b) => !invalidParents.has(b.id))
                              .map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name}
                                </option>
                              ))}
                          </select>
                        </label>

                        <Vec3Row
                          label="Rest Offset"
                          value={selectedBone.restPosition}
                          step={0.02}
                          onChange={(pos) =>
                            props.onUpdateBoneTransform(selectedBone.id, selectedBone.restRotation, pos, 'edit')
                          }
                        />

                        <button
                          type="button"
                          onClick={props.onSnapBoneToMesh}
                          className="flex w-full items-center justify-center gap-1.5 rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] text-[#e6e6e9] hover:bg-[#38383d]"
                        >
                          <Crosshair className="h-3.5 w-3.5" />
                          <span>Snap Head to Mesh Center</span>
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={props.onAddChildBone}
                        className="flex items-center justify-center gap-1 rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] text-[#e6e6e9] hover:bg-[#38383d]"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Add Child</span>
                      </button>
                      <button
                        type="button"
                        onClick={props.onMirrorBone}
                        className="flex items-center justify-center gap-1 rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] text-[#e6e6e9] hover:bg-[#38383d]"
                      >
                        <FlipHorizontal2 className="h-3 w-3" />
                        <span>Mirror X</span>
                      </button>
                      <button
                        type="button"
                        onClick={props.onResetPose}
                        className="flex items-center justify-center gap-1 rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] text-[#e6e6e9] hover:bg-[#38383d]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Reset Pose</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onDeleteBone(selectedBone.id)}
                        className="flex items-center justify-center gap-1 rounded border border-[#4a2f32] bg-[#332225] py-1.5 text-[11px] text-[#f09ca2] hover:bg-[#442a2e]"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </>
                )}
              </div>

              <div className="space-y-2 border-t border-[#323236] pt-3">
                <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Generate Armature</h3>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'humanoid', label: 'Humanoid' },
                      { id: 'quadruped', label: 'Quadruped' },
                      { id: 'spine', label: 'Spine' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => props.onAutoRigPreset(g.id)}
                      className="rounded border border-[#38383c] bg-[#2a2a2e] py-1.5 text-[11px] text-[#d4d4dc] hover:bg-[#38383d] transition-colors"
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ANIMATE MODE PROPERTIES */}
        {props.workspaceMode === 'animate' && (
          <div className="space-y-4 px-3 py-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Animation Clip</h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={props.onCreateClip}
                    aria-label="New clip"
                    title="New Clip"
                    className="rounded p-1 text-[#b4b4bc] hover:bg-[#323236] hover:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={props.onDuplicateClip}
                    disabled={!props.activeClip}
                    aria-label="Duplicate clip"
                    title="Duplicate Clip"
                    className="rounded p-1 text-[#b4b4bc] hover:bg-[#323236] hover:text-white disabled:opacity-30"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={props.onDeleteClip}
                    disabled={props.clips.length <= 1 || !props.activeClip}
                    aria-label="Delete clip"
                    title="Delete Clip"
                    className="rounded p-1 text-[#b4b4bc] hover:bg-[#323236] hover:text-[#e06c75] disabled:opacity-30"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {props.activeClip && (
                <>
                  <input
                    type="text"
                    value={props.activeClip.name}
                    aria-label="Clip name"
                    onChange={(e) => props.onUpdateClipMeta(props.activeClip!.id, { name: e.target.value })}
                    className="w-full rounded border border-[#38383c] bg-[#1a1a1d] px-2 py-1 text-xs text-[#e6e6e9] outline-none focus:border-[#e87d2f]"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9a9aa2]">Frames</span>
                      <input
                        type="number"
                        min={6}
                        max={240}
                        value={props.activeClip.durationFrames}
                        onChange={(e) => {
                          const v = Math.max(6, Math.min(240, parseInt(e.target.value, 10) || 48));
                          props.onUpdateClipMeta(props.activeClip!.id, { durationFrames: v });
                        }}
                        className="studio-num w-full rounded border border-[#38383c] bg-[#1a1a1d] px-2 py-1 font-mono text-xs tabular-nums text-[#e6e6e9] outline-none focus:border-[#e87d2f]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[#9a9aa2]">FPS</span>
                      <select
                        value={props.activeClip.fps}
                        onChange={(e) =>
                          props.onUpdateClipMeta(props.activeClip!.id, {
                            fps: parseInt(e.target.value, 10),
                          })
                        }
                        className="w-full rounded border border-[#38383c] bg-[#1a1a1d] px-2 py-1 font-mono text-xs tabular-nums text-[#e6e6e9] outline-none focus:border-[#e87d2f]"
                      >
                        <option value={12}>12</option>
                        <option value={24}>24</option>
                        <option value={30}>30</option>
                        <option value={60}>60</option>
                      </select>
                    </label>
                  </div>

                  <div className="space-y-1">
                    <span className="text-[11px] text-[#9a9aa2]">Interpolation</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(['smooth', 'linear', 'step'] as InterpolationMode[]).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => props.onUpdateClipMeta(props.activeClip!.id, { interpolation: mode })}
                          className={`rounded py-1 text-[11px] capitalize transition-colors ${
                            props.activeClip!.interpolation === mode
                              ? 'bg-[#e87d2f] text-[#18120c] font-semibold'
                              : 'bg-[#2a2a2e] text-[#b4b4bc] hover:text-white'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2.5 border-t border-[#323236] pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold text-[#d4d4dc]">Bone Keyframe</h3>
                <span className="font-mono text-[11px] tabular-nums text-[#9a9aa2]">
                  F{Math.round(props.currentFrame)}
                </span>
              </div>

              {!selectedBone ? (
                <p className="text-[11px] text-[#9a9aa2]">Select a bone to pose and insert keyframes.</p>
              ) : (() => {
                const evalPose = props.activePoseMap?.get(selectedBone.id);
                const shownRot: Vec3Tuple = evalPose ? evalPose.rotation : selectedBone.poseRotation;
                const shownPos: Vec3Tuple = evalPose ? evalPose.position : selectedBone.posePosition;
                return (
                  <>
                    <div className="text-xs font-medium text-[#e87d2f]">{selectedBone.name}</div>
                    <Vec3Row
                      label="Rotation (deg)"
                      value={shownRot}
                      isDegrees
                      onChange={(rot) =>
                        props.onUpdateBoneTransform(selectedBone.id, rot, shownPos, 'pose')
                      }
                    />
                    <Vec3Row
                      label="Offset"
                      value={shownPos}
                      step={0.02}
                      onChange={(pos) =>
                        props.onUpdateBoneTransform(selectedBone.id, shownRot, pos, 'pose')
                      }
                    />
                    <div className="flex gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={props.onInsertKeyframe}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded bg-[#e5b84b] px-2.5 py-1.5 text-xs font-semibold text-[#1a1508] hover:bg-[#f0c762] transition-colors"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>{hasKeyAtFrame ? 'Update Key' : 'Insert Key'}</span>
                      </button>
                      {hasKeyAtFrame && (
                        <button
                          type="button"
                          onClick={props.onDeleteKeyframeAtCurrent}
                          aria-label="Delete keyframe"
                          className="rounded border border-[#4a2f32] bg-[#332225] px-2.5 py-1.5 text-xs text-[#f09ca2] hover:bg-[#442a2e]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
