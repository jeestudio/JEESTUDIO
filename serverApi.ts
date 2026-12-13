import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { buildZipArchive, type ZipEntryInput } from './serverZip';
import { STUDY_MATERIALS } from './src/data/materials';
import {
  filterMaterials,
  generateStudyPackContent,
  mapUploadedRecordToMaterial,
  normalizeDriveUrl,
  normalizeSubjectParam,
} from './src/utils/catalogLogic';

export interface UploadedMaterialRecord {
  id: string;
  slug: string;
  title: string;
  author: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'PYQ Archive';
  examLevel: 'JEE Main' | 'JEE Advanced' | 'Main & Advanced';
  resourceType: 'Textbook' | 'Problem Bank' | 'PYQ Papers' | 'Formula Sheet';
  edition: string;
  fileSize: string;
  pages: number;
  summary: string;
  sourceKind?: 'pdf' | 'drive';
  fileName?: string;
  storedFileName?: string;
  driveUrl?: string;
  driveViewUrl?: string;
  uploadedAt: string;
  accentHex: string;
}

export interface StoreData {
  adminHash: string | null;
  uploadedMaterials: UploadedMaterialRecord[];
  downloadCounts: Record<string, number>;
}

const ROOT_DIR = process.cwd();
const DATA_DIR = path.resolve(ROOT_DIR, 'data');
const UPLOAD_DIR = path.resolve(ROOT_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const TIGRIS_STORE_KEY = 'data/store.json';
const MAX_PDF_BYTES = 20 * 1024 * 1024;
const NETLIFY_INLINE_MAX_BYTES = 4.5 * 1024 * 1024;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const VALID_SUBJECTS = new Set(['Physics', 'Chemistry', 'Mathematics', 'PYQ Archive']);
const VALID_LEVELS = new Set(['JEE Main', 'JEE Advanced', 'Main & Advanced']);
const VALID_TYPES = new Set([
  'Textbook',
  'Problem Bank',
  'PYQ Papers',
  'Formula Sheet',
]);

const SUBJECT_ACCENTS: Record<string, string> = {
  Physics: '#C2410C',
  Chemistry: '#0F766E',
  Mathematics: '#B45309',
  'PYQ Archive': '#27272A',
};

interface TigrisConfig {
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  endpoint: string;
  region: string;
}

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeS3Endpoint(raw: string, bucket: string): string {
  const cleaned = cleanEnvValue(raw);
  if (!cleaned) return 'https://t3.storage.dev';
  const withScheme = /^https?:\/\//i.test(cleaned)
    ? cleaned
    : `https://${cleaned}`;
  try {
    const parsed = new URL(withScheme);
    if (bucket && parsed.hostname.toLowerCase().startsWith(`${bucket.toLowerCase()}.`)) {
      parsed.hostname = parsed.hostname.slice(bucket.length + 1);
    }
    return parsed.origin;
  } catch {
    return 'https://t3.storage.dev';
  }
}

function getTigrisEnvPresence() {
  const accessKeyId = cleanEnvValue(
    process.env.TIGRIS_STORAGE_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID ||
      process.env.TIGRIS_ACCESS_KEY_ID ||
      process.env.TIGRIS_ACCESS_KEY ||
      process.env.TIGRIS_API_KEY,
  );

  const secretAccessKey = cleanEnvValue(
    process.env.TIGRIS_STORAGE_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      process.env.TIGRIS_SECRET_ACCESS_KEY ||
      process.env.TIGRIS_SECRET_KEY,
  );

  const bucket = cleanEnvValue(
    process.env.TIGRIS_STORAGE_BUCKET ||
      process.env.TIGRIS_BUCKET_NAME ||
      process.env.TIGRIS_BUCKET ||
      process.env.AWS_BUCKET_NAME,
  );

  const endpoint = normalizeS3Endpoint(
    process.env.TIGRIS_STORAGE_ENDPOINT ||
      process.env.TIGRIS_ENDPOINT ||
      process.env.AWS_ENDPOINT_URL_S3 ||
      process.env.AWS_ENDPOINT_URL ||
      'https://t3.storage.dev',
    bucket,
  );

  const region = cleanEnvValue(process.env.AWS_REGION) || 'auto';

  return { accessKeyId, secretAccessKey, bucket, endpoint, region };
}

function getTigrisConfig(): TigrisConfig | null {
  const { accessKeyId, secretAccessKey, bucket, endpoint, region } =
    getTigrisEnvPresence();

  if (!accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }

  return { accessKeyId, secretAccessKey, bucket, endpoint, region };
}

let cachedS3Client: { key: string; client: S3Client } | null = null;
const corsConfiguredBuckets = new Set<string>();

function getTigrisClient(): { client: S3Client; bucket: string } | null {
  const cfg = getTigrisConfig();
  if (!cfg) return null;
  const cacheKey = `${cfg.endpoint}|${cfg.bucket}|${cfg.accessKeyId}`;
  if (!cachedS3Client || cachedS3Client.key !== cacheKey) {
    cachedS3Client = {
      key: cacheKey,
      client: new S3Client({
        region: cfg.region,
        endpoint: cfg.endpoint,
        forcePathStyle: false,
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      }),
    };
  }
  return { client: cachedS3Client.client, bucket: cfg.bucket };
}

async function ensureTigrisCors(
  client: S3Client,
  bucket: string,
): Promise<string | null> {
  if (corsConfiguredBuckets.has(bucket)) return null;
  try {
    await client.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: ['*'],
              AllowedMethods: ['GET', 'PUT', 'POST', 'HEAD', 'DELETE'],
              AllowedHeaders: ['*'],
              ExposeHeaders: ['ETag'],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
    corsConfiguredBuckets.add(bucket);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Unable to auto-configure bucket CORS.';
  }
}

export function isTigrisConfigured(): boolean {
  return getTigrisConfig() !== null;
}

function isServerlessRuntime(): boolean {
  return Boolean(
    process.env.NETLIFY === 'true' ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT,
  );
}

const FALLBACK_RANDOM_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  const explicit = (process.env.SESSION_SECRET || '').trim();
  if (explicit) return explicit;

  const seedParts = [
    (process.env.ADMIN_PASSCODE || '').trim(),
    (
      process.env.TIGRIS_STORAGE_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY ||
      process.env.TIGRIS_SECRET_ACCESS_KEY ||
      ''
    ).trim(),
    (
      process.env.TIGRIS_STORAGE_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID ||
      process.env.TIGRIS_ACCESS_KEY_ID ||
      ''
    ).trim(),
  ].filter(Boolean);

  if (seedParts.length > 0) {
    return crypto
      .createHash('sha256')
      .update(`jeestudio-session-v1:${seedParts.join(':')}`)
      .digest('hex');
  }

  return FALLBACK_RANDOM_SECRET;
}

