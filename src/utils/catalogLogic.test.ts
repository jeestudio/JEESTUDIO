import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDY_MATERIALS } from '../data/materials';
import { buildZipArchive } from '../../serverZip';
import {
  buildDirectServerRedirectUrl,
  buildRedirectUrl,
  createCustomMaterialRecord,
  filterMaterials,
  generateStudyPackContent,
  mapUploadedRecordToMaterial,
  normalizeDriveUrl,
  normalizeSubjectParam,
  parseInboundRedirectParams,
  resolveReturnUrl,
  validateCustomMaterial,
} from './catalogLogic';

test('filterMaterials filters by subject and search query', () => {
  const physicsBooks = filterMaterials(STUDY_MATERIALS, {
    query: '',
    subject: 'Physics',
    examLevel: 'All',
    resourceType: 'All',
    sortBy: 'recommended',
  });
  assert.ok(physicsBooks.length >= 3);
  assert.ok(physicsBooks.every((item) => item.subject === 'Physics'));

  const irodovSearch = filterMaterials(STUDY_MATERIALS, {
    query: 'irodov',
    subject: 'All',
    examLevel: 'All',
    resourceType: 'All',
    sortBy: 'recommended',
  });
  assert.equal(irodovSearch.length, 1);
  assert.equal(irodovSearch[0].slug, 'irodov-general-physics');
});

test('filterMaterials sorts alphabetically by title and by page count', () => {
  const byTitle = filterMaterials(STUDY_MATERIALS, {
    query: '',
    subject: 'All',
    examLevel: 'All',
    resourceType: 'All',
    sortBy: 'title',
  });
  for (let i = 1; i < byTitle.length; i++) {
    assert.ok(byTitle[i - 1].title.localeCompare(byTitle[i].title) <= 0);
  }

  const byPages = filterMaterials(STUDY_MATERIALS, {
    query: '',
    subject: 'All',
    examLevel: 'All',
    resourceType: 'All',
    sortBy: 'pages',
  });
  for (let i = 1; i < byPages.length; i++) {
    assert.ok(byPages[i - 1].pages >= byPages[i].pages);
  }
});

test('parseInboundRedirectParams extracts material slug, referrer, subject, and autoRedirect', () => {
  const parsed = parseInboundRedirectParams(
    '?material=hc-verma-vol-1&ref=youtube-channel&redirect=1&subject=physics',
  );
  assert.equal(parsed.materialSlug, 'hc-verma-vol-1');
  assert.equal(parsed.referrer, 'youtube-channel');
  assert.equal(parsed.autoRedirect, true);
  assert.equal(parsed.subject, 'Physics');
});

test('normalizeSubjectParam handles aliases cleanly', () => {
  assert.equal(normalizeSubjectParam('maths'), 'Mathematics');
  assert.equal(normalizeSubjectParam('pyq'), 'PYQ Archive');
  assert.equal(normalizeSubjectParam('chemistry'), 'Chemistry');
  assert.equal(normalizeSubjectParam('unknown'), 'All');
});

test('buildRedirectUrl constructs valid deep-links for partner websites', () => {
  const url = buildRedirectUrl('https://jeebooks.example.com/', {
    materialSlug: 'irodov-general-physics',
    referrer: 'myblog.in',
    autoRedirect: true,
  });
  assert.equal(
    url,
    'https://jeebooks.example.com/?material=irodov-general-physics&ref=myblog.in&redirect=1',
  );

  const subjectUrl = buildRedirectUrl('https://jeebooks.example.com', {
    subject: 'PYQ Archive',
    referrer: 'telegram',
  });
  assert.equal(subjectUrl, 'https://jeebooks.example.com/?subject=pyq-archive&ref=telegram');
});

