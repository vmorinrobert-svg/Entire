import type {
  AnalyzedSentence,
  CharacterAppearance,
  DirectorCue,
  EmotionId,
  StudioMusicMood,
  VideoRenderStyle,
  VoiceCharacterRole,
  VoiceGender,
  VoiceReferenceProfile,
} from '../types/voice';
import { createVideoCharacterRoster, drawCartoonScene } from './cartoonRenderer';
import {
  drawStyleBorders,
  inferLightingMood,
  inferRealPlaceFromScript,
  inferSceneSfx,
} from './cinemaPlacesAndEffects';
import { EMOTION_PROFILES } from './emotionEngine';
import {
  applyAiDirectorPreTransform,
  drawAiDirectorAndWatermarkOverlay,
  exportVideoWithFastWebCodecs,
  startStudioMusicTrack,
  type MusicMixClip,
} from './fastVideoExporter';
import {
  compositeCrossSceneTransition,
  drawSceneTransitionRibbon,
  drawScriptBeatTransitionCue,
} from './motionGraphicsEngine';
import {
  decodeCustomUserVoiceForVideo,
  inferSegmentVoiceRole,
  playNaturalSceneSfx,
  type AnyMixSfxType,
} from './sfxAndVoiceManager';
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

export type VideoAspectRatio = '9:16' | '16:9' | '4:5';

export type StoryPhase = 'hook' | 'story' | 'twist' | 'lesson';

export interface SceneImageSlot {
  id: string;
  label: string;
  sceneIndex: number;
  customSrc?: string;
}

export interface StorySegment {
  index: number;
  phase: StoryPhase;
  emotionId: EmotionId;
  sceneIndex: number;
  text: string;
  directorCue?: DirectorCue;
}

export interface GeneratedStoryPackage {
  title: string;
  caption: string;
  hashtags: string;
  segments: StorySegment[];
  visualSeed?: number;
  castRoster?: CharacterAppearance[];
}

export const DEFAULT_SCENE_IMAGES: SceneImageSlot[] = [
  { id: 'scene-1', label: '১ · রঙিন বাজার', sceneIndex: 0 },
  { id: 'scene-2', label: '২ · ভয়েস স্টুডিও', sceneIndex: 1 },
  { id: 'scene-3', label: '৩ · নদীর তীর', sceneIndex: 2 },
  { id: 'scene-4', label: '৪ · ক্রিয়েটর ডেস্ক', sceneIndex: 3 },
  { id: 'scene-5', label: '৫ · বৃষ্টির সংগ্রাম', sceneIndex: 4 },
  { id: 'scene-6', label: '৬ · রাতের পরিশ্রম', sceneIndex: 5 },
  { id: 'scene-7', label: '৭ · সকালের ব্যস্ততা', sceneIndex: 6 },
  { id: 'scene-8', label: '৮ · মায়ের ভালোবাসা', sceneIndex: 7 },
  { id: 'scene-9', label: '৯ · সফলতার দোকান', sceneIndex: 8 },
  { id: 'scene-10', label: '১০ · নতুন ভোর', sceneIndex: 9 },
];

export const MANDATORY_HASHTAGS = [
  '#EntireCreator',
  '#BanglaGolpo',
  '#EmotionalStory',
  '#Entirebazar',
  '#ViralVideo',
  '#Bangladesh',
  '#FacebookReels',
];

export const PHASE_LABELS: Record<StoryPhase, string> = {
  hook: 'HOOK (প্রথম ৫ সেকেন্ড)',
  story: 'গল্পের বিস্তার',
  twist: 'মাঝখানের TWIST',
  lesson: 'শেষের শিক্ষা',
};

export interface GeneratedMetadata {
  title: string;
  description: string;
  hashtags: string;
}

export function normalizeHashtags(rawTags: string[] | string): string {
  const list = Array.isArray(rawTags)
    ? rawTags
    : rawTags.split(/\s+/).filter(Boolean);

  const merged = new Set<string>(MANDATORY_HASHTAGS);
  for (const tag of list) {
    const clean = tag.trim();
    if (!clean) continue;
    merged.add(clean.startsWith('#') ? clean : `#${clean}`);
    if (merged.size >= 10) break;
  }
  return Array.from(merged).slice(0, 10).join(' ');
}

