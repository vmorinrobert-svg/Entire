import type { AnalyzedSentence, EmotionId, EmotionProfile, VoicePreset, VoiceSettings } from '../types/voice';

export const DEFAULT_SAMPLE_TEXT =
  'Assalamualaikum, Desher sera offer cholche Entirebazar e!';

export const EMOTION_PROFILES: Record<EmotionId, EmotionProfile> = {
  happy: {
    id: 'happy',
    emoji: '😊',
    label: 'HAPPY',
    banglaLabel: 'খুশি ও প্রাণবন্ত',
    styleNote: 'জোরে, হাসিখুশি কণ্ঠ',
    speed: 1.15,
    pitch: 1.2,
    volume: 1.0,
    cloudPitchSemitones: 4.0,
    accentClass: 'text-amber-300',
    borderClass: 'border-amber-500/35',
    surfaceClass: 'bg-amber-500/10',
    keywords: [
      'khushi',
      'valo lagche',
      'bhalo lagche',
      'offer',
      'viral',
      'moja',
      'char',
      'discount',
      'sera',
      'shera',
      'anondo',
      'darun',
      'shagotom',
      'asun',
      'dhamaka',
      'bumper',
      'খুশি',
      'ভালো লাগছে',
      'ভাল লাগছে',
      'অফার',
      'ভাইরাল',
      'মজা',
      'ছাড়',
      'ছাড়',
      'সেরা',
      'আনন্দ',
      'দারুণ',
      'ধামাকা',
      'আসুন',
    ],
  },
  sad: {
    id: 'sad',
    emoji: '😢',
    label: 'SAD',
    banglaLabel: 'দুঃখ ও আবেগ',
    styleNote: 'আস্তে, মন খারাপ কণ্ঠ',
    speed: 1.0,
    pitch: 0.88,
    volume: 0.94,
    cloudPitchSemitones: -4.5,
    accentClass: 'text-sky-300',
    borderClass: 'border-sky-500/35',
    surfaceClass: 'bg-sky-500/10',
    keywords: [
      'mon kharap',
      'kosto',
      'koshto',
      'kanna',
      'dukkho',
      'dukho',
      'bedona',
      'eka',
      'bidai',
      'harano',
      'চোখের জল',
      'মন খারাপ',
      'কষ্ট',
      'কান্না',
      'দুঃখ',
      'বেদনা',
      'একা',
      'বিদায়',
      'বিদায়',
    ],
  },
  angry: {
    id: 'angry',
    emoji: '😡',
    label: 'ANGRY',
    banglaLabel: 'রাগী ও কড়া',
    styleNote: 'চিল্লিয়ে, জোরালো কণ্ঠ',
    speed: 1.2,
    pitch: 1.15,
    volume: 1.0,
    cloudPitchSemitones: 2.5,
    accentClass: 'text-rose-300',
    borderClass: 'border-rose-500/35',
    surfaceClass: 'bg-rose-500/10',
    keywords: [
      'taka kobe diba',
      'beyadob',
      'rag',
      'raag',
      'faltu',
      'baje',
      'chup',
      'birokto',
      'sabdhan',
      'টাকা কবে দিবা',
      'বেয়াদব',
      'বেয়াদব',
      'রাগ',
      'ফালতু',
      'বাজে',
      'চুপ',
      'বিরক্ত',
      'সাবধান',
    ],
  },
  news: {
    id: 'news',
    emoji: '📰',
    label: 'NEWS',
    banglaLabel: 'সংবাদ পাঠক',
    styleNote: 'স্পষ্ট নিউজ প্রেজেন্টার',
    speed: 1.05,
    pitch: 0.95,
    volume: 1.0,
    cloudPitchSemitones: -1.0,
    accentClass: 'text-emerald-300',
    borderClass: 'border-emerald-500/35',
    surfaceClass: 'bg-emerald-500/10',
    keywords: [
      'aj pabna te',
      'prodhanmontri bolen',
      'news',
      'sangbad',
      'shongbad',
      'breaking',
      'headline',
      'khobor',
      'udbodhon',
      'sorkar',
      'aj dhaka',
      'aj chattogram',
      'aj sylhet',
      'aj bangladesh',
      'আজ ঢাকায়',
      'আজ চট্টগ্রামে',
      'আজ সিলেটে',
      'আজ পাবনাতে',
      'আজ পাবনায়',
      'আজ পাবনায়',
      'প্রধানমন্ত্রী বলেন',
      'নিউজ',
      'সংবাদ',
      'খবর',
      'ব্রেকিং',
      'শিরোনাম',
      'প্রতিবেদন',
    ],
  },
  romantic: {
    id: 'romantic',
    emoji: '❤️',
    label: 'ROMANTIC',
    banglaLabel: 'রোমান্টিক ও মিষ্টি',
    styleNote: 'আস্তে, মিষ্টি কণ্ঠ',
    speed: 0.88,
    pitch: 1.15,
    volume: 0.88,
    cloudPitchSemitones: 2.0,
    accentClass: 'text-pink-300',
    borderClass: 'border-pink-500/35',
    surfaceClass: 'bg-pink-500/10',
    keywords: [
      'valobasi',
      'bhalobasi',
      'valobashi',
      'bhalobashi',
      'tumi',
      'tomake',
      'priyo',
      'prem',
      'moner manush',
      'swapno',
      'ভালোবাসি',
      'ভালবাসি',
      'তুমি',
      'তোমাকে',
      'প্রিয়',
      'প্রিয়',
      'প্রেম',
      'স্বপ্ন',
    ],
  },
  neutral: {
    id: 'neutral',
    emoji: '🎙️',
    label: 'NORMAL',
    banglaLabel: 'স্বাভাবিক কণ্ঠ',
    styleNote: 'পরিষ্কার সাধারণ উচ্চারণ',
    speed: 1.0,
    pitch: 1.0,
    volume: 1.0,
    cloudPitchSemitones: 0,
    accentClass: 'text-slate-300',
    borderClass: 'border-white/10',
    surfaceClass: 'bg-white/[0.04]',
    keywords: [],
  },
};

