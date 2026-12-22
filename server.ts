import 'dotenv/config';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';

const rawGeminiKey = process.env.GEMINI_API_KEY?.trim();
const hasServerGeminiKey = Boolean(rawGeminiKey && rawGeminiKey !== 'MY_GEMINI_API_KEY');

const ai = hasServerGeminiKey
  ? new GoogleGenAI({
      apiKey: rawGeminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Audio TTS & Live API require v1beta
const audioAi = hasServerGeminiKey
  ? new GoogleGenAI({
      apiKey: rawGeminiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const liveAi = audioAi;

const EMOTION_STYLES: Record<string, string> = {
  happy:
    'Warm, smiling, charismatic Bangladeshi voice-over artist speaking directly to a close friend. Natural conversational rhythm with subtle human micro-breaths, lively melodic rise and fall, genuine joy, effortless Dhaka Bangla pronunciation—100% organic human speech, never flat or robotic.',
  sad:
    'Deeply soulful, compassionate Bangladeshi narrator telling a heartfelt real-life memory. Soft chest resonance, tender human pauses and gentle breaths, sincere emotional vulnerability, yet fluent natural conversational pacing that never drags mechanically.',
  angry:
    'Passionate, expressive Bangladeshi dramatic actor delivering a firm, gripping line. Natural chest projection, crisp consonant energy, believable human urgency and vocal grit without sounding harsh, clipped, or synthetic.',
  news:
    'Veteran Bangladeshi documentary host and prime-time broadcast presenter. Warm studio microphone presence, poised conversational clarity, natural melodic cadence across phrases, crisp articulation with zero robotic stiffness.',
  romantic:
    'Intimate, affectionate Bangladeshi storyteller speaking softly in a quiet studio. Velvety warm timbre, gentle lingering phrasing, sincere human tenderness and natural breathy warmth.',
  neutral:
    'Ultra-realistic, engaging Bangladeshi YouTube & Facebook Reels narrator. Warm, natural Dhaka conversational tone with subtle pitch variety, organic breathing at punctuation, and genuine human presence—never monotone or robotic.',
};

const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

function selectBanglaStudioVoice(gender: 'male' | 'female', _emotion?: string): string {
  // Always lock one consistent studio voice actor per gender so the narrator never swaps voices mid-video when emotion changes.
  if (gender === 'female') return 'Kore';
  return 'Charon';
}

function humanizeBanglaForGeminiTts(text: string, emotion: string): string {
  let clean = text
    .replace(/\s+/g, ' ')
    .replace(/\s*([,।!?])\s*/g, '$1 ')
    .trim();

  // Add subtle natural human breath cue after the first major clause in longer narrations
  if (clean.length > 95) {
    const firstBreak = clean.search(/[।!?]\s+/);
    if (firstBreak > 28 && firstBreak < clean.length - 30) {
      clean = `${clean.slice(0, firstBreak + 1)} <breath> ${clean.slice(firstBreak + 1).trim()}`;
    }
  }
  if (emotion === 'sad' && clean.length > 60 && !clean.includes('<breath>')) {
    clean = `<breath> ${clean}`;
  }
  return clean;
}

function mergeServerWavBuffers(wavList: Buffer[]): Buffer {
  if (wavList.length === 0) return Buffer.alloc(0);
  if (wavList.length === 1) return wavList[0];

  const validWavs = wavList.filter((b) => b.length > 44 && b.toString('ascii', 0, 4) === 'RIFF');
  if (validWavs.length === 0) return Buffer.concat(wavList);
  if (validWavs.length === 1) return validWavs[0];

  const header = Buffer.from(validWavs[0].subarray(0, 44));
  const pcmParts = validWavs.map((b) => b.subarray(44));
  const totalPcm = pcmParts.reduce((sum, p) => sum + p.length, 0);

  header.writeUInt32LE(36 + totalPcm, 4);
  header.writeUInt32LE(totalPcm, 40);
  return Buffer.concat([header, ...pcmParts]);
}

function pcm24kToWavBuffer(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const TTS_DISK_CACHE_DIR = '/tmp/entire-creator-tts-cache';
try {
  fs.mkdirSync(TTS_DISK_CACHE_DIR, { recursive: true });
} catch {
  // ignore
}

const ttsServerCache = new Map<string, { audioBase64: string; mimeType: string; isFallback?: boolean }>();
const modelCooldownUntil: Record<string, number> = {};

function applyCooldownFromError(modelName: string, err: unknown): void {
  const errMsg = err instanceof Error ? err.message : String(err);
  const lower = errMsg.toLowerCase();
  if (
    errMsg.includes('429') ||
    lower.includes('rate limit') ||
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('timeout')
  ) {
    // Cooldown 30m for TTS free-tier limits/timeouts so audio never stalls periodically
    const durationMs =
      modelName.includes('-tts') || lower.includes('per day') ? 30 * 60 * 1000 : 120 * 1000;
    modelCooldownUntil[modelName] = Date.now() + durationMs;
    if (modelName === 'gemini-3.8-flash-tts') {
      modelCooldownUntil['gemini-3.8-flash-lite-tts'] = Date.now() + durationMs;
    }
  }
}

async function synthesizeLiveChunkPcm(
  chunkText: string,
  voice: string,
  systemInstruction: string
): Promise<Buffer> {
  if (!liveAi) {
    throw new Error('Live AI client not initialized');
  }

  return new Promise<Buffer>((resolve, reject) => {
    const pcmChunks: Buffer[] = [];
    let settled = false;
    let sessionRef: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let idleTimer: ReturnType<typeof setTimeout> | undefined;

    const cleanup = () => {
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = undefined;
      }
      try {
        sessionRef?.close();
      } catch {
        // ignore close errors
      }
      sessionRef = null;
    };

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      cleanup();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const finishSuccess = () => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      cleanup();
      if (pcmChunks.length === 0) {
        reject(new Error('Live API returned empty audio'));
        return;
      }
      resolve(Buffer.concat(pcmChunks));
    };

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (!settled && pcmChunks.length > 0) {
          finishSuccess();
        }
      }, 2800);
    };

    const hardTimer = setTimeout(() => {
      if (pcmChunks.length > 0) {
        finishSuccess();
      } else {
        fail(new Error('gemini-4-live timeout'));
      }
    }, 15000);

    liveAi.live
      .connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voice },
            },
          },
          systemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            let receivedPcm = false;
            for (const part of message.serverContent?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                pcmChunks.push(Buffer.from(part.inlineData.data, 'base64'));
                receivedPcm = true;
              }
            }
            if (receivedPcm) {
              resetIdleTimer();
            }
            if (message.serverContent?.turnComplete) {
              finishSuccess();
            }
          },
          onerror: (ev) => {
            fail(ev?.error || new Error('gemini-4-live stream error'));
          },
          onclose: () => {
            if (!settled && pcmChunks.length > 0) {
              finishSuccess();
            } else if (!settled) {
              fail(new Error('gemini-4-live closed before audio'));
            }
          },
        },
      })
      .then((session) => {
        if (settled) {
          try {
            session.close();
          } catch {
            // ignore
          }
          return;
        }
        sessionRef = session;
        session.sendClientContent({
          turns: [{ role: 'user', parts: [{ text: chunkText }] }],
          turnComplete: true,
        });
      })
      .catch(fail);
  });
}

async function synthesizeBanglaWithLiveApi(
  text: string,
  voice: string,
  emotion: string,
  speedHint: 'slow' | 'natural' | 'fast',
  customPersona?: string
): Promise<Buffer> {
  const emotionTone =
    emotion === 'sad'
      ? 'soft, heartfelt, empathetic emotional tone'
      : emotion === 'angry'
        ? 'passionate, dramatic, firm intense tone'
        : emotion === 'happy'
          ? 'warm, cheerful, lively conversational tone'
          : emotion === 'romantic'
            ? 'gentle, intimate, affectionate warm tone'
            : emotion === 'news'
              ? 'clear, poised, expressive broadcast narrator tone'
              : 'warm, natural, human Dhaka storyteller tone';

  const paceNote =
    speedHint === 'slow'
      ? 'Speak slightly slowly with thoughtful pauses.'
      : speedHint === 'fast'
        ? 'Speak briskly with bright energetic rhythm.'
        : 'Speak at a natural conversational Bangladeshi pace.';

  const personaNote = customPersona?.trim() ? ` Voice character: ${customPersona.trim()}.` : '';

  const systemInstruction =
    `You are a native Bangladeshi Bengali voice-over narrator with ${emotionTone}.${personaNote} ${paceNote} ` +
    'Maintain ONE single consistent human voice identity, timbre, pitch range, and vocal personality throughout—never switch speakers or accents while adapting emotion. ' +
    'Read aloud verbatim ONLY the exact Bengali/Banglish text provided by the user. ' +
    'Never translate, never answer, never add greetings, commentary, or extra words—only voice the exact input text naturally like a real human.';

  const chunks = splitTextIntoTtsChunks(text, 300)
    .map((chunk) => chunk.replace(/<[^>]+>/g, '').trim())
    .filter(Boolean);

  if (chunks.length <= 1) {
    const pcm = await synthesizeLiveChunkPcm(chunks[0] || text, voice, systemInstruction);
    return pcm24kToWavBuffer(pcm);
  }

  // Run multi-chunk narration concurrently (up to 2 at a time) to prevent long pauses
  const pcmParts: Buffer[] = new Array(chunks.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < chunks.length) {
      const idx = cursor++;
      pcmParts[idx] = await synthesizeLiveChunkPcm(chunks[idx], voice, systemInstruction);
    }
  };
  await Promise.all([worker(), worker()]);
  return pcm24kToWavBuffer(Buffer.concat(pcmParts));
}

async function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const UPLOAD_CHUNK_DIR = '/tmp/entire-creator-uploads';
try {
  fs.mkdirSync(UPLOAD_CHUNK_DIR, { recursive: true });
} catch {
  // ignore
}

function getSafeUploadPath(uploadId: string): string | null {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) return null;
  return path.join(UPLOAD_CHUNK_DIR, `${uploadId}.bin`);
}

function cleanupChunkedUpload(uploadId?: string): void {
  if (!uploadId) return;
  const p = getSafeUploadPath(uploadId);
  if (!p) return;
  try {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  } catch {
    // ignore
  }
}

async function safeParseFetchJson<T>(res: Response, contextLabel: string): Promise<T> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error(`${contextLabel} থেকে খালি রেসপন্স এসেছে (HTTP ${res.status})।`);
  }
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (trimmed.startsWith('<')) {
      throw new Error(
        `${contextLabel} থেকে সার্ভার HTML ত্রুটি পাওয়া গেছে (HTTP ${res.status})। Token বা ভিডিও সাইজ যাচাই করুন।`
      );
    }
    throw new Error(
      `${contextLabel} থেকে সঠিক JSON পাওয়া যায়নি (HTTP ${res.status}): ${trimmed.slice(0, 120)}`
    );
  }
}

