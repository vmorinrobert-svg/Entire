import {
  BarChart3,
  Bookmark,
  Check,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  Film,
  Flame,
  ImageDown,
  Loader2,
  MessageSquareHeart,
  Pause,
  Play,
  RefreshCw,
  Send,
  ShoppingBag,
  Square,
  Swords,
  Theater,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ProAnalyticsSummary,
  StudioMusicMood,
  VoiceCharacterRole,
  VoiceReferenceProfile,
} from '../types/voice';
import { EMOTION_PROFILES } from '../utils/emotionEngine';
import {
  connectVoiceMasterChain,
  dispatchStopVideoPreview,
  ENTIRE_STOP_EXTRA_PLAYER_EVENT,
  getVoicePlaybackTuning,
  hasValidCloudApiKey,
  synthesizeSentenceWithGemini,
  synthesizeSentenceWithGoogleCloud,
  voiceController,
  type SynthesizedAudioResult,
} from '../utils/ttsEngine';
import { computeAudioEnvelope, sampleVoiceLevel } from '../utils/voiceEnvelope';
import { renderAutoThumbnailCanvas } from '../utils/thumbnailRenderer';
import {
  playFunnySoundEffect,
  publishToMultiplePlatforms,
  recordSpecialVideoBlob,
  renderSpecialVideoFrame,
  specialSegmentsToSentences,
  type FacebookDashboardData,
  type MultiPublishPlatformResult,
  type SpecialVideoMode,
  type SpecialVideoPackage,
} from '../utils/specialVideoEngine';
import {
  getCanvasDimensions,
  startAmbientMusic,
  type VideoAspectRatio,
} from '../utils/videoMakerEngine';

import {
  attachBlobToSavedVideo,
  saveStudioVideoItem,
} from '../utils/savedVideosStore';

const STORAGE_FB_TOKEN = 'bangla_voice_maker_fb_access_token';
const STORAGE_YT_TOKEN = 'entire_creator_youtube_token';
const STORAGE_TT_TOKEN = 'entire_creator_tiktok_token';

const JHOGRA_EXAMPLES = [
  'Pabnar chele vs Dhakar chele',
  'Sasuri vs Bouma',
  'Dokandar vs Customer',
];

interface ExtraCreatorSuiteProps {
  googleApiKey: string;
  voiceProfile?: VoiceReferenceProfile | null;
  voiceRole?: VoiceCharacterRole;
  languageRegion?: string;
  musicMood?: StudioMusicMood;
  isPro4K?: boolean;
  onUnlockPro4K?: () => void;
  analytics?: ProAnalyticsSummary | null;
  onRefreshAnalytics?: () => void;
  onTrackAnalytics?: (payload: {
    event: 'video_created' | 'video_downloaded';
    title?: string;
    category?: string;
  }) => void;
  onOpenSavedLibrary?: () => void;
  sectionView?: 'all' | 'creative' | 'dashboard' | 'publish';
  compactTopSpacing?: boolean;
}

