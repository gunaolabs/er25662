import * as THREE from 'three';
import type {
  AnimationClipData,
  BoneData,
  BoneKeyframe,
  InterpolationMode,
  Vec3Tuple,
} from './types';
import { generateStudioId, roundCoord } from './meshOps';

/**
 * Smooth ease in-out cubic factor for keyframes.
 */
function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Evaluate a bone track at a specific fractional frame.
 */
export function evaluateTrackAtFrame(
  keyframes: BoneKeyframe[],
  frame: number,
  interpolation: InterpolationMode = 'smooth'
): { rotation: Vec3Tuple; position: Vec3Tuple } {
  if (keyframes.length === 0) {
    return { rotation: [0, 0, 0], position: [0, 0, 0] };
  }
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) {
    return {
      rotation: [...sorted[0].rotation],
      position: [...sorted[0].position],
    };
  }
  const last = sorted[sorted.length - 1];
  if (frame >= last.frame) {
    return {
      rotation: [...last.rotation],
      position: [...last.position],
    };
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (frame >= k0.frame && frame <= k1.frame) {
      if (interpolation === 'step') {
        return {
          rotation: [...k0.rotation],
          position: [...k0.position],
        };
      }
      const span = Math.max(1e-6, k1.frame - k0.frame);
      const rawT = (frame - k0.frame) / span;
      const t = interpolation === 'smooth' ? smoothstep01(rawT) : rawT;
      return {
        rotation: [
          k0.rotation[0] + (k1.rotation[0] - k0.rotation[0]) * t,
          k0.rotation[1] + (k1.rotation[1] - k0.rotation[1]) * t,
          k0.rotation[2] + (k1.rotation[2] - k0.rotation[2]) * t,
        ],
        position: [
          k0.position[0] + (k1.position[0] - k0.position[0]) * t,
          k0.position[1] + (k1.position[1] - k0.position[1]) * t,
          k0.position[2] + (k1.position[2] - k0.position[2]) * t,
        ],
      };
    }
  }

  return { rotation: [...last.rotation], position: [...last.position] };
}

/**
 * Evaluate the full bone pose map for an animation clip at a given frame.
 */
export function evaluateClipPose(
  clip: AnimationClipData | undefined | null,
  frame: number
): Map<string, { rotation: Vec3Tuple; position: Vec3Tuple }> {
  const pose = new Map<string, { rotation: Vec3Tuple; position: Vec3Tuple }>();
  if (!clip) return pose;
  for (const track of clip.tracks) {
    if (track.keyframes.length === 0) continue;
    pose.set(track.boneId, evaluateTrackAtFrame(track.keyframes, frame, clip.interpolation));
  }
  return pose;
}

/**
 * Insert or replace a keyframe on a specific bone track in an animation clip.
 */
export function upsertKeyframe(
  clip: AnimationClipData,
  boneId: string,
  frame: number,
  rotation: Vec3Tuple,
  position: Vec3Tuple = [0, 0, 0]
): AnimationClipData {
  const snappedFrame = Math.max(0, Math.min(clip.durationFrames, Math.round(frame)));
  const newKey: BoneKeyframe = {
    frame: snappedFrame,
    rotation: [roundCoord(rotation[0]), roundCoord(rotation[1]), roundCoord(rotation[2])],
    position: [roundCoord(position[0]), roundCoord(position[1]), roundCoord(position[2])],
  };

  const existingIdx = clip.tracks.findIndex((t) => t.boneId === boneId);
  if (existingIdx === -1) {
    return {
      ...clip,
      tracks: [...clip.tracks, { boneId, keyframes: [newKey] }],
    };
  }

  const nextTracks = clip.tracks.map((track, idx) => {
    if (idx !== existingIdx) return track;
    const filtered = track.keyframes.filter((k) => k.frame !== snappedFrame);
    filtered.push(newKey);
    filtered.sort((a, b) => a.frame - b.frame);
    return { ...track, keyframes: filtered };
  });

  return { ...clip, tracks: nextTracks };
}

/**
 * Delete a keyframe at a specific frame from a bone track.
 */
export function deleteKeyframe(
  clip: AnimationClipData,
  boneId: string,
  frame: number
): AnimationClipData {
  const snappedFrame = Math.round(frame);
  const nextTracks = clip.tracks
    .map((track) => {
      if (track.boneId !== boneId) return track;
      return {
        ...track,
        keyframes: track.keyframes.filter((k) => k.frame !== snappedFrame),
      };
    })
    .filter((t) => t.keyframes.length > 0);
  return { ...clip, tracks: nextTracks };
}

