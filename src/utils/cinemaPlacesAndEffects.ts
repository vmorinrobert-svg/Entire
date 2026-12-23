import type {
  CameraAngleType,
  CharacterAppearance,
  EmotionId,
  LightingMood,
  RealPlaceType,
  SceneInfoBox,
  SceneSfxType,
  UniqueBeautyEffect,
  VideoRenderStyle,
} from '../types/voice';

const TEAL = '#0FA47A';
const GOLD = '#F59E0B';
const INK = '#191E28';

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

export function inferRealPlaceFromScript(
  text: string,
  fallbackIndex = 0
): RealPlaceType {
  const lower = text.toLowerCase();
  if (/জঙ্গল|বন|অরণ্য|বুনো|গভীর বন|বাঘ|হরিণ|জঙ্গলে|বনে|forest|jungle|woods/.test(lower)) {
    return 'jongol';
  }
  if (/কোল্ড\s*স্টোরেজ|গুদাম|গোডাউন|বস্তা|cold\s*storage|godown|warehouse|চালান|ট্রাক/.test(lower)) {
    return 'cold_storage';
  }
  if (/হাসপাতাল|ডাক্তার|নার্স|রোগী|ওষুধ|বেড|ক্লিনিক|অপারেশন|hospital|doctor|clinic/.test(lower)) {
    return 'hospital';
  }
  if (/স্কুল|কলেজ|শ্রেণিকক্ষ|ক্লাস|শিক্ষক|মাস্টার|বেঞ্চ|বোর্ড|পরীক্ষা|বই|school|class/.test(lower)) {
    return 'school';
  }
  if (/অফিস|কম্পিউটার|ল্যাপটপ|ফাইল|ম্যানেজার|সিসিটিভি|ডেস্ক|চেয়ার|শোরুম|office|laptop/.test(lower)) {
    return 'office';
  }
  if (/ক্ষেত|ধান|মাটি|ফসল|চাষ|জমি|কৃষক|মাঠ|ফসলি|khet|field|farm/.test(lower)) {
    return 'khet';
  }
  if (/নদী|নৌকা|ঘাট|পানি|ঢেউ|পুকুর|খাল|জল|পদ্মা|সুরমা|যমুনা|nodi|river|boat/.test(lower)) {
    return 'nodi';
  }
  if (/দোকান|দোকানদার|স্টোর|মুদি|চায়ের টং|ফার্মেসি|শপ|dokan|shop|store/.test(lower)) {
    return 'dokan';
  }
  if (/বাজার|হাট|আড়ত|মার্কেট|বিক্রি|ক্রেতা|দাম|হিসাব|bazar|market/.test(lower)) {
    return 'bazar';
  }
  if (/রাস্তা|পথ|রিকশা|রিকশাওয়ালা|ভ্যান|গাড়ি|মোড়|হাঁট|রওনা|সড়ক|বাস|থানা|road|street|rickshaw/.test(lower)) {
    return 'rasta';
  }
  if (/বাড়ি|ঘর|উঠান|দরজা|জানালা|মা|সংসার|রান্না|আয়না|বাসা|বিয়ে|bari|home|room/.test(lower)) {
    return 'bari';
  }
  const cycle: RealPlaceType[] = ['bari', 'dokan', 'rasta', 'jongol', 'bazar', 'nodi', 'office', 'khet', 'cold_storage', 'school', 'hospital'];
  return cycle[Math.abs(fallbackIndex) % cycle.length];
}

export function inferLightingMood(
  text: string,
  emotion: EmotionId,
  placeType: RealPlaceType
): LightingMood {
  const lower = text.toLowerCase();
  if (/বৃষ্টি|ঝড়|মেঘ|বজ্র|কাদা|rain|storm/.test(lower)) return 'rain_storm';
  if (/রাত|অন্ধকার|আঁধার|মধ্যরাত|রাত্রি|১২টা|দুইটা|তিনটা|night|dark/.test(lower)) {
    return 'night';
  }
  if (
    /বিকেল|সন্ধ্যা|গোধূলি|বিদায়|ভোর|সূর্যাস্ত|ভালোবাসা|প্রেম|স্মৃতি|sunset|evening|farewell/.test(lower) ||
    emotion === 'romantic' ||
    placeType === 'nodi'
  ) {
    return 'golden_hour';
  }
  return 'day';
}

export function inferCameraAngle(
  text: string,
  emotion: EmotionId,
  phase?: string,
  idx = 0
): CameraAngleType {
  const lower = text.toLowerCase();
  if (/চোখ|কান্না|অশ্রু|মুখ|আয়না|close|eye|cry|tear/.test(lower) || (emotion === 'sad' && phase === 'twist')) {
    return 'closeup_face';
  }
  if (/রাস্তা|মাঠ|ক্ষেত|নদী|শহর|ভিড়|গ্রাম|দূর/.test(lower)) {
    return idx % 3 === 0 ? 'wide_road' : 'side_view';
  }
  if (/উপর|আকাশ|ছাদ|ড্রোন|পুরো/.test(lower)) return 'top_view';
  if (/হাঁট|দৌড়|রিকশা|পাশ|walk|run/.test(lower)) return 'side_view';
  return 'normal';
}

export function inferUniqueBeautyEffect(
  text: string,
  phase?: string,
  emotion?: EmotionId
): UniqueBeautyEffect {
  const lower = text.toLowerCase();
  if (/আয়না|mirror/.test(lower)) return 'mirror_cry';
  if (/ছায়া|দেয়াল|shadow|wall/.test(lower)) return 'shadow_cry';
  if (/অতীত|স্মৃতি|ছোটবেলা|আগে|বছর আগে|memory|past/.test(lower)) return 'memory_bw';
  if (/থাম|স্তব্ধ|সময় থেমে|সবাই স্থির|freeze/.test(lower)) return 'time_freeze';
  if (/ধনী|গরিব|প্রাসাদ|কুঁড়েঘর|দুই বিশ্ব|rich|poor/.test(lower)) return 'two_worlds';
  if (/ছবি|ফটো|কাগজ.*পানি|photo/.test(lower)) return 'photo_water';
  if (/কাদা|পায়ের ছাপ|footprint|mud/.test(lower)) return 'mud_footprints';
  if (/ঘড়ি|অপেক্ষা|রাত|clock|wait/.test(lower)) return 'reverse_clock';
  if (/চোখ|তাকিয়ে|eye/.test(lower) && emotion === 'sad') return 'eye_zoom_scene';
  if (/জানালা|অন্ধকার|আলো.*মুখ|রাত/.test(lower) && phase === 'twist') return 'light_stripe_face';
  if (/বিদায়|চলে যাওয়া|ঝরা পাতা|farewell/.test(lower)) return 'farewell_leaves';
  if (/ভালোবাসা|মা|দোয়া|ফুল|বিয়ে|love|flower|wedding/.test(lower) || emotion === 'romantic') {
    return 'love_flowers';
  }
  if ((emotion === 'sad' || /কান্না|দুঃখ/.test(lower)) && phase === 'twist') {
    return 'single_person_rain';
  }
  return 'none';
}

