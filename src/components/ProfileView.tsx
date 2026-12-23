import {
  ArrowRight,
  Bell,
  Bookmark,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Download,
  Eye,
  EyeOff,
  Film,
  Gift,
  Link2,
  Pencil,
  Phone,
  Play,
  PlaySquare,
  Send,
  Settings,
  Share2,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AppPageScreen,
  BazarVideoItem,
  CreatorProfileState,
} from '../types/bazar';
import type { SavedStudioVideoItem } from '../utils/savedVideosStore';
import {
  submitWithdrawal,
  updateCreatorProfile,
  uploadMediaFile,
} from '../utils/bazarApi';

interface ProfileViewProps {
  profile: CreatorProfileState;
  bazarItems: BazarVideoItem[];
  savedIds: string[];
  boughtIds?: string[];
  savedStudioVideos?: SavedStudioVideoItem[];
  initialModal?: 'saved' | 'videos' | null;
  modalTriggerNonce?: number;
  unreadNotifications: number;
  isPro4K: boolean;
  onUnlockPro: () => void;
  onOpenNotifications: () => void;
  onNavigate: (screen: AppPageScreen) => void;
  onUpdateProfile: (profile: CreatorProfileState) => void;
  onOpenSavedInStudio?: (item: SavedStudioVideoItem) => void;
  onDownloadSavedStudioVideo?: (item: SavedStudioVideoItem) => void;
  onPostSavedStudioVideo?: (item: SavedStudioVideoItem) => void;
  onDeleteSavedStudioVideo?: (id: string) => void;
}