test('validateCustomMaterial rejects invalid URLs and missing fields', () => {
  assert.equal(
    validateCustomMaterial({
      title: '',
      author: 'Author',
      subject: 'Physics',
      examLevel: 'JEE Main',
      resourceType: 'Textbook',
      redirectUrl: 'https://example.com/book.pdf',
      summary: '',
    }),
    'Enter a material title.',
  );

  assert.equal(
    validateCustomMaterial({
      title: 'Test Notes',
      author: 'Author',
      subject: 'Physics',
      examLevel: 'JEE Main',
      resourceType: 'Textbook',
      redirectUrl: 'ftp://example.com/file.pdf',
      summary: '',
    }),
    'Redirect URL must begin with https:// or http://.',
  );

  assert.equal(
    validateCustomMaterial({
      title: 'Test Notes',
      author: 'Author',
      subject: 'Physics',
      examLevel: 'JEE Main',
      resourceType: 'Textbook',
      redirectUrl: 'https://drive.google.com/file/d/sample',
      summary: 'Notes',
    }),
    null,
  );
});

test('createCustomMaterialRecord and generateStudyPackContent produce complete records', () => {
  const record = createCustomMaterialRecord({
    title: 'Electrostatics Short Notes',
    author: 'Kota Physics Desk',
    subject: 'Physics',
    examLevel: 'JEE Advanced',
    resourceType: 'Formula Sheet',
    redirectUrl: 'https://example.com/electrostatics.pdf',
    summary: 'Concise derivations for JEE Advanced.',
  });
  assert.equal(record.isCustom, true);
  assert.equal(record.mirrors[0].host, 'example.com');

  const pack = generateStudyPackContent(record);
  assert.ok(pack.includes('Electrostatics Short Notes'));
  assert.ok(pack.includes('https://example.com/electrostatics.pdf'));
});

test('mapUploadedRecordToMaterial builds direct download mirror and preserves count', () => {
  const mapped = mapUploadedRecordToMaterial(
    {
      id: 'thermo-notes-1a2b',
      slug: 'thermo-notes-1a2b',
      title: 'Thermodynamics Formula PDF',
      author: 'JEESTUDIO Admin',
      subject: 'Physics',
      examLevel: 'Main & Advanced',
      resourceType: 'Formula Sheet',
      edition: 'Admin PDF',
      fileSize: '1.2 MB',
      pages: 24,
      summary: 'Concise laws of thermodynamics.',
      fileName: 'thermo.pdf',
      uploadedAt: '2026-12-12T10:00:00.000Z',
      accentHex: '#C2410C',
    },
    14,
  );
  assert.equal(mapped.isUploadedPdf, true);
  assert.equal(mapped.sourceKind, 'pdf');
  assert.equal(mapped.downloadUrl, '/api/materials/thermo-notes-1a2b/download');
  assert.equal(mapped.downloadCount, 14);
  assert.equal(mapped.mirrors[0].url, '/api/materials/thermo-notes-1a2b/download');
});

test('normalizeDriveUrl converts Google Drive share URLs into 1-click download URLs and rejects invalid hosts', () => {
  const fileView = normalizeDriveUrl(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing',
  );
  assert.equal(fileView.valid, true);
  assert.equal(
    fileView.directUrl,
    'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQr',
  );

  const openLink = normalizeDriveUrl('https://drive.google.com/open?id=XYZ_9876');
  assert.equal(openLink.valid, true);
  assert.equal(
    openLink.directUrl,
    'https://drive.google.com/uc?export=download&id=XYZ_9876',
  );

  const docsLink = normalizeDriveUrl('https://docs.google.com/document/d/DOC_123/edit');
  assert.equal(docsLink.valid, true);
  assert.equal(
    docsLink.directUrl,
    'https://docs.google.com/document/d/DOC_123/export?format=pdf',
  );

  const nonDrive = normalizeDriveUrl('https://evil.example.com/file.pdf');
  assert.equal(nonDrive.valid, false);

  const jsScheme = normalizeDriveUrl('javascript:alert(1)');
  assert.equal(jsScheme.valid, false);
});

