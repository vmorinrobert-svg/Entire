import {
  ArrowLeft,
  Baby,
  BarChart3,
  BookOpen,
  Bookmark,
  Check,
  Crown,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Loader2,
  Mic,
  Music,
  PenTool,
  Play,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  User,
  UserCheck,
  UserRound,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BazarVideoItem, CreatorProfileState } from '../types/bazar';
import type { SavedStudioVideoItem } from '../utils/savedVideosStore';
import type {
  EmotionId,
  ProAnalyticsSummary,
  StudioMusicMood,
  VoiceCharacterRole,
  VoiceGender,
  VoiceSettings,
} from '../types/voice';
import { EMOTION_PROFILES, SELECTABLE_EMOTIONS } from '../utils/emotionEngine';
import {
  applyScriptPlaceholders,
  READY_SCRIPTS_100,
  SCRIPT_CATEGORIES,
  type ReadyScriptItem,
} from '../utils/scriptLibraryData';
import type { StorySegment } from '../utils/videoMakerEngine';
import { LanguageRegionPicker } from './LanguageRegionPicker';

interface ToolPageHeaderProps {
  title: string;
  subtitle: string;
  onBack: () => void;
}

export function ToolPageHeader({ title, subtitle, onBack }: ToolPageHeaderProps) {
  return (
    <header className="mb-5 flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="হোমপেজে ফিরে যান"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition-colors hover:border-emerald-300 hover:text-emerald-700"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="font-display truncate text-xl font-extrabold text-slate-900 sm:text-2xl">
            {title}
          </h1>
          <p className="truncate text-xs text-slate-500 sm:text-sm">{subtitle}</p>
        </div>
      </div>

      <a
        href="/premium.html"
        className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 text-xs font-extrabold text-amber-900 hover:bg-amber-100"
      >
        <Crown className="h-3.5 w-3.5 text-amber-600" />
        <span>Pro / Business</span>
      </a>
    </header>
  );
}

/* ============================================================================
 * 1. DEDICATED AI GOLPO + 100 SCRIPTS PAGE (গল্প তৈরি)
 * ========================================================================== */
interface AiGolpoPageProps {
  languageRegion: string;
  onBack: () => void;
  onApplyScript: (payload: {
    text: string;
    title: string;
    emotion?: EmotionId;
    goToVideo?: boolean;
    durationSec?: number;
  }) => void;
}

