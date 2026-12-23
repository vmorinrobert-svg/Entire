import {
  ArrowLeft,
  BarChart3,
  Bell,
  BookOpen,
  Crown,
  Download,
  Eye,
  EyeOff,
  Film,
  Flame,
  Globe2,
  KeyRound,
  Layers,
  Loader2,
  Mic,
  PenTool,
  Play,
  School,
  Send,
  ShoppingCart,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClientOrderPortal } from './ClientOrderPortal';
import { CompetitionView } from './CompetitionView';
import {
  AiGolpoPage,
  ChooseVoicePage,
  DownloadsPage,
  MyProjectsPage,
  RecordVoicePage,
  ToolPageHeader,
  VoiceEditorPage,
} from './DedicatedToolPages';
import { ExtraCreatorSuite } from './ExtraCreatorSuite';
import { Header, type StudioWorkspaceTab } from './Header';
import { HomeAppView, type HomeToolId } from './HomeAppView';
import { MobileBottomNav } from './MobileBottomNav';
import { ProfileView } from './ProfileView';
import {
  PublishVideoView,
  type PublishPreloadedVideoPayload,
} from './PublishVideoView';
import { ScriptLibraryAndAiModal } from './ScriptLibraryAndAiModal';
import { SentenceBreakdown } from './SentenceBreakdown';
import { SingleHtmlModal } from './SingleHtmlModal';
import { SpecialCategoriesStudio } from './SpecialCategoriesStudio';
import { StudioControls } from './StudioControls';
import { VideoBazarView } from './VideoBazarView';
import {
  VideoMakerSection,
  type ExternalInjectedStoryPackage,
} from './VideoMakerSection';
import { VoiceToVideoModal } from './VoiceToVideoModal';
import type {
  AppPageScreen,
  BazarVideoItem,
  CompetitionEntryItem,
  CreatorProfileState,
} from '../types/bazar';
import type {
  AnalyzedSentence,
  EmotionId,
  PlaybackEngineMode,
  ProAnalyticsSummary,
  StudioMusicMood,
  VoiceCharacterRole,
  VoiceGender,
  VoicePreset,
  VoiceReferenceProfile,
  VoiceSettings,
} from '../types/voice';
import {
  claimReferralBonus,
  fetchUnifiedAppState,
  markAllNotificationsRead,
  updateCreatorProfile,
} from '../utils/bazarApi';
import {
  analyzeTextSentences,
  DEFAULT_SAMPLE_TEXT,
  EMOTION_PROFILES,
  SELECTABLE_EMOTIONS,
  VOICE_PRESETS,
} from '../utils/emotionEngine';
import { LANGUAGE_REGION_OPTIONS } from '../utils/regionLanguageData';
import {
  API_KEY,
  dispatchStopExtraPlayer,
  dispatchStopVideoPreview,
  hasValidCloudApiKey,
  voiceController,
} from '../utils/ttsEngine';
import {
  deleteSavedStudioVideo,
  ENTIRE_SAVED_VIDEOS_UPDATED_EVENT,
  getSavedVideoBlob,
  loadSavedStudioVideos,
  triggerBlobDownload,
  type SavedStudioVideoItem,
} from '../utils/savedVideosStore';

const STORAGE_KEY_API = 'bangla_voice_maker_cloud_api_key';
const STORAGE_PRO_4K = 'entire_creator_pro_4k_unlocked';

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

const WORKSPACE_TABS: Array<{
  id: StudioWorkspaceTab;
  label: string;
  hint: string;
  icon: typeof Mic;
}> = [
  { id: 'voice', label: 'ভয়েস মেকার', hint: 'ছেলে · মেয়ে · বাচ্চা · বুড়া', icon: Mic },
  { id: 'video', label: 'গল্প ও ভিডিও', hint: '২–৩ মিনিট · AI ডিরেক্টর', icon: Film },
  { id: 'specialty', label: 'বিশেষ ক্যাটাগরি', hint: 'স্কুল · অভিযোগ · ইসলামিক · ছড়া', icon: School },
  { id: 'creative', label: 'ভাইরাল ও নাটক', hint: 'অ্যাড · নাটক · ঝগড়া', icon: Flame },
  { id: 'dashboard', label: 'আমার ড্যাশবোর্ড', hint: 'আজকের হিসাব ও পার্ট-২', icon: BarChart3 },
  { id: 'orders', label: 'ক্লায়েন্ট অর্ডার', hint: 'Entirebazar ও বিকাশ', icon: ShoppingCart },
  { id: 'publish', label: '৩-প্ল্যাটফর্ম পোস্ট', hint: 'FB · YT · TikTok', icon: Send },
  { id: 'all', label: 'সব একসাথে', hint: 'ফুল স্ক্রল ভিউ', icon: Layers },
];