function splitTextIntoTtsChunks(text: string, maxLen = 165): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const roughParts = normalized
    .split(/(?<=[।!?.;:\n])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  const pushWordSplit = (segment: string) => {
    const words = segment.split(/\s+/).filter(Boolean);
    let line = '';
    for (const word of words) {
      if (word.length > maxLen) {
        if (line) {
          chunks.push(line);
          line = '';
        }
        for (let i = 0; i < word.length; i += maxLen) {
          chunks.push(word.slice(i, i + maxLen));
        }
        continue;
      }
      const next = line ? `${line} ${word}` : word;
      if (next.length > maxLen && line) {
        chunks.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    if (line) chunks.push(line);
  };

  for (const part of roughParts) {
    if (part.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushWordSplit(part);
      continue;
    }
    const candidate = current ? `${current} ${part}` : part;
    if (candidate.length > maxLen && current) {
      chunks.push(current);
      current = part;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

async function synthesizeFallbackBanglaMp3(text: string): Promise<Buffer> {
  const chunks = splitTextIntoTtsChunks(text, 165);
  if (chunks.length === 0) {
    throw new Error('ভয়েস তৈরির জন্য টেক্সট পাওয়া যায়নি।');
  }

  const audioBuffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=bn&q=${encodeURIComponent(
      chunk
    )}`;
    const response = await fetch(url, {
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
      },
    });

    if (!response.ok) {
      throw new Error(`Bangla TTS HTTP ${response.status}`);
    }

    const arrayBuf = await response.arrayBuffer();
    if (arrayBuf.byteLength > 0) {
      audioBuffers.push(Buffer.from(arrayBuf));
    }
  }

  if (audioBuffers.length === 0) {
    throw new Error('ভয়েস অডিও ডেটা তৈরি করা যায়নি।');
  }

  return Buffer.concat(audioBuffers);
}

const BANGLADESH_REGIONS = [
  { city: 'সিলেটের', river: 'সুরমার', name: 'রাফি', girl: 'মীম' },
  { city: 'চট্টগ্রামের', river: 'কর্ণফুলীর', name: 'তানভীর', girl: 'তাসনিম' },
  { city: 'রাজশাহীর', river: 'পদ্মার', name: 'মাহমুদ', girl: 'রাইসা' },
  { city: 'খুলনার', river: 'রূপসার', name: 'সাকিব', girl: 'সাদিয়া' },
  { city: 'কুমিল্লার', river: 'গোমতীর', name: 'আরিফ', girl: 'ফারিহা' },
  { city: 'ময়মনসিংহের', river: 'ব্রহ্মপুত্রের', name: 'নাহিদ', girl: 'নুসরাত' },
  { city: 'বরিশালের', river: 'কীর্তনখোলার', name: 'ইমরান', girl: 'জেরিন' },
  { city: 'বগুড়ার', river: 'করতোয়ার', name: 'জাহিদ', girl: 'মেহজাবিন' },
  { city: 'রংপুরের', river: 'তিস্তার', name: 'শাওন', girl: 'তানিয়া' },
  { city: 'পাবনার', river: 'ইছামতীর', name: 'হাসান', girl: 'সুমি' },
];

let fallbackStoryCursor = 0;

function buildLocalFallbackStory(topic: string) {
  const cleanTopic = topic.trim() || 'পরিশ্রম ও সফলতার গল্প';
  const region = BANGLADESH_REGIONS[Math.floor(Math.random() * BANGLADESH_REGIONS.length)];
  const variant = (fallbackStoryCursor++ + Math.floor(Math.random() * 4)) % 4;

  if (variant === 1) {
    return {
      title: `😱 ${cleanTopic} — রাত দুটার একটা ফোনেই পাল্টে গেল সব হিসাব!`,
      caption: `শেষ পর্যন্ত দেখলে নিজের চোখকেই বিশ্বাস করতে পারবেন না...\n"${cleanTopic}" নিয়ে আপনার মতামত কমেন্টে লিখে যান!`,
      hashtags: [
        '#Bangladesh',
        '#BanglaStory',
        '#TrendingBD',
        '#Entirebazar',
        '#ViralReels',
        '#LifeLesson',
        '#RealStory',
        '#EntireCreator',
      ],
      segments: [
        {
          phase: 'hook',
          emotion: 'news',
          sceneIndex: 5,
          text: `"ভাই, ৫ মিনিটের মধ্যে থানায় আসেন, আপনার ডেলিভারি গাড়ি আটকাইছে!" — রাত দুটায় ${region.name}-এর ফোনটা বেজে উঠতেই বুকটা ধড়াস করে উঠল!`,
        },
        {
          phase: 'story',
          emotion: 'happy',
          sceneIndex: 0,
          text: `অথচ এই ${region.city} ছোট্ট দোকানটা দাঁড় করাতে তিন বছর দিন-রাত এক করেছিল ${region.name} আর ওর ছোট বোন ${region.girl}।`,
        },
        {
          phase: 'story',
          emotion: 'sad',
          sceneIndex: 4,
          text: `ভোরের বৃষ্টিতে ভিজে ক্রেতাদের অর্ডার পৌঁছে দিত সে, শুধু মায়ের হার্টের ওষুধের টাকাটা সময়মতো জোগাড় করার জন্য।`,
        },
        {
          phase: 'story',
          emotion: 'romantic',
          sceneIndex: 7,
          text: `মা রোজ মাথায় হাত রেখে বলতেন, "লোভে পড়িস না বাবা, মানুষের বিশ্বাসের চেয়ে বড় কোনো পুঁজি দুনিয়ায় নাই।"`,
        },
        {
          phase: 'twist',
          emotion: 'angry',
          sceneIndex: 6,
          text: `কিন্তু ওদের উন্নতি সহ্য হলো না বাজারের এক দালালের! ইচ্ছে করে ভুয়া অভিযোগ সাজিয়ে পুরো চালান আটকে দিল সে।`,
        },
        {
          phase: 'twist',
          emotion: 'sad',
          sceneIndex: 2,
          text: `চারপাশের লোকজন হাসাহাসি শুরু করল—"দেখছো, দুই দিনের ব্যবসা কেমনে লাটে উঠলো!" ${region.river} ঘাটে বসে স্তব্ধ হয়ে রইল ${region.name}।`,
        },
        {
          phase: 'lesson',
          emotion: 'news',
          sceneIndex: 3,
          text: `হঠাৎ মনে পড়ল দোকানের সিসিটিভি ব্যাকআপ আর প্রতিটি অর্ডারের ডিজিটাল রসিদের কথা! মুহূর্তেই আসল প্রমাণ হাতে উঠে এলো।`,
        },
        {
          phase: 'lesson',
          emotion: 'news',
          sceneIndex: 1,
          text: `সকাল ১০টায় সিসিটিভি ফুটেজ সামনে আসতেই মিথ্যে নাটক তাসের ঘরের মতো ভেঙে পড়ল—দালাল নিজেই সবার সামনে ক্ষমা চাইল!`,
        },
        {
          phase: 'lesson',
          emotion: 'happy',
          sceneIndex: 8,
          text: `এই ঘটনার পর সারাদেশ থেকে ক্রেতাদের অর্ডারের বন্যা বয়ে গেল, ${cleanTopic}-এর আসল শক্তি চিনল সবাই!`,
        },
        {
          phase: 'lesson',
          emotion: 'happy',
          sceneIndex: 9,
          text: `মনে রাখবেন—সততা আর সঠিক প্রমাণ সাথে থাকলে কোনো ষড়যন্ত্রই আপনাকে হারাতে পারবে না। ভিডিওটি শেয়ার করে রাখুন!`,
        },
      ],
    };
  }

  if (variant === 2) {
    return {
      title: `💔 ${cleanTopic} — সস্তা লাভের লোভে যে ভুল আজও কাঁদায়!`,
      caption: `অল্প সময়ে বড়লোক হতে গিয়ে অনেকেই এই ভুল করে...\nভুল কোথায় ছিল বলে আপনার মনে হয়? কমেন্ট করুন!`,
      hashtags: [
        '#BanglaGolpo',
        '#MotivationBD',
        '#EntireCreator',
        '#Entirebazar',
        '#Bangladesh',
        '#HeartTouching',
        '#FacebookReels',
        '#SuccessMindset',
      ],
      segments: [
        {
          phase: 'hook',
          emotion: 'angry',
          sceneIndex: 3,
          text: `"আপনারা তো দুই নম্বর মাল দিয়ে মানুষের টাকা মারতেছেন!" — ক্রেতার এই এক লাইনের কমেন্টেই ${region.girl}-এর দুনিয়াটা থমকে গেল।`,
        },
        {
          phase: 'story',
          emotion: 'happy',
          sceneIndex: 0,
          text: `${region.city} ছোট একটি অনলাইন পেজ খুলে বেশ ভালোই চলছিল ${region.girl}-এর সংসার, ক্রেতারা ওর ব্যবহারেই মুগ্ধ ছিল।`,
        },
        {
          phase: 'story',
          emotion: 'news',
          sceneIndex: 6,
          text: `কিন্তু বিপত্তি বাঁধল যখন এক চতুর পার্টনার এসে বলল, "আরে আপা, এত ভালো মাল দিলে লাভ হবে না, খরচ কমান!"`,
        },
        {
          phase: 'twist',
          emotion: 'sad',
          sceneIndex: 4,
          text: `হায় রে লোভ! কম দামের নিম্নমানের পণ্য পাঠানোর দুই সপ্তাহের মধ্যেই পুরো পেজে অভিযোগের ঝড়, পার্টনারও ফোন বন্ধ করে গায়েব!`,
        },
        {
          phase: 'twist',
          emotion: 'sad',
          sceneIndex: 2,
          text: `একদিনে অর্ডার শূন্য! ${region.river} পাড়ে বসে চোখের জল মুছতে মুছতে বুঝল—মানুষের আস্থা হারানোই আসল পরাজয়।`,
        },
        {
          phase: 'lesson',
          emotion: 'romantic',
          sceneIndex: 7,
          text: `কিন্তু সে পালিয়ে যায়নি! নিজের জমানো গয়না বিক্রি করে প্রতিটি ক্ষতিগ্রস্ত ক্রেতার কাছে ক্ষমা চেয়ে আসল পণ্য পাঠাল।`,
        },
        {
          phase: 'lesson',
          emotion: 'news',
          sceneIndex: 1,
          text: `লাইভে এসে খোলাখুলি নিজের ভুল স্বীকার করে বলল, "আমার ভুল হয়েছিল, কিন্তু আপনাদের বিশ্বাস হারাতে চাই না।"`,
        },
        {
          phase: 'lesson',
          emotion: 'happy',
          sceneIndex: 8,
          text: `তার এই সৎ সাহস মুহূর্তেই ভাইরাল হলো—পুরনো ক্রেতারা আবার ফিরে এলো, সাথে যুক্ত হলো হাজারো নতুন মানুষ!`,
        },
        {
          phase: 'lesson',
          emotion: 'happy',
          sceneIndex: 9,
          text: `${cleanTopic}-এর শিক্ষা একটাই—ভুল থেকে ফিরে সৎ পথে দাঁড়াতে জানলেই বিজয় নিশ্চিত। ভালো লাগলে শেয়ার দিন!`,
        },
      ],
    };
  }

  if (variant === 3) {
    return {
      title: `🔥 ${cleanTopic} — ভাঙা ফোন আর ৯৭ টাকা থেকে লাখপতির গল্প!`,
      caption: `যারা আজ আপনাকে নিয়ে হাসে, কাল তারাই আপনার গল্প শোনাবে...\nকেমন লাগল গল্পটি জানাতে ভুলবেন না!`,
      hashtags: [
        '#StartupBD',
        '#Bangladesh',
        '#BanglaInspiration',
        '#Entirebazar',
        '#EntireCreator',
        '#ViralStory',
        '#ReelsBangladesh',
        '#YouthPower',
      ],
      segments: [
        {
          phase: 'hook',
          emotion: 'news',
          sceneIndex: 5,
          text: `পকেটে মাত্র ৯৭ টাকা, আর মোবাইলের স্ক্রিনটাও ফাটা—এই অবস্থাতেই ${region.name} রাত তিনটায় ঠিক করল, "হাল আমি ছাড়ব না!"`,
        },
        {
          phase: 'story',
          emotion: 'sad',
          sceneIndex: 3,
          text: `টানা চার মাস রাত জেগে ভিডিও আর ডিজাইন বানিয়ে গেল, অথচ প্রথম তিন মাসে ৫০টা ভিউও আসেনি!`,
        },
        {
          phase: 'story',
          emotion: 'angry',
          sceneIndex: 6,
          text: `পাড়ার মোড়ে সবাই টিটকারি মারত—"এই যে আসলো মোবাইল বিজ্ঞানী! মোবাইল টিপে নাকি আর ভাত জোটে?"`,
        },
        {
          phase: 'story',
          emotion: 'romantic',
          sceneIndex: 7,
          text: `বাড়িওয়ালাও ভাড়ার জন্য দরজায় কড়া নাড়ল, তবু মা নীরবে নিজের শেষ সঞ্চয় থেকে ৫০০ টাকা গুঁজে দিয়ে বললেন, "তুই পারবি!"`,
        },
        {
          phase: 'twist',
          emotion: 'happy',
          sceneIndex: 1,
          text: `ঠিক পরের শুক্রবার রাতে তার বানানো একটি সৎ মানবিক গল্প হঠাৎ লাখো মানুষের টাইমলাইনে বিস্ফোরণের মতো ছড়িয়ে পড়ল!`,
        },
        {
          phase: 'twist',
          emotion: 'news',
          sceneIndex: 0,
          text: `সকাল হতেই ফোনে বড় বড় প্রতিষ্ঠানের কাজের ডাক—এক রাতের পরিশ্রমে ঘুরতে শুরু করল ভাগ্যের চাকা!`,
        },
        {
          phase: 'lesson',
          emotion: 'happy',
          sceneIndex: 8,
          text: `আজ দুই বছর পর ${region.city} সেই তরুণ নিজের অফিসে আরও বারো জন বেকার বন্ধুকে কাজের সুযোগ করে দিয়েছে।`,
        },
        {
          phase: 'lesson',
          emotion: 'romantic',
          sceneIndex: 2,
          text: `যেদিন মায়ের হাতে প্রথম উপার্জনের টাকা দিয়ে নতুন শাড়ি তুলে দিল, সেদিন পুরো ঘরে নেমে এসেছিল জান্নাতি প্রশান্তি।`,
        },
        {
          phase: 'lesson',
          emotion: 'happy',
          sceneIndex: 9,
          text: `${cleanTopic}-এর আসল জাদু হলো লেগে থাকা। আজই শুরু করুন, কারণ আপনার পরের চেষ্টাতেই লুকিয়ে আছে সফলতা!`,
        },
      ],
    };
  }

  return {
    title: `${cleanTopic} — শেষ ৫ সেকেন্ডে চোখে পানি আটকাতে পারবেন না!`,
    caption: `কেউ আপনার কষ্ট দেখে না, সবাই শুধু সফলতা দেখে...\n"${cleanTopic}" গল্পটি হৃদয়ে লাগলে কমেন্টে 'আমিন' লিখে যাবেন।`,
    hashtags: [
      '#Bangladesh',
      '#BanglaGolpo',
      '#EmotionalStory',
      '#Entirebazar',
      '#ViralVideo',
      '#FacebookReels',
      '#BanglaMotivation',
      '#SuccessStory',
      '#EntireCreator',
    ],
    segments: [
      {
        phase: 'hook',
        emotion: 'news',
        sceneIndex: 0,
        text: `"আমার ছেলেটা ভোর পাঁচটায় বেরোয়, রাত বারোটায় ফেরে—তবু কেন মানুষ ওকে ঠকালো!" — কান্নাজড়িত কণ্ঠে বলছিলেন এক অসহায় মা।`,
      },
      {
        phase: 'story',
        emotion: 'sad',
        sceneIndex: 4,
        text: `${region.city} কাদা-বৃষ্টির রাস্তা ভেঙে রোজ কাজের খোঁজে ছুটত ${region.name}, শুধু সংসারের হালটা ধরার স্বপ্নে।`,
      },
      {
        phase: 'story',
        emotion: 'romantic',
        sceneIndex: 7,
        text: `রাতে ফিরে ক্লান্ত হয়ে বসলে মা কপালে হাত রেখে বলতেন, "ধৈর্য ধর বাবা, আল্লাহ পরিশ্রমী মানুষের ঘাম কখনো বৃথা যেতে দেন না।"`,
      },
      {
        phase: 'story',
        emotion: 'news',
        sceneIndex: 5,
        text: `মায়ের দোয়া বুকে নিয়ে এক বছরের জমানো সামান্য টাকা দিয়ে ছোট্ট একটি উদ্যোগ শুরু করার সিদ্ধান্ত নিল সে।`,
      },
      {
        phase: 'twist',
        emotion: 'angry',
        sceneIndex: 6,
        text: `কিন্তু সবচেয়ে কাছের বন্ধু, যাকে সে নিজের ভাইয়ের মতো বিশ্বাস করত—সব পুঁজি নিয়ে রাতারাতি উধাও হয়ে গেল!`,
      },
      {
        phase: 'twist',
        emotion: 'sad',
        sceneIndex: 2,
        text: `${region.river} নদীর ঘাটে বসে মনে হচ্ছিল জীবনটা বুঝি এখানেই থেমে গেল। পাওনাদারদের তাগাদায় দম বন্ধ হয়ে আসছিল।`,
      },
      {
        phase: 'lesson',
        emotion: 'news',
        sceneIndex: 3,
        text: `তবু ভেঙে পড়ল না ${region.name}! পরদিন সকাল থেকেই খালি হাতে দ্বিগুণ জেদে নতুন করে লড়াই শুরু করল সে।`,
      },
      {
        phase: 'lesson',
        emotion: 'happy',
        sceneIndex: 1,
        text: `সৎ কাজের খবর ছড়িয়ে পড়তে সময় লাগেনি—এলাকার মানুষ ও অনলাইন ক্রেতারা ওর পাশে এসে দাঁড়াল!`,
      },
      {
        phase: 'lesson',
        emotion: 'happy',
        sceneIndex: 8,
        text: `আজ তিন বছর পর সেই ছেলেটির প্রতিষ্ঠানে কাজ করছে দশটি পরিবার—সবাই এখন ওকে সম্মানের চোখে দেখে।`,
      },
      {
        phase: 'lesson',
        emotion: 'happy',
        sceneIndex: 9,
        text: `যত বড় ঝড়ই আসুক, সততা আর মায়ের দোয়া সাথে থাকলে নতুন ভোর আসবেই। গল্পটি শেয়ার করে সবার মন ছুঁয়ে দিন!`,
      },
    ],
  };
}

/**
 * Plug-and-play Express API registrar for Entire Creator.
 * Other Google AI Studio apps or Express servers can call `registerEntireCreatorApi(app)`
 * before mounting frontend static/Vite middleware.
 */
export function registerEntireCreatorApi(app: express.Express): void {
  app.set('trust proxy', 1);

  // Allow cross-origin API calls & embedding inside external Admin Panels / Service Sites
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Requested-With'
    );
    res.removeHeader('X-Frame-Options');
    res.setHeader('Content-Security-Policy', 'frame-ancestors *');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '16mb' }));

  // Health & Keep-Awake endpoint for Koyeb, Render, UptimeRobot, and Cloudflare
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'entire-creator',
      awake: true,
      timestamp: new Date().toISOString(),
    });
  });

  // Plug-and-play Embed Widget Script for Admin Panels & Service Site Categories
  app.get('/embed.js', (req, res) => {
    const proto = req.protocol || 'https';
    const host = req.get('host') || '';
    const fallbackOrigin = host ? `${proto}://${host}` : '';
    const scriptBody = `(function(){
  var s = document.currentScript;
  if (!s) return;
  var origin = '';
  try { origin = new URL(s.src).origin; } catch (e) { origin = ${JSON.stringify(fallbackOrigin)}; }
  if (!origin) return;
  var targetId = s.getAttribute('data-target') || 'entire-creator-embed';
  var hideHeader = s.getAttribute('data-hide-header') === '1' ? '&hideHeader=1' : '';
  var container = document.getElementById(targetId);
  if (!container) {
    container = document.createElement('div');
    container.id = targetId;
    s.parentNode.insertBefore(container, s);
  }
  var iframe = document.createElement('iframe');
  iframe.src = origin + '/?embed=1' + hideHeader;
  iframe.title = 'Entire Creator Studio';
  iframe.style.width = '100%';
  iframe.style.minHeight = '920px';
  iframe.style.border = '0';
  iframe.style.borderRadius = '16px';
  iframe.style.display = 'block';
  iframe.setAttribute('allow', 'microphone; autoplay; clipboard-write; encrypted-media');
  iframe.setAttribute('loading', 'lazy');
  while (container.firstChild) { container.removeChild(container.firstChild); }
  container.appendChild(iframe);
  window.addEventListener('message', function(ev) {
    if (ev.origin !== origin || !ev.data || ev.data.type !== 'entire-creator:resize') return;
    var h = Number(ev.data.height || 0);
    if (h > 400 && h < 20000) {
      iframe.style.height = (h + 24) + 'px';
    }
  });
})();`;
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(scriptBody);
  });

  // Analyze an uploaded or recorded raw voice sample to match tone, pitch, timbre, and delivery style
  app.post('/api/analyze-voice', async (req, res) => {
    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'audio/webm';

    if (!audioBase64) {
      res.status(400).json({ error: 'ভয়েস অ্যানালাইজ করার জন্য অডিও ফাইল বা রেকর্ডিং দিন।' });
      return;
    }

    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY পাওয়া যায়নি। Settings > Secrets প্যানেলে GEMINI_API_KEY সেট করুন।',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction:
          'You are an expert voice casting director and acoustic profiler. ' +
          'Listen closely to the speaker in the provided audio clip. ' +
          'Select the single closest Gemini TTS preset voice from: ' +
          '"Charon" (deep, warm, grounded male), "Puck" (bright, energetic, expressive male), "Fenrir" (bold, resonant, intense male), ' +
          '"Kore" (warm, clear, natural female), "Zephyr" (soft, cheerful, melodic female). ' +
          'Write a precise Voice Design persona prompt capturing their pitch range, vocal resonance, emotional warmth, cadence, pause rhythm, and accent so a TTS model can emulate their speaking style.',
        input: [
          {
            type: 'audio',
            mime_type: mimeType || 'audio/webm',
            data: audioBase64,
          },
          {
            type: 'text',
            text: 'Analyze this speaker voice and return the closest matching voice profile JSON.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              gender: { type: 'string', enum: ['male', 'female'] },
              baseVoice: { type: 'string', enum: ['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr'] },
              speedFactor: {
                type: 'number',
                description: 'Natural speaking pace multiplier between 0.94 and 1.12',
              },
              voiceDesignPrompt: {
                type: 'string',
                description:
                  '25-45 word English voice-design instruction describing pitch, tone, texture, warmth, energy, and speaking rhythm.',
              },
              summaryBn: {
                type: 'string',
                description:
                  'Short natural Bangla summary (max 12 words) describing this voice character.',
              },
            },
            required: ['gender', 'baseVoice', 'speedFactor', 'voiceDesignPrompt', 'summaryBn'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'ভয়েস বিশ্লেষণ করা যায়নি। পরিষ্কার একটি অডিও স্যাম্পল দিন।' });
        return;
      }

      const parsed = JSON.parse(rawJson) as {
        gender?: string;
        baseVoice?: string;
        speedFactor?: number;
        voiceDesignPrompt?: string;
        summaryBn?: string;
      };

      const gender = parsed.gender === 'female' ? 'female' : 'male';
      const baseVoice = ALLOWED_VOICES.has(parsed.baseVoice || '')
        ? parsed.baseVoice!
        : gender === 'female'
          ? 'Kore'
          : 'Charon';
      const speedFactor = Math.max(0.94, Math.min(1.12, Number(parsed.speedFactor || 1.0)));

      res.json({
        gender,
        baseVoice,
        speedFactor,
        voiceDesignPrompt:
          parsed.voiceDesignPrompt?.trim() ||
          'Warm, expressive human Bangladeshi voice with natural conversational cadence.',
        summaryBn: parsed.summaryBn?.trim() || 'ন্যাচারাল মানবিক কণ্ঠস্বর ম্যাচ করা হয়েছে',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Voice analysis failed';
      res.status(500).json({ error: `র ভয়েজ বিশ্লেষণ ব্যর্থ: ${msg}` });
    }
  });

  // Natural Human-Like Bangla TTS: Gemini 3.8 Flash TTS primary (chunk-safe WAV merge) + automatic backup
  app.post('/api/tts', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const emotion = typeof req.body?.emotion === 'string' ? req.body.emotion : 'neutral';
    const gender = req.body?.gender === 'female' ? 'female' : 'male';
    const speedNum = Number(req.body?.speed ?? 1.0);
    const speedHint =
      Number.isFinite(speedNum) && speedNum < 0.88
        ? 'slow'
        : Number.isFinite(speedNum) && speedNum > 1.24
          ? 'fast'
          : 'natural';
    const rawProfile = req.body?.voiceProfile as
      | { baseVoice?: string; voiceDesignPrompt?: string }
      | undefined;

    if (!text) {
      res.status(400).json({ error: 'ভয়েস তৈরি করার জন্য টেক্সট দিন।' });
      return;
    }

    const normalizedText = text.replace(/\s+/g, ' ').trim();
    const hasCustomVoice = Boolean(rawProfile?.voiceDesignPrompt?.trim());
    const defaultVoice = selectBanglaStudioVoice(gender);
    const voice =
      rawProfile?.baseVoice && ALLOWED_VOICES.has(rawProfile.baseVoice)
        ? rawProfile.baseVoice
        : defaultVoice;

    const cacheKey = `v4::${voice}::${emotion}::${speedHint}::${rawProfile?.voiceDesignPrompt || ''}::${normalizedText}`;
    const cacheHash = crypto.createHash('sha1').update(cacheKey).digest('hex');
    const diskCachePath = path.join(TTS_DISK_CACHE_DIR, `${cacheHash}.json`);

    const memCached = ttsServerCache.get(cacheKey);
    if (memCached && !memCached.isFallback) {
      res.json(memCached);
      return;
    }

    try {
      if (fs.existsSync(diskCachePath)) {
        const diskRaw = fs.readFileSync(diskCachePath, 'utf-8');
        const parsed = JSON.parse(diskRaw) as {
          audioBase64?: string;
          mimeType?: string;
          isFallback?: boolean;
        };
        if (parsed.audioBase64 && parsed.mimeType && !parsed.isFallback) {
          const entry = {
            audioBase64: parsed.audioBase64,
            mimeType: parsed.mimeType,
            isFallback: false,
          };
          ttsServerCache.set(cacheKey, entry);
          res.json(entry);
          return;
        }
      }
    } catch {
      // ignore disk cache read errors
    }

    const saveNaturalCache = (entry: { audioBase64: string; mimeType: string; isFallback: false }) => {
      if (ttsServerCache.size > 240) {
        const firstKey = ttsServerCache.keys().next().value;
        if (firstKey) ttsServerCache.delete(firstKey);
      }
      ttsServerCache.set(cacheKey, entry);
      try {
        fs.writeFileSync(diskCachePath, JSON.stringify(entry), 'utf-8');
      } catch {
        // ignore disk write errors
      }
      return entry;
    };

    const baseEmotionStyle = EMOTION_STYLES[emotion] || EMOTION_STYLES.neutral;
    const paceInstruction =
      speedHint === 'slow'
        ? ' Speak gently, deliberately, and unhurriedly with warm pauses.'
        : speedHint === 'fast'
          ? ' Speak briskly and energetically while keeping crisp natural diction.'
          : '';
    const style = hasCustomVoice
      ? `${rawProfile!.voiceDesignPrompt!.trim()} Delivery emotion: ${baseEmotionStyle}${paceInstruction}`
      : `${baseEmotionStyle}${paceInstruction}`;

    // Tier 1 (Unified Primary): Ultra-human Gemini Live 24kHz PCM voice (consistent single speaker across all sentences & bursts)
    if (liveAi && Date.now() >= (modelCooldownUntil['gemini-4-live'] || 0)) {
      try {
        const liveWav = await synthesizeBanglaWithLiveApi(
          normalizedText,
          voice,
          emotion,
          speedHint,
          rawProfile?.voiceDesignPrompt
        );
        if (liveWav.length > 44) {
          const payload = saveNaturalCache({
            audioBase64: liveWav.toString('base64'),
            mimeType: 'audio/wav',
            isFallback: false,
          });
          res.json(payload);
          return;
        }
      } catch (liveErr) {
        applyCooldownFromError('gemini-4-live', liveErr);
      }
    }

    // Tier 2 (Backup): Gemini 3.8 Flash TTS with locked same speaker voice
    if (audioAi && Date.now() >= (modelCooldownUntil['gemini-3.8-flash-tts'] || 0)) {
      const ttsChunks = splitTextIntoTtsChunks(normalizedText, 260);
      try {
        const wavBuffers = await Promise.all(
          ttsChunks.map(async (chunkText) => {
            const spokenChunk = humanizeBanglaForGeminiTts(chunkText, emotion);
            const interaction = await withTimeout(
              audioAi.interactions.create({
                model: 'gemini-3.8-flash-tts',
                input: [
                  {
                    type: 'text',
                    text: spokenChunk,
                    annotations: [
                      {
                        type: 'speech_metadata',
                        style,
                      },
                    ],
                  },
                ],
                response_format: { type: 'audio' },
                generation_config: {
                  speech_config: [
                    {
                      language: 'bn-BD',
                      voice,
                    },
                  ],
                },
                store: false,
              }),
              5500,
              'gemini-3.8-flash-tts timeout'
            );

            const chunkAudioData = interaction.output_audio?.data;
            if (!chunkAudioData) {
              throw new Error('gemini-3.8-flash-tts empty audio');
            }
            return Buffer.from(chunkAudioData, 'base64');
          })
        );

        if (wavBuffers.length > 0) {
          const mergedWav = mergeServerWavBuffers(wavBuffers);
          const payload = saveNaturalCache({
            audioBase64: mergedWav.toString('base64'),
            mimeType: 'audio/wav',
            isFallback: false,
          });
          res.json(payload);
          return;
        }
      } catch (err) {
        applyCooldownFromError('gemini-3.8-flash-tts', err);
      }
    }

    // Tier 3: Transient last-resort backup (NEVER cached so next call immediately uses flagship human voice)
    try {
      const mp3Buffer = await synthesizeFallbackBanglaMp3(text);
      res.json({
        audioBase64: mp3Buffer.toString('base64'),
        mimeType: 'audio/mpeg',
        isFallback: true,
      });
    } catch (fallbackErr) {
      const msg = fallbackErr instanceof Error ? fallbackErr.message : 'TTS fallback error';
      res.status(500).json({ error: `ভয়েস তৈরি ব্যর্থ: ${msg}` });
    }
  });

  // Generate 2-3 minute emotional Bangla story (Hook -> Twist -> Sikkha) + auto Title, Caption, Hashtags
  app.post('/api/generate-story', async (req, res) => {
    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const durationSec = Math.min(180, Math.max(120, Number(req.body?.durationSec || 150)));

    if (!rawTopic) {
      res.status(400).json({ error: 'দয়া করে একটি গল্পের টপিক লিখুন।' });
      return;
    }

    if (!ai) {
      res.json(buildLocalFallbackStory(rawTopic));
      return;
    }

    const variationSeed = `#${Date.now()}-${Math.floor(Math.random() * 99999)}`;
    const preferredRegion =
      BANGLADESH_REGIONS[Math.floor(Math.random() * BANGLADESH_REGIONS.length)];
    const storyModels = ['gemini-3.5-flash-lite', 'gemini-helium'];

    for (const modelName of storyModels) {
      if (Date.now() < (modelCooldownUntil[modelName] || 0)) {
        continue;
      }
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: modelName,
            store: false,
            generation_config: { thinking_level: 'low' },
            system_instruction:
              'You are an elite Bangladeshi viral short-drama & YouTube storytelling writer (think crisp conversational Dhaka street-realism meets emotional cinema pacing). ' +
              'Write 10 to 11 razor-sharp, fast-paced spoken Bangla segments (~24 to 35 words EACH, ~300 words total) so every 10-12 seconds triggers a brand-new visual scene & beat. ' +
              'STRICT QUALITY RULES: ' +
              '1) ZERO BOOKISH ESSAY TONE & ZERO CLICHÉS: NEVER use stiff textbook narration or open with "একটা কথা কি জানেন?", "আজ এক গল্প বলব". Open IMMEDIATELY inside a shocking spoken quote, urgent crisis, ticking timer, or gripping confrontation! ' +
              '2) PUNCHY CONVERSATIONAL BANGLA DIALOGUE: Use crisp everyday spoken Bangladeshi phrasing and direct quotes ("...") with emotional weight in almost every scene, plus tangible props (টাকা, ফোন, অ্যাম্বুলেন্স, দোকানের চাবি, বৃষ্টির রাত, সিসিটিভি, বিকাশ মেসেজ). ' +
              '3) HIGH-RETENTION 10-BEAT ARC: ' +
              '- Segment 1 ("hook"): Instant 4-second spoken/visual shock hook. ' +
              '- Segments 2-4 ("story"): Named believable characters, concrete hustle, warm family bond that raises stakes fast. ' +
              '- Segments 5-7 ("twist"): Sudden betrayal, hidden truth exposed, or rock-bottom turning point with raw emotional tension. ' +
              '- Segments 8-10/11 ("lesson"): Smart earned comeback, emotional payoff, and a punchy 1-sentence take-home moral. ' +
              '4) VARY SCENE SETTINGS: Cycle cleanly across all 10 sceneIndex values (0=market/shop, 1=studio/mic, 2=river sunset, 3=desk/work, 4=rainy road, 5=late night lamp, 6=morning crowd, 7=mother/home, 8=proud business victory, 9=golden sunrise) so back-to-back segments look completely different! ' +
              'Use ONLY emotion values: "happy", "sad", "angry", "news", "romantic".',
            input: `Topic: "${rawTopic}"\nVariation Seed: ${variationSeed} (100% original characters, dialogue & plot twist).\nSetting Anchor: ${preferredRegion.city} ${preferredRegion.river} অঞ্চল বা বাস্তব বাংলাদেশি পরিবেশ।\nTarget Duration: ${durationSec} seconds across 10-11 brisk high-retention beats.\nDeliver razor-sharp spoken Bangla storytelling (NO stiff literary essays), magnetic Title, 2-3 line Bangla Caption, and 8-10 Hashtags including #Bangladesh #BanglaGolpo #EmotionalStory #Entirebazar #ViralVideo #FacebookReels.`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  title: {
                    type: 'string',
                    description: '1 magnetic curiosity-driven viral Bangla video title.',
                  },
                  caption: {
                    type: 'string',
                    description:
                      '2-3 line emotional Bangla Facebook caption inviting viewers to share their verdict in comments.',
                  },
                  hashtags: {
                    type: 'array',
                    items: { type: 'string' },
                    description:
                      '8 to 10 viral hashtags starting with # including #Bangladesh, #BanglaGolpo, #EmotionalStory, #Entirebazar, #ViralVideo, #FacebookReels.',
                  },
                  segments: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        phase: {
                          type: 'string',
                          enum: ['hook', 'story', 'twist', 'lesson'],
                        },
                        emotion: {
                          type: 'string',
                          enum: ['happy', 'sad', 'angry', 'news', 'romantic'],
                        },
                        sceneIndex: {
                          type: 'integer',
                        },
                        text: {
                          type: 'string',
                          description: '24-35 words of punchy, natural spoken Bangladeshi storytelling with vivid dialogue quotes & brisk scene beats.',
                        },
                      },
                      required: ['phase', 'emotion', 'sceneIndex', 'text'],
                    },
                  },
                },
                required: ['title', 'caption', 'hashtags', 'segments'],
              },
            },
          }),
          15500,
          `${modelName} story timeout`
        );

        const rawJson = interaction.output_text?.trim();
        if (rawJson) {
          const parsed = JSON.parse(rawJson);
          if (Array.isArray(parsed?.segments) && parsed.segments.length > 0) {
            res.json(parsed);
            return;
          }
        }
      } catch (err) {
        applyCooldownFromError(modelName, err);
      }
    }

    // Fallback story with multi-plot rotation so video generation never stalls or repeats one fixed plot
    res.json(buildLocalFallbackStory(rawTopic));
  });

  // Connect Facebook Page by Token (calls v19.0 /me/accounts with fallback to /me for Page Tokens)
  app.post('/api/facebook/connect', async (req, res) => {
    const token = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    if (!token) {
      res.status(400).json({ error: 'আগে [ Page Access Token ] বক্সে আপনার Token বসান।' });
      return;
    }

    try {
      const accountsRes = await fetch(
        `https://graph.facebook.com/v19.0/me/accounts?access_token=${encodeURIComponent(token)}`
      );
      const accountsData = await safeParseFetchJson<{
        data?: Array<{ id?: string; name?: string; access_token?: string }>;
        error?: { message?: string };
      }>(accountsRes, 'Facebook Graph API');

      if (accountsRes.ok && Array.isArray(accountsData.data) && accountsData.data.length > 0) {
        const pages = accountsData.data.filter((p) => p.id && p.name);
        if (pages.length > 0) {
          const preferred =
            pages.find((p) => p.name?.toLowerCase().includes('entirebazar')) || pages[0];
          res.json({
            pageId: preferred.id!,
            pageName: preferred.name!,
            pageAccessToken: preferred.access_token || token,
          });
          return;
        }
      }

      if (accountsData.error?.message?.toLowerCase().includes('page')) {
        const meRes = await fetch(
          `https://graph.facebook.com/v19.0/me?fields=id,name&access_token=${encodeURIComponent(token)}`
        );
        const meData = await safeParseFetchJson<{
          id?: string;
          name?: string;
          error?: { message?: string };
        }>(meRes, 'Facebook Page Info');
        if (meRes.ok && meData.id && meData.name) {
          res.json({
            pageId: meData.id,
            pageName: meData.name,
            pageAccessToken: token,
          });
          return;
        }
        res.status(400).json({ error: meData.error?.message || 'Facebook Page তথ্য পাওয়া যায়নি।' });
        return;
      }

      res.status(400).json({
        error:
          accountsData.error?.message ||
          'এই Token দিয়ে কোনো Facebook Page পাওয়া যায়নি। Token এবং pages_manage_posts permission যাচাই করুন।',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Facebook connection failed';
      res.status(502).json({ error: `Facebook-এ সংযোগ করা যায়নি: ${msg}` });
    }
  });

  // Receive 4MB video chunks so large 2-3 minute videos bypass Cloud Run 32MB request limits cleanly
  app.post(
    '/api/upload-chunk',
    express.raw({ type: 'application/octet-stream', limit: '12mb' }),
    (req, res) => {
      const uploadId =
        typeof req.headers['x-upload-id'] === 'string' ? req.headers['x-upload-id'].trim() : '';
      const chunkIndex = Number(req.headers['x-chunk-index'] ?? 0);
      const targetPath = getSafeUploadPath(uploadId);

      if (!targetPath) {
        res.status(400).json({ error: 'সঠিক uploadId পাওয়া যায়নি।' });
        return;
      }

      const chunkBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (chunkBuf.length === 0) {
        res.status(400).json({ error: 'ভিডিও চাঙ্ক খালি রয়েছে।' });
        return;
      }

      try {
        if (chunkIndex === 0) {
          fs.writeFileSync(targetPath, chunkBuf);
        } else {
          fs.appendFileSync(targetPath, chunkBuf);
        }
        const stat = fs.statSync(targetPath);
        res.json({ ok: true, uploadId, chunkIndex, totalBytes: stat.size });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Chunk write error';
        res.status(500).json({ error: `ভিডিও অংশ সেভ করা যায়নি: ${msg}` });
      }
    }
  );

  // Server-side proxy for publishing Reels (9:16) or Page Video (16:9) without browser CORS or 32MB limits
  app.post(
    '/api/facebook/publish',
    express.raw({ type: 'application/octet-stream', limit: '220mb' }),
    async (req, res) => {
      const isJsonBody = Boolean(
        req.headers['content-type']?.includes('application/json') &&
          req.body &&
          typeof req.body === 'object' &&
          !Buffer.isBuffer(req.body)
      );

      let accessToken = '';
      let uploadIdToCleanup = '';
      let meta: {
        expectedSize?: number;
        durationSec?: number;
        pageId?: string;
        aspectRatio?: string;
        extension?: string;
        title?: string;
        description?: string;
        hashtags?: string;
      } = {};
      let videoBuffer: Buffer = Buffer.alloc(0);

      if (isJsonBody) {
        const body = req.body as typeof meta & {
          uploadId?: string;
          accessToken?: string;
        };
        accessToken = typeof body.accessToken === 'string' ? body.accessToken.trim() : '';
        meta = body;
        const uploadPath =
          typeof body.uploadId === 'string' ? getSafeUploadPath(body.uploadId.trim()) : null;
        if (!uploadPath || !fs.existsSync(uploadPath)) {
          res.status(400).json({ error: 'আপলোড করা ভিডিও ফাইল পাওয়া যায়নি। আবার চেষ্টা করুন।' });
          return;
        }
        uploadIdToCleanup = body.uploadId!.trim();
        videoBuffer = fs.readFileSync(uploadPath);
      } else {
        accessToken =
          typeof req.headers['x-fb-token'] === 'string' ? req.headers['x-fb-token'].trim() : '';
        const rawMetaHeader =
          typeof req.headers['x-fb-meta'] === 'string' ? req.headers['x-fb-meta'] : '';

        if (!accessToken || !rawMetaHeader) {
          res.status(400).json({ error: 'Facebook Token বা ভিডিও মেটাডেটা পাওয়া যায়নি।' });
          return;
        }

        try {
          meta = JSON.parse(Buffer.from(rawMetaHeader, 'base64').toString('utf-8'));
        } catch {
          res.status(400).json({ error: 'ভিডিও মেটাডেটা ফরম্যাট সঠিক নয়।' });
          return;
        }
        videoBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      }

      if (!accessToken) {
        cleanupChunkedUpload(uploadIdToCleanup);
        res.status(400).json({ error: 'Facebook Access Token পাওয়া যায়নি।' });
        return;
      }

      const pageId = typeof meta.pageId === 'string' ? meta.pageId.trim() : '';
      if (!/^\d+$/.test(pageId)) {
        cleanupChunkedUpload(uploadIdToCleanup);
        res.status(400).json({ error: 'সঠিক Facebook Page ID পাওয়া যায়নি।' });
        return;
      }

      if (videoBuffer.length === 0) {
        cleanupChunkedUpload(uploadIdToCleanup);
        res.status(400).json({ error: 'ভিডিও ডেটা খালি রয়েছে।' });
        return;
      }

      if (
        typeof meta.expectedSize === 'number' &&
        meta.expectedSize > 0 &&
        videoBuffer.length !== meta.expectedSize
      ) {
        cleanupChunkedUpload(uploadIdToCleanup);
        res.status(400).json({
          error: `সম্পূর্ণ ভিডিও সার্ভারে পৌঁছায়নি (${videoBuffer.length}/${meta.expectedSize} bytes)। আবার আপলোড করুন।`,
        });
        return;
      }

      const title = (meta.title || 'Bangla Voice Story').slice(0, 250);
      const description = meta.description || '';
      const hashtags = meta.hashtags || '';
      const fullCaption = `${title}\n\n${description}\n\n${hashtags}`.trim();
      const extension = meta.extension === 'mp4' ? 'mp4' : 'webm';
      const isReels = meta.aspectRatio === '9:16';
      const videoDurationSec = Number(meta.durationSec || 0);

      const uploadAsStandardPageVideo = async () => {
        const mime = extension === 'mp4' ? 'video/mp4' : 'video/webm';

        // Use Meta's chunked resumable upload for >8MB full-length videos so uploads never truncate or time out
        if (videoBuffer.length > 8 * 1024 * 1024) {
          try {
            const startForm = new URLSearchParams({
              upload_phase: 'start',
              file_size: String(videoBuffer.length),
              access_token: accessToken,
            });
            const startRes = await fetch(
              `https://graph-video.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`,
              { method: 'POST', body: startForm }
            );
            const startJson = await safeParseFetchJson<{
              upload_session_id?: string;
              video_id?: string;
              start_offset?: string;
              end_offset?: string;
              error?: { message?: string };
            }>(startRes, 'Facebook Resumable Start');

            if (startRes.ok && startJson.upload_session_id) {
              let startOffset = Number(startJson.start_offset || 0);
              let endOffset = Number(
                startJson.end_offset || Math.min(videoBuffer.length, 4 * 1024 * 1024)
              );

              while (startOffset < videoBuffer.length) {
                const sliceEnd = Math.min(
                  videoBuffer.length,
                  Math.max(startOffset + 1, endOffset || startOffset + 4 * 1024 * 1024)
                );
                const chunkForm = new FormData();
                chunkForm.append('upload_phase', 'transfer');
                chunkForm.append('upload_session_id', startJson.upload_session_id);
                chunkForm.append('start_offset', String(startOffset));
                chunkForm.append(
                  'video_file_chunk',
                  new Blob([new Uint8Array(videoBuffer.subarray(startOffset, sliceEnd))], {
                    type: mime,
                  }),
                  `chunk-${startOffset}.${extension}`
                );
                chunkForm.append('access_token', accessToken);

                const transferRes = await fetch(
                  `https://graph-video.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`,
                  { method: 'POST', body: chunkForm }
                );
                const transferJson = await safeParseFetchJson<{
                  start_offset?: string;
                  end_offset?: string;
                  error?: { message?: string };
                }>(transferRes, 'Facebook Resumable Transfer');

                if (!transferRes.ok) {
                  throw new Error(transferJson.error?.message || 'Chunk transfer failed');
                }
                const nextStart = Number(transferJson.start_offset || sliceEnd);
                const nextEnd = Number(transferJson.end_offset || nextStart + 4 * 1024 * 1024);
                if (nextStart <= startOffset) {
                  startOffset = sliceEnd;
                  endOffset = startOffset + 4 * 1024 * 1024;
                } else {
                  startOffset = nextStart;
                  endOffset = nextEnd;
                }
              }

              const finishForm = new URLSearchParams({
                upload_phase: 'finish',
                upload_session_id: startJson.upload_session_id,
                title,
                description: fullCaption,
                access_token: accessToken,
              });
              const finishRes = await fetch(
                `https://graph-video.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`,
                { method: 'POST', body: finishForm }
              );
              const finishJson = await safeParseFetchJson<{
                success?: boolean;
                error?: { message?: string };
              }>(finishRes, 'Facebook Resumable Finish');

              if (finishRes.ok && finishJson.success && startJson.video_id) {
                return {
                  ok: true,
                  videoId: startJson.video_id,
                  postUrl: `https://www.facebook.com/${pageId}/videos/${startJson.video_id}`,
                  message: 'Posted Successfully ✅',
                };
              }
            }
          } catch {
            // Fall back cleanly to standard multipart upload below
          }
        }

        const formData = new FormData();
        formData.append(
          'source',
          new Blob([new Uint8Array(videoBuffer)], { type: mime }),
          `bangla-voice-video.${extension}`
        );
        formData.append('title', title);
        formData.append('description', fullCaption);
        formData.append('access_token', accessToken);

        const videoRes = await fetch(
          `https://graph-video.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`,
          {
            method: 'POST',
            body: formData,
          }
        );

        const videoData = await safeParseFetchJson<{
          id?: string;
          error?: { message?: string };
        }>(videoRes, 'Facebook Video Upload');

        if (!videoRes.ok || !videoData.id) {
          throw new Error(
            videoData.error?.message || `Meta Graph API Error (HTTP ${videoRes.status})`
          );
        }

        return {
          ok: true,
          videoId: videoData.id,
          postUrl: `https://www.facebook.com/${pageId}/videos/${videoData.id}`,
          message: 'Posted Successfully ✅',
        };
      };

      try {
        // Meta Reels strictly caps at 90s; route longer 2-3 minute videos directly to full Page Video so nothing gets truncated
        if (isReels && (videoDurationSec <= 0 || videoDurationSec <= 88)) {
          try {
            const startParams = new URLSearchParams({
              upload_phase: 'start',
              access_token: accessToken,
            });
            const startRes = await fetch(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/video_reels`,
              { method: 'POST', body: startParams }
            );
            const startData = await safeParseFetchJson<{
              video_id?: string;
              upload_url?: string;
              error?: { message?: string };
            }>(startRes, 'Facebook Reels Start');

            if (!startRes.ok || !startData.video_id || !startData.upload_url) {
              throw new Error(
                startData.error?.message || `Reels Start Error (HTTP ${startRes.status})`
              );
            }

            const parsedUploadUrl = new URL(startData.upload_url);
            if (!parsedUploadUrl.hostname.endsWith('.facebook.com')) {
              throw new Error('অবৈধ আপলোড URL পাওয়া গেছে।');
            }

            const uploadRes = await fetch(parsedUploadUrl.toString(), {
              method: 'POST',
              headers: {
                Authorization: `OAuth ${accessToken}`,
                offset: '0',
                file_size: String(videoBuffer.length),
                'Content-Type': 'application/octet-stream',
              },
              body: new Uint8Array(videoBuffer),
            });

            if (!uploadRes.ok) {
              const errText = await uploadRes.text();
              throw new Error(errText || `Reels binary upload failed (${uploadRes.status})`);
            }

            const finishParams = new URLSearchParams({
              upload_phase: 'finish',
              video_id: startData.video_id,
              video_state: 'PUBLISHED',
              description: fullCaption,
              title,
              access_token: accessToken,
            });

            const finishRes = await fetch(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/video_reels`,
              { method: 'POST', body: finishParams }
            );
            const finishData = await safeParseFetchJson<{
              success?: boolean;
              error?: { message?: string };
            }>(finishRes, 'Facebook Reels Publish');

            if (!finishRes.ok || !finishData.success) {
              throw new Error(
                finishData.error?.message || 'Reels পাবলিশ স্টেপ সম্পন্ন হয়নি।'
              );
            }

            res.json({
              ok: true,
              videoId: startData.video_id,
              postUrl: `https://www.facebook.com/reel/${startData.video_id}`,
              message: 'Posted Successfully ✅',
            });
            return;
          } catch {
            // If Reels API rejects format (e.g. WebM container), fall back automatically to Page Video endpoint
            const fallbackResult = await uploadAsStandardPageVideo();
            res.json(fallbackResult);
            return;
          }
        }

        const result = await uploadAsStandardPageVideo();
        res.json(result);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Facebook আপলোড ব্যর্থ হয়েছে।';
        res.status(502).json({ ok: false, error: msg });
      } finally {
        cleanupChunkedUpload(uploadIdToCleanup);
      }
    }
  );

  async function resolveFacebookPage(rawToken: string): Promise<{
    pageId: string;
    pageName: string;
    pageAccessToken: string;
  }> {
    const accountsRes = await fetch(
      `https://graph.facebook.com/v19.0/me/accounts?access_token=${encodeURIComponent(rawToken)}`
    );
    const accountsData = await safeParseFetchJson<{
      data?: Array<{ id?: string; name?: string; access_token?: string }>;
      error?: { message?: string };
    }>(accountsRes, 'Facebook Graph API');

    if (accountsRes.ok && Array.isArray(accountsData.data) && accountsData.data.length > 0) {
      const pages = accountsData.data.filter((p) => p.id && p.name);
      if (pages.length > 0) {
        const preferred =
          pages.find((p) => p.name?.toLowerCase().includes('entirebazar')) || pages[0];
        return {
          pageId: preferred.id!,
          pageName: preferred.name!,
          pageAccessToken: preferred.access_token || rawToken,
        };
      }
    }

    const meRes = await fetch(
      `https://graph.facebook.com/v19.0/me?fields=id,name&access_token=${encodeURIComponent(rawToken)}`
    );
    const meData = await safeParseFetchJson<{
      id?: string;
      name?: string;
      error?: { message?: string };
    }>(meRes, 'Facebook Page Info');
    if (meRes.ok && meData.id && meData.name) {
      return {
        pageId: meData.id,
        pageName: meData.name,
        pageAccessToken: rawToken,
      };
    }

    throw new Error(
      accountsData.error?.message ||
        meData.error?.message ||
        'Token দিয়ে Facebook Page পাওয়া যায়নি।'
    );
  }

  // Dashboard + Comment Sequel Extractor from Meta Graph API
  app.post('/api/facebook/dashboard', async (req, res) => {
    const accessToken =
      typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
    if (!accessToken) {
      res.status(400).json({ error: 'ড্যাশবোর্ড ডেটা আনতে Facebook Page Token দিন।' });
      return;
    }

    try {
      const page = await resolveFacebookPage(accessToken);
      const fields = [
        'id',
        'title',
        'description',
        'views',
        'likes.summary(true)',
        'comments.summary(true)',
        'comments.limit(10){id,message,from,created_time}',
        'permalink_url',
        'created_time',
      ].join(',');

      const videosRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          page.pageId
        )}/videos?fields=${encodeURIComponent(fields)}&limit=25&access_token=${encodeURIComponent(
          page.pageAccessToken
        )}`
      );
      const videosJson = await safeParseFetchJson<{
        data?: Array<{
          id: string;
          title?: string;
          description?: string;
          views?: number;
          likes?: { summary?: { total_count?: number } };
          comments?: {
            summary?: { total_count?: number };
            data?: Array<{
              id?: string;
              message?: string;
              from?: { name?: string };
              created_time?: string;
            }>;
          };
          permalink_url?: string;
          created_time?: string;
        }>;
        error?: { message?: string };
      }>(videosRes, 'Facebook Videos API');

      if (!videosRes.ok) {
        res.status(400).json({
          error: videosJson.error?.message || 'Facebook Page ভিডিও তথ্য আনা যায়নি।',
        });
        return;
      }

      const rawVideos = videosJson.data || [];
      let totalViews = 0;
      let totalLikes = 0;

      const sequelRegex =
        /part\s*2|part-2|porer\s*porbo|porer\s*golpo|next\s*(part|episode)?|পার্ট\s*[২2]|পরের\s*পর্ব|পরের\s*অংশ|পরের\s*গল্প|আরো\s*চাই/i;

      const sequelComments: Array<{
        id: string;
        videoId: string;
        videoTitle: string;
        authorName: string;
        message: string;
        createdTime: string;
        isSequelRequest: boolean;
      }> = [];

      const formattedVideos = rawVideos.map((v) => {
        const views = Number(v.views || 0);
        const likes = Number(v.likes?.summary?.total_count || 0);
        const commentCount = Number(v.comments?.summary?.total_count || 0);
        totalViews += views;
        totalLikes += likes;

        const videoTitle =
          v.title?.trim() ||
          (v.description ? v.description.split('\n')[0].slice(0, 70) : `Video ${v.id}`);

        for (const c of v.comments?.data || []) {
          if (!c.message?.trim()) continue;
          sequelComments.push({
            id: c.id || `${v.id}-${Math.random()}`,
            videoId: v.id,
            videoTitle,
            authorName: c.from?.name || 'Facebook Viewer',
            message: c.message.trim(),
            createdTime: c.created_time || v.created_time || '',
            isSequelRequest: sequelRegex.test(c.message),
          });
        }

        return {
          id: v.id,
          title: videoTitle,
          views,
          likes,
          comments: commentCount,
          permalinkUrl: v.permalink_url
            ? v.permalink_url.startsWith('http')
              ? v.permalink_url
              : `https://www.facebook.com${v.permalink_url}`
            : `https://www.facebook.com/${page.pageId}/videos/${v.id}`,
          createdTime: v.created_time || '',
        };
      });

      const sortedByViews = [...formattedVideos].sort((a, b) => b.views - a.views);
      const mostViralVideo = sortedByViews[0] || null;
      sequelComments.sort((a, b) => Number(b.isSequelRequest) - Number(a.isSequelRequest));

      res.json({
        pageId: page.pageId,
        pageName: page.pageName,
        totalVideos: formattedVideos.length,
        totalViews,
        totalLikes,
        mostViralVideo,
        videos: formattedVideos.slice(0, 10),
        sequelComments: sequelComments.slice(0, 20),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Dashboard load failed';
      res.status(502).json({ error: msg });
    }
  });

  // Special Creative Modes: Viral Topic, Product Ad, Double Voice Natok, Jhogra Roast, Comment Part-2
  app.post('/api/generate-special-video', async (req, res) => {
    type SpecialMode = 'viral' | 'product_ad' | 'natok' | 'jhogra' | 'part2';
    const mode = (['viral', 'product_ad', 'natok', 'jhogra', 'part2'].includes(req.body?.mode)
      ? req.body.mode
      : 'viral') as SpecialMode;

    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const productName =
      typeof req.body?.productName === 'string' && req.body.productName.trim()
        ? req.body.productName.trim()
        : 'প্রিমিয়াম কটন শার্ট';
    const productPrice =
      typeof req.body?.productPrice === 'string' && req.body.productPrice.trim()
        ? req.body.productPrice.trim()
        : '৫০০ টাকা';
    const originalTitle =
      typeof req.body?.originalTitle === 'string' ? req.body.originalTitle.trim() : '';
    const commentText =
      typeof req.body?.commentText === 'string' ? req.body.commentText.trim() : '';
    const midAdRaw = req.body?.midAd as
      | { enabled?: boolean; productName?: string; productPrice?: string }
      | undefined;
    const midAdEnabled = Boolean(midAdRaw?.enabled) && mode !== 'product_ad';
    const midProduct = midAdRaw?.productName?.trim() || 'প্রিমিয়াম শার্ট';
    const midPrice = midAdRaw?.productPrice?.trim() || '৫০০ টাকা';

    const buildFallbackSpecial = () => {
      const reg = BANGLADESH_REGIONS[Math.floor(Math.random() * BANGLADESH_REGIONS.length)];
      const trendingPool = [
        'রাতের শহরে এক রিকশাওয়ালার সততা বদলে দিল কোটিপতির জীবন',
        'সিলেটের চা বাগানের পাশে অসহায় মায়ের ছেলের বিশ্বজয়',
        'চট্টগ্রামের রাস্তায় ২০ টাকার খাবার বিক্রি করে আজ ৩ রেস্টুরেন্টের মালিক',
        'পাবনার এক ছোট্ট তরুণ উদ্যোক্তার শূন্য থেকে কোটিপতি হওয়ার গল্প',
      ];
      const chosenTopic =
        rawTopic || trendingPool[Math.floor(Math.random() * trendingPool.length)];

      const midAdLine = `আরে বন্ধু, তোমার গায়ে এই ${midProduct} টা তো দারুণ মানিয়েছে! কোথা থেকে নিলে? আরে এই ${midProduct} টা তো Entirebazar থেকে নিসি, মাত্র ${midPrice}, দেশের সেরা দামে!`;

      if (mode === 'product_ad') {
        return {
          mode,
          topicUsed: `${productName} - ${productPrice}`,
          title: `🔥 অফার! অফার! মাত্র ${productPrice}য় ${productName} — Entirebazar ধামাকা!`,
          caption: `অফার! অফার! দেশের সেরা দামে সেরা কোয়ালিটির ${productName} পাচ্ছেন মাত্র ${productPrice}য়!\nস্টক শেষ হওয়ার আগেই এখনি কমেন্ট বা ইনবক্সে অর্ডার করুন!`,
          hashtags:
            '#Entirebazar #Offer #BanglaShopping #OnlineShopBD #Bangladesh #TrendingProduct #ReelsOffer #ViralAd',
          thumbnailHeadline: `অফার! মাত্র ${productPrice}`,
          segments: [
            {
              phase: 'hook',
              speaker: 'male',
              speakerLabel: 'অ্যাড হোস্ট',
              emotion: 'happy',
              sceneIndex: 0,
              sfx: 'whoosh',
              text: `অফার! অফার! অপেক্ষার দিন শেষ! বাংলাদেশের সেরা দামে Entirebazar নিয়ে এলো অসাধারণ ${productName}!`,
            },
            {
              phase: 'story',
              speaker: 'female',
              speakerLabel: 'কো-হোস্ট',
              emotion: 'happy',
              sceneIndex: 8,
              sfx: 'none',
              text: `অসাধারণ ফিনিশিং, আরামদায়ক মান আর একদম প্রিমিয়াম ডিজাইন—যা এক দেখাতেই সবার মন জয় করে নেবে!`,
            },
            {
              phase: 'twist',
              speaker: 'male',
              speakerLabel: 'অ্যাড হোস্ট',
              emotion: 'news',
              sceneIndex: 0,
              sfx: 'rimshot',
              text: `দাম শুনলে বিশ্বাসই হবে না! আজকের স্পেশাল অফারে পাচ্ছেন মাত্র ${productPrice}য়, সারাদেশে দ্রুত হোম ডেলিভারি!`,
            },
            {
              phase: 'lesson',
              speaker: 'female',
              speakerLabel: 'কো-হোস্ট',
              emotion: 'happy',
              sceneIndex: 9,
              sfx: 'none',
              text: `সীমিত সময়ের এই ধামাকা সুযোগ মিস করবেন না! এখনই Entirebazar পেজে মেসেজ করে আপনার ${productName} বুক করুন।`,
            },
          ],
        };
      }

      if (mode === 'natok') {
        const natokTopic = chosenTopic || 'ভালোবাসা ও ত্যাগের গল্প';
        const segments = [
          {
            phase: 'hook',
            speaker: 'male',
            speakerLabel: 'ছেলে',
            emotion: 'sad',
            sceneIndex: 2,
            sfx: 'none',
            text: `তুমি আমাকে ছেড়ে চলে গেলা কেন রাইসা? ${natokTopic} কি আমাদের ভালোবাসার চেয়েও বড় হয়ে গেল?`,
          },
          {
            phase: 'story',
            speaker: 'female',
            speakerLabel: 'মেয়ে',
            emotion: 'romantic',
            sceneIndex: 2,
            sfx: 'none',
            text: `আমি তো তোমার ভালোর জন্যই চুপ করে সরে এসেছিলাম আরিফ, যেন আমার পরিবারের চাপে তোমার স্বপ্ন ভেঙে না যায়।`,
          },
          {
            phase: 'story',
            speaker: 'male',
            speakerLabel: 'ছেলে',
            emotion: 'sad',
            sceneIndex: 4,
            sfx: 'none',
            text: `${reg.city} ওই পুরোনো রাস্তায় আজও একা হাঁটলে মনে হয়, তুমি বুঝি পাশ থেকেই আমাকে ডাকছো।`,
          },
          {
            phase: 'story',
            speaker: 'female',
            speakerLabel: 'মেয়ে',
            emotion: 'sad',
            sceneIndex: 7,
            sfx: 'none',
            text: `প্রতিদিন নামাজের পর তোমার সফলতার জন্য দোয়া করেছি, অথচ এক মুহূর্তের জন্যও তোমাকে ভুলে থাকতে পারিনি।`,
          },
          ...(midAdEnabled
            ? [
                {
                  phase: 'story',
                  speaker: 'male',
                  speakerLabel: 'ছেলে',
                  emotion: 'happy',
                  sceneIndex: 0,
                  sfx: 'whoosh',
                  text: midAdLine,
                },
              ]
            : []),
          {
            phase: 'twist',
            speaker: 'male',
            speakerLabel: 'ছেলে',
            emotion: 'angry',
            sceneIndex: 6,
            sfx: 'none',
            text: `কিন্তু আমাকে একটা বার সত্যি কথা বললেই পারতে! টাকার অভাবে কি সত্যিকারের ভালোবাসা কখনো থেমে থাকে?`,
          },
          {
            phase: 'twist',
            speaker: 'female',
            speakerLabel: 'মেয়ে',
            emotion: 'sad',
            sceneIndex: 5,
            sfx: 'none',
            text: `আজ দুই বছর পর দেখো—তুমি নিজের পরিশ্রমে বড় মানুষ হয়েছো, এটাই আমার জীবনের সবচেয়ে বড় পাওয়া ছিল।`,
          },
          {
            phase: 'lesson',
            speaker: 'male',
            speakerLabel: 'ছেলে',
            emotion: 'romantic',
            sceneIndex: 9,
            sfx: 'none',
            text: `তাহলে আর দেরি কেন? আজ থেকে আমাদের নতুন অধ্যায় শুরু হোক—সততা আর বিশ্বাসের বন্ধনে সব বাধা জয় করা যায়।`,
          },
        ];

        return {
          mode,
          topicUsed: natokTopic,
          title: `🎭 "${natokTopic}" — ছেলে ও মেয়ের আবেগঘন বাংলা নাটক`,
          caption: `শেষ দৃশ্যে চোখে পানি চলে আসবে...\nআপনার জীবনের ভালোবাসার মানুষটির কথা মনে পড়লে কমেন্টে একটি ❤️ দিয়ে যান!`,
          hashtags:
            '#BanglaNatok #RomanticNatok #EmotionalStory #EntireCreator #Entirebazar #Bangladesh #FacebookReels #ViralNatok',
          thumbnailHeadline: 'শেষ পর্যন্ত দেখুন 😢',
          segments,
        };
      }

      if (mode === 'jhogra') {
        const jhograTopic = chosenTopic || 'Pabnar chele vs Dhakar chele';
        const isSasuri = /sasuri|bouma|শাশুড়ি|বউমা/i.test(jhograTopic);
        const isDokandar = /dokandar|customer|দোকানদার|কাস্টমার/i.test(jhograTopic);
        const labelA = isSasuri ? 'শাশুড়ি' : isDokandar ? 'দোকানদার' : 'ঢাকার ছেলে';
        const labelB = isSasuri ? 'বউমা' : isDokandar ? 'কাস্টমার' : 'পাবনার ছেলে';

        const segments = [
          {
            phase: 'hook',
            speaker: 'male',
            speakerLabel: labelA,
            emotion: 'angry',
            sceneIndex: 6,
            sfx: 'horn',
            text: `এই মিয়া! রাস্তায় হাঁটার সময় চোখ কি পকেটে রেখে আসো নাকি? একদম আমার নতুন জুতোর ওপর পা দিয়ে দিলে!`,
          },
          {
            phase: 'story',
            speaker: 'female',
            speakerLabel: labelB,
            emotion: 'angry',
            sceneIndex: 6,
            sfx: 'boing',
            text: `ওরে বাবা! জুতোর দাম কি হীরার চেয়েও বেশি নাকি? আমি তো পাশ দিয়েই যাচ্ছিলাম, তুমিই তো সেলফি তুলতে গিয়ে ধাক্কা খেলে!`,
          },
          {
            phase: 'story',
            speaker: 'male',
            speakerLabel: labelA,
            emotion: 'happy',
            sceneIndex: 0,
            sfx: 'rimshot',
            text: `শোনো, আমরা শহরের মানুষ—সবসময় ফিটফাট থাকি! তোমরা মফস্বল থেকে এসে খালি তর্ক শিখছো নাকি?`,
          },
          {
            phase: 'story',
            speaker: 'female',
            speakerLabel: labelB,
            emotion: 'happy',
            sceneIndex: 0,
            sfx: 'boing',
            text: `হা হা! মফস্বলের মানুষ না থাকলে তোমাদের ডাইনিং টেবিলে টাটকা ইলিশ আর সবজি আসতো কোথা থেকে শুনি?`,
          },
          ...(midAdEnabled
            ? [
                {
                  phase: 'story',
                  speaker: 'male',
                  speakerLabel: labelA,
                  emotion: 'happy',
                  sceneIndex: 0,
                  sfx: 'whoosh',
                  text: midAdLine,
                },
              ]
            : []),
          {
            phase: 'twist',
            speaker: 'male',
            speakerLabel: labelA,
            emotion: 'angry',
            sceneIndex: 8,
            sfx: 'rimshot',
            text: `আরে বাহ, কথার প্যাঁচ তো দেখি দারুণ জানো! তা ঝগড়া করে পেট ভরবে নাকি ভালো এক কাপ চা খাওয়াবে?`,
          },
          {
            phase: 'lesson',
            speaker: 'female',
            speakerLabel: labelB,
            emotion: 'happy',
            sceneIndex: 9,
            sfx: 'boing',
            text: `একদম ঠিক বলেছো! ঝগড়া বাদ, পুরো বাংলাদেশের মানুষই ভাই ভাই—ভালো লাগলে হাসির ইমোজি দিয়ে কমেন্ট করো!`,
          },
        ];

        return {
          mode,
          topicUsed: jhograTopic,
          title: `😂🔥 ${jhograTopic} — ঝগড়া করতে গিয়ে শেষে যা হলো!`,
          caption: `হাসতে হাসতে পেটে খিল ধরে যাবে! আপনি কার দলে—${labelA} নাকি ${labelB}? কমেন্টে ঝড় তুলুন!`,
          hashtags:
            '#BanglaRoast #FunnyJhogra #ComedyVideo #EntireCreator #Entirebazar #Bangladesh #FacebookReels #ViralComedy',
          thumbnailHeadline: `${labelA} VS ${labelB} 😂`,
          segments,
        };
      }

      if (mode === 'part2') {
        const storyBase = buildLocalFallbackStory(originalTitle || chosenTopic);
        const segs = storyBase.segments.map((s, idx) => ({
          ...s,
          speaker: idx % 2 === 1 && idx < 4 ? 'female' : 'male',
          speakerLabel: idx % 2 === 1 && idx < 4 ? 'মা / চরিত্র' : 'কথক',
          sfx: 'none',
        }));
        if (midAdEnabled) {
          segs.splice(4, 0, {
            phase: 'story',
            speaker: 'male',
            speakerLabel: 'কথক',
            emotion: 'happy',
            sceneIndex: 0,
            sfx: 'whoosh',
            text: midAdLine,
          });
        }
        return {
          mode,
          topicUsed: `${originalTitle || chosenTopic} (Part 2)`,
          title: `🔥 পার্ট ২ চলে এলো! ${originalTitle || chosenTopic} — এবার আসল সত্যি ফাঁস!`,
          caption: `Tomader comment er jonno Part 2 chole asche...\n"${commentText || 'Porer porbo chai'}" — আপনাদের অনুরোধেই আজকের পর্ব! শেষ পর্যন্ত দেখে কমেন্টে জানান পার্ট ৩ চান কিনা!`,
          hashtags:
            '#Part2 #PoreroPorbo #BanglaGolpo #EmotionalStory #EntireCreator #Entirebazar #Bangladesh #FacebookReels',
          thumbnailHeadline: 'PART 2 চলে আসছে 🔥',
          segments: segs,
        };
      }

      // Default: Viral Trending Topic mode
      const viralBase = buildLocalFallbackStory(chosenTopic);
      const segs = viralBase.segments.map((s) => ({
        ...s,
        speaker: 'male',
        speakerLabel: 'কথক',
        sfx: 'none',
      }));
      if (midAdEnabled) {
        segs.splice(4, 0, {
          phase: 'story',
          speaker: 'male',
          speakerLabel: 'কথক',
          emotion: 'happy',
          sceneIndex: 0,
          sfx: 'whoosh',
          text: midAdLine,
        });
      }
      return {
        mode,
        topicUsed: chosenTopic,
        title: viralBase.title,
        caption: viralBase.caption,
        hashtags: viralBase.hashtags.join(' '),
        thumbnailHeadline: 'শেষ পর্যন্ত দেখুন 🔥',
        segments: segs,
      };
    };

    if (!ai) {
      res.json(buildFallbackSpecial());
      return;
    }

    const modeInstructions: Record<SpecialMode, string> = {
      viral:
        'First pick a super-engaging trending Bangladeshi viral story topic (vary cities across Bangladesh—Dhaka, Chattogram, Sylhet, Pabna, Rajshahi, Khulna, Barishal, Cumilla). Write 10 crisp, punchy spoken segments (22-34 words each) with Hook (first 4 sec), Fast Escalation, Shocking Twist, and Earned Lesson (Sikkha), using distinct sceneIndex (0-9) on every beat.',
      product_ad:
        `Create a punchy, persuasive 30-second (4 crisp segments, 18-26 words each) Bangla social-media video advertisement for Entirebazar selling "${productName}" at "${productPrice}". Open with "অফার! অফার! দেশের সেরা দামে..." energy, highlight quality + discount + urgency to order.`,
      natok:
        `Write a gripping 10-segment (20-32 words each) Bangla dialogue Natok on "${rawTopic || 'ভালোবাসা ও বাস্তবতা'}". Alternate speaker strictly between "male" (ছেলে) and "female" (মেয়ে) with sharp conversational lines & varied sceneIndex (0-9).`,
      jhogra:
        `Write a hilarious 10-segment (20-30 words each) funny Bangla Jhogra / Roast comedy battle on "${rawTopic || 'Pabnar chele vs Dhakar chele'}". Alternate sharply between "male" and "female" speakers with witty local punchlines and assign sound effects (sfx: "boing", "rimshot", "whoosh", or "horn") on punchlines!`,
      part2:
        `Write an exciting 10-segment Part 2 continuation (22-34 words each) of the story "${originalTitle || rawTopic}". Viewer asked: "${commentText || 'Part 2 chai'}". Reveal hidden truth, shocking twist, and earned climax. Caption MUST begin with "Tomader comment er jonno Part 2 chole asche..."`,
    };

    const adInstruction = midAdEnabled
      ? ` IMPORTANT: Right around segment 4 or 5, seamlessly weave a natural 10-second mid-story line where the character naturally says something like: "আরে এই ${midProduct} টা তো Entirebazar থেকে নিসি, মাত্র ${midPrice}, দেশের সেরা দামে!" so it blends naturally into the story.`
      : '';

    const specialSeed = `#${Date.now()}-${Math.floor(Math.random() * 99999)}`;
    const scriptModels = ['gemini-3.5-flash-lite', 'gemini-helium'];

    for (const modelName of scriptModels) {
      if (Date.now() < (modelCooldownUntil[modelName] || 0)) {
        continue;
      }
      try {
        const interaction = await withTimeout(
          ai.interactions.create({
            model: modelName,
            store: false,
            generation_config: { thinking_level: 'low' },
            system_instruction:
              'You are a top Bangladeshi viral Reels/YouTube drama director, screenwriter, and brand copywriter. ' +
              'Output crisp, natural spoken Unicode Bangla (20-34 words per segment—fast paced, zero stiff essay paragraphs!) with realistic dialogue quotes ("..."), vivid Bangladeshi props, and varied sceneIndex (0-9) per beat. ' +
              'Never open with "একটা কথা কি জানেন?" — start immediately inside gripping action, spoken confrontation, curiosity, or sharp humor. Return strict JSON.',
            input: `Variation Seed: ${specialSeed}\n${modeInstructions[mode]}${adInstruction}\nMake the story/script punchy and fast-paced with memorable named characters, authentic quotes ("..."), varied sceneIndex (0-9), catchy viral Title, engaging 2-3 line Bangla Caption, 8-10 Hashtags (space-separated string), and a 2-4 word Bangla Thumbnail Headline.`,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  topicUsed: { type: 'string' },
                  title: { type: 'string' },
                  caption: { type: 'string' },
                  hashtags: { type: 'string' },
                  thumbnailHeadline: { type: 'string' },
                  segments: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        phase: { type: 'string', enum: ['hook', 'story', 'twist', 'lesson'] },
                        speaker: { type: 'string', enum: ['male', 'female'] },
                        speakerLabel: { type: 'string' },
                        emotion: {
                          type: 'string',
                          enum: ['happy', 'sad', 'angry', 'news', 'romantic'],
                        },
                        sceneIndex: { type: 'integer' },
                        sfx: {
                          type: 'string',
                          enum: ['none', 'boing', 'rimshot', 'whoosh', 'horn'],
                        },
                        text: { type: 'string' },
                      },
                      required: [
                        'phase',
                        'speaker',
                        'speakerLabel',
                        'emotion',
                        'sceneIndex',
                        'sfx',
                        'text',
                      ],
                    },
                  },
                },
                required: [
                  'topicUsed',
                  'title',
                  'caption',
                  'hashtags',
                  'thumbnailHeadline',
                  'segments',
                ],
              },
            },
          }),
          15500,
          `${modelName} special timeout`
        );

        const rawJson = interaction.output_text?.trim();
        if (!rawJson) continue;

        const parsed = JSON.parse(rawJson) as {
          topicUsed?: string;
          title?: string;
          caption?: string;
          hashtags?: string;
          thumbnailHeadline?: string;
          segments?: Array<{
            phase?: string;
            speaker?: string;
            speakerLabel?: string;
            emotion?: string;
            sceneIndex?: number;
            sfx?: string;
            text?: string;
          }>;
        };

        const segments = Array.isArray(parsed.segments) ? parsed.segments : [];
        if (segments.length === 0) continue;

        let caption = parsed.caption?.trim() || '';
        if (mode === 'part2' && !caption.toLowerCase().includes('part 2')) {
          caption = `Tomader comment er jonno Part 2 chole asche...\n${caption}`;
        }

        res.json({
          mode,
          topicUsed: parsed.topicUsed || rawTopic || 'Viral Bangla Story',
          title: parsed.title || 'Bangla Viral Video',
          caption,
          hashtags: parsed.hashtags || '#Bangladesh #BanglaGolpo #Entirebazar #EntireCreator',
          thumbnailHeadline: parsed.thumbnailHeadline || 'শেষ পর্যন্ত দেখুন 🔥',
          segments,
        });
        return;
      } catch (err) {
        applyCooldownFromError(modelName, err);
      }
    }

    res.json(buildFallbackSpecial());
  });

  // One-Click Multi-Platform Video Publisher (Facebook Reels + YouTube Shorts + TikTok)
  app.post(
    '/api/multi-publish',
    express.raw({ type: 'application/octet-stream', limit: '220mb' }),
    async (req, res) => {
      const isJsonBody = Boolean(
        req.headers['content-type']?.includes('application/json') &&
          req.body &&
          typeof req.body === 'object' &&
          !Buffer.isBuffer(req.body)
      );

      let uploadIdToCleanup = '';
      let meta: {
        uploadId?: string;
        expectedSize?: number;
        durationSec?: number;
        platforms?: { facebook?: boolean; youtube?: boolean; tiktok?: boolean };
        tokens?: { facebookToken?: string; youtubeToken?: string; tiktokToken?: string };
        aspectRatio?: string;
        extension?: string;
        title?: string;
        description?: string;
        hashtags?: string;
        thumbBase64?: string;
      };
      let videoBuffer: Buffer;

      if (isJsonBody) {
        meta = req.body as typeof meta;
        const uploadPath =
          typeof meta.uploadId === 'string' ? getSafeUploadPath(meta.uploadId.trim()) : null;
        if (!uploadPath || !fs.existsSync(uploadPath)) {
          res.status(400).json({ error: 'আপলোড করা ভিডিও ফাইল পাওয়া যায়নি। আবার চেষ্টা করুন।' });
          return;
        }
        uploadIdToCleanup = meta.uploadId!.trim();
        videoBuffer = fs.readFileSync(uploadPath);
      } else {
        const payloadBuf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (payloadBuf.length < 8) {
          res.status(400).json({ error: 'ভিডিও পে-লোড সঠিক নয়।' });
          return;
        }

        const metaLen = payloadBuf.readUInt32BE(0);
        if (metaLen <= 0 || 4 + metaLen >= payloadBuf.length) {
          res.status(400).json({ error: 'ভিডিও মেটাডেটা পড়া যায়নি।' });
          return;
        }

        try {
          meta = JSON.parse(payloadBuf.subarray(4, 4 + metaLen).toString('utf-8'));
        } catch {
          res.status(400).json({ error: 'JSON মেটাডেটা ফরম্যাট সঠিক নয়।' });
          return;
        }

        videoBuffer = payloadBuf.subarray(4 + metaLen);
      }

      if (
        typeof meta.expectedSize === 'number' &&
        meta.expectedSize > 0 &&
        videoBuffer.length !== meta.expectedSize
      ) {
        cleanupChunkedUpload(uploadIdToCleanup);
        res.status(400).json({
          error: `সম্পূর্ণ ভিডিও সার্ভারে পৌঁছায়নি (${videoBuffer.length}/${meta.expectedSize} bytes)। আবার আপলোড করুন।`,
        });
        return;
      }

      const title = (meta.title || 'Entire Creator Video').slice(0, 100);
      const fullCaption = `${title}\n\n${meta.description || ''}\n\n${meta.hashtags || ''}`.trim();
      const extension = meta.extension === 'mp4' ? 'mp4' : 'webm';
      const mimeType = extension === 'mp4' ? 'video/mp4' : 'video/webm';
      const isReels = meta.aspectRatio === '9:16';
      const videoDurationSec = Number(meta.durationSec || 0);

      const thumbBuffer =
        typeof meta.thumbBase64 === 'string' && meta.thumbBase64.length > 20
          ? Buffer.from(meta.thumbBase64.replace(/^data:image\/\w+;base64,/, ''), 'base64')
          : null;

      const results: Array<{
        platform: 'facebook' | 'youtube' | 'tiktok';
        ok: boolean;
        message: string;
        url?: string;
      }> = [];

      const publishFacebook = async () => {
        const fbToken = meta.tokens?.facebookToken?.trim() || '';
        if (!fbToken) {
          return {
            platform: 'facebook' as const,
            ok: false,
            message: 'Facebook Token খালি রয়েছে।',
          };
        }
        try {
          const page = await resolveFacebookPage(fbToken);
          const uploadStandardVideo = async () => {
            if (videoBuffer.length > 8 * 1024 * 1024 && !thumbBuffer) {
              try {
                const startForm = new URLSearchParams({
                  upload_phase: 'start',
                  file_size: String(videoBuffer.length),
                  access_token: page.pageAccessToken,
                });
                const startRes = await fetch(
                  `https://graph-video.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/videos`,
                  { method: 'POST', body: startForm }
                );
                const startJson = await safeParseFetchJson<{
                  upload_session_id?: string;
                  video_id?: string;
                  start_offset?: string;
                  end_offset?: string;
                  error?: { message?: string };
                }>(startRes, 'Facebook Resumable Start');

                if (startRes.ok && startJson.upload_session_id) {
                  let startOffset = Number(startJson.start_offset || 0);
                  let endOffset = Number(
                    startJson.end_offset || Math.min(videoBuffer.length, 4 * 1024 * 1024)
                  );
                  while (startOffset < videoBuffer.length) {
                    const sliceEnd = Math.min(
                      videoBuffer.length,
                      Math.max(startOffset + 1, endOffset || startOffset + 4 * 1024 * 1024)
                    );
                    const chunkForm = new FormData();
                    chunkForm.append('upload_phase', 'transfer');
                    chunkForm.append('upload_session_id', startJson.upload_session_id);
                    chunkForm.append('start_offset', String(startOffset));
                    chunkForm.append(
                      'video_file_chunk',
                      new Blob([new Uint8Array(videoBuffer.subarray(startOffset, sliceEnd))], {
                        type: mimeType,
                      }),
                      `chunk-${startOffset}.${extension}`
                    );
                    chunkForm.append('access_token', page.pageAccessToken);

                    const transferRes = await fetch(
                      `https://graph-video.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/videos`,
                      { method: 'POST', body: chunkForm }
                    );
                    const transferJson = await safeParseFetchJson<{
                      start_offset?: string;
                      end_offset?: string;
                      error?: { message?: string };
                    }>(transferRes, 'Facebook Resumable Transfer');
                    if (!transferRes.ok) {
                      throw new Error(transferJson.error?.message || 'Chunk transfer failed');
                    }
                    const nextStart = Number(transferJson.start_offset || sliceEnd);
                    const nextEnd = Number(transferJson.end_offset || nextStart + 4 * 1024 * 1024);
                    if (nextStart <= startOffset) {
                      startOffset = sliceEnd;
                      endOffset = startOffset + 4 * 1024 * 1024;
                    } else {
                      startOffset = nextStart;
                      endOffset = nextEnd;
                    }
                  }

                  const finishForm = new URLSearchParams({
                    upload_phase: 'finish',
                    upload_session_id: startJson.upload_session_id,
                    title,
                    description: fullCaption,
                    access_token: page.pageAccessToken,
                  });
                  const finishRes = await fetch(
                    `https://graph-video.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/videos`,
                    { method: 'POST', body: finishForm }
                  );
                  const finishJson = await safeParseFetchJson<{
                    success?: boolean;
                    error?: { message?: string };
                  }>(finishRes, 'Facebook Resumable Finish');
                  if (finishRes.ok && finishJson.success && startJson.video_id) {
                    return {
                      platform: 'facebook' as const,
                      ok: true,
                      message: `✅ Facebook (${page.pageName}) সম্পূর্ণ ভিডিও পোস্ট সম্পন্ন!`,
                      url: `https://www.facebook.com/${page.pageId}/videos/${startJson.video_id}`,
                    };
                  }
                }
              } catch {
                // fallback to multipart FormData below
              }
            }

            const form = new FormData();
            form.append(
              'source',
              new Blob([new Uint8Array(videoBuffer)], { type: mimeType }),
              `entire-creator.${extension}`
            );
            if (thumbBuffer && thumbBuffer.length > 0) {
              form.append(
                'thumb',
                new Blob([new Uint8Array(thumbBuffer)], { type: 'image/png' }),
                'thumbnail.png'
              );
            }
            form.append('title', title);
            form.append('description', fullCaption);
            form.append('access_token', page.pageAccessToken);

            const r = await fetch(
              `https://graph-video.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/videos`,
              { method: 'POST', body: form }
            );
            const j = await safeParseFetchJson<{ id?: string; error?: { message?: string } }>(
              r,
              'Facebook Video Upload'
            );
            if (!r.ok || !j.id) {
              throw new Error(j.error?.message || `Facebook Video Error (${r.status})`);
            }
            return {
              platform: 'facebook' as const,
              ok: true,
              message: `✅ Facebook (${page.pageName}) পোস্ট সম্পন্ন (Auto Thumbnail সহ)!`,
              url: `https://www.facebook.com/${page.pageId}/videos/${j.id}`,
            };
          };

          if (isReels && !thumbBuffer && !(videoDurationSec > 88)) {
            try {
              const startParams = new URLSearchParams({
                upload_phase: 'start',
                access_token: page.pageAccessToken,
              });
              const startRes = await fetch(
                `https://graph.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/video_reels`,
                { method: 'POST', body: startParams }
              );
              const startData = await safeParseFetchJson<{
                video_id?: string;
                upload_url?: string;
                error?: { message?: string };
              }>(startRes, 'Facebook Reels Start');
              if (!startRes.ok || !startData.video_id || !startData.upload_url) {
                throw new Error(startData.error?.message || 'Reels init failed');
              }
              const parsedUrl = new URL(startData.upload_url);
              if (!parsedUrl.hostname.endsWith('.facebook.com')) {
                throw new Error('Invalid FB upload URL');
              }
              const upRes = await fetch(parsedUrl.toString(), {
                method: 'POST',
                headers: {
                  Authorization: `OAuth ${page.pageAccessToken}`,
                  offset: '0',
                  file_size: String(videoBuffer.length),
                  'Content-Type': 'application/octet-stream',
                },
                body: new Uint8Array(videoBuffer),
              });
              if (!upRes.ok) throw new Error('Reels upload failed');

              const finishParams = new URLSearchParams({
                upload_phase: 'finish',
                video_id: startData.video_id,
                video_state: 'PUBLISHED',
                description: fullCaption,
                title,
                access_token: page.pageAccessToken,
              });
              const finRes = await fetch(
                `https://graph.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/video_reels`,
                { method: 'POST', body: finishParams }
              );
              const finData = await safeParseFetchJson<{ success?: boolean }>(
                finRes,
                'Facebook Reels Finish'
              );
              if (!finRes.ok || !finData.success) throw new Error('Reels finish failed');
              return {
                platform: 'facebook' as const,
                ok: true,
                message: `✅ Facebook Reels (${page.pageName}) পোস্ট সম্পন্ন!`,
                url: `https://www.facebook.com/reel/${startData.video_id}`,
              };
            } catch {
              return await uploadStandardVideo();
            }
          }

          return await uploadStandardVideo();
        } catch (err) {
          return {
            platform: 'facebook' as const,
            ok: false,
            message: err instanceof Error ? err.message : 'Facebook পোস্ট ব্যর্থ হয়েছে।',
          };
        }
      };

      const publishYouTube = async () => {
        const ytToken = meta.tokens?.youtubeToken?.trim() || '';
        if (!ytToken) {
          return {
            platform: 'youtube' as const,
            ok: false,
            message: 'YouTube API Key / OAuth Token খালি রয়েছে।',
          };
        }
        if (ytToken.startsWith('AIza')) {
          return {
            platform: 'youtube' as const,
            ok: false,
            message:
              'YouTube Data API v3 তে ভিডিও আপলোডের জন্য AIza API Key নয়, OAuth Access Token (youtube.upload scope) প্রয়োজন।',
          };
        }
        try {
          const snippet = {
            snippet: {
              title: `${title} #Shorts`.slice(0, 100),
              description: fullCaption,
              tags: ['Shorts', 'Bangla', 'Entirebazar', 'EntireCreator'],
              categoryId: '22',
            },
            status: {
              privacyStatus: 'public',
              selfDeclaredMadeForKids: false,
            },
          };

          const boundary = `entirecreator_${Date.now()}`;
          const part1 = Buffer.from(
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
              snippet
            )}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`
          );
          const partEnd = Buffer.from(`\r\n--${boundary}--`);
          const multipartBody = Buffer.concat([part1, videoBuffer, partEnd]);

          const ytRes = await fetch(
            'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=multipart&part=snippet,status',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${ytToken}`,
                'Content-Type': `multipart/related; boundary=${boundary}`,
              },
              body: new Uint8Array(multipartBody),
            }
          );

          const ytJson = await safeParseFetchJson<{
            id?: string;
            error?: { message?: string };
          }>(ytRes, 'YouTube Upload API');
          if (!ytRes.ok || !ytJson.id) {
            throw new Error(ytJson.error?.message || `YouTube Upload Error (${ytRes.status})`);
          }

          if (thumbBuffer && thumbBuffer.length > 0) {
            await fetch(
              `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(
                ytJson.id
              )}&uploadType=media`,
              {
                method: 'POST',
                headers: {
                  Authorization: `Bearer ${ytToken}`,
                  'Content-Type': 'image/png',
                },
                body: new Uint8Array(thumbBuffer),
              }
            ).catch(() => {});
          }

          return {
            platform: 'youtube' as const,
            ok: true,
            message: '✅ YouTube Shorts আপলোড সম্পন্ন!',
            url: `https://www.youtube.com/watch?v=${ytJson.id}`,
          };
        } catch (err) {
          return {
            platform: 'youtube' as const,
            ok: false,
            message: err instanceof Error ? err.message : 'YouTube আপলোড ব্যর্থ হয়েছে।',
          };
        }
      };

      const publishTikTok = async () => {
        const ttToken = meta.tokens?.tiktokToken?.trim() || '';
        if (!ttToken) {
          return {
            platform: 'tiktok' as const,
            ok: false,
            message: 'TikTok Token খালি রয়েছে।',
          };
        }
        try {
          const initRes = await fetch(
            'https://open.tiktokapis.com/v2/post/publish/video/init/',
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${ttToken}`,
                'Content-Type': 'application/json; charset=UTF-8',
              },
              body: JSON.stringify({
                post_info: {
                  title: `${title} ${meta.hashtags || ''}`.slice(0, 150),
                  privacy_level: 'PUBLIC_TO_EVERYONE',
                  disable_duet: false,
                  disable_comment: false,
                  disable_stitch: false,
                },
                source_info: {
                  source: 'FILE_UPLOAD',
                  video_size: videoBuffer.length,
                  chunk_size: videoBuffer.length,
                  total_chunk_count: 1,
                },
              }),
            }
          );

          const initJson = await safeParseFetchJson<{
            data?: { publish_id?: string; upload_url?: string };
            error?: { message?: string };
          }>(initRes, 'TikTok Init API');

          if (!initRes.ok || !initJson.data?.upload_url) {
            throw new Error(initJson.error?.message || `TikTok Init Error (${initRes.status})`);
          }

          const putRes = await fetch(initJson.data.upload_url, {
            method: 'PUT',
            headers: {
              'Content-Type': mimeType,
              'Content-Range': `bytes 0-${videoBuffer.length - 1}/${videoBuffer.length}`,
            },
            body: new Uint8Array(videoBuffer),
          });

          if (!putRes.ok) {
            throw new Error(`TikTok binary upload failed (${putRes.status})`);
          }

          return {
            platform: 'tiktok' as const,
            ok: true,
            message: `✅ TikTok আপলোড সম্পন্ন! (Publish ID: ${initJson.data.publish_id || 'ready'})`,
          };
        } catch (err) {
          return {
            platform: 'tiktok' as const,
            ok: false,
            message: err instanceof Error ? err.message : 'TikTok আপলোড ব্যর্থ হয়েছে।',
          };
        }
      };

      const tasks: Promise<{
        platform: 'facebook' | 'youtube' | 'tiktok';
        ok: boolean;
        message: string;
        url?: string;
      }>[] = [];

      if (meta.platforms?.facebook) tasks.push(publishFacebook());
      if (meta.platforms?.youtube) tasks.push(publishYouTube());
      if (meta.platforms?.tiktok) tasks.push(publishTikTok());

      if (tasks.length === 0) {
        cleanupChunkedUpload(uploadIdToCleanup);
        res.status(400).json({ error: 'কমপক্ষে ১টি প্ল্যাটফর্ম টিক দিন।' });
        return;
      }

      try {
        const settled = await Promise.all(tasks);
        results.push(...settled);
        res.json({ results });
      } finally {
        cleanupChunkedUpload(uploadIdToCleanup);
      }
    }
  );
}

async function createServer() {
  const app = express();
  registerEntireCreatorApi(app);

  if (isProduction) {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bangla Voice Maker server running at http://localhost:${PORT}`);
  });
}

void createServer();