function ensureLocalStorage(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      adminHash: null,
      uploadedMaterials: [],
      downloadCounts: {},
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
  }
}

function normalizeStore(parsed: Partial<StoreData> | null | undefined): StoreData {
  return {
    adminHash: typeof parsed?.adminHash === 'string' ? parsed.adminHash : null,
    uploadedMaterials: Array.isArray(parsed?.uploadedMaterials)
      ? parsed.uploadedMaterials
      : [],
    downloadCounts:
      parsed?.downloadCounts && typeof parsed.downloadCounts === 'object'
        ? parsed.downloadCounts
        : {},
  };
}

function isNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    anyErr.name === 'NoSuchKey' ||
    anyErr.name === 'NotFound' ||
    anyErr.Code === 'NoSuchKey' ||
    anyErr.$metadata?.httpStatusCode === 404
  );
}

async function readStore(): Promise<StoreData> {
  const tigris = getTigrisClient();
  if (tigris) {
    try {
      const result = await tigris.client.send(
        new GetObjectCommand({
          Bucket: tigris.bucket,
          Key: TIGRIS_STORE_KEY,
        }),
      );
      const text = await result.Body?.transformToString('utf8');
      if (!text) {
        return normalizeStore(null);
      }
      return normalizeStore(JSON.parse(text) as Partial<StoreData>);
    } catch (err) {
      if (isNotFoundError(err)) {
        return normalizeStore(null);
      }
      throw err;
    }
  }

  if (isServerlessRuntime()) {
    return normalizeStore(null);
  }

  ensureLocalStorage();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    return normalizeStore(JSON.parse(raw) as Partial<StoreData>);
  } catch {
    return normalizeStore(null);
  }
}

