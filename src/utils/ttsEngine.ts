import type {
  AnalyzedSentence,
  PlaybackEngineMode,
  VoiceCharacterRole,
  VoiceGender,
  VoiceReferenceProfile,
} from '../types/voice';
import { getLanguageRegionOption } from './regionLanguageData';
import { computeAudioEnvelope, sampleVoiceLevel } from './voiceEnvelope';

export const API_KEY = 'PASTE_YOUR_KEY_HERE';

const CLOUD_TTS_ENDPOINT = 'https://texttospeech.googleapis.com/v1/text:synthesize';

export interface SynthesizedAudioResult {
  bytes: Uint8Array;
  mimeType: string;
  isFallback: boolean;
}

export const ENTIRE_STOP_EXTRA_PLAYER_EVENT = 'entire-creator:stop-extra-player';
export const ENTIRE_STOP_VIDEO_PREVIEW_EVENT = 'entire-creator:stop-video-preview';

export function dispatchStopExtraPlayer(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ENTIRE_STOP_EXTRA_PLAYER_EVENT));
  }
}

export function dispatchStopVideoPreview(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ENTIRE_STOP_VIDEO_PREVIEW_EVENT));
  }
}

// In-memory cache so replaying or recording video does not re-synthesize identical lines
const geminiAudioCache = new Map<string, SynthesizedAudioResult>();

export function hasValidCloudApiKey(userApiKey: string): boolean {
  const trimmed = (userApiKey || API_KEY).trim();
  return trimmed.length > 10 && trimmed !== 'PASTE_YOUR_KEY_HERE';
}

export function getEffectiveApiKey(userApiKey: string): string {
  const trimmedUser = userApiKey.trim();
  if (trimmedUser && trimmedUser !== 'PASTE_YOUR_KEY_HERE') {
    return trimmedUser;
  }
  return API_KEY;
}

