import { BookOpen, Check, Loader2, PenTool, Search, Sparkles, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { EmotionId } from '../types/voice';
import {
  applyScriptPlaceholders,
  READY_SCRIPTS_100,
  SCRIPT_CATEGORIES,
  type ReadyScriptItem,
} from '../utils/scriptLibraryData';

interface ScriptLibraryAndAiModalProps {
  isOpen: boolean;
  initialTab?: 'ai' | 'library';
  languageRegion: string;
  onClose: () => void;
  onApplyScript: (payload: {
    text: string;
    title: string;
    emotion?: EmotionId;
    goToVideo?: boolean;
    durationSec?: number;
  }) => void;
}

export function ScriptLibraryAndAiModal({
  isOpen,
  initialTab = 'ai',
  languageRegion,
  onClose,
  onApplyScript,
}: ScriptLibraryAndAiModalProps) {
  const [tab, setTab] = useState<'ai' | 'library'>(initialTab);
  useEffect(() => {
    if (isOpen) setTab(initialTab);
  }, [isOpen, initialTab]);
  const [aiPrompt, setAiPrompt] = useState<string>('আমাকে একটা ভূতের গল্প দাও');
  const [durationSec, setDurationSec] = useState<number>(120);
  const [isWriting, setIsWriting] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [generatedDraft, setGeneratedDraft] = useState<{
    title: string;
    fullScriptText: string;
    emotion: EmotionId;
  } | null>(null);

  // 100 Ready Scripts filters & live name replacement
  const [selectedCat, setSelectedCat] = useState<ReadyScriptItem['category'] | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [customName, setCustomName] = useState<string>('রাফি');
  const [customPlace, setCustomPlace] = useState<string>('ঢাকা');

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

  if (!isOpen) return null;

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="স্ক্রিপ্ট লাইব্রেরি ও AI রাইটার"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <PenTool className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900">
                গল্প লিখে দাও + ১০০ রেডি স্ক্রিপ্ট লাইব্রেরি
              </h2>
              <p className="text-xs text-slate-600">
                ১ ক্লিকে AI গল্প লিখুন অথবা রেডি স্ক্রিপ্টে শুধু নাম বদলে ব্যবহার করুন
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 border-b border-slate-200 bg-[#F8FAFC] px-5 py-3">
          <button
            type="button"
            onClick={() => setTab('ai')}
            className={`min-h-[42px] rounded-xl px-4 text-sm font-bold transition-colors ${
              tab === 'ai'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              ✍️ AI গল্প রাইটার
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('library')}
            className={`min-h-[42px] rounded-xl px-4 text-sm font-bold transition-colors ${
              tab === 'library'
                ? 'bg-emerald-600 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              📚 ১০০ রেডি স্ক্রিপ্ট
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'ai' ? (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="ai-story-prompt"
                  className="mb-1.5 block text-sm font-bold text-slate-900"
                >
                  AI-কে বলুন কেমন গল্প বা স্ক্রিপ্ট লিখে দিতে হবে:
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="ai-story-prompt"
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="যেমন: আমাকে একটা ভূতের গল্প দাও / মা ও ছেলের কান্নার গল্প দাও"
                    className="studio-input min-h-[46px] flex-1 px-4 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleWriteStory}
                    disabled={isWriting}
                    className="btn-studio-primary min-h-[46px] shrink-0 px-5 text-sm"
                  >
                    {isWriting ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{isWriting ? 'AI লিখছে...' : 'গল্প লিখে দাও'}</span>
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[
                    'আমাকে একটা ভূতের গল্প দাও',
                    'মায়ের দোয়া ও গরিব ছেলের সফলতার গল্প',
                    'রাস্তার দোকানের মজার কমেডি ঝগড়া',
                    'ইসলামিক ধৈর্য ও সততার গল্প',
                  ].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setAiPrompt(q)}
                      className="rounded-lg border border-slate-200 bg-[#F8FAFC] px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-emerald-300 hover:bg-emerald-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                  <span className="mr-1 text-xs font-bold text-slate-700">সময়:</span>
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
                      className={`font-mono-num rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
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

              {aiError && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  {aiError}
                </div>
              )}

              {generatedDraft && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/45 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {generatedDraft.title}
                    </h3>
                    <span className="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                      রেডি স্ক্রিপ্ট
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                    {generatedDraft.fullScriptText}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyScript({
                          text: generatedDraft.fullScriptText,
                          title: generatedDraft.title,
                          emotion: generatedDraft.emotion,
                          goToVideo: false,
                          durationSec,
                        });
                        onClose();
                      }}
                      className="btn-studio-secondary min-h-[42px] px-4 text-xs sm:text-sm"
                    >
                      <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                      ভয়েস মেকারে লোড করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyScript({
                          text: generatedDraft.fullScriptText,
                          title: generatedDraft.title,
                          emotion: generatedDraft.emotion,
                          goToVideo: true,
                          durationSec,
                        });
                        onClose();
                      }}
                      className="btn-studio-primary min-h-[42px] px-4 text-xs sm:text-sm"
                    >
                      সরাসরি ভিডিও মেকারে নিন →
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Live Name & Place Customizer ("শুধু নাম বদলালেই হবে") */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    নাম বদলান (শুধু নাম লিখলেই হবে)
                  </label>
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="যেমন: রাফি / সোনামণি"
                    className="studio-input min-h-[40px] bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    শহর / বাজার / এলাকার নাম
                  </label>
                  <input
                    type="text"
                    value={customPlace}
                    onChange={(e) => setCustomPlace(e.target.value)}
                    placeholder="যেমন: ঢাকা / পাবনা / সিলেট"
                    className="studio-input min-h-[40px] bg-white px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    স্ক্রিপ্ট খুঁজুন ({filteredScripts.length}টি)
                  </label>
                  <div className="relative">
                    <Search
                      className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="গল্প বা ক্যাটাগরি খুঁজুন..."
                      className="studio-input min-h-[40px] bg-white pr-3 pl-9 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Category Filter Chips */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedCat('all')}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                    selectedCat === 'all'
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  সব ({READY_SCRIPTS_100.length})
                </button>
                {SCRIPT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCat(cat.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                      selectedCat === cat.id
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Script Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredScripts.map((item) => {
                  const previewText = applyScriptPlaceholders(
                    item.templateText,
                    customName,
                    customPlace
                  );
                  return (
                    <div
                      key={item.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-3.5 transition-colors hover:border-emerald-300"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-emerald-700">
                            {item.categoryLabel}
                          </span>
                        </div>
                        <h3 className="mt-1 text-sm font-extrabold text-slate-900">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                          {previewText}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onApplyScript({
                              text: previewText,
                              title: item.title,
                              emotion: item.recommendedEmotion,
                              goToVideo: false,
                            });
                            onClose();
                          }}
                          className="btn-studio-secondary min-h-[36px] flex-1 px-3 text-xs"
                        >
                          ভয়েস বক্সে নিন
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onApplyScript({
                              text: previewText,
                              title: item.title,
                              emotion: item.recommendedEmotion,
                              goToVideo: true,
                            });
                            onClose();
                          }}
                          className="btn-studio-primary min-h-[36px] flex-1 px-3 text-xs"
                        >
                          ভিডিও বানান →
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
