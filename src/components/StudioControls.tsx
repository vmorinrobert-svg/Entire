import { RotateCcw, Sparkles, User, UserRound } from 'lucide-react';
import type { EmotionId, VoiceGender, VoiceSettings } from '../types/voice';
import { EMOTION_PROFILES, SELECTABLE_EMOTIONS } from '../utils/emotionEngine';

interface StudioControlsProps {
  settings: VoiceSettings;
  availableBanglaVoicesCount: number;
  onToggleAutoDetect: () => void;
  onSelectManualEmotion: (emotion: EmotionId) => void;
  onSelectGender: (gender: VoiceGender) => void;
  onChangeSpeed: (speed: number) => void;
  onChangePitch: (pitch: number) => void;
  onChangeVolume: (volume: number) => void;
  onResetSliders: () => void;
}

export function StudioControls({
  settings,
  availableBanglaVoicesCount,
  onToggleAutoDetect,
  onSelectManualEmotion,
  onSelectGender,
  onChangeSpeed,
  onChangePitch,
  onChangeVolume,
  onResetSliders,
}: StudioControlsProps) {
  return (
    <div className="space-y-6">
      <section id="emotions" className="studio-card p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-50">
              ইমোশন কন্ট্রোল
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">
              অটো মোডে প্রতিটি বাক্যের ভাব বুঝে ভয়েস বদলাবে
            </p>
          </div>

          <button
            type="button"
            onClick={onToggleAutoDetect}
            aria-pressed={settings.autoDetect}
            className={`min-h-[42px] shrink-0 px-3.5 py-2 text-xs sm:text-sm ${
              settings.autoDetect
                ? 'btn-studio-primary'
                : 'btn-studio-secondary text-slate-300'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{settings.autoDetect ? 'Auto Detect ON' : 'Auto Detect OFF'}</span>
          </button>
        </div>

        <div className="mt-5 border-t border-white/[0.07] pt-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
            <span>ম্যানুয়াল ইমোশন সিলেক্ট করুন</span>
            <span className="font-medium text-slate-300">
              {settings.autoDetect ? 'অটো ডিটেকশন চালু আছে' : 'ম্যানুয়াল মোড সক্রিয়'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
            {SELECTABLE_EMOTIONS.map((emotionId) => {
              const profile = EMOTION_PROFILES[emotionId];
              const isSelected = !settings.autoDetect && settings.manualEmotion === emotionId;

              return (
                <button
                  key={emotionId}
                  type="button"
                  onClick={() => onSelectManualEmotion(emotionId)}
                  aria-pressed={isSelected}
                  className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 ${
                    isSelected
                      ? `${profile.borderClass} ${profile.surfaceClass} text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]`
                      : 'border-white/[0.08] bg-[#0B0E14] text-slate-300 hover:border-white/[0.2] hover:bg-[#161B26] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate text-sm font-semibold">
                    <span className="text-base" aria-hidden="true">
                      {profile.emoji}
                    </span>
                    <span className="truncate">{profile.label}</span>
                  </span>
                  <span className="font-mono-num shrink-0 text-xs text-slate-400">
                    {profile.speed}x
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="studio-card p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-50">
              ভয়েস ও সাউন্ড সেটিংস
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Bangla (bn-BD)
              {availableBanglaVoicesCount > 0
                ? ` · ${availableBanglaVoicesCount}টি বাংলা ভয়েস পাওয়া গেছে`
                : ' · স্টুডিও হিউম্যান ভয়েস সক্রিয়'}
            </p>
          </div>
          <button
            type="button"
            onClick={onResetSliders}
            className="btn-studio-secondary min-h-[38px] px-3 py-1.5 text-xs text-slate-300"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>রিসেট</span>
          </button>
        </div>

        <div
          role="group"
          aria-label="ভয়েস নির্বাচন"
          className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-white/[0.07] bg-[#090B0F] p-1.5"
        >
          <button
            type="button"
            onClick={() => onSelectGender('male')}
            aria-pressed={settings.gender === 'male'}
            className={`min-h-[46px] rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
              settings.gender === 'male'
                ? 'btn-studio-primary rounded-lg'
                : 'inline-flex items-center justify-center gap-2 whitespace-nowrap text-slate-300 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <User className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Male Voice</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectGender('female')}
            aria-pressed={settings.gender === 'female'}
            className={`min-h-[46px] rounded-lg px-3 py-2 text-sm font-semibold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-emerald-400 ${
              settings.gender === 'female'
                ? 'btn-studio-primary rounded-lg'
                : 'inline-flex items-center justify-center gap-2 whitespace-nowrap text-slate-300 hover:bg-white/[0.05] hover:text-white'
            }`}
          >
            <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Female Voice</span>
          </button>
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <label htmlFor="speed-slider" className="font-medium text-slate-200">
                Speed (কথার গতি)
              </label>
              <span className="font-mono-num text-sm font-semibold text-emerald-400">
                {settings.speed.toFixed(2)}x
              </span>
            </div>
            <input
              id="speed-slider"
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={settings.speed}
              onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
              className="studio-slider"
            />
            <div className="font-mono-num mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>0.5x ধীরে</span>
              <span>1.0x স্বাভাবিক</span>
              <span>2.0x দ্রুত</span>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <label htmlFor="pitch-slider" className="font-medium text-slate-200">
                Pitch (কণ্ঠের সুর)
              </label>
              <span className="font-mono-num text-sm font-semibold text-emerald-400">
                {settings.pitch.toFixed(2)}
              </span>
            </div>
            <input
              id="pitch-slider"
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={settings.pitch}
              onChange={(e) => onChangePitch(parseFloat(e.target.value))}
              className="studio-slider"
            />
            <div className="font-mono-num mt-1.5 flex justify-between text-[11px] text-slate-500">
              <span>0.5 মোটা</span>
              <span>1.0 স্বাভাবিক</span>
              <span>2.0 চিকন</span>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <label htmlFor="volume-slider" className="font-medium text-slate-200">
                Volume (সাউন্ড লেভেল)
              </label>
              <span className="font-mono-num text-sm font-semibold text-emerald-400">
                {Math.round(settings.volume * 100)}%
              </span>
            </div>
            <input
              id="volume-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.volume}
              onChange={(e) => onChangeVolume(parseFloat(e.target.value))}
              className="studio-slider"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
