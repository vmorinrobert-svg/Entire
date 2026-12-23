export interface LanguageRegionOption {
  id: string;
  group: 'bangladesh' | 'global';
  flag: string;
  labelBn: string;
  nativeLabel: string;
  bcp47: string;
  geminiPromptHint: string;
}

export const LANGUAGE_REGION_OPTIONS: LanguageRegionOption[] = [
  // Bangladesh Dialects (9)
  {
    id: 'standard_bn',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'প্রমিত বাংলা (স্ট্যান্ডার্ড)',
    nativeLabel: 'Standard Bangla',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Natural, conversational standard Dhaka Bangladeshi Bengali',
  },
  {
    id: 'pabna',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'পাবনা',
    nativeLabel: 'Pabna Dialect',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Authentic warm Pabna North-Bengal Bangladeshi Bengali dialect with local flavor and friendly rhythm',
  },
  {
    id: 'dhakaiya',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'ঢাকাইয়া',
    nativeLabel: 'Dhakaiya',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Lively Old Dhaka / Dhakaiya Kutti colloquial Bangladeshi dialect (e.g. হালার, কইলাম, আইজকা style)',
  },
  {
    id: 'chittagong',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'চট্টগ্রাম',
    nativeLabel: 'Chatgaiya',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Authentic Chattogram (Chatgaiya) Bangladeshi dialect rhythm and local expressions',
  },
  {
    id: 'sylhet',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'সিলেটি',
    nativeLabel: 'Sylheti',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Melodic authentic Sylheti Bangladeshi dialect (e.g. আফনে, কিতা করইন, ভালা নি style)',
  },
  {
    id: 'barisal',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'বরিশাল',
    nativeLabel: 'Barishal Dialect',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Expressive Barishal southern river-region Bangladeshi Bengali dialect (মোর, তোর, হেইয়ার পর)',
  },
  {
    id: 'khulna',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'খুলনা',
    nativeLabel: 'Khulna Dialect',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Natural warm Khulna southwestern Bangladeshi Bengali accent and phrasing',
  },
  {
    id: 'rangpur',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'রংপুর',
    nativeLabel: 'Rangpuri',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Warm northern Rangpuri Bangladeshi dialect (মুই, মোর, ক্যান বাহে flavor)',
  },
  {
    id: 'mymensingh',
    group: 'bangladesh',
    flag: '🇧🇩',
    labelBn: 'ময়মনসিংহ',
    nativeLabel: 'Mymensingh Dialect',
    bcp47: 'bn-BD',
    geminiPromptHint: 'Folksy heartfelt Mymensingh Bangladeshi Bengali dialect and gentle cadence',
  },

  // Global Languages (14)
  {
    id: 'en',
    group: 'global',
    flag: '🇺🇸',
    labelBn: 'ইংলিশ (English)',
    nativeLabel: 'English',
    bcp47: 'en-US',
    geminiPromptHint: 'Natural modern international English storytelling',
  },
  {
    id: 'ar',
    group: 'global',
    flag: '🇸🇦',
    labelBn: 'আরবি (العربية)',
    nativeLabel: 'Arabic',
    bcp47: 'ar-SA',
    geminiPromptHint: 'Clear, expressive Modern Standard / warm Gulf Arabic narration',
  },
  {
    id: 'hi',
    group: 'global',
    flag: '🇮🇳',
    labelBn: 'হিন্দি (हिन्दी)',
    nativeLabel: 'Hindi',
    bcp47: 'hi-IN',
    geminiPromptHint: 'Conversational Indian Hindi cinematic storytelling',
  },
  {
    id: 'ur',
    group: 'global',
    flag: '🇵🇰',
    labelBn: 'উর্দু (اردو)',
    nativeLabel: 'Urdu',
    bcp47: 'ur-PK',
    geminiPromptHint: 'Warm poetic everyday spoken Urdu storytelling',
  },
  {
    id: 'ms',
    group: 'global',
    flag: '🇲🇾',
    labelBn: 'মালয় (Malay)',
    nativeLabel: 'Bahasa Melayu',
    bcp47: 'ms-MY',
    geminiPromptHint: 'Natural Malaysian Bahasa Melayu conversational voice-over',
  },
  {
    id: 'ko',
    group: 'global',
    flag: '🇰🇷',
    labelBn: 'কোরিয়ান (한국어)',
    nativeLabel: 'Korean',
    bcp47: 'ko-KR',
    geminiPromptHint: 'Natural engaging Korean YouTube narrator style',
  },
  {
    id: 'ja',
    group: 'global',
    flag: '🇯🇵',
    labelBn: 'জাপানিজ (日本語)',
    nativeLabel: 'Japanese',
    bcp47: 'ja-JP',
    geminiPromptHint: 'Warm expressive Japanese anime/story narrator tone',
  },
  {
    id: 'it',
    group: 'global',
    flag: '🇮🇹',
    labelBn: 'ইতালিয়ান (Italiano)',
    nativeLabel: 'Italian',
    bcp47: 'it-IT',
    geminiPromptHint: 'Expressive natural Italian conversational storytelling',
  },
  {
    id: 'fr',
    group: 'global',
    flag: '🇫🇷',
    labelBn: 'ফ্রেঞ্চ (Français)',
    nativeLabel: 'French',
    bcp47: 'fr-FR',
    geminiPromptHint: 'Warm cinematic French storytelling cadence',
  },
  {
    id: 'de',
    group: 'global',
    flag: '🇩🇪',
    labelBn: 'জার্মান (Deutsch)',
    nativeLabel: 'German',
    bcp47: 'de-DE',
    geminiPromptHint: 'Clear engaging German documentary & short-story tone',
  },
  {
    id: 'es',
    group: 'global',
    flag: '🇪🇸',
    labelBn: 'স্প্যানিশ (Español)',
    nativeLabel: 'Spanish',
    bcp47: 'es-ES',
    geminiPromptHint: 'Lively warm Spanish storytelling tone',
  },
  {
    id: 'pt',
    group: 'global',
    flag: '🇧🇷',
    labelBn: 'পর্তুগিজ (Português)',
    nativeLabel: 'Portuguese',
    bcp47: 'pt-BR',
    geminiPromptHint: 'Warm engaging Brazilian Portuguese voice-over',
  },
  {
    id: 'tr',
    group: 'global',
    flag: '🇹🇷',
    labelBn: 'তুর্কি (Türkçe)',
    nativeLabel: 'Turkish',
    bcp47: 'tr-TR',
    geminiPromptHint: 'Dramatic heartfelt Turkish series narrator tone',
  },
  {
    id: 'id',
    group: 'global',
    flag: '🇮🇩',
    labelBn: 'ইন্দোনেশিয়ান (Indonesia)',
    nativeLabel: 'Bahasa Indonesia',
    bcp47: 'id-ID',
    geminiPromptHint: 'Warm conversational Indonesian storytelling',
  },
];

export function getLanguageRegionOption(id?: string): LanguageRegionOption {
  return (
    LANGUAGE_REGION_OPTIONS.find((item) => item.id === id) ||
    LANGUAGE_REGION_OPTIONS[0]
  );
}