/**
 * Convert an AnimationClipData + bone rest list into a native Three.js AnimationClip (ready for GLB export).
 */
export function buildThreeAnimationClip(
  clip: AnimationClipData,
  bones: BoneData[]
): THREE.AnimationClip {
  const boneById = new Map<string, BoneData>();
  bones.forEach((b) => boneById.set(b.id, b));

  const tracks: THREE.KeyframeTrack[] = [];
  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();

  for (const bt of clip.tracks) {
    const bone = boneById.get(bt.boneId);
    if (!bone || bt.keyframes.length === 0) continue;

    const sorted = [...bt.keyframes].sort((a, b) => a.frame - b.frame);
    const times: number[] = [];
    const rotValues: number[] = [];
    const posValues: number[] = [];

    for (const kf of sorted) {
      times.push(kf.frame / clip.fps);
      euler.set(
        bone.restRotation[0] + kf.rotation[0],
        bone.restRotation[1] + kf.rotation[1],
        bone.restRotation[2] + kf.rotation[2]
      );
      q.setFromEuler(euler);
      rotValues.push(q.x, q.y, q.z, q.w);

      posValues.push(
        bone.restPosition[0] + kf.position[0],
        bone.restPosition[1] + kf.position[1],
        bone.restPosition[2] + kf.position[2]
      );
    }

    const qTrack = new THREE.QuaternionKeyframeTrack(
      `${bone.name}.quaternion`,
      times,
      rotValues
    );
    const pTrack = new THREE.VectorKeyframeTrack(
      `${bone.name}.position`,
      times,
      posValues
    );

    const interp =
      clip.interpolation === 'step'
        ? THREE.InterpolateDiscrete
        : THREE.InterpolateLinear;
    qTrack.setInterpolation(interp);
    pTrack.setInterpolation(interp);

    tracks.push(qTrack, pTrack);
  }

  return new THREE.AnimationClip(clip.name, clip.durationFrames / clip.fps, tracks);
}

/**
 * Helper to create a keyframe with optional position offset.
 */
const kf = (frame: number, rx = 0, ry = 0, rz = 0, px = 0, py = 0, pz = 0): BoneKeyframe => ({
  frame,
  rotation: [rx, ry, rz],
  position: [px, py, pz],
});

/**
 * Build rich, natural preset animation clips for a humanoid rig.
 */
