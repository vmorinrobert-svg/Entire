import type {
  CameraAngleType,
  CharacterAction,
  CharacterAgeStage,
  CharacterAppearance,
  CharacterArchetype,
  CharacterDressContext,
  CharacterHairVariant,
  CharacterOutfitStyle,
  CharacterPropType,
  CharacterStageCue,
  EmotionId,
  LightingMood,
  RealPlaceType,
  SceneInfoBox,
  UniqueBeautyEffect,
  VideoRenderStyle,
} from '../types/voice';
import {
  drawRealBangladeshPlace,
  drawSceneInfoAndLedgerBox,
  drawUniqueBeautyEffectsOverlay,
  inferCameraAngle,
  inferLightingMood,
  inferRealPlaceFromScript,
  inferSceneInfoBox,
  inferUniqueBeautyEffect,
} from './cinemaPlacesAndEffects';

const INK = '#191E28';

export interface CharacterPose {
  x: number;
  y: number;
  scale: number;
  emotion: EmotionId;
  time: number;
  isTalking: boolean;
  action: CharacterAction;
  shirtColor: string;
  pantsColor?: string;
  accentColor?: string;
  skinColor?: string;
  hairColor?: string;
  eyeColor?: string;
  molePosition?: 'none' | 'left_cheek' | 'right_chin';
  hairStyle?: CharacterHairVariant;
  outfitStyle?: CharacterOutfitStyle;
  ageStage?: CharacterAgeStage;
  dressContext?: CharacterDressContext;
  styleMode?: VideoRenderStyle;
  lookAtX?: number;
  isWet?: boolean;
  glasses?: boolean;
  beard?: boolean;
  hat?: 'none' | 'cap' | 'taqiyah' | 'officer';
  prop?: CharacterPropType;
  facing?: 1 | -1;
  voiceLevel?: number;
  roleTag?: string;
  hasBag?: boolean;
  hasHeadphones?: boolean;
  hasScarf?: boolean;
}

