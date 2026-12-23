import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Bookmark,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Crown,
  Download,
  ExternalLink,
  Film,
  ImagePlus,
  KeyRound,
  Loader2,
  MapPin,
  Mic,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnalyzedSentence,
  CharacterAppearance,
  EmotionId,
  RealPlaceType,
  ScheduledPostItem,
  StudioMusicMood,
  VideoRenderStyle,
  VoiceCharacterRole,
  VoiceGender,
  VoiceReferenceProfile,
} from '../types/voice';
import { createVideoCharacterRoster } from '../utils/cartoonRenderer';
import { decodeCustomUserVoiceForVideo } from '../utils/sfxAndVoiceManager';
import {
  attachBlobToSavedVideo,
  saveStudioVideoItem,
  type SavedStudioVideoItem,
} from '../utils/savedVideosStore';
import {
  generateThreeVideoThumbnails,
  type GeneratedThumbnailOption,
} from '../utils/thumbnailGenerator';
import { sampleVoiceLevel } from '../utils/voiceEnvelope';
import { EMOTION_PROFILES, SELECTABLE_EMOTIONS } from '../utils/emotionEngine';
import {
  connectFacebookPageByToken,
  FB_ACCESS_TOKEN,
  publishVideoToFacebookPage,
  uploadVideoInChunksIfLarge,
  type ConnectedFacebookPage,
} from '../utils/facebookPublisher';
import {
  analyzeRawVoiceSample,
  dispatchStopExtraPlayer,
  ENTIRE_STOP_VIDEO_PREVIEW_EVENT,
  voiceController,
} from '../utils/ttsEngine';
import {
  DEFAULT_SCENE_IMAGES,
  fetchGeneratedBanglaStory,
  generateVideoMetadata,
  getCanvasDimensions,
  loadCustomSceneImages,
  PHASE_LABELS,
  recordVideoBlob,
  renderVideoFrame,
  startAmbientMusic,
  storySegmentsToAnalyzedSentences,
  type SceneImageSlot,
  type StorySegment,
  type VideoAspectRatio,
} from '../utils/videoMakerEngine';
import { CartoonSceneThumb } from './CartoonSceneThumb';
import { LanguageRegionPicker } from './LanguageRegionPicker';

const STORAGE_FB_TOKEN = 'bangla_voice_maker_fb_access_token';
const STORAGE_FB_CONNECTED = 'bangla_voice_maker_fb_connected_page';
const STORAGE_TT_TOKEN = 'entire_creator_tiktok_token';

const TOPIC_EXAMPLES = [
  'Gorib cheler borolok howar golpo',
  'Maa er doa ar cheler kosto',
  'Sylheter choto dokandar theke kotipoti',
];

