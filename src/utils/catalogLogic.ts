import type {
  CatalogFilters,
  CustomMaterialInput,
  InboundRedirectParams,
  StudyMaterial,
  Subject,
} from '../types/material';

export interface UploadedMaterialApiRecord {
  id: string;
  slug: string;
  title: string;
  author: string;
  subject: Subject;
  examLevel: StudyMaterial['examLevel'];
  resourceType: StudyMaterial['resourceType'];
  edition: string;
  fileSize: string;
  pages: number;
  summary: string;
  sourceKind?: 'pdf' | 'drive';
  fileName?: string;
  driveUrl?: string;
  driveViewUrl?: string;
  uploadedAt: string;
  accentHex: string;
}

const VALID_SUBJECTS: readonly Subject[] = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'PYQ Archive',
];

export function filterMaterials(
  materials: StudyMaterial[],
  filters: CatalogFilters,
): StudyMaterial[] {
  const normalizedQuery = filters.query.trim().toLowerCase();

  const filtered = materials.filter((item) => {
    if (filters.subject !== 'All' && item.subject !== filters.subject) {
      return false;
    }
    if (filters.examLevel !== 'All' && item.examLevel !== filters.examLevel) {
      return false;
    }
    if (filters.resourceType !== 'All' && item.resourceType !== filters.resourceType) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    const searchable = [
      item.title,
      item.author,
      item.subject,
      item.examLevel,
      item.resourceType,
      item.summary,
      ...item.chapters,
    ]
      .join(' ')
      .toLowerCase();
    return searchable.includes(normalizedQuery);
  });

  if (filters.sortBy === 'title') {
    return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
  }
  if (filters.sortBy === 'pages') {
    return [...filtered].sort((a, b) => b.pages - a.pages);
  }
  return filtered;
}

export function normalizeSubjectParam(raw: string | null): Subject | 'All' {
  if (!raw) return 'All';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'physics') return 'Physics';
  if (cleaned === 'chemistry') return 'Chemistry';
  if (cleaned === 'math' || cleaned === 'maths' || cleaned === 'mathematics') {
    return 'Mathematics';
  }
  if (cleaned === 'pyq' || cleaned === 'pyqs' || cleaned === 'pyq-archive') {
    return 'PYQ Archive';
  }
  const exact = VALID_SUBJECTS.find((s) => s.toLowerCase() === cleaned);
  return exact ?? 'All';
}

function parseSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Not a full URL
  }
  return null;
}

export function resolveReturnUrl(
  explicitReturnUrl: string | null | undefined,
  documentReferrer: string | null | undefined,
  currentHref: string,
): string | null {
  let currentUrl: URL | null = null;
  try {
    currentUrl = new URL(currentHref);
  } catch {
    currentUrl = null;
  }

  const candidates = [
    parseSafeHttpUrl(explicitReturnUrl),
    parseSafeHttpUrl(documentReferrer),
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    if (currentUrl) {
      try {
        const parsed = new URL(candidate);
        const isSameRedirectEndpoint =
          parsed.origin === currentUrl.origin &&
          parsed.pathname === currentUrl.pathname &&
          parsed.searchParams.has('material');
        if (isSameRedirectEndpoint) continue;
      } catch {
        continue;
      }
    }
    return candidate;
  }

  return null;
}

export function parseInboundRedirectParams(search: string): InboundRedirectParams {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const materialSlug = (params.get('material') ?? params.get('book') ?? '').trim() || null;
  const rawReferrer = (params.get('ref') ?? params.get('from') ?? params.get('source') ?? '').trim() || null;
  const rawReturn =
    params.get('returnTo') ??
    params.get('returnUrl') ??
    params.get('return') ??
    params.get('back');
  const returnUrl =
    parseSafeHttpUrl(rawReturn) ??
    (rawReferrer && /^https?:\/\//i.test(rawReferrer) ? parseSafeHttpUrl(rawReferrer) : null);

  const redirectFlag = params.get('redirect') ?? params.get('autodownload');
  const autoRedirect = redirectFlag === '1' || redirectFlag === 'true';
  const subject = normalizeSubjectParam(params.get('subject'));
  const query = (params.get('q') ?? '').trim();

  return {
    materialSlug,
    subject,
    referrer: rawReferrer,
    returnUrl,
    autoRedirect,
    query,
  };
}

export function buildRedirectUrl(
  baseOrigin: string,
  options: {
    materialSlug?: string;
    subject?: Subject | 'All';
    referrer?: string;
    returnUrl?: string;
    autoRedirect?: boolean;
  },
): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const params = new URLSearchParams();

  if (options.materialSlug && options.materialSlug.trim()) {
    params.set('material', options.materialSlug.trim());
  } else if (options.subject && options.subject !== 'All') {
    params.set('subject', options.subject.toLowerCase().replace(/\s+/g, '-'));
  }

  if (options.referrer && options.referrer.trim()) {
    params.set('ref', options.referrer.trim());
  }

  if (options.returnUrl && options.returnUrl.trim()) {
    params.set('returnTo', options.returnUrl.trim());
  }

  if (options.autoRedirect && options.materialSlug) {
    params.set('redirect', '1');
  }

  const qs = params.toString();
  return qs ? `${cleanOrigin}/?${qs}` : `${cleanOrigin}/`;
}

