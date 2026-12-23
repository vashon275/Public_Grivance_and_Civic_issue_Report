import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  AiTriageResult,
  Complaint,
  ComplaintCategory,
  ComplaintEvent,
  ComplaintPriority,
  ComplaintStatus,
  Department,
  ImageScanResult,
  NotificationItem,
  UserPrivate,
  UserProfile,
  UserRole,
} from '../types/civic';
import { BLUEPRINT_LIMITS, formatComplaintNumber, NearbyCandidate } from '../utils/civicLogic';
import { auth, BOOTSTRAP_ADMIN_EMAIL, db, handleFirestoreError, OperationType, storage } from './firebase';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export interface IssuePin {
  id: string;
  complaintNumber: string;
  title: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  locationLat: number;
  locationLng: number;
  descriptionExcerpt: string;
  createdAt: string;
}

export async function ensureUserDocuments(firebaseUser: {
  uid: string;
  displayName: string | null;
  email: string | null;
  emailVerified: boolean;
}): Promise<{ profile: UserProfile; privateInfo: UserPrivate }> {
  const profilePath = `userProfiles/${firebaseUser.uid}`;
  const privatePath = `usersPrivate/${firebaseUser.uid}`;

  try {
    const profileRef = doc(db, 'userProfiles', firebaseUser.uid);
    const privateRef = doc(db, 'usersPrivate', firebaseUser.uid);
    const [profileSnap, privateSnap] = await Promise.all([
      getDoc(profileRef),
      getDoc(privateRef),
    ]);

    const isBootstrap =
      firebaseUser.emailVerified && firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL;

    let profile: UserProfile;
    if (!profileSnap.exists()) {
      const displayName = (firebaseUser.displayName || 'CivicConnect User').slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
      const role: UserRole = isBootstrap ? 'admin' : 'citizen';
      const nowPayload = {
        uid: firebaseUser.uid,
        displayName,
        role,
        departmentId: '',
        departmentName: isBootstrap ? 'Municipal Operations Center' : '',
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(profileRef, nowPayload);
      const fresh = await getDoc(profileRef);
      const d = fresh.data()!;
      profile = {
        uid: d.uid,
        displayName: d.displayName,
        role: d.role,
        departmentId: d.departmentId,
        departmentName: d.departmentName,
        active: d.active,
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    } else {
      const d = profileSnap.data();
      profile = {
        uid: d.uid,
        displayName: d.displayName,
        role: d.role,
        departmentId: d.departmentId,
        departmentName: d.departmentName,
        active: d.active,
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    }

    let privateInfo: UserPrivate;
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid: firebaseUser.uid,
        email: (firebaseUser.email || '').slice(0, 200),
        phone: '',
        ward: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const freshPriv = await getDoc(privateRef);
      const p = freshPriv.data()!;
      privateInfo = {
        uid: p.uid,
        email: p.email,
        phone: p.phone,
        ward: p.ward,
        createdAt: tsToIso(p.createdAt),
        updatedAt: tsToIso(p.updatedAt),
      };
    } else {
      const p = privateSnap.data();
      privateInfo = {
        uid: p.uid,
        email: p.email,
        phone: p.phone,
        ward: p.ward,
        createdAt: tsToIso(p.createdAt),
        updatedAt: tsToIso(p.updatedAt),
      };
    }

    return { profile, privateInfo };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${profilePath} / ${privatePath}`);
  }
}

export async function updateMyContactInfo(
  uid: string,
  phone: string,
  ward: string,
  displayName?: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'usersPrivate', uid), {
      phone: phone.trim().slice(0, 32),
      ward: ward.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
    if (displayName && displayName.trim().length > 0) {
      await updateDoc(doc(db, 'userProfiles', uid), {
        displayName: displayName.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `usersPrivate/${uid}`);
  }
}

export async function fetchDepartments(): Promise<Department[]> {
  try {
    const q = query(collection(db, 'departments'), where('active', 'in', [true, false]), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: d.id,
        name: d.name,
        code: d.code,
        description: d.description,
        slaHours: d.slaHours,
        active: d.active,
        categories: (d.categories ?? []) as ComplaintCategory[],
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'departments');
  }
}

export async function saveDepartment(input: {
  id: string;
  name: string;
  code: string;
  description: string;
  slaHours: number;
  active: boolean;
  categories: ComplaintCategory[];
}): Promise<void> {
  try {
    const deptRef = doc(db, 'departments', input.id);
    const existingSnap = await getDoc(deptRef);
    if (existingSnap.exists()) {
      await updateDoc(deptRef, {
        name: input.name.trim().slice(0, 120),
        code: input.code.trim().toUpperCase().slice(0, 16),
        description: input.description.trim().slice(0, 400),
        slaHours: Math.max(1, Math.min(720, Math.round(input.slaHours))),
        active: input.active,
        categories: input.categories.slice(0, 10),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(deptRef, {
        id: input.id,
        name: input.name.trim().slice(0, 120),
        code: input.code.trim().toUpperCase().slice(0, 16),
        description: input.description.trim().slice(0, 400),
        slaHours: Math.max(1, Math.min(720, Math.round(input.slaHours))),
        active: input.active,
        categories: input.categories.slice(0, 10),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `departments/${input.id}`);
  }
}

export async function fetchAllUserProfiles(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'userProfiles'), limit(100)));
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: d.uid,
        displayName: d.displayName,
        role: d.role,
        departmentId: d.departmentId,
        departmentName: d.departmentName,
        active: d.active,
        createdAt: tsToIso(d.createdAt),
        updatedAt: tsToIso(d.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'userProfiles');
  }
}

export async function updateUserRoleAndDepartment(
  targetUid: string,
  role: UserRole,
  departmentId: string,
  departmentName: string,
  active: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'userProfiles', targetUid), {
      role,
      departmentId: departmentId.slice(0, 64),
      departmentName: departmentName.slice(0, 120),
      active,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userProfiles/${targetUid}`);
  }
}

function mapComplaintDoc(id: string, d: Record<string, unknown>): Complaint {
  return {
    id,
    complaintNumber: String(d.complaintNumber ?? ''),
    title: String(d.title ?? ''),
    description: String(d.description ?? ''),
    category: (d.category as ComplaintCategory) ?? 'other',
    priority: (d.priority as ComplaintPriority) ?? 'medium',
    status: (d.status as ComplaintStatus) ?? 'submitted',
    reporterId: String(d.reporterId ?? ''),
    reporterName: String(d.reporterName ?? ''),
    departmentId: String(d.departmentId ?? ''),
    departmentName: String(d.departmentName ?? ''),
    assignedOfficerId: String(d.assignedOfficerId ?? ''),
    assignedOfficerName: String(d.assignedOfficerName ?? ''),
    locationLat: Number(d.locationLat ?? 0),
    locationLng: Number(d.locationLng ?? 0),
    locationAddress: String(d.locationAddress ?? ''),
    issuePhotoUrls: Array.isArray(d.issuePhotoUrls) ? (d.issuePhotoUrls as string[]) : [],
    resolutionPhotoUrls: Array.isArray(d.resolutionPhotoUrls)
      ? (d.resolutionPhotoUrls as string[])
      : [],
    resolutionNote: String(d.resolutionNote ?? ''),
    adminNote: String(d.adminNote ?? ''),
    aiSuggestedCategory: String(d.aiSuggestedCategory ?? ''),
    aiSuggestedPriority: String(d.aiSuggestedPriority ?? ''),
    aiSuggestedDepartmentCode: String(d.aiSuggestedDepartmentCode ?? ''),
    aiRationale: String(d.aiRationale ?? ''),
    duplicateOfNumber: String(d.duplicateOfNumber ?? ''),
    duplicateConfidence: Number(d.duplicateConfidence ?? 0),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

export async function fetchScopedComplaints(profile: UserProfile): Promise<Complaint[]> {
  try {
    let q;
    if (profile.role === 'admin') {
      q = query(collection(db, 'complaints'), limit(100));
    } else if (profile.role === 'officer') {
      q = query(
        collection(db, 'complaints'),
        where('assignedOfficerId', '==', profile.uid),
        limit(100)
      );
    } else {
      q = query(
        collection(db, 'complaints'),
        where('reporterId', '==', profile.uid),
        limit(50)
      );
    }
    const snap = await getDocs(q);
    return snap.docs
      .map((docSnap) => mapComplaintDoc(docSnap.id, docSnap.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'complaints');
  }
}

export async function fetchIssuePins(): Promise<IssuePin[]> {
  try {
    const q = query(
      collection(db, 'issuePins'),
      where('status', 'in', ['submitted', 'verified', 'assigned', 'in_progress', 'resolved']),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        complaintNumber: String(d.complaintNumber ?? ''),
        title: String(d.title ?? ''),
        category: (d.category as ComplaintCategory) ?? 'other',
        priority: (d.priority as ComplaintPriority) ?? 'medium',
        status: (d.status as ComplaintStatus) ?? 'submitted',
        locationLat: Number(d.locationLat ?? 0),
        locationLng: Number(d.locationLng ?? 0),
        descriptionExcerpt: String(d.descriptionExcerpt ?? ''),
        createdAt: tsToIso(d.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'issuePins');
  }
}

export async function fetchComplaintEvents(complaintId: string): Promise<ComplaintEvent[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'complaints', complaintId, 'events'), limit(50))
    );
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          complaintId: String(d.complaintId ?? complaintId),
          eventType: d.eventType,
          message: String(d.message ?? ''),
          actorId: String(d.actorId ?? ''),
          actorName: String(d.actorName ?? ''),
          actorRole: d.actorRole,
          createdAt: tsToIso(d.createdAt),
        };
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `complaints/${complaintId}/events`);
  }
}

