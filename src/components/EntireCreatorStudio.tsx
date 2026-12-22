import {
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Header } from './Header';
import { SentenceBreakdown } from './SentenceBreakdown';
import { SingleHtmlModal } from './SingleHtmlModal';
import { StudioControls } from './StudioControls';
import { VideoMakerSection } from './VideoMakerSection';
import { ExtraCreatorSuite } from './ExtraCreatorSuite';
import type {
  AnalyzedSentence,
  EmotionId,
  PlaybackEngineMode,
  VoiceGender,
  VoicePreset,
  VoiceReferenceProfile,
  VoiceSettings,
} from '../types/voice';
import {
  analyzeTextSentences,
  DEFAULT_SAMPLE_TEXT,
  EMOTION_PROFILES,
  SELECTABLE_EMOTIONS,
  VOICE_PRESETS,
} from '../utils/emotionEngine';
import {
  API_KEY,
  dispatchStopExtraPlayer,
  dispatchStopVideoPreview,
  hasValidCloudApiKey,
  voiceController,
} from '../utils/ttsEngine';

const STORAGE_KEY_API = 'bangla_voice_maker_cloud_api_key';

interface FeedbackMessage {
  type: 'info' | 'success' | 'warning';
  text: string;
}

export interface EntireCreatorStudioProps {
  /** Compact spacing + iframe height postMessage support (auto-detected via ?embed=1 if omitted) */
  embedMode?: boolean;
  /** Hide the top studio navbar (useful when embedding inside an existing site or admin panel) */
  hideHeader?: boolean;
  /** Hide the bottom studio footer (useful when embedding inside an existing site layout) */
  hideFooter?: boolean;
  /** Optional extra CSS classes on the root wrapper */
  className?: string;
}

