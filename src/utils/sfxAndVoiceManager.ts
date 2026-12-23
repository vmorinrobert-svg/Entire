import type {
  AnalyzedSentence,
  DirectorCue,
  SceneSfxType,
  VoiceCharacterRole,
} from '../types/voice';
import { computeAudioEnvelope } from './voiceEnvelope';

export type AnyMixSfxType =
  | SceneSfxType
  | 'boing'
  | 'rimshot'
  | 'horn';

let cachedNoiseBuffer: AudioBuffer | null = null;

function getWhiteNoiseBuffer(audioCtx: BaseAudioContext): AudioBuffer {
  if (
    cachedNoiseBuffer &&
    cachedNoiseBuffer.sampleRate === audioCtx.sampleRate
  ) {
    return cachedNoiseBuffer;
  }
  const len = Math.floor(audioCtx.sampleRate * 2);
  const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Schedules natural cinema SFX (rain, door, footsteps, truck, crowd, whoosh, etc.)
 * into either a live AudioContext or an OfflineAudioContext for fast MP4 rendering.
 */
export function playNaturalSceneSfx(
  audioCtx: BaseAudioContext,
  sfx: AnyMixSfxType | undefined,
  startSec: number,
  durationSec: number,
  destNode: AudioNode
): void {
  if (!sfx || sfx === 'none') return;
  const dur = Math.max(0.4, durationSec);

  if (sfx === 'rain') {
    const src = audioCtx.createBufferSource();
    src.buffer = getWhiteNoiseBuffer(audioCtx);
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, startSec);
    filter.Q.setValueAtTime(0.7, startSec);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, startSec);
    g.gain.exponentialRampToValueAtTime(0.075, startSec + 0.25);
    g.gain.setValueAtTime(0.075, startSec + Math.max(0.3, dur - 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, startSec + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(destNode);
    src.start(startSec);
    src.stop(startSec + dur + 0.05);
    return;
  }

  if (sfx === 'crowd') {
    const src = audioCtx.createBufferSource();
    src.buffer = getWhiteNoiseBuffer(audioCtx);
    src.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, startSec);

    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, startSec);
    g.gain.exponentialRampToValueAtTime(0.055, startSec + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, startSec + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(destNode);
    src.start(startSec);
    src.stop(startSec + dur + 0.05);
    return;
  }

  if (sfx === 'door') {
    const thumpAt = startSec + 0.14;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, thumpAt);
    osc.frequency.exponentialRampToValueAtTime(48, thumpAt + 0.16);
    g.gain.setValueAtTime(0.001, thumpAt);
    g.gain.exponentialRampToValueAtTime(0.24, thumpAt + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, thumpAt + 0.22);
    osc.connect(g);
    g.connect(destNode);
    osc.start(thumpAt);
    osc.stop(thumpAt + 0.25);

    // Door creak / latch click
    const creak = audioCtx.createOscillator();
    const cg = audioCtx.createGain();
    creak.type = 'sawtooth';
    creak.frequency.setValueAtTime(420, thumpAt + 0.16);
    creak.frequency.linearRampToValueAtTime(590, thumpAt + 0.42);
    cg.gain.setValueAtTime(0.0001, thumpAt + 0.16);
    cg.gain.exponentialRampToValueAtTime(0.04, thumpAt + 0.22);
    cg.gain.exponentialRampToValueAtTime(0.0001, thumpAt + 0.46);
    creak.connect(cg);
    cg.connect(destNode);
    creak.start(thumpAt + 0.16);
    creak.stop(thumpAt + 0.48);
    return;
  }

  if (sfx === 'footsteps') {
    const steps = Math.min(8, Math.max(2, Math.floor(dur / 0.55)));
    for (let i = 0; i < steps; i++) {
      const t = startSec + 0.18 + i * 0.52;
      if (t >= startSec + dur - 0.1) break;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.09);
      g.gain.setValueAtTime(0.001, t);
      g.gain.exponentialRampToValueAtTime(0.14, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(destNode);
      osc.start(t);
      osc.stop(t + 0.13);
    }
    return;
  }

  if (sfx === 'truck') {
    const engine = audioCtx.createOscillator();
    const eg = audioCtx.createGain();
    engine.type = 'sawtooth';
    engine.frequency.setValueAtTime(64, startSec);
    engine.frequency.linearRampToValueAtTime(78, startSec + dur * 0.7);
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(210, startSec);
    eg.gain.setValueAtTime(0.0001, startSec);
    eg.gain.exponentialRampToValueAtTime(0.06, startSec + 0.25);
    eg.gain.exponentialRampToValueAtTime(0.0001, startSec + dur);
    engine.connect(lp);
    lp.connect(eg);
    eg.connect(destNode);
    engine.start(startSec);
    engine.stop(startSec + dur + 0.05);

    // Gentle truck/rickshaw horn
    const horn = audioCtx.createOscillator();
    const hg = audioCtx.createGain();
    horn.type = 'triangle';
    horn.frequency.setValueAtTime(310, startSec + 0.35);
    hg.gain.setValueAtTime(0.0001, startSec + 0.35);
    hg.gain.exponentialRampToValueAtTime(0.075, startSec + 0.4);
    hg.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.75);
    horn.connect(hg);
    hg.connect(destNode);
    horn.start(startSec + 0.35);
    horn.stop(startSec + 0.78);
    return;
  }

  if (sfx === 'whoosh') {
    const src = audioCtx.createBufferSource();
    src.buffer = getWhiteNoiseBuffer(audioCtx);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(220, startSec);
    filter.frequency.exponentialRampToValueAtTime(1600, startSec + 0.32);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, startSec);
    g.gain.exponentialRampToValueAtTime(0.11, startSec + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.42);
    src.connect(filter);
    filter.connect(g);
    g.connect(destNode);
    src.start(startSec);
    src.stop(startSec + 0.45);
    return;
  }

  if (sfx === 'boing') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, startSec + 0.05);
    osc.frequency.exponentialRampToValueAtTime(520, startSec + 0.25);
    osc.frequency.exponentialRampToValueAtTime(220, startSec + 0.42);
    g.gain.setValueAtTime(0.14, startSec + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.45);
    osc.connect(g);
    g.connect(destNode);
    osc.start(startSec + 0.05);
    osc.stop(startSec + 0.48);
  } else if (sfx === 'rimshot') {
    const src = audioCtx.createBufferSource();
    src.buffer = getWhiteNoiseBuffer(audioCtx);
    const hp = audioCtx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(1800, startSec);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.16, startSec + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.26);
    src.connect(hp);
    hp.connect(g);
    g.connect(destNode);
    src.start(startSec + 0.08);
    src.stop(startSec + 0.3);
  } else if (sfx === 'horn') {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(270, startSec + 0.08);
    g.gain.setValueAtTime(0.08, startSec + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, startSec + 0.42);
    osc.connect(g);
    g.connect(destNode);
    osc.start(startSec + 0.08);
    osc.stop(startSec + 0.45);
  }
}