export function buildDirectServerRedirectUrl(
  baseOrigin: string,
  materialSlug: string,
): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const slug = materialSlug.trim();
  return slug ? `${cleanOrigin}/r/${encodeURIComponent(slug)}` : `${cleanOrigin}/`;
}

export function validateCustomMaterial(input: CustomMaterialInput): string | null {
  if (!input.title.trim()) {
    return 'Enter a material title.';
  }
  if (!input.author.trim()) {
    return 'Enter an author or source name.';
  }
  const rawUrl = input.redirectUrl.trim();
  if (!rawUrl) {
    return 'Enter a destination redirect URL.';
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return 'Redirect URL must begin with https:// or http://.';
    }
  } catch {
    return 'Enter a valid full URL (e.g. https://example.com/jee-notes.pdf).';
  }
  return null;
}

export function createCustomMaterialRecord(input: CustomMaterialInput): StudyMaterial {
  const cleanTitle = input.title.trim();
  const slugBase = cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const uniqueSuffix = Date.now().toString(36).slice(-4);
  const slug = `${slugBase || 'custom-book'}-${uniqueSuffix}`;
  let host = 'external-mirror';
  try {
    host = new URL(input.redirectUrl.trim()).hostname.replace(/^www\./, '');
  } catch {
    host = 'external-mirror';
  }

  const accentBySubject: Record<Subject, string> = {
    Physics: '#C2410C',
    Chemistry: '#0F766E',
    Mathematics: '#B45309',
    'PYQ Archive': '#27272A',
  };

  return {
    id: slug,
    slug,
    title: cleanTitle,
    author: input.author.trim(),
    subject: input.subject,
    examLevel: input.examLevel,
    resourceType: input.resourceType,
    edition: 'Partner Link',
    fileSize: 'External',
    pages: 120,
    summary:
      input.summary.trim() ||
      `Direct external redirect material for ${input.subject} (${input.examLevel}).`,
    chapters: ['Direct External Study Resource', `${input.subject} Reference Material`],
    keyFormulas: [
      `Direct Mirror Host: ${host}`,
      `Target Exam: ${input.examLevel}`,
    ],
    accentHex: accentBySubject[input.subject],
    mirrors: [
      {
        id: 'custom-primary',
        label: 'Partner Redirect Mirror',
        host,
        url: input.redirectUrl.trim(),
        format: 'External Redirect',
      },
    ],
    isCustom: true,
  };
}

export interface NormalizedDriveUrlResult {
  valid: boolean;
  directUrl: string;
  viewUrl: string;
  host: string;
  error?: string;
}

const ALLOWED_DRIVE_HOSTS = new Set([
  'drive.google.com',
  'docs.google.com',
  'drive.usercontent.google.com',
]);

export function normalizeDriveUrl(rawUrl: string): NormalizedDriveUrlResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      directUrl: '',
      viewUrl: '',
      host: '',
      error: 'Enter a Google Drive link.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      directUrl: '',
      viewUrl: '',
      host: '',
      error: 'Enter a valid full Google Drive URL (https://drive.google.com/...).',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      valid: false,
      directUrl: '',
      viewUrl: '',
      host: '',
      error: 'Google Drive link must begin with https://.',
    };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_DRIVE_HOSTS.has(host)) {
    return {
      valid: false,
      directUrl: '',
      viewUrl: '',
      host: '',
      error: 'Use a valid drive.google.com or docs.google.com share link.',
    };
  }

  const viewUrl = parsed.toString();

  if (host === 'drive.google.com') {
    const fileMatch = parsed.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/);
    if (fileMatch) {
      return {
        valid: true,
        directUrl: `https://drive.google.com/uc?export=download&id=${fileMatch[1]}`,
        viewUrl,
        host,
      };
    }

    const idParam = parsed.searchParams.get('id');
    if (
      idParam &&
      /^[a-zA-Z0-9_-]+$/.test(idParam) &&
      (parsed.pathname === '/open' || parsed.pathname === '/uc')
    ) {
      return {
        valid: true,
        directUrl: `https://drive.google.com/uc?export=download&id=${idParam}`,
        viewUrl,
        host,
      };
    }
  }

  if (host === 'docs.google.com') {
    const docMatch = parsed.pathname.match(/^\/document\/d\/([a-zA-Z0-9_-]+)/);
    if (docMatch) {
      return {
        valid: true,
        directUrl: `https://docs.google.com/document/d/${docMatch[1]}/export?format=pdf`,
        viewUrl,
        host,
      };
    }
    const slidesMatch = parsed.pathname.match(/^\/presentation\/d\/([a-zA-Z0-9_-]+)/);
    if (slidesMatch) {
      return {
        valid: true,
        directUrl: `https://docs.google.com/presentation/d/${slidesMatch[1]}/export/pdf`,
        viewUrl,
        host,
      };
    }
    const sheetMatch = parsed.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (sheetMatch) {
      return {
        valid: true,
        directUrl: `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/export?format=pdf`,
        viewUrl,
        host,
      };
    }
  }

  return {
    valid: true,
    directUrl: viewUrl,
    viewUrl,
    host,
  };
}

