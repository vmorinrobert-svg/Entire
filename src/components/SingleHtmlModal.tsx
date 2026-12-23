import { Check, Copy, Download, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { generateStandaloneHtml } from '../utils/singleFileHtmlGenerator';

interface SingleHtmlModalProps {
  isOpen: boolean;
  apiKey: string;
  onClose: () => void;
}

export function SingleHtmlModal({ isOpen, apiKey, onClose }: SingleHtmlModalProps) {
  const [copied, setCopied] = useState(false);

  const htmlSource = useMemo(() => {
    if (!isOpen) return '';
    return generateStandaloneHtml(apiKey);
  }, [isOpen, apiKey]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(htmlSource);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = htmlSource;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([htmlSource], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'bangla-voice-maker.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="html-export-title"
    >
      <div className="studio-card flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden border-slate-200 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
          <div>
            <h2 id="html-export-title" className="font-display text-lg font-bold text-slate-900">
              এক ফাইল HTML কোড (Copy &amp; Run)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              এই পুরো কোডটি একটি <code className="font-mono-num font-semibold text-emerald-700">.html</code> ফাইলে সেভ করলেই মোবাইল বা কম্পিউটারে সরাসরি চলবে।
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="btn-studio-secondary h-10 w-10 rounded-lg p-0 text-slate-500 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-[#F8FAFC] px-5 py-3.5">
          <button
            type="button"
            onClick={handleDownload}
            className="btn-studio-primary min-h-[44px] px-5 py-2.5 text-sm"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>bangla-voice-maker.html ডাউনলোড করুন</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="btn-studio-secondary min-h-[44px] px-4 py-2.5 text-sm"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span className="text-emerald-700">কোড কপি হয়েছে!</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>পুরো HTML কপি করুন</span>
              </>
            )}
          </button>
        </div>

        <div className="overflow-auto p-5">
          <pre className="font-mono-num max-h-[46vh] overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-4 text-xs leading-relaxed text-slate-200">
            <code>{htmlSource}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