export function ExtraCreatorSuite({
  googleApiKey,
  voiceProfile = null,
  voiceRole = 'male',
  languageRegion = 'standard_bn',
  musicMood = 'ambient',
  isPro4K = false,
  onUnlockPro4K,
  analytics = null,
  onRefreshAnalytics,
  onTrackAnalytics,
  onOpenSavedLibrary,
  sectionView = 'all',
  compactTopSpacing = false,
}: ExtraCreatorSuiteProps) {
  // Credential boxes (18. Multi-platform + 7/9 Dashboard)
  const [fbToken, setFbToken] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_FB_TOKEN) || '';
    } catch {
      return '';
    }
  });
  const [ytToken, setYtToken] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_YT_TOKEN) || '';
    } catch {
      return '';
    }
  });
  const [ttToken, setTtToken] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_TT_TOKEN) || '';
    } catch {
      return '';
    }
  });

  // 7 & 9. Dashboard + Comment Sequels
  const [dashboard, setDashboard] = useState<FacebookDashboardData | null>(null);
  const [isLoadingDash, setIsLoadingDash] = useState<boolean>(false);
  const [dashError, setDashError] = useState<string | null>(null);

  // 16. Mid-story Entirebazar Ad Settings
  const [midAdEnabled, setMidAdEnabled] = useState<boolean>(false);
  const [midAdProductName, setMidAdProductName] = useState<string>('প্রিমিয়াম কটন শার্ট');
  const [midAdProductPrice, setMidAdProductPrice] = useState<string>('৫০০ টাকা');

  // 5. Product Ad Mode
  const [adProductName, setAdProductName] = useState<string>('স্টাইলিশ পাঞ্জাবি');
  const [adProductPrice, setAdProductPrice] = useState<string>('৭৫০ টাকা');
  const [productImageUrls, setProductImageUrls] = useState<string[]>([]);
  const productImagesRef = useRef<HTMLImageElement[]>([]);

  // 8. Natok & 14. Jhogra Topics
  const [natokTopic, setNatokTopic] = useState<string>('ভালোবাসা ও বাস্তবতার লড়াই');
  const [jhograTopic, setJhograTopic] = useState<string>('Pabnar chele vs Dhakar chele');

  // Active generated package + 2. Auto Thumbnail
  const [activePackage, setActivePackage] = useState<SpecialVideoPackage | null>(null);
  const [generatingMode, setGeneratingMode] = useState<SpecialVideoMode | null>(null);
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [thumbHeadline, setThumbHeadline] = useState<string>('শেষ পর্যন্ত দেখুন 🔥');
  const [thumbDataUrl, setThumbDataUrl] = useState<string>('');

  // Studio Preview Player & Exporter
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(0);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordPct, setRecordPct] = useState<number>(0);
  const [recordLabel, setRecordLabel] = useState<string>('');
  const [cachedVideo, setCachedVideo] = useState<{
    blob: Blob;
    extension: string;
    durationSec?: number;
  } | null>(null);
  const [isSavingVideo, setIsSavingVideo] = useState<boolean>(false);
  const [savedVideoId, setSavedVideoId] = useState<string | null>(null);

  // 18. 3-Platform Checkboxes & Results
  const [postFb, setPostFb] = useState<boolean>(true);
  const [postYt, setPostYt] = useState<boolean>(true);
  const [postTt, setPostTt] = useState<boolean>(true);
  const [isMultiPosting, setIsMultiPosting] = useState<boolean>(false);
  const [multiResults, setMultiResults] = useState<MultiPublishPlatformResult[] | null>(null);

  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const studioPreviewRef = useRef<HTMLDivElement | null>(null);
  const playSessionRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const activeLineRef = useRef<number>(0);
  const localProgRef = useRef<number>(0);
  const isTalkingRef = useRef<boolean>(false);
  const activeEnvelopeRef = useRef<Float32Array | null>(null);
  const specialGenReqRef = useRef<number>(0);

  // Sync tokens locally
  useEffect(() => {
    try {
      if (fbToken.trim()) localStorage.setItem(STORAGE_FB_TOKEN, fbToken.trim());
    } catch {
      // ignore
    }
  }, [fbToken]);

  useEffect(() => {
    try {
      if (ytToken.trim()) localStorage.setItem(STORAGE_YT_TOKEN, ytToken.trim());
      else localStorage.removeItem(STORAGE_YT_TOKEN);
    } catch {
      // ignore
    }
  }, [ytToken]);

  useEffect(() => {
    try {
      if (ttToken.trim()) localStorage.setItem(STORAGE_TT_TOKEN, ttToken.trim());
      else localStorage.removeItem(STORAGE_TT_TOKEN);
    } catch {
      // ignore
    }
  }, [ttToken]);

  // Preload uploaded product images
  useEffect(() => {
    if (productImageUrls.length === 0) {
      productImagesRef.current = [];
      return;
    }
    let cancelled = false;
    Promise.all(
      productImageUrls.map(
        (src) =>
          new Promise<HTMLImageElement | null>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = src;
          })
      )
    ).then((imgs) => {
      if (!cancelled) {
        productImagesRef.current = imgs.filter((i): i is HTMLImageElement => Boolean(i));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [productImageUrls]);

  const redrawThumbnail = useCallback(
    (pkg: SpecialVideoPackage | null, customHeadline?: string) => {
      const canvas = thumbCanvasRef.current;
      if (!canvas || !pkg) return;

      const modeLabels: Record<SpecialVideoMode, string> = {
        viral: '🔥 VIRAL STORY',
        product_ad: '🛍️ ENTIREBAZAR OFFER',
        natok: '🎭 BANGLA NATOK',
        jhogra: '😡 ROAST & COMEDY',
        part2: '📩 PART 2 SPECIAL',
        school: '🏫 ভর্তি চলছে',
        complaint: '📢 জরুরি বিজ্ঞপ্তি',
        islamic: '🕌 ইসলামিক ক্লিপ',
        baby_rhyme: '👶 বাচ্চার ছড়া',
      };

      const dataUrl = renderAutoThumbnailCanvas(canvas, {
        headline: customHeadline ?? pkg.thumbnailHeadline,
        subTitle: pkg.title,
        modeLabel: modeLabels[pkg.mode],
        priceTag: pkg.mode === 'product_ad' ? adProductPrice : undefined,
        productImage: pkg.mode === 'product_ad' ? productImagesRef.current[0] || null : null,
        dualCharacters: pkg.mode === 'natok' || pkg.mode === 'jhogra',
        emotion: pkg.segments[0]?.emotion || 'happy',
      });
      if (dataUrl) setThumbDataUrl(dataUrl);
    },
    [adProductPrice]
  );

  // Re-render thumbnail whenever headline or package updates
  useEffect(() => {
    if (activePackage) {
      redrawThumbnail(activePackage, thumbHeadline);
    }
  }, [activePackage, thumbHeadline, redrawThumbnail]);

  const stopPlayback = useCallback((keepAudioCtx = false) => {
    playSessionRef.current += 1;
    window.cancelAnimationFrame(rafRef.current);
    isTalkingRef.current = false;
    activeEnvelopeRef.current = null;

    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
    if (activeSourceRef.current) {
      const src = activeSourceRef.current;
      activeSourceRef.current = null;
      src.onended = null;
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    if (activeAudioElRef.current) {
      const audio = activeAudioElRef.current;
      activeAudioElRef.current = null;
      audio.onplaying = null;
      audio.ontimeupdate = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (!keepAudioCtx && audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    const onStopExtra = () => {
      stopPlayback();
    };
    window.addEventListener(ENTIRE_STOP_EXTRA_PLAYER_EVENT, onStopExtra);
    return () => {
      window.removeEventListener(ENTIRE_STOP_EXTRA_PLAYER_EVENT, onStopExtra);
      stopPlayback();
    };
  }, [stopPlayback]);

  // Paint idle preview frame when package changes
  useEffect(() => {
    if (!activePackage || isPlaying) return;
    const canvas = videoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = getCanvasDimensions(aspectRatio);
    canvas.width = width;
    canvas.height = height;
    renderSpecialVideoFrame({
      ctx,
      width,
      height,
      elapsedSec: 0,
      totalDurationSec: activePackage.mode === 'product_ad' ? 30 : 140,
      pkg: activePackage,
      productImages: productImagesRef.current,
      activeIndex: activeLineRef.current,
      localProgress: 0,
      isTalking: false,
      aspectRatio,
      isPro: isPro4K,
    });
  }, [activePackage, aspectRatio, isPlaying, isPro4K]);

  const unlockSharedAudioContext = (): AudioContext | null => {
    try {
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(g);
      g.connect(ctx.destination);
      src.start(0);
      return ctx;
    } catch {
      return null;
    }
  };

  const playClipAudio = async (
    result: SynthesizedAudioResult,
    rate: number,
    detuneCents: number,
    volume: number,
    sessionId: number,
    lineIdx: number
  ): Promise<void> => {
    if (sessionId !== playSessionRef.current) return;

    const ctx = audioCtxRef.current;
    if (ctx && ctx.state !== 'closed') {
      try {
        if (ctx.state === 'suspended') {
          await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 250))]);
        }
        if (ctx.state === 'running') {
          const decoded = await ctx.decodeAudioData(result.bytes.buffer.slice(0) as ArrayBuffer);
          if (sessionId !== playSessionRef.current) return;

          activeEnvelopeRef.current = computeAudioEnvelope(decoded, 30);

          await new Promise<void>((resolve) => {
            const src = ctx.createBufferSource();
            src.buffer = decoded;
            src.playbackRate.value = rate;
            if (detuneCents !== 0) src.detune.value = detuneCents;

            connectVoiceMasterChain(ctx, src, ctx.destination, volume, result.isFallback);
            activeSourceRef.current = src;

            const factor = Math.max(0.4, rate * Math.pow(2, detuneCents / 1200));
            const expDur = Math.max(0.15, decoded.duration / factor);
            const t0 = ctx.currentTime;
            isTalkingRef.current = true;
            let finished = false;
            let progTimer = 0;

            const done = () => {
              if (finished) return;
              finished = true;
              window.clearInterval(progTimer);
              window.clearTimeout(safetyTimer);
              if (activeSourceRef.current === src) {
                activeSourceRef.current = null;
                activeEnvelopeRef.current = null;
              }
              isTalkingRef.current = false;
              localProgRef.current = 1;
              resolve();
            };

            const safetyTimer = window.setTimeout(() => {
              try {
                src.stop();
              } catch {
                // ignore
              }
              done();
            }, Math.ceil((expDur + 2.5) * 1000));

            progTimer = window.setInterval(() => {
              if (sessionId !== playSessionRef.current) {
                done();
                return;
              }
              localProgRef.current = Math.max(
                0,
                Math.min(0.99, (ctx.currentTime - t0) / expDur)
              );
            }, 60);

            src.onended = done;
            src.start();
          });
          return;
        }
      } catch {
        // Fallback to HTMLAudioElement
      }
    }

    await new Promise<void>((resolve, reject) => {
      if (sessionId !== playSessionRef.current) {
        resolve();
        return;
      }
      const url = URL.createObjectURL(
        new Blob([result.bytes.buffer as ArrayBuffer], { type: result.mimeType })
      );
      const audio = new Audio(url);
      audio.volume = Math.max(0.2, Math.min(1, volume));
      audio.playbackRate = rate;
      activeAudioElRef.current = audio;

      audio.onplaying = () => {
        if (sessionId === playSessionRef.current) {
          isTalkingRef.current = true;
          activeLineRef.current = lineIdx;
        }
      };
      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          localProgRef.current = Math.min(1, audio.currentTime / audio.duration);
        }
      };
      audio.onended = () => {
        URL.revokeObjectURL(url);
        isTalkingRef.current = false;
        localProgRef.current = 1;
        resolve();
      };
      audio.onerror = () => {
        URL.revokeObjectURL(url);
        isTalkingRef.current = false;
        reject(new Error('অডিও ফাইল চালাতে সমস্যা হয়েছে।'));
      };
      audio.play().catch((err) => {
        URL.revokeObjectURL(url);
        isTalkingRef.current = false;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError') {
          reject(
            new Error(
              'ব্রাউজার অডিও ব্লক করেছে — ভিডিওর উপরে "আবার চালান" বাটনে ১ বার ক্লিক করুন।'
            )
          );
          return;
        }
        reject(err instanceof Error ? err : new Error('অডিও চালু করা যায়নি।'));
      });
    });
  };

  const startSpecialPreview = useCallback(
    async (pkg: SpecialVideoPackage) => {
      voiceController.stop();
      dispatchStopVideoPreview();
      stopPlayback(true);
      setStudioNotice(null);
      const ctxUnlock = unlockSharedAudioContext();

      const canvas = videoCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width, height } = getCanvasDimensions(aspectRatio);
      canvas.width = width;
      canvas.height = height;

      const sessionId = playSessionRef.current;
      activeLineRef.current = 0;
      localProgRef.current = 0;
      setActiveLineIdx(0);
      setIsPlaying(true);

      requestAnimationFrame(() => {
        studioPreviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });

      if (ctxUnlock) {
        if (ctxUnlock.state === 'suspended') {
          await Promise.race([ctxUnlock.resume(), new Promise((r) => setTimeout(r, 150))]);
          if (sessionId !== playSessionRef.current) return;
        }
        if (ctxUnlock.state === 'running') {
          stopMusicRef.current = startAmbientMusic(ctxUnlock, undefined, 0.08, musicMood);
        }
      }

      const startPerf = performance.now();
      const approxTotalDur = pkg.mode === 'product_ad' ? 30 : 140;

      const loop = () => {
        if (sessionId !== playSessionRef.current) return;
        const elapsed = (performance.now() - startPerf) / 1000;
        renderSpecialVideoFrame({
          ctx,
          width,
          height,
          elapsedSec: elapsed,
          totalDurationSec: approxTotalDur,
          pkg,
          productImages: productImagesRef.current,
          activeIndex: activeLineRef.current,
          localProgress: localProgRef.current,
          isTalking: isTalkingRef.current,
          voiceLevel: sampleVoiceLevel(
            activeEnvelopeRef.current,
            localProgRef.current,
            isTalkingRef.current,
            elapsed
          ),
          aspectRatio,
          isPro: isPro4K,
        });
        rafRef.current = window.requestAnimationFrame(loop);
      };
      loop();

      // Synthesize & play each dialogue line in sequence with matching speaker gender + funny SFX
      const sentences = specialSegmentsToSentences(pkg.segments);
      const useCloud = hasValidCloudApiKey(googleApiKey);
      const effectiveKey = useCloud ? googleApiKey.trim() : '';

      const isDualVoiceMode = pkg.mode === 'natok' || pkg.mode === 'jhogra';

      const fetchAudioForSegment = async (idx: number): Promise<SynthesizedAudioResult> => {
        const s = sentences[idx];
        const seg = pkg.segments[idx];
        const segGender = seg.speaker === 'female' ? 'female' : 'male';
        const effectiveProfile =
          voiceProfile && (!isDualVoiceMode || voiceProfile.gender === segGender)
            ? voiceProfile
            : undefined;
        if (useCloud) {
          try {
            const bytes = await synthesizeSentenceWithGoogleCloud(s, segGender, effectiveKey);
            return { bytes, mimeType: 'audio/mpeg', isFallback: false };
          } catch {
            // fallback to server tts
          }
        }
        return synthesizeSentenceWithGemini(
          s,
          segGender,
          undefined,
          effectiveProfile,
          isDualVoiceMode ? segGender : voiceRole,
          languageRegion
        );
      };

      try {
        type SpecialPrefetchBox =
          | { ok: true; data: SynthesizedAudioResult }
          | { ok: false; error: unknown };
        const prefetched = new Map<number, Promise<SpecialPrefetchBox>>();
        const schedulePrefetch = (idx: number) => {
          if (idx >= sentences.length || prefetched.has(idx)) return;
          prefetched.set(
            idx,
            fetchAudioForSegment(idx)
              .then((data): SpecialPrefetchBox => ({ ok: true, data }))
              .catch((error): SpecialPrefetchBox => ({ ok: false, error }))
          );
        };

        const PREFETCH_AHEAD = 3;
        for (let k = 0; k < Math.min(PREFETCH_AHEAD, sentences.length); k++) {
          schedulePrefetch(k);
        }

        for (let i = 0; i < sentences.length; i++) {
          if (sessionId !== playSessionRef.current) return;
          schedulePrefetch(i);
          const box = await prefetched.get(i);
          prefetched.delete(i);
          if (sessionId !== playSessionRef.current || !box) return;
          if (!box.ok) {
            throw box.error instanceof Error ? box.error : new Error(String(box.error));
          }
          const res = box.data;

          for (let ahead = 1; ahead <= PREFETCH_AHEAD; ahead++) {
            schedulePrefetch(i + ahead);
          }

          activeLineRef.current = i;
          localProgRef.current = 0;
          setActiveLineIdx(i);

          const seg = pkg.segments[i];
          const segGender = seg.speaker === 'female' ? 'female' : 'male';
          const effectiveProfile =
            voiceProfile && (!isDualVoiceMode || voiceProfile.gender === segGender)
              ? voiceProfile
              : undefined;
          const tuning = getVoicePlaybackTuning(
            sentences[i],
            segGender,
            res.isFallback,
            effectiveProfile,
            isDualVoiceMode ? segGender : voiceRole
          );

          await playClipAudio(
            res,
            tuning.rate,
            tuning.detuneCents,
            sentences[i].effectiveVolume,
            sessionId,
            i
          );

          if (sessionId !== playSessionRef.current) return;
          if (seg.sfx && seg.sfx !== 'none' && audioCtxRef.current?.state === 'running') {
            playFunnySoundEffect(audioCtxRef.current, seg.sfx);
            await new Promise((r) => setTimeout(r, 420));
          } else if (i < sentences.length - 1) {
            await new Promise((r) => setTimeout(r, 320));
          }
          if (sessionId !== playSessionRef.current) return;
        }

        if (sessionId === playSessionRef.current) {
          stopPlayback(true);
        }
      } catch (err) {
        if (sessionId === playSessionRef.current) {
          setStudioNotice(
            err instanceof Error ? err.message : 'ভয়েস চালাতে সমস্যা হয়েছে।'
          );
          stopPlayback(true);
        }
      }
    },
    [aspectRatio, googleApiKey, isPro4K, languageRegion, musicMood, stopPlayback, voiceProfile, voiceRole]
  );

  const handleLoadDashboard = async () => {
    const token = fbToken.trim();
    if (!token) {
      setDashError('আগে নিচের Facebook Token বক্সে (অথবা Step 2 তে) আপনার Page Token দিন।');
      return;
    }
    setDashError(null);
    setIsLoadingDash(true);
    try {
      const r = await fetch('/api/facebook/dashboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken: token }),
      });
      const json = (await r.json()) as FacebookDashboardData & { error?: string };
      if (!r.ok) {
        throw new Error(json.error || 'Facebook Dashboard লোড করা যায়নি।');
      }
      setDashboard(json);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : 'Facebook API Error');
    } finally {
      setIsLoadingDash(false);
    }
  };

  const handleGenerateMode = async (
    mode: SpecialVideoMode,
    extra?: { topic?: string; originalTitle?: string; commentText?: string }
  ) => {
    const reqId = ++specialGenReqRef.current;
    voiceController.stop();
    dispatchStopVideoPreview();
    stopPlayback(true);
    unlockSharedAudioContext();
    setGeneratingMode(mode);
    setStudioNotice(null);
    setCachedVideo(null);
    setMultiResults(null);

    try {
      const bodyPayload = {
        mode,
        topic:
          extra?.topic ??
          (mode === 'natok' ? natokTopic : mode === 'jhogra' ? jhograTopic : undefined),
        productName: adProductName,
        productPrice: adProductPrice,
        originalTitle: extra?.originalTitle,
        commentText: extra?.commentText,
        midAd: {
          enabled: midAdEnabled,
          productName: midAdProductName,
          productPrice: midAdProductPrice,
        },
      };

      const res = await fetch('/api/generate-special-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const pkg = (await res.json()) as SpecialVideoPackage & { error?: string };
      if (reqId !== specialGenReqRef.current) return;
      if (!res.ok || !Array.isArray(pkg.segments)) {
        throw new Error(pkg.error || 'স্ক্রিপ্ট তৈরি করা যায়নি।');
      }

      setActivePackage(pkg);
      setSavedVideoId(null);
      setThumbHeadline(pkg.thumbnailHeadline || 'শেষ পর্যন্ত দেখুন 🔥');
      setGeneratingMode(null);
      onTrackAnalytics?.({
        event: 'video_created',
        title: pkg.title,
        category: pkg.mode,
      });

      // Build thumbnail immediately & launch animated audio/video preview
      setTimeout(() => {
        if (reqId === specialGenReqRef.current) {
          redrawThumbnail(pkg, pkg.thumbnailHeadline);
        }
      }, 40);

      await startSpecialPreview(pkg);
    } catch (err) {
      if (reqId !== specialGenReqRef.current) return;
      setGeneratingMode(null);
      setStudioNotice(err instanceof Error ? err.message : 'ভিডিও তৈরি ব্যর্থ হয়েছে।');
    }
  };

  const handleUploadProductPhotos = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    Array.from(files)
      .slice(0, 4)
      .forEach((file) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setProductImageUrls((prev) => [...prev.slice(-3), reader.result as string]);
          }
        };
        reader.readAsDataURL(file);
      });
  };

  const ensureExportedSpecialVideo = async (forcePro4K?: boolean): Promise<{
    blob: Blob;
    extension: string;
    durationSec?: number;
  }> => {
    const usePro = forcePro4K ?? isPro4K;
    if (cachedVideo && usePro === isPro4K) return cachedVideo;
    if (!activePackage) {
      throw new Error('আগে উপরের যেকোনো একটি মোড (Viral / Product Ad / Natok / Jhogra) থেকে ভিডিও বানান।');
    }

    stopPlayback();
    setIsRecording(true);
    setRecordPct(0);
    setRecordLabel('ভয়েস ও সাউন্ড ইফেক্ট তৈরি হচ্ছে...');
    try {
      const result = await recordSpecialVideoBlob({
        pkg: activePackage,
        aspectRatio,
        productImages: productImagesRef.current,
        googleApiKey,
        voiceProfile,
        voiceRole,
        languageRegion,
        musicMood,
        isPro4K: usePro,
        onProgress: (pct, label) => {
          setRecordPct(pct);
          setRecordLabel(label);
        },
      });
      setCachedVideo(result);
      if (savedVideoId) {
        void attachBlobToSavedVideo(savedVideoId, result.blob, result.extension);
      }
      return result;
    } finally {
      setIsRecording(false);
    }
  };

  const handleSaveExtraVideo = async () => {
    if (!activePackage) return;
    setIsSavingVideo(true);
    try {
      const thumbShot =
        thumbDataUrl || videoCanvasRef.current?.toDataURL('image/jpeg', 0.85);
      const saved = await saveStudioVideoItem(
        {
          id: savedVideoId || undefined,
          source: 'extra',
          title: activePackage.title,
          description: activePackage.caption,
          hashtags: activePackage.hashtags,
          category: activePackage.mode || 'viral',
          aspectRatio,
          durationSec: Math.max(30, cachedVideo?.durationSec || 40),
          thumbnailDataUrl: thumbShot,
          specialPackage: activePackage,
          fileExtension: cachedVideo?.extension || 'mp4',
        },
        cachedVideo?.blob
      );
      setSavedVideoId(saved.id);
      setStudioNotice('ভিডিওটি "আমার সেভ" তালিকায় সংরক্ষিত হয়েছে — পরে ডাউনলোড বা পোস্ট করতে পারবেন।');
    } catch {
      setStudioNotice('সেভ করতে সমস্যা হয়েছে।');
    } finally {
      setIsSavingVideo(false);
    }
  };

  const handleDownloadSpecialVideo = async (forcePro = false) => {
    if (forcePro && !isPro4K) {
      onUnlockPro4K?.();
    }
    const usePro = forcePro || isPro4K;
    try {
      const { blob, extension } = await ensureExportedSpecialVideo(usePro);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `entire-creator-${activePackage?.mode || 'video'}-${usePro ? '4K-pro' : 'hd'}.${extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      onTrackAnalytics?.({
        event: 'video_downloaded',
        title: activePackage?.title,
        category: usePro ? '4K Pro' : 'HD Free',
      });
      setStudioNotice(
        usePro
          ? '💎 4K Watermark-ছাড়া Pro ভিডিও ডাউনলোড হয়েছে!'
          : 'ভিডিও সফলভাবে ডাউনলোড হয়েছে!'
      );
    } catch (err) {
      setStudioNotice(err instanceof Error ? err.message : 'ভিডিও ডাউনলোড করা যায়নি।');
    }
  };

  const handleDownloadThumbnail = () => {
    if (!thumbDataUrl) return;
    const a = document.createElement('a');
    a.href = thumbDataUrl;
    a.download = `entire-creator-thumbnail-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleMultiPublish = async () => {
    if (!activePackage) {
      setStudioNotice('পোস্ট করার আগে যেকোনো একটি ভিডিও মোড থেকে ভিডিও তৈরি করুন।');
      return;
    }
    if (!postFb && !postYt && !postTt) {
      setStudioNotice('কমপক্ষে ১টি প্ল্যাটফর্ম (Facebook Reels / YouTube Shorts / TikTok) টিক দিন।');
      return;
    }

    setMultiResults(null);
    setIsMultiPosting(true);
    setStudioNotice('ভিডিও রেন্ডার করে নির্বাচিত প্ল্যাটফর্মগুলোতে আপলোড করা হচ্ছে...');

    try {
      const { blob, extension, durationSec } = await ensureExportedSpecialVideo();
      const results = await publishToMultiplePlatforms({
        videoBlob: blob,
        extension,
        aspectRatio,
        durationSec,
        title: activePackage.title,
        description: activePackage.caption,
        hashtags: activePackage.hashtags,
        thumbBase64: thumbDataUrl || undefined,
        platforms: { facebook: postFb, youtube: postYt, tiktok: postTt },
        tokens: {
          facebookToken: fbToken,
          youtubeToken: ytToken,
          tiktokToken: ttToken,
        },
      });
      setMultiResults(results);
      setStudioNotice(null);
    } catch (err) {
      setStudioNotice(err instanceof Error ? err.message : 'মাল্টি-প্ল্যাটফর্ম পোস্ট ব্যর্থ হয়েছে।');
    } finally {
      setIsRecording(false);
      setIsMultiPosting(false);
    }
  };

  const showDashboardStage = sectionView === 'all' || sectionView === 'dashboard';
  const showCreativeStage = sectionView === 'all' || sectionView === 'creative';
  const showPreviewStudio =
    sectionView === 'all' ||
    sectionView === 'creative' ||
    sectionView === 'publish' ||
    (sectionView === 'dashboard' && Boolean(activePackage));
  const showPublishCard = sectionView === 'all' || sectionView === 'publish';

  const sectionHeading =
    sectionView === 'creative'
      ? {
          kicker: '০৩ · ভাইরাল গল্প, প্রোডাক্ট অ্যাড, ডাবল-ভয়েস নাটক ও রোস্ট',
          title: '🔥 ভাইরাল, নাটক, ঝগড়া ও প্রোডাক্ট অ্যাড স্টুডিও',
          desc: 'এক ক্লিকেই ভাইরাল গল্প, ৩০ সেকেন্ডের পণ্যের বিজ্ঞাপন, ছেলে-মেয়ে ডাবল ভয়েস নাটক বা কমেডি ঝগড়া ভিডিও বানান।',
        }
      : sectionView === 'dashboard'
        ? {
            kicker: '০৪ · ফেসবুক লাইভ অ্যানালিটিক্স ও কমেন্ট থেকে পার্ট-২',
            title: '📊 Creator Dashboard & Comment Part-2 Maker',
            desc: 'Facebook Page-এর মোট ভিডিও, ভিউ, লাইক দেখুন এবং দর্শকদের কমেন্ট থেকে এক ক্লিকে Part 2 ভিডিও তৈরি করুন।',
          }
        : sectionView === 'publish'
          ? {
              kicker: '০৫ · অটো থাম্বনেইল ও ৩-প্ল্যাটফর্ম অটো পোস্ট',
              title: '🚀 ১ ক্লিকে Facebook, YouTube Shorts ও TikTok-এ পোস্ট',
              desc: 'অটো বাংলা থাম্বনেইল ও ক্যাপশন সহ তৈরি হওয়া ভিডিও সরাসরি ডাউনলোড বা তিন প্ল্যাটফর্মে আপলোড করুন।',
            }
          : {
              kicker: '০৩ · অ্যানালিটিক্স, অটো কনটেন্ট ও ৩-প্ল্যাটফর্ম পোস্ট',
              title: '⚡ Entire Creator — স্মার্ট ভাইরাল, নাটক, বিজ্ঞাপন ও অটো পোস্ট সুইট',
              desc: 'ড্যাশবোর্ড অ্যানালিটিক্স, কমেন্ট থেকে পার্ট-২, ডাবল-ভয়েস নাটক, রোস্ট ঝগড়া, প্রোডাক্ট অ্যাড ও এক ক্লিকে ৩ প্ল্যাটফর্মে পোস্ট।',
            };

  return (
    <section
      id="entire-creator-suite"
      aria-label="Entire Creator Pro Studio Tools"
      className={`space-y-6 ${compactTopSpacing ? 'mt-0' : 'mt-10'}`}
    >
      {/* Dynamic Workspace Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold tracking-wide text-emerald-700">
            {sectionHeading.kicker}
          </p>
          <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {sectionHeading.title}
          </h2>
          <p className="mt-1 text-sm text-slate-600">{sectionHeading.desc}</p>
        </div>
        <div
          role="group"
          aria-label="রেশিও বাছাই"
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs shadow-2xs"
        >
          <span className="px-2 font-medium text-slate-500">Aspect:</span>
          <button
            type="button"
            onClick={() => setAspectRatio('9:16')}
            className={`min-h-[34px] rounded-lg px-3 font-semibold whitespace-nowrap transition-all ${
              aspectRatio === '9:16'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            Reels 9:16
          </button>
          <button
            type="button"
            onClick={() => setAspectRatio('16:9')}
            className={`min-h-[34px] rounded-lg px-3 font-semibold whitespace-nowrap transition-all ${
              aspectRatio === '16:9'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            YouTube 16:9
          </button>
        </div>
      </div>

      {/* STAGE A: DASHBOARD (#1 Pro Dashboard + #7 FB Live + #9 Comment Part 2) */}
      <div
        id="dashboard-analytics"
        className={showDashboardStage ? 'scroll-mt-24 space-y-6' : 'hidden'}
      >
        {/* CARD 0 (#1): MY STUDIO PRO DASHBOARD */}
        <article className="studio-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  📊 আমার প্রো ড্যাশবোর্ড (আজকের হিসাব ও ভাইরাল রিপোর্ট)
                </h3>
                <p className="text-xs text-slate-600">
                  আজকে কয়টা ভিডিও বানানো হয়েছে, কয়টা ডাউনলোড হয়েছে ও সবচেয়ে ভাইরাল ভিডিও দেখুন
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onRefreshAnalytics && (
                <button
                  type="button"
                  onClick={onRefreshAnalytics}
                  className="btn-studio-secondary min-h-[40px] px-3 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>রিফ্রেশ</span>
                </button>
              )}
              {onUnlockPro4K && (
                <button
                  type="button"
                  onClick={onUnlockPro4K}
                  className={`min-h-[40px] px-3.5 text-xs font-bold ${
                    isPro4K ? 'btn-studio-secondary border-emerald-300 bg-emerald-50 text-emerald-800' : 'btn-studio-primary'
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isPro4K ? '💎 Pro 4K চালু আছে' : '4K Pro আনলক করো'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="studio-subpanel p-4">
              <p className="text-xs font-semibold text-slate-500">আজকে বানানো ভিডিও</p>
              <p className="font-mono-num mt-1 text-2xl font-extrabold text-slate-900">
                {analytics ? analytics.todayVideosCreated : 0}টি
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                মোট: {analytics ? analytics.totalVideosCreated : 0}টি ভিডিও
              </p>
            </div>

            <div className="studio-subpanel p-4">
              <p className="text-xs font-semibold text-slate-500">আজকে ডাউনলোড হয়েছে</p>
              <p className="font-mono-num mt-1 text-2xl font-extrabold text-emerald-700">
                {analytics ? analytics.todayDownloads : 0}বার
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                মোট: {analytics ? analytics.totalDownloads : 0}বার ডাউনলোড
              </p>
            </div>

            <div className="studio-subpanel p-4">
              <p className="text-xs font-semibold text-slate-500">কোন ভিডিও ভাইরাল হইছে</p>
              <p className="mt-1 truncate text-sm font-extrabold text-amber-800">
                {dashboard?.mostViralVideo?.title || analytics?.viralTopTitle || 'এখনো কোনো ডাটা নেই'}
              </p>
              <p className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                {(dashboard?.mostViralVideo?.views ?? analytics?.viralTopViews ?? 0).toLocaleString('en-US')} views
              </p>
            </div>

            <div className="studio-subpanel p-4">
              <p className="text-xs font-semibold text-slate-500">এক্সপোর্ট কোয়ালিটি</p>
              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {isPro4K ? '💎 4K Watermark-ছাড়া' : 'Free HD (Watermark সহ)'}
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-700">ফাস্ট রেন্ডার (&lt;১ মিনিট)</p>
            </div>
          </div>

          {analytics && analytics.recentVideos.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-bold text-slate-600">সাম্প্রতিক তৈরি ভিডিও:</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {analytics.recentVideos.slice(0, 6).map((rv) => (
                  <div
                    key={rv.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 py-2 text-xs"
                  >
                    <span className="truncate font-semibold text-slate-800">{rv.title}</span>
                    <span className="font-mono-num shrink-0 text-[11px] text-emerald-700">
                      ↓{rv.downloads}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>

        {/* CARD 1 (#7): FACEBOOK CREATOR DASHBOARD */}
        <article className="studio-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  ৭ · Creator Dashboard (Facebook Page লাইভ তথ্য)
                </h3>
                <p className="text-xs text-slate-600">
                  Facebook API থেকে সরাসরি মোট ভিডিও, ভিউ, লাইক ও সবচেয়ে ভাইরাল ভিডিও দেখুন
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleLoadDashboard()}
              disabled={isLoadingDash}
              className="btn-studio-primary min-h-[44px] shrink-0 px-4 py-2 text-sm"
            >
              {isLoadingDash ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              )}
              <span>Facebook ডাটা লোড / রিফ্রেশ</span>
            </button>
          </div>

          {dashError && (
            <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              {dashError}
            </div>
          )}

          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="studio-subpanel p-4">
              <p className="text-xs font-medium text-slate-500">মোট ভিডিও কয়টা</p>
              <p className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900">
                {dashboard ? dashboard.totalVideos.toLocaleString('en-US') : '—'}
              </p>
            </div>
            <div className="studio-subpanel p-4">
              <p className="text-xs font-medium text-slate-500">মোট ভিউ কতো</p>
              <p className="font-mono-num mt-1.5 text-2xl font-bold text-emerald-700">
                {dashboard ? dashboard.totalViews.toLocaleString('en-US') : '—'}
              </p>
            </div>
            <div className="studio-subpanel p-4">
              <p className="text-xs font-medium text-slate-500">মোট লাইক কতো</p>
              <p className="font-mono-num mt-1.5 text-2xl font-bold text-sky-700">
                {dashboard ? dashboard.totalLikes.toLocaleString('en-US') : '—'}
              </p>
            </div>
            <div className="studio-subpanel p-4">
              <p className="text-xs font-medium text-slate-500">কোন ভিডিও সবচেয়ে ভাইরাল</p>
              {dashboard?.mostViralVideo ? (
                <div className="mt-1.5">
                  <p className="truncate text-sm font-bold text-amber-800">
                    {dashboard.mostViralVideo.title}
                  </p>
                  <p className="font-mono-num mt-0.5 text-xs text-slate-500">
                    {dashboard.mostViralVideo.views.toLocaleString('en-US')} views
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Token দিয়ে লোড করুন</p>
              )}
            </div>
          </div>
        </article>

        {/* CARD 2 (#9): COMMENT THEKE PORER GOLPO */}
        <article className="studio-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-200 bg-sky-50 text-sky-700">
                <MessageSquareHeart className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  📩 Comment Theke Porer Golpo (Part 2 Auto Maker)
                </h3>
                <p className="text-xs text-slate-600">
                  দর্শকেরা যে ভিডিওতে &quot;Porer porbo chai / Part 2 chai / Next chai&quot; লিখেছে, এক ক্লিকে তার Part 2 তৈরি করুন
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleLoadDashboard()}
              disabled={isLoadingDash}
              className="btn-studio-secondary min-h-[42px] shrink-0 px-4 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
              <span>কমেন্ট চেক করুন</span>
            </button>
          </div>

          {dashboard && dashboard.sequelComments.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {dashboard.sequelComments.slice(0, 6).map((c) => (
                <div
                  key={c.id}
                  className="studio-subpanel flex flex-col justify-between gap-3 p-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-800">{c.authorName}</span>
                      <span>
                        {c.isSequelRequest ? '🔥 Part 2 অনুরোধ' : '💬 দর্শকের কমেন্ট'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium text-slate-900">
                      &ldquo;{c.message}&rdquo;
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      ভিডিও: {c.videoTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={generatingMode !== null}
                    onClick={() =>
                      void handleGenerateMode('part2', {
                        originalTitle: c.videoTitle,
                        commentText: c.message,
                      })
                    }
                    className="btn-studio-facebook min-h-[42px] px-3.5 text-xs"
                  >
                    {generatingMode === 'part2' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Film className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>এই কমেন্ট দিয়ে Part 2 বানাও</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="studio-subpanel mt-4 flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center">
              <p className="text-xs leading-relaxed text-slate-600">
                Facebook Token দিয়ে &quot;কমেন্ট চেক করুন&quot; চাপলে আসল কমেন্টগুলো এখানে আসবে। চাইলে নিচে ডেমো কমেন্ট দিয়েও এখনই Part 2 টেস্ট করতে পারেন:
              </p>
              <button
                type="button"
                disabled={generatingMode !== null}
                onClick={() =>
                  void handleGenerateMode('part2', {
                    originalTitle: 'রিকশাওয়ালার সততা বনাম অহংকারী মানুষ',
                    commentText: 'Porer porbo chai vaiya! Part 2 taratari den!',
                  })
                }
                className="btn-studio-secondary min-h-[40px] shrink-0 border-sky-300 bg-sky-50 px-3.5 text-xs text-sky-800 hover:border-sky-400 hover:bg-sky-100/70"
              >
                <span>Part 2 ডেমো তৈরি করুন</span>
              </button>
            </div>
          )}
        </article>
      </div>

      {/* STAGE B: MID-STORY AD (#16) & 4 CREATIVE MODES */}
      <div className={showCreativeStage ? 'space-y-6' : 'hidden'}>
        {/* CARD 3 (#16): GOLPER VITORE DOKANER BIGGAPON (MID-STORY AD ON/OFF) */}
        <article className="studio-card p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700">
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  🛍️ Golper Majhe Entirebazar er Ad Dhukao
                </h3>
                <p className="text-xs text-slate-600">
                  ON রাখলে গল্প / নাটক / ঝগড়ার মাঝখানে নায়ক স্বাভাবিক কথার মতো ১০ সেকেন্ডে আপনার পণ্যের দাম ও গুণ বলবে
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-pressed={midAdEnabled}
              onClick={() => setMidAdEnabled((prev) => !prev)}
              className={
                midAdEnabled
                  ? 'btn-studio-amber min-h-[44px] shrink-0 border-amber-400 bg-amber-100 px-4 py-2 text-sm text-amber-950'
                  : 'btn-studio-secondary min-h-[44px] shrink-0 px-4 py-2 text-sm'
              }
            >
              <span>{midAdEnabled ? '✅ Mid-Ad: ON' : '⭕ Mid-Ad: OFF'}</span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mid-ad-product-name"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                গল্পের ভেতর পণ্যের নাম
              </label>
              <input
                id="mid-ad-product-name"
                type="text"
                value={midAdProductName}
                onChange={(e) => setMidAdProductName(e.target.value)}
                placeholder="যেমন: প্রিমিয়াম কটন শার্ট"
                className="studio-input min-h-[44px] px-3.5 text-sm focus:border-amber-500"
              />
            </div>
            <div>
              <label
                htmlFor="mid-ad-product-price"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                দাম লিখুন
              </label>
              <input
                id="mid-ad-product-price"
                type="text"
                value={midAdProductPrice}
                onChange={(e) => setMidAdProductPrice(e.target.value)}
                placeholder="যেমন: ৫০০ টাকা"
                className="studio-input min-h-[44px] px-3.5 text-sm focus:border-amber-500"
              />
            </div>
          </div>
        </article>

        {/* 4 CREATIVE MODES GRID */}
        <div id="creative-modes-grid" className="scroll-mt-24 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* CARD 4 (#1): AUTO VIRAL TOPIC */}
          <article className="studio-card flex flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-orange-200 bg-orange-50 text-orange-600">
                  <Flame className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  🔥 Auto Viral Topic (২-৩ মিনিটের ট্রেন্ডিং গল্প)
                </h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                এক ক্লিকেই বাংলাদেশ ও পাবনা সহ দেশের বিভিন্ন অঞ্চলের ট্রেন্ডিং টপিক বেছে নিয়ে প্রথম ৫ সেকেন্ডে Hook, মাঝখানে Twist এবং শেষে শিক্ষা সহ পূর্ণাঙ্গ ভিডিও বানাবে।
              </p>
            </div>

            <button
              type="button"
              disabled={generatingMode !== null}
              onClick={() => void handleGenerateMode('viral')}
              className="btn-studio-orange mt-5 min-h-[50px] w-full px-5 py-3 text-sm"
            >
              {generatingMode === 'viral' ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Flame className="h-5 w-5" aria-hidden="true" />
              )}
              <span>🔥 Ajker Viral Topic Dao</span>
            </button>
          </article>

          {/* CARD 5 (#5): ENTIREBAZAR PRODUCT AD MODE */}
          <article className="studio-card flex flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  🛍️ Entirebazar Product Ad Mode (৩০ সেকেন্ড অ্যাড)
                </h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                পণ্যের ছবি আর দাম দিন—AI নিজেই &quot;অফার! অফার! দেশের সেরা দামে...&quot; স্টাইলে ৩০ সেকেন্ডের বিজ্ঞাপন ভিডিও, ক্যাপশন ও হ্যাশট্যাগ বানিয়ে দেবে।
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={adProductName}
                  onChange={(e) => setAdProductName(e.target.value)}
                  placeholder="পণ্যের নাম"
                  aria-label="প্রোডাক্টের নাম"
                  className="studio-input min-h-[42px] px-3 text-sm"
                />
                <input
                  type="text"
                  value={adProductPrice}
                  onChange={(e) => setAdProductPrice(e.target.value)}
                  placeholder="দাম (যেমন: ৫৫০ টাকা)"
                  aria-label="প্রোডাক্টের দাম"
                  className="studio-input min-h-[42px] px-3 text-sm"
                />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <label className="btn-studio-secondary min-h-[40px] cursor-pointer border-emerald-300 bg-emerald-50 px-3.5 text-xs text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100/70">
                  <Upload className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span>পণ্যের ছবি আপলোড ({productImageUrls.length})</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => handleUploadProductPhotos(e.target.files)}
                  />
                </label>
                {productImageUrls.map((src, idx) => (
                  <img
                    key={idx}
                    src={src}
                    alt={`Product preview ${idx + 1}`}
                    className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
                  />
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={generatingMode !== null}
              onClick={() => void handleGenerateMode('product_ad')}
              className="btn-studio-primary mt-5 min-h-[50px] w-full px-5 py-3 text-sm"
            >
              {generatingMode === 'product_ad' ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              )}
              <span>🛍️ Product er Video Banao</span>
            </button>
          </article>

          {/* CARD 6 (#8): DOUBLE VOICE NATOK MODE */}
          <article className="studio-card flex flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-pink-200 bg-pink-50 text-pink-700">
                  <Theater className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  🎭 Double Voice Natok Mode (ছেলে + মেয়ে ভয়েস)
                </h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                ছেলে বললে ছেলের ২ডি কার্টুন ও পুরুষ কণ্ঠ, মেয়ে বললে মেয়ের ২ডি কার্টুন ও নারী কণ্ঠে ২-৩ মিনিটের আবেগঘন সংলাপ নাটক।
              </p>
              <input
                type="text"
                value={natokTopic}
                onChange={(e) => setNatokTopic(e.target.value)}
                placeholder="নাটকের বিষয় লিখুন..."
                aria-label="নাটকের বিষয়"
                className="studio-input mt-3.5 min-h-[44px] px-3.5 text-sm focus:border-pink-500"
              />
            </div>

            <button
              type="button"
              disabled={generatingMode !== null}
              onClick={() => void handleGenerateMode('natok', { topic: natokTopic })}
              className="btn-studio-natok mt-5 min-h-[50px] w-full px-5 py-3 text-sm"
            >
              {generatingMode === 'natok' ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Theater className="h-5 w-5" aria-hidden="true" />
              )}
              <span>🎭 Natok Banao</span>
            </button>
          </article>

          {/* CARD 7 (#14): JHOGRA / ROAST VIDEO MODE */}
          <article className="studio-card flex flex-col justify-between p-5 sm:p-6">
            <div>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700">
                  <Swords className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  😡 Jhogra / Roast Video Mode (ফানি সাউন্ড ইফেক্ট)
                </h3>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                ২টি কণ্ঠে মজার ঝগড়া ও রোস্ট—মাঝখানে কমেডি সাউন্ড ইফেক্ট (Boing, Rimshot, Horn) এবং বাংলা সাবটাইটেল।
              </p>
              <input
                type="text"
                value={jhograTopic}
                onChange={(e) => setJhograTopic(e.target.value)}
                placeholder="টপিক লিখুন..."
                aria-label="ঝগড়া ভিডিওর বিষয়"
                className="studio-input mt-3.5 min-h-[44px] px-3.5 text-sm focus:border-rose-500"
              />
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {JHOGRA_EXAMPLES.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setJhograTopic(ex)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      jhograTopic === ex
                        ? 'border-rose-400 bg-rose-50 text-rose-800'
                        : 'border-slate-200 bg-[#F8FAFC] text-slate-600 hover:border-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={generatingMode !== null}
              onClick={() => void handleGenerateMode('jhogra', { topic: jhograTopic })}
              className="btn-studio-roast mt-5 min-h-[50px] w-full px-5 py-3 text-sm"
            >
              {generatingMode === 'jhogra' ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Swords className="h-5 w-5" aria-hidden="true" />
              )}
              <span>😡 Jhogra Video Banao</span>
            </button>
          </article>
        </div>
      </div>

      {/* STAGE C: AUTO THUMBNAIL MAKER (#2) — always mounted to keep canvas refs intact */}
      <article
        ref={studioPreviewRef}
        className={showPreviewStudio ? 'studio-card p-5 sm:p-6' : 'hidden'}
      >
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              🖼️ Auto Thumbnail Maker &amp; প্রো ভিডিও প্রিভিউ স্টুডিও
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              উপরের Viral / Product Ad / Natok / Jhogra / Part 2 বাটনে চাপলেই এখানে অটো বাংলা থাম্বনেইল ও ভিডিও তৈরি হয়ে চলবে (Facebook-এ পোস্ট করার সময় এই থাম্বনেইল অটো যুক্ত হবে)
            </p>
          </div>
          {activePackage && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isRecording || isMultiPosting}
                onClick={() => void handleDownloadSpecialVideo(false)}
                className="btn-studio-secondary min-h-[40px] shrink-0 border-emerald-300 bg-emerald-50 px-3.5 text-xs text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100/70"
              >
                {isRecording ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                )}
                <span>HD ডাউনলোড</span>
              </button>
              <button
                type="button"
                disabled={isRecording || isMultiPosting}
                onClick={() => void handleDownloadSpecialVideo(true)}
                className="btn-studio-primary min-h-[40px] shrink-0 px-3.5 text-xs font-bold"
              >
                <Crown className="h-4 w-4" aria-hidden="true" />
                <span>{isPro4K ? '💎 4K ডাউনলোড' : '4K তে ডাউনলোড করো - Pro নাও'}</span>
              </button>
            </div>
          )}
        </div>

        {studioNotice && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
            {studioNotice}
          </div>
        )}

        {isRecording && (
          <div className="studio-subpanel mt-4 border-emerald-300 bg-emerald-50 p-3.5">
            <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-emerald-900">
              <span>{recordLabel}</span>
              <span className="font-mono-num">{recordPct}%</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200">
              <div
                className="h-full bg-emerald-600 transition-all"
                style={{ width: `${recordPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Canvases stay mounted cleanly so refs are never null */}
        <div className={activePackage ? 'mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2' : 'hidden'}>
          {/* Auto Thumbnail Column */}
          <div className="studio-subpanel space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-amber-800">
                ✨ অটো-তৈরি থাম্বনেইল (Auto Use on Post)
              </span>
              <button
                type="button"
                onClick={handleDownloadThumbnail}
                className="btn-studio-secondary min-h-[36px] px-3 text-xs"
              >
                <ImageDown className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                <span>PNG ডাউনলোড</span>
              </button>
            </div>

            <canvas
              ref={thumbCanvasRef}
              className="aspect-video w-full rounded-xl border border-slate-200 object-contain"
            />

            <div>
              <label
                htmlFor="thumb-headline-input"
                className="mb-1.5 block text-xs font-medium text-slate-600"
              >
                থাম্বনেইলের বড় বাংলা লেখা বদলান:
              </label>
              <input
                id="thumb-headline-input"
                type="text"
                value={thumbHeadline}
                onChange={(e) => setThumbHeadline(e.target.value)}
                className="studio-input min-h-[42px] px-3 text-sm font-bold text-amber-900 focus:border-amber-500"
              />
            </div>

            {activePackage && (
              <div className="space-y-2 border-t border-slate-200/80 pt-3 text-xs">
                <p className="font-bold text-slate-900">{activePackage.title}</p>
                <p className="whitespace-pre-line text-slate-600">{activePackage.caption}</p>
                <p className="font-medium text-emerald-700">{activePackage.hashtags}</p>
              </div>
            )}
          </div>

          {/* Live Video Preview Column */}
          <div className="studio-subpanel space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-emerald-700">
                🎬 লাইভ প্রিভিউ ({aspectRatio}) · সংলাপ {activeLineIdx + 1}/
                {activePackage?.segments.length || 0}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    isPlaying
                      ? stopPlayback()
                      : activePackage && void startSpecialPreview(activePackage)
                  }
                  className="btn-studio-primary min-h-[36px] px-3 text-xs"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>থামান</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>আবার চালান</span>
                    </>
                  )}
                </button>
                {isPlaying && (
                  <button
                    type="button"
                    onClick={() => stopPlayback()}
                    className="btn-studio-danger min-h-[36px] px-2.5 text-xs"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>স্টপ</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              <canvas
                ref={videoCanvasRef}
                className={
                  aspectRatio === '9:16'
                    ? 'h-[400px] w-auto max-w-full object-contain'
                    : 'aspect-video w-full object-contain'
                }
              />
            </div>

            {activePackage && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <button
                  type="button"
                  disabled={isSavingVideo}
                  onClick={() => void handleSaveExtraVideo()}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-bold transition-colors ${
                    savedVideoId
                      ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isSavingVideo ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : savedVideoId ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{savedVideoId ? 'সেভ হয়েছে (Saved)' : 'সেভ করুন'}</span>
                </button>
                {onOpenSavedLibrary && (
                  <button
                    type="button"
                    onClick={onOpenSavedLibrary}
                    className="text-xs font-bold text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
                  >
                    সেভ তালিকা দেখুন (ডাউনলোড / পোস্ট) →
                  </button>
                )}
              </div>
            )}

            {activePackage && (
              <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {activePackage.segments.map((seg, idx) => {
                  const emo = EMOTION_PROFILES[seg.emotion] || EMOTION_PROFILES.neutral;
                  const active = idx === activeLineIdx && isPlaying;
                  return (
                    <div
                      key={idx}
                      className={`rounded-lg border px-3 py-2 transition-colors ${
                        active
                          ? 'border-emerald-500 bg-emerald-50 text-slate-950'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span className="font-bold text-emerald-700">
                        {seg.speakerLabel} ({emo.emoji}):
                      </span>{' '}
                      {seg.text}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {!activePackage && (
          <div className="studio-subpanel mt-4 border-dashed p-6 text-center text-sm text-slate-600">
            উপরের যেকোনো একটি বাটনে (যেমন 🔥 Ajker Viral Topic Dao, 🛍️ Product er Video Banao, 🎭 Natok Banao, অথবা 😡 Jhogra Video Banao) চাপ দিন—সাথে সাথে অটো থাম্বনেইল ও ভিডিও এখানে চালু হয়ে যাবে।
          </div>
        )}
      </article>

      {/* CARD 9 (#18): EK CLICK E 3 PLATFORM E POST */}
      <article
        id="multi-platform-post"
        className={showPublishCard ? 'studio-card scroll-mt-24 p-5 sm:p-6' : 'hidden'}
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              🚀 Ek Click E 3 Platform E Post (Facebook Reels · YouTube Shorts · TikTok)
            </h3>
            <p className="mt-0.5 text-xs text-slate-600">
              যেসব প্ল্যাটফর্ম টিক দেবেন, ১ বার পোস্ট চাপলেই সব জায়গায় ভিডিও (অটো থাম্বনেইল, টাইটেল ও ক্যাপশন সহ) আপলোড হয়ে যাবে
            </p>
          </div>
        </div>

        {/* 3 Tick Boxes */}
        <div className="mt-4 flex flex-wrap gap-3">
          <label className="studio-subpanel inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300">
            <input
              type="checkbox"
              checked={postFb}
              onChange={(e) => setPostFb(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>✅ Facebook Reels</span>
          </label>
          <label className="studio-subpanel inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300">
            <input
              type="checkbox"
              checked={postYt}
              onChange={(e) => setPostYt(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>✅ YouTube Shorts</span>
          </label>
          <label className="studio-subpanel inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300">
            <input
              type="checkbox"
              checked={postTt}
              onChange={(e) => setPostTt(e.target.checked)}
              className="h-4 w-4 accent-emerald-600"
            />
            <span>✅ TikTok</span>
          </label>
        </div>

        {/* 3 Token / Key Boxes */}
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label
              htmlFor="multi-fb-token"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Facebook Token
            </label>
            <input
              id="multi-fb-token"
              type="password"
              value={fbToken}
              onChange={(e) => setFbToken(e.target.value)}
              placeholder="EAAJ... Facebook Token"
              className="studio-input min-h-[44px] px-3.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="multi-yt-token"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              YouTube API Key / OAuth Token
            </label>
            <input
              id="multi-yt-token"
              type="password"
              value={ytToken}
              onChange={(e) => setYtToken(e.target.value)}
              placeholder="YouTube OAuth Token / Key"
              className="studio-input min-h-[44px] px-3.5 text-sm"
            />
          </div>

          <div>
            <label
              htmlFor="multi-tt-token"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              TikTok Token
            </label>
            <input
              id="multi-tt-token"
              type="password"
              value={ttToken}
              onChange={(e) => setTtToken(e.target.value)}
              placeholder="TikTok Access Token"
              className="studio-input min-h-[44px] px-3.5 text-sm"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={isMultiPosting || isRecording}
          onClick={() => void handleMultiPublish()}
          className="btn-studio-primary mt-5 min-h-[54px] w-full px-6 py-3 text-base"
        >
          {isMultiPosting || isRecording ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-5 w-5" aria-hidden="true" />
          )}
          <span>🚀 1 ক্লিকে নির্বাচিত সব প্ল্যাটফর্মে POST করুন</span>
        </button>

        {multiResults && (
          <div className="mt-4 space-y-2">
            {multiResults.map((res) => (
              <div
                key={res.platform}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
                  res.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                <span className="flex items-center gap-2 font-medium">
                  {res.ok && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />}
                  <span>
                    <strong className="uppercase">{res.platform}:</strong> {res.message}
                  </span>
                </span>
                {res.url && (
                  <a
                    href={res.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold underline"
                  >
                    <span>লিংক দেখুন</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
