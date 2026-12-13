import { Download, Info, Trash2, X } from 'lucide-react';
import type { StudyMaterial } from '../types/material';

interface SavedDrawerProps {
  isOpen: boolean;
  savedMaterials: StudyMaterial[];
  onClose: () => void;
  onOpenMaterial: (material: StudyMaterial) => void;
  onOneClickDownload: (material: StudyMaterial) => void;
  onRemoveSaved: (materialId: string) => void;
  onClearAll: () => void;
}

export function SavedDrawer({
  isOpen,
  savedMaterials,
  onClose,
  onOpenMaterial,
  onOneClickDownload,
  onRemoveSaved,
  onClearAll,
}: SavedDrawerProps) {
  if (!isOpen) return null;

  const handleExportList = () => {
    const lines = [
      'JEESTUDIO — SAVED STUDY READING LIST (NO SIGNUP)',
      '='.repeat(56),
      ...savedMaterials.map(
        (m, idx) =>
          `${idx + 1}. ${m.title} — ${m.author} (${m.subject})\n   Mirror: ${m.driveUrl || m.mirrors[0]?.url || ''}`,
      ),
    ].join('\n\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jeestudio-saved-list.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-zinc-950/55 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Saved study materials"
        className="flex h-full w-full max-w-md flex-col border-l border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-center justify-between border-b border-zinc-200 px-6 py-4 dark:border-zinc-800">
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Saved Reading List
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Stored locally in your browser · No account required
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved reading list"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {savedMaterials.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Your reading list is empty
              </p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                Bookmark any JEE textbook, uploaded PDF, Drive link, or formula sheet to keep quick
                download links handy across sessions.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {savedMaterials.map((item) => {
                const isPdf = Boolean(item.isUploadedPdf && item.downloadUrl);
                const rawHref = isPdf
                  ? item.downloadUrl!
                  : item.driveUrl || item.mirrors[0]?.url || '';
                const href =
                  rawHref.startsWith('/api/') ||
                  rawHref.startsWith('https://') ||
                  rawHref.startsWith('http://')
                    ? rawHref
                    : '#';
                return (
                  <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          {item.subject} · {item.examLevel}
                        </p>
                        <h3 className="mt-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.title}
                        </h3>
                        <p className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                          {item.author}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveSaved(item.id)}
                        aria-label={`Remove ${item.title} from saved list`}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-[#DC2626] shrink-0 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                      >
                        <Trash2 aria-hidden="true" className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center gap-2">
                      <a
                        href={href}
                        download={isPdf ? '' : undefined}
                        target={isPdf ? undefined : '_blank'}
                        rel={isPdf ? undefined : 'noopener noreferrer'}
                        onClick={() => onOneClickDownload(item)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#C2410C] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                      >
                        <Download aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>{isPdf ? 'Download PDF' : 'Download Now'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenMaterial(item);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Info aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Mirrors</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {savedMaterials.length > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={handleExportList}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Export List (.txt)</span>
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Clear All
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
