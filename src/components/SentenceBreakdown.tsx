import { Volume2 } from 'lucide-react';
import type { AnalyzedSentence } from '../types/voice';

interface SentenceBreakdownProps {
  sentences: AnalyzedSentence[];
  activeSentenceIndex: number;
  isPlaying: boolean;
  onPlaySingleSentence: (sentence: AnalyzedSentence) => void;
}

export function SentenceBreakdown({
  sentences,
  activeSentenceIndex,
  isPlaying,
  onPlaySingleSentence,
}: SentenceBreakdownProps) {
  return (
    <section className="studio-card p-5 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.07] pb-3.5">
        <h2 className="font-display text-lg font-bold tracking-tight text-slate-50">
          বাক্য অনুযায়ী ধরা পড়া ইমোশন
        </h2>
        <span className="text-xs text-slate-400">
          যেকোনো বাক্যে চাপ দিলে শুধু সেই বাক্যটি শুনতে পারবেন
        </span>
      </div>

      {sentences.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-white/[0.12] bg-[#0B0E14] px-5 py-8 text-center">
          <p className="text-base font-medium text-slate-300">
            এখনো কোনো বাক্য লেখা হয়নি
          </p>
          <p className="mt-1 text-sm text-slate-500">
            উপরের টেক্সট বক্সে বাংলা বা বাংলিশ লিখুন, অথবা যেকোনো প্রিসেট বাটনে চাপ দিন।
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-2.5">
          {sentences.map((sentence) => {
            const isSpeakingThis = isPlaying && activeSentenceIndex === sentence.index;
            const { emotion } = sentence;

            return (
              <button
                key={`${sentence.index}-${sentence.text.slice(0, 18)}`}
                type="button"
                onClick={() => onPlaySingleSentence(sentence)}
                className={`group block w-full rounded-xl border p-4 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                  isSpeakingThis
                    ? 'border-emerald-500/80 bg-emerald-500/[0.09] shadow-[inset_0_1px_0_rgba(16,185,129,0.2)]'
                    : 'border-white/[0.07] bg-[#0B0E14] hover:border-white/[0.18] hover:bg-[#151A24]'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-mono-num text-xs font-semibold text-slate-500">
                      {String(sentence.index + 1).padStart(2, '0')}.
                    </span>
                    <span className="text-base leading-none" aria-hidden="true">
                      {emotion.emoji}
                    </span>
                    <span className={`font-bold ${emotion.accentClass}`}>
                      {emotion.label}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-300">{emotion.banglaLabel}</span>
                    {sentence.matchedKeyword && (
                      <>
                        <span className="text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-slate-400">
                          শব্দ: &ldquo;{sentence.matchedKeyword}&rdquo;
                        </span>
                      </>
                    )}
                  </div>

                  <div className="font-mono-num flex items-center gap-2 text-xs text-slate-400">
                    <span>{sentence.effectiveSpeed.toFixed(2)}x</span>
                    <span aria-hidden="true">/</span>
                    <span>P {sentence.effectivePitch.toFixed(2)}</span>
                    {isSpeakingThis ? (
                      <span
                        className="ml-1 inline-flex h-4 items-end gap-0.5"
                        aria-label="ভয়েস চলছে"
                      >
                        <span className="audio-bar h-3.5 w-0.5 rounded-full bg-emerald-400" />
                        <span
                          className="audio-bar h-3.5 w-0.5 rounded-full bg-emerald-400"
                          style={{ animationDelay: '150ms' }}
                        />
                        <span
                          className="audio-bar h-3.5 w-0.5 rounded-full bg-emerald-400"
                          style={{ animationDelay: '300ms' }}
                        />
                      </span>
                    ) : (
                      <Volume2
                        className="ml-1 h-4 w-4 text-slate-500 transition-colors group-hover:text-emerald-400"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>

                <p className="text-base leading-relaxed text-slate-100 sm:text-[17px]">
                  {sentence.text}
                </p>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
