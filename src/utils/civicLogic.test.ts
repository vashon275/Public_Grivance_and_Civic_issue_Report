import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionStatus,
  complaintsToCsv,
  computeDashboardMetrics,
  escapeCsvCell,
  findNearbyComplaints,
  formatComplaintNumber,
  formatScannedTitle,
  haversineDistanceMeters,
  isSafeHttpUrl,
  validateComplaintDraft,
  validateImageFile,
} from './civicLogic';
import type { Complaint } from '../types/civic';

function makeComplaint(overrides: Partial<Complaint> = {}): Complaint {
  return {
    id: 'c1',
    complaintNumber: 'CC-2026-000001',
    title: 'Deep pothole near bus stop',
    description: 'Large asphalt pothole on the eastbound lane causing swerving.',
    category: 'road_damage',
    priority: 'high',
    status: 'submitted',
    reporterId: 'user-1',
    reporterName: 'Alex Rivera',
    departmentId: 'dept-pwd',
    departmentName: 'Public Works & Roads',
    assignedOfficerId: '',
    assignedOfficerName: '',
    locationLat: 37.7749,
    locationLng: -122.4194,
    locationAddress: '100 Market Street',
    issuePhotoUrls: [],
    resolutionPhotoUrls: [],
    resolutionNote: '',
    adminNote: '',
    aiSuggestedCategory: '',
    aiSuggestedPriority: '',
    aiSuggestedDepartmentCode: '',
    aiRationale: '',
    duplicateOfNumber: '',
    duplicateConfidence: 0,
    createdAt: '2026-12-20T09:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
    ...overrides,
  };
}

test('formatComplaintNumber produces zero-padded sequential IDs', () => {
  assert.equal(formatComplaintNumber(2026, 1), 'CC-2026-000001');
  assert.equal(formatComplaintNumber(2026, 428), 'CC-2026-000428');
  assert.equal(formatComplaintNumber(2026, 999999), 'CC-2026-999999');
});

test('haversineDistanceMeters returns accurate short municipal distances', () => {
  const zero = haversineDistanceMeters(37.7749, -122.4194, 37.7749, -122.4194);
  assert.equal(zero, 0);

  const nearby = haversineDistanceMeters(37.7749, -122.4194, 37.7758, -122.4194);
  assert.ok(nearby >= 95 && nearby <= 105, `Expected ~100m, got ${nearby}m`);
});

test('findNearbyComplaints filters out rejected and distant issues', () => {
  const list = [
    makeComplaint({ id: 'a', complaintNumber: 'CC-2026-000001', locationLat: 37.7752, locationLng: -122.4194 }),
    makeComplaint({ id: 'b', complaintNumber: 'CC-2026-000002', locationLat: 37.775, locationLng: -122.4194, status: 'rejected' }),
    makeComplaint({ id: 'c', complaintNumber: 'CC-2026-000003', locationLat: 37.79, locationLng: -122.44 }),
  ];
  const nearby = findNearbyComplaints(37.7749, -122.4194, list, 300);
  assert.equal(nearby.length, 1);
  assert.equal(nearby[0].complaintNumber, 'CC-2026-000001');
});

test('canTransitionStatus enforces lifecycle state machine and locks terminal states', () => {
  assert.equal(canTransitionStatus('submitted', 'verified'), true);
  assert.equal(canTransitionStatus('assigned', 'in_progress'), true);
  assert.equal(canTransitionStatus('in_progress', 'resolved'), true);
  assert.equal(canTransitionStatus('submitted', 'resolved'), false);
  assert.equal(canTransitionStatus('resolved', 'in_progress'), false);
  assert.equal(canTransitionStatus('rejected', 'assigned'), false);
});

test('validateComplaintDraft rejects incomplete payloads and accepts valid drafts', () => {
  const bad = validateComplaintDraft({
    title: 'Hi',
    description: 'Too short',
    category: 'invalid',
    priority: 'medium',
    locationAddress: 'a',
    locationLat: null,
    locationLng: null,
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.description);
  assert.ok(bad.errors.category);
  assert.ok(bad.errors.locationAddress);
  assert.ok(bad.errors.location);

  const good = validateComplaintDraft({
    title: 'Broken curb drain grate',
    description: 'Storm drain grate is cracked and sunken beside the crosswalk.',
    category: 'drainage',
    priority: 'high',
    locationAddress: '240 Civic Center Blvd',
    locationLat: 37.7785,
    locationLng: -122.4183,
  });
  assert.equal(good.valid, true);
  assert.deepEqual(good.errors, {});
});

test('computeDashboardMetrics aggregates counts, open criticals, and resolution rate', () => {
  const metrics = computeDashboardMetrics([
    makeComplaint({ id: '1', status: 'submitted', priority: 'critical', category: 'water_leakage' }),
    makeComplaint({ id: '2', status: 'in_progress', priority: 'high', category: 'road_damage' }),
    makeComplaint({ id: '3', status: 'resolved', priority: 'medium', category: 'streetlights' }),
    makeComplaint({ id: '4', status: 'resolved', priority: 'critical', category: 'water_leakage' }),
  ]);
  assert.equal(metrics.total, 4);
  assert.equal(metrics.pending, 1);
  assert.equal(metrics.inProgress, 1);
  assert.equal(metrics.resolved, 2);
  assert.equal(metrics.criticalOpen, 1);
  assert.equal(metrics.resolutionRate, 50);
});

test('CSV export neutralizes formula injection and escapes quotes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('Main "North" Ave'), `"Main ""North"" Ave"`);
  const csv = complaintsToCsv([makeComplaint({ title: '=HYPERLINK("bad")' })]);
  assert.ok(csv.includes(`"'=HYPERLINK(""bad"")"`));
});

test('isSafeHttpUrl rejects javascript and data URLs', () => {
  assert.equal(isSafeHttpUrl('https://firebasestorage.googleapis.com/photo.jpg'), true);
  assert.equal(isSafeHttpUrl('/src/assets/images/civic_hero_plaza_1797987830613.jpg'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('validateImageFile enforces supported MIME types and 5 MB limit', () => {
  assert.equal(validateImageFile({ type: 'image/jpeg', size: 245_000 }), null);
  assert.equal(validateImageFile({ type: 'image/png', size: 1_200_000 }), null);
  assert.equal(validateImageFile({ type: 'image/webp', size: 500_000 }), null);
  assert.match(validateImageFile({ type: 'image/svg+xml', size: 1000 }) ?? '', /JPG, PNG, or WebP/);
  assert.match(validateImageFile({ type: 'image/jpeg', size: 0 }) ?? '', /empty/);
  assert.match(validateImageFile({ type: 'image/png', size: 6 * 1024 * 1024 }) ?? '', /5 MB/);
});

test('formatScannedTitle trims, caps at 120 chars, and falls back for short titles', () => {
  assert.equal(
    formatScannedTitle('  Deep pothole near crosswalk  ', 'road_damage'),
    'Deep pothole near crosswalk'
  );
  assert.equal(formatScannedTitle('Hi', 'water_leakage'), 'Reported Water Leakage issue');
  assert.equal(formatScannedTitle('A'.repeat(160), 'streetlights').length, 120);
});

