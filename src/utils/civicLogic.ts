import {
  CATEGORY_LABELS,
  CATEGORY_LIST,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  PRIORITY_LABELS,
  STATUS_LABELS,
} from '../types/civic';

/**
 * Volumetric constraints synchronized verbatim with firebase-blueprint.json
 */
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  COMPLAINT_NUMBER_PATTERN: /^CC-[0-9]{4}-[0-9]{6}$/,
  DEPT_CODE_PATTERN: /^[A-Z0-9_-]+$/,
  TITLE_MIN: 5,
  TITLE_MAX: 120,
  DESC_MIN: 15,
  DESC_MAX: 2000,
  ADDRESS_MIN: 3,
  ADDRESS_MAX: 300,
  NOTE_MAX: 1000,
  RATIONALE_MAX: 600,
  EVENT_MSG_MAX: 600,
  DISPLAY_NAME_MAX: 120,
  MAX_PHOTOS: 4,
  MAX_PHOTO_BYTES: 5 * 1024 * 1024,
} as const;

export function formatComplaintNumber(year: number, seq: number): string {
  const safeYear = Math.max(2000, Math.min(2999, Math.trunc(year)));
  const safeSeq = Math.max(1, Math.min(999999, Math.trunc(seq)));
  return `CC-${safeYear}-${String(safeSeq).padStart(6, '0')}`;
}

export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export interface NearbyCandidate {
  complaintNumber: string;
  title: string;
  category: ComplaintCategory;
  status: ComplaintStatus;
  distanceMeters: number;
  description: string;
}

export function findNearbyComplaints(
  lat: number,
  lng: number,
  existingComplaints: Complaint[],
  radiusMeters = 350,
  maxResults = 6
): NearbyCandidate[] {
  return existingComplaints
    .filter((c) => c.status !== 'rejected')
    .map((c) => ({
      complaintNumber: c.complaintNumber,
      title: c.title,
      category: c.category,
      status: c.status,
      distanceMeters: haversineDistanceMeters(lat, lng, c.locationLat, c.locationLng),
      description: c.description.slice(0, 220),
    }))
    .filter((c) => c.distanceMeters <= radiusMeters)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, maxResults);
}

export const ALLOWED_STATUS_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  submitted: ['verified', 'assigned', 'rejected'],
  verified: ['assigned', 'in_progress', 'rejected'],
  assigned: ['in_progress', 'resolved', 'rejected'],
  in_progress: ['resolved', 'rejected'],
  resolved: [],
  rejected: [],
};

export function canTransitionStatus(from: ComplaintStatus, to: ComplaintStatus): boolean {
  if (from === to) return false;
  return ALLOWED_STATUS_TRANSITIONS[from].includes(to);
}

export function validateComplaintDraft(input: {
  title: string;
  description: string;
  category: string;
  priority: string;
  locationAddress: string;
  locationLat: number | null;
  locationLng: number | null;
}): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = input.title.trim();
  const description = input.description.trim();
  const address = input.locationAddress.trim();

  if (title.length < BLUEPRINT_LIMITS.TITLE_MIN || title.length > BLUEPRINT_LIMITS.TITLE_MAX) {
    errors.title = `Title must be between ${BLUEPRINT_LIMITS.TITLE_MIN} and ${BLUEPRINT_LIMITS.TITLE_MAX} characters.`;
  }
  if (
    description.length < BLUEPRINT_LIMITS.DESC_MIN ||
    description.length > BLUEPRINT_LIMITS.DESC_MAX
  ) {
    errors.description = `Description must be between ${BLUEPRINT_LIMITS.DESC_MIN} and ${BLUEPRINT_LIMITS.DESC_MAX} characters.`;
  }
  if (!CATEGORY_LIST.includes(input.category as ComplaintCategory)) {
    errors.category = 'Select a valid civic issue category.';
  }
  if (!['low', 'medium', 'high', 'critical'].includes(input.priority)) {
    errors.priority = 'Select a valid priority level.';
  }
  if (
    address.length < BLUEPRINT_LIMITS.ADDRESS_MIN ||
    address.length > BLUEPRINT_LIMITS.ADDRESS_MAX
  ) {
    errors.locationAddress = `Enter a street address or landmark (${BLUEPRINT_LIMITS.ADDRESS_MIN}-${BLUEPRINT_LIMITS.ADDRESS_MAX} chars).`;
  }
  if (
    input.locationLat === null ||
    input.locationLng === null ||
    !Number.isFinite(input.locationLat) ||
    !Number.isFinite(input.locationLng) ||
    input.locationLat < -90 ||
    input.locationLat > 90 ||
    input.locationLng < -180 ||
    input.locationLng > 180
  ) {
    errors.location = 'Pick a valid map pin or capture GPS coordinates.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface DashboardMetrics {
  total: number;
  pending: number;
  inProgress: number;
  resolved: number;
  criticalOpen: number;
  resolutionRate: number;
  byCategory: { name: string; key: ComplaintCategory; count: number }[];
  byStatus: { name: string; key: ComplaintStatus; count: number }[];
  byPriority: { name: string; key: ComplaintPriority; count: number }[];
}

