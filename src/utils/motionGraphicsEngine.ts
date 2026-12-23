import type { EmotionId } from '../types/voice';
import { drawCartoonCharacter } from './cartoonRenderer';

export type ExplainerVisualConcept =
  | 'money'
  | 'shop'
  | 'phone'
  | 'warning'
  | 'love'
  | 'trophy'
  | 'work'
  | 'home';

export type ExplainerLayoutTemplate =
  | 'spotlight_hook'
  | 'rising_growth'
  | 'split_versus'
  | 'interactive_screen'
  | 'step_checklist'
  | 'memory_polaroid'
  | 'offer_flash'
  | 'lesson_victory';

export interface MotionGraphicsOverlayParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  elapsedSec: number;
  localProgress: number;
  activeIndex: number;
  totalItems: number;
  text: string;
  emotion: EmotionId;
  phase?: 'hook' | 'story' | 'twist' | 'lesson';
  isTalking: boolean;
  voiceLevel?: number; // Real-time 0..1 audio amplitude envelope!
  aspectRatio: '9:16' | '16:9' | '4:5';
  customPhoto?: HTMLImageElement | null;
  mode?:
    | 'story'
    | 'viral'
    | 'product_ad'
    | 'natok'
    | 'jhogra'
    | 'part2'
    | 'school'
    | 'complaint'
    | 'islamic'
    | 'baby_rhyme';
  skipPhotoCard?: boolean;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

const STOP_WORDS = new Set([
  'এবং',
  'আর',
  'কিন্তু',
  'তবে',
  'যেন',
  'থেকে',
  'জন্য',
  'দিয়ে',
  'করে',
  'হয়ে',
  'গিয়ে',
  'ছিল',
  'হলো',
  'নেই',
  'নয়',
  'তার',
  'তাঁর',
  'আমার',
  'তোমার',
  'আমাদের',
  'আপনার',
  'এই',
  'সেই',
  'একটি',
  'একটা',
  'কোনো',
  'কিছু',
  'সবাই',
  'সাথে',
  'কাছে',
  'নিয়ে',
  'ওপর',
  'দিকে',
  'বলে',
  'কথা',
  'মতো',
  'যখন',
  'তখন',
  'কেউ',
  'যদি',
  'নাকি',
  'আজ',
  'খুব',
  'সব',
  'মাত্র',
]);

interface ScriptVisualMetadata {
  concept: ExplainerVisualConcept;
  isWrong: boolean;
  keywords: string[];
  metricBadge: string | null;
  headlineSnippet: string;
}

