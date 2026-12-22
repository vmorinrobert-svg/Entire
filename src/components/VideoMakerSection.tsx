import {
  AudioLines,
  CheckCircle2,
  Download,
  ExternalLink,
  Film,
  ImagePlus,
  KeyRound,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnalyzedSentence,
  VoiceGender,
  VoiceReferenceProfile,
} from '../types/voice';
import { EMOTION_PROFILES } from '../utils/emotionEngine';
import {
  connectFacebookPageByToken,
  FB_ACCESS_TOKEN,
  publishVideoToFacebookPage,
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

const STORAGE_FB_TOKEN = 'bangla_voice_maker_fb_access_token';
const STORAGE_FB_CONNECTED = 'bangla_voice_maker_fb_connected_page';

const TOPIC_EXAMPLES = [
  'Gorib cheler borolok howar golpo',
  'Maa er doa ar cheler kosto',
  'Sylheter choto dokandar theke kotipoti',
];

interface VideoMakerSectionProps {
  voiceText: string;
  analyzedSentences: AnalyzedSentence[];
  gender: VoiceGender;
  googleApiKey: string;
  voiceProfile?: VoiceReferenceProfile | null;
  onChangeVoiceProfile: (profile: VoiceReferenceProfile | null) => void;
}

export function VideoMakerSection({
  voiceText,
  analyzedSentences,
  gender,
  googleApiKey,
  voiceProfile = null,
  onChangeVoiceProfile,
}: VideoMakerSectionProps) {
  const [topic, setTopic] = useState<string>('Gorib cheler borolok howar golpo');
  const [aspectRatio, setAspectRatio] = useState<VideoAspectRatio>('9:16');
  const [durationSec, setDurationSec] = useState<120 | 150 | 180>(150);
  const [scenes, setScenes] = useState<SceneImageSlot[]>(DEFAULT_SCENE_IMAGES);

  // Generated 2-3 minute story segments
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

  // Raw voice style matcher state (optional, collapsed by default)
  const [showOptionalVoiceMatcher, setShowOptionalVoiceMatcher] = useState<boolean>(false);
  const [isAnalyzingVoice, setIsAnalyzingVoice] = useState<boolean>(false);
  const [isMicRecording, setIsMicRecording] = useState<boolean>(false);
  const [voiceMatchError, setVoiceMatchError] = useState<string | null>(null);
  const [autoPublishAfterBuild, setAutoPublishAfterBuild] = useState<boolean>(false);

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

  // Invalidate cached video blob if inputs change
  useEffect(() => {
    setRecordedVideo(null);
  }, [storySegments, voiceText, aspectRatio, durationSec, scenes, title, gender, voiceProfile]);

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
      });
    });
  }, [
    hasBuiltPreview,
    isPreviewPlaying,
    aspectRatio,
    scenes,
    previewCurrentSec,
    durationSec,
    activeVideoSentences,
    storySegments,
    title,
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
      overrideTitle?: string
    ) => {
      const targetSentences = overrideSentences ?? activeVideoSentences;
      const targetSegments = overrideSegments ?? storySegments;
      const targetTitle = overrideTitle ?? title;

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
            stopMusicRef.current = startAmbientMusic(audioCtx, undefined, 0.085);
          }
        }
      } catch {
        // ignore audio context block
      }

      if (myPreviewSession !== previewSessionRef.current) return;
      const sentencesToPlay = targetSentences.slice(resumeFromIndex);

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
        voiceProfile
      );

      const startPerf = performance.now() - startOffset * 1000;

      const renderLoop = () => {
        if (myPreviewSession !== previewSessionRef.current) return;
        const elapsed = (performance.now() - startPerf) / 1000;
        const wholeSec = Math.floor(elapsed);
        if (wholeSec !== lastClockSecRef.current) {
          lastClockSecRef.current = wholeSec;
          setPreviewCurrentSec(wholeSec);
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
          isTalking: isAudioTalkingRef.current,
          voiceLevel: voiceController.getLiveVoiceLevel(
            isAudioTalkingRef.current,
            syncedProgressRef.current,
            elapsed
          ),
          syncedActiveIndex: syncedIndexRef.current,
          syncedLocalProgress: syncedProgressRef.current,
        });

        previewRafRef.current = window.requestAnimationFrame(renderLoop);
      };

      renderLoop();
    },
    [
      activeVideoSentences,
      storySegments,
      title,
      stopPreviewPlayback,
      unlockMusicAudioContext,
      scenes,
      aspectRatio,
      previewCurrentSec,
      durationSec,
      gender,
      googleApiKey,
      voiceProfile,
    ]
  );

  const handleAnalyzeRawBlob = async (blob: Blob, sourceLabel: string) => {
    setVoiceMatchError(null);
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
      await startLivePreview(true);
      return;
    }

    const reqId = ++storyGenReqRef.current;
    stopPreviewPlayback(true);
    dispatchStopExtraPlayer();
    voiceController.unlockAudio();
    unlockMusicAudioContext();
    setIsGeneratingStory(true);
    setVideoNotice('গল্পের Hook, Twist, শিক্ষা ও ক্যাপশন তৈরি হচ্ছে...');
    setPostResult(null);

    try {
      const storyPkg = await fetchGeneratedBanglaStory(cleanTopic, durationSec);
      if (reqId !== storyGenReqRef.current) return;
      const sentencesFromStory = storySegmentsToAnalyzedSentences(storyPkg.segments);

      setStorySegments(storyPkg.segments);
      setTitle(storyPkg.title);
      setDescription(storyPkg.caption);
      setHashtags(storyPkg.hashtags);
      setMetadataLockedByUser(false);
      setVideoNotice(null);
      setIsGeneratingStory(false);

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
          await startLivePreview(true, sentencesFromStory, storyPkg.segments, storyPkg.title);
          return;
        }

        setIsPostingFb(true);
        try {
          const { blob, extension, durationSec: recordedDuration } = await ensureVideoBlob({
            sentences: sentencesFromStory,
            segments: storyPkg.segments,
            title: storyPkg.title,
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
          storyPkg.title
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
    }): Promise<{
      blob: Blob;
      extension: string;
      durationSec: number;
    }> => {
      if (!overrides && recordedVideo) return recordedVideo;

      const targetSentences = overrides?.sentences ?? activeVideoSentences;
      const targetSegments = overrides?.segments ?? storySegments;
      const targetTitle = overrides?.title ?? title;

      if (!targetSentences.length) {
        throw new Error('ভিডিও রেন্ডার করার আগে [ VIDEO BANANO ] বাটনে চাপ দিন।');
      }

      stopPreviewPlayback();
      setIsRecording(true);
      setRecordProgress(0);
      setRecordSeconds(0);
      setRecordStageLabel('ভয়েস অডিও তৈরি হচ্ছে...');
      setVideoNotice(
        `সিনেম্যাটিক 2D কার্টুন, কারাওকে বাংলা সাবটাইটেল ও ব্যাকগ্রাউন্ড মিউজিকসহ প্রো ভিডিও তৈরি হচ্ছে...`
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
          apiKey: googleApiKey,
          voiceProfile,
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
      scenes,
      storySegments,
      title,
      gender,
      googleApiKey,
      voiceProfile,
    ]
  );

  const handleDownloadVideo = async () => {
    if (!activeVideoSentences.length) {
      setVideoNotice('আগে [ VIDEO BANANO ] বাটনে চাপ দিয়ে গল্প ও ভিডিও তৈরি করুন।');
      return;
    }

    try {
      const { blob, extension } = await ensureVideoBlob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `entirebazar-bangla-golpo-${aspectRatio === '9:16' ? 'reels' : 'youtube'}.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setVideoNotice('ভিডিও ফাইল সফলভাবে ডাউনলোড হয়েছে!');
    } catch (err) {
      setVideoNotice(err instanceof Error ? err.message : 'ভিডিও ডাউনলোড করা যায়নি।');
    }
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

  const formatClock = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = Math.floor(sec % 60);
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  return (
    <section
      id="step-2-video"
      className="studio-card mt-10 p-5 sm:p-7"
    >
      {/* Card Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-white/[0.08] pb-5 md:flex-row md:items-center">
        <div>
          <p className="font-mono-num text-xs font-semibold text-emerald-400">
            ০২ · গল্প ও ভিডিও প্রোডাকশন
          </p>
          <h2 className="font-display mt-1 text-xl font-bold tracking-tight text-slate-50 sm:text-2xl">
            🎬 STEP 2 - Ei Voice Diye Video Baniye Facebook e Post Koro
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            শুধু টপিক দিন — ২ থেকে ৩ মিনিটের পূর্ণাঙ্গ বাংলা গল্প (Hook, Twist, শিক্ষা), ৮-১০টি ছবি ও ক্যাপশন অটো তৈরি হবে।
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Music className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>2-3 Min Story · 10 Scenes · Auto Subtitle &amp; Music</span>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr]">
        {/* Left: Topic Input, Duration/Ratio, 10 Scene Images, Video Preview & Story Beats */}
        <div className="space-y-5">
          {/* Topic Input Box */}
          <div className="studio-subpanel p-4">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="story-topic-input"
                className="text-sm font-semibold text-emerald-400"
              >
                গল্পের টপিক লিখুন (২-৩ মিনিটের গল্প অটো তৈরি হবে)
              </label>
              <span className="text-xs text-slate-400">
                Hook → Twist → শিক্ষা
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
                      ? 'border-emerald-500/60 bg-emerald-500/[0.14] text-emerald-200'
                      : 'border-white/[0.09] bg-[#131822] text-slate-400 hover:border-white/[0.22] hover:text-slate-100'
                  }`}
                >
                  {example}
                </button>
              ))}
            </div>
          </div>

          {/* Aspect Ratio + 2-3 Minute Duration Controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="ভিডিও সাইজ নির্বাচন"
              className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.07] bg-[#090B0F] p-1.5"
            >
              <button
                type="button"
                onClick={() => setAspectRatio('9:16')}
                aria-pressed={aspectRatio === '9:16'}
                className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                  aspectRatio === '9:16'
                    ? 'btn-studio-primary rounded-lg'
                    : 'whitespace-nowrap text-slate-300 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                Reels 9:16
              </button>
              <button
                type="button"
                onClick={() => setAspectRatio('16:9')}
                aria-pressed={aspectRatio === '16:9'}
                className={`min-h-[42px] rounded-lg px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                  aspectRatio === '16:9'
                    ? 'btn-studio-primary rounded-lg'
                    : 'whitespace-nowrap text-slate-300 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                YouTube 16:9
              </button>
            </div>

            <div className="flex items-center gap-2">
              {([
                { sec: 120 as const, label: '2 Min' },
                { sec: 150 as const, label: '2.5 Min' },
                { sec: 180 as const, label: '3 Min' },
              ]).map((opt) => (
                <button
                  key={opt.sec}
                  type="button"
                  onClick={() => setDurationSec(opt.sec)}
                  className={`font-mono-num min-h-[42px] rounded-xl border px-3.5 text-xs font-semibold transition-all duration-150 ${
                    durationSec === opt.sec
                      ? 'border-emerald-500/75 bg-emerald-500/[0.15] text-emerald-200 shadow-[inset_0_1px_0_rgba(16,185,129,0.2)]'
                      : 'border-white/[0.09] bg-[#0B0E14] text-slate-400 hover:border-white/[0.2] hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 10 Scene Images Grid */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>নড়াচড়া করা 2D কার্টুন দৃশ্য (ক্লিক করে চাইলে নিজের ছবিও দিতে পারবেন)</span>
              <span className="font-mono-num">{scenes.length} 2D Scenes</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {scenes.map((scene, idx) => (
                <label
                  key={scene.id}
                  className="group relative block cursor-pointer overflow-hidden rounded-xl border border-white/[0.09] bg-[#0B0E14] transition-colors hover:border-emerald-500/45"
                >
                  <CartoonSceneThumb
                    sceneIndex={scene.sceneIndex}
                    customSrc={scene.customSrc}
                    label={scene.label}
                  />
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5 text-[11px] text-slate-300">
                    <span className="truncate">{scene.label}</span>
                    <ImagePlus
                      className="h-3 w-3 shrink-0 text-emerald-400"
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
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.09] bg-[#0B0E14] px-4 py-3 text-xs transition-colors hover:border-white/[0.18] sm:text-sm">
            <div className="flex items-center gap-2.5">
              <input
                type="checkbox"
                checked={autoPublishAfterBuild}
                onChange={(e) => setAutoPublishAfterBuild(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              <span className="font-medium text-slate-200">
                ভিডিও বানানোর পর অটো Facebook Page-এ আপলোড করুন
              </span>
            </div>
            <span className="shrink-0 font-semibold text-emerald-400">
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
                <span>২-৩ মিনিটের গল্প, ন্যাচারাল ভয়েস ও ভিডিও তৈরি হচ্ছে...</span>
              </>
            ) : (
              <>
                <Film className="h-5 w-5" aria-hidden="true" />
                <span>
                  {autoPublishAfterBuild
                    ? `VIDEO BANANO + AUTO POST (${Math.round((durationSec / 60) * 10) / 10} Min)`
                    : `VIDEO BANANO (${Math.round((durationSec / 60) * 10) / 10} Min ${aspectRatio})`}
                </span>
              </>
            )}
          </button>

          {/* Optional Custom Voice Matcher (only opened if user wants to replace the site's auto voice) */}
          <div className="studio-subpanel">
            <button
              type="button"
              onClick={() => setShowOptionalVoiceMatcher((prev) => !prev)}
              className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-medium text-slate-300 transition-colors hover:text-emerald-300 sm:text-sm"
            >
              <span className="flex items-center gap-2">
                <AudioLines className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <span>
                  {voiceProfile
                    ? `✅ কাস্টম ভয়েজ চালু: ${voiceProfile.sourceLabel}`
                    : 'অটো ভয়েজ পছন্দ না হলে অপশনাল নিজের র ভয়েজ দিন'}
                </span>
              </span>
              <span className="shrink-0 text-xs font-semibold text-slate-400">
                {showOptionalVoiceMatcher || voiceProfile ? 'বন্ধ করুন' : 'খুলুন'}
              </span>
            </button>

            {(showOptionalVoiceMatcher || voiceProfile) && (
              <div className="border-t border-white/[0.06] px-4 pb-4 pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs leading-relaxed text-slate-400">
                    ডিফল্টভাবে সাইট নিজেই সুন্দর ভয়েস বানায়। চাইলে কারো ১০-২০ সেকেন্ডের র ভয়েজ দিলে সেই স্টাইলের কাছাকাছি কণ্ঠে ভিডিওর ভয়েজ লাগিয়ে দেবে।
                  </p>
                  {voiceProfile && (
                    <button
                      type="button"
                      onClick={() => onChangeVoiceProfile(null)}
                      className="btn-studio-danger px-2.5 py-1 text-xs"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                      <span>ডিফল্ট অটো ভয়েজে ফিরুন</span>
                    </button>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <label className="btn-studio-secondary min-h-[42px] cursor-pointer border-emerald-500/35 bg-emerald-500/[0.11] px-3.5 text-xs text-emerald-200 hover:border-emerald-400/55">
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
                      {isMicRecording ? 'রেকর্ডিং থামান (ম্যাচ করুন)' : 'মাইকে ১০ সেকেন্ড বলুন'}
                    </span>
                  </button>

                  {isAnalyzingVoice && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>কণ্ঠের স্টাইল বিশ্লেষণ হচ্ছে...</span>
                    </span>
                  )}
                </div>

                {voiceProfile && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100">
                    <div>
                      <span className="font-bold text-emerald-300">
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
                  <p className="mt-2.5 text-xs text-rose-300">{voiceMatchError}</p>
                )}
              </div>
            )}
          </div>

          {/* Live Video Preview Player (kept mounted so canvasRef is never null on first click) */}
          <div
            ref={previewCardRef}
            className={
              hasBuiltPreview
                ? 'studio-subpanel border-white/[0.12] p-4'
                : 'hidden'
            }
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-100">
                ভিডিও প্রিভিউ ({aspectRatio} · {formatClock(durationSec)})
              </span>
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs text-emerald-400">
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

            <div className="flex justify-center overflow-hidden rounded-xl bg-black">
              <canvas
                ref={canvasRef}
                className={
                  aspectRatio === '9:16'
                    ? 'h-[440px] w-auto max-w-full rounded-lg object-contain'
                    : 'aspect-video w-full rounded-lg object-contain'
                }
              />
            </div>
          </div>

          {/* Generated Story Breakdown (Hook -> Twist -> Sikkha with Emotion Badges) */}
          {storySegments.length > 0 && (
            <div className="studio-subpanel p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">
                  তৈরি হওয়া গল্পের ধাপ ({storySegments.length}টি অংশ · ক্লিক করে ভয়েস শুনুন)
                </h3>
                <span className="text-xs text-slate-400">
                  গল্পের সাথে ইমোশন অটো বদলাবে
                </span>
              </div>

              <div className="max-h-[320px] space-y-2.5 overflow-y-auto pr-1">
                {storySegments.map((seg, idx) => {
                  const em = EMOTION_PROFILES[seg.emotionId] || EMOTION_PROFILES.neutral;
                  const isCurrentSeg = hasBuiltPreview && activePreviewIndex === idx;
                  return (
                    <button
                      key={`${seg.index}-${seg.phase}`}
                      type="button"
                      onClick={() => {
                        const sentence = activeVideoSentences[idx];
                        if (sentence) {
                          syncedIndexRef.current = idx;
                          syncedProgressRef.current = 0;
                          setActivePreviewIndex(idx);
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
                              onFinish: () => {},
                              onError: () => {},
                            },
                            voiceProfile
                          );
                        }
                      }}
                      className={`block w-full rounded-xl border p-3 text-left transition-colors ${
                        isCurrentSeg
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-white/[0.08] bg-[#11151D] hover:border-emerald-500/40'
                      }`}
                    >
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-emerald-300">
                          {idx + 1}. {PHASE_LABELS[seg.phase]}
                        </span>
                        <span className={`flex items-center gap-1.5 font-semibold ${em.accentClass}`}>
                          <span>{em.emoji} {em.label}</span>
                          <Volume2 className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-slate-200">{seg.text}</p>
                    </button>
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
                <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <h3 className="text-base font-semibold text-slate-100">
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
                  className="mb-1 block text-xs font-medium text-slate-400"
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
                  className="mb-1 block text-xs font-medium text-slate-400"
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
                  className="mb-1 block text-xs font-medium text-slate-400"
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
                  className="studio-input resize-y px-3.5 py-2 text-sm text-emerald-300"
                />
              </div>
            </div>
          </div>

          {/* Recording Progress Bar */}
          {isRecording && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-semibold text-emerald-200">
                <span>{recordStageLabel}</span>
                <span className="font-mono-num">
                  {recordSeconds > 0 ? `${formatClock(recordSeconds)} · ` : ''}
                  {recordProgress}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/50">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${recordProgress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => recordAbortRef.current?.abort()}
                className="mt-2.5 text-xs font-medium text-rose-300 underline"
              >
                বাতিল করুন
              </button>
            </div>
          )}

          {/* Upload & Download Buttons */}
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void handleDownloadVideo()}
              disabled={isRecording || isPostingFb || isGeneratingStory}
              className="btn-studio-amber min-h-[52px] w-full px-5 py-3 text-base"
            >
              {isRecording && !isPostingFb ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-5 w-5" aria-hidden="true" />
              )}
              <span>DOWNLOAD VIDEO</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePostToFacebook()}
              disabled={isRecording || isPostingFb || isGeneratingStory}
              className="btn-studio-facebook min-h-[54px] w-full px-5 py-3 text-base"
            >
              {isPostingFb ? (
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-5 w-5" aria-hidden="true" />
              )}
              <span>
                {connectedPage
                  ? `POST NOW TO FACEBOOK PAGE - ${connectedPage.pageName}`
                  : 'POST NOW TO FACEBOOK PAGE'}
              </span>
            </button>
          </div>

          {/* Success Banner ("Posted Successfully ✅" + Link) */}
          {postResult?.ok && (
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-500/15 p-4 text-emerald-100">
              <div className="flex items-center gap-2 text-base font-bold text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{postResult.message}</span>
              </div>
              {postResult.postUrl && (
                <a
                  href={postResult.postUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-white underline decoration-emerald-400 underline-offset-4 hover:text-emerald-200"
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
              className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm leading-relaxed text-amber-200"
            >
              {videoNotice}
            </div>
          )}
        </div>
      </div>

      {/* Token-Only Facebook Connect Box (Auto Page ID via Graph API v19.0 /me/accounts) */}
      <div className="mt-6 border-t border-white/[0.08] pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
            <KeyRound className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Facebook Page Connect (শুধু Token দিন — Page ID অটো বের হবে)</span>
          </div>
          <span className="text-xs text-slate-400">
            ৬০ দিন পর নতুন Token বসিয়ে Connect করুন
          </span>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label
              htmlFor="fb-access-token"
              className="mb-1.5 block text-xs font-medium text-slate-400"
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
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/12 px-4 py-3 text-sm font-semibold text-emerald-200">
            <span>
              ✅ Connected - {connectedPage.pageName} (Page ID Auto Found)
            </span>
            <span className="font-mono-num text-xs text-emerald-300/90">
              ID: {connectedPage.pageId}
            </span>
          </div>
        )}

        {connectError && (
          <div
            role="status"
            className="mt-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {connectError}
          </div>
        )}
      </div>
    </section>
  );
}