export function mapUploadedRecordToMaterial(
  record: UploadedMaterialApiRecord,
  downloadCount = 0,
): StudyMaterial {
  const isDrive = record.sourceKind === 'drive' && Boolean(record.driveUrl);

  if (isDrive && record.driveUrl) {
    const viewUrl = record.driveViewUrl || record.driveUrl;
    const mirrors = [
      {
        id: 'drive-direct',
        label: 'Google Drive Direct Download',
        host: 'drive.google.com',
        url: record.driveUrl,
        format: 'Drive Direct',
      },
    ];
    if (viewUrl !== record.driveUrl) {
      mirrors.push({
        id: 'drive-view',
        label: 'Google Drive Preview Page',
        host: 'drive.google.com',
        url: viewUrl,
        format: 'Drive Viewer',
      });
    }

    return {
      id: record.id,
      slug: record.slug,
      title: record.title,
      author: record.author,
      subject: record.subject,
      examLevel: record.examLevel,
      resourceType: record.resourceType,
      edition: record.edition || 'Google Drive',
      fileSize: record.fileSize || 'Drive Link',
      pages: record.pages,
      summary: record.summary,
      chapters: [
        `Google Drive Resource (${record.subject})`,
        `${record.examLevel} · 1-Click Direct Access`,
      ],
      keyFormulas: [
        `Direct Drive Download: ${record.driveUrl}`,
        `Added via JEESTUDIO Admin`,
      ],
      accentHex: record.accentHex || '#C2410C',
      mirrors,
      isUploadedPdf: false,
      sourceKind: 'drive',
      driveUrl: record.driveUrl,
      driveViewUrl: viewUrl,
      downloadUrl: `/api/materials/${record.id}/download`,
      uploadedAt: record.uploadedAt,
      downloadCount,
    };
  }

  const fileLabel = record.fileName || `${record.slug}.pdf`;
  const downloadPath = `/api/materials/${record.id}/download`;
  return {
    id: record.id,
    slug: record.slug,
    title: record.title,
    author: record.author,
    subject: record.subject,
    examLevel: record.examLevel,
    resourceType: record.resourceType,
    edition: record.edition || 'Admin PDF',
    fileSize: record.fileSize,
    pages: record.pages,
    summary: record.summary,
    chapters: [
      `Uploaded PDF Document (${fileLabel})`,
      `${record.subject} · ${record.examLevel}`,
    ],
    keyFormulas: [
      `Direct PDF Download: ${fileLabel}`,
      `Size: ${record.fileSize}`,
    ],
    accentHex: record.accentHex || '#C2410C',
    mirrors: [
      {
        id: 'direct-pdf',
        label: 'JEESTUDIO Direct PDF Download',
        host: 'jeestudio-pdf',
        url: downloadPath,
        format: `PDF · ${record.fileSize}`,
      },
    ],
    isUploadedPdf: true,
    sourceKind: 'pdf',
    downloadUrl: downloadPath,
    uploadedAt: record.uploadedAt,
    downloadCount,
  };
}

export function generateStudyPackContent(material: StudyMaterial): string {
  const divider = '='.repeat(64);
  const lines: string[] = [
    'JEESTUDIO — DIRECT STUDY REFERENCE PACK (NO SIGNUP REQUIRED)',
    divider,
    `Title:         ${material.title}`,
    `Author/Source: ${material.author}`,
    `Subject:       ${material.subject}`,
    `Exam Target:   ${material.examLevel}`,
    `Type:          ${material.resourceType} (${material.edition})`,
    divider,
    '',
    'OVERVIEW',
    material.summary,
    '',
    'COVERED CHAPTERS & SYLLABUS SCOPE',
    ...material.chapters.map((ch, idx) => `  ${idx + 1}. ${ch}`),
    '',
    'HIGH-YIELD FORMULAS & REVISION NOTES',
    ...material.keyFormulas.map((f) => `  • ${f}`),
    '',
    'EXTERNAL REDIRECT MIRRORS',
    ...material.mirrors.map((m) => `  - ${m.label} (${m.host}): ${m.url}`),
    '',
    divider,
    'Generated locally by JEESTUDIO — Instant Open Access.',
  ];
  return lines.join('\n');
}
