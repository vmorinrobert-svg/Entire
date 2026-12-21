/**
 * Computes a compact 30fps normalized RMS amplitude envelope (0..1)
 * from a decoded Web Audio AudioBuffer so motion graphics & lipsync
 * react accurately to real syllables, vocal peaks, and natural pauses.
 */
export function computeAudioEnvelope(buffer: AudioBuffer, fps = 30): Float32Array {
  const duration = Math.max(0.05, buffer.duration);
  const frameCount = Math.max(1, Math.ceil(duration * fps));
  const envelope = new Float32Array(frameCount);
  const channel = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const samplesPerFrame = Math.max(1, Math.floor(sampleRate / fps));

  let peakRms = 0.01;
  const rawRms = new Float32Array(frameCount);

  for (let f = 0; f < frameCount; f++) {
    const start = Math.min(channel.length - 1, f * samplesPerFrame);
    const end = Math.min(channel.length, start + samplesPerFrame);
    let sumSq = 0;
    const count = Math.max(1, end - start);
    for (let i = start; i < end; i++) {
      const s = channel[i];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / count);
    rawRms[f] = rms;
    if (rms > peakRms) peakRms = rms;
  }

  // Smooth + normalize so normal speech spans cleanly across 0.15..1.0
  let prev = 0;
  for (let f = 0; f < frameCount; f++) {
    const norm = Math.min(1, rawRms[f] / Math.max(0.06, peakRms * 0.85));
    const smoothed = prev * 0.35 + norm * 0.65;
    envelope[f] = smoothed;
    prev = smoothed;
  }

  return envelope;
}

/**
 * Samples the precomputed voice envelope at the current playback progress (0..1),
 * falling back to natural speech cadence only when no audio buffer is loaded.
 */
export function sampleVoiceLevel(
  envelope: Float32Array | null | undefined,
  localProgress: number,
  isTalking: boolean,
  elapsedSec: number
): number {
  if (!isTalking) {
    return 0.04 + Math.abs(Math.sin(elapsedSec * 1.8)) * 0.04;
  }

  if (envelope && envelope.length > 0) {
    const idx = Math.max(0, Math.min(envelope.length - 1, Math.floor(localProgress * envelope.length)));
    return Math.max(0.08, Math.min(1, envelope[idx]));
  }

  // Cadence fallback if HTMLAudioElement is playing without decoded buffer
  const syllable =
    Math.abs(Math.sin(elapsedSec * 11.5)) * 0.55 +
    Math.abs(Math.sin(elapsedSec * 5.2 + 0.7)) * 0.35;
  return Math.max(0.12, Math.min(1, syllable));
}
