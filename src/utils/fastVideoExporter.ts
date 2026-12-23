import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { DirectorCue, StudioMusicMood } from '../types/voice';
import type { AnyMixSfxType } from './sfxAndVoiceManager';

export interface MusicMixClip {
  buffer: AudioBuffer;
  rate: number;
  detuneCents: number;
  volume: number;
  isFallback: boolean;
  startSec: number;
  endSec: number;
  sfx?: AnyMixSfxType;
}

/**
 * Generates atmospheric background music across selectable moods (ambient, cry, horror, funny)
 * usable for both live preview (AudioContext) and ultra-fast offline rendering (OfflineAudioContext).
 */
export function startStudioMusicTrack(
  audioCtx: BaseAudioContext,
  mood: StudioMusicMood,
  destinationNode?: AudioNode,
  volume = 0.085,
  totalDurationSec?: number
): () => void {
  if (mood === 'none') {
    return () => {};
  }

  const masterGain = audioCtx.createGain();
  masterGain.gain.value = mood === 'horror' ? volume * 1.15 : volume;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mood === 'horror' ? 880 : mood === 'funny' ? 2400 : 1450;

  masterGain.connect(filter);
  if (destinationNode) {
    filter.connect(destinationNode);
  } else {
    filter.connect(audioCtx.destination);
  }

  const chordSets: Record<Exclude<StudioMusicMood, 'none'>, number[][]> = {
    ambient: [
      [146.83, 220.0, 261.63, 349.23],
      [116.54, 174.61, 233.08, 293.66],
      [174.61, 220.0, 261.63, 349.23],
      [130.81, 196.0, 261.63, 329.63],
    ],
    cry: [
      [130.81, 196.0, 233.08, 311.13], // Cm emotional sorrow
      [103.83, 155.56, 196.0, 261.63], // Ab poignant
      [116.54, 174.61, 207.65, 293.66], // Bb
      [98.0, 146.83, 196.0, 246.94], // G suspension
    ],
    horror: [
      [73.42, 77.78, 110.0, 155.56], // eerie minor-2nd & tritone drone
      [69.3, 73.42, 103.83, 146.83],
      [65.41, 98.0, 103.83, 138.59],
      [73.42, 110.0, 116.54, 155.56],
    ],
    funny: [
      [261.63, 329.63, 392.0, 523.25], // bright bouncy C-major pizzicato
      [293.66, 369.99, 440.0, 587.33],
      [349.23, 440.0, 523.25, 698.46],
      [392.0, 493.88, 587.33, 783.99],
    ],
  };

  const activeChords = chordSets[mood];
  const beatStepSec = mood === 'funny' ? 1.4 : mood === 'horror' ? 3.2 : 2.6;

  const scheduleBar = (barStart: number, stepIdx: number) => {
    const notes = activeChords[stepIdx % activeChords.length];
    notes.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type =
        mood === 'horror'
          ? idx === 0
            ? 'sawtooth'
            : 'triangle'
          : mood === 'funny'
            ? 'triangle'
            : idx === 0
              ? 'sine'
              : 'triangle';
      osc.frequency.setValueAtTime(freq, barStart);

      if (mood === 'funny') {
        const hitTime = barStart + idx * 0.24;
        noteGain.gain.setValueAtTime(0.0001, hitTime);
        noteGain.gain.exponentialRampToValueAtTime(0.24, hitTime + 0.03);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, hitTime + 0.36);
        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(hitTime);
        osc.stop(hitTime + 0.4);
      } else {
        const sustain = beatStepSec + 0.2;
        noteGain.gain.setValueAtTime(0.0001, barStart);
        noteGain.gain.exponentialRampToValueAtTime(idx === 0 ? 0.22 : 0.08, barStart + 0.5);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, barStart + sustain);
        osc.connect(noteGain);
        noteGain.connect(masterGain);
        osc.start(barStart);
        osc.stop(barStart + sustain + 0.05);
      }
    });

    if (mood === 'cry' || mood === 'ambient') {
      [1, 2, 3].forEach((nIdx, slot) => {
        const arpTime = barStart + slot * 0.65;
        const arpOsc = audioCtx.createOscillator();
        const arpGain = audioCtx.createGain();
        arpOsc.type = 'sine';
        arpOsc.frequency.setValueAtTime(notes[nIdx] * (mood === 'cry' ? 2 : 1.5), arpTime);
        arpGain.gain.setValueAtTime(0.0001, arpTime);
        arpGain.gain.exponentialRampToValueAtTime(mood === 'cry' ? 0.095 : 0.07, arpTime + 0.05);
        arpGain.gain.exponentialRampToValueAtTime(0.0001, arpTime + 1.25);
        arpOsc.connect(arpGain);
        arpGain.connect(masterGain);
        arpOsc.start(arpTime);
        arpOsc.stop(arpTime + 1.3);
      });
    }
  };

  // OfflineContext mode: schedule full duration immediately up front
  if (typeof totalDurationSec === 'number' && totalDurationSec > 0) {
    let cursor = 0;
    let step = 0;
    while (cursor < totalDurationSec) {
      scheduleBar(cursor, step++);
      cursor += beatStepSec;
    }
    return () => {
      try {
        masterGain.disconnect();
        filter.disconnect();
      } catch {
        // ignore
      }
    };
  }

  // Live Context mode
  let liveStep = 0;
  let stopped = false;
  const tick = () => {
    if (stopped) return;
    scheduleBar(audioCtx.currentTime, liveStep++);
  };
  tick();
  const intervalId = window.setInterval(tick, Math.round(beatStepSec * 1000));

  return () => {
    stopped = true;
    window.clearInterval(intervalId);
    try {
      masterGain.disconnect();
      filter.disconnect();
    } catch {
      // ignore
    }
  };
}

