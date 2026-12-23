export type UserRole = 'citizen' | 'officer' | 'admin';

export type ComplaintCategory =
  | 'road_damage'
  | 'garbage_collection'
  | 'water_leakage'
  | 'drainage'
  | 'streetlights'
  | 'damaged_footpaths'
  | 'other';

export type ComplaintPriority = 'low' | 'medium' | 'high' | 'critical';

export type ComplaintStatus =
  | 'submitted'
  | 'verified'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected';

export type ComplaintEventType =
  | 'created'
  | 'verified'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'note';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  departmentId: string;
  departmentName: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserPrivate {
  uid: string;
  email: string;
  phone: string;
  ward: string;
  createdAt: string;
  updatedAt: string;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description: string;
  slaHours: number;
  active: boolean;
  categories: ComplaintCategory[];
  createdAt: string;
  updatedAt: string;
}

export interface Complaint {
  id: string;
  complaintNumber: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  reporterId: string;
  reporterName: string;
  departmentId: string;
  departmentName: string;
  assignedOfficerId: string;
  assignedOfficerName: string;
  locationLat: number;
  locationLng: number;
  locationAddress: string;
  issuePhotoUrls: string[];
  resolutionPhotoUrls: string[];
  resolutionNote: string;
  adminNote: string;
  aiSuggestedCategory: string;
  aiSuggestedPriority: string;
  aiSuggestedDepartmentCode: string;
  aiRationale: string;
  duplicateOfNumber: string;
  duplicateConfidence: number;
  createdAt: string;
  updatedAt: string;
}

export interface ComplaintEvent {
  id: string;
  complaintId: string;
  eventType: ComplaintEventType;
  message: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  complaintId: string;
  complaintNumber: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface AiTriageResult {
  suggestedCategory: ComplaintCategory;
  suggestedPriority: ComplaintPriority;
  suggestedDepartmentCode: string;
  rationale: string;
  safetyFlag: boolean;
  duplicateAssessment: {
    isLikelyDuplicate: boolean;
    duplicateNumber: string;
    confidence: number;
    reason: string;
  };
}

export interface ImageScanResult extends AiTriageResult {
  detectedIssue: boolean;
  title: string;
  description: string;
  confidence: number;
}

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  road_damage: 'Road Damage',
  garbage_collection: 'Garbage Collection',
  water_leakage: 'Water Leakage',
  drainage: 'Drainage',
  streetlights: 'Streetlights',
  damaged_footpaths: 'Damaged Footpaths',
  other: 'Other Civic Issues',
};

export const PRIORITY_LABELS: Record<ComplaintPriority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  submitted: 'Submitted',
  verified: 'Verified',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
};

export const CATEGORY_LIST: ComplaintCategory[] = [
  'road_damage',
  'garbage_collection',
  'water_leakage',
  'drainage',
  'streetlights',
  'damaged_footpaths',
  'other',
];

export const PRIORITY_LIST: ComplaintPriority[] = ['low', 'medium', 'high', 'critical'];

export const STATUS_LIST: ComplaintStatus[] = [
  'submitted',
  'verified',
  'assigned',
  'in_progress',
  'resolved',
  'rejected',
];
