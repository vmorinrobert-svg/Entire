import type {
  AnalyzedSentence,
  EmotionId,
  StudioMusicMood,
  VoiceCharacterRole,
  VoiceReferenceProfile,
} from '../types/voice';
import { drawCartoonCharacter, drawCartoonScene } from './cartoonRenderer';
import { EMOTION_PROFILES } from './emotionEngine';
import {
  drawAiDirectorAndWatermarkOverlay,
  exportVideoWithFastWebCodecs,
  startStudioMusicTrack,
} from './fastVideoExporter';
import { safeReadJsonResponse, uploadVideoInChunksIfLarge } from './facebookPublisher';
import { drawUniversalMotionGraphicsLayer } from './motionGraphicsEngine';
import { computeAudioEnvelope, sampleVoiceLevel } from './voiceEnvelope';
import { fixWebmDuration } from './webmDurationFix';
import {
  connectVoiceMasterChain,
  getEffectiveApiKey,
  getVoicePlaybackTuning,
  hasValidCloudApiKey,
  synthesizeSentenceWithGemini,
  synthesizeSentenceWithGoogleCloud,
} from './ttsEngine';
import {
  DEFAULT_SCENE_IMAGES,
  getCanvasDimensions,
  PHASE_LABELS,
  type StoryPhase,
  type VideoAspectRatio,
} from './videoMakerEngine';

export type SpecialVideoMode =
  | 'viral'
  | 'product_ad'
  | 'natok'
  | 'jhogra'
  | 'part2'
  | 'school'
  | 'complaint'
  | 'islamic'
  | 'baby_rhyme';
export type FunnySfxType = 'none' | 'boing' | 'rimshot' | 'whoosh' | 'horn';

export interface SpecialSegment {
  phase: StoryPhase;
  speaker: 'male' | 'female';
  speakerLabel: string;
  emotion: EmotionId;
  sceneIndex: number;
  sfx: FunnySfxType;
  text: string;
}

export interface SpecialVideoPackage {
  mode: SpecialVideoMode;
  topicUsed: string;
  title: string;
  caption: string;
  hashtags: string;
  thumbnailHeadline: string;
  segments: SpecialSegment[];
}

export interface FacebookDashboardVideo {
  id: string;
  title: string;
  views: number;
  likes: number;
  comments: number;
  permalinkUrl: string;
  createdTime: string;
}

export interface FacebookSequelComment {
  id: string;
  videoId: string;
  videoTitle: string;
  authorName: string;
  message: string;
  createdTime: string;
  isSequelRequest: boolean;
}

export interface FacebookDashboardData {
  pageId: string;
  pageName: string;
  totalVideos: number;
  totalViews: number;
  totalLikes: number;
  mostViralVideo: FacebookDashboardVideo | null;
  videos: FacebookDashboardVideo[];
  sequelComments: FacebookSequelComment[];
}

export interface MultiPublishPlatformResult {
  platform: 'facebook' | 'youtube' | 'tiktok';
  ok: boolean;
  message: string;
  url?: string;
}

/**
 * Synthesizes funny comic sound effects cleanly via Web Audio API (no external audio assets needed).
 */
export function playFunnySoundEffect(
  audioCtx: BaseAudioContext,
  sfx: FunnySfxType,
  destinationNode?: AudioNode,
  startOffsetSec = 0
): void {
  if (!sfx || sfx === 'none') return;
  const now = audioCtx.currentTime + startOffsetSec;
  const master = audioCtx.createGain();
  master.gain.value = 0.24;
  if (destinationNode) {
    master.connect(destinationNode);
  } else {
    master.connect(audioCtx.destination);
  }

  if (sfx === 'boing') {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.36);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.exponentialRampToValueAtTime(0.9, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.44);
  } else if (sfx === 'horn') {
    [370, 466].forEach((freq) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.exponentialRampToValueAtTime(0.45, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.35);
    });
  } else if (sfx === 'rimshot') {
    // Ba-dum-tss comedy sting
    [180, 140].forEach((f, idx) => {
      const t = now + idx * 0.12;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(70, t + 0.09);
      g.gain.setValueAtTime(0.85, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.12);
    });
    const tss = audioCtx.createOscillator();
    const tg = audioCtx.createGain();
    tss.type = 'square';
    tss.frequency.setValueAtTime(1400, now + 0.25);
    tg.gain.setValueAtTime(0.25, now + 0.25);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    tss.connect(tg);
    tg.connect(master);
    tss.start(now + 0.25);
    tss.stop(now + 0.54);
  } else if (sfx === 'whoosh') {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.exponentialRampToValueAtTime(0.55, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + 0.28);
  }
}