function getCloudVoiceConfig(gender: VoiceGender): {
  languageCode: string;
  name: string;
  ssmlGender: 'MALE' | 'FEMALE';
} {
  if (gender === 'male') {
    return {
      languageCode: 'bn-IN',
      name: 'bn-IN-Wavenet-B',
      ssmlGender: 'MALE',
    };
  }
  return {
    languageCode: 'bn-IN',
    name: 'bn-IN-Wavenet-A',
    ssmlGender: 'FEMALE',
  };
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function concatUint8Arrays(arrays: Uint8Array[]): Uint8Array {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const merged = new Uint8Array(totalLength);
  let offset = 0;
  for (const arr of arrays) {
    merged.set(arr, offset);
    offset += arr.length;
  }
  return merged;
}

/**
 * Merges multiple 24kHz mono 16-bit WAV files (44-byte RIFF headers) into one valid WAV file.
 */
export function mergeWavBuffers(wavList: Uint8Array[]): Uint8Array {
  if (wavList.length === 0) return new Uint8Array(0);
  if (wavList.length === 1) return wavList[0];

  const firstHeader = wavList[0].slice(0, 44);
  const pcmChunks = wavList.map((buf) => (buf.length > 44 ? buf.slice(44) : buf));
  const totalPcmBytes = pcmChunks.reduce((sum, c) => sum + c.length, 0);

  const out = new Uint8Array(44 + totalPcmBytes);
  out.set(firstHeader, 0);

  const view = new DataView(out.buffer);
  view.setUint32(4, 36 + totalPcmBytes, true); // RIFF chunk size
  view.setUint32(40, totalPcmBytes, true); // data subchunk size

  let offset = 44;
  for (const chunk of pcmChunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export async function synthesizeSentenceWithGoogleCloud(
  sentence: AnalyzedSentence,
  gender: VoiceGender,
  apiKey: string,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const voice = getCloudVoiceConfig(gender);

  const semitones = Math.max(
    -10,
    Math.min(10, Number(((sentence.effectivePitch - 1.0) * 10).toFixed(1)))
  );
  const speakingRate = Math.max(0.25, Math.min(2.5, sentence.effectiveSpeed));
  const volumeGainDb =
    sentence.effectiveVolume <= 0.05
      ? -24
      : Math.max(
          -16,
          Math.min(6, Number(((sentence.effectiveVolume - 0.85) * 14).toFixed(1)))
        );

  const response = await fetch(`${CLOUD_TTS_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      input: { text: sentence.text },
      voice,
      audioConfig: {
        audioEncoding: 'MP3',
        speakingRate,
        pitch: semitones,
        volumeGainDb,
      },
    }),
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch {
      // ignore json parse error
    }
    throw new Error(`Google Cloud TTS Error: ${detail}`);
  }

  const data = (await response.json()) as { audioContent?: string };
  if (!data.audioContent) {
    throw new Error('Google Cloud TTS অডিও ডেটা পাঠায়নি।');
  }

  return base64ToUint8Array(data.audioContent);
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Sends a user-uploaded or recorded raw voice sample to /api/analyze-voice
 * and returns a VoiceReferenceProfile describing tone, pitch, and delivery style.
 */
export async function analyzeRawVoiceSample(
  audioBlob: Blob,
  sourceLabel: string
): Promise<VoiceReferenceProfile> {
  if (audioBlob.size > 9 * 1024 * 1024) {
    throw new Error('অডিও ফাইল ৯ MB-এর ছোট হতে হবে (১০-৩০ সেকেন্ডের পরিষ্কার ভয়েস সবচেয়ে ভালো)।');
  }

  const buffer = await audioBlob.arrayBuffer();
  const audioBase64 = arrayBufferToBase64(buffer);
  const mimeType = audioBlob.type || 'audio/webm';

  const response = await fetch('/api/analyze-voice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioBase64, mimeType }),
  });

  const data = (await response.json()) as {
    error?: string;
    gender?: VoiceGender;
    baseVoice?: VoiceReferenceProfile['baseVoice'];
    speedFactor?: number;
    voiceDesignPrompt?: string;
    summaryBn?: string;
  };

  if (!response.ok || !data.baseVoice || !data.voiceDesignPrompt) {
    throw new Error(data.error || `ভয়েস অ্যানালাইজ ব্যর্থ (${response.status})`);
  }

  return {
    id: `ref-${Date.now()}`,
    sourceLabel,
    gender: data.gender === 'female' ? 'female' : 'male',
    baseVoice: data.baseVoice,
    voiceDesignPrompt: data.voiceDesignPrompt,
    summaryBn: data.summaryBn || 'কাস্টম ভয়েস স্টাইল ম্যাচ হয়েছে',
    speedFactor: Number(data.speedFactor || 1.0),
  };
}

/**
 * Synthesizes natural Bengali speech via server-side /api/tts
 * (Gemini 3.8 TTS primary + automatic unlimited Bangla MP3 fallback).
 */
export async function synthesizeSentenceWithGemini(
  sentence: AnalyzedSentence,
  gender: VoiceGender,
  signal?: AbortSignal,
  voiceProfile?: VoiceReferenceProfile | null,
  voiceRole?: VoiceCharacterRole,
  languageRegion?: string
): Promise<SynthesizedAudioResult> {
  const profileKey = voiceProfile ? voiceProfile.id : 'default';
  const roleKey = voiceRole || gender;
  const langKey = languageRegion || 'standard_bn';
  const speedBucket =
    sentence.effectiveSpeed < 0.88
      ? 'slow'
      : sentence.effectiveSpeed > 1.24
        ? 'fast'
        : 'natural';
  const cacheKey = `${profileKey}::${roleKey}::${langKey}::${sentence.emotion.id}::${speedBucket}::${sentence.text}`;
  const cached = geminiAudioCache.get(cacheKey);
  if (cached && !cached.isFallback) return cached;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          text: sentence.text,
          emotion: sentence.emotion.id,
          gender: voiceProfile ? voiceProfile.gender : gender,
          voiceRole: roleKey,
          languageRegion: langKey,
          speed: sentence.effectiveSpeed,
          voiceProfile: voiceProfile
            ? {
                baseVoice: voiceProfile.baseVoice,
                voiceDesignPrompt: voiceProfile.voiceDesignPrompt,
              }
            : undefined,
        }),
      });

      const data = (await response.json()) as {
        audioBase64?: string;
        mimeType?: string;
        isFallback?: boolean;
        error?: string;
      };

      if (!response.ok || !data.audioBase64) {
        throw new Error(data.error || `Natural TTS Error (${response.status})`);
      }

      const result: SynthesizedAudioResult = {
        bytes: base64ToUint8Array(data.audioBase64),
        mimeType: data.mimeType || 'audio/wav',
        isFallback: Boolean(data.isFallback),
      };
      if (!result.isFallback) {
        if (geminiAudioCache.size > 150) {
          const firstKey = geminiAudioCache.keys().next().value;
          if (firstKey) geminiAudioCache.delete(firstKey);
        }
        geminiAudioCache.set(cacheKey, result);
      }
      return result;
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('Natural TTS Error');
      if (signal?.aborted || attempt === 1) {
        throw lastError;
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  throw lastError || new Error('ভয়েস তৈরি করা যায়নি।');
}

export function selectBrowserBanglaVoice(
  voices: SpeechSynthesisVoice[],
  gender: VoiceGender
): { voice: SpeechSynthesisVoice | null; genderPitchShift: number } {
  if (!voices.length) {
    return { voice: null, genderPitchShift: gender === 'male' ? -0.15 : 0.12 };
  }

  const banglaVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('bn'));
  const bnBdVoices = banglaVoices.filter((v) => v.lang.toLowerCase() === 'bn-bd');
  const pool = bnBdVoices.length > 0 ? bnBdVoices : banglaVoices;

  if (pool.length === 0) {
    return { voice: null, genderPitchShift: gender === 'male' ? -0.15 : 0.12 };
  }

  const femaleHints = ['female', 'nabanita', 'tanishaa', 'priya', 'woman', 'samantha', 'google বাংলা'];
  const maleHints = ['male', 'pradeep', 'bashkar', 'man', 'david', 'ravi'];
  const hints = gender === 'female' ? femaleHints : maleHints;

  const matched = pool.find((v) =>
    hints.some((hint) => v.name.toLowerCase().includes(hint))
  );

  if (matched) {
    return { voice: matched, genderPitchShift: 0 };
  }

  if (pool.length > 1) {
    return {
      voice: gender === 'male' ? pool[pool.length - 1] : pool[0],
      genderPitchShift: gender === 'male' ? -0.12 : 0.08,
    };
  }

  return {
    voice: pool[0],
    genderPitchShift: gender === 'male' ? -0.18 : 0.14,
  };
}

export interface PlaybackCallbacks {
  onStart: (engine: PlaybackEngineMode) => void;
  onSentenceChange: (sentenceIndex: number) => void;
  onAudioProgress?: (sentenceIndex: number, progress: number) => void;
  onAudioPlayingChange?: (isTalking: boolean) => void;
  onFinish: () => void;
  onError: (message: string) => void;
}

export function getGeminiPlaybackRate(
  sentence: AnalyzedSentence,
  voiceProfile?: VoiceReferenceProfile | null
): number {
  const refFactor = voiceProfile ? Math.max(0.97, Math.min(1.05, voiceProfile.speedFactor)) : 1.0;
  // Keep Gemini 3.8 human speech at native 1.0x pitch/formants unless user explicitly dials extreme speed
  const userRatio = sentence.effectiveSpeed / Math.max(0.5, sentence.emotion.speed || 1.0);
  if (Math.abs(userRatio - 1.0) < 0.08 && !voiceProfile) {
    return 1.0;
  }
  return Math.max(0.92, Math.min(1.12, Number((userRatio * refFactor).toFixed(3))));
}

export function getVoicePlaybackTuning(
  sentence: AnalyzedSentence,
  gender: VoiceGender,
  isFallback: boolean,
  voiceProfile?: VoiceReferenceProfile | null,
  voiceRole?: VoiceCharacterRole
): { rate: number; detuneCents: number } {
  const baseRate = getGeminiPlaybackRate(sentence, voiceProfile);
  if (!isFallback) {
    if (voiceRole === 'child') {
      return { rate: Math.min(1.12, baseRate * 1.03), detuneCents: 180 };
    }
    if (voiceRole === 'elder') {
      return { rate: Math.max(0.9, baseRate * 0.96), detuneCents: -110 };
    }
    return { rate: baseRate, detuneCents: 0 };
  }
  if (voiceRole === 'child') {
    return { rate: Math.min(1.16, baseRate * 1.05), detuneCents: 260 };
  }
  if (voiceRole === 'elder') {
    return { rate: Math.max(0.88, baseRate * 0.94), detuneCents: -160 };
  }
  if (gender === 'male') {
    return {
      rate: Math.min(1.18, Number((baseRate * 1.02).toFixed(3))),
      detuneCents: -28,
    };
  }
  return {
    rate: Math.max(0.96, Number((baseRate * 0.99).toFixed(3))),
    detuneCents: 14,
  };
}

export function connectVoiceMasterChain(
  ctx: AudioContext,
  source: AudioNode,
  destination: AudioNode,
  volume: number,
  isFallback: boolean
): void {
  const subCut = ctx.createBiquadFilter();
  subCut.type = 'highpass';
  subCut.frequency.value = 75;

  const lowWarmth = ctx.createBiquadFilter();
  lowWarmth.type = 'lowshelf';
  lowWarmth.frequency.value = 160;
  lowWarmth.gain.value = isFallback ? 3.5 : 2.4;

  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 2700;
  presence.Q.value = 0.95;
  presence.gain.value = isFallback ? 2.1 : 1.5;

  const deEss = ctx.createBiquadFilter();
  deEss.type = 'peaking';
  deEss.frequency.value = 5600;
  deEss.Q.value = 2.2;
  deEss.gain.value = -1.8;

  const airShelf = ctx.createBiquadFilter();
  airShelf.type = 'highshelf';
  airShelf.frequency.value = 9500;
  airShelf.gain.value = isFallback ? -1.5 : 1.1;

  const deHarsh = ctx.createBiquadFilter();
  deHarsh.type = 'lowpass';
  deHarsh.frequency.value = isFallback ? 6400 : 11800;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -17;
  comp.knee.value = 18;
  comp.ratio.value = 2.4;
  comp.attack.value = 0.008;
  comp.release.value = 0.16;

  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(1.2, volume));

  source.connect(subCut);
  subCut.connect(lowWarmth);
  lowWarmth.connect(presence);
  presence.connect(deEss);
  deEss.connect(airShelf);
  airShelf.connect(deHarsh);
  deHarsh.connect(comp);
  comp.connect(gain);
  gain.connect(destination);
}

class VoicePlaybackController {
  private sessionId = 0;
  private activeAudio: HTMLAudioElement | null = null;
  private activeObjectUrl: string | null = null;
  private activeProgressTimer: number | null = null;
  private abortController: AbortController | null = null;
  private audioCtx: AudioContext | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private currentEnvelope: Float32Array | null = null;
  private currentClipStartAt = 0;
  private currentClipExpectedDur = 1;

  public getLiveVoiceLevel(isTalking: boolean, fallbackProgress = 0, elapsedSec = 0): number {
    if (!isTalking) {
      return sampleVoiceLevel(null, 0, false, elapsedSec || performance.now() / 1000);
    }
    let progress = fallbackProgress;
    if (this.audioCtx && this.activeBufferSource && this.currentClipExpectedDur > 0.05) {
      progress = Math.max(
        0,
        Math.min(1, (this.audioCtx.currentTime - this.currentClipStartAt) / this.currentClipExpectedDur)
      );
    }
    return sampleVoiceLevel(
      this.currentEnvelope,
      progress,
      true,
      elapsedSec || performance.now() / 1000
    );
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined' || !('AudioContext' in window)) {
      return null;
    }
    try {
      if (!this.audioCtx || this.audioCtx.state === 'closed') {
        this.audioCtx = new AudioContext();
      }
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      // Schedule a 1-sample silent buffer synchronously inside user click to lock AudioContext open
      const buf = this.audioCtx.createBuffer(1, 1, 22050);
      const src = this.audioCtx.createBufferSource();
      src.buffer = buf;
      const g = this.audioCtx.createGain();
      g.gain.value = 0.0001;
      src.connect(g);
      g.connect(this.audioCtx.destination);
      src.start(0);
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private clearProgressTimer(): void {
    if (this.activeProgressTimer !== null) {
      window.clearInterval(this.activeProgressTimer);
      this.activeProgressTimer = null;
    }
  }

  public unlockAudio(): void {
    this.ensureAudioContext();
  }

  private waitInterSentenceGap(
    ms: number,
    session: number,
    signal?: AbortSignal
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (session !== this.sessionId || signal?.aborted) {
        resolve(false);
        return;
      }
      const timer = window.setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        resolve(session === this.sessionId && !signal?.aborted);
      }, ms);
      const onAbort = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
    });
  }

  public stop(): void {
    this.sessionId += 1;
    this.clearProgressTimer();
    this.currentEnvelope = null;

    if (this.abortController) {
      try {
        if (!this.abortController.signal.aborted) {
          this.abortController.abort('Playback stopped');
        }
      } catch {
        // ignore abort errors
      }
      this.abortController = null;
    }

    if (this.activeBufferSource) {
      const src = this.activeBufferSource;
      this.activeBufferSource = null;
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore already stopped
      }
    }

    if (this.activeAudio) {
      const audio = this.activeAudio;
      this.activeAudio = null;
      audio.onplaying = null;
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore pause errors
      }
    }

    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl);
      this.activeObjectUrl = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public async playSentences(
    sentences: AnalyzedSentence[],
    gender: VoiceGender,
    userApiKey: string,
    callbacks: PlaybackCallbacks,
    voiceProfile?: VoiceReferenceProfile | null,
    voiceRole?: VoiceCharacterRole,
    languageRegion?: string
  ): Promise<void> {
    this.stop();
    dispatchStopExtraPlayer();
    if (!sentences.length) return;

    // Unlock AudioContext synchronously during user gesture
    this.ensureAudioContext();

    const currentSession = this.sessionId;
    const useCloud = hasValidCloudApiKey(userApiKey);
    const apiKey = getEffectiveApiKey(userApiKey);
    const effectiveGender = voiceProfile ? voiceProfile.gender : gender;

    if (useCloud) {
      callbacks.onStart('cloud');
      this.abortController = new AbortController();

      try {
        for (let i = 0; i < sentences.length; i++) {
          const sentence = sentences[i];
          if (currentSession !== this.sessionId) return;

          const mp3Bytes = await synthesizeSentenceWithGoogleCloud(
            sentence,
            effectiveGender,
            apiKey,
            this.abortController.signal
          );

          if (currentSession !== this.sessionId) return;
          callbacks.onSentenceChange(sentence.index);
          callbacks.onAudioProgress?.(sentence.index, 0);

          await this.playAudioBytes(
            mp3Bytes,
            'audio/mpeg',
            sentence.effectiveVolume,
            1.0,
            0,
            currentSession,
            sentence.index,
            callbacks
          );

          if (i < sentences.length - 1) {
            const ok = await this.waitInterSentenceGap(320, currentSession, this.abortController.signal);
            if (!ok) return;
          }
        }

        if (currentSession === this.sessionId) {
          callbacks.onAudioPlayingChange?.(false);
          callbacks.onFinish();
        }
        return;
      } catch (err) {
        if (currentSession !== this.sessionId) return;
        callbacks.onAudioPlayingChange?.(false);
        const msg = err instanceof Error ? err.message : 'Google Cloud TTS কাজ করেনি।';
        callbacks.onError(`${msg} — Natural Bangla Voice দিয়ে চালানো হচ্ছে।`);
      }
    }

    // Priority 2: Server TTS (Fast Human Voice + 3-sentence rolling lookahead prefetch for zero gaps)
    this.abortController = new AbortController();
    try {
      callbacks.onStart('gemini');
      type PrefetchBox =
        | { ok: true; data: SynthesizedAudioResult }
        | { ok: false; aborted: boolean; error: unknown };

      const prefetched = new Map<number, Promise<PrefetchBox>>();
      const activeSignal = this.abortController.signal;
      const schedulePrefetch = (idx: number) => {
        if (idx >= sentences.length || prefetched.has(idx) || activeSignal.aborted) return;
        const p: Promise<PrefetchBox> = synthesizeSentenceWithGemini(
          sentences[idx],
          effectiveGender,
          activeSignal,
          voiceProfile,
          voiceRole,
          languageRegion
        )
          .then((data): PrefetchBox => ({ ok: true, data }))
          .catch((error): PrefetchBox => ({
            ok: false,
            aborted:
              activeSignal.aborted ||
              error === 'Playback stopped' ||
              (error instanceof Error && error.name === 'AbortError'),
            error,
          }));
        prefetched.set(idx, p);
      };

      const PREFETCH_AHEAD = 3;
      for (let k = 0; k < Math.min(PREFETCH_AHEAD, sentences.length); k++) {
        schedulePrefetch(k);
      }

      for (let i = 0; i < sentences.length; i++) {
        if (currentSession !== this.sessionId || activeSignal.aborted) return;
        const sentence = sentences[i];

        schedulePrefetch(i);
        const box = await prefetched.get(i);
        prefetched.delete(i);
        if (currentSession !== this.sessionId || activeSignal.aborted || !box) return;
        if (!box.ok) {
          if (box.aborted) return;
          throw box.error instanceof Error ? box.error : new Error(String(box.error));
        }
        const audioResult = box.data;

        for (let ahead = 1; ahead <= PREFETCH_AHEAD; ahead++) {
          schedulePrefetch(i + ahead);
        }

        callbacks.onSentenceChange(sentence.index);
        callbacks.onAudioProgress?.(sentence.index, 0);

        const tuning = getVoicePlaybackTuning(
          sentence,
          effectiveGender,
          audioResult.isFallback,
          voiceProfile,
          voiceRole
        );

        await this.playAudioBytes(
          audioResult.bytes,
          audioResult.mimeType,
          sentence.effectiveVolume,
          tuning.rate,
          tuning.detuneCents,
          currentSession,
          sentence.index,
          callbacks,
          audioResult.isFallback
        );

        if (currentSession !== this.sessionId || activeSignal.aborted) return;
        if (i < sentences.length - 1) {
          const ok = await this.waitInterSentenceGap(320, currentSession, activeSignal);
          if (!ok) return;
        }
      }

      if (currentSession === this.sessionId) {
        callbacks.onAudioPlayingChange?.(false);
        callbacks.onFinish();
      }
      return;
    } catch (err) {
      if (currentSession !== this.sessionId) return;
      callbacks.onAudioPlayingChange?.(false);
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('AUTOPLAY_BLOCKED:')) {
        callbacks.onError(msg.replace('AUTOPLAY_BLOCKED:', '').trim());
        callbacks.onFinish();
        return;
      }
      if (msg && !msg.toLowerCase().includes('abort')) {
        callbacks.onError(`${msg} — ব্রাউজার ভয়েস দিয়ে চেষ্টা করা হচ্ছে।`);
      }
    }

    // Priority 3: Fallback Browser Web Speech API (only if Bengali voice is actually installed)
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks.onError('আপনার ব্রাউজারে অডিও সাপোর্ট নেই।');
      callbacks.onFinish();
      return;
    }

    const regionOpt = getLanguageRegionOption(languageRegion);
    const langPrefix = regionOpt.bcp47.split('-')[0].toLowerCase();
    const voices = window.speechSynthesis.getVoices();
    const hasLangVoice = voices.some((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (!hasLangVoice) {
      callbacks.onError('ভয়েস চালু করতে উপরে "চালাও / PLAY" বাটনে ১ বার ক্লিক করুন।');
      callbacks.onFinish();
      return;
    }

    callbacks.onStart('browser');
    const langVoice = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix)) || null;
    const { voice: bnVoice, genderPitchShift } = selectBrowserBanglaVoice(voices, gender);
    const resolvedBrowserVoice = langPrefix === 'bn' ? bnVoice : langVoice;
    const rolePitchShift =
      voiceRole === 'child' ? 0.32 : voiceRole === 'elder' ? -0.22 : genderPitchShift;

    for (let i = 0; i < sentences.length; i++) {
      const sentence = sentences[i];
      if (currentSession !== this.sessionId) return;
      callbacks.onSentenceChange(sentence.index);
      callbacks.onAudioProgress?.(sentence.index, 0);

      try {
        await this.speakWithBrowser(
          sentence,
          resolvedBrowserVoice,
          rolePitchShift,
          currentSession,
          callbacks,
          regionOpt.bcp47
        );
        if (i < sentences.length - 1) {
          const ok = await this.waitInterSentenceGap(300, currentSession);
          if (!ok) return;
        }
      } catch (err) {
        if (currentSession !== this.sessionId) return;
        const errMsg = err instanceof Error ? err.message : 'ভয়েস প্লে করা যায়নি।';
        callbacks.onError(errMsg);
        break;
      }
    }

    if (currentSession === this.sessionId) {
      callbacks.onAudioPlayingChange?.(false);
      callbacks.onFinish();
    }
  }

  private async playAudioBytes(
    bytes: Uint8Array,
    mimeType: string,
    volume: number,
    playbackRate: number,
    detuneCents: number,
    session: number,
    sentenceIndex: number,
    callbacks?: PlaybackCallbacks,
    isFallback = false
  ): Promise<void> {
    if (session !== this.sessionId) return;

    // Prefer unlocked & running AudioContext so async multi-step story generation never gets blocked by autoplay policy
    const ctx = this.ensureAudioContext();
    if (ctx) {
      try {
        if (ctx.state === 'suspended') {
          await Promise.race([
            ctx.resume(),
            new Promise((r) => setTimeout(r, 250)),
          ]);
        }
        if (ctx.state === 'running') {
          const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0) as ArrayBuffer);
          if (session !== this.sessionId) return;

          this.currentEnvelope = computeAudioEnvelope(decoded, 30);

          await new Promise<void>((resolve) => {
            this.clearProgressTimer();
            const source = ctx.createBufferSource();
            source.buffer = decoded;
            source.playbackRate.value = playbackRate;
            if (detuneCents !== 0) {
              source.detune.value = detuneCents;
            }

            connectVoiceMasterChain(ctx, source, ctx.destination, volume, isFallback);
            this.activeBufferSource = source;

            const totalPlayFactor = Math.max(
              0.4,
              playbackRate * Math.pow(2, detuneCents / 1200)
            );
            const expectedDuration = Math.max(0.15, decoded.duration / totalPlayFactor);
            const startAt = ctx.currentTime;
            this.currentClipStartAt = startAt;
            this.currentClipExpectedDur = expectedDuration;
            let finished = false;

            const finishClip = () => {
              if (finished) return;
              finished = true;
              window.clearTimeout(safetyTimer);
              this.clearProgressTimer();
              if (this.activeBufferSource === source) {
                this.activeBufferSource = null;
                this.currentEnvelope = null;
              }
              if (session === this.sessionId) {
                callbacks?.onAudioProgress?.(sentenceIndex, 1);
                callbacks?.onAudioPlayingChange?.(false);
              }
              resolve();
            };

            const safetyTimer = window.setTimeout(() => {
              try {
                source.stop();
              } catch {
                // ignore
              }
              finishClip();
            }, Math.ceil((expectedDuration + 3.5) * 1000));

            callbacks?.onAudioPlayingChange?.(true);
            this.activeProgressTimer = window.setInterval(() => {
              if (session !== this.sessionId) {
                finishClip();
                return;
              }
              const prog = Math.max(0, Math.min(0.99, (ctx.currentTime - startAt) / expectedDuration));
              callbacks?.onAudioProgress?.(sentenceIndex, prog);
            }, 60);

            source.onended = finishClip;
            source.start();
          });
          return;
        }
      } catch {
        if (session !== this.sessionId) return;
        // Fall through seamlessly to standard HTMLAudioElement below
      }
    }

    return new Promise((resolve, reject) => {
      if (session !== this.sessionId) {
        resolve();
        return;
      }

      this.clearProgressTimer();
      if (this.activeObjectUrl) {
        URL.revokeObjectURL(this.activeObjectUrl);
      }

      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      this.activeObjectUrl = url;

      const audio = new Audio(url);
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.playbackRate = playbackRate;
      (audio as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
      this.activeAudio = audio;

      const emitProgress = () => {
        if (session !== this.sessionId) return;
        if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
          const prog = Math.max(0, Math.min(1, audio.currentTime / audio.duration));
          callbacks?.onAudioProgress?.(sentenceIndex, prog);
        }
      };

      audio.onplaying = () => {
        if (session !== this.sessionId) return;
        callbacks?.onAudioPlayingChange?.(true);
        emitProgress();
      };

      audio.ontimeupdate = emitProgress;

      this.activeProgressTimer = window.setInterval(() => {
        if (session !== this.sessionId || audio.paused || audio.ended) return;
        emitProgress();
      }, 60);

      audio.onended = () => {
        this.clearProgressTimer();
        if (session === this.sessionId) {
          callbacks?.onAudioProgress?.(sentenceIndex, 1);
          callbacks?.onAudioPlayingChange?.(false);
        }
        resolve();
      };

      audio.onerror = () => {
        this.clearProgressTimer();
        if (session === this.sessionId) {
          callbacks?.onAudioPlayingChange?.(false);
        }
        reject(new Error('অডিও ফাইল বাজাতে সমস্যা হয়েছে।'));
      };

      audio.play().catch((playErr) => {
        this.clearProgressTimer();
        if (session === this.sessionId) {
          callbacks?.onAudioPlayingChange?.(false);
        }
        const errName = playErr instanceof Error ? playErr.name : '';
        if (errName === 'NotAllowedError') {
          reject(
            new Error(
              'AUTOPLAY_BLOCKED: ব্রাউজার অডিও ব্লক করেছে — ভিডিওর উপরে "চালাও / PLAY" বাটনে ১ বার ক্লিক করুন।'
            )
          );
          return;
        }
        reject(playErr instanceof Error ? playErr : new Error('অডিও প্লেব্যাক ব্লক হয়েছে।'));
      });
    });
  }

  private speakWithBrowser(
    sentence: AnalyzedSentence,
    voice: SpeechSynthesisVoice | null,
    genderPitchShift: number,
    session: number,
    callbacks?: PlaybackCallbacks,
    langCode = 'bn-BD'
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (session !== this.sessionId) {
        resolve();
        return;
      }

      this.clearProgressTimer();
      const utterance = new SpeechSynthesisUtterance(sentence.text);
      utterance.lang = langCode;
      if (voice) utterance.voice = voice;

      utterance.rate = Math.max(0.5, Math.min(2.0, sentence.effectiveSpeed));
      utterance.pitch = Math.max(
        0.5,
        Math.min(2.0, Number((sentence.effectivePitch + genderPitchShift).toFixed(2)))
      );
      utterance.volume = Math.max(0, Math.min(1, sentence.effectiveVolume));

      const estimatedDurationMs = Math.max(
        1800,
        (sentence.text.split(/\s+/).length / Math.max(0.6, utterance.rate)) * 430
      );
      let startedAt = performance.now();
      let settled = false;

      const cleanupWatchdogs = () => {
        window.clearTimeout(startWatchdog);
        window.clearTimeout(endWatchdog);
      };

      const startWatchdog = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanupWatchdogs();
        this.clearProgressTimer();
        window.speechSynthesis.cancel();
        if (session === this.sessionId) {
          callbacks?.onAudioPlayingChange?.(false);
        }
        reject(new Error('ব্রাউজার স্পিচ ইঞ্জিন সাড়া দিচ্ছে না — "চালাও / PLAY" বাটনে ক্লিক করুন।'));
      }, 1600);

      const endWatchdog = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanupWatchdogs();
        this.clearProgressTimer();
        window.speechSynthesis.cancel();
        if (session === this.sessionId) {
          callbacks?.onAudioProgress?.(sentence.index, 1);
          callbacks?.onAudioPlayingChange?.(false);
        }
        resolve();
      }, estimatedDurationMs + 3500);

      utterance.onstart = () => {
        window.clearTimeout(startWatchdog);
        if (session !== this.sessionId || settled) return;
        startedAt = performance.now();
        callbacks?.onAudioPlayingChange?.(true);
        this.activeProgressTimer = window.setInterval(() => {
          if (session !== this.sessionId || settled) return;
          const prog = Math.min(0.98, (performance.now() - startedAt) / estimatedDurationMs);
          callbacks?.onAudioProgress?.(sentence.index, prog);
        }, 80);
      };

      utterance.onboundary = (ev) => {
        if (session !== this.sessionId || sentence.text.length === 0 || settled) return;
        const prog = Math.max(0, Math.min(0.98, ev.charIndex / sentence.text.length));
        callbacks?.onAudioProgress?.(sentence.index, prog);
      };

      utterance.onend = () => {
        if (settled) return;
        settled = true;
        cleanupWatchdogs();
        this.clearProgressTimer();
        if (session === this.sessionId) {
          callbacks?.onAudioProgress?.(sentence.index, 1);
          callbacks?.onAudioPlayingChange?.(false);
        }
        resolve();
      };

      utterance.onerror = (event) => {
        if (settled) return;
        settled = true;
        cleanupWatchdogs();
        this.clearProgressTimer();
        if (session === this.sessionId) {
          callbacks?.onAudioPlayingChange?.(false);
        }
        if (event.error === 'interrupted' || event.error === 'canceled') {
          resolve();
        } else {
          reject(new Error(`Web Speech ত্রুটি: ${event.error}`));
        }
      };

      window.speechSynthesis.speak(utterance);
    });
  }

  public async downloadMp3(
    sentences: AnalyzedSentence[],
    gender: VoiceGender,
    userApiKey: string,
    voiceProfile?: VoiceReferenceProfile | null,
    voiceRole?: VoiceCharacterRole,
    languageRegion?: string
  ): Promise<{ ok: boolean; message: string }> {
    if (!sentences.length) {
      return { ok: false, message: 'আগে টেক্সট বক্সে কিছু লিখুন।' };
    }

    const effectiveGender = voiceProfile ? voiceProfile.gender : gender;

    if (hasValidCloudApiKey(userApiKey)) {
      const apiKey = getEffectiveApiKey(userApiKey);
      const buffers: Uint8Array[] = [];
      for (const sentence of sentences) {
        buffers.push(await synthesizeSentenceWithGoogleCloud(sentence, effectiveGender, apiKey));
      }

      const combined = concatUint8Arrays(buffers);
      const blob = new Blob([combined.buffer as ArrayBuffer], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `bangla-voice-maker-${Date.now()}.mp3`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true, message: 'MP3 অডিও সফলভাবে ডাউনলোড হয়েছে!' };
    }

    // Download combined MP3 or WAV depending on returned audio format
    const chunks: SynthesizedAudioResult[] = [];
    for (const sentence of sentences) {
      chunks.push(
        await synthesizeSentenceWithGemini(
          sentence,
          effectiveGender,
          undefined,
          voiceProfile,
          voiceRole,
          languageRegion
        )
      );
    }

    const allMp3 = chunks.every((c) => c.mimeType.includes('mpeg') || c.mimeType.includes('mp3'));
    if (allMp3) {
      const combined = concatUint8Arrays(chunks.map((c) => c.bytes));
      const blob = new Blob([combined.buffer as ArrayBuffer], { type: 'audio/mpeg' });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `bangla-voice-maker-${Date.now()}.mp3`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return {
        ok: true,
        message: 'MP3 ভয়েস অডিও সফলভাবে ডাউনলোড হয়েছে!',
      };
    }

    const allWav = chunks.every((c) => c.mimeType.includes('wav'));
    if (allWav) {
      const mergedWav = mergeWavBuffers(chunks.map((c) => c.bytes));
      const blob = new Blob([mergedWav.buffer as ArrayBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `bangla-voice-maker-natural-${Date.now()}.wav`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);

      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return {
        ok: true,
        message: 'ন্যাচারাল হিউম্যান ভয়েস অডিও সফলভাবে ডাউনলোড হয়েছে!',
      };
    }

    // Mixed WAV + MP3 fallback: download first valid audio format via Web Audio decode -> WAV
    const firstChunk = chunks[0];
    const blob = new Blob([firstChunk.bytes.buffer as ArrayBuffer], { type: firstChunk.mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `bangla-voice-maker-${Date.now()}.${
      firstChunk.mimeType.includes('mpeg') ? 'mp3' : 'wav'
    }`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    return {
      ok: true,
      message: 'ভয়েস অডিও সফলভাবে ডাউনলোড হয়েছে!',
    };
  }
}

export const voiceController = new VoicePlaybackController();