async function writeStore(store: StoreData): Promise<void> {
  const tigris = getTigrisClient();
  if (tigris) {
    await tigris.client.send(
      new PutObjectCommand({
        Bucket: tigris.bucket,
        Key: TIGRIS_STORE_KEY,
        Body: JSON.stringify(store, null, 2),
        ContentType: 'application/json',
      }),
    );
    return;
  }

  if (isServerlessRuntime()) {
    throw new Error(
      'Tigris storage is not configured. Set TIGRIS_STORAGE_ACCESS_KEY_ID, TIGRIS_STORAGE_SECRET_ACCESS_KEY, and TIGRIS_STORAGE_BUCKET in Netlify environment variables.',
    );
  }

  ensureLocalStorage();
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function getPdfObjectKey(storedFileName: string): string {
  return `uploads/${path.basename(storedFileName)}`;
}

function resolveLocalUploadPath(storedFileName: string): string | null {
  const safeBase = path.basename(storedFileName);
  const resolved = path.resolve(UPLOAD_DIR, safeBase);
  if (!resolved.startsWith(`${UPLOAD_DIR}${path.sep}`)) {
    return null;
  }
  return resolved;
}

async function savePdfBuffer(storedFileName: string, pdfBuffer: Buffer): Promise<void> {
  const tigris = getTigrisClient();
  if (tigris) {
    await tigris.client.send(
      new PutObjectCommand({
        Bucket: tigris.bucket,
        Key: getPdfObjectKey(storedFileName),
        Body: pdfBuffer,
        ContentType: 'application/pdf',
      }),
    );
    return;
  }

  if (isServerlessRuntime()) {
    throw new Error(
      'Tigris storage is not configured. Set TIGRIS_STORAGE_ACCESS_KEY_ID, TIGRIS_STORAGE_SECRET_ACCESS_KEY, and TIGRIS_STORAGE_BUCKET in Netlify environment variables.',
    );
  }

  ensureLocalStorage();
  const filePath = resolveLocalUploadPath(storedFileName);
  if (!filePath) {
    throw new Error('Invalid upload file path.');
  }
  fs.writeFileSync(filePath, pdfBuffer);
}

async function readPdfBuffer(storedFileName: string): Promise<Buffer | null> {
  const tigris = getTigrisClient();
  if (tigris) {
    try {
      const res = await tigris.client.send(
        new GetObjectCommand({
          Bucket: tigris.bucket,
          Key: getPdfObjectKey(storedFileName),
        }),
      );
      const bytes = await res.Body?.transformToByteArray();
      return bytes ? Buffer.from(bytes) : null;
    } catch (err) {
      if (isNotFoundError(err)) return null;
      throw err;
    }
  }

  const filePath = resolveLocalUploadPath(storedFileName);
  if (!filePath || !fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath);
}

async function headTigrisPdf(storedFileName: string): Promise<number | null> {
  const tigris = getTigrisClient();
  if (!tigris) return null;
  try {
    const head = await tigris.client.send(
      new HeadObjectCommand({
        Bucket: tigris.bucket,
        Key: getPdfObjectKey(storedFileName),
      }),
    );
    return typeof head.ContentLength === 'number' ? head.ContentLength : null;
  } catch (err) {
    if (isNotFoundError(err)) return null;
    throw err;
  }
}

async function deletePdfObject(storedFileName: string): Promise<void> {
  const tigris = getTigrisClient();
  if (tigris) {
    try {
      await tigris.client.send(
        new DeleteObjectCommand({
          Bucket: tigris.bucket,
          Key: getPdfObjectKey(storedFileName),
        }),
      );
    } catch {
      // Ignore missing key on cleanup
    }
    return;
  }

  const filePath = resolveLocalUploadPath(storedFileName);
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

function hashPassword(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(passcode, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function verifyEnvPasscode(candidate: string, envPasscode: string): boolean {
  const candidateBuf = Buffer.from(candidate, 'utf8');
  const expectedBuf = Buffer.from(envPasscode, 'utf8');
  if (candidateBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(candidateBuf, expectedBuf);
}

function signToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ role: 'admin', exp: Date.now() + SESSION_TTL_MS }),
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, providedSig] = parts;
  if (!payload || !providedSig) return false;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { role?: string; exp?: number };
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token || !verifyToken(token)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function sanitizeSafeId(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,90}$/.test(clean)) return null;
  return clean;
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'study-material.pdf');
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '-');
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

function deriveTitleFromFileName(fileName: string): string {
  const stem = path
    .basename(fileName || '', path.extname(fileName || ''))
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return stem || 'JEE Study PDF';
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHref(raw: string): string {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid external URLs
  }
  return '#';
}

