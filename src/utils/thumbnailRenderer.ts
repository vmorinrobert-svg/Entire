import type { EmotionId } from '../types/voice';
import { drawCartoonCharacter } from './cartoonRenderer';

export interface ThumbnailRenderOptions {
  headline: string;
  subTitle: string;
  modeLabel: string;
  priceTag?: string;
  productImage?: HTMLImageElement | null;
  dualCharacters?: boolean;
  emotion?: EmotionId;
}

export function renderAutoThumbnailCanvas(
  canvas: HTMLCanvasElement,
  options: ThumbnailRenderOptions
): string {
  const width = 1280;
  const height = 720;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Dramatic studio backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0D131F');
  bg.addColorStop(0.55, '#111F2D');
  bg.addColorStop(1, '#081410');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Diagonal dramatic glow
  const glow = ctx.createRadialGradient(width * 0.72, height * 0.48, 30, width * 0.72, height * 0.48, 520);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.36)');
  glow.addColorStop(0.5, 'rgba(245, 158, 11, 0.16)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Subtle frame accent
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // Right-side visual: Product photo OR 2D cartoon characters
  if (
    options.productImage &&
    options.productImage.complete &&
    options.productImage.naturalWidth > 0
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(width * 0.57, 74, width * 0.38, height - 148, 28);
    ctx.clip();

    const img = options.productImage;
    const boxW = width * 0.38;
    const boxH = height - 148;
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const boxRatio = boxW / boxH;
    let drawW = boxW;
    let drawH = boxH;
    if (imgRatio > boxRatio) {
      drawH = boxH;
      drawW = drawH * imgRatio;
    } else {
      drawW = boxW;
      drawH = drawW / imgRatio;
    }
    ctx.drawImage(
      img,
      width * 0.57 + (boxW - drawW) / 2,
      74 + (boxH - drawH) / 2,
      drawW,
      drawH
    );
    ctx.restore();

    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(width * 0.57, 74, width * 0.38, height - 148, 28);
    ctx.stroke();

    if (options.priceTag) {
      ctx.save();
      ctx.translate(width * 0.62, 118);
      ctx.rotate(-0.08);
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.roundRect(0, 0, 240, 74, 18);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 34px "Hind Siliguri", sans-serif';
      ctx.fillText(options.priceTag.slice(0, 14), 22, 49);
      ctx.restore();
    }
  } else if (options.dualCharacters) {
    drawCartoonCharacter(ctx, {
      x: width * 0.68,
      y: height * 0.57,
      scale: 1.55,
      emotion: options.emotion || 'angry',
      time: 0.4,
      isTalking: true,
      action: 'cheer',
      shirtColor: '#2563EB',
      hairStyle: 'boy',
    });
    drawCartoonCharacter(ctx, {
      x: width * 0.85,
      y: height * 0.57,
      scale: 1.55,
      emotion: options.emotion === 'sad' ? 'sad' : 'happy',
      time: 1.2,
      isTalking: true,
      action: 'wave',
      shirtColor: '#DB2777',
      hairStyle: 'girl',
    });
  } else {
    drawCartoonCharacter(ctx, {
      x: width * 0.78,
      y: height * 0.56,
      scale: 1.9,
      emotion: options.emotion || 'happy',
      time: 0.5,
      isTalking: true,
      action: 'wave',
      shirtColor: '#D97757',
      hairStyle: 'boy',
      hasScarf: true,
    });
  }

  // Left-side giant bold Bangla headline block
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.roundRect(56, 68, 340, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#04130D';
  ctx.font = '700 26px "Hind Siliguri", sans-serif';
  ctx.fillText(options.modeLabel.slice(0, 26), 78, 103);

  const headline = (options.headline || 'শেষ পর্যন্ত দেখুন 🔥').trim();
  const words = headline.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  ctx.font = '700 76px "Hind Siliguri", sans-serif';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > 620 && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);

  const displayLines = lines.slice(0, 3);
  let yCursor = 232;
  displayLines.forEach((line, idx) => {
    ctx.save();
    ctx.font = '700 76px "Hind Siliguri", sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#04070D';
    ctx.strokeText(line, 56, yCursor);
    ctx.fillStyle = idx === 0 ? '#FDE047' : '#FFFFFF';
    ctx.fillText(line, 56, yCursor);
    ctx.restore();
    yCursor += 92;
  });

  // Bottom callout strip
  const sub = (options.subTitle || 'Entire Creator Studio').slice(0, 48);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.beginPath();
  ctx.roundRect(56, height - 134, 620, 74, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '600 28px "Hind Siliguri", sans-serif';
  ctx.fillText(sub, 80, height - 86);

  return canvas.toDataURL('image/png');
}