export function EntireCreatorStudio({
  embedMode,
  hideHeader,
  hideFooter,
  className,
}: EntireCreatorStudioProps = {}) {
  const [activeTab, setActiveTab] = useState<StudioWorkspaceTab>('voice');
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

  // Extended 14-Feature Suite shared state
  const [voiceRole, setVoiceRole] = useState<VoiceCharacterRole>('male');
  const [musicMood, setMusicMood] = useState<StudioMusicMood>('ambient');
  const [languageRegion, setLanguageRegion] = useState<string>('standard_bn');
  const [isPro4K, setIsPro4K] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_PRO_4K) === '1';
    } catch {
      return false;
    }
  });
  const [analytics, setAnalytics] = useState<ProAnalyticsSummary | null>(null);
  const [scriptModalState, setScriptModalState] = useState<{
    isOpen: boolean;
    initialTab: 'ai' | 'library';
  }>({ isOpen: false, initialTab: 'ai' });
  const [voiceToVideoOpen, setVoiceToVideoOpen] = useState<boolean>(false);
  const [injectedStory, setInjectedStory] =
    useState<ExternalInjectedStoryPackage | null>(null);

  // Unified 5-Screen Mobile-First & Responsive State (Home, Bazar, Publish, Competition, Profile, Studio)
  const [activeScreen, setActiveScreen] = useState<AppPageScreen>(() => {
    if (typeof window === 'undefined') return 'home';
    const params = new URLSearchParams(window.location.search);
    const s = params.get('screen') || window.location.hash.replace('#', '');
    if (
      s === 'bazar' ||
      s === 'publish' ||
      s === 'competition' ||
      s === 'profile' ||
      s === 'studio' ||
      s === 'tool_text_to_voice' ||
      s === 'tool_ai_golpo' ||
      s === 'tool_record_voice' ||
      s === 'tool_story_to_video' ||
      s === 'tool_edit_audio' ||
      s === 'tool_choose_voice' ||
      s === 'tool_my_projects' ||
      s === 'tool_downloads'
    ) {
      return s;
    }
    if (s === 'video') return 'tool_story_to_video';
    if (s === 'voice') return 'tool_text_to_voice';
    if (s === 'dashboard' || s === 'orders' || s === 'specialty' || s === 'creative') {
      return 'studio';
    }
    return 'home';
  });
  const [bazarCategory, setBazarCategory] = useState<string>('সব');
  const [bazarItems, setBazarItems] = useState<BazarVideoItem[]>([]);
  const [competitionEntries, setCompetitionEntries] = useState<CompetitionEntryItem[]>([]);
  const [competitionEndsAtIso, setCompetitionEndsAtIso] = useState<string>(() =>
    new Date(Date.now() + ((2 * 24 + 14) * 60 + 32) * 60 * 1000).toISOString()
  );
  const [profile, setProfile] = useState<CreatorProfileState>({
    name: 'ক্রিয়েটর অ্যাকাউন্ট',
    phone: '',
    handle: 'creator',
    avatarUrl: '',
    isPro: false,
    balanceBdt: 0,
    todayEarningsBdt: 0,
    todayEarningsDate: new Date().toISOString().slice(0, 10),
    referralCount: 0,
    bkashNumber: '',
    notifications: [],
    withdrawals: [],
  });
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const readLocalIdList = (key: string): string[] => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };
  const [likedIds, setLikedIds] = useState<string[]>(() => readLocalIdList('ec_bazar_liked_v2'));
  const [savedIds, setSavedIds] = useState<string[]>(() => readLocalIdList('ec_bazar_saved_v2'));
  const [boughtIds, setBoughtIds] = useState<string[]>(() => readLocalIdList('ec_bazar_bought_v2'));
  const [votedIds, setVotedIds] = useState<string[]>(() => readLocalIdList('ec_comp_voted_v2'));
  const [savedStudioVideos, setSavedStudioVideos] = useState<SavedStudioVideoItem[]>(() =>
    loadSavedStudioVideos()
  );
  const [profileModalRequest, setProfileModalRequest] = useState<{
    modal: 'saved' | 'videos' | null;
    nonce: number;
  }>({ modal: null, nonce: 0 });
  const [preloadedPublishVideo, setPreloadedPublishVideo] =
    useState<PublishPreloadedVideoPayload | null>(null);

  const apiInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const syncSaved = () => setSavedStudioVideos(loadSavedStudioVideos());
    window.addEventListener(ENTIRE_SAVED_VIDEOS_UPDATED_EVENT, syncSaved);
    return () => window.removeEventListener(ENTIRE_SAVED_VIDEOS_UPDATED_EVENT, syncSaved);
  }, []);

  const refreshAnalytics = useCallback(async () => {
    try {
      const res = await fetch('/api/pro/analytics');
      if (res.ok) {
        const json = (await res.json()) as ProAnalyticsSummary;
        setAnalytics(json);
      }
    } catch {
      // ignore offline
    }
  }, []);

  const trackAnalytics = useCallback(
    (payload: {
      event: 'video_created' | 'video_downloaded';
      title?: string;
      category?: string;
    }) => {
      void fetch('/api/pro/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((summary: ProAnalyticsSummary | null) => {
          if (summary && typeof summary.todayVideosCreated === 'number') {
            setAnalytics(summary);
          }
        })
        .catch(() => {});
    },
    []
  );

  useEffect(() => {
    void refreshAnalytics();
    void fetchUnifiedAppState()
      .then((state) => {
        setBazarItems(state.bazarItems);
        setCompetitionEntries(state.competitionEntries);
        setCompetitionEndsAtIso(state.competitionEndsAtIso);
        setProfile(state.profile);
      })
      .catch(() => {});

    // Handle ?ref= referral arrival once per session
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const refCode = params.get('ref');
      if (refCode && !sessionStorage.getItem('ec_ref_claimed')) {
        sessionStorage.setItem('ec_ref_claimed', '1');
        void claimReferralBonus()
          .then((updatedProfile) => setProfile(updatedProfile))
          .catch(() => {});
      }
    }
  }, [refreshAnalytics]);

  const handleNavigateScreen = useCallback((screen: AppPageScreen, category?: string) => {
    if (screen !== 'profile') {
      setProfileModalRequest({ modal: null, nonce: 0 });
    }
    setActiveScreen(screen);
    if (category) {
      setBazarCategory(category);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleOpenSavedLibrary = useCallback(() => {
    setProfileModalRequest({ modal: 'saved', nonce: Date.now() });
    setActiveScreen('profile');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleOpenSavedInStudio = useCallback(
    (item: SavedStudioVideoItem) => {
      if (item.storySegments && item.storySegments.length > 0) {
        setInjectedStory({
          id: Date.now(),
          title: item.title,
          description: item.description,
          hashtags: item.hashtags,
          segments: item.storySegments,
          visualSeed: item.visualSeed,
          castRoster: item.castRoster,
          durationSec: item.durationSec,
        });
        handleNavigateScreen('tool_story_to_video');
        return;
      }
      if (item.source === 'special') {
        setActiveTab('specialty');
        handleNavigateScreen('studio');
        return;
      }
      setActiveTab('creative');
      handleNavigateScreen('studio');
    },
    [handleNavigateScreen]
  );

  const handleDownloadSavedStudioVideo = useCallback(
    async (item: SavedStudioVideoItem) => {
      const blob = await getSavedVideoBlob(item.id);
      if (blob) {
        const safeName = (item.title || 'entire-creator-video')
          .replace(/[^\p{L}\p{N}_-]+/gu, '-')
          .slice(0, 48);
        triggerBlobDownload(blob, `${safeName || 'entire-creator'}.${item.fileExtension || 'mp4'}`);
        trackAnalytics({
          event: 'video_downloaded',
          title: item.title,
          category: item.category,
        });
        return;
      }
      handleOpenSavedInStudio(item);
      setFeedback({
        type: 'info',
        text: 'ভিডিওটি প্রজেক্ট আকারে খোলা হয়েছে — প্রিভিউর নিচে HD বা 4K ডাউনলোড বাটনে চাপ দিন।',
      });
    },
    [handleOpenSavedInStudio, trackAnalytics]
  );

  const handlePostSavedStudioVideo = useCallback(
    async (item: SavedStudioVideoItem) => {
      const blob = await getSavedVideoBlob(item.id);
      setPreloadedPublishVideo({
        id: item.id,
        title: item.title,
        description: item.description,
        category: item.category,
        thumbnailDataUrl: item.thumbnailDataUrl,
        blob: blob || undefined,
      });
      handleNavigateScreen('publish');
    },
    [handleNavigateScreen]
  );

  const handleDeleteSavedStudioVideo = useCallback(async (id: string) => {
    await deleteSavedStudioVideo(id);
    setSavedStudioVideos(loadSavedStudioVideos());
  }, []);

  const handleTriggerHomeTool = useCallback(
    (tool: HomeToolId) => {
      const toolScreenMap: Record<HomeToolId, AppPageScreen> = {
        text_to_voice: 'tool_text_to_voice',
        ai_golpo: 'tool_ai_golpo',
        record_voice: 'tool_record_voice',
        story_to_video: 'tool_story_to_video',
        edit_audio: 'tool_edit_audio',
        choose_voice: 'tool_choose_voice',
        my_projects: 'tool_my_projects',
        downloads: 'tool_downloads',
      };
      handleNavigateScreen(toolScreenMap[tool]);
    },
    [handleNavigateScreen]
  );

  const handleOpenNotifications = useCallback(() => {
    setNotificationsOpen(true);
    void markAllNotificationsRead()
      .then((updatedProfile) => setProfile(updatedProfile))
      .catch(() => {});
  }, []);

  const unreadNotifications = useMemo(
    () => profile.notifications.filter((n) => !n.read).length,
    [profile.notifications]
  );

  const handleUnlockPro4K = useCallback(() => {
    setIsPro4K((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_PRO_4K, next ? '1' : '0');
      } catch {
        // ignore
      }
      void updateCreatorProfile({ isPro: next })
        .then((updated) => setProfile(updated))
        .catch(() => {});
      return next;
    });
  }, []);

  const handleChangeVoiceRole = useCallback((role: VoiceCharacterRole) => {
    setVoiceRole(role);
    setSettings((prev) => ({
      ...prev,
      gender: role === 'female' || role === 'child' ? 'female' : 'male',
    }));
  }, []);

  const handleSelectWorkspaceTab = useCallback((tab: StudioWorkspaceTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined' && window.scrollY > 160) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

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
        voiceProfile,
        voiceRole,
        languageRegion
      );
    },
    [settings.gender, apiKey, voiceProfile, voiceRole, languageRegion]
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
        voiceProfile,
        voiceRole,
        languageRegion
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
  }, [analyzedSentences, cloudReady, settings.gender, apiKey, voiceProfile, voiceRole, languageRegion]);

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

  const showVoiceSection = activeTab === 'voice' || activeTab === 'all';
  const showVideoSection = activeTab === 'video' || activeTab === 'all';
  const showSpecialtySection = activeTab === 'specialty' || activeTab === 'all';
  const showOrdersSection = activeTab === 'orders' || activeTab === 'all';
  const showExtraSuite =
    activeTab === 'creative' ||
    activeTab === 'dashboard' ||
    activeTab === 'publish' ||
    activeTab === 'all';

  const extraSectionView: 'all' | 'creative' | 'dashboard' | 'publish' =
    activeTab === 'creative' || activeTab === 'dashboard' || activeTab === 'publish'
      ? activeTab
      : 'all';

  const renderVoiceMakerContent = (fromSingleToolPage: boolean) => (
    <div className="space-y-6">
      {/* Google Cloud TTS API KEY Box */}
      <section id="api-setup" className="studio-card p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <label
              htmlFor="cloud-api-key"
              className="text-sm font-semibold text-slate-900"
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
                className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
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

        <p className="mt-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
          Free API Key pete{' '}
          <a
            href="https://console.cloud.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-emerald-700 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-800"
          >
            console.cloud.google.com
          </a>{' '}
          e giye Text-to-Speech API enable kore key nin - Proti mase 10 lakh okkhor FREE
        </p>
      </section>

      {/* 5 Ready-Made Preset Buttons */}
      <section id="presets">
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">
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
                className={`flex min-h-[84px] flex-col justify-between rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-50 text-slate-950 shadow-[0_4px_12px_-4px_rgba(5,150,105,0.2)]'
                    : 'border-slate-200/90 bg-white text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-emerald-300 hover:bg-emerald-50/40'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] font-bold text-emerald-700">
                    0{idx + 1}
                  </span>
                  <span className="text-[11px] text-slate-500">{preset.title}</span>
                </div>
                <span className="mt-2 text-sm font-bold leading-snug text-slate-900 sm:text-[15px]">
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
                className="font-display text-lg font-bold text-slate-900"
              >
                এখানে বাংলা টেক্সট লিখুন
              </label>

              <div className="font-mono-num flex items-center gap-2 text-xs text-slate-500">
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

            {/* Quick Next Step Bar right below Voice controls */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
              <span>এই ভয়েস দিয়ে সরাসরি ২–৩ মিনিটের ভিডিও বানাতে চান?</span>
              <button
                type="button"
                onClick={() =>
                  fromSingleToolPage
                    ? handleNavigateScreen('tool_story_to_video')
                    : handleSelectWorkspaceTab('video')
                }
                className="font-semibold text-emerald-700 underline decoration-emerald-500/40 underline-offset-4 hover:text-emerald-800"
              >
                গল্প ও ভিডিও মেকারে যান →
              </button>
            </div>

            {/* Active Playback Indicator */}
            {isPlaying && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-4 items-end gap-0.5" aria-hidden="true">
                    <span className="audio-bar h-4 w-1 rounded-full bg-emerald-600" />
                    <span
                      className="audio-bar h-4 w-1 rounded-full bg-emerald-600"
                      style={{ animationDelay: '140ms' }}
                    />
                    <span
                      className="audio-bar h-4 w-1 rounded-full bg-emerald-600"
                      style={{ animationDelay: '280ms' }}
                    />
                    <span
                      className="audio-bar h-4 w-1 rounded-full bg-emerald-600"
                      style={{ animationDelay: '420ms' }}
                    />
                  </span>
                  <span className="font-semibold">
                    ভয়েস চলছে —{' '}
                    {activeEngine === 'cloud'
                      ? 'Google Cloud Studio Voice'
                      : activeEngine === 'gemini'
                        ? 'Natural Human Voice (bn-BD)'
                        : 'Browser Voice (bn-BD)'}
                  </span>
                </div>
                {activeSentenceIndex >= 0 && (
                  <span className="font-mono-num text-xs font-semibold text-emerald-700">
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
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : feedback.type === 'warning'
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : 'border-sky-300 bg-sky-50 text-sky-900'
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
            voiceRole={voiceRole}
            musicMood={musicMood}
            availableBanglaVoicesCount={banglaVoiceCount}
            onToggleAutoDetect={handleToggleAutoDetect}
            onSelectManualEmotion={handleSelectManualEmotion}
            onSelectGender={(gender: VoiceGender) =>
              setSettings((prev) => ({ ...prev, gender }))
            }
            onSelectVoiceRole={handleChangeVoiceRole}
            onSelectMusicMood={setMusicMood}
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
            <h2 className="font-display text-base font-bold text-slate-900">
              কোন শব্দে কোন ইমোশন ধরবে?
            </h2>
            <div className="mt-3.5 divide-y divide-slate-100 text-sm">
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
                      <span className="font-mono-num shrink-0 text-xs text-slate-500">
                        {em.speed}x / P {em.pitch}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{sampleWords}</p>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );

  return (
    <div
      id="studio-top"
      className={`flex min-h-screen flex-col bg-[#F7FBF9] text-slate-900${
        className ? ` ${className}` : ''
      }`}
    >
      {activeScreen === 'home' && (
        <HomeAppView
          profile={profile}
          unreadNotifications={unreadNotifications}
          onOpenNotifications={handleOpenNotifications}
          onNavigate={handleNavigateScreen}
          onStartVoiceToVideo={() => setVoiceToVideoOpen(true)}
          onTriggerTool={handleTriggerHomeTool}
        />
      )}

      {activeScreen === 'bazar' && (
        <VideoBazarView
          items={bazarItems}
          profile={profile}
          activeCategory={bazarCategory}
          unreadNotifications={unreadNotifications}
          savedIds={savedIds}
          likedIds={likedIds}
          boughtIds={boughtIds}
          onChangeCategory={setBazarCategory}
          onOpenNotifications={handleOpenNotifications}
          onNavigate={(s) => handleNavigateScreen(s)}
          onUpdateItem={(updated) =>
            setBazarItems((prev) =>
              prev.map((it) => (it.id === updated.id ? updated : it))
            )
          }
          onUpdateProfile={setProfile}
          onToggleLocalLike={(id, nextLiked) => {
            setLikedIds((prev) => {
              const next = nextLiked
                ? Array.from(new Set([...prev, id]))
                : prev.filter((x) => x !== id);
              try {
                localStorage.setItem('ec_bazar_liked_v2', JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
          }}
          onToggleLocalSave={(id, nextSaved) => {
            setSavedIds((prev) => {
              const next = nextSaved
                ? Array.from(new Set([...prev, id]))
                : prev.filter((x) => x !== id);
              try {
                localStorage.setItem('ec_bazar_saved_v2', JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
          }}
          onMarkBought={(id) => {
            setBoughtIds((prev) => {
              const next = Array.from(new Set([...prev, id]));
              try {
                localStorage.setItem('ec_bazar_bought_v2', JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
          }}
          onOpenSavedLibrary={handleOpenSavedLibrary}
        />
      )}

      {activeScreen === 'publish' && (
        <PublishVideoView
          profile={profile}
          preloadedVideo={preloadedPublishVideo}
          onBack={() => handleNavigateScreen('home')}
          onNavigate={(s) => handleNavigateScreen(s)}
          onPublished={(item, updatedProfile) => {
            setBazarItems((prev) => [item, ...prev]);
            setProfile(updatedProfile);
          }}
        />
      )}

      {activeScreen === 'competition' && (
        <CompetitionView
          entries={competitionEntries}
          endsAtIso={competitionEndsAtIso}
          bazarItems={bazarItems}
          unreadNotifications={unreadNotifications}
          votedIds={votedIds}
          onBack={() => handleNavigateScreen('home')}
          onOpenNotifications={handleOpenNotifications}
          onNavigate={(s) => handleNavigateScreen(s)}
          onUpdateEntries={setCompetitionEntries}
          onMarkVoted={(id) => {
            setVotedIds((prev) => {
              const next = Array.from(new Set([...prev, id]));
              try {
                localStorage.setItem('ec_comp_voted_v2', JSON.stringify(next));
              } catch {
                // ignore
              }
              return next;
            });
          }}
        />
      )}

      {activeScreen === 'profile' && (
        <ProfileView
          profile={profile}
          bazarItems={bazarItems}
          savedIds={savedIds}
          boughtIds={boughtIds}
          savedStudioVideos={savedStudioVideos}
          initialModal={profileModalRequest.modal}
          modalTriggerNonce={profileModalRequest.nonce}
          unreadNotifications={unreadNotifications}
          isPro4K={isPro4K}
          onUnlockPro={handleUnlockPro4K}
          onOpenNotifications={handleOpenNotifications}
          onNavigate={(s) => handleNavigateScreen(s)}
          onUpdateProfile={setProfile}
          onOpenSavedInStudio={handleOpenSavedInStudio}
          onDownloadSavedStudioVideo={(item) => void handleDownloadSavedStudioVideo(item)}
          onPostSavedStudioVideo={(item) => void handlePostSavedStudioVideo(item)}
          onDeleteSavedStudioVideo={(id) => void handleDeleteSavedStudioVideo(id)}
        />
      )}

      {activeScreen === 'tool_text_to_voice' && (
        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
          <ToolPageHeader
            title="টেক্সট টু ভয়েস"
            subtitle="বাংলা বা বাংলিশ লিখে সাথে সাথে ভয়েস শুনুন ও MP3 ডাউনলোড করুন"
            onBack={() => handleNavigateScreen('home')}
          />
          {renderVoiceMakerContent(true)}
        </main>
      )}

      {activeScreen === 'tool_ai_golpo' && (
        <AiGolpoPage
          languageRegion={languageRegion}
          onBack={() => handleNavigateScreen('home')}
          onApplyScript={({ text: scriptText, title: scriptTitle, emotion, goToVideo, durationSec: pickedDuration }) => {
            handleStop();
            setText(scriptText);
            setActivePresetId(null);
            if (emotion) {
              setSettings((prev) => ({ ...prev, manualEmotion: emotion }));
            }
            if (goToVideo) {
              setInjectedStory({
                id: Date.now(),
                title: scriptTitle,
                description: scriptText.slice(0, 160),
                hashtags: '#EntireCreator #BanglaGolpo #ViralVideo',
                durationSec: pickedDuration,
                segments: scriptText
                  .split(/(?<=[।?!\n])\s+/)
                  .map((chunk) => chunk.trim())
                  .filter(Boolean)
                  .slice(0, 36)
                  .map((chunk, idx, arr) => ({
                    index: idx,
                    phase:
                      idx === 0
                        ? 'hook'
                        : idx >= Math.floor(arr.length * 0.72)
                          ? 'lesson'
                          : idx >= Math.floor(arr.length * 0.45)
                            ? 'twist'
                            : 'story',
                    emotionId: emotion || 'sad',
                    sceneIndex: idx % 10,
                    text: chunk,
                  })),
              });
              handleNavigateScreen('tool_story_to_video');
            } else {
              handleNavigateScreen('tool_text_to_voice');
            }
          }}
        />
      )}

      {activeScreen === 'tool_record_voice' && (
        <RecordVoicePage
          languageRegion={languageRegion}
          onBack={() => handleNavigateScreen('home')}
          onCompleteStory={(payload) => {
            handleStop();
            setText(payload.fullScriptText);
            setInjectedStory({
              id: Date.now(),
              title: payload.title,
              description: payload.caption || payload.transcript,
              hashtags: payload.hashtags,
              segments: payload.segments,
            });
            trackAnalytics({
              event: 'video_created',
              title: payload.title,
              category: 'voice_to_video',
            });
            handleNavigateScreen('tool_story_to_video');
          }}
        />
      )}

      {activeScreen === 'tool_story_to_video' && (
        <main className="mx-auto w-full max-w-[1220px] flex-1 px-4 pb-24 pt-4 sm:px-6 sm:pt-6">
          <ToolPageHeader
            title="গল্প থেকে ভিডিও"
            subtitle="AI ডিরেক্টর, ভয়েস ও মিউজিক দিয়ে ফুল HD / 4K ভিডিও তৈরি করুন"
            onBack={() => handleNavigateScreen('home')}
          />
          <VideoMakerSection
            voiceText={text}
            analyzedSentences={analyzedSentences}
            gender={settings.gender}
            voiceRole={voiceRole}
            onChangeVoiceRole={handleChangeVoiceRole}
            musicMood={musicMood}
            onChangeMusicMood={setMusicMood}
            languageRegion={languageRegion}
            onChangeLanguageRegion={setLanguageRegion}
            isPro4K={isPro4K}
            onUnlockPro4K={handleUnlockPro4K}
            externalStoryPackage={injectedStory}
            onTrackAnalytics={trackAnalytics}
            googleApiKey={apiKey}
            voiceProfile={voiceProfile}
            onChangeVoiceProfile={setVoiceProfile}
            onOpenSavedLibrary={handleOpenSavedLibrary}
            compactTopSpacing
          />
        </main>
      )}

      {activeScreen === 'tool_edit_audio' && (
        <VoiceEditorPage
          text={text}
          onChangeText={(t) => {
            setText(t);
            setActivePresetId(null);
          }}
          settings={settings}
          musicMood={musicMood}
          isPlaying={isPlaying}
          isDownloadingMp3={isDownloadingMp3}
          onToggleAutoDetect={handleToggleAutoDetect}
          onSelectManualEmotion={handleSelectManualEmotion}
          onSelectMusicMood={setMusicMood}
          onChangeSpeed={(speed) => setSettings((prev) => ({ ...prev, speed }))}
          onChangePitch={(pitch) => setSettings((prev) => ({ ...prev, pitch }))}
          onChangeVolume={(volume) => setSettings((prev) => ({ ...prev, volume }))}
          onResetSliders={handleResetSliders}
          onPlay={handlePlayAll}
          onStop={handleStop}
          onDownloadMp3={handleDownloadMp3}
          onBack={() => handleNavigateScreen('home')}
        />
      )}

      {activeScreen === 'tool_choose_voice' && (
        <ChooseVoicePage
          voiceRole={voiceRole}
          gender={settings.gender}
          languageRegion={languageRegion}
          isPlaying={isPlaying}
          onSelectVoiceRole={handleChangeVoiceRole}
          onSelectGender={(gender) => setSettings((prev) => ({ ...prev, gender }))}
          onChangeLanguage={setLanguageRegion}
          onPlaySample={handlePlayAll}
          onStop={handleStop}
          onBack={() => handleNavigateScreen('home')}
        />
      )}

      {activeScreen === 'tool_my_projects' && (
        <MyProjectsPage
          profile={profile}
          bazarItems={bazarItems}
          savedStudioVideos={savedStudioVideos}
          analytics={analytics}
          onOpenBazar={() => handleNavigateScreen('bazar', 'সব')}
          onOpenPublish={() => handleNavigateScreen('publish')}
          onOpenOrders={() => {
            setActiveTab('orders');
            handleNavigateScreen('studio');
          }}
          onOpenSavedInStudio={handleOpenSavedInStudio}
          onDownloadSavedStudioVideo={(item) => void handleDownloadSavedStudioVideo(item)}
          onPostSavedStudioVideo={(item) => void handlePostSavedStudioVideo(item)}
          onDeleteSavedStudioVideo={(id) => void handleDeleteSavedStudioVideo(id)}
          onBack={() => handleNavigateScreen('home')}
        />
      )}

      {activeScreen === 'tool_downloads' && (
        <DownloadsPage
          bazarItems={bazarItems}
          boughtIds={boughtIds}
          savedStudioVideos={savedStudioVideos}
          isPro4K={isPro4K}
          isDownloadingMp3={isDownloadingMp3}
          onDownloadMp3={handleDownloadMp3}
          onOpenSpecialty={() => {
            setActiveTab('specialty');
            handleNavigateScreen('studio');
          }}
          onDownloadSavedStudioVideo={(item) => void handleDownloadSavedStudioVideo(item)}
          onPostSavedStudioVideo={(item) => void handlePostSavedStudioVideo(item)}
          onBack={() => handleNavigateScreen('home')}
        />
      )}

      {activeScreen === 'studio' && (
        <>
          {!hideHeaderInEmbed && (
            <Header
              onOpenHtmlExport={() => setIsExportModalOpen(true)}
              activeTab={activeTab}
              onSelectTab={handleSelectWorkspaceTab}
              onOpenVideoBazar={() => handleNavigateScreen('bazar', 'সব')}
            />
          )}

          <main
            className={`mx-auto w-full max-w-[1220px] flex-1 px-4 pb-24 sm:px-6 ${
              isEmbedMode ? 'py-4 sm:py-5' : 'py-5 sm:py-7'
            }`}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleNavigateScreen('home')}
                className="btn-studio-secondary min-h-[40px] px-3.5 text-xs font-bold text-emerald-800"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>হোমপেজে ফিরুন</span>
              </button>
              <button
                type="button"
                onClick={() => handleNavigateScreen('publish')}
                className="btn-studio-primary min-h-[40px] px-3.5 text-xs"
              >
                <span>বাজারে ভিডিও পাবলিশ করুন</span>
              </button>
            </div>
            {/* Top Studio Hero & Instant Zero-Scroll Workspace Switcher */}
            <section className="mb-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_10px_28px_-18px_rgba(15,23,42,0.08)] sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h1 className="font-display text-balance text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                Entire Creator — Bangla Voice &amp; Video Studio
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-slate-600 sm:text-base">
                উপরের বাটন থেকে সরাসরি পছন্দের টুলে যান—স্ক্রল ছাড়াই গল্প বললেই ভিডিও, AI রাইটার, ১০০ স্ক্রিপ্ট, সব দেশের ভাষা ও 4K ডাউনলোড!
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span>
                ভয়েস ইঞ্জিন:{' '}
                <strong className="font-semibold text-slate-900">
                  {cloudReady ? 'Google Cloud TTS (MP3)' : 'Natural Human Voice (bn-BD)'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                মোড:{' '}
                <strong className="font-semibold text-emerald-700">
                  {settings.autoDetect
                    ? 'Auto Emotion ON'
                    : `Manual (${EMOTION_PROFILES[settings.manualEmotion].label})`}
                </strong>
              </span>
            </div>
          </div>

          {/* Quick Studio Action Strip (#5, #8, #14, #3) */}
          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setVoiceToVideoOpen(true)}
              className="btn-studio-primary min-h-[44px] px-4 text-xs font-bold sm:text-sm"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              <span>🗣️ গল্প বললেই ভিডিও</span>
            </button>

            <button
              type="button"
              onClick={() => setScriptModalState({ isOpen: true, initialTab: 'ai' })}
              className="btn-studio-secondary min-h-[44px] border-emerald-200 bg-emerald-50/70 px-3.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100/70 sm:text-sm"
            >
              <PenTool className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>✍️ গল্প লিখে দাও</span>
            </button>

            <button
              type="button"
              onClick={() => setScriptModalState({ isOpen: true, initialTab: 'library' })}
              className="btn-studio-secondary min-h-[44px] px-3.5 text-xs font-bold sm:text-sm"
            >
              <BookOpen className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>📚 ১০০ রেডি স্ক্রিপ্ট</span>
            </button>

            <div className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3">
              <Globe2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
              <select
                aria-label="ভাষা বেছে নাও"
                value={languageRegion}
                onChange={(e) => setLanguageRegion(e.target.value)}
                className="bg-transparent py-1.5 text-xs font-bold text-slate-800 outline-none sm:text-sm"
              >
                {LANGUAGE_REGION_OPTIONS.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.flag} {lang.labelBn}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleUnlockPro4K}
              className={`min-h-[44px] rounded-xl border px-3.5 text-xs font-bold transition-colors sm:text-sm ${
                isPro4K
                  ? 'border-amber-400 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/50'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Crown className="h-4 w-4 text-amber-600" aria-hidden="true" />
                <span>{isPro4K ? '💎 4K Pro সক্রিয়' : '4K তে ডাউনলোড করো - Pro নাও'}</span>
              </span>
            </button>
          </div>

          {/* Primary Top Workspace Dock (Zero Long Scrolling) */}
          <div
            role="tablist"
            aria-label="স্টুডিও টুল নির্বাচন"
            className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {WORKSPACE_TABS.map((item) => {
              const Icon = item.icon;
              const isSelected = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectWorkspaceTab(item.id)}
                  className={`group flex min-h-[56px] flex-col justify-between rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-[0_6px_16px_-6px_rgba(5,150,105,0.55)]'
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-slate-950'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate whitespace-nowrap text-xs font-bold sm:text-[13px]">
                      {item.label}
                    </span>
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isSelected
                          ? 'text-emerald-100'
                          : 'text-emerald-600 group-hover:text-emerald-700'
                      }`}
                      aria-hidden="true"
                    />
                  </div>
                  <span
                    className={`mt-1 truncate text-[11px] ${
                      isSelected ? 'text-emerald-50/90' : 'text-slate-500'
                    }`}
                  >
                    {item.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* WORKSPACE 1: VOICE MAKER */}
        <div className={showVoiceSection ? 'block' : 'hidden'}>
          {renderVoiceMakerContent(false)}
        </div>

        {/* WORKSPACE 2: STEP 2 STORY & VIDEO MAKER */}
        <div className={showVideoSection ? 'block' : 'hidden'}>
          <VideoMakerSection
            voiceText={text}
            analyzedSentences={analyzedSentences}
            gender={settings.gender}
            voiceRole={voiceRole}
            onChangeVoiceRole={handleChangeVoiceRole}
            musicMood={musicMood}
            onChangeMusicMood={setMusicMood}
            languageRegion={languageRegion}
            onChangeLanguageRegion={setLanguageRegion}
            isPro4K={isPro4K}
            onUnlockPro4K={handleUnlockPro4K}
            externalStoryPackage={injectedStory}
            onTrackAnalytics={trackAnalytics}
            googleApiKey={apiKey}
            voiceProfile={voiceProfile}
            onChangeVoiceProfile={setVoiceProfile}
            onOpenSavedLibrary={handleOpenSavedLibrary}
            compactTopSpacing={activeTab === 'video'}
          />
        </div>

        {/* WORKSPACE 3: SPECIALTY CATEGORIES (SCHOOL · COMPLAINT · ISLAMIC · BABY RHYME) */}
        <div className={showSpecialtySection ? 'block' : 'hidden'}>
          <SpecialCategoriesStudio
            googleApiKey={apiKey}
            voiceProfile={voiceProfile}
            voiceRole={voiceRole}
            languageRegion={languageRegion}
            musicMood={musicMood}
            isPro4K={isPro4K}
            onUnlockPro4K={handleUnlockPro4K}
            onTrackAnalytics={trackAnalytics}
            onOpenSavedLibrary={handleOpenSavedLibrary}
            compactTopSpacing={activeTab === 'specialty'}
          />
        </div>

        {/* WORKSPACE 4: CLIENT ORDER PORTAL (ENTIREBAZAR + BKASH + DELIVERY) */}
        <div className={showOrdersSection ? 'block' : 'hidden'}>
          <ClientOrderPortal
            compactTopSpacing={activeTab === 'orders'}
            onLoadOrderIntoMaker={({ text: briefText, title: orderTitle }) => {
              setText(briefText);
              setInjectedStory({
                id: Date.now(),
                title: orderTitle,
                description: briefText,
                hashtags: '#EntireCreator #Entirebazar #OrderVideo',
                segments: [
                  {
                    index: 0,
                    phase: 'hook',
                    emotionId: 'happy',
                    sceneIndex: 0,
                    text: briefText,
                  },
                ],
              });
              handleSelectWorkspaceTab('video');
            }}
          />
        </div>

        {/* WORKSPACE 5 / 6 / 7: CREATOR SUITE CARDS & PRO DASHBOARD */}
        <div className={showExtraSuite ? 'block' : 'hidden'}>
          <ExtraCreatorSuite
            googleApiKey={apiKey}
            voiceProfile={voiceProfile}
            voiceRole={voiceRole}
            languageRegion={languageRegion}
            musicMood={musicMood}
            isPro4K={isPro4K}
            onUnlockPro4K={handleUnlockPro4K}
            analytics={analytics}
            onRefreshAnalytics={() => void refreshAnalytics()}
            onTrackAnalytics={trackAnalytics}
            onOpenSavedLibrary={handleOpenSavedLibrary}
            sectionView={extraSectionView}
            compactTopSpacing={activeTab !== 'all'}
          />
        </div>
      </main>

        {activeScreen === 'studio' && !hideFooterInEmbed && (
          <footer className="mt-12 border-t border-slate-200 bg-white py-6 pb-24">
            <div className="mx-auto flex max-w-[1220px] flex-col items-center justify-between gap-2 px-4 text-sm text-slate-600 sm:flex-row sm:px-6">
              <p className="font-semibold text-slate-800">
                Made in &quot;Entirebazar&quot; Team ,Dhaka Bangladesh
              </p>
              <p className="text-xs text-slate-500">
                Entire Creator · Bangla Voice &amp; Video Studio
              </p>
            </div>
          </footer>
        )}
      </>
      )}

      {!hideFooterInEmbed && (
        <MobileBottomNav
          activeScreen={activeScreen}
          activeBazarCategory={bazarCategory}
          onNavigate={handleNavigateScreen}
        />
      )}

      {/* Notifications Drawer */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-emerald-600" />
                <h3 className="text-lg font-extrabold text-slate-900">নোটিফিকেশন</h3>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 space-y-2.5 overflow-y-auto">
              {profile.notifications.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">
                  এখনো কোনো নতুন নোটিফিকেশন নেই।
                </p>
              ) : (
                profile.notifications.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs font-semibold text-slate-800"
                  >
                    {n.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <SingleHtmlModal
        isOpen={isExportModalOpen}
        apiKey={apiKey}
        onClose={() => setIsExportModalOpen(false)}
      />

      <ScriptLibraryAndAiModal
        isOpen={scriptModalState.isOpen}
        initialTab={scriptModalState.initialTab}
        languageRegion={languageRegion}
        onClose={() => setScriptModalState((s) => ({ ...s, isOpen: false }))}
        onApplyScript={({ text: scriptText, title: scriptTitle, emotion, goToVideo, durationSec: pickedDuration }) => {
          handleStop();
          setText(scriptText);
          setActivePresetId(null);
          if (emotion) {
            setSettings((prev) => ({ ...prev, manualEmotion: emotion }));
          }
          if (goToVideo) {
            setInjectedStory({
              id: Date.now(),
              title: scriptTitle,
              description: scriptText.slice(0, 160),
              hashtags: '#EntireCreator #BanglaGolpo #ViralVideo',
              durationSec: pickedDuration,
              segments: scriptText
                .split(/(?<=[।?!\n])\s+/)
                .map((chunk) => chunk.trim())
                .filter(Boolean)
                .slice(0, 36)
                .map((chunk, idx, arr) => ({
                  index: idx,
                  phase:
                    idx === 0
                      ? 'hook'
                      : idx >= Math.floor(arr.length * 0.72)
                        ? 'lesson'
                        : idx >= Math.floor(arr.length * 0.45)
                          ? 'twist'
                          : 'story',
                  emotionId: emotion || 'sad',
                  sceneIndex: idx % 10,
                  text: chunk,
                })),
            });
            handleNavigateScreen('tool_story_to_video');
          } else {
            handleNavigateScreen('tool_text_to_voice');
          }
        }}
      />

      <VoiceToVideoModal
        isOpen={voiceToVideoOpen}
        languageRegion={languageRegion}
        onClose={() => setVoiceToVideoOpen(false)}
        onCompleteStory={(payload) => {
          handleStop();
          setText(payload.fullScriptText);
          setInjectedStory({
            id: Date.now(),
            title: payload.title,
            description: payload.caption || payload.transcript,
            hashtags: payload.hashtags,
            segments: payload.segments,
          });
          trackAnalytics({
            event: 'video_created',
            title: payload.title,
            category: 'voice_to_video',
          });
          handleNavigateScreen('tool_story_to_video');
        }}
      />
    </div>
  );
}

export default EntireCreatorStudio;