export function AiGolpoPage({
  languageRegion,
  onBack,
  onApplyScript,
}: AiGolpoPageProps) {
  const [tab, setTab] = useState<'ai' | 'library'>('ai');
  const [aiPrompt, setAiPrompt] = useState('আমাকে একটা ভূতের গল্প দাও');
  const [durationSec, setDurationSec] = useState(120);
  const [isWriting, setIsWriting] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [generatedDraft, setGeneratedDraft] = useState<{
    title: string;
    fullScriptText: string;
    emotion: EmotionId;
  } | null>(null);

  const [selectedCat, setSelectedCat] = useState<ReadyScriptItem['category'] | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customName, setCustomName] = useState('রাফি');
  const [customPlace, setCustomPlace] = useState('ঢাকা');

  const filteredScripts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return READY_SCRIPTS_100.filter((item) => {
      if (selectedCat !== 'all' && item.category !== selectedCat) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.templateText.toLowerCase().includes(q)
      );
    });
  }, [selectedCat, searchQuery]);

  const handleWriteStory = async () => {
    if (!aiPrompt.trim()) {
      setAiError('আগে লিখুন আপনি কী ধরনের গল্প বা স্ক্রিপ্ট চান।');
      return;
    }
    setIsWriting(true);
    setAiError(null);
    try {
      const res = await fetch('/api/ai/write-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt.trim(), languageRegion, durationSec }),
      });
      const json = (await res.json()) as {
        title?: string;
        fullScriptText?: string;
        emotion?: EmotionId;
        error?: string;
      };
      if (!res.ok || !json.fullScriptText) {
        throw new Error(json.error || 'স্ক্রিপ্ট তৈরি করা যায়নি।');
      }
      setGeneratedDraft({
        title: json.title || aiPrompt.trim(),
        fullScriptText: json.fullScriptText,
        emotion: json.emotion || 'sad',
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI রাইটার ব্যর্থ হয়েছে।');
    } finally {
      setIsWriting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ToolPageHeader
        title="গল্প তৈরি ও ১০০ রেডি স্ক্রিপ্ট"
        subtitle="AI দিয়ে নতুন গল্প লিখুন অথবা রেডি স্ক্রিপ্টে শুধু নাম বদলে ব্যবহার করুন"
        onBack={onBack}
      />

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('ai')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-bold transition-colors ${
            tab === 'ai'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" /> AI দিয়ে গল্প লিখুন
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab('library')}
          className={`min-h-[44px] rounded-xl px-4 text-sm font-bold transition-colors ${
            tab === 'library'
              ? 'bg-emerald-600 text-white'
              : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" /> ১০০ রেডি স্ক্রিপ্ট
          </span>
        </button>
      </div>

      {tab === 'ai' ? (
        <section className="studio-card space-y-4 p-5 sm:p-6">
          <div>
            <label htmlFor="page-ai-prompt" className="mb-1.5 block text-sm font-bold text-slate-900">
              কী ধরনের গল্প বা ভিডিও স্ক্রিপ্ট চান?
            </label>
            <textarea
              id="page-ai-prompt"
              rows={3}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="যেমন: আমাকে একটা ভূতের গল্প দাও / ঈদের শপ প্রোমো স্ক্রিপ্ট লিখে দাও"
              className="studio-input p-3.5 text-sm sm:text-base"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              'আমাকে একটা ভূতের গল্প দাও',
              'মা ও ছেলের আবেগঘন গল্প দাও',
              'ঈদ কালেকশন দোকানের বিজ্ঞাপন',
              'পাবনার মজার ফানি গল্প দাও',
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setAiPrompt(q)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
              >
                {q}
              </button>
            ))}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span>গল্পের সময়সীমা (৩০ সেকেন্ড থেকে ৮ মিনিট)</span>
              <span className="font-mono-num text-emerald-700">
                {durationSec < 60 ? `${durationSec} সে.` : `${Math.round((durationSec / 60) * 10) / 10} মি.`}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {([
                { sec: 30, label: '৩০ সে.' },
                { sec: 60, label: '১ মি.' },
                { sec: 120, label: '২ মি.' },
                { sec: 180, label: '৩ মি.' },
                { sec: 300, label: '৫ মি.' },
                { sec: 420, label: '৭ মি.' },
                { sec: 480, label: '৮ মি.' },
              ]).map((d) => (
                <button
                  key={d.sec}
                  type="button"
                  onClick={() => setDurationSec(d.sec)}
                  className={`font-mono-num rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                    durationSec === d.sec
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {aiError && <p className="text-sm font-bold text-rose-600">{aiError}</p>}

          <button
            type="button"
            disabled={isWriting}
            onClick={() => void handleWriteStory()}
            className="btn-studio-primary min-h-[48px] w-full text-sm sm:w-auto sm:px-6"
          >
            {isWriting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> AI গল্প লিখছে...
              </>
            ) : (
              <>
                <PenTool className="h-4 w-4" /> AI দিয়ে স্ক্রিপ্ট তৈরি করুন
              </>
            )}
          </button>

          {generatedDraft && (
            <div className="mt-4 space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
              <p className="text-base font-extrabold text-slate-900">{generatedDraft.title}</p>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-800">
                {generatedDraft.fullScriptText}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onApplyScript({
                      title: generatedDraft.title,
                      text: generatedDraft.fullScriptText,
                      emotion: generatedDraft.emotion,
                      goToVideo: false,
                      durationSec,
                    })
                  }
                  className="btn-studio-secondary min-h-[44px] px-4 text-xs font-bold"
                >
                  <Check className="h-4 w-4 text-emerald-600" /> টেক্সট টু ভয়েসে নিন
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onApplyScript({
                      title: generatedDraft.title,
                      text: generatedDraft.fullScriptText,
                      emotion: generatedDraft.emotion,
                      goToVideo: true,
                      durationSec,
                    })
                  }
                  className="btn-studio-primary min-h-[44px] px-4 text-xs"
                >
                  <Film className="h-4 w-4" /> সরাসরি গল্প থেকে ভিডিও বানান
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-4">
          <div className="studio-card grid gap-3 p-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">স্ক্রিপ্ট খুঁজুন</label>
              <div className="relative">
                <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="খুঁজুন..."
                  className="studio-input min-h-[42px] pr-3 pl-9 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">নিজের নাম বসান</label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="studio-input min-h-[42px] px-3 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">শহর / জায়গার নাম</label>
              <input
                type="text"
                value={customPlace}
                onChange={(e) => setCustomPlace(e.target.value)}
                className="studio-input min-h-[42px] px-3 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCat('all')}
              className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                selectedCat === 'all'
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              সব ({READY_SCRIPTS_100.length})
            </button>
            {SCRIPT_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                  selectedCat === c.id
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filteredScripts.slice(0, 30).map((item) => {
              const filled = applyScriptPlaceholders(item.templateText, customName, customPlace);
              return (
                <article key={item.id} className="studio-card flex flex-col justify-between gap-3 p-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-emerald-700">
                      {item.categoryLabel}
                    </span>
                    <h3 className="mt-0.5 text-sm font-extrabold text-slate-900">{item.title}</h3>
                    <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                      {filled}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        onApplyScript({
                          title: item.title,
                          text: filled,
                          emotion: item.recommendedEmotion,
                          goToVideo: false,
                        })
                      }
                      className="btn-studio-secondary min-h-[38px] flex-1 text-xs"
                    >
                      ভয়েসে নিন
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onApplyScript({
                          title: item.title,
                          text: filled,
                          emotion: item.recommendedEmotion,
                          goToVideo: true,
                        })
                      }
                      className="btn-studio-primary min-h-[38px] flex-1 text-xs"
                    >
                      ভিডিও বানান
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

/* ============================================================================
 * 2. DEDICATED VOICE RECORDER PAGE (ভয়েস রেকর্ড)
 * ========================================================================== */
interface RecordVoicePageProps {
  languageRegion: string;
  onBack: () => void;
  onCompleteStory: (payload: {
    transcript: string;
    title: string;
    caption: string;
    hashtags: string;
    fullScriptText: string;
    segments: StorySegment[];
  }) => void;
}

export function RecordVoicePage({
  languageRegion,
  onBack,
  onCompleteStory,
}: RecordVoicePageProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [recordedUrl, setRecordedUrl] = useState<string>('');
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [liveHintText, setLiveHintText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const startRecording = async () => {
    setErrorMsg(null);
    setLiveHintText('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
      };

      recorder.start(250);
      setIsRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setErrorMsg('মাইক্রোফোন অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে Mic Allow করুন।');
    }
  };

  const stopRecording = () => {
    window.clearInterval(timerRef.current);
    setIsRecording(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleTurnIntoVideo = async () => {
    if (!recordedBlob) return;
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => {
          const s = String(reader.result || '');
          resolve(s.includes(',') ? s.split(',')[1] : s);
        };
        reader.onerror = () => reject(new Error('অডিও পড়া যায়নি।'));
        reader.readAsDataURL(recordedBlob);
      });

      const res = await fetch('/api/voice-to-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: recordedBlob.type || 'audio/webm',
          hintTranscript: liveHintText.trim(),
          languageRegion,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.segments) {
        throw new Error(json.error || 'ভয়েস থেকে ভিডিও স্ক্রিপ্ট তৈরি করা যায়নি।');
      }
      onCompleteStory({
        transcript: json.transcript || liveHintText,
        title: json.title || 'আমার রেকর্ড করা গল্প',
        caption: json.caption || '',
        hashtags: json.hashtags || '#EntireCreator',
        fullScriptText: json.fullScriptText || '',
        segments: json.segments,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'প্রসেসিং ব্যর্থ হয়েছে।');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ToolPageHeader
        title="ভয়েস রেকর্ড স্টুডিও"
        subtitle="মুখে বলুন — রেকর্ড শুনুন, ডাউনলোড করুন বা এক ক্লিকে ভিডিও বানান"
        onBack={onBack}
      />

      <section className="studio-card p-6 text-center sm:p-8">
        <div className="mx-auto mb-4 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 shadow-inner">
          <Mic className={`h-11 w-11 ${isRecording ? 'animate-pulse text-rose-600' : ''}`} />
        </div>

        <p className="font-mono-num text-3xl font-extrabold text-slate-900">
          {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
        </p>
        <p className="mt-1 text-xs font-semibold text-slate-500">
          {isRecording ? 'রেকর্ডিং চলছে... কথা বলুন' : 'শুরু করতে নিচের বাটনে চাপুন'}
        </p>

        <div className="mt-5 flex justify-center gap-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="btn-studio-primary min-h-[52px] px-7 text-sm"
            >
              <Mic className="h-5 w-5" /> রেকর্ড শুরু করুন
            </button>
          ) : (
            <button
              type="button"
              onClick={stopRecording}
              className="btn-studio-danger min-h-[52px] px-7 text-sm"
            >
              <Square className="h-4 w-4 fill-current" /> রেকর্ড থামান
            </button>
          )}
        </div>

        {recordedUrl && (
          <div className="mt-6 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 text-left">
            <p className="text-xs font-extrabold text-emerald-900">রেকর্ড করা ভয়েস:</p>
            <audio src={recordedUrl} controls className="w-full" />
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                ঐচ্ছিক নোট / আপনি যা বলেছেন (AI আরও নিখুঁত করতে):
              </label>
              <input
                type="text"
                value={liveHintText}
                onChange={(e) => setLiveHintText(e.target.value)}
                placeholder="যেমন: একটি গ্রামের রিকশাচালকের গল্প..."
                className="studio-input min-h-[42px] px-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2.5">
              <a
                href={recordedUrl}
                download={`voice-record-${Date.now()}.webm`}
                className="btn-studio-secondary min-h-[44px] px-4 text-xs"
              >
                <Download className="h-4 w-4" /> অডিও ডাউনলোড
              </a>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => void handleTurnIntoVideo()}
                className="btn-studio-primary min-h-[44px] flex-1 px-4 text-xs"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> ভিডিও স্ক্রিপ্ট তৈরি হচ্ছে...
                  </>
                ) : (
                  <>
                    <Film className="h-4 w-4" /> এই ভয়েস থেকে ভিডিও বানান →
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {errorMsg && <p className="mt-4 text-sm font-bold text-rose-600">{errorMsg}</p>}
      </section>
    </div>
  );
}

/* ============================================================================
 * 3. DEDICATED VOICE & AUDIO EDITOR PAGE (ভয়েস এডিটর)
 * ========================================================================== */
interface VoiceEditorPageProps {
  text: string;
  onChangeText: (t: string) => void;
  settings: VoiceSettings;
  musicMood: StudioMusicMood;
  isPlaying: boolean;
  isDownloadingMp3: boolean;
  onToggleAutoDetect: () => void;
  onSelectManualEmotion: (emotion: EmotionId) => void;
  onSelectMusicMood: (mood: StudioMusicMood) => void;
  onChangeSpeed: (v: number) => void;
  onChangePitch: (v: number) => void;
  onChangeVolume: (v: number) => void;
  onResetSliders: () => void;
  onPlay: () => void;
  onStop: () => void;
  onDownloadMp3: () => void;
  onBack: () => void;
}

const MUSIC_MOODS: Array<{ id: StudioMusicMood; label: string }> = [
  { id: 'ambient', label: 'স্বাভাবিক' },
  { id: 'cry', label: 'কান্নার মিউজিক' },
  { id: 'horror', label: 'ভয়ের মিউজিক' },
  { id: 'funny', label: 'মজার মিউজিক' },
  { id: 'none', label: 'বন্ধ' },
];

export function VoiceEditorPage({
  text,
  onChangeText,
  settings,
  musicMood,
  isPlaying,
  isDownloadingMp3,
  onToggleAutoDetect,
  onSelectManualEmotion,
  onSelectMusicMood,
  onChangeSpeed,
  onChangePitch,
  onChangeVolume,
  onResetSliders,
  onPlay,
  onStop,
  onDownloadMp3,
  onBack,
}: VoiceEditorPageProps) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ToolPageHeader
        title="ভয়েস এডিটর"
        subtitle="ভয়েসের গতি, পিচ, ইমোশন ও ব্যাকগ্রাউন্ড মিউজিক টিউন করুন"
        onBack={onBack}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="studio-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">ইমোশন ও মিউজিক</h2>
            <button
              type="button"
              onClick={onToggleAutoDetect}
              className={`min-h-[38px] rounded-xl px-3 text-xs font-bold ${
                settings.autoDetect ? 'bg-emerald-600 text-white' : 'border border-slate-200 bg-white text-slate-700'
              }`}
            >
              {settings.autoDetect ? 'Auto Emotion ON' : 'Manual Mode'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {SELECTABLE_EMOTIONS.map((id) => {
              const p = EMOTION_PROFILES[id];
              const active = !settings.autoDetect && settings.manualEmotion === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectManualEmotion(id)}
                  className={`min-h-[44px] rounded-xl border px-3 text-left text-xs font-bold ${
                    active ? `${p.borderClass} ${p.surfaceClass} text-slate-950` : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {p.emoji} {p.label}
                </button>
              );
            })}
          </div>

          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <Music className="h-3.5 w-3.5 text-emerald-600" /> ব্যাকগ্রাউন্ড মিউজিক
            </p>
            <div className="flex flex-wrap gap-2">
              {MUSIC_MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMusicMood(m.id)}
                  className={`min-h-[38px] rounded-xl border px-3 text-xs font-bold ${
                    musicMood === m.id
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="studio-card space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-slate-900">স্পিড, পিচ ও ভলিউম</h2>
            <button
              type="button"
              onClick={onResetSliders}
              className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"
            >
              <RotateCcw className="h-3.5 w-3.5" /> রিসেট
            </button>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs font-bold">
              <span>ভয়েস স্পিড</span>
              <span className="font-mono-num text-emerald-700">{settings.speed.toFixed(2)}x</span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.5"
              step="0.05"
              value={settings.speed}
              onChange={(e) => onChangeSpeed(Number(e.target.value))}
              className="studio-slider"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs font-bold">
              <span>ভয়েস পিচ (Tone)</span>
              <span className="font-mono-num text-emerald-700">{settings.pitch.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.05"
              value={settings.pitch}
              onChange={(e) => onChangePitch(Number(e.target.value))}
              className="studio-slider"
            />
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs font-bold">
              <span>ভলিউম</span>
              <span className="font-mono-num text-emerald-700">{Math.round(settings.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0.3"
              max="1"
              step="0.05"
              value={settings.volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="studio-slider"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700">টেস্ট স্ক্রিপ্ট</label>
            <textarea
              rows={2}
              value={text}
              onChange={(e) => onChangeText(e.target.value)}
              className="studio-input p-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onPlay} className="btn-studio-primary min-h-[46px] flex-1 text-xs">
              <Play className="h-4 w-4 fill-current" /> {isPlaying ? 'আবার শুনুন' : 'প্রিভিউ শুনুন'}
            </button>
            <button
              type="button"
              onClick={onStop}
              disabled={!isPlaying}
              className="btn-studio-danger min-h-[46px] px-4 text-xs"
            >
              থামান
            </button>
            <button
              type="button"
              disabled={isDownloadingMp3}
              onClick={onDownloadMp3}
              className="btn-studio-amber min-h-[46px] px-4 text-xs"
            >
              {isDownloadingMp3 ? '...' : 'MP3'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
 * 4. DEDICATED CHOOSE VOICE & LANGUAGE PAGE (ভয়েস সিলেক্ট)
 * ========================================================================== */
interface ChooseVoicePageProps {
  voiceRole: VoiceCharacterRole;
  gender: VoiceGender;
  languageRegion: string;
  isPlaying: boolean;
  onSelectVoiceRole: (role: VoiceCharacterRole) => void;
  onSelectGender: (g: VoiceGender) => void;
  onChangeLanguage: (lang: string) => void;
  onPlaySample: () => void;
  onStop: () => void;
  onBack: () => void;
}

const CHARACTER_CARDS: Array<{
  id: VoiceCharacterRole;
  title: string;
  sub: string;
  icon: typeof User;
}> = [
  { id: 'male', title: 'ছেলে (Adult Male)', sub: 'গভীর ও স্পষ্ট বর্ণনা', icon: User },
  { id: 'female', title: 'মেয়ে (Adult Female)', sub: 'মধুর ও প্রাণবন্ত কণ্ঠ', icon: UserRound },
  { id: 'child', title: 'বাচ্চা (Child Voice)', sub: 'ছোটদের ছড়া ও গল্প', icon: Baby },
  { id: 'elder', title: 'বুড়া মানুষ (Elder Voice)', sub: 'গম্ভীর প্রবীণ কণ্ঠস্বর', icon: UserCheck },
];

export function ChooseVoicePage({
  voiceRole,
  languageRegion,
  isPlaying,
  onSelectVoiceRole,
  onChangeLanguage,
  onPlaySample,
  onStop,
  onBack,
}: ChooseVoicePageProps) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ToolPageHeader
        title="ভয়েস ও ভাষা সিলেক্ট করুন"
        subtitle="ছেলে, মেয়ে, বাচ্চা বা বুড়া ভয়েস এবং বাংলাদেশের আঞ্চলিক ও বিদেশের ভাষা বেছে নিন"
        onBack={onBack}
      />

      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CHARACTER_CARDS.map((card) => {
          const Icon = card.icon;
          const active = voiceRole === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectVoiceRole(card.id)}
              className={`flex min-h-[120px] flex-col items-center justify-center rounded-2xl border p-4 text-center transition-all ${
                active
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-sm'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-300'
              }`}
            >
              <span
                className={`mb-2 flex h-12 w-12 items-center justify-center rounded-2xl ${
                  active ? 'bg-emerald-600 text-white' : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                <Icon className="h-6 w-6" />
              </span>
              <span className="text-sm font-extrabold">{card.title}</span>
              <span className="mt-0.5 text-[11px] text-slate-500">{card.sub}</span>
            </button>
          );
        })}
      </section>

      <LanguageRegionPicker value={languageRegion} onChange={onChangeLanguage} />

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onPlaySample}
          className="btn-studio-primary min-h-[48px] px-6 text-sm"
        >
          <Volume2 className="h-4 w-4" /> {isPlaying ? 'আবার ভয়েস শুনুন' : 'নির্বাচিত ভয়েস টেস্ট করুন'}
        </button>
        {isPlaying && (
          <button
            type="button"
            onClick={onStop}
            className="btn-studio-danger min-h-[48px] px-5 text-sm"
          >
            থামান
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
 * 5. DEDICATED MY PROJECTS PAGE (আমার প্রজেক্ট)
 * ========================================================================== */
interface MyProjectsPageProps {
  profile: CreatorProfileState;
  bazarItems: BazarVideoItem[];
  savedStudioVideos?: SavedStudioVideoItem[];
  analytics: ProAnalyticsSummary | null;
  onOpenBazar: () => void;
  onOpenPublish: () => void;
  onOpenOrders: () => void;
  onOpenSavedInStudio?: (item: SavedStudioVideoItem) => void;
  onDownloadSavedStudioVideo?: (item: SavedStudioVideoItem) => void;
  onPostSavedStudioVideo?: (item: SavedStudioVideoItem) => void;
  onDeleteSavedStudioVideo?: (id: string) => void;
  onBack: () => void;
}

export function MyProjectsPage({
  profile,
  bazarItems,
  savedStudioVideos = [],
  analytics,
  onOpenBazar,
  onOpenPublish,
  onOpenOrders,
  onOpenSavedInStudio,
  onDownloadSavedStudioVideo,
  onPostSavedStudioVideo,
  onDeleteSavedStudioVideo,
  onBack,
}: MyProjectsPageProps) {
  const myVideos = bazarItems.filter(
    (v) => v.creatorHandle === profile.handle || v.creatorName === profile.name
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ToolPageHeader
        title="আমার প্রজেক্ট ও ড্যাশবোর্ড"
        subtitle="আপনার তৈরি ও পাবলিশ করা সব ভিডিও এবং আজকের হিসাব"
        onBack={onBack}
      />

      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="studio-card p-4">
          <p className="text-xs font-bold text-slate-500">আজকে তৈরি</p>
          <p className="font-mono-num mt-1 text-2xl font-extrabold text-emerald-700">
            {analytics?.todayVideosCreated || 0}টি
          </p>
        </div>
        <div className="studio-card p-4">
          <p className="text-xs font-bold text-slate-500">মোট ডাউনলোড</p>
          <p className="font-mono-num mt-1 text-2xl font-extrabold text-slate-900">
            {analytics?.totalDownloads || 0}টি
          </p>
        </div>
        <div className="studio-card p-4">
          <p className="text-xs font-bold text-slate-500">পাবলিশড ভিডিও</p>
          <p className="font-mono-num mt-1 text-2xl font-extrabold text-slate-900">
            {myVideos.length}টি
          </p>
        </div>
        <div className="studio-card p-4">
          <p className="text-xs font-bold text-slate-500">মোট আয়</p>
          <p className="font-mono-num mt-1 text-2xl font-extrabold text-emerald-700">
            ৳ {profile.balanceBdt}
          </p>
        </div>
      </section>

      <section className="studio-card mb-5 p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Bookmark className="h-4 w-4 text-emerald-600" /> সেভ করা ভিডিও ({savedStudioVideos.length})
          </h2>
          <span className="text-xs text-slate-500">ডাউনলোড ও পোস্টের জন্য রেডি</span>
        </div>

        {savedStudioVideos.length === 0 ? (
          <p className="py-4 text-center text-sm text-slate-500">
            যেকোনো ভিডিওর নিচে &quot;সেভ করুন&quot; বাটনে চাপ দিলে এখানে জমা হবে।
          </p>
        ) : (
          <div className="space-y-2.5">
            {savedStudioVideos.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">{item.title}</p>
                  <p className="font-mono-num text-xs text-slate-500">
                    {item.category} · {item.aspectRatio} · {item.durationSec}s
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {onOpenSavedInStudio && (
                    <button
                      type="button"
                      onClick={() => onOpenSavedInStudio(item)}
                      className="btn-studio-secondary min-h-[34px] px-2.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5 fill-current text-emerald-600" /> চালান
                    </button>
                  )}
                  {onDownloadSavedStudioVideo && (
                    <button
                      type="button"
                      onClick={() => onDownloadSavedStudioVideo(item)}
                      className="btn-studio-primary min-h-[34px] px-2.5 text-xs"
                    >
                      <Download className="h-3.5 w-3.5" /> ডাউনলোড
                    </button>
                  )}
                  {onPostSavedStudioVideo && (
                    <button
                      type="button"
                      onClick={() => onPostSavedStudioVideo(item)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white hover:bg-slate-800"
                    >
                      <Send className="h-3.5 w-3.5" /> পোস্ট করুন
                    </button>
                  )}
                  {onDeleteSavedStudioVideo && (
                    <button
                      type="button"
                      aria-label="মুছুন"
                      onClick={() => onDeleteSavedStudioVideo(item.id)}
                      className="inline-flex min-h-[34px] items-center rounded-lg border border-rose-200 px-2 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="studio-card p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <FolderOpen className="h-4 w-4 text-emerald-600" /> আমার পাবলিশ করা ভিডিও
          </h2>
          <button
            type="button"
            onClick={onOpenPublish}
            className="btn-studio-primary min-h-[38px] px-3.5 text-xs"
          >
            + নতুন পাবলিশ
          </button>
        </div>

        {myVideos.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            এখনো কোনো প্রজেক্ট পাবলিশ করা হয়নি।
          </div>
        ) : (
          <div className="space-y-2.5">
            {myVideos.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{v.title}</p>
                  <p className="font-mono-num text-xs text-slate-500">
                    {v.category} · {v.views} ভিউ · {v.buyers.length} বিক্রি
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenBazar}
                  className="text-xs font-bold text-emerald-700"
                >
                  বাজারে দেখুন →
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onOpenOrders}
            className="btn-studio-secondary min-h-[42px] px-4 text-xs"
          >
            <BarChart3 className="h-4 w-4 text-emerald-600" /> ক্লায়েন্ট অর্ডার ও প্রো ড্যাশবোর্ড
          </button>
        </div>
      </section>
    </div>
  );
}

/* ============================================================================
 * 6. DEDICATED DOWNLOADS & 4K EXPORT PAGE (ডাউনলোড)
 * ========================================================================== */
interface DownloadsPageProps {
  bazarItems: BazarVideoItem[];
  boughtIds: string[];
  savedStudioVideos?: SavedStudioVideoItem[];
  isPro4K: boolean;
  isDownloadingMp3: boolean;
  onDownloadMp3: () => void;
  onOpenSpecialty: () => void;
  onDownloadSavedStudioVideo?: (item: SavedStudioVideoItem) => void;
  onPostSavedStudioVideo?: (item: SavedStudioVideoItem) => void;
  onBack: () => void;
}

export function DownloadsPage({
  bazarItems,
  boughtIds,
  savedStudioVideos = [],
  isPro4K,
  isDownloadingMp3,
  onDownloadMp3,
  onOpenSpecialty,
  onDownloadSavedStudioVideo,
  onPostSavedStudioVideo,
  onBack,
}: DownloadsPageProps) {
  const downloadable = bazarItems.filter(
    (v) => v.accessType === 'free' || boughtIds.includes(v.id)
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      <ToolPageHeader
        title="ডাউনলোড ও ৪কে এক্সপোর্ট"
        subtitle="আপনার আনলক করা ভিডিও, অডিও MP3 এবং বিশেষ ক্যাটাগরির ভিডিও ডাউনলোড করুন"
        onBack={onBack}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
        <div>
          <p className="text-sm font-extrabold text-slate-900">
            {isPro4K ? '4K + ওয়াটারমার্ক ছাড়া ডাউনলোড সক্রিয়' : 'ফ্রি কোয়ালিটি চালু আছে — 4K পেতে প্রিমিয়াম প্ল্যান দেখুন'}
          </p>
          <p className="text-xs text-slate-600">
            Free, Single Video (৳৪৯), Pro (৳১৯৯), এবং Business (৳৪৯৯) নিয়ম দেখুন
          </p>
        </div>
        <a
          href="/premium.html"
          className="btn-studio-primary min-h-[42px] px-4 text-xs"
        >
          <span>প্ল্যান দেখুন</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {savedStudioVideos.length > 0 && (
        <section className="studio-card mb-5 space-y-3 p-5">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900">
            <Bookmark className="h-4 w-4 text-emerald-600" /> সেভ করা ভিডিও ({savedStudioVideos.length})
          </h2>
          {savedStudioVideos.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{item.title}</p>
                <p className="font-mono-num text-xs text-slate-500">
                  {item.category} · {item.aspectRatio} · {item.durationSec}s
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {onDownloadSavedStudioVideo && (
                  <button
                    type="button"
                    onClick={() => onDownloadSavedStudioVideo(item)}
                    className="btn-studio-primary min-h-[38px] px-3.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> ডাউনলোড
                  </button>
                )}
                {onPostSavedStudioVideo && (
                  <button
                    type="button"
                    onClick={() => onPostSavedStudioVideo(item)}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Send className="h-3.5 w-3.5" /> পোস্ট করুন
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="studio-card mb-5 space-y-3 p-5">
        <h2 className="text-base font-extrabold text-slate-900">বাজারের ডাউনলোডযোগ্য ভিডিও ({downloadable.length})</h2>
        {downloadable.length === 0 ? (
          <p className="text-sm text-slate-500">
            এখনো কোনো ফ্রি বা কেনা ভিডিও নেই। ভিডিও বাজার বা গল্প থেকে ভিডিও তৈরি করলে এখানে ডাউনলোড তালিকা আসবে।
          </p>
        ) : (
          downloadable.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{item.title}</p>
                <p className="text-xs text-slate-500">{item.category}</p>
              </div>
              <a
                href={item.videoUrl}
                download
                className="btn-studio-primary min-h-[38px] px-3.5 text-xs"
              >
                <Download className="h-3.5 w-3.5" /> ডাউনলোড
              </a>
            </div>
          ))
        )}
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={isDownloadingMp3}
          onClick={onDownloadMp3}
          className="studio-card flex items-center justify-between p-4 text-left hover:border-emerald-300"
        >
          <div>
            <p className="text-sm font-extrabold text-slate-900">ভয়েস MP3 ডাউনলোড</p>
            <p className="text-xs text-slate-500">স্টুডিওর বর্তমান স্ক্রিপ্ট MP3 আকারে নামান</p>
          </div>
          <Download className="h-5 w-5 text-emerald-600" />
        </button>

        <button
          type="button"
          onClick={onOpenSpecialty}
          className="studio-card flex items-center justify-between p-4 text-left hover:border-emerald-300"
        >
          <div>
            <p className="text-sm font-extrabold text-slate-900">বিশেষ ক্যাটাগরি ভিডিও</p>
            <p className="text-xs text-slate-500">স্কুল ভর্তি, অভিযোগ, ইসলামিক ও বাচ্চার ছড়া</p>
          </div>
          <Film className="h-5 w-5 text-emerald-600" />
        </button>
      </div>
    </div>
  );
}
