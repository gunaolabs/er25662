import {
  ChevronDown,
  ChevronUp,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  KeyRound,
  Trash2,
} from 'lucide-react';
import type { AnimationClipData, BoneData } from '../studio/types';

export interface TimelineDockProps {
  expanded: boolean;
  onToggleExpanded: () => void;
  clips: AnimationClipData[];
  activeClip: AnimationClipData | null;
  bones: BoneData[];
  selectedBoneId: string | null;
  currentFrame: number;
  isPlaying: boolean;
  onSelectClip: (clipId: string) => void;
  onTogglePlay: () => void;
  onToggleLoop: () => void;
  onScrubFrame: (frame: number) => void;
  onSelectBone: (boneId: string) => void;
  onInsertKeyframe: () => void;
  onDeleteKeyframe: (boneId: string, frame: number) => void;
}

export function TimelineDock({
  expanded,
  onToggleExpanded,
  clips,
  activeClip,
  bones,
  selectedBoneId,
  currentFrame,
  isPlaying,
  onSelectClip,
  onTogglePlay,
  onToggleLoop,
  onScrubFrame,
  onSelectBone,
  onInsertKeyframe,
  onDeleteKeyframe,
}: TimelineDockProps) {
  const duration = activeClip?.durationFrames ?? 48;
  const roundedFrame = Math.round(currentFrame);

  // Collect ticks for ruler
  const tickStep = duration <= 40 ? 4 : duration <= 80 ? 8 : 16;
  const ticks: number[] = [];
  for (let f = 0; f <= duration; f += tickStep) ticks.push(f);
  if (ticks[ticks.length - 1] !== duration) ticks.push(duration);

  const trackedBones = activeClip
    ? bones.filter(
        (b) =>
          b.id === selectedBoneId ||
          activeClip.tracks.some((t) => t.boneId === b.id && t.keyframes.length > 0)
      )
    : [];

  const handleRulerPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    onScrubFrame(Math.round(ratio * duration));
  };

  return (
    <section
      aria-label="Animation timeline"
      className="shrink-0 border-t border-[#38383c] bg-[#202023] z-20"
    >
      {/* Compact Transport Header */}
      <div className="flex h-9 items-center justify-between gap-2 px-3">
        {/* Left: Playback & Clip selector */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => onScrubFrame(0)}
            aria-label="Jump to start"
            title="Start"
            className="rounded p-1 text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className={`flex h-6 w-7 items-center justify-center rounded transition-colors ${
              isPlaying
                ? 'bg-[#e87d2f] text-[#18120c]'
                : 'bg-[#2e2e32] text-[#e6e6e9] hover:bg-[#3a3a40]'
            }`}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => onScrubFrame(duration)}
            aria-label="Jump to end"
            title="End"
            className="rounded p-1 text-[#b4b4bc] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            aria-label="Toggle loop playback"
            aria-pressed={activeClip?.loop ?? false}
            title="Loop"
            className={`rounded p-1 transition-colors ${
              activeClip?.loop
                ? 'text-[#e87d2f] bg-[#3a2a1e]'
                : 'text-[#808088] hover:text-white hover:bg-[#2e2e32]'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[#38383c] hidden sm:block" />

          <div className="hidden sm:flex items-center gap-1 overflow-x-auto">
            {clips.map((clip) => (
              <button
                key={clip.id}
                type="button"
                onClick={() => onSelectClip(clip.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeClip?.id === clip.id
                    ? 'bg-[#38383d] text-white'
                    : 'text-[#9a9aa2] hover:text-[#e6e6e9] hover:bg-[#29292d]'
                }`}
              >
                {clip.name}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Frame readout + Insert key + Expand/Collapse */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="font-mono text-[11px] tabular-nums text-[#b4b4bc]">
            <span className="text-white">{roundedFrame}</span>
            <span className="text-[#707078]"> / {duration}f</span>
            <span className="hidden md:inline text-[#707078]"> · {activeClip?.fps ?? 24}fps</span>
          </div>

          <button
            type="button"
            onClick={onInsertKeyframe}
            aria-label="Insert keyframe at current frame"
            title="Insert Keyframe (I)"
            className="flex items-center gap-1 rounded bg-[#2e2e32] px-2 py-1 text-[11px] font-medium text-[#e5b84b] hover:bg-[#3a3a40] transition-colors whitespace-nowrap shrink-0"
          >
            <KeyRound className="h-3 w-3" />
            <span className="hidden sm:inline">Key</span>
          </button>

          <button
            type="button"
            onClick={onToggleExpanded}
            aria-label={expanded ? 'Collapse timeline' : 'Expand timeline'}
            aria-expanded={expanded}
            className="rounded p-1 text-[#9a9aa2] hover:bg-[#2e2e32] hover:text-white transition-colors"
          >
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Expanded Dope Sheet */}
      {expanded && activeClip && (
        <div className="border-t border-[#323236] bg-[#1a1a1d]">
          {/* Mobile clip selector row */}
          <div className="flex sm:hidden items-center gap-1 overflow-x-auto border-b border-[#2b2b30] px-2 py-1">
            {clips.map((clip) => (
              <button
                key={clip.id}
                type="button"
                onClick={() => onSelectClip(clip.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  activeClip.id === clip.id
                    ? 'bg-[#38383d] text-white'
                    : 'text-[#9a9aa2]'
                }`}
              >
                {clip.name}
              </button>
            ))}
          </div>

          <div className="flex max-h-36 overflow-y-auto">
            {/* Bone channel labels */}
            <div className="w-32 sm:w-40 shrink-0 border-r border-[#2e2e32] bg-[#212124]">
              <div className="flex h-6 items-center border-b border-[#2e2e32] px-2.5 text-[10px] font-medium text-[#9a9aa2]">
                Dope Sheet Tracks
              </div>
              {trackedBones.length === 0 ? (
                <div className="px-2.5 py-2 text-[11px] text-[#707078]">No keyframes yet</div>
              ) : (
                trackedBones.map((bone) => {
                  const sel = bone.id === selectedBoneId;
                  return (
                    <button
                      key={bone.id}
                      type="button"
                      onClick={() => onSelectBone(bone.id)}
                      className={`flex h-6 w-full items-center justify-between border-b border-[#28282c] px-2.5 text-left text-[11px] truncate transition-colors ${
                        sel
                          ? 'bg-[#3a2a1e] text-[#f5a96e]'
                          : 'text-[#b4b4bc] hover:bg-[#2a2a2e]'
                      }`}
                    >
                      <span className="truncate">{bone.name}</span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Keyframe grid + playhead */}
            <div className="relative flex-1 min-w-[260px] select-none px-3 bg-[#1a1a1d]">
              {/* Scrubbable Ruler */}
              <div
                role="slider"
                tabIndex={0}
                aria-label="Timeline playhead frame"
                aria-valuemin={0}
                aria-valuemax={duration}
                aria-valuenow={roundedFrame}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') onScrubFrame(Math.min(duration, roundedFrame + 1));
                  if (e.key === 'ArrowLeft') onScrubFrame(Math.max(0, roundedFrame - 1));
                }}
                onMouseDown={handleRulerPointer}
                className="relative flex h-6 cursor-ew-resize items-end border-b border-[#2e2e32] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#e87d2f]"
              >
                {ticks.map((f) => {
                  const pct = (f / duration) * 100;
                  return (
                    <div
                      key={f}
                      style={{ left: `${pct}%` }}
                      className="pointer-events-none absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
                    >
                      <span className="font-mono text-[9px] tabular-nums text-[#888890] leading-none mb-0.5">
                        {f}
                      </span>
                      <span className="h-1.5 w-px bg-[#4a4a52]" />
                    </div>
                  );
                })}
              </div>

              {/* Track Rows */}
              <div className="relative">
                {trackedBones.map((bone) => {
                  const track = activeClip.tracks.find((t) => t.boneId === bone.id);
                  const sel = bone.id === selectedBoneId;
                  return (
                    <div
                      key={bone.id}
                      onMouseDown={handleRulerPointer}
                      className={`relative h-6 border-b border-[#252529] ${
                        sel ? 'bg-[#251f1b]' : 'hover:bg-[#202024]'
                      }`}
                    >
                      {track?.keyframes.map((kf) => {
                        const pct = (kf.frame / duration) * 100;
                        const activeKey = sel && kf.frame === roundedFrame;
                        return (
                          <button
                            key={kf.frame}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectBone(bone.id);
                              onScrubFrame(kf.frame);
                            }}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              onDeleteKeyframe(bone.id, kf.frame);
                            }}
                            style={{ left: `${pct}%` }}
                            title={`${bone.name} · Frame ${kf.frame} (right-click to delete)`}
                            aria-label={`Keyframe ${bone.name} frame ${kf.frame}`}
                            className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border transition-transform hover:scale-125 ${
                              activeKey
                                ? 'border-white bg-[#e87d2f]'
                                : 'border-[#1b1b1d] bg-[#e5b84b]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  );
                })}

                {/* Playhead vertical line */}
                <div
                  style={{ left: `${(Math.min(duration, Math.max(0, currentFrame)) / duration) * 100}%` }}
                  className="pointer-events-none absolute -top-6 bottom-0 w-px bg-[#e87d2f]"
                >
                  <div className="h-2.5 w-2.5 -translate-x-1/2 rounded-b-sm bg-[#e87d2f]" />
                </div>
              </div>
            </div>
          </div>

          {/* Delete helper bar for current frame when a keyframe is selected */}
          {selectedBoneId &&
            activeClip.tracks
              .find((t) => t.boneId === selectedBoneId)
              ?.keyframes.some((k) => k.frame === roundedFrame) && (
              <div className="flex items-center justify-end gap-2 border-t border-[#2a2a2e] px-3 py-1 bg-[#1e1e22]">
                <span className="text-[11px] text-[#9a9aa2]">
                  Keyframe at frame {roundedFrame}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteKeyframe(selectedBoneId, roundedFrame)}
                  className="flex items-center gap-1 text-[11px] text-[#f09ca2] hover:text-white"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Remove</span>
                </button>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
