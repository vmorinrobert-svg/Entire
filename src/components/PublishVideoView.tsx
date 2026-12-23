import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  Globe,
  HelpCircle,
  Lock,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  AppPageScreen,
  BazarVideoItem,
  CreatorProfileState,
} from '../types/bazar';
import { publishBazarVideo, uploadMediaFile } from '../utils/bazarApi';

export interface PublishPreloadedVideoPayload {
  id?: string;
  title: string;
  description?: string;
  category?: string;
  thumbnailDataUrl?: string;
  blob?: Blob;
  blobUrl?: string;
}

interface PublishVideoViewProps {
  profile: CreatorProfileState;
  latestStudioVideo?: PublishPreloadedVideoPayload | null;
  preloadedVideo?: PublishPreloadedVideoPayload | null;
  onBack: () => void;
  onNavigate: (screen: AppPageScreen) => void;
  onPublished: (item: BazarVideoItem, profile: CreatorProfileState) => void;
}

const PUBLISH_CATEGORIES = [
  'স্ক্রিপ্ট',
  'লাইভ ক্লাস',
  'টেমপ্লেট',
  'ভ্রমণ (Travel)',
  'ইসলামিক ভিডিও',
  'ব্যবসা ও শপ',
  'অন্যান্য',
];

export function PublishVideoView({
  profile,
  latestStudioVideo,
  preloadedVideo,
  onBack,
  onNavigate,
  onPublished,
}: PublishVideoViewProps) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('টেমপ্লেট');
  const [description, setDescription] = useState('');
  const [accessType, setAccessType] = useState<'free' | 'paid'>('paid');
  const [priceStr, setPriceStr] = useState('150');
  const [publicListing, setPublicListing] = useState(true);
  const [allowComments, setAllowComments] = useState(true);

  const [videoUrl, setVideoUrl] = useState('');
  const [videoName, setVideoName] = useState('');
  const [videoSizeMb, setVideoSizeMb] = useState('');
  const [uploadPercent, setUploadPercent] = useState(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);

  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [showBkashModal, setShowBkashModal] = useState(false);
  const [trxId, setTrxId] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [copiedBkash, setCopiedBkash] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [draftNotice, setDraftNotice] = useState('');
  const preloadedKeyRef = useRef<string>('');

  useEffect(() => {
    if (!preloadedVideo) return;
    const key = `${preloadedVideo.id || preloadedVideo.title}-${Boolean(preloadedVideo.blob)}`;
    if (key === preloadedKeyRef.current) return;
    preloadedKeyRef.current = key;

    if (preloadedVideo.title) {
      setTitle(preloadedVideo.title.slice(0, 100));
    }
    if (preloadedVideo.description) {
      setDescription(preloadedVideo.description);
    }
    if (preloadedVideo.category && PUBLISH_CATEGORIES.includes(preloadedVideo.category)) {
      setCategory(preloadedVideo.category);
    }

    if (preloadedVideo.thumbnailDataUrl) {
      setThumbnailUrl(preloadedVideo.thumbnailDataUrl);
      void fetch(preloadedVideo.thumbnailDataUrl)
        .then((res) => res.blob())
        .then((thumbBlob) => uploadMediaFile(thumbBlob, 'saved-thumbnail.jpg'))
        .then((uploaded) => {
          setThumbnailUrl(uploaded.url);
        })
        .catch(() => {
          // keep data URL fallback if upload fails
        });
    }

    if (preloadedVideo.blob) {
      setDraftNotice('');
      setErrorMsg('');
      setIsUploadingVideo(true);
      setUploadPercent(0);
      setVideoName(`${preloadedVideo.title || 'saved-video'}.mp4`);
      setVideoSizeMb(`${(preloadedVideo.blob.size / (1024 * 1024)).toFixed(1)} MB`);
      void uploadMediaFile(
        preloadedVideo.blob,
        `${preloadedVideo.title || 'saved-video'}.mp4`,
        (pct) => setUploadPercent(pct)
      )
        .then((uploaded) => {
          setVideoUrl(uploaded.url);
          setUploadPercent(100);
        })
        .catch((err) => {
          setErrorMsg(err instanceof Error ? err.message : 'সেভ করা ভিডিও আপলোড ব্যর্থ হয়েছে।');
        })
        .finally(() => {
          setIsUploadingVideo(false);
        });
    } else {
      setDraftNotice('টাইটেল, বিবরণ ও থাম্বনেইল লোড হয়েছে — এখন নিচে আপনার ভিডিও ফাইল (MP4) যুক্ত করে পাবলিশ করুন।');
    }
  }, [preloadedVideo]);

  const parsedPrice = Math.max(0, Number(priceStr || 0));
  const creatorShare = Math.round(parsedPrice * 0.67 * 100) / 100;
  const formattedCreatorShare = creatorShare.toFixed(2);

  const handleVideoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    setIsUploadingVideo(true);
    setUploadPercent(0);
    setVideoName(file.name);
    setVideoSizeMb(`${(file.size / (1024 * 1024)).toFixed(1)} MB`);
    try {
      const uploaded = await uploadMediaFile(file, file.name, (pct) => setUploadPercent(pct));
      setVideoUrl(uploaded.url);
      setUploadPercent(100);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ভিডিও আপলোড ব্যর্থ হয়েছে।');
      setVideoName('');
      setVideoUrl('');
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleImportLatestStudioVideo = async () => {
    if (!latestStudioVideo?.blob) return;
    setErrorMsg('');
    setIsUploadingVideo(true);
    setUploadPercent(0);
    setVideoName(`${latestStudioVideo.title || 'studio-video'}.mp4`);
    setVideoSizeMb(`${(latestStudioVideo.blob.size / (1024 * 1024)).toFixed(1)} MB`);
    try {
      const uploaded = await uploadMediaFile(
        latestStudioVideo.blob,
        `${latestStudioVideo.title || 'studio-video'}.mp4`,
        (pct) => setUploadPercent(pct)
      );
      setVideoUrl(uploaded.url);
      setUploadPercent(100);
      if (!title.trim() && latestStudioVideo.title) {
        setTitle(latestStudioVideo.title.slice(0, 100));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'স্টুডিও ভিডিও যুক্ত করা যায়নি।');
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const handleThumbnailChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const uploaded = await uploadMediaFile(file, file.name);
      setThumbnailUrl(uploaded.url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'থাম্বনেইল আপলোড ব্যর্থ হয়েছে।');
    }
  };

  const validateBeforePublish = (): boolean => {
    setErrorMsg('');
    setSuccessMsg('');
    if (!videoUrl) {
      setErrorMsg('প্রথমে একটি ভিডিও ফাইল আপলোড করুন।');
      return false;
    }
    if (!title.trim()) {
      setErrorMsg('ভিডিওর টাইটেল লিখুন।');
      return false;
    }
    if (accessType === 'paid' && parsedPrice < 1) {
      setErrorMsg('পেইড ভিডিওর সঠিক দাম (৳) লিখুন।');
      return false;
    }
    return true;
  };

  const executePublish = async (confirmedTrxId?: string) => {
    setIsPublishing(true);
    setErrorMsg('');
    try {
      const res = await publishBazarVideo({
        title: title.trim(),
        category,
        description: description.trim(),
        accessType,
        priceBdt: accessType === 'paid' ? parsedPrice : 0,
        videoUrl,
        thumbnailUrl,
        publicListing,
        allowComments,
        publishTrxId: confirmedTrxId,
      });
      onPublished(res.item, res.profile);
      setShowBkashModal(false);
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setVideoName('');
      setThumbnailUrl('');
      setTrxId('');
      setSuccessMsg('ভিডিও সফলভাবে পাবলিশ হয়েছে! এখন Video Bazar-এ দেখা যাচ্ছে।');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ভিডিও পাবলিশ করা যায়নি।');
    } finally {
      setIsPublishing(false);
    }
  };

  const handlePrimaryPublishClick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforePublish()) return;
    if (accessType === 'paid') {
      setShowBkashModal(true);
    } else {
      void executePublish();
    }
  };

  const handleCopyBkash = () => {
    const num = profile.bkashNumber || '01712-345678';
    void navigator.clipboard?.writeText(num).catch(() => {});
    setCopiedBkash(true);
    window.setTimeout(() => setCopiedBkash(false), 1800);
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
      {/* Top Bar matching Photo 3 */}
      <header className="mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="পিছনে যান"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="font-display text-lg font-extrabold text-slate-900 sm:text-xl">
          ভিডিও পাবলিশ করুন
        </h1>
        <button
          type="button"
          onClick={() => setShowHelp((h) => !h)}
          aria-label="সহায়তা"
          className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 hover:border-emerald-300"
        >
          <HelpCircle className="h-5 w-5" />
        </button>
      </header>

      {showHelp && (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs leading-relaxed text-emerald-950">
          ভিডিও আপলোড করে ফ্রি বা পেইড দাম সেট করুন। পেইড টেমপ্লেট বিক্রি হলে প্রতি বিক্রয়ে আপনি পাবেন <strong>৬৭%</strong> এবং প্ল্যাটফর্ম ফি <strong>৩৩%</strong>।
        </div>
      )}

      {successMsg && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
          <span>{successMsg}</span>
          <button
            type="button"
            onClick={() => onNavigate('bazar')}
            className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white"
          >
            ভিডিও বাজারে দেখুন →
          </button>
        </div>
      )}

      {draftNotice && (
        <div className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-bold text-amber-900">
          {draftNotice}
        </div>
      )}

      <form onSubmit={handlePrimaryPublishClick} className="space-y-4">
        {/* Upload Video & Thumbnail dashed box */}
        <section className="rounded-2xl border-2 border-dashed border-emerald-400/70 bg-emerald-50/35 p-4">
          <div className="grid items-center gap-4 sm:grid-cols-2">
            <label className="relative flex aspect-video cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-900/90 text-white transition-opacity hover:opacity-95">
              {thumbnailUrl ? (
                <img
                  src={thumbnailUrl}
                  alt="Thumbnail Preview"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center p-3 text-center">
                  <span className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-emerald-700 shadow">
                    <Upload className="h-5 w-5" />
                  </span>
                  <span className="text-xs font-extrabold">থাম্বনেইল আপলোড করুন</span>
                  <span className="mt-0.5 text-[10px] text-white/75">16:9 বা 9:16 · JPG, PNG</span>
                </div>
              )}
              <input
                type="file"
                accept="image/*"
                onChange={handleThumbnailChange}
                className="sr-only"
              />
            </label>

            <div className="space-y-2.5">
              {videoUrl ? (
                <>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>ভিডিও আপলোড হয়েছে</span>
                  </div>
                  <p className="truncate text-sm font-extrabold text-slate-900">{videoName}</p>
                  <p className="font-mono-num text-xs text-slate-500">{videoSizeMb}</p>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-all"
                      style={{ width: `${uploadPercent}%` }}
                    />
                  </div>
                  <p className="font-mono-num text-right text-xs font-bold text-emerald-700">
                    আপলোড সম্পন্ন {uploadPercent}%
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-extrabold text-slate-900">
                    {isUploadingVideo ? 'ভিডিও আপলোড হচ্ছে...' : 'ভিডিও ফাইল আপলোড করুন'}
                  </p>
                  {isUploadingVideo && (
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${uploadPercent}%` }}
                      />
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-700">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{videoUrl ? 'পরিবর্তন করুন' : 'ভিডিও বেছে নিন'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/*"
                    onChange={handleVideoFileChange}
                    className="sr-only"
                  />
                </label>

                {latestStudioVideo?.blob && (
                  <button
                    type="button"
                    onClick={() => void handleImportLatestStudioVideo()}
                    className="inline-flex min-h-[40px] items-center rounded-xl border border-emerald-300 bg-white px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                  >
                    স্টুডিও ভিডিও আনুন
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Title, Category, Description (zero pre-filled demo text) */}
        <section className="studio-card space-y-4 p-5">
          <div>
            <label htmlFor="pub-title" className="mb-1.5 block text-sm font-bold text-slate-900">
              ভিডিওর টাইটেল <span className="text-rose-500">*</span>
            </label>
            <input
              id="pub-title"
              type="text"
              maxLength={100}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="আপনার ভিডিও বা টেমপ্লেটের শিরোনাম লিখুন"
              className="studio-input min-h-[46px] px-3.5 py-2 text-sm"
            />
            <p className="font-mono-num mt-1 text-right text-[11px] text-slate-400">
              {title.length}/100
            </p>
          </div>

          <div>
            <label htmlFor="pub-cat" className="mb-1.5 block text-sm font-bold text-slate-900">
              ক্যাটাগরি
            </label>
            <select
              id="pub-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="studio-input min-h-[46px] px-3.5 py-2 text-sm font-semibold"
            >
              {PUBLISH_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pub-desc" className="mb-1.5 block text-sm font-bold text-slate-900">
              বিবরণ
            </label>
            <textarea
              id="pub-desc"
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="এই ভিডিও বা টেমপ্লেটে কী কী থাকছে তা বিস্তারিত লিখুন..."
              className="studio-input px-3.5 py-2.5 text-sm"
            />
            <p className="font-mono-num mt-1 text-right text-[11px] text-slate-400">
              {description.length}/500
            </p>
          </div>
        </section>

        {/* Access Type: ফ্রি | পেইড + Dynamic 67% / 33% Split */}
        <section className="studio-card space-y-4 p-5">
          <div>
            <p className="mb-2 text-sm font-bold text-slate-900">
              অ্যাক্সেস টাইপ <span className="text-rose-500">*</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setAccessType('free')}
                className={`flex min-h-[68px] items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition-all ${
                  accessType === 'free'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Globe className="h-5 w-5 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-sm font-extrabold">ফ্রি</p>
                    <p className="text-[11px] text-slate-500">সবাই দেখতে পারবে</p>
                  </div>
                </div>
                <span
                  className={`h-5 w-5 rounded-full border-2 ${
                    accessType === 'free'
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => setAccessType('paid')}
                className={`flex min-h-[68px] items-center justify-between gap-2 rounded-2xl border p-3.5 text-left transition-all ${
                  accessType === 'paid'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Coins className="h-5 w-5 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-sm font-extrabold">পেইড</p>
                    <p className="text-[11px] text-slate-500">শুধুমাত্র ক্রেতারা দেখবে</p>
                  </div>
                </div>
                <span
                  className={`h-5 w-5 rounded-full border-2 ${
                    accessType === 'paid'
                      ? 'border-emerald-600 bg-emerald-600'
                      : 'border-slate-300'
                  }`}
                />
              </button>
            </div>
          </div>

          {accessType === 'paid' && (
            <>
              <div>
                <label
                  htmlFor="pub-price"
                  className="mb-1.5 block text-sm font-bold text-slate-900"
                >
                  ভিডিওর দাম (৳) <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <span className="font-mono-num absolute left-3.5 text-base font-extrabold text-emerald-700">
                    ৳
                  </span>
                  <input
                    id="pub-price"
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={priceStr}
                    onChange={(e) => setPriceStr(e.target.value)}
                    placeholder="150"
                    className="studio-input font-mono-num min-h-[48px] pr-20 pl-9 text-base font-extrabold"
                  />
                  {priceStr && (
                    <button
                      type="button"
                      onClick={() => setPriceStr('')}
                      aria-label="দাম মুছুন"
                      className="absolute right-14 text-slate-400 hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                  <span className="pointer-events-none absolute right-3.5 text-xs font-bold text-slate-500">
                    টাকা
                  </span>
                </div>
              </div>

              {/* Dynamic 67% Creator / 33% Platform Fee Card */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-sm font-extrabold text-white">
                    %
                  </span>
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">
                      আপনি পাবেন {formattedCreatorShare} টাকা (ক্রিয়েটর ৬৭%)
                    </p>
                    <p className="text-xs font-semibold text-slate-600">
                      প্ল্যাটফর্ম ফি ৩৩% কাটা হবে
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-mono-num text-xl font-extrabold text-emerald-700">
                    ৳ {formattedCreatorShare}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500">প্রতি বিক্রয়ে</p>
                </div>
              </div>
            </>
          )}

          {/* Visibility Toggles */}
          <div className="divide-y divide-slate-100 pt-1">
            <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 py-2">
              <div>
                <p className="text-sm font-bold text-slate-900">পাবলিক লিস্টিং</p>
                <p className="text-xs text-slate-500">সবাই ভিডিওটি খুঁজে পাবে</p>
              </div>
              <input
                type="checkbox"
                checked={publicListing}
                onChange={(e) => setPublicListing(e.target.checked)}
                className="h-5 w-5 accent-emerald-600"
              />
            </label>

            <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 py-2">
              <div>
                <p className="text-sm font-bold text-slate-900">কমেন্ট অনুমোদন করুন</p>
                <p className="text-xs text-slate-500">দর্শকরা কমেন্ট করতে পারবে</p>
              </div>
              <input
                type="checkbox"
                checked={allowComments}
                onChange={(e) => setAllowComments(e.target.checked)}
                className="h-5 w-5 accent-emerald-600"
              />
            </label>
          </div>
        </section>

        {errorMsg && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-bold text-rose-700">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={isPublishing || isUploadingVideo}
          className="btn-studio-primary min-h-[54px] w-full rounded-2xl text-base"
        >
          <Upload className="h-5 w-5" aria-hidden="true" />
          <span>{isPublishing ? 'পাবলিশ হচ্ছে...' : 'ভিডিও পাবলিশ করুন'}</span>
        </button>
      </form>

      {/* bKash Verification Popup Modal (Photo 3) */}
      {showBkashModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-2 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowBkashModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-center">
              <p className="text-sm font-extrabold text-[#E2136E]">bKash</p>
              <h2 className="mt-1 text-xl font-extrabold text-slate-900">বিকাশ পেমেন্ট</h2>
              <p className="mt-1 text-xs text-slate-600">
                পেইড ভিডিও পাবলিশ করতে <strong className="font-mono-num">৳ {parsedPrice}</strong>{' '}
                পেমেন্ট সম্পন্ন করুন
              </p>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-pink-200 bg-pink-50/75 p-3.5">
              <div>
                <p className="text-[11px] font-semibold text-slate-600">
                  বিকাশ নম্বর (পার্সোনাল)
                </p>
                <p className="font-mono-num text-base font-extrabold text-slate-900">
                  {profile.bkashNumber || '01712-345678'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyBkash}
                className="flex h-10 items-center gap-1 rounded-xl border border-pink-200 bg-white px-3 text-xs font-bold text-[#E2136E]"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedBkash ? 'কপি' : 'কপি'}</span>
              </button>
            </div>

            <div className="mt-3 flex items-center justify-between text-sm font-bold text-slate-800">
              <span>পেমেন্টের পরিমাণ</span>
              <span className="font-mono-num text-base font-extrabold">৳ {parsedPrice}</span>
            </div>

            <div className="mt-3">
              <label
                htmlFor="bkash-trx-input"
                className="mb-1 block text-xs font-bold text-slate-700"
              >
                TrxID দিন <span className="text-rose-500">*</span>
              </label>
              <input
                id="bkash-trx-input"
                type="text"
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                placeholder="যেমন: 9H7K2P8LQ1"
                className="studio-input font-mono-num min-h-[46px] px-3.5 py-2 text-sm"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                বিকাশ অ্যাপ থেকে পেমেন্ট করে TrxID এখানে দিন
              </p>
            </div>

            {errorMsg && (
              <p className="mt-2 text-xs font-semibold text-rose-600">{errorMsg}</p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowBkashModal(false)}
                className="btn-studio-secondary min-h-[46px] text-sm"
              >
                বাতিল
              </button>
              <button
                type="button"
                disabled={isPublishing || trxId.trim().length < 4}
                onClick={() => void executePublish(trxId.trim())}
                className="btn-studio-primary min-h-[46px] text-sm"
              >
                <Check className="h-4 w-4" />
                <span>{isPublishing ? 'পাবলিশ হচ্ছে...' : 'নিশ্চিত করুন'}</span>
              </button>
            </div>

            <p className="mt-3 flex items-center justify-center gap-1 text-[11px] text-slate-500">
              <Lock className="h-3 w-3" /> আপনার পেমেন্ট নিরাপদ ও এনক্রিপ্টেড
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