export function specialSegmentsToSentences(segments: SpecialSegment[]): AnalyzedSentence[] {
  return segments.map((seg, index) => {
    const profile = EMOTION_PROFILES[seg.emotion] || EMOTION_PROFILES.neutral;
    return {
      index,
      text: seg.text,
      emotion: profile,
      matchedKeyword: seg.speakerLabel || PHASE_LABELS[seg.phase],
      effectiveSpeed: profile.speed,
      effectivePitch: profile.pitch,
      effectiveVolume: profile.volume,
    };
  });
}

export interface SpecialFrameRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  elapsedSec: number;
  totalDurationSec: number;
  pkg: SpecialVideoPackage;
  productImages: HTMLImageElement[];
  activeIndex: number;
  localProgress: number;
  isTalking: boolean;
  voiceLevel?: number;
  aspectRatio: VideoAspectRatio;
  isPro?: boolean;
}

export function renderSpecialVideoFrame({
  ctx,
  width,
  height,
  elapsedSec,
  totalDurationSec,
  pkg,
  productImages,
  activeIndex,
  localProgress,
  isTalking,
  voiceLevel,
  aspectRatio,
  isPro = false,
}: SpecialFrameRenderParams): void {
  const seg = pkg.segments[activeIndex] || pkg.segments[0];
  if (!seg) return;

  const isVertical = aspectRatio === '9:16';
  const padX = isVertical ? 40 : 68;
  const cx = width * 0.5;
  const cy = height * 0.5;

  ctx.clearRect(0, 0, width, height);

  const isSpecialtyPhotoMode =
    (pkg.mode === 'product_ad' ||
      pkg.mode === 'school' ||
      pkg.mode === 'complaint' ||
      pkg.mode === 'baby_rhyme') &&
    productImages.length > 0;

  if (pkg.mode === 'islamic') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#042F2E');
    grad.addColorStop(0.55, '#0F172A');
    grad.addColorStop(1, '#022C22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Warm crescent moon & starry glow
    ctx.save();
    ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
    ctx.beginPath();
    ctx.arc(width * 0.78, height * 0.2, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#042F2E';
    ctx.beginPath();
    ctx.arc(width * 0.805, height * 0.19, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawCartoonCharacter(ctx, {
      x: cx,
      y: cy + height * 0.04,
      scale: Math.min(width, height) / 520,
      emotion: seg.emotion,
      time: elapsedSec,
      isTalking,
      action: 'idle',
      shirtColor: '#059669',
      hairStyle: 'host',
    });
  } else if (isSpecialtyPhotoMode) {
    // Showcase uploaded shop / school / complaint / baby photo with themed backdrop
    const bg = ctx.createLinearGradient(0, 0, width, height);
    if (pkg.mode === 'complaint') {
      bg.addColorStop(0, '#450A0A');
      bg.addColorStop(1, '#111827');
    } else if (pkg.mode === 'baby_rhyme') {
      bg.addColorStop(0, '#312E81');
      bg.addColorStop(1, '#831843');
    } else if (pkg.mode === 'school') {
      bg.addColorStop(0, '#064E3B');
      bg.addColorStop(1, '#1E293B');
    } else {
      bg.addColorStop(0, '#121927');
      bg.addColorStop(1, '#091410');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const img = productImages[activeIndex % productImages.length];
    const zoom = 1.03 + localProgress * 0.09;
    const cardW = isVertical ? width * 0.8 : width * 0.48;
    const cardH = isVertical ? height * 0.44 : height * 0.58;
    const cardX = (width - cardW) / 2;
    const cardY = isVertical ? height * 0.16 : height * 0.13;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 24);
    ctx.clip();

    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = cardW / cardH;
    let dW = cardW * zoom;
    let dH = cardH * zoom;
    if (imgRatio > boxRatio) {
      dH = cardH * zoom;
      dW = dH * imgRatio;
    } else {
      dW = cardW * zoom;
      dH = dW / imgRatio;
    }
    ctx.drawImage(img, cardX + (cardW - dW) / 2, cardY + (cardH - dH) / 2, dW, dH);
    ctx.restore();

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 24);
    ctx.stroke();

    // Price burst tag
    ctx.save();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.roundRect(cardX + 14, cardY + 14, 240, 52, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 24px "Hind Siliguri", sans-serif';
    ctx.fillText(pkg.thumbnailHeadline.slice(0, 18), cardX + 28, cardY + 48);
    ctx.restore();
  } else if (pkg.mode === 'natok' || pkg.mode === 'jhogra') {
    // Rich 2-character stage background + Male/Female switching spotlight!
    drawCartoonScene(
      ctx,
      width,
      height,
      seg.sceneIndex % DEFAULT_SCENE_IMAGES.length,
      elapsedSec,
      seg.emotion,
      false
    );

    // Semi-transparent stage focus overlay so both characters stand out clearly
    ctx.fillStyle = 'rgba(10, 14, 22, 0.36)';
    ctx.fillRect(0, 0, width, height);

    const charScale = Math.min(width, height) / 610;
    const isMaleActive = seg.speaker === 'male';

    // Draw Left Character (Male / Opponent A)
    ctx.save();
    if (!isMaleActive) ctx.globalAlpha = 0.58;
    drawCartoonCharacter(ctx, {
      x: isVertical ? width * 0.28 : width * 0.3,
      y: cy + height * 0.05,
      scale: charScale * (isMaleActive ? 1.12 : 0.96),
      emotion: isMaleActive ? seg.emotion : 'neutral',
      time: elapsedSec,
      isTalking: isMaleActive && isTalking,
      action: isMaleActive && seg.emotion === 'angry' ? 'wave' : 'idle',
      shirtColor: pkg.mode === 'jhogra' ? '#EA580C' : '#2563EB',
      hairStyle: 'boy',
    });
    ctx.restore();

    // Draw Right Character (Female / Opponent B)
    ctx.save();
    if (isMaleActive) ctx.globalAlpha = 0.58;
    drawCartoonCharacter(ctx, {
      x: isVertical ? width * 0.72 : width * 0.7,
      y: cy + height * 0.05,
      scale: charScale * (!isMaleActive ? 1.12 : 0.96),
      emotion: !isMaleActive ? seg.emotion : 'neutral',
      time: elapsedSec + 0.8,
      isTalking: !isMaleActive && isTalking,
      action: !isMaleActive && seg.emotion === 'angry' ? 'wave' : 'idle',
      shirtColor: pkg.mode === 'jhogra' ? '#0D9488' : '#DB2777',
      hairStyle: 'girl',
    });
    ctx.restore();

    // Active Speaker Tag
    ctx.save();
    ctx.fillStyle = isMaleActive ? '#2563EB' : '#DB2777';
    ctx.beginPath();
    ctx.roundRect(padX, isVertical ? 120 : 94, 210, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 20px "Hind Siliguri", sans-serif';
    ctx.fillText(`🎤 ${seg.speakerLabel}`, padX + 14, isVertical ? 146 : 120);
    ctx.restore();
  } else {
    // Viral / Part 2 story scene
    drawCartoonScene(
      ctx,
      width,
      height,
      seg.sceneIndex % DEFAULT_SCENE_IMAGES.length,
      elapsedSec,
      seg.emotion,
      isTalking
    );
  }

  // Mid-story Entirebazar ad badge if segment mentions Entirebazar
  if (seg.text.toLowerCase().includes('entirebazar') && pkg.mode !== 'product_ad') {
    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.94)';
    ctx.beginPath();
    ctx.roundRect(width - padX - 270, isVertical ? 120 : 92, 270, 42, 12);
    ctx.fill();
    ctx.fillStyle = '#04130D';
    ctx.font = '700 18px "Hind Siliguri", sans-serif';
    ctx.fillText('🛍️ ENTIREBAZAR OFFER', width - padX - 252, isVertical ? 147 : 119);
    ctx.restore();
  }

  // Fixed Universal Cartoon & Motion-Graphics Explainer Animation (Script-Driven Templates + Live Voice Sync)
  drawUniversalMotionGraphicsLayer({
    ctx,
    width,
    height,
    elapsedSec,
    localProgress,
    activeIndex,
    totalItems: pkg.segments.length,
    text: seg.text,
    emotion: seg.emotion,
    phase: seg.phase,
    isTalking,
    voiceLevel,
    aspectRatio,
    customPhoto: productImages.length > 0 ? productImages[activeIndex % productImages.length] : null,
    mode: pkg.mode,
    skipPhotoCard: pkg.mode === 'product_ad' && productImages.length > 0,
  });

  // Top Header HUD
  ctx.save();
  const hudY = isVertical ? 40 : 28;
  ctx.fillStyle = 'rgba(11, 13, 17, 0.78)';
  ctx.beginPath();
  ctx.roundRect(padX, hudY, isVertical ? 260 : 300, 34, 999);
  ctx.fill();
  ctx.fillStyle = '#34D399';
  ctx.font = '700 17px "Hind Siliguri", sans-serif';
  ctx.fillText(`● ${seg.speakerLabel || PHASE_LABELS[seg.phase]}`, padX + 16, hudY + 23);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 22px "Hind Siliguri", sans-serif';
  ctx.fillText(pkg.title.slice(0, 42), padX, hudY + 64);
  ctx.restore();

  // Bottom Karaoke Bangla Subtitle Box
  const fontSize = isVertical ? 31 : 28;
  ctx.font = `700 ${fontSize}px "Hind Siliguri", sans-serif`;
  const maxTextW = width - padX * 2 - 44;
  const words = seg.text.split(/\s+/).filter(Boolean);
  const allLines: string[] = [];
  let lineBuf = '';
  for (const w of words) {
    const t = lineBuf ? `${lineBuf} ${w}` : w;
    if (ctx.measureText(t).width > maxTextW && lineBuf) {
      allLines.push(lineBuf);
      lineBuf = w;
    } else {
      lineBuf = t;
    }
  }
  if (lineBuf) allLines.push(lineBuf);

  const linesPerPage = 3;
  const totalPages = Math.max(1, Math.ceil(allLines.length / linesPerPage));
  const pageIdx = Math.min(totalPages - 1, Math.floor(localProgress * totalPages));
  const visibleLines = allLines.slice(pageIdx * linesPerPage, (pageIdx + 1) * linesPerPage);

  const lineH = fontSize * 1.42;
  const boxH = visibleLines.length * lineH + 64;
  const swapT =
    localProgress > 0 && localProgress < 0.1
      ? 1 - Math.pow(1 - localProgress / 0.1, 3)
      : 1;
  const boxY = height - boxH - (isVertical ? 82 : 42) + (1 - swapT) * 14;

  ctx.save();
  ctx.globalAlpha = 0.28 + 0.72 * swapT;
  ctx.fillStyle = 'rgba(10, 13, 19, 0.90)';
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(padX, boxY, width - padX * 2, boxH, 18);
  ctx.fill();
  ctx.stroke();

  const emoProfile = EMOTION_PROFILES[seg.emotion] || EMOTION_PROFILES.neutral;
  ctx.fillStyle = '#34D399';
  ctx.font = '700 18px "Hind Siliguri", sans-serif';
  ctx.fillText(
    `${emoProfile.emoji} ${seg.speakerLabel} · ${emoProfile.banglaLabel}`,
    padX + 22,
    boxY + 28
  );

  ctx.font = `700 ${fontSize}px "Hind Siliguri", sans-serif`;
  const totalWordCount = Math.max(1, words.length);
  const activeWordIdx = Math.floor(localProgress * totalWordCount);
  let runningWord = pageIdx * linesPerPage > 0
    ? allLines
        .slice(0, pageIdx * linesPerPage)
        .reduce((acc, ln) => acc + ln.split(/\s+/).filter(Boolean).length, 0)
    : 0;

  visibleLines.forEach((line, lIdx) => {
    const lineWords = line.split(/\s+/).filter(Boolean);
    let cursorX = padX + 22;
    const baselineY = boxY + 66 + lIdx * lineH;
    lineWords.forEach((w) => {
      if (runningWord === activeWordIdx && isTalking) {
        ctx.fillStyle = '#FDE047';
      } else if (runningWord < activeWordIdx) {
        ctx.fillStyle = '#A7F3D0';
      } else {
        ctx.fillStyle = '#F8FAFC';
      }
      const chunk = `${w} `;
      ctx.fillText(chunk, cursorX, baselineY);
      cursorX += ctx.measureText(chunk).width;
      runningWord += 1;
    });
  });
  ctx.restore();

  // Bottom progress bar
  const ratio = Math.min(1, elapsedSec / Math.max(1, totalDurationSec));
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(0, height - 7, width, 7);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(0, height - 7, width * ratio, 7);

  drawAiDirectorAndWatermarkOverlay({
    ctx,
    width,
    height,
    elapsedSec,
    cue:
      pkg.mode === 'baby_rhyme'
        ? { effect: 'sparkles' }
        : pkg.mode === 'complaint'
          ? { effect: 'spotlight' }
          : undefined,
    isPro,
  });
}

export async function recordSpecialVideoBlob(options: {
  pkg: SpecialVideoPackage;
  aspectRatio: VideoAspectRatio;
  productImages: HTMLImageElement[];
  googleApiKey: string;
  voiceProfile?: VoiceReferenceProfile | null;
  voiceRole?: VoiceCharacterRole;
  languageRegion?: string;
  musicMood?: StudioMusicMood;
  isPro4K?: boolean;
  onProgress: (pct: number, label: string) => void;
}): Promise<{ blob: Blob; extension: string; durationSec: number }> {
  const { width, height } = getCanvasDimensions(options.aspectRatio);
  const musicMood: StudioMusicMood = options.musicMood || (options.pkg.mode === 'baby_rhyme' ? 'funny' : 'ambient');
  const isPro4K = Boolean(options.isPro4K);

  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  const streamDest = audioCtx.createMediaStreamDestination();

  const sentences = specialSegmentsToSentences(options.pkg.segments);
  const useCloud = hasValidCloudApiKey(options.googleApiKey);
  const effectiveKey = useCloud ? getEffectiveApiKey(options.googleApiKey) : '';

  interface ScheduledSpecialClip {
    index: number;
    buffer: AudioBuffer;
    envelope: Float32Array;
    rate: number;
    detuneCents: number;
    volume: number;
    isFallback: boolean;
    startSec: number;
    endSec: number;
    sfx: FunnySfxType;
  }

  const isDualVoiceMode = options.pkg.mode === 'natok' || options.pkg.mode === 'jhogra';

  const clips: ScheduledSpecialClip[] = [];
  const count = sentences.length;

  interface PreparedSpecialClip {
    buffer: AudioBuffer;
    rate: number;
    detuneCents: number;
    volume: number;
    isFallback: boolean;
    sfx: FunnySfxType;
  }

  const prepared = new Array<PreparedSpecialClip>(count);
  let completedCount = 0;
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < count) {
      const i = nextIdx++;
      const s = sentences[i];
      const seg = options.pkg.segments[i];
      const segGender = seg?.speaker === 'female' ? 'female' : 'male';

      let rawBytes: Uint8Array | null = null;
      let isCloud = useCloud;
      let isFallback = false;

      if (useCloud) {
        try {
          rawBytes = await synthesizeSentenceWithGoogleCloud(s, segGender, effectiveKey);
        } catch {
          isCloud = false;
        }
      }
      const effectiveProfile =
        options.voiceProfile && (!isDualVoiceMode || options.voiceProfile.gender === segGender)
          ? options.voiceProfile
          : undefined;

      if (!rawBytes) {
        const res = await synthesizeSentenceWithGemini(
          s,
          segGender,
          undefined,
          effectiveProfile,
          isDualVoiceMode ? segGender : options.voiceRole,
          options.languageRegion
        );
        rawBytes = res.bytes;
        isFallback = res.isFallback;
      }

      const decoded = await audioCtx.decodeAudioData(rawBytes.buffer.slice(0) as ArrayBuffer);
      const tuning = isCloud
        ? { rate: 1.0, detuneCents: 0 }
        : getVoicePlaybackTuning(
            s,
            segGender,
            isFallback,
            effectiveProfile,
            isDualVoiceMode ? segGender : options.voiceRole
          );

      prepared[i] = {
        buffer: decoded,
        rate: tuning.rate,
        detuneCents: tuning.detuneCents,
        volume: Math.max(0.2, Math.min(1, s.effectiveVolume)),
        isFallback,
        sfx: seg?.sfx || 'none',
      };

      completedCount += 1;
      options.onProgress(
        Math.round((completedCount / count) * 20),
        `ডায়ালগ ও ভয়েস তৈরি হচ্ছে (${completedCount}/${count})...`
      );
    }
  };

  if (count > 0) {
    await Promise.all([worker(), worker(), worker(), worker()]);
  }

  let cursorSec = 0.25;
  for (let i = 0; i < count; i++) {
    const p = prepared[i];
    const totalPlayFactor = Math.max(0.4, p.rate * Math.pow(2, p.detuneCents / 1200));
    const dur = p.buffer.duration / totalPlayFactor;

    clips.push({
      index: i,
      buffer: p.buffer,
      envelope: computeAudioEnvelope(p.buffer, 30),
      rate: p.rate,
      detuneCents: p.detuneCents,
      volume: p.volume,
      isFallback: p.isFallback,
      startSec: cursorSec,
      endSec: cursorSec + dur,
      sfx: p.sfx,
    });

    cursorSec += dur + (p.sfx !== 'none' ? 0.55 : 0.32);
  }

  const totalDur = Math.max(2, (clips[clips.length - 1]?.endSec || 30) + 0.8);

  const getSpecialSyncAt = (elapsed: number) => {
    let activeIndex = 0;
    let localProgress = 0;
    let isTalking = false;
    let voiceLevel = sampleVoiceLevel(null, 0, false, elapsed);

    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      if (elapsed >= c.startSec && elapsed <= c.endSec) {
        activeIndex = c.index;
        localProgress = Math.min(1, (elapsed - c.startSec) / Math.max(0.05, c.endSec - c.startSec));
        isTalking = true;
        voiceLevel = sampleVoiceLevel(c.envelope, localProgress, true, elapsed);
        break;
      }
      if (elapsed > c.endSec) {
        activeIndex = c.index;
        localProgress = 1;
      }
    }
    return { activeIndex, localProgress, isTalking, voiceLevel };
  };

  // Fast hardware WebCodecs 4K/HD MP4 export (< 1 minute)
  try {
    const fastRes = await exportVideoWithFastWebCodecs({
      logicalWidth: width,
      logicalHeight: height,
      totalDurationSec: totalDur,
      clips,
      musicMood,
      isPro4K,
      onProgress: (pct, _sec, label) => options.onProgress(pct, label),
      playClipSfx: (ctx, clip, dest) => {
        if (
          clip.sfx === 'boing' ||
          clip.sfx === 'rimshot' ||
          clip.sfx === 'horn' ||
          clip.sfx === 'whoosh'
        ) {
          playFunnySoundEffect(ctx, clip.sfx, dest, clip.endSec);
        }
      },
      renderLogicalFrame: (ctx, elapsed) => {
        const sync = getSpecialSyncAt(elapsed);
        renderSpecialVideoFrame({
          ctx,
          width,
          height,
          elapsedSec: elapsed,
          totalDurationSec: totalDur,
          pkg: options.pkg,
          productImages: options.productImages,
          activeIndex: sync.activeIndex,
          localProgress: sync.localProgress,
          isTalking: sync.isTalking,
          voiceLevel: sync.voiceLevel,
          aspectRatio: options.aspectRatio,
          isPro: isPro4K,
        });
      },
    });
    if (fastRes) {
      void audioCtx.close();
      return {
        blob: fastRes.blob,
        extension: fastRes.extension,
        durationSec: fastRes.durationSec,
      };
    }
  } catch {
    // transparent MediaRecorder fallback below
  }

  const canvasScale = isPro4K ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = width * canvasScale;
  canvas.height = height * canvasScale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    void audioCtx.close();
    throw new Error('ভিডিও ক্যানভাস তৈরি করা যায়নি।');
  }
  const stopMusic = startStudioMusicTrack(audioCtx, musicMood, streamDest, 0.08);

  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...streamDest.stream.getAudioTracks(),
  ]);

  const preferred = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm',
  ];
  const selectedMime = preferred.find((t) => MediaRecorder.isTypeSupported(t)) || 'video/webm';
  const isMp4 = selectedMime.includes('mp4');
  const extension = isMp4 ? 'mp4' : 'webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 1_400_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  let wakeLock: { release?: () => Promise<void> } | null = null;
  try {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
    };
    if (nav.wakeLock) {
      wakeLock = await nav.wakeLock.request('screen');
    }
  } catch {
    // ignore unsupported wakeLock
  }

  return new Promise((resolve, reject) => {
    let rafId = 0;
    let backupTimer = 0;
    let stopping = false;
    let lastRenderPerf = 0;
    const sources: AudioBufferSourceNode[] = [];
    const startTime = performance.now();

    const cleanup = () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(backupTimer);
      stopMusic();
      sources.forEach((src) => {
        try {
          src.stop();
        } catch {
          // ignore
        }
      });
      combinedStream.getTracks().forEach((t) => t.stop());
      void audioCtx.close();
      if (wakeLock?.release) {
        void wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    };

    recorder.onstop = () => {
      void (async () => {
        try {
          const rawBlob = new Blob(chunks, { type: selectedMime });
          const finalBlob = isMp4
            ? rawBlob
            : await fixWebmDuration(rawBlob, Math.round((totalDur + 0.35) * 1000));
          cleanup();
          resolve({
            blob: finalBlob,
            extension,
            durationSec: Math.round(totalDur),
          });
        } catch (err) {
          cleanup();
          reject(err instanceof Error ? err : new Error('ভিডিও সেভ করা যায়নি।'));
        }
      })();
    };
    recorder.onerror = () => {
      cleanup();
      reject(new Error('ভিডিও রেকর্ড ব্যর্থ হয়েছে।'));
    };

    if (isMp4) {
      recorder.start();
    } else {
      recorder.start(1000);
    }

    const baseAudioTime = audioCtx.currentTime;
    for (const clip of clips) {
      const src = audioCtx.createBufferSource();
      src.buffer = clip.buffer;
      src.playbackRate.value = clip.rate;
      if (clip.detuneCents !== 0) src.detune.value = clip.detuneCents;
      connectVoiceMasterChain(audioCtx, src, streamDest, clip.volume, clip.isFallback);
      src.start(baseAudioTime + clip.startSec);
      sources.push(src);

      if (clip.sfx && clip.sfx !== 'none') {
        playFunnySoundEffect(audioCtx, clip.sfx, streamDest, clip.endSec);
      }
    }

    const stopAtEnd = () => {
      if (stopping) return;
      stopping = true;
      window.cancelAnimationFrame(rafId);
      window.clearInterval(backupTimer);
      try {
        if (recorder.state === 'recording') recorder.requestData();
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }, 220);
    };

    const renderStep = (fromBackup = false) => {
      if (stopping) return;
      const nowPerf = performance.now();
      if (fromBackup && nowPerf - lastRenderPerf < 75) return;
      lastRenderPerf = nowPerf;

      const audioElapsed = Math.max(0, audioCtx.currentTime - baseAudioTime);
      const wallElapsed = (nowPerf - startTime) / 1000;
      const elapsed = audioElapsed > 0.02 ? audioElapsed : wallElapsed;

      let activeIndex = 0;
      let localProgress = 0;
      let isTalking = false;
      let voiceLevel = sampleVoiceLevel(null, 0, false, elapsed);

      for (let i = 0; i < clips.length; i++) {
        const c = clips[i];
        if (elapsed >= c.startSec && elapsed <= c.endSec) {
          activeIndex = c.index;
          localProgress = Math.min(1, (elapsed - c.startSec) / Math.max(0.05, c.endSec - c.startSec));
          isTalking = true;
          voiceLevel = sampleVoiceLevel(c.envelope, localProgress, true, elapsed);
          break;
        }
        if (elapsed > c.endSec) {
          activeIndex = c.index;
          localProgress = 1;
        }
      }

      ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
      renderSpecialVideoFrame({
        ctx,
        width,
        height,
        elapsedSec: elapsed,
        totalDurationSec: totalDur,
        pkg: options.pkg,
        productImages: options.productImages,
        activeIndex,
        localProgress,
        isTalking,
        voiceLevel,
        aspectRatio: options.aspectRatio,
        isPro: isPro4K,
      });

      options.onProgress(
        Math.min(99, 20 + Math.round((elapsed / totalDur) * 79)),
        'প্রো ভিডিও রেন্ডার হচ্ছে...'
      );

      if (elapsed >= totalDur + 0.35) {
        options.onProgress(100, 'ফাইনাল ভিডিও প্রস্তুত হচ্ছে...');
        stopAtEnd();
      }
    };

    const rafLoop = () => {
      if (stopping) return;
      renderStep(false);
      if (!stopping) {
        rafId = window.requestAnimationFrame(rafLoop);
      }
    };

    backupTimer = window.setInterval(() => renderStep(true), 100);
    rafLoop();
  });
}