export async function fetchGeneratedBanglaStory(
  topic: string,
  durationSec: number,
  options?: {
    languageRegion?: string;
    aiDirector?: boolean;
    directorMood?: string;
  }
): Promise<GeneratedStoryPackage> {
  const response = await fetch('/api/generate-story', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic,
      durationSec,
      languageRegion: options?.languageRegion,
      aiDirector: options?.aiDirector,
      directorMood: options?.directorMood,
    }),
  });

  const data = (await response.json()) as {
    error?: string;
    title?: string;
    caption?: string;
    hashtags?: string[] | string;
    visualSeed?: number;
    castRoster?: CharacterAppearance[];
    segments?: Array<{
      phase?: StoryPhase;
      emotion?: EmotionId;
      sceneIndex?: number;
      text?: string;
      directorCue?: DirectorCue;
    }>;
  };

  if (!response.ok) {
    throw new Error(data.error || `Server error (${response.status})`);
  }

  const validPhases: StoryPhase[] = ['hook', 'story', 'twist', 'lesson'];
  const validEmotions: EmotionId[] = ['happy', 'sad', 'angry', 'news', 'romantic'];

  const segments: StorySegment[] = (data.segments || [])
    .filter((seg) => seg.text && seg.text.trim().length > 0)
    .map((seg, idx) => ({
      index: idx,
      phase: validPhases.includes(seg.phase as StoryPhase)
        ? (seg.phase as StoryPhase)
        : idx === 0
          ? 'hook'
          : idx >= Math.max(4, Math.floor((data.segments?.length || 10) * 0.72))
            ? 'lesson'
            : idx >= Math.max(2, Math.floor((data.segments?.length || 10) * 0.45))
              ? 'twist'
              : 'story',
      emotionId: validEmotions.includes(seg.emotion as EmotionId)
        ? (seg.emotion as EmotionId)
        : 'sad',
      sceneIndex:
        typeof seg.sceneIndex === 'number' && seg.sceneIndex >= 0 && seg.sceneIndex <= 9
          ? seg.sceneIndex
          : idx % 10,
      text: seg.text!.trim(),
      directorCue: seg.directorCue,
    }));

  if (segments.length === 0) {
    throw new Error('গল্পের অংশগুলো ঠিকমতো তৈরি হয়নি, অনুগ্রহ করে আবার চেষ্টা করুন।');
  }

  const visualSeed =
    typeof data.visualSeed === 'number' && data.visualSeed > 0
      ? data.visualSeed
      : Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 9000);
  const castRoster =
    Array.isArray(data.castRoster) && data.castRoster.length > 0
      ? data.castRoster
      : createVideoCharacterRoster(visualSeed);

  return {
    title: data.title?.trim() || `${topic} — হৃদয় ছোঁয়া বাংলা গল্প`,
    caption:
      data.caption?.trim() ||
      'শেষ পর্যন্ত দেখো, চোখে পানি চলে আসবে...\nতোমার জীবনের সাথে কি এই গল্পের মিল আছে? কমেন্টে লিখে জানাও!',
    hashtags: normalizeHashtags(data.hashtags || []),
    segments,
    visualSeed,
    castRoster,
  };
}

export function storySegmentsToAnalyzedSentences(
  segments: StorySegment[]
): AnalyzedSentence[] {
  return segments.map((seg, index) => {
    const profile = EMOTION_PROFILES[seg.emotionId] || EMOTION_PROFILES.neutral;
    return {
      index,
      text: seg.text,
      emotion: profile,
      matchedKeyword: PHASE_LABELS[seg.phase],
      effectiveSpeed: profile.speed,
      effectivePitch: profile.pitch,
      effectiveVolume: profile.volume,
    };
  });
}

export function generateVideoMetadata(
  rawText: string,
  sentences: AnalyzedSentence[],
  _aspectRatio: VideoAspectRatio
): GeneratedMetadata {
  const clean = rawText.trim();
  if (!clean) {
    return {
      title: 'হৃদয় ছোঁয়া বাংলা গল্প — শুনলে চোখে পানি আসবে',
      description:
        'শেষ পর্যন্ত দেখো, চোখে পানি চলে আসবে...\nএই গল্প থেকে কী শিখলে? কমেন্টে অবশ্যই জানাও!',
      hashtags: normalizeHashtags(['#BanglaStory', '#DhakaStory']),
    };
  }

  const firstSentence = (sentences[0]?.text || clean).slice(0, 65);
  return {
    title: `🔥 ${firstSentence}${firstSentence.length >= 65 ? '...' : ''}`,
    description: `শেষ পর্যন্ত দেখো, চোখে পানি চলে আসবে...\n${clean.slice(0, 140)}${clean.length > 140 ? '...' : ''}\nআপনার মতামত কমেন্টে জানান!`,
    hashtags: normalizeHashtags(['#BanglaStory', '#MotivationalBangla']),
  };
}

export function getCanvasDimensions(aspectRatio: VideoAspectRatio): {
  width: number;
  height: number;
} {
  if (aspectRatio === '9:16') {
    return { width: 720, height: 1280 };
  }
  if (aspectRatio === '4:5') {
    return { width: 864, height: 1080 };
  }
  return { width: 1280, height: 720 };
}

export async function loadCustomSceneImages(
  slots: SceneImageSlot[]
): Promise<Array<HTMLImageElement | null>> {
  return Promise.all(
    slots.map((slot) => {
      if (!slot.customSrc) return Promise.resolve(null);
      return new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = slot.customSrc!;
      });
    })
  );
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

interface SubtitlePageData {
  lines: string[];
  lineWordOffsets: number[];
  totalWords: number;
}

function getSubtitlePageForTime(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  localProgress: number
): SubtitlePageData {
  const allLines = wrapCanvasText(ctx, text, maxWidth);
  const totalWords = text.split(/\s+/).filter(Boolean).length;

  // Compute global word offset of each line for karaoke highlighting
  const allOffsets: number[] = [];
  let runningWords = 0;
  for (const line of allLines) {
    allOffsets.push(runningWords);
    runningWords += line.split(/\s+/).filter(Boolean).length;
  }

  const linesPerPage = 3;
  if (allLines.length <= linesPerPage) {
    return { lines: allLines, lineWordOffsets: allOffsets, totalWords };
  }

  const totalPages = Math.ceil(allLines.length / linesPerPage);
  const pageIdx = Math.min(totalPages - 1, Math.floor(localProgress * totalPages));
  const start = pageIdx * linesPerPage;
  const end = start + linesPerPage;

  return {
    lines: allLines.slice(start, end),
    lineWordOffsets: allOffsets.slice(start, end),
    totalWords,
  };
}

function drawCustomPhotoCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  zoom: number,
  panX: number
) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const canvasRatio = width / height;
  let drawW = width;
  let drawH = height;

  if (imgRatio > canvasRatio) {
    drawH = height * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = width * zoom;
    drawH = drawW / imgRatio;
  }

  ctx.drawImage(img, (width - drawW) / 2 + panX, (height - drawH) / 2, drawW, drawH);
}

export interface VideoFrameRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  elapsedSec: number;
  totalDurationSec: number;
  scenes: SceneImageSlot[];
  customImages: Array<HTMLImageElement | null>;
  sentences: AnalyzedSentence[];
  storySegments?: StorySegment[];
  title: string;
  aspectRatio: VideoAspectRatio;
  isTalking?: boolean;
  voiceLevel?: number;
  syncedActiveIndex?: number;
  syncedLocalProgress?: number;
  isPro?: boolean;
  aiDirector?: boolean;
  visualSeed?: number;
  castRoster?: CharacterAppearance[];
  styleMode?: VideoRenderStyle;
}

let transitionScratchCanvas: HTMLCanvasElement | OffscreenCanvas | null = null;

function getTransitionScratchCanvas(
  width: number,
  height: number
): HTMLCanvasElement | OffscreenCanvas | null {
  try {
    if (!transitionScratchCanvas) {
      if (typeof document !== 'undefined') {
        transitionScratchCanvas = document.createElement('canvas');
      } else if (typeof OffscreenCanvas !== 'undefined') {
        transitionScratchCanvas = new OffscreenCanvas(width, height);
      }
    }
    if (transitionScratchCanvas) {
      if (transitionScratchCanvas.width !== width) transitionScratchCanvas.width = width;
      if (transitionScratchCanvas.height !== height) transitionScratchCanvas.height = height;
    }
    return transitionScratchCanvas;
  } catch {
    return null;
  }
}

/**
 * Renders a frame using animated 3D Pixar-style or 2D Bangladeshi explainer scenes
 * paired with synced Bangla subtitles, real Bangladeshi places & AI Director effects.
 */