function extractScriptMetadata(
  text: string,
  emotion: EmotionId,
  phase?: string,
  mode?: string
): ScriptVisualMetadata {
  const lower = text.toLowerCase();

  let concept: ExplainerVisualConcept = 'home';
  if (
    mode === 'product_ad' ||
    /অফার|দাম|শার্ট|পাঞ্জাবি|entirebazar|কিন|বিক্রি|দোকান|পণ্য|অর্ডার|ডেলিভারি|offer|price|shop/.test(
      lower
    )
  ) {
    concept = 'shop';
  } else if (/টাকা|কোটি|লাখ|লক্ষ|পয়সা|ব্যবসা|লাভ|আয়|উপার্জন|বাজেট|হিসাব|taka|money|business/.test(lower)) {
    concept = 'money';
  } else if (
    /ফোন|মোবাইল|কমেন্ট|ভিডিও|শেয়ার|অ্যাপ|স্ক্রিন|লিংক|ক্লিক|বাটন|লাইক|রিলস|নোটিফিকেশন|সিসিটিভি|phone|comment|click|button/.test(
      lower
    )
  ) {
    concept = 'phone';
  } else if (
    emotion === 'angry' ||
    phase === 'twist' ||
    /ভুল|ধোঁকা|বিপদ|অপমান|ঝগড়া|নষ্ট|মিথ্যা|রাগ|কষ্ট|হার|সমস্যা|ভয়|বকা|ষড়যন্ত্র|ক্ষতি|অভিযোগ/.test(
      lower
    )
  ) {
    concept = 'warning';
  } else if (emotion === 'romantic' || /মা|বাবা|বোন|ভাই|ভালোবাসা|দোয়া|পরিবার|হৃদয়|মন|স্বপ্ন|কান্না|চোখ|সংসার/.test(lower)) {
    concept = 'love';
  } else if (phase === 'lesson' || emotion === 'happy' || /শিক্ষা|জয়|সফল|সেরা|পুরস্কার|ভোর|নতুন|ব্র্যান্ড|স্বাবলম্বী/.test(lower)) {
    concept = 'trophy';
  } else if (/কাজ|রাত|পড়া|পরিশ্রম|চেষ্টা|রাস্তা|রিকশা|ডিজাইন|টিম/.test(lower)) {
    concept = 'work';
  }

  let isWrong = false;
  if (/সঠিক|শিক্ষা|সফল|অফার|জয়|ধন্যবাদ|ভালোবাসা|দোয়া|প্রস্তুত|উপায়|সমাধান|সততা|বিশ্বাস/.test(lower)) {
    if (emotion === 'angry' || /ভুল|ধোঁকা|অপমান|মিথ্যা|সাবধান|ষড়যন্ত্র|ক্ষতি/.test(lower)) {
      isWrong = true;
    }
  } else if (
    emotion === 'angry' ||
    emotion === 'sad' ||
    phase === 'twist' ||
    /ভুল|ধোঁকা|পালিয়ে|অপমান|নষ্ট|কষ্ট|কাঁদ|ঝগড়া|হেরে|বিপদ|মিথ্যা|ক্ষতি/.test(lower)
  ) {
    isWrong = true;
  }

  // Extract numeric/money callouts like "৫ লক্ষ টাকা", "৫০০ টাকা", "১০ টি", "১০০%"
  const metricMatch = text.match(
    /([০-৯0-9]+\s*(?:লক্ষ|লাখ|কোটি|হাজার|টাকা|বছর|মাস|দিন|সপ্তাহ|ঘণ্টা|মিনিট|সেকেন্ড|%|টি|জন)?)/
  );
  const metricBadge =
    metricMatch && metricMatch[1].trim().length >= 2 ? metricMatch[1].trim() : null;

  // Clean token extraction for kinetic Bangla words from script
  const cleanTokens = text
    .replace(/[।,!?;:'"()—–-]/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));

  const uniqueKeywords: string[] = [];
  for (const tok of cleanTokens) {
    if (!uniqueKeywords.includes(tok)) {
      uniqueKeywords.push(tok);
    }
    if (uniqueKeywords.length >= 3) break;
  }
  while (uniqueKeywords.length < 3) {
    const defaults = isWrong
      ? ['সাবধান', 'ভুল দিক', 'পরিণতি']
      : ['মূল পয়েন্ট', 'সঠিক পথ', 'ফলাফল'];
    uniqueKeywords.push(defaults[uniqueKeywords.length]);
  }

  const snippetWords = text
    .replace(/[।,!?;:'"()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  const headlineSnippet = snippetWords.join(' ').slice(0, 28) || 'মূল দৃশ্য';

  return {
    concept,
    isWrong,
    keywords: uniqueKeywords,
    metricBadge,
    headlineSnippet,
  };
}

/**
 * Selects a distinct Motion-Graphics Layout Template per scene, driven by
 * the script semantics AND rotating deterministically so consecutive scenes
 * never look identical!
 */
function selectDistinctTemplateForScene(
  meta: ScriptVisualMetadata,
  activeIndex: number,
  phase?: string,
  mode?: string
): ExplainerLayoutTemplate {
  const allTemplates: ExplainerLayoutTemplate[] = [
    'spotlight_hook',
    'rising_growth',
    'split_versus',
    'interactive_screen',
    'step_checklist',
    'memory_polaroid',
    'offer_flash',
    'lesson_victory',
  ];

  // Primary semantic preference from script & mode
  let preferred: ExplainerLayoutTemplate;
  if (mode === 'product_ad' || meta.concept === 'shop') {
    preferred = activeIndex % 2 === 0 ? 'offer_flash' : 'interactive_screen';
  } else if (mode === 'jhogra' || meta.concept === 'warning' || (meta.isWrong && phase === 'twist')) {
    preferred = activeIndex % 2 === 0 ? 'split_versus' : 'spotlight_hook';
  } else if (phase === 'hook' && activeIndex === 0) {
    preferred = 'spotlight_hook';
  } else if (meta.concept === 'money') {
    preferred = 'rising_growth';
  } else if (meta.concept === 'phone') {
    preferred = 'interactive_screen';
  } else if (meta.concept === 'love') {
    preferred = 'memory_polaroid';
  } else if (meta.concept === 'trophy' || phase === 'lesson') {
    preferred = activeIndex % 2 === 0 ? 'lesson_victory' : 'step_checklist';
  } else if (meta.concept === 'work') {
    preferred = 'step_checklist';
  } else {
    preferred = allTemplates[(activeIndex * 3 + 1) % allTemplates.length];
  }

  // Ensure scene-to-scene diversity even if two adjacent scenes hit same keyword concept
  if (activeIndex > 0) {
    const stepShift = (activeIndex % 3) + 1;
    // Alternate between semantic layout and complementary layout on every odd/3rd scene
    if (activeIndex % 2 === 1 && preferred === 'interactive_screen') {
      return 'step_checklist';
    }
    if (activeIndex % 3 === 2 && preferred === 'memory_polaroid') {
      return 'spotlight_hook';
    }
    if (activeIndex % 4 === 3 && (preferred === 'rising_growth' || preferred === 'offer_flash')) {
      return allTemplates[(allTemplates.indexOf(preferred) + stepShift) % allTemplates.length];
    }
  }

  return preferred;
}

function getButtonLabel(concept: ExplainerVisualConcept, isWrong: boolean, mode?: string): string {
  if (isWrong) return 'ভুল সিদ্ধান্ত ✕';
  if (mode === 'product_ad') return 'অর্ডার করুন ⚡';
  if (concept === 'money') return 'লাভ বাড়ান ↑';
  if (concept === 'phone') return 'ক্লিক করুন ▶';
  if (concept === 'love') return 'আবেগের ছোঁয়া ♥';
  if (concept === 'trophy') return 'সঠিক শিক্ষা ✓';
  return 'এগিয়ে চলুন ✓';
}

function drawPointerHandCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isClicking: boolean,
  scale = 1
): void {
  ctx.save();
  ctx.translate(x, y + (isClicking ? 4 : 0));
  ctx.rotate(isClicking ? -0.2 : -0.07);
  ctx.scale(scale * (isClicking ? 0.88 : 1), scale * (isClicking ? 0.88 : 1));

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 32);
  ctx.lineTo(8, 25);
  ctx.lineTo(15, 38);
  ctx.lineTo(21, 35);
  ctx.lineTo(14, 22);
  ctx.lineTo(25, 21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawAnimatedTickOrCross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  isWrong: boolean,
  revealProgress: number,
  time: number,
  voiceBoost = 0
): void {
  if (revealProgress <= 0.01) return;
  const pop = easeOutBack(clamp01(revealProgress * 1.45)) * (1 + voiceBoost * 0.08);
  const drawPct = clamp01((revealProgress - 0.1) / 0.55);

  ctx.save();
  ctx.translate(cx, cy);
  if (isWrong && revealProgress < 0.65) {
    ctx.translate(Math.sin(time * 42) * 4 * (1 - revealProgress), 0);
  }
  ctx.scale(pop, pop);

  ctx.fillStyle = isWrong ? 'rgba(239, 68, 68, 0.45)' : 'rgba(16, 185, 129, 0.45)';
  ctx.beginPath();
  ctx.arc(0, 0, radius + 7 + voiceBoost * 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isWrong ? '#EF4444' : '#10B981';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(3.5, radius * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (isWrong) {
    const leg1 = clamp01(drawPct * 2);
    const leg2 = clamp01((drawPct - 0.42) * 2);
    const d = radius * 0.42;
    if (leg1 > 0) {
      ctx.beginPath();
      ctx.moveTo(-d, -d);
      ctx.lineTo(-d + 2 * d * leg1, -d + 2 * d * leg1);
      ctx.stroke();
    }
    if (leg2 > 0) {
      ctx.beginPath();
      ctx.moveTo(d, -d);
      ctx.lineTo(d - 2 * d * leg2, -d + 2 * d * leg2);
      ctx.stroke();
    }
  } else {
    const seg1 = clamp01(drawPct * 2.2);
    const seg2 = clamp01((drawPct - 0.38) * 1.8);
    ctx.beginPath();
    ctx.moveTo(-radius * 0.42, 0);
    if (seg1 > 0) {
      ctx.lineTo(-radius * 0.42 + radius * 0.28 * seg1, radius * 0.34 * seg1);
    }
    if (seg2 > 0) {
      ctx.lineTo(-radius * 0.14 + radius * 0.62 * seg2, radius * 0.34 - radius * 0.72 * seg2);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawVoiceWaveformPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  voiceLevel: number,
  isTalking: boolean,
  isWrong: boolean,
  time: number
): void {
  ctx.save();
  ctx.fillStyle = 'rgba(7, 10, 18, 0.86)';
  ctx.strokeStyle = isWrong ? 'rgba(244, 63, 94, 0.55)' : 'rgba(16, 185, 129, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 999);
  ctx.fill();
  ctx.stroke();

  const barCount = 11;
  const gap = (w - 24) / barCount;
  for (let i = 0; i < barCount; i++) {
    const shapeFactor = 1 - Math.abs(i - (barCount - 1) / 2) / ((barCount + 1) / 2);
    const waveMod = Math.abs(Math.sin(time * 16 + i * 0.85));
    const amp = isTalking
      ? 4 + voiceLevel * (h - 10) * (0.45 + 0.55 * waveMod) * (0.55 + 0.45 * shapeFactor)
      : 4 + waveMod * 3;
    ctx.fillStyle = isTalking
      ? isWrong
        ? '#FB7185'
        : i % 2 === 0
          ? '#34D399'
          : '#38BDF8'
      : '#64748B';
    ctx.beginPath();
    ctx.roundRect(x + 12 + i * gap, y + h / 2 - amp / 2, Math.max(3, gap * 0.56), amp, 3);
    ctx.fill();
  }
  ctx.restore();
}

function drawConceptPhotoOrVector(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  concept: ExplainerVisualConcept,
  time: number,
  voiceLevel: number,
  isWrong: boolean,
  customPhoto?: HTMLImageElement | null
): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.clip();

  if (customPhoto && customPhoto.complete && customPhoto.naturalWidth > 0) {
    const imgRatio = customPhoto.naturalWidth / customPhoto.naturalHeight;
    const boxRatio = w / h;
    const zoom = 1.03 + voiceLevel * 0.06 + Math.sin(time * 1.4) * 0.03;
    let dW = w * zoom;
    let dH = h * zoom;
    if (imgRatio > boxRatio) {
      dH = h * zoom;
      dW = dH * imgRatio;
    } else {
      dW = w * zoom;
      dH = dW / imgRatio;
    }
    ctx.drawImage(customPhoto, x + (w - dW) / 2, y + (h - dH) / 2, dW, dH);
    ctx.restore();
    return;
  }

  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  if (isWrong) {
    bg.addColorStop(0, '#2B1118');
    bg.addColorStop(1, '#140910');
  } else if (concept === 'money' || concept === 'shop') {
    bg.addColorStop(0, '#0C2922');
    bg.addColorStop(1, '#081713');
  } else {
    bg.addColorStop(0, '#132136');
    bg.addColorStop(1, '#0A1220');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  const cx = x + w / 2;
  const cy = y + h / 2;
  const bounce = 1 + voiceLevel * 0.14;

  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 3.1) * 4);
  ctx.scale(bounce, bounce);

  if (concept === 'money') {
    const coinScaleX = Math.max(0.28, Math.abs(Math.cos(time * 3.2)));
    ctx.scale(coinScaleX, 1);
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#78350F';
    ctx.font = '800 26px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('৳', 0, 9);
  } else if (concept === 'shop') {
    ctx.fillStyle = '#10B981';
    ctx.strokeStyle = '#ECFDF5';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-26, -12, 52, 46, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -12, 14, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(24, -20, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090B0F';
    ctx.font = '800 11px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DEAL', 24, -16);
  } else if (concept === 'warning') {
    ctx.translate(Math.sin(time * 18) * (2 + voiceLevel * 3), 0);
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#FCA5A5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(34, 24);
    ctx.lineTo(-34, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, 17);
  } else if (concept === 'love') {
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(-13, -7, 15, 0, Math.PI * 2);
    ctx.arc(13, -7, 15, 0, Math.PI * 2);
    ctx.moveTo(-27, -1);
    ctx.lineTo(0, 30);
    ctx.lineTo(27, -1);
    ctx.fill();
  } else if (concept === 'trophy') {
    ctx.fillStyle = '#FBBF24';
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-22, -26, 44, 34, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-5, 8, 10, 16);
    ctx.beginPath();
    ctx.roundRect(-18, 22, 36, 9, 4);
    ctx.fill();
  } else {
    drawCartoonCharacter(ctx, {
      x: 0,
      y: 10,
      scale: 0.38,
      emotion: isWrong ? 'sad' : 'happy',
      time,
      isTalking: voiceLevel > 0.2,
      action: 'wave',
      shirtColor: '#3B82F6',
    });
  }

  ctx.restore();
  ctx.restore();
}

function drawPressableActionButton(
  ctx: CanvasRenderingContext2D,
  btnX: number,
  btnY: number,
  btnW: number,
  btnH: number,
  label: string,
  isWrong: boolean,
  clickWindow: boolean,
  glowIntensity: number,
  btnDepressY: number,
  showCursor = true,
  moveT = 1,
  isVertical = true
): void {
  if (glowIntensity > 0.02) {
    ctx.save();
    ctx.fillStyle = isWrong
      ? `rgba(248, 113, 113, ${0.44 * glowIntensity})`
      : `rgba(52, 211, 153, ${0.5 * glowIntensity})`;
    ctx.beginPath();
    ctx.roundRect(
      btnX - 9 * glowIntensity,
      btnY - 7 * glowIntensity + btnDepressY,
      btnW + 18 * glowIntensity,
      btnH + 14 * glowIntensity,
      14
    );
    ctx.fill();

    ctx.strokeStyle = `rgba(253, 224, 71, ${0.88 * glowIntensity})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(btnX + btnW * 0.68, btnY + btnH / 2 + btnDepressY, 12 + glowIntensity * 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = isWrong ? '#991B1B' : '#047857';
  ctx.beginPath();
  ctx.roundRect(btnX, btnY + 5, btnW, btnH, 12);
  ctx.fill();

  const btnGrad = ctx.createLinearGradient(btnX, btnY + btnDepressY, btnX, btnY + btnH + btnDepressY);
  if (isWrong) {
    btnGrad.addColorStop(0, glowIntensity > 0.1 ? '#FCA5A5' : '#F87171');
    btnGrad.addColorStop(1, '#EF4444');
  } else {
    btnGrad.addColorStop(0, glowIntensity > 0.1 ? '#6EE7B7' : '#34D399');
    btnGrad.addColorStop(1, '#10B981');
  }
  ctx.fillStyle = btnGrad;
  ctx.beginPath();
  ctx.roundRect(btnX, btnY + btnDepressY, btnW, btnH, 12);
  ctx.fill();

  if (glowIntensity > 0.05) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.42 * glowIntensity})`;
    ctx.beginPath();
    ctx.roundRect(btnX, btnY + btnDepressY, btnW, btnH, 12);
    ctx.fill();
  }

  ctx.fillStyle = isWrong ? '#FFFFFF' : '#03160E';
  ctx.font = '800 16px "Hind Siliguri", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, btnX + btnW / 2, btnY + btnH * 0.64 + btnDepressY);
  ctx.textAlign = 'left';

  if (showCursor) {
    const startX = btnX + btnW + 34;
    const startY = btnY + btnH + 26;
    const targetX = btnX + btnW * 0.72;
    const targetY = btnY + btnH * 0.55;
    const curX = startX + (targetX - startX) * moveT;
    const curY = startY + (targetY - startY) * moveT - Math.sin(moveT * Math.PI) * 24;
    drawPointerHandCursor(ctx, curX, curY, clickWindow, isVertical ? 0.88 : 0.96);
  }
}

/**
 * 6 Distinct Animated Scene-to-Scene Transitions alternating by activeIndex
 */
export function drawSceneTransitionRibbon(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  localProgress: number,
  activeIndex: number
): void {
  if (localProgress < 0 || localProgress > 0.2) return;
  const p = localProgress / 0.2;
  const variant = activeIndex % 6;
  const colors = ['#10B981', '#F59E0B', '#38BDF8', '#F43F5E', '#A855F7', '#FACC15'];
  const c1 = colors[activeIndex % colors.length];

  ctx.save();
  if (variant === 0) {
    // Diagonal Laser Ribbon Sweep
    const sweepX = easeInOutCubic(p) * (width * 1.65) - width * 0.32;
    ctx.globalAlpha = (1 - p) * 0.88;
    ctx.fillStyle = c1;
    ctx.beginPath();
    ctx.moveTo(sweepX - 130, 0);
    ctx.lineTo(sweepX + 45, 0);
    ctx.lineTo(sweepX - 65, height);
    ctx.lineTo(sweepX - 240, height);
    ctx.closePath();
    ctx.fill();
  } else if (variant === 1) {
    // Dual Split Curtain Open Reveal
    const openDist = easeInOutCubic(p) * (width * 0.56);
    ctx.globalAlpha = (1 - p) * 0.78;
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, Math.max(0, width * 0.5 - openDist), height);
    ctx.fillRect(width * 0.5 + openDist, 0, Math.max(0, width * 0.5 - openDist), height);
    ctx.fillStyle = c1;
    ctx.fillRect(Math.max(0, width * 0.5 - openDist - 8), 0, 8, height);
    ctx.fillRect(width * 0.5 + openDist, 0, 8, height);
  } else if (variant === 2) {
    // Expanding Iris Ring Pulse
    const r = easeOutBack(p) * Math.max(width, height) * 0.85;
    ctx.globalAlpha = (1 - p) * 0.88;
    ctx.strokeStyle = c1;
    ctx.lineWidth = 22 * (1 - p) + 3;
    ctx.beginPath();
    ctx.arc(width / 2, height * 0.44, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (variant === 3) {
    // Horizontal Venetian Blinds Wipe
    const slats = 6;
    const slatH = height / slats;
    const wipeW = (1 - easeInOutCubic(p)) * width;
    ctx.globalAlpha = (1 - p) * 0.72;
    ctx.fillStyle = '#090D16';
    for (let s = 0; s < slats; s++) {
      const fromLeft = s % 2 === 0;
      ctx.fillRect(fromLeft ? 0 : width - wipeW, s * slatH, wipeW, slatH - 2);
    }
    ctx.fillStyle = c1;
    for (let s = 0; s < slats; s++) {
      const edgeX = s % 2 === 0 ? wipeW : width - wipeW;
      ctx.fillRect(edgeX - 4, s * slatH, 6, slatH - 2);
    }
  } else if (variant === 4) {
    // Dynamic Flash Crossfade Pulse
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.42;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
  } else {
    // Vertical Cinema Shutter Bars
    const barH = (1 - easeInOutCubic(p)) * (height * 0.22);
    ctx.globalAlpha = (1 - p) * 0.88;
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }
  ctx.restore();
}

/**
 * Helper to draw animated dashed glowing connector path + traveling energy pulse
 */
function drawAnimatedConnectorPath(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  cx: number,
  cy: number,
  x2: number,
  y2: number,
  progress: number,
  color: string,
  elapsedSec: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3.5;
  ctx.setLineDash([10, 8]);
  ctx.lineDashOffset = -elapsedSec * 45;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(cx, cy, x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Traveling spark dot along quadratic curve
  const t = (elapsedSec * 0.75 + progress) % 1;
  const inv = 1 - t;
  const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
  const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
  ctx.fillStyle = '#FDE047';
  ctx.beginPath();
  ctx.arc(px, py, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Universal Script-Driven & Voice-Synced Motion Graphics Explainer Engine:
 * Every template dynamically animates across ALL quadrants of the canvas stage
 * (top-left hook, center hero UI, diagonal upward charts, zig-zag steps, full split duel)
 * rather than staying trapped inside one fixed top band.
 */
export function drawUniversalMotionGraphicsLayer({
  ctx,
  width,
  height,
  elapsedSec,
  localProgress,
  activeIndex,
  text,
  emotion,
  phase,
  isTalking,
  voiceLevel: inputVoiceLevel,
  aspectRatio,
  customPhoto,
  mode = 'story',
  skipPhotoCard = false,
}: MotionGraphicsOverlayParams): void {
  const isVertical = aspectRatio === '9:16';
  const meta = extractScriptMetadata(text, emotion, phase, mode);
  const template = selectDistinctTemplateForScene(meta, activeIndex, phase, mode);

  const voiceLevel =
    typeof inputVoiceLevel === 'number'
      ? clamp01(inputVoiceLevel)
      : isTalking
        ? 0.25 + Math.abs(Math.sin(elapsedSec * 12)) * 0.65
        : 0.05;

  const isIdleAtZero = !isTalking && localProgress <= 0.005 && elapsedSec <= 0.05;
  const enterT = isIdleAtZero ? 1 : clamp01(localProgress / 0.18);
  const enterEase = easeOutBack(enterT);
  const slideOffset = (1 - enterEase) * 58;

  const cycle = isIdleAtZero ? 0.48 : localProgress > 0.01 ? localProgress : (elapsedSec % 4.5) / 4.5;
  const moveT = easeInOutCubic(clamp01((cycle - 0.06) / 0.34));
  const clickWindow = cycle >= 0.38 && cycle <= 0.58;
  const glowIntensity = clickWindow
    ? Math.sin(((cycle - 0.38) / 0.2) * Math.PI)
    : cycle > 0.58
      ? Math.max(0, 1 - (cycle - 0.58) * 3.2) * 0.45
      : 0;
  const btnDepressY = clickWindow ? Math.sin(((cycle - 0.38) / 0.2) * Math.PI) * 5 : 0;
  const feedbackReveal = clamp01((cycle - 0.42) / 0.36);
  const activeKwIdx = Math.min(2, Math.floor(cycle * 3));

  // Full middle stage bounds (clear of top HUD header & bottom subtitle bar)
  const safeTop = isVertical ? 118 : 88;
  const safeMidBottom = height - (isVertical ? 236 : 184);
  const midH = Math.max(240, safeMidBottom - safeTop);
  const centerStageX = width * 0.5;
  const centerStageY = safeTop + midH * 0.46;
  const marginX = isVertical ? 28 : 54;

  // --- 1. FULL-STAGE VOICE-REACTIVE FLOATING SYMBOLS ---
  ctx.save();
  const floatingSymbols = meta.isWrong
    ? ['✕', '!', '⚡']
    : meta.concept === 'money'
      ? ['৳', '↑', '★']
      : meta.concept === 'shop'
        ? ['🛍️', '★', '⚡']
        : meta.concept === 'love'
          ? ['♥', '✦', '☀']
          : ['✓', '★', '▶'];

  for (let i = 0; i < 8; i++) {
    const fx = ((width * (0.07 + i * 0.13) + Math.sin(elapsedSec * 1.2 + i) * 26) % (width - 44)) + 22;
    const fy = safeTop + ((i * midH * 0.23 + Math.cos(elapsedSec * 1.6 + i) * 24) % Math.max(120, midH - 20));
    ctx.globalAlpha = 0.2 + voiceLevel * 0.32;
    ctx.fillStyle = meta.isWrong ? '#FCA5A5' : '#A7F3D0';
    ctx.font = `700 ${17 + Math.round(voiceLevel * 5)}px "Hind Siliguri", sans-serif`;
    ctx.fillText(floatingSymbols[i % floatingSymbols.length], fx, fy);
  }
  ctx.restore();

  // --- 2. FULL-STAGE MULTI-ZONE TEMPLATES ---
  if (template === 'split_versus') {
    // TEMPLATE A: Full-Width Center-Stage Split Duel (Left Wing vs Right Wing + Spinning VS Hub)
    const panelW = isVertical ? width * 0.42 : Math.min(340, width * 0.36);
    const panelH = isVertical ? 205 : 210;
    const duelY = safeTop + midH * 0.18;
    const leftPanelX = marginX - slideOffset * 1.3;
    const rightPanelX = width - marginX - panelW + slideOffset * 1.3;
    const yWave = Math.sin(elapsedSec * 2.2) * (4 + voiceLevel * 4);

    // Connecting duel arc behind center
    drawAnimatedConnectorPath(
      ctx,
      leftPanelX + panelW,
      duelY + panelH * 0.45,
      centerStageX,
      duelY - 24,
      rightPanelX,
      duelY + panelH * 0.45,
      cycle,
      '#FACC15',
      elapsedSec
    );

    // Left Panel: Wrong / Trap
    ctx.save();
    ctx.translate(leftPanelX, duelY + yWave);
    ctx.fillStyle = 'rgba(35, 13, 21, 0.92)';
    ctx.strokeStyle = meta.isWrong ? '#EF4444' : 'rgba(244, 63, 94, 0.55)';
    ctx.lineWidth = meta.isWrong ? 3.2 : 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, panelW, panelH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FB7185';
    ctx.font = '800 15px "Hind Siliguri", sans-serif';
    ctx.fillText('✕ ভুল দিক / ফাঁদ', 14, 28);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 18px "Hind Siliguri", sans-serif';
    ctx.fillText(meta.keywords[0].slice(0, 14), 14, 64);

    if (meta.isWrong) {
      drawAnimatedTickOrCross(ctx, panelW - 26, 26, 18, true, feedbackReveal, elapsedSec, voiceLevel);
      drawVoiceWaveformPill(ctx, 14, panelH - 52, panelW - 28, 34, voiceLevel, isTalking, true, elapsedSec);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '600 14px "Hind Siliguri", sans-serif';
      ctx.fillText('এই ভুল এড়িয়ে চলুন', 14, panelH - 28);
    }
    ctx.restore();

    // Right Panel: Right / Solution
    ctx.save();
    ctx.translate(rightPanelX, duelY - yWave);
    ctx.fillStyle = 'rgba(10, 27, 23, 0.93)';
    ctx.strokeStyle = !meta.isWrong ? '#10B981' : 'rgba(52, 211, 153, 0.55)';
    ctx.lineWidth = !meta.isWrong ? 3.2 : 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, panelW, panelH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#34D399';
    ctx.font = '800 15px "Hind Siliguri", sans-serif';
    ctx.fillText('✓ সঠিক পথ / জয়', 14, 28);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '800 18px "Hind Siliguri", sans-serif';
    ctx.fillText(meta.keywords[1].slice(0, 14), 14, 64);

    drawPressableActionButton(
      ctx,
      14,
      panelH - 56,
      panelW - 28,
      40,
      getButtonLabel(meta.concept, meta.isWrong, mode),
      meta.isWrong,
      clickWindow,
      glowIntensity,
      btnDepressY,
      !meta.isWrong,
      moveT,
      isVertical
    );
    if (!meta.isWrong) {
      drawAnimatedTickOrCross(ctx, panelW - 26, 26, 18, false, feedbackReveal, elapsedSec, voiceLevel);
    }
    ctx.restore();

    // Center-Stage Spinning VS Emblem
    ctx.save();
    ctx.translate(centerStageX, duelY + panelH * 0.5);
    ctx.scale(enterEase * (1 + voiceLevel * 0.14), enterEase * (1 + voiceLevel * 0.14));
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('VS', 0, 6);
    ctx.restore();
  } else if (template === 'rising_growth') {
    // TEMPLATE B: Diagonal Bottom-Left -> Top-Right Ascent + Spinning Taka Coins Across Whole Stage
    const heroX = marginX - slideOffset;
    const heroY = safeTop + midH * 0.44;
    const heroW = isVertical ? 200 : 240;
    const heroH = 166;

    const chartW = isVertical ? width * 0.52 : 340;
    const chartH = 210;
    const chartX = width - marginX - chartW + slideOffset;
    const chartY = safeTop + 12;

    // Animated Ascending Diagonal Path from Hero to Chart Top-Right
    drawAnimatedConnectorPath(
      ctx,
      heroX + heroW * 0.8,
      heroY + 20,
      centerStageX,
      heroY - 40,
      chartX + 24,
      chartY + chartH * 0.72,
      cycle,
      '#10B981',
      elapsedSec
    );

    if (!skipPhotoCard) {
      ctx.save();
      ctx.translate(heroX, heroY + Math.sin(elapsedSec * 2.2) * 5);
      ctx.fillStyle = 'rgba(11, 20, 28, 0.92)';
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(0, 0, heroW, heroH, 16);
      ctx.fill();
      ctx.stroke();
      drawConceptPhotoOrVector(ctx, 10, 10, heroW - 20, 114, meta.concept, elapsedSec, voiceLevel, meta.isWrong, customPhoto);
      ctx.fillStyle = '#FDE047';
      ctx.font = '800 15px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(meta.metricBadge || meta.keywords[0], heroW / 2, 150);
      ctx.textAlign = 'left';
      ctx.restore();
    }

    // Upper-Right Ascending Chart Showcase
    ctx.save();
    ctx.translate(chartX, chartY + Math.cos(elapsedSec * 2.1) * 5);
    ctx.fillStyle = 'rgba(9, 17, 26, 0.94)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(0, 0, chartW, chartH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FACC15';
    ctx.font = '800 15px "Hind Siliguri", sans-serif';
    ctx.fillText(`📈 ${meta.keywords[1]} · রকেট গ্রোথ`, 16, 28);

    const bars = [0.24, 0.42, 0.58, 0.78, 0.96];
    const barGap = (chartW - 44) / 5;
    bars.forEach((b, i) => {
      const grow = clamp01(cycle * 1.45 - i * 0.1);
      const bh = 96 * b * grow * (0.85 + voiceLevel * 0.25);
      const bx = 22 + i * barGap;
      const by = 142 - bh;
      ctx.fillStyle = i === 4 ? '#FACC15' : i >= 2 ? '#10B981' : '#38BDF8';
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.min(28, barGap * 0.65), Math.max(6, bh), 5);
      ctx.fill();
    });

    drawPressableActionButton(
      ctx,
      16,
      chartH - 54,
      chartW - 32,
      40,
      getButtonLabel(meta.concept, meta.isWrong, mode),
      meta.isWrong,
      clickWindow,
      glowIntensity,
      btnDepressY,
      true,
      moveT,
      isVertical
    );
    drawAnimatedTickOrCross(ctx, chartW - 14, 14, 21, meta.isWrong, feedbackReveal, elapsedSec, voiceLevel);
    ctx.restore();
  } else if (template === 'step_checklist') {
    // TEMPLATE C: Full-Canvas Staggered Zig-Zag Connected Step Path (Top-Left -> Mid-Right -> Lower-Left)
    const boxW = isVertical ? width * 0.46 : 290;
    const boxH = 74;
    const positions = [
      { x: marginX - slideOffset, y: safeTop + 14 },
      { x: width - marginX - boxW + slideOffset, y: safeTop + midH * 0.34 },
      { x: marginX + (isVertical ? 14 : 36) - slideOffset, y: safeTop + midH * 0.64 },
    ];

    // Connect 1 -> 2 and 2 -> 3 diagonally across the canvas
    drawAnimatedConnectorPath(
      ctx,
      positions[0].x + boxW * 0.78,
      positions[0].y + boxH,
      centerStageX,
      positions[1].y - 10,
      positions[1].x + boxW * 0.25,
      positions[1].y,
      cycle,
      '#38BDF8',
      elapsedSec
    );
    drawAnimatedConnectorPath(
      ctx,
      positions[1].x + boxW * 0.3,
      positions[1].y + boxH,
      centerStageX,
      positions[2].y - 12,
      positions[2].x + boxW * 0.75,
      positions[2].y,
      cycle + 0.3,
      '#10B981',
      elapsedSec
    );

    meta.keywords.forEach((kw, idx) => {
      const pos = positions[idx];
      const reached = cycle >= idx * 0.28;
      const activeNow = activeKwIdx === idx && isTalking;

      ctx.save();
      ctx.translate(pos.x, pos.y + Math.sin(elapsedSec * 2 + idx) * 4);
      ctx.fillStyle = activeNow ? 'rgba(13, 35, 32, 0.95)' : 'rgba(11, 15, 25, 0.92)';
      ctx.strokeStyle = activeNow
        ? '#FACC15'
        : reached
          ? meta.isWrong
            ? '#FB7185'
            : '#10B981'
          : 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = activeNow ? 3 : 2;
      ctx.beginPath();
      ctx.roundRect(0, 0, boxW, boxH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = reached ? (meta.isWrong ? '#EF4444' : '#10B981') : '#334155';
      ctx.beginPath();
      ctx.arc(28, boxH / 2, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 15px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(reached ? (meta.isWrong ? '✕' : '✓') : `${idx + 1}`, 28, boxH / 2 + 5);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#94A3B8';
      ctx.font = '700 12px "Hind Siliguri", sans-serif';
      ctx.fillText(`ধাপ ০${idx + 1}`, 54, 24);
      ctx.fillStyle = activeNow ? '#FDE047' : '#F8FAFC';
      ctx.font = '800 17px "Hind Siliguri", sans-serif';
      ctx.fillText(kw.slice(0, 16), 54, 52);
      ctx.restore();
    });

    // Floating Subject Badge on Lower-Right Wing
    if (!skipPhotoCard) {
      const pSize = isVertical ? 148 : 172;
      const px = width - marginX - pSize + slideOffset;
      const py = safeTop + midH * 0.6;
      ctx.save();
      ctx.translate(px, py + Math.cos(elapsedSec * 2) * 5);
      ctx.fillStyle = 'rgba(13, 18, 28, 0.92)';
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(0, 0, pSize, pSize - 24, 16);
      ctx.fill();
      ctx.stroke();
      drawConceptPhotoOrVector(ctx, 8, 8, pSize - 16, pSize - 40, meta.concept, elapsedSec, voiceLevel, meta.isWrong, customPhoto);
      ctx.restore();
    }
  } else if (template === 'spotlight_hook') {
    // TEMPLATE D: Diagonal Sweeping Hook Banner (Top-Left) -> Vector Pointer -> Circular Spotlight (Mid-Right)
    const hookW = isVertical ? width * 0.62 : 380;
    const hookH = 122;
    const hookX = marginX - slideOffset;
    const hookY = safeTop + 10;

    const spotW = isVertical ? width * 0.44 : 260;
    const spotH = 186;
    const spotX = width - marginX - spotW + slideOffset;
    const spotY = safeTop + midH * 0.42;

    drawAnimatedConnectorPath(
      ctx,
      hookX + hookW * 0.55,
      hookY + hookH,
      centerStageX,
      spotY - 20,
      spotX + 20,
      spotY + 40,
      cycle,
      '#F59E0B',
      elapsedSec
    );

    // Top-Left Hook Banner
    ctx.save();
    ctx.translate(hookX, hookY + Math.sin(elapsedSec * 2.4) * 4);
    ctx.fillStyle = 'rgba(20, 14, 28, 0.94)';
    ctx.strokeStyle = meta.isWrong ? '#F43F5E' : '#F59E0B';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(0, 0, hookW, hookH, 18);
    ctx.fill();
    ctx.stroke();

    const radarR = 14 + voiceLevel * 12;
    ctx.strokeStyle = `rgba(245, 158, 11, ${0.4 + voiceLevel * 0.5})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(32, 34, radarR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(32, 34, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FDE047';
    ctx.font = '800 15px "Hind Siliguri", sans-serif';
    ctx.fillText(`⚡ ${meta.headlineSnippet.slice(0, 22)}`, 56, 39);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 18px "Hind Siliguri", sans-serif';
    ctx.fillText(`“${meta.keywords[activeKwIdx]}”`, 20, 78);
    drawVoiceWaveformPill(ctx, 18, 88, hookW - 36, 22, voiceLevel, isTalking, meta.isWrong, elapsedSec);
    ctx.restore();

    // Lower-Right Subject Spotlight + Interactive Button
    ctx.save();
    ctx.translate(spotX, spotY + Math.cos(elapsedSec * 2.2) * 5);
    ctx.fillStyle = 'rgba(13, 16, 26, 0.94)';
    ctx.strokeStyle = meta.isWrong ? '#EF4444' : '#10B981';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(0, 0, spotW, spotH, 18);
    ctx.fill();
    ctx.stroke();

    if (!skipPhotoCard) {
      drawConceptPhotoOrVector(ctx, 10, 10, spotW - 20, 116, meta.concept, elapsedSec, voiceLevel, meta.isWrong, customPhoto);
    }

    drawPressableActionButton(
      ctx,
      14,
      spotH - 50,
      spotW - 28,
      38,
      getButtonLabel(meta.concept, meta.isWrong, mode),
      meta.isWrong,
      clickWindow,
      glowIntensity,
      btnDepressY,
      true,
      moveT,
      isVertical
    );
    drawAnimatedTickOrCross(ctx, spotW - 14, 14, 20, meta.isWrong, feedbackReveal, elapsedSec, voiceLevel);
    ctx.restore();
  } else if (template === 'memory_polaroid') {
    // TEMPLATE E: Full-Height Floating Polaroid (Mid-Left) + Emotional Glass Quote (Upper-Right) + Rising Hearts
    for (let h = 0; h < 7; h++) {
      const hx = width * 0.12 + ((h * width * 0.13 + Math.sin(elapsedSec * 1.9 + h) * 32) % (width * 0.78));
      const hy = safeMidBottom - ((elapsedSec * 62 + h * 74) % Math.max(160, midH));
      ctx.save();
      ctx.globalAlpha = 0.35 + voiceLevel * 0.4;
      ctx.fillStyle = h % 2 === 0 ? '#F43F5E' : '#FBBF24';
      ctx.beginPath();
      ctx.arc(hx - 6, hy, 7, 0, Math.PI * 2);
      ctx.arc(hx + 6, hy, 7, 0, Math.PI * 2);
      ctx.moveTo(hx - 13, hy + 2);
      ctx.lineTo(hx, hy + 16);
      ctx.lineTo(hx + 13, hy + 2);
      ctx.fill();
      ctx.restore();
    }

    if (!skipPhotoCard) {
      const polW = isVertical ? width * 0.42 : 250;
      const polH = 192;
      ctx.save();
      ctx.translate(marginX + polW / 2 - slideOffset, safeTop + midH * 0.34 + Math.sin(elapsedSec * 1.8) * 6);
      ctx.rotate(Math.sin(elapsedSec * 1.2) * 0.05);
      ctx.fillStyle = '#F8FAFC';
      ctx.shadowColor = 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.roundRect(-polW / 2, -polH / 2, polW, polH, 12);
      ctx.fill();
      ctx.shadowBlur = 0;
      drawConceptPhotoOrVector(ctx, -polW / 2 + 10, -polH / 2 + 10, polW - 20, 136, meta.concept, elapsedSec, voiceLevel, meta.isWrong, customPhoto);
      ctx.fillStyle = '#0F172A';
      ctx.font = '800 15px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(meta.keywords[0], 0, polH / 2 - 14);
      ctx.restore();
    }

    const qW = isVertical ? width * 0.46 : 320;
    const qH = 176;
    ctx.save();
    ctx.translate(width - marginX - qW + slideOffset, safeTop + 18 + Math.cos(elapsedSec * 1.7) * 5);
    ctx.fillStyle = 'rgba(24, 12, 24, 0.92)';
    ctx.strokeStyle = 'rgba(236, 72, 153, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(0, 0, qW, qH, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F472B6';
    ctx.font = '800 15px "Hind Siliguri", sans-serif';
    ctx.fillText('♥ অনুভূতির মুহূর্ত', 16, 28);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 16px "Hind Siliguri", sans-serif';
    ctx.fillText(`“${meta.keywords[activeKwIdx]}”`, 16, 62);
    drawVoiceWaveformPill(ctx, 16, 80, qW - 32, 30, voiceLevel, isTalking, meta.isWrong, elapsedSec);
    drawPressableActionButton(
      ctx,
      16,
      qH - 52,
      qW - 32,
      38,
      getButtonLabel(meta.concept, meta.isWrong, mode),
      meta.isWrong,
      clickWindow,
      glowIntensity,
      btnDepressY,
      true,
      moveT,
      isVertical
    );
    drawAnimatedTickOrCross(ctx, qW - 14, 14, 20, meta.isWrong, feedbackReveal, elapsedSec, voiceLevel);
    ctx.restore();
  } else if (template === 'offer_flash' || template === 'lesson_victory') {
    // TEMPLATE F & G: Center-Hero Showcase + Gliding Deal/Victory Wings Across Full Stage
    const isOffer = template === 'offer_flash';
    const heroW = isVertical ? width * 0.78 : Math.min(540, width * 0.56);
    const heroH = 198;
    const heroX = centerStageX - heroW / 2;
    const heroY = safeTop + (isOffer ? midH * 0.14 : midH * 0.18) + Math.sin(elapsedSec * 2) * 5;

    if (!isOffer) {
      // Expanding golden victory burst behind card
      ctx.save();
      ctx.translate(centerStageX, heroY + heroH / 2);
      ctx.rotate(elapsedSec * 0.35);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.12)';
      for (let r = 0; r < 8; r++) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-22, -heroW * 0.65);
        ctx.lineTo(22, -heroW * 0.65);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(heroX, heroY);
    ctx.fillStyle = isOffer ? 'rgba(9, 25, 20, 0.94)' : 'rgba(15, 20, 26, 0.94)';
    ctx.strokeStyle = isOffer ? '#F59E0B' : '#10B981';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(0, 0, heroW, heroH, 20);
    ctx.fill();
    ctx.stroke();

    const thumbW = skipPhotoCard ? 0 : Math.min(168, heroW * 0.36);
    if (!skipPhotoCard) {
      drawConceptPhotoOrVector(ctx, 14, 14, thumbW, heroH - 28, meta.concept, elapsedSec, voiceLevel, meta.isWrong, customPhoto);
    }

    const bodyX = skipPhotoCard ? 18 : thumbW + 28;
    const bodyW = heroW - bodyX - 18;
    ctx.fillStyle = isOffer ? '#FBBF24' : '#34D399';
    ctx.font = '800 16px "Hind Siliguri", sans-serif';
    ctx.fillText(isOffer ? '🛍️ স্পেশাল ডিল & অফার!' : '🏆 আজকের আসল শিক্ষা', bodyX, 34);

    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(bodyX, 46, bodyW, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 17px "Hind Siliguri", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(meta.metricBadge || meta.keywords[activeKwIdx], bodyX + bodyW / 2, 72);
    ctx.textAlign = 'left';

    drawVoiceWaveformPill(ctx, bodyX, 96, bodyW, 28, voiceLevel, isTalking, meta.isWrong, elapsedSec);

    drawPressableActionButton(
      ctx,
      bodyX,
      138,
      bodyW,
      44,
      getButtonLabel(meta.concept, meta.isWrong, mode),
      meta.isWrong,
      clickWindow,
      glowIntensity,
      btnDepressY,
      true,
      moveT,
      isVertical
    );
    drawAnimatedTickOrCross(ctx, heroW - 14, 14, 22, meta.isWrong, feedbackReveal, elapsedSec, voiceLevel);
    ctx.restore();

    // Animated Gliding Offer Parcel / Victory Comet along lower stage width
    if (isOffer) {
      const glideX = ((elapsedSec * 140) % (width + 140)) - 70;
      const glideY = heroY + heroH + 34;
      ctx.save();
      ctx.translate(glideX, glideY);
      ctx.fillStyle = '#10B981';
      ctx.strokeStyle = '#ECFDF5';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -14, 48, 28, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#03160E';
      ctx.font = '800 12px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ডেলিভারি ⚡', 0, 5);
      ctx.restore();
    }
  } else {
    // TEMPLATE H: Large Centered Interactive App/Browser Frame Across Center Stage
    const frameW = isVertical ? width * 0.82 : Math.min(580, width * 0.6);
    const frameH = 212;
    const frameX = centerStageX - frameW / 2;
    const frameY = safeTop + midH * 0.14 + Math.cos(elapsedSec * 1.9) * 5;

    ctx.save();
    ctx.translate(frameX, frameY);
    ctx.fillStyle = 'rgba(11, 15, 24, 0.94)';
    ctx.strokeStyle = meta.isWrong ? 'rgba(244, 63, 94, 0.75)' : 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(0, 0, frameW, frameH, 20);
    ctx.fill();
    ctx.stroke();

    // Top Chrome Bar
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(2, 2, frameW - 4, 28);
    ['#EF4444', '#F59E0B', '#10B981'].forEach((dotCol, dIdx) => {
      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(18 + dIdx * 14, 16, 4.5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 13px "Hind Siliguri", sans-serif';
    ctx.fillText(meta.headlineSnippet.slice(0, 26), 68, 21);

    const previewW = skipPhotoCard ? 0 : Math.min(176, frameW * 0.35);
    if (!skipPhotoCard) {
      drawConceptPhotoOrVector(ctx, 14, 42, previewW, frameH - 56, meta.concept, elapsedSec, voiceLevel, meta.isWrong, customPhoto);
    }

    const colX = skipPhotoCard ? 18 : previewW + 28;
    const colW = frameW - colX - 18;
    const chipW = (colW - 14) / 3;
    meta.keywords.forEach((kw, kIdx) => {
      const lit = kIdx === activeKwIdx;
      const cxPos = colX + kIdx * (chipW + 7);
      ctx.fillStyle = lit
        ? meta.isWrong
          ? 'rgba(239, 68, 68, 0.38)'
          : 'rgba(16, 185, 129, 0.38)'
        : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.roundRect(cxPos, 46, chipW, 34, 9);
      ctx.fill();
      ctx.fillStyle = lit ? '#FDE047' : '#CBD5E1';
      ctx.font = '700 13px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(kw.slice(0, 9), cxPos + chipW / 2, 68);
    });
    ctx.textAlign = 'left';

    drawVoiceWaveformPill(ctx, colX, 92, colW, 32, voiceLevel, isTalking, meta.isWrong, elapsedSec);

    drawPressableActionButton(
      ctx,
      colX,
      142,
      colW,
      46,
      getButtonLabel(meta.concept, meta.isWrong, mode),
      meta.isWrong,
      clickWindow,
      glowIntensity,
      btnDepressY,
      true,
      moveT,
      isVertical
    );
    drawAnimatedTickOrCross(ctx, frameW - 14, 14, 22, meta.isWrong, feedbackReveal, elapsedSec, voiceLevel);
    ctx.restore();
  }

  // --- SCENE-TO-SCENE DIVERSE FULL-STAGE TRANSITION ---
  drawSceneTransitionRibbon(ctx, width, height, localProgress, activeIndex);
}

const PLACE_DISPLAY_BN: Record<string, string> = {
  bari: 'গ্রামের বাড়ি',
  dokan: 'দোকান ও বাজার',
  rasta: 'রাস্তা ও রিকশা',
  jongol: 'গভীর জঙ্গল',
  office: 'অফিস',
  bazar: 'বাজার এলাকা',
  school: 'স্কুল প্রাঙ্গণ',
  pond_ghat: 'নদী ও পুকুর ঘাট',
  hospital: 'হাসপাতাল',
  stage: 'রঙিন মঞ্চ',
};

const PHASE_DISPLAY_BN: Record<string, string> = {
  hook: 'শুরু · মূল আকর্ষণ',
  story: 'গল্পের বিস্তার',
  twist: 'নাটকীয় মোড়',
  lesson: 'শেষের শিক্ষা',
};

/**
 * Composites outgoing scene buffer over incoming scene using 5 alternating broadcast
 * optical transitions (cross-dissolve, whip-pan push, iris aperture, shutter split, luma glide).
 */
export function compositeCrossSceneTransition(
  ctx: CanvasRenderingContext2D,
  prevSource: CanvasImageSource,
  width: number,
  height: number,
  localProgress: number,
  activeIndex: number
): void {
  if (activeIndex <= 0 || localProgress <= 0 || localProgress >= 0.16) return;
  const p = clamp01(localProgress / 0.16);
  const ease = easeInOutCubic(p);
  const variant = activeIndex % 5;

  ctx.save();
  if (variant === 0) {
    // 1. Optical Cross-Dissolve
    ctx.globalAlpha = 1 - ease;
    ctx.drawImage(prevSource, 0, 0, width, height);
  } else if (variant === 1) {
    // 2. Smooth Directional Whip-Pan Push
    const offsetX = -ease * width;
    ctx.drawImage(prevSource, offsetX, 0, width, height);
    const seamX = width + offsetX;
    if (seamX > 0 && seamX < width) {
      const glow = ctx.createLinearGradient(seamX - 24, 0, seamX + 24, 0);
      glow.addColorStop(0, 'rgba(16, 185, 129, 0)');
      glow.addColorStop(0.5, `rgba(255, 255, 255, ${(1 - p) * 0.45})`);
      glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(seamX - 24, 0, 48, height);
    }
  } else if (variant === 2) {
    // 3. Soft Center Iris Wipe Reveal (outgoing fades softly outside expanding ring)
    const maxR = Math.hypot(width, height) * 0.65;
    const r = ease * maxR;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.arc(width * 0.5, height * 0.46, r, 0, Math.PI * 2, true);
    ctx.clip();
    ctx.globalAlpha = 1 - ease * 0.35;
    ctx.drawImage(prevSource, 0, 0, width, height);
    ctx.restore();

    ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - p) * 0.35})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(width * 0.5, height * 0.46, r, 0, Math.PI * 2);
    ctx.stroke();
  } else if (variant === 3) {
    // 4. Dual Cinema Curtain Slide
    const openHalf = ease * (width * 0.5);
    const leftW = Math.max(0, width * 0.5 - openHalf);
    if (leftW > 1) {
      ctx.drawImage(prevSource, 0, 0, leftW, height, 0, 0, leftW, height);
      ctx.drawImage(
        prevSource,
        width - leftW,
        0,
        leftW,
        height,
        width - leftW,
        0,
        leftW,
        height
      );
    }
  } else {
    // 5. Warm Cinema Luma Cross-Fade
    ctx.globalAlpha = 1 - ease;
    ctx.drawImage(prevSource, 0, 0, width, height);
    ctx.globalAlpha = Math.sin(p * Math.PI) * 0.2;
    ctx.fillStyle = '#FEF3C7';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}

/**
 * Draws a sleek, non-intrusive broadcast scene/chapter slate briefly when the script
 * transitions to a new location or story phase, then fades cleanly away.
 */
export function drawScriptBeatTransitionCue(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  localProgress: number,
  activeIndex: number,
  options: {
    phase?: string;
    placeType?: string;
    changedChapterOrPlace: boolean;
    isVertical: boolean;
  }
): void {
  if (activeIndex <= 0 || !options.changedChapterOrPlace) return;
  if (localProgress < 0.02 || localProgress > 0.34) return;

  const t = (localProgress - 0.02) / 0.32;
  const enter = t < 0.22 ? easeInOutCubic(t / 0.22) : 1;
  const exit = t > 0.72 ? 1 - easeInOutCubic((t - 0.72) / 0.28) : 1;
  const alpha = clamp01(enter * exit);
  if (alpha <= 0.02) return;

  const phaseText =
    (options.phase && PHASE_DISPLAY_BN[options.phase]) || `দৃশ্য ${activeIndex + 1}`;
  const placeText =
    (options.placeType && PLACE_DISPLAY_BN[options.placeType]) || '';

  const x = (options.isVertical ? 34 : 56) - (1 - enter) * 28;
  const y = options.isVertical ? Math.round(height * 0.075) : 34;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 15px "Hind Siliguri", sans-serif';
  const headline = `দৃশ্য ${activeIndex + 1} · ${phaseText}`;
  const subline = placeText;
  const textW = Math.max(
    ctx.measureText(headline).width,
    subline ? ctx.measureText(subline).width : 0
  );
  const boxW = Math.min(width - x * 2, Math.max(180, textW + 42));
  const boxH = subline ? 56 : 36;

  ctx.fillStyle = 'rgba(9, 13, 22, 0.76)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.roundRect(x + 8, y + 9, 3.5, boxH - 18, 3);
  ctx.fill();

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '700 14px "Hind Siliguri", sans-serif';
  ctx.fillText(headline, x + 20, y + 23);

  if (subline) {
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 16px "Hind Siliguri", sans-serif';
    ctx.fillText(subline, x + 20, y + 44);
  }
  ctx.restore();
}

