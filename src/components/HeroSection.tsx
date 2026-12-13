import { useState } from 'react';
import { ArrowRight, Moon, Search, Sun } from 'lucide-react';
import { HERO_DESK_IMAGE } from '../data/materials';
import type { Subject } from '../types/material';

interface HeroSectionProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeSubject: Subject | 'All';
  onSelectSubject: (subject: Subject | 'All') => void;
  referrer: string | null;
  totalCount: number;
  downloadsCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenAdmin: () => void;
}

const SUBJECT_OPTIONS: Array<Subject | 'All'> = [
  'All',
  'Physics',
  'Chemistry',
  'Mathematics',
  'PYQ Archive',
];

export function HeroSection({
  searchQuery,
  onSearchChange,
  activeSubject,
  onSelectSubject,
  referrer,
  totalCount,
  downloadsCount,
  isDark,
  onToggleTheme,
  onOpenAdmin,
}: HeroSectionProps) {
  const [imageError, setImageError] = useState(false);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const libraryEl = document.getElementById('library');
    if (libraryEl) {
      libraryEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="top"
      className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 lg:px-8 lg:pt-12 lg:pb-14">
        <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left column: Headline, value prop, search & quick jump */}
          <div className="flex flex-col justify-between lg:col-span-7">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                {referrer ? (
                  <p className="text-sm font-medium text-[#C2410C] dark:text-[#FB923C]">
                    Arrived from {referrer} · Direct study access unlocked, no signup needed
                  </p>
                ) : (
                  <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    Open Access Repository · Zero Account Required
                  </p>
                )}

                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-pressed={isDark}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex min-h-[36px] items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-white"
                >
                  {isDark ? (
                    <>
                      <Sun aria-hidden="true" className="h-3.5 w-3.5 text-[#FB923C]" />
                      <span>Light Mode</span>
                    </>
                  ) : (
                    <>
                      <Moon aria-hidden="true" className="h-3.5 w-3.5 text-[#C2410C]" />
                      <span>Dark Mode</span>
                    </>
                  )}
                </button>
              </div>

              <h1 className="max-w-2xl text-3xl font-bold tracking-tight text-zinc-900 sm:text-5xl leading-[1.1] [text-wrap:balance] dark:text-zinc-100">
                JEE study material, ready in one click.
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400">
                Browse curated Physics, Chemistry, and Mathematics textbooks, uploaded PDF packs,
                and past-year NTA papers. Every resource opens or redirects immediately without
                registration walls.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={handleSearchSubmit}
                className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <label htmlFor="hero-search" className="sr-only">
                    Search JEE books, authors, or chapters
                  </label>
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500"
                  />
                  <input
                    id="hero-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search by book, author (e.g. Irodov, HCV), or chapter..."
                    className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-white py-2.5 pr-4 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#EA580C] focus:ring-2 focus:ring-[#EA580C]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#C2410C] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
                >
                  <span>Browse Library</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </button>
              </form>

              {/* Interactive Subject Jump Bar */}
              <div
                className="mt-5 flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Quick subject filter"
              >
                {SUBJECT_OPTIONS.map((subj) => {
                  const isActive = activeSubject === subj;
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => {
                        onSelectSubject(subj);
                        const libraryEl = document.getElementById('library');
                        if (libraryEl) {
                          libraryEl.scrollIntoView({ behavior: 'smooth' });
                        }
                      }}
                      className={`min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] ${
                        isActive
                          ? 'bg-zinc-900 text-white dark:bg-[#EA580C] dark:text-white'
                          : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200 hover:text-zinc-900 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
                      }`}
                    >
                      {subj === 'All' ? 'All Subjects' : subj}
                    </button>
                  );
                })}
                <a
                  href="#link-builder"
                  className="inline-flex min-h-[40px] items-center px-2.5 py-2 text-xs font-semibold text-[#C2410C] underline-offset-4 hover:underline whitespace-nowrap shrink-0 md:hidden dark:text-[#FB923C]"
                >
                  Link Builder
                </a>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="inline-flex min-h-[40px] items-center px-2.5 py-2 text-xs font-semibold text-[#C2410C] underline-offset-4 hover:underline whitespace-nowrap shrink-0 md:hidden dark:text-[#FB923C]"
                >
                  Admin
                </button>
              </div>
            </div>
          </div>

          {/* Right column: Full-height editorial desk visual */}
          <div className="lg:col-span-5">
            <div className="relative h-64 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 sm:h-80 lg:h-full lg:min-h-[320px] dark:border-zinc-800 dark:bg-zinc-900">
              {!imageError ? (
                <img
                  src={HERO_DESK_IMAGE}
                  alt="Engineering physics and calculus textbooks with graph paper on a sunlit study desk"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full flex-col justify-between bg-zinc-900 p-6 text-white">
                  <span className="font-mono text-xs text-zinc-300">JEESTUDIO ARCHIVE</span>
                  <div>
                    <p className="text-lg font-semibold">Physics · Chemistry · Mathematics</p>
                    <p className="mt-1 text-sm text-zinc-300">
                      Direct PDF downloads and formula summaries.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Full-width 4-column metric strip below hero split */}
        <div className="mt-10 grid grid-cols-2 gap-6 border-t border-zinc-200 pt-8 sm:grid-cols-4 dark:border-zinc-800">
          <div>
            <p className="font-mono text-2xl font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
              {totalCount}
            </p>
            <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Curated Volumes &amp; PDFs
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
              0
            </p>
            <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Signups or Logins Required
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
              Main &amp; Adv
            </p>
            <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Exam Syllabus Coverage
            </p>
          </div>
          <div>
            <p className="font-mono text-2xl font-semibold text-[#C2410C] tabular-nums dark:text-[#FB923C]">
              {downloadsCount}
            </p>
            <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Total User Downloads
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