export function renderVideoFrame({
  ctx,
  width,
  height,
  elapsedSec,
  totalDurationSec,
  scenes,
  customImages,
  sentences,
  storySegments,
  title,
  aspectRatio,
  isTalking = true,
  voiceLevel,
  syncedActiveIndex,
  syncedLocalProgress,
  isPro = false,
  aiDirector = true,
  visualSeed,
  castRoster,
  styleMode = '3d_pixar',
}: VideoFrameRenderParams): void {
  const safeDuration = Math.max(1, totalDurationSec);
  const clampedTime = Math.max(0, Math.min(safeDuration, elapsedSec));
  const totalItems = Math.max(1, storySegments?.length || sentences.length || scenes.length);

  let activeIdx = 0;
  let localProgress = 0;

  if (typeof syncedActiveIndex === 'number') {
    activeIdx = Math.max(0, Math.min(totalItems - 1, syncedActiveIndex));
    localProgress = Math.max(0, Math.min(1, syncedLocalProgress ?? 0));
  } else if (totalItems > 1 && safeDuration >= 30) {
    const hookDuration = 5.5;
    if (clampedTime < hookDuration) {
      activeIdx = 0;
      localProgress = clampedTime / hookDuration;
    } else {
      const remainingTime = safeDuration - hookDuration;
      const remainingCount = totalItems - 1;
      const segDur = remainingTime / remainingCount;
      const offsetInRest = clampedTime - hookDuration;
      const rawIdx = Math.floor(offsetInRest / segDur);
      activeIdx = Math.min(totalItems - 1, 1 + rawIdx);
      localProgress = Math.min(1, (offsetInRest - rawIdx * segDur) / segDur);
    }
  } else {
    const segDur = safeDuration / totalItems;
    activeIdx = Math.min(totalItems - 1, Math.floor(clampedTime / segDur));
    localProgress = Math.min(1, (clampedTime - activeIdx * segDur) / segDur);
  }

  const activeSeg = storySegments?.[activeIdx];
  const activeSentence = sentences[activeIdx] || sentences[0];
  const activeEmotion: EmotionId = activeSentence?.emotion.id || 'neutral';
  const sceneSlotIdx = activeSeg
    ? activeSeg.sceneIndex % scenes.length
    : activeIdx % scenes.length;
  const activeCue = aiDirector
    ? activeSeg?.directorCue ||
      activeSentence?.directorCue || {
        camera: activeEmotion === 'sad' ? 'zoom_in' : activeEmotion === 'angry' ? 'shake' : 'pan_left',
        effect: activeEmotion === 'sad' ? 'tears' : activeEmotion === 'happy' ? 'sparkles' : 'none',
      }
    : undefined;

  ctx.clearRect(0, 0, width, height);

  const renderBackgroundForSegment = (
    targetCtx: CanvasRenderingContext2D,
    segIdx: number,
    segLocalProgress: number
  ) => {
    const seg = storySegments?.[segIdx];
    const sent = sentences[segIdx] || sentences[0];
    const emo: EmotionId = sent?.emotion.id || 'neutral';
    const slotIdx = seg ? seg.sceneIndex % scenes.length : segIdx % scenes.length;
    const cue = aiDirector
      ? seg?.directorCue ||
        sent?.directorCue || {
          camera: emo === 'sad' ? 'zoom_in' : emo === 'angry' ? 'shake' : 'pan_left',
          effect: emo === 'sad' ? 'tears' : emo === 'happy' ? 'sparkles' : 'none',
        }
      : undefined;

    const customImg = customImages[slotIdx];
    const pushed = applyAiDirectorPreTransform(
      targetCtx,
      width,
      height,
      cue,
      segLocalProgress,
      clampedTime
    );
    if (customImg && customImg.complete && customImg.naturalWidth > 0) {
      const zoom = 1.03 + segLocalProgress * 0.1;
      const panX = (segIdx % 2 === 0 ? 1 : -1) * (segLocalProgress - 0.5) * 30;
      drawCustomPhotoCover(targetCtx, customImg, width, height, zoom, panX);
    } else {
      drawCartoonScene(
        targetCtx,
        width,
        height,
        scenes[slotIdx]?.sceneIndex ?? slotIdx,
        clampedTime,
        emo,
        isTalking,
        {
          visualSeed: visualSeed ?? 101,
          localProgress: segLocalProgress,
          scriptText: sent?.text || '',
          voiceLevel,
          stageCast: cue?.stageCast,
          castRoster,
          styleMode,
          placeType: cue?.placeType,
          lightingMood: cue?.lightingMood,
          cameraAngle: cue?.cameraAngle,
          uniqueEffect: cue?.uniqueEffect,
          infoBox: cue?.infoBox,
          phase: seg?.phase,
        }
      );
    }
    if (pushed) {
      targetCtx.restore();
    }
  };

  renderBackgroundForSegment(ctx, activeIdx, localProgress);

  // True dual-scene optical transition when switching from one script segment to the next
  if (activeIdx > 0 && localProgress > 0 && localProgress < 0.16) {
    const scratch = getTransitionScratchCanvas(width, height);
    const scratchCtx = scratch?.getContext('2d') as CanvasRenderingContext2D | null;
    if (scratch && scratchCtx) {
      scratchCtx.clearRect(0, 0, width, height);
      renderBackgroundForSegment(scratchCtx, activeIdx - 1, 0.99);
      compositeCrossSceneTransition(ctx, scratch, width, height, localProgress, activeIdx);
    }
  }

  // Subtle bottom readability fade only behind subtitles — keep upper 70% crystal clear & bright!
  const bottomScrim = ctx.createLinearGradient(0, height * 0.68, 0, height);
  bottomScrim.addColorStop(0, 'rgba(7, 10, 15, 0)');
  bottomScrim.addColorStop(0.65, 'rgba(7, 10, 15, 0.56)');
  bottomScrim.addColorStop(1, 'rgba(7, 10, 15, 0.86)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, height * 0.68, width, height * 0.32);

  const isVertical = aspectRatio === '9:16' || aspectRatio === '4:5';
  const padX = isVertical ? 44 : 72;

  const prevSeg = activeIdx > 0 ? storySegments?.[activeIdx - 1] : undefined;
  const prevSentence = activeIdx > 0 ? sentences[activeIdx - 1] : undefined;
  const curPlace =
    activeCue?.placeType || inferRealPlaceFromScript(activeSentence?.text || '', activeIdx);
  const prevPlace =
    prevSeg?.directorCue?.placeType ||
    prevSentence?.directorCue?.placeType ||
    (prevSentence ? inferRealPlaceFromScript(prevSentence.text || '', activeIdx - 1) : curPlace);
  const changedChapterOrPlace =
    activeIdx > 0 &&
    (curPlace !== prevPlace || activeSeg?.phase !== prevSeg?.phase || activeIdx % 2 === 1);

  drawSceneTransitionRibbon(ctx, width, height, localProgress, activeIdx);
  drawScriptBeatTransitionCue(ctx, width, height, localProgress, activeIdx, {
    phase: activeSeg?.phase,
    placeType: curPlace,
    changedChapterOrPlace,
    isVertical,
  });

  // Karaoke Word-Highlight Glass Subtitle Box with smooth kinetic swap on script change
  if (activeSentence) {
    const fontSize = isVertical ? 34 : 30;
    ctx.font = `700 ${fontSize}px "Hind Siliguri", sans-serif`;
    const maxTextWidth = width - padX * 2 - 48;
    const subData = getSubtitlePageForTime(
      ctx,
      activeSentence.text,
      maxTextWidth,
      localProgress
    );

    const lineHeight = fontSize * 1.42;
    const boxPadY = 20;
    const boxHeight = subData.lines.length * lineHeight + boxPadY * 2 + 34;
    const bottomOffset = styleMode === '2d_explainer' ? (isVertical ? 112 : 66) : isVertical ? 94 : 48;
    const swapT =
      localProgress > 0 && localProgress < 0.1
        ? 1 - Math.pow(1 - localProgress / 0.1, 3)
        : 1;
    const boxY = height - boxHeight - bottomOffset + (1 - swapT) * 14;

    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * swapT;
    ctx.fillStyle = 'rgba(10, 13, 19, 0.88)';
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.52)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(padX, boxY, width - padX * 2, boxHeight, 20);
    ctx.fill();
    ctx.stroke();

    // Accent bar on left of subtitle box
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.roundRect(padX + 10, boxY + 18, 4, boxHeight - 36, 4);
    ctx.fill();

    ctx.fillStyle = '#34D399';
    ctx.font = `700 ${isVertical ? 19 : 18}px "Hind Siliguri", sans-serif`;
    ctx.fillText(
      `${activeSentence.emotion.emoji} ${activeSentence.emotion.label} · ${activeSentence.emotion.banglaLabel}`,
      padX + 26,
      boxY + 32
    );

    ctx.font = `700 ${fontSize}px "Hind Siliguri", sans-serif`;
    const activeWordTarget = Math.floor(localProgress * Math.max(1, subData.totalWords));

    subData.lines.forEach((line, lineIdx) => {
      const lineWords = line.split(/\s+/).filter(Boolean);
      const wordOffset = subData.lineWordOffsets[lineIdx] || 0;
      let cursorX = padX + 26;
      const baselineY = boxY + 34 + 42 + lineIdx * lineHeight;

      lineWords.forEach((w, wIdx) => {
        const globalWordIdx = wordOffset + wIdx;
        if (globalWordIdx === activeWordTarget && isTalking) {
          ctx.fillStyle = '#FDE047'; // bright gold for currently spoken word
        } else if (globalWordIdx < activeWordTarget) {
          ctx.fillStyle = '#A7F3D0'; // soft emerald for spoken words
        } else {
          ctx.fillStyle = '#F8FAFC'; // crisp white for upcoming words
        }

        const chunk = `${w} `;
        ctx.fillText(chunk, cursorX, baselineY);
        cursorX += ctx.measureText(chunk).width;
      });
    });
    ctx.restore();
  }

  const progressRatio = Math.min(1, clampedTime / safeDuration);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fillRect(0, height - 7, width, 7);
  ctx.fillStyle = '#10B981';
  ctx.fillRect(0, height - 7, width * progressRatio, 7);

  drawAiDirectorAndWatermarkOverlay({
    ctx,
    width,
    height,
    elapsedSec: clampedTime,
    cue: activeCue,
    isPro,
  });

  drawStyleBorders({
    ctx,
    width,
    height,
    styleMode,
    title,
  });
}

