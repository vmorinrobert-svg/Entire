export type EmotionId = 'happy' | 'sad' | 'angry' | 'news' | 'romantic' | 'neutral';

export type VoiceGender = 'male' | 'female';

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