/**
 * Computes responsive camera scale/offset from AI Director cues and applies
 * cinematic visual weather/mood effects (tears, rain, horror flicker, sparkles) + optional free watermark.
 */
export function applyAiDirectorPreTransform(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cue: DirectorCue | undefined,
  localProgress: number,
  elapsedSec: number
): boolean {
  if (!cue || !cue.camera || cue.camera === 'none') return false;
  ctx.save();
  const cx = width * 0.5;
  const cy = height * 0.5;
  let scale = 1;
  let tx = 0;
  let ty = 0;

  if (cue.camera === 'zoom_in') {
    scale = 1 + Math.min(0.16, localProgress * 0.16);
  } else if (cue.camera === 'zoom_out') {
    scale = 1.14 - Math.min(0.14, localProgress * 0.14);
  } else if (cue.camera === 'pan_left') {
    scale = 1.07;
    tx = (0.5 - localProgress) * width * 0.045;
  } else if (cue.camera === 'pulse') {
    scale = 1.03 + Math.sin(elapsedSec * 4.5) * 0.025;
  } else if (cue.camera === 'shake') {
    scale = 1.04;
    tx = Math.sin(elapsedSec * 36) * 5;
    ty = Math.cos(elapsedSec * 29) * 4;
  }

  ctx.translate(cx + tx, cy + ty);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  return true;
}

