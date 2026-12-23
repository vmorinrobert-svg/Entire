export type EmotionId = 'happy' | 'sad' | 'angry' | 'news' | 'romantic' | 'neutral';

export type VoiceGender = 'male' | 'female';

export type VoiceCharacterRole = 'male' | 'female' | 'child' | 'elder';

export type StudioMusicMood = 'ambient' | 'cry' | 'horror' | 'funny' | 'none';

export type DirectorCameraMove = 'none' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pulse' | 'shake';
export type DirectorVisualEffect = 'none' | 'tears' | 'rain' | 'horror_flicker' | 'spotlight' | 'sparkles';

export type VideoRenderStyle = '3d_pixar' | '2d_explainer';

export type CharacterArchetype =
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

export type CharacterAction =
  | 'idle'
  | 'walk'
  | 'run'
  | 'wave'
  | 'sit'
  | 'stand_up'
  | 'write'
  | 'cheer'
  | 'cry'
  | 'argue'
  | 'phone'
  | 'point'
  | 'hug'
  | 'lift_sack'
  | 'pickup'
  | 'look_back';

export type CharacterAgeStage = 'child' | 'youth' | 'adult' | 'elder';

export type CharacterDressContext = 'home' | 'outside' | 'wedding' | 'work';

export type RealPlaceType =
  | 'bari'
  | 'rasta'
  | 'dokan'
  | 'bazar'
  | 'jongol'
  | 'cold_storage'
  | 'khet'
  | 'nodi'
  | 'school'
  | 'hospital'
  | 'office';

export type LightingMood = 'day' | 'golden_hour' | 'night' | 'rain_storm';

export type CameraAngleType =
  | 'normal'
  | 'closeup_face'
  | 'top_view'
  | 'side_view'
  | 'wide_road';

export type UniqueBeautyEffect =
  | 'none'
  | 'shadow_cry'
  | 'mirror_cry'
  | 'memory_bw'
  | 'memory_sepia'
  | 'time_freeze'
  | 'single_person_rain'
  | 'love_flowers'
  | 'farewell_leaves'
  | 'eye_zoom_scene'
  | 'two_worlds'
  | 'photo_water'
  | 'light_stripe_face'
  | 'mud_footprints'
  | 'reverse_clock';

export type SceneSfxType = 'none' | 'door' | 'footsteps' | 'rain' | 'truck' | 'crowd' | 'whoosh';

export interface SceneLedgerBox {
  title: string;
  items: Array<{ label: string; value: string }>;
  profitLabel?: string;
}

export interface SceneMobileScreenBox {
  appTitle: string;
  highlightLine: string;
  actionTag?: string;
}

export interface SceneInfoBox {
  badges: string[];
  ledger?: SceneLedgerBox;
  mobileScreen?: SceneMobileScreenBox;
}

export type CharacterOutfitStyle =
  | 'casual'
  | 'panjabi'
  | 'saree'
  | 'salwar'
  | 'suit'
  | 'uniform'
  | 'jacket'
  | 'wedding'
  | 'lungi_vest';

export type CharacterHairVariant =
  | 'boy'
  | 'mother'
  | 'host'
  | 'girl'
  | 'child'
  | 'elder'
  | 'spiky'
  | 'hijab';

export type CharacterPropType =
  | 'none'
  | 'phone'
  | 'umbrella'
  | 'cash'
  | 'briefcase'
  | 'book'
  | 'tea'
  | 'lantern'
  | 'bag'
  | 'sack'
  | 'photo'
  | 'flower';

export interface CharacterAppearance {
  id: string;
  slotIndex?: number;
  roleLabel: string;
  archetype: CharacterArchetype;
  shirtColor: string;
  pantsColor: string;
  accentColor: string;
  skinColor: string;
  hairColor?: string;
  eyeColor?: string;
  molePosition?: 'none' | 'left_cheek' | 'right_chin';
  hairStyle: CharacterHairVariant;
  outfitStyle: CharacterOutfitStyle;
  glasses?: boolean;
  beard?: boolean;
  hat?: 'none' | 'cap' | 'taqiyah' | 'officer';
  prop?: CharacterPropType;
}

export interface CharacterStageCue {
  characterId?: string;
  characterSlot?: number;
  archetype: CharacterArchetype;
  roleLabel?: string;
  action: CharacterAction;
  ageStage?: CharacterAgeStage;
  dressContext?: CharacterDressContext;
  voiceRole?: VoiceCharacterRole;
  fromX: number;
  toX: number;
  facing: 1 | -1;
  lookAtX?: number;
  isSpeaking?: boolean;
  prop?: CharacterPropType;
}

export interface DirectorCue {
  camera?: DirectorCameraMove;
  cameraAngle?: CameraAngleType;
  effect?: DirectorVisualEffect;
  uniqueEffect?: UniqueBeautyEffect;
  lightingMood?: LightingMood;
  placeType?: RealPlaceType;
  sfx?: SceneSfxType;
  infoBox?: SceneInfoBox;
  musicCue?: StudioMusicMood;
  stageCast?: CharacterStageCue[];
  visualThemeId?: number;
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
  aspectRatio: '9:16' | '16:9' | '4:5';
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
