import type { EmotionId } from '../types/voice';

const INK = '#191E28';

export interface CharacterPose {
  x: number;
  y: number;
  scale: number;
  emotion: EmotionId;
  time: number;
  isTalking: boolean;
  action: 'idle' | 'walk' | 'wave' | 'sit' | 'write' | 'cheer';
  shirtColor: string;
  pantsColor?: string;
  skinColor?: string;
  hairStyle?: 'boy' | 'mother' | 'host' | 'girl';
  hasBag?: boolean;
  hasHeadphones?: boolean;
  hasScarf?: boolean;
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
 * Draws an expressive, Claude-style 2D flat editorial cartoon character
 * with blinking eyes, animated talking mouth, breathing, and articulated limbs.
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
    skinColor = '#E7A97C',
    hairStyle = 'boy',
    hasBag = false,
    hasHeadphones = false,
    hasScarf = false,
  } = pose;

  const breath = Math.sin(time * 3.2) * 2.5;
  const walkCycle = action === 'walk' ? Math.sin(time * 6.5) : 0;
  const walkBob = action === 'walk' ? Math.abs(Math.sin(time * 6.5)) * -6 : 0;
  const cheerBounce = action === 'cheer' ? Math.abs(Math.sin(time * 5)) * -10 : 0;
  const isBlinking = time % 3.4 > 3.24;

  ctx.save();
  ctx.translate(x, y + walkBob + cheerBounce);
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Ground shadow
  ctx.fillStyle = 'rgba(10, 14, 22, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 132 - walkBob * 0.5, 44, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // --- LEGS ---
  if (action !== 'sit') {
    const leftLegAngle = action === 'walk' ? walkCycle * 0.48 : 0.04;
    const rightLegAngle = action === 'walk' ? -walkCycle * 0.48 : -0.04;

    const drawLeg = (hipX: number, angle: number) => {
      ctx.save();
      ctx.translate(hipX, 62);
      ctx.rotate(angle);
      ctx.fillStyle = hairStyle === 'mother' ? '#B85D43' : pantsColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      drawRoundedRect(ctx, -11, 0, 22, 62, 10);
      ctx.fill();
      ctx.stroke();

      // Shoe / sandal
      ctx.fillStyle = '#1E2430';
      drawRoundedRect(ctx, -12, 56, 28, 12, 6);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    drawLeg(-15, leftLegAngle);
    drawLeg(15, rightLegAngle);
  }

  // --- BACK ARM ---
  ctx.save();
  const backArmAngle =
    action === 'walk'
      ? -walkCycle * 0.5
      : action === 'cheer'
        ? -2.3 + Math.sin(time * 7) * 0.2
        : action === 'write'
          ? -0.55 + Math.sin(time * 9) * 0.12
          : Math.sin(time * 2.2) * 0.08 + 0.25;
  ctx.translate(-30, -8 + breath * 0.5);
  ctx.rotate(backArmAngle);
  ctx.fillStyle = shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, -9, 0, 18, 56, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, 58, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // --- TORSO ---
  ctx.save();
  ctx.translate(0, breath * 0.5);
  ctx.fillStyle = shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.8;
  drawRoundedRect(ctx, -34, -18, 68, 86, 22);
  ctx.fill();
  ctx.stroke();

  // Saree drape / dupatta for mother or girl, else clean collar
  if (hairStyle === 'mother' || hairStyle === 'girl') {
    ctx.fillStyle = hairStyle === 'girl' ? '#F472B6' : '#E07A5F';
    ctx.beginPath();
    ctx.moveTo(-32, -16);
    ctx.quadraticCurveTo(8, 15, 32, 64);
    ctx.lineTo(-32, 64);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Clean collar V-detail
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.moveTo(-12, -18);
    ctx.lineTo(0, -4);
    ctx.lineTo(12, -18);
    ctx.closePath();
    ctx.fill();
  }

  // Fluttering scarf if victory scene
  if (hasScarf) {
    const wave = Math.sin(time * 5.5) * 8;
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(14, -14);
    ctx.quadraticCurveTo(46, -24 + wave, 68, -10 - wave * 0.6);
    ctx.quadraticCurveTo(48, 2 + wave * 0.5, 16, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Shoulder bag if struggle scene
  if (hasBag) {
    ctx.strokeStyle = '#6B4F3B';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-22, -16);
    ctx.lineTo(24, 44);
    ctx.stroke();

    ctx.fillStyle = '#8B5E3C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    drawRoundedRect(ctx, 12, 34, 30, 34, 8);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // --- FRONT ARM (natural expressive storytelling gesture while talking) ---
  ctx.save();
  const talkGesture = isTalking ? Math.sin(time * 5.2) * 0.16 : 0;
  let frontArmAngle = -0.25 - Math.sin(time * 2.2) * 0.08 + talkGesture;
  if (action === 'walk') frontArmAngle = walkCycle * 0.5;
  if (action === 'wave') frontArmAngle = -2.25 + Math.sin(time * 7.5) * 0.35;
  if (action === 'cheer') frontArmAngle = 2.35 - Math.sin(time * 7) * 0.2;
  if (action === 'write') frontArmAngle = 0.6 + Math.sin(time * 11) * 0.14;

  ctx.translate(30, -8 + breath * 0.5);
  ctx.rotate(frontArmAngle);
  ctx.fillStyle = shirtColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, -9, 0, 18, 56, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, 58, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // --- HEAD & FACE ---
  const headTilt =
    emotion === 'sad'
      ? 0.08
      : isTalking
        ? Math.sin(time * 4.5) * 0.04
        : Math.sin(time * 1.8) * 0.02;

  ctx.save();
  ctx.translate(0, -54 + breath * 0.7);
  ctx.rotate(headTilt);

  // Neck
  ctx.fillStyle = skinColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, -10, 20, 20, 20, 6);
  ctx.fill();
  ctx.stroke();

  // Voice aura halo when character is speaking
  if (isTalking) {
    const pulse = 43 + Math.abs(Math.sin(time * 11)) * 9;
    ctx.strokeStyle =
      emotion === 'angry'
        ? 'rgba(248, 113, 113, 0.36)'
        : emotion === 'sad'
          ? 'rgba(56, 189, 248, 0.36)'
          : 'rgba(16, 185, 129, 0.38)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Ears
  ctx.beginPath();
  ctx.arc(-33, 2, 8, 0, Math.PI * 2);
  ctx.arc(33, 2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head circle (warm Claude-cartoon proportion with soft rim highlight)
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.ellipse(-10, -14, 14, 8, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  if (hairStyle === 'mother') {
    ctx.fillStyle = '#CBD5E1'; // gentle silver-gray hair
    ctx.beginPath();
    ctx.arc(0, -6, 35, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.stroke();
    // Hair bun at back
    ctx.beginPath();
    ctx.arc(-28, -22, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Saree head veil
    ctx.fillStyle = '#E07A5F';
    ctx.beginPath();
    ctx.arc(0, -4, 38, Math.PI * 1.05, Math.PI * 1.95);
    ctx.lineTo(34, 24);
    ctx.quadraticCurveTo(0, -18, -34, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hairStyle === 'girl') {
    ctx.fillStyle = '#1E1B24';
    // Flowing side locks
    ctx.beginPath();
    ctx.arc(-28, 18, 13, 0, Math.PI * 2);
    ctx.arc(28, 18, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Top hair & cute side-swept bangs
    ctx.beginPath();
    ctx.arc(0, -8, 36, Math.PI * 0.92, Math.PI * 2.08);
    ctx.quadraticCurveTo(14, -18, -2, -14);
    ctx.quadraticCurveTo(-18, -12, -35, -4);
    ctx.fill();
    ctx.stroke();
    // Cute hair ribbon
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(26, -24, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#1F2430';
    ctx.beginPath();
    ctx.arc(0, -10, 35, Math.PI * 0.96, Math.PI * 2.04);
    ctx.quadraticCurveTo(18, -16, 0, -14);
    ctx.quadraticCurveTo(-18, -16, -34, -8);
    ctx.fill();
    ctx.stroke();
  }

  // Headphones for host
  if (hasHeadphones) {
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, -2, 39, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    drawRoundedRect(ctx, -43, -12, 12, 24, 6);
    ctx.fill();
    ctx.stroke();
    drawRoundedRect(ctx, 31, -12, 12, 24, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Rosy cheeks for happy / romantic
  if (emotion === 'happy' || emotion === 'romantic') {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.36)';
    ctx.beginPath();
    ctx.ellipse(-19, 8, 7, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(19, 8, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Eyebrows based on emotion
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (emotion === 'angry') {
    ctx.moveTo(-20, -11);
    ctx.lineTo(-7, -6);
    ctx.moveTo(20, -11);
    ctx.lineTo(7, -6);
  } else if (emotion === 'sad') {
    ctx.moveTo(-20, -6);
    ctx.lineTo(-8, -11);
    ctx.moveTo(20, -6);
    ctx.lineTo(8, -11);
  } else {
    ctx.moveTo(-19, -11);
    ctx.quadraticCurveTo(-13, -15, -7, -11);
    ctx.moveTo(7, -11);
    ctx.quadraticCurveTo(13, -15, 19, -11);
  }
  ctx.stroke();

  // Eyes (blinking or expressive)
  ctx.fillStyle = INK;
  if (isBlinking) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-18, -1);
    ctx.lineTo(-8, -1);
    ctx.moveTo(8, -1);
    ctx.lineTo(18, -1);
    ctx.stroke();
  } else if (emotion === 'happy' && !isTalking) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-13, 1, 5, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(13, 1, 5, Math.PI, 0);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(-13, -1, 4.2, 0, Math.PI * 2);
    ctx.arc(13, -1, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-14.5, -2.5, 1.5, 0, Math.PI * 2);
    ctx.arc(11.5, -2.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated teardrop for sad emotion
  if (emotion === 'sad') {
    const tearY = 5 + ((time * 18) % 16);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(-14, tearY, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth (animated lip-sync when talking!)
  const talkOpen = isTalking ? 3 + Math.abs(Math.sin(time * 14)) * 7 : 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  if (isTalking) {
    ctx.fillStyle = '#7F1D1D';
    ctx.beginPath();
    ctx.ellipse(0, 15, 9, Math.max(3, talkOpen), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (emotion === 'sad' || emotion === 'angry') {
    ctx.beginPath();
    ctx.arc(0, 21, 9, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 12, 10, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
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

function drawCinematicAtmosphere(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  emotion: EmotionId
): void {
  // Subtle ambient dust motes / bokeh light particles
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

  // Soft cinematic edge vignette & color grade
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    Math.min(width, height) * 0.26,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(
    1,
    emotion === 'sad'
      ? 'rgba(8, 18, 34, 0.52)'
      : emotion === 'angry'
        ? 'rgba(30, 8, 12, 0.48)'
        : 'rgba(7, 10, 15, 0.42)'
  );
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/**
 * Draws one of 10 animated Claude-style 2D cartoon story scenes on the canvas
 * with subtle cinema camera breathing & atmospheric bokeh lighting.
 */
export function drawCartoonScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  sceneIndex: number,
  time: number,
  emotion: EmotionId,
  isTalking: boolean
): void {
  const sIdx = ((sceneIndex % 10) + 10) % 10;
  const cx = width * 0.5;
  const cy = height * 0.54;
  const charScale = Math.min(width, height) / 600;
  const swayX = Math.sin(time * 0.95) * (width * 0.045);

  // Dynamic Ken Burns cinema camera breathing & directional pan per scene
  const camZoom = 1.015 + Math.sin(time * 0.55 + sIdx) * 0.018;
  const camPanX = Math.sin(time * 0.42 + sIdx * 0.7) * 9;
  const camPanY = Math.cos(time * 0.48 + sIdx * 0.5) * 5;

  ctx.save();
  ctx.translate(cx + camPanX, cy + camPanY);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-cx, -cy);

  // --- BACKGROUND PER SCENE ---
  if (sIdx === 0) {
    // Scene 0: Entirebazar Colorful 2D Market Stall (Character on left-center, swaying lanterns)
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#FDE6C4');
    sky.addColorStop(1, '#F5B886');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const stripeW = width / 8;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#D97757' : '#FFF7ED';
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
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(lx + swing, height * 0.38, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = '#334155';
    ctx.fillRect(0, height * 0.72, width, height * 0.28);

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
  } else if (sIdx === 1) {
    // Scene 1: Animated Broadcast Voice Studio (Animated acoustic rings & equalizer bars)
    ctx.fillStyle = '#1E2430';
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

    // Condenser Microphone on right desk side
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
  } else if (sIdx === 2) {
    // Scene 2: Padma River Sunset + Bobbing Boat + Flying Birds
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.65);
    sky.addColorStop(0, '#FB923C');
    sky.addColorStop(1, '#FDE047');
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

    ctx.fillStyle = '#15803D';
    ctx.beginPath();
    ctx.moveTo(0, height * 0.7);
    ctx.quadraticCurveTo(width * 0.35, height * 0.65, width * 0.62, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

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
  } else if (sIdx === 3) {
    // Scene 3: Cozy Creator Desk + Rising Steam + Glowing Screen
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

    // Animated Monitor on right wing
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

    // Coffee mug with steam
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
  } else if (sIdx === 4) {
    // Scene 4: Rainy Village Struggle (Character actually walking across road!)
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

    // Character moves smoothly across the road instead of standing still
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
  } else if (sIdx === 5) {
    // Scene 5: Late Night Hard Work under Warm Study Lamp (Character on right wing)
    ctx.fillStyle = '#141720';
    ctx.fillRect(0, 0, width, height);

    const lampX = width * 0.24;
    const lampY = height * 0.34;
    const cone = ctx.createRadialGradient(cx + width * 0.12, height * 0.58, 20, cx + width * 0.12, height * 0.58, width * 0.48);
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
  } else if (sIdx === 6) {
    // Scene 6: Morning Town Hustle + Moving 2D Rickshaw + Walking Character
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#FEF3C7');
    sky.addColorStop(1, '#FDE68A');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    drawCloud(ctx, ((time * 24) % (width + 140)) - 70, height * 0.16, 1.1, '#FFFFFF');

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
  } else if (sIdx === 7) {
    // Scene 7: Mother's Love & Home Veranda + Floating Hearts Across Full Width
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#FEF7ED');
    bg.addColorStop(1, '#FDE4C8');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FEF08A';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 6;
    drawRoundedRect(ctx, width * 0.62, height * 0.18, width * 0.24, height * 0.26, 12);
    ctx.fill();
    ctx.stroke();

    for (let h = 0; h < 6; h++) {
      const hx = width * 0.16 + ((h * width * 0.14 + Math.sin(time * 2 + h * 1.8) * 38) % (width * 0.72));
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
  } else if (sIdx === 8) {
    // Scene 8: Proud Entrepreneur in Bright Garment Shop + Sparkles
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#1E293B');
    bg.addColorStop(1, '#0F172A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = '#F59E0B';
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
  } else {
    // Scene 9: Golden Sunrise Victory Road
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.7);
    sky.addColorStop(0, '#F97316');
    sky.addColorStop(1, '#FDE047');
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

    ctx.fillStyle = '#16A34A';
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

  ctx.restore();
  drawCinematicAtmosphere(ctx, width, height, time, emotion);
}