export interface CartoonSceneStageOptions {
  visualSeed?: number;
  localProgress?: number;
  scriptText?: string;
  voiceLevel?: number;
  stageCast?: CharacterStageCue[];
  castRoster?: CharacterAppearance[];
  styleMode?: VideoRenderStyle;
  placeType?: RealPlaceType;
  lightingMood?: LightingMood;
  cameraAngle?: CameraAngleType;
  uniqueEffect?: UniqueBeautyEffect;
  infoBox?: SceneInfoBox;
  phase?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function seededRand(seed: number): () => number {
  let state = (Math.abs(Math.floor(seed)) || 1337) % 2147483647;
  if (state <= 0) state = 1337;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function shadeHex(hex: string, percent: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + Math.round(2.55 * percent)));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + Math.round(2.55 * percent)));
  const b = Math.min(255, Math.max(0, (num & 255) + Math.round(2.55 * percent)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

const SKIN_TONES = ['#F2C19E', '#E7A97C', '#D89062', '#C67D53', '#F5CBA7'] as const;
const HAIR_TONES = ['#18181B', '#27201C', '#3B2820', '#1E1B24'] as const;
const EYE_TONES = ['#1E1B24', '#3E2723', '#0F172A', '#134E4A'] as const;
const HERO_SHIRTS = ['#0FA47A', '#2563EB', '#D97757', '#0EA5E9', '#8B5CF6', '#F59E0B'] as const;
const PANTS_PALETTE = ['#1E293B', '#273244', '#334155', '#1F2937', '#3F3F46'] as const;
const SAREE_PALETTE = ['#E07A5F', '#0FA47A', '#7C3AED', '#BE185D', '#B45309', '#0369A1'] as const;
const GIRL_PALETTE = ['#EC4899', '#8B5CF6', '#14B8A6', '#F43F5E', '#F59E0B', '#3B82F6'] as const;
const VILLAIN_PALETTE = ['#DC2626', '#475569', '#7C2D12', '#312E81', '#374151'] as const;
const ACCENT_PALETTE = ['#FDE047', '#34D399', '#F472B6', '#38BDF8', '#FB923C', '#A78BFA'] as const;

/**
 * Generates a unique, cohesive cast of 10 visual character designs per video seed.
 * Same face identity (skinColor, hairColor, eyeColor, molePosition) stays locked
 * inside one video while every new video creates fresh faces & outfits.
 */
export function createVideoCharacterRoster(visualSeed: number): CharacterAppearance[] {
  const rng = seededRand(visualSeed || 101);
  const heroOutfit = pick(['casual', 'jacket', 'panjabi', 'suit'] as const, rng);
  const heroHair = pick(['boy', 'spiky', 'host'] as const, rng);

  const makeIdentity = (rngFn: () => number) => ({
    skinColor: pick(SKIN_TONES, rngFn),
    hairColor: pick(HAIR_TONES, rngFn),
    eyeColor: pick(EYE_TONES, rngFn),
    molePosition: pick(['none', 'none', 'left_cheek', 'right_chin'] as const, rngFn),
  });

  return [
    {
      id: 'hero',
      slotIndex: 0,
      roleLabel: 'নায়ক',
      archetype: 'hero',
      shirtColor: pick(HERO_SHIRTS, rng),
      pantsColor: pick(PANTS_PALETTE, rng),
      accentColor: pick(ACCENT_PALETTE, rng),
      ...makeIdentity(rng),
      hairStyle: heroHair,
      outfitStyle: heroOutfit,
      glasses: rng() > 0.65,
      hat: rng() > 0.8 ? 'cap' : 'none',
      prop: 'none',
    },
    {
      id: 'mother',
      slotIndex: 1,
      roleLabel: 'মা',
      archetype: 'mother',
      shirtColor: pick(SAREE_PALETTE, rng),
      pantsColor: '#831843',
      accentColor: pick(['#FBBF24', '#FDE68A', '#FB7185'] as const, rng),
      ...makeIdentity(rng),
      hairStyle: rng() > 0.5 ? 'mother' : 'hijab',
      outfitStyle: 'saree',
      glasses: rng() > 0.7,
      prop: 'none',
    },
    {
      id: 'girl',
      slotIndex: 2,
      roleLabel: 'বোন / সঙ্গী',
      archetype: 'girl',
      shirtColor: pick(GIRL_PALETTE, rng),
      pantsColor: '#312E81',
      accentColor: pick(ACCENT_PALETTE, rng),
      ...makeIdentity(rng),
      hairStyle: rng() > 0.65 ? 'hijab' : 'girl',
      outfitStyle: 'salwar',
      prop: 'none',
    },
    {
      id: 'child',
      slotIndex: 3,
      roleLabel: 'শিশু',
      archetype: 'child',
      shirtColor: pick(['#FBBF24', '#38BDF8', '#4ADE80', '#FB7185'] as const, rng),
      pantsColor: '#1E3A8A',
      accentColor: '#FFFFFF',
      ...makeIdentity(rng),
      hairStyle: 'child',
      outfitStyle: 'casual',
      hat: rng() > 0.55 ? 'cap' : 'none',
      prop: 'book',
    },
    {
      id: 'elder',
      slotIndex: 4,
      roleLabel: 'মুরুব্বি',
      archetype: 'elder',
      shirtColor: pick(['#E2E8F0', '#FEF3C7', '#CCFBF1', '#DDD6FE'] as const, rng),
      pantsColor: '#475569',
      accentColor: '#D97706',
      ...makeIdentity(rng),
      hairColor: '#E2E8F0',
      hairStyle: 'elder',
      outfitStyle: 'panjabi',
      glasses: true,
      beard: true,
      hat: rng() > 0.35 ? 'taqiyah' : 'none',
      prop: 'none',
    },
    {
      id: 'villain',
      slotIndex: 5,
      roleLabel: 'প্রতিপক্ষ / দালাল',
      archetype: 'villain',
      shirtColor: pick(VILLAIN_PALETTE, rng),
      pantsColor: '#0F172A',
      accentColor: '#EF4444',
      ...makeIdentity(rng),
      hairStyle: pick(['spiky', 'boy'] as const, rng),
      outfitStyle: pick(['suit', 'jacket'] as const, rng),
      glasses: rng() > 0.45,
      beard: rng() > 0.5,
      prop: 'none',
    },
    {
      id: 'official',
      slotIndex: 6,
      roleLabel: 'অফিসার / ম্যানেজার',
      archetype: 'official',
      shirtColor: pick(['#1D4ED8', '#0F766E', '#334155'] as const, rng),
      pantsColor: '#0F172A',
      accentColor: '#FACC15',
      ...makeIdentity(rng),
      hairStyle: 'boy',
      outfitStyle: 'uniform',
      hat: 'officer',
      prop: 'briefcase',
    },
    {
      id: 'friend',
      slotIndex: 7,
      roleLabel: 'বন্ধু / ক্রেতা',
      archetype: 'friend',
      shirtColor: pick(['#0EA5E9', '#14B8A6', '#F97316', '#6366F1'] as const, rng),
      pantsColor: pick(PANTS_PALETTE, rng),
      accentColor: pick(ACCENT_PALETTE, rng),
      ...makeIdentity(rng),
      hairStyle: pick(['boy', 'spiky', 'host'] as const, rng),
      outfitStyle: pick(['casual', 'jacket'] as const, rng),
      prop: 'none',
    },
    {
      id: 'doctor',
      slotIndex: 8,
      roleLabel: 'ডাক্তার / শিক্ষক',
      archetype: 'doctor',
      shirtColor: '#F8FAFC',
      pantsColor: '#1E293B',
      accentColor: '#0FA47A',
      ...makeIdentity(rng),
      hairStyle: 'host',
      outfitStyle: 'suit',
      glasses: true,
      prop: 'book',
    },
    {
      id: 'worker',
      slotIndex: 9,
      roleLabel: 'শ্রমিক / কৃষক',
      archetype: 'worker',
      shirtColor: pick(['#CA8A04', '#0F766E', '#9A3412', '#475569'] as const, rng),
      pantsColor: '#1E293B',
      accentColor: '#F59E0B',
      ...makeIdentity(rng),
      hairStyle: 'boy',
      outfitStyle: 'lungi_vest',
      prop: 'sack',
    },
  ];
}

function inferPropFromScript(text: string): CharacterPropType {
  const lower = text.toLowerCase();
  if (/বস্তা|ধানের বস্তা|আলুর বস্তা|মালামাল|sack/.test(lower)) return 'sack';
  if (/ফোন|কল|মেসেজ|ভিডিও|মোবাইল|রিসিভ|phone|call/.test(lower)) return 'phone';
  if (/বৃষ্টি|ঝড়|ছাতা|rain/.test(lower)) return 'umbrella';
  if (/টাকা|পয়সা|লাখ|কোটি|হাজার|বেতন|বিল|অর্থ|taka|money/.test(lower)) return 'cash';
  if (/ছবি|ফটো|photo/.test(lower)) return 'photo';
  if (/ফুল|বিয়ে|মালা|ভালোবাসা|flower/.test(lower)) return 'flower';
  if (/বই|পড়া|স্কুল|পরীক্ষা|ডায়েরি|খাতা|হিসাব/.test(lower)) return 'book';
  if (/অফিস|ব্যাগ|চালান|মাল|পণ্য|অর্ডার|ডেলিভারি/.test(lower)) return 'briefcase';
  if (/চা|দোকান|কাপ|কফি/.test(lower)) return 'tea';
  if (/রাত|অন্ধকার|ভূত|আলো|টর্চ|lantern/.test(lower)) return 'lantern';
  return 'none';
}

function inferAgeStageFromScript(text: string, arch: CharacterArchetype): CharacterAgeStage {
  const lower = text.toLowerCase();
  if (arch === 'child' || /ছোটবেলা|শৈশব|ছোট্ট|ক্লাস\s*[১-৫]|শিশু/.test(lower)) return 'child';
  if (arch === 'elder' || /বৃদ্ধ|বুড়ো|বয়স হয়েছে|চুল পেকে|দাদা|নানা/.test(lower)) return 'elder';
  if (/কলেজ|তারুণ্য|তরুণ|যুবক|যৌবন/.test(lower)) return 'youth';
  return 'adult';
}

function inferDressContextFromScript(
  text: string,
  placeType?: RealPlaceType
): CharacterDressContext {
  const lower = text.toLowerCase();
  if (/বিয়ে|বর|কনে|গায়ে হলুদ|দাওয়াত|অনুষ্ঠান|উৎসব|wedding/.test(lower)) return 'wedding';
  if (/কোল্ড\s*স্টোরেজ|গুদাম|কাজ|শ্রমিক|ক্ষেত|হাসপাতাল|অফিস|মাল|বস্তা/.test(lower)) return 'work';
  if (placeType === 'bari' || /বাড়ি|ঘরে|সংসার|রান্না|ঘুম|উঠান/.test(lower)) return 'home';
  if (placeType === 'cold_storage' || placeType === 'office' || placeType === 'hospital' || placeType === 'dokan') return 'work';
  return 'outside';
}

function inferActionFromScript(
  text: string,
  emotion: EmotionId,
  isHero: boolean,
  sceneIndex: number
): CharacterAction {
  const lower = text.toLowerCase();
  if (/জড়িয়ে|আলিঙ্গন|বুকে টেনে|hug/.test(lower)) return 'hug';
  if (/বস্তা|ঘাড়ে তুলে|কাঁধে তুলে|ভারী|lift/.test(lower)) return 'lift_sack';
  if (/উঠে দাঁড়া|দাঁড়িয়ে উঠ|চেয়ার ছেড়ে|stand/.test(lower)) return 'stand_up';
  if (/তুলে নিল|হাত থেকে নিল|কুড়িয়ে|pickup/.test(lower)) return 'pickup';
  if (/পিছন ফিরে|ফিরে তাকাল|look\s*back/.test(lower)) return 'look_back';
  if (/দৌড়|পালা|তাড়াতাড়ি|ছোটা/.test(lower)) return 'run';
  if (/হাঁট|যাচ্ছে|আসছে|রাস্তা|পথে|ফির|ঘুরে|চলে/.test(lower)) return 'walk';
  if (/ফোন|কল|কথা বল/.test(lower) && /ফোন|কল/.test(lower)) return 'phone';
  if (/ঝগড়া|বকা|হুমকি|অপমান|দালাল|চোর|মিথ্যা|রাগ/.test(lower) || emotion === 'angry') {
    return isHero ? 'argue' : 'point';
  }
  if (/কাঁদ|চোখে পানি|কষ্ট|দুঃখ|হাহাকার/.test(lower) || emotion === 'sad') return 'cry';
  if (/লিখ|পড়|ল্যাপটপ|কম্পিউটার|হিসাব|সিসিটিভি|ডেস্ক/.test(lower)) return 'write';
  if (/বস|ঘাট|চেয়ার|ভাব/.test(lower)) return 'sit';
  if (/জয়|সফল|হাসি|খুশি|ধন্যবাদ|অভিনন্দন|ভোর/.test(lower) || emotion === 'happy') {
    return isHero ? 'cheer' : 'wave';
  }
  if (sceneIndex === 4 || sceneIndex === 6) return 'walk';
  return isHero ? 'wave' : 'idle';
}

/**
 * Resolves 1 to 10 characters dynamically depending on script roles & crowd cues,
 * including depth layering, age stage, dress context & mutual eye gaze (`lookAtX`).
 */
function resolveDynamicStageCast(
  text: string,
  emotion: EmotionId,
  sceneIndex: number,
  explicitCast?: CharacterStageCue[],
  placeType?: RealPlaceType
): CharacterStageCue[] {
  const dressContext = inferDressContextFromScript(text, placeType);

  if (explicitCast && explicitCast.length > 0) {
    const sliced = explicitCast.slice(0, 10);
    const speaker = sliced.find((c) => c.isSpeaking) || sliced[0];
    return sliced.map((c, idx) => ({
      ...c,
      ageStage: c.ageStage || inferAgeStageFromScript(text, c.archetype),
      dressContext: c.dressContext || dressContext,
      lookAtX:
        c.lookAtX ??
        (c.isSpeaking
          ? sliced[(idx + 1) % sliced.length]?.toX ?? 0.5
          : speaker.toX),
    }));
  }

  const lower = text.toLowerCase();
  const inferredProp = inferPropFromScript(text);
  const archetypes: CharacterArchetype[] = [];

  if (/মা|আম্মু|মায়ের/.test(lower)) archetypes.push('mother');
  if (/বোন|মেয়ে|স্ত্রী|বউ|আপা|তানিয়া|সুমাইয়া|মিম|সুমি|নুসরাত/.test(lower)) archetypes.push('girl');
  if (/দালাল|শত্রু|চোর|বদমাশ|অপরাধী|লুটেরা|প্রতারক|পার্টনার/.test(lower)) archetypes.push('villain');
  if (/ডাক্তার|নার্স|শিক্ষক|মাস্টার/.test(lower)) archetypes.push('doctor');
  if (/পুলিশ|থানা|ম্যাজিস্ট্রেট|অফিসার|স্যার|ম্যানেজার|বিচার/.test(lower)) archetypes.push('official');
  if (/শ্রমিক|কৃষক|কুলি|মজুর|চাষি|বস্তা/.test(lower)) archetypes.push('worker');
  if (/বাবা|দাদা|নানা|বৃদ্ধ|মুরুব্বি|চাচা/.test(lower)) archetypes.push('elder');
  if (/বাচ্চা|শিশু|খোকা|ছোট্ট ছেলে/.test(lower)) archetypes.push('child');
  if (/বন্ধু|ভাই|লোকজন|ক্রেতা|গ্রাহক|দোকানদার|পাড়া/.test(lower)) archetypes.push('friend');

  if (archetypes.length === 0) {
    archetypes.push('hero');
    if (emotion === 'angry' || sceneIndex === 0) {
      archetypes.push('friend');
    }
  } else if (!archetypes.includes('hero') && archetypes.length < 10) {
    archetypes.unshift('hero');
  }

  // Dynamic large crowd up to 10 people when script calls for a gathering / village / workers / students
  const bigCrowd = /সবাই|এলাকার মানুষ|চারপাশের|জনগণ|অসংখ্য|ভিড়|গ্রামবাসী|১০\s*জন|সব\s*মানুষ|মিছিল|বাজারের মানুষ/.test(lower);
  if (bigCrowd) {
    const extras: CharacterArchetype[] = [
      'friend',
      'mother',
      'girl',
      'worker',
      'elder',
      'child',
      'official',
      'doctor',
      'villain',
    ];
    let targetCount = /১০\s*জন|অসংখ্য|ভিড়|জনগণ|গ্রামবাসী/.test(lower) ? 10 : 6;
    for (const ex of extras) {
      if (archetypes.length >= targetCount) break;
      if (!archetypes.includes(ex)) archetypes.push(ex);
    }
    while (archetypes.length < targetCount) {
      archetypes.push(extras[archetypes.length % extras.length]);
    }
  }

  const castList = archetypes.slice(0, 10);
  const count = castList.length;
  const heroAction = inferActionFromScript(text, emotion, true, sceneIndex);

  const built: CharacterStageCue[] = castList.map((arch, idx): CharacterStageCue => {
    const isSpeaker = idx === 0 || (count > 1 && idx === 1 && /বলল|বললেন|কই|ডাক/.test(lower));
    const ageStage = inferAgeStageFromScript(text, arch);
    if (count === 1) {
      const walks = heroAction === 'walk' || heroAction === 'run';
      return {
        archetype: arch,
        action: heroAction,
        ageStage,
        dressContext,
        fromX: walks ? 0.22 : 0.44,
        toX: walks ? 0.72 : 0.52,
        facing: 1,
        isSpeaking: true,
        prop: inferredProp,
      };
    }

    if (count === 2) {
      const leftSlot = idx === 0;
      const walksIn =
        heroAction === 'walk' || heroAction === 'run' || arch === 'official' || arch === 'villain';
      const isHug = heroAction === 'hug';
      const twoAction: CharacterAction = isHug
        ? 'hug'
        : leftSlot
          ? heroAction
          : arch === 'villain' || arch === 'official'
            ? walksIn
              ? 'walk'
              : 'argue'
            : emotion === 'happy'
              ? 'cheer'
              : emotion === 'sad'
                ? 'cry'
                : 'idle';
      return {
        archetype: arch,
        action: twoAction,
        ageStage,
        dressContext,
        fromX: leftSlot ? (walksIn ? 0.16 : 0.28) : walksIn ? 0.84 : 0.72,
        toX: isHug ? (leftSlot ? 0.44 : 0.56) : leftSlot ? 0.34 : 0.66,
        facing: (leftSlot ? 1 : -1) as 1 | -1,
        isSpeaking: isSpeaker,
        prop: leftSlot ? inferredProp : arch === 'official' ? 'briefcase' : 'none',
      };
    }

    // 3 to 10 characters: staggered ensemble spacing with natural arrival motion
    const stepSpan = 0.78 / Math.max(1, count - 1);
    const targetX = Number((0.11 + idx * stepSpan).toFixed(2));
    const facing: 1 | -1 = idx < count / 2 ? 1 : -1;
    const act: CharacterAction =
      idx === 0
        ? heroAction
        : arch === 'villain'
          ? 'argue'
          : arch === 'official'
            ? 'point'
            : arch === 'worker' && /বস্তা/.test(lower)
              ? 'lift_sack'
              : emotion === 'happy'
                ? 'cheer'
                : idx % 2 === 1
                  ? 'walk'
                  : 'wave';

    return {
      archetype: arch,
      action: act,
      ageStage,
      dressContext,
      fromX: Math.max(0.08, Math.min(0.92, targetX - facing * 0.08)),
      toX: targetX,
      facing,
      isSpeaking: idx === 0,
      prop: idx === 0 ? inferredProp : arch === 'worker' ? 'sack' : 'none',
    };
  });

  const speaker = built.find((c) => c.isSpeaking) || built[0];
  return built.map((c, idx) => ({
    ...c,
    lookAtX: c.isSpeaking ? built[(idx + 1) % built.length]?.toX ?? 0.5 : speaker.toX,
  }));
}

function drawCharacterProp(
  ctx: CanvasRenderingContext2D,
  prop: CharacterPropType,
  time: number,
  facing: 1 | -1,
  styleMode: VideoRenderStyle
) {
  if (!prop || prop === 'none') return;
  ctx.save();
  const useStroke = styleMode === '2d_explainer';

  if (prop === 'phone') {
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -7, 46, 15, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7DD3FC';
    ctx.fillRect(-4, 50, 9, 14);
  } else if (prop === 'cash') {
    ctx.fillStyle = '#16A34A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -10, 48, 24, 14, 3);
    ctx.fill();
    if (useStroke) ctx.stroke();
    ctx.fillStyle = '#DCFCE7';
    ctx.fillRect(-4, 52, 12, 6);
  } else if (prop === 'briefcase') {
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -14, 52, 28, 22, 5);
    ctx.fill();
    if (useStroke) ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-3, 60, 6, 4);
  } else if (prop === 'book') {
    ctx.fillStyle = '#2563EB';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -10, 48, 22, 18, 3);
    ctx.fill();
    if (useStroke) ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-6, 52, 14, 10);
  } else if (prop === 'tea') {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -8, 48, 16, 16, 4);
    ctx.fill();
    if (useStroke) ctx.stroke();
  } else if (prop === 'photo') {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, -11, 46, 22, 18, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0FA47A';
    ctx.beginPath();
    ctx.arc(0, 54, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'flower') {
    ctx.strokeStyle = '#15803D';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.lineTo(4, 34);
    ctx.stroke();
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(4, 32, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'lantern') {
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -9, 50, 18, 22, 5);
    ctx.fill();
    if (useStroke) ctx.stroke();
    const glowR = 24 + Math.sin(time * 6) * 4;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.34)';
    ctx.beginPath();
    ctx.arc(0, 61, glowR, 0, Math.PI * 2);
    ctx.fill();
  } else if (prop === 'umbrella') {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.lineTo(facing * 12, -26);
    ctx.stroke();
    ctx.fillStyle = '#0FA47A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(facing * 12, -26, 46, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    if (useStroke) ctx.stroke();
  }
  ctx.restore();
}

function drawFiveFingerHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  skinColor: string,
  styleMode: VideoRenderStyle
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
  ctx.fill();
  if (styleMode === '2d_explainer') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }
  // Subtle articulated fingers spread
  for (let f = -2; f <= 2; f++) {
    ctx.beginPath();
    ctx.ellipse(f * 3, 6.5 - Math.abs(f) * 1.1, 2, 4.2, f * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws an expressive human character supporting BOTH:
 * - '3d_pixar': soft volumetric radial shading, directional key-light & soft shadow on face/body, glowing eye catchlights
 * - '2d_explainer': crisp dark-ink outlines & clean Bangladeshi explainer proportions
 * With 2-joint legs/arms, age progression, dress contexts, mutual eye gaze (`lookAtX`), sack carrying, hugging & wet hair.
 */
export function drawCartoonCharacter(
  ctx: CanvasRenderingContext2D,
  pose: CharacterPose
) {
  const {
    x,
    y,
    scale,
    emotion,
    time,
    isTalking,
    action,
    shirtColor,
    pantsColor = '#273244',
    accentColor = '#FDE047',
    skinColor = '#E7A97C',
    hairColor = '#1F2430',
    eyeColor = '#1E1B24',
    molePosition = 'none',
    hairStyle = 'boy',
    outfitStyle = 'casual',
    ageStage = 'adult',
    dressContext = 'outside',
    styleMode = '3d_pixar',
    lookAtX,
    isWet = false,
    glasses = false,
    beard = false,
    hat = 'none',
    prop = 'none',
    facing = 1,
    voiceLevel = 0.6,
    roleTag,
    hasBag = false,
    hasHeadphones = false,
    hasScarf = false,
  } = pose;

  const is3D = styleMode === '3d_pixar';
  const effectiveOutfit: CharacterOutfitStyle =
    dressContext === 'wedding'
      ? 'wedding'
      : dressContext === 'home' && outfitStyle === 'suit'
        ? 'panjabi'
        : dressContext === 'work' && outfitStyle === 'casual'
          ? 'jacket'
          : outfitStyle;

  const effectiveShirt =
    dressContext === 'wedding'
      ? hairStyle === 'girl' || hairStyle === 'mother'
        ? '#DC2626'
        : '#FEF3C7'
      : shirtColor;

  const ageHeightFactor = ageStage === 'child' ? 0.78 : ageStage === 'elder' ? 0.96 : 1;
  const effectiveHairColor = ageStage === 'elder' ? '#E2E8F0' : hairColor;

  const isWalking = action === 'walk' || action === 'run';
  const cycleSpeed = action === 'run' ? 11.5 : 6.4;
  const breath = Math.sin(time * 3.1) * 2.5 + (isTalking ? voiceLevel * 1.4 : 0);
  const walkCycle = isWalking ? Math.sin(time * cycleSpeed) : 0;
  const walkBob = isWalking ? Math.abs(Math.sin(time * cycleSpeed)) * (action === 'run' ? -10 : -6) : 0;
  const idleSwayX = isWalking ? 0 : Math.sin(time * 2.1) * (isTalking ? 3.2 : 1.6);
  const idleBobY = isWalking ? 0 : Math.abs(Math.sin(time * 2.1)) * (isTalking ? -2.4 : -1.1);
  const cheerBounce = action === 'cheer' ? Math.abs(Math.sin(time * 5.2)) * -10 : 0;
  const standUpShift = action === 'stand_up' ? Math.max(0, 18 - ((time * 18) % 24)) : 0;
  const crouchShift = action === 'pickup' ? 20 + Math.sin(time * 4) * 5 : 0;
  const cryTremble = action === 'cry' ? Math.sin(time * 12) * 1.5 : 0;

  // Natural per-character asynchronous eye blink curve (smooth open/close instead of instant snap)
  const blinkPhase = (time + Math.abs(x * 0.017)) % 3.2;
  const blinkAmt =
    blinkPhase > 3.04
      ? Math.sin(((blinkPhase - 3.04) / 0.16) * Math.PI)
      : 0;

  // Mutual Eye Gaze Offset toward lookAtX + subtle living eye micro-saccades
  let gazeX = Math.sin(time * 1.7 + x * 0.02) * 0.65;
  let gazeY = emotion === 'sad' || action === 'cry' ? 1.4 : emotion === 'happy' ? -0.4 : Math.sin(time * 1.3) * 0.35;
  if (typeof lookAtX === 'number') {
    const dir = (lookAtX - x) * facing;
    gazeX = Math.max(-2.8, Math.min(2.8, dir * 0.022)) + Math.sin(time * 2.3) * 0.45;
  }

  ctx.save();
  ctx.translate(x + cryTremble + idleSwayX, y + walkBob + idleBobY + cheerBounce + standUpShift + crouchShift);
  ctx.scale(scale * facing * ageHeightFactor, scale * ageHeightFactor);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const applyStrokeIf2D = (lw = 3.2) => {
    if (!is3D) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  };

  // Soft Volumetric Ground Shadow
  const shadowGrad = ctx.createRadialGradient(0, 132 - walkBob * 0.5, 4, 0, 132 - walkBob * 0.5, 48);
  shadowGrad.addColorStop(0, 'rgba(10, 14, 22, 0.36)');
  shadowGrad.addColorStop(1, 'rgba(10, 14, 22, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.beginPath();
  ctx.ellipse(0, 132 - walkBob * 0.5, 46, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // --- 2-JOINT ARTICULATED LEGS (Thigh + Shin + Knee Bend + Natural Weight Shift) ---
  if (action !== 'sit') {
    const legSwing = action === 'run' ? 0.68 : action === 'lift_sack' ? 0.16 : 0.48;
    const weightShift = Math.sin(time * 2.1) * 0.04;
    const leftHipAngle = isWalking ? walkCycle * legSwing : action === 'pickup' ? -0.55 : 0.05 + weightShift;
    const rightHipAngle = isWalking ? -walkCycle * legSwing : action === 'pickup' ? -0.32 : -0.05 - weightShift;

    const drawArticulatedLeg = (hipX: number, hipAngle: number, phaseSign: number) => {
      const kneeBend =
        action === 'pickup'
          ? 0.95
          : isWalking
            ? Math.max(0.05, Math.sin(time * cycleSpeed + phaseSign) * 0.52)
            : action === 'lift_sack'
              ? 0.22
              : 0.06;

      ctx.save();
      ctx.translate(hipX, 60);
      ctx.rotate(hipAngle);

      const legBase =
        effectiveOutfit === 'saree' || hairStyle === 'mother'
          ? '#9D174D'
          : effectiveOutfit === 'lungi_vest'
            ? '#0F766E'
            : pantsColor;

      if (is3D) {
        const lg = ctx.createLinearGradient(-11, 0, 11, 0);
        lg.addColorStop(0, shadeHex(legBase, 14));
        lg.addColorStop(1, shadeHex(legBase, -18));
        ctx.fillStyle = lg;
      } else {
        ctx.fillStyle = legBase;
      }
      drawRoundedRect(ctx, -10.5, 0, 21, 35, 9);
      ctx.fill();
      applyStrokeIf2D(3.2);

      // Knee -> Shin -> Foot
      ctx.translate(0, 31);
      ctx.rotate(kneeBend);
      drawRoundedRect(ctx, -9.5, 0, 19, 34, 8);
      ctx.fill();
      applyStrokeIf2D(3.2);

      ctx.fillStyle = '#1E2430';
      drawRoundedRect(ctx, -10, 29, 27, 11, 5.5);
      ctx.fill();
      applyStrokeIf2D(2.8);
      ctx.restore();
    };

    drawArticulatedLeg(-14, leftHipAngle, 0);
    drawArticulatedLeg(14, rightHipAngle, Math.PI);
  } else {
    ctx.save();
    ctx.fillStyle = pantsColor;
    drawRoundedRect(ctx, -20, 60, 48, 22, 10);
    ctx.fill();
    applyStrokeIf2D(3.2);
    // Shins hanging down
    drawRoundedRect(ctx, 12, 68, 19, 44, 8);
    ctx.fill();
    applyStrokeIf2D(3.2);
    ctx.fillStyle = '#1E2430';
    drawRoundedRect(ctx, 10, 106, 26, 11, 5);
    ctx.fill();
    ctx.restore();
  }

  // Spine lean for heavy sack / pickup / elder stoop / look_back + expressive talking tilt
  const talkLean = isTalking ? Math.sin(time * 4.2) * (0.03 + voiceLevel * 0.04) : Math.sin(time * 1.9) * 0.015;
  const torsoLean =
    talkLean +
    (action === 'lift_sack'
      ? 0.16
      : action === 'pickup'
        ? 0.34
        : ageStage === 'elder'
          ? 0.08
          : action === 'look_back'
            ? -0.06
            : action === 'argue'
              ? 0.09
              : 0);

  ctx.save();
  ctx.rotate(torsoLean);

  // --- BACK ARM (2-joint articulated) ---
  ctx.save();
  const backShoulder =
    isWalking
      ? -walkCycle * (action === 'run' ? 0.72 : 0.48)
      : action === 'hug'
        ? -1.25
        : action === 'lift_sack'
          ? -2.2
          : action === 'cheer'
            ? -2.3 + Math.sin(time * 7) * 0.2
            : action === 'write'
              ? -0.55 + Math.sin(time * 9) * 0.12
              : action === 'cry'
                ? -1.6 + Math.sin(time * 8) * 0.1
                : action === 'argue'
                  ? -0.9 + Math.sin(time * 9) * 0.28
                  : Math.sin(time * 2.2) * 0.08 + 0.22;

  ctx.translate(-29, -8 + breath * 0.5);
  ctx.rotate(backShoulder);
  ctx.fillStyle = is3D ? shadeHex(effectiveShirt, -14) : effectiveShirt;
  drawRoundedRect(ctx, -8.5, 0, 17, 32, 8);
  ctx.fill();
  applyStrokeIf2D(3);
  ctx.translate(0, 29);
  ctx.rotate(action === 'lift_sack' ? -0.9 : -0.25);
  drawRoundedRect(ctx, -8, 0, 16, 28, 7.5);
  ctx.fill();
  applyStrokeIf2D(3);
  drawFiveFingerHand(ctx, 0, 30, skinColor, styleMode);
  ctx.restore();

  // --- TORSO & 3D VOLUMETRIC CLOTHING ---
  ctx.save();
  ctx.translate(0, breath * 0.5);
  if (is3D) {
    const bodyGrad = ctx.createRadialGradient(-12, -2, 8, 0, 24, 62);
    bodyGrad.addColorStop(0, shadeHex(effectiveShirt, 18));
    bodyGrad.addColorStop(0.6, effectiveShirt);
    bodyGrad.addColorStop(1, shadeHex(effectiveShirt, -22));
    ctx.fillStyle = bodyGrad;
  } else {
    ctx.fillStyle = effectiveShirt;
  }
  const torsoH =
    effectiveOutfit === 'panjabi' ||
    effectiveOutfit === 'salwar' ||
    effectiveOutfit === 'wedding'
      ? 98
      : 86;
  drawRoundedRect(ctx, -34, -18, 68, torsoH, 22);
  ctx.fill();
  applyStrokeIf2D(3.6);

  // Fluttering Saree Anchal / Salwar Orna / Wedding Gold Trim
  const clothFlutter = Math.sin(time * 4.4) * 5;
  if (hairStyle === 'mother' || effectiveOutfit === 'saree') {
    ctx.fillStyle = accentColor || '#E07A5F';
    ctx.beginPath();
    ctx.moveTo(-32, -16);
    ctx.quadraticCurveTo(8, 15, 32 + clothFlutter * 0.5, 64);
    ctx.lineTo(-32, 64);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(2.8);
  } else if (effectiveOutfit === 'salwar' || hairStyle === 'girl') {
    ctx.fillStyle = accentColor || '#F472B6';
    ctx.beginPath();
    ctx.moveTo(-30, -14);
    ctx.quadraticCurveTo(0, 26, 30, -14);
    ctx.lineTo(24 + clothFlutter * 0.5, 14);
    ctx.quadraticCurveTo(0, 38, -24, 14);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(2.8);
  } else if (effectiveOutfit === 'wedding') {
    ctx.fillStyle = '#F59E0B';
    drawRoundedRect(ctx, -6, -18, 12, 54, 4);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.strokeRect(-30, 56, 60, 8);
  } else if (effectiveOutfit === 'suit' || effectiveOutfit === 'jacket') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(-14, -18);
    ctx.lineTo(0, 30);
    ctx.lineTo(14, -18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(-4, -16);
    ctx.lineTo(4, -16);
    ctx.lineTo(6, 20);
    ctx.lineTo(0, 28);
    ctx.lineTo(-6, 20);
    ctx.closePath();
    ctx.fill();
  } else if (effectiveOutfit === 'uniform') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-33, 42, 66, 10);
    ctx.fillStyle = '#FACC15';
    drawRoundedRect(ctx, 10, -4, 14, 10, 3);
    ctx.fill();
  } else if (effectiveOutfit === 'panjabi') {
    ctx.fillStyle = accentColor;
    drawRoundedRect(ctx, -5, -18, 10, 44, 4);
    ctx.fill();
  } else if (effectiveOutfit === 'lungi_vest') {
    ctx.fillStyle = '#F8FAFC';
    drawRoundedRect(ctx, -22, -16, 44, 40, 12);
    ctx.fill();
  }

  // Heavy Jute Sack on Shoulder (`lift_sack` or `sack` prop)
  if (action === 'lift_sack' || prop === 'sack') {
    ctx.save();
    ctx.translate(-22, -32);
    ctx.rotate(-0.28);
    const sackGrad = ctx.createRadialGradient(-8, -8, 6, 0, 0, 38);
    sackGrad.addColorStop(0, '#D97706');
    sackGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = sackGrad;
    drawRoundedRect(ctx, -28, -22, 56, 38, 16);
    ctx.fill();
    applyStrokeIf2D(3);
    ctx.restore();
  }

  if (hasScarf) {
    const wave = Math.sin(time * 5.5) * 8;
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.quadraticCurveTo(46, -24 + wave, 68, -10 - wave * 0.6);
    ctx.quadraticCurveTo(48, 2 + wave * 0.5, 16, -2);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(2.8);
  }

  if (hasBag || prop === 'bag') {
    ctx.strokeStyle = '#6B4F3B';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-22, -16);
    ctx.lineTo(24, 44);
    ctx.stroke();
    ctx.fillStyle = '#8B5E3C';
    drawRoundedRect(ctx, 12, 34, 30, 34, 8);
    ctx.fill();
    applyStrokeIf2D(3);
  }
  ctx.restore();

  // --- FRONT ARM (2-joint articulated with gestures & props) ---
  ctx.save();
  const talkGesture = isTalking ? Math.sin(time * 5.5) * (0.14 + voiceLevel * 0.16) : 0;
  let frontShoulder = -0.22 - Math.sin(time * 2.2) * 0.08 + talkGesture;
  let elbowBend = isTalking ? -0.35 : -0.15;

  if (isWalking) {
    frontShoulder = walkCycle * (action === 'run' ? 0.72 : 0.48);
    elbowBend = -0.25;
  }
  if (action === 'wave') {
    frontShoulder = -2.25 + Math.sin(time * 7.5) * 0.35;
    elbowBend = -0.45;
  }
  if (action === 'hug') {
    frontShoulder = -1.35 + Math.sin(time * 3) * 0.05;
    elbowBend = -0.65;
  }
  if (action === 'lift_sack') {
    frontShoulder = -2.35;
    elbowBend = -0.95;
  }
  if (action === 'pickup') {
    frontShoulder = -0.65 + Math.sin(time * 4) * 0.15;
    elbowBend = -0.3;
  }
  if (action === 'cheer') frontShoulder = 2.35 - Math.sin(time * 7) * 0.2;
  if (action === 'write') frontShoulder = 0.6 + Math.sin(time * 11) * 0.14;
  if (action === 'phone') {
    frontShoulder = -1.75;
    elbowBend = -0.95;
  }
  if (action === 'point') frontShoulder = -1.35 + Math.sin(time * 6) * 0.14;
  if (action === 'argue') frontShoulder = -1.55 + Math.sin(time * 10) * 0.3;
  if (action === 'cry') {
    frontShoulder = -1.65 + Math.sin(time * 7) * 0.08;
    elbowBend = -0.85;
  }

  ctx.translate(29, -8 + breath * 0.5);
  ctx.rotate(frontShoulder);
  ctx.fillStyle = is3D ? shadeHex(effectiveShirt, 10) : effectiveShirt;
  drawRoundedRect(ctx, -8.5, 0, 17, 32, 8);
  ctx.fill();
  applyStrokeIf2D(3);

  ctx.translate(0, 29);
  ctx.rotate(elbowBend);
  drawRoundedRect(ctx, -8, 0, 16, 28, 7.5);
  ctx.fill();
  applyStrokeIf2D(3);

  drawFiveFingerHand(ctx, 0, 30, skinColor, styleMode);

  if (prop !== 'none' && prop !== 'bag' && prop !== 'sack') {
    ctx.translate(0, -28);
    drawCharacterProp(ctx, prop, time, facing, styleMode);
  }
  ctx.restore();

  // --- HEAD & PIXAR-STYLE 3D FACE (Expressive Nodding, Turning & Talking Motion) ---
  const headNod = isTalking
    ? Math.sin(time * 5.8) * (0.045 + voiceLevel * 0.065)
    : emotion === 'happy'
      ? Math.sin(time * 2.8) * 0.035
      : emotion === 'angry'
        ? Math.sin(time * 6.5) * 0.03
        : Math.sin(time * 1.8) * 0.025;
  const headTilt =
    headNod +
    (action === 'look_back'
      ? -0.22
      : emotion === 'sad' || action === 'cry'
        ? 0.11 + Math.sin(time * 3.4) * 0.02
        : 0);

  ctx.save();
  ctx.translate(gazeX * 0.45, -54 + breath * 0.7);
  ctx.rotate(headTilt);

  // Neck with soft jaw shadow
  ctx.fillStyle = is3D ? shadeHex(skinColor, -12) : skinColor;
  drawRoundedRect(ctx, -10, 20, 20, 20, 6);
  ctx.fill();
  applyStrokeIf2D(3.2);

  if (isTalking) {
    const pulse = 43 + Math.abs(Math.sin(time * 11)) * 8;
    ctx.strokeStyle =
      emotion === 'angry'
        ? 'rgba(248, 113, 113, 0.36)'
        : emotion === 'sad'
          ? 'rgba(56, 189, 248, 0.36)'
          : 'rgba(15, 164, 122, 0.42)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ears
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(-33, 2, 8, 0, Math.PI * 2);
  ctx.arc(33, 2, 8, 0, Math.PI * 2);
  ctx.fill();
  applyStrokeIf2D(3);

  // 3D Volumetric Face Shading (Key light top-left, soft shadow bottom-right!)
  if (is3D) {
    const faceGrad = ctx.createRadialGradient(-12, -12, 6, 0, 2, 38);
    faceGrad.addColorStop(0, shadeHex(skinColor, 16));
    faceGrad.addColorStop(0.65, skinColor);
    faceGrad.addColorStop(1, shadeHex(skinColor, -18));
    ctx.fillStyle = faceGrad;
  } else {
    ctx.fillStyle = skinColor;
  }
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  applyStrokeIf2D(3.4);

  // Specular nose bridge & forehead glow
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.ellipse(-10, -14, 12, 6, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // Soft 3D nose button
  ctx.fillStyle = shadeHex(skinColor, -16);
  ctx.beginPath();
  ctx.ellipse(gazeX * 0.5, 5, 4.5, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Unique Locked Mole Identity Mark
  if (molePosition === 'left_cheek') {
    ctx.fillStyle = '#3B2820';
    ctx.beginPath();
    ctx.arc(-18, 12, 1.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (molePosition === 'right_chin') {
    ctx.fillStyle = '#3B2820';
    ctx.beginPath();
    ctx.arc(15, 20, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hair styles + Wind Sway + Wet Rain Forehead Strands
  const hairWind = isWet ? 0 : Math.sin(time * 4.8) * 3.5;
  if (hairStyle === 'mother') {
    ctx.fillStyle = effectiveHairColor;
    ctx.beginPath();
    ctx.arc(0, -6, 35, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    applyStrokeIf2D(3);
    ctx.fillStyle = effectiveShirt;
    ctx.beginPath();
    ctx.arc(0, -4, 38, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineTo(34, 24);
    ctx.quadraticCurveTo(0, -18, -34, 24);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(3);
  } else if (hairStyle === 'hijab') {
    ctx.fillStyle = accentColor || '#0FA47A';
    ctx.beginPath();
    ctx.arc(0, -2, 39, Math.PI * 0.92, Math.PI * 2.08);
    ctx.lineTo(36, 32);
    ctx.quadraticCurveTo(0, -18, -36, 32);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(3);
  } else if (hairStyle === 'girl') {
    ctx.fillStyle = effectiveHairColor;
    ctx.beginPath();
    ctx.arc(-28 + hairWind * 0.4, 18, 13, 0, Math.PI * 2);
    ctx.arc(28 + hairWind * 0.4, 18, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -8, 36, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(14, -18, -2, -14);
    ctx.quadraticCurveTo(-18, -12, -35, -4);
    ctx.fill();
    applyStrokeIf2D(3);
    ctx.fillStyle = accentColor || '#F43F5E';
    ctx.beginPath();
    ctx.arc(26, -24, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (hairStyle === 'elder') {
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(0, -10, 35, Math.PI * 0.98, Math.PI * 2.02);
    ctx.fill();
    applyStrokeIf2D(3);
  } else if (hairStyle === 'spiky') {
    ctx.fillStyle = effectiveHairColor;
    ctx.beginPath();
    ctx.moveTo(-34, -8);
    ctx.lineTo(-24 + hairWind * 0.5, -40);
    ctx.lineTo(-10, -28);
    ctx.lineTo(2 + hairWind, -46);
    ctx.lineTo(15, -28);
    ctx.lineTo(28 + hairWind * 0.6, -38);
    ctx.lineTo(34, -8);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(3);
  } else {
    ctx.fillStyle = effectiveHairColor;
    ctx.beginPath();
    ctx.arc(0, -10, 35, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(18, -16 + hairWind * 0.4, 0, -14);
    ctx.quadraticCurveTo(-18, -16, -34, -8);
    ctx.fill();
    applyStrokeIf2D(3);
  }

  // Wet hair strands sticking to forehead during rain
  if (isWet) {
    ctx.strokeStyle = effectiveHairColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-12, -28);
    ctx.quadraticCurveTo(-10, -18, -15, -12);
    ctx.moveTo(6, -28);
    ctx.quadraticCurveTo(8, -18, 4, -10);
    ctx.stroke();
  }

  // Hats / Caps
  if (hat === 'cap') {
    ctx.fillStyle = accentColor || '#EF4444';
    ctx.beginPath();
    ctx.arc(0, -14, 36, Math.PI, 0);
    ctx.fill();
    applyStrokeIf2D(2.8);
    ctx.beginPath();
    ctx.moveTo(4, -14);
    ctx.lineTo(48, -10);
    ctx.lineTo(44, -4);
    ctx.lineTo(0, -8);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'taqiyah') {
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(0, -18, 30, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    applyStrokeIf2D(2.8);
  } else if (hat === 'officer') {
    ctx.fillStyle = '#1E293B';
    drawRoundedRect(ctx, -34, -36, 68, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(0, -25, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hasHeadphones) {
    ctx.strokeStyle = '#0FA47A';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -2, 39, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    drawRoundedRect(ctx, -43, -12, 12, 24, 6);
    ctx.fill();
    drawRoundedRect(ctx, 31, -12, 12, 24, 6);
    ctx.fill();
  }

  if (beard) {
    ctx.fillStyle = effectiveHairColor;
    ctx.beginPath();
    ctx.arc(0, 12, 26, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.fill();
    applyStrokeIf2D(2.6);
  }

  if (emotion === 'happy' || emotion === 'romantic') {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-19, 8, 7, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(19, 8, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Expressive Animated Eyebrows (Lift & pulse with voice energy!)
  const browPulse = isTalking ? -voiceLevel * 3.2 : Math.sin(time * 2.2) * 0.8;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  if (emotion === 'angry' || action === 'argue') {
    ctx.moveTo(-21, -14 + browPulse * 0.4);
    ctx.lineTo(-7, -7 + browPulse * 0.2);
    ctx.moveTo(21, -14 + browPulse * 0.4);
    ctx.lineTo(7, -7 + browPulse * 0.2);
  } else if (emotion === 'sad' || action === 'cry') {
    ctx.moveTo(-21, -7 + browPulse * 0.3);
    ctx.lineTo(-8, -14 + browPulse * 0.5);
    ctx.moveTo(21, -7 + browPulse * 0.3);
    ctx.lineTo(8, -14 + browPulse * 0.5);
  } else {
    ctx.moveTo(-20, -12 + browPulse);
    ctx.quadraticCurveTo(-13, -17 + browPulse * 1.2, -7, -12 + browPulse);
    ctx.moveTo(7, -12 + browPulse);
    ctx.quadraticCurveTo(13, -17 + browPulse * 1.2, 20, -12 + browPulse);
  }
  ctx.stroke();

  // Pixar Glowing Eyes with Smooth Blink Eyelids, Emotion Squint & Live Gaze (`gazeX`, `gazeY`)
  const eyeScaleY = Math.max(0.08, 1 - blinkAmt * 0.92);
  for (const ex of [-13, 13]) {
    ctx.save();
    ctx.translate(ex, -1);

    // Subtle red wet lower rim when crying
    if (emotion === 'sad' || action === 'cry') {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 5, 7.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(1, eyeScaleY);
    // Sclera (White of eye)
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.4, emotion === 'angry' ? 5.6 : 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Iris tracking listener
    ctx.fillStyle = eyeColor;
    ctx.beginPath();
    ctx.arc(gazeX, gazeY, 4.4, 0, Math.PI * 2);
    ctx.fill();
    // Pupil
    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(gazeX, gazeY, 2.3, 0, Math.PI * 2);
    ctx.fill();
    // Dual glossy specular catchlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(gazeX - 1.5, gazeY - 1.6, 1.55, 0, Math.PI * 2);
    ctx.arc(gazeX + 1.4, gazeY + 1.2, 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid fold for angry/sad expression or blinking
    if (blinkAmt > 0.15 || emotion === 'angry' || emotion === 'sad') {
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.ellipse(
        0,
        -6.5 + blinkAmt * 5,
        8,
        emotion === 'angry' ? 4 : 3 + blinkAmt * 3,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  if (glasses) {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, -23, -10, 19, 14, 4);
    ctx.stroke();
    drawRoundedRect(ctx, 4, -10, 19, 14, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.lineTo(4, -3);
    ctx.stroke();
  }

  if (emotion === 'sad' || action === 'cry') {
    const tearY = 6 + ((time * 22) % 18);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(-14, tearY, 3, 0, Math.PI * 2);
    ctx.arc(14, 6 + ((time * 22 + 9) % 18), 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Multi-Viseme Jaw-Synced Expressive Mouth (Ah / Oh / Ee / Smile / Quiver)
  const syllableWave = Math.abs(Math.sin(time * 13.5)) * 0.6 + Math.abs(Math.cos(time * 8.2)) * 0.4;
  const mouthEnergy = isTalking ? Math.min(1, 0.25 + voiceLevel * 0.55 + syllableWave * 0.45) : 0;
  const jawDropY = isTalking ? mouthEnergy * 2.4 : 0;
  const visemePhase = Math.floor(time * 9) % 3;

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.6;
  if (isTalking && mouthEnergy > 0.18) {
    const rx = visemePhase === 1 ? 6.5 : visemePhase === 2 ? 11.5 : 9.2;
    const ry = Math.max(3, (visemePhase === 1 ? 8.5 : 6.8) * mouthEnergy);
    ctx.fillStyle = '#6B0F1A';
    ctx.beginPath();
    ctx.ellipse(0, 14.5 + jawDropY * 0.4, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rounded pink tongue inside open vowels
    if (ry > 4.2) {
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.ellipse(0, 14.5 + jawDropY * 0.4 + ry * 0.48, rx * 0.55, ry * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Upper teeth strip
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-rx * 0.58, 14.5 + jawDropY * 0.4 - ry * 0.85, rx * 1.16, Math.min(3, ry * 0.42));
  } else if (emotion === 'sad' || emotion === 'angry' || action === 'cry' || action === 'argue') {
    const quiver = action === 'cry' ? Math.sin(time * 16) * 1.2 : 0;
    ctx.beginPath();
    ctx.arc(0, 21 + quiver, 9, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else if (emotion === 'happy' || emotion === 'romantic') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 12, 10, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 13.5, 9, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
  }

  ctx.restore();

  if (roleTag) {
    ctx.save();
    ctx.scale(facing, 1);
    ctx.font = '700 13px "Hind Siliguri", sans-serif';
    const tw = ctx.measureText(roleTag).width + 18;
    ctx.fillStyle = isTalking ? 'rgba(15, 164, 122, 0.94)' : 'rgba(15, 23, 42, 0.78)';
    drawRoundedRect(ctx, -tw / 2, -124, tw, 24, 999);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText(roleTag, 0, -108);
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.arc(28, -8, 34, 0, Math.PI * 2);
  ctx.arc(62, 0, 26, 0, Math.PI * 2);
  ctx.arc(30, 12, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

interface VisualGraphicTheme {
  skyTop: string;
  skyBottom: string;
  groundColor: string;
  hillColor: string;
  accentGlow: string;
  cityTint: string;
}

const VIDEO_GRAPHIC_THEMES: VisualGraphicTheme[] = [
  {
    skyTop: '#FDE6C4',
    skyBottom: '#F5B886',
    groundColor: '#334155',
    hillColor: '#15803D',
    accentGlow: '#FBBF24',
    cityTint: '#D97757',
  },
  {
    skyTop: '#0F172A',
    skyBottom: '#1E3A5F',
    groundColor: '#1E293B',
    hillColor: '#065F46',
    accentGlow: '#38BDF8',
    cityTint: '#334155',
  },
  {
    skyTop: '#D1FAE5',
    skyBottom: '#6EE7B7',
    groundColor: '#1E293B',
    hillColor: '#047857',
    accentGlow: '#F59E0B',
    cityTint: '#0D9488',
  },
  {
    skyTop: '#4C1D95',
    skyBottom: '#DB2777',
    groundColor: '#1F2937',
    hillColor: '#312E81',
    accentGlow: '#FDE047',
    cityTint: '#6D28D9',
  },
  {
    skyTop: '#FEF3C7',
    skyBottom: '#FCA5A5',
    groundColor: '#292524',
    hillColor: '#166534',
    accentGlow: '#FB7185',
    cityTint: '#B45309',
  },
  {
    skyTop: '#111827',
    skyBottom: '#064E3B',
    groundColor: '#0F172A',
    hillColor: '#065F46',
    accentGlow: '#34D399',
    cityTint: '#1F2937',
  },
];

function drawDynamicGraphicSkyline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  theme: VisualGraphicTheme,
  seed: number,
  time: number
) {
  const count = 7;
  const step = width / count;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const hVar = 0.14 + (((seed * 13 + i * 37) % 19) / 100);
    const bh = height * hVar;
    const bx = i * step;
    const by = height * 0.72 - bh;
    ctx.fillStyle = i % 2 === 0 ? theme.cityTint : 'rgba(15, 23, 42, 0.42)';
    ctx.globalAlpha = 0.48;
    ctx.fillRect(bx + 4, by, step - 8, bh);

    // Subtle animated lit windows
    ctx.fillStyle = theme.accentGlow;
    ctx.globalAlpha = 0.35 + Math.sin(time * 2 + i) * 0.15;
    for (let wy = by + 12; wy < height * 0.68; wy += 22) {
      ctx.fillRect(bx + 12, wy, 10, 10);
      ctx.fillRect(bx + step - 26, wy, 10, 10);
    }
  }
  ctx.restore();
}

function drawCinematicAtmosphere(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  emotion: EmotionId
): void {
  const particleColor =
    emotion === 'sad'
      ? 'rgba(125, 211, 252, 0.28)'
      : emotion === 'angry'
        ? 'rgba(251, 146, 60, 0.28)'
        : 'rgba(253, 224, 71, 0.30)';

  ctx.save();
  ctx.fillStyle = particleColor;
  for (let i = 0; i < 14; i++) {
    const px = ((i * 97 + time * (10 + (i % 4) * 5)) % (width + 40)) - 20;
    const py =
      height * 0.15 +
      ((i * 71 + Math.sin(time * 0.9 + i) * 35 + time * 12) % (height * 0.65));
    const pr = 2 + (i % 3) * 1.8 + Math.sin(time * 2 + i) * 0.8;
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1, pr), 0, Math.PI * 2);
    ctx.fill();
  }

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    Math.min(width, height) * 0.34,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.85
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(
    1,
    emotion === 'sad'
      ? 'rgba(8, 18, 34, 0.22)'
      : emotion === 'angry'
        ? 'rgba(30, 8, 12, 0.2)'
        : 'rgba(7, 10, 15, 0.14)'
  );
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/**
 * Draws animated 2D scenes with unique per-video character designs, new color/graphic themes,
 * and script-driven multi-character walking & acting choreography.
 */
export function drawCartoonScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sceneIndex: number,
  time: number,
  emotion: EmotionId,
  isTalking: boolean,
  stageOptions?: CartoonSceneStageOptions
): void {
  const sIdx = ((sceneIndex % 10) + 10) % 10;
  const cx = width * 0.5;
  const cy = height * 0.54;
  const visualSeed = stageOptions?.visualSeed ?? 0;
  const localProgress = Math.max(0, Math.min(1, stageOptions?.localProgress ?? 0.5));
  const useDynamicCast = Boolean(
    stageOptions &&
      (stageOptions.stageCast?.length ||
        stageOptions.scriptText ||
        typeof stageOptions.visualSeed === 'number')
  );
  const useCinemaUpgrade = Boolean(
    stageOptions &&
      (stageOptions.styleMode || stageOptions.placeType || stageOptions.scriptText)
  );
  const styleMode: VideoRenderStyle = stageOptions?.styleMode || '3d_pixar';
  const scriptText = stageOptions?.scriptText || '';

  const theme =
    VIDEO_GRAPHIC_THEMES[
      Math.abs(visualSeed + sIdx) % VIDEO_GRAPHIC_THEMES.length
    ];
  const charScale = Math.min(width, height) / 600;
  const swayX = Math.sin(time * 0.95) * (width * 0.045);

  const placeType = useCinemaUpgrade
    ? stageOptions?.placeType || inferRealPlaceFromScript(scriptText, sIdx)
    : undefined;
  const lightingMood = useCinemaUpgrade
    ? stageOptions?.lightingMood || inferLightingMood(scriptText, emotion, placeType!)
    : 'day';
  const cameraAngle = useCinemaUpgrade
    ? stageOptions?.cameraAngle || inferCameraAngle(scriptText, emotion, stageOptions?.phase, sIdx)
    : 'normal';
  const uniqueEffect = useCinemaUpgrade
    ? stageOptions?.uniqueEffect || inferUniqueBeautyEffect(scriptText, stageOptions?.phase, emotion)
    : 'none';
  const infoBox = useCinemaUpgrade
    ? stageOptions?.infoBox || inferSceneInfoBox(scriptText, placeType!)
    : undefined;

  // Dynamic Ken Burns + Script-Driven Camera Angle Framing
  let camZoom = 1.015 + Math.sin(time * 0.55 + sIdx) * 0.018;
  let camPanX = Math.sin(time * 0.42 + sIdx * 0.7) * 9;
  let camPanY = Math.cos(time * 0.48 + sIdx * 0.5) * 5;
  if (cameraAngle === 'closeup_face') {
    camZoom = 1.24 + Math.sin(time * 0.7) * 0.02;
    camPanY += height * 0.055;
  } else if (cameraAngle === 'top_view') {
    camZoom = 0.95;
    camPanY -= height * 0.035;
  } else if (cameraAngle === 'wide_road') {
    camZoom = 0.96;
  }

  ctx.save();
  ctx.translate(cx + camPanX, cy + camPanY);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-cx, -cy);

  const drawRosterAndStage = (): number => {
    const roster =
      stageOptions?.castRoster && stageOptions.castRoster.length > 0
        ? stageOptions.castRoster
        : createVideoCharacterRoster(visualSeed || sIdx * 97 + 19);

    const stageCast = resolveDynamicStageCast(
      scriptText,
      emotion,
      sIdx,
      stageOptions?.stageCast,
      placeType
    );

    const countScaleAdjust =
      stageCast.length >= 6
        ? 0.7
        : stageCast.length >= 3
          ? 0.84
          : stageCast.length === 2
            ? 0.95
            : 1.04;
    const smoothT = localProgress * localProgress * (3 - 2 * localProgress);
    const isWet = lightingMood === 'rain_storm';
    const is2D = styleMode === '2d_explainer';
    const baseCharY = height * (is2D ? 0.625 : 0.635);

    // Layer midground background row before foreground row for natural depth overlap
    const indexed = stageCast.map((cue, idx) => ({
      cue,
      idx,
      isBackRow: stageCast.length >= 3 && idx % 2 === 1,
    }));
    indexed.sort((a, b) => Number(b.isBackRow) - Number(a.isBackRow));

    let heroXNorm = 0.5;
    indexed.forEach(({ cue, idx, isBackRow }) => {
      const appearance =
        roster.find((r) => r.archetype === cue.archetype || r.id === cue.characterId) ||
        roster[idx % roster.length];

      // Guarantee active walking path & entrance motion if cue has walk/run or arrival
      const startX =
        (cue.action === 'walk' || cue.action === 'run') && Math.abs(cue.toX - cue.fromX) < 0.08
          ? Math.max(0.1, Math.min(0.9, cue.toX - cue.facing * 0.24))
          : cue.fromX;
      const posNormX = startX + (cue.toX - startX) * smoothT;
      if (idx === 0) heroXNorm = posNormX;
      const posX = width * posNormX;
      const depthShift = isBackRow ? -height * (stageCast.length >= 6 ? 0.042 : 0.025) : 0;
      const depthScale = isBackRow ? 0.9 : 1;
      const charTalk = isTalking && (cue.isSpeaking ?? idx === 0);

      // Walk during entrance if moving noticeably across the stage, then switch cleanly to target acting pose
      const isTraversing = Math.abs(cue.toX - startX) > 0.07 && localProgress < 0.36;
      const dynamicAction = isTraversing && cue.action !== 'run' && cue.action !== 'sit'
        ? 'walk'
        : cue.action;

      drawCartoonCharacter(ctx, {
        x: posX,
        y: baseCharY + depthShift,
        scale: charScale * countScaleAdjust * depthScale,
        emotion: charTalk || idx === 0 ? emotion : 'neutral',
        time: time + idx * 0.45,
        isTalking: charTalk,
        action: dynamicAction,
        shirtColor: appearance.shirtColor,
        pantsColor: appearance.pantsColor,
        accentColor: appearance.accentColor,
        skinColor: appearance.skinColor,
        hairColor: appearance.hairColor,
        eyeColor: appearance.eyeColor,
        molePosition: appearance.molePosition,
        hairStyle: appearance.hairStyle,
        outfitStyle: appearance.outfitStyle,
        ageStage: cue.ageStage,
        dressContext: cue.dressContext,
        styleMode,
        lookAtX: typeof cue.lookAtX === 'number' ? width * cue.lookAtX : undefined,
        isWet,
        glasses: appearance.glasses,
        beard: appearance.beard,
        hat: appearance.hat,
        prop: cue.prop || appearance.prop,
        facing: cue.facing,
        voiceLevel: stageOptions?.voiceLevel ?? 0.6,
        hasBag: sIdx === 4 && idx === 0,
        hasHeadphones: sIdx === 1 && idx === 0,
        hasScarf: sIdx === 9 && idx === 0,
      });
    });

    return heroXNorm;
  };

  if (useCinemaUpgrade && placeType) {
    drawRealBangladeshPlace({
      ctx,
      width,
      height,
      placeType,
      lightingMood,
      styleMode,
      time,
      visualSeed: visualSeed || 101,
    });
    const heroXNorm = drawRosterAndStage();
    ctx.restore();

    drawUniqueBeautyEffectsOverlay({
      ctx,
      width,
      height,
      effect: uniqueEffect,
      lightingMood,
      time,
      localProgress,
      heroXNorm,
    });
    drawSceneInfoAndLedgerBox({
      ctx,
      width,
      height,
      infoBox,
      isVertical: height > width,
    });
    drawCinematicAtmosphere(ctx, width, height, time, emotion);
    return;
  }

  // --- BACKGROUND PER SCENE (New Graphic Layer + Animated Props) ---
  if (sIdx === 0) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, useDynamicCast ? theme.skyTop : '#FDE6C4');
    sky.addColorStop(1, useDynamicCast ? theme.skyBottom : '#F5B886');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    if (useDynamicCast) {
      drawDynamicGraphicSkyline(ctx, width, height, theme, visualSeed + 1, time);
    }

    const stripeW = width / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? (useDynamicCast ? theme.cityTint : '#D97757') : '#FFF7ED';
      ctx.fillRect(i * stripeW, height * 0.14, stripeW + 1, height * 0.14);
    }
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#C25E3E' : '#FDE6D4';
      ctx.beginPath();
      ctx.arc(i * stripeW + stripeW / 2, height * 0.28, stripeW / 2, 0, Math.PI);
      ctx.fill();
    }

    for (let i = 0; i < 3; i++) {
      const lx = width * (0.2 + i * 0.3);
      const swing = Math.sin(time * 2.5 + i) * 8;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lx, height * 0.28);
      ctx.lineTo(lx + swing, height * 0.36);
      ctx.stroke();
      ctx.fillStyle = useDynamicCast ? theme.accentGlow : '#FBBF24';
      ctx.beginPath();
      ctx.arc(lx + swing, height * 0.38, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = useDynamicCast ? theme.groundColor : '#334155';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx - width * 0.15 + swayX,
        y: height * 0.63,
        scale: charScale * 1.05,
        emotion,
        time,
        isTalking,
        action: 'wave',
        shirtColor: '#10B981',
      });
    }
  } else if (sIdx === 1) {
    ctx.fillStyle = useDynamicCast ? theme.skyTop : '#1E2430';
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(cx, cy - 20, 20, cx, cy - 20, width * 0.55);
    glow.addColorStop(0, 'rgba(217, 119, 87, 0.38)');
    glow.addColorStop(1, 'rgba(30, 36, 48, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    for (let r = 0; r < 3; r++) {
      const radius = 60 + ((time * 58 + r * 48) % 165);
      const alpha = Math.max(0, 1 - (radius - 60) / 165) * 0.35;
      ctx.strokeStyle = `rgba(16, 185, 129, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx + width * 0.15, height * 0.58, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#2B3344';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    const micX = cx + width * 0.16;
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(micX, height * 0.74);
    ctx.lineTo(micX, height * 0.56);
    ctx.stroke();
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    drawRoundedRect(ctx, micX - 16, height * 0.5, 32, 48, 16);
    ctx.fill();
    ctx.stroke();

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx - width * 0.16 + swayX * 0.4,
        y: height * 0.62,
        scale: charScale * 1.06,
        emotion,
        time,
        isTalking,
        action: 'idle',
        shirtColor: '#D97757',
        hasHeadphones: true,
      });
    }
  } else if (sIdx === 2) {
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.65);
    sky.addColorStop(0, useDynamicCast ? theme.skyTop : '#FB923C');
    sky.addColorStop(1, useDynamicCast ? theme.skyBottom : '#FDE047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(width * 0.75, height * 0.34, Math.min(width, height) * 0.12, 0, Math.PI * 2);
    ctx.fill();

    for (let b = 0; b < 4; b++) {
      const bx = ((width * 0.12 + time * 48 + b * 90) % (width + 80)) - 40;
      const by = height * (0.2 + b * 0.045) + Math.sin(time * 4.2 + b) * 7;
      const flap = Math.sin(time * 9.5 + b) * 8;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bx - 12, by - flap);
      ctx.quadraticCurveTo(bx - 5, by - 8, bx, by);
      ctx.quadraticCurveTo(bx + 5, by - 8, bx + 12, by - flap);
      ctx.stroke();
    }

    ctx.fillStyle = '#0284C7';
    ctx.fillRect(0, height * 0.56, width, height * 0.44);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
    ctx.lineWidth = 3;
    for (let w = 0; w < 6; w++) {
      const wy = height * (0.61 + w * 0.055);
      const wx = ((w * 110 + time * 36) % width) - 60;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 75, wy);
      ctx.stroke();
    }

    const boatX = ((width * 0.25 + time * 30) % (width + 120)) - 60;
    const boatY = height * 0.62 + Math.sin(time * 2.8) * 5;
    ctx.save();
    ctx.translate(boatX, boatY);
    ctx.rotate(Math.sin(time * 2.4) * 0.04);
    ctx.fillStyle = '#78350F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-60, 0);
    ctx.lineTo(60, 0);
    ctx.lineTo(40, 22);
    ctx.lineTo(-40, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = useDynamicCast ? theme.hillColor : '#15803D';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.7);
    ctx.quadraticCurveTo(width * 0.35, height * 0.65, width * 0.62, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: width * 0.24,
        y: height * 0.69,
        scale: charScale * 0.96,
        emotion,
        time,
        isTalking,
        action: 'sit',
        shirtColor: '#D97757',
      });
    }
  } else if (sIdx === 3) {
    ctx.fillStyle = '#18202C';
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, width * 0.08, height * 0.14, width * 0.26, height * 0.25, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5C4033';
    ctx.fillRect(0, height * 0.7, width, height * 0.3);

    ctx.fillStyle = '#0B0D11';
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, cx + width * 0.06, height * 0.46, 150, 95, 10);
    ctx.fill();
    ctx.stroke();
    const monPulse = 70 + Math.abs(Math.sin(time * 4)) * 48;
    ctx.fillStyle = '#10B981';
    ctx.fillRect(cx + width * 0.06 + 16, height * 0.49, monPulse, 12);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(cx + width * 0.06 + 16, height * 0.53, monPulse * 0.72, 8);

    ctx.fillStyle = '#F8FAFC';
    drawRoundedRect(ctx, cx - width * 0.26, height * 0.62, 32, 34, 6);
    ctx.fill();
    for (let s = 0; s < 2; s++) {
      const sy = height * 0.6 - ((time * 28 + s * 18) % 36);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - width * 0.24 + s * 10, sy);
      ctx.quadraticCurveTo(cx - width * 0.22 + s * 10, sy - 10, cx - width * 0.24 + s * 10, sy - 20);
      ctx.stroke();
    }

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx - width * 0.14,
        y: height * 0.63,
        scale: charScale * 1.02,
        emotion,
        time,
        isTalking,
        action: 'write',
        shirtColor: '#3B82F6',
      });
    }
  } else if (sIdx === 4) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#1E293B');
    sky.addColorStop(1, '#334155');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    drawCloud(ctx, ((time * 22) % (width + 160)) - 80, height * 0.16, 1.3, '#475569');
    drawCloud(ctx, ((width * 0.5 + time * 16) % (width + 160)) - 80, height * 0.24, 1.0, '#64748B');

    ctx.fillStyle = '#1E222B';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    ctx.strokeStyle = 'rgba(148, 197, 255, 0.45)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 45; i++) {
      const rx = ((i * 73 + time * 165) % (width + 60)) - 30;
      const ry = (i * 59 + time * 520) % height;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 8, ry + 24);
      ctx.stroke();
    }

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      const walkerX = width * 0.2 + ((time * 36) % (width * 0.58));
      drawCartoonCharacter(ctx, {
        x: walkerX,
        y: height * 0.64,
        scale: charScale * 1.05,
        emotion,
        time,
        isTalking,
        action: 'walk',
        shirtColor: '#64748B',
        hasBag: true,
      });
    }
  } else if (sIdx === 5) {
    ctx.fillStyle = '#141720';
    ctx.fillRect(0, 0, width, height);

    const lampX = width * 0.24;
    const lampY = height * 0.34;
    const cone = ctx.createRadialGradient(
      cx + width * 0.12,
      height * 0.58,
      20,
      cx + width * 0.12,
      height * 0.58,
      width * 0.48
    );
    cone.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
    cone.addColorStop(1, 'rgba(20, 23, 32, 0)');
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#4A3222';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(lampX, height * 0.72);
    ctx.lineTo(lampX - 20, lampY + 30);
    ctx.lineTo(lampX + 24, lampY);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(lampX + 26, lampY + 4, 18, 0, Math.PI, true);
    ctx.fill();

    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(width * 0.78, height * 0.24, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(width * 0.78, height * 0.24);
    ctx.lineTo(
      width * 0.78 + Math.cos(time * 2.4) * 18,
      height * 0.24 + Math.sin(time * 2.4) * 18
    );
    ctx.stroke();

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx + width * 0.14,
        y: height * 0.63,
        scale: charScale * 1.04,
        emotion,
        time,
        isTalking,
        action: 'write',
        shirtColor: '#2E7D6B',
      });
    }
  } else if (sIdx === 6) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, useDynamicCast ? theme.skyTop : '#FEF3C7');
    sky.addColorStop(1, useDynamicCast ? theme.skyBottom : '#FDE68A');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    drawCloud(ctx, ((time * 24) % (width + 140)) - 70, height * 0.16, 1.1, '#FFFFFF');
    if (useDynamicCast) {
      drawDynamicGraphicSkyline(ctx, width, height, theme, visualSeed + 7, time);
    }

    ctx.fillStyle = '#E2A878';
    ctx.fillRect(width * 0.08, height * 0.36, width * 0.22, height * 0.36);
    ctx.fillStyle = '#D97757';
    ctx.fillRect(width * 0.68, height * 0.32, width * 0.24, height * 0.4);

    ctx.fillStyle = '#334155';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    const rickX = ((time * 82) % (width + 180)) - 90;
    const rickY = height * 0.69;
    ctx.save();
    ctx.translate(rickX, rickY);
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-45, 0);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, -48);
    ctx.lineTo(-48, -38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-32, 8, 16, 0, Math.PI * 2);
    ctx.arc(32, 8, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx + width * 0.14 - swayX,
        y: height * 0.63,
        scale: charScale * 1.04,
        emotion,
        time,
        isTalking,
        action: 'walk',
        shirtColor: '#D97757',
      });
    }
  } else if (sIdx === 7) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, useDynamicCast ? theme.skyTop : '#FEF7ED');
    bg.addColorStop(1, useDynamicCast ? theme.skyBottom : '#FDE4C8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, width * 0.62, height * 0.18, width * 0.24, height * 0.26, 12);
    ctx.fill();
    ctx.stroke();

    for (let h = 0; h < 6; h++) {
      const hx =
        width * 0.16 + ((h * width * 0.14 + Math.sin(time * 2 + h * 1.8) * 38) % (width * 0.72));
      const hy = height * 0.66 - ((time * 42 + h * 48) % (height * 0.45));
      ctx.fillStyle = 'rgba(244, 63, 94, 0.72)';
      ctx.beginPath();
      ctx.arc(hx - 6, hy, 7, 0, Math.PI * 2);
      ctx.arc(hx + 6, hy, 7, 0, Math.PI * 2);
      ctx.moveTo(hx - 13, hy + 2);
      ctx.lineTo(hx, hy + 16);
      ctx.lineTo(hx + 13, hy + 2);
      ctx.fill();
    }

    ctx.fillStyle = '#C8A98E';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: width * 0.34 + swayX * 0.5,
        y: height * 0.63,
        scale: charScale * 1.06,
        emotion,
        time,
        isTalking,
        action: 'idle',
        shirtColor: '#3B7A8C',
        hairStyle: 'mother',
      });
    }
  } else if (sIdx === 8) {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#1E293B');
    bg.addColorStop(1, '#0F172A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = useDynamicCast ? theme.accentGlow : '#F59E0B';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, width * 0.08, height * 0.16, width * 0.84, height * 0.56, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#10B981';
    drawRoundedRect(ctx, cx - 130, height * 0.12, 260, 44, 12);
    ctx.fill();
    ctx.fillStyle = '#04130D';
    ctx.font = '700 22px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ENTIREBAZAR · OPEN', cx, height * 0.12 + 30);
    ctx.textAlign = 'left';

    for (let s = 0; s < 10; s++) {
      const sx = width * (0.12 + ((s * 0.09) % 0.78));
      const sy = height * (0.22 + ((s * 17) % 34) * 0.01);
      const r = 4 + Math.abs(Math.sin(time * 4.5 + s)) * 7;
      ctx.fillStyle = s % 2 === 0 ? '#F59E0B' : '#10B981';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#334155';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx + width * 0.18 + swayX * 0.6,
        y: height * 0.63,
        scale: charScale * 1.06,
        emotion,
        time,
        isTalking,
        action: 'cheer',
        shirtColor: '#1D4ED8',
      });
    }
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.7);
    sky.addColorStop(0, useDynamicCast ? theme.skyTop : '#F97316');
    sky.addColorStop(1, useDynamicCast ? theme.skyBottom : '#FDE047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const sunY = height * 0.42;
    ctx.save();
    ctx.translate(cx, sunY);
    ctx.rotate(time * 0.18);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-20, -width);
      ctx.lineTo(20, -width);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(cx, sunY, Math.min(width, height) * 0.13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = useDynamicCast ? theme.hillColor : '#16A34A';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.68);
    ctx.quadraticCurveTo(width * 0.25, height * 0.56, width * 0.55, height * 0.66);
    ctx.quadraticCurveTo(width * 0.8, height * 0.74, width, height * 0.62);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(cx - 18, height * 0.66);
    ctx.lineTo(cx + 18, height * 0.66);
    ctx.lineTo(cx + 130, height);
    ctx.lineTo(cx - 130, height);
    ctx.closePath();
    ctx.fill();

    if (useDynamicCast) {
      drawRosterAndStage();
    } else {
      drawCartoonCharacter(ctx, {
        x: cx + swayX,
        y: height * 0.63,
        scale: charScale * 1.06,
        emotion,
        time,
        isTalking,
        action: 'cheer',
        shirtColor: '#D97757',
        hasScarf: true,
      });
    }
  }

  ctx.restore();
  drawCinematicAtmosphere(ctx, width, height, time, emotion);
}
