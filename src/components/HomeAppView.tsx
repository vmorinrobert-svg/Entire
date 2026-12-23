import {
  Bell,
  BookOpen,
  ChevronRight,
  Coins,
  Download,
  Film,
  FolderOpen,
  Mic,
  PenTool,
  Sliders,
  Trophy,
  UserCheck,
  Volume2,
} from 'lucide-react';
import type { AppPageScreen, CreatorProfileState } from '../types/bazar';

export type HomeToolId =
  | 'text_to_voice'
  | 'ai_golpo'
  | 'record_voice'
  | 'story_to_video'
  | 'edit_audio'
  | 'choose_voice'
  | 'my_projects'
  | 'downloads';

interface HomeAppViewProps {
  profile: CreatorProfileState;
  unreadNotifications: number;
  onOpenNotifications: () => void;
  onNavigate: (screen: AppPageScreen, bazarCategory?: string) => void;
  onStartVoiceToVideo: () => void;
  onTriggerTool: (tool: HomeToolId) => void;
}

const HOME_TOOLS: Array<{
  id: HomeToolId;
  bnTitle: string;
  enSub: string;
  icon: typeof Volume2;
  hasDot?: boolean;
}> = [
  { id: 'text_to_voice', bnTitle: 'টেক্সট টু ভয়েস', enSub: 'Text to Voice', icon: Volume2 },
  { id: 'ai_golpo', bnTitle: 'গল্প তৈরি', enSub: 'AI Golpo', icon: BookOpen },
  {
    id: 'record_voice',
    bnTitle: 'ভয়েস রেকর্ড',
    enSub: 'Record Voice',
    icon: Mic,
    hasDot: true,
  },
  { id: 'story_to_video', bnTitle: 'গল্প থেকে ভিডিও', enSub: 'Story to Video', icon: Film },
  { id: 'edit_audio', bnTitle: 'ভয়েস এডিটর', enSub: 'Edit Audio', icon: Sliders },
  { id: 'choose_voice', bnTitle: 'ভয়েস সিলেক্ট', enSub: 'Choose Voice', icon: UserCheck },
  { id: 'my_projects', bnTitle: 'আমার প্রজেক্ট', enSub: 'My Projects', icon: FolderOpen },
  { id: 'downloads', bnTitle: 'ডাউনলোড', enSub: 'Downloads', icon: Download },
];

