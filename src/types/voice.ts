export type EmotionId = 'happy' | 'sad' | 'angry' | 'news' | 'romantic' | 'neutral';

export type VoiceGender = 'male' | 'female';

export type VoiceCharacterRole = 'male' | 'female' | 'child' | 'elder';

export type StudioMusicMood = 'ambient' | 'cry' | 'horror' | 'funny' | 'none';

export type DirectorCameraMove = 'none' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pulse' | 'shake';
export type DirectorVisualEffect = 'none' | 'tears' | 'rain' | 'horror_flicker' | 'spotlight' | 'sparkles';

export interface DirectorCue {
  camera?: DirectorCameraMove;
  effect?: DirectorVisualEffect;
  musicCue?: StudioMusicMood;
}

export interface EmotionProfile {
  id: EmotionId;
  emoji: string;
  label: string;
  banglaLabel: string;
  styleNote: string;
  speed: number;
  pitch: number;
  volume: number;
  cloudPitchSemitones: number;
  accentClass: string;
  borderClass: string;
  surfaceClass: string;
  keywords: string[];
}

export interface AnalyzedSentence {
  index: number;
  text: string;
  emotion: EmotionProfile;
  matchedKeyword: string | null;
  effectiveSpeed: number;
  effectivePitch: number;
  effectiveVolume: number;
  directorCue?: DirectorCue;
}

export interface VoicePreset {
  id: string;
  title: string;
  banglaTitle: string;
  summary: string;
  text: string;
  recommendedGender: VoiceGender;
}

export interface VoiceSettings {
  gender: VoiceGender;
  voiceRole?: VoiceCharacterRole;
  musicMood?: StudioMusicMood;
  languageRegion?: string;
  speed: number;
  pitch: number;
  volume: number;
  autoDetect: boolean;
  manualEmotion: EmotionId;
}

export type PlaybackEngineMode = 'cloud' | 'gemini' | 'browser';

export type GeminiVoiceName = 'Puck' | 'Charon' | 'Kore' | 'Fenrir' | 'Zephyr';

export interface VoiceReferenceProfile {
  id: string;
  sourceLabel: string;
  gender: VoiceGender;
  baseVoice: GeminiVoiceName;
  voiceDesignPrompt: string;
  summaryBn: string;
  speedFactor: number;
}

export interface ProAnalyticsSummary {
  todayDate: string;
  todayVideosCreated: number;
  todayDownloads: number;
  totalVideosCreated: number;
  totalDownloads: number;
  viralTopTitle: string;
  viralTopViews: number;
  recentVideos: Array<{
    id: string;
    title: string;
    category: string;
    downloads: number;
    views: number;
    createdAt: string;
  }>;
}

export interface ScheduledPostItem {
  id: string;
  title: string;
  description: string;
  hashtags: string;
  aspectRatio: '9:16' | '16:9';
  extension: string;
  platforms: { facebook: boolean; youtube: boolean; tiktok: boolean };
  publishAtIso: string;
  status: 'pending' | 'posted' | 'failed';
  resultSummary?: string;
  createdAt: string;
}

export interface ClientOrderItem {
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
}
