import { FileCode2 } from 'lucide-react';

export type StudioWorkspaceTab =
  | 'voice'
  | 'video'
  | 'specialty'
  | 'creative'
  | 'dashboard'
  | 'orders'
  | 'publish'
  | 'all';

interface HeaderProps {
  onOpenHtmlExport: () => void;
  activeTab?: StudioWorkspaceTab;
  onSelectTab?: (tab: StudioWorkspaceTab) => void;
  onOpenVideoBazar?: () => void;
}

const HEADER_LINKS: Array<{ tab: StudioWorkspaceTab; label: string }> = [
  { tab: 'voice', label: 'ভয়েস স্টুডিও' },
  { tab: 'video', label: 'ভিডিও মেকার' },
  { tab: 'specialty', label: 'বিশেষ ক্যাটাগরি' },
  { tab: 'creative', label: 'ভাইরাল ও নাটক' },
  { tab: 'dashboard', label: 'আমার ড্যাশবোর্ড' },
  { tab: 'orders', label: 'ক্লায়েন্ট অর্ডার' },
  { tab: 'publish', label: '৩-প্ল্যাটফর্ম পোস্ট' },
];

export function Header({
  onOpenHtmlExport,
  activeTab = 'voice',
  onSelectTab,
  onOpenVideoBazar,
}: HeaderProps) {
  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    tab: StudioWorkspaceTab
  ) => {
    if (!onSelectTab) return;
    e.preventDefault();
    onSelectTab(tab);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/85 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1220px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <a
          href="#studio-top"
          onClick={(e) => handleNavClick(e, 'voice')}
          className="font-display shrink-0 whitespace-nowrap text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl"
        >
          Entire <span className="text-emerald-600">Creator</span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-4 text-[13px] font-medium text-slate-600 lg:flex xl:gap-5 xl:text-sm"
        >
          {HEADER_LINKS.map((item) => {
            const isActive = activeTab === item.tab;
            return (
              <a
                key={item.tab}
                href={`#${item.tab}`}
                onClick={(e) => handleNavClick(e, item.tab)}
                aria-current={isActive ? 'page' : undefined}
                className={`shrink-0 whitespace-nowrap underline-offset-8 transition-colors ${
                  isActive
                    ? 'font-semibold text-emerald-700 underline decoration-emerald-600 decoration-2'
                    : 'hover:text-slate-950 hover:underline'
                }`}
              >
                {item.label}
              </a>
            );
          })}
          <a
            href="/video-bazar.html"
            onClick={(e) => {
              if (!onOpenVideoBazar) return;
              e.preventDefault();
              onOpenVideoBazar();
            }}
            className="shrink-0 whitespace-nowrap underline-offset-8 transition-colors hover:text-slate-950 hover:underline"
          >
            ভিডিও বাজার
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onOpenHtmlExport}
            className="btn-studio-secondary min-h-[40px] border-emerald-200 bg-emerald-50/70 px-4 py-2 text-xs text-emerald-800 hover:border-emerald-300 hover:bg-emerald-100/70 sm:text-sm"
          >
            <FileCode2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>এক ফাইল HTML</span>
          </button>
        </div>
      </div>
    </header>
  );
}