export const SELECTABLE_EMOTIONS: EmotionId[] = [
  'happy',
  'sad',
  'angry',
  'news',
  'romantic',
];

export const VOICE_PRESETS: VoicePreset[] = [
  {
    id: 'miking',
    title: 'Dokaner Miking',
    banglaTitle: 'দোকানের মাইকিং',
    summary: 'ধামাকা শপিং অফার ঘোষণা',
    recommendedGender: 'male',
    text: 'Asun Asun! Desher sera offer! Entirebazar e ajke sob jamay 50% char!',
  },
  {
    id: 'youtube',
    title: 'YouTube Intro',
    banglaTitle: 'ইউটিউব ইন্ট্রো',
    summary: 'ভাইরাল ভিডিওর প্রাণবন্ত শুরু',
    recommendedGender: 'male',
    text: 'Assalamualaikum bondhura! Ajker ei viral video te apnader sobaike shagotom. Khub moja hobe ar valo lagche apnader sathe notun kichu share korte!',
  },
  {
    id: 'tiktok',
    title: 'TikTok Voice',
    banglaTitle: 'টিকটক ভয়েস',
    summary: 'রাগ, দুঃখ ও মজার মিক্স স্ক্রিপ্ট',
    recommendedGender: 'female',
    text: 'O bhai, taka kobe diba? Beyadob er moto kotha bolo na! Mon kharap hoye gelo amar. Achha thak, ajke khub moja hobe, valobasi tomader sobaike!',
  },
  {
    id: 'news',
    title: 'News',
    banglaTitle: 'সংবাদ পাঠ',
    summary: 'স্পষ্ট নিউজ প্রেজেন্টার স্টাইল',
    recommendedGender: 'male',
    text: 'Shubho shondha. Aj Dhaka o Chattogram e notun unnoyon prokolper udbodhon hoyeche. Prodhanmontri bolen, shikkha o byabshay desh aro egiye jabe. Ei chilo ajker News.',
  },
  {
    id: 'waz',
    title: 'Islamic Waz',
    banglaTitle: 'ইসলামিক ওয়াজ',
    summary: 'আবেগঘন ও শান্ত বয়ান',
    recommendedGender: 'male',
    text: 'Bismillahir Rahmanir Rahim. Priyo musolman vaiyera, jibone onek kosto ar dukkho ashte pare. Mon kharap korben na, Allah er upor bhorosha rakhun. Valobasi amader prothom nobike, ar tini amader shothik poth dekhiyechen.',
  },
];

export function splitIntoSentences(rawText: string): string[] {
  const normalized = rawText.trim();
  if (!normalized) return [];

  return normalized
    .replace(/\r\n/g, '\n')
    .split(/(?<=[।.!?])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

export function detectSentenceEmotion(sentence: string): {
  emotion: EmotionProfile;
  matchedKeyword: string | null;
} {
  const lower = sentence.toLowerCase();
  const priorityOrder: EmotionId[] = ['angry', 'news', 'sad', 'romantic', 'happy'];

  for (const emotionId of priorityOrder) {
    const profile = EMOTION_PROFILES[emotionId];
    for (const kw of profile.keywords) {
      const normalizedKw = kw.toLowerCase();
      if (/^[a-z\s]+$/.test(normalizedKw) && normalizedKw.length <= 4) {
        const regex = new RegExp(`(^|[^a-z])${normalizedKw}([^a-z]|$)`, 'i');
        if (regex.test(lower)) {
          return { emotion: profile, matchedKeyword: kw };
        }
      } else if (lower.includes(normalizedKw)) {
        return { emotion: profile, matchedKeyword: kw };
      }
    }
  }

  return { emotion: EMOTION_PROFILES.neutral, matchedKeyword: null };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}

export function analyzeTextSentences(
  text: string,
  settings: VoiceSettings
): AnalyzedSentence[] {
  const sentences = splitIntoSentences(text);

  return sentences.map((sentence, index) => {
    if (settings.autoDetect) {
      const { emotion, matchedKeyword } = detectSentenceEmotion(sentence);
      const speedFactor = settings.speed;
      const pitchOffset = settings.pitch - 1.0;

      const effectiveSpeed = clamp(emotion.speed * speedFactor, 0.5, 2.0);
      const effectivePitch = clamp(emotion.pitch + pitchOffset, 0.5, 2.0);
      const effectiveVolume = clamp(emotion.volume * settings.volume, 0.1, 1.0);

      return {
        index,
        text: sentence,
        emotion,
        matchedKeyword,
        effectiveSpeed,
        effectivePitch,
        effectiveVolume,
      };
    }

    const manualProfile = EMOTION_PROFILES[settings.manualEmotion] ?? EMOTION_PROFILES.neutral;
    return {
      index,
      text: sentence,
      emotion: manualProfile,
      matchedKeyword: null,
      effectiveSpeed: clamp(settings.speed, 0.5, 2.0),
      effectivePitch: clamp(settings.pitch, 0.5, 2.0),
      effectiveVolume: clamp(settings.volume, 0.0, 1.0),
    };
  });
}