export function inferSceneSfx(
  text: string,
  placeType: RealPlaceType,
  lightingMood: LightingMood
): SceneSfxType {
  const lower = text.toLowerCase();
  if (lightingMood === 'rain_storm' || /বৃষ্টি|ঝড়|rain/.test(lower)) return 'rain';
  if (/দরজা|কড়া নাড়|খুলল|নক|door|knock/.test(lower)) return 'door';
  if (placeType === 'cold_storage' || /ট্রাক|গাড়ি|রিকশা|হর্ন|truck|car/.test(lower)) return 'truck';
  if (/হাঁট|দৌড়|রাস্তা|পা|ছুট|walk|run|foot/.test(lower)) return 'footsteps';
  if (/বাজার|ভিড়|মানুষ|চেঁচা|crowd/.test(lower)) return 'crowd';
  return 'none';
}

export function inferSceneInfoBox(
  text: string,
  _placeType: RealPlaceType
): SceneInfoBox {
  const badges: string[] = [];
  const lower = text.toLowerCase();

  // Only show clock/price callout if explicit numbers appear in the script (NO generic location badges!)
  const timeMatch = text.match(
    /(?:রাত|সকাল|ভোর|দুপুর|বিকেল|সন্ধ্যা)\s*[০-৯0-9]{1,2}(?::[০-৯0-9]{2})?\s*(?:টা|টার|টায়)?|(?:[০-৯0-9]{1,2}:[০-৯0-9]{2}\s*(?:AM|PM|am|pm)?)/
  );
  if (timeMatch) {
    badges.push(`🕒 ${timeMatch[0].trim()}`);
  }

  const priceMatch = text.match(
    /([০-৯0-9,]+\s*(?:টাকা|লাখ|লক্ষ|কোটি|হাজার|taka))/i
  );
  if (priceMatch) {
    badges.push(`💰 ${priceMatch[1].trim()}`);
  }

  // Show Accounting Ledger Card strictly when expense/profit calculation is discussed
  let ledger: SceneInfoBox['ledger'];
  if (/হিসাব|খরচ|লাভ|লোকসান|পুঁজি|বাজেট|আয়-ব্যয়|টাকার হিসাব/.test(lower)) {
    const rawNum = priceMatch ? priceMatch[1].trim() : '৫০,০০০ টাকা';
    ledger = {
      title: '📊 হিসাব ও লাভ-ক্ষতি',
      items: [
        { label: 'মোট বিনিয়োগ / খরচ', value: rawNum },
        { label: 'অতিরিক্ত খরচ', value: '৫,৫০০ টাকা' },
      ],
      profitLabel: /লোকসান|ঠকালো|ক্ষতি|নকল|শূন্য/.test(lower)
        ? '⚠️ সতর্কতা: ঝুঁকি ও ক্ষতি!'
        : '✅ সম্ভাব্য লাভ: +২৮,০০০ টাকা',
    };
  }

  // Show clean Smartphone Screen banner strictly when mobile screen / online order / message is mentioned
  let mobileScreen: SceneInfoBox['mobileScreen'];
  if (/মোবাইল\s*স্ক্রিন|ফোনে\s*দেখ|মোবাইলে\s*দেখ|অ্যাপ|ইনবক্স|মেসেজ|অনলাইন\s*অর্ডার|entirebazar|ওয়েবসাইট|স্ক্রিন/i.test(lower)) {
    mobileScreen = {
      appTitle: /entirebazar|এন্টার/i.test(lower) ? 'ENTIREBAZAR' : 'স্মার্টফোন স্ক্রিন',
      highlightLine: priceMatch ? priceMatch[1].trim() : 'নতুন মেসেজ ও অর্ডার',
      actionTag: /মেসেজ|ইনবক্স/.test(lower) ? '📩 ইনবক্স আপডেট' : '✓ কনফার্মড',
    };
  }

  return {
    badges: badges.slice(0, 2),
    ledger,
    mobileScreen,
  };
}

function drawSwayingTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  heightScale: number,
  time: number,
  styleMode: VideoRenderStyle,
  isNight: boolean,
  isGolden: boolean
) {
  const sway = Math.sin(time * 2.1 + x * 0.02) * 8;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(heightScale, heightScale);

  // Trunk
  ctx.fillStyle = isNight ? '#3E2723' : '#5D4037';
  if (styleMode === '2d_explainer') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
  }
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.quadraticCurveTo(-6 + sway * 0.25, -75, -4 + sway * 0.5, -135);
  ctx.lineTo(8 + sway * 0.5, -135);
  ctx.quadraticCurveTo(10 + sway * 0.25, -75, 14, 0);
  ctx.closePath();
  ctx.fill();
  if (styleMode === '2d_explainer') ctx.stroke();

  // Lush canopy (3D volumetric radial OR crisp 2D)
  const leaves = [
    { lx: -24 + sway * 0.85, ly: -140, r: 40 },
    { lx: 22 + sway * 0.9, ly: -138, r: 38 },
    { lx: 0 + sway, ly: -168, r: 46 },
  ];
  for (const lf of leaves) {
    if (styleMode === '3d_pixar') {
      const grad = ctx.createRadialGradient(
        lf.lx - lf.r * 0.3,
        lf.ly - lf.r * 0.3,
        lf.r * 0.15,
        lf.lx,
        lf.ly,
        lf.r
      );
      grad.addColorStop(0, isNight ? '#0F766E' : isGolden ? '#84CC16' : '#4ADE80');
      grad.addColorStop(1, isNight ? '#064E3B' : '#15803D');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = isNight ? '#065F46' : '#16A34A';
    }
    ctx.beginPath();
    ctx.arc(lf.lx, lf.ly, lf.r, 0, Math.PI * 2);
    ctx.fill();
    if (styleMode === '2d_explainer') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBackgroundVillagerWalker(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  time: number,
  shirt: string,
  facing: 1 | -1
) {
  const step = Math.sin(time * 5.2 + x * 0.05) * 7;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.scale(facing * 0.55, 0.55);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(-6 + step * 0.4, -34, 6, 34);
  ctx.fillRect(2 - step * 0.4, -34, 6, 34);
  ctx.fillStyle = shirt;
  drawRoundedRect(ctx, -10, -72, 22, 40, 8);
  ctx.fill();
  ctx.fillStyle = '#E7A97C';
  ctx.beginPath();
  ctx.arc(1, -86, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAnimatedTruckOrRickshaw(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
  isTruck: boolean,
  isNight: boolean,
  styleMode: VideoRenderStyle
) {
  ctx.save();
  ctx.translate(x, y);
  const bounce = Math.sin(time * 12) * 1.6;
  ctx.translate(0, bounce);

  if (isTruck) {
    // Cargo container (Teal & Gold Entirebazar truck!)
    ctx.fillStyle = TEAL;
    drawRoundedRect(ctx, -135, -92, 145, 74, 8);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = styleMode === '2d_explainer' ? 3 : 1.5;
    ctx.stroke();

    ctx.fillStyle = GOLD;
    ctx.font = '700 16px "Hind Siliguri", sans-serif';
    ctx.fillText('ENTIREBAZAR', -120, -48);

    // Cab
    ctx.fillStyle = '#F8FAFC';
    drawRoundedRect(ctx, 12, -70, 56, 52, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    drawRoundedRect(ctx, 32, -62, 28, 22, 4);
    ctx.fill();

    // Headlight beam if night
    if (isNight) {
      const beam = ctx.createLinearGradient(68, -32, 210, -10);
      beam.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
      beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(68, -32);
      ctx.lineTo(220, -68);
      ctx.lineTo(220, 8);
      ctx.closePath();
      ctx.fill();
    }

    // Spinning wheels
    for (const wx of [-95, -45, 42]) {
      ctx.save();
      ctx.translate(wx, -12);
      ctx.rotate(time * 6);
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else {
    // Bangladeshi Painted Cycle Rickshaw (Detailed Colorful Hood + Brass Bell + Spokes + Seat)
    ctx.fillStyle = TEAL;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-66, -22);
    ctx.lineTo(14, -22);
    ctx.lineTo(4, -92);
    ctx.lineTo(-74, -76);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Floral Red/Gold Hood Ribbon Artwork
    ctx.fillStyle = '#E11D48';
    ctx.fillRect(-68, -74, 70, 14);
    ctx.fillStyle = GOLD;
    ctx.fillRect(-64, -34, 70, 12);
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(-32, -52, 8, 0, Math.PI * 2);
    ctx.fill();

    // Handlebar & Front Fork
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(14, -22);
    ctx.lineTo(44, -68);
    ctx.lineTo(36, -74);
    ctx.moveTo(44, -68);
    ctx.lineTo(54, -10);
    ctx.stroke();

    // Glowing rickshaw lamp
    ctx.fillStyle = isNight ? '#FEF08A' : '#FBBF24';
    ctx.beginPath();
    ctx.arc(52, -58, 6, 0, Math.PI * 2);
    ctx.fill();

    for (const wx of [-46, 52]) {
      ctx.save();
      ctx.translate(wx, -10);
      ctx.rotate(time * 7);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.6;
      for (let sp = 0; sp < 4; sp++) {
        const ang = (sp * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(-Math.cos(ang) * 18, -Math.sin(ang) * 18);
        ctx.lineTo(Math.cos(ang) * 18, Math.sin(ang) * 18);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Draws the exact living Bangladeshi place matched to the script!
 */
export function drawRealBangladeshPlace(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  placeType: RealPlaceType;
  lightingMood: LightingMood;
  styleMode: VideoRenderStyle;
  time: number;
  visualSeed: number;
}): void {
  const { ctx, width, height, placeType, lightingMood, styleMode, time, visualSeed } = params;
  const isNight = lightingMood === 'night';
  const isGolden = lightingMood === 'golden_hour';
  const isRain = lightingMood === 'rain_storm';
  const groundY = height * 0.72;

  // 1. Living Cinema Sky
  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  if (isNight) {
    sky.addColorStop(0, '#070D19');
    sky.addColorStop(1, '#152942');
  } else if (isRain) {
    sky.addColorStop(0, '#1E293B');
    sky.addColorStop(1, '#475569');
  } else if (isGolden) {
    sky.addColorStop(0, '#FB923C');
    sky.addColorStop(0.65, '#FDE047');
    sky.addColorStop(1, '#FEF3C7');
  } else {
    sky.addColorStop(0, styleMode === '3d_pixar' ? '#38BDF8' : '#7DD3FC');
    sky.addColorStop(1, '#E0F2FE');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Sun / Moon + Glowing Stars
  if (isNight) {
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.arc(width * 0.8, height * 0.18, Math.min(width, height) * 0.06, 0, Math.PI * 2);
    ctx.fill();
    for (let s = 0; s < 14; s++) {
      const sx = ((s * 97 + visualSeed) % (width - 40)) + 20;
      const sy = ((s * 53) % (height * 0.35)) + 28;
      ctx.globalAlpha = 0.4 + Math.abs(Math.sin(time * 2.5 + s)) * 0.55;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx, sy, 3, 3);
    }
    ctx.globalAlpha = 1;
  } else if (!isRain) {
    const sunX = isGolden ? width * 0.72 : width * 0.82;
    const sunY = isGolden ? height * 0.4 : height * 0.19;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 130);
    sunGlow.addColorStop(0, isGolden ? 'rgba(254, 240, 138, 0.95)' : 'rgba(254, 249, 195, 0.95)');
    sunGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft depth haze behind foreground characters (creates background soft-blur contrast in 3D mode)
  const drawSoftDepthTrees = () => {
    drawSwayingTree(ctx, width * 0.09, groundY + 4, 0.85, time, styleMode, isNight, isGolden);
    drawSwayingTree(ctx, width * 0.9, groundY + 6, 0.95, time + 1.2, styleMode, isNight, isGolden);
  };

  // 2. Specific Place Geometry
  if (placeType === 'bari') {
    drawSoftDepthTrees();
    // Gorgeous Detailed Bangladeshi Homestead (সুন্দর বাড়ি: দোতলা/টিন-পাকা বাড়ি + বারান্দা + ফুলের টব + ইটের পথ)
    const houseX = width * 0.14;
    const houseW = width * 0.72;
    const houseY = height * 0.31;
    const houseH = groundY - houseY;

    // Warm cream & terracotta painted facade
    ctx.fillStyle = isNight ? '#334155' : isGolden ? '#FDE68A' : '#FFF7ED';
    drawRoundedRect(ctx, houseX, houseY, houseW, houseH, 8);
    ctx.fill();
    ctx.strokeStyle = isNight ? '#1E293B' : '#CBD5E1';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Rich Terracotta-Teal Pitched Roof with Overhang & Ridge
    ctx.fillStyle = isNight ? '#0F766E' : '#B45309';
    ctx.beginPath();
    ctx.moveTo(houseX - 34, houseY + 8);
    ctx.lineTo(width * 0.5, houseY - 76);
    ctx.lineTo(houseX + houseW + 34, houseY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Decorative roof trim & attic gable vent
    ctx.fillStyle = GOLD;
    ctx.fillRect(houseX - 24, houseY + 4, houseW + 48, 8);
    ctx.fillStyle = isNight ? '#FBBF24' : '#0FA47A';
    ctx.beginPath();
    ctx.arc(width * 0.5, houseY - 26, 16, 0, Math.PI * 2);
    ctx.fill();

    // Front Veranda Pillared Porch & Courtyard Steps
    ctx.fillStyle = isNight ? '#1E293B' : '#E2E8F0';
    ctx.fillRect(houseX - 10, groundY - 18, houseW + 20, 18);
    ctx.fillStyle = '#FFFFFF';
    for (const px of [houseX + 18, houseX + houseW * 0.38, houseX + houseW * 0.62, houseX + houseW - 28]) {
      ctx.fillRect(px, houseY + 12, 12, houseH - 30);
    }

    // Carved Wooden Front Door
    const doorX = houseX + houseW * 0.16;
    ctx.fillStyle = '#78350F';
    drawRoundedRect(ctx, doorX, groundY - houseH * 0.72, houseW * 0.17, houseH * 0.64, 6);
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(doorX + houseW * 0.13, groundY - houseH * 0.38, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing Window with Curtain + Sunlight Shaft
    const winX = houseX + houseW * 0.54;
    const winY = houseY + houseH * 0.2;
    const winW = houseW * 0.24;
    const winH = houseH * 0.34;
    ctx.fillStyle = isNight ? '#FDE047' : '#BAE6FD';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, winX, winY, winW, winH, 6);
    ctx.fill();
    ctx.stroke();

    const cSway = Math.sin(time * 2.8) * 6;
    ctx.fillStyle = TEAL;
    ctx.beginPath();
    ctx.moveTo(winX, winY);
    ctx.lineTo(winX + winW * 0.42, winY);
    ctx.quadraticCurveTo(winX + winW * 0.34 + cSway, winY + winH * 0.5, winX + winW * 0.26 + cSway, winY + winH);
    ctx.lineTo(winX, winY + winH);
    ctx.closePath();
    ctx.fill();

    // Flower pots on veranda
    for (const fx of [houseX + 42, houseX + houseW - 56]) {
      ctx.fillStyle = '#B45309';
      ctx.fillRect(fx - 12, groundY - 36, 24, 18);
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.arc(fx, groundY - 42, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.arc(fx - 5, groundY - 46, 4.5, 0, Math.PI * 2);
      ctx.arc(fx + 6, groundY - 44, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lush Green Grass Courtyard + Brick Walkway
    ctx.fillStyle = isNight ? '#1E293B' : '#4ADE80';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = isNight ? '#334155' : '#D6A276';
    ctx.beginPath();
    ctx.moveTo(doorX - 10, groundY);
    ctx.lineTo(doorX + houseW * 0.22, groundY);
    ctx.lineTo(width * 0.62, height);
    ctx.lineTo(width * 0.24, height);
    ctx.closePath();
    ctx.fill();
  } else if (placeType === 'rasta') {
    drawSoftDepthTrees();
    // Crisp Roadside Tea Stall & Shops
    ctx.fillStyle = isNight ? '#334155' : '#F1C27D';
    ctx.fillRect(width * 0.05, groundY - 126, width * 0.23, 126);
    ctx.fillStyle = TEAL;
    ctx.fillRect(width * 0.04, groundY - 142, width * 0.25, 20);

    // Street Lamp Posts
    for (const lx of [width * 0.34, width * 0.78]) {
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(lx - 4, groundY - 175, 8, 175);
      ctx.fillStyle = isNight ? '#FDE047' : '#FEF3C7';
      ctx.beginPath();
      ctx.arc(lx, groundY - 178, 12, 0, Math.PI * 2);
      ctx.fill();
    }

    const p1x = ((time * 36) % (width + 80)) - 40;
    drawBackgroundVillagerWalker(ctx, p1x, groundY + 4, time, '#3B82F6', 1);

    // Crisp Asphalt Road + Dashed Markings
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.strokeStyle = '#FDE047';
    ctx.setLineDash([32, 22]);
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, groundY + (height - groundY) * 0.42);
    ctx.lineTo(width, groundY + (height - groundY) * 0.42);
    ctx.stroke();
    ctx.setLineDash([]);

    // Prominent Colorful Bangladeshi Rickshaw on the road
    const rickX = ((time * 68) % (width + 260)) - 130;
    drawAnimatedTruckOrRickshaw(ctx, rickX, groundY + 26, time, false, isNight, styleMode);
  } else if (placeType === 'dokan') {
    drawSoftDepthTrees();
    // Crisp Bangladeshi Storefront (দোকান: তাক ভর্তি পণ্য, সাইনবোর্ড, কাউন্টার, ঝুলন্ত বাল্ব)
    const shopX = width * 0.1;
    const shopW = width * 0.8;
    const shopY = height * 0.25;
    const shopH = groundY - shopY;

    ctx.fillStyle = isNight ? '#1E293B' : '#F8FAFC';
    drawRoundedRect(ctx, shopX, shopY, shopW, shopH, 10);
    ctx.fill();
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Signboard
    ctx.fillStyle = TEAL;
    drawRoundedRect(ctx, shopX + 20, shopY - 26, shopW - 40, 44, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🏪 মা-বাবা স্টোর · ফ্রেশ ভ্যারাইটি শপ', width * 0.5, shopY + 4);
    ctx.textAlign = 'left';

    // Striped Awning Canopy
    for (let st = 0; st < 8; st++) {
      ctx.fillStyle = st % 2 === 0 ? TEAL : GOLD;
      ctx.fillRect(shopX + st * (shopW / 8), shopY + 24, shopW / 8, 28);
    }

    // Well-Lit Interior Shelves with Colorful Jars, Packets & Bottles
    ctx.fillStyle = isNight ? '#0F172A' : '#334155';
    ctx.fillRect(shopX + 26, shopY + 60, shopW - 52, shopH - 92);
    const jarColors = ['#EF4444', '#F59E0B', '#10B981', '#38BDF8', '#EC4899', '#A855F7'];
    for (let row = 0; row < 3; row++) {
      const sy = shopY + 95 + row * ((shopH - 135) / 3);
      ctx.fillStyle = '#92400E';
      ctx.fillRect(shopX + 34, sy, shopW - 68, 8);
      for (let col = 0; col < 9; col++) {
        const jx = shopX + 46 + col * ((shopW - 104) / 8.5);
        ctx.fillStyle = jarColors[(row * 3 + col) % jarColors.length];
        drawRoundedRect(ctx, jx, sy - 28, 22, 26, 5);
        ctx.fill();
      }
    }

    // Hanging glowing bulbs
    for (let b = 0; b < 3; b++) {
      const bx = shopX + shopW * (0.22 + b * 0.28);
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(bx, shopY + 64, 9 + Math.sin(time * 4 + b) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wooden Shop Counter + Rice Sacks
    ctx.fillStyle = '#92400E';
    drawRoundedRect(ctx, shopX + 22, groundY - 54, shopW - 44, 54, 6);
    ctx.fill();
    ctx.fillStyle = '#D97706';
    drawRoundedRect(ctx, shopX - 18, groundY - 40, 40, 40, 10);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.fillRect(0, groundY, width, height - groundY);
  } else if (placeType === 'jongol') {
    // Rich Layered Bangladeshi Sal/Sundarban Jungle (জঙ্গল: গভীর গাছপালা, ঝুলন্ত লতা, বুনো ঝোপ, আলোর রশ্মি)
    ctx.fillStyle = isNight ? '#052E16' : '#14532D';
    ctx.fillRect(0, groundY - 120, width, 120);

    // Towering Layered Jungle Tree Trunks + Canopies
    for (let t = 0; t < 5; t++) {
      const tx = width * (0.08 + t * 0.21);
      drawSwayingTree(ctx, tx, groundY + 12, 1.1 + (t % 2) * 0.25, time + t * 0.8, styleMode, isNight, isGolden);
    }

    // Hanging Jungle Vines (লতা)
    ctx.strokeStyle = isNight ? '#15803D' : '#22C55E';
    ctx.lineWidth = 4;
    for (let v = 0; v < 6; v++) {
      const vx = width * (0.12 + v * 0.16);
      const vLen = 70 + (v % 3) * 38;
      const vSway = Math.sin(time * 2.2 + v) * 14;
      ctx.beginPath();
      ctx.moveTo(vx, 0);
      ctx.quadraticCurveTo(vx + vSway * 0.5, vLen * 0.55, vx + vSway, vLen);
      ctx.stroke();
    }

    // Sunlight shafts filtering through forest canopy
    if (!isNight && !isRain) {
      for (let r = 0; r < 3; r++) {
        const rx = width * (0.2 + r * 0.28);
        const ray = ctx.createLinearGradient(rx, 0, rx + 70, groundY);
        ray.addColorStop(0, 'rgba(254, 240, 138, 0.22)');
        ray.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(rx - 22, 0);
        ctx.lineTo(rx + 28, 0);
        ctx.lineTo(rx + 120, groundY);
        ctx.lineTo(rx + 25, groundY);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Dense Forest Floor Grass, Ferns & Winding Dirt Trail
    ctx.fillStyle = isNight ? '#064E3B' : '#15803D';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = isNight ? '#3F2E21' : '#926B46';
    ctx.beginPath();
    ctx.moveTo(width * 0.36, groundY);
    ctx.lineTo(width * 0.64, groundY);
    ctx.lineTo(width * 0.85, height);
    ctx.lineTo(width * 0.15, height);
    ctx.closePath();
    ctx.fill();

    // Glowing Fireflies in night jungle
    if (isNight) {
      for (let f = 0; f < 10; f++) {
        const fx = ((f * 93 + Math.sin(time * 2 + f) * 45) % width + width) % width;
        const fy = height * 0.35 + ((f * 41 + Math.cos(time * 2.5 + f) * 28) % (height * 0.45));
        ctx.fillStyle = '#FDE047';
        ctx.beginPath();
        ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (placeType === 'bazar') {
    drawSoftDepthTrees();
    // Market awnings + hanging warm bulbs + stalls
    const stallW = width * 0.26;
    for (let s = 0; s < 3; s++) {
      const sx = width * (0.06 + s * 0.31);
      ctx.fillStyle = s % 2 === 0 ? '#78350F' : '#1E293B';
      ctx.fillRect(sx, groundY - 135, stallW, 135);
      ctx.fillStyle = s === 1 ? TEAL : GOLD;
      ctx.beginPath();
      ctx.moveTo(sx - 10, groundY - 135);
      ctx.lineTo(sx + stallW + 10, groundY - 135);
      ctx.lineTo(sx + stallW, groundY - 106);
      ctx.lineTo(sx, groundY - 106);
      ctx.closePath();
      ctx.fill();
      // Glowing bulb
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(sx + stallW * 0.5, groundY - 96, 8 + Math.sin(time * 5 + s) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBackgroundVillagerWalker(ctx, ((time * 32) % (width + 60)) - 30, groundY + 6, time, '#EC4899', 1);
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, groundY, width, height - groundY);
  } else if (placeType === 'cold_storage') {
    // Big industrial Cold Storage warehouse + stacked sacks + moving cargo truck
    const whX = width * 0.08;
    const whW = width * 0.54;
    const whY = height * 0.28;
    ctx.fillStyle = isNight ? '#1E293B' : '#CBD5E1';
    drawRoundedRect(ctx, whX, whY, whW, groundY - whY, 10);
    ctx.fill();
    ctx.fillStyle = TEAL;
    ctx.fillRect(whX, whY, whW, 38);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Hind Siliguri", sans-serif';
    ctx.fillText('পদ্মা কোল্ড স্টোরেজ (COLD STORAGE)', whX + 18, whY + 26);

    // Warehouse bay door + stacked sacks (বস্তা)
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(whX + 30, groundY - 125, whW * 0.42, 125);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3 - row; col++) {
        ctx.fillStyle = '#D97706';
        drawRoundedRect(ctx, whX + whW * 0.56 + col * 42 + row * 18, groundY - 26 - row * 24, 38, 24, 8);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#475569';
    ctx.fillRect(0, groundY, width, height - groundY);

    const truckX = width * 0.72 + Math.sin(time * 0.8) * 35;
    drawAnimatedTruckOrRickshaw(ctx, truckX, groundY + 12, time, true, isNight, styleMode);
  } else if (placeType === 'khet') {
    // Green & golden Bangladeshi paddy field swaying in wind
    ctx.fillStyle = isGolden ? '#84CC16' : isNight ? '#064E3B' : '#16A34A';
    ctx.fillRect(0, groundY - 48, width, height - groundY + 48);

    // Animated rice stalks
    for (let i = 0; i < 42; i++) {
      const kx = (i / 41) * width;
      const ky = groundY - 10 + (i % 3) * 14;
      const sway = Math.sin(time * 3.4 + i * 0.45) * 9;
      ctx.strokeStyle = isGolden ? '#FACC15' : '#4ADE80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(kx, ky + 32);
      ctx.quadraticCurveTo(kx + sway * 0.5, ky + 12, kx + sway, ky - 14);
      ctx.stroke();
    }
    drawSwayingTree(ctx, width * 0.86, groundY - 24, 0.85, time, styleMode, isNight, isGolden);
  } else if (placeType === 'nodi') {
    // River waves + wooden boat bobbing + glowing pond water reflections
    ctx.fillStyle = isNight ? '#064E3B' : '#15803D';
    ctx.beginPath();
    ctx.moveTo(0, groundY - 25);
    ctx.quadraticCurveTo(width * 0.35, groundY - 68, width, groundY - 30);
    ctx.lineTo(width, groundY);
    ctx.lineTo(0, groundY);
    ctx.closePath();
    ctx.fill();

    const waterGrad = ctx.createLinearGradient(0, groundY - 28, 0, height);
    waterGrad.addColorStop(0, isNight ? '#0F172A' : '#0284C7');
    waterGrad.addColorStop(1, isNight ? '#082F49' : '#0369A1');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, groundY - 28, width, height - groundY + 28);

    // Ripples
    ctx.strokeStyle = isGolden ? 'rgba(254, 240, 138, 0.55)' : 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 3;
    for (let w = 0; w < 8; w++) {
      const wy = groundY + w * 24;
      const wx = ((w * 110 + time * 42) % width) - 40;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + 40, wy + Math.sin(time * 3 + w) * 5, wx + 80, wy);
      ctx.stroke();
    }

    // Wooden Boat (নৌকা)
    const boatX = ((width * 0.25 + time * 26) % (width + 140)) - 70;
    const boatY = groundY + 12 + Math.sin(time * 2.6) * 5;
    ctx.save();
    ctx.translate(boatX, boatY);
    ctx.rotate(Math.sin(time * 2.2) * 0.04);
    ctx.fillStyle = '#78350F';
    ctx.beginPath();
    ctx.moveTo(-64, 0);
    ctx.lineTo(64, 0);
    ctx.lineTo(42, 24);
    ctx.lineTo(-42, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = TEAL;
    drawRoundedRect(ctx, -28, -22, 56, 22, 10);
    ctx.fill();
    ctx.restore();
  } else if (placeType === 'school') {
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(0, 0, width, groundY);
    // Green chalkboard
    ctx.fillStyle = '#065F46';
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 8;
    drawRoundedRect(ctx, width * 0.14, height * 0.18, width * 0.72, height * 0.28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ECFDF5';
    ctx.font = '700 24px "Hind Siliguri", sans-serif';
    ctx.fillText('আজকের পাঠ · সৎ পথে এগিয়ে যাওয়া', width * 0.2, height * 0.31);
    // School floor & benches
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = '#92400E';
    drawRoundedRect(ctx, width * 0.12, groundY - 38, width * 0.25, 16, 4);
    ctx.fill();
    drawRoundedRect(ctx, width * 0.63, groundY - 38, width * 0.25, 16, 4);
    ctx.fill();
  } else if (placeType === 'hospital') {
    ctx.fillStyle = '#F0FDF4';
    ctx.fillRect(0, 0, width, groundY);
    // Red cross + vitals monitor
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, width * 0.08, height * 0.16, width * 0.84, height * 0.44, 14);
    ctx.fill();
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(width * 0.48, height * 0.21, 14, 42);
    ctx.fillRect(width * 0.48 - 14, height * 0.21 + 14, 42, 14);

    // Heartbeat ECG line
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 3;
    ctx.beginPath();
    const ecgY = height * 0.38;
    for (let x = width * 0.14; x < width * 0.36; x += 6) {
      const pulse = Math.sin(x * 0.22 - time * 8) > 0.88 ? -20 : 0;
      if (x === width * 0.14) ctx.moveTo(x, ecgY + pulse);
      else ctx.lineTo(x, ecgY + pulse);
    }
    ctx.stroke();

    // Hospital Bed
    ctx.fillStyle = '#CBD5E1';
    drawRoundedRect(ctx, width * 0.62, groundY - 56, width * 0.28, 40, 8);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(0, groundY, width, height - groundY);
  } else {
    // Office
    ctx.fillStyle = isNight ? '#111827' : '#1E293B';
    ctx.fillRect(0, 0, width, groundY);
    ctx.fillStyle = '#334155';
    drawRoundedRect(ctx, width * 0.1, height * 0.18, width * 0.28, height * 0.26, 10);
    ctx.fill();
    // Monitor on desk
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, width * 0.64, height * 0.44, 150, 92, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#34D399';
    ctx.fillRect(width * 0.66, height * 0.48, 70 + Math.abs(Math.sin(time * 4)) * 45, 10);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, groundY, width, height - groundY);
  }

  // Crisp, clear horizon transition (no washed-out fog haze over detailed place artwork!)

  // Birds flying & Sunlit dust particles
  if (!isNight && !isRain) {
    for (let b = 0; b < 4; b++) {
      const bx = ((width * 0.1 + time * 48 + b * 95) % (width + 80)) - 40;
      const by = height * (0.18 + b * 0.04) + Math.sin(time * 4.5 + b) * 6;
      const flap = Math.sin(time * 9 + b) * 7;
      ctx.strokeStyle = isGolden ? '#7C2D12' : '#1E293B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx - 10, by - flap);
      ctx.quadraticCurveTo(bx - 4, by - 6, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 6, bx + 10, by - flap);
      ctx.stroke();
    }
  }
}

/**
 * Renders the 12 Unique Entirebazar Beauty Effects & Environmental Weather on top of scene
 */
export function drawUniqueBeautyEffectsOverlay(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  effect: UniqueBeautyEffect;
  lightingMood: LightingMood;
  time: number;
  localProgress: number;
  heroXNorm: number;
}): void {
  const { ctx, width, height, effect, lightingMood, time, localProgress, heroXNorm } = params;
  const heroX = width * heroXNorm;
  const groundY = height * 0.72;

  // Environmental rain if storm mood
  if (lightingMood === 'rain_storm') {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.5)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 71 + time * 180) % (width + 40)) - 20;
      const ry = (i * 53 + time * 540) % height;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 9, ry + 26);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Sun dust / Golden hour warmth
  if (lightingMood === 'golden_hour') {
    ctx.save();
    const g = ctx.createRadialGradient(width * 0.7, height * 0.35, 20, width * 0.5, height * 0.5, width);
    g.addColorStop(0, 'rgba(251, 146, 60, 0.22)');
    g.addColorStop(1, 'rgba(251, 146, 60, 0.04)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (effect === 'shadow_cry') {
    // Dramatic shadow on background wall crying/bowed while character stands silent
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(heroX + 68, groundY - 82, 26, 74, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
    const dropY = groundY - 122 + ((time * 32) % 24);
    ctx.beginPath();
    ctx.arc(heroX + 64, dropY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (effect === 'mirror_cry') {
    // Ornate mirror frame on right showing tearful reflection
    const mx = width * 0.8;
    const my = height * 0.38;
    ctx.save();
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 5;
    drawRoundedRect(ctx, mx - 54, my - 78, 108, 156, 54);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(mx - 12, my - 10 + ((time * 22) % 24), 4, 0, Math.PI * 2);
    ctx.arc(mx + 12, my - 10 + ((time * 22 + 8) % 24), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(mx, my + 24, 14, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
  } else if (effect === 'memory_bw' || effect === 'memory_sepia') {
    ctx.save();
    ctx.fillStyle =
      effect === 'memory_bw' ? 'rgba(30, 41, 59, 0.36)' : 'rgba(180, 120, 40, 0.28)';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 10;
    ctx.strokeRect(16, 16, width - 32, height - 32);
    ctx.restore();
  } else if (effect === 'time_freeze') {
    ctx.save();
    ctx.fillStyle = 'rgba(148, 163, 184, 0.26)';
    ctx.fillRect(0, 0, width, height);
    const spot = ctx.createRadialGradient(heroX, height * 0.56, 40, heroX, height * 0.56, 200);
    spot.addColorStop(0, 'rgba(255,255,255,0)');
    spot.addColorStop(1, 'rgba(15, 23, 42, 0.52)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effect === 'single_person_rain') {
    // Rain cloud and rainfall directly over ONE sad character only!
    ctx.save();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(heroX - 24, height * 0.26, 26, 0, Math.PI * 2);
    ctx.arc(heroX, height * 0.24, 34, 0, Math.PI * 2);
    ctx.arc(heroX + 26, height * 0.26, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.78)';
    ctx.lineWidth = 2.4;
    for (let r = 0; r < 14; r++) {
      const rx = heroX - 38 + ((r * 17) % 76);
      const ry = height * 0.29 + ((time * 360 + r * 31) % (groundY - height * 0.29));
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 18);
      ctx.stroke();
    }
    ctx.restore();
  } else if (effect === 'love_flowers' || effect === 'farewell_leaves') {
    const isFlowers = effect === 'love_flowers';
    ctx.save();
    for (let p = 0; p < 18; p++) {
      const px = ((p * 89 + Math.sin(time * 1.8 + p) * 35) % width + width) % width;
      const py = (time * (isFlowers ? 55 : 72) + p * 61) % (height * 0.85);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(time * 2 + p);
      ctx.fillStyle = isFlowers
        ? p % 2 === 0
          ? 'rgba(244, 63, 94, 0.82)'
          : 'rgba(251, 146, 60, 0.82)'
        : 'rgba(217, 119, 6, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if (effect === 'two_worlds') {
    ctx.save();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.14);
    ctx.lineTo(width * 0.5, height * 0.78);
    ctx.stroke();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    drawRoundedRect(ctx, width * 0.06, height * 0.15, 130, 32, 8);
    ctx.fill();
    drawRoundedRect(ctx, width * 0.94 - 130, height * 0.15, 130, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 15px "Hind Siliguri", sans-serif';
    ctx.fillText('সংগ্রাম ও অভাব', width * 0.06 + 14, height * 0.15 + 21);
    ctx.fillText('ধনী প্রাসাদ', width * 0.94 - 110, height * 0.15 + 21);
    ctx.restore();
  } else if (effect === 'photo_water') {
    const px = width * 0.5 + Math.sin(time * 1.4) * 38;
    const py = groundY + 34 + Math.cos(time * 2.1) * 6;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(Math.sin(time * 1.5) * 0.12);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -32, -22, 64, 46, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, -4, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (effect === 'light_stripe_face') {
    ctx.save();
    ctx.fillStyle = 'rgba(2, 6, 23, 0.62)';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.22)';
    ctx.beginPath();
    ctx.moveTo(heroX - 18, 0);
    ctx.lineTo(heroX + 34, 0);
    ctx.lineTo(heroX + 90, height);
    ctx.lineTo(heroX - 42, height);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (effect === 'mud_footprints') {
    ctx.save();
    const fade = Math.max(0.1, 1 - localProgress);
    ctx.fillStyle = `rgba(68, 44, 24, ${(0.55 * fade).toFixed(2)})`;
    for (let f = 0; f < 5; f++) {
      ctx.beginPath();
      ctx.ellipse(width * (0.24 + f * 0.08), groundY + 26 + (f % 2) * 14, 12, 6, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (effect === 'reverse_clock') {
    const cx = width * 0.84;
    const cy = height * 0.24;
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const revAngle = -time * 4.5;
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(revAngle) * 22, cy + Math.sin(revAngle) * 22);
    ctx.stroke();
    ctx.restore();
  } else if (effect === 'eye_zoom_scene') {
    ctx.save();
    const rad = Math.min(width, height) * (0.46 - localProgress * 0.08);
    const iris = ctx.createRadialGradient(width * 0.5, height * 0.45, rad * 0.65, width * 0.5, height * 0.45, Math.max(width, height) * 0.7);
    iris.addColorStop(0, 'rgba(0,0,0,0)');
    iris.addColorStop(1, 'rgba(2, 6, 23, 0.82)');
    ctx.fillStyle = iris;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

/**
 * Draws Expense/Profit Ledger Card OR Smartphone Screen ONLY when the story explicitly mentions them!
 * No hanging idle banners or fake mouse cursors on normal dialogue scenes.
 */
export function drawSceneInfoAndLedgerBox(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  infoBox?: SceneInfoBox;
  isVertical: boolean;
}): void {
  const { ctx, width, infoBox, isVertical } = params;
  if (!infoBox) return;

  const hasContent =
    (infoBox.badges && infoBox.badges.length > 0) ||
    Boolean(infoBox.ledger) ||
    Boolean(infoBox.mobileScreen);
  if (!hasContent) return;

  const padX = isVertical ? 28 : 48;
  let cursorY = isVertical ? 96 : 78;

  ctx.save();
  ctx.font = `700 ${isVertical ? 16 : 15}px "Hind Siliguri", sans-serif`;
  for (const badge of (infoBox.badges || []).slice(0, 2)) {
    const bw = Math.min(width - padX * 2, ctx.measureText(badge).width + 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 2;
    drawRoundedRect(ctx, padX, cursorY, bw, 30, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.fillText(badge, padX + 12, cursorY + 20);
    cursorY += 36;
  }

  if (infoBox.ledger) {
    const cardW = isVertical ? 275 : 310;
    const cardX = width - padX - cardW;
    const cardY = isVertical ? 96 : 78;
    const cardH = 124;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2.5;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = GOLD;
    ctx.font = '700 17px "Hind Siliguri", sans-serif';
    ctx.fillText(infoBox.ledger.title, cardX + 14, cardY + 26);

    ctx.font = '600 14px "Hind Siliguri", sans-serif';
    let rowY = cardY + 52;
    for (const item of infoBox.ledger.items.slice(0, 2)) {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillText(item.label, cardX + 14, rowY);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'right';
      ctx.fillText(item.value, cardX + cardW - 14, rowY);
      ctx.textAlign = 'left';
      rowY += 24;
    }

    if (infoBox.ledger.profitLabel) {
      ctx.fillStyle = '#34D399';
      ctx.font = '700 15px "Hind Siliguri", sans-serif';
      ctx.fillText(infoBox.ledger.profitLabel, cardX + 14, cardY + cardH - 14);
    }
  } else if (infoBox.mobileScreen) {
    // Clean Smartphone Mockup Screen ONLY during phone/order/message scenes (no cursor)
    const phoneW = isVertical ? 170 : 190;
    const phoneH = isVertical ? 210 : 220;
    const phoneX = width - padX - phoneW;
    const phoneY = isVertical ? 96 : 78;

    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4;
    drawRoundedRect(ctx, phoneX, phoneY, phoneW, phoneH, 22);
    ctx.fill();
    ctx.stroke();

    // Inner bright screen
    ctx.fillStyle = '#F8FAFC';
    drawRoundedRect(ctx, phoneX + 9, phoneY + 14, phoneW - 18, phoneH - 28, 14);
    ctx.fill();

    // Phone App Header
    ctx.fillStyle = TEAL;
    drawRoundedRect(ctx, phoneX + 9, phoneY + 14, phoneW - 18, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 13px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(infoBox.mobileScreen.appTitle, phoneX + phoneW / 2, phoneY + 37);

    // Highlight Screen Message / Order Card
    ctx.fillStyle = '#ECFDF5';
    ctx.strokeStyle = TEAL;
    ctx.lineWidth = 1.5;
    drawRoundedRect(ctx, phoneX + 18, phoneY + 64, phoneW - 36, 66, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '700 14px "Hind Siliguri", sans-serif';
    ctx.fillText(infoBox.mobileScreen.highlightLine.slice(0, 18), phoneX + phoneW / 2, phoneY + 95);

    if (infoBox.mobileScreen.actionTag) {
      ctx.fillStyle = TEAL;
      drawRoundedRect(ctx, phoneX + 24, phoneY + 146, phoneW - 48, 30, 8);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 12px "Hind Siliguri", sans-serif';
      ctx.fillText(infoBox.mobileScreen.actionTag, phoneX + phoneW / 2, phoneY + 166);
    }
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

/**
 * Draws the 2D Bangladeshi Explainer Top Border (Logo + Title) & Bottom Channel Border
 * OR clean Teal-Gold 3D Cinema Brand Strip.
 */
export function drawStyleBorders(params: {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  styleMode: VideoRenderStyle;
  title: string;
  channelName?: string;
}): void {
  const { ctx, width, height, styleMode, title, channelName = 'Entire Creator · Entirebazar' } = params;
  if (styleMode !== '2d_explainer') return;

  const topH = height > width ? 76 : 62;
  const botH = height > width ? 52 : 44;

  ctx.save();
  // Top Border: Teal #0FA47A + White Logo Badge + Big Title
  ctx.fillStyle = TEAL;
  ctx.fillRect(0, 0, width, topH);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, topH - 4, width, 4);

  // Logo Mark
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 18, 12, topH - 24, topH - 24, 10);
  ctx.fill();
  ctx.fillStyle = TEAL;
  ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('E', 27, topH / 2 + 7);

  const cleanTitle = title.replace(/[\u{1F300}-\u{1FAFF}]/gu, '').trim().slice(0, 42) || 'Bangla Explainer Story';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${height > width ? 23 : 22}px "Hind Siliguri", sans-serif`;
  ctx.fillText(cleanTitle, topH + 14, topH / 2 + 8);

  // Bottom Border: Channel Name
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, height - botH, width, botH);
  ctx.fillStyle = TEAL;
  ctx.fillRect(0, height - botH, width, 3);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 17px "Hind Siliguri", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`🎬 ${channelName}`, width / 2, height - botH / 2 + 6);
  ctx.textAlign = 'left';
  ctx.restore();
}
