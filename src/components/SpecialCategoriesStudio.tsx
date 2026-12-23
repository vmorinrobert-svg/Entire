import {
  Baby,
  Bookmark,
  Check,
  CheckCircle2,
  Crown,
  Download,
  ImagePlus,
  Loader2,
  Megaphone,
  MoonStar,
  Pause,
  Play,
  School,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  StudioMusicMood,
  VoiceCharacterRole,
  VoiceReferenceProfile,
} from '../types/voice';
import { EMOTION_PROFILES } from '../utils/emotionEngine';
import {
  recordSpecialVideoBlob,
  renderSpecialVideoFrame,
  specialSegmentsToSentences,
  type SpecialVideoMode,
  type SpecialVideoPackage,
} from '../utils/specialVideoEngine';
import { renderAutoThumbnailCanvas } from '../utils/thumbnailRenderer';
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
import {
  getCanvasDimensions,
  startAmbientMusic,
  type VideoAspectRatio,
} from '../utils/videoMakerEngine';

import {
  attachBlobToSavedVideo,
  saveStudioVideoItem,
} from '../utils/savedVideosStore';

export type SpecialtyCategoryMode = 'school' | 'complaint' | 'islamic' | 'baby_rhyme';

interface SpecialCategoriesStudioProps {
  googleApiKey: string;
  voiceProfile?: VoiceReferenceProfile | null;
  voiceRole: VoiceCharacterRole;
  languageRegion: string;
  musicMood: StudioMusicMood;
  isPro4K: boolean;
  onUnlockPro4K: () => void;
  onTrackAnalytics?: (payload: {
    event: 'video_created' | 'video_downloaded';
    title?: string;
    category?: string;
  }) => void;
  onOpenSavedLibrary?: () => void;
  compactTopSpacing?: boolean;
}

const SPECIALTY_TABS: Array<{
  mode: SpecialtyCategoryMode;
  title: string;
  subtitle: string;
  badge?: string;
  icon: typeof School;
}> = [
  {
    mode: 'school',
    title: '🏫 স্কুলের ভিডিও',
    subtitle: '৩০ সেকেন্ডের ভর্তি বিজ্ঞাপন',
    icon: School,
  },
  {
    mode: 'complaint',
    title: '📢 হারানো / অভিযোগ ভিডিও',
    subtitle: 'গরু হারানো, জমি বা জরুরি সতর্কতা',
    icon: Megaphone,
  },
  {
    mode: 'islamic',
    title: '🕌 ইসলামিক ভিডিও',
    subtitle: 'ওয়াজ ক্লিপ + বাংলা সাবটাইটেল',
    icon: MoonStar,
  },
  {
    mode: 'baby_rhyme',
    title: '👶 বাচ্চার ভিডিও',
    subtitle: 'নাম দিয়ে ছড়া · দাম ২০০ টাকা',
    badge: '২০০ টাকা',
    icon: Baby,
  },
];