export async function publishToMultiplePlatforms(params: {
  videoBlob: Blob;
  extension: string;
  aspectRatio: VideoAspectRatio;
  durationSec?: number;
  title: string;
  description: string;
  hashtags: string;
  thumbBase64?: string;
  platforms: { facebook: boolean; youtube: boolean; tiktok: boolean };
  tokens: { facebookToken: string; youtubeToken: string; tiktokToken: string };
}): Promise<MultiPublishPlatformResult[]> {
  const uploadId = await uploadVideoInChunksIfLarge(params.videoBlob);

  const response = uploadId
    ? await fetch('/api/multi-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadId,
          expectedSize: params.videoBlob.size,
          durationSec: params.durationSec,
          platforms: params.platforms,
          tokens: params.tokens,
          aspectRatio: params.aspectRatio,
          extension: params.extension,
          title: params.title,
          description: params.description,
          hashtags: params.hashtags,
          thumbBase64: params.thumbBase64,
        }),
      })
    : await (async () => {
        const metaJson = JSON.stringify({
          expectedSize: params.videoBlob.size,
          durationSec: params.durationSec,
          platforms: params.platforms,
          tokens: params.tokens,
          aspectRatio: params.aspectRatio,
          extension: params.extension,
          title: params.title,
          description: params.description,
          hashtags: params.hashtags,
          thumbBase64: params.thumbBase64,
        });

        const encoder = new TextEncoder();
        const metaBytes = encoder.encode(metaJson);
        const videoBytes = new Uint8Array(await params.videoBlob.arrayBuffer());

        const combined = new Uint8Array(4 + metaBytes.length + videoBytes.length);
        const view = new DataView(combined.buffer);
        view.setUint32(0, metaBytes.length, false);
        combined.set(metaBytes, 4);
        combined.set(videoBytes, 4 + metaBytes.length);

        return fetch('/api/multi-publish', {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: combined,
        });
      })();

  const json = await safeReadJsonResponse<{
    results?: MultiPublishPlatformResult[];
    error?: string;
  }>(response, 'মাল্টি-প্ল্যাটফর্ম পোস্ট');
  if (!response.ok || !json.results) {
    throw new Error(json.error || `Multi-publish HTTP ${response.status}`);
  }
  return json.results;
}
