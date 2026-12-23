import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  Eye,
  Gift,
  Heart,
  Play,
  ShieldCheck,
  Trophy,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  AppPageScreen,
  BazarVideoItem,
  CompetitionEntryItem,
} from '../types/bazar';
import {
  submitCompetitionEntry,
  uploadMediaFile,
  voteCompetitionEntry,
} from '../utils/bazarApi';

interface CompetitionViewProps {
  entries: CompetitionEntryItem[];
  endsAtIso: string;
  bazarItems: BazarVideoItem[];
  unreadNotifications: number;
  votedIds: string[];
  onBack: () => void;
  onOpenNotifications: () => void;
  onNavigate: (screen: AppPageScreen) => void;
  onUpdateEntries: (entries: CompetitionEntryItem[]) => void;
  onMarkVoted: (id: string) => void;
}

function padTwo(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function CompetitionView({
  entries,
  endsAtIso,
  bazarItems,
  unreadNotifications,
  votedIds,
  onBack,
  onOpenNotifications,
  onUpdateEntries,
  onMarkVoted,
}: CompetitionViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showAll, setShowAll] = useState(false);
  const [enterModalOpen, setEnterModalOpen] = useState(false);
  const [previewEntry, setPreviewEntry] = useState<CompetitionEntryItem | null>(null);

  const [entryTitle, setEntryTitle] = useState('');
  const [entryVideoUrl, setEntryVideoUrl] = useState('');
  const [entryThumbUrl, setEntryThumbUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2500);
  };

  const remaining = useMemo(() => {
    const targetMs = new Date(endsAtIso).getTime();
    const diff = Math.max(0, Number.isFinite(targetMs) ? targetMs - nowMs : 0);
    const days = Math.floor(diff / (24 * 3600 * 1000));
    const hours = Math.floor((diff % (24 * 3600 * 1000)) / (3600 * 1000));
    const mins = Math.floor((diff % (3600 * 1000)) / (60 * 1000));
    const secs = Math.floor((diff % (60 * 1000)) / 1000);
    return { days, hours, mins, secs };
  }, [endsAtIso, nowMs]);

  const sortedEntries = useMemo(
    () => [...entries].sort((a, b) => b.votes - a.votes),
    [entries]
  );

  const visibleEntries = showAll ? sortedEntries : sortedEntries.slice(0, 10);
  const maxVotes = Math.max(1, sortedEntries[0]?.votes || 1);

  const handleVote = async (id: string) => {
    if (votedIds.includes(id)) {
      showToast('আপনি ইতোমধ্যে এই ভিডিওতে ভোট দিয়েছেন!');
      return;
    }
    try {
      const updated = await voteCompetitionEntry(id);
      onUpdateEntries(updated);
      onMarkVoted(id);
      showToast('আপনার ভোট সফলভাবে যুক্ত হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ভোট দেওয়া যায়নি।');
    }
  };

  const handleUploadCompetitionVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormErr('');
    setUploading(true);
    try {
      const uploaded = await uploadMediaFile(file, file.name);
      setEntryVideoUrl(uploaded.url);
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'ভিডিও আপলোড করা যায়নি।');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr('');
    if (!entryTitle.trim() || !entryVideoUrl) {
      setFormErr('শিরোনাম এবং ভিডিও ফাইল যুক্ত করুন।');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await submitCompetitionEntry({
        title: entryTitle.trim(),
        videoUrl: entryVideoUrl,
        thumbnailUrl: entryThumbUrl,
        durationLabel: '0:45',
      });
      onUpdateEntries(updated);
      setEnterModalOpen(false);
      setEntryTitle('');
      setEntryVideoUrl('');
      setEntryThumbUrl('');
      showToast('অভিনন্দন! আপনার ভিডিও প্রতিযোগিতায় জমা হয়েছে।');
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'জমা দেওয়া যায়নি।');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      {/* Top Emerald Header matching Photo 5 */}
      <div className="-mx-4 -mt-4 mb-5 bg-gradient-to-b from-[#047857] via-[#059669] to-[#10B981] px-4 pb-6 pt-4 text-white sm:mx-0 sm:mt-0 sm:rounded-3xl sm:px-6 sm:pt-5">
        <header className="mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="পিছনে যান"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-2 text-lg font-extrabold">
            <span>প্রতিযোগিতা</span>
            <Trophy className="h-5 w-5 text-amber-300" />
          </div>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="নোটিফিকেশন"
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <Bell className="h-5 w-5" />
            {unreadNotifications > 0 && (
              <span className="font-mono-num absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {unreadNotifications}
              </span>
            )}
          </button>
        </header>

        <div className="grid items-center gap-4 sm:grid-cols-[1.35fr_0.65fr]">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-emerald-900 shadow-xs">
              <Trophy className="h-3.5 w-3.5 text-amber-500" />
              <span>লাইভ প্রতিযোগিতা</span>
              <span className="h-2 w-2 rounded-full bg-rose-500" />
            </span>
            <h1 className="font-display mt-3 text-2xl font-extrabold leading-tight sm:text-3xl">
              সেরা ভিডিও প্রতিযোগিতা
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-emerald-50/95 sm:text-sm">
              আপনার সেরা ভিডিও আপলোড করুন, জিতে নিন আকর্ষণীয় পুরস্কার!
            </p>

            <div className="mt-4">
              <button
                type="button"
                onClick={() => setEnterModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-sm font-extrabold text-slate-950 shadow-md transition-transform hover:bg-amber-300 active:scale-95"
              >
                <Gift className="h-4 w-4 text-emerald-900" />
                <span>প্রথম পুরস্কার ৫,০০০ টাকা</span>
              </button>
            </div>

            <p className="font-mono-num mt-3 text-xs font-semibold text-emerald-50">
              {entries.length}টি ভিডিও অংশ নিয়েছে
            </p>
          </div>

          {/* Inline Trophy SVG */}
          <div className="hidden justify-end sm:flex" aria-hidden="true">
            <svg viewBox="0 0 120 120" className="h-28 w-28 drop-shadow-lg">
              <defs>
                <linearGradient id="trophyGold" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="55%" stopColor="#FACC15" />
                  <stop offset="100%" stopColor="#CA8A04" />
                </linearGradient>
              </defs>
              <path
                d="M32 22h56v24c0 17-12 30-28 30s-28-13-28-30V22z"
                fill="url(#trophyGold)"
              />
              <path
                d="M32 28H20c0 14 6 22 14 24M88 28h12c0 14-6 22-14 24"
                fill="none"
                stroke="#FDE047"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <rect x="53" y="75" width="14" height="16" fill="#EAB308" />
              <rect x="38" y="91" width="44" height="10" rx="4" fill="#1E293B" />
              <polygon points="60,34 64,43 74,44 67,50 69,60 60,55 51,60 53,50 46,44 56,43" fill="#FEF9C3" />
            </svg>
          </div>
        </div>
      </div>

      {/* Live Countdown Timer Bar */}
      <section className="studio-card mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
            <Clock className="h-5 w-5" />
          </span>
          <p className="text-xs font-extrabold text-emerald-900 sm:text-sm">
            প্রতিযোগিতা শেষ হতে বাকি:
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {[
            { val: padTwo(remaining.days), label: 'দিন', orange: false },
            { val: padTwo(remaining.hours), label: 'ঘণ্টা', orange: false },
            { val: padTwo(remaining.mins), label: 'মিনিট', orange: false },
            { val: padTwo(remaining.secs), label: 'সেকেন্ড', orange: true },
          ].map((box, idx) => (
            <div key={box.label} className="flex items-center gap-1.5">
              <div className="text-center">
                <div
                  className={`font-mono-num flex h-10 w-11 items-center justify-center rounded-xl text-base font-extrabold text-white shadow-xs ${
                    box.orange ? 'bg-[#FF6B00]' : 'bg-[#047857]'
                  }`}
                >
                  {box.val}
                </div>
                <p
                  className={`mt-0.5 text-[10px] font-bold ${
                    box.orange ? 'text-[#C2410C]' : 'text-slate-500'
                  }`}
                >
                  {box.label}
                </p>
              </div>
              {idx < 3 && <span className="mb-4 font-extrabold text-slate-400">:</span>}
            </div>
          ))}
        </div>
      </section>

      {/* Running Ranking List (Real entries only, zero demo data) */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-5 w-1.5 rounded-full bg-emerald-600" />
            <h2 className="font-display text-lg font-extrabold text-slate-900">
              চলমান র‍্যাংকিং
            </h2>
          </div>
          {sortedEntries.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              {showAll ? 'কম দেখুন' : 'সব দেখুন >'}
            </button>
          )}
        </div>

        {visibleEntries.length === 0 ? (
          <div className="studio-card p-8 text-center">
            <p className="text-base font-extrabold text-slate-900">
              এখনো কোনো ভিডিও প্রতিযোগিতায় জমা পড়েনি
            </p>
            <p className="mt-1 text-xs text-slate-500">
              প্রথম ভিডিও আপলোড করে র‍্যাংকিং-এর ১ নম্বরে থাকুন!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleEntries.map((entry, idx) => {
              const rank = idx + 1;
              const pct = Math.min(100, Math.round((entry.votes / maxVotes) * 100));
              const alreadyVoted = votedIds.includes(entry.id);

              const rankStyle =
                rank === 1
                  ? 'bg-amber-400 text-slate-950'
                  : rank === 2
                    ? 'bg-slate-200 text-slate-800'
                    : rank === 3
                      ? 'bg-amber-700 text-white'
                      : 'bg-slate-100 text-slate-700';

              return (
                <article
                  key={entry.id}
                  className="studio-card flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono-num flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${rankStyle}`}
                    >
                      {rank}
                    </span>

                    <button
                      type="button"
                      onClick={() => setPreviewEntry(entry)}
                      className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-900 text-white"
                    >
                      {entry.thumbnailUrl ? (
                        <img
                          src={entry.thumbnailUrl}
                          alt={entry.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <video
                          src={entry.videoUrl}
                          muted
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <Play className="h-6 w-6 fill-white text-white" />
                      </span>
                      <span className="font-mono-num absolute right-1 bottom-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-bold">
                        {entry.durationLabel}
                      </span>
                    </button>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-extrabold text-slate-900 sm:text-base">
                          {entry.title}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                          <span>@{entry.creatorHandle}</span>
                          <CheckCircle2 className="h-3.5 w-3.5 fill-emerald-500 text-white" />
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleVote(entry.id)}
                        className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-extrabold shadow-xs transition-transform active:scale-95 ${
                          alreadyVoted
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-[#FF6B00] text-slate-950 hover:bg-orange-500'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${
                            alreadyVoted ? 'fill-emerald-600 text-emerald-600' : 'fill-slate-950'
                          }`}
                        />
                        <span>{alreadyVoted ? 'ভোট দিয়েছেন' : 'ভোট দিন'}</span>
                      </button>
                    </div>

                    <div className="font-mono-num mt-2 flex items-center gap-4 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" /> {entry.views} ভিউ
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-[#C2410C]">
                        <Heart className="h-3.5 w-3.5 fill-[#FF6B00] text-[#FF6B00]" />
                        {entry.votes} ভোট
                      </span>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-400 to-[#FF6B00]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Bottom Big Green CTA: "প্রতিযোগিতায় অংশ নিন" */}
      <div className="mt-6 space-y-2.5 text-center">
        <button
          type="button"
          onClick={() => setEnterModalOpen(true)}
          className="btn-studio-primary min-h-[54px] w-full rounded-2xl text-base"
        >
          <Video className="h-5 w-5" />
          <span>প্রতিযোগিতায় অংশ নিন</span>
          <ArrowRight className="h-5 w-5" />
        </button>

        <p className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-600">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>ভিডিও আপলোড করে জিতুন ৫,০০০ টাকা পর্যন্ত!</span>
        </p>
      </div>

      {/* Submit Video to Competition Modal */}
      {enterModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                প্রতিযোগিতায় ভিডিও জমা দিন
              </h3>
              <button
                type="button"
                onClick={() => setEnterModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitEntry} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ভিডিওর শিরোনাম *
                </label>
                <input
                  type="text"
                  required
                  value={entryTitle}
                  onChange={(e) => setEntryTitle(e.target.value)}
                  placeholder="যেমন: ঢাকার বৃষ্টিভেজা সকাল"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>

              {bazarItems.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    অথবা বাজারের প্রকাশিত ভিডিও বাছাই করুন
                  </label>
                  <select
                    onChange={(e) => {
                      const found = bazarItems.find((b) => b.id === e.target.value);
                      if (found) {
                        setEntryVideoUrl(found.videoUrl);
                        setEntryThumbUrl(found.thumbnailUrl || '');
                        if (!entryTitle.trim()) setEntryTitle(found.title);
                      }
                    }}
                    defaultValue=""
                    className="studio-input min-h-[44px] px-3 py-2 text-sm"
                  >
                    <option value="">-- পাবলিশ করা ভিডিও বেছে নিন --</option>
                    {bazarItems.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-400 bg-emerald-50/50 px-4 text-xs font-bold text-emerald-800">
                  <Upload className="h-4 w-4" />
                  <span>
                    {uploading
                      ? 'আপলোড হচ্ছে...'
                      : entryVideoUrl
                        ? 'ভিডিও যুক্ত হয়েছে (বদলাতে ট্যাপ করুন)'
                        : 'নতুন ভিডিও ফাইল আপলোড করুন'}
                  </span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleUploadCompetitionVideo}
                    className="sr-only"
                  />
                </label>
              </div>

              {formErr && <p className="text-xs font-semibold text-rose-600">{formErr}</p>}

              <button
                type="submit"
                disabled={submitting || uploading}
                className="btn-studio-primary min-h-[46px] w-full text-sm"
              >
                {submitting ? 'জমা হচ্ছে...' : 'প্রতিযোগিতায় জমা দিন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Video Player Preview Modal */}
      {previewEntry && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-slate-950 text-white shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3">
              <p className="truncate text-sm font-bold">{previewEntry.title}</p>
              <button
                type="button"
                onClick={() => setPreviewEntry(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <video
              src={previewEntry.videoUrl}
              controls
              autoPlay
              className="aspect-video w-full bg-black"
            />
          </div>
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          className="fixed top-16 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