function buildApiRouter(): express.Router {
  const router = express.Router();

  router.get('/materials', async (_req, res) => {
    try {
      const store = await readStore();
      const totalDownloads = Object.values(store.downloadCounts).reduce(
        (sum, count) => sum + (Number.isFinite(count) ? count : 0),
        0,
      );
      res.json({
        uploadedMaterials: store.uploadedMaterials,
        downloadCounts: store.downloadCounts,
        totalDownloads,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load materials.',
      });
    }
  });

  router.get('/materials/download-all', async (req, res) => {
    try {
      const store = await readStore();
      const subjectParam =
        typeof req.query.subject === 'string' ? req.query.subject : null;
      const subjectFilter = normalizeSubjectParam(subjectParam);
      const examRaw =
        typeof req.query.examLevel === 'string' ? req.query.examLevel : 'All';
      const examFilter = VALID_LEVELS.has(examRaw)
        ? (examRaw as UploadedMaterialRecord['examLevel'])
        : 'All';
      const typeRaw =
        typeof req.query.resourceType === 'string' ? req.query.resourceType : 'All';
      const typeFilter = VALID_TYPES.has(typeRaw)
        ? (typeRaw as UploadedMaterialRecord['resourceType'])
        : 'All';
      const queryFilter = typeof req.query.q === 'string' ? req.query.q : '';

      const serverMapped = store.uploadedMaterials.map((rec) =>
        mapUploadedRecordToMaterial(rec, store.downloadCounts[rec.id] ?? 0),
      );
      const combined = filterMaterials([...serverMapped, ...STUDY_MATERIALS], {
        query: queryFilter,
        subject: subjectFilter,
        examLevel: examFilter,
        resourceType: typeFilter,
        sortBy: 'recommended',
      });

      const entries: ZipEntryInput[] = [];
      const indexSections: string[] = [
        'JEESTUDIO — COMPLETE STUDY MATERIAL BUNDLE (ONE-CLICK ACCESS)',
        '='.repeat(68),
        `Filter: ${subjectFilter} | Total Resources: ${combined.length}`,
        `Generated: ${new Date().toISOString()}`,
        '',
      ];

      const htmlCards: string[] = [];

      for (const item of combined) {
        indexSections.push(generateStudyPackContent(item));
        indexSections.push('');

        const uploadedRecord = store.uploadedMaterials.find((u) => u.id === item.id);
        let pdfEntryLabel = '';
        if (uploadedRecord && uploadedRecord.storedFileName) {
          const pdfData = await readPdfBuffer(uploadedRecord.storedFileName);
          if (pdfData) {
            const safeName = sanitizeFileName(
              uploadedRecord.fileName || `${uploadedRecord.slug}.pdf`,
            );
            entries.push({
              name: `pdfs/${safeName}`,
              data: pdfData,
            });
            pdfEntryLabel = `pdfs/${safeName}`;
          }
        }

        const primaryUrl = item.driveUrl || item.mirrors[0]?.url || '';
        const safeExternal = primaryUrl.startsWith('/api/') ? '' : safeHref(primaryUrl);
        const actionLink = pdfEntryLabel
          ? `<a href="${escapeHtml(pdfEntryLabel)}">Open Bundled PDF (${escapeHtml(item.fileSize)})</a>`
          : safeExternal !== '#'
            ? `<a href="${escapeHtml(safeExternal)}" target="_blank" rel="noopener noreferrer">One-Click Download (${escapeHtml(item.sourceKind === 'drive' ? 'Google Drive' : item.mirrors[0]?.host || 'Mirror')})</a>`
            : '';

        htmlCards.push(
          `<article class="card"><div class="meta">${escapeHtml(item.subject)} &middot; ${escapeHtml(item.examLevel)} &middot; ${escapeHtml(item.fileSize)}</div><h2>${escapeHtml(item.title)}</h2><p class="author">${escapeHtml(item.author)}</p><p>${escapeHtml(item.summary)}</p><div class="actions">${actionLink}</div></article>`,
        );
      }

      const htmlDoc = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>JEESTUDIO — All Materials (${escapeHtml(subjectFilter)})</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; background: #fafafa; color: #18181b; margin: 0; padding: 32px 20px; }
  .wrap { max-width: 960px; margin: 0 auto; }
  header { border-bottom: 2px solid #ea580c; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { margin: 0 0 6px; font-size: 24px; }
  .sub { margin: 0; color: #52525b; font-size: 14px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
  .card { background: #fff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 16px; display: flex; flex-direction: column; justify-content: space-between; }
  .meta { font-size: 12px; color: #c2410c; font-weight: 600; }
  h2 { font-size: 16px; margin: 8px 0 4px; }
  .author { font-size: 12px; color: #52525b; margin: 0 0 8px; }
  p { font-size: 13px; color: #3f3f46; line-height: 1.5; margin: 0 0 12px; }
  .actions a { display: inline-block; background: #c2410c; color: #fff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 8px 14px; border-radius: 7px; }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <h1>JEESTUDIO — One-Click Study Materials Directory</h1>
      <p class="sub">Scope: ${escapeHtml(subjectFilter)} &middot; ${combined.length} resources &middot; Bundled PDFs are inside the pdfs/ folder.</p>
    </header>
    <div class="grid">${htmlCards.join('')}</div>
  </div>
</body>
</html>`;

      entries.unshift(
        {
          name: 'JEESTUDIO-One-Click-Links.html',
          data: Buffer.from(htmlDoc, 'utf8'),
        },
        {
          name: 'JEESTUDIO-All-Materials-Index.txt',
          data: Buffer.from(indexSections.join('\n'), 'utf8'),
        },
      );

      store.downloadCounts['all-materials-bundle'] =
        (store.downloadCounts['all-materials-bundle'] || 0) + 1;
      await writeStore(store);

      const zipBuffer = buildZipArchive(entries);
      const slugSuffix =
        subjectFilter === 'All'
          ? 'all'
          : subjectFilter.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="jeestudio-${slugSuffix}-materials.zip"`,
      );
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to build download bundle.',
      });
    }
  });

  router.post('/materials/:id/track', async (req, res) => {
    try {
      const safeId = sanitizeSafeId(req.params.id);
      if (!safeId) {
        res.status(400).json({ error: 'Invalid material identifier.' });
        return;
      }
      const store = await readStore();
      store.downloadCounts[safeId] = (store.downloadCounts[safeId] || 0) + 1;
      await writeStore(store);
      const totalDownloads = Object.values(store.downloadCounts).reduce(
        (sum, count) => sum + count,
        0,
      );
      res.json({
        id: safeId,
        downloads: store.downloadCounts[safeId],
        totalDownloads,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to track download.',
      });
    }
  });

  async function handleDirectMaterialDownload(
    res: Response,
    rawId: string,
    options?: { fallthroughOnNotFound?: boolean },
  ): Promise<boolean> {
    try {
      const safeId = sanitizeSafeId(rawId);
      if (!safeId) {
        if (options?.fallthroughOnNotFound) return false;
        res.status(400).json({ error: 'Invalid material identifier.' });
        return true;
      }

      const store = await readStore();
      const record = store.uploadedMaterials.find(
        (m) => m.id === safeId || m.slug === safeId,
      );

      if (!record) {
        const builtin = STUDY_MATERIALS.find(
          (m) => m.id === safeId || m.slug === safeId,
        );
        const targetUrl = builtin?.driveUrl || builtin?.mirrors[0]?.url;
        if (builtin && targetUrl) {
          store.downloadCounts[builtin.id] = (store.downloadCounts[builtin.id] || 0) + 1;
          await writeStore(store);
          res.redirect(302, targetUrl);
          return true;
        }
        if (options?.fallthroughOnNotFound) return false;
        res.status(404).json({ error: 'Material not found.' });
        return true;
      }

      if (record.sourceKind === 'drive' && record.driveUrl) {
        const check = normalizeDriveUrl(record.driveUrl);
        if (!check.valid) {
          res.status(400).json({ error: 'Stored Drive link is invalid.' });
          return true;
        }
        store.downloadCounts[record.id] = (store.downloadCounts[record.id] || 0) + 1;
        await writeStore(store);
        res.redirect(302, check.directUrl);
        return true;
      }

      if (!record.storedFileName) {
        res.status(404).json({ error: 'Uploaded PDF not found.' });
        return true;
      }

      const downloadName = sanitizeFileName(record.fileName || `${record.slug}.pdf`);
      const tigris = getTigrisClient();

      if (tigris) {
        const sizeBytes = await headTigrisPdf(record.storedFileName);
        if (sizeBytes === null) {
          res.status(404).json({ error: 'PDF file is missing on Tigris storage.' });
          return true;
        }

        store.downloadCounts[record.id] = (store.downloadCounts[record.id] || 0) + 1;
        await writeStore(store);

        // On serverless runtimes, large PDFs (> 4.5 MB) exceed the Lambda payload limit,
        // so redirect to a short-lived Tigris presigned GET URL.
        if (isServerlessRuntime() && sizeBytes > NETLIFY_INLINE_MAX_BYTES) {
          const signedUrl = await getSignedUrl(
            tigris.client,
            new GetObjectCommand({
              Bucket: tigris.bucket,
              Key: getPdfObjectKey(record.storedFileName),
              ResponseContentDisposition: `attachment; filename="${downloadName}"`,
              ResponseContentType: 'application/pdf',
            }),
            { expiresIn: 300 },
          );
          res.redirect(302, signedUrl);
          return true;
        }

        const pdfBuffer = await readPdfBuffer(record.storedFileName);
        if (!pdfBuffer) {
          res.status(404).json({ error: 'PDF file is missing on Tigris storage.' });
          return true;
        }

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${downloadName}"`,
        );
        res.send(pdfBuffer);
        return true;
      }

      const filePath = resolveLocalUploadPath(record.storedFileName);
      if (!filePath || !fs.existsSync(filePath)) {
        res.status(404).json({ error: 'PDF file is missing on server.' });
        return true;
      }

      store.downloadCounts[record.id] = (store.downloadCounts[record.id] || 0) + 1;
      await writeStore(store);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${downloadName}"`,
      );
      res.sendFile(filePath);
      return true;
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to download material.',
      });
      return true;
    }
  }

  router.get('/materials/:id/download', async (req, res) => {
    await handleDirectMaterialDownload(res, req.params.id);
  });

  router.get('/r/:id', async (req, res) => {
    await handleDirectMaterialDownload(res, req.params.id);
  });

  router.get('/redirect', async (req, res) => {
    const rawSlug =
      typeof req.query.material === 'string'
        ? req.query.material
        : typeof req.query.book === 'string'
          ? req.query.book
          : '';
    if (!rawSlug.trim()) {
      res.redirect(302, '/');
      return;
    }
    await handleDirectMaterialDownload(res, rawSlug);
  });

  router.get('/admin/status', async (req, res) => {
    try {
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      const store = await readStore();
      const configured = Boolean(envPasscode) || Boolean(store.adminHash);
      const token = getBearerToken(req);
      const authenticated = Boolean(token && verifyToken(token));
      const presence = getTigrisEnvPresence();
      res.json({
        configured,
        authenticated,
        tigrisEnabled: isTigrisConfigured(),
        ...(authenticated
          ? {
              storageDiagnostics: {
                hasAccessKey: Boolean(presence.accessKeyId),
                hasSecretKey: Boolean(presence.secretAccessKey),
                hasBucket: Boolean(presence.bucket),
              },
            }
          : {}),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to check admin status.',
      });
    }
  });

  router.post('/admin/setup', async (req, res) => {
    try {
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      const store = await readStore();
      if (envPasscode || store.adminHash) {
        res.status(409).json({
          error: 'Admin passcode is already configured. Please sign in.',
        });
        return;
      }
      const passcode =
        typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
      if (passcode.length < 6) {
        res
          .status(400)
          .json({ error: 'Admin passcode must be at least 6 characters.' });
        return;
      }
      store.adminHash = hashPassword(passcode);
      await writeStore(store);
      const token = signToken();
      res.status(201).json({ token, configured: true, authenticated: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to configure admin passcode.',
      });
    }
  });

  router.post('/admin/login', async (req, res) => {
    try {
      const envPasscode = (process.env.ADMIN_PASSCODE || '').trim();
      const store = await readStore();
      const passcode =
        typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';

      if (!passcode) {
        res.status(400).json({ error: 'Enter your admin passcode.' });
        return;
      }

      if (!envPasscode && !store.adminHash) {
        res.status(400).json({ error: 'Admin passcode has not been set up yet.' });
        return;
      }

      const valid = envPasscode
        ? verifyEnvPasscode(passcode, envPasscode)
        : Boolean(store.adminHash && verifyPasswordHash(passcode, store.adminHash));

      if (!valid) {
        res.status(401).json({ error: 'Incorrect admin passcode.' });
        return;
      }

      const token = signToken();
      res.json({ token, authenticated: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to sign in.',
      });
    }
  });

  router.get('/admin/analytics', requireAdmin, async (_req, res) => {
    try {
      const store = await readStore();
      const totalDownloads = Object.values(store.downloadCounts).reduce(
        (sum, count) => sum + (Number.isFinite(count) ? count : 0),
        0,
      );
      res.json({
        uploadedMaterials: store.uploadedMaterials,
        downloadCounts: store.downloadCounts,
        totalDownloads,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load analytics.',
      });
    }
  });

  router.post('/admin/upload-url', requireAdmin, async (req, res) => {
    try {
      const tigris = getTigrisClient();
      if (!tigris) {
        res.status(400).json({
          error: 'Tigris storage keys are not configured on the server.',
        });
        return;
      }

      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const fileName =
        typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
      const fileSizeBytes = Number(req.body?.fileSizeBytes);

      if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
        res.status(400).json({ error: 'Invalid PDF file size.' });
        return;
      }
      if (fileSizeBytes > MAX_PDF_BYTES) {
        res.status(413).json({ error: 'PDF exceeds the 20 MB upload limit.' });
        return;
      }

      const title = rawTitle || deriveTitleFromFileName(fileName);
      const slugBase = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 48);
      const suffix = crypto.randomBytes(3).toString('hex');
      const id = `${slugBase || 'jee-material'}-${suffix}`;
      const storedFileName = `${id}.pdf`;

      const corsWarning = await ensureTigrisCors(tigris.client, tigris.bucket);

      const uploadUrl = await getSignedUrl(
        tigris.client,
        new PutObjectCommand({
          Bucket: tigris.bucket,
          Key: getPdfObjectKey(storedFileName),
          ContentType: 'application/pdf',
        }),
        { expiresIn: 300 },
      );

      res.json({
        id,
        storedFileName,
        uploadUrl,
        ...(corsWarning ? { corsWarning } : {}),
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create Tigris upload URL.',
      });
    }
  });

  router.post('/admin/materials', requireAdmin, async (req, res) => {
    try {
      const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const rawAuthor = typeof req.body?.author === 'string' ? req.body.author.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const examLevel =
        typeof req.body?.examLevel === 'string' ? req.body.examLevel.trim() : '';
      const resourceType =
        typeof req.body?.resourceType === 'string' ? req.body.resourceType.trim() : '';
      const summary =
        typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
      const sourceKind = req.body?.sourceKind === 'drive' ? 'drive' : 'pdf';
      const driveUrlRaw =
        typeof req.body?.driveUrl === 'string' ? req.body.driveUrl.trim() : '';
      const driveSizeRaw =
        typeof req.body?.fileSize === 'string' ? req.body.fileSize.trim() : '';
      const fileName =
        typeof req.body?.fileName === 'string' ? req.body.fileName.trim() : '';
      const pdfBase64 =
        typeof req.body?.pdfBase64 === 'string' ? req.body.pdfBase64.trim() : '';
      const preUploadedId =
        typeof req.body?.id === 'string' ? sanitizeSafeId(req.body.id) : null;
      const preUploadedStoredName =
        typeof req.body?.storedFileName === 'string'
          ? path.basename(req.body.storedFileName.trim())
          : '';
      const pagesRaw = Number(req.body?.pages);
      const pages = Number.isFinite(pagesRaw) && pagesRaw > 0 ? Math.round(pagesRaw) : 40;

      if (!VALID_SUBJECTS.has(subject)) {
        res.status(400).json({ error: 'Select a valid subject.' });
        return;
      }
      if (!VALID_LEVELS.has(examLevel)) {
        res.status(400).json({ error: 'Select a valid exam level.' });
        return;
      }
      if (!VALID_TYPES.has(resourceType)) {
        res.status(400).json({ error: 'Select a valid resource type.' });
        return;
      }

      const title =
        rawTitle ||
        (sourceKind === 'drive'
          ? 'Google Drive Study Material'
          : deriveTitleFromFileName(fileName));
      const author = rawAuthor || 'JEESTUDIO Upload';

      const slugBase = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 48);
      const suffix = crypto.randomBytes(3).toString('hex');
      const id = preUploadedId || `${slugBase || 'jee-material'}-${suffix}`;

      let record: UploadedMaterialRecord;

      if (sourceKind === 'drive') {
        const normalized = normalizeDriveUrl(driveUrlRaw);
        if (!normalized.valid) {
          res.status(400).json({ error: normalized.error || 'Invalid Google Drive link.' });
          return;
        }

        record = {
          id,
          slug: id,
          title,
          author,
          subject: subject as UploadedMaterialRecord['subject'],
          examLevel: examLevel as UploadedMaterialRecord['examLevel'],
          resourceType: resourceType as UploadedMaterialRecord['resourceType'],
          edition: 'Google Drive',
          fileSize: driveSizeRaw ? driveSizeRaw.slice(0, 24) : 'Drive Link',
          pages,
          summary:
            summary ||
            `Direct Google Drive download for ${subject} (${examLevel}) added via JEESTUDIO Admin.`,
          sourceKind: 'drive',
          driveUrl: normalized.directUrl,
          driveViewUrl: normalized.viewUrl,
          uploadedAt: new Date().toISOString(),
          accentHex: SUBJECT_ACCENTS[subject] || '#C2410C',
        };
      } else if (preUploadedId && preUploadedStoredName) {
        if (preUploadedStoredName !== `${preUploadedId}.pdf`) {
          res.status(400).json({ error: 'Invalid uploaded PDF reference.' });
          return;
        }
        const tigrisSize = await headTigrisPdf(preUploadedStoredName);
        if (tigrisSize === null || tigrisSize <= 0) {
          res.status(400).json({ error: 'Uploaded PDF was not found in Tigris storage.' });
          return;
        }
        if (tigrisSize > MAX_PDF_BYTES) {
          await deletePdfObject(preUploadedStoredName);
          res.status(413).json({ error: 'PDF exceeds the 20 MB upload limit.' });
          return;
        }

        const safeOriginalName = sanitizeFileName(fileName || `${id}.pdf`);
        record = {
          id,
          slug: id,
          title,
          author,
          subject: subject as UploadedMaterialRecord['subject'],
          examLevel: examLevel as UploadedMaterialRecord['examLevel'],
          resourceType: resourceType as UploadedMaterialRecord['resourceType'],
          edition: 'Admin PDF',
          fileSize: formatBytes(tigrisSize),
          pages,
          summary:
            summary ||
            `Direct PDF download for ${subject} (${examLevel}) uploaded via JEESTUDIO Admin.`,
          sourceKind: 'pdf',
          fileName: safeOriginalName,
          storedFileName: preUploadedStoredName,
          uploadedAt: new Date().toISOString(),
          accentHex: SUBJECT_ACCENTS[subject] || '#C2410C',
        };
      } else {
        if (!pdfBase64) {
          res.status(400).json({ error: 'Select a PDF file to upload.' });
          return;
        }

        const base64Clean = pdfBase64.includes(',')
          ? pdfBase64.slice(pdfBase64.indexOf(',') + 1)
          : pdfBase64;
        const pdfBuffer = Buffer.from(base64Clean, 'base64');

        if (pdfBuffer.length === 0) {
          res.status(400).json({ error: 'Uploaded PDF file is empty.' });
          return;
        }
        if (pdfBuffer.length > MAX_PDF_BYTES) {
          res.status(413).json({ error: 'PDF exceeds the 20 MB upload limit.' });
          return;
        }
        if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
          res.status(400).json({ error: 'File must be a valid PDF document.' });
          return;
        }

        const storedFileName = `${id}.pdf`;
        await savePdfBuffer(storedFileName, pdfBuffer);

        const safeOriginalName = sanitizeFileName(fileName || `${id}.pdf`);
        record = {
          id,
          slug: id,
          title,
          author,
          subject: subject as UploadedMaterialRecord['subject'],
          examLevel: examLevel as UploadedMaterialRecord['examLevel'],
          resourceType: resourceType as UploadedMaterialRecord['resourceType'],
          edition: 'Admin PDF',
          fileSize: formatBytes(pdfBuffer.length),
          pages,
          summary:
            summary ||
            `Direct PDF download for ${subject} (${examLevel}) uploaded via JEESTUDIO Admin.`,
          sourceKind: 'pdf',
          fileName: safeOriginalName,
          storedFileName,
          uploadedAt: new Date().toISOString(),
          accentHex: SUBJECT_ACCENTS[subject] || '#C2410C',
        };
      }

      const store = await readStore();
      store.uploadedMaterials.unshift(record);
      store.downloadCounts[record.id] = store.downloadCounts[record.id] || 0;
      await writeStore(store);

      res.status(201).json({ material: record });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to save material.',
      });
    }
  });

  router.delete('/admin/materials/:id', requireAdmin, async (req, res) => {
    try {
      const safeId = sanitizeSafeId(req.params.id);
      if (!safeId) {
        res.status(400).json({ error: 'Invalid material identifier.' });
        return;
      }
      const store = await readStore();
      const index = store.uploadedMaterials.findIndex((m) => m.id === safeId);
      if (index === -1) {
        res.status(404).json({ error: 'Material not found.' });
        return;
      }
      const [removed] = store.uploadedMaterials.splice(index, 1);
      delete store.downloadCounts[safeId];
      await writeStore(store);

      if (removed.storedFileName) {
        await deletePdfObject(removed.storedFileName);
      }

      res.json({ deletedId: safeId });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to delete material.',
      });
    }
  });

  return router;
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '30mb' }));
  const apiRouter = buildApiRouter();
  app.use('/api', apiRouter);
  app.use('/.netlify/functions/api', apiRouter);

  app.get('/r/:id', (req, res, next) => {
    req.url = `/r/${encodeURIComponent(req.params.id)}`;
    apiRouter(req, res, next);
  });

  app.get('/', (req, res, next) => {
    const rawMaterial =
      typeof req.query.material === 'string'
        ? req.query.material.trim()
        : typeof req.query.book === 'string'
          ? req.query.book.trim()
          : '';
    const redirectFlag =
      typeof req.query.redirect === 'string'
        ? req.query.redirect
        : typeof req.query.autodownload === 'string'
          ? req.query.autodownload
          : '';
    if (rawMaterial && (redirectFlag === '1' || redirectFlag === 'true')) {
      const qs = new URLSearchParams({ material: rawMaterial }).toString();
      req.url = `/redirect?${qs}`;
      apiRouter(req, res, next);
      return;
    }
    next();
  });

  return app;
}