export async function fetchMyNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(40))
    );
    return snap.docs
      .map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          userId: String(d.userId ?? ''),
          complaintId: String(d.complaintId ?? ''),
          complaintNumber: String(d.complaintNumber ?? ''),
          title: String(d.title ?? ''),
          message: String(d.message ?? ''),
          read: Boolean(d.read),
          createdAt: tsToIso(d.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function uploadComplaintPhoto(
  complaintId: string,
  file: File,
  kind: 'issue' | 'resolution'
): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Only JPG, PNG, or WebP images are supported.');
  }
  if (file.size > BLUEPRINT_LIMITS.MAX_PHOTO_BYTES) {
    throw new Error('Each photograph must be 5 MB or smaller.');
  }
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const storageRef = ref(storage, `complaints/${complaintId}/${kind}/${Date.now()}_${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

export async function createLiveComplaint(
  profile: UserProfile,
  input: {
    title: string;
    description: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    locationLat: number;
    locationLng: number;
    locationAddress: string;
    files: File[];
    aiTriage: AiTriageResult | null;
  }
): Promise<{ complaint: Complaint; warning?: string }> {
  const complaintRef = doc(collection(db, 'complaints'));
  const complaintId = complaintRef.id;

  const photoUrls: string[] = [];
  let warning: string | undefined;
  for (const file of input.files.slice(0, BLUEPRINT_LIMITS.MAX_PHOTOS)) {
    try {
      const url = await uploadComplaintPhoto(complaintId, file, 'issue');
      photoUrls.push(url);
    } catch {
      warning =
        'Your complaint was saved, though photo upload could not complete. Verify Firebase Storage rules in the Firebase console.';
    }
  }

  const year = new Date().getFullYear();
  const counterRef = doc(db, 'counters', `complaints_${year}`);
  const pinRef = doc(db, 'issuePins', complaintId);

  try {
    const complaintNumber = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const nextSeq = counterSnap.exists() ? Number(counterSnap.data().seq || 0) + 1 : 1;
      const numberStr = formatComplaintNumber(year, nextSeq);

      if (counterSnap.exists()) {
        tx.update(counterRef, { seq: nextSeq, updatedAt: serverTimestamp() });
      } else {
        tx.set(counterRef, { year, seq: nextSeq, updatedAt: serverTimestamp() });
      }

      const triage = input.aiTriage;
      tx.set(complaintRef, {
        complaintNumber: numberStr,
        title: input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        description: input.description.trim().slice(0, BLUEPRINT_LIMITS.DESC_MAX),
        category: input.category,
        priority: input.priority,
        status: 'submitted',
        reporterId: profile.uid,
        reporterName: profile.displayName.slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
        departmentId: '',
        departmentName: '',
        assignedOfficerId: '',
        assignedOfficerName: '',
        locationLat: input.locationLat,
        locationLng: input.locationLng,
        locationAddress: input.locationAddress.trim().slice(0, BLUEPRINT_LIMITS.ADDRESS_MAX),
        issuePhotoUrls: photoUrls,
        resolutionPhotoUrls: [],
        resolutionNote: '',
        adminNote: '',
        aiSuggestedCategory: triage?.suggestedCategory ?? '',
        aiSuggestedPriority: triage?.suggestedPriority ?? '',
        aiSuggestedDepartmentCode: triage?.suggestedDepartmentCode ?? '',
        aiRationale: (triage?.rationale ?? '').slice(0, BLUEPRINT_LIMITS.RATIONALE_MAX),
        duplicateOfNumber: triage?.duplicateAssessment?.isLikelyDuplicate
          ? triage.duplicateAssessment.duplicateNumber.slice(0, 20)
          : '',
        duplicateConfidence: triage?.duplicateAssessment?.isLikelyDuplicate
          ? Math.max(0, Math.min(1, triage.duplicateAssessment.confidence))
          : 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.set(pinRef, {
        complaintNumber: numberStr,
        title: input.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX),
        category: input.category,
        priority: input.priority,
        status: 'submitted',
        locationLat: input.locationLat,
        locationLng: input.locationLng,
        descriptionExcerpt: input.description.trim().slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return numberStr;
    });

    const batch = writeBatch(db);
    const eventRef = doc(collection(db, 'complaints', complaintId, 'events'));
    batch.set(eventRef, {
      complaintId,
      eventType: 'created',
      message: `Complaint submitted with tracking ID ${complaintNumber}.`,
      actorId: profile.uid,
      actorName: profile.displayName.slice(0, 120),
      actorRole: profile.role,
      createdAt: serverTimestamp(),
    });
    const notifRef = doc(collection(db, 'notifications'));
    batch.set(notifRef, {
      userId: profile.uid,
      complaintId,
      complaintNumber,
      title: 'Complaint Registered',
      message: `Your issue "${input.title.trim().slice(0, 70)}" received tracking ID ${complaintNumber}.`,
      read: false,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const freshSnap = await getDoc(complaintRef);
    return {
      complaint: mapComplaintDoc(complaintId, freshSnap.data()!),
      warning,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `complaints/${complaintId}`);
  }
}

export async function adminUpdateComplaint(
  actor: UserProfile,
  complaint: Complaint,
  patch: {
    status: ComplaintStatus;
    priority: ComplaintPriority;
    departmentId: string;
    departmentName: string;
    assignedOfficerId: string;
    assignedOfficerName: string;
    adminNote: string;
  }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.id), {
      status: patch.status,
      priority: patch.priority,
      departmentId: patch.departmentId,
      departmentName: patch.departmentName,
      assignedOfficerId: patch.assignedOfficerId,
      assignedOfficerName: patch.assignedOfficerName,
      adminNote: patch.adminNote.trim().slice(0, BLUEPRINT_LIMITS.NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'issuePins', complaint.id), {
      status: patch.status,
      priority: patch.priority,
      updatedAt: serverTimestamp(),
    });

    const eventRef = doc(collection(db, 'complaints', complaint.id, 'events'));
    const msg = patch.adminNote.trim()
      ? patch.adminNote.trim().slice(0, 580)
      : `Status updated to ${patch.status}${patch.assignedOfficerName ? ` and assigned to ${patch.assignedOfficerName}` : ''}.`;
    batch.set(eventRef, {
      complaintId: complaint.id,
      eventType:
        patch.status === 'verified'
          ? 'verified'
          : patch.status === 'assigned'
          ? 'assigned'
          : patch.status === 'in_progress'
          ? 'in_progress'
          : patch.status === 'resolved'
          ? 'resolved'
          : patch.status === 'rejected'
          ? 'rejected'
          : 'note',
      message: msg,
      actorId: actor.uid,
      actorName: actor.displayName.slice(0, 120),
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });

    const citizenNotifRef = doc(collection(db, 'notifications'));
    batch.set(citizenNotifRef, {
      userId: complaint.reporterId,
      complaintId: complaint.id,
      complaintNumber: complaint.complaintNumber,
      title: `Status: ${patch.status.replace('_', ' ')}`,
      message: msg.slice(0, 480),
      read: false,
      createdAt: serverTimestamp(),
    });

    if (patch.assignedOfficerId && patch.assignedOfficerId !== complaint.assignedOfficerId) {
      const officerNotifRef = doc(collection(db, 'notifications'));
      batch.set(officerNotifRef, {
        userId: patch.assignedOfficerId,
        complaintId: complaint.id,
        complaintNumber: complaint.complaintNumber,
        title: 'New Assigned Issue',
        message: `${complaint.complaintNumber}: ${complaint.title.slice(0, 80)}`,
        read: false,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
  }
}

export async function officerUpdateProgress(
  actor: UserProfile,
  complaint: Complaint,
  nextStatus: 'in_progress' | 'resolved',
  resolutionNote: string,
  resolutionFiles: File[]
): Promise<{ warning?: string }> {
  const uploadedUrls = [...complaint.resolutionPhotoUrls];
  let warning: string | undefined;

  for (const file of resolutionFiles.slice(0, Math.max(0, BLUEPRINT_LIMITS.MAX_PHOTOS - uploadedUrls.length))) {
    try {
      const url = await uploadComplaintPhoto(complaint.id, file, 'resolution');
      uploadedUrls.push(url);
    } catch {
      warning = 'Status updated, though resolution photo upload failed. Check Firebase Storage rules.';
    }
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'complaints', complaint.id), {
      status: nextStatus,
      resolutionNote: resolutionNote.trim().slice(0, BLUEPRINT_LIMITS.NOTE_MAX),
      resolutionPhotoUrls: uploadedUrls.slice(0, BLUEPRINT_LIMITS.MAX_PHOTOS),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'issuePins', complaint.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });

    const eventRef = doc(collection(db, 'complaints', complaint.id, 'events'));
    const msg = resolutionNote.trim()
      ? resolutionNote.trim().slice(0, 580)
      : nextStatus === 'resolved'
      ? 'Issue resolved and closed by assigned field officer.'
      : 'Field officer started work on this complaint.';
    batch.set(eventRef, {
      complaintId: complaint.id,
      eventType: nextStatus,
      message: msg,
      actorId: actor.uid,
      actorName: actor.displayName.slice(0, 120),
      actorRole: actor.role,
      createdAt: serverTimestamp(),
    });

    const citizenNotifRef = doc(collection(db, 'notifications'));
    batch.set(citizenNotifRef, {
      userId: complaint.reporterId,
      complaintId: complaint.id,
      complaintNumber: complaint.complaintNumber,
      title: nextStatus === 'resolved' ? 'Complaint Resolved' : 'Work In Progress',
      message: msg.slice(0, 480),
      read: false,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return { warning };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `complaints/${complaint.id}`);
  }
}

export async function runServerAiTriage(payload: {
  title: string;
  description: string;
  selectedCategory: ComplaintCategory;
  lat: number;
  lng: number;
  nearbyComplaints: NearbyCandidate[];
}): Promise<AiTriageResult> {
  const idToken = await auth.currentUser?.getIdToken();
  if (!idToken) {
    throw new Error('Sign in with Google to run live AI complaint triage.');
  }
  const res = await fetch('/api/ai/triage', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as AiTriageResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'AI triage request failed.');
  }
  return data;
}

async function fileToOptimizedBase64(
  file: File
): Promise<{ imageBase64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
    file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => {
        // Fallback to original base64 if image resize cannot run
        resolve({ imageBase64: dataUrl, mimeType });
      };
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ imageBase64: dataUrl, mimeType });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.85);
        resolve({ imageBase64: compressed, mimeType: 'image/jpeg' });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function scanComplaintImageWithAi(payload: {
  file: File;
  lat?: number;
  lng?: number;
  nearbyComplaints: NearbyCandidate[];
}): Promise<ImageScanResult> {
  const { imageBase64, mimeType } = await fileToOptimizedBase64(payload.file);
  const res = await fetch('/api/ai/scan-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageBase64,
      mimeType,
      lat: payload.lat,
      lng: payload.lng,
      nearbyComplaints: payload.nearbyComplaints,
    }),
  });
  const data = (await res.json()) as ImageScanResult & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Unable to scan this photograph.');
  }
  return data;
}

export async function reverseGeocodeServer(lat: number, lng: number): Promise<string> {
  const res = await fetch('/api/geo/reverse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lat, lng }),
  });
  const data = (await res.json()) as { address?: string; status?: string; error?: string };
  if (res.status === 429 || data.status === 'RESOURCE_EXHAUSTED') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return '';
  }
  if (!res.ok) {
    return '';
  }
  return data.address ?? '';
}