export function drawAiDirectorAndWatermarkOverlay(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  elapsedSec: number;
  cue?: DirectorCue;
  isPro?: boolean;
}): void {
  const { ctx, width, height, elapsedSec, cue, isPro = false } = params;
  const effect = cue?.effect || 'none';

  if (effect === 'rain' || effect === 'tears') {
    ctx.save();
    const dropCount = effect === 'tears' ? 22 : 34;
    ctx.strokeStyle =
      effect === 'tears' ? 'rgba(186, 230, 253, 0.72)' : 'rgba(203, 213, 225, 0.45)';
    ctx.lineWidth = effect === 'tears' ? 2.6 : 1.6;
    ctx.lineCap = 'round';
    for (let i = 0; i < dropCount; i++) {
      const xSeed = ((i * 197 + 41) % 100) / 100;
      const ySpeed = effect === 'tears' ? 140 : 420;
      const x = xSeed * width;
      const y = ((elapsedSec * ySpeed + i * 97) % (height + 80)) - 40;
      ctx.beginPath();
      if (effect === 'tears') {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 14);
      } else {
        ctx.moveTo(x, y);
        ctx.lineTo(x - 10, y + 26);
      }
      ctx.stroke();
    }
    if (effect === 'tears') {
      ctx.fillStyle = 'rgba(12, 74, 110, 0.16)';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  } else if (effect === 'horror_flicker') {
    ctx.save();
    const pulse = 0.22 + Math.abs(Math.sin(elapsedSec * 7.5)) * 0.26;
    const radial = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      width * 0.15,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.7
    );
    radial.addColorStop(0, 'rgba(0,0,0,0)');
    radial.addColorStop(1, `rgba(4, 2, 10, ${Math.min(0.88, pulse + 0.45).toFixed(3)})`);
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effect === 'spotlight') {
    ctx.save();
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      width * 0.12,
      width * 0.5,
      height * 0.45,
      width * 0.68
    );
    grad.addColorStop(0, 'rgba(255, 251, 235, 0.12)');
    grad.addColorStop(1, 'rgba(2, 6, 23, 0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effect === 'sparkles') {
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const x = (((i * 173 + elapsedSec * 18) % width) + width) % width;
      const y = (((i * 227 - elapsedSec * 42) % (height * 0.75)) + height * 0.75) % (height * 0.75);
      const radius = 2.5 + Math.abs(Math.sin(elapsedSec * 3 + i)) * 3.5;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(253, 224, 71, 0.78)' : 'rgba(52, 211, 153, 0.75)';
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle watermark on bottom-right for Free exports; hidden on Pro 4K exports
  if (!isPro) {
    ctx.save();
    const text = 'Entire Creator';
    ctx.font = '700 17px "Hind Siliguri", sans-serif';
    const textW = ctx.measureText(text).width;
    const badgeW = textW + 24;
    const badgeH = 28;
    const bx = width - badgeW - 18;
    const by = height - badgeH - 22;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.fillText(text, bx + 12, by + 19);
    ctx.restore();
  }
}

export async function isFastWebCodecsSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    typeof VideoEncoder === 'undefined' ||
    typeof AudioEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof AudioData === 'undefined' ||
    typeof OfflineAudioContext === 'undefined'
  ) {
    return false;
  }
  return true;
}

async function resolveSupportedVideoEncoderConfig(
  targetWidth: number,
  targetHeight: number,
  fps: number,
  isPro4K: boolean
): Promise<{
  codec: string;
  muxerCodec: 'avc' | 'vp9';
  width: number;
  height: number;
  bitrate: number;
} | null> {
  const candidates: Array<{ scaleFactor: number; bitrate: number }> = isPro4K
    ? [
        { scaleFactor: 3, bitrate: 14_000_000 }, // 2160x3840 or 3840x2160 True 4K UHD!
        { scaleFactor: 2, bitrate: 9_000_000 },  // 1440x2560 2K QHD fallback if GPU caps at 2K
        { scaleFactor: 1.5, bitrate: 5_500_000 }, // 1080x1920 Full HD
        { scaleFactor: 1, bitrate: 2_800_000 },
      ]
    : [
        { scaleFactor: 1, bitrate: 2_400_000 }, // crisp 720p fast export
      ];

  const codecs: Array<{ codec: string; muxerCodec: 'avc' | 'vp9' }> = [
    { codec: 'avc1.640033', muxerCodec: 'avc' }, // H.264 High Level 5.1 (supports 4K!)
    { codec: 'avc1.4D402A', muxerCodec: 'avc' }, // H.264 Main Level 4.2 (1080p-2K)
    { codec: 'avc1.42E01F', muxerCodec: 'avc' }, // H.264 Baseline
    { codec: 'vp09.00.41.08', muxerCodec: 'vp9' },
  ];

  for (const cand of candidates) {
    // Ensure even dimensions required by H.264
    const w = Math.round((targetWidth * cand.scaleFactor) / 2) * 2;
    const h = Math.round((targetHeight * cand.scaleFactor) / 2) * 2;
    for (const c of codecs) {
      try {
        const res = await VideoEncoder.isConfigSupported({
          codec: c.codec,
          width: w,
          height: h,
          bitrate: cand.bitrate,
          framerate: fps,
        });
        if (res.supported) {
          return {
            codec: c.codec,
            muxerCodec: c.muxerCodec,
            width: w,
            height: h,
            bitrate: cand.bitrate,
          };
        }
      } catch {
        // try next
      }
    }
  }
  return null;
}

