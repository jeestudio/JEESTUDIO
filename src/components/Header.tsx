interface HeaderProps {
  savedCount: number;
  activeView: 'library' | 'admin';
  onOpenSaved: () => void;
  onNavigateLibrary: (subject?: 'All' | 'PYQ Archive') => void;
  onNavigateLinkBuilder: () => void;
  onNavigateAdmin: () => void;
}

export function Header({
  savedCount,
  activeView,
  onOpenSaved,
  onNavigateLibrary,
  onNavigateLinkBuilder,
  onNavigateAdmin,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single text wordmark */}
        <a
          href="#top"
          onClick={() => onNavigateLibrary('All')}
          className="text-xl font-bold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] dark:text-zinc-100"
        >
          JEESTUDIO
        </a>

        {/* Zone 2: Concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-400"
        >
          <a
            href="#library"
            onClick={(e) => {
              e.preventDefault();
              onNavigateLibrary('All');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] ${
              activeView === 'library'
                ? 'text-zinc-900 dark:text-zinc-100'
                : 'hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Library
          </a>
          <a
            href="#library"
            onClick={(e) => {
              e.preventDefault();
              onNavigateLibrary('PYQ Archive');
            }}
            className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] dark:hover:text-zinc-100"
          >
            PYQ Archive
          </a>
          <a
            href="#link-builder"
            onClick={(e) => {
              e.preventDefault();
              onNavigateLinkBuilder();
            }}
            className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] dark:hover:text-zinc-100"
          >
            Link Builder
          </a>
          <button
            type="button"
            onClick={onNavigateAdmin}
            className={`transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#EA580C] ${
              activeView === 'admin'
                ? 'font-semibold text-[#C2410C] dark:text-[#FB923C]'
                : 'hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Admin
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenSaved}
            className="min-h-[40px] rounded-lg bg-[#C2410C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#9A3412] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA580C] dark:bg-[#EA580C] dark:hover:bg-[#C2410C]"
          >
            {savedCount > 0 ? `Saved List (${savedCount})` : 'Saved List'}
          </button>
        </div>
      </div>
    </header>
  );
}
