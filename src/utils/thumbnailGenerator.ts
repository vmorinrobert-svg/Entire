import type {
  CharacterAppearance,
  RealPlaceType,
  VideoRenderStyle,
} from '../types/voice';
import {
  createVideoCharacterRoster,
  drawCartoonCharacter,
} from './cartoonRenderer';
import {
  drawRealBangladeshPlace,
  inferRealPlaceFromScript,
} from './cinemaPlacesAndEffects';

export interface GeneratedThumbnailOption {
  id: string;
  label: string;
  angleTitle: string;
  dataUrl: string;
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

/**
 * Automatically generates 3 viral high-CTR 1280x720 thumbnails using the locked
 * video cast roster and matched Bangladeshi location backdrop.
 */
export function generateThreeVideoThumbnails(params: {
  title: string;
  topic: string;
  visualSeed?: number;
  castRoster?: CharacterAppearance[];
  styleMode?: VideoRenderStyle;
}): GeneratedThumbnailOption[] {
  const {
    title,
    topic,
    visualSeed = 101,
    castRoster,
    styleMode = '3d_pixar',
  } = params;

  const roster =
    castRoster && castRoster.length > 0
      ? castRoster
      : createVideoCharacterRoster(visualSeed);
  const hero = roster[0];
  const motherOrGirl = roster[1] || hero;
  const villain = roster[5] || roster[2] || hero;
  const placeType: RealPlaceType = inferRealPlaceFromScript(
    `${title} ${topic}`,
    0
  );

  const cleanHeadline =
    title
      .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
      .trim()
      .slice(0, 44) || 'অবিশ্বাস্য সত্য গল্প!';

  const configs: Array<{
    id: string;
    label: string;
    angleTitle: string;
    badge: string;
    renderVariant: 'emotion_closeup' | 'conflict_split' | 'family_twist';
  }> = [
    {
      id: 'thumb-emotion',
      label: 'অপশন ১ · আবেগ ও রহস্য',
      angleTitle: 'ক্লোজ-আপ ড্রামা',
      badge: '😱 শেষের টুইস্ট দেখুন!',
      renderVariant: 'emotion_closeup',
    },
    {
      id: 'thumb-conflict',
      label: 'অপশন ২ · দুই পক্ষের সংঘাত',
      angleTitle: 'সত্য বনাম মিথ্যা',
      badge: '⚡ বিশ্বাস করলে ঠকবেন!',
      renderVariant: 'conflict_split',
    },
    {
      id: 'thumb-family',
      label: 'অপশন ৩ · পরিবার ও সফলতা',
      angleTitle: 'ভাইরাল ফ্যামিলি স্টোরি',
      badge: '🏆 হৃদয় ছুঁয়ে যাওয়া গল্প',
      renderVariant: 'family_twist',
    },
  ];

  return configs.map((cfg) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        id: cfg.id,
        label: cfg.label,
        angleTitle: cfg.angleTitle,
        dataUrl: '',
      };
    }

    const w = 1280;
    const h = 720;

    drawRealBangladeshPlace({
      ctx,
      width: w,
      height: h,
      placeType,
      lightingMood:
        cfg.renderVariant === 'conflict_split'
          ? 'night'
          : cfg.renderVariant === 'family_twist'
            ? 'golden_hour'
            : 'day',
      styleMode,
      time: 1.8,
      visualSeed,
    });