export function HomeAppView({
  profile,
  unreadNotifications,
  onOpenNotifications,
  onNavigate,
  onStartVoiceToVideo,
  onTriggerTool,
}: HomeAppViewProps) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      {/* Top Bar matching Photo 1: Entire Creator Logo + Subtitle + Bell + Profile Avatar */}
      <header className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-700 text-xl font-black text-white shadow-sm">
            E
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                Entire <span className="text-emerald-600">Creator</span>
              </span>
              <span className="text-xs font-bold text-slate-700 sm:text-sm">
                বাংলা ভয়েস মেকার
              </span>
            </div>
            <p className="truncate text-xs font-medium text-emerald-700">
              আপনার গল্প, আপনার কণ্ঠস্বর
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="নোটিফিকেশন দেখুন"
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs transition-colors hover:border-emerald-300 hover:text-emerald-700"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unreadNotifications > 0 && (
              <span className="font-mono-num absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {unreadNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            aria-label="প্রোফাইল খুলুন"
            className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-emerald-500 bg-emerald-50 text-sm font-extrabold text-emerald-800 shadow-xs transition-transform active:scale-95"
          >
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{(profile.name || 'C').slice(0, 1)}</span>
            )}
          </button>
        </div>
      </header>

      {/* Big Emerald Hero Card: "গল্প বললেই ভিডিও" + "এখনই শুরু করুন" */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#027A5E] via-[#059669] to-[#10B981] p-6 text-white shadow-[0_18px_38px_-14px_rgba(5,150,105,0.52)] sm:p-8">
        <div className="relative z-10 grid items-center gap-6 md:grid-cols-[1.3fr_0.7fr]">
          <div>
            <span className="inline-flex items-center rounded-full border border-white/25 bg-white/15 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-50 backdrop-blur-xs">
              AI ভয়েস • গল্প থেকে ভিডিও
            </span>
            <h1 className="font-display mt-3 text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              গল্প বললেই ভিডিও
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-emerald-50/95 sm:text-base">
              গল্প লিখুন, ভয়েস দিন, ভিডিও তৈরি করুন এক ক্লিকে!
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onStartVoiceToVideo}
                className="inline-flex min-h-[48px] items-center gap-2.5 rounded-full bg-white px-5 py-2.5 text-sm font-extrabold text-emerald-800 shadow-md transition-transform hover:bg-emerald-50 active:scale-95 sm:text-base"
              >
                <span>এখনই শুরু করুন</span>
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-xs text-white">
                  →
                </span>
              </button>
            </div>
          </div>

          {/* Crisp inline SVG studio wave + video illustration */}
          <div className="hidden justify-end md:flex" aria-hidden="true">
            <svg viewBox="0 0 240 160" className="h-36 w-56 drop-shadow-lg">
              <rect
                x="78"
                y="12"
                width="92"
                height="136"
                rx="18"
                fill="rgba(255,255,255,0.18)"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="2"
              />
              <circle cx="124" cy="56" r="20" fill="rgba(255,255,255,0.9)" />
              <polygon points="118,47 136,56 118,65" fill="#059669" />
              <rect x="94" y="92" width="60" height="8" rx="4" fill="rgba(255,255,255,0.75)" />
              <rect x="102" y="108" width="44" height="6" rx="3" fill="rgba(255,255,255,0.45)" />
              <rect x="18" y="60" width="6" height="40" rx="3" fill="rgba(255,255,255,0.7)" />
              <rect x="30" y="45" width="6" height="70" rx="3" fill="rgba(255,255,255,0.9)" />
              <rect x="42" y="54" width="6" height="52" rx="3" fill="rgba(255,255,255,0.75)" />
              <rect x="54" y="66" width="6" height="28" rx="3" fill="rgba(255,255,255,0.65)" />
              <circle cx="196" cy="112" r="26" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.6)" strokeWidth="2" />
              <rect x="190" y="96" width="12" height="20" rx="6" fill="#FFFFFF" />
              <path d="M184 112a12 12 0 0 0 24 0" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* 2 Quick Cards right below Hero: [ ভয়েস তৈরি করুন ] [ বাজারে যান ] */}
      <section className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onTriggerTool('text_to_voice')}
          className="flex min-h-[72px] items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-left shadow-xs transition-all hover:border-emerald-300 hover:shadow-md active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Mic className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-900 sm:text-base">
                ভয়েস তৈরি করুন
              </p>
              <p className="text-xs text-slate-500">Text to Bangla Voice</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bazar', 'সব')}
          className="flex min-h-[72px] items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white px-4 py-3 text-left shadow-xs transition-all hover:border-emerald-300 hover:shadow-md active:scale-[0.99]"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Coins className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-900 sm:text-base">
                বাজারে যান
              </p>
              <p className="text-xs text-slate-500">Voice Pack &amp; Template</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
      </section>

      {/* All Tools 8-card grid */}
      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold text-slate-900">সব টুলস</h2>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="inline-flex min-h-[40px] items-center gap-1 text-sm font-bold text-emerald-700 hover:text-emerald-800"
          >
            <span>সব দেখুন</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {HOME_TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onTriggerTool(tool.id)}
                className="group flex min-h-[124px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-3.5 text-center shadow-xs transition-all hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md active:scale-[0.98]"
              >
                <span className="relative mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 transition-colors group-hover:bg-emerald-600 group-hover:text-white">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                  {tool.hasDot && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500" />
                  )}
                </span>
                <span className="text-xs font-extrabold text-slate-900 sm:text-sm">
                  {tool.bnTitle}
                </span>
                <span className="mt-0.5 text-[11px] font-medium text-slate-500">
                  {tool.enSub}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Competition Banner */}
      <section className="mt-6 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-[#ECFDF5] via-[#F0FDF9] to-[#DCFCE7] p-4 shadow-xs sm:p-5">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 shadow-inner">
              <Trophy className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900 sm:text-lg">
                কম্পিটিশনে অংশ নিন
              </h3>
              <p className="text-xs font-semibold text-slate-600 sm:text-sm">
                জিতুন ৳৫,০০০ পর্যন্ত পুরস্কার!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('competition')}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 sm:w-auto"
          >
            <span>এখনই অংশ নিন</span>
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* Quick shortcut bar to Pro / Studio tools */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <PenTool className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          সব এডিটর, ক্লায়েন্ট অর্ডার ও ৪কে প্রিমিয়াম প্ল্যান
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/premium.html"
            className="font-bold text-amber-700 underline underline-offset-4 hover:text-amber-800"
          >
            প্রিমিয়াম প্ল্যান (Pro / Business) →
          </a>
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="font-bold text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
          >
            ফুল স্টুডিও ওয়ার্কস্পেস →
          </button>
        </div>
      </div>
    </div>
  );
}
