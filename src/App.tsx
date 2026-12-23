import { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  BarChart3,
  Bell,
  Building2,
  Camera,
  ClipboardList,
  Download,
  FilePlus2,
  LayoutDashboard,
  Map as MapIcon,
  Search,
  UserCog,
  Users,
} from 'lucide-react';
import { auth, googleProvider, testConnection } from './lib/firebase';
import {
  adminUpdateComplaint,
  createLiveComplaint,
  ensureUserDocuments,
  fetchAllUserProfiles,
  fetchComplaintEvents,
  fetchDepartments,
  fetchIssuePins,
  fetchMyNotifications,
  fetchScopedComplaints,
  IssuePin,
  markNotificationRead,
  officerUpdateProgress,
  saveDepartment,
  updateMyContactInfo,
  updateUserRoleAndDepartment,
} from './lib/civicService';
import {
  AiTriageResult,
  CATEGORY_LABELS,
  CATEGORY_LIST,
  Complaint,
  ComplaintCategory,
  ComplaintEvent,
  ComplaintPriority,
  ComplaintStatus,
  Department,
  NotificationItem,
  PRIORITY_LABELS,
  STATUS_LABELS,
  STATUS_LIST,
  UserPrivate,
  UserProfile,
  UserRole,
} from './types/civic';
import {
  SANDBOX_COMPLAINTS,
  SANDBOX_DEPARTMENTS,
  SANDBOX_EVENTS,
  SANDBOX_NOTIFICATIONS,
  SANDBOX_USERS,
} from './data/sandboxData';
import {
  complaintsToCsv,
  computeDashboardMetrics,
  formatComplaintNumber,
} from './utils/civicLogic';
import { LandingView } from './components/LandingView';
import { NavItem, WorkspaceShell } from './components/WorkspaceShell';
import { ComplaintForm } from './components/ComplaintForm';
import { CivicMap, complaintToMapItem } from './components/CivicMap';
import { AnalyticsView } from './components/AnalyticsView';
import { ComplaintDetailDrawer } from './components/ComplaintDetailDrawer';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