export function buildHumanoidPresetClips(): AnimationClipData[] {
  const idle: AnimationClipData = {
    id: 'clip_idle',
    name: 'Idle',
    durationFrames: 60,
    fps: 24,
    loop: true,
    interpolation: 'smooth',
    tracks: [
      { boneId: 'b_hips', keyframes: [kf(0, 0, 0, 0, 0, 0, 0), kf(30, 0.02, 0.04, 0, 0, -0.022, 0), kf(60, 0, 0, 0, 0, 0, 0)] },
      { boneId: 'b_spine', keyframes: [kf(0, 0.02, 0, 0), kf(30, -0.04, 0.03, 0.015), kf(60, 0.02, 0, 0)] },
      { boneId: 'b_chest', keyframes: [kf(0, 0, 0, 0), kf(30, -0.05, -0.03, -0.015), kf(60, 0, 0, 0)] },
      { boneId: 'b_head', keyframes: [kf(0, 0.02, -0.05, 0), kf(30, -0.03, 0.08, 0.025), kf(60, 0.02, -0.05, 0)] },
      { boneId: 'b_l_upper_arm', keyframes: [kf(0, 0.05, 0, 0.12), kf(30, -0.04, 0, 0.2), kf(60, 0.05, 0, 0.12)] },
      { boneId: 'b_r_upper_arm', keyframes: [kf(0, 0.05, 0, -0.12), kf(30, -0.04, 0, -0.2), kf(60, 0.05, 0, -0.12)] },
      { boneId: 'b_l_lower_arm', keyframes: [kf(0, -0.18, 0, 0), kf(30, -0.28, 0, 0), kf(60, -0.18, 0, 0)] },
      { boneId: 'b_r_lower_arm', keyframes: [kf(0, -0.18, 0, 0), kf(30, -0.28, 0, 0), kf(60, -0.18, 0, 0)] },
    ],
  };

  const walk: AnimationClipData = {
    id: 'clip_walk',
    name: 'Walk',
    durationFrames: 32,
    fps: 24,
    loop: true,
    interpolation: 'smooth',
    tracks: [
      {
        boneId: 'b_hips',
        keyframes: [
          kf(0, 0.04, -0.14, 0.03, 0, 0.02, 0),
          kf(8, 0.02, 0, -0.03, 0, -0.055, 0),
          kf(16, 0.04, 0.14, -0.03, 0, 0.02, 0),
          kf(24, 0.02, 0, 0.03, 0, -0.055, 0),
          kf(32, 0.04, -0.14, 0.03, 0, 0.02, 0),
        ],
      },
      {
        boneId: 'b_chest',
        keyframes: [
          kf(0, 0.06, 0.16, 0),
          kf(8, 0.04, 0, 0),
          kf(16, 0.06, -0.16, 0),
          kf(24, 0.04, 0, 0),
          kf(32, 0.06, 0.16, 0),
        ],
      },
      {
        boneId: 'b_head',
        keyframes: [
          kf(0, -0.05, -0.08, 0),
          kf(16, -0.05, 0.08, 0),
          kf(32, -0.05, -0.08, 0),
        ],
      },
      {
        boneId: 'b_l_upper_leg',
        keyframes: [kf(0, -0.58, 0, 0), kf(8, 0.05, 0, 0), kf(16, 0.52, 0, 0), kf(24, -0.18, 0, 0), kf(32, -0.58, 0, 0)],
      },
      {
        boneId: 'b_l_lower_leg',
        keyframes: [kf(0, 0.12, 0, 0), kf(8, 0.36, 0, 0), kf(16, 0.18, 0, 0), kf(24, 0.72, 0, 0), kf(32, 0.12, 0, 0)],
      },
      {
        boneId: 'b_r_upper_leg',
        keyframes: [kf(0, 0.52, 0, 0), kf(8, -0.18, 0, 0), kf(16, -0.58, 0, 0), kf(24, 0.05, 0, 0), kf(32, 0.52, 0, 0)],
      },
      {
        boneId: 'b_r_lower_leg',
        keyframes: [kf(0, 0.18, 0, 0), kf(8, 0.72, 0, 0), kf(16, 0.12, 0, 0), kf(24, 0.36, 0, 0), kf(32, 0.18, 0, 0)],
      },
      {
        boneId: 'b_l_upper_arm',
        keyframes: [kf(0, 0.45, 0, 0.1), kf(16, -0.48, 0, 0.1), kf(32, 0.45, 0, 0.1)],
      },
      {
        boneId: 'b_l_lower_arm',
        keyframes: [kf(0, -0.25, 0, 0), kf(16, -0.55, 0, 0), kf(32, -0.25, 0, 0)],
      },
      {
        boneId: 'b_r_upper_arm',
        keyframes: [kf(0, -0.48, 0, -0.1), kf(16, 0.45, 0, -0.1), kf(32, -0.48, 0, -0.1)],
      },
      {
        boneId: 'b_r_lower_arm',
        keyframes: [kf(0, -0.55, 0, 0), kf(16, -0.25, 0, 0), kf(32, -0.55, 0, 0)],
      },
    ],
  };

  const wave: AnimationClipData = {
    id: 'clip_wave',
    name: 'Wave',
    durationFrames: 48,
    fps: 24,
    loop: true,
    interpolation: 'smooth',
    tracks: [
      { boneId: 'b_hips', keyframes: [kf(0, 0, -0.1, -0.04), kf(24, 0, -0.12, 0.03), kf(48, 0, -0.1, -0.04)] },
      { boneId: 'b_chest', keyframes: [kf(0, 0, 0.12, -0.05), kf(24, -0.04, 0.18, -0.08), kf(48, 0, 0.12, -0.05)] },
      { boneId: 'b_head', keyframes: [kf(0, -0.04, 0.08, 0.08), kf(24, -0.08, 0.14, -0.06), kf(48, -0.04, 0.08, 0.08)] },
      {
        boneId: 'b_r_upper_arm',
        keyframes: [kf(0, -0.2, 0, -2.1), kf(12, -0.22, 0, -2.25), kf(24, -0.18, 0, -2.0), kf(36, -0.22, 0, -2.25), kf(48, -0.2, 0, -2.1)],
      },
      {
        boneId: 'b_r_lower_arm',
        keyframes: [kf(0, -0.1, 0, -0.55), kf(12, -0.1, 0, 0.45), kf(24, -0.1, 0, -0.62), kf(36, -0.1, 0, 0.45), kf(48, -0.1, 0, -0.55)],
      },
      { boneId: 'b_l_upper_arm', keyframes: [kf(0, 0.05, 0, 0.16), kf(24, 0.08, 0, 0.24), kf(48, 0.05, 0, 0.16)] },
    ],
  };

  const jump: AnimationClipData = {
    id: 'clip_jump',
    name: 'Jump',
    durationFrames: 36,
    fps: 24,
    loop: true,
    interpolation: 'smooth',
    tracks: [
      {
        boneId: 'b_hips',
        keyframes: [
          kf(0, 0, 0, 0, 0, 0, 0),
          kf(8, 0.22, 0, 0, 0, -0.2, 0),
          kf(18, -0.1, 0, 0, 0, 0.48, 0),
          kf(28, 0.24, 0, 0, 0, -0.18, 0),
          kf(36, 0, 0, 0, 0, 0, 0),
        ],
      },
      {
        boneId: 'b_spine',
        keyframes: [kf(0, 0, 0, 0), kf(8, 0.28, 0, 0), kf(18, -0.14, 0, 0), kf(28, 0.26, 0, 0), kf(36, 0, 0, 0)],
      },
      {
        boneId: 'b_l_upper_leg',
        keyframes: [kf(0, 0, 0, 0), kf(8, -0.65, 0, 0), kf(18, -0.45, 0, 0), kf(28, -0.58, 0, 0), kf(36, 0, 0, 0)],
      },
      {
        boneId: 'b_l_lower_leg',
        keyframes: [kf(0, 0, 0, 0), kf(8, 0.92, 0, 0), kf(18, 0.85, 0, 0), kf(28, 0.82, 0, 0), kf(36, 0, 0, 0)],
      },
      {
        boneId: 'b_r_upper_leg',
        keyframes: [kf(0, 0, 0, 0), kf(8, -0.65, 0, 0), kf(18, -0.45, 0, 0), kf(28, -0.58, 0, 0), kf(36, 0, 0, 0)],
      },
      {
        boneId: 'b_r_lower_leg',
        keyframes: [kf(0, 0, 0, 0), kf(8, 0.92, 0, 0), kf(18, 0.85, 0, 0), kf(28, 0.82, 0, 0), kf(36, 0, 0, 0)],
      },
      {
        boneId: 'b_l_upper_arm',
        keyframes: [kf(0, 0, 0, 0.12), kf(8, 0.65, 0, 0.25), kf(18, -2.1, 0, 0.45), kf(28, 0.3, 0, 0.25), kf(36, 0, 0, 0.12)],
      },
      {
        boneId: 'b_r_upper_arm',
        keyframes: [kf(0, 0, 0, -0.12), kf(8, 0.65, 0, -0.25), kf(18, -2.1, 0, -0.45), kf(28, 0.3, 0, -0.25), kf(36, 0, 0, -0.12)],
      },
    ],
  };

  return [idle, walk, wave, jump];
}