export function EntireCreatorStudio({
  embedMode,
  hideHeader,
  hideFooter,
  className,
}: EntireCreatorStudioProps = {}) {
  const [text, setText] = useState<string>(DEFAULT_SAMPLE_TEXT);
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_API);
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return API_KEY !== 'PASTE_YOUR_KEY_HERE' ? API_KEY : '';
  });
  const [showApiKey, setShowApiKey] = useState<boolean>(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState<boolean>(false);

  const [settings, setSettings] = useState<VoiceSettings>({
    gender: 'male',
    speed: 1.0,
    pitch: 1.0,
    volume: 1.0,
    autoDetect: true,
    manualEmotion: 'happy',
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isDownloadingMp3, setIsDownloadingMp3] = useState<boolean>(false);
  const [activeSentenceIndex, setActiveSentenceIndex] = useState<number>(-1);
  const [activeEngine, setActiveEngine] = useState<PlaybackEngineMode>('browser');
  const [banglaVoiceCount, setBanglaVoiceCount] = useState<number>(0);
  const [feedback, setFeedback] = useState<FeedbackMessage | null>(null);
  const [voiceProfile, setVoiceProfile] = useState<VoiceReferenceProfile | null>(null);

  const apiInputRef = useRef<HTMLInputElement | null>(null);

  // Load browser speech synthesis voices (handles Chrome async voiceschanged)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const syncVoices = () => {
      const all = window.speechSynthesis.getVoices();
      const bn = all.filter((v) => v.lang.toLowerCase().startsWith('bn'));
      setBanglaVoiceCount(bn.length);
    };

    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged', syncVoices);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
      voiceController.stop();
    };
  }, []);

  // Persist user's Google Cloud API Key locally for convenience
  useEffect(() => {
    try {
      if (apiKey.trim()) {
        localStorage.setItem(STORAGE_KEY_API, apiKey.trim());
      } else {
        localStorage.removeItem(STORAGE_KEY_API);
      }
    } catch {
      // ignore storage errors
    }
  }, [apiKey]);

  const analyzedSentences = useMemo(
    () => analyzeTextSentences(text, settings),
    [text, settings]
  );

  const cloudReady = useMemo(() => hasValidCloudApiKey(apiKey), [apiKey]);

  const handleStop = useCallback(() => {
    voiceController.stop();
    dispatchStopVideoPreview();
    dispatchStopExtraPlayer();
    setIsPlaying(false);
    setActiveSentenceIndex(-1);
  }, []);

  const playSentenceList = useCallback(
    async (list: AnalyzedSentence[]) => {
      if (!list.length) {
        setFeedback({
          type: 'warning',
          text: 'আগে টেক্সট বক্সে বাংলা বা বাংলিশ কিছু লিখুন।',
        });
        return;
      }

      setFeedback(null);
      dispatchStopVideoPreview();
      dispatchStopExtraPlayer();

      await voiceController.playSentences(
        list,
        settings.gender,
        apiKey,
        {
          onStart: (engine) => {
            setActiveEngine(engine);
            setIsPlaying(true);
          },
          onSentenceChange: (idx) => {
            setActiveSentenceIndex(idx);
          },
          onFinish: () => {
            setIsPlaying(false);
            setActiveSentenceIndex(-1);
          },
          onError: (msg) => {
            setFeedback({ type: 'warning', text: msg });
          },
        },
        voiceProfile
      );
    },
    [settings.gender, apiKey, voiceProfile]
  );

  const handlePlayAll = useCallback(() => {
    void playSentenceList(analyzedSentences);
  }, [analyzedSentences, playSentenceList]);

  const handlePlaySingleSentence = useCallback(
    (sentence: AnalyzedSentence) => {
      void playSentenceList([sentence]);
    },
    [playSentenceList]
  );

  const handleDownloadMp3 = useCallback(async () => {
    if (!analyzedSentences.length) {
      setFeedback({
        type: 'warning',
        text: 'MP3 তৈরি করার আগে টেক্সট বক্সে কিছু লিখুন।',
      });
      return;
    }

    setIsDownloadingMp3(true);
    setFeedback({
      type: 'info',
      text: cloudReady
        ? 'Google Cloud TTS দিয়ে MP3 তৈরি হচ্ছে, একটু অপেক্ষা করুন...'
        : 'ন্যাচারাল হিউম্যান ভয়েস অডিও তৈরি হচ্ছে, একটু অপেক্ষা করুন...',
    });

    try {
      const result = await voiceController.downloadMp3(
        analyzedSentences,
        settings.gender,
        apiKey,
        voiceProfile
      );
      setFeedback({
        type: result.ok ? 'success' : 'warning',
        text: result.message,
      });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'MP3 তৈরি করতে সমস্যা হয়েছে। API Key যাচাই করুন।';
      setFeedback({ type: 'warning', text: message });
    } finally {
      setIsDownloadingMp3(false);
    }
  }, [analyzedSentences, cloudReady, settings.gender, apiKey, voiceProfile]);

  const handleClear = useCallback(() => {
    handleStop();
    setText('');
    setActivePresetId(null);
    setFeedback(null);
  }, [handleStop]);

  const handleSelectPreset = useCallback(
    (preset: VoicePreset) => {
      handleStop();
      setText(preset.text);
      setActivePresetId(preset.id);
      setSettings((prev) => ({
        ...prev,
        gender: preset.recommendedGender,
        autoDetect: true,
        speed: 1.0,
        pitch: 1.0,
        volume: 1.0,
      }));
      setFeedback(null);
    },
    [handleStop]
  );

  const handleToggleAutoDetect = useCallback(() => {
    setSettings((prev) => {
      const nextAuto = !prev.autoDetect;
      if (nextAuto) {
        return { ...prev, autoDetect: true, speed: 1.0, pitch: 1.0, volume: 1.0 };
      }
      const profile = EMOTION_PROFILES[prev.manualEmotion];
      return {
        ...prev,
        autoDetect: false,
        speed: profile.speed,
        pitch: profile.pitch,
        volume: profile.volume,
      };
    });
  }, []);

  const handleSelectManualEmotion = useCallback((emotion: EmotionId) => {
    const profile = EMOTION_PROFILES[emotion];
    setSettings((prev) => ({
      ...prev,
      autoDetect: false,
      manualEmotion: emotion,
      speed: profile.speed,
      pitch: profile.pitch,
      volume: profile.volume,
    }));
  }, []);

  const handleResetSliders = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      speed: 1.0,
      pitch: 1.0,
      volume: 1.0,
    }));
  }, []);

  const { isEmbedMode, hideHeaderInEmbed, hideFooterInEmbed } = useMemo(() => {
    const queryEmbed =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('embed') === '1'
        : false;
    const queryHideHeader =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('hideHeader') === '1'
        : false;
    const queryHideFooter =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('hideFooter') === '1'
        : false;

    return {
      isEmbedMode: typeof embedMode === 'boolean' ? embedMode : queryEmbed,
      hideHeaderInEmbed: typeof hideHeader === 'boolean' ? hideHeader : queryHideHeader,
      hideFooterInEmbed: typeof hideFooter === 'boolean' ? hideFooter : queryHideFooter,
    };
  }, [embedMode, hideHeader, hideFooter]);

  useEffect(() => {
    if (!isEmbedMode || typeof window === 'undefined' || window.parent === window) {
      return;
    }
    const notifyParentHeight = () => {
      const h = Math.max(
        document.body?.scrollHeight || 0,
        document.documentElement?.scrollHeight || 0
      );
      if (h > 0) {
        window.parent.postMessage({ type: 'entire-creator:resize', height: h }, '*');
      }
    };
    notifyParentHeight();
    const ro = new ResizeObserver(() => notifyParentHeight());
    ro.observe(document.documentElement);
    const timer = window.setInterval(notifyParentHeight, 1200);
    return () => {
      ro.disconnect();
      window.clearInterval(timer);
    };
  }, [isEmbedMode]);

  return (
    <div
      className={`flex min-h-screen flex-col bg-[#090B0F] text-slate-100${
        className ? ` ${className}` : ''
      }`}
    >
      {!hideHeaderInEmbed && (
        <Header onOpenHtmlExport={() => setIsExportModalOpen(true)} />
      )}

      <main
        className={`mx-auto w-full max-w-[1220px] flex-1 px-4 sm:px-6 ${
          isEmbedMode ? 'py-4 sm:py-6' : 'py-6 sm:py-9'
        }`}
      >
        {/* Studio Overview & Quick Section Navigator */}
        <section className="mb-8 border-b border-white/[0.08] pb-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h1 className="font-display text-balance text-2xl font-extrabold tracking-tight text-slate-50 sm:text-3xl">
                Entire Creator — Bangla Voice &amp; Video Studio
              </h1>
              <p className="mt-1.5 text-base leading-relaxed text-slate-400">
                বাংলা লিখুন, প্রতিটি বাক্যের ইমোশন অটোমেটিক ধরে রিয়েলিস্টিক মানুষের কণ্ঠে ভয়েস ও প্রো ভিডিও তৈরি করুন।
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span>
                ভয়েস ইঞ্জিন:{' '}
                <strong className="font-semibold text-slate-100">
                  {cloudReady ? 'Google Cloud TTS (MP3)' : 'Natural Human Voice (bn-BD)'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                মোড:{' '}
                <strong className="font-semibold text-emerald-400">
                  {settings.autoDetect
                    ? 'Auto Emotion ON'
                    : `Manual (${EMOTION_PROFILES[settings.manualEmotion].label})`}
                </strong>
              </span>
            </div>
          </div>

          <div
            aria-label="Studio chapters"
            className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
          >
            <a
              href="#studio"
              className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#11151D] px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:border-emerald-500/40 hover:text-white"
            >
              <span>০১ · ভয়েস মেকার</span>
              <span className="font-mono-num text-[11px] text-emerald-400 transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </a>
            <a
              href="#step-2-video"
              className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#11151D] px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:border-emerald-500/40 hover:text-white"
            >
              <span>০২ · গল্প ও ভিডিও</span>
              <span className="font-mono-num text-[11px] text-emerald-400 transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </a>
            <a
              href="#dashboard-analytics"
              className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#11151D] px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:border-emerald-500/40 hover:text-white"
            >
              <span>০৩ · ড্যাশবোর্ড ও পার্ট-২</span>
              <span className="font-mono-num text-[11px] text-emerald-400 transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </a>
            <a
              href="#creative-modes-grid"
              className="group flex items-center justify-between rounded-xl border border-white/[0.08] bg-[#11151D] px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:border-emerald-500/40 hover:text-white"
            >
              <span>০৪ · ভাইরাল / নাটক / ৩-পোস্ট</span>
              <span className="font-mono-num text-[11px] text-emerald-400 transition-transform group-hover:translate-x-0.5">
                →
              </span>
            </a>
          </div>
        </section>

        {/* Google Cloud TTS API KEY Box */}
        <section id="api-setup" className="studio-card mb-7 p-4 sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              <label
                htmlFor="cloud-api-key"
                className="text-sm font-semibold text-slate-100"
              >
                API KEY (Google Cloud Text-to-Speech)
              </label>
            </div>

            <div className="flex w-full max-w-xl items-center gap-2">
              <div className="relative flex-1">
                <input
                  ref={apiInputRef}
                  id="cloud-api-key"
                  type={showApiKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="PASTE_YOUR_KEY_HERE (না দিলেও ফ্রি হিউম্যান ভয়েস চলবে)"
                  autoComplete="off"
                  className="studio-input font-mono-num min-h-[44px] py-2 pr-11 pl-3.5 text-sm placeholder:font-sans"
                />
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  aria-label={showApiKey ? 'API Key লুকান' : 'API Key দেখুন'}
                  className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100"
                >
                  {showApiKey ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {apiKey && (
                <button
                  type="button"
                  onClick={() => setApiKey('')}
                  className="btn-studio-secondary min-h-[44px] px-3.5 text-xs"
                >
                  মুছুন
                </button>
              )}
            </div>
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-slate-400 sm:text-sm">
            Free API Key pete{' '}
            <a
              href="https://console.cloud.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-400 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-300"
            >
              console.cloud.google.com
            </a>{' '}
            e giye Text-to-Speech API enable kore key nin - Proti mase 10 lakh okkhor FREE
          </p>
        </section>

        {/* 5 Ready-Made Preset Buttons */}
        <section id="presets" className="mb-7">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-100">
              ০১. রেডি প্রিসেট বাটন — এক চাপে স্ক্রিপ্ট চলে আসবে
            </h2>
            <span className="text-xs text-slate-500">৫টি জনপ্রিয় ফরম্যাট</span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {VOICE_PRESETS.map((preset, idx) => {
              const isSelected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`flex min-h-[84px] flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                    isSelected
                      ? 'border-emerald-500/80 bg-emerald-500/[0.12] text-white shadow-[inset_0_1px_0_rgba(16,185,129,0.28)]'
                      : 'border-white/[0.08] bg-[#11151D] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] hover:border-white/[0.22] hover:bg-[#171D28]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-mono-num text-[11px] font-semibold text-emerald-400">
                      0{idx + 1}
                    </span>
                    <span className="text-[11px] text-slate-400">{preset.title}</span>
                  </div>
                  <span className="mt-2 text-sm font-bold leading-snug sm:text-[15px]">
                    {preset.banglaTitle}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main 2-Column Voice Studio */}
        <div
          id="studio"
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.45fr_1fr]"
        >
          {/* Left Column: Text Box + Primary Action Buttons + Per-Sentence Emotion Preview */}
          <div className="space-y-6">
            <section className="studio-card p-5 sm:p-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="bangla-text-input"
                  className="font-display text-lg font-bold text-slate-50"
                >
                  এখানে বাংলা টেক্সট লিখুন
                </label>

                <div className="font-mono-num flex items-center gap-2 text-xs text-slate-400">
                  <span>{text.length} অক্ষর</span>
                  <span aria-hidden="true">·</span>
                  <span>{analyzedSentences.length} বাক্য</span>
                </div>
              </div>

              <textarea
                id="bangla-text-input"
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setActivePresetId(null);
                }}
                rows={6}
                placeholder="বাংলায় বা বাংলিশে লিখুন... যেমন: Assalamualaikum, Desher sera offer cholche Entirebazar e!"
                className="studio-input min-h-[180px] resize-y p-4 text-lg leading-relaxed sm:text-[19px]"
              />

              {/* Big Studio Transport Action Buttons */}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_0.9fr_1.3fr_0.8fr]">
                <button
                  type="button"
                  onClick={handlePlayAll}
                  className="btn-studio-primary min-h-[54px] px-5 py-3 text-base"
                >
                  <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                  <span>{isPlaying ? 'আবার PLAY' : 'PLAY'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleStop}
                  disabled={!isPlaying}
                  className="btn-studio-danger min-h-[54px] px-4 py-3 text-base"
                >
                  <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>STOP</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadMp3}
                  disabled={isDownloadingMp3}
                  className="btn-studio-amber min-h-[54px] px-4 py-3 text-base"
                >
                  {isDownloadingMp3 ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Download className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>MP3 DOWNLOAD</span>
                </button>

                <button
                  type="button"
                  onClick={handleClear}
                  className="btn-studio-secondary min-h-[54px] px-4 py-3 text-sm"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>CLEAR</span>
                </button>
              </div>

              {/* Active Playback Indicator (only rendered while actually playing) */}
              {isPlaying && (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.1] px-4 py-3 text-sm text-emerald-200">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-4 items-end gap-0.5" aria-hidden="true">
                      <span className="audio-bar h-4 w-1 rounded-full bg-emerald-400" />
                      <span
                        className="audio-bar h-4 w-1 rounded-full bg-emerald-400"
                        style={{ animationDelay: '140ms' }}
                      />
                      <span
                        className="audio-bar h-4 w-1 rounded-full bg-emerald-400"
                        style={{ animationDelay: '280ms' }}
                      />
                      <span
                        className="audio-bar h-4 w-1 rounded-full bg-emerald-400"
                        style={{ animationDelay: '420ms' }}
                      />
                    </span>
                    <span className="font-medium">
                      ভয়েস চলছে —{' '}
                      {activeEngine === 'cloud'
                        ? 'Google Cloud Studio Voice'
                        : activeEngine === 'gemini'
                          ? 'Natural Human Voice (bn-BD)'
                          : 'Browser Voice (bn-BD)'}
                    </span>
                  </div>
                  {activeSentenceIndex >= 0 && (
                    <span className="font-mono-num text-xs text-emerald-300">
                      বাক্য {activeSentenceIndex + 1}/{analyzedSentences.length}
                    </span>
                  )}
                </div>
              )}

              {/* Contextual Feedback Banner */}
              {feedback && (
                <div
                  role="status"
                  className={`mt-4 rounded-xl border px-4 py-3 text-sm leading-relaxed ${
                    feedback.type === 'success'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                      : feedback.type === 'warning'
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border-sky-500/35 bg-sky-500/10 text-sky-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </section>

            {/* Sentence-by-sentence Auto Emotion Detection Breakdown */}
            <SentenceBreakdown
              sentences={analyzedSentences}
              activeSentenceIndex={activeSentenceIndex}
              isPlaying={isPlaying}
              onPlaySingleSentence={handlePlaySingleSentence}
            />
          </div>

          {/* Right Column: Emotion Controls, Voice Selection & Sliders, Keyword Guide */}
          <div className="space-y-6">
            <StudioControls
              settings={settings}
              availableBanglaVoicesCount={banglaVoiceCount}
              onToggleAutoDetect={handleToggleAutoDetect}
              onSelectManualEmotion={handleSelectManualEmotion}
              onSelectGender={(gender: VoiceGender) =>
                setSettings((prev) => ({ ...prev, gender }))
              }
              onChangeSpeed={(speed: number) =>
                setSettings((prev) => ({ ...prev, speed }))
              }
              onChangePitch={(pitch: number) =>
                setSettings((prev) => ({ ...prev, pitch }))
              }
              onChangeVolume={(volume: number) =>
                setSettings((prev) => ({ ...prev, volume }))
              }
              onResetSliders={handleResetSliders}
            />

            {/* Compact Emotion Trigger Words Reference */}
            <section className="studio-card p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-slate-50">
                কোন শব্দে কোন ইমোশন ধরবে?
              </h2>
              <div className="mt-3.5 divide-y divide-white/[0.06] text-sm">
                {SELECTABLE_EMOTIONS.map((id) => {
                  const em = EMOTION_PROFILES[id];
                  const sampleWords = em.keywords.slice(0, 4).join(', ');
                  return (
                    <div
                      key={id}
                      className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-semibold ${em.accentClass}`}>
                          {em.emoji} {em.label} — {em.styleNote}
                        </span>
                        <span className="font-mono-num shrink-0 text-xs text-slate-400">
                          {em.speed}x / P {em.pitch}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">{sampleWords}</p>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>

        {/* STEP 2: Video Maker & Facebook Page Reels Publisher */}
        <VideoMakerSection
          voiceText={text}
          analyzedSentences={analyzedSentences}
          gender={settings.gender}
          googleApiKey={apiKey}
          voiceProfile={voiceProfile}
          onChangeVoiceProfile={setVoiceProfile}
        />

        {/* 9 Creator Suite Cards */}
        <ExtraCreatorSuite googleApiKey={apiKey} voiceProfile={voiceProfile} />
      </main>

      {!hideFooterInEmbed && (
        <footer className="mt-14 border-t border-white/[0.08] bg-[#07090D] py-7">
          <div className="mx-auto flex max-w-[1220px] flex-col items-center justify-between gap-2 px-4 text-sm text-slate-400 sm:flex-row sm:px-6">
            <p className="font-medium text-slate-200">
              Made in &quot;Entirebazar&quot; Team ,Dhaka Bangladesh
            </p>
            <p className="text-xs text-slate-500">
              Entire Creator · Bangla Voice &amp; Video Studio
            </p>
          </div>
        </footer>
      )}

      <SingleHtmlModal
        isOpen={isExportModalOpen}
        apiKey={apiKey}
        onClose={() => setIsExportModalOpen(false)}
      />
    </div>
  );
}

export default EntireCreatorStudio;