function getDefaultScheduleDateTime(): string {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 20, 0, 0);
  if (target.getTime() <= now.getTime() + 60_000) {
    target.setDate(target.getDate() + 1);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

export interface ExternalInjectedStoryPackage {
  id: number;
  title: string;
  description: string;
  hashtags: string;
  segments: StorySegment[];
  visualSeed?: number;
  castRoster?: CharacterAppearance[];
  durationSec?: number;
}

const PLACE_SELECT_OPTIONS: Array<{ value: 'auto' | RealPlaceType; label: string }> = [
  { value: 'auto', label: 'অটো লোকেশন (গল্প অনুযায়ী)' },
  { value: 'bari', label: 'বাড়ি ও উঠান' },
  { value: 'rasta', label: 'রাস্তা ও রিকশা' },
  { value: 'dokan', label: 'দোকান ও চায়ের স্টল' },
  { value: 'bazar', label: 'ব্যস্ত বাজার' },
  { value: 'jongol', label: 'জঙ্গল ও অরণ্য' },
  { value: 'office', label: 'অফিস ও ডেস্ক' },
  { value: 'school', label: 'স্কুল ও ক্লাসরুম' },
  { value: 'nodi', label: 'নদী ও ঘাট' },
  { value: 'khet', label: 'সবুজ ফসলের ক্ষেত' },
  { value: 'hospital', label: 'হাসপাতাল ও ক্লিনিক' },
  { value: 'cold_storage', label: 'গোডাউন ও স্টোর' },
];

interface VideoMakerSectionProps {
  voiceText: string;
  analyzedSentences: AnalyzedSentence[];
  gender: VoiceGender;
  voiceRole: VoiceCharacterRole;
  onChangeVoiceRole: (role: VoiceCharacterRole) => void;
  musicMood: StudioMusicMood;
  onChangeMusicMood: (mood: StudioMusicMood) => void;
  languageRegion: string;
  onChangeLanguageRegion: (regionId: string) => void;
  isPro4K: boolean;
  onUnlockPro4K: () => void;
  externalStoryPackage?: ExternalInjectedStoryPackage | null;
  onTrackAnalytics?: (payload: {
    event: 'video_created' | 'video_downloaded';
    title?: string;
    category?: string;
  }) => void;
  googleApiKey: string;
  voiceProfile?: VoiceReferenceProfile | null;
  onChangeVoiceProfile: (profile: VoiceReferenceProfile | null) => void;
  onOpenSavedLibrary?: () => void;
  onSaveSuccess?: (item: SavedStudioVideoItem) => void;
  compactTopSpacing?: boolean;
}

export function VideoMakerSection({
  voiceText,
  analyzedSentences,
  gender,
  voiceRole,
  onChangeVoiceRole,
  musicMood,
  onChangeMusicMood,
  languageRegion,
  onChangeLanguageRegion,
  isPro4K,
  onUnlockPro4K,
  externalStoryPackage = null,
  onTrackAnalytics,
  googleApiKey,
  voiceProfile = null,
  onChangeVoiceProfile,
  onOpenSavedLibrary,
  onSaveSuccess,
  compactTopSpacing = false,
}: VideoMakerSectionProps) {
  const [topic, setTopic] = useState<string>('Gorib cheler borolok howar golpo');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [styleMode, setStyleMode] = useState<VideoRenderStyle>('3d_pixar');
  const [perCharacterVoice, setPerCharacterVoice] = useState<boolean>(true);
  const [durationSec, setDurationSec] = useState<number>(150);
  const [scenes, setScenes] = useState<SceneImageSlot[]>(DEFAULT_SCENE_IMAGES);
  const [visualSeed, setVisualSeed] = useState<number>(() => Math.floor(Date.now() % 1000000) + 101);
  const [castRoster, setCastRoster] = useState<CharacterAppearance[]>(() =>
    createVideoCharacterRoster(Math.floor(Date.now() % 1000000) + 101)
  );

  // Generated 30s - 8 min story segments
  const [storySegments, setStorySegments] = useState<StorySegment[]>([]);
  const [isGeneratingStory, setIsGeneratingStory] = useState<boolean>(false);

  // Auto-generated Title, Caption, Hashtags (auto sent to Facebook)
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [hashtags, setHashtags] = useState<string>('');
  const [metadataLockedByUser, setMetadataLockedByUser] = useState<boolean>(false);

  // Preview state
  const [hasBuiltPreview, setHasBuiltPreview] = useState<boolean>(false);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [previewCurrentSec, setPreviewCurrentSec] = useState<number>(0);
  const [activePreviewIndex, setActivePreviewIndex] = useState<number>(0);

  // Recorded video cache
  const [recordedVideo, setRecordedVideo] = useState<{
    blob: Blob;
    extension: string;
    durationSec: number;
  } | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordProgress, setRecordProgress] = useState<number>(0);
  const [recordSeconds, setRecordSeconds] = useState<number>(0);
  const [recordStageLabel, setRecordStageLabel] = useState<string>('ভিডিও ফাইল রেন্ডার হচ্ছে...');

  // Raw voice style matcher & direct own voice state
  const [showOptionalVoiceMatcher, setShowOptionalVoiceMatcher] = useState<boolean>(false);
  const [isAnalyzingVoice, setIsAnalyzingVoice] = useState<boolean>(false);
  const [isMicRecording, setIsMicRecording] = useState<boolean>(false);
  const [voiceMatchError, setVoiceMatchError] = useState<string | null>(null);
  const [customVoiceBlob, setCustomVoiceBlob] = useState<Blob | null>(null);
  const [useDirectOwnVoice, setUseDirectOwnVoice] = useState<boolean>(false);
  const [thumbnailOptions, setThumbnailOptions] = useState<GeneratedThumbnailOption[]>([]);
  const [autoPublishAfterBuild, setAutoPublishAfterBuild] = useState<boolean>(false);
  const [isSavingVideo, setIsSavingVideo] = useState<boolean>(false);
  const [savedVideoInfo, setSavedVideoInfo] = useState<SavedStudioVideoItem | null>(null);
  const [editingSegIdx, setEditingSegIdx] = useState<number | null>(null);

  // Facebook Token & Auto-Discovered Page (no manual Page ID needed)
  const [fbAccessToken, setFbAccessToken] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_FB_TOKEN);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return FB_ACCESS_TOKEN !== '[TOMAR TOKEN]' ? FB_ACCESS_TOKEN : '';
  });

  const [connectedPage, setConnectedPage] = useState<ConnectedFacebookPage | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FB_CONNECTED);
      if (raw) return JSON.parse(raw) as ConnectedFacebookPage;
    } catch {
      // ignore
    }
    return null;
  });
  const [isConnectingPage, setIsConnectingPage] = useState<boolean>(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const [isPostingFb, setIsPostingFb] = useState<boolean>(false);
  const [postResult, setPostResult] = useState<{
    ok: boolean;
    message: string;
    postUrl?: string;
  } | null>(null);
  const [videoNotice, setVideoNotice] = useState<string | null>(null);

  // 9. AI Director state
  const [aiDirector, setAiDirector] = useState<boolean>(true);
  const [directorMood, setDirectorMood] = useState<string>('কান্নার ও আবেগঘন দৃশ্য, চোখে পানি ও নাটকীয় ক্যামেরা');

  // 2. Schedule Posting state
  const [publishMode, setPublishMode] = useState<'now' | 'schedule'>('now');
  const [scheduleDateTime, setScheduleDateTime] = useState<string>(() =>
    getDefaultScheduleDateTime()
  );
  const [scheduleFb, setScheduleFb] = useState<boolean>(true);
  const [scheduleTt, setScheduleTt] = useState<boolean>(true);
  const [tiktokToken, setTiktokToken] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_TT_TOKEN) || '';
    } catch {
      return '';
    }
  });
  const [scheduledQueue, setScheduledQueue] = useState<ScheduledPostItem[]>([]);
  const [isScheduling, setIsScheduling] = useState<boolean>(false);
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const previewRafRef = useRef<number>(0);
  const previewAudioCtxRef = useRef<AudioContext | null>(null);
  const stopMusicRef = useRef<(() => void) | null>(null);
  const loadedImagesRef = useRef<Array<HTMLImageElement | null>>([]);
  const recordAbortRef = useRef<AbortController | null>(null);
  const syncedIndexRef = useRef<number>(0);
  const syncedProgressRef = useRef<number>(0);
  const isAudioTalkingRef = useRef<boolean>(false);
  const lastClockSecRef = useRef<number>(-1);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const micStreamRef = useRef<MediaStream | null>(null);
  const previewSessionRef = useRef<number>(0);
  const storyGenReqRef = useRef<number>(0);
  const lastInjectedIdRef = useRef<number>(0);
  const customAudioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const customAudioEnvelopeRef = useRef<Float32Array | null>(null);
  const customAudioDurationRef = useRef<number>(0);

  // Active narration sentences: generated story segments (with per-beat emotion) or upper Voice Maker sentences
  const activeVideoSentences = useMemo(() => {
    if (storySegments.length > 0) {
      return storySegmentsToAnalyzedSentences(storySegments);
    }
    return analyzedSentences;
  }, [storySegments, analyzedSentences]);

  // Initial/fallback metadata sync from upper Voice Maker text when no AI story generated yet
  useEffect(() => {
    if (storySegments.length > 0 || metadataLockedByUser) return;
    const generated = generateVideoMetadata(voiceText, analyzedSentences, aspectRatio);
    setTitle(generated.title);
    setDescription(generated.description);
    setHashtags(generated.hashtags);
  }, [voiceText, analyzedSentences, aspectRatio, storySegments.length, metadataLockedByUser]);

  // Auto-generate 3 high-CTR thumbnails when story/cast/style updates
  useEffect(() => {
    if (!title.trim() && storySegments.length === 0) return;
    try {
      const thumbs = generateThreeVideoThumbnails({
        title: title || topic || 'Bangla Video Story',
        topic: topic || title,
        visualSeed,
        castRoster,
        styleMode,
      });
      setThumbnailOptions(thumbs);
    } catch {
      // ignore canvas thumbnail failure on headless runs
    }
  }, [title, topic, visualSeed, castRoster, styleMode, storySegments.length]);

  // Invalidate cached video blob and saved badge if inputs change
  useEffect(() => {
    setRecordedVideo(null);
    setSavedVideoInfo(null);
  }, [
    storySegments,
    voiceText,
    aspectRatio,
    styleMode,
    perCharacterVoice,
    customVoiceBlob,
    useDirectOwnVoice,
    durationSec,
    scenes,
    title,
    gender,
    voiceRole,
    languageRegion,
    musicMood,
    aiDirector,
    isPro4K,
    voiceProfile,
    visualSeed,
  ]);

  // Load scheduled posts queue
  const refreshScheduleQueue = useCallback(async () => {
    try {
      const res = await fetch('/api/schedule');
      const json = (await res.json()) as { items?: ScheduledPostItem[] };
      if (res.ok && Array.isArray(json.items)) {
        setScheduledQueue(json.items);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void refreshScheduleQueue();
  }, [refreshScheduleQueue]);

  useEffect(() => {
    try {
      if (tiktokToken.trim()) localStorage.setItem(STORAGE_TT_TOKEN, tiktokToken.trim());
    } catch {
      // ignore
    }
  }, [tiktokToken]);

  // Persist FB Token and auto-connected Page in localStorage
  useEffect(() => {
    try {
      if (fbAccessToken.trim()) {
        localStorage.setItem(STORAGE_FB_TOKEN, fbAccessToken.trim());
      } else {
        localStorage.removeItem(STORAGE_FB_TOKEN);
      }
    } catch {
      // ignore
    }
  }, [fbAccessToken]);

  useEffect(() => {
    try {
      if (connectedPage) {
        localStorage.setItem(STORAGE_FB_CONNECTED, JSON.stringify(connectedPage));
      } else {
        localStorage.removeItem(STORAGE_FB_CONNECTED);
      }
    } catch {
      // ignore
    }
  }, [connectedPage]);

  const stopPreviewPlayback = useCallback((keepMusicCtx = false) => {
    previewSessionRef.current += 1;
    window.cancelAnimationFrame(previewRafRef.current);
    isAudioTalkingRef.current = false;
    if (customAudioSourceRef.current) {
      try {
        customAudioSourceRef.current.stop();
      } catch {
        // already stopped
      }
      customAudioSourceRef.current = null;
    }
    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
    if (!keepMusicCtx && previewAudioCtxRef.current) {
      void previewAudioCtxRef.current.close();
      previewAudioCtxRef.current = null;
    }
    voiceController.stop();
    setIsPreviewPlaying(false);
  }, []);

  const handleRegenerateCast = useCallback(() => {
    const nextSeed =
      Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 9000 + 1000);
    const nextRoster = createVideoCharacterRoster(nextSeed);
    setVisualSeed(nextSeed);
    setCastRoster(nextRoster);
  }, []);

  const handleSeekPreview = useCallback(
    (nextSecRaw: number) => {
      const safeSec = Math.max(0, Math.min(durationSec, nextSecRaw));
      if (isPreviewPlaying) {
        stopPreviewPlayback();
      }
      const totalSegs = Math.max(1, activeVideoSentences.length);
      const ratio = durationSec > 0 ? safeSec / durationSec : 0;
      const exactSegFloat = ratio * totalSegs;
      const nextIdx = Math.max(0, Math.min(totalSegs - 1, Math.floor(exactSegFloat)));
      const localProgress = Math.max(0, Math.min(0.99, exactSegFloat - nextIdx));
      syncedIndexRef.current = nextIdx;
      syncedProgressRef.current = localProgress;
      setActivePreviewIndex(nextIdx);
      setPreviewCurrentSec(safeSec);
    },
    [activeVideoSentences.length, durationSec, isPreviewPlaying, stopPreviewPlayback]
  );

  useEffect(() => {
    const onStopPreview = () => {
      stopPreviewPlayback();
    };
    window.addEventListener(ENTIRE_STOP_VIDEO_PREVIEW_EVENT, onStopPreview);
    return () => {
      window.removeEventListener(ENTIRE_STOP_VIDEO_PREVIEW_EVENT, onStopPreview);
      stopPreviewPlayback();
      try {
        if (recordAbortRef.current && !recordAbortRef.current.signal.aborted) {
          recordAbortRef.current.abort('Component unmounted');
        }
      } catch {
        // ignore abort error
      }
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopPreviewPlayback]);

  // Draw static frame whenever preview is built and paused
  useEffect(() => {
    if (!hasBuiltPreview || isPreviewPlaying) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = getCanvasDimensions(aspectRatio);
    canvas.width = width;
    canvas.height = height;

    void loadCustomSceneImages(scenes).then((imgs) => {
      loadedImagesRef.current = imgs;
      renderVideoFrame({
        ctx,
        width,
        height,
        elapsedSec: previewCurrentSec,
        totalDurationSec: durationSec,
        scenes,
        customImages: imgs,
        sentences: activeVideoSentences,
        storySegments,
        title,
        aspectRatio,
        isTalking: false,
        syncedActiveIndex: syncedIndexRef.current,
        syncedLocalProgress: syncedProgressRef.current,
        isPro: isPro4K,
        aiDirector,
        visualSeed,
        castRoster,
        styleMode,
      });
    });
  }, [
    hasBuiltPreview,
    isPreviewPlaying,
    aspectRatio,
    styleMode,
    scenes,
    previewCurrentSec,
    activePreviewIndex,
    durationSec,
    activeVideoSentences,
    storySegments,
    title,
    isPro4K,
    aiDirector,
    visualSeed,
    castRoster,
  ]);

  const unlockMusicAudioContext = useCallback((): AudioContext | null => {
    try {
      if (!previewAudioCtxRef.current || previewAudioCtxRef.current.state === 'closed') {
        previewAudioCtxRef.current = new AudioContext();
      }
      const ctx = previewAudioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = 0.0001;
      src.connect(g);
      g.connect(ctx.destination);
      src.start(0);
      return ctx;
    } catch {
      return null;
    }
  }, []);

  const startLivePreview = useCallback(
    async (
      fromStart = true,
      overrideSentences?: AnalyzedSentence[],
      overrideSegments?: StorySegment[],
      overrideTitle?: string,
      overrideVisualSeed?: number,
      overrideCastRoster?: CharacterAppearance[]
    ) => {
      const targetSentences = overrideSentences ?? activeVideoSentences;
      const targetSegments = overrideSegments ?? storySegments;
      const targetTitle = overrideTitle ?? title;
      const targetSeed = overrideVisualSeed ?? visualSeed;
      const targetRoster = overrideCastRoster ?? castRoster;

      if (!targetSentences.length) {
        setVideoNotice('আগে একটি গল্পের টপিক লিখুন অথবা উপরের Voice Maker বক্সে টেক্সট দিন।');
        return;
      }

      voiceController.unlockAudio();
      unlockMusicAudioContext();
      dispatchStopExtraPlayer();
      stopPreviewPlayback(true);
      const myPreviewSession = previewSessionRef.current;
      setVideoNotice(null);
      setPostResult(null);
      setHasBuiltPreview(true);

      const images = await loadCustomSceneImages(scenes);
      if (myPreviewSession !== previewSessionRef.current) return;
      loadedImagesRef.current = images;

      // Guarantee canvas DOM node is mounted even on first click
      let canvas = canvasRef.current;
      if (!canvas) {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (myPreviewSession !== previewSessionRef.current) return;
        canvas = canvasRef.current;
      }
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { width, height } = getCanvasDimensions(aspectRatio);
      canvas.width = width;
      canvas.height = height;

      const finishedPreviously =
        syncedIndexRef.current >= targetSentences.length - 1 &&
        syncedProgressRef.current >= 0.98;
      const shouldReset = fromStart || finishedPreviously;

      const resumeFromIndex = shouldReset
        ? 0
        : Math.max(0, Math.min(targetSentences.length - 1, syncedIndexRef.current));

      syncedIndexRef.current = resumeFromIndex;
      syncedProgressRef.current = shouldReset ? 0 : syncedProgressRef.current;
      isAudioTalkingRef.current = false;
      setActivePreviewIndex(resumeFromIndex);

      const startOffset = shouldReset ? 0 : previewCurrentSec;
      lastClockSecRef.current = Math.floor(startOffset);
      setPreviewCurrentSec(startOffset);
      setIsPreviewPlaying(true);

      requestAnimationFrame(() => {
        previewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });

      try {
        const audioCtx = previewAudioCtxRef.current;
        if (audioCtx) {
          if (audioCtx.state === 'suspended') {
            await Promise.race([audioCtx.resume(), new Promise((r) => setTimeout(r, 150))]);
            if (myPreviewSession !== previewSessionRef.current) return;
          }
          if (audioCtx.state === 'running') {
            stopMusicRef.current = startAmbientMusic(audioCtx, undefined, 0.085, musicMood);
          }
        }
      } catch {
        // ignore audio context block
      }

      if (myPreviewSession !== previewSessionRef.current) return;
      const sentencesToPlay = targetSentences.slice(resumeFromIndex);

      let playingDirectOwnVoice = false;
      if (useDirectOwnVoice && customVoiceBlob && previewAudioCtxRef.current) {
        try {
          const audioCtx = previewAudioCtxRef.current;
          const decoded = await decodeCustomUserVoiceForVideo(audioCtx, customVoiceBlob);
          if (myPreviewSession !== previewSessionRef.current) return;
          customAudioEnvelopeRef.current = decoded.envelope;
          customAudioDurationRef.current = Math.max(0.5, decoded.durationSec);
          const src = audioCtx.createBufferSource();
          src.buffer = decoded.buffer;
          src.connect(audioCtx.destination);
          const offsetSec = Math.min(startOffset, Math.max(0, decoded.durationSec - 0.1));
          src.onended = () => {
            if (myPreviewSession !== previewSessionRef.current) return;
            isAudioTalkingRef.current = false;
            syncedProgressRef.current = 1;
            stopPreviewPlayback();
          };
          src.start(0, offsetSec);
          customAudioSourceRef.current = src;
          playingDirectOwnVoice = true;
        } catch {
          playingDirectOwnVoice = false;
        }
      }

      if (!playingDirectOwnVoice) {
        // Play story narration with real-time 1:1 subtitle & lip-sync lock
        void voiceController.playSentences(
          sentencesToPlay,
          gender,
          googleApiKey,
          {
            onStart: () => {},
            onSentenceChange: (sentenceIdx) => {
              if (myPreviewSession !== previewSessionRef.current) return;
              syncedIndexRef.current = sentenceIdx;
              syncedProgressRef.current = 0;
              setActivePreviewIndex(sentenceIdx);
            },
            onAudioProgress: (sentenceIdx, prog) => {
              if (myPreviewSession !== previewSessionRef.current) return;
              syncedIndexRef.current = sentenceIdx;
              syncedProgressRef.current = prog;
            },
            onAudioPlayingChange: (talking) => {
              if (myPreviewSession !== previewSessionRef.current) return;
              isAudioTalkingRef.current = talking;
            },
            onFinish: () => {
              if (myPreviewSession !== previewSessionRef.current) return;
              syncedProgressRef.current = 1;
              isAudioTalkingRef.current = false;
              stopPreviewPlayback();
            },
            onError: (msg) => {
              if (myPreviewSession !== previewSessionRef.current) return;
              setVideoNotice(msg);
            },
          },
          voiceProfile,
          voiceRole,
          languageRegion
        );
      }

      const startPerf = performance.now() - startOffset * 1000;

      const renderLoop = () => {
        if (myPreviewSession !== previewSessionRef.current) return;
        const elapsed = (performance.now() - startPerf) / 1000;
        const wholeSec = Math.floor(elapsed);
        if (wholeSec !== lastClockSecRef.current) {
          lastClockSecRef.current = wholeSec;
          setPreviewCurrentSec(wholeSec);
        }

        let liveVoiceLevel = voiceController.getLiveVoiceLevel(
          isAudioTalkingRef.current,
          syncedProgressRef.current,
          elapsed
        );
        let liveTalking = isAudioTalkingRef.current;

        if (playingDirectOwnVoice && customAudioDurationRef.current > 0) {
          const trackProg = Math.max(0, Math.min(1, elapsed / customAudioDurationRef.current));
          const sentCount = Math.max(1, targetSentences.length);
          const segIdx = Math.min(sentCount - 1, Math.floor(trackProg * sentCount));
          const segLocal = trackProg * sentCount - segIdx;
          if (segIdx !== syncedIndexRef.current) {
            syncedIndexRef.current = segIdx;
            setActivePreviewIndex(segIdx);
          }
          syncedProgressRef.current = Math.max(0, Math.min(1, segLocal));
          liveVoiceLevel = sampleVoiceLevel(
            customAudioEnvelopeRef.current,
            trackProg,
            elapsed <= customAudioDurationRef.current,
            elapsed
          );
          liveTalking = liveVoiceLevel > 0.14 && elapsed <= customAudioDurationRef.current;
          isAudioTalkingRef.current = liveTalking;
        }

        renderVideoFrame({
          ctx,
          width,
          height,
          elapsedSec: elapsed,
          totalDurationSec: durationSec,
          scenes,
          customImages: loadedImagesRef.current,
          sentences: targetSentences,
          storySegments: targetSegments,
          title: targetTitle,
          aspectRatio,
          isTalking: liveTalking,
          voiceLevel: liveVoiceLevel,
          syncedActiveIndex: syncedIndexRef.current,
          syncedLocalProgress: syncedProgressRef.current,
          isPro: isPro4K,
          aiDirector,
          visualSeed: targetSeed,
          castRoster: targetRoster,
          styleMode,
        });

        previewRafRef.current = window.requestAnimationFrame(renderLoop);
      };

      renderLoop();
    },
    [
      activeVideoSentences,
      storySegments,
      title,
      visualSeed,
      castRoster,
      stopPreviewPlayback,
      unlockMusicAudioContext,
      scenes,
      aspectRatio,
      styleMode,
      customVoiceBlob,
      useDirectOwnVoice,
      previewCurrentSec,
      durationSec,
      gender,
      voiceRole,
      languageRegion,
      musicMood,
      isPro4K,
      aiDirector,
      googleApiKey,
      voiceProfile,
    ]
  );

  // Inject Voice-to-Video, AI Golpo or Client Order story directly when passed from parent
  useEffect(() => {
    if (!externalStoryPackage || externalStoryPackage.id === lastInjectedIdRef.current) {
      return;
    }
    lastInjectedIdRef.current = externalStoryPackage.id;
    const freshSeed =
      externalStoryPackage.visualSeed ||
      Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 9000 + 1000);
    const freshRoster =
      externalStoryPackage.castRoster && externalStoryPackage.castRoster.length > 0
        ? externalStoryPackage.castRoster
        : createVideoCharacterRoster(freshSeed);

    setVisualSeed(freshSeed);
    setCastRoster(freshRoster);
    setStorySegments(externalStoryPackage.segments);
    setTitle(externalStoryPackage.title);
    setDescription(externalStoryPackage.description);
    setHashtags(externalStoryPackage.hashtags);
    setTopic(externalStoryPackage.title);
    setMetadataLockedByUser(true);
    setEditingSegIdx(null);
    setSavedVideoInfo(null);
    syncedIndexRef.current = 0;
    syncedProgressRef.current = 0;
    setPreviewCurrentSec(0);
    setActivePreviewIndex(0);
    if (externalStoryPackage.durationSec) {
      setDurationSec(Math.min(480, Math.max(30, externalStoryPackage.durationSec)));
    } else if (externalStoryPackage.segments.length > 10) {
      setDurationSec(Math.min(480, Math.max(30, externalStoryPackage.segments.length * 14)));
    }
    if (externalStoryPackage.segments.length > 0) {
      const converted = storySegmentsToAnalyzedSentences(externalStoryPackage.segments);
      void startLivePreview(
        true,
        converted,
        externalStoryPackage.segments,
        externalStoryPackage.title,
        freshSeed,
        freshRoster
      );
    }
  }, [externalStoryPackage, startLivePreview]);

  const handleAnalyzeRawBlob = async (blob: Blob, sourceLabel: string) => {
    setVoiceMatchError(null);
    setCustomVoiceBlob(blob);
    setIsAnalyzingVoice(true);
    try {
      const matched = await analyzeRawVoiceSample(blob, sourceLabel);
      onChangeVoiceProfile(matched);
    } catch (err) {
      setVoiceMatchError(
        err instanceof Error ? err.message : 'র ভয়েজ বিশ্লেষণ করা যায়নি।'
      );
    } finally {
      setIsAnalyzingVoice(false);
    }
  };

  const handleUploadRawVoice = (file: File | null) => {
    if (!file) return;
    void handleAnalyzeRawBlob(file, file.name);
  };

  const handleToggleMicRecord = async () => {
    if (isMicRecording) {
      micRecorderRef.current?.stop();
      setIsMicRecording(false);
      return;
    }

    setVoiceMatchError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setVoiceMatchError('আপনার ব্রাউজারে সরাসরি মাইক্রোফোন রেকর্ডিং সাপোর্ট নেই—অডিও ফাইল আপলোড করুন।');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      micChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      micRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          micChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        micStreamRef.current = null;
        const blob = new Blob(micChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size > 0) {
          void handleAnalyzeRawBlob(blob, 'মাইক্রোফোন স্যাম্পল');
        }
      };

      recorder.start();
      setIsMicRecording(true);
    } catch {
      setVoiceMatchError('মাইক্রোফোন অনুমতি পাওয়া যায়নি। ব্রাউজারে Mic Allow দিন অথবা অডিও ফাইল আপলোড করুন।');
    }
  };

  const handleTestMatchedVoice = () => {
    if (!voiceProfile) return;
    stopPreviewPlayback();
    dispatchStopExtraPlayer();
    const sampleSentence: AnalyzedSentence = {
      index: 0,
      text: 'আসসালামু আলাইকুম, আপনার দেওয়া কণ্ঠের স্টাইল অনুযায়ী আমার ভয়েজ এখন ভিডিওর জন্য প্রস্তুত!',
      emotion: EMOTION_PROFILES.happy,
      matchedKeyword: null,
      effectiveSpeed: 1.0,
      effectivePitch: 1.0,
      effectiveVolume: 1.0,
    };
    void voiceController.playSentences(
      [sampleSentence],
      voiceProfile.gender,
      googleApiKey,
      {
        onStart: () => {},
        onSentenceChange: () => {},
        onFinish: () => {},
        onError: (msg) => setVoiceMatchError(msg),
      },
      voiceProfile
    );
  };

  /**
   * Generates a 2-3 minute emotional Bangla story (Hook -> Twist -> Sikkha),
   * viral Title, 2-3 line Caption, 8-10 Hashtags, and immediately starts the video preview.
   */
  const handleCreateStoryAndVideo = async () => {
    const cleanTopic = topic.trim();
    if (!cleanTopic && !voiceText.trim()) {
      setVideoNotice('দয়া করে গল্পের একটি টপিক লিখুন (যেমন: Gorib cheler borolok howar golpo)।');
      return;
    }

    if (!cleanTopic) {
      const nextSeed = Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 9000 + 1000);
      const nextRoster = createVideoCharacterRoster(nextSeed);
      setVisualSeed(nextSeed);
      setCastRoster(nextRoster);
      await startLivePreview(true, undefined, undefined, undefined, nextSeed, nextRoster);
      return;
    }

    const reqId = ++storyGenReqRef.current;
    stopPreviewPlayback(true);
    dispatchStopExtraPlayer();
    voiceController.unlockAudio();
    unlockMusicAudioContext();
    setIsGeneratingStory(true);
    const minText = durationSec < 60 ? `${durationSec} সেকেন্ডের` : `${Math.round((durationSec / 60) * 10) / 10} মিনিটের`;
    setVideoNotice(`${minText} পূর্ণাঙ্গ গল্প, নতুন ক্যারেক্টার ডিজাইন ও দৃশ্য তৈরি হচ্ছে...`);
    setPostResult(null);

    try {
      const storyPkg = await fetchGeneratedBanglaStory(cleanTopic, durationSec, {
        languageRegion,
        aiDirector,
        directorMood,
      });
      if (reqId !== storyGenReqRef.current) return;
      const sentencesFromStory = storySegmentsToAnalyzedSentences(storyPkg.segments);
      const nextSeed =
        storyPkg.visualSeed ||
        Math.floor(Date.now() % 1000000) + Math.floor(Math.random() * 9000 + 1000);
      const nextRoster =
        storyPkg.castRoster && storyPkg.castRoster.length > 0
          ? storyPkg.castRoster
          : createVideoCharacterRoster(nextSeed);

      setVisualSeed(nextSeed);
      setCastRoster(nextRoster);
      setStorySegments(storyPkg.segments);
      setTitle(storyPkg.title);
      setDescription(storyPkg.caption);
      setHashtags(storyPkg.hashtags);
      setMetadataLockedByUser(false);
      setVideoNotice(null);
      setIsGeneratingStory(false);
      onTrackAnalytics?.({
        event: 'video_created',
        title: storyPkg.title,
        category: languageRegion,
      });

      if (autoPublishAfterBuild) {
        let targetPage = connectedPage;
        if (!targetPage && fbAccessToken.trim()) {
          targetPage = await handleConnectPage();
          if (reqId !== storyGenReqRef.current) return;
        }
        if (!targetPage) {
          setVideoNotice(
            'অটো আপলোডের জন্য নিচে [ Page Access Token ] বসিয়ে [ CONNECT PAGE ] করুন — এখন প্রিভিউ চলছে।'
          );
          await startLivePreview(
            true,
            sentencesFromStory,
            storyPkg.segments,
            storyPkg.title,
            nextSeed,
            nextRoster
          );
          return;
        }

        setIsPostingFb(true);
        try {
          const { blob, extension, durationSec: recordedDuration } = await ensureVideoBlob({
            sentences: sentencesFromStory,
            segments: storyPkg.segments,
            title: storyPkg.title,
            visualSeed: nextSeed,
            castRoster: nextRoster,
          });
          if (reqId !== storyGenReqRef.current) return;
          setVideoNotice(
            `${targetPage.pageName} Page-এ অটো Title, Caption ও Hashtags সহ আপলোড হচ্ছে...`
          );
          const res = await publishVideoToFacebookPage({
            videoBlob: blob,
            extension,
            aspectRatio,
            durationSec: recordedDuration,
            title: storyPkg.title,
            description: storyPkg.caption,
            hashtags: storyPkg.hashtags,
            pageId: targetPage.pageId,
            accessToken: targetPage.pageAccessToken,
          });
          if (reqId !== storyGenReqRef.current) return;
          setPostResult(res);
          setVideoNotice(res.ok ? null : res.message);
        } finally {
          if (reqId === storyGenReqRef.current) {
            setIsPostingFb(false);
          }
        }
      } else {
        await startLivePreview(
          true,
          sentencesFromStory,
          storyPkg.segments,
          storyPkg.title,
          nextSeed,
          nextRoster
        );
      }
    } catch (err) {
      if (reqId !== storyGenReqRef.current) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'গল্প তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।';
      setVideoNotice(msg);
    } finally {
      if (reqId === storyGenReqRef.current) {
        setIsGeneratingStory(false);
      }
    }
  };

  const handleReplaceSceneImage = (index: number, file: File | null) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        setScenes((prev) =>
          prev.map((item, idx) =>
            idx === index ? { ...item, customSrc: dataUrl } : item
          )
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const ensureVideoBlob = useCallback(
    async (overrides?: {
      sentences?: AnalyzedSentence[];
      segments?: StorySegment[];
      title?: string;
      forcePro4K?: boolean;
      visualSeed?: number;
      castRoster?: CharacterAppearance[];
    }): Promise<{
      blob: Blob;
      extension: string;
      durationSec: number;
    }> => {
      const usePro = overrides?.forcePro4K ?? isPro4K;
      if (!overrides && recordedVideo) return recordedVideo;

      const targetSentences = overrides?.sentences ?? activeVideoSentences;
      const targetSegments = overrides?.segments ?? storySegments;
      const targetTitle = overrides?.title ?? title;
      const targetSeed = overrides?.visualSeed ?? visualSeed;
      const targetRoster = overrides?.castRoster ?? castRoster;

      if (!targetSentences.length) {
        throw new Error('ভিডিও রেন্ডার করার আগে [ VIDEO BANANO ] বাটনে চাপ দিন।');
      }

      stopPreviewPlayback();
      setIsRecording(true);
      setRecordProgress(0);
      setRecordSeconds(0);
      setRecordStageLabel('ভয়েস অডিও তৈরি হচ্ছে...');
      setVideoNotice(
        usePro
          ? '💎 4K UHD Watermark-ছাড়া প্রো ভিডিও রেন্ডার হচ্ছে...'
          : 'সিনেম্যাটিক 2D কার্টুন, মাল্টি-ক্যারেক্টার ও মিউজিকসহ ভিডিও তৈরি হচ্ছে...'
      );

      const controller = new AbortController();
      recordAbortRef.current = controller;

      try {
        const result = await recordVideoBlob({
          aspectRatio,
          durationSec,
          scenes,
          sentences: targetSentences,
          storySegments: targetSegments,
          title: targetTitle,
          gender,
          voiceRole,
          languageRegion,
          musicMood,
          aiDirector,
          isPro4K: usePro,
          apiKey: googleApiKey,
          voiceProfile,
          visualSeed: targetSeed,
          castRoster: targetRoster,
          styleMode,
          perCharacterVoice,
          customVoiceBlob: useDirectOwnVoice ? customVoiceBlob : null,
          signal: controller.signal,
          onProgress: (pct, sec, stageLabel) => {
            setRecordProgress(pct);
            setRecordSeconds(sec);
            if (stageLabel) setRecordStageLabel(stageLabel);
          },
        });

        const cached = {
          blob: result.blob,
          extension: result.extension,
          durationSec: result.durationSec,
        };
        setRecordedVideo(cached);
        if (savedVideoInfo) {
          void attachBlobToSavedVideo(savedVideoInfo.id, result.blob, result.extension);
        }
        setVideoNotice(null);
        return cached;
      } finally {
        setIsRecording(false);
        recordAbortRef.current = null;
      }
    },
    [
      recordedVideo,
      activeVideoSentences,
      stopPreviewPlayback,
      durationSec,
      aspectRatio,
      styleMode,
      perCharacterVoice,
      customVoiceBlob,
      useDirectOwnVoice,
      scenes,
      storySegments,
      title,
      gender,
      voiceRole,
      languageRegion,
      musicMood,
      aiDirector,
      isPro4K,
      googleApiKey,
      voiceProfile,
      visualSeed,
      castRoster,
    ]
  );

  const handleDownloadVideo = async (forcePro = false) => {
    if (!activeVideoSentences.length) {
      setVideoNotice('আগে [ VIDEO BANANO ] বাটনে চাপ দিয়ে গল্প ও ভিডিও তৈরি করুন।');
      return;
    }

    if (forcePro && !isPro4K) {
      onUnlockPro4K();
    }
    const exportPro = forcePro || isPro4K;

    try {
      const { blob, extension } = await ensureVideoBlob(
        exportPro !== isPro4K ? { forcePro4K: exportPro } : undefined
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      const ratioTag =
        aspectRatio === '9:16'
          ? 'reels'
          : aspectRatio === '4:5'
            ? 'facebook-long'
            : 'youtube';
      anchor.download = `entire-creator-${exportPro ? '4K-pro' : 'hd'}-${ratioTag}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      onTrackAnalytics?.({
        event: 'video_downloaded',
        title,
        category: exportPro ? '4K Pro' : 'HD Free',
      });
      setVideoNotice(
        exportPro
          ? '💎 4K Watermark-ছাড়া Pro ভিডিও সফলভাবে ডাউনলোড হয়েছে!'
          : 'ভিডিও ফাইল সফলভাবে ডাউনলোড হয়েছে!'
      );
    } catch (err) {
      setVideoNotice(err instanceof Error ? err.message : 'ভিডিও ডাউনলোড করা যায়নি।');
    }
  };

  const handleSaveCurrentVideo = async () => {
    const cleanTitle = (title || topic || 'আমার গল্পের ভিডিও').trim();
    if (!activeVideoSentences.length && !storySegments.length) {
      setVideoNotice('সেভ করার আগে [ VIDEO BANANO ] বাটনে চাপ দিয়ে ভিডিও তৈরি করুন।');
      return;
    }
    setIsSavingVideo(true);
    try {
      const thumbShot =
        thumbnailOptions[0]?.dataUrl ||
        canvasRef.current?.toDataURL('image/jpeg', 0.85) ||
        undefined;
      const saved = await saveStudioVideoItem(
        {
          id: savedVideoInfo?.id,
          source: 'story',
          title: cleanTitle,
          description: description || cleanTitle,
          hashtags: hashtags || '#EntireCreator #BanglaGolpo',
          category: 'গল্পের ভিডিও',
          aspectRatio,
          styleMode,
          durationSec,
          thumbnailDataUrl: thumbShot,
          visualSeed,
          castRoster,
          storySegments,
          fileExtension: recordedVideo?.extension || 'mp4',
        },
        recordedVideo?.blob
      );
      setSavedVideoInfo(saved);
      onSaveSuccess?.(saved);
      setVideoNotice(
        recordedVideo?.blob
          ? 'ভিডিও ফাইলসহ "আমার সেভ" তালিকায় সংরক্ষিত হয়েছে — যেকোনো সময় ডাউনলোড বা পোস্ট করতে পারবেন।'
          : 'ভিডিও প্রজেক্টটি "আমার সেভ" তালিকায় সেভ হয়েছে — পরে এক ক্লিকে ডাউনলোড বা পোস্ট করতে পারবেন।'
      );
    } catch {
      setVideoNotice('ভিডিও সেভ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setIsSavingVideo(false);
    }
  };

  const handleSelectStoryBeat = useCallback(
    (idx: number, playVoice = true) => {
      const total = Math.max(1, storySegments.length);
      const clampedIdx = Math.max(0, Math.min(total - 1, idx));
      const sentence = activeVideoSentences[clampedIdx];
      if (!sentence) return;

      if (isPreviewPlaying) {
        stopPreviewPlayback();
      }
      setHasBuiltPreview(true);
      syncedIndexRef.current = clampedIdx;
      // Set localProgress to 0.25 so the scene and script beat banner render cleanly after transition
      syncedProgressRef.current = 0.25;
      setActivePreviewIndex(clampedIdx);
      const approxSec = Math.round(((clampedIdx + 0.25) / total) * durationSec);
      setPreviewCurrentSec(Math.max(0, Math.min(durationSec, approxSec)));

      if (playVoice) {
        void voiceController.playSentences(
          [sentence],
          gender,
          googleApiKey,
          {
            onStart: () => {},
            onSentenceChange: () => {},
            onAudioProgress: (_sIdx, prog) => {
              syncedProgressRef.current = prog;
            },
            onAudioPlayingChange: (talking) => {
              isAudioTalkingRef.current = talking;
            },
            onFinish: () => {
              isAudioTalkingRef.current = false;
            },
            onError: () => {},
          },
          voiceProfile,
          voiceRole,
          languageRegion
        );
      }
    },
    [
      activeVideoSentences,
      durationSec,
      gender,
      googleApiKey,
      isPreviewPlaying,
      languageRegion,
      stopPreviewPlayback,
      storySegments.length,
      voiceProfile,
      voiceRole,
    ]
  );

  const handleUpdateStorySegment = (
    idx: number,
    patch: { text?: string; emotionId?: EmotionId; placeType?: 'auto' | RealPlaceType }
  ) => {
    setStorySegments((prev) =>
      prev.map((seg, i) => {
        if (i !== idx) return seg;
        const baseCue = seg.directorCue || {
          camera: 'zoom_in',
          effect: 'none',
        };
        const nextCue =
          patch.placeType === undefined
            ? seg.directorCue
            : patch.placeType === 'auto'
              ? { ...baseCue, placeType: undefined }
              : { ...baseCue, placeType: patch.placeType };
        return {
          ...seg,
          text: patch.text !== undefined ? patch.text : seg.text,
          emotionId: patch.emotionId !== undefined ? patch.emotionId : seg.emotionId,
          directorCue: nextCue,
        };
      })
    );
  };

  const handleMoveStorySegment = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= storySegments.length) return;
    setStorySegments((prev) => {
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy.map((s, i) => ({ ...s, index: i }));
    });
    setEditingSegIdx(targetIdx);
    setActivePreviewIndex(targetIdx);
    syncedIndexRef.current = targetIdx;
  };

  const handleDeleteStorySegment = (idx: number) => {
    if (storySegments.length <= 1) return;
    setStorySegments((prev) =>
      prev.filter((_, i) => i !== idx).map((s, i) => ({ ...s, index: i }))
    );
    setEditingSegIdx(null);
    const nextIdx = Math.max(0, Math.min(storySegments.length - 2, idx));
    setActivePreviewIndex(nextIdx);
    syncedIndexRef.current = nextIdx;
  };

  const handleAddStorySegment = () => {
    const newSeg: StorySegment = {
      index: storySegments.length,
      phase: storySegments.length === 0 ? 'hook' : 'story',
      emotionId: 'sad',
      sceneIndex: storySegments.length % 10,
      text: 'নতুন সংলাপ এখানে লিখুন — ভিডিওর দৃশ্য সাথে সাথে বদলে যাবে।',
    };
    const nextIdx = storySegments.length;
    setStorySegments((prev) => [...prev, newSeg]);
    setEditingSegIdx(nextIdx);
    syncedIndexRef.current = nextIdx;
    syncedProgressRef.current = 0.25;
    setActivePreviewIndex(nextIdx);
  };

  const handleConnectPage = async (): Promise<ConnectedFacebookPage | null> => {
    setConnectError(null);
    setIsConnectingPage(true);
    try {
      const page = await connectFacebookPageByToken(fbAccessToken);
      setConnectedPage(page);
      setVideoNotice(null);
      return page;
    } catch (err) {
      setConnectedPage(null);
      const msg =
        err instanceof Error
          ? err.message
          : 'Token দিয়ে Page খুঁজে পাওয়া যায়নি।';
      setConnectError(msg);
      return null;
    } finally {
      setIsConnectingPage(false);
    }
  };

  const handlePostToFacebook = async () => {
    if (!activeVideoSentences.length) {
      setVideoNotice('আগে [ VIDEO BANANO ] বাটনে চাপ দিয়ে গল্প ও ভিডিও তৈরি করুন।');
      return;
    }

    setPostResult(null);
    setIsPostingFb(true);

    try {
      let targetPage = connectedPage;
      if (!targetPage) {
        targetPage = await handleConnectPage();
      }
      if (!targetPage) {
        setVideoNotice('নিচে [ Page Access Token ] বসিয়ে [ CONNECT PAGE ] বাটনে চাপ দিন।');
        return;
      }

      const { blob, extension, durationSec: recordedDuration } = await ensureVideoBlob();
      setVideoNotice(`${targetPage.pageName} Page-এ অটো Title, Caption ও Hashtags সহ আপলোড হচ্ছে...`);

      const res = await publishVideoToFacebookPage({
        videoBlob: blob,
        extension,
        aspectRatio,
        durationSec: recordedDuration,
        title,
        description,
        hashtags,
        pageId: targetPage.pageId,
        accessToken: targetPage.pageAccessToken,
      });

      setPostResult(res);
      setVideoNotice(res.ok ? null : res.message);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Facebook Graph API-তে পোস্ট করা যায়নি। Token যাচাই করুন।';
      setPostResult({ ok: false, message });
      setVideoNotice(message);
    } finally {
      setIsPostingFb(false);
    }
  };

  const handleSchedulePost = async () => {
    if (!activeVideoSentences.length) {
      setScheduleNotice('আগে [ VIDEO BANANO ] বাটনে চাপ দিয়ে গল্প ও ভিডিও তৈরি করুন।');
      return;
    }
    if (!scheduleFb && !scheduleTt) {
      setScheduleNotice('Facebook অথবা TikTok কমপক্ষে ১টি সিলেক্ট করুন।');
      return;
    }
    const publishDate = new Date(scheduleDateTime);
    if (Number.isNaN(publishDate.getTime())) {
      setScheduleNotice('সঠিক তারিখ ও সময় নির্বাচন করুন।');
      return;
    }

    setScheduleNotice(null);
    setIsScheduling(true);
    try {
      const { blob, extension } = await ensureVideoBlob();
      const uploadId = await uploadVideoInChunksIfLarge(blob);
      let videoBase64: string | undefined;
      if (!uploadId) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        }
        videoBase64 = btoa(bin);
      }

      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uploadId: uploadId || undefined,
          videoBase64,
          extension,
          title,
          description,
          hashtags,
          aspectRatio,
          publishAtIso: publishDate.toISOString(),
          platforms: { facebook: scheduleFb, youtube: false, tiktok: scheduleTt },
          tokens: {
            facebookToken: connectedPage?.pageAccessToken || fbAccessToken,
            tiktokToken,
          },
        }),
      });
      const json = (await res.json()) as { item?: ScheduledPostItem; error?: string };
      if (!res.ok || !json.item) {
        throw new Error(json.error || 'শিডিউল করা যায়নি।');
      }
      setScheduledQueue((prev) => [json.item!, ...prev]);
      setScheduleNotice(
        `✅ শিডিউল সেট হয়েছে! ${publishDate.toLocaleString('bn-BD')} সময়ে অটো পোস্ট হয়ে যাবে।`
      );
    } catch (err) {
      setScheduleNotice(err instanceof Error ? err.message : 'শিডিউল ব্যর্থ হয়েছে।');
    } finally {
      setIsScheduling(false);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      const res = await fetch(`/api/schedule/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        setScheduledQueue((prev) => prev.filter((item) => item.id !== id));
      }
    } catch {
      // ignore
    }
  };

  const formatClock = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  return (
    <section
      id="step-2-video"
      className={`studio-card p-5 sm:p-7 ${compactTopSpacing ? 'mt-0' : 'mt-10'}`}
    >
      {/* Card Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-5 md:flex-row md:items-center">
        <div>
          <p className="font-mono-num text-xs font-bold text-emerald-700">
            ০২ · গল্প ও ভিডিও প্রোডাকশন
          </p>
          <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            🎬 STEP 2 - Ei Voice Diye Video Baniye Facebook e Post Koro
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            শুধু টপিক ও সময় দিন (৩০ সে. থেকে সর্বোচ্চ ৮ মিনিট) — প্রতি ভিডিওতে নতুন ক্যারেক্টার, হাঁটাচলা-অভিনয় ও পূর্ণাঙ্গ গল্প অটো তৈরি হবে।
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Music className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span>30s–8 Min Story · Unique Characters &amp; Graphics</span>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr]">
        {/* Left: Topic Input, Duration/Ratio, 10 Scene Images, Video Preview & Story Beats */}
        <div className="space-y-5">
          {/* Biggest Option (#14): All Languages & BD Dialects */}
          <LanguageRegionPicker
            value={languageRegion}
            onChange={onChangeLanguageRegion}
          />

          {/* Voice Studio (#4) + AI Director (#9) Compact Bar */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="studio-subpanel p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900">🎙️ ভয়েস বেছে নাও</span>
                <span className="text-[11px] text-slate-500">ছেলে · মেয়ে · বাচ্চা · বুড়া</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {([
                  { id: 'male' as const, label: 'ছেলে' },
                  { id: 'female' as const, label: 'মেয়ে' },
                  { id: 'child' as const, label: 'বাচ্চা' },
                  { id: 'elder' as const, label: 'বুড়া' },
                ]).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onChangeVoiceRole(r.id)}
                    className={`min-h-[34px] rounded-lg border px-2 text-xs font-bold transition-colors ${
                      voiceRole === r.id
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                {([
                  { id: 'ambient' as const, label: '✨ স্বাভাবিক' },
                  { id: 'cry' as const, label: '😢 কান্নার' },
                  { id: 'horror' as const, label: '👻 ভয়ের' },
                  { id: 'funny' as const, label: '😂 মজার' },
                  { id: 'none' as const, label: '🔇 বন্ধ' },
                ]).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMusicMood(m.id)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                      musicMood === m.id
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <label className="flex cursor-pointer items-center gap-2 border-t border-slate-200/70 pt-2 text-[11px] font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={perCharacterVoice}
                  onChange={(e) => setPerCharacterVoice(e.target.checked)}
                  className="h-3.5 w-3.5 accent-emerald-600"
                />
                <span>দৃশ্য অনুযায়ী ছেলে/মেয়ে/বাচ্চা/বুড়া অটো কণ্ঠ</span>
              </label>
            </div>

            <div className="studio-subpanel p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                  <Clapperboard className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>🎬 AI ডিরেক্টরকে ছেড়ে দাও</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAiDirector((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    aiDirector
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  {aiDirector ? 'চালু (Auto Camera & Tears)' : 'বন্ধ'}
                </button>
              </div>
              <input
                type="text"
                value={directorMood}
                onChange={(e) => setDirectorMood(e.target.value)}
                disabled={!aiDirector}
                placeholder="যেমন: কান্নার ভিডিও চাই / ভয়ের দৃশ্য চাই"
                className="studio-input min-h-[38px] bg-white px-3 text-xs"
              />
              <p className="text-[11px] text-slate-500">
                ক্যামেরা জুম, চোখে পানি, মিউজিক ও বৃষ্টির ইফেক্ট AI নিজে সাজাবে।
              </p>
            </div>
          </div>

          {/* Topic Input Box */}
          <div className="studio-subpanel p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="story-topic-input"
                className="text-sm font-bold text-emerald-700"
              >
                গল্পের টপিক লিখুন (যত সময় দেবেন ঠিক তত সময়ের ফুল গল্প তৈরি হবে)
              </label>
              <span className="text-xs text-slate-500">
                নতুন ক্যারেক্টার · নতুন গ্রাফিক্স · হাঁটাচলা ও অভিনয়
              </span>
            </div>

            <input
              id="story-topic-input"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="যেমন: Gorib cheler borolok howar golpo"
              className="studio-input min-h-[48px] px-4 py-2.5 text-base"
            />

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500">উদাহরণ:</span>
              {TOPIC_EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setTopic(example)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    topic === example
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-950'
                  }`}
                >
                  {example}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                <span className="font-semibold text-slate-700">নতুন কাস্ট:</span>
                {castRoster.slice(0, 6).map((member) => (
                  <span key={member.id} className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-300"
                      style={{ backgroundColor: member.shirtColor }}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-700">{member.roleLabel}</span>
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={handleRegenerateCast}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-emerald-400 hover:text-emerald-800"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>নতুন ক্যারেক্টার ডিজাইন</span>
              </button>
            </div>
          </div>

          {/* Style Mode (3D Pixar vs 2D Explainer) + 3-Way Aspect Ratio + Duration */}
          <div className="studio-subpanel space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
              <span className="text-xs font-extrabold text-slate-900">
                🎬 ভিডিওর স্টাইল বেছে নিন
              </span>
              <div
                role="group"
                aria-label="ভিডিও অ্যানিমেশন স্টাইল নির্বাচন"
                className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
              >
                <button
                  type="button"
                  onClick={() => setStyleMode('3d_pixar')}
                  aria-pressed={styleMode === '3d_pixar'}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                    styleMode === '3d_pixar'
                      ? 'bg-[#0FA47A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  ✨ 3D কার্টুন (Pixar স্টাইল)
                </button>
                <button
                  type="button"
                  onClick={() => setStyleMode('2d_explainer')}
                  aria-pressed={styleMode === '2d_explainer'}
                  className={`min-h-[36px] rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                    styleMode === '2d_explainer'
                      ? 'bg-[#0FA47A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  📺 2D এক্সপ্লেইনার (বর্ডার)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="group"
                aria-label="ভিডিও সাইজ নির্বাচন"
                className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1.5"
              >
                <button
                  type="button"
                  onClick={() => setAspectRatio('9:16')}
                  aria-pressed={aspectRatio === '9:16'}
                  className={`min-h-[42px] rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm ${
                    aspectRatio === '9:16'
                      ? 'btn-studio-primary rounded-lg'
                      : 'whitespace-nowrap text-slate-600 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  Reels 9:16
                </button>
                <button
                  type="button"
                  onClick={() => setAspectRatio('4:5')}
                  aria-pressed={aspectRatio === '4:5'}
                  className={`min-h-[42px] rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm ${
                    aspectRatio === '4:5'
                      ? 'btn-studio-primary rounded-lg'
                      : 'whitespace-nowrap text-slate-600 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  FB Long 4:5
                </button>
                <button
                  type="button"
                  onClick={() => setAspectRatio('16:9')}
                  aria-pressed={aspectRatio === '16:9'}
                  className={`min-h-[42px] rounded-lg px-2.5 py-2 text-xs font-semibold transition-all duration-150 sm:text-sm ${
                    aspectRatio === '16:9'
                      ? 'btn-studio-primary rounded-lg'
                      : 'whitespace-nowrap text-slate-600 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  YouTube 16:9
                </button>
              </div>

              <div className="text-right text-xs font-bold text-emerald-700">
                নির্বাচিত সময়:{' '}
                <span className="font-mono-num rounded-lg bg-emerald-50 px-2 py-1 text-emerald-900">
                  {durationSec < 60
                    ? `${durationSec} সেকেন্ড`
                    : `${Math.round((durationSec / 60) * 10) / 10} মিনিট`}
                </span>{' '}
                <span className="text-slate-500">
                  (প্রায় {Math.max(4, Math.min(34, Math.round(durationSec / 14)))} দৃশ্য)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {([
                { sec: 30, label: '৩০ সে. (সর্বনিম্ন)' },
                { sec: 60, label: '১ মি.' },
                { sec: 120, label: '২ মি.' },
                { sec: 180, label: '৩ মি.' },
                { sec: 300, label: '৫ মি.' },
                { sec: 420, label: '৭ মি.' },
                { sec: 480, label: '৮ মি. (সর্বোচ্চ)' },
              ]).map((opt) => (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() => setDurationSec(opt.sec)}
                  className={`font-mono-num min-h-[36px] rounded-xl border px-3 text-xs font-semibold transition-all duration-150 ${
                    durationSec === opt.sec
                      ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-slate-950'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <span className="font-mono-num shrink-0 text-[11px] font-bold text-slate-500">
                ৩০ সে.
              </span>
              <input
                type="range"
                aria-label="ভিডিওর সময়সীমা নির্বাচন করুন (৩০ সেকেন্ড থেকে ৮ মিনিট)"
                min={30}
                max={480}
                step={30}
                value={durationSec}
                onChange={(e) => setDurationSec(Number(e.target.value))}
                className="h-2 w-full cursor-pointer accent-emerald-600"
              />
              <span className="font-mono-num shrink-0 text-[11px] font-bold text-slate-500">
                ৮ মি.
              </span>
            </div>
          </div>

          {/* 10 Scene Images Grid */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-slate-600">
              <span>নড়াচড়া করা 2D কার্টুন দৃশ্য (ক্লিক করে চাইলে নিজের ছবিও দিতে পারবেন)</span>
              <span className="font-mono-num font-semibold text-slate-700">{scenes.length} 2D Scenes</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {scenes.map((scene, idx) => (
                <label
                  key={scene.id}
                  className="group relative block cursor-pointer overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFC] transition-colors hover:border-emerald-400"
                >
                  <CartoonSceneThumb
                    sceneIndex={scene.sceneIndex}
                    customSrc={scene.customSrc}
                    label={scene.label}
                  />
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px] font-medium text-slate-700">
                    <span className="truncate">{scene.label}</span>
                    <ImagePlus
                      className="h-3 w-3 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      handleReplaceSceneImage(idx, e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Auto-Publish Toggle */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs transition-colors hover:border-slate-300 sm:text-sm">
            <div className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={autoPublishAfterBuild}
                onChange={(e) => setAutoPublishAfterBuild(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              <span className="font-semibold text-slate-800">
                ভিডিও বানানোর পর অটো Facebook Page-এ আপলোড করুন
              </span>
            </div>
            <span className="shrink-0 font-semibold text-emerald-700">
              {connectedPage ? `✅ ${connectedPage.pageName}` : 'Token নিচে দিন'}
            </span>
          </label>

          {/* Primary [ VIDEO BANANO ] Button */}
          <button
            type="button"
            onClick={() => void handleCreateStoryAndVideo()}
            disabled={isGeneratingStory || isRecording || isPostingFb}
            className="btn-studio-primary min-h-[56px] w-full px-6 py-3.5 text-base"
          >
            {isGeneratingStory ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>
                  {durationSec < 60
                    ? `${durationSec} সেকেন্ডের`
                    : `${Math.round((durationSec / 60) * 10) / 10} মিনিটের`}{' '}
                  গল্প, নতুন ক্যারেক্টার ও ভয়েস তৈরি হচ্ছে...
                </span>
              </>
            ) : (
              <>
                <Film className="h-5 w-5" aria-hidden="true" />
                <span>
                  {autoPublishAfterBuild
                    ? `VIDEO BANANO + AUTO POST (${durationSec < 60 ? `${durationSec}s` : `${Math.round((durationSec / 60) * 10) / 10} Min`})`
                    : `VIDEO BANANO (${durationSec < 60 ? `${durationSec}s` : `${Math.round((durationSec / 60) * 10) / 10} Min`} ${aspectRatio})`}
                </span>
              </>
            )}
          </button>

          {/* Optional Custom Voice Matcher */}
          <div className="studio-subpanel">
            <button
              type="button"
              onClick={() => setShowOptionalVoiceMatcher((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-slate-700 transition-colors hover:text-emerald-700 sm:text-sm"
            >
              <span className="flex items-center gap-2">
                <AudioLines className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>
                  {voiceProfile
                    ? `✅ কাস্টম ভয়েজ চালু: ${voiceProfile.sourceLabel}`
                    : 'অটো ভয়েজ পছন্দ না হলে অপশনাল নিজের র ভয়েজ দিন'}
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-slate-500">
                {showOptionalVoiceMatcher || voiceProfile ? 'বন্ধ করুন' : 'খুলুন'}
              </span>
            </button>

            {(showOptionalVoiceMatcher || voiceProfile) && (
              <div className="border-t border-slate-200/80 px-4 pb-4 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs leading-relaxed text-slate-600">
                    ডিফল্টভাবে সাইট নিজেই সুন্দর ভয়েস বানায়। চাইলে কারো ১০-২০ সেকেন্ডের র ভয়েজ দিলে সেই স্টাইলের কাছাকাছি কণ্ঠে ভিডিওর ভয়েজ লাগিয়ে দেবে।
                  </p>
                  {(voiceProfile || customVoiceBlob) && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeVoiceProfile(null);
                        setCustomVoiceBlob(null);
                        setUseDirectOwnVoice(false);
                      }}
                      className="btn-studio-danger px-2.5 py-1 text-xs"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>ডিফল্ট অটো ভয়েজে ফিরুন</span>
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <label className="btn-studio-secondary min-h-[42px] cursor-pointer border-emerald-300 bg-emerald-50 px-3.5 text-xs text-emerald-800 hover:border-emerald-400 hover:bg-emerald-100/70">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>র ভয়েজ ফাইল দিন (MP3/WAV)</span>
                    <input
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadRawVoice(e.target.files?.[0] ?? null);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleToggleMicRecord()}
                    disabled={isAnalyzingVoice}
                    className={`min-h-[42px] px-3.5 text-xs ${
                      isMicRecording
                        ? 'btn-studio-danger'
                        : 'btn-studio-secondary'
                    }`}
                  >
                    <Mic className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isMicRecording ? 'রেকর্ডিং থামান (ম্যাচ করুন)' : 'মাইকে কথা বলুন'}
                    </span>
                  </button>

                  {isAnalyzingVoice && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>কণ্ঠের স্টাইল বিশ্লেষণ হচ্ছে...</span>
                    </span>
                  )}
                </div>

                {customVoiceBlob && (
                  <label className="mt-3 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={useDirectOwnVoice}
                        onChange={(e) => setUseDirectOwnVoice(e.target.checked)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>🎙️ নিজের আসল গলা সরাসরি চরিত্রের মুখে দিন (Lip-Sync 1:1)</span>
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      {useDirectOwnVoice ? 'সরাসরি চালু' : 'AI ম্যাচ চালু'}
                    </span>
                  </label>
                )}

                {voiceProfile && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                    <div>
                      <span className="font-bold text-emerald-800">
                        ✅ ম্যাচ করা হয়েছে ({voiceProfile.sourceLabel}):
                      </span>{' '}
                      <span>{voiceProfile.summaryBn}</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleTestMatchedVoice}
                      className="btn-studio-primary px-3 py-1.5 text-xs"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>টেস্ট শুনুন</span>
                    </button>
                  </div>
                )}

                {voiceMatchError && (
                  <p className="mt-2.5 text-xs font-medium text-rose-700">{voiceMatchError}</p>
                )}
              </div>
            )}
          </div>

          {/* Live Video Preview Player (kept mounted so canvasRef is never null on first click) */}
          <div
            ref={previewCardRef}
            className={
              hasBuiltPreview
                ? 'studio-subpanel border-slate-200 p-4'
                : 'hidden'
            }
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-slate-900">
                ভিডিও প্রিভিউ ({aspectRatio} · {formatClock(durationSec)})
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs font-semibold text-emerald-700">
                  {formatClock(previewCurrentSec)} / {formatClock(durationSec)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    isPreviewPlaying
                      ? stopPreviewPlayback()
                      : void startLivePreview(false)
                  }
                  className="btn-studio-secondary min-h-[36px] px-3 text-xs"
                >
                  {isPreviewPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>থামান</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      <span>চালাও</span>
                    </>
                  )}
                </button>
                {isPreviewPlaying && (
                  <button
                    type="button"
                    onClick={() => {
                      stopPreviewPlayback();
                      syncedIndexRef.current = 0;
                      syncedProgressRef.current = 0;
                      setActivePreviewIndex(0);
                      setPreviewCurrentSec(0);
                    }}
                    className="btn-studio-danger min-h-[36px] px-2.5 text-xs"
                  >
                    <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                    <span>স্টপ</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950">
              <canvas
                ref={canvasRef}
                className={
                  aspectRatio === '9:16' || aspectRatio === '4:5'
                    ? 'h-[440px] w-auto max-w-full rounded-lg object-contain'
                    : 'aspect-video w-full rounded-lg object-contain'
                }
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2">
              <span className="font-mono-num shrink-0 text-[11px] font-bold text-slate-700">
                {formatClock(previewCurrentSec)}
              </span>
              <input
                type="range"
                aria-label="ভিডিও প্রিভিউ টাইমলাইন স্লাইডার"
                min={0}
                max={Math.max(1, durationSec)}
                step={1}
                value={Math.min(durationSec, Math.floor(previewCurrentSec))}
                onChange={(e) => handleSeekPreview(Number(e.target.value))}
                className="h-1.5 min-w-[140px] flex-1 cursor-pointer accent-emerald-600"
              />
              <span className="font-mono-num shrink-0 text-[11px] font-semibold text-slate-500">
                {formatClock(durationSec)}
              </span>
              <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                দৃশ্য {Math.min(Math.max(1, activeVideoSentences.length), activePreviewIndex + 1)}/
                {Math.max(1, activeVideoSentences.length)}
              </span>
            </div>

            {/* Save Button Directly Under Video Preview */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <button
                type="button"
                disabled={isSavingVideo}
                onClick={() => void handleSaveCurrentVideo()}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
                  savedVideoInfo
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isSavingVideo ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : savedVideoInfo ? (
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{savedVideoInfo ? 'সেভ হয়েছে (Saved)' : 'ভিডিও সেভ করুন'}</span>
              </button>

              {onOpenSavedLibrary && (
                <button
                  type="button"
                  onClick={onOpenSavedLibrary}
                  className="text-xs font-bold text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
                >
                  সেভ তালিকা দেখুন (ডাউনলোড / পোস্ট) →
                </button>
              )}
            </div>
          </div>

          {/* Generated Story Breakdown & Pro Inline Script Editor */}
          {storySegments.length > 0 && (
            <div className="studio-subpanel p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    স্ক্রিপ্ট সুইচার ও প্রো এডিটর ({storySegments.length}টি দৃশ্য)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    যেকোনো লাইনে ক্লিক করলে ভিডিও ও ভয়েস স্মুথ ট্রানজিশনসহ বদলাবে
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activePreviewIndex <= 0}
                    onClick={() => handleSelectStoryBeat(activePreviewIndex - 1)}
                    className="btn-studio-secondary min-h-[32px] px-2.5 text-xs disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>আগের</span>
                  </button>
                  <button
                    type="button"
                    disabled={activePreviewIndex >= storySegments.length - 1}
                    onClick={() => handleSelectStoryBeat(activePreviewIndex + 1)}
                    className="btn-studio-secondary min-h-[32px] px-2.5 text-xs disabled:opacity-40"
                  >
                    <span>পরের</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleAddStorySegment}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-xs font-bold text-white hover:bg-emerald-700"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>নতুন লাইন</span>
                  </button>
                </div>
              </div>

              <div className="max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                {storySegments.map((seg, idx) => {
                  const em = EMOTION_PROFILES[seg.emotionId] || EMOTION_PROFILES.neutral;
                  const isCurrentSeg = hasBuiltPreview && activePreviewIndex === idx;
                  const isEditing = editingSegIdx === idx;
                  const selectedPlace = seg.directorCue?.placeType || 'auto';

                  return (
                    <div
                      key={`${seg.index}-${seg.phase}`}
                      className={`rounded-xl border p-3 transition-colors ${
                        isCurrentSeg
                          ? 'border-emerald-500 bg-emerald-50/90'
                          : 'border-slate-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handleSelectStoryBeat(idx, true)}
                          className="flex items-center gap-1.5 text-left font-bold text-emerald-700 hover:underline"
                        >
                          <span className="font-mono-num">{idx + 1}.</span>
                          <span>{PHASE_LABELS[seg.phase]}</span>
                          <Volume2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        </button>

                        <div className="flex items-center gap-2">
                          <span className={`font-semibold ${em.accentClass}`}>
                            {em.emoji} {em.label}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSegIdx(isEditing ? null : idx);
                              if (!isEditing) handleSelectStoryBeat(idx, false);
                            }}
                            className={`inline-flex min-h-[28px] items-center gap-1 rounded-lg border px-2 text-[11px] font-bold transition-colors ${
                              isEditing
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-400'
                            }`}
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>{isEditing ? 'সম্পন্ন' : 'এডিট'}</span>
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="mt-2 space-y-2.5 border-t border-slate-200/80 pt-2.5">
                          <textarea
                            rows={2}
                            value={seg.text}
                            onChange={(e) =>
                              handleUpdateStorySegment(idx, { text: e.target.value })
                            }
                            className="studio-input w-full resize-y p-2.5 text-sm leading-relaxed"
                          />
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                                ইমোশন / ভয়েস ভাব
                              </label>
                              <select
                                value={seg.emotionId}
                                onChange={(e) =>
                                  handleUpdateStorySegment(idx, {
                                    emotionId: e.target.value as EmotionId,
                                  })
                                }
                                className="studio-input min-h-[36px] px-2.5 text-xs font-semibold"
                              >
                                {SELECTABLE_EMOTIONS.map((id) => {
                                  const prof = EMOTION_PROFILES[id];
                                  return (
                                    <option key={id} value={id}>
                                      {prof.emoji} {prof.label}
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                                <MapPin className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                <span>দৃশ্যের লোকেশন</span>
                              </label>
                              <select
                                value={selectedPlace}
                                onChange={(e) =>
                                  handleUpdateStorySegment(idx, {
                                    placeType: e.target.value as 'auto' | RealPlaceType,
                                  })
                                }
                                className="studio-input min-h-[36px] px-2.5 text-xs font-semibold"
                              >
                                {PLACE_SELECT_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveStorySegment(idx, -1)}
                                className="btn-studio-secondary min-h-[30px] px-2 text-[11px] disabled:opacity-40"
                              >
                                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                                <span>উপরে</span>
                              </button>
                              <button
                                type="button"
                                disabled={idx === storySegments.length - 1}
                                onClick={() => handleMoveStorySegment(idx, 1)}
                                className="btn-studio-secondary min-h-[30px] px-2 text-[11px] disabled:opacity-40"
                              >
                                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                                <span>নিচে</span>
                              </button>
                            </div>
                            <div className="flex items-center gap-2">
                              {storySegments.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteStorySegment(idx)}
                                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  <span>বাদ দিন</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelectStoryBeat(idx, true)}
                          className="block w-full text-left text-sm leading-relaxed text-slate-800"
                        >
                          {seg.text}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right: Auto Viral Title + 2-3 Line Bangla Caption + 8-10 Hashtags + Download & Post */}
        <div className="space-y-5">
          <div className="studio-subpanel p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <h3 className="text-base font-bold text-slate-900">
                  অটো Title, Caption ও Hashtags
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void handleCreateStoryAndVideo()}
                disabled={isGeneratingStory}
                className="btn-studio-secondary min-h-[34px] rounded-lg px-2.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>নতুন বানাও</span>
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="video-title"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Viral Title (অটো শিরোনাম)
                </label>
                <input
                  id="video-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setMetadataLockedByUser(true);
                    setTitle(e.target.value);
                  }}
                  className="studio-input min-h-[44px] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="video-desc"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Bangla Caption (২-৩ লাইন, কমেন্ট বাড়ানোর জন্য)
                </label>
                <textarea
                  id="video-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => {
                    setMetadataLockedByUser(true);
                    setDescription(e.target.value);
                  }}
                  className="studio-input resize-y p-3 text-sm leading-relaxed"
                />
              </div>

              <div>
                <label
                  htmlFor="video-tags"
                  className="mb-1 block text-xs font-medium text-slate-600"
                >
                  Auto Viral Hashtags (৮-১০টি)
                </label>
                <textarea
                  id="video-tags"
                  rows={2}
                  value={hashtags}
                  onChange={(e) => {
                    setMetadataLockedByUser(true);
                    setHashtags(e.target.value);
                  }}
                  className="studio-input resize-y px-3.5 py-2 text-sm font-medium text-emerald-700"
                />
              </div>
            </div>
          </div>

          {/* 3 Auto Viral High-CTR Thumbnails Gallery */}
          {thumbnailOptions.length > 0 && (
            <div className="studio-subpanel p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    🖼️ ৩টি অটো থাম্বনেইল অপশন (PNG ডাউনলোড)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    প্রতি ভিডিওর চরিত্র ও দৃশ্য অনুযায়ী ৩টি হাই-CTR থাম্বনেইল
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setThumbnailOptions(
                      generateThreeVideoThumbnails({
                        title: title || topic || 'Bangla Video Story',
                        topic: topic || title,
                        visualSeed,
                        castRoster,
                        styleMode,
                      })
                    )
                  }
                  className="btn-studio-secondary min-h-[32px] rounded-lg px-2.5 text-xs"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>রিফ্রেশ</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {thumbnailOptions.map((thumb, idx) => (
                  <div
                    key={thumb.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    {thumb.dataUrl && (
                      <img
                        src={thumb.dataUrl}
                        alt={thumb.label}
                        className="aspect-video w-full object-cover"
                      />
                    )}
                    <div className="p-2">
                      <p className="truncate text-[11px] font-bold text-slate-800">
                        {thumb.label}
                      </p>
                      <a
                        href={thumb.dataUrl}
                        download={`entire-creator-thumb-${idx + 1}.png`}
                        className="mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-lg bg-[#0FA47A] px-2 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                      >
                        <Download className="h-3 w-3" aria-hidden="true" />
                        <span>ডাউনলোড PNG</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recording Progress Bar */}
          {isRecording && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-emerald-900">
                <span>{recordStageLabel}</span>
                <span className="font-mono-num">
                  {recordSeconds > 0 ? `${formatClock(recordSeconds)} · ` : ''}
                  {recordProgress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-emerald-200">
                <div
                  className="h-full bg-emerald-600 transition-all duration-150"
                  style={{ width: `${recordProgress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => recordAbortRef.current?.abort()}
                className="mt-2.5 text-xs font-semibold text-rose-700 underline"
              >
                বাতিল করুন
              </button>
            </div>
          )}

          {/* 4K Watermark-Free Pro vs Free Fast Download + Schedule / Publish Controls */}
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleDownloadVideo(false)}
                disabled={isRecording || isPostingFb || isGeneratingStory || isScheduling}
                className="btn-studio-amber min-h-[50px] w-full px-4 py-3 text-sm font-bold"
              >
                {isRecording && !isPostingFb && !isScheduling ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                <span>HD ডাউনলোড (Fast MP4)</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadVideo(true)}
                disabled={isRecording || isPostingFb || isGeneratingStory || isScheduling}
                className="btn-studio-primary min-h-[50px] w-full px-4 py-3 text-sm font-bold"
              >
                <Crown className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isPro4K ? '💎 4K Watermark-ছাড়া ডাউনলোড' : '4K তে ডাউনলোড করো - Pro নাও'}
                </span>
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
              <button
                type="button"
                disabled={isSavingVideo || isGeneratingStory}
                onClick={() => void handleSaveCurrentVideo()}
                className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors ${
                  savedVideoInfo
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isSavingVideo ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : savedVideoInfo ? (
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {savedVideoInfo ? 'সেভ হয়েছে (Saved)' : 'ভিডিও সেভ করুন (পরে ডাউনলোড / পোস্ট)'}
                </span>
              </button>
              {onOpenSavedLibrary && (
                <button
                  type="button"
                  onClick={onOpenSavedLibrary}
                  className="text-xs font-bold text-emerald-700 underline underline-offset-4 hover:text-emerald-800"
                >
                  সেভ তালিকা দেখুন →
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {isPro4K
                ? '✅ Pro অ্যাক্টিভ: Watermark ছাড়াই 4K MP4 এক্সপোর্ট হবে।'
                : 'ফ্রি ডাউনলোডে নিচে ছোট করে "Entire Creator" থাকবে — Pro নিলে Watermark ছাড়াই 4K হবে।'}
            </p>

            {/* Schedule Toggle: এখনই পোস্ট করো / পরে পোস্ট করো */}
            <div className="studio-subpanel space-y-3 p-3.5">
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setPublishMode('now')}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-bold ${
                    publishMode === 'now'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🚀 এখনই পোস্ট করো
                </button>
                <button
                  type="button"
                  onClick={() => setPublishMode('schedule')}
                  className={`min-h-[38px] rounded-lg px-3 text-xs font-bold ${
                    publishMode === 'schedule'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  🕒 পরে পোস্ট করো
                </button>
              </div>

              {publishMode === 'now' ? (
                <button
                  type="button"
                  onClick={() => void handlePostToFacebook()}
                  disabled={isRecording || isPostingFb || isGeneratingStory}
                  className="btn-studio-facebook min-h-[52px] w-full px-5 py-3 text-sm sm:text-base"
                >
                  {isPostingFb ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>
                    {connectedPage
                      ? `POST NOW TO FACEBOOK - ${connectedPage.pageName}`
                      : 'POST NOW TO FACEBOOK PAGE'}
                  </span>
                </button>
              ) : (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="schedule-datetime-input"
                      className="mb-1 block text-xs font-bold text-slate-700"
                    >
                      পোস্ট করার সময় বেছে নিন (যেমন: রাত ৮টা)
                    </label>
                    <input
                      id="schedule-datetime-input"
                      type="datetime-local"
                      value={scheduleDateTime}
                      onChange={(e) => setScheduleDateTime(e.target.value)}
                      className="studio-input font-mono-num min-h-[42px] bg-white px-3 text-sm"
                    />
                  </div>

                  <div className="flex flex-wrap gap-3 text-xs font-bold text-slate-700">
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={scheduleFb}
                        onChange={(e) => setScheduleFb(e.target.checked)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>Facebook</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={scheduleTt}
                        onChange={(e) => setScheduleTt(e.target.checked)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                      <span>TikTok</span>
                    </label>
                  </div>

                  {scheduleTt && (
                    <input
                      type="password"
                      value={tiktokToken}
                      onChange={(e) => setTiktokToken(e.target.value)}
                      placeholder="TikTok Access Token (TikTok অটো-পোস্টের জন্য)"
                      className="studio-input min-h-[38px] bg-white px-3 text-xs"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() => void handleSchedulePost()}
                    disabled={isScheduling || isRecording || isGeneratingStory}
                    className="btn-studio-primary min-h-[48px] w-full text-sm font-bold"
                  >
                    {isScheduling ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <CalendarClock className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>🕒 শিডিউল সেভ করুন (ঐ টাইমে অটো পোস্ট হবে)</span>
                  </button>

                  {scheduleNotice && (
                    <p className="rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-900">
                      {scheduleNotice}
                    </p>
                  )}

                  {scheduledQueue.length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-200 pt-2">
                      <p className="text-[11px] font-bold text-slate-600">
                        শিডিউল করা পোস্ট ({scheduledQueue.length}):
                      </p>
                      {scheduledQueue.slice(0, 4).map((q) => (
                        <div
                          key={q.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-slate-900">{q.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {new Date(q.publishAtIso).toLocaleString('bn-BD')} ·{' '}
                              <span
                                className={
                                  q.status === 'posted'
                                    ? 'font-bold text-emerald-700'
                                    : q.status === 'failed'
                                      ? 'font-bold text-rose-700'
                                      : 'font-bold text-amber-700'
                                }
                              >
                                {q.status === 'posted'
                                  ? '✅ পোস্ট হয়েছে'
                                  : q.status === 'failed'
                                    ? '⚠️ ত্রুটি'
                                    : '⏳ অপেক্ষমাণ'}
                              </span>
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSchedule(q.id)}
                            aria-label="মুছুন"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Success Banner */}
          {postResult?.ok && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900">
              <div className="flex items-center gap-2 text-base font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{postResult.message}</span>
              </div>
              {postResult.postUrl && (
                <a
                  href={postResult.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-800 underline decoration-emerald-500 underline-offset-4 hover:text-emerald-950"
                >
                  <span>Facebook-এ পোস্ট দেখুন</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {/* Error / Info Notice */}
          {videoNotice && (
            <div
              role="status"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-relaxed text-amber-900"
            >
              {videoNotice}
            </div>
          )}
        </div>
      </div>

      {/* Token-Only Facebook Connect Box */}
      <div className="mt-6 border-t border-slate-200/80 pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <KeyRound className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>Facebook Page Connect (শুধু Token দিন — Page ID অটো বের হবে)</span>
          </div>
          <span className="text-xs text-slate-500">
            ৬০ দিন পর নতুন Token বসিয়ে Connect করুন
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="fb-access-token"
              className="mb-1.5 block text-xs font-medium text-slate-600"
            >
              Page Access Token
            </label>
            <input
              id="fb-access-token"
              type="password"
              value={fbAccessToken}
              onChange={(e) => {
                setFbAccessToken(e.target.value);
                setConnectedPage(null);
                setConnectError(null);
              }}
              placeholder="এখানে আপনার Facebook Token (EAAJ...) পেস্ট করুন"
              autoComplete="off"
              className="studio-input font-mono-num min-h-[48px] px-3.5 py-2 text-sm placeholder:font-sans"
            />
          </div>

          <button
            type="button"
            onClick={() => void handleConnectPage()}
            disabled={isConnectingPage}
            className="btn-studio-primary min-h-[48px] px-5 py-2.5 text-sm"
          >
            {isConnectingPage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>খোঁজা হচ্ছে...</span>
              </>
            ) : (
              <span>CONNECT PAGE</span>
            )}
          </button>
        </div>

        {connectedPage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
            <span>
              ✅ Connected - {connectedPage.pageName} (Page ID Auto Found)
            </span>
            <span className="font-mono-num text-xs text-emerald-700">
              ID: {connectedPage.pageId}
            </span>
          </div>
        )}

        {connectError && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {connectError}
          </div>
        )}
      </div>
    </section>
  );
}
