import { useEffect, useRef, useState } from 'react';
import {
  MousePointer2,
  Move,
  Rotate3d,
  Maximize2,
  Plus,
  Layers,
  FlipHorizontal2,
  KeyRound,
  Bone,
  Wand2,
  ArrowUpFromLine,
  RotateCcw,
  Square,
  Scissors,
  Minus,
  Hand,
  Sparkles,
  CircleDot,
  Slash,
  Box,
  BoxSelect,
  Magnet,
  GitCompareArrows,
  Grid2X2Plus,
  Merge,
  Eraser,
  Target,
  Paintbrush,
  MinusCircle,
  Droplets,
  Blend,
} from 'lucide-react';
import type {
  MeshSubMode,
  PrimitiveType,
  RigSubMode,
  SculptBrush,
  TransformTool,
  WeightBrushMode,
  WorkspaceMode,
} from '../studio/types';

export interface ToolRailProps {
  workspaceMode: WorkspaceMode;
  meshSubMode: MeshSubMode;
  rigSubMode: RigSubMode;
  transformTool: TransformTool;
  sculptBrush: SculptBrush;
  weightBrushMode: WeightBrushMode;
  loopCutActive: boolean;
  knifeActive: boolean;
  boxSelectActive: boolean;
  proportionalEnabled: boolean;
  symmetryX: boolean;
  ikEnabled: boolean;
  onChangeTool: (tool: TransformTool) => void;
  onAddPrimitive: (type: PrimitiveType) => void;
  onSubdivide: () => void;
  onExtrude: () => void;
  onInset: () => void;
  onBevel: () => void;
  onBridgeLoops: () => void;
  onFillSelection: () => void;
  onMergeByDistance: () => void;
  onDissolveSelection: () => void;
  onToggleLoopCut: () => void;
  onToggleKnife: () => void;
  onToggleBoxSelect: () => void;
  onToggleProportional: () => void;
  onToggleSymmetryX: () => void;
  onChangeSculptBrush: (brush: SculptBrush) => void;
  onChangeWeightBrushMode: (mode: WeightBrushMode) => void;
  onMirrorX: () => void;
  onAddChildBone: () => void;
  onAutoBindSkin: () => void;
  onResetPose: () => void;
  onToggleIK: () => void;
  onInsertKeyframe: () => void;
}

const PRIMITIVES: { type: PrimitiveType; label: string }[] = [
  { type: 'cube', label: 'Quad Cube' },
  { type: 'sphere', label: 'Cube Sphere' },
  { type: 'cylinder', label: 'Cylinder' },
  { type: 'cone', label: 'Cone' },
  { type: 'torus', label: 'Torus' },
  { type: 'capsule', label: 'Capsule' },
  { type: 'plane', label: 'Plane' },
];

