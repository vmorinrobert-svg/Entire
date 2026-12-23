import {
  FileText,
  Home,
  PlaySquare,
  Plus,
  ShoppingBag,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import type { AppPageScreen } from '../types/bazar';

interface MobileBottomNavProps {
  activeScreen: AppPageScreen;
  activeBazarCategory?: string;
  onNavigate: (screen: AppPageScreen, bazarCategory?: string) => void;
}

export function MobileBottomNav({
  activeScreen,
  activeBazarCategory = 'সব',
  onNavigate,
}: MobileBottomNavProps) {
  // Photo 2 specific bottom bar inside Video Bazar: হোম | ভিডিও বাজার | স্ক্রিপ্ট | লাইভ ক্লাস | প্রোফাইল
  if (activeScreen === 'bazar') {
    const bazarTabs = [
      {
        id: 'home',
        label: 'হোম',
        icon: Home,
        active: false,
        onClick: () => onNavigate('home'),
      },
      {
        id: 'bazar-all',
        label: 'ভিডিও বাজার',
        icon: PlaySquare,
        active: activeBazarCategory !== 'স্ক্রিপ্ট' && activeBazarCategory !== 'লাইভ ক্লাস',
        onClick: () => onNavigate('bazar', 'সব'),
      },
      {
        id: 'bazar-script',
        label: 'স্ক্রিপ্ট',
        icon: FileText,
        active: activeBazarCategory === 'স্ক্রিপ্ট',
        onClick: () => onNavigate('bazar', 'স্ক্রিপ্ট'),
      },
      {
        id: 'bazar-live',
        label: 'লাইভ ক্লাস',
        icon: Users,
        active: activeBazarCategory === 'লাইভ ক্লাস',
        onClick: () => onNavigate('bazar', 'লাইভ ক্লাস'),
      },
      {
        id: 'profile',
        label: 'প্রোফাইল',
        icon: User,
        active: false,
        onClick: () => onNavigate('profile'),
      },
    ];

    return (
      <nav
        aria-label="ভিডিও বাজার নেভিগেশন"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 items-center px-1">
          {bazarTabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={tab.onClick}
                aria-current={tab.active ? 'page' : undefined}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors ${
                  tab.active
                    ? 'text-emerald-700'
                    : 'text-slate-500 hover:bg-emerald-50/50 hover:text-emerald-700'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
                {tab.active && (
                  <span
                    className="mt-0.5 h-1 w-1 rounded-full bg-emerald-600"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    );
  }

  // Photos 1, 3, 4, 5 unified 5-button Emerald bottom navigation
  const isHome =
    activeScreen === 'home' || activeScreen === 'studio' || activeScreen.startsWith('tool_');
  const isExploreOrBazar = activeScreen === 'publish' || activeScreen === 'competition';

  return (
    <nav
      aria-label="প্রধান মোবাইল নেভিগেশন"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 backdrop-blur-md shadow-[0_-6px_24px_-10px_rgba(15,23,42,0.12)]"
    >
      <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 items-center px-1">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          aria-current={isHome ? 'page' : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
            isHome
              ? 'text-emerald-700'
              : 'text-slate-500 hover:bg-emerald-50/50 hover:text-emerald-700'
          }`}
        >
          <Home className="h-5 w-5" aria-hidden="true" />
          <span>হোম</span>
          {isHome && <span className="h-1 w-1 rounded-full bg-emerald-600" aria-hidden="true" />}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('bazar', 'সব')}
          className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold text-slate-500 transition-colors hover:bg-emerald-50/50 hover:text-emerald-700"
        >
          <ShoppingBag className="h-5 w-5" aria-hidden="true" />
          <span>{isExploreOrBazar ? 'এক্সপ্লোর' : 'বাজার'}</span>
        </button>

        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => onNavigate('publish')}
            aria-label="নতুন ভিডিও তৈরি ও পাবলিশ করুন"
            aria-current={activeScreen === 'publish' ? 'page' : undefined}
            className="flex min-h-[48px] flex-col items-center justify-center"
          >
            <span className="-mt-4 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-700 text-white shadow-[0_6px_16px_-3px_rgba(5,150,105,0.55)] ring-4 ring-white transition-transform active:scale-95">
              <Plus className="h-6 w-6 stroke-[2.5]" aria-hidden="true" />
            </span>
            <span
              className={`mt-0.5 text-[10px] font-bold ${
                activeScreen === 'publish' ? 'text-emerald-700' : 'text-slate-600'
              }`}
            >
              তৈরি করুন
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('competition')}
          aria-current={activeScreen === 'competition' ? 'page' : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
            activeScreen === 'competition'
              ? 'text-emerald-700'
              : 'text-slate-500 hover:bg-emerald-50/50 hover:text-emerald-700'
          }`}
        >
          <Trophy className="h-5 w-5" aria-hidden="true" />
          <span>প্রতিযোগিতা</span>
          {activeScreen === 'competition' && (
            <span className="h-1 w-1 rounded-full bg-emerald-600" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('profile')}
          aria-current={activeScreen === 'profile' ? 'page' : undefined}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-semibold transition-colors ${
            activeScreen === 'profile'
              ? 'text-emerald-700'
              : 'text-slate-500 hover:bg-emerald-50/50 hover:text-emerald-700'
          }`}
        >
          <User className="h-5 w-5" aria-hidden="true" />
          <span>প্রোফাইল</span>
          {activeScreen === 'profile' && (
            <span className="h-1 w-1 rounded-full bg-emerald-600" aria-hidden="true" />
          )}
        </button>
      </div>
    </nav>
  );
}
