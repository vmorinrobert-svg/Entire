import { Baby, Music, RotateCcw, Sparkles, User, UserCheck, UserRound } from 'lucide-react';
import type {
  EmotionId,
  StudioMusicMood,
  VoiceCharacterRole,
  VoiceGender,
  VoiceSettings,
} from '../types/voice';
import { EMOTION_PROFILES, SELECTABLE_EMOTIONS } from '../utils/emotionEngine';

interface StudioControlsProps {
  settings: VoiceSettings;
  voiceRole: VoiceCharacterRole;
  musicMood: StudioMusicMood;
  availableBanglaVoicesCount: number;
  onToggleAutoDetect: () => void;
  onSelectManualEmotion: (emotion: EmotionId) => void;
  onSelectGender: (gender: VoiceGender) => void;
  onSelectVoiceRole: (role: VoiceCharacterRole) => void;
  onSelectMusicMood: (mood: StudioMusicMood) => void;
  onChangeSpeed: (speed: number) => void;
  onChangePitch: (pitch: number) => void;
  onChangeVolume: (volume: number) => void;
  onResetSliders: () => void;
}

const VOICE_ROLE_OPTIONS: Array<{
  id: VoiceCharacterRole;
  label: string;
  sub: string;
  icon: typeof User;
}> = [
  { id: 'male', label: 'ছেলে', sub: 'Male', icon: User },
  { id: 'female', label: 'মেয়ে', sub: 'Female', icon: UserRound },
  { id: 'child', label: 'বাচ্চা', sub: 'Child', icon: Baby },
  { id: 'elder', label: 'বুড়া মানুষ', sub: 'Elder', icon: UserCheck },
];

const MUSIC_MOOD_OPTIONS: Array<{ id: StudioMusicMood; label: string }> = [
  { id: 'ambient', label: '✨ স্বাভাবিক' },
  { id: 'cry', label: '😢 কান্নার' },
  { id: 'horror', label: '👻 ভয়ের' },
  { id: 'funny', label: '😂 মজার' },
  { id: 'none', label: '🔇 বন্ধ' },
];

export function StudioControls({
  settings,
  voiceRole,
  musicMood,
  availableBanglaVoicesCount,
  onToggleAutoDetect,
  onSelectManualEmotion,
  onSelectGender,
  onSelectVoiceRole,
  onSelectMusicMood,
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
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
              ইমোশন কন্ট্রোল
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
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
                : 'btn-studio-secondary text-slate-700'
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{settings.autoDetect ? 'Auto Detect ON' : 'Auto Detect OFF'}</span>
          </button>
        </div>

        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
            <span>ম্যানুয়াল ইমোশন সিলেক্ট করুন</span>
            <span className="font-semibold text-slate-700">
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
                  className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                    isSelected
                      ? `${profile.borderClass} ${profile.surfaceClass} text-slate-950 shadow-xs`
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:border-slate-300 hover:bg-slate-100/70 hover:text-slate-950'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate text-sm font-semibold">
                    <span className="text-base" aria-hidden="true">
                      {profile.emoji}
                    </span>
                    <span className="truncate">{profile.label}</span>
                  </span>
                  <span className="font-mono-num shrink-0 text-xs text-slate-500">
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
            <h2 className="font-display text-lg font-bold tracking-tight text-slate-900">
              🎙️ ভয়েস বেছে নাও ও সাউন্ড সেটিংস
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ছেলে / মেয়ে / বাচ্চা / বুড়া মানুষ
              {availableBanglaVoicesCount > 0
                ? ` · ${availableBanglaVoicesCount}টি বাংলা ভয়েস`
                : ' · স্টুডিও হিউম্যান ভয়েস'}
            </p>
          </div>
          <button
            type="button"
            onClick={onResetSliders}
            className="btn-studio-secondary min-h-[38px] px-3 py-1.5 text-xs text-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>রিসেট</span>
          </button>
        </div>

        {/* 4 Voice Character Roles */}
        <div
          role="group"
          aria-label="ভয়েস বেছে নাও"
          className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-1.5 sm:grid-cols-4 lg:grid-cols-2"
        >
          {VOICE_ROLE_OPTIONS.map((roleOpt) => {
            const Icon = roleOpt.icon;
            const active = voiceRole === roleOpt.id;
            return (
              <button
                key={roleOpt.id}
                type="button"
                onClick={() => {
                  onSelectVoiceRole(roleOpt.id);
                  onSelectGender(
                    roleOpt.id === 'female' || roleOpt.id === 'child' ? 'female' : 'male'
                  );
                }}
                aria-pressed={active}
                className={`min-h-[46px] rounded-lg px-3 py-2 text-xs font-bold transition-all duration-150 focus-visible:outline-2 focus-visible:outline-emerald-600 sm:text-sm ${
                  active
                    ? 'btn-studio-primary rounded-lg'
                    : 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-slate-700 hover:bg-white hover:text-slate-950'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{roleOpt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Background Music Mood Selector */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Music className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            <span>পিছনের মিউজিক (কান্না / ভয় / মজার)</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {MUSIC_MOOD_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMusicMood(m.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  musicMood === m.id
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 space-y-5">
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <label htmlFor="speed-slider" className="font-medium text-slate-700">
                Speed (কথার গতি)
              </label>
              <span className="font-mono-num text-sm font-bold text-emerald-700">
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
              <label htmlFor="pitch-slider" className="font-medium text-slate-700">
                Pitch (কণ্ঠের সুর)
              </label>
              <span className="font-mono-num text-sm font-bold text-emerald-700">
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
              <label htmlFor="volume-slider" className="font-medium text-slate-700">
                Volume (সাউন্ড লেভেল)
              </label>
              <span className="font-mono-num text-sm font-bold text-emerald-700">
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
