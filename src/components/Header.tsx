import { FileCode2 } from 'lucide-react';

interface HeaderProps {
  onOpenHtmlExport: () => void;
}

export function Header({ onOpenHtmlExport }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#090B0F]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
        <a
          href="#studio"
          className="font-display shrink-0 whitespace-nowrap text-lg font-extrabold tracking-tight text-slate-50 sm:text-xl"
        >
          Entire <span className="text-emerald-400">Creator</span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 text-sm font-medium text-slate-400 md:flex"
        >
          <a
            href="#studio"
            className="shrink-0 whitespace-nowrap underline-offset-8 transition-colors hover:text-slate-100 hover:underline"
          >
            ভয়েস স্টুডিও
          </a>
          <a
            href="#presets"
            className="shrink-0 whitespace-nowrap underline-offset-8 transition-colors hover:text-slate-100 hover:underline"
          >
            প্রিসেট
          </a>
          <a
            href="#step-2-video"
            className="shrink-0 whitespace-nowrap underline-offset-8 transition-colors hover:text-slate-100 hover:underline"
          >
            ভিডিও মেকার
          </a>
          <a
            href="#dashboard-analytics"
            className="shrink-0 whitespace-nowrap underline-offset-8 transition-colors hover:text-slate-100 hover:underline"
          >
            ড্যাশবোর্ড
          </a>
          <a
            href="#multi-platform-post"
            className="shrink-0 whitespace-nowrap underline-offset-8 transition-colors hover:text-slate-100 hover:underline"
          >
            ৩-প্ল্যাটফর্ম পোস্ট
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenHtmlExport}
            className="btn-studio-secondary min-h-[40px] border-emerald-500/35 bg-emerald-500/[0.11] px-4 py-2 text-xs text-emerald-200 hover:border-emerald-400/55 hover:bg-emerald-500/[0.18] sm:text-sm"
          >
            <FileCode2 className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>এক ফাইল HTML</span>
          </button>
        </div>
      </div>
    </header>
  );
}