/**
 * Exports full-duration MP4 video using hardware-accelerated WebCodecs + mp4-muxer
 * so even 2-3 minute 4K/HD videos complete well under 1 minute!
 */
export async function exportVideoWithFastWebCodecs(params: {
  logicalWidth: number;
  logicalHeight: number;
  totalDurationSec: number;
  clips: MusicMixClip[];
  musicMood: StudioMusicMood;
  isPro4K: boolean;
  signal?: AbortSignal;
  onProgress: (percent: number, currentSec: number, label: string) => void;
  renderLogicalFrame: (
    ctx: CanvasRenderingContext2D,
    elapsedSec: number
  ) => void;
  playClipSfx?: (
    ctx: BaseAudioContext,
    clip: MusicMixClip,
    dest: AudioNode
  ) => void;
}): Promise<{
  blob: Blob;
  mimeType: string;
  extension: string;
  durationSec: number;
} | null> {
  const canUse = await isFastWebCodecsSupported();
  if (!canUse) return null;

  const fps = 24;
  const encoderCfg = await resolveSupportedVideoEncoderConfig(
    params.logicalWidth,
    params.logicalHeight,
    fps,
    params.isPro4K
  );
  if (!encoderCfg) return null;

  // Verify AAC audio support
  let audioCodec: 'aac' | 'opus' = 'aac';
  try {
    const aacSupport = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 1,
      bitrate: 128_000,
    });
    if (!aacSupport.supported) {
      const opusSupport = await AudioEncoder.isConfigSupported({
        codec: 'opus',
        sampleRate: 48000,
        numberOfChannels: 1,
        bitrate: 128_000,
      });
      if (!opusSupport.supported) return null;
      audioCodec = 'opus';
    }
  } catch {
    return null;
  }

  const totalDur = Math.max(2, params.totalDurationSec);
  const sampleRate = 48000;
  const totalAudioSamples = Math.ceil(totalDur * sampleRate);

  params.onProgress(
    22,
    0,
    params.isPro4K
      ? `🚀 4K প্রো হাই-স্পিড রেন্ডার (${encoderCfg.width}×${encoderCfg.height}) শুরু হচ্ছে...`
      : '⚡ হাই-স্পিড <১ মিনিট MP4 রেন্ডার শুরু হচ্ছে...'
  );

  // 1. Offline Audio Render (Voice + Background Music + SFX) in <0.5s!
  const offlineCtx = new OfflineAudioContext(1, totalAudioSamples, sampleRate);
  startStudioMusicTrack(offlineCtx, params.musicMood, offlineCtx.destination, 0.08, totalDur);

  for (const clip of params.clips) {
    const src = offlineCtx.createBufferSource();
    src.buffer = clip.buffer;
    src.playbackRate.value = clip.rate;
    if (clip.detuneCents !== 0) src.detune.value = clip.detuneCents;

    const gain = offlineCtx.createGain();
    gain.gain.value = Math.max(0.15, Math.min(1.15, clip.volume));
    src.connect(gain);
    gain.connect(offlineCtx.destination);
    src.start(clip.startSec);

    if (params.playClipSfx && clip.sfx && clip.sfx !== 'none') {
      params.playClipSfx(offlineCtx, clip, offlineCtx.destination);
    }
  }

  const mixedBuffer = await offlineCtx.startRendering();
  const monoPcm = mixedBuffer.getChannelData(0);

  if (params.signal?.aborted) {
    throw new Error('ভিডিও তৈরি বাতিল করা হয়েছে।');
  }

  // 2. Setup MP4 Muxer + Hardware Encoders
  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: encoderCfg.muxerCodec,
      width: encoderCfg.width,
      height: encoderCfg.height,
    },
    audio: {
      codec: audioCodec,
      sampleRate,
      numberOfChannels: 1,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: encoderCfg.codec,
    width: encoderCfg.width,
    height: encoderCfg.height,
    bitrate: encoderCfg.bitrate,
    framerate: fps,
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  audioEncoder.configure({
    codec: audioCodec === 'aac' ? 'mp4a.40.2' : 'opus',
    sampleRate,
    numberOfChannels: 1,
    bitrate: 128_000,
  });

  // Encode all audio chunks cleanly in seconds
  const audioChunkSamples = 4096;
  for (let offset = 0; offset < totalAudioSamples; offset += audioChunkSamples) {
    if (encodeError) throw encodeError;
    const len = Math.min(audioChunkSamples, totalAudioSamples - offset);
    const slice = monoPcm.subarray(offset, offset + len);
    const audioData = new AudioData({
      format: 'f32',
      sampleRate,
      numberOfFrames: len,
      numberOfChannels: 1,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: slice,
    });
    audioEncoder.encode(audioData);
    audioData.close();
  }

  // 3. Offline Frame Rendering at full speed (with physical scale for 4K clarity)
  const canvas = document.createElement('canvas');
  canvas.width = encoderCfg.width;
  canvas.height = encoderCfg.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    videoEncoder.close();
    audioEncoder.close();
    return null;
  }

  const scaleX = encoderCfg.width / params.logicalWidth;
  const scaleY = encoderCfg.height / params.logicalHeight;
  const totalFrames = Math.ceil(totalDur * fps);

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    if (params.signal?.aborted) {
      videoEncoder.close();
      audioEncoder.close();
      throw new Error('ভিডিও তৈরি বাতিল করা হয়েছে।');
    }
    if (encodeError) {
      videoEncoder.close();
      audioEncoder.close();
      throw encodeError;
    }

    const elapsedSec = frameIdx / fps;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    params.renderLogicalFrame(ctx, elapsedSec);

    const frame = new VideoFrame(canvas, {
      timestamp: Math.round((frameIdx / fps) * 1_000_000),
      duration: Math.round((1 / fps) * 1_000_000),
    });
    videoEncoder.encode(frame, { keyFrame: frameIdx % (fps * 2) === 0 });
    frame.close();

    // Prevent encoder queue backlog & keep browser UI silky responsive
    if (videoEncoder.encodeQueueSize > 12) {
      await new Promise((r) => setTimeout(r, 8));
    } else if (frameIdx % 6 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (frameIdx % 12 === 0 || frameIdx === totalFrames - 1) {
      const pct = 24 + Math.round(((frameIdx + 1) / totalFrames) * 74);
      params.onProgress(
        Math.min(98, pct),
        Math.min(Math.ceil(totalDur), Math.round(elapsedSec)),
        params.isPro4K
          ? `💎 4K প্রো রেন্ডারিং ${Math.min(99, pct)}% (১ মিনিটের কম সময়ে প্রস্তুত হবে)...`
          : `⚡ দ্রুত MP4 রেন্ডারিং ${Math.min(99, pct)}%...`
      );
    }
  }

  await videoEncoder.flush();
  await audioEncoder.flush();
  videoEncoder.close();
  audioEncoder.close();

  if (encodeError) throw encodeError;

  muxer.finalize();
  params.onProgress(100, Math.ceil(totalDur), 'ফাইনাল ফাইল সেভ হচ্ছে...');

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  return {
    blob,
    mimeType: 'video/mp4',
    extension: 'mp4',
    durationSec: Math.round(totalDur),
  };
}