export function ToolRail(props: ToolRailProps) {
  const [addOpen, setAddOpen] = useState(false);
  const addRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (addRef.current && !addRef.current.contains(e.target as Node)) {
        setAddOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const toolItems: { id: TransformTool; label: string; key: string; icon: typeof Move }[] = [
    { id: 'select', label: 'Select', key: 'Q', icon: MousePointer2 },
    { id: 'translate', label: 'Move', key: 'G', icon: Move },
    { id: 'rotate', label: 'Rotate', key: 'R', icon: Rotate3d },
    { id: 'scale', label: 'Scale', key: 'S', icon: Maximize2 },
  ];

  const sculptItems: { id: SculptBrush; label: string; icon: typeof Hand }[] = [
    { id: 'grab', label: 'Grab Brush', icon: Hand },
    { id: 'smooth', label: 'Smooth Brush', icon: Sparkles },
    { id: 'inflate', label: 'Inflate Brush', icon: CircleDot },
    { id: 'crease', label: 'Crease Brush', icon: Slash },
  ];

  const weightBrushItems: { id: WeightBrushMode; label: string; icon: typeof Paintbrush }[] = [
    { id: 'add', label: 'Add Weight Brush', icon: Paintbrush },
    { id: 'subtract', label: 'Subtract Weight Brush', icon: MinusCircle },
    { id: 'smooth', label: 'Smooth Weight Brush', icon: Droplets },
    { id: 'mix', label: 'Mix Target Weight Brush', icon: Blend },
  ];

  const hideTransformTools =
    (props.workspaceMode === 'mesh' && props.meshSubMode === 'sculpt') ||
    (props.workspaceMode === 'rig' && props.rigSubMode === 'weight');

  return (
    <aside
      aria-label="Viewport tools"
      className="flex w-11 shrink-0 flex-col items-center gap-1 border-r border-[#38383c] bg-[#202023] py-2 overflow-y-auto z-20"
    >
      {/* Core Transform Tools (hidden in Sculpt and Weight Paint modes so brushes lead) */}
      {!hideTransformTools && (
        <>
          {toolItems.map((item) => {
            const Icon = item.icon;
            const active =
              props.transformTool === item.id &&
              !props.loopCutActive &&
              !props.boxSelectActive;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => props.onChangeTool(item.id)}
                aria-label={`${item.label} (${item.key})`}
                aria-pressed={active}
                title={`${item.label} (${item.key})`}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e87d2f] ${
                  active
                    ? 'bg-[#e87d2f] text-[#18120c]'
                    : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
          <div className="my-1 h-px w-6 shrink-0 bg-[#38383c]" />
        </>
      )}

      {/* Mesh → Object Mode */}
      {props.workspaceMode === 'mesh' && props.meshSubMode === 'object' && (
        <>
          <div className="relative" ref={addRef}>
            <button
              type="button"
              onClick={() => setAddOpen((v) => !v)}
              aria-label="Add mesh primitive"
              title="Add Primitive"
              aria-expanded={addOpen}
              className="flex h-8 w-8 items-center justify-center rounded text-[#e87d2f] hover:bg-[#2e2e32] transition-colors"
            >
              <Plus className="h-4 w-4" />
            </button>
            {addOpen && (
              <div
                role="menu"
                className="absolute left-full top-0 ml-1.5 w-36 rounded-md border border-[#38383c] bg-[#252528] py-1 shadow-xl z-50"
              >
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#9a9aa2]">
                  Add Primitive
                </div>
                {PRIMITIVES.map((p) => (
                  <button
                    key={p.type}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      props.onAddPrimitive(p.type);
                      setAddOpen(false);
                    }}
                    className="flex w-full px-2.5 py-1.5 text-left text-xs text-[#e6e6e9] hover:bg-[#38383d] transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={props.onSubdivide}
            aria-label="Catmull-Clark subdivide"
            title="Catmull-Clark Subdivide"
            className="flex h-8 w-8 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Layers className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onMirrorX}
            aria-label="Mirror geometry across X"
            title="Mirror X"
            className="flex h-8 w-8 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <FlipHorizontal2 className="h-4 w-4" />
          </button>
        </>
      )}

      {/* Mesh → Edit Mode Modeling Tools */}
      {props.workspaceMode === 'mesh' && props.meshSubMode === 'edit' && (
        <>
          <button
            type="button"
            onClick={props.onToggleBoxSelect}
            aria-label="Box Select (M)"
            aria-pressed={props.boxSelectActive}
            title="Box Select (M)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.boxSelectActive
                ? 'bg-[#e87d2f] text-[#18120c]'
                : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <BoxSelect className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onToggleProportional}
            aria-label="Proportional Editing (O)"
            aria-pressed={props.proportionalEnabled}
            title="Proportional Editing (O)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.proportionalEnabled
                ? 'bg-[#1f4d5e] text-[#66e0ff]'
                : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <Magnet className="h-4 w-4" />
          </button>
          <div className="my-0.5 h-px w-6 shrink-0 bg-[#38383c]" />
          <button
            type="button"
            onClick={props.onExtrude}
            aria-label="Extrude selection (E)"
            title="Extrude (E)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <ArrowUpFromLine className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onInset}
            aria-label="Inset faces (I)"
            title="Inset Faces (I)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Square className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onBevel}
            aria-label="Bevel selection (B)"
            title="Bevel (B)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Box className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onBridgeLoops}
            aria-label="Bridge Edge Loops"
            title="Bridge Edge Loops"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <GitCompareArrows className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onFillSelection}
            aria-label="Fill Selection (F)"
            title="Fill / Grid Fill (F)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Grid2X2Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onMergeByDistance}
            aria-label="Merge by Distance"
            title="Merge by Distance (Weld)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Merge className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onDissolveSelection}
            aria-label="Dissolve Selection (X)"
            title="Dissolve Selection (X)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Eraser className="h-4 w-4" />
          </button>
          <div className="my-0.5 h-px w-6 shrink-0 bg-[#38383c]" />
          <button
            type="button"
            onClick={props.onToggleLoopCut}
            aria-label="Loop Cut (Ctrl+R)"
            aria-pressed={props.loopCutActive}
            title="Loop Cut (Ctrl+R)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.loopCutActive
                ? 'bg-[#2a5c6d] text-[#7be4ff]'
                : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onToggleKnife}
            aria-label="Knife Slice (K)"
            aria-pressed={props.knifeActive}
            title="Knife Slice (K)"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.knifeActive
                ? 'bg-[#5c361a] text-[#ffad66]'
                : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <Scissors className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onSubdivide}
            aria-label="Catmull-Clark subdivide"
            title="Catmull-Clark Subdivide"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Layers className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onToggleSymmetryX}
            aria-label="Toggle X symmetry"
            aria-pressed={props.symmetryX}
            title="Mirror Symmetry X"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.symmetryX
                ? 'bg-[#263c4f] text-[#7cb8e8]'
                : 'text-[#8e9098] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" />
          </button>
        </>
      )}

      {/* Mesh → Sculpt Mode Brushes */}
      {props.workspaceMode === 'mesh' && props.meshSubMode === 'sculpt' && (
        <>
          {sculptItems.map((b) => {
            const Icon = b.icon;
            const active = props.sculptBrush === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => props.onChangeSculptBrush(b.id)}
                aria-label={b.label}
                aria-pressed={active}
                title={b.label}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
                  active
                    ? 'bg-[#e87d2f] text-[#18120c]'
                    : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
          <div className="my-1 h-px w-6 shrink-0 bg-[#38383c]" />
          <button
            type="button"
            onClick={props.onToggleSymmetryX}
            aria-label="Toggle Mirror X sculpt symmetry"
            aria-pressed={props.symmetryX}
            title="Mirror X Symmetry"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.symmetryX
                ? 'bg-[#263c4f] text-[#7cb8e8]'
                : 'text-[#8e9098] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onSubdivide}
            aria-label="Subdivide mesh for finer sculpting"
            title="Catmull-Clark Subdivide"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Layers className="h-4 w-4" />
          </button>
        </>
      )}

      {/* Rig Mode → Weight Paint Brushes */}
      {props.workspaceMode === 'rig' && props.rigSubMode === 'weight' && (
        <>
          {weightBrushItems.map((b) => {
            const Icon = b.icon;
            const active = props.weightBrushMode === b.id;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => props.onChangeWeightBrushMode(b.id)}
                aria-label={b.label}
                aria-pressed={active}
                title={b.label}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
                  active
                    ? 'bg-[#e87d2f] text-[#18120c]'
                    : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
              </button>
            );
          })}
          <div className="my-1 h-px w-6 shrink-0 bg-[#38383c]" />
          <button
            type="button"
            onClick={props.onToggleSymmetryX}
            aria-label="Toggle Mirror X weight paint symmetry"
            aria-pressed={props.symmetryX}
            title="Mirror X Symmetry"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.symmetryX
                ? 'bg-[#263c4f] text-[#7cb8e8]'
                : 'text-[#8e9098] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onAutoBindSkin}
            aria-label="Bind bone heat weights"
            title="Bind Bone Heat Weights"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Wand2 className="h-4 w-4" />
          </button>
        </>
      )}

      {/* Rig Mode → Pose / Edit Actions */}
      {props.workspaceMode === 'rig' && props.rigSubMode !== 'weight' && (
        <>
          <button
            type="button"
            onClick={props.onToggleIK}
            aria-label="Toggle IK Targets"
            aria-pressed={props.ikEnabled}
            title="Toggle IK Targets"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.ikEnabled
                ? 'bg-[#4f341b] text-[#ffb454]'
                : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <Target className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onAddChildBone}
            aria-label="Add child bone"
            title="Add Child Bone"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#7cb8e8] hover:bg-[#2e2e32] transition-colors"
          >
            <Bone className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onAutoBindSkin}
            aria-label="Bind bone heat weights"
            title="Bind Bone Heat Weights"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <Wand2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onResetPose}
            aria-label="Reset bone pose"
            title="Reset Pose"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </>
      )}

      {/* Animate Mode Actions */}
      {props.workspaceMode === 'animate' && (
        <>
          <button
            type="button"
            onClick={props.onToggleIK}
            aria-label="Toggle IK Targets"
            aria-pressed={props.ikEnabled}
            title="Toggle IK Targets"
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors ${
              props.ikEnabled
                ? 'bg-[#4f341b] text-[#ffb454]'
                : 'text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white'
            }`}
          >
            <Target className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onInsertKeyframe}
            aria-label="Insert keyframe"
            title="Insert Keyframe (I)"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#e5b84b] hover:bg-[#2e2e32] transition-colors"
          >
            <KeyRound className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={props.onResetPose}
            aria-label="Reset pose"
            title="Reset Pose"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </>
      )}
    </aside>
  );
}