export function buildQuadrupedPresetClips(): AnimationClipData[] {
  const trot: AnimationClipData = {
    id: 'clip_trot',
    name: 'Trot',
    durationFrames: 24,
    fps: 24,
    loop: true,
    interpolation: 'smooth',
    tracks: [
      { boneId: 'b_hips', keyframes: [kf(0, 0, 0, 0, 0, 0.03, 0), kf(6, 0, 0, 0, 0, -0.03, 0), kf(12, 0, 0, 0, 0, 0.03, 0), kf(18, 0, 0, 0, 0, -0.03, 0), kf(24, 0, 0, 0, 0, 0.03, 0)] },
      { boneId: 'b_tail', keyframes: [kf(0, 0.1, 0.28, 0), kf(12, -0.1, -0.28, 0), kf(24, 0.1, 0.28, 0)] },
      { boneId: 'b_head', keyframes: [kf(0, -0.08, 0, 0), kf(12, 0.08, 0, 0), kf(24, -0.08, 0, 0)] },
      { boneId: 'b_fl_upper', keyframes: [kf(0, -0.48, 0, 0), kf(12, 0.45, 0, 0), kf(24, -0.48, 0, 0)] },
      { boneId: 'b_br_upper', keyframes: [kf(0, -0.48, 0, 0), kf(12, 0.45, 0, 0), kf(24, -0.48, 0, 0)] },
      { boneId: 'b_fr_upper', keyframes: [kf(0, 0.45, 0, 0), kf(12, -0.48, 0, 0), kf(24, 0.45, 0, 0)] },
      { boneId: 'b_bl_upper', keyframes: [kf(0, 0.45, 0, 0), kf(12, -0.48, 0, 0), kf(24, 0.45, 0, 0)] },
    ],
  };
  return [trot];
}

export function createBlankClip(name: string, durationFrames = 48, fps = 24): AnimationClipData {
  return {
    id: generateStudioId('clip'),
    name,
    durationFrames,
    fps,
    loop: true,
    interpolation: 'smooth',
    tracks: [],
  };
}