/**
 * Picks the exact speaking character voice role (child, female, male, elder)
 * for each sentence based on its DirectorCue stageCast & script text.
 */
export function inferSegmentVoiceRole(
  sentence: AnalyzedSentence,
  defaultRole: VoiceCharacterRole
): VoiceCharacterRole {
  const cue: DirectorCue | undefined = sentence.directorCue;
  const speaker = cue?.stageCast?.find((c) => c.isSpeaking) || cue?.stageCast?.[0];

  if (speaker?.voiceRole) return speaker.voiceRole;
  if (speaker?.archetype === 'child' || speaker?.ageStage === 'child') return 'child';
  if (speaker?.archetype === 'elder' || speaker?.ageStage === 'elder') return 'elder';
  if (speaker?.archetype === 'mother' || speaker?.archetype === 'girl') return 'female';

  const lower = sentence.text.toLowerCase();
  if (/শিশু|বাচ্চা|খোকা|ছোট্ট.*বলল/.test(lower)) return 'child';
  if (/দাদা|নানা|বৃদ্ধ|মুরুব্বি|বাবা কাঁদতে/.test(lower)) return 'elder';
  if (/মা বলল|মায়ের|বোন বলল|স্ত্রী বলল|মেয়েটি|সুমাইয়া|তানিয়া/.test(lower)) {
    return 'female';
  }
  return defaultRole;
}

export interface CustomUserVoiceTrack {
  buffer: AudioBuffer;
  durationSec: number;
  envelope: Float32Array;
}

/**
 * Decodes user's recorded/uploaded own voice audio so the video uses their
 * real voice and animates character mouth lip-sync 1:1 with the vocal waveform!
 */
export async function decodeCustomUserVoiceForVideo(
  audioCtx: BaseAudioContext,
  voiceBlob: Blob
): Promise<CustomUserVoiceTrack> {
  const arrayBuffer = await voiceBlob.arrayBuffer();
  const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
  const envelope = computeAudioEnvelope(decoded, 30);
  return {
    buffer: decoded,
    durationSec: decoded.duration,
    envelope,
  };
}
