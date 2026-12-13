import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { AdminWorkspace } from './components/AdminWorkspace';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { LinkBuilderSection } from './components/LinkBuilderSection';
import { MaterialCard } from './components/MaterialCard';
import { RedirectDownloadModal } from './components/RedirectDownloadModal';
import { SavedDrawer } from './components/SavedDrawer';
import { STUDY_MATERIALS } from './data/materials';
import type {
  CatalogFilters,
  ExamLevel,
  ResourceType,
  StudyMaterial,
  Subject,
} from './types/material';
import {
  filterMaterials,
  mapUploadedRecordToMaterial,
  parseInboundRedirectParams,
  type UploadedMaterialApiRecord,
} from './utils/catalogLogic';

const SAVED_STORAGE_KEY = 'jeestudio_saved_ids_v1';
const CUSTOM_STORAGE_KEY = 'jeestudio_custom_materials_v1';
const THEME_STORAGE_KEY = 'jeestudio_theme_v1';

const SUBJECT_TABS: Array<Subject | 'All'> = [
  'All',
  'Physics',
  'Chemistry',
  'Mathematics',
  'PYQ Archive',
];

export default function App() {
  const initialInbound = useMemo(() => {
    if (typeof window === 'undefined') {
      return parseInboundRedirectParams('');
    }
    return parseInboundRedirectParams(window.location.search);
  }, []);

  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  const [activeView, setActiveView] = useState<'library' | 'admin'>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'admin') {
      return 'admin';
    }
    return 'library';
  });

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [uploadedRecords, setUploadedRecords] = useState<UploadedMaterialApiRecord[]>([]);
  const [downloadCounts, setDownloadCounts] = useState<Record<string, number>>({});
  const [totalDownloads, setTotalDownloads] = useState<number>(0);
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(false);
  const [redirectNotFound, setRedirectNotFound] = useState<boolean>(false);

  const [customMaterials, setCustomMaterials] = useState<StudyMaterial[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as StudyMaterial[]) : [];
    } catch {
      return [];
    }
  });

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const fetchServerCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/materials');
      if (!res.ok) return;
      const data = (await res.json()) as {
        uploadedMaterials?: UploadedMaterialApiRecord[];
        downloadCounts?: Record<string, number>;
        totalDownloads?: number;
      };
      if (Array.isArray(data.uploadedMaterials)) {
        setUploadedRecords(data.uploadedMaterials);
      }
      if (data.downloadCounts) {
        setDownloadCounts(data.downloadCounts);
      }
      if (typeof data.totalDownloads === 'number') {
        setTotalDownloads(data.totalDownloads);
      }
    } catch {
      // Offline / network fallback keeps built-in catalog functional
    } finally {
      setCatalogLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchServerCatalog();
  }, [fetchServerCatalog]);

  const allMaterials = useMemo(() => {
    const serverUploaded = uploadedRecords.map((rec) =>
      mapUploadedRecordToMaterial(rec, downloadCounts[rec.id] ?? 0),
    );
    const mergedStatic = [...customMaterials, ...STUDY_MATERIALS].map((item) => ({
      ...item,
      downloadCount: downloadCounts[item.id] ?? item.downloadCount ?? 0,
    }));
    return [...serverUploaded, ...mergedStatic];
  }, [uploadedRecords, customMaterials, downloadCounts]);

  const [filters, setFilters] = useState<CatalogFilters>({
    query: initialInbound.query,
    subject: initialInbound.subject,
    examLevel: 'All',
    resourceType: 'All',
    sortBy: 'recommended',
  });

  const [referrer, setReferrer] = useState<string | null>(initialInbound.referrer);
  const [activeMaterialId, setActiveMaterialId] = useState<string | null>(
    initialInbound.materialSlug,
  );
  const [autoStartRedirect, setAutoStartRedirect] = useState<boolean>(
    initialInbound.autoRedirect,
  );
  const [isSavedOpen, setIsSavedOpen] = useState<boolean>(false);

  const activeMaterial = useMemo(() => {
    if (!activeMaterialId) return null;
    return (
      allMaterials.find(
        (m) => m.slug === activeMaterialId || m.id === activeMaterialId,
      ) ?? null
    );
  }, [allMaterials, activeMaterialId]);

  const isBackgroundRedirect = Boolean(
    initialInbound.materialSlug && initialInbound.autoRedirect,
  );

  useEffect(() => {
    if (!isBackgroundRedirect || typeof window === 'undefined') return;
    const slug = initialInbound.materialSlug;
    if (!slug) return;

    if (activeMaterial) {
      const targetUrl =
        activeMaterial.isUploadedPdf && activeMaterial.downloadUrl
          ? activeMaterial.downloadUrl
          : activeMaterial.sourceKind === 'drive' && activeMaterial.driveUrl
            ? `/r/${encodeURIComponent(activeMaterial.slug)}`
            : activeMaterial.mirrors[0]?.url ||
              `/r/${encodeURIComponent(activeMaterial.slug)}`;

      if (activeMaterial.isCustom && activeMaterial.mirrors[0]?.url) {
        window.location.replace(activeMaterial.mirrors[0].url);
        return;
      }

      window.location.replace(targetUrl);
      return;
    }

    if (catalogLoaded) {
      setRedirectNotFound(true);
      document.documentElement.style.display = '';
    }
  }, [isBackgroundRedirect, initialInbound.materialSlug, activeMaterial, catalogLoaded]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedIds));
    } catch {
      // Ignore storage errors
    }
  }, [savedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(customMaterials));
    } catch {
      // Ignore storage errors
    }
  }, [customMaterials]);

  const filteredMaterials = useMemo(
    () => filterMaterials(allMaterials, filters),
    [allMaterials, filters],
  );

  const savedMaterials = useMemo(
    () => allMaterials.filter((m) => savedIds.includes(m.id)),
    [allMaterials, savedIds],
  );

  const handleToggleSave = (materialId: string) => {
    setSavedIds((prev) =>
      prev.includes(materialId)
        ? prev.filter((id) => id !== materialId)
        : [...prev, materialId],
    );
  };

  const handleOpenMaterial = (material: StudyMaterial, autoTimer = false) => {
    setAutoStartRedirect(autoTimer);
    setActiveMaterialId(material.id);
  };

  const handleTrackDownload = async (materialId: string) => {
    try {
      const res = await fetch(`/api/materials/${materialId}/track`, {
        method: 'POST',
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        id: string;
        downloads: number;
        totalDownloads: number;
      };
      setDownloadCounts((prev) => ({ ...prev, [data.id]: data.downloads }));
      setTotalDownloads(data.totalDownloads);
    } catch {
      // Ignore transient errors
    }
  };

  const handleOneClickDownload = (material: StudyMaterial) => {
    if (material.isUploadedPdf) {
      window.setTimeout(() => {
        fetchServerCatalog();
      }, 450);
    } else {
      handleTrackDownload(material.id);
    }
  };

  const downloadAllHref = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.subject !== 'All') {
      params.set('subject', filters.subject);
    }
    if (filters.examLevel !== 'All') {
      params.set('examLevel', filters.examLevel);
    }
    if (filters.resourceType !== 'All') {
      params.set('resourceType', filters.resourceType);
    }
    if (filters.query.trim()) {
      params.set('q', filters.query.trim());
    }
    const qs = params.toString();
    return qs
      ? `/api/materials/download-all?${qs}`
      : '/api/materials/download-all';
  }, [filters.subject, filters.examLevel, filters.resourceType, filters.query]);

  const handlePreviewRedirect = (
    materialSlug: string,
    partnerReferrer: string,
    autoTimer: boolean,
  ) => {
    const found = allMaterials.find((m) => m.slug === materialSlug || m.id === materialSlug);
    if (!found) return;
    setReferrer(partnerReferrer || null);
    handleOpenMaterial(found, autoTimer);
  };

  const handleResetFilters = () => {
    setFilters({
      query: '',
      subject: 'All',
      examLevel: 'All',
      resourceType: 'All',
      sortBy: 'recommended',
    });
  };

  const navigateToLibrary = (subject?: 'All' | 'PYQ Archive') => {
    setActiveView('library');
    if (subject) {
      setFilters((prev) => ({ ...prev, subject, resourceType: 'All' }));
    }
    window.setTimeout(() => {
      document.getElementById('library')?.scrollIntoView({ behavior: 'smooth' });
    }, 30);
  };

  const navigateToLinkBuilder = () => {
    setActiveView('library');
    window.setTimeout(() => {
      document.getElementById('link-builder')?.scrollIntoView({ behavior: 'smooth' });
    }, 30);
  };

  if (isBackgroundRedirect && !redirectNotFound) {
    return null;
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Header
        savedCount={savedMaterials.length}
        activeView={activeView}
        onOpenSaved={() => setIsSavedOpen(true)}
        onNavigateLibrary={navigateToLibrary}
        onNavigateLinkBuilder={navigateToLinkBuilder}
        onNavigateAdmin={() => {
          setActiveView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main>
        {activeView === 'admin' ? (
          <AdminWorkspace
            materials={allMaterials}
            totalDownloads={totalDownloads}
            adminToken={adminToken}
            onSetAdminToken={setAdminToken}
            onRefreshCatalog={fetchServerCatalog}
            onBackToLibrary={() => setActiveView('library')}
            onOpenMaterial={(item) => handleOpenMaterial(item, false)}
          />
        ) : (
          <>
            <HeroSection
              searchQuery={filters.query}
              onSearchChange={(query) => setFilters((prev) => ({ ...prev, query }))}
              activeSubject={filters.subject}
              onSelectSubject={(subject) => setFilters((prev) => ({ ...prev, subject }))}
              referrer={referrer}
              totalCount={allMaterials.length}
              downloadsCount={totalDownloads}
              isDark={isDark}
              onToggleTheme={() => setIsDark((prev) => !prev)}
              onOpenAdmin={() => {
                setActiveView('admin');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />

            {/* Main Library Catalog Section */}
            <section id="library" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
              <div className="border-b border-zinc-200 pb-6 dark:border-zinc-800">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
                      Study Material Catalog
                    </h2>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
                      Showing{' '}
                      <span className="font-mono font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                        {filteredMaterials.length}
                      </span>{' '}
                      of{' '}
                      <span className="font-mono tabular-nums">{allMaterials.length}</span> resources ·
                      Instant access, no login
                    </p>
                  </div>

                  <a
                    href={downloadAllHref}
                    download
                    onClick={() => {
                      window.setTimeout(() => {
                        fetchServerCatalog();
                      }, 500);
                    }}
                    className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                  >
                    <Download aria-hidden="true" className="h-4 w-4 shrink-0" />
                    <span>
                      Download All ({filteredMaterials.length})
                    </span>
                  </a>
                </div>

                {/* Filter Controls */}
                <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div
                    className="flex flex-wrap items-center gap-1 self-start rounded-lg bg-zinc-200/70 p-1 dark:bg-zinc-900"
                    role="tablist"
                    aria-label="Filter by subject"
                  >
                    {SUBJECT_TABS.map((subj) => {
                      const active = filters.subject === subj;
                      return (
                        <button
                          key={subj}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setFilters((prev) => ({ ...prev, subject: subj }))}
                          className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
                            active
                              ? 'bg-white text-zinc-900 shadow-xs dark:bg-[#EA580C] dark:text-white'
                              : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                          }`}
                        >
                          {subj}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="filter-exam-level" className="sr-only">
                      Filter by exam level
                    </label>
                    <select
                      id="filter-exam-level"
                      value={filters.examLevel}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          examLevel: e.target.value as ExamLevel | 'All',
                        }))
                      }
                      className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <option value="All">All Exams</option>
                      <option value="Main & Advanced">Main &amp; Advanced</option>
                      <option value="JEE Main">JEE Main</option>
                      <option value="JEE Advanced">JEE Advanced</option>
                    </select>

                    <label htmlFor="filter-resource-type" className="sr-only">
                      Filter by resource type
                    </label>
                    <select
                      id="filter-resource-type"
                      value={filters.resourceType}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          resourceType: e.target.value as ResourceType | 'All',
                        }))
                      }
                      className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <option value="All">All Formats</option>
                      <option value="Textbook">Textbooks</option>
                      <option value="Problem Bank">Problem Banks</option>
                      <option value="PYQ Papers">PYQ Papers</option>
                      <option value="Formula Sheet">Formula Sheets</option>
                    </select>

                    <label htmlFor="sort-order" className="sr-only">
                      Sort materials
                    </label>
                    <select
                      id="sort-order"
                      value={filters.sortBy}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          sortBy: e.target.value as CatalogFilters['sortBy'],
                        }))
                      }
                      className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      <option value="recommended">Recommended</option>
                      <option value="title">Title (A–Z)</option>
                      <option value="pages">Length (Pages)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Grid or Empty State */}
              {filteredMaterials.length === 0 ? (
                <div className="mt-10 rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
                  <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    No matching study materials found
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
                    Try adjusting your search query or clearing active subject and exam filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#C2410C] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                  >
                    Reset All Filters
                  </button>
                </div>
              ) : (
                <div
                  data-testid="materials-grid"
                  className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
                >
                  {filteredMaterials.map((material) => (
                    <MaterialCard
                      key={material.id}
                      material={material}
                      isSaved={savedIds.includes(material.id)}
                      onOpenMaterial={(item) => handleOpenMaterial(item, false)}
                      onToggleSave={handleToggleSave}
                      onOneClickDownload={handleOneClickDownload}
                    />
                  ))}
                </div>
              )}
            </section>

            <LinkBuilderSection
              materials={allMaterials}
              onPreviewRedirect={handlePreviewRedirect}
              onAddCustomMaterial={(newItem) =>
                setCustomMaterials((prev) => [newItem, ...prev])
              }
              onRemoveCustomMaterial={(id) => {
                setCustomMaterials((prev) => prev.filter((item) => item.id !== id));
                setSavedIds((prev) => prev.filter((savedId) => savedId !== id));
              }}
            />
          </>
        )}
      </main>

      <Footer
        onOpenAdmin={() => {
          setActiveView('admin');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onNavigateLibrary={() => setActiveView('library')}
      />

      <RedirectDownloadModal
        material={activeMaterial}
        referrer={referrer}
        returnUrl={initialInbound.returnUrl}
        autoStartRedirect={autoStartRedirect}
        onClose={() => {
          setActiveMaterialId(null);
          setAutoStartRedirect(false);
        }}
        onTrackDownload={handleTrackDownload}
        onRefreshServerCatalog={fetchServerCatalog}
      />

      <SavedDrawer
        isOpen={isSavedOpen}
        savedMaterials={savedMaterials}
        onClose={() => setIsSavedOpen(false)}
        onOpenMaterial={(item) => handleOpenMaterial(item, false)}
        onOneClickDownload={handleOneClickDownload}
        onRemoveSaved={handleToggleSave}
        onClearAll={() => setSavedIds([])}
      />
    </div>
  );
}
