import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileUp,
  Link2,
  Lock,
  LogOut,
  Trash2,
} from 'lucide-react';
import type {
  ExamLevel,
  ResourceType,
  StudyMaterial,
  Subject,
} from '../types/material';
import { buildRedirectUrl, normalizeDriveUrl } from '../utils/catalogLogic';

interface AdminWorkspaceProps {
  materials: StudyMaterial[];
  totalDownloads: number;
  adminToken: string | null;
  onSetAdminToken: (token: string | null) => void;
  onRefreshCatalog: () => Promise<void>;
  onBackToLibrary: () => void;
  onOpenMaterial: (material: StudyMaterial) => void;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read PDF file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected PDF file.'));
    reader.readAsDataURL(file);
  });
}

export function AdminWorkspace({
  materials,
  totalDownloads,
  adminToken,
  onSetAdminToken,
  onRefreshCatalog,
  onBackToLibrary,
  onOpenMaterial,
}: AdminWorkspaceProps) {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [tigrisEnabled, setTigrisEnabled] = useState<boolean>(false);
  const [storageDiagnostics, setStorageDiagnostics] = useState<{
    hasAccessKey: boolean;
    hasSecretKey: boolean;
    hasBucket: boolean;
  } | null>(null);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Material Upload Form state
  const [uploadSource, setUploadSource] = useState<'pdf' | 'drive'>('pdf');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [subject, setSubject] = useState<Subject>('Physics');
  const [examLevel, setExamLevel] = useState<ExamLevel>('Main & Advanced');
  const [resourceType, setResourceType] = useState<ResourceType>('Formula Sheet');
  const [pages, setPages] = useState('40');
  const [summary, setSummary] = useState('');
  const [driveUrl, setDriveUrl] = useState('');
  const [driveSize, setDriveSize] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [lastPublishedLink, setLastPublishedLink] = useState<{
    id: string;
    title: string;
    url: string;
    sourceKind: 'pdf' | 'drive';
  } | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const getUniqueAutoDownloadUrl = (slug: string): string => {
    if (typeof window !== 'undefined') {
      return buildRedirectUrl(window.location.origin, {
        materialSlug: slug,
        autoRedirect: true,
      });
    }
    return `/?material=${slug}&redirect=1`;
  };

  useEffect(() => {
    let cancelled = false;
    async function checkStatus() {
      try {
        const headers: Record<string, string> = {};
        if (adminToken) {
          headers.Authorization = `Bearer ${adminToken}`;
        }
        const res = await fetch('/api/admin/status', { headers });
        const data = (await res.json()) as {
          configured?: boolean;
          authenticated?: boolean;
          tigrisEnabled?: boolean;
          storageDiagnostics?: {
            hasAccessKey: boolean;
            hasSecretKey: boolean;
            hasBucket: boolean;
          };
        };
        if (cancelled) return;
        setConfigured(Boolean(data.configured));
        setTigrisEnabled(Boolean(data.tigrisEnabled));
        setStorageDiagnostics(data.storageDiagnostics ?? null);
        if (adminToken && !data.authenticated) {
          onSetAdminToken(null);
        }
      } catch {
        if (!cancelled) setConfigured(true);
      }
    }
    checkStatus();
    return () => {
      cancelled = true;
    };
  }, [adminToken, onSetAdminToken]);

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (passcode.trim().length < 6) {
      setAuthError('Choose a passcode with at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setAuthError('Passcodes do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Could not configure admin passcode.');
        return;
      }
      setConfigured(true);
      onSetAdminToken(data.token);
      setPasscode('');
      setConfirmPasscode('');
    } catch {
      setAuthError('Network error while setting up admin access.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passcode.trim()) {
      setAuthError('Enter your admin passcode.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Invalid admin passcode.');
        return;
      }
      onSetAdminToken(data.token);
      setPasscode('');
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthBusy(false);
    }
  };

  const drivePreview =
    uploadSource === 'drive' && driveUrl.trim() ? normalizeDriveUrl(driveUrl) : null;

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);
    setLastPublishedLink(null);

    if (uploadSource === 'drive') {
      const check = normalizeDriveUrl(driveUrl);
      if (!check.valid) {
        setUploadError(check.error || 'Enter a valid Google Drive link.');
        return;
      }

      setUploadBusy(true);
      try {
        const res = await fetch('/api/admin/materials', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            sourceKind: 'drive',
            title: title.trim(),
            author: author.trim(),
            subject,
            examLevel,
            resourceType,
            pages: Number(pages) || 40,
            summary: summary.trim(),
            driveUrl: driveUrl.trim(),
            fileSize: driveSize.trim(),
          }),
        });
        const data = (await res.json()) as {
          material?: { id: string; slug: string; title: string };
          error?: string;
        };
        if (!res.ok) {
          if (res.status === 401) {
            onSetAdminToken(null);
          }
          setUploadError(data.error || 'Failed to publish Drive material.');
          return;
        }
        await onRefreshCatalog();
        const createdSlug = data.material?.slug || data.material?.id;
        if (createdSlug && data.material) {
          setLastPublishedLink({
            id: data.material.id,
            title: data.material.title,
            url: getUniqueAutoDownloadUrl(createdSlug),
            sourceKind: 'drive',
          });
        }
        setUploadSuccess(
          `Published Drive material "${data.material?.title ?? title}" with a unique auto-open link.`,
        );
        setTitle('');
        setAuthor('');
        setPages('40');
        setSummary('');
        setDriveUrl('');
        setDriveSize('');
      } catch {
        setUploadError('Failed to publish Google Drive link.');
      } finally {
        setUploadBusy(false);
      }
      return;
    }

    if (!selectedFile) {
      setUploadError('Select a PDF file to upload.');
      return;
    }
    if (selectedFile.size > 20 * 1024 * 1024) {
      setUploadError('PDF file must be 20 MB or smaller.');
      return;
    }

    setUploadBusy(true);
    try {
      const readJsonSafe = async <T extends { error?: string }>(
        response: Response,
      ): Promise<T> => {
        const text = await response.text();
        if (!text) return {} as T;
        try {
          return JSON.parse(text) as T;
        } catch {
          return {
            error: `Server returned HTTP ${response.status}: ${text.replace(/<[^>]+>/g, ' ').trim().slice(0, 140)}`,
          } as T;
        }
      };

      let res: Response;
      if (tigrisEnabled && selectedFile.size > 3.5 * 1024 * 1024) {
        const presignRes = await fetch('/api/admin/upload-url', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            title: title.trim(),
            fileName: selectedFile.name,
            fileSizeBytes: selectedFile.size,
          }),
        });
        const presignData = await readJsonSafe<{
          id?: string;
          storedFileName?: string;
          uploadUrl?: string;
          corsWarning?: string;
          error?: string;
        }>(presignRes);
        if (
          !presignRes.ok ||
          !presignData.uploadUrl ||
          !presignData.id ||
          !presignData.storedFileName
        ) {
          if (presignRes.status === 401) {
            onSetAdminToken(null);
          }
          setUploadError(
            presignData.error || `Failed to prepare Tigris upload URL (HTTP ${presignRes.status}).`,
          );
          return;
        }

        let putRes: Response;
        try {
          putRes = await fetch(presignData.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/pdf' },
            body: selectedFile,
          });
        } catch (putErr) {
          const reason = putErr instanceof Error ? putErr.message : 'Network/CORS error';
          setUploadError(
            `Direct Tigris upload blocked (${reason}).${presignData.corsWarning ? ` Bucket CORS auto-setup note: ${presignData.corsWarning}.` : ''} Ensure your Tigris bucket CORS allows PUT & GET from this site and AllowedHeaders: *.`,
          );
          return;
        }

        if (!putRes.ok) {
          const putText = await putRes.text().catch(() => '');
          setUploadError(
            `Tigris rejected the PDF upload (HTTP ${putRes.status})${putText ? `: ${putText.slice(0, 140)}` : ''}.`,
          );
          return;
        }

        res = await fetch('/api/admin/materials', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            sourceKind: 'pdf',
            id: presignData.id,
            storedFileName: presignData.storedFileName,
            title: title.trim(),
            author: author.trim(),
            subject,
            examLevel,
            resourceType,
            pages: Number(pages) || 40,
            summary: summary.trim(),
            fileName: selectedFile.name,
          }),
        });
      } else {
        const pdfBase64 = await readFileAsBase64(selectedFile);
        res = await fetch('/api/admin/materials', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            sourceKind: 'pdf',
            title: title.trim(),
            author: author.trim(),
            subject,
            examLevel,
            resourceType,
            pages: Number(pages) || 40,
            summary: summary.trim(),
            fileName: selectedFile.name,
            pdfBase64,
          }),
        });
      }

      const data = await readJsonSafe<{
        material?: { id: string; slug: string; title: string };
        error?: string;
      }>(res);
      if (!res.ok) {
        if (res.status === 401) {
          onSetAdminToken(null);
        }
        setUploadError(data.error || `Failed to upload PDF (HTTP ${res.status}).`);
        return;
      }
      await onRefreshCatalog();
      const createdSlug = data.material?.slug || data.material?.id;
      if (createdSlug && data.material) {
        setLastPublishedLink({
          id: data.material.id,
          title: data.material.title,
          url: getUniqueAutoDownloadUrl(createdSlug),
          sourceKind: 'pdf',
        });
      }
      setUploadSuccess(
        `Uploaded "${data.material?.title ?? title}" with a unique auto-download link.`,
      );
      setTitle('');
      setAuthor('');
      setPages('40');
      setSummary('');
      setSelectedFile(null);
      const fileInput = document.getElementById('admin-pdf-file') as HTMLInputElement | null;
      if (fileInput) fileInput.value = '';
    } catch (err) {
      setUploadError(
        err instanceof Error && err.message ? err.message : 'Failed to upload PDF file.',
      );
    } finally {
      setUploadBusy(false);
    }
  };

  const handleDeleteUploaded = async (materialId: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/materials/${materialId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.ok) {
        await onRefreshCatalog();
      } else if (res.status === 401) {
        onSetAdminToken(null);
      }
    } catch {
      // Ignore transient network errors
    }
  };

  const handleCopyDirectLink = async (material: StudyMaterial) => {
    const url = getUniqueAutoDownloadUrl(material.slug);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedId(material.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(material.id);
    }
  };

  const handleCopyUrlValue = async (key: string, url: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedId(key);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(key);
    }
  };

  const adminUploadedItems = materials.filter(
    (m) => m.isUploadedPdf || m.sourceKind === 'drive',
  );
  const topMaterial = [...materials].sort(
    (a, b) => (b.downloadCount ?? 0) - (a.downloadCount ?? 0),
  )[0];
  const sortedForTable = [...materials].sort((a, b) => {
    const diff = (b.downloadCount ?? 0) - (a.downloadCount ?? 0);
    if (diff !== 0) return diff;
    return (
      Number(Boolean(b.isUploadedPdf || b.sourceKind === 'drive')) -
      Number(Boolean(a.isUploadedPdf || a.sourceKind === 'drive'))
    );
  });

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <div>
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[#C2410C] hover:underline dark:text-[#FB923C]"
          >
            <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Back to Public Library</span>
          </button>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-100">
            JEESTUDIO Admin Workspace
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Upload JEE study PDFs or Google Drive links and monitor user download activity.
          </p>
        </div>

        {adminToken && (
          <button
            type="button"
            onClick={() => onSetAdminToken(null)}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        )}
      </div>

      {/* Unauthenticated Gate: First-run Setup OR Sign In */}
      {!adminToken ? (
        <div className="mx-auto mt-10 max-w-md rounded-xl border border-zinc-200 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2.5 text-zinc-900 dark:text-zinc-100">
            <Lock aria-hidden="true" className="h-5 w-5 text-[#C2410C] dark:text-[#FB923C]" />
            <h2 className="text-lg font-bold">
              {configured === false ? 'Set Up Admin Passcode' : 'Admin Sign In'}
            </h2>
          </div>

          {configured === null ? (
            <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
              Checking admin configuration...
            </p>
          ) : configured === false ? (
            <form onSubmit={handleSetupSubmit} noValidate className="mt-4 space-y-4">
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Create your admin passcode to unlock PDF uploads and download tracking. You will use
                this passcode for future sign-ins.
              </p>

              <div>
                <label
                  htmlFor="admin-setup-passcode"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  New Admin Passcode (min 6 characters)
                </label>
                <input
                  id="admin-setup-passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-setup-confirm"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Confirm Passcode
                </label>
                <input
                  id="admin-setup-confirm"
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60 dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
              >
                {authBusy ? 'Saving Passcode...' : 'Save Passcode & Open Admin'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} noValidate className="mt-4 space-y-4">
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                Enter your JEESTUDIO admin passcode to upload PDFs and inspect user download counts.
              </p>

              <div>
                <label
                  htmlFor="admin-login-passcode"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Admin Passcode
                </label>
                <input
                  id="admin-login-passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60 dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
              >
                {authBusy ? 'Signing In...' : 'Sign In to Admin'}
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          {!tigrisEnabled &&
            typeof window !== 'undefined' &&
            window.location.hostname !== 'localhost' &&
            window.location.hostname !== '127.0.0.1' && (
              <div
                role="alert"
                className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <p className="font-semibold">
                  Tigris Object Storage is not connected on this deployment.
                </p>
                <p className="mt-1">
                  Add{' '}
                  {storageDiagnostics && !storageDiagnostics.hasAccessKey ? 'TIGRIS_STORAGE_ACCESS_KEY_ID, ' : ''}
                  {storageDiagnostics && !storageDiagnostics.hasSecretKey ? 'TIGRIS_STORAGE_SECRET_ACCESS_KEY, ' : ''}
                  {storageDiagnostics && !storageDiagnostics.hasBucket ? 'TIGRIS_STORAGE_BUCKET ' : ''}
                  {!storageDiagnostics ? 'TIGRIS_STORAGE_ACCESS_KEY_ID, TIGRIS_STORAGE_SECRET_ACCESS_KEY, and TIGRIS_STORAGE_BUCKET ' : ''}
                  in Netlify Site settings → Environment variables (Functions scope), then redeploy.
                </p>
              </div>
            )}

          {/* 4-column Analytics KPI Strip */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Total User Downloads
              </p>
              <p
                data-testid="admin-total-downloads"
                className="mt-2 font-mono text-2xl font-bold text-[#C2410C] tabular-nums dark:text-[#FB923C]"
              >
                {totalDownloads}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Published Materials
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-zinc-900 tabular-nums dark:text-zinc-100">
                {materials.length}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Admin Uploads (PDF &amp; Drive)
              </p>
              <p
                data-testid="admin-uploaded-count"
                className="mt-2 font-mono text-2xl font-bold text-zinc-900 tabular-nums dark:text-zinc-100"
              >
                {adminUploadedItems.length}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Top Material
              </p>
              <p className="mt-2 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {topMaterial ? topMaterial.title : 'None yet'}
              </p>
              <p className="mt-0.5 font-mono text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                {topMaterial?.downloadCount ?? 0} downloads
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Upload Material Form (PDF or Google Drive Link) */}
            <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
                {uploadSource === 'drive' ? (
                  <Link2 aria-hidden="true" className="h-4 w-4 text-[#C2410C] dark:text-[#FB923C]" />
                ) : (
                  <FileUp aria-hidden="true" className="h-4 w-4 text-[#C2410C] dark:text-[#FB923C]" />
                )}
                <h2 className="text-base font-bold">Upload Material</h2>
              </div>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Publish a direct PDF file or a Google Drive link for 1-click student downloads.
              </p>

              {/* Upload Source Toggle */}
              <div
                className="mt-4 grid grid-cols-2 gap-1 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-950"
                role="tablist"
                aria-label="Material upload source"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={uploadSource === 'pdf'}
                  onClick={() => {
                    setUploadSource('pdf');
                    setUploadError(null);
                  }}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    uploadSource === 'pdf'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#EA580C] dark:text-white'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  <FileUp aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>PDF File</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={uploadSource === 'drive'}
                  onClick={() => {
                    setUploadSource('drive');
                    setUploadError(null);
                  }}
                  className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    uploadSource === 'drive'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#EA580C] dark:text-white'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  <Link2 aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Google Drive Link</span>
                </button>
              </div>

              <form onSubmit={handleUploadSubmit} noValidate className="mt-4 space-y-3.5">
                {uploadSource === 'drive' ? (
                  <div className="space-y-3">
                    <div>
                      <label
                        htmlFor="admin-drive-url"
                        className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                      >
                        Google Drive Share Link
                      </label>
                      <input
                        id="admin-drive-url"
                        type="url"
                        value={driveUrl}
                        onChange={(e) => setDriveUrl(e.target.value)}
                        placeholder="https://drive.google.com/file/d/.../view?usp=sharing"
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                      {drivePreview?.valid && (
                        <p className="mt-1.5 font-mono text-[11px] break-all text-[#0F766E] dark:text-[#2DD4BF]">
                          Direct 1-click link ready: {drivePreview.directUrl}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="admin-drive-size"
                        className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                      >
                        File Size Label (optional)
                      </label>
                      <input
                        id="admin-drive-size"
                        type="text"
                        value={driveSize}
                        onChange={(e) => setDriveSize(e.target.value)}
                        placeholder="e.g. 14.5 MB"
                        className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="admin-pdf-file"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      Select PDF File (max 20 MB)
                    </label>
                    <input
                      id="admin-pdf-file"
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setSelectedFile(file);
                      }}
                      className="mt-1 block w-full rounded-lg border border-dashed border-zinc-300 bg-zinc-50 px-3 py-2.5 text-xs text-zinc-700 file:mr-3 file:rounded-md file:border-0 file:bg-[#C2410C] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#9A3412] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:file:bg-[#EA580C]"
                    />
                    {selectedFile && (
                      <p className="mt-1.5 font-mono text-xs text-zinc-600 dark:text-zinc-400">
                        Selected: {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="admin-pdf-title"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  >
                    Material Title (optional)
                  </label>
                  <input
                    id="admin-pdf-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      selectedFile
                        ? `Auto: ${selectedFile.name.replace(/\.pdf$/i, '')}`
                        : 'Optional — uses PDF filename if left blank'
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-pdf-author"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      Author or Desk (optional)
                    </label>
                    <input
                      id="admin-pdf-author"
                      type="text"
                      value={author}
                      onChange={(e) => setAuthor(e.target.value)}
                      placeholder="Optional (defaults to JEESTUDIO Upload)"
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="admin-pdf-pages"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      Pages (optional)
                    </label>
                    <input
                      id="admin-pdf-pages"
                      type="number"
                      min={1}
                      value={pages}
                      onChange={(e) => setPages(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="admin-pdf-subject"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      Subject
                    </label>
                    <select
                      id="admin-pdf-subject"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value as Subject)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      <option value="Physics">Physics</option>
                      <option value="Chemistry">Chemistry</option>
                      <option value="Mathematics">Mathematics</option>
                      <option value="PYQ Archive">PYQ Archive</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="admin-pdf-level"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                    >
                      Exam Level
                    </label>
                    <select
                      id="admin-pdf-level"
                      value={examLevel}
                      onChange={(e) => setExamLevel(e.target.value as ExamLevel)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    >
                      <option value="Main & Advanced">Main &amp; Advanced</option>
                      <option value="JEE Main">JEE Main</option>
                      <option value="JEE Advanced">JEE Advanced</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admin-pdf-type"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  >
                    Format
                  </label>
                  <select
                    id="admin-pdf-type"
                    value={resourceType}
                    onChange={(e) => setResourceType(e.target.value as ResourceType)}
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="Formula Sheet">Formula Sheet</option>
                    <option value="Textbook">Textbook</option>
                    <option value="Problem Bank">Problem Bank</option>
                    <option value="PYQ Papers">PYQ Papers</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admin-pdf-summary"
                    className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                  >
                    Description (optional)
                  </label>
                  <input
                    id="admin-pdf-summary"
                    type="text"
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Chapters or problem sets included..."
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  />
                </div>

                {uploadError && (
                  <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                    {uploadError}
                  </p>
                )}

                {uploadSuccess && (
                  <p role="status" className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                    {uploadSuccess}
                  </p>
                )}

                {lastPublishedLink && (
                  <div className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/5 p-3.5 dark:border-[#2DD4BF]/30 dark:bg-[#0F766E]/10">
                    <p className="text-[11px] font-semibold text-[#0F766E] uppercase tracking-wide dark:text-[#2DD4BF]">
                      Unique Auto-{lastPublishedLink.sourceKind === 'drive' ? 'Open' : 'Download'} Link Created
                    </p>
                    <p
                      data-testid="admin-published-unique-link"
                      className="mt-1 break-all font-mono text-xs text-zinc-900 dark:text-zinc-100"
                    >
                      {lastPublishedLink.url}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyUrlValue(`published-${lastPublishedLink.id}`, lastPublishedLink.url)
                        }
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
                      >
                        {copiedId === `published-${lastPublishedLink.id}` ? (
                          <>
                            <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#2DD4BF] dark:text-[#0F766E]" />
                            <span>Copied Link</span>
                          </>
                        ) : (
                          <>
                            <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                            <span>Copy Unique Link</span>
                          </>
                        )}
                      </button>
                      <a
                        href={lastPublishedLink.url}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                        <span>Test Redirect</span>
                      </a>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={uploadBusy}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] disabled:opacity-60 dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                >
                  {uploadSource === 'drive' ? (
                    <Link2 aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <FileUp aria-hidden="true" className="h-4 w-4" />
                  )}
                  <span>
                    {uploadBusy
                      ? uploadSource === 'drive'
                        ? 'Publishing Drive Link...'
                        : 'Uploading PDF...'
                      : uploadSource === 'drive'
                        ? 'Publish Drive Material'
                        : 'Publish PDF Material'}
                  </span>
                </button>
              </form>
            </div>

            {/* Download Tracking Table */}
            <div className="rounded-xl border border-zinc-200 bg-white p-6 lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    Download Tracking &amp; Material Performance
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Live user download counts persisted on the server across all visits.
                  </p>
                </div>
              </div>

              <div className="mt-5 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      <th className="py-2.5 pr-3 font-semibold">Material</th>
                      <th className="px-3 py-2.5 font-semibold">Subject</th>
                      <th className="px-3 py-2.5 font-semibold">Source</th>
                      <th className="px-3 py-2.5 text-right font-semibold">Downloads</th>
                      <th className="py-2.5 pl-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {sortedForTable.map((item) => (
                      <tr key={item.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                        <td className="py-3 pr-3">
                          <button
                            type="button"
                            onClick={() => onOpenMaterial(item)}
                            className="text-left font-semibold text-zinc-900 hover:text-[#C2410C] dark:text-zinc-100 dark:hover:text-[#FB923C]"
                          >
                            {item.title}
                          </button>
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.author} · <span className="font-mono tabular-nums">{item.fileSize}</span>
                          </p>
                        </td>
                        <td className="px-3 py-3 text-zinc-700 whitespace-nowrap dark:text-zinc-300">
                          {item.subject}
                        </td>
                        <td className="px-3 py-3 text-zinc-600 whitespace-nowrap dark:text-zinc-400">
                          {item.isUploadedPdf
                            ? 'Uploaded PDF'
                            : item.sourceKind === 'drive'
                              ? 'Google Drive'
                              : 'Mirror / Pack'}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                          {item.downloadCount ?? 0}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopyDirectLink(item)}
                              aria-label={`Copy auto-download redirect link for ${item.title}`}
                              title="Copy unique auto-download link"
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            >
                              {copiedId === item.id ? (
                                <Check aria-hidden="true" className="h-3.5 w-3.5 text-[#0F766E] dark:text-[#2DD4BF]" />
                              ) : (
                                <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <a
                              href={getUniqueAutoDownloadUrl(item.slug)}
                              target="_blank"
                              rel="noopener"
                              aria-label={`Open auto-download link for ${item.title}`}
                              title="Open unique auto-download link"
                              className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            >
                              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                            </a>
                            {(item.isUploadedPdf || item.sourceKind === 'drive') && (
                              <button
                                type="button"
                                onClick={() => handleDeleteUploaded(item.id)}
                                aria-label={`Delete ${item.title}`}
                                className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-md border border-zinc-200 text-zinc-600 hover:bg-red-50 hover:text-[#DC2626] dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              >
                                <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Unique Auto-Download Links Directory for Uploaded Materials */}
          <div className="rounded-xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                  Unique Auto-Download Links (Uploaded Materials)
                </h2>
                <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  Share these links anywhere — clicking a link redirects to JEESTUDIO and automatically downloads the PDF or opens the Google Drive file with zero extra clicks.
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-zinc-500 tabular-nums dark:text-zinc-400">
                {adminUploadedItems.length} {adminUploadedItems.length === 1 ? 'link' : 'links'}
              </span>
            </div>

            {adminUploadedItems.length === 0 ? (
              <p className="mt-4 rounded-lg border border-dashed border-zinc-200 bg-zinc-50 px-4 py-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                Upload a PDF file or publish a Google Drive link above to generate its unique auto-download link here.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-zinc-100 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {adminUploadedItems.map((item) => {
                  const uniqueUrl = getUniqueAutoDownloadUrl(item.slug);
                  const copyKey = `unique-${item.id}`;
                  return (
                    <li
                      key={item.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {item.title}
                          </span>
                          <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {item.sourceKind === 'drive' ? 'Google Drive' : 'PDF Auto-Download'}
                          </span>
                          <span className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-zinc-400">
                            {item.downloadCount ?? 0} downloads
                          </span>
                        </div>
                        <p className="mt-1 break-all font-mono text-xs text-[#C2410C] dark:text-[#FB923C]">
                          {uniqueUrl}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyUrlValue(copyKey, uniqueUrl)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#C2410C] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                        >
                          {copiedId === copyKey ? (
                            <>
                              <Check aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy aria-hidden="true" className="h-3.5 w-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                        <a
                          href={uniqueUrl}
                          target="_blank"
                          rel="noopener"
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 whitespace-nowrap dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>Open</span>
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
