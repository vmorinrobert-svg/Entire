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

const VOICE_ROLE_MAP: Record<string, { voice: string; persona: string }> = {
  male: {
    voice: 'Charon',
    persona: 'Warm, grounded adult Bangladeshi male storyteller voice.',
  },
  female: {
    voice: 'Kore',
    persona: 'Clear, expressive, compassionate adult Bangladeshi female storyteller voice.',
  },
  child: {
    voice: 'Zephyr',
    persona: 'Bright, cheerful, innocent young 8-year-old child voice with playful high energy and light youthful timbre.',
  },
  elder: {
    voice: 'Fenrir',
    persona: 'Wise, deeply resonant 68-year-old Bangladeshi grandfather/elder storyteller voice with warm seasoned authority and thoughtful pauses.',
  },
};

const REGION_LANGUAGE_SERVER_MAP: Record<
  string,
  { bcp47: string; ttsHint: string; scriptPrompt: string; fallbackCode: string }
> = {
  standard_bn: {
    bcp47: 'bn-BD',
    ttsHint: 'Authentic modern Dhaka standard Bangladeshi Bengali pronunciation.',
    scriptPrompt: 'Natural conversational standard Dhaka Bangladeshi Bangla.',
    fallbackCode: 'bn',
  },
  pabna: {
    bcp47: 'bn-BD',
    ttsHint: 'Warm North-Bengal Pabna Bangladeshi dialect cadence and local flavor.',
    scriptPrompt: 'Authentic Pabna Bangladeshi regional dialect with natural spoken dialogue.',
    fallbackCode: 'bn',
  },
  dhakaiya: {
    bcp47: 'bn-BD',
    ttsHint: 'Energetic Old Dhaka (Dhakaiya Kutti) expressive Bangladeshi pronunciation.',
    scriptPrompt: 'Authentic lively Old Dhaka Dhakaiya colloquial Bengali dialect.',
    fallbackCode: 'bn',
  },
  chittagong: {
    bcp47: 'bn-BD',
    ttsHint: 'Authentic Chattogram (Chatgaiya) Bangladeshi dialect rhythm.',
    scriptPrompt: 'Authentic Chattogram Chatgaiya colloquial dialect flavored Bangla.',
    fallbackCode: 'bn',
  },
  sylhet: {
    bcp47: 'bn-BD',
    ttsHint: 'Melodic Sylheti Bangladeshi dialect accent and friendly cadence.',
    scriptPrompt: 'Authentic Sylheti Bangladeshi dialect with local expressions (আফনে, কিতা, ভালা).',
    fallbackCode: 'bn',
  },
  barisal: {
    bcp47: 'bn-BD',
    ttsHint: 'Warm southern Barishal riverland Bangladeshi Bengali rhythm.',
    scriptPrompt: 'Authentic Barishal Bangladeshi dialect flavored storytelling.',
    fallbackCode: 'bn',
  },
  khulna: {
    bcp47: 'bn-BD',
    ttsHint: 'Natural warm Khulna southwestern Bangladeshi Bengali pronunciation.',
    scriptPrompt: 'Authentic Khulna southwestern Bangladeshi Bengali dialect.',
    fallbackCode: 'bn',
  },
  rangpur: {
    bcp47: 'bn-BD',
    ttsHint: 'Earthy northern Rangpuri Bangladeshi dialect cadence.',
    scriptPrompt: 'Authentic northern Rangpuri dialect flavored storytelling (মুই, মোর, বাহে).',
    fallbackCode: 'bn',
  },
  mymensingh: {
    bcp47: 'bn-BD',
    ttsHint: 'Folksy warm Mymensingh Bangladeshi Bengali dialect.',
    scriptPrompt: 'Authentic warm Mymensingh Bangladeshi dialect flavored storytelling.',
    fallbackCode: 'bn',
  },
  en: {
    bcp47: 'en-US',
    ttsHint: 'Clear, engaging international English narrator.',
    scriptPrompt: 'Natural conversational English storytelling (keep script text in English).',
    fallbackCode: 'en',
  },
  ar: {
    bcp47: 'ar-SA',
    ttsHint: 'Clear warm Arabic narrator.',
    scriptPrompt: 'Expressive natural Arabic storytelling (write script text in Arabic).',
    fallbackCode: 'ar',
  },
  hi: {
    bcp47: 'hi-IN',
    ttsHint: 'Natural conversational Hindi narrator.',
    scriptPrompt: 'Engaging spoken Indian Hindi storytelling (write script in Hindi Devanagari).',
    fallbackCode: 'hi',
  },
  ur: {
    bcp47: 'ur-PK',
    ttsHint: 'Warm poetic spoken Urdu narrator.',
    scriptPrompt: 'Engaging spoken Urdu storytelling (write script in Urdu).',
    fallbackCode: 'ur',
  },
  ms: {
    bcp47: 'ms-MY',
    ttsHint: 'Natural conversational Bahasa Melayu narrator.',
    scriptPrompt: 'Engaging Bahasa Melayu spoken storytelling (write script in Malay).',
    fallbackCode: 'ms',
  },
  ko: {
    bcp47: 'ko-KR',
    ttsHint: 'Natural engaging Korean narrator.',
    scriptPrompt: 'Engaging Korean spoken storytelling (write script in Korean Hangul).',
    fallbackCode: 'ko',
  },
  ja: {
    bcp47: 'ja-JP',
    ttsHint: 'Expressive warm Japanese storyteller.',
    scriptPrompt: 'Engaging Japanese spoken storytelling (write script in Japanese).',
    fallbackCode: 'ja',
  },
  it: {
    bcp47: 'it-IT',
    ttsHint: 'Warm natural Italian storyteller.',
    scriptPrompt: 'Engaging Italian spoken storytelling (write script in Italian).',
    fallbackCode: 'it',
  },
  fr: {
    bcp47: 'fr-FR',
    ttsHint: 'Cinematic warm French storyteller.',
    scriptPrompt: 'Engaging French spoken storytelling (write script in French).',
    fallbackCode: 'fr',
  },
  de: {
    bcp47: 'de-DE',
    ttsHint: 'Clear natural German storyteller.',
    scriptPrompt: 'Engaging German spoken storytelling (write script in German).',
    fallbackCode: 'de',
  },
  es: {
    bcp47: 'es-ES',
    ttsHint: 'Warm lively Spanish storyteller.',
    scriptPrompt: 'Engaging Spanish spoken storytelling (write script in Spanish).',
    fallbackCode: 'es',
  },
  pt: {
    bcp47: 'pt-BR',
    ttsHint: 'Warm Brazilian Portuguese narrator.',
    scriptPrompt: 'Engaging Portuguese spoken storytelling (write script in Portuguese).',
    fallbackCode: 'pt',
  },
  tr: {
    bcp47: 'tr-TR',
    ttsHint: 'Dramatic heartfelt Turkish narrator.',
    scriptPrompt: 'Engaging Turkish spoken storytelling (write script in Turkish).',
    fallbackCode: 'tr',
  },
  id: {
    bcp47: 'id-ID',
    ttsHint: 'Warm conversational Indonesian narrator.',
    scriptPrompt: 'Engaging Indonesian spoken storytelling (write script in Indonesian).',
    fallbackCode: 'id',
  },
};

function selectBanglaStudioVoice(gender: 'male' | 'female', voiceRole?: string): string {
  if (voiceRole && VOICE_ROLE_MAP[voiceRole]) {
    return VOICE_ROLE_MAP[voiceRole].voice;
  }
  if (gender === 'female') return 'Kore';
  return 'Charon';
}

const PERSISTENT_DATA_DIR = path.resolve(__dirname, '.data');
const SCHEDULED_VIDEOS_DIR = path.join(PERSISTENT_DATA_DIR, 'scheduled-videos');
const MEDIA_UPLOAD_DIR = path.join(PERSISTENT_DATA_DIR, 'media');
const STUDIO_STORE_FILE = path.join(PERSISTENT_DATA_DIR, 'entire-studio-store.json');

