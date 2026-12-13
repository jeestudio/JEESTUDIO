import { useState } from 'react';
import { Bookmark, Download, Info } from 'lucide-react';
import type { StudyMaterial } from '../types/material';

interface MaterialCardProps {
  material: StudyMaterial;
  isSaved: boolean;
  onOpenMaterial: (material: StudyMaterial) => void;
  onToggleSave: (materialId: string) => void;
  onOneClickDownload: (material: StudyMaterial) => void;
}

export function MaterialCard({
  material,
  isSaved,
  onOpenMaterial,
  onToggleSave,
  onOneClickDownload,
}: MaterialCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(material.coverImage) && !imgFailed;
  const downloadCount = material.downloadCount ?? 0;

  const rawPrimaryHref =
    material.isUploadedPdf && material.downloadUrl
      ? material.downloadUrl
      : material.driveUrl || material.mirrors[0]?.url || '';
  const primaryHref =
    rawPrimaryHref.startsWith('/api/') ||
    rawPrimaryHref.startsWith('https://') ||
    rawPrimaryHref.startsWith('http://')
      ? rawPrimaryHref
      : '#';
  const isPdfDownload = Boolean(material.isUploadedPdf && material.downloadUrl);
  const primaryLabel = isPdfDownload
    ? 'Download PDF'
    : material.sourceKind === 'drive'
      ? 'Download Drive'
      : 'Download Now';

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#EA580C]/60 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-[#FB923C]/50">
      {/* Uniform Cover Container (3:4 academic book proportions) */}
      <div className="relative aspect-[3/4] w-full overflow-hidden border-b border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-800">
        {showImage ? (
          <img
            src={material.coverImage}
            alt={`${material.title} cover artwork`}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col justify-between p-5 text-white"
            style={{ backgroundColor: material.accentHex }}
          >
            <div className="flex items-start justify-between gap-2 border-b border-white/20 pb-3">
              <span className="font-mono text-[11px] font-medium tracking-wide text-white/85 uppercase">
                {material.subject}
              </span>
              <span className="font-mono text-[11px] text-white/75 tabular-nums">
                {material.edition}
              </span>
            </div>

            {/* Clean Geometric Subject Linework SVG */}
            <div className="my-auto flex items-center justify-center py-4 opacity-90">
              {material.subject === 'Physics' && (
                <svg viewBox="0 0 120 80" className="h-24 w-36 text-white/80" fill="none">
                  <ellipse cx="60" cy="40" rx="46" ry="18" stroke="currentColor" strokeWidth="1.25" />
                  <ellipse
                    cx="60"
                    cy="40"
                    rx="46"
                    ry="18"
                    transform="rotate(35 60 40)"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeDasharray="3 3"
                  />
                  <circle cx="60" cy="40" r="5" fill="currentColor" />
                </svg>
              )}
              {material.subject === 'Chemistry' && (
                <svg viewBox="0 0 120 80" className="h-24 w-36 text-white/80" fill="none">
                  <polygon
                    points="60,12 84,26 84,54 60,68 36,54 36,26"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                  <circle cx="60" cy="40" r="14" stroke="currentColor" strokeWidth="1.1" strokeDasharray="3 3" />
                  <line x1="84" y1="26" x2="104" y2="16" stroke="currentColor" strokeWidth="1.2" />
                  <line x1="36" y1="54" x2="16" y2="64" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              )}
              {material.subject === 'Mathematics' && (
                <svg viewBox="0 0 120 80" className="h-24 w-36 text-white/80" fill="none">
                  <line x1="12" y1="64" x2="108" y2="64" stroke="currentColor" strokeWidth="1" />
                  <line x1="28" y1="10" x2="28" y2="72" stroke="currentColor" strokeWidth="1" />
                  <path d="M 32 62 Q 62 12 102 22" stroke="currentColor" strokeWidth="1.6" />
                  <line x1="20" y1="54" x2="96" y2="16" stroke="currentColor" strokeWidth="1" strokeDasharray="3 3" />
                </svg>
              )}
              {material.subject === 'PYQ Archive' && (
                <svg viewBox="0 0 120 80" className="h-24 w-36 text-white/80" fill="none">
                  <rect x="24" y="14" width="72" height="52" rx="3" stroke="currentColor" strokeWidth="1.3" />
                  <line x1="36" y1="28" x2="84" y2="28" stroke="currentColor" strokeWidth="1.5" />
                  <line x1="36" y1="40" x2="76" y2="40" stroke="currentColor" strokeWidth="1.2" />
                  <line x1="36" y1="52" x2="66" y2="52" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              )}
            </div>

            <div className="border-t border-white/20 pt-3">
              <p className="line-clamp-2 text-base font-bold leading-snug text-white">
                {material.title}
              </p>
              <p className="mt-1 truncate text-xs text-white/80">{material.author}</p>
            </div>
          </div>
        )}
      </div>

      {/* Card Body: Clean unboxed metadata + title + 1-click actions */}
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <span>{material.subject}</span>
            <span aria-hidden="true">·</span>
            <span>{material.examLevel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{material.fileSize}</span>
            {downloadCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#C2410C] tabular-nums dark:text-[#FB923C]">
                  {downloadCount} {downloadCount === 1 ? 'download' : 'downloads'}
                </span>
              </>
            )}
          </div>

          <h3 className="mt-2 line-clamp-2 text-base font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
            <button
              type="button"
              onClick={() => onOpenMaterial(material)}
              className="text-left transition-colors hover:text-[#C2410C] dark:hover:text-[#FB923C]"
            >
              {material.title}
            </button>
          </h3>
          <p className="mt-1 truncate text-xs font-medium text-zinc-600 dark:text-zinc-400">
            {material.author}
          </p>
          <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            {material.summary}
          </p>
        </div>

        <div className="mt-5 flex items-center gap-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <a
            href={primaryHref}
            download={isPdfDownload ? '' : undefined}
            target={isPdfDownload ? undefined : '_blank'}
            rel={isPdfDownload ? undefined : 'noopener noreferrer'}
            onClick={() => onOneClickDownload(material)}
            aria-label={`Download ${material.title} in one click`}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#C2410C] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
          >
            <Download aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>{primaryLabel}</span>
          </a>

          <button
            type="button"
            onClick={() => onOpenMaterial(material)}
            aria-label={`Details and mirrors for ${material.title}`}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-900 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <Info aria-hidden="true" className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onToggleSave(material.id)}
            aria-label={
              isSaved
                ? `Remove ${material.title} from saved list`
                : `Save ${material.title} to reading list`
            }
            aria-pressed={isSaved}
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border text-xs font-semibold transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
              isSaved
                ? 'border-[#EA580C] bg-[#EA580C]/10 text-[#C2410C] dark:border-[#FB923C] dark:bg-[#FB923C]/15 dark:text-[#FB923C]'
                : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
            }`}
          >
            <Bookmark
              aria-hidden="true"
              className={`h-4 w-4 ${
                isSaved ? 'fill-[#C2410C] text-[#C2410C] dark:fill-[#FB923C] dark:text-[#FB923C]' : ''
              }`}
            />
          </button>
        </div>
      </div>
    </article>
  );
}
