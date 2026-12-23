import { Globe2 } from 'lucide-react';
import {
  getLanguageRegionOption,
  LANGUAGE_REGION_OPTIONS,
} from '../utils/regionLanguageData';

interface LanguageRegionPickerProps {
  value: string;
  onChange: (regionId: string) => void;
  compact?: boolean;
}

export function LanguageRegionPicker({
  value,
  onChange,
  compact = false,
}: LanguageRegionPickerProps) {
  const current = getLanguageRegionOption(value);
  const bdRegions = LANGUAGE_REGION_OPTIONS.filter((o) => o.group === 'bangladesh');
  const globalLangs = LANGUAGE_REGION_OPTIONS.filter((o) => o.group === 'global');

  return (
    <div
      className={`rounded-xl border border-emerald-200 bg-emerald-50/45 ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white">
            <Globe2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-extrabold text-slate-900 sm:text-base">
              🌍 ভাষা বেছে নাও (বাংলাদেশের আঞ্চলিক + বিদেশের সব ভাষা)
            </p>
            <p className="text-xs text-slate-600">
              বর্তমান নির্বাচন:{' '}
              <strong className="font-semibold text-emerald-700">
                {current.flag} {current.labelBn}
              </strong>
            </p>
          </div>
        </div>

        <select
          aria-label="ভাষা বেছে নাও"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="studio-input min-h-[44px] w-full bg-white text-sm font-semibold text-slate-900 sm:w-72"
        >
          <optgroup label="🇧🇩 বাংলাদেশের সব অঞ্চলের ভাষা (৯টি)">
            {bdRegions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.flag} {item.labelBn}
              </option>
            ))}
          </optgroup>
          <optgroup label="🌍 বিদেশের সব জনপ্রিয় ভাষা (১৪টি দেশ)">
            {globalLangs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.flag} {item.labelBn}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      {!compact && (
        <div className="mt-3 space-y-2 border-t border-emerald-200/70 pt-3">
          <div>
            <span className="mr-2 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              বাংলাদেশ:
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {bdRegions.map((item) => {
                const active = item.id === value;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChange(item.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    {item.labelBn.replace(' (স্ট্যান্ডার্ড)', '')}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mr-2 text-[11px] font-bold tracking-wide text-slate-500 uppercase">
              বিদেশ:
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {globalLangs.map((item) => {
                const active = item.id === value;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChange(item.id)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50'
                    }`}
                  >
                    {item.flag} {item.labelBn.split(' ')[0]}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