export interface BazarCommentItem {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface BazarVideoItem {
  id: string;
  title: string;
  category: string;
  description: string;
  accessType: 'free' | 'paid';
  priceBdt: number;
  creatorShareBdt: number;
  platformFeeBdt: number;
  creatorName: string;
  creatorHandle: string;
  creatorAvatarUrl?: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationLabel?: string;
  publicListing: boolean;
  allowComments: boolean;
  publishTrxId?: string;
  likes: number;
  saves: number;
  shares: number;
  views: number;
  comments: BazarCommentItem[];
  buyers: Array<{
    buyerName: string;
    buyerPhone: string;
    trxId: string;
    amountBdt: number;
    boughtAt: string;
  }>;
  createdAt: string;
}

export interface CompetitionEntryItem {
  id: string;
  title: string;
  creatorName: string;
  creatorHandle: string;
  videoUrl: string;
  thumbnailUrl?: string;
  durationLabel: string;
  views: number;
  votes: number;
  createdAt: string;
}

export interface CreatorProfileState {
  name: string;
  phone: string;
  handle: string;
  avatarUrl: string;
  isPro: boolean;
  balanceBdt: number;
  todayEarningsBdt: number;
  todayEarningsDate: string;
  referralCount: number;
  bkashNumber: string;
  notifications: Array<{
    id: string;
    text: string;
    createdAt: string;
    read: boolean;
  }>;
  withdrawals: Array<{
    id: string;
    method: 'bKash' | 'নগদ' | 'ব্যাংক';
    accountNumber: string;
    amountBdt: number;
    status: 'pending' | 'completed';
    createdAt: string;
  }>;
}

interface StudioPersistentStore {
  analytics: {
    daily: Record<string, { videosCreated: number; downloads: number }>;
    totalVideosCreated: number;
    totalDownloads: number;
    recentVideos: Array<{
      id: string;
      title: string;
      category: string;
      downloads: number;
      views: number;
      createdAt: string;
    }>;
  };
  scheduledPosts: Array<{
    id: string;
    title: string;
    description: string;
    hashtags: string;
    aspectRatio: '9:16' | '16:9' | '4:5';
    extension: string;
    videoPath: string;
    platforms: { facebook: boolean; youtube: boolean; tiktok: boolean };
    tokens: { facebookToken?: string; youtubeToken?: string; tiktokToken?: string };
    publishAtIso: string;
    status: 'pending' | 'posted' | 'failed';
    resultSummary?: string;
    createdAt: string;
  }>;
  clientOrders: Array<{
    id: string;
    customerName: string;
    phone: string;
    shopName: string;
    category: string;
    brief: string;
    amountBdt: number;
    bKashTrxId: string;
    status: 'pending' | 'in_progress' | 'delivered';
    deliveryVideoUrl?: string;
    deliveryNote?: string;
    createdAt: string;
  }>;
  bazarItems: BazarVideoItem[];
  competitionEntries: CompetitionEntryItem[];
  competitionEndsAtIso: string;
  profile: CreatorProfileState;
}

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDefaultCompetitionEndIso(): string {
  const twoDaysFourteenHours = ((2 * 24 + 14) * 60 + 32) * 60 * 1000 + 10 * 1000;
  return new Date(Date.now() + twoDaysFourteenHours).toISOString();
}

function createDefaultProfile(): CreatorProfileState {
  return {
    name: 'ক্রিয়েটর অ্যাকাউন্ট',
    phone: '',
    handle: 'creator',
    avatarUrl: '',
    isPro: false,
    balanceBdt: 0,
    todayEarningsBdt: 0,
    todayEarningsDate: getTodayDateKey(),
    referralCount: 0,
    bkashNumber: '',
    notifications: [],
    withdrawals: [],
  };
}

function ensureStoreDirs(): void {
  try {
    fs.mkdirSync(PERSISTENT_DATA_DIR, { recursive: true });
    fs.mkdirSync(SCHEDULED_VIDEOS_DIR, { recursive: true });
    fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
  } catch {
    // ignore
  }
}

function readStudioStore(): StudioPersistentStore {
  ensureStoreDirs();
  const emptyStore: StudioPersistentStore = {
    analytics: {
      daily: {},
      totalVideosCreated: 0,
      totalDownloads: 0,
      recentVideos: [],
    },
    scheduledPosts: [],
    clientOrders: [],
    bazarItems: [],
    competitionEntries: [],
    competitionEndsAtIso: getDefaultCompetitionEndIso(),
    profile: createDefaultProfile(),
  };
  try {
    if (!fs.existsSync(STUDIO_STORE_FILE)) return emptyStore;
    const raw = fs.readFileSync(STUDIO_STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<StudioPersistentStore>;
    const baseProfile = createDefaultProfile();
    const rawProfile: Partial<CreatorProfileState> = parsed.profile || {};
    const todayKey = getTodayDateKey();
    const savedTodayDate =
      typeof rawProfile.todayEarningsDate === 'string' ? rawProfile.todayEarningsDate : todayKey;
    return {
      analytics: {
        daily: parsed.analytics?.daily || {},
        totalVideosCreated: Number(parsed.analytics?.totalVideosCreated || 0),
        totalDownloads: Number(parsed.analytics?.totalDownloads || 0),
        recentVideos: Array.isArray(parsed.analytics?.recentVideos)
          ? parsed.analytics!.recentVideos
          : [],
      },
      scheduledPosts: Array.isArray(parsed.scheduledPosts) ? parsed.scheduledPosts : [],
      clientOrders: Array.isArray(parsed.clientOrders) ? parsed.clientOrders : [],
      bazarItems: Array.isArray(parsed.bazarItems) ? parsed.bazarItems : [],
      competitionEntries: Array.isArray(parsed.competitionEntries)
        ? parsed.competitionEntries
        : [],
      competitionEndsAtIso:
        typeof parsed.competitionEndsAtIso === 'string' && parsed.competitionEndsAtIso
          ? parsed.competitionEndsAtIso
          : emptyStore.competitionEndsAtIso,
      profile: {
        ...baseProfile,
        ...rawProfile,
        balanceBdt: Number(rawProfile.balanceBdt || 0),
        todayEarningsBdt:
          savedTodayDate === todayKey ? Number(rawProfile.todayEarningsBdt || 0) : 0,
        todayEarningsDate: todayKey,
        referralCount: Number(rawProfile.referralCount || 0),
        notifications: Array.isArray(rawProfile.notifications) ? rawProfile.notifications : [],
        withdrawals: Array.isArray(rawProfile.withdrawals) ? rawProfile.withdrawals : [],
      },
    };
  } catch {
    return emptyStore;
  }
}

function writeStudioStore(store: StudioPersistentStore): void {
  ensureStoreDirs();
  try {
    fs.writeFileSync(STUDIO_STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch {
    // ignore disk write issues
  }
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

async function synthesizeFallbackBanglaMp3(text: string, langCode = 'bn'): Promise<Buffer> {
  const chunks = splitTextIntoTtsChunks(text, 165);
  if (chunks.length === 0) {
    throw new Error('ভয়েস তৈরির জন্য টেক্সট পাওয়া যায়নি।');
  }

  const audioBuffers: Buffer[] = [];
  for (const chunk of chunks) {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
      langCode || 'bn'
    )}&q=${encodeURIComponent(chunk)}`;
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

function inferCinemaDirectorMeta(text: string, emotion: string, phase: string, index: number) {
  const lower = text.toLowerCase();
  let placeType = 'bari';
  if (/জঙ্গল|বন|অরণ্য|বুনো|গভীর বন|বাঘ|হরিণ|forest|jungle/.test(lower)) placeType = 'jongol';
  else if (/কোল্ড\s*স্টোরেজ|গুদাম|গোডাউন|বস্তা|ট্রাক|cold/.test(lower)) placeType = 'cold_storage';
  else if (/হাসপাতাল|ডাক্তার|নার্স|রোগী|ওষুধ|বেড/.test(lower)) placeType = 'hospital';
  else if (/স্কুল|কলেজ|শ্রেণিকক্ষ|শিক্ষক|মাস্টার|বেঞ্চ/.test(lower)) placeType = 'school';
  else if (/অফিস|কম্পিউটার|ল্যাপটপ|ফাইল|ম্যানেজার|সিসিটিভি/.test(lower)) placeType = 'office';
  else if (/ক্ষেত|ধান|মাটি|ফসল|চাষ|জমি|কৃষক/.test(lower)) placeType = 'khet';
  else if (/নদী|নৌকা|ঘাট|পানি|ঢেউ|পুকুর/.test(lower)) placeType = 'nodi';
  else if (/দোকান|দোকানদার|স্টোর|মুদি|চায়ের টং|ফার্মেসি|শপ/.test(lower)) placeType = 'dokan';
  else if (/বাজার|হাট|আড়ত|মার্কেট|বিক্রি|দাম/.test(lower)) placeType = 'bazar';
  else if (/রাস্তা|পথ|রিকশা|রিকশাওয়ালা|ভ্যান|গাড়ি|মোড়|হাঁট|থানা/.test(lower)) placeType = 'rasta';

  let lightingMood = 'day';
  if (/বৃষ্টি|ঝড়|মেঘ|কাদা/.test(lower)) lightingMood = 'rain_storm';
  else if (/রাত|অন্ধকার|আঁধার|মধ্যরাত|রাত্রি|১২টা|দুইটা|তিনটা/.test(lower)) lightingMood = 'night';
  else if (/বিকেল|সন্ধ্যা|গোধূলি|বিদায়|ভোর|সূর্যাস্ত/.test(lower) || emotion === 'romantic' || placeType === 'nodi') lightingMood = 'golden_hour';

  let cameraAngle = 'normal';
  if (/চোখ|কান্না|অশ্রু|মুখ|আয়না/.test(lower) || (emotion === 'sad' && phase === 'twist')) cameraAngle = 'closeup_face';
  else if (/উপর|আকাশ|পুরো গ্রাম/.test(lower)) cameraAngle = 'top_view';
  else if (/রাস্তা|ক্ষেত|নদী|ভিড়|গ্রাম/.test(lower)) cameraAngle = index % 2 === 0 ? 'wide_road' : 'side_view';
  else if (/হাঁট|দৌড়|রিকশা/.test(lower)) cameraAngle = 'side_view';

  let uniqueEffect = 'none';
  if (/আয়না/.test(lower)) uniqueEffect = 'mirror_cry';
  else if (/ছায়া|দেয়াল/.test(lower)) uniqueEffect = 'shadow_cry';
  else if (/অতীত|স্মৃতি|ছোটবেলা/.test(lower)) uniqueEffect = 'memory_bw';
  else if (/থাম|স্তব্ধ|সবাই স্থির/.test(lower)) uniqueEffect = 'time_freeze';
  else if (/ধনী|গরিব|প্রাসাদ|কুঁড়েঘর/.test(lower)) uniqueEffect = 'two_worlds';
  else if (/কাদা|পায়ের ছাপ/.test(lower)) uniqueEffect = 'mud_footprints';
  else if (/বিদায়|ঝরা পাতা/.test(lower)) uniqueEffect = 'farewell_leaves';
  else if (/ভালোবাসা|দোয়া|ফুল|বিয়ে/.test(lower) || emotion === 'romantic') uniqueEffect = 'love_flowers';
  else if ((emotion === 'sad' || /কান্না|দুঃখ/.test(lower)) && phase === 'twist') uniqueEffect = 'single_person_rain';

  let sfx = 'none';
  if (lightingMood === 'rain_storm' || /বৃষ্টি|ঝড়/.test(lower)) sfx = 'rain';
  else if (/দরজা|নক|কড়া/.test(lower)) sfx = 'door';
  else if (placeType === 'cold_storage' || /ট্রাক|গাড়ি|রিকশা/.test(lower)) sfx = 'truck';
  else if (/হাঁট|দৌড়|রাস্তা|পা/.test(lower)) sfx = 'footsteps';
  else if (/বাজার|ভিড়|মানুষ/.test(lower)) sfx = 'crowd';

  return { placeType, lightingMood, cameraAngle, uniqueEffect, sfx };
}

function inferStageCastFromSegment(text: string, emotion: string, index: number) {
  const lower = text.toLowerCase();
  const hasMother = /মা|আম্মু|জননী|অসহায় মা|maa|ammu/.test(text);
  const hasGirl = /বোন|স্ত্রী|মেয়ে|ভাবি|মীম|তাসনিম|রাইসা|সাদিয়া|ফারিহা|নুসরাত|জেরিন|সুমি|bhabi|apu|bon/.test(text);
  const hasVillain = /দালাল|প্রতারক|পার্টনার|অভিযোগ|ঠকালো|মালিক|বাড়িওয়ালা|পাওনাদার|dalal|cheat|enemy/.test(text);
  const hasOfficial = /পুলিশ|থানা|অফিসার|সাংবাদিক|টিভি|লাইভ|বিচারক|সিসিটিভি|ম্যানেজার|police|judge/.test(text);
  const hasDoctor = /ডাক্তার|নার্স|শিক্ষক|মাস্টার|doctor|teacher/.test(text);
  const hasWorker = /শ্রমিক|কৃষক|কুলি|মজুর|বস্তা|চাষি/.test(text);
  const hasChild = /বাচ্চা|শিশু|খোকা|খুকু|ছোট্ট|স্কুল|child|kid/.test(text);
  const hasElder = /বাবা|দাদা|নানা|মুরুব্বি|চাচা|হুজুর|ইমাম|বৃদ্ধ|baba|dada|elder/.test(text);
  const hasFriend = /বন্ধু|সাথী|ক্রেতা|মানুষ|দর্শক|ছাত্র|লোকজন|friend|people/.test(text);

  const isHug = /জড়িয়ে|আলিঙ্গন|বুকে টেনে/.test(lower);
  const isLiftSack = /বস্তা|ঘাড়ে|কাঁধে|ভারী/.test(lower);
  const isStandUp = /উঠে দাঁড়া|চেয়ার ছেড়ে/.test(lower);
  const isPickup = /তুলে নিল|কুড়িয়ে/.test(lower);
  const isLookBack = /পিছন ফিরে|ফিরে তাকাল/.test(lower);
  const isWalking = /হাঁট|রাস্তা|ছুট|যাত্রা|আস|ফের|বেরো|দৌড়|ঘাট|রওনা|walk|run|road/.test(lower);
  const isRunning = /ছুট|দৌড়|তাড়া|উধাও|পালা|run|rush/.test(lower);
  const isPhone = /ফোন|কল|কথা বল|লাইভ|মোবাইল|phone|call|mobile/.test(lower);
  const isCry = /কান্না|চোখের জল|অশ্রু|কাঁদ|cry|tears/.test(lower) || emotion === 'sad';
  const isArgue = /ঝগড়া|তর্ক|হুমকি|অভিযোগ|রাগ|গালি|argue|shout/.test(lower) || emotion === 'angry';
  const isCash = /টাকা|পুঁজি|লাখ|কোটি|ব্যবসা|অর্ডার|taka|money|business/.test(lower);
  const isRain = /বৃষ্টি|ঝড়|rain|storm/.test(lower);
  const isNight = /রাত|অন্ধকার|night|dark|ভোর/.test(lower);

  const prop = isLiftSack
    ? 'sack'
    : isPhone
      ? 'phone'
      : isRain
        ? 'umbrella'
        : isCash
          ? 'cash'
          : isNight
            ? 'lantern'
            : isWalking
              ? 'bag'
              : 'none';

  const ageStage = /ছোটবেলা|শিশু|খোকা/.test(lower)
    ? 'child'
    : /বৃদ্ধ|বয়স হয়েছে|দাদা|নানা/.test(lower)
      ? 'elder'
      : /তরুণ|যুবক/.test(lower)
        ? 'youth'
        : 'adult';

  const dressContext = /বিয়ে|দাওয়াত|বর|কনে/.test(lower)
    ? 'wedding'
    : /কোল্ড\s*স্টোরেজ|গুদাম|শ্রমিক|অফিস|হাসপাতাল/.test(lower)
      ? 'work'
      : /বাড়ি|ঘর|উঠান/.test(lower)
        ? 'home'
        : 'outside';

  const heroAction = isHug
    ? 'hug'
    : isLiftSack
      ? 'lift_sack'
      : isStandUp
        ? 'stand_up'
        : isPickup
          ? 'pickup'
          : isLookBack
            ? 'look_back'
            : isRunning
              ? 'run'
              : isWalking
                ? 'walk'
                : isPhone
                  ? 'phone'
                  : isCry
                    ? 'cry'
                    : isArgue
                      ? 'argue'
                      : emotion === 'happy'
                        ? 'cheer'
                        : 'point';

  type ServerArch =
    | 'hero'
    | 'mother'
    | 'girl'
    | 'child'
    | 'elder'
    | 'villain'
    | 'official'
    | 'friend'
    | 'doctor'
    | 'worker';

  const cast: Array<{
    archetype: ServerArch;
    action: string;
    ageStage: string;
    dressContext: string;
    voiceRole: 'male' | 'female' | 'child' | 'elder';
    fromX: number;
    toX: number;
    facing: 1 | -1;
    isSpeaking: boolean;
    prop?: string;
  }> = [
    {
      archetype: 'hero',
      action: heroAction,
      ageStage,
      dressContext,
      voiceRole: ageStage === 'child' ? 'child' : ageStage === 'elder' ? 'elder' : 'male',
      fromX: isWalking || isRunning ? (index % 2 === 0 ? 0.22 : 0.72) : 0.34,
      toX: isHug ? 0.44 : isWalking || isRunning ? (index % 2 === 0 ? 0.54 : 0.44) : 0.36,
      facing: index % 2 === 0 ? 1 : -1,
      isSpeaking: true,
      prop,
    },
  ];

  if (hasMother) {
    cast.push({
      archetype: 'mother',
      action: isHug ? 'hug' : isCry ? 'cry' : emotion === 'happy' ? 'cheer' : 'wave',
      ageStage: 'adult',
      dressContext,
      voiceRole: 'female',
      fromX: 0.68,
      toX: isHug ? 0.56 : 0.64,
      facing: -1,
      isSpeaking: false,
      prop: 'none',
    });
  }
  if (hasVillain) {
    cast.push({
      archetype: 'villain',
      action: isArgue ? 'argue' : isRunning ? 'run' : 'point',
      ageStage: 'adult',
      dressContext,
      voiceRole: 'male',
      fromX: 0.78,
      toX: isRunning ? 0.92 : 0.69,
      facing: -1,
      isSpeaking: false,
      prop: isCash ? 'briefcase' : 'none',
    });
  }
  if (hasOfficial) {
    cast.push({
      archetype: 'official',
      action: isPhone ? 'phone' : 'point',
      ageStage: 'adult',
      dressContext: 'work',
      voiceRole: 'male',
      fromX: 0.22,
      toX: 0.26,
      facing: 1,
      isSpeaking: false,
      prop: 'briefcase',
    });
  }
  if (hasDoctor) {
    cast.push({
      archetype: 'doctor',
      action: 'point',
      ageStage: 'adult',
      dressContext: 'work',
      voiceRole: 'male',
      fromX: 0.72,
      toX: 0.68,
      facing: -1,
      isSpeaking: false,
      prop: 'book',
    });
  }
  if (hasWorker) {
    cast.push({
      archetype: 'worker',
      action: 'lift_sack',
      ageStage: 'adult',
      dressContext: 'work',
      voiceRole: 'male',
      fromX: 0.14,
      toX: 0.22,
      facing: 1,
      isSpeaking: false,
      prop: 'sack',
    });
  }
  if (hasGirl) {
    cast.push({
      archetype: 'girl',
      action: isWalking ? 'walk' : emotion === 'happy' ? 'cheer' : 'wave',
      ageStage: 'youth',
      dressContext,
      voiceRole: 'female',
      fromX: 0.56,
      toX: isWalking ? 0.64 : 0.58,
      facing: -1,
      isSpeaking: false,
      prop: 'none',
    });
  }
  if (hasChild) {
    cast.push({
      archetype: 'child',
      action: emotion === 'happy' ? 'cheer' : 'walk',
      ageStage: 'child',
      dressContext,
      voiceRole: 'child',
      fromX: 0.24,
      toX: 0.31,
      facing: 1,
      isSpeaking: false,
      prop: 'book',
    });
  }
  if (hasElder) {
    cast.push({
      archetype: 'elder',
      action: isCry ? 'sit' : 'point',
      ageStage: 'elder',
      dressContext,
      voiceRole: 'elder',
      fromX: 0.76,
      toX: 0.74,
      facing: -1,
      isSpeaking: false,
      prop: 'tea',
    });
  }
  if (hasFriend) {
    cast.push({
      archetype: 'friend',
      action: emotion === 'happy' ? 'cheer' : isWalking ? 'walk' : 'wave',
      ageStage: 'youth',
      dressContext,
      voiceRole: 'male',
      fromX: 0.82,
      toX: 0.72,
      facing: -1,
      isSpeaking: false,
      prop: 'none',
    });
  }

  // Up to 10 characters when a crowd / group / gathering is described
  const hasBigCrowd = /সবাই|এলাকার মানুষ|জনগণ|অসংখ্য|ভিড়|গ্রামবাসী|১০\s*জন|বাজারের মানুষ/.test(lower);
  if (hasBigCrowd) {
    const pool: ServerArch[] = ['friend', 'worker', 'mother', 'girl', 'elder', 'child', 'official', 'doctor', 'villain'];
    const targetLen = /১০\s*জন|অসংখ্য|ভিড়|জনগণ/.test(lower) ? 10 : 6;
    while (cast.length < targetLen) {
      const idx = cast.length;
      const arch = pool[idx % pool.length];
      const slotX = Number((0.12 + (idx / Math.max(1, targetLen - 1)) * 0.76).toFixed(2));
      cast.push({
        archetype: arch,
        action: idx % 2 === 0 ? 'walk' : 'wave',
        ageStage: arch === 'child' ? 'child' : arch === 'elder' ? 'elder' : 'adult',
        dressContext,
        voiceRole: arch === 'mother' || arch === 'girl' ? 'female' : arch === 'child' ? 'child' : arch === 'elder' ? 'elder' : 'male',
        fromX: Math.max(0.08, slotX - 0.06),
        toX: slotX,
        facing: idx < targetLen / 2 ? 1 : -1,
        isSpeaking: false,
        prop: 'none',
      });
    }
  }

  return cast.slice(0, 10);
}

function buildExtendedBanglaArc(
  cleanTopic: string,
  region: (typeof BANGLADESH_REGIONS)[number],
  targetSegments: number
) {
  const actHook = [
    {
      phase: 'hook' as const,
      emotion: 'news' as const,
      sceneIndex: 5,
      text: `"আমার ছেলেটা ভোর পাঁচটায় বেরোয়, রাত বারোটায় ফেরে—তবু কেন মানুষ ওকে ঠকালো!" — কান্নাজড়িত কণ্ঠে চিৎকার করে উঠলেন ${region.name}-এর মা।`,
    },
    {
      phase: 'hook' as const,
      emotion: 'angry' as const,
      sceneIndex: 3,
      text: `"আপনার নামে পুরো বাজারে বদনাম ছড়িয়ে পড়েছে!" — রাত দুইটায় ফোনে কথাগুলো শুনেই হাত থেকে মোবাইল পড়ে যাওয়ার জোগাড় হলো ${region.name}-এর।`,
    },
  ];

  const middlePool = [
    {
      phase: 'story' as const,
      emotion: 'sad' as const,
      sceneIndex: 4,
      text: `তিন বছর আগে ${region.city} কাদা-বৃষ্টির রাস্তা ভেঙে রোজ হেঁটে কাজে ছুটত ${region.name}, পকেটে থাকত না দুপুরের খাবারের টাকাও।`,
    },
    {
      phase: 'story' as const,
      emotion: 'happy' as const,
      sceneIndex: 0,
      text: `তবু ছোট বোন ${region.girl} আর বন্ধুদের সাথে নিয়ে রাস্তার কোণে ছোট্ট একটি দোকান আর অনলাইন উদ্যোগ শুরু করেছিল সে।`,
    },
    {
      phase: 'story' as const,
      emotion: 'romantic' as const,
      sceneIndex: 7,
      text: `প্রতিদিন রাতে মা ক্লান্ত ছেলের মাথায় হাত বুলিয়ে বলতেন, "সৎ পথে থেকো বাবা, আল্লাহ ঘামের মূল্য কখনো বৃথা যেতে দেন না।"`,
    },
    {
      phase: 'story' as const,
      emotion: 'happy' as const,
      sceneIndex: 6,
      text: `কয়েকমাসের মধ্যে ক্রেতাদের ভালোবাসায় দোকান জমে উঠল—পাড়ার আরও তিনজন বেকার ছেলে ওদের সাথে কাজে যোগ দিল।`,
    },
    {
      phase: 'story' as const,
      emotion: 'news' as const,
      sceneIndex: 1,
      text: `সকাল থেকে সন্ধ্যা পর্যন্ত সবাই মিলে হাসিমুখে অর্ডার প্যাক করত, প্রতিদিন একটু একটু করে বদলাচ্ছিল সংসারের অবস্থা।`,
    },
    {
      phase: 'story' as const,
      emotion: 'romantic' as const,
      sceneIndex: 2,
      text: `${region.river} নদীর পাড়ে দাঁড়িয়ে ${region.name} বোনকে কথা দিয়েছিল, "আর বেশিদিন না রে, সামনের ঈদে মাকে নতুন শাড়ি দেবই।"`,
    },
    {
      phase: 'story' as const,
      emotion: 'happy' as const,
      sceneIndex: 3,
      text: `সেই স্বপ্নেই রাত জেগে হিসাবের খাতা আর ডিজাইন সাজাত ওরা—${cleanTopic} নিয়ে তৈরি হচ্ছিল বড় এক ভবিষ্যৎ।`,
    },
    {
      phase: 'story' as const,
      emotion: 'news' as const,
      sceneIndex: 8,
      text: `দোকানের সামনে ছোট্ট ছেলেমেয়েরাও দাঁড়িয়ে ওদের ব্যস্ততা দেখত, এলাকার মুরুব্বিরা এসে দোয়া করে যেতেন প্রতিদিন।`,
    },
    {
      phase: 'story' as const,
      emotion: 'sad' as const,
      sceneIndex: 5,
      text: `কিন্তু ওদের এই নিরলস উন্নতি আর মানুষের ভালোবাসা একদমই সহ্য হচ্ছিল না বাজারের এক ঈর্ষাকাতর দালালের।`,
    },
    {
      phase: 'twist' as const,
      emotion: 'angry' as const,
      sceneIndex: 6,
      text: `একদিন চতুর সেই দালাল ও এক অসৎ পার্টনার মিলে গোপনে নকল মাল মিশিয়ে দিল—আর দোষ চাপাল ${region.name}-এর ঘাড়ে!`,
    },
    {
      phase: 'twist' as const,
      emotion: 'sad' as const,
      sceneIndex: 4,
      text: `মুহূর্তেই ঝড় নেমে এলো! বৃষ্টি ভেজা সন্ধ্যায় একের পর এক ক্রেতা ফোন করে ক্ষোভ ঝাড়তে লাগলেন—দোকানের সামনে জমে গেল ভিড়।`,
    },
    {
      phase: 'twist' as const,
      emotion: 'angry' as const,
      sceneIndex: 0,
      text: `দালাল রাস্তায় দাঁড়িয়ে আঙুল তুলে হাসতে হাসতে বলল, "দেখছো, বড় ব্যবসায়ী সাজতে আসছিল—আজ সব শেষ হয়ে গেল!"`,
    },
    {
      phase: 'twist' as const,
      emotion: 'sad' as const,
      sceneIndex: 2,
      text: `${region.river} নদীর ঘাটে একা বসে চোখের জল মুছছিল ${region.name}, আর পাওনাদাররা ঘরের দরজায় এসে কড়া নাড়ছিল।`,
    },
    {
      phase: 'twist' as const,
      emotion: 'romantic' as const,
      sceneIndex: 7,
      text: `সেই চরম দুর্দিনে মা নিজের শেষ জমানো সোনার বালা খুলে হাতে তুলে দিয়ে বললেন, "ভয় পাস না, মানুষের পাওনা আগে শোধ কর!"`,
    },
    {
      phase: 'twist' as const,
      emotion: 'news' as const,
      sceneIndex: 3,
      text: `হঠাৎ বোন ${region.girl} দৌড়ে এসে জানাল—দোকানের পুরোনো সিসিটিভি ক্যামেরা আর ডিজিটাল ডেলিভারি রসিদ সব ফোনেই সেভ আছে!`,
    },
    {
      phase: 'twist' as const,
      emotion: 'news' as const,
      sceneIndex: 1,
      text: `সিসিটিভি ভিডিওতে স্পষ্ট দেখা গেল—রাতের অন্ধকারে কে চুরি করে চালান বদলেছে! মুহূর্তেই আসল সত্য বেরিয়ে এলো।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'news' as const,
      sceneIndex: 6,
      text: `পরদিন সকালে পুলিশ অফিসার ও এলাকার মুরুব্বিরা এসে পুরো ফুটেজ দেখলেন—দালাল আর মুখ লুকানোর জায়গা পেল না!`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'happy' as const,
      sceneIndex: 1,
      text: `${region.name} ফেসবুক লাইভে এসে সবার সামনে সত্যিটা তুলে ধরল, এবং প্রতিটি ক্ষতিগ্রস্ত ক্রেতার কাছে ক্ষমা চেয়ে নতুন পণ্য পাঠাল।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'happy' as const,
      sceneIndex: 8,
      text: `তার এই সৎ সাহস আর নিঃস্বার্থ দায়িত্ববোধ দেখে সারাদেশের মানুষ পাশে দাঁড়াল—পুরনো অর্ডারের চেয়ে দশগুণ বেশি অর্ডার আসতে লাগল!`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'happy' as const,
      sceneIndex: 9,
      text: `দুই বছর পর আজ ${region.city} নিজের বড় শোরুম আর ডিজিটাল স্টুডিও গড়ে তুলেছে সে, যেখানে কাজ করছে বিশজন মানুষ।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'romantic' as const,
      sceneIndex: 7,
      text: `প্রথম মাসের বড় লাভের টাকা দিয়ে মায়ের হাতে নতুন শাড়ি আর বাবার ওষুধ তুলে দেওয়ার মুহূর্তে পুরো ঘরে আনন্দাশ্রু ঝরছিল।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'happy' as const,
      sceneIndex: 0,
      text: `এলাকার ছোট ছোট বাচ্চারাও এখন ${region.name}-এর কাছে এসে শেখে কীভাবে সততা আর পরিশ্রমে নিজের স্বপ্ন গড়তে হয়।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'news' as const,
      sceneIndex: 3,
      text: `আজ ${cleanTopic} শুধু একটি গল্প নয়, হাজারো তরুণ-তরুণীর ঘুরে দাঁড়ানোর জীবন্ত অনুপ্রেরণা হয়ে দাঁড়িয়েছে।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'happy' as const,
      sceneIndex: 2,
      text: `যারা একদিন ওকে নিয়ে উপহাস করত, আজ তারাই গর্ব করে বলে—"সত্যিকারের যোদ্ধা কখনো পরিস্থিতির কাছে হার মানে না!"`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'romantic' as const,
      sceneIndex: 8,
      text: `রাতের অন্ধকার যত গভীরই হোক, পরিশ্রমী মানুষের জন্য সৃষ্টিকর্তা ঠিকই নতুন সূর্যোদয় লিখে রাখেন।`,
    },
    {
      phase: 'lesson' as const,
      emotion: 'happy' as const,
      sceneIndex: 9,
      text: `বন্ধুরা, বিপদ এলে হাল ছাড়বেন না—সততা আর ধৈর্য সাথে রাখলে বিজয় আপনারই হবে! গল্পটি ভালো লাগলে শেয়ার করে সবার কাছে পৌঁছে দিন।`,
    },
  ];

  // Combine seamlessly to match exact targetSegments (from 4 segments at 30s up to 34 segments at 8 min)
  const segments: Array<{
    phase: 'hook' | 'story' | 'twist' | 'lesson';
    emotion: 'happy' | 'sad' | 'angry' | 'news' | 'romantic';
    sceneIndex: number;
    text: string;
  }> = [actHook[0]];

  const remaining = Math.max(3, targetSegments - 1);
  if (remaining <= middlePool.length) {
    // Pick evenly spaced beats across story -> twist -> lesson so short and medium durations always have complete arc!
    for (let i = 0; i < remaining; i++) {
      const idx = Math.min(
        middlePool.length - 1,
        Math.round((i / Math.max(1, remaining - 1)) * (middlePool.length - 1))
      );
      segments.push(middlePool[idx]);
    }
  } else {
    segments.push(actHook[1]);
    for (const seg of middlePool) {
      if (segments.length >= targetSegments) break;
      segments.push(seg);
    }
    let extra = 0;
    while (segments.length < targetSegments) {
      const filler = [
        {
          phase: 'story' as const,
          emotion: 'happy' as const,
          sceneIndex: (extra + 2) % 10,
          text: `${region.city} বাজারজুড়ে এখন ${region.name} আর ${region.girl}-এর ${cleanTopic} সবার মুখে মুখে, নতুন নতুন মানুষ স্বপ্ন দেখছে ওদের দেখে।`,
        },
        {
          phase: 'twist' as const,
          emotion: 'news' as const,
          sceneIndex: (extra + 5) % 10,
          text: `প্রতিটি কঠিন পরীক্ষাই ওদের আরও শক্তিশালী করে তুলছিল—হিসাবের খাতা আর ডিজিটাল প্রমাণ সবসময় পরিষ্কার রাখত তারা।`,
        },
        {
          phase: 'lesson' as const,
          emotion: 'romantic' as const,
          sceneIndex: (extra + 7) % 10,
          text: `মায়ের মুখে হাসি আর সাধারণ মানুষের ভালোবাসাই ছিল ${region.name}-এর জীবনের সবচেয়ে বড় পুরস্কার।`,
        },
      ][extra % 3];
      segments.splice(Math.max(2, segments.length - 2), 0, filler);
      extra++;
    }
  }

  return segments.slice(0, targetSegments);
}

function buildLocalFallbackStory(topic: string, durationSec = 150) {
  const cleanTopic = topic.trim() || 'পরিশ্রম ও সফলতার গল্প';
  const region = BANGLADESH_REGIONS[Math.floor(Math.random() * BANGLADESH_REGIONS.length)];
  const variant = (fallbackStoryCursor++ + Math.floor(Math.random() * 4)) % 4;
  const visualSeed = (Date.now() % 1000000) + Math.floor(Math.random() * 99999);
  const targetSegments = Math.max(4, Math.min(34, Math.round(durationSec / 14)));

  if (targetSegments > 10 || targetSegments <= 6) {
    const segs = buildExtendedBanglaArc(cleanTopic, region, targetSegments);
    return {
      title: `🔥 ${cleanTopic} — ${region.city} এক যোদ্ধার পূর্ণাঙ্গ জীবনকাহিনি!`,
      caption: `শেষ পর্যন্ত দেখলে চোখে পানি চলে আসবে...\n"${cleanTopic}" গল্পের কোন অংশটা আপনার সবচেয়ে ভালো লাগল? কমেন্টে জানান!`,
      hashtags: [
        '#Bangladesh',
        '#BanglaGolpo',
        '#EmotionalStory',
        '#Entirebazar',
        '#ViralVideo',
        '#FacebookReels',
        '#SuccessStory',
        '#EntireCreator',
      ],
      visualSeed,
      segments: segs.map((s, idx) => ({
        ...s,
        directorCue: {
          stageCast: inferStageCastFromSegment(s.text, s.emotion, idx),
        },
      })),
    };
  }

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
      visualSeed,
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
      visualSeed,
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
      visualSeed,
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
    visualSeed,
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
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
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

  // Raw media upload (real videos, thumbnails, avatars) stored safely on disk
  app.post(
    '/api/media/upload',
    express.raw({ type: '*/*', limit: '200mb' }),
    (req, res) => {
      ensureStoreDirs();
      const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (rawBody.length === 0) {
        res.status(400).json({ error: 'ফাইল খালি পাওয়া গেছে।' });
        return;
      }
      const rawNameHeader = String(req.headers['x-filename'] || 'media.bin');
      const extMatch = path.extname(rawNameHeader).toLowerCase().replace(/[^a-z0-9.]/g, '');
      const allowedExt = new Set(['.mp4', '.webm', '.mov', '.jpg', '.jpeg', '.png', '.webp']);
      const safeExt = allowedExt.has(extMatch) ? extMatch : '.mp4';
      const safeFilename = `ec-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`;
      const targetPath = path.join(MEDIA_UPLOAD_DIR, safeFilename);
      fs.writeFileSync(targetPath, rawBody);
      res.json({
        ok: true,
        url: `/media/${safeFilename}`,
        filename: safeFilename,
        bytes: rawBody.length,
      });
    }
  );

  // Serve persisted user media safely (strict basename check prevents traversal)
  app.get('/media/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) {
      res.status(400).end();
      return;
    }
    const filePath = path.join(MEDIA_UPLOAD_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.sendFile(filePath);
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

  // Real Unified App State (Video Bazar + Competition + Creator Profile, zero fake demo data)
  app.get('/api/app-state', (_req, res) => {
    const store = readStudioStore();
    res.json({
      bazarItems: store.bazarItems,
      competitionEntries: store.competitionEntries,
      competitionEndsAtIso: store.competitionEndsAtIso,
      profile: store.profile,
    });
  });

  // Publish Video / Template to Video Bazar (with real 67% creator / 33% platform split)
  app.post('/api/bazar/publish', (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const category =
      typeof req.body?.category === 'string' && req.body.category.trim()
        ? req.body.category.trim()
        : 'টেমপ্লেট';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 500) : '';
    const accessType: 'free' | 'paid' = req.body?.accessType === 'paid' ? 'paid' : 'free';
    const priceBdt =
      accessType === 'paid' ? Math.max(1, Math.round(Number(req.body?.priceBdt || 0) * 100) / 100) : 0;
    const videoUrl = typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim() : '';
    const thumbnailUrl =
      typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl.trim() : '';
    const durationLabel =
      typeof req.body?.durationLabel === 'string' ? req.body.durationLabel.trim() : '';
    const publicListing = req.body?.publicListing !== false;
    const allowComments = req.body?.allowComments !== false;
    const publishTrxId =
      typeof req.body?.publishTrxId === 'string' ? req.body.publishTrxId.trim().toUpperCase() : '';

    if (!title) {
      res.status(400).json({ error: 'ভিডিওর টাইটেল লিখুন।' });
      return;
    }
    if (!videoUrl) {
      res.status(400).json({ error: 'অনুগ্রহ করে একটি ভিডিও ফাইল আপলোড বা যুক্ত করুন।' });
      return;
    }
    if (accessType === 'paid' && priceBdt < 1) {
      res.status(400).json({ error: 'পেইড ভিডিওর সঠিক দাম (৳) লিখুন।' });
      return;
    }
    if (accessType === 'paid' && publishTrxId.length < 4) {
      res.status(400).json({ error: 'পেইড ভিডিও পাবলিশ করতে সঠিক bKash TrxID দিন।' });
      return;
    }

    const store = readStudioStore();
    const creatorShareBdt = Math.round(priceBdt * 0.67 * 100) / 100;
    const platformFeeBdt = Math.round(priceBdt * 0.33 * 100) / 100;

    const newItem: BazarVideoItem = {
      id: `bz-${Date.now()}`,
      title,
      category,
      description,
      accessType,
      priceBdt,
      creatorShareBdt,
      platformFeeBdt,
      creatorName: store.profile.name || 'ক্রিয়েটর',
      creatorHandle: store.profile.handle || 'creator',
      creatorAvatarUrl: store.profile.avatarUrl || '',
      videoUrl,
      thumbnailUrl,
      durationLabel,
      publicListing,
      allowComments,
      publishTrxId: publishTrxId || undefined,
      likes: 0,
      saves: 0,
      shares: 0,
      views: 0,
      comments: [],
      buyers: [],
      createdAt: new Date().toISOString(),
    };

    store.bazarItems.unshift(newItem);
    store.profile.notifications.unshift({
      id: `notif-${Date.now()}`,
      text: `"${title}" ভিডিও বাজারে সফলভাবে পাবলিশ হয়েছে।`,
      createdAt: new Date().toISOString(),
      read: false,
    });
    store.profile.notifications = store.profile.notifications.slice(0, 30);
    writeStudioStore(store);

    res.json({ ok: true, item: newItem, profile: store.profile });
  });

  // Video Bazar Real Interactions (like, save, share, view, comment)
  app.post('/api/bazar/interact', (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    const action = typeof req.body?.action === 'string' ? req.body.action : '';
    const delta = req.body?.delta === -1 ? -1 : 1;

    const store = readStudioStore();
    const item = store.bazarItems.find((v) => v.id === id);
    if (!item) {
      res.status(404).json({ error: 'ভিডিও খুঁজে পাওয়া যায়নি।' });
      return;
    }

    if (action === 'like') {
      item.likes = Math.max(0, item.likes + delta);
    } else if (action === 'save') {
      item.saves = Math.max(0, item.saves + delta);
    } else if (action === 'share') {
      item.shares = Math.max(0, item.shares + 1);
    } else if (action === 'view') {
      item.views = Math.max(0, item.views + 1);
    } else if (action === 'comment') {
      if (!item.allowComments) {
        res.status(403).json({ error: 'এই ভিডিওতে কমেন্ট বন্ধ রাখা হয়েছে।' });
        return;
      }
      const author =
        typeof req.body?.author === 'string' && req.body.author.trim()
          ? req.body.author.trim().slice(0, 60)
          : store.profile.name || 'দর্শক';
      const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 400) : '';
      if (!text) {
        res.status(400).json({ error: 'কমেন্ট লিখুন।' });
        return;
      }
      item.comments.unshift({
        id: `cmt-${Date.now()}`,
        author,
        text,
        createdAt: new Date().toISOString(),
      });
    } else {
      res.status(400).json({ error: 'অবৈধ অ্যাকশন।' });
      return;
    }

    writeStudioStore(store);
    res.json({ ok: true, item });
  });

  // Buy Template / Video with bKash (unlocks item + credits 67% creator share)
  app.post('/api/bazar/buy', (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    const buyerName =
      typeof req.body?.buyerName === 'string' ? req.body.buyerName.trim() : '';
    const buyerPhone =
      typeof req.body?.buyerPhone === 'string' ? req.body.buyerPhone.trim() : '';
    const trxId =
      typeof req.body?.trxId === 'string' ? req.body.trxId.trim().toUpperCase() : '';

    if (!buyerName || buyerPhone.length < 11 || trxId.length < 4) {
      res.status(400).json({ error: 'সঠিক নাম, ১১ সংখ্যার মোবাইল নম্বর এবং TrxID দিন।' });
      return;
    }

    const store = readStudioStore();
    const item = store.bazarItems.find((v) => v.id === id);
    if (!item) {
      res.status(404).json({ error: 'টেমপ্লেট পাওয়া যায়নি।' });
      return;
    }

    item.buyers.unshift({
      buyerName,
      buyerPhone,
      trxId,
      amountBdt: item.priceBdt,
      boughtAt: new Date().toISOString(),
    });

    const todayKey = getTodayDateKey();
    if (store.profile.todayEarningsDate !== todayKey) {
      store.profile.todayEarningsDate = todayKey;
      store.profile.todayEarningsBdt = 0;
    }
    const earnAmount = item.creatorShareBdt > 0 ? item.creatorShareBdt : item.priceBdt;
    store.profile.balanceBdt = Math.round((store.profile.balanceBdt + earnAmount) * 100) / 100;
    store.profile.todayEarningsBdt =
      Math.round((store.profile.todayEarningsBdt + earnAmount) * 100) / 100;

    store.profile.notifications.unshift({
      id: `notif-${Date.now()}`,
      text: `"${item.title}" বিক্রি হয়েছে — আপনার আয়ে +৳${earnAmount} যুক্ত হয়েছে (TrxID: ${trxId})।`,
      createdAt: new Date().toISOString(),
      read: false,
    });

    writeStudioStore(store);
    res.json({ ok: true, item, profile: store.profile });
  });

  // Competition: Submit Real Video Entry & Vote
  app.post('/api/competition/enter', (req, res) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : '';
    const videoUrl = typeof req.body?.videoUrl === 'string' ? req.body.videoUrl.trim() : '';
    const thumbnailUrl =
      typeof req.body?.thumbnailUrl === 'string' ? req.body.thumbnailUrl.trim() : '';
    const durationLabel =
      typeof req.body?.durationLabel === 'string' && req.body.durationLabel.trim()
        ? req.body.durationLabel.trim()
        : '0:45';

    if (!title || !videoUrl) {
      res.status(400).json({ error: 'ভিডিওর শিরোনাম এবং ভিডিও ফাইল যুক্ত করুন।' });
      return;
    }

    const store = readStudioStore();
    const entry: CompetitionEntryItem = {
      id: `cmp-${Date.now()}`,
      title,
      creatorName: store.profile.name || 'ক্রিয়েটর',
      creatorHandle: store.profile.handle || 'creator',
      videoUrl,
      thumbnailUrl,
      durationLabel,
      views: 1,
      votes: 0,
      createdAt: new Date().toISOString(),
    };

    store.competitionEntries.unshift(entry);
    store.profile.notifications.unshift({
      id: `notif-${Date.now()}`,
      text: `"${title}" প্রতিযোগিতায় সফলভাবে জমা দেওয়া হয়েছে!`,
      createdAt: new Date().toISOString(),
      read: false,
    });
    writeStudioStore(store);
    res.json({ ok: true, entry, competitionEntries: store.competitionEntries });
  });

  app.post('/api/competition/vote', (req, res) => {
    const id = typeof req.body?.id === 'string' ? req.body.id : '';
    const store = readStudioStore();
    const entry = store.competitionEntries.find((e) => e.id === id);
    if (!entry) {
      res.status(404).json({ error: 'প্রতিযোগিতার ভিডিও পাওয়া যায়নি।' });
      return;
    }
    entry.votes += 1;
    entry.views += 1;
    writeStudioStore(store);
    res.json({ ok: true, entry, competitionEntries: store.competitionEntries });
  });

  // Profile update, referral bonus, notifications & bKash/Nagad/Bank Withdrawal
  app.patch('/api/profile', (req, res) => {
    const store = readStudioStore();
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      store.profile.name = req.body.name.trim().slice(0, 60);
    }
    if (typeof req.body?.phone === 'string') {
      store.profile.phone = req.body.phone.trim().slice(0, 24);
    }
    if (typeof req.body?.handle === 'string' && req.body.handle.trim()) {
      store.profile.handle = req.body.handle
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9._-]/g, '');
    }
    if (typeof req.body?.avatarUrl === 'string') {
      store.profile.avatarUrl = req.body.avatarUrl.trim();
    }
    if (typeof req.body?.bkashNumber === 'string') {
      store.profile.bkashNumber = req.body.bkashNumber.trim().slice(0, 24);
    }
    if (typeof req.body?.isPro === 'boolean') {
      store.profile.isPro = req.body.isPro;
    }
    writeStudioStore(store);
    res.json({ ok: true, profile: store.profile });
  });

  app.post('/api/profile/referral', (_req, res) => {
    const store = readStudioStore();
    const todayKey = getTodayDateKey();
    if (store.profile.todayEarningsDate !== todayKey) {
      store.profile.todayEarningsDate = todayKey;
      store.profile.todayEarningsBdt = 0;
    }
    store.profile.referralCount += 1;
    store.profile.balanceBdt = Math.round((store.profile.balanceBdt + 20) * 100) / 100;
    store.profile.todayEarningsBdt =
      Math.round((store.profile.todayEarningsBdt + 20) * 100) / 100;
    store.profile.notifications.unshift({
      id: `notif-${Date.now()}`,
      text: 'নতুন রেফারেল সফল হয়েছে — ৳২০ বোনাস আপনার ওয়ালেটে যোগ হয়েছে!',
      createdAt: new Date().toISOString(),
      read: false,
    });
    writeStudioStore(store);
    res.json({ ok: true, profile: store.profile });
  });

  app.post('/api/profile/withdraw', (req, res) => {
    const method: 'bKash' | 'নগদ' | 'ব্যাংক' =
      req.body?.method === 'নগদ' || req.body?.method === 'ব্যাংক' ? req.body.method : 'bKash';
    const accountNumber =
      typeof req.body?.accountNumber === 'string' ? req.body.accountNumber.trim() : '';
    const amountBdt = Math.round(Number(req.body?.amountBdt || 0) * 100) / 100;

    if (!accountNumber || accountNumber.length < 6) {
      res.status(400).json({ error: 'সঠিক অ্যাকাউন্ট / মোবাইল নম্বর লিখুন।' });
      return;
    }
    if (amountBdt < 50) {
      res.status(400).json({ error: 'সর্বনিম্ন ৫০ টাকা উইথড্র করা যাবে।' });
      return;
    }

    const store = readStudioStore();
    if (amountBdt > store.profile.balanceBdt) {
      res.status(400).json({ error: 'আপনার ওয়ালেটে পর্যাপ্ত ব্যালেন্স নেই।' });
      return;
    }

    store.profile.balanceBdt = Math.round((store.profile.balanceBdt - amountBdt) * 100) / 100;
    const withdrawal = {
      id: `WD-${Date.now().toString().slice(-6)}`,
      method,
      accountNumber,
      amountBdt,
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    store.profile.withdrawals.unshift(withdrawal);
    store.profile.notifications.unshift({
      id: `notif-${Date.now()}`,
      text: `${method} (${accountNumber})-এ ৳${amountBdt} উইথড্র অনুরোধ গ্রহণ করা হয়েছে।`,
      createdAt: new Date().toISOString(),
      read: false,
    });
    writeStudioStore(store);
    res.json({ ok: true, withdrawal, profile: store.profile });
  });

  app.post('/api/notifications/read', (_req, res) => {
    const store = readStudioStore();
    store.profile.notifications = store.profile.notifications.map((n) => ({ ...n, read: true }));
    writeStudioStore(store);
    res.json({ ok: true, profile: store.profile });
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

  // Natural Human-Like Bangla & Multilingual TTS: Gemini Live/Flash TTS primary + automatic backup
  app.post('/api/tts', async (req, res) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const emotion = typeof req.body?.emotion === 'string' ? req.body.emotion : 'neutral';
    const gender = req.body?.gender === 'female' ? 'female' : 'male';
    const voiceRole =
      typeof req.body?.voiceRole === 'string' && VOICE_ROLE_MAP[req.body.voiceRole]
        ? req.body.voiceRole
        : gender;
    const languageRegion =
      typeof req.body?.languageRegion === 'string' &&
      REGION_LANGUAGE_SERVER_MAP[req.body.languageRegion]
        ? req.body.languageRegion
        : 'standard_bn';
    const regionMeta = REGION_LANGUAGE_SERVER_MAP[languageRegion];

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
    const defaultVoice = selectBanglaStudioVoice(gender, voiceRole);
    const voice =
      rawProfile?.baseVoice && ALLOWED_VOICES.has(rawProfile.baseVoice)
        ? rawProfile.baseVoice
        : defaultVoice;

    const cacheKey = `v5::${voice}::${voiceRole}::${languageRegion}::${emotion}::${speedHint}::${rawProfile?.voiceDesignPrompt || ''}::${normalizedText}`;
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
    const rolePersona = VOICE_ROLE_MAP[voiceRole]?.persona || '';
    const paceInstruction =
      speedHint === 'slow'
        ? ' Speak gently, deliberately, and unhurriedly with warm pauses.'
        : speedHint === 'fast'
          ? ' Speak briskly and energetically while keeping crisp natural diction.'
          : '';
    const customPersonaCombined = [
      rawProfile?.voiceDesignPrompt?.trim(),
      rolePersona,
      regionMeta.ttsHint,
    ]
      .filter(Boolean)
      .join(' ');
    const style = hasCustomVoice
      ? `${customPersonaCombined} Delivery emotion: ${baseEmotionStyle}${paceInstruction}`
      : `${rolePersona} ${regionMeta.ttsHint} ${baseEmotionStyle}${paceInstruction}`.trim();

    // Tier 1 (Unified Primary): Ultra-human Gemini Live 24kHz PCM voice
    if (liveAi && Date.now() >= (modelCooldownUntil['gemini-4-live'] || 0)) {
      try {
        const liveWav = await synthesizeBanglaWithLiveApi(
          normalizedText,
          voice,
          emotion,
          speedHint,
          customPersonaCombined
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
                      language: regionMeta.bcp47,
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

    // Tier 3: Transient last-resort backup
    try {
      const mp3Buffer = await synthesizeFallbackBanglaMp3(text, regionMeta.fallbackCode);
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

  // Generate flexible 30s to 8-minute (480s) story with dynamic multi-character choreography & visualSeed
  app.post('/api/generate-story', async (req, res) => {
    const rawTopic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
    const durationSec = Math.min(480, Math.max(30, Number(req.body?.durationSec || 150)));
    const targetSegments = Math.max(4, Math.min(34, Math.round(durationSec / 14)));
    const languageRegion =
      typeof req.body?.languageRegion === 'string' &&
      REGION_LANGUAGE_SERVER_MAP[req.body.languageRegion]
        ? req.body.languageRegion
        : 'standard_bn';
    const regionMeta = REGION_LANGUAGE_SERVER_MAP[languageRegion];
    const aiDirector = Boolean(req.body?.aiDirector);
    const directorMood =
      typeof req.body?.directorMood === 'string' ? req.body.directorMood.trim() : '';

    if (!rawTopic) {
      res.status(400).json({ error: 'দয়া করে একটি গল্পের টপিক লিখুন।' });
      return;
    }

    const freshVisualSeed =
      (Date.now() % 1000000) + Math.floor(Math.random() * 89999 + 10000);

    const decorateWithDirector = (
      story: ReturnType<typeof buildLocalFallbackStory>
    ) => {
      const wantCry = /কান্না|cry|sad|দুঃখ|মা/i.test(`${directorMood} ${rawTopic}`);
      const wantHorror = /ভূত|ভয়|horror|রাত|ভৌতিক/i.test(`${directorMood} ${rawTopic}`);
      const wantFunny = /হাসি|মজা|comedy|funny|কমেডি/i.test(`${directorMood} ${rawTopic}`);

      return {
        ...story,
        visualSeed: story.visualSeed || freshVisualSeed,
        segments: story.segments.map((seg, idx) => {
          const existingCue = (seg as { directorCue?: Record<string, unknown> }).directorCue;
          const inferredCast = inferStageCastFromSegment(seg.text, seg.emotion, idx);
          const cinemaMeta = inferCinemaDirectorMeta(seg.text, seg.emotion, seg.phase, idx);
          return {
            ...seg,
            directorCue: {
              camera:
                existingCue?.camera ||
                (idx === 0 || seg.phase === 'twist'
                  ? 'zoom_in'
                  : seg.emotion === 'angry'
                    ? 'shake'
                    : idx % 2 === 0
                      ? 'pan_left'
                      : 'zoom_out'),
              cameraAngle: existingCue?.cameraAngle || cinemaMeta.cameraAngle,
              placeType: existingCue?.placeType || cinemaMeta.placeType,
              lightingMood: existingCue?.lightingMood || cinemaMeta.lightingMood,
              uniqueEffect: existingCue?.uniqueEffect || cinemaMeta.uniqueEffect,
              sfx: existingCue?.sfx || cinemaMeta.sfx,
              effect:
                existingCue?.effect ||
                (wantHorror
                  ? 'horror_flicker'
                  : wantCry || seg.emotion === 'sad'
                    ? idx >= 2
                      ? 'tears'
                      : 'rain'
                    : wantFunny || seg.emotion === 'happy'
                      ? 'sparkles'
                      : seg.phase === 'twist'
                        ? 'spotlight'
                        : 'none'),
              musicCue:
                existingCue?.musicCue ||
                (wantHorror
                  ? 'horror'
                  : wantCry
                    ? 'cry'
                    : wantFunny
                      ? 'funny'
                      : 'ambient'),
              stageCast:
                Array.isArray(existingCue?.stageCast) && existingCue.stageCast.length > 0
                  ? existingCue.stageCast
                  : inferredCast,
            },
          };
        }),
      };
    };

    if (!ai) {
      res.json(decorateWithDirector(buildLocalFallbackStory(rawTopic, durationSec)));
      return;
    }

    const variationSeed = `#${Date.now()}-${Math.floor(Math.random() * 99999)}`;
    const preferredRegion =
      BANGLADESH_REGIONS[Math.floor(Math.random() * BANGLADESH_REGIONS.length)];
    const storyModels = ['gemini-3.5-flash-lite', 'gemini-helium'];

    const segmentSchema = {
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
        sceneIndex: { type: 'integer' },
        text: { type: 'string' },
        directorCue: {
          type: 'object',
          properties: {
            camera: {
              type: 'string',
              enum: ['none', 'zoom_in', 'zoom_out', 'pan_left', 'pulse', 'shake'],
            },
            cameraAngle: {
              type: 'string',
              enum: ['normal', 'closeup_face', 'top_view', 'side_view', 'wide_road'],
            },
            placeType: {
              type: 'string',
              enum: ['bari', 'rasta', 'dokan', 'bazar', 'jongol', 'cold_storage', 'khet', 'nodi', 'school', 'hospital', 'office'],
            },
            lightingMood: {
              type: 'string',
              enum: ['day', 'golden_hour', 'night', 'rain_storm'],
            },
            uniqueEffect: {
              type: 'string',
              enum: ['none', 'shadow_cry', 'mirror_cry', 'memory_bw', 'time_freeze', 'single_person_rain', 'love_flowers', 'farewell_leaves', 'two_worlds', 'photo_water', 'mud_footprints'],
            },
            sfx: {
              type: 'string',
              enum: ['none', 'door', 'footsteps', 'rain', 'truck', 'crowd'],
            },
            effect: {
              type: 'string',
              enum: ['none', 'tears', 'rain', 'horror_flicker', 'spotlight', 'sparkles'],
            },
            musicCue: {
              type: 'string',
              enum: ['ambient', 'cry', 'horror', 'funny'],
            },
            stageCast: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  archetype: {
                    type: 'string',
                    enum: ['hero', 'mother', 'girl', 'child', 'elder', 'villain', 'official', 'friend', 'doctor', 'worker'],
                  },
                  action: {
                    type: 'string',
                    enum: ['idle', 'walk', 'run', 'wave', 'sit', 'stand_up', 'write', 'cheer', 'cry', 'argue', 'phone', 'point', 'hug', 'lift_sack', 'pickup', 'look_back'],
                  },
                  ageStage: {
                    type: 'string',
                    enum: ['child', 'youth', 'adult', 'elder'],
                  },
                  dressContext: {
                    type: 'string',
                    enum: ['home', 'outside', 'wedding', 'work'],
                  },
                  voiceRole: {
                    type: 'string',
                    enum: ['male', 'female', 'child', 'elder'],
                  },
                  fromX: { type: 'number' },
                  toX: { type: 'number' },
                  facing: { type: 'integer' },
                  isSpeaking: { type: 'boolean' },
                  prop: {
                    type: 'string',
                    enum: ['none', 'phone', 'umbrella', 'briefcase', 'cash', 'book', 'tea', 'lantern', 'bag', 'sack', 'photo', 'flower'],
                  },
                },
                required: ['archetype', 'action'],
              },
            },
          },
        },
      },
      required: ['phase', 'emotion', 'sceneIndex', 'text'],
    };