export function SpecialCategoriesStudio({
  googleApiKey,
  voiceProfile = null,
  voiceRole,
  languageRegion,
  musicMood,
  isPro4K,
  onUnlockPro4K,
  onTrackAnalytics,
  onOpenSavedLibrary,
  compactTopSpacing = false,
}: SpecialCategoriesStudioProps) {
  const [selectedMode, setSelectedMode] = useState<SpecialtyCategoryMode>('school');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');

  // Form fields per category
  const [schoolName, setSchoolName] = useState<string>('আলোকিত আদর্শ উচ্চ বিদ্যালয়');
  const [schoolDetails, setSchoolDetails] = useState<string>(
    'প্লে থেকে নবম শ্রেণি পর্যন্ত ভর্তি চলছে। ডিজিটাল ক্লাসরুম ও অভিজ্ঞ শিক্ষক।'
  );
  const [schoolPhone, setSchoolPhone] = useState<string>('01700-000000');

  const [complaintTitle, setComplaintTitle] = useState<string>('হারানো ও জরুরি অভিযোগ বিজ্ঞপ্তি');
  const [complaintDetails, setComplaintDetails] = useState<string>(
    'গতকাল সন্ধ্যা থেকে আমাদের সাদা-কালো গরু / জরুরি সম্পত্তি নিয়ে সমস্যা হয়েছে। কেউ দেখলে বা তথ্য জানলে যোগাযোগ করুন।'
  );
  const [complaintPhone, setComplaintPhone] = useState<string>('01800-000000');

  const [islamicTopic, setIslamicTopic] = useState<string>('সবর, তাওয়াক্কুল ও মা-বাবার খেদমত');
  const [islamicSpeaker, setIslamicSpeaker] = useState<string>('ইসলামিক দাওয়াহ স্টুডিও');

  const [babyName, setBabyName] = useState<string>('আরাফাত');
  const [babyNote, setBabyNote] = useState<string>('ছোট্ট সোনামণির হাসি ও মিষ্টি ছড়া');

  // Uploaded photos (up to 4)
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const loadedPhotosRef = useRef<HTMLImageElement[]>([]);

  // Active generated video package & export state
  const [activePackage, setActivePackage] = useState<SpecialVideoPackage | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [thumbDataUrl, setThumbDataUrl] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [activeLineIdx, setActiveLineIdx] = useState<number>(0);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordPct, setRecordPct] = useState<number>(0);
  const [recordLabel, setRecordLabel] = useState<string>('');
  const [isSavingVideo, setIsSavingVideo] = useState<boolean>(false);
  const [savedVideoId, setSavedVideoId] = useState<string | null>(null);
  const lastExportBlobRef = useRef<{ blob: Blob; extension: string } | null>(null);

  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const playSessionRef = useRef<number>(0);
  const rafRef = useRef<number>(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeLineRef = useRef<number>(0);
  const localProgRef = useRef<number>(0);
  const isTalkingRef = useRef<boolean>(false);
  const activeEnvelopeRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    if (photoUrls.length === 0) {
      loadedPhotosRef.current = [];
      return;
    }
    let cancelled = false;
    Promise.all(
      photoUrls.map(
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
        loadedPhotosRef.current = imgs.filter((i): i is HTMLImageElement => Boolean(i));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [photoUrls]);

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
      try {
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      activeSourceRef.current = null;
    }
    if (!keepAudioCtx && audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    const onStop = () => stopPlayback();
    window.addEventListener(ENTIRE_STOP_EXTRA_PLAYER_EVENT, onStop);
    return () => {
      window.removeEventListener(ENTIRE_STOP_EXTRA_PLAYER_EVENT, onStop);
      stopPlayback();
    };
  }, [stopPlayback]);

  // Repaint idle canvas + thumbnail
  useEffect(() => {
    if (!activePackage || isPlaying) return;
    const canvas = videoCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const { width, height } = getCanvasDimensions(aspectRatio);
        canvas.width = width;
        canvas.height = height;
        renderSpecialVideoFrame({
          ctx,
          width,
          height,
          elapsedSec: 0,
          totalDurationSec: 32,
          pkg: activePackage,
          productImages: loadedPhotosRef.current,
          activeIndex: activeLineRef.current,
          localProgress: 0,
          isTalking: false,
          aspectRatio,
          isPro: isPro4K,
        });
      }
    }

    const tCanvas = thumbCanvasRef.current;
    if (tCanvas) {
      const modeBadges: Record<SpecialVideoMode, string> = {
        viral: '🔥 VIRAL',
        product_ad: '🛍️ PRODUCT AD',
        natok: '🎭 NATOK',
        jhogra: '😡 COMEDY',
        part2: '📩 PART 2',
        school: '🏫 ভর্তি চলছে',
        complaint: '📢 জরুরি বিজ্ঞপ্তি',
        islamic: '🕌 ইসলামিক ক্লিপ',
        baby_rhyme: '👶 সোনামণির ছড়া',
      };
      const url = renderAutoThumbnailCanvas(tCanvas, {
        headline: activePackage.thumbnailHeadline,
        subTitle: activePackage.title,
        modeLabel: modeBadges[activePackage.mode],
        priceTag: activePackage.mode === 'baby_rhyme' ? '২০০ টাকা' : undefined,
        productImage: loadedPhotosRef.current[0] || null,
        emotion: activePackage.segments[0]?.emotion || 'happy',
      });
      if (url) setThumbDataUrl(url);
    }
  }, [activePackage, aspectRatio, isPlaying, isPro4K]);

  const startLivePreview = useCallback(
    async (pkg: SpecialVideoPackage) => {
      voiceController.stop();
      dispatchStopVideoPreview();
      stopPlayback(true);
      setNotice(null);

      let ctxAudio: AudioContext | null = audioCtxRef.current;
      try {
        if (!ctxAudio || ctxAudio.state === 'closed') {
          ctxAudio = new AudioContext();
          audioCtxRef.current = ctxAudio;
        }
        if (ctxAudio.state === 'suspended') {
          await ctxAudio.resume();
        }
      } catch {
        ctxAudio = null;
      }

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
        previewWrapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });

      if (ctxAudio && ctxAudio.state === 'running') {
        stopMusicRef.current = startAmbientMusic(
          ctxAudio,
          undefined,
          0.08,
          pkg.mode === 'baby_rhyme' ? 'funny' : musicMood
        );
      }

      const startPerf = performance.now();
      const loop = () => {
        if (sessionId !== playSessionRef.current) return;
        const elapsed = (performance.now() - startPerf) / 1000;
        renderSpecialVideoFrame({
          ctx,
          width,
          height,
          elapsedSec: elapsed,
          totalDurationSec: 32,
          pkg,
          productImages: loadedPhotosRef.current,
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

      const sentences = specialSegmentsToSentences(pkg.segments);
      const useCloud = hasValidCloudApiKey(googleApiKey);
      const effectiveKey = useCloud ? googleApiKey.trim() : '';

      try {
        for (let i = 0; i < sentences.length; i++) {
          if (sessionId !== playSessionRef.current) return;
          activeLineRef.current = i;
          localProgRef.current = 0;
          setActiveLineIdx(i);

          const seg = pkg.segments[i];
          const segGender = seg.speaker === 'female' ? 'female' : 'male';
          let res: SynthesizedAudioResult;
          if (useCloud) {
            try {
              const bytes = await synthesizeSentenceWithGoogleCloud(
                sentences[i],
                segGender,
                effectiveKey
              );
              res = { bytes, mimeType: 'audio/mpeg', isFallback: false };
            } catch {
              res = await synthesizeSentenceWithGemini(
                sentences[i],
                segGender,
                undefined,
                voiceProfile,
                voiceRole,
                languageRegion
              );
            }
          } else {
            res = await synthesizeSentenceWithGemini(
              sentences[i],
              segGender,
              undefined,
              voiceProfile,
              voiceRole,
              languageRegion
            );
          }

          if (sessionId !== playSessionRef.current) return;
          const tuning = getVoicePlaybackTuning(
            sentences[i],
            segGender,
            res.isFallback,
            voiceProfile,
            voiceRole
          );

          if (ctxAudio && ctxAudio.state === 'running') {
            const decoded = await ctxAudio.decodeAudioData(res.bytes.buffer.slice(0) as ArrayBuffer);
            if (sessionId !== playSessionRef.current) return;
            activeEnvelopeRef.current = computeAudioEnvelope(decoded, 30);
            await new Promise<void>((resolve) => {
              const src = ctxAudio!.createBufferSource();
              src.buffer = decoded;
              src.playbackRate.value = tuning.rate;
              if (tuning.detuneCents !== 0) src.detune.value = tuning.detuneCents;
              connectVoiceMasterChain(ctxAudio!, src, ctxAudio!.destination, sentences[i].effectiveVolume, res.isFallback);
              activeSourceRef.current = src;
              isTalkingRef.current = true;
              const expDur = Math.max(0.2, decoded.duration / Math.max(0.4, tuning.rate));
              const t0 = ctxAudio!.currentTime;
              const timer = window.setInterval(() => {
                localProgRef.current = Math.min(0.99, (ctxAudio!.currentTime - t0) / expDur);
              }, 60);
              src.onended = () => {
                window.clearInterval(timer);
                isTalkingRef.current = false;
                localProgRef.current = 1;
                resolve();
              };
              src.start();
            });
          }
          if (i < sentences.length - 1) {
            await new Promise((r) => setTimeout(r, 260));
          }
        }
        if (sessionId === playSessionRef.current) stopPlayback(true);
      } catch (err) {
        if (sessionId === playSessionRef.current) {
          setNotice(err instanceof Error ? err.message : 'প্রিভিউ চালাতে সমস্যা হয়েছে।');
          stopPlayback(true);
        }
      }
    },
    [aspectRatio, googleApiKey, isPro4K, languageRegion, musicMood, stopPlayback, voiceProfile, voiceRole]
  );

  const handleGenerateSpecialty = async () => {
    setIsGenerating(true);
    setNotice(null);
    stopPlayback(true);

    const payload =
      selectedMode === 'school'
        ? { mode: 'school', name: schoolName, details: schoolDetails, phone: schoolPhone, languageRegion }
        : selectedMode === 'complaint'
          ? {
              mode: 'complaint',
              name: complaintTitle,
              details: complaintDetails,
              phone: complaintPhone,
              languageRegion,
            }
          : selectedMode === 'islamic'
            ? { mode: 'islamic', name: islamicSpeaker, details: islamicTopic, languageRegion }
            : { mode: 'baby_rhyme', name: babyName, details: babyNote, languageRegion };

    try {
      const res = await fetch('/api/generate-specialty-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const pkg = (await res.json()) as SpecialVideoPackage & { error?: string };
      if (!res.ok || !Array.isArray(pkg.segments)) {
        throw new Error(pkg.error || 'বিশেষ ভিডিও স্ক্রিপ্ট তৈরি করা যায়নি।');
      }
      setActivePackage(pkg);
      setSavedVideoId(null);
      lastExportBlobRef.current = null;
      setIsGenerating(false);
      onTrackAnalytics?.({
        event: 'video_created',
        title: pkg.title,
        category: selectedMode,
      });
      await startLivePreview(pkg);
    } catch (err) {
      setIsGenerating(false);
      setNotice(err instanceof Error ? err.message : 'ভিডিও তৈরি করা যায়নি।');
    }
  };

  const handleSaveSpecialVideo = async () => {
    if (!activePackage) return;
    setIsSavingVideo(true);
    try {
      const thumbShot =
        thumbDataUrl || videoCanvasRef.current?.toDataURL('image/jpeg', 0.85);
      const saved = await saveStudioVideoItem(
        {
          id: savedVideoId || undefined,
          source: 'special',
          title: activePackage.title,
          description: activePackage.caption,
          hashtags: activePackage.hashtags,
          category: selectedMode,
          aspectRatio,
          durationSec: 32,
          thumbnailDataUrl: thumbShot,
          specialPackage: activePackage,
          fileExtension: lastExportBlobRef.current?.extension || 'mp4',
        },
        lastExportBlobRef.current?.blob
      );
      setSavedVideoId(saved.id);
      setNotice('ভিডিওটি "আমার সেভ" তালিকায় সেভ হয়েছে — পরে যেকোনো সময় ডাউনলোড বা পোস্ট করতে পারবেন।');
    } catch {
      setNotice('সেভ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSavingVideo(false);
    }
  };

  const handleExportDownload = async (forcePro4K: boolean) => {
    if (!activePackage) {
      setNotice('আগে উপরের ফর্ম পূরণ করে ভিডিও তৈরি করুন।');
      return;
    }
    if (forcePro4K && !isPro4K) {
      onUnlockPro4K();
    }
    const exportPro = forcePro4K || isPro4K;
    stopPlayback();
    setIsRecording(true);
    setRecordPct(0);
    setRecordLabel('ভয়েস ও ভিডিও তৈরি হচ্ছে (<১ মিনিট)...');
    try {
      const result = await recordSpecialVideoBlob({
        pkg: activePackage,
        aspectRatio,
        productImages: loadedPhotosRef.current,
        googleApiKey,
        voiceProfile,
        voiceRole: selectedMode === 'baby_rhyme' ? 'child' : voiceRole,
        languageRegion,
        musicMood: selectedMode === 'baby_rhyme' ? 'funny' : musicMood,
        isPro4K: exportPro,
        onProgress: (pct, label) => {
          setRecordPct(pct);
          setRecordLabel(label);
        },
      });

      lastExportBlobRef.current = { blob: result.blob, extension: result.extension };
      if (savedVideoId) {
        void attachBlobToSavedVideo(savedVideoId, result.blob, result.extension);
      }

      const url = URL.createObjectURL(result.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `entire-${selectedMode}-${exportPro ? '4K-pro' : 'hd'}.${result.extension}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      onTrackAnalytics?.({
        event: 'video_downloaded',
        title: activePackage.title,
        category: selectedMode,
      });
      setNotice(
        exportPro
          ? '💎 4K Watermark-ছাড়া Pro ভিডিও সফলভাবে ডাউনলোড হয়েছে!'
          : 'ভিডিও সফলভাবে ডাউনলোড হয়েছে!'
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'ডাউনলোড ব্যর্থ হয়েছে।');
    } finally {
      setIsRecording(false);
    }
  };

  const handleUploadPhotos = (files: FileList | null) => {
    if (!files) return;
    Array.from(files)
      .slice(0, 4)
      .forEach((f) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            setPhotoUrls((prev) => [...prev.slice(-3), reader.result as string]);
          }
        };
        reader.readAsDataURL(f);
      });
  };

  return (
    <section
      id="specialty-studio"
      className={`space-y-6 ${compactTopSpacing ? 'mt-0' : 'mt-10'}`}
    >
      {/* Header + 4 Category Selector Cards */}
      <div className="studio-card p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold text-emerald-700">
              বিশেষ ক্যাটাগরি ভিডিও স্টুডিও (স্কুল · অভিযোগ · ইসলামিক · বাচ্চার ছড়া)
            </p>
            <h2 className="font-display mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
              নাম ও ছবি দিলেই রেডি স্পেশাল ভিডিও ও অটো থাম্বনেইল
            </h2>
          </div>

          <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1 text-xs">
            <button
              type="button"
              onClick={() => setAspectRatio('9:16')}
              className={`min-h-[34px] rounded-lg px-3 font-bold ${
                aspectRatio === '9:16'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reels 9:16
            </button>
            <button
              type="button"
              onClick={() => setAspectRatio('16:9')}
              className={`min-h-[34px] rounded-lg px-3 font-bold ${
                aspectRatio === '16:9'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              YouTube 16:9
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SPECIALTY_TABS.map((item) => {
            const Icon = item.icon;
            const active = selectedMode === item.mode;
            return (
              <button
                key={item.mode}
                type="button"
                onClick={() => setSelectedMode(item.mode)}
                className={`flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/80 shadow-xs'
                    : 'border-slate-200 bg-[#F8FAFC] hover:border-emerald-300 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <Icon
                    className={`h-5 w-5 ${active ? 'text-emerald-700' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  {item.badge && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                      {item.badge}
                    </span>
                  )}
                </div>
                <div className="mt-2.5">
                  <p className="text-sm font-extrabold text-slate-900">{item.title}</p>
                  <p className="mt-0.5 text-xs text-slate-600">{item.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Dynamic Inputs for Selected Category */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
          <div className="studio-subpanel space-y-3.5 p-4 sm:p-5">
            {selectedMode === 'school' && (
              <>
                <h3 className="text-base font-extrabold text-slate-900">
                  🏫 স্কুল ভর্তি বিজ্ঞাপন (৩০ সেকেন্ড)
                </h3>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">স্কুলের নাম</label>
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    সুযোগ-সুবিধা ও ভর্তির তথ্য
                  </label>
                  <textarea
                    rows={2}
                    value={schoolDetails}
                    onChange={(e) => setSchoolDetails(e.target.value)}
                    className="studio-input bg-white p-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">যোগাযোগ নম্বর</label>
                  <input
                    type="text"
                    value={schoolPhone}
                    onChange={(e) => setSchoolPhone(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm"
                  />
                </div>
              </>
            )}

            {selectedMode === 'complaint' && (
              <>
                <h3 className="text-base font-extrabold text-slate-900">
                  📢 হারানো / অভিযোগ ভিডিও (গরু হারানো, জমি দখল বা জরুরি ঘোষণা)
                </h3>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বিজ্ঞপ্তির শিরোনাম
                  </label>
                  <input
                    type="text"
                    value={complaintTitle}
                    onChange={(e) => setComplaintTitle(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ঘটনার বিবরণ (কী হারাইছে বা অভিযোগ কী)
                  </label>
                  <textarea
                    rows={2}
                    value={complaintDetails}
                    onChange={(e) => setComplaintDetails(e.target.value)}
                    className="studio-input bg-white p-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    জরুরি ফোন নম্বর
                  </label>
                  <input
                    type="text"
                    value={complaintPhone}
                    onChange={(e) => setComplaintPhone(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm"
                  />
                </div>
              </>
            )}

            {selectedMode === 'islamic' && (
              <>
                <h3 className="text-base font-extrabold text-slate-900">
                  🕌 ইসলামিক ভিডিও (ওয়াজ ক্লিপ + বাংলা সাবটাইটেল + থাম্বনেইল)
                </h3>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    আলোচনার বিষয় / হাদিস
                  </label>
                  <textarea
                    rows={2}
                    value={islamicTopic}
                    onChange={(e) => setIslamicTopic(e.target.value)}
                    className="studio-input bg-white p-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    চ্যানেল / বক্তার নাম
                  </label>
                  <input
                    type="text"
                    value={islamicSpeaker}
                    onChange={(e) => setIslamicSpeaker(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm"
                  />
                </div>
              </>
            )}

            {selectedMode === 'baby_rhyme' && (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-slate-900">
                    👶 বাচ্চার নাম দিয়ে ছড়া ভিডিও
                  </h3>
                  <span className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-900">
                    প্যাক মূল্য: ২০০ টাকা
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বাচ্চার নাম (যেমন: আরাফাত, আয়েশা)
                  </label>
                  <input
                    type="text"
                    value={babyName}
                    onChange={(e) => setBabyName(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বিশেষ কথা বা ছড়ার থিম
                  </label>
                  <input
                    type="text"
                    value={babyNote}
                    onChange={(e) => setBabyNote(e.target.value)}
                    className="studio-input min-h-[42px] bg-white px-3.5 text-sm"
                  />
                </div>
              </>
            )}

            {/* Shared Photo Upload */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <label className="btn-studio-secondary min-h-[42px] cursor-pointer bg-white px-3.5 text-xs">
                <ImagePlus className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>ছবি আপলোড করুন ({photoUrls.length}/4)</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleUploadPhotos(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              {photoUrls.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPhotoUrls([])}
                  className="btn-studio-danger min-h-[38px] px-3 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ছবি মুছুন</span>
                </button>
              )}
            </div>

            {photoUrls.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {photoUrls.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`আপলোড করা ছবি ${idx + 1}`}
                    className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleGenerateSpecialty()}
              disabled={isGenerating || isRecording}
              className="btn-studio-primary min-h-[50px] w-full text-sm sm:text-base"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>ভিডিও ও ভয়েস তৈরি হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {selectedMode === 'baby_rhyme'
                      ? `${babyName.trim() || 'বাচ্চার'} ছড়া ভিডিও বানাও`
                      : 'স্পেশাল ভিডিও বানাও + প্রিভিউ চালাও'}
                  </span>
                </>
              )}
            </button>
          </div>

          {/* Right: Live Preview + Thumbnail + 4K Pro Download */}
          <div ref={previewWrapRef} className="studio-subpanel flex flex-col justify-between gap-4 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-slate-900">
                লাইভ ভিডিও ও থাম্বনেইল ({aspectRatio})
              </span>
              {activePackage && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      isPlaying ? stopPlayback() : void startLivePreview(activePackage)
                    }
                    className="btn-studio-secondary min-h-[34px] px-3 text-xs"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>থামান</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        <span>চালাও</span>
                      </>
                    )}
                  </button>
                  {isPlaying && (
                    <button
                      type="button"
                      onClick={() => stopPlayback()}
                      className="btn-studio-danger min-h-[34px] px-2.5 text-xs"
                    >
                      <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {activePackage ? (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
                    <canvas
                      ref={videoCanvasRef}
                      className={
                        aspectRatio === '9:16'
                          ? 'h-[280px] w-auto object-contain'
                          : 'aspect-video w-full object-contain'
                      }
                    />
                  </div>
                  <div className="space-y-2">
                    <canvas
                      ref={thumbCanvasRef}
                      className="aspect-video w-full rounded-xl border border-slate-200 object-contain"
                    />
                    <p className="text-xs font-bold text-slate-800">{activePackage.title}</p>
                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      সংলাপ: {activeLineIdx + 1}/{activePackage.segments.length} · {activePackage.segments[activeLineIdx]?.text}
                    </p>
                    {thumbDataUrl && (
                      <a
                        href={thumbDataUrl}
                        download={`thumbnail-${selectedMode}.png`}
                        className="btn-studio-secondary min-h-[34px] w-full text-xs"
                      >
                        PNG থাম্বনেইল ডাউনলোড
                      </a>
                    )}
                  </div>
                </div>

                {isRecording && (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-3">
                    <div className="mb-1 flex justify-between text-xs font-bold text-emerald-900">
                      <span>{recordLabel}</span>
                      <span>{recordPct}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-emerald-200">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{ width: `${recordPct}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => void handleExportDownload(false)}
                    className="btn-studio-amber min-h-[44px] px-3 text-xs font-bold"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>ফ্রি HD ডাউনলোড</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRecording}
                    onClick={() => void handleExportDownload(true)}
                    className="btn-studio-primary min-h-[44px] px-3 text-xs font-bold"
                  >
                    <Crown className="h-4 w-4" aria-hidden="true" />
                    <span>{isPro4K ? '💎 4K তে ডাউনলোড করো' : '4K তে ডাউনলোড করো - Pro নাও'}</span>
                  </button>
                </div>

                {/* Save Button Directly Under Video */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
                  <button
                    type="button"
                    disabled={isSavingVideo}
                    onClick={() => void handleSaveSpecialVideo()}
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
              </>
            ) : (
              <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
                <CheckCircle2 className="mb-2 h-8 w-8 text-emerald-600" aria-hidden="true" />
                <p className="font-bold text-slate-900">নাম ও তথ্য লিখে বাটনে চাপ দিন</p>
                <p className="mt-1 text-xs text-slate-500">
                  স্কুলের ভর্তি বিজ্ঞাপন, হারানো বিজ্ঞপ্তি, ইসলামিক ক্লিপ ও বাচ্চার ছড়া ৩০–৪৫ সেকেন্ডে তৈরি হয়ে যাবে।
                </p>
              </div>
            )}

            {notice && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                {notice}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