export function ProfileView({
  profile,
  bazarItems,
  savedIds,
  boughtIds = [],
  savedStudioVideos = [],
  initialModal = null,
  modalTriggerNonce = 0,
  unreadNotifications,
  isPro4K,
  onUnlockPro,
  onOpenNotifications,
  onNavigate,
  onUpdateProfile,
  onOpenSavedInStudio,
  onDownloadSavedStudioVideo,
  onPostSavedStudioVideo,
  onDeleteSavedStudioVideo,
}: ProfileViewProps) {
  const [hideBalance, setHideBalance] = useState(false);
  const [copiedRef, setCopiedRef] = useState(false);
  const [toastMsg, setToastMsg] = useState('');

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(profile.name);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editHandle, setEditHandle] = useState(profile.handle);
  const [editBkash, setEditBkash] = useState(profile.bkashNumber);
  const [savingProfile, setSavingProfile] = useState(false);

  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [wdMethod, setWdMethod] = useState<'bKash' | 'নগদ' | 'ব্যাংক'>('bKash');
  const [wdAccount, setWdAccount] = useState(profile.bkashNumber || profile.phone || '');
  const [wdAmount, setWdAmount] = useState('');
  const [wdBusy, setWdBusy] = useState(false);
  const [wdError, setWdError] = useState('');

  const [listModal, setListModal] = useState<'videos' | 'saved' | 'referrals' | null>(
    initialModal
  );

  useEffect(() => {
    if (initialModal) {
      setListModal(initialModal);
    }
  }, [initialModal, modalTriggerNonce]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 2600);
  };

  const myVideos = bazarItems.filter(
    (item) =>
      item.creatorHandle === profile.handle || item.creatorName === profile.name
  );
  const savedItems = bazarItems.filter((item) => savedIds.includes(item.id));
  const referralUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?ref=${encodeURIComponent(profile.handle || 'creator')}`
      : `/?ref=${profile.handle || 'creator'}`;

  const handleCopyReferral = () => {
    void navigator.clipboard?.writeText(referralUrl).catch(() => {});
    setCopiedRef(true);
    showToast('রেফারেল লিংক কপি হয়েছে! বন্ধুদের শেয়ার করুন।');
    window.setTimeout(() => setCopiedRef(false), 1800);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadMediaFile(file, file.name);
      const updated = await updateCreatorProfile({ avatarUrl: uploaded.url });
      onUpdateProfile(updated);
      showToast('প্রোফাইল ছবি আপডেট হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ছবি আপলোড ব্যর্থ হয়েছে।');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await updateCreatorProfile({
        name: editName.trim(),
        phone: editPhone.trim(),
        handle: editHandle.trim(),
        bkashNumber: editBkash.trim(),
      });
      onUpdateProfile(updated);
      setEditOpen(false);
      showToast('প্রোফাইল তথ্য সেভ হয়েছে!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'আপডেট করা যায়নি।');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWdError('');
    setWdBusy(true);
    try {
      const updated = await submitWithdrawal({
        method: wdMethod,
        accountNumber: wdAccount.trim(),
        amountBdt: Number(wdAmount || 0),
      });
      onUpdateProfile(updated);
      setWithdrawOpen(false);
      setWdAmount('');
      showToast('উইথড্র অনুরোধ সফলভাবে জমা দেওয়া হয়েছে!');
    } catch (err) {
      setWdError(err instanceof Error ? err.message : 'উইথড্র করা যায়নি।');
    } finally {
      setWdBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      {/* Top Bar matching Photo 4 */}
      <header className="mb-4 flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold text-slate-900">প্রোফাইল</h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="নোটিফিকেশন"
            className="relative flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
          >
            <Bell className="h-5 w-5" />
            {unreadNotifications > 0 && (
              <span className="font-mono-num absolute -top-0.5 -right-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                {unreadNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setEditName(profile.name);
              setEditPhone(profile.phone);
              setEditHandle(profile.handle);
              setEditBkash(profile.bkashNumber);
              setEditOpen(true);
            }}
            aria-label="প্রোফাইল সেটিংস"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Profile Identity Row */}
      <section className="mb-5 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="relative shrink-0">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-3 border-emerald-500 bg-emerald-100 text-2xl font-extrabold text-emerald-800 shadow-sm">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{(profile.name || 'C').slice(0, 1)}</span>
              )}
            </div>
            <label
              title="ছবি পরিবর্তন করুন"
              className="absolute right-0 bottom-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-white shadow hover:bg-emerald-700"
            >
              <Pencil className="h-3.5 w-3.5" />
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="sr-only"
              />
            </label>
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-xl font-extrabold text-slate-900 sm:text-2xl">
              {profile.name}
            </h2>
            <p className="font-mono-num mt-0.5 flex items-center gap-1.5 text-sm text-slate-600">
              <Phone className="h-3.5 w-3.5 text-slate-400" />
              <span>{profile.phone || 'ফোন নম্বর সেট করুন'}</span>
            </p>
            <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              <span>{isPro4K || profile.isPro ? 'প্রো ইউজার' : 'ফ্রি ইউজার'}</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditName(profile.name);
            setEditPhone(profile.phone);
            setEditHandle(profile.handle);
            setEditBkash(profile.bkashNumber);
            setEditOpen(true);
          }}
          aria-label="তথ্য সম্পাদনা"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </section>

      {/* Big Emerald Wallet Card: "মোট আয় ৳ ... Taka" + "আজকের আয় ৳ ..." */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#026C52] via-[#059669] to-[#10B981] p-6 text-white shadow-[0_18px_36px_-14px_rgba(5,150,105,0.5)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-emerald-50/90">মোট আয়</p>
            <p className="font-mono-num mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {hideBalance ? '৳ •••••' : `৳ ${profile.balanceBdt.toLocaleString('en-US')} Taka`}
            </p>
            <p className="mt-1 text-xs font-medium text-emerald-100/90">
              সফলভাবে অর্জিত টাকা
            </p>
          </div>

          <div className="flex flex-col items-end gap-3">
            <button
              type="button"
              onClick={() => setHideBalance((v) => !v)}
              aria-label={hideBalance ? 'ব্যালেন্স দেখান' : 'ব্যালেন্স লুকান'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              {hideBalance ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 text-emerald-50">
              <Wallet className="h-6 w-6" />
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-extrabold text-emerald-800 shadow-xs">
            <Clock className="h-3.5 w-3.5 text-emerald-600" />
            <span>
              আজকের আয় {hideBalance ? '৳ •••' : `৳ ${profile.todayEarningsBdt.toLocaleString('en-US')}`}
            </span>
          </span>
        </div>
      </section>

      {/* Referral Link Box */}
      <section className="studio-card mt-4 p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Link2 className="h-4 w-4" />
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 sm:text-base">
              আমার রেফারেল লিংক
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setListModal('referrals')}
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            রেফারেল হিস্ট্রি ({profile.referralCount}) &gt;
          </button>
        </div>

        <div className="flex items-center gap-2 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/40 p-2 pl-3">
          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700 sm:text-sm">
            {referralUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyReferral}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>{copiedRef ? 'কপি হয়েছে' : 'কপি'}</span>
          </button>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600">
            <Gift className="h-3.5 w-3.5 text-emerald-600" />
            <span>প্রতি রেফারেলে পাবেন ৳ ২০ বোনাস</span>
          </span>
          <button
            type="button"
            onClick={handleCopyReferral}
            className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>শেয়ার করুন</span>
          </button>
        </div>
      </section>

      {/* 4 Quick Cards: আমার ভিডিও · আমার সেভ · রেফার করে টাকা · প্রো নিন */}
      <section className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setListModal('videos')}
          className="flex min-h-[108px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-4 text-center shadow-xs transition-all hover:border-emerald-300 hover:shadow-md"
        >
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <PlaySquare className="h-5 w-5" />
          </span>
          <span className="text-sm font-extrabold text-slate-900">আমার ভিডিও</span>
          <span className="font-mono-num mt-0.5 text-xs text-slate-500">
            {myVideos.length}টি ভিডিও
          </span>
        </button>

        <button
          type="button"
          onClick={() => setListModal('saved')}
          className="flex min-h-[108px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-4 text-center shadow-xs transition-all hover:border-emerald-300 hover:shadow-md"
        >
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Bookmark className="h-5 w-5" />
          </span>
          <span className="text-sm font-extrabold text-slate-900">আমার সেভ</span>
          <span className="font-mono-num mt-0.5 text-xs text-slate-500">
            {savedStudioVideos.length + savedItems.length}টি আইটেম
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopyReferral}
          className="flex min-h-[108px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-4 text-center shadow-xs transition-all hover:border-emerald-300 hover:shadow-md"
        >
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <UserPlus className="h-5 w-5" />
          </span>
          <span className="text-sm font-extrabold text-slate-900">রেফার করে টাকা</span>
          <span className="mt-0.5 text-xs font-semibold text-emerald-700">
            বন্ধুদের আমন্ত্রণ দিন
          </span>
        </button>

        <button
          type="button"
          onClick={onUnlockPro}
          className="relative flex min-h-[108px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-white p-4 text-center shadow-xs transition-all hover:border-amber-300 hover:shadow-md"
        >
          <span className="absolute top-2.5 right-2.5 rounded-full bg-amber-500 px-2 py-0.5 text-[9px] font-extrabold text-white">
            NEW
          </span>
          <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
            <Crown className="h-5 w-5" />
          </span>
          <span className="text-sm font-extrabold text-slate-900">
            {isPro4K ? 'Pro সক্রিয় আছে' : 'প্রো নিন'}
          </span>
          <span className="mt-0.5 text-xs font-semibold text-amber-700">
            আরও বেশি সুবিধা
          </span>
        </button>
      </section>

      {/* Bottom bKash / Nagad / Bank Payout Strip & Big Green Withdraw CTA */}
      <section className="mt-4 space-y-3">
        <button
          type="button"
          onClick={() => {
            setWdError('');
            setWdAccount(profile.bkashNumber || profile.phone || '');
            setWithdrawOpen(true);
          }}
          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-xs transition-colors hover:border-emerald-300"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-11 items-center justify-center rounded-xl border border-pink-100 bg-pink-50 px-3 text-xs font-extrabold text-[#E2136E]">
              bKash
            </span>
            <div>
              <p className="text-sm font-extrabold text-slate-900">টাকা তুলুন</p>
              <p className="text-xs text-slate-500">bKash / নগদ / ব্যাংক</p>
            </div>
          </div>
          <ChevronRight className="h-5 w-5 text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => {
            setWdError('');
            setWdAccount(profile.bkashNumber || profile.phone || '');
            setWithdrawOpen(true);
          }}
          className="btn-studio-primary min-h-[54px] w-full rounded-2xl text-base"
        >
          <span>উইথড্র করুন</span>
          <ArrowRight className="h-5 w-5" />
        </button>
      </section>

      {/* Edit Profile Modal */}
      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">প্রোফাইল সেটিংস</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">আপনার নাম</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="+880 1XXXXXXXXX"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  ইউজারনেম (রেফারেল কোড)
                </label>
                <input
                  type="text"
                  value={editHandle}
                  onChange={(e) => setEditHandle(e.target.value)}
                  placeholder="creator"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  বিকাশ পার্সোনাল নম্বর
                </label>
                <input
                  type="tel"
                  value={editBkash}
                  onChange={(e) => setEditBkash(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="btn-studio-primary min-h-[46px] w-full text-sm"
              >
                {savingProfile ? 'সেভ হচ্ছে...' : 'তথ্য সেভ করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Withdraw Modal */}
      {withdrawOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">টাকা উইথড্র করুন</h3>
                <p className="font-mono-num text-xs font-bold text-emerald-700">
                  বর্তমান ব্যালেন্স: ৳ {profile.balanceBdt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWithdrawOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">মাধ্যম বেছে নিন</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['bKash', 'নগদ', 'ব্যাংক'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setWdMethod(m)}
                      className={`min-h-[42px] rounded-xl border text-xs font-extrabold ${
                        wdMethod === m
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {wdMethod} নম্বর / অ্যাকাউন্ট
                </label>
                <input
                  type="text"
                  required
                  value={wdAccount}
                  onChange={(e) => setWdAccount(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  টাকার পরিমাণ (সর্বনিম্ন ৳ ৫০)
                </label>
                <input
                  type="number"
                  min="50"
                  required
                  value={wdAmount}
                  onChange={(e) => setWdAmount(e.target.value)}
                  placeholder="500"
                  className="studio-input font-mono-num min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>

              {wdError && <p className="text-xs font-semibold text-rose-600">{wdError}</p>}

              <button
                type="submit"
                disabled={wdBusy}
                className="btn-studio-primary min-h-[46px] w-full text-sm"
              >
                {wdBusy ? 'পাঠানো হচ্ছে...' : 'উইথড্র কনফার্ম করুন'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* List Modal: My Videos / Saved Items / Referral & Withdraw History */}
      {listModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                {listModal === 'videos'
                  ? `আমার ভিডিও (${myVideos.length})`
                  : listModal === 'saved'
                    ? `আমার সেভ (${savedItems.length})`
                    : `রেফারেল ও উইথড্র হিস্ট্রি`}
              </h3>
              <button
                type="button"
                onClick={() => setListModal(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-3 overflow-y-auto">
              {listModal === 'videos' &&
                (myVideos.length === 0 ? (
                  <div className="py-6 text-center text-sm text-slate-500">
                    এখনো কোনো ভিডিও পাবলিশ করেননি।
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => {
                          setListModal(null);
                          onNavigate('publish');
                        }}
                        className="btn-studio-primary min-h-[40px] px-4 text-xs"
                      >
                        এখনই পাবলিশ করুন
                      </button>
                    </div>
                  </div>
                ) : (
                  myVideos.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{v.title}</p>
                        <p className="font-mono-num text-xs text-slate-500">
                          {v.category} · {v.buyers.length} বিক্রি
                        </p>
                      </div>
                      <span className="font-mono-num text-sm font-extrabold text-emerald-700">
                        {v.accessType === 'free' ? 'ফ্রি' : `৳${v.priceBdt}`}
                      </span>
                    </div>
                  ))
                ))}

              {listModal === 'saved' &&
                (savedStudioVideos.length === 0 && savedItems.length === 0 ? (
                  <div className="py-6 text-center text-sm text-slate-500">
                    <p>যেকোনো ভিডিওর নিচে &quot;সেভ করুন&quot; বাটনে চাপ দিলে এখানে জমা হবে।</p>
                    <p className="mt-1 text-xs text-slate-400">
                      এখান থেকেই পরে ডাউনলোড বা পোস্ট করতে পারবেন।
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {savedStudioVideos.length > 0 && (
                      <div className="space-y-2.5">
                        <p className="text-xs font-extrabold text-emerald-800">
                          তৈরি ও সেভ করা ভিডিও ({savedStudioVideos.length})
                        </p>
                        {savedStudioVideos.map((item) => (
                          <div
                            key={item.id}
                            className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3"
                          >
                            <div className="flex items-start gap-3">
                              {item.thumbnailDataUrl ? (
                                <img
                                  src={item.thumbnailDataUrl}
                                  alt={item.title}
                                  className="h-14 w-20 shrink-0 rounded-lg border border-slate-200 object-cover"
                                />
                              ) : (
                                <div className="flex h-14 w-20 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-900 text-emerald-400">
                                  <Film className="h-5 w-5" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-extrabold text-slate-900">
                                  {item.title}
                                </p>
                                <p className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                                  {item.category} · {item.aspectRatio} · {item.durationSec}s ·{' '}
                                  <span
                                    className={
                                      item.hasVideoBlob
                                        ? 'font-bold text-emerald-700'
                                        : 'font-semibold text-amber-700'
                                    }
                                  >
                                    {item.hasVideoBlob ? 'MP4 রেডি' : 'প্রজেক্ট সেভড'}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {onOpenSavedInStudio && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setListModal(null);
                                    onOpenSavedInStudio(item);
                                  }}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-800 hover:border-emerald-400"
                                >
                                  <Play className="h-3.5 w-3.5 fill-current text-emerald-600" />
                                  <span>চালান</span>
                                </button>
                              )}
                              {onDownloadSavedStudioVideo && (
                                <button
                                  type="button"
                                  onClick={() => onDownloadSavedStudioVideo(item)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#0FA47A] px-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>ডাউনলোড</span>
                                </button>
                              )}
                              {onPostSavedStudioVideo && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setListModal(null);
                                    onPostSavedStudioVideo(item);
                                  }}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-bold text-white hover:bg-slate-800"
                                >
                                  <Send className="h-3.5 w-3.5" />
                                  <span>পোস্ট করুন</span>
                                </button>
                              )}
                              {onDeleteSavedStudioVideo && (
                                <button
                                  type="button"
                                  aria-label="সেভ থেকে মুছুন"
                                  onClick={() => onDeleteSavedStudioVideo(item.id)}
                                  className="ml-auto inline-flex min-h-[34px] items-center justify-center rounded-lg border border-rose-200 bg-white px-2 text-rose-600 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {savedItems.length > 0 && (
                      <div className="space-y-2.5">
                        <p className="text-xs font-extrabold text-slate-700">
                          ভিডিও বাজার থেকে সেভ ({savedItems.length})
                        </p>
                        {savedItems.map((v) => {
                          const canDownload = v.accessType === 'free' || boughtIds.includes(v.id);
                          return (
                            <div
                              key={v.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-bold text-slate-900">{v.title}</p>
                                <p className="text-xs text-slate-500">{v.creatorName}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {canDownload && (
                                  <a
                                    href={v.videoUrl}
                                    download
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#0FA47A] px-2.5 text-xs font-bold text-white"
                                  >
                                    <Download className="h-3 w-3" /> ডাউনলোড
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setListModal(null);
                                    onNavigate('bazar');
                                  }}
                                  className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-emerald-700"
                                >
                                  দেখুন →
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}

              {listModal === 'referrals' && (
                <div className="space-y-3">
                  <p className="font-mono-num rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-900">
                    মোট সফল রেফারেল: {profile.referralCount} জন (বোনাস ৳{' '}
                    {profile.referralCount * 20})
                  </p>
                  {profile.withdrawals.length === 0 ? (
                    <p className="text-center text-xs text-slate-500">
                      এখনো কোনো উইথড্র হিস্ট্রি নেই।
                    </p>
                  ) : (
                    profile.withdrawals.map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {w.method} · {w.accountNumber}
                          </p>
                          <p className="text-slate-500">{w.status}</p>
                        </div>
                        <span className="font-mono-num font-extrabold text-emerald-700">
                          ৳ {w.amountBdt}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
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