export function computeDashboardMetrics(complaints: Complaint[]): DashboardMetrics {
  const categoryCounts: Record<ComplaintCategory, number> = {
    road_damage: 0,
    garbage_collection: 0,
    water_leakage: 0,
    drainage: 0,
    streetlights: 0,
    damaged_footpaths: 0,
    other: 0,
  };
  const statusCounts: Record<ComplaintStatus, number> = {
    submitted: 0,
    verified: 0,
    assigned: 0,
    in_progress: 0,
    resolved: 0,
    rejected: 0,
  };
  const priorityCounts: Record<ComplaintPriority, number> = {
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };

  let criticalOpen = 0;

  for (const c of complaints) {
    categoryCounts[c.category] = (categoryCounts[c.category] ?? 0) + 1;
    statusCounts[c.status] = (statusCounts[c.status] ?? 0) + 1;
    priorityCounts[c.priority] = (priorityCounts[c.priority] ?? 0) + 1;
    if (c.priority === 'critical' && c.status !== 'resolved' && c.status !== 'rejected') {
      criticalOpen += 1;
    }
  }

  const total = complaints.length;
  const resolved = statusCounts.resolved;
  const inProgress = statusCounts.in_progress + statusCounts.assigned;
  const pending = statusCounts.submitted + statusCounts.verified;
  const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

  return {
    total,
    pending,
    inProgress,
    resolved,
    criticalOpen,
    resolutionRate,
    byCategory: CATEGORY_LIST.map((key) => ({
      key,
      name: CATEGORY_LABELS[key],
      count: categoryCounts[key],
    })),
    byStatus: (Object.keys(statusCounts) as ComplaintStatus[]).map((key) => ({
      key,
      name: STATUS_LABELS[key],
      count: statusCounts[key],
    })),
    byPriority: (['low', 'medium', 'high', 'critical'] as ComplaintPriority[]).map((key) => ({
      key,
      name: PRIORITY_LABELS[key],
      count: priorityCounts[key],
    })),
  };
}

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw || typeof raw !== 'string') return false;
  if (raw.startsWith('/src/assets/')) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const guarded = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function complaintsToCsv(complaints: Complaint[]): string {
  const header = [
    'Complaint ID',
    'Title',
    'Category',
    'Priority',
    'Status',
    'Department',
    'Assigned Officer',
    'Address',
    'Latitude',
    'Longitude',
    'Created At',
  ].join(',');

  const rows = complaints.map((c) =>
    [
      escapeCsvCell(c.complaintNumber),
      escapeCsvCell(c.title),
      escapeCsvCell(CATEGORY_LABELS[c.category]),
      escapeCsvCell(PRIORITY_LABELS[c.priority]),
      escapeCsvCell(STATUS_LABELS[c.status]),
      escapeCsvCell(c.departmentName || 'Unassigned'),
      escapeCsvCell(c.assignedOfficerName || 'Unassigned'),
      escapeCsvCell(c.locationAddress),
      escapeCsvCell(c.locationLat.toFixed(6)),
      escapeCsvCell(c.locationLng.toFixed(6)),
      escapeCsvCell(c.createdAt),
    ].join(',')
  );

  return [header, ...rows].join('\n');
}

export function suggestDefaultDepartmentCode(category: ComplaintCategory): string {
  switch (category) {
    case 'road_damage':
    case 'damaged_footpaths':
      return 'PWD';
    case 'garbage_collection':
      return 'SAN';
    case 'water_leakage':
    case 'drainage':
      return 'WDS';
    case 'streetlights':
      return 'ELC';
    default:
      return 'GEN';
  }
}

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Only JPG, PNG, or WebP images are supported.';
  }
  if (file.size <= 0) {
    return 'The selected image file is empty.';
  }
  if (file.size > BLUEPRINT_LIMITS.MAX_PHOTO_BYTES) {
    return 'Each photograph must be 5 MB or smaller.';
  }
  return null;
}

export function formatScannedTitle(raw: string, category: ComplaintCategory): string {
  const cleaned = raw.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
  if (cleaned.length >= BLUEPRINT_LIMITS.TITLE_MIN) return cleaned;
  return `Reported ${CATEGORY_LABELS[category]} issue`.slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
}
