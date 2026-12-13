export type Subject = 'Physics' | 'Chemistry' | 'Mathematics' | 'PYQ Archive';

export type ExamLevel = 'JEE Main' | 'JEE Advanced' | 'Main & Advanced';

export type ResourceType = 'Textbook' | 'Problem Bank' | 'PYQ Papers' | 'Formula Sheet';

export interface MirrorLink {
  id: string;
  label: string;
  host: string;
  url: string;
  format: string;
}

export interface StudyMaterial {
  id: string;
  slug: string;
  title: string;
  author: string;
  subject: Subject;
  examLevel: ExamLevel;
  resourceType: ResourceType;
  edition: string;
  fileSize: string;
  pages: number;
  summary: string;
  chapters: string[];
  keyFormulas: string[];
  coverImage?: string;
  accentHex: string;
  mirrors: MirrorLink[];
  isCustom?: boolean;
  isUploadedPdf?: boolean;
  sourceKind?: 'pdf' | 'drive' | 'mirror';
  driveUrl?: string;
  driveViewUrl?: string;
  downloadUrl?: string;
  uploadedAt?: string;
  downloadCount?: number;
}

export interface CatalogFilters {
  query: string;
  subject: Subject | 'All';
  examLevel: ExamLevel | 'All';
  resourceType: ResourceType | 'All';
  sortBy: 'recommended' | 'title' | 'pages';
}

export interface InboundRedirectParams {
  materialSlug: string | null;
  subject: Subject | 'All';
  referrer: string | null;
  returnUrl: string | null;
  autoRedirect: boolean;
  query: string;
}

export interface CustomMaterialInput {
  title: string;
  author: string;
  subject: Subject;
  examLevel: ExamLevel;
  resourceType: ResourceType;
  redirectUrl: string;
  summary: string;
}