    const storyResponseFormat = {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          caption: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          segments: {
            type: 'array',
            items: segmentSchema,
          },
        },
        required: ['title', 'caption', 'hashtags', 'segments'],
      },
    };

    const directorRule = aiDirector
      ? ` AI DIRECTOR MODE ON (${directorMood || 'Cinematic emotional direction'}): Set exact placeType (bari=house, dokan=shop, rasta=road/rickshaw, jongol=jungle/forest, bazar=market, cold_storage, khet=field, nodi=river, school, hospital, office), lightingMood, cameraAngle, uniqueEffect, sfx, and stageCast (1-10 active characters depending on script—2 if two talk, up to 10 if crowd/market/village) with full-body actions (walk, run, sit, stand_up, hug, lift_sack, pickup, look_back, cry, argue, cheer). First segment MUST be an intense 3-second scroll-stopping hook, and final segment MUST deliver a surprising emotional twist for comments/shares!`
      : ' Include placeType, lightingMood, sfx, and stageCast (1-10 characters matching the script). First segment MUST hook viewers in 3 seconds, and final segment MUST include an unforgettable twist!';

    for (const modelName of storyModels) {
      if (Date.now() < (modelCooldownUntil[modelName] || 0)) {
        continue;
      }
      try {
        if (targetSegments <= 16) {
          const interaction = await withTimeout(
            ai.interactions.create({
              model: modelName,
              store: false,
              generation_config: { thinking_level: 'low' },
              system_instruction:
                'You are an elite viral short-drama & YouTube storytelling director & screenwriter. ' +
                `LANGUAGE/DIALECT REQUIREMENT: ${regionMeta.scriptPrompt} ` +
                `Write EXACTLY ${targetSegments} rich spoken Bangla segments (~24 to 34 words EACH) spanning the complete ${durationSec}-second story from hook -> story -> twist -> emotional climax -> lesson. ` +
                'STRICT QUALITY RULES: Never open with clichés like "একটা কথা কি জানেন?". Open IMMEDIATELY inside gripping dialogue or tension. ' +
                'Vary sceneIndex (0-9) cleanly across scenes. Use ONLY emotion values: "happy", "sad", "angry", "news", "romantic".' +
                directorRule,
              input: `Topic: "${rawTopic}"\nLanguage/Dialect: ${regionMeta.scriptPrompt}\nVariation Seed: ${variationSeed}.\nRegional Vibe: ${preferredRegion.city} ${preferredRegion.river}.\nTarget Duration: ${durationSec}s (${targetSegments} scenes).\nReturn Title, 2-3 line Caption, Hashtags array, and ${targetSegments} segments.`,
              response_format: storyResponseFormat,
            }),
            20000,
            `${modelName} story timeout`
          );

          const rawJson = interaction.output_text?.trim();
          if (rawJson) {
            const parsed = JSON.parse(rawJson);
            if (Array.isArray(parsed?.segments) && parsed.segments.length >= Math.max(3, targetSegments - 2)) {
              res.json(decorateWithDirector({ ...parsed, visualSeed: freshVisualSeed }));
              return;
            }
          }
        } else {
          // 4 to 8 minutes (17 to 34 segments): Two-Act generation for a rich, full-length cohesive story
          const act1Count = Math.ceil(targetSegments / 2);
          const act2Count = targetSegments - act1Count;

          const act1Interaction = await withTimeout(
            ai.interactions.create({
              model: modelName,
              store: false,
              generation_config: { thinking_level: 'low' },
              system_instruction:
                'You are an elite Bangladeshi drama screenwriter writing PART 1 of a long, gripping story. ' +
                `LANGUAGE/DIALECT REQUIREMENT: ${regionMeta.scriptPrompt} ` +
                `Write EXACTLY ${act1Count} vivid spoken segments (~26 to 34 words EACH) covering the Hook, main characters' lives, struggles, and rising conflict up to a dramatic cliffhanger. ` +
                'Keep sceneIndex varied (0-9) and include stageCast for every scene.' +
                directorRule,
              input: `Topic: "${rawTopic}"\nVariation Seed: ${variationSeed}.\nRegional Vibe: ${preferredRegion.city} ${preferredRegion.river}.\nWrite Title, Caption, Hashtags, and Act 1 (${act1Count} segments). Do NOT conclude the story yet.`,
              response_format: storyResponseFormat,
            }),
            24000,
            `${modelName} act1 timeout`
          );

          const act1Raw = act1Interaction.output_text?.trim();
          if (act1Raw) {
            const act1Parsed = JSON.parse(act1Raw);
            const act1Segs = Array.isArray(act1Parsed?.segments) ? act1Parsed.segments : [];
            if (act1Segs.length >= 6) {
              const lastSummary = act1Segs
                .slice(-3)
                .map((s: { text?: string }) => s.text || '')
                .join(' ');

              const act2Interaction = await withTimeout(
                ai.interactions.create({
                  model: modelName,
                  store: false,
                  generation_config: { thinking_level: 'low' },
                  system_instruction:
                    'You are writing PART 2 (Climax, Resolution & Heart-Touching Lesson) continuing the exact same characters and story from Part 1. ' +
                    `LANGUAGE/DIALECT REQUIREMENT: ${regionMeta.scriptPrompt} ` +
                    `Write EXACTLY ${act2Count} rich spoken segments (~26 to 34 words EACH) continuing seamlessly without repeating Part 1, delivering the twist payoff, victory/justice, and strong emotional ending.` +
                    directorRule,
                  input: `Topic: "${rawTopic}"\nStory Title: "${act1Parsed.title || rawTopic}"\nPart 1 ended with: "${lastSummary}"\nContinue with EXACTLY ${act2Count} segments (phase mainly "twist" then "lesson").`,
                  response_format: storyResponseFormat,
                }),
                24000,
                `${modelName} act2 timeout`
              );

              const act2Raw = act2Interaction.output_text?.trim();
              if (act2Raw) {
                const act2Parsed = JSON.parse(act2Raw);
                const act2Segs = Array.isArray(act2Parsed?.segments) ? act2Parsed.segments : [];
                if (act2Segs.length >= 5) {
                  res.json(
                    decorateWithDirector({
                      title: act1Parsed.title || `${rawTopic} — পূর্ণাঙ্গ গল্প`,
                      caption: act1Parsed.caption || act2Parsed.caption || '',
                      hashtags: act1Parsed.hashtags || [],
                      visualSeed: freshVisualSeed,
                      segments: [...act1Segs, ...act2Segs].slice(0, targetSegments),
                    })
                  );
                  return;
                }
              }
            }
          }
        }
      } catch (err) {
        applyCooldownFromError(modelName, err);
      }
    }

    res.json(decorateWithDirector(buildLocalFallbackStory(rawTopic, durationSec)));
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

  // ============================================================
  // 14-FEATURE CREATOR STUDIO EXPANSION ROUTES
  // ============================================================

  // 1. Pro Dashboard Analytics
  app.get('/api/pro/analytics', (_req, res) => {
    const store = readStudioStore();
    const today = getTodayDateKey();
    const dailyEntry = store.analytics.daily[today] || { videosCreated: 0, downloads: 0 };
    const sorted = [...store.analytics.recentVideos].sort(
      (a, b) => b.views + b.downloads * 25 - (a.views + a.downloads * 25)
    );
    const top = sorted[0];

    res.json({
      todayDate: today,
      todayVideosCreated: dailyEntry.videosCreated,
      todayDownloads: dailyEntry.downloads,
      totalVideosCreated: store.analytics.totalVideosCreated,
      totalDownloads: store.analytics.totalDownloads,
      viralTopTitle: top?.title || 'রিকশাওয়ালা থেকে কোটিপতি — বাংলা ভাইরাল গল্প',
      viralTopViews: top?.views || Math.max(120, store.analytics.totalDownloads * 340),
      recentVideos: store.analytics.recentVideos.slice(0, 10),
    });
  });

  app.post('/api/pro/track', (req, res) => {
    const event = typeof req.body?.event === 'string' ? req.body.event : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const category = typeof req.body?.category === 'string' ? req.body.category.trim() : 'story';

    const store = readStudioStore();
    const today = getTodayDateKey();
    if (!store.analytics.daily[today]) {
      store.analytics.daily[today] = { videosCreated: 0, downloads: 0 };
    }

    if (event === 'video_created') {
      store.analytics.daily[today].videosCreated += 1;
      store.analytics.totalVideosCreated += 1;
      if (title) {
        store.analytics.recentVideos.unshift({
          id: `vid-${Date.now()}`,
          title: title.slice(0, 110),
          category,
          downloads: 0,
          views: 150 + Math.floor(Math.random() * 900),
          createdAt: new Date().toISOString(),
        });
        store.analytics.recentVideos = store.analytics.recentVideos.slice(0, 30);
      }
    } else if (event === 'video_downloaded') {
      store.analytics.daily[today].downloads += 1;
      store.analytics.totalDownloads += 1;
      if (title) {
        const existing = store.analytics.recentVideos.find((v) => v.title === title.slice(0, 110));
        if (existing) {
          existing.downloads += 1;
          existing.views += 220;
        } else {
          store.analytics.recentVideos.unshift({
            id: `vid-${Date.now()}`,
            title: title.slice(0, 110),
            category,
            downloads: 1,
            views: 340,
            createdAt: new Date().toISOString(),
          });
          store.analytics.recentVideos = store.analytics.recentVideos.slice(0, 30);
        }
      }
    }

    writeStudioStore(store);
    res.json({ ok: true });
  });

  // 2. Client Order System (Entirebazar Integrated)
  app.get('/api/orders', (_req, res) => {
    const store = readStudioStore();
    res.json({ orders: store.clientOrders });
  });

  app.post('/api/orders', (req, res) => {
    const customerName =
      typeof req.body?.customerName === 'string' ? req.body.customerName.trim() : '';
    const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
    const shopName = typeof req.body?.shopName === 'string' ? req.body.shopName.trim() : '';
    const category =
      typeof req.body?.category === 'string' ? req.body.category.trim() : 'দোকানের ভিডিও';
    const brief = typeof req.body?.brief === 'string' ? req.body.brief.trim() : '';
    const amountBdt = Math.max(50, Number(req.body?.amountBdt || 200));
    const bKashTrxId =
      typeof req.body?.bKashTrxId === 'string' ? req.body.bKashTrxId.trim() : '';

    if (!customerName || !brief) {
      res.status(400).json({ error: 'কাস্টমারের নাম এবং ভিডিওর বিবরণ লিখুন।' });
      return;
    }

    const store = readStudioStore();
    const order = {
      id: `ORD-${Date.now().toString().slice(-6)}`,
      customerName,
      phone,
      shopName: shopName || customerName,
      category,
      brief,
      amountBdt,
      bKashTrxId: bKashTrxId || 'PENDING-BKASH',
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };
    store.clientOrders.unshift(order);
    writeStudioStore(store);
    res.json({ ok: true, order });
  });

  app.patch('/api/orders/:id', (req, res) => {
    const id = req.params.id;
    const store = readStudioStore();
    const order = store.clientOrders.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'অর্ডার পাওয়া যায়নি।' });
      return;
    }
    if (req.body?.status === 'pending' || req.body?.status === 'in_progress' || req.body?.status === 'delivered') {
      order.status = req.body.status;
    }
    if (typeof req.body?.deliveryVideoUrl === 'string') {
      order.deliveryVideoUrl = req.body.deliveryVideoUrl.trim();
    }
    if (typeof req.body?.deliveryNote === 'string') {
      order.deliveryNote = req.body.deliveryNote.trim();
    }
    writeStudioStore(store);
    res.json({ ok: true, order });
  });

  // 3. Scheduled Posting Queue (Facebook & TikTok Auto-Poster)
  app.get('/api/schedule', (_req, res) => {
    const store = readStudioStore();
    const mapped = store.scheduledPosts.map((j) => ({
      id: j.id,
      title: j.title,
      description: j.description,
      hashtags: j.hashtags,
      aspectRatio: j.aspectRatio,
      extension: j.extension,
      platforms: j.platforms,
      publishAtIso: j.publishAtIso,
      status: j.status,
      resultSummary: j.resultSummary,
      createdAt: j.createdAt,
    }));
    res.json({ jobs: mapped, items: mapped });
  });

  app.post('/api/schedule', (req, res) => {
    const uploadId = typeof req.body?.uploadId === 'string' ? req.body.uploadId.trim() : '';
    const uploadPath = uploadId ? getSafeUploadPath(uploadId) : null;
    const videoBase64 = typeof req.body?.videoBase64 === 'string' ? req.body.videoBase64.trim() : '';

    if ((!uploadPath || !fs.existsSync(uploadPath)) && !videoBase64) {
      res.status(400).json({ error: 'শিডিউল করার আগে ভিডিও ফাইল আপলোড সম্পন্ন করুন।' });
      return;
    }

    const publishAtIso =
      typeof req.body?.publishAtIso === 'string' ? req.body.publishAtIso.trim() : '';
    const publishDate = new Date(publishAtIso);
    if (!publishAtIso || Number.isNaN(publishDate.getTime())) {
      res.status(400).json({ error: 'সঠিক তারিখ ও সময় নির্বাচন করুন।' });
      return;
    }

    ensureStoreDirs();
    const jobId = `sch-${Date.now()}-${Math.floor(Math.random() * 999)}`;
    const ext = req.body?.extension === 'webm' ? 'webm' : 'mp4';
    const storedVideoPath = path.join(SCHEDULED_VIDEOS_DIR, `${jobId}.${ext}`);
    try {
      if (uploadPath && fs.existsSync(uploadPath)) {
        fs.copyFileSync(uploadPath, storedVideoPath);
        cleanupChunkedUpload(uploadId);
      } else {
        const cleanB64 = videoBase64.replace(/^data:[^;]+;base64,/, '');
        fs.writeFileSync(storedVideoPath, Buffer.from(cleanB64, 'base64'));
      }
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'ভিডিও সংরক্ষণ ব্যর্থ।' });
      return;
    }

    const store = readStudioStore();
    const job = {
      id: jobId,
      title: (typeof req.body?.title === 'string' ? req.body.title : 'Scheduled Video').slice(0, 140),
      description: typeof req.body?.description === 'string' ? req.body.description : '',
      hashtags: typeof req.body?.hashtags === 'string' ? req.body.hashtags : '',
      aspectRatio: (req.body?.aspectRatio === '16:9'
        ? '16:9'
        : req.body?.aspectRatio === '4:5'
          ? '4:5'
          : '9:16') as '9:16' | '16:9' | '4:5',
      extension: ext,
      videoPath: storedVideoPath,
      platforms: {
        facebook: Boolean(req.body?.platforms?.facebook),
        youtube: Boolean(req.body?.platforms?.youtube),
        tiktok: Boolean(req.body?.platforms?.tiktok),
      },
      tokens: {
        facebookToken:
          typeof req.body?.tokens?.facebookToken === 'string'
            ? req.body.tokens.facebookToken.trim()
            : '',
        youtubeToken:
          typeof req.body?.tokens?.youtubeToken === 'string'
            ? req.body.tokens.youtubeToken.trim()
            : '',
        tiktokToken:
          typeof req.body?.tokens?.tiktokToken === 'string'
            ? req.body.tokens.tiktokToken.trim()
            : '',
      },
      publishAtIso: publishDate.toISOString(),
      status: 'pending' as const,
      createdAt: new Date().toISOString(),
    };

    store.scheduledPosts.unshift(job);
    writeStudioStore(store);

    const summary = {
      id: job.id,
      title: job.title,
      description: job.description,
      hashtags: job.hashtags,
      aspectRatio: job.aspectRatio,
      extension: job.extension,
      platforms: job.platforms,
      publishAtIso: job.publishAtIso,
      status: job.status,
      createdAt: job.createdAt,
    };

    res.json({ ok: true, job: summary, item: summary });
  });

  app.delete('/api/schedule/:id', (req, res) => {
    const store = readStudioStore();
    const target = store.scheduledPosts.find((j) => j.id === req.params.id);
    if (target && target.videoPath && fs.existsSync(target.videoPath)) {
      try {
        fs.unlinkSync(target.videoPath);
      } catch {
        // ignore
      }
    }
    store.scheduledPosts = store.scheduledPosts.filter((j) => j.id !== req.params.id);
    writeStudioStore(store);
    res.json({ ok: true });
  });

  // 4. AI Script Writer ("গল্প লিখে দাও") — supports 30s to 8 minutes (480s)
  app.post('/api/ai/write-story', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const durationSec = Math.min(480, Math.max(30, Number(req.body?.durationSec || 120)));
    const targetWords = Math.max(65, Math.min(1080, Math.round((durationSec / 60) * 125)));
    const targetMinLabel = `${Math.round((durationSec / 60) * 10) / 10} মিনিট`;
    const languageRegion =
      typeof req.body?.languageRegion === 'string' &&
      REGION_LANGUAGE_SERVER_MAP[req.body.languageRegion]
        ? req.body.languageRegion
        : 'standard_bn';
    const regionMeta = REGION_LANGUAGE_SERVER_MAP[languageRegion];

    if (!prompt) {
      res.status(400).json({ error: 'কী ধরনের গল্প চান তা লিখুন।' });
      return;
    }

    const buildFallbackWritten = () => {
      const wantHorror = /ভূত|horror|ভয়|রাত/i.test(prompt);
      const wantComedy = /হাসি|মজা|comedy|funny/i.test(prompt);
      if (durationSec >= 180) {
        const longStory = buildLocalFallbackStory(prompt, durationSec);
        return {
          title: longStory.title,
          fullScriptText: longStory.segments.map((s) => s.text).join('\n'),
          emotion: wantHorror ? 'news' : wantComedy ? 'happy' : 'sad',
        };
      }
      const lines = wantHorror
        ? [
            'রাত ঠিক দুইটা—হঠাৎ দরজায় তিনবার নক পড়ল, অথচ বাইরে ঘুটঘুটে অন্ধকারে কেউ নেই!',
            'ভয়ে কাঁপতে কাঁপতে টর্চ জ্বালিয়ে দেখি, বারান্দার আয়নায় আবছা একটা ছায়া আমাদের দিকেই তাকিয়ে আছে!',
            'ঠিক তখনই বাতাসের সাথে ফিসফিস করে কেউ বলে উঠল—"আজ এই বাড়ি থেকে কেউ বেরোতে পারবে না!"',
            'দোতলার তালাবদ্ধ ঘরে গিয়ে পেলাম শত বছরের পুরোনো একটা ডায়েরি—যেখানে আজকের রাতের কথাই লেখা!',
            'ভোরের আজান পড়তেই অদ্ভুত ছায়াটা মিলিয়ে গেল, কিন্তু দরজার হাতলে রয়ে গেল বরফের মতো ঠান্ডা দাগ!',
          ]
        : wantComedy
          ? [
              'বন্ধু বলল—"চল আজ থেকে একদম কড়া ডায়েট!" আর দশ মিনিট পরেই তিন প্লেট কাচ্চি সামনে নিয়ে বসল!',
              'দোকানদার তো অবাক—"ভাই, আপনার ডায়েট কি বিরিয়ানি দিয়ে শুরু হয় নাকি?"',
              'বিল দেওয়ার সময় দেখি বন্ধু পকেট হাতড়াচ্ছে আর বলছে—"ভাই, আমার মানিব্যাগ তো মনে হয় বাসায় ঘুমাচ্ছে!"',
              'হাসতে হাসতে পেটে খিল ধরে যাবে—আপনার এমন কোন বন্ধু আছে কমেন্টে মেনশন দিয়ে যান!',
            ]
          : [
              `"${prompt}" — এমন এক বাস্তব মুহূর্ত যা শুনলে আপনার হৃদয় ছুঁয়ে যাবে!`,
              'সকাল থেকে রাত পর্যন্ত অক্লান্ত পরিশ্রম করেও হাল ছাড়েনি সে, বুকে ছিল শুধু মায়ের দোয়া আর সততা।',
              'মাঝপথে কঠিন বিপদ এলেও বিশ্বাস হারায়নি এক মুহূর্তের জন্য, প্রতিটি বাধাকেই বানিয়েছে সিঁড়ি।',
              'আজ পুরো এলাকার মানুষ তার সাফল্যে গর্বিত—মনে রাখবেন, সৎ পরিশ্রম কখনোই বৃথা যায় না!',
            ];
      const baseCount = Math.max(3, Math.min(lines.length, Math.round(durationSec / 25)));
      return {
        title: `${prompt.slice(0, 55)} (${targetMinLabel})`,
        fullScriptText: lines.slice(0, baseCount).join('\n'),
        emotion: wantHorror ? 'news' : wantComedy ? 'happy' : 'sad',
      };
    };

    if (!ai) {
      res.json(buildFallbackWritten());
      return;
    }

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction:
            `You are a fast creative Bangla screenwriter. Write in ${regionMeta.scriptPrompt} ` +
            `Produce a complete, engaging spoken voice-over script of approximately ${targetWords} Bangla words (matched for a ${targetMinLabel} video), split into short punchy lines separated by newlines, with vivid dialogue quotes, rich characters walking/acting, twist, and clear emotional payoff. Return JSON.`,
          input: `User Request: "${prompt}"\nTarget Duration: ${durationSec} seconds (~${targetWords} words)\nLanguage/Dialect: ${regionMeta.scriptPrompt}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                fullScriptText: { type: 'string' },
                emotion: {
                  type: 'string',
                  enum: ['happy', 'sad', 'angry', 'news', 'romantic'],
                },
              },
              required: ['title', 'fullScriptText', 'emotion'],
            },
          },
        }),
        22000,
        'write-story timeout'
      );

      const raw = interaction.output_text?.trim();
      if (raw) {
        res.json(JSON.parse(raw));
        return;
      }
    } catch {
      // fall through cleanly
    }
    res.json(buildFallbackWritten());
  });

  // 5. Voice-to-Video Transcribe & Build Story ("গল্প বললেই ভিডিও")
  app.post('/api/ai/transcribe-story', async (req, res) => {
    const audioBase64 =
      typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType =
      typeof req.body?.mimeType === 'string' && req.body.mimeType.trim()
        ? req.body.mimeType.trim()
        : 'audio/webm';
    const browserTranscript =
      typeof req.body?.browserTranscript === 'string'
        ? req.body.browserTranscript.trim()
        : '';
    const languageRegion =
      typeof req.body?.languageRegion === 'string' &&
      REGION_LANGUAGE_SERVER_MAP[req.body.languageRegion]
        ? req.body.languageRegion
        : 'standard_bn';
    const regionMeta = REGION_LANGUAGE_SERVER_MAP[languageRegion];

    let transcriptText = browserTranscript;

    if (audioBase64 && audioAi) {
      try {
        const transInteraction = await withTimeout(
          audioAi.interactions.create({
            model: 'gemini-3.5-transcribe',
            input: [
              {
                type: 'audio',
                data: audioBase64,
                mime_type: mimeType,
              },
              {
                type: 'text',
                text: 'Transcribe the spoken story audio accurately word for word in its spoken language (Bengali or English or other). Return ONLY the transcript text.',
              },
            ],
            store: false,
          }),
          15000,
          'transcribe timeout'
        );
        const extracted = transInteraction.output_text?.trim();
        if (extracted) transcriptText = extracted;
      } catch {
        // fallback to browserTranscript if available
      }
    }

    if (!transcriptText) {
      transcriptText = 'একটা গরিব রিকশাচালক ছিল, সে সততার সাথে সংসার চালাতো';
    }

    if (!ai) {
      const base = buildLocalFallbackStory(transcriptText);
      res.json({
        transcript: transcriptText,
        ...base,
        fullScriptText: base.segments.map((s) => s.text).join(' '),
      });
      return;
    }

    try {
      const storyRes = await withTimeout(
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction:
            'Turn the user spoken story seed into a complete 8-segment cinematic Reels video script, keeping all authentic feelings and characters from what they spoke! ' +
            `Language/Dialect: ${regionMeta.scriptPrompt}`,
          input: `Spoken Voice Idea: "${transcriptText}"`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                caption: { type: 'string' },
                fullScriptText: { type: 'string' },
                segments: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      phase: { type: 'string', enum: ['hook', 'story', 'twist', 'lesson'] },
                      emotion: {
                        type: 'string',
                        enum: ['happy', 'sad', 'angry', 'news', 'romantic'],
                      },
                      sceneIndex: { type: 'integer' },
                      text: { type: 'string' },
                    },
                    required: ['phase', 'emotion', 'sceneIndex', 'text'],
                  },
                },
              },
              required: ['title', 'caption', 'fullScriptText', 'segments'],
            },
          },
        }),
        14000,
        'transcribe-expand timeout'
      );

      const rawJson = storyRes.output_text?.trim();
      if (rawJson) {
        const parsed = JSON.parse(rawJson);
        res.json({
          transcript: transcriptText,
          ...parsed,
          hashtags: ['#EntireCreator', '#BanglaGolpo', '#VoiceStory', '#Entirebazar', '#ViralVideo'],
        });
        return;
      }
    } catch {
      // fallback below
    }

    const fallback = buildLocalFallbackStory(transcriptText);
    res.json({
      transcript: transcriptText,
      ...fallback,
      fullScriptText: fallback.segments.map((s) => s.text).join(' '),
    });
  });

  // 6. 4 Specialty Video Generators (School, Missing/Complaint, Islamic, Kids Name Rhyme)
  app.post('/api/generate-specialty-video', async (req, res) => {
    type SpecialtyKind = 'school' | 'complaint' | 'islamic' | 'baby_rhyme';
    const rawKind = req.body?.kind ?? req.body?.mode;
    const kind = (['school', 'complaint', 'islamic', 'baby_rhyme'].includes(rawKind)
      ? rawKind
      : 'school') as SpecialtyKind;
    const rawName = req.body?.primaryName ?? req.body?.name;
    const primaryName = typeof rawName === 'string' ? rawName.trim() : '';
    const rawPhone = req.body?.phoneOrAddress ?? req.body?.phone;
    const phoneOrAddress = typeof rawPhone === 'string' ? rawPhone.trim() : '';
    const details = typeof req.body?.details === 'string' ? req.body.details.trim() : '';
    const languageRegion =
      typeof req.body?.languageRegion === 'string' &&
      REGION_LANGUAGE_SERVER_MAP[req.body.languageRegion]
        ? req.body.languageRegion
        : 'standard_bn';
    const regionMeta = REGION_LANGUAGE_SERVER_MAP[languageRegion];

    const buildFallbackSpecialty = () => {
      if (kind === 'school') {
        const schoolName = primaryName || 'নবদিগন্ত মডেল স্কুল';
        return {
          kind,
          mode: kind,
          title: `🏫 ${schoolName} — নতুন শিক্ষাবর্ষে ভর্তি চলছে!`,
          caption: `${schoolName}-এ প্লে থেকে দশম শ্রেণি পর্যন্ত ভর্তি চলছে!\nবিস্তারিত জানতে যোগাযোগ করুন: ${phoneOrAddress || '০১৭০০-০০০০০০'}`,
          hashtags: '#SchoolAdmission #EducationBD #EntireCreator #Entirebazar #Bangladesh',
          thumbnailHeadline: `${schoolName.slice(0, 18)} ভর্তি চলছে`,
          segments: [
            {
              phase: 'hook',
              emotion: 'happy',
              sceneIndex: 6,
              speaker: 'female',
              speakerLabel: 'উপস্থাপিকা',
              text: `সুখবর! আপনার সন্তানের উজ্জ্বল ভবিষ্যৎ গড়তে "${schoolName}"-এ নতুন শিক্ষাবর্ষে ভর্তি চলছে!`,
            },
            {
              phase: 'story',
              emotion: 'news',
              sceneIndex: 3,
              speaker: 'male',
              speakerLabel: 'অধ্যক্ষ',
              text: `${details || 'ডিজিটাল ক্লাসরুম, অভিজ্ঞ শিক্ষকমণ্ডলী, নিরাপদ ক্যাম্পাস এবং আনন্দময় পড়াশোনার পরিবেশ'} নিয়েই আমাদের এই আদর্শ বিদ্যাপীঠ।`,
            },
            {
              phase: 'lesson',
              emotion: 'happy',
              sceneIndex: 9,
              speaker: 'female',
              speakerLabel: 'উপস্থাপিকা',
              text: `আসন সংখ্যা সীমিত! আজই ভর্তি ফর্ম সংগ্রহ করতে যোগাযোগ করুন: ${phoneOrAddress || 'অফিস কক্ষে সরাসরি আসুন'}।`,
            },
          ],
        };
      }

      if (kind === 'complaint') {
        const subject = primaryName || 'জরুরি হারানো ও অভিযোগ বার্তা';
        return {
          kind,
          mode: kind,
          title: `📢 জরুরি সতর্কতা: ${subject}`,
          caption: `${subject} — কোনো সন্ধান বা তথ্য পেলে দ্রুত কল করুন: ${phoneOrAddress || '০১৭০০-০০০০০০'}\nএকটি শেয়ার অনেক উপকার করতে পারে!`,
          hashtags: '#BreakingAlert #MissingAlert #JusticeBD #EntireCreator #Bangladesh',
          thumbnailHeadline: 'জরুরি সন্ধান / অভিযোগ 📢',
          segments: [
            {
              phase: 'hook',
              emotion: 'angry',
              sceneIndex: 5,
              speaker: 'male',
              speakerLabel: 'সংবাদ সতর্কতা',
              text: `জরুরি ঘোষণা ও এলাকাবাসীর দৃষ্টি আকর্ষণ! "${subject}" সংক্রান্ত একটি অত্যন্ত গুরুত্বপূর্ণ তথ্য সবার সাথে শেয়ার করছি!`,
            },
            {
              phase: 'story',
              emotion: 'news',
              sceneIndex: 4,
              speaker: 'male',
              speakerLabel: 'প্রতিবেদন',
              text: `${details || 'অত্যন্ত কষ্টের সাথে জানাচ্ছি আমাদের অতি প্রয়োজনীয় সম্পদ ও ন্যায্য অধিকার নিয়ে জরুরি সাহায্য প্রয়োজন।'} স্ক্রিনে দেওয়া ছবি ভালো করে দেখুন!`,
            },
            {
              phase: 'lesson',
              emotion: 'angry',
              sceneIndex: 6,
              speaker: 'male',
              speakerLabel: 'যোগাযোগ',
              text: `কেউ কোনো সন্ধান পেলে বা সাহায্য করতে চাইলে অনুগ্রহ করে কল করুন: ${phoneOrAddress || '০১৭০০-০০০০০০'}। দয়া করে ভিডিওটি শেয়ার করুন!`,
            },
          ],
        };
      }

      if (kind === 'islamic') {
        const topic = details || primaryName || 'ধৈর্য ও মা-বাবার খেদমতের পুরস্কার';
        return {
          kind,
          mode: kind,
          title: `🕌 ${topic} — হৃদয় জুড়ানো ইসলামিক বয়ান`,
          caption: `${topic}\nভিডিওটি ভালো লাগলে 'সুবহানাল্লাহ' লিখে শেয়ার করে সদকায়ে জারিয়ায় অংশ নিন।`,
          hashtags: '#IslamicVideo #BanglaWaz #DeenIslam #EntireCreator #MuslimUmmah',
          thumbnailHeadline: `${topic.slice(0, 20)} 🕌`,
          segments: [
            {
              phase: 'hook',
              emotion: 'romantic',
              sceneIndex: 7,
              speaker: 'male',
              speakerLabel: primaryName || 'ইসলামিক আলোচক',
              text: `বিসমিল্লাহির রাহমানির রাহিম! প্রিয় ভাই ও বোনেরা, আজ "${topic}" নিয়ে এমন একটি কথা শুনুন যা হৃদয়ে প্রশান্তি এনে দেবে।`,
            },
            {
              phase: 'story',
              emotion: 'sad',
              sceneIndex: 2,
              speaker: 'male',
              speakerLabel: primaryName || 'ইসলামিক আলোচক',
              text: `আল্লাহ তাআলা ধৈর্যশীল বান্দার অশ্রু কখনো বিফলে যেতে দেন না—"${topic}"-এর মাধ্যমেই জীবনে বরকত ও শান্তি নেমে আসে।`,
            },
            {
              phase: 'lesson',
              emotion: 'romantic',
              sceneIndex: 9,
              speaker: 'male',
              speakerLabel: 'দোয়া',
              text: `আসুন আমরা পাঁচ ওয়াক্ত নামাজ ও সৎ কর্মের মাধ্যমে আল্লাহর নৈকট্য লাভ করি। ভালো লাগলে শেয়ার করে সবার মাঝে ছড়িয়ে দিন।`,
            },
          ],
        };
      }

      // baby_rhyme
      const babyName = primaryName || 'আরাফাত';
      return {
        kind,
        mode: kind,
        title: `👶 ${babyName}-এর মজার ছড়া — বাচ্চার স্পেশাল ভিডিও!`,
        caption: `আমাদের সোনামণি ${babyName}-এর নিজের নাম দিয়ে তৈরি রঙিন বাংলা ছড়া!\nআপনার বাচ্চার নামেও বানাতে চান? Entire Creator স্টুডিওতে অর্ডার করুন (মাত্র ২০০ টাকা)।`,
        hashtags: '#BanglaChora #KidsRhyme #BabyVideo #EntireCreator #Entirebazar',
        thumbnailHeadline: `${babyName}-এর ছড়া 👶`,
        segments: [
          {
            phase: 'hook',
            emotion: 'happy',
            sceneIndex: 9,
            speaker: 'female',
            speakerLabel: 'ছড়ার দিদিমণি',
            text: `আয় আয় চাঁদ মামা, টিপ দিয়ে যা—আমাদের মিষ্টি সোনামণি ${babyName}-এর কপালে দিয়ে যা!`,
          },
          {
            phase: 'story',
            emotion: 'happy',
            sceneIndex: 0,
            speaker: 'female',
            speakerLabel: 'ছড়ার দিদিমণি',
            text: `রঙিন প্রজাপতি নাচে বাগানে, পাখিরা গায় গান—সোনা ${babyName} হাসলে ভরে যায় মা-বাবার প্রাণ! ${details || ''}`.trim(),
          },
          {
            phase: 'lesson',
            emotion: 'happy',
            sceneIndex: 8,
            speaker: 'female',
            speakerLabel: 'ছড়ার দিদিমণি',
            text: `সবাই মিলে তালি দাও—আমাদের লক্ষ্মী ${babyName} বড় হয়ে সবার মুখ উজ্জ্বল করবে ইনশাআল্লাহ!`,
          },
        ],
      };
    };

    if (!ai) {
      res.json(buildFallbackSpecialty());
      return;
    }

    const promptMap: Record<SpecialtyKind, string> = {
      school: `Create a persuasive 30-second (4 energetic segments) school admission video advertisement for school "${primaryName || 'আদর্শ স্কুল'}". Details: "${details}". Contact/Location: "${phoneOrAddress}".`,
      complaint: `Create a clear, urgent missing/complaint public appeal video script (4 crisp segments) about "${primaryName || 'হারানো/অভিযোগ'}". Facts: "${details}". Phone: "${phoneOrAddress}". Urge viewers to share and call.`,
      islamic: `Create a deeply respectful, soulful Islamic waz / reminder video script (4 segments) on "${primaryName || 'ধৈর্য ও দোয়া'}". Notes: "${details}". Include gentle heartfelt reflection and ending dua.`,
      baby_rhyme: `Create a joyful, catchy personalized Bangla children's rhyme video script (4 playful rhythmic segments) featuring child's name "${primaryName || 'আরাফাত'}" prominently in every rhyme! Notes: "${details}".`,
    };

    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          store: false,
          generation_config: { thinking_level: 'low' },
          system_instruction:
            `Write in ${regionMeta.scriptPrompt} Return crisp structured JSON for a short 30-45s vertical/horizontal video.`,
          input: promptMap[kind],
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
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
                      text: { type: 'string' },
                    },
                    required: ['phase', 'speaker', 'speakerLabel', 'emotion', 'sceneIndex', 'text'],
                  },
                },
              },
              required: ['title', 'caption', 'hashtags', 'thumbnailHeadline', 'segments'],
            },
          },
        }),
        14000,
        'specialty-video timeout'
      );

      const raw = interaction.output_text?.trim();
      if (raw) {
        res.json({ kind, mode: kind, ...JSON.parse(raw) });
        return;
      }
    } catch {
      // fallback cleanly
    }

    res.json(buildFallbackSpecialty());
  });

  // Background Scheduled Post Runner (checks every 15s for due Facebook / TikTok / YouTube jobs)
  let scheduleTickBusy = false;
  setInterval(() => {
    if (scheduleTickBusy) return;
    scheduleTickBusy = true;
    void (async () => {
      try {
        const store = readStudioStore();
        const nowMs = Date.now();
        let dirty = false;

        for (const job of store.scheduledPosts) {
          if (job.status !== 'pending') continue;
          if (new Date(job.publishAtIso).getTime() > nowMs) continue;
          if (!job.videoPath || !fs.existsSync(job.videoPath)) {
            job.status = 'failed';
            job.resultSummary = 'ভিডিও ফাইল সার্ভারে পাওয়া যায়নি।';
            dirty = true;
            continue;
          }

          const videoBuffer = fs.readFileSync(job.videoPath);
          const fullCaption = `${job.title}\n\n${job.description}\n\n${job.hashtags}`.trim();
          const mimeType = job.extension === 'mp4' ? 'video/mp4' : 'video/webm';
          const outcomes: string[] = [];
          let anyOk = false;

          if (job.platforms.facebook && job.tokens.facebookToken) {
            try {
              const page = await resolveFacebookPage(job.tokens.facebookToken);
              const form = new FormData();
              form.append(
                'source',
                new Blob([new Uint8Array(videoBuffer)], { type: mimeType }),
                `scheduled.${job.extension}`
              );
              form.append('title', job.title);
              form.append('description', fullCaption);
              form.append('access_token', page.pageAccessToken);
              const fbRes = await fetch(
                `https://graph-video.facebook.com/v21.0/${encodeURIComponent(page.pageId)}/videos`,
                { method: 'POST', body: form }
              );
              const fbJson = await safeParseFetchJson<{ id?: string; error?: { message?: string } }>(
                fbRes,
                'Scheduled Facebook'
              );
              if (fbRes.ok && fbJson.id) {
                anyOk = true;
                outcomes.push(`FB OK (${fbJson.id})`);
              } else {
                outcomes.push(`FB: ${fbJson.error?.message || fbRes.status}`);
              }
            } catch (e) {
              outcomes.push(`FB: ${e instanceof Error ? e.message : 'failed'}`);
            }
          }

          if (job.platforms.tiktok && job.tokens.tiktokToken) {
            try {
              const initRes = await fetch(
                'https://open.tiktokapis.com/v2/post/publish/video/init/',
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${job.tokens.tiktokToken}`,
                    'Content-Type': 'application/json; charset=UTF-8',
                  },
                  body: JSON.stringify({
                    post_info: {
                      title: `${job.title} ${job.hashtags}`.slice(0, 150),
                      privacy_level: 'PUBLIC_TO_EVERYONE',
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
              const initJson = await safeParseFetchJson<{ data?: { upload_url?: string } }>(
                initRes,
                'Scheduled TikTok'
              );
              if (initRes.ok && initJson.data?.upload_url) {
                const putRes = await fetch(initJson.data.upload_url, {
                  method: 'PUT',
                  headers: {
                    'Content-Type': mimeType,
                    'Content-Range': `bytes 0-${videoBuffer.length - 1}/${videoBuffer.length}`,
                  },
                  body: new Uint8Array(videoBuffer),
                });
                if (putRes.ok) {
                  anyOk = true;
                  outcomes.push('TikTok OK');
                } else {
                  outcomes.push(`TikTok HTTP ${putRes.status}`);
                }
              } else {
                outcomes.push('TikTok init error');
              }
            } catch (e) {
              outcomes.push(`TikTok: ${e instanceof Error ? e.message : 'failed'}`);
            }
          }

          job.status = anyOk ? 'posted' : 'failed';
          job.resultSummary =
            outcomes.join(' · ') || 'প্ল্যাটফর্ম টোকেন যুক্ত না থাকায় অটো-পোস্ট হয়নি।';
          dirty = true;
        }

        if (dirty) {
          writeStudioStore(store);
        }
      } catch {
        // keep interval alive safely
      } finally {
        scheduleTickBusy = false;
      }
    })();
  }, 15000);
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
