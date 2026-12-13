interface FooterProps {
  onOpenAdmin: () => void;
  onNavigateLibrary: () => void;
}

export function Footer({ onOpenAdmin, onNavigateLibrary }: FooterProps) {
  return (
    <footer className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-zinc-500 sm:flex-row sm:items-center sm:px-6 lg:px-8 dark:text-zinc-400">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-zinc-900 dark:text-zinc-100">JEESTUDIO</span>
          <span aria-hidden="true">·</span>
          <span>Open-access JEE study material &amp; direct mirror portal. No signup required.</span>
        </div>

        <div className="flex flex-wrap items-center gap-5 font-medium text-zinc-600 dark:text-zinc-400">
          <a
            href="#top"
            onClick={onNavigateLibrary}
            className="hover:text-zinc-900 transition-colors dark:hover:text-zinc-100"
          >
            Back to top
          </a>
          <a
            href="#library"
            onClick={onNavigateLibrary}
            className="hover:text-zinc-900 transition-colors dark:hover:text-zinc-100"
          >
            Catalog
          </a>
          <a
            href="#link-builder"
            onClick={onNavigateLibrary}
            className="hover:text-zinc-900 transition-colors dark:hover:text-zinc-100"
          >
            Redirect Link Builder
          </a>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="hover:text-[#C2410C] transition-colors dark:hover:text-[#FB923C]"
          >
            Admin Access
          </button>
        </div>
      </div>
    </footer>
  );
}
