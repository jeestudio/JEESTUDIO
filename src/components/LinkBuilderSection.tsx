import { useState } from 'react';
import { Check, Copy, Link2, Plus, Trash2 } from 'lucide-react';
import type {
  CustomMaterialInput,
  ExamLevel,
  ResourceType,
  StudyMaterial,
  Subject,
} from '../types/material';
import {
  buildRedirectUrl,
  createCustomMaterialRecord,
  validateCustomMaterial,
} from '../utils/catalogLogic';

interface LinkBuilderSectionProps {
  materials: StudyMaterial[];
  onPreviewRedirect: (materialSlug: string, referrer: string, autoRedirect: boolean) => void;
  onAddCustomMaterial: (material: StudyMaterial) => void;
  onRemoveCustomMaterial: (materialId: string) => void;
}

export function LinkBuilderSection({
  materials,
  onPreviewRedirect,
  onAddCustomMaterial,
  onRemoveCustomMaterial,
}: LinkBuilderSectionProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>(materials[0]?.slug ?? '');
  const [referrerSite, setReferrerSite] = useState<string>('studyportal.in');
  const [autoRedirectFlag, setAutoRedirectFlag] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  const [formState, setFormState] = useState<CustomMaterialInput>({
    title: '',
    author: '',
    subject: 'Physics',
    examLevel: 'Main & Advanced',
    resourceType: 'Textbook',
    redirectUrl: '',
    summary: '',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://jeestudio.app';

  const generatedUrl = buildRedirectUrl(origin, {
    materialSlug: selectedSlug || materials[0]?.slug,
    referrer: referrerSite,
    autoRedirect: autoRedirectFlag,
  });

  const customMaterials = materials.filter((m) => m.isCustom);

  const handleCopyGenerated = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(generatedUrl);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormSuccess(null);
    const validationError = validateCustomMaterial(formState);
    if (validationError) {
      setFormError(validationError);
      return;
    }
    setFormError(null);
    const created = createCustomMaterialRecord(formState);
    onAddCustomMaterial(created);
    setSelectedSlug(created.slug);
    setFormSuccess(`Added "${created.title}" to the library and selected it in the Link Builder.`);
    setFormState({
      title: '',
      author: '',
      subject: 'Physics',
      examLevel: 'Main & Advanced',
      resourceType: 'Textbook',
      redirectUrl: '',
      summary: '',
    });
  };

  return (
    <section
      id="link-builder"
      className="border-t border-zinc-200 bg-white py-14 dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl [text-wrap:balance] dark:text-zinc-100">
            Redirect Link Builder for Partner Websites
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-zinc-600 sm:text-base dark:text-zinc-400">
            Sending students from another website, blog, or Telegram channel? Generate a direct
            no-signup landing link or register a custom external mirror URL below.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Panel: Generate Redirect Deep-Link */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 lg:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
              <Link2 aria-hidden="true" className="h-4 w-4 text-[#C2410C] dark:text-[#FB923C]" />
              <h3 className="text-base font-semibold">Generate Direct Arrival URL</h3>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="builder-material-select"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Target Study Material
                </label>
                <select
                  id="builder-material-select"
                  value={selectedSlug}
                  onChange={(e) => setSelectedSlug(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                >
                  {materials.map((item) => (
                    <option key={item.id} value={item.slug}>
                      {item.title} ({item.subject})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="builder-referrer-input"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  Source Website Name (shown gently to arriving students)
                </label>
                <input
                  id="builder-referrer-input"
                  type="text"
                  value={referrerSite}
                  onChange={(e) => setReferrerSite(e.target.value)}
                  placeholder="e.g. myjeeblog.com"
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <label className="flex cursor-pointer items-center gap-3 pt-1">
                <input
                  type="checkbox"
                  checked={autoRedirectFlag}
                  onChange={(e) => setAutoRedirectFlag(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 accent-[#C2410C] dark:accent-[#FB923C]"
                />
                <span className="text-sm text-zinc-700 dark:text-zinc-300">
                  Start mirror redirect timer immediately upon arrival
                </span>
              </label>

              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Generated Redirect URL
                </p>
                <p
                  data-testid="generated-redirect-url"
                  className="mt-1 break-all font-mono text-xs text-zinc-900 dark:text-zinc-100"
                >
                  {generatedUrl}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleCopyGenerated}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                >
                  {copied ? (
                    <>
                      <Check aria-hidden="true" className="h-4 w-4" />
                      <span>Copied Link</span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="h-4 w-4" />
                      <span>Copy Redirect URL</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onPreviewRedirect(
                      selectedSlug || materials[0]?.slug || '',
                      referrerSite.trim(),
                      autoRedirectFlag,
                    )
                  }
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 transition-colors hover:bg-zinc-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Test Arrival Flow
                </button>
              </div>
            </div>
          </div>

          {/* Right Panel: Add Custom External Redirect Link */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 lg:col-span-6 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
              <Plus aria-hidden="true" className="h-4 w-4 text-[#C2410C] dark:text-[#FB923C]" />
              <h3 className="text-base font-semibold">Add External Redirect Resource</h3>
            </div>

            <form onSubmit={handleAddSubmit} noValidate className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label htmlFor="custom-title" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Resource Title
                  </label>
                  <input
                    id="custom-title"
                    type="text"
                    value={formState.title}
                    onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                    placeholder="e.g. Rotational Motion Sheet"
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </div>

                <div>
                  <label htmlFor="custom-author" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Author or Publisher
                  </label>
                  <input
                    id="custom-author"
                    type="text"
                    value={formState.author}
                    onChange={(e) => setFormState({ ...formState, author: e.target.value })}
                    placeholder="e.g. Allen / Resonance"
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label htmlFor="custom-subject" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Subject
                  </label>
                  <select
                    id="custom-subject"
                    value={formState.subject}
                    onChange={(e) =>
                      setFormState({ ...formState, subject: e.target.value as Subject })
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="Physics">Physics</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Mathematics">Mathematics</option>
                    <option value="PYQ Archive">PYQ Archive</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="custom-level" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Exam Level
                  </label>
                  <select
                    id="custom-level"
                    value={formState.examLevel}
                    onChange={(e) =>
                      setFormState({ ...formState, examLevel: e.target.value as ExamLevel })
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="Main & Advanced">Main &amp; Advanced</option>
                    <option value="JEE Main">JEE Main</option>
                    <option value="JEE Advanced">JEE Advanced</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="custom-type" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Resource Type
                  </label>
                  <select
                    id="custom-type"
                    value={formState.resourceType}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        resourceType: e.target.value as ResourceType,
                      })
                    }
                    className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-[#EA580C] focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  >
                    <option value="Textbook">Textbook</option>
                    <option value="Problem Bank">Problem Bank</option>
                    <option value="PYQ Papers">PYQ Papers</option>
                    <option value="Formula Sheet">Formula Sheet</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="custom-url" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Destination Redirect URL (https://...)
                </label>
                <input
                  id="custom-url"
                  type="url"
                  value={formState.redirectUrl}
                  onChange={(e) => setFormState({ ...formState, redirectUrl: e.target.value })}
                  placeholder="https://archive.org/details/..."
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label htmlFor="custom-summary" className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Short Description (optional)
                </label>
                <input
                  id="custom-summary"
                  type="text"
                  value={formState.summary}
                  onChange={(e) => setFormState({ ...formState, summary: e.target.value })}
                  placeholder="Key chapters or solution guide notes..."
                  className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-semibold text-[#DC2626] dark:text-red-400">
                  {formError}
                </p>
              )}

              {formSuccess && (
                <p role="status" className="text-xs font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                  {formSuccess}
                </p>
              )}

              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-zinc-800 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
                <span>Add to Catalog</span>
              </button>
            </form>

            {customMaterials.length > 0 && (
              <div className="mt-5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
                <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Custom Redirect Links ({customMaterials.length})
                </p>
                <ul className="mt-2 space-y-2">
                  {customMaterials.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                        {item.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveCustomMaterial(item.id)}
                        aria-label={`Remove custom resource ${item.title}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-[#DC2626] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