test('mapUploadedRecordToMaterial maps Google Drive admin records cleanly', () => {
  const mapped = mapUploadedRecordToMaterial(
    {
      id: 'optics-drive-a1b2',
      slug: 'optics-drive-a1b2',
      title: 'Ray Optics Drive Pack',
      author: 'JEESTUDIO Physics Desk',
      subject: 'Physics',
      examLevel: 'JEE Advanced',
      resourceType: 'Problem Bank',
      edition: 'Google Drive',
      fileSize: 'Drive Link',
      pages: 65,
      summary: 'Complete ray optics sheet via Drive.',
      sourceKind: 'drive',
      driveUrl: 'https://drive.google.com/uc?export=download&id=DRIVE123',
      driveViewUrl: 'https://drive.google.com/file/d/DRIVE123/view',
      uploadedAt: '2026-12-12T12:00:00.000Z',
      accentHex: '#C2410C',
    },
    7,
  );
  assert.equal(mapped.isUploadedPdf, false);
  assert.equal(mapped.sourceKind, 'drive');
  assert.equal(mapped.driveUrl, 'https://drive.google.com/uc?export=download&id=DRIVE123');
  assert.equal(mapped.downloadCount, 7);
  assert.equal(mapped.mirrors.length, 2);
});

test('buildZipArchive produces valid PKZIP binary with local and end-of-central-directory signatures', () => {
  const zip = buildZipArchive([
    { name: 'index.txt', data: Buffer.from('JEESTUDIO Index\n', 'utf8') },
    { name: 'pdfs/sample.pdf', data: Buffer.from('%PDF-1.4 sample', 'utf8') },
  ]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  const eocdOffset = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.ok(eocdOffset > 0);
  assert.equal(zip.readUInt16LE(eocdOffset + 8), 2);
});

test('unique auto-download redirect link for uploaded materials round-trips through parseInboundRedirectParams', () => {
  const link = buildRedirectUrl('https://jeestudio.example.com', {
    materialSlug: 'electrostatics-pyq-a1b2c3',
    autoRedirect: true,
  });
  assert.equal(
    link,
    'https://jeestudio.example.com/?material=electrostatics-pyq-a1b2c3&redirect=1',
  );

  const parsed = parseInboundRedirectParams(new URL(link).search);
  assert.equal(parsed.materialSlug, 'electrostatics-pyq-a1b2c3');
  assert.equal(parsed.autoRedirect, true);

  const aliasParsed = parseInboundRedirectParams('?material=optics-drive-f4e5d6&autodownload=1');
  assert.equal(aliasParsed.materialSlug, 'optics-drive-f4e5d6');
  assert.equal(aliasParsed.autoRedirect, true);
});

test('resolveReturnUrl returns explicit returnTo or document.referrer and prevents redirect loops', () => {
  const parsedWithReturn = parseInboundRedirectParams(
    '?material=notes-123&redirect=1&returnTo=https%3A%2F%2Fpartner.example.com%2Fphysics',
  );
  assert.equal(parsedWithReturn.returnUrl, 'https://partner.example.com/physics');

  assert.equal(
    resolveReturnUrl(
      parsedWithReturn.returnUrl,
      'https://other.example.com/',
      'https://jeestudio.example.com/?material=notes-123&redirect=1',
    ),
    'https://partner.example.com/physics',
  );

  assert.equal(
    resolveReturnUrl(
      null,
      'https://partner.example.com/blog',
      'https://jeestudio.example.com/?material=notes-123&redirect=1',
    ),
    'https://partner.example.com/blog',
  );

  // Rejects redirect loop back to the same ?material= endpoint or javascript: URLs
  assert.equal(
    resolveReturnUrl(
      'javascript:alert(1)',
      'https://jeestudio.example.com/?material=notes-123&redirect=1',
      'https://jeestudio.example.com/?material=notes-123&redirect=1',
    ),
    null,
  );
});

test('buildDirectServerRedirectUrl generates clean background server redirect URL', () => {
  assert.equal(
    buildDirectServerRedirectUrl('https://jeestudio.netlify.app/', 'hc-verma-vol-1-a1b2c3'),
    'https://jeestudio.netlify.app/r/hc-verma-vol-1-a1b2c3',
  );
});



