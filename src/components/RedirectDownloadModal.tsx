import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  X,
} from 'lucide-react';
import type { StudyMaterial } from '../types/material';
import {
  buildRedirectUrl,
  generateStudyPackContent,
  resolveReturnUrl,
} from '../utils/catalogLogic';

interface RedirectDownloadModalProps {
  material: StudyMaterial | null;
  referrer: string | null;
  returnUrl?: string | null;
  autoStartRedirect: boolean;
  onClose: () => void;
  onTrackDownload: (materialId: string) => void;
  onRefreshServerCatalog: () => void;
}

function triggerSameOriginDownload(url: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.setAttribute('download', '');
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

function triggerExternalOpen(url: string): boolean {
  const opened = window.open(url, '_blank', 'noopener');
  if (!opened) {
    window.location.assign(url);
    return false;
  }
  return true;
}

function hasInboundMaterialQuery(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return Boolean((params.get('material') ?? params.get('book') ?? '').trim());
}

export function RedirectDownloadModal({
  material,
  referrer,
  returnUrl = null,
  autoStartRedirect,
  onClose,
  onTrackDownload,
  onRefreshServerCatalog,
}: RedirectDownloadModalProps) {
  const [selectedMirrorId, setSelectedMirrorId] = useState<string>('');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [redirectReady, setRedirectReady] = useState(false);
  const [autoDownloadStarted, setAutoDownloadStarted] = useState(false);
  const [returningBack, setReturningBack] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [downloadedPack, setDownloadedPack] = useState(false);
  const [downloadedPdf, setDownloadedPdf] = useState(false);

  const autoTriggeredForIdRef = useRef<string | null>(null);
  const onTrackDownloadRef = useRef(onTrackDownload);
  const onRefreshServerCatalogRef = useRef(onRefreshServerCatalog);
  onTrackDownloadRef.current = onTrackDownload;
  onRefreshServerCatalogRef.current = onRefreshServerCatalog;

  const materialId = material?.id ?? null;

  useEffect(() => {
    if (!material) {
      autoTriggeredForIdRef.current = null;
      return;
    }
    setSelectedMirrorId(material.mirrors[0]?.id ?? '');
    setCopiedLink(false);
    setDownloadedPack(false);
    setDownloadedPdf(false);
    setRedirectReady(false);
    setAutoDownloadStarted(false);
    setReturningBack(false);

    const isDirectAsset =
      Boolean(material.isUploadedPdf && material.downloadUrl) ||
      Boolean(material.sourceKind === 'drive' && material.driveUrl);

    setCountdown(autoStartRedirect && !isDirectAsset ? 3 : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materialId, autoStartRedirect]);

  useEffect(() => {
    if (!material || !autoStartRedirect) return;
    if (autoTriggeredForIdRef.current === material.id) return;

    const shouldReturnAfter = hasInboundMaterialQuery() || Boolean(returnUrl);
    const effectiveReturnUrl =
      typeof window !== 'undefined'
        ? resolveReturnUrl(returnUrl, document.referrer, window.location.href)
        : null;
    const canGoHistoryBack =
      typeof window !== 'undefined' && !effectiveReturnUrl && window.history.length > 1;

    const scheduleReturnBack = (delayMs: number) => {
      if (!shouldReturnAfter || (!effectiveReturnUrl && !canGoHistoryBack)) return;
      setReturningBack(true);
      window.setTimeout(() => {
        if (effectiveReturnUrl) {
          window.location.replace(effectiveReturnUrl);
        } else if (window.history.length > 1) {
          window.history.back();
        }
      }, delayMs);
    };

    if (material.isUploadedPdf && material.downloadUrl) {
      autoTriggeredForIdRef.current = material.id;
      const downloadUrl = material.downloadUrl;
      const fallbackName = `${material.slug}.pdf`;
      let cancelled = false;

      const timer = window.setTimeout(async () => {
        try {
          const res = await fetch(downloadUrl);
          if (!res.ok) throw new Error('PDF download failed');
          const disposition = res.headers.get('content-disposition') || '';
          const match = disposition.match(/filename="([^"]+)"/i);
          const filename = match?.[1] || fallbackName;
          const blob = await res.blob();
          if (cancelled) return;

          const blobUrl = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = blobUrl;
          anchor.download = filename;
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
          window.setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);

          setDownloadedPdf(true);
          setAutoDownloadStarted(true);
          onRefreshServerCatalogRef.current();
          scheduleReturnBack(1200);
        } catch {
          if (cancelled) return;
          triggerSameOriginDownload(downloadUrl);
          setDownloadedPdf(true);
          setAutoDownloadStarted(true);
          window.setTimeout(() => onRefreshServerCatalogRef.current(), 600);
          scheduleReturnBack(2000);
        }
      }, 250);

      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    if (material.sourceKind === 'drive' && material.driveUrl) {
      autoTriggeredForIdRef.current = material.id;
      const driveUrl = material.driveUrl;
      const matId = material.id;
      const timer = window.setTimeout(() => {
        onTrackDownloadRef.current(matId);
        setDownloadedPdf(true);
        setAutoDownloadStarted(true);
        const openedInNewTab = triggerExternalOpen(driveUrl);
        if (openedInNewTab) {
          scheduleReturnBack(1200);
        }
      }, 300);
      return () => window.clearTimeout(timer);
    }
  }, [material, autoStartRedirect, returnUrl]);

  useEffect(() => {
    if (!material) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [material, onClose]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      setRedirectReady(true);
      if (material && autoTriggeredForIdRef.current !== material.id) {
        const targetMirror =
          material.mirrors.find((m) => m.id === selectedMirrorId) ?? material.mirrors[0];
        if (targetMirror?.url) {
          autoTriggeredForIdRef.current = material.id;
          onTrackDownloadRef.current(material.id);
          setAutoDownloadStarted(true);
          triggerExternalOpen(targetMirror.url);
        }
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown, material, selectedMirrorId]);

  if (!material) return null;

  const activeMirror =
    material.mirrors.find((m) => m.id === selectedMirrorId) ?? material.mirrors[0];

  const shareUrl =
    typeof window !== 'undefined'
      ? buildRedirectUrl(window.location.origin, {
          materialSlug: material.slug,
          referrer: referrer ?? undefined,
          autoRedirect: true,
        })
      : `/?material=${material.slug}&redirect=1`;

  const handleDownloadStudyPack = () => {
    const content = generateStudyPackContent(material);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `${material.slug}-study-pack.txt`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(objectUrl);
    setDownloadedPack(true);
    onTrackDownload(material.id);
  };

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[2px]"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-material-title"
        className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-zinc-200 bg-white p-6 shadow-xl sm:p-8 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
          <div>
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              No signup required · {material.subject} · {material.examLevel}
              {referrer ? ` · Referred from ${referrer}` : ''}
            </p>
            <h2
              id="modal-material-title"
              className="mt-1.5 text-xl font-bold tracking-tight text-zinc-900 sm:text-2xl dark:text-zinc-100"
            >
              {material.title}
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              {material.author} · {material.edition} ·{' '}
              <span className="font-mono tabular-nums">{material.pages} pp</span> ·{' '}
              <span className="font-mono tabular-nums">{material.fileSize}</span>
              {(material.downloadCount ?? 0) > 0 && (
                <>
                  {' '}·{' '}
                  <span className="font-mono text-[#C2410C] tabular-nums dark:text-[#FB923C]">
                    {material.downloadCount} {material.downloadCount === 1 ? 'download' : 'downloads'}
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        {/* Summary & Chapters */}
        <div className="mt-5 space-y-4">
          <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
            {material.summary}
          </p>

          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <h3 className="text-xs font-semibold tracking-wide text-zinc-700 uppercase dark:text-zinc-300">
              Included Chapters &amp; Topics
            </h3>
            <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-sm text-zinc-700 sm:grid-cols-2 dark:text-zinc-300">
              {material.chapters.map((chapter) => (
                <li key={chapter} className="truncate">
                  {chapter}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Direct Uploaded PDF, Google Drive, OR Outbound Mirror Redirect Controls */}
        {material.isUploadedPdf && material.downloadUrl ? (
          <div className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Direct PDF Download
              </h3>
              {autoStartRedirect && (
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  {returningBack
                    ? 'Downloaded · Returning to previous page...'
                    : autoDownloadStarted
                      ? 'Auto-download complete'
                      : 'Downloading PDF automatically...'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {returningBack
                ? 'Your PDF has finished downloading. Redirecting you back to the page you came from...'
                : autoStartRedirect
                  ? 'Your PDF download starts automatically on arrival — no extra click required.'
                  : 'Hosted directly on JEESTUDIO. Click below to download immediately without signup.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href={material.downloadUrl}
                download
                onClick={() => {
                  setDownloadedPdf(true);
                  window.setTimeout(() => onRefreshServerCatalog(), 400);
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
              >
                {downloadedPdf ? (
                  <>
                    <Check aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>PDF Downloaded (Click to Download Again)</span>
                  </>
                ) : (
                  <>
                    <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>Download PDF ({material.fileSize})</span>
                  </>
                )}
              </a>
            </div>
          </div>
        ) : material.sourceKind === 'drive' && material.driveUrl ? (
          <div className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Direct Google Drive Download
              </h3>
              {autoStartRedirect && (
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  {returningBack
                    ? 'Drive opened · Returning to previous page...'
                    : autoDownloadStarted
                      ? 'Drive file opened'
                      : 'Opening Drive file...'}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              {returningBack
                ? 'Your Google Drive file has opened. Redirecting you back to the page you came from...'
                : autoStartRedirect
                  ? 'Redirected to JEESTUDIO and opening your Google Drive file automatically.'
                  : 'Normalized 1-click download link via Google Drive. No signup or folder browsing needed.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href={material.driveUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  setDownloadedPdf(true);
                  onTrackDownload(material.id);
                }}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
              >
                <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
                <span>Download from Google Drive ({material.fileSize})</span>
              </a>
              {material.driveViewUrl && material.driveViewUrl !== material.driveUrl && (
                <a
                  href={material.driveViewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onTrackDownload(material.id)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <span>Preview in Drive</span>
                  <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Direct Mirror Redirect
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Select a destination mirror to open the full external resource.
                </p>
              </div>
              {countdown !== null && (
                <span className="font-mono text-xs font-semibold text-[#C2410C] tabular-nums dark:text-[#FB923C]">
                  Preparing redirect in {countdown}s
                </span>
              )}
              {redirectReady && (
                <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  Mirror link ready
                </span>
              )}
            </div>

            <div className="mt-3.5 space-y-2" role="radiogroup" aria-label="Select download mirror">
              {material.mirrors.map((mirror) => {
                const selected = mirror.id === activeMirror?.id;
                return (
                  <label
                    key={mirror.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 transition-colors ${
                      selected
                        ? 'border-[#EA580C] bg-[#EA580C]/5 dark:border-[#FB923C] dark:bg-[#FB923C]/10'
                        : 'border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="radio"
                        name="mirror-choice"
                        value={mirror.id}
                        checked={selected}
                        onChange={() => setSelectedMirrorId(mirror.id)}
                        className="h-4 w-4 accent-[#C2410C] dark:accent-[#FB923C]"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {mirror.label}
                        </p>
                        <p className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                          {mirror.host} · {mirror.format}
                        </p>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {activeMirror && (
                <a
                  href={activeMirror.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onTrackDownload(material.id)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                >
                  <span>Open Mirror ({activeMirror.host})</span>
                  <ExternalLink aria-hidden="true" className="h-4 w-4 shrink-0" />
                </a>
              )}

              {countdown !== null ? (
                <button
                  type="button"
                  onClick={() => setCountdown(null)}
                  className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Cancel Timer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setRedirectReady(false);
                    setCountdown(3);
                  }}
                  className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Start 3s Timer
                </button>
              )}
            </div>
          </div>
        )}

        {/* Instant Local Download & Partner Deep Link */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleDownloadStudyPack}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-sm font-semibold text-zinc-900 transition-colors hover:bg-zinc-100 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            {downloadedPack ? (
              <>
                <Check aria-hidden="true" className="h-4 w-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>Syllabus Pack Downloaded</span>
              </>
            ) : (
              <>
                <Download aria-hidden="true" className="h-4 w-4" />
                <span>Download Syllabus Pack (.txt)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-700 transition-colors hover:bg-zinc-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {copiedLink ? (
              <>
                <Check aria-hidden="true" className="h-4 w-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                <span>Redirect Link Copied</span>
              </>
            ) : (
              <>
                <Copy aria-hidden="true" className="h-4 w-4" />
                <span>Copy Direct Redirect Link</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
