import { Loader2, Mic, Sparkles, Square, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { StorySegment } from '../utils/videoMakerEngine';

interface VoiceToVideoModalProps {
  isOpen: boolean;
  languageRegion: string;
  onClose: () => void;
  onCompleteStory: (payload: {
    transcript: string;
    title: string;
    caption: string;
    hashtags: string;
    fullScriptText: string;
    segments: StorySegment[];
  }) => void;
}

export function VoiceToVideoModal({
  isOpen,
  languageRegion,
  onClose,
  onCompleteStory,
}: VoiceToVideoModalProps) {
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [seconds, setSeconds] = useState<number>(0);
  const [liveHintText, setLiveHintText] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number>(0);
  const liveTranscriptRef = useRef<string>('');
  const speechRecRef = useRef<{ stop?: () => void } | null>(null);

  useEffect(() => {
    return () => {
      window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      try {
        speechRecRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
  }, []);

  if (!isOpen) return null;

  const stopRecordingAndProcess = () => {
    window.clearInterval(timerRef.current);
    setIsRecording(false);
    try {
      speechRecRef.current?.stop?.();
    } catch {
      // ignore
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startRecording = async () => {
    setErrorMsg(null);
    setLiveHintText('');
    liveTranscriptRef.current = '';

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      // Optional browser live caption preview
      try {
        const w = window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
            start: () => void;
            stop: () => void;
          };
        };
        const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
        if (SR) {
          const rec = new SR();
          rec.lang = 'bn-BD';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let joined = '';
            for (let i = 0; i < ev.results.length; i++) {
              joined += `${ev.results[i][0]?.transcript || ''} `;
            }
            liveTranscriptRef.current = joined.trim();
            setLiveHintText(joined.trim());
          };
          rec.start();
          speechRecRef.current = rec;
        }
      } catch {
        // fallback cleanly to Gemini 3.5 Transcribe
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        void (async () => {
          setIsProcessing(true);
          try {
            const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
            const ab = await blob.arrayBuffer();
            const bytes = new Uint8Array(ab);
            let bin = '';
            for (let i = 0; i < bytes.length; i += 0x8000) {
              bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            }
            const audioBase64 = btoa(bin);

            const res = await fetch('/api/ai/transcribe-story', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: blob.type || 'audio/webm',
                browserTranscript: liveTranscriptRef.current,
                languageRegion,
              }),
            });
            const data = (await res.json()) as {
              transcript?: string;
              title?: string;
              caption?: string;
              hashtags?: string[] | string;
              fullScriptText?: string;
              segments?: StorySegment[];
              error?: string;
            };
            if (!res.ok || !data.fullScriptText) {
              throw new Error(data.error || 'অডিও থেকে গল্প তৈরি করা যায়নি।');
            }

            const hashtagsStr = Array.isArray(data.hashtags)
              ? data.hashtags.join(' ')
              : data.hashtags || '#EntireCreator #BanglaGolpo #ViralVideo';

            onCompleteStory({
              transcript: data.transcript || liveTranscriptRef.current,
              title: data.title || 'আপনার বলা গল্প থেকে তৈরি ভিডিও',
              caption: data.caption || '',
              hashtags: hashtagsStr,
              fullScriptText: data.fullScriptText,
              segments: (data.segments || []).map((s, idx) => ({
                index: idx,
                phase: s.phase || 'story',
                emotionId: (s as unknown as { emotion?: StorySegment['emotionId'] }).emotion || s.emotionId || 'sad',
                sceneIndex: typeof s.sceneIndex === 'number' ? s.sceneIndex : idx % 10,
                text: s.text,
              })),
            });
            onClose();
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'মাইক প্রসেসিং ব্যর্থ হয়েছে।');
          } finally {
            setIsProcessing(false);
          }
        })();
      };

      recorder.start();
      setSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg('মাইক্রোফোন পারমিশন পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক Allow করুন।');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="গল্প বললেই ভিডিও"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold text-slate-900">
              🗣️ গল্প বললেই ভিডিও তৈরি হবে
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              কিছু টাইপ করা লাগবে না! মাইক বাটনে চাপ দিয়ে শুধু মুখে বলুন — যেমন:{' '}
              <strong>&quot;একটা ছেলে ছিল, সে রিকশা চালাইতো...&quot;</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (isRecording) stopRecordingAndProcess();
              onClose();
            }}
            aria-label="বন্ধ করুন"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-[#F8FAFC] py-8 px-4">
          {isProcessing ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <Loader2 className="h-12 w-12 animate-spin text-emerald-600" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-900">
                AI আপনার কথা শুনে স্ক্রিপ্ট, ভয়েস ও ভিডিও সাজাচ্ছে...
              </p>
            </div>
          ) : isRecording ? (
            <div className="flex flex-col items-center gap-4 text-center">
              <button
                type="button"
                onClick={stopRecordingAndProcess}
                className="flex h-24 w-24 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-600/30 transition-transform hover:scale-105"
              >
                <Square className="h-9 w-9 fill-current" aria-hidden="true" />
              </button>
              <div>
                <p className="font-mono-num text-lg font-extrabold text-rose-600">
                  ● রেকর্ডিং চলছে... {seconds}s
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  বলা শেষ হলে লাল বাটনে চাপ দিন — সাথে সাথে ভিডিও তৈরি হয়ে যাবে
                </p>
              </div>
              {liveHintText && (
                <p className="max-w-sm rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                  &quot;{liveHintText}&quot;
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-4 text-center">
              <button
                type="button"
                onClick={startRecording}
                className="flex h-24 w-24 items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-600/30 transition-transform hover:scale-105"
              >
                <Mic className="h-10 w-10" aria-hidden="true" />
              </button>
              <div>
                <p className="text-sm font-extrabold text-slate-900">
                  বড় মাইকে চাপ দিয়ে গল্প বলা শুরু করুন
                </p>
                <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-700">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  স্ক্রিপ্ট + ভয়েস + অ্যানিমেটেড ভিডিও অটোমেটিক তৈরি হবে
                </p>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <p className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900">
            {errorMsg}
          </p>
        )}
      </div>
    </div>
  );
}