export function startAmbientMusic(
  audioCtx: AudioContext,
  destinationNode?: AudioNode,
  volume = 0.085,
  mood: StudioMusicMood = 'ambient'
): () => void {
  return startStudioMusicTrack(audioCtx, mood, destinationNode, volume);
}

export interface RecordVideoOptions {
  aspectRatio: VideoAspectRatio;
  durationSec: number;
  scenes: SceneImageSlot[];
  sentences: AnalyzedSentence[];
  storySegments?: StorySegment[];
  title: string;
  gender: VoiceGender;
  voiceRole?: VoiceCharacterRole;
  languageRegion?: string;
  musicMood?: StudioMusicMood;
  aiDirector?: boolean;
  isPro4K?: boolean;
  visualSeed?: number;
  castRoster?: CharacterAppearance[];
  styleMode?: VideoRenderStyle;
  perCharacterVoice?: boolean;
  customVoiceBlob?: Blob | null;
  apiKey: string;
  voiceProfile?: VoiceReferenceProfile | null;
  onProgress: (percent: number, currentSec: number, stageLabel?: string) => void;
  signal?: AbortSignal;
}

export async function recordVideoBlob(options: RecordVideoOptions): Promise<{
  blob: Blob;
  mimeType: string;
  extension: string;
  durationSec: number;
}> {
  const { width, height } = getCanvasDimensions(options.aspectRatio);
  const customImages = await loadCustomSceneImages(options.scenes);
  const musicMood: StudioMusicMood = options.musicMood || 'ambient';
  const isPro4K = Boolean(options.isPro4K);
  const aiDirector = options.aiDirector !== false;
  const styleMode: VideoRenderStyle = options.styleMode || '3d_pixar';
  const perCharacterVoice = options.perCharacterVoice !== false;

  const audioCtx = new AudioContext();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }
  const streamDest = audioCtx.createMediaStreamDestination();

  interface ScheduledVoiceClip extends MusicMixClip {
    index: number;
    envelope: Float32Array;
  }

  const scheduledClips: ScheduledVoiceClip[] = [];
  const activeSources: AudioBufferSourceNode[] = [];
  const effectiveGender = options.voiceProfile ? options.voiceProfile.gender : options.gender;

  let customVoiceTrack: {
    buffer: AudioBuffer;
    durationSec: number;
    envelope: Float32Array;
  } | null = null;

  if (options.customVoiceBlob) {
    try {
      options.onProgress(8, 0, 'আপনার নিজের ভয়েস ও লিপ-সিঙ্ক সেট করা হচ্ছে...');
      const decodedCustom = await decodeCustomUserVoiceForVideo(audioCtx, options.customVoiceBlob);
      customVoiceTrack = {
        buffer: decodedCustom.buffer,
        durationSec: decodedCustom.durationSec,
        envelope: new Float32Array(decodedCustom.envelope),
      };
    } catch {
      customVoiceTrack = null;
    }
  }

  if (customVoiceTrack) {
    // Map user's direct spoken voice 1:1 as primary spoken audio track while segments advance smoothly
    scheduledClips.push({
      index: 0,
      buffer: customVoiceTrack.buffer,
      envelope: customVoiceTrack.envelope,
      rate: 1,
      detuneCents: 0,
      volume: 1,
      isFallback: false,
      startSec: 0.25,
      endSec: 0.25 + customVoiceTrack.durationSec,
      sfx:
        options.sentences[0]?.directorCue?.sfx ||
        inferSceneSfx(
          options.sentences[0]?.text || '',
          inferRealPlaceFromScript(options.sentences[0]?.text || '', 0),
          inferLightingMood(
            options.sentences[0]?.text || '',
            options.sentences[0]?.emotion.id || 'neutral',
            inferRealPlaceFromScript(options.sentences[0]?.text || '', 0)
          )
        ),
    });
  } else if (options.sentences.length > 0) {
    const useCloud = hasValidCloudApiKey(options.apiKey);
    const effectiveKey = useCloud ? getEffectiveApiKey(options.apiKey) : '';
    const count = options.sentences.length;

    interface PreparedClipData {
      buffer: AudioBuffer;
      rate: number;
      detuneCents: number;
      volume: number;
      isFallback: boolean;
      sfx: AnyMixSfxType;
    }

    const prepared = new Array<PreparedClipData>(count);
    let completedCount = 0;
    let nextIdx = 0;

    const synthWorker = async () => {
      while (nextIdx < count) {
        const i = nextIdx++;
        if (options.signal?.aborted) {
          throw new Error('ভিডিও তৈরি বাতিল করা হয়েছে।');
        }
        const s = options.sentences[i];
        const segRole = perCharacterVoice
          ? inferSegmentVoiceRole(s, options.voiceRole || (effectiveGender === 'female' ? 'female' : 'male'))
          : options.voiceRole;
        const segGender: VoiceGender =
          segRole === 'female' ? 'female' : segRole === 'male' || segRole === 'elder' ? 'male' : effectiveGender;

        let rawBytes: Uint8Array | null = null;
        let clipIsCloud = useCloud;
        let clipIsFallback = false;

        if (useCloud) {
          try {
            rawBytes = await synthesizeSentenceWithGoogleCloud(
              s,
              segGender,
              effectiveKey,
              options.signal
            );
          } catch {
            clipIsCloud = false;
          }
        }

        if (!rawBytes) {
          const synthesized = await synthesizeSentenceWithGemini(
            s,
            segGender,
            options.signal,
            options.voiceProfile,
            segRole,
            options.languageRegion
          );
          rawBytes = synthesized.bytes;
          clipIsFallback = synthesized.isFallback;
        }

        const decoded = await audioCtx.decodeAudioData(rawBytes.buffer.slice(0) as ArrayBuffer);
        const tuning = clipIsCloud
          ? { rate: 1.0, detuneCents: 0 }
          : getVoicePlaybackTuning(
              s,
              segGender,
              clipIsFallback,
              options.voiceProfile,
              segRole
            );

        const place = s.directorCue?.placeType || inferRealPlaceFromScript(s.text, i);
        const light = s.directorCue?.lightingMood || inferLightingMood(s.text, s.emotion.id, place);
        const sceneSfx: AnyMixSfxType =
          s.directorCue?.sfx || inferSceneSfx(s.text, place, light);

        prepared[i] = {
          buffer: decoded,
          rate: tuning.rate,
          detuneCents: tuning.detuneCents,
          volume: Math.max(0.15, Math.min(1, s.effectiveVolume)),
          isFallback: clipIsFallback,
          sfx: sceneSfx,
        };

        completedCount += 1;
        options.onProgress(
          Math.round((completedCount / count) * 20),
          0,
          `ভয়েস ও সাউন্ড তৈরি হচ্ছে (${completedCount}/${count})...`
        );
      }
    };

    try {
      await Promise.all([synthWorker(), synthWorker(), synthWorker(), synthWorker()]);
    } catch (err) {
      void audioCtx.close();
      throw err;
    }

    let cursorSec = 0.25;
    for (let i = 0; i < count; i++) {
      const p = prepared[i];
      const totalPlayFactor = Math.max(0.4, p.rate * Math.pow(2, p.detuneCents / 1200));
      const clipDuration = p.buffer.duration / totalPlayFactor;

      scheduledClips.push({
        index: i,
        buffer: p.buffer,
        envelope: computeAudioEnvelope(p.buffer, 30),
        rate: p.rate,
        detuneCents: p.detuneCents,
        volume: p.volume,
        isFallback: p.isFallback,
        startSec: cursorSec,
        endSec: cursorSec + clipDuration,
        sfx: p.sfx,
      });

      cursorSec += clipDuration + 0.35;
    }
  }

  const effectiveDurationSec =
    scheduledClips.length > 0
      ? Math.max(2, scheduledClips[scheduledClips.length - 1].endSec + 0.8)
      : options.durationSec;

  const getSyncStateAt = (elapsedSec: number): {
    syncedActiveIndex?: number;
    syncedLocalProgress?: number;
    isTalking: boolean;
    voiceLevel: number;
  } => {
    if (customVoiceTrack && scheduledClips.length === 1) {
      const clip = scheduledClips[0];
      const span = Math.max(0.5, clip.endSec - clip.startSec);
      const trackProg = Math.max(0, Math.min(1, (elapsedSec - clip.startSec) / span));
      const sentCount = Math.max(1, options.sentences.length);
      const activeIdx = Math.min(sentCount - 1, Math.floor(trackProg * sentCount));
      const segLocal = (trackProg * sentCount) - activeIdx;
      const lvl = sampleVoiceLevel(clip.envelope, trackProg, elapsedSec >= clip.startSec && elapsedSec <= clip.endSec, elapsedSec);
      return {
        syncedActiveIndex: activeIdx,
        syncedLocalProgress: Math.max(0, Math.min(1, segLocal)),
        isTalking: lvl > 0.14 && elapsedSec >= clip.startSec && elapsedSec <= clip.endSec,
        voiceLevel: lvl,
      };
    }

    if (scheduledClips.length === 0) {
      return {
        isTalking: true,
        voiceLevel: sampleVoiceLevel(null, 0, true, elapsedSec),
      };
    }
    if (elapsedSec < scheduledClips[0].startSec) {
      return {
        syncedActiveIndex: 0,
        syncedLocalProgress: 0,
        isTalking: false,
        voiceLevel: sampleVoiceLevel(null, 0, false, elapsedSec),
      };
    }
    for (let i = 0; i < scheduledClips.length; i++) {
      const clip = scheduledClips[i];
      if (elapsedSec >= clip.startSec && elapsedSec <= clip.endSec) {
        const span = Math.max(0.05, clip.endSec - clip.startSec);
        const prog = Math.min(1, (elapsedSec - clip.startSec) / span);
        return {
          syncedActiveIndex: clip.index,
          syncedLocalProgress: prog,
          isTalking: true,
          voiceLevel: sampleVoiceLevel(clip.envelope, prog, true, elapsedSec),
        };
      }
      const nextClip = scheduledClips[i + 1];
      if (nextClip && elapsedSec > clip.endSec && elapsedSec < nextClip.startSec) {
        return {
          syncedActiveIndex: nextClip.index,
          syncedLocalProgress: 0,
          isTalking: false,
          voiceLevel: sampleVoiceLevel(null, 0, false, elapsedSec),
        };
      }
    }
    const lastClip = scheduledClips[scheduledClips.length - 1];
    return {
      syncedActiveIndex: lastClip.index,
      syncedLocalProgress: 1,
      isTalking: false,
      voiceLevel: sampleVoiceLevel(null, 1, false, elapsedSec),
    };
  };

  // Try ultra-fast offline WebCodecs MP4 export first (< 1 minute even for 4K / 3-min videos!)
  try {
    const fastResult = await exportVideoWithFastWebCodecs({
      logicalWidth: width,
      logicalHeight: height,
      totalDurationSec: effectiveDurationSec,
      clips: scheduledClips,
      musicMood,
      isPro4K,
      signal: options.signal,
      onProgress: options.onProgress,
      playClipSfx: (ctx, clip, dest) => {
        playNaturalSceneSfx(ctx, clip.sfx, clip.startSec, Math.max(0.5, clip.endSec - clip.startSec), dest);
      },
      renderLogicalFrame: (ctx, elapsedSec) => {
        const sync = getSyncStateAt(elapsedSec);
        renderVideoFrame({
          ctx,
          width,
          height,
          elapsedSec,
          totalDurationSec: effectiveDurationSec,
          scenes: options.scenes,
          customImages,
          sentences: options.sentences,
          storySegments: options.storySegments,
          title: options.title,
          aspectRatio: options.aspectRatio,
          isTalking: sync.isTalking,
          voiceLevel: sync.voiceLevel,
          syncedActiveIndex: sync.syncedActiveIndex,
          syncedLocalProgress: sync.syncedLocalProgress,
          isPro: isPro4K,
          aiDirector,
          visualSeed: options.visualSeed,
          castRoster: options.castRoster,
          styleMode,
        });
      },
    });
    if (fastResult) {
      void audioCtx.close();
      return fastResult;
    }
  } catch (fastErr) {
    if (
      fastErr instanceof Error &&
      fastErr.message.includes('বাতিল')
    ) {
      void audioCtx.close();
      throw fastErr;
    }
    // Fall back transparently to MediaRecorder below
  }

  const canvasScale = isPro4K ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = width * canvasScale;
  canvas.height = height * canvasScale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    void audioCtx.close();
    throw new Error('ভিডিও ক্যানভাস চালু করা যায়নি।');
  }

  const stopMusic = startStudioMusicTrack(audioCtx, musicMood, streamDest, 0.08);

  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...streamDest.stream.getAudioTracks(),
  ]);

  const preferredTypes = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime =
    preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || 'video/webm';
  const isMp4 = selectedMime.includes('mp4');
  const extension = isMp4 ? 'mp4' : 'webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 1_400_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) {
      chunks.push(e.data);
    }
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
    let aborted = false;
    let lastRenderPerf = 0;
    const startTime = performance.now();

    const cleanup = () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(backupTimer);
      stopMusic();
      for (const src of activeSources) {
        try {
          src.stop();
        } catch {
          // ignore
        }
      }
      combinedStream.getTracks().forEach((t) => t.stop());
      void audioCtx.close();
      if (wakeLock?.release) {
        void wakeLock.release().catch(() => {});
        wakeLock = null;
      }
    };

    if (options.signal) {
      options.signal.addEventListener('abort', () => {
        aborted = true;
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
        cleanup();
        reject(new Error('ভিডিও তৈরি বাতিল করা হয়েছে।'));
      });
    }

    recorder.onstop = () => {
      if (aborted) return;
      void (async () => {
        try {
          const rawBlob = new Blob(chunks, { type: selectedMime });
          const finalBlob = isMp4
            ? rawBlob
            : await fixWebmDuration(rawBlob, Math.round((effectiveDurationSec + 0.35) * 1000));
          cleanup();
          resolve({
            blob: finalBlob,
            mimeType: selectedMime,
            extension,
            durationSec: Math.round(effectiveDurationSec),
          });
        } catch (err) {
          cleanup();
          reject(err instanceof Error ? err : new Error('ভিডিও সেভ করা যায়নি।'));
        }
      })();
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error('ভিডিও রেকর্ড করতে সমস্যা হয়েছে।'));
    };

    // Use un-sliced recording for MP4 so browser writes complete duration header; 1000ms chunks + WebM EBML duration fix for WebM
    if (isMp4) {
      recorder.start();
    } else {
      recorder.start(1000);
    }

    const audioBaseTime = audioCtx.currentTime;
    for (const clip of scheduledClips) {
      const src = audioCtx.createBufferSource();
      src.buffer = clip.buffer;
      src.playbackRate.value = clip.rate;
      if (clip.detuneCents !== 0) {
        src.detune.value = clip.detuneCents;
      }

      connectVoiceMasterChain(audioCtx, src, streamDest, clip.volume, clip.isFallback);
      src.start(audioBaseTime + clip.startSec);
      activeSources.push(src);

      if (clip.sfx && clip.sfx !== 'none') {
        playNaturalSceneSfx(
          audioCtx,
          clip.sfx,
          audioBaseTime + clip.startSec,
          Math.max(0.5, clip.endSec - clip.startSec),
          streamDest
        );
      }
    }

    const getSyncState = (elapsedSec: number): {
      syncedActiveIndex?: number;
      syncedLocalProgress?: number;
      isTalking: boolean;
      voiceLevel: number;
    } => {
      if (scheduledClips.length === 0) {
        return {
          isTalking: true,
          voiceLevel: sampleVoiceLevel(null, 0, true, elapsedSec),
        };
      }

      if (elapsedSec < scheduledClips[0].startSec) {
        return {
          syncedActiveIndex: 0,
          syncedLocalProgress: 0,
          isTalking: false,
          voiceLevel: sampleVoiceLevel(null, 0, false, elapsedSec),
        };
      }

      for (let i = 0; i < scheduledClips.length; i++) {
        const clip = scheduledClips[i];
        if (elapsedSec >= clip.startSec && elapsedSec <= clip.endSec) {
          const span = Math.max(0.05, clip.endSec - clip.startSec);
          const prog = Math.min(1, (elapsedSec - clip.startSec) / span);
          return {
            syncedActiveIndex: clip.index,
            syncedLocalProgress: prog,
            isTalking: true,
            voiceLevel: sampleVoiceLevel(clip.envelope, prog, true, elapsedSec),
          };
        }
        const nextClip = scheduledClips[i + 1];
        if (nextClip && elapsedSec > clip.endSec && elapsedSec < nextClip.startSec) {
          return {
            syncedActiveIndex: nextClip.index,
            syncedLocalProgress: 0,
            isTalking: false,
            voiceLevel: sampleVoiceLevel(null, 0, false, elapsedSec),
          };
        }
      }

      const lastClip = scheduledClips[scheduledClips.length - 1];
      return {
        syncedActiveIndex: lastClip.index,
        syncedLocalProgress: 1,
        isTalking: false,
        voiceLevel: sampleVoiceLevel(null, 1, false, elapsedSec),
      };
    };

    const stopAtTargetEnd = () => {
      if (stopping || aborted) return;
      stopping = true;
      window.cancelAnimationFrame(rafId);
      window.clearInterval(backupTimer);
      try {
        if (recorder.state === 'recording') {
          recorder.requestData();
        }
      } catch {
        // ignore requestData errors
      }
      window.setTimeout(() => {
        if (!aborted && recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // ignore
          }
        }
      }, 220);
    };

    const renderStep = (fromBackup = false) => {
      if (stopping || aborted) return;
      const nowPerf = performance.now();
      if (fromBackup && nowPerf - lastRenderPerf < 75) return;
      lastRenderPerf = nowPerf;

      const audioElapsed = Math.max(0, audioCtx.currentTime - audioBaseTime);
      const wallElapsed = (nowPerf - startTime) / 1000;
      const elapsedSec = audioElapsed > 0.02 ? audioElapsed : wallElapsed;
      const sync = customVoiceTrack
        ? getSyncStateAt(elapsedSec)
        : getSyncState(elapsedSec);

      ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
      renderVideoFrame({
        ctx,
        width,
        height,
        elapsedSec,
        totalDurationSec: effectiveDurationSec,
        scenes: options.scenes,
        customImages,
        sentences: options.sentences,
        storySegments: options.storySegments,
        title: options.title,
        aspectRatio: options.aspectRatio,
        isTalking: sync.isTalking,
        voiceLevel: sync.voiceLevel,
        syncedActiveIndex: sync.syncedActiveIndex,
        syncedLocalProgress: sync.syncedLocalProgress,
        isPro: isPro4K,
        aiDirector,
        visualSeed: options.visualSeed,
        castRoster: options.castRoster,
        styleMode,
      });

      const pct = Math.min(99, 15 + Math.round((elapsedSec / effectiveDurationSec) * 84));
      options.onProgress(
        pct,
        Math.min(Math.ceil(effectiveDurationSec), Math.floor(elapsedSec)),
        'প্রো HD ভিডিও রেন্ডার হচ্ছে...'
      );

      if (elapsedSec >= effectiveDurationSec + 0.35) {
        options.onProgress(
          100,
          Math.ceil(effectiveDurationSec),
          'ফাইনাল ভিডিও ফাইল প্রস্তুত হচ্ছে...'
        );
        stopAtTargetEnd();
      }
    };

    const rafLoop = () => {
      if (stopping || aborted) return;
      renderStep(false);
      if (!stopping && !aborted) {
        rafId = window.requestAnimationFrame(rafLoop);
      }
    };

    backupTimer = window.setInterval(() => renderStep(true), 100);
    rafLoop();
  });
}