    // Dramatic cinema vignette for text legibility
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, 'rgba(9, 13, 22, 0.85)');
    grad.addColorStop(0.58, 'rgba(9, 13, 22, 0.35)');
    grad.addColorStop(1, 'rgba(9, 13, 22, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (cfg.renderVariant === 'emotion_closeup') {
      drawCartoonCharacter(ctx, {
        x: w * 0.76,
        y: h * 0.64,
        scale: 1.95,
        emotion: 'sad',
        time: 1.4,
        isTalking: true,
        action: 'cry',
        shirtColor: hero.shirtColor,
        pantsColor: hero.pantsColor,
        accentColor: hero.accentColor,
        skinColor: hero.skinColor,
        hairColor: hero.hairColor,
        eyeColor: hero.eyeColor,
        molePosition: hero.molePosition,
        hairStyle: hero.hairStyle,
        outfitStyle: hero.outfitStyle,
        styleMode,
        facing: -1,
        lookAtX: w * 0.3,
      });
    } else if (cfg.renderVariant === 'conflict_split') {
      // Split gold lightning divider
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(w * 0.68, 24);
      ctx.lineTo(w * 0.62, h * 0.5);
      ctx.lineTo(w * 0.67, h - 24);
      ctx.stroke();

      drawCartoonCharacter(ctx, {
        x: w * 0.52,
        y: h * 0.65,
        scale: 1.48,
        emotion: 'angry',
        time: 2.1,
        isTalking: true,
        action: 'argue',
        shirtColor: hero.shirtColor,
        pantsColor: hero.pantsColor,
        accentColor: hero.accentColor,
        skinColor: hero.skinColor,
        hairColor: hero.hairColor,
        eyeColor: hero.eyeColor,
        molePosition: hero.molePosition,
        hairStyle: hero.hairStyle,
        outfitStyle: hero.outfitStyle,
        styleMode,
        facing: 1,
        lookAtX: w * 0.84,
      });
      drawCartoonCharacter(ctx, {
        x: w * 0.84,
        y: h * 0.65,
        scale: 1.48,
        emotion: 'angry',
        time: 2.7,
        isTalking: false,
        action: 'point',
        shirtColor: villain.shirtColor,
        pantsColor: villain.pantsColor,
        accentColor: villain.accentColor,
        skinColor: villain.skinColor,
        hairColor: villain.hairColor,
        eyeColor: villain.eyeColor,
        molePosition: villain.molePosition,
        hairStyle: villain.hairStyle,
        outfitStyle: villain.outfitStyle,
        beard: villain.beard,
        glasses: villain.glasses,
        styleMode,
        facing: -1,
        lookAtX: w * 0.52,
      });
    } else {
      drawCartoonCharacter(ctx, {
        x: w * 0.62,
        y: h * 0.66,
        scale: 1.45,
        emotion: 'happy',
        time: 1.2,
        isTalking: false,
        action: 'hug',
        shirtColor: motherOrGirl.shirtColor,
        pantsColor: motherOrGirl.pantsColor,
        accentColor: motherOrGirl.accentColor,
        skinColor: motherOrGirl.skinColor,
        hairColor: motherOrGirl.hairColor,
        eyeColor: motherOrGirl.eyeColor,
        hairStyle: motherOrGirl.hairStyle,
        outfitStyle: motherOrGirl.outfitStyle,
        styleMode,
        facing: 1,
        lookAtX: w * 0.82,
      });
      drawCartoonCharacter(ctx, {
        x: w * 0.82,
        y: h * 0.65,
        scale: 1.5,
        emotion: 'happy',
        time: 1.8,
        isTalking: true,
        action: 'cheer',
        shirtColor: hero.shirtColor,
        pantsColor: hero.pantsColor,
        accentColor: hero.accentColor,
        skinColor: hero.skinColor,
        hairColor: hero.hairColor,
        eyeColor: hero.eyeColor,
        molePosition: hero.molePosition,
        hairStyle: hero.hairStyle,
        outfitStyle: hero.outfitStyle,
        styleMode,
        facing: -1,
        lookAtX: w * 0.62,
      });
    }

    // Left High-CTR Typography Block (Entirebazar Teal #0FA47A + Gold #F59E0B + White)
    ctx.fillStyle = '#0FA47A';
    drawRoundedRect(ctx, 56, 78, 360, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 24px "Hind Siliguri", sans-serif';
    ctx.fillText(cfg.badge, 76, 113);

    // Big Bold Bangla Title across 2 lines
    const words = cleanHeadline.split(/\s+/);
    const mid = Math.ceil(words.length / 2);
    const line1 = words.slice(0, mid).join(' ');
    const line2 = words.slice(mid).join(' ');

    ctx.font = '800 56px "Hind Siliguri", sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#090D16';
    ctx.strokeText(line1, 56, 250);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(line1, 56, 250);

    if (line2) {
      ctx.strokeText(line2, 56, 326);
      ctx.fillStyle = '#FDE047';
      ctx.fillText(line2, 56, 326);
    }

    // Bottom Brand Strip
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    drawRoundedRect(ctx, 56, h - 108, 430, 56, 14);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#FDE047';
    ctx.font = '700 22px "Hind Siliguri", sans-serif';
    ctx.fillText('Entire Creator · 3D/2D সিনেমা কোয়ালিটি', 78, h - 72);

    return {
      id: cfg.id,
      label: cfg.label,
      angleTitle: cfg.angleTitle,
      dataUrl: canvas.toDataURL('image/png'),
    };
  });
}
