import {
  Bell,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  Heart,
  MessageCircle,
  Play,
  Plus,
  Search,
  Share2,
  ShoppingCart,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppPageScreen,
  BazarVideoItem,
  CreatorProfileState,
} from '../types/bazar';
import { buyBazarTemplate, interactBazarVideo } from '../utils/bazarApi';

interface VideoBazarViewProps {
  items: BazarVideoItem[];
  profile: CreatorProfileState;
  activeCategory: string;
  unreadNotifications: number;
  savedIds: string[];
  likedIds: string[];
  boughtIds: string[];
  onChangeCategory: (category: string) => void;
  onOpenNotifications: () => void;
  onNavigate: (screen: AppPageScreen) => void;
  onUpdateItem: (item: BazarVideoItem) => void;
  onUpdateProfile: (profile: CreatorProfileState) => void;
  onToggleLocalLike: (id: string, nextLiked: boolean) => void;
  onToggleLocalSave: (id: string, nextSaved: boolean) => void;
  onMarkBought: (id: string) => void;
  onOpenSavedLibrary?: () => void;
}

const BAZAR_CATEGORIES = ['সব', 'স্ক্রিপ্ট', 'লাইভ ক্লাস', 'প্রতিযোগিতা', 'টেমপ্লেট'];

export function VideoBazarView({
  items,
  profile,
  activeCategory,
  unreadNotifications,
  savedIds,
  likedIds,
  boughtIds,
  onChangeCategory,
  onOpenNotifications,
  onNavigate,
  onUpdateItem,
  onUpdateProfile,
  onToggleLocalLike,
  onToggleLocalSave,
  onMarkBought,
  onOpenSavedLibrary,
}: VideoBazarViewProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const [commentItem, setCommentItem] = useState<BazarVideoItem | null>(null);
  const [commentText, setCommentText] = useState('');
  const [commentError, setCommentError] = useState('');

  const [buyItem, setBuyItem] = useState<BazarVideoItem | null>(null);
  const [buyerName, setBuyerName] = useState(profile.name || '');
  const [buyerPhone, setBuyerPhone] = useState(profile.phone || '');
  const [trxId, setTrxId] = useState('');
  const [buyBusy, setBuyBusy] = useState(false);
  const [buyError, setBuyError] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2600);
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (!item.publicListing) return false;
      const catMatch =
        activeCategory === 'সব' ||
        item.category.toLowerCase().includes(activeCategory.toLowerCase());
      const q = searchQuery.trim().toLowerCase();
      const qMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.creatorName.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [items, activeCategory, searchQuery]);

  useEffect(() => {
    if (currentIndex >= filteredItems.length) {
      setCurrentIndex(0);
    }
  }, [filteredItems.length, currentIndex]);

  const activeItem = filteredItems[currentIndex] || null;

  useEffect(() => {
    if (!activeItem) return;
    setIsPaused(false);
    void interactBazarVideo({ id: activeItem.id, action: 'view' })
      .then((updated) => onUpdateItem(updated))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id]);

  const handleTogglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
      setIsPaused(false);
    } else {
      v.pause();
      setIsPaused(true);
    }
  };

  const handleLike = async (item: BazarVideoItem) => {
    const already = likedIds.includes(item.id);
    onToggleLocalLike(item.id, !already);
    try {
      const updated = await interactBazarVideo({
        id: item.id,
        action: 'like',
        delta: already ? -1 : 1,
      });
      onUpdateItem(updated);
    } catch {
      // keep responsive
    }
  };

  const handleSave = async (item: BazarVideoItem) => {
    const already = savedIds.includes(item.id);
    onToggleLocalSave(item.id, !already);
    showToast(already ? 'সেভ তালিকা থেকে সরানো হয়েছে' : 'প্রোফাইলে সেভ হয়েছে!');
    try {
      const updated = await interactBazarVideo({
        id: item.id,
        action: 'save',
        delta: already ? -1 : 1,
      });
      onUpdateItem(updated);
    } catch {
      // ignore
    }
  };

  const handleShare = async (item: BazarVideoItem) => {
    const shareUrl = `${window.location.origin}/?bazar=${encodeURIComponent(item.id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore
    }
    showToast('ভিডিওর লিংক কপি হয়েছে!');
    try {
      const updated = await interactBazarVideo({ id: item.id, action: 'share' });
      onUpdateItem(updated);
    } catch {
      // ignore
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentItem) return;
    if (!commentText.trim()) {
      setCommentError('কমেন্ট লিখুন।');
      return;
    }
    setCommentError('');
    try {
      const updated = await interactBazarVideo({
        id: commentItem.id,
        action: 'comment',
        author: profile.name || 'দর্শক',
        text: commentText.trim(),
      });
      onUpdateItem(updated);
      setCommentItem(updated);
      setCommentText('');
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'কমেন্ট পোস্ট করা যায়নি।');
    }
  };

  const handleBuySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyItem) return;
    setBuyError('');
    setBuyBusy(true);
    try {
      const res = await buyBazarTemplate({
        id: buyItem.id,
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
        trxId: trxId.trim(),
      });
      onUpdateItem(res.item);
      onUpdateProfile(res.profile);
      onMarkBought(buyItem.id);
      setBuyItem(null);
      setTrxId('');
      showToast('অভিনন্দন! বিকাশ পেমেন্ট সফল — টেমপ্লেট আনলক হয়েছে।');
    } catch (err) {
      setBuyError(err instanceof Error ? err.message : 'পেমেন্ট সম্পন্ন করা যায়নি।');
    } finally {
      setBuyBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pb-24 pt-3 sm:px-6 sm:pt-5">
      {/* Top Bar matching Photo 2 */}
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs">
            <Play className="h-5 w-5 fill-current" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-lg font-extrabold leading-tight text-slate-900">
              ভিডিও <span className="text-emerald-600">বাজার</span>
            </h1>
            <p className="text-[11px] font-semibold text-slate-500">Video Bazar</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="খুঁজুন"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
          >
            <Search className="h-5 w-5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="নোটিফিকেশন"
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-700"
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
            onClick={() => onNavigate('publish')}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>পাবলিশ</span>
          </button>
        </div>
      </header>

      {searchOpen && (
        <div className="mb-3">
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ভিডিও, টেমপ্লেট বা ক্রিয়েটরের নাম লিখুন..."
            className="studio-input min-h-[44px] px-4 py-2 text-sm"
          />
        </div>
      )}

      {/* Horizontal Category Strip: সব | স্ক্রিপ্ট | লাইভ ক্লাস | প্রতিযোগিতা | টেমপ্লেট */}
      <div className="mb-4 flex items-center gap-2 overflow-x-auto pb-1">
        {BAZAR_CATEGORIES.map((cat) => {
          const isActive = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => {
                if (cat === 'প্রতিযোগিতা') {
                  onNavigate('competition');
                  return;
                }
                onChangeCategory(cat);
              }}
              className={`min-h-[40px] shrink-0 rounded-xl border px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                isActive
                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-700'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Main Stage: Zero Demo Data — Clean Real Empty State OR Full-Screen TikTok Reel Stage */}
      {!activeItem ? (
        <section className="mx-auto max-w-xl rounded-3xl border border-emerald-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Play className="h-8 w-8" aria-hidden="true" />
          </div>
          <h2 className="font-display text-xl font-extrabold text-slate-900">
            এখনো কোনো ভিডিও পাবলিশ করা হয়নি
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            আপনার প্রথম বাংলা ভিডিও বা টেমপ্লেট পাবলিশ করলে সেটি সরাসরি এই ভিডিও বাজারে TikTok-স্টাইলে চলবে এবং ক্রেতারা বিকাশ দিয়ে কিনতে পারবেন।
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('publish')}
              className="btn-studio-primary min-h-[48px] px-6 text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>ভিডিও পাবলিশ করুন</span>
            </button>
          </div>
        </section>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[440px_1fr]">
          {/* TikTok-style Full Vertical Video Stage */}
          <div className="relative mx-auto w-full max-w-[440px] overflow-hidden rounded-3xl bg-slate-950 shadow-2xl">
            <div className="relative aspect-[9/15] w-full bg-slate-900">
              <video
                ref={videoRef}
                key={activeItem.id}
                src={activeItem.videoUrl}
                poster={activeItem.thumbnailUrl || undefined}
                autoPlay
                loop
                playsInline
                muted={isMuted}
                onClick={handleTogglePlay}
                className="h-full w-full cursor-pointer object-cover"
              />

              {isPaused && (
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label="ভিডিও চালান"
                  className="absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs"
                >
                  <Play className="h-8 w-8 fill-current" />
                </button>
              )}

              {/* Top Overlay Badges */}
              <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3.5">
                <div className="flex flex-col gap-1.5">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-md bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                    <span>{activeItem.category}</span>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setIsMuted((m) => !m)}
                  aria-label={isMuted ? 'শব্দ চালু করুন' : 'মিউট করুন'}
                  className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-xs"
                >
                  {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
              </div>

              {/* Right Side Floating Action Bar: ❤️ Like · 💬 Comment · 🔖 Save · ↗️ Share */}
              <div className="absolute right-2.5 bottom-24 z-10 flex flex-col items-center gap-3.5">
                <div className="relative">
                  <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-emerald-600 text-sm font-extrabold text-white shadow">
                    {activeItem.creatorAvatarUrl ? (
                      <img
                        src={activeItem.creatorAvatarUrl}
                        alt={activeItem.creatorName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span>{activeItem.creatorName.slice(0, 1)}</span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleLike(activeItem)}
                  className="flex min-h-[44px] min-w-[44px] flex-col items-center text-white drop-shadow"
                >
                  <Heart
                    className={`h-7 w-7 ${
                      likedIds.includes(activeItem.id)
                        ? 'fill-rose-500 text-rose-500'
                        : 'fill-white/20 text-white'
                    }`}
                  />
                  <span className="font-mono-num mt-0.5 text-xs font-bold">
                    {activeItem.likes}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setCommentItem(activeItem)}
                  className="flex min-h-[44px] min-w-[44px] flex-col items-center text-white drop-shadow"
                >
                  <MessageCircle className="h-7 w-7 fill-white/20" />
                  <span className="font-mono-num mt-0.5 text-xs font-bold">
                    {activeItem.comments.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleSave(activeItem)}
                  className="flex min-h-[44px] min-w-[44px] flex-col items-center text-white drop-shadow"
                >
                  <Bookmark
                    className={`h-7 w-7 ${
                      savedIds.includes(activeItem.id)
                        ? 'fill-amber-400 text-amber-400'
                        : 'fill-white/20 text-white'
                    }`}
                  />
                  <span className="font-mono-num mt-0.5 text-xs font-bold">
                    {activeItem.saves}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleShare(activeItem)}
                  className="flex min-h-[44px] min-w-[44px] flex-col items-center text-white drop-shadow"
                >
                  <Share2 className="h-7 w-7" />
                  <span className="font-mono-num mt-0.5 text-xs font-bold">
                    {activeItem.shares}
                  </span>
                </button>
              </div>

              {/* Bottom Gradient Info + Orange Template Kino CTA */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-4 pt-16 text-white">
                <div className="pr-14">
                  <span className="font-mono-num mb-1.5 inline-flex items-center gap-1 rounded-md bg-black/45 px-2 py-0.5 text-[11px] font-semibold text-white/95">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{activeItem.views} দেখা হয়েছে</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <p className="text-base font-extrabold">{activeItem.creatorName}</p>
                    <CheckCircle2 className="h-4 w-4 fill-sky-400 text-white" />
                  </div>
                  <p className="text-xs text-white/80">@{activeItem.creatorHandle}</p>
                  <p className="mt-1.5 text-sm font-semibold leading-snug">
                    {activeItem.title}
                  </p>
                  {activeItem.description && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-white/85">
                      {activeItem.description}
                    </p>
                  )}
                </div>

                {/* Orange CTA Button: "Template Kino - 150 Taka" */}
                <div className="mt-3">
                  {activeItem.accessType === 'free' || boughtIds.includes(activeItem.id) ? (
                    <a
                      href={activeItem.videoUrl}
                      download
                      className="flex min-h-[50px] w-full items-center justify-between rounded-2xl bg-emerald-600 px-4 py-2.5 text-left text-white shadow-lg transition-colors hover:bg-emerald-500"
                    >
                      <div className="flex items-center gap-3">
                        <ShoppingCart className="h-5 w-5 shrink-0" />
                        <div>
                          <p className="text-sm font-extrabold">
                            {activeItem.accessType === 'free'
                              ? 'ফ্রি টেমপ্লেট — ডাউনলোড করুন'
                              : 'কেনা সম্পন্ন — ডাউনলোড করুন'}
                          </p>
                          <p className="text-[11px] text-emerald-100">
                            ভিডিও ও টেমপ্লেট এখনই ব্যবহার করুন
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setBuyError('');
                        setBuyItem(activeItem);
                      }}
                      className="flex min-h-[50px] w-full items-center justify-between rounded-2xl bg-gradient-to-r from-[#FF6B00] to-[#F59E0B] px-4 py-2.5 text-left text-slate-950 shadow-lg transition-transform active:scale-[0.99]"
                    >
                      <div className="flex items-center gap-3">
                        <ShoppingCart className="h-5 w-5 shrink-0" />
                        <div>
                          <p className="font-mono-num text-sm font-extrabold">
                            Template Kino - {activeItem.priceBdt} Taka
                          </p>
                          <p className="text-[11px] font-bold text-slate-900/80">
                            বিকাশ পেমেন্টের সাথে সাথে আনলক হবে
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-5 w-5 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Save Action Bar directly under Video */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950 px-4 py-2.5 text-white">
              <button
                type="button"
                onClick={() => void handleSave(activeItem)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors ${
                  savedIds.includes(activeItem.id)
                    ? 'border border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'bg-[#0FA47A] text-white hover:bg-emerald-600'
                }`}
              >
                <Bookmark
                  className={`h-4 w-4 ${savedIds.includes(activeItem.id) ? 'fill-current' : ''}`}
                />
                <span>{savedIds.includes(activeItem.id) ? 'সেভ হয়েছে (Saved)' : 'সেভ করুন'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenSavedLibrary ? onOpenSavedLibrary() : onNavigate('profile')
                }
                className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-amber-300 underline underline-offset-4 hover:text-amber-200"
              >
                <span>সেভ তালিকা দেখুন (ডাউনলোড / পোস্ট)</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Reel Navigation Strip if multiple videos */}
            {filteredItems.length > 1 && (
              <div className="flex items-center justify-between border-t border-slate-800 bg-slate-900 px-4 py-2 text-xs text-white">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((i) => (i - 1 + filteredItems.length) % filteredItems.length)
                  }
                  className="inline-flex min-h-[36px] items-center gap-1 font-semibold hover:text-emerald-300"
                >
                  <ChevronUp className="h-4 w-4" /> আগের ভিডিও
                </button>
                <span className="font-mono-num text-white/75">
                  {currentIndex + 1} / {filteredItems.length}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => (i + 1) % filteredItems.length)}
                  className="inline-flex min-h-[36px] items-center gap-1 font-semibold hover:text-emerald-300"
                >
                  পরের ভিডিও <ChevronDown className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          {/* Desktop Side List of Published Bazar Videos */}
          <aside className="hidden space-y-3 lg:block">
            <div className="studio-card p-5">
              <h2 className="font-display text-base font-extrabold text-slate-900">
                বাজারের সব পাবলিশড ভিডিও ({filteredItems.length})
              </h2>
              <div className="mt-3 space-y-2.5">
                {filteredItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      idx === currentIndex
                        ? 'border-emerald-500 bg-emerald-50/70'
                        : 'border-slate-200 bg-white hover:border-emerald-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        {item.category} · {item.creatorName}
                      </p>
                    </div>
                    <span className="font-mono-num shrink-0 text-sm font-extrabold text-emerald-700">
                      {item.accessType === 'free' ? 'ফ্রি' : `৳${item.priceBdt}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Comment Modal */}
      {commentItem && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                কমেন্ট ({commentItem.comments.length})
              </h3>
              <button
                type="button"
                onClick={() => setCommentItem(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 max-h-60 space-y-2.5 overflow-y-auto">
              {commentItem.comments.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-500">
                  এখনো কোনো কমেন্ট নেই। প্রথম কমেন্টটি আপনি করুন!
                </p>
              ) : (
                commentItem.comments.map((c) => (
                  <div key={c.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-xs font-bold text-emerald-700">{c.author}</p>
                    <p className="mt-0.5 text-sm text-slate-800">{c.text}</p>
                  </div>
                ))
              )}
            </div>

            {commentItem.allowComments ? (
              <form onSubmit={handleSubmitComment} className="space-y-2.5">
                <input
                  type="text"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="আপনার কমেন্ট লিখুন..."
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
                {commentError && <p className="text-xs font-semibold text-rose-600">{commentError}</p>}
                <button type="submit" className="btn-studio-primary min-h-[44px] w-full text-sm">
                  কমেন্ট পোস্ট করুন
                </button>
              </form>
            ) : (
              <p className="text-center text-xs font-semibold text-slate-500">
                ক্রিয়েটর এই ভিডিওতে কমেন্ট বন্ধ রেখেছেন।
              </p>
            )}
          </div>
        </div>
      )}

      {/* bKash Template Purchase Modal */}
      {buyItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#E2136E]">
                  bKash পেমেন্ট
                </p>
                <h3 className="text-lg font-extrabold text-slate-900">
                  টেমপ্লেট কিনুন
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBuyItem(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 rounded-2xl border border-pink-200 bg-pink-50/70 p-4">
              <p className="text-sm font-bold text-slate-900">{buyItem.title}</p>
              <p className="mt-1 text-xs text-slate-600">
                বিকাশ নম্বর (পার্সোনাল):{' '}
                <strong className="font-mono-num text-sm text-[#E2136E]">01712-345678</strong>
              </p>
              <p className="font-mono-num mt-2 text-2xl font-extrabold text-[#E2136E]">
                ৳ {buyItem.priceBdt}
              </p>
            </div>

            <form onSubmit={handleBuySubmit} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">আপনার নাম</label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="আপনার পুরো নাম"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  আপনার বিকাশ নম্বর
                </label>
                <input
                  type="tel"
                  required
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">TrxID দিন *</label>
                <input
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  placeholder="যেমন: 9H7K2P8LQ1"
                  className="studio-input font-mono-num min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>

              {buyError && <p className="text-xs font-semibold text-rose-600">{buyError}</p>}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setBuyItem(null)}
                  className="btn-studio-secondary min-h-[46px] text-sm"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={buyBusy}
                  className="btn-studio-primary min-h-[46px] text-sm"
                >
                  {buyBusy ? 'যাচাই হচ্ছে...' : '✓ নিশ্চিত করুন'}
                </button>
              </div>
            </form>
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