function statusTextClass(status: ComplaintStatus): string {
  switch (status) {
    case 'resolved':
      return 'text-emerald-300 font-semibold';
    case 'in_progress':
      return 'text-sky-300 font-semibold';
    case 'assigned':
      return 'text-indigo-300 font-semibold';
    case 'verified':
      return 'text-amber-300 font-semibold';
    case 'rejected':
      return 'text-slate-400 font-medium';
    default:
      return 'text-rose-300 font-semibold';
  }
}

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  // Mode: public landing, isolated demo sandbox, or live Firestore portal
  const [mode, setMode] = useState<'landing' | 'sandbox' | 'live'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return 'sandbox';
    }
    return 'landing';
  });

  // Live Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Live Firestore state
  const [liveProfile, setLiveProfile] = useState<UserProfile | null>(null);
  const [livePrivate, setLivePrivate] = useState<UserPrivate | null>(null);
  const [liveComplaints, setLiveComplaints] = useState<Complaint[]>([]);
  const [livePins, setLivePins] = useState<IssuePin[]>([]);
  const [liveDepartments, setLiveDepartments] = useState<Department[]>([]);
  const [liveUsers, setLiveUsers] = useState<UserProfile[]>([]);
  const [liveNotifications, setLiveNotifications] = useState<NotificationItem[]>([]);
  const [liveEvents, setLiveEvents] = useState<ComplaintEvent[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);

  // Isolated Demo Sandbox state (in-memory only, never written to Firestore)
  const [sandboxRole, setSandboxRole] = useState<UserRole>('admin');
  const [sandboxComplaints, setSandboxComplaints] = useState<Complaint[]>(SANDBOX_COMPLAINTS);
  const [sandboxDepartments, setSandboxDepartments] = useState<Department[]>(SANDBOX_DEPARTMENTS);
  const [sandboxUsers, setSandboxUsers] = useState<UserProfile[]>(SANDBOX_USERS);
  const [sandboxEvents, setSandboxEvents] = useState<ComplaintEvent[]>(SANDBOX_EVENTS);
  const [sandboxNotifications, setSandboxNotifications] =
    useState<NotificationItem[]>(SANDBOX_NOTIFICATIONS);
  const [sandboxSeq, setSandboxSeq] = useState(109);

  // Shared UI navigation & filter state
  const [activeTab, setActiveTab] = useState('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null);

  // Profile form state (live)
  const [phoneInput, setPhoneInput] = useState('');
  const [wardInput, setWardInput] = useState('');
  const [profileSavedMsg, setProfileSavedMsg] = useState('');

  // Department creation form state
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptSla, setDeptSla] = useState(48);
  const [deptDesc, setDeptDesc] = useState('');
  const [deptFeedback, setDeptFeedback] = useState('');

  useEffect(() => {
    const handler = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const { profile, privateInfo } = await ensureUserDocuments({
            uid: user.uid,
            displayName: user.displayName,
            email: user.email,
            emailVerified: user.emailVerified,
          });
          setLiveProfile(profile);
          setLivePrivate(privateInfo);
          setPhoneInput(privateInfo.phone);
          setWardInput(privateInfo.ward);
        } catch (err) {
          setAuthError(
            err instanceof Error
              ? 'Signed in, but could not initialize your profile record.'
              : 'Unable to load profile.'
          );
        }
      } else {
        setLiveProfile(null);
        setLivePrivate(null);
        setLiveComplaints([]);
        setLiveNotifications([]);
      }
    });
    return unsub;
  }, []);

  const refreshLiveWorkspace = async (profile: UserProfile) => {
    setLiveLoading(true);
    try {
      const [complaintsRes, deptsRes, notifsRes, pinsRes] = await Promise.all([
        fetchScopedComplaints(profile),
        fetchDepartments(),
        fetchMyNotifications(profile.uid),
        fetchIssuePins(),
      ]);
      setLiveComplaints(complaintsRes);
      setLiveDepartments(deptsRes);
      setLiveNotifications(notifsRes);
      setLivePins(pinsRes);
      if (profile.role === 'admin') {
        const usersRes = await fetchAllUserProfiles();
        setLiveUsers(usersRes);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to load live records.');
    } finally {
      setLiveLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'live' && authReady && liveProfile) {
      refreshLiveWorkspace(liveProfile);
    }
  }, [mode, authReady, liveProfile?.uid, liveProfile?.role]);

  useEffect(() => {
    if (mode === 'live' && selectedComplaintId) {
      fetchComplaintEvents(selectedComplaintId)
        .then(setLiveEvents)
        .catch(() => setLiveEvents([]));
    }
  }, [mode, selectedComplaintId]);

  const handleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setMode('live');
      setActiveTab('overview');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was canceled or blocked.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setMode('landing');
    setSelectedComplaintId(null);
  };

  const activeRole: UserRole = mode === 'sandbox' ? sandboxRole : liveProfile?.role ?? 'citizen';
  const activeComplaints = mode === 'sandbox' ? sandboxComplaints : liveComplaints;
  const activeDepartments = mode === 'sandbox' ? sandboxDepartments : liveDepartments;
  const activeUsers = mode === 'sandbox' ? sandboxUsers : liveUsers;
  const activeNotifications = mode === 'sandbox' ? sandboxNotifications : liveNotifications;
  const activeOfficers = activeUsers.filter((u) => u.role === 'officer' && u.active);

  const visibleRoleComplaints = useMemo(() => {
    if (mode === 'sandbox') {
      if (sandboxRole === 'citizen') {
        return sandboxComplaints.filter((c) => c.reporterId === 'sandbox-citizen-1');
      }
      if (sandboxRole === 'officer') {
        return sandboxComplaints.filter((c) => c.assignedOfficerId === 'sandbox-officer-1');
      }
    }
    return activeComplaints;
  }, [mode, sandboxRole, sandboxComplaints, activeComplaints]);

  const filteredComplaints = useMemo(() => {
    return visibleRoleComplaints.filter((c) => {
      if (filterStatus !== 'all' && c.status !== filterStatus) return false;
      if (filterCategory !== 'all' && c.category !== filterCategory) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.complaintNumber.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.locationAddress.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [visibleRoleComplaints, filterStatus, filterCategory, searchQuery]);

  const metrics = useMemo(() => computeDashboardMetrics(visibleRoleComplaints), [visibleRoleComplaints]);
  const unreadNotifCount = activeNotifications.filter((n) => !n.read).length;

  const selectedComplaint =
    selectedComplaintId
      ? visibleRoleComplaints.find((c) => c.id === selectedComplaintId) ??
        activeComplaints.find((c) => c.id === selectedComplaintId) ??
        null
      : null;

  const selectedEvents = useMemo(() => {
    if (!selectedComplaint) return [];
    if (mode === 'sandbox') {
      return sandboxEvents
        .filter((e) => e.complaintId === selectedComplaint.id)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    }
    return liveEvents;
  }, [mode, selectedComplaint, sandboxEvents, liveEvents]);

  const navItems: NavItem[] = useMemo(() => {
    if (activeRole === 'admin') {
      return [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'complaints', label: 'All Complaints', icon: ClipboardList },
        { id: 'map', label: 'City Map', icon: MapIcon },
        { id: 'analytics', label: 'Analytics', icon: BarChart3 },
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'users', label: 'Users & Roles', icon: Users },
      ];
    }
    if (activeRole === 'officer') {
      return [
        { id: 'overview', label: 'Assigned Queue', icon: ClipboardList },
        { id: 'map', label: 'Field Map', icon: MapIcon },
        { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifCount },
      ];
    }
    return [
      { id: 'overview', label: 'My Complaints', icon: ClipboardList },
      { id: 'submit', label: 'Submit Issue', icon: FilePlus2 },
      { id: 'map', label: 'Issue Map', icon: MapIcon },
      { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadNotifCount },
      ...(mode === 'live' ? [{ id: 'profile', label: 'Contact Info', icon: UserCog }] : []),
    ];
  }, [activeRole, unreadNotifCount, mode]);

  const handleSandboxSwitchRole = (role: UserRole) => {
    setSandboxRole(role);
    setActiveTab('overview');
    setSelectedComplaintId(null);
    setFilterStatus('all');
    setFilterCategory('all');
  };

  const handleSubmitComplaint = async (payload: {
    title: string;
    description: string;
    category: ComplaintCategory;
    priority: ComplaintPriority;
    locationLat: number;
    locationLng: number;
    locationAddress: string;
    files: File[];
    previewDataUrls: string[];
    aiTriage: AiTriageResult | null;
  }) => {
    if (mode === 'sandbox') {
      const complaintNumber = formatComplaintNumber(2026, sandboxSeq);
      const id = `sb-${sandboxSeq}`;
      const now = new Date().toISOString();
      const newRecord: Complaint = {
        id,
        complaintNumber,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        priority: payload.priority,
        status: 'submitted',
        reporterId: 'sandbox-citizen-1',
        reporterName: 'Elena Vance (Sample Citizen)',
        departmentId: '',
        departmentName: '',
        assignedOfficerId: '',
        assignedOfficerName: '',
        locationLat: payload.locationLat,
        locationLng: payload.locationLng,
        locationAddress: payload.locationAddress,
        issuePhotoUrls: payload.previewDataUrls,
        resolutionPhotoUrls: [],
        resolutionNote: '',
        adminNote: '',
        aiSuggestedCategory: payload.aiTriage?.suggestedCategory ?? '',
        aiSuggestedPriority: payload.aiTriage?.suggestedPriority ?? '',
        aiSuggestedDepartmentCode: payload.aiTriage?.suggestedDepartmentCode ?? '',
        aiRationale: payload.aiTriage?.rationale ?? '',
        duplicateOfNumber: payload.aiTriage?.duplicateAssessment?.isLikelyDuplicate
          ? payload.aiTriage.duplicateAssessment.duplicateNumber
          : '',
        duplicateConfidence: payload.aiTriage?.duplicateAssessment?.confidence ?? 0,
        createdAt: now,
        updatedAt: now,
      };
      setSandboxComplaints((prev) => [newRecord, ...prev]);
      setSandboxSeq((prev) => prev + 1);
      setSandboxEvents((prev) => [
        ...prev,
        {
          id: `ev-${Date.now()}`,
          complaintId: id,
          eventType: 'created',
          message: `Complaint registered in Demo Sandbox with sequential ID ${complaintNumber}.`,
          actorId: 'sandbox-citizen-1',
          actorName: 'Elena Vance (Sample Citizen)',
          actorRole: 'citizen',
          createdAt: now,
        },
      ]);
      setSandboxNotifications((prev) => [
        {
          id: `sn-${Date.now()}`,
          userId: 'sandbox-citizen-1',
          complaintId: id,
          complaintNumber,
          title: 'Complaint Registered',
          message: `Your issue "${payload.title}" received ID ${complaintNumber}.`,
          read: false,
          createdAt: now,
        },
        ...prev,
      ]);
      return { complaintNumber };
    }

    if (!liveProfile) throw new Error('Please sign in with Google before submitting.');
    const res = await createLiveComplaint(liveProfile, payload);
    await refreshLiveWorkspace(liveProfile);
    return { complaintNumber: res.complaint.complaintNumber, warning: res.warning };
  };

  const handleAdminSaveComplaint = async (patch: {
    status: ComplaintStatus;
    priority: ComplaintPriority;
    departmentId: string;
    departmentName: string;
    assignedOfficerId: string;
    assignedOfficerName: string;
    adminNote: string;
  }) => {
    if (!selectedComplaint) return;
    if (mode === 'sandbox') {
      const now = new Date().toISOString();
      setSandboxComplaints((prev) =>
        prev.map((c) => (c.id === selectedComplaint.id ? { ...c, ...patch, updatedAt: now } : c))
      );
      setSandboxEvents((prev) => [
        ...prev,
        {
          id: `ev-${Date.now()}`,
          complaintId: selectedComplaint.id,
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
          message:
            patch.adminNote.trim() ||
            `Updated status to ${STATUS_LABELS[patch.status]}${
              patch.assignedOfficerName ? ` and assigned to ${patch.assignedOfficerName}` : ''
            }.`,
          actorId: 'sandbox-admin-1',
          actorName: 'Sarah Jenkins (Civic Admin)',
          actorRole: 'admin',
          createdAt: now,
        },
      ]);
      setSandboxNotifications((prev) => [
        {
          id: `sn-${Date.now()}`,
          userId: selectedComplaint.reporterId,
          complaintId: selectedComplaint.id,
          complaintNumber: selectedComplaint.complaintNumber,
          title: `Status: ${STATUS_LABELS[patch.status]}`,
          message: patch.adminNote.trim() || `Complaint updated to ${STATUS_LABELS[patch.status]}.`,
          read: false,
          createdAt: now,
        },
        ...prev,
      ]);
      return;
    }

    if (!liveProfile) return;
    await adminUpdateComplaint(liveProfile, selectedComplaint, patch);
    await refreshLiveWorkspace(liveProfile);
    const updatedEvents = await fetchComplaintEvents(selectedComplaint.id);
    setLiveEvents(updatedEvents);
  };

  const handleOfficerSaveProgress = async (
    nextStatus: 'in_progress' | 'resolved',
    resolutionNote: string,
    files: File[]
  ) => {
    if (!selectedComplaint) return;
    if (mode === 'sandbox') {
      const now = new Date().toISOString();
      const localUrls = files.map((f) => URL.createObjectURL(f));
      setSandboxComplaints((prev) =>
        prev.map((c) =>
          c.id === selectedComplaint.id
            ? {
                ...c,
                status: nextStatus,
                resolutionNote: resolutionNote.trim(),
                resolutionPhotoUrls: [...c.resolutionPhotoUrls, ...localUrls].slice(0, 4),
                updatedAt: now,
              }
            : c
        )
      );
      setSandboxEvents((prev) => [
        ...prev,
        {
          id: `ev-${Date.now()}`,
          complaintId: selectedComplaint.id,
          eventType: nextStatus,
          message:
            resolutionNote.trim() ||
            (nextStatus === 'resolved'
              ? 'Issue marked resolved by assigned officer.'
              : 'Field crew started active repair work.'),
          actorId: 'sandbox-officer-1',
          actorName: 'Marcus Chen (PWD Field Officer)',
          actorRole: 'officer',
          createdAt: now,
        },
      ]);
      return;
    }

    if (!liveProfile) return;
    await officerUpdateProgress(liveProfile, selectedComplaint, nextStatus, resolutionNote, files);
    await refreshLiveWorkspace(liveProfile);
    const updatedEvents = await fetchComplaintEvents(selectedComplaint.id);
    setLiveEvents(updatedEvents);
  };

  const handleExportCsv = () => {
    const csv = complaintsToCsv(filteredComplaints);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `civicconnect-${mode}-complaints.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeptFeedback('');
    const name = deptName.trim();
    const code = deptCode.trim().toUpperCase();
    if (name.length < 2 || !/^[A-Z0-9_-]{2,16}$/.test(code)) {
      setDeptFeedback('Enter a valid name and uppercase code (2–16 chars).');
      return;
    }
    const id = `dept-${code.toLowerCase()}`;
    const now = new Date().toISOString();
    if (mode === 'sandbox') {
      setSandboxDepartments((prev) => [
        ...prev,
        {
          id,
          name,
          code,
          description: deptDesc.trim() || 'Municipal service department.',
          slaHours: Number(deptSla) || 48,
          active: true,
          categories: ['other'],
          createdAt: now,
          updatedAt: now,
        },
      ]);
    } else {
      await saveDepartment({
        id,
        name,
        code,
        description: deptDesc.trim() || 'Municipal service department.',
        slaHours: Number(deptSla) || 48,
        active: true,
        categories: ['other'],
      });
      if (liveProfile) await refreshLiveWorkspace(liveProfile);
    }
    setDeptName('');
    setDeptCode('');
    setDeptDesc('');
    setDeptFeedback('Department saved.');
  };

  const handleUpdateUserRole = async (target: UserProfile, role: UserRole, deptId: string) => {
    const dept = activeDepartments.find((d) => d.id === deptId);
    if (mode === 'sandbox') {
      setSandboxUsers((prev) =>
        prev.map((u) =>
          u.uid === target.uid
            ? { ...u, role, departmentId: deptId, departmentName: dept?.name ?? '' }
            : u
        )
      );
      return;
    }
    await updateUserRoleAndDepartment(target.uid, role, deptId, dept?.name ?? '', target.active);
    if (liveProfile) await refreshLiveWorkspace(liveProfile);
  };

  const renderComplaintsTable = () => (
    <div className="command-panel-static rounded-xl overflow-hidden">
      <div className="p-4 border-b border-slate-800/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
          <div className="relative w-full sm:max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, title, or address..."
              aria-label="Search complaints"
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg command-input"
            />
          </div>
          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              aria-label="Filter by status"
              className="w-full sm:w-auto text-xs rounded-lg px-2.5 py-2 sm:py-1.5 command-input"
            >
              <option value="all">All Statuses</option>
              {STATUS_LIST.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="Filter by category"
              className="w-full sm:w-auto text-xs rounded-lg px-2.5 py-2 sm:py-1.5 command-input"
            >
              <option value="all">All Categories</option>
              {CATEGORY_LIST.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 sm:py-1.5 text-xs font-medium text-sky-200 bg-sky-500/10 border border-sky-400/30 rounded-lg hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      {filteredComplaints.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-medium text-slate-200">No complaints match your filters</p>
          <p className="text-xs text-slate-400 mt-1">
            {activeRole === 'citizen'
              ? 'Submit a new civic complaint to track its progress here.'
              : 'Adjust search or status filters to view more reports.'}
          </p>
          {activeRole === 'citizen' && (
            <button
              type="button"
              onClick={() => setActiveTab('submit')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              Upload Photo & Report
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#071122]/90 border-b border-slate-800 text-xs font-semibold text-slate-400">
                <th className="py-3 px-4 whitespace-nowrap">Tracking ID</th>
                <th className="py-3 px-4">Issue</th>
                <th className="py-3 px-4 whitespace-nowrap">Category</th>
                <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 whitespace-nowrap">Department</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-sm">
              {filteredComplaints.map((c) => (
                <tr key={c.id} className="hover:bg-sky-500/[0.06] transition-colors">
                  <td className="py-3 px-4 font-mono text-xs tabular-nums text-sky-300 whitespace-nowrap">
                    {c.complaintNumber}
                  </td>
                  <td className="py-3 px-4 min-w-[220px]">
                    <p className="font-medium text-slate-100 leading-snug">{c.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate max-w-sm">
                      {c.locationAddress}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                    {CATEGORY_LABELS[c.category]}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-300 whitespace-nowrap">
                    {PRIORITY_LABELS[c.priority]}
                  </td>
                  <td className={`py-3 px-4 text-xs whitespace-nowrap ${statusTextClass(c.status)}`}>
                    {STATUS_LABELS[c.status]}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-400 whitespace-nowrap">
                    {c.departmentName || 'Pending'}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setSelectedComplaintId(c.id)}
                      className="text-xs font-semibold text-sky-300 hover:text-sky-200 hover:underline"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const renderKpiStrip = () => {
    const safeTotal = Math.max(1, metrics.total);
    const pendingShare = metrics.total > 0 ? Math.round((metrics.pending / safeTotal) * 100) : 0;
    const activeShare = metrics.total > 0 ? Math.round((metrics.inProgress / safeTotal) * 100) : 0;
    const openShare = Math.max(0, 100 - metrics.resolutionRate);

    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="command-panel rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">Total Reports</p>
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              {openShare}% open
            </span>
          </div>
          <p className="text-3xl font-bold text-white font-mono tabular-nums tracking-tight">
            {metrics.total}
          </p>
          <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300"
              style={{ width: metrics.total > 0 ? '100%' : '0%' }}
            />
          </div>
        </div>

        <div className="command-panel rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">Pending Review</p>
            <span className="font-mono text-[11px] text-amber-300/90 tabular-nums">
              {pendingShare}%
            </span>
          </div>
          <p className="text-3xl font-bold text-amber-300 font-mono tabular-nums tracking-tight">
            {metrics.pending}
          </p>
          <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300"
              style={{ width: `${pendingShare}%` }}
            />
          </div>
        </div>

        <div className="command-panel rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">Active Work</p>
            <span className="font-mono text-[11px] text-sky-300/90 tabular-nums">
              {activeShare}%
            </span>
          </div>
          <p className="text-3xl font-bold text-sky-300 font-mono tabular-nums tracking-tight">
            {metrics.inProgress}
          </p>
          <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 to-sky-300"
              style={{ width: `${activeShare}%` }}
            />
          </div>
        </div>

        <div className="command-panel rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-medium text-slate-400">Resolved Rate</p>
            <span className="font-mono text-[11px] text-emerald-300/90 tabular-nums">
              {metrics.resolved}/{metrics.total}
            </span>
          </div>
          <p className="text-3xl font-bold text-emerald-300 font-mono tabular-nums tracking-tight">
            {metrics.resolutionRate}%
          </p>
          <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300"
              style={{ width: `${metrics.resolutionRate}%` }}
            />
          </div>
        </div>
      </div>
    );
  };

  const appContent =
    mode === 'landing' ? (
      <LandingView
        isSignedIn={Boolean(firebaseUser)}
        authLoading={authLoading}
        onSignIn={handleSignIn}
        onOpenSandbox={() => {
          setMode('sandbox');
          setActiveTab('overview');
        }}
        onOpenLivePortal={() => {
          setMode('live');
          setActiveTab('overview');
        }}
        onOpenPhotoUpload={() => {
          if (firebaseUser) {
            setMode('live');
            setActiveTab('submit');
          } else {
            setMode('sandbox');
            setSandboxRole('citizen');
            setActiveTab('submit');
          }
          setSelectedComplaintId(null);
        }}
      />
    ) : mode === 'live' && !firebaseUser ? (
      <div className="min-h-screen command-canvas flex items-center justify-center p-6">
        <div className="max-w-md w-full command-panel-static rounded-2xl p-8 text-center">
          <h1 className="text-xl font-semibold text-white">Sign in to CivicConnect</h1>
          <p className="text-sm text-slate-300 mt-2 mb-6">
            Authenticate with Google to submit live civic complaints, track history, or access staff
            portals.
          </p>
          {authError && <p className="text-xs text-rose-300 mb-4">{authError}</p>}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={authLoading}
              className="w-full px-4 py-2.5 text-sm font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors disabled:opacity-60"
            >
              {authLoading ? 'Signing in...' : 'Continue with Google'}
            </button>
            <button
              type="button"
              onClick={() => setMode('sandbox')}
              className="w-full px-4 py-2.5 text-sm font-medium text-slate-200 bg-slate-800/70 border border-slate-700 rounded-lg hover:bg-slate-700/70 transition-colors"
            >
              Explore Demo Sandbox Instead
            </button>
          </div>
        </div>
      </div>
    ) : (
      <WorkspaceShell
        mode={mode}
        activeRole={activeRole}
        userName={
          mode === 'sandbox'
            ? sandboxRole === 'admin'
              ? 'Sarah Jenkins (Sample Admin)'
              : sandboxRole === 'officer'
              ? 'Marcus Chen (Sample Officer)'
              : 'Elena Vance (Sample Citizen)'
            : liveProfile?.displayName || firebaseUser?.displayName || 'CivicConnect User'
        }
        navItems={navItems}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setSelectedComplaintId(null);
        }}
        onExitToHome={() => {
          setMode('landing');
          setSelectedComplaintId(null);
        }}
        onSignOut={mode === 'live' ? handleSignOut : undefined}
        onSwitchSandboxRole={mode === 'sandbox' ? handleSandboxSwitchRole : undefined}
        headerAction={
          activeTab !== 'submit' && (mode === 'sandbox' || activeRole === 'citizen') ? (
            <button
              type="button"
              onClick={() => {
                if (mode === 'sandbox' && sandboxRole !== 'citizen') {
                  setSandboxRole('citizen');
                }
                setActiveTab('submit');
                setSelectedComplaintId(null);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              Upload Photo & Report
            </button>
          ) : undefined
        }
      >
        {authError && mode === 'live' && (
          <div className="mb-4 bg-rose-500/10 border border-rose-400/30 text-rose-200 rounded-lg px-4 py-2.5 text-xs">
            {authError}
          </div>
        )}

        {liveLoading && mode === 'live' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-28 command-panel-static rounded-xl animate-pulse"
                />
              ))}
            </div>
            <div className="h-64 command-panel-static rounded-xl animate-pulse" />
          </div>
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-6">
                {renderKpiStrip()}
                {activeRole === 'admin' && <AnalyticsView complaints={visibleRoleComplaints} />}
                {renderComplaintsTable()}
              </div>
            )}

            {activeTab === 'complaints' && renderComplaintsTable()}

            {activeTab === 'submit' && (
              <ComplaintForm
                mode={mode}
                existingForDuplicateCheck={
                  mode === 'sandbox'
                    ? sandboxComplaints
                    : livePins.map((p) => ({
                        id: p.id,
                        complaintNumber: p.complaintNumber,
                        title: p.title,
                        description: p.descriptionExcerpt,
                        category: p.category,
                        priority: p.priority,
                        status: p.status,
                        reporterId: '',
                        reporterName: '',
                        departmentId: '',
                        departmentName: '',
                        assignedOfficerId: '',
                        assignedOfficerName: '',
                        locationLat: p.locationLat,
                        locationLng: p.locationLng,
                        locationAddress: '',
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
                        createdAt: p.createdAt,
                        updatedAt: p.createdAt,
                      }))
                }
                mapsConfigured={Boolean(MAPS_API_KEY) && !mapsQuotaExceeded}
                onSubmit={handleSubmitComplaint}
              />
            )}

            {activeTab === 'map' && (
              <div className="command-panel-static rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {activeRole === 'admin'
                      ? 'Citywide Grievance Map'
                      : activeRole === 'officer'
                      ? 'Assigned Field Locations'
                      : 'Reported Civic Issues Map'}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Select any pin to inspect details, status, and linked department updates.
                  </p>
                </div>
                <CivicMap
                  mode="view"
                  items={
                    activeRole === 'citizen' && mode === 'live'
                      ? livePins.map(complaintToMapItem)
                      : visibleRoleComplaints.map(complaintToMapItem)
                  }
                  heightClass="h-[520px]"
                  mapsConfigured={Boolean(MAPS_API_KEY) && !mapsQuotaExceeded}
                  onSelectItem={(id) => {
                    if (visibleRoleComplaints.some((c) => c.id === id)) {
                      setSelectedComplaintId(id);
                    }
                  }}
                />
              </div>
            )}

            {activeTab === 'analytics' && <AnalyticsView complaints={visibleRoleComplaints} />}

            {activeTab === 'departments' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 command-panel-static rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-800/80">
                    <h2 className="text-base font-semibold text-white">Municipal Departments</h2>
                  </div>
                  <div className="divide-y divide-slate-800/70">
                    {activeDepartments.length === 0 ? (
                      <p className="p-6 text-xs text-slate-400">
                        No departments configured yet. Add your first municipal department on the right.
                      </p>
                    ) : (
                      activeDepartments.map((d) => (
                        <div key={d.id} className="p-5 flex items-start justify-between gap-4 hover:bg-sky-500/[0.04] transition-colors">
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {d.name}{' '}
                              <span className="font-mono text-xs text-sky-300">· {d.code}</span>
                            </p>
                            <p className="text-xs text-slate-300 mt-1">{d.description}</p>
                            <p className="text-xs text-slate-400 mt-1.5 tabular-nums">
                              SLA Target: {d.slaHours}h ·{' '}
                              {d.categories.map((cat) => CATEGORY_LABELS[cat]).join(', ')}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <form
                  onSubmit={handleAddDepartment}
                  className="lg:col-span-5 command-panel-static rounded-xl p-6 space-y-4 h-fit"
                >
                  <h3 className="text-sm font-semibold text-white">Add Department</h3>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">Name</label>
                    <input
                      type="text"
                      value={deptName}
                      onChange={(e) => setDeptName(e.target.value)}
                      placeholder="e.g., Parks & Forestry"
                      className="w-full rounded-lg px-3 py-2 text-sm command-input"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">Code</label>
                      <input
                        type="text"
                        value={deptCode}
                        onChange={(e) => setDeptCode(e.target.value.toUpperCase())}
                        placeholder="PRK"
                        className="w-full rounded-lg px-3 py-2 text-sm font-mono command-input"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        SLA Hours
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={deptSla}
                        onChange={(e) => setDeptSla(Number(e.target.value))}
                        className="w-full rounded-lg px-3 py-2 text-sm tabular-nums command-input"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Description
                    </label>
                    <textarea
                      rows={2}
                      value={deptDesc}
                      onChange={(e) => setDeptDesc(e.target.value)}
                      className="w-full rounded-lg px-3 py-2 text-sm command-input"
                    />
                  </div>
                  {deptFeedback && <p className="text-xs text-sky-300">{deptFeedback}</p>}
                  <button
                    type="submit"
                    className="w-full py-2 text-sm font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors"
                  >
                    Save Department
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'users' && (
              <div className="command-panel-static rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-800/80">
                  <h2 className="text-base font-semibold text-white">User Roles & Teams</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Personal contact details remain isolated inside restricted private user records.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#071122]/90 border-b border-slate-800 text-xs font-semibold text-slate-400">
                        <th className="py-2.5 px-4">User</th>
                        <th className="py-2.5 px-4">Role</th>
                        <th className="py-2.5 px-4">Department</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 text-sm">
                      {activeUsers.map((u) => (
                        <tr key={u.uid} className="hover:bg-sky-500/[0.04] transition-colors">
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-100">{u.displayName}</p>
                            <p className="font-mono text-[11px] text-slate-400">{u.uid.slice(0, 16)}</p>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                handleUpdateUserRole(u, e.target.value as UserRole, u.departmentId)
                              }
                              aria-label={`Role for ${u.displayName}`}
                              className="text-xs rounded-lg px-2.5 py-1.5 command-input"
                            >
                              <option value="citizen">Citizen</option>
                              <option value="officer">Department Officer</option>
                              <option value="admin">Admin</option>
                            </select>
                          </td>
                          <td className="py-3 px-4">
                            <select
                              value={u.departmentId}
                              onChange={(e) =>
                                handleUpdateUserRole(u, u.role, e.target.value)
                              }
                              aria-label={`Department for ${u.displayName}`}
                              className="text-xs rounded-lg px-2.5 py-1.5 command-input"
                            >
                              <option value="">None / General</option>
                              {activeDepartments.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {activeTab === 'notifications' && (
              <div className="command-panel-static rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-800/80">
                  <h2 className="text-base font-semibold text-white">Status Notifications</h2>
                </div>
                {activeNotifications.length === 0 ? (
                  <p className="p-8 text-sm text-slate-400 text-center">No notifications yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-800/70">
                    {activeNotifications.map((n) => (
                      <li
                        key={n.id}
                        className={`px-5 py-4 flex items-start justify-between gap-4 transition-colors ${
                          n.read ? 'bg-transparent' : 'bg-sky-500/[0.08]'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-mono text-sky-300/90 tabular-nums">
                            {n.complaintNumber} · {new Date(n.createdAt).toLocaleString()}
                          </p>
                          <p className="text-sm font-semibold text-white mt-0.5">{n.title}</p>
                          <p className="text-xs text-slate-300 mt-1">{n.message}</p>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (mode === 'sandbox') {
                                setSandboxNotifications((prev) =>
                                  prev.map((item) =>
                                    item.id === n.id ? { ...item, read: true } : item
                                  )
                                );
                              } else {
                                await markNotificationRead(n.id);
                                setLiveNotifications((prev) =>
                                  prev.map((item) =>
                                    item.id === n.id ? { ...item, read: true } : item
                                  )
                                );
                              }
                            }}
                            className="text-xs font-semibold text-sky-300 hover:underline whitespace-nowrap"
                          >
                            Mark Read
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeTab === 'profile' && mode === 'live' && liveProfile && (
              <div className="max-w-lg command-panel-static rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-white">Private Contact Details</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Stored in an isolated private record visible only to you and verified
                    administrators.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                  <input
                    type="text"
                    readOnly
                    value={livePrivate?.email || firebaseUser?.email || ''}
                    className="w-full rounded-lg px-3 py-2 text-sm command-input opacity-75"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    maxLength={32}
                    placeholder="Optional callback phone number"
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Ward / Neighborhood
                  </label>
                  <input
                    type="text"
                    value={wardInput}
                    onChange={(e) => setWardInput(e.target.value)}
                    maxLength={80}
                    placeholder="e.g., Ward 4 — Civic Center"
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  />
                </div>
                {profileSavedMsg && <p className="text-xs text-emerald-300">{profileSavedMsg}</p>}
                <button
                  type="button"
                  onClick={async () => {
                    await updateMyContactInfo(liveProfile.uid, phoneInput, wardInput);
                    setProfileSavedMsg('Private contact details updated.');
                  }}
                  className="px-4 py-2 text-sm font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors"
                >
                  Save Contact Info
                </button>
              </div>
            )}
          </>
        )}

        <ComplaintDetailDrawer
          complaint={selectedComplaint}
          events={selectedEvents}
          role={activeRole}
          departments={activeDepartments}
          officers={activeOfficers}
          mapsConfigured={Boolean(MAPS_API_KEY) && !mapsQuotaExceeded}
          onClose={() => setSelectedComplaintId(null)}
          onAdminSave={activeRole === 'admin' ? handleAdminSaveComplaint : undefined}
          onOfficerSave={activeRole === 'officer' ? handleOfficerSaveProgress : undefined}
        />
      </WorkspaceShell>
    );

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="US">
      {quotaBanner}
      {appContent}
    </APIProvider>
  );
}
