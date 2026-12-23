import { useState, useEffect } from 'react';
import { X, MapPin, ImageIcon, Upload, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  CATEGORY_LABELS,
  Complaint,
  ComplaintEvent,
  ComplaintPriority,
  ComplaintStatus,
  Department,
  PRIORITY_LABELS,
  PRIORITY_LIST,
  STATUS_LABELS,
  STATUS_LIST,
  UserProfile,
  UserRole,
} from '../types/civic';
import { isSafeHttpUrl } from '../utils/civicLogic';
import { CivicMap, complaintToMapItem } from './CivicMap';

function statusTextColor(status: ComplaintStatus): string {
  switch (status) {
    case 'resolved':
      return 'text-emerald-300';
    case 'in_progress':
      return 'text-sky-300';
    case 'assigned':
      return 'text-indigo-300';
    case 'verified':
      return 'text-amber-300';
    case 'rejected':
      return 'text-slate-400';
    default:
      return 'text-rose-300';
  }
}

function SafeImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed || !isSafeHttpUrl(src)) {
    return (
      <div className="w-full h-40 rounded-lg border border-slate-800 bg-[#071122] flex flex-col items-center justify-center text-slate-400 text-xs">
        <ImageIcon className="w-5 h-5 mb-1 text-slate-500" />
        <span>Image preview unavailable</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-full h-40 object-cover rounded-lg border border-slate-700/80"
    />
  );
}

interface ComplaintDetailDrawerProps {
  complaint: Complaint | null;
  events: ComplaintEvent[];
  role: UserRole;
  departments: Department[];
  officers: UserProfile[];
  mapsConfigured: boolean;
  onClose: () => void;
  onAdminSave?: (patch: {
    status: ComplaintStatus;
    priority: ComplaintPriority;
    departmentId: string;
    departmentName: string;
    assignedOfficerId: string;
    assignedOfficerName: string;
    adminNote: string;
  }) => Promise<void>;
  onOfficerSave?: (
    nextStatus: 'in_progress' | 'resolved',
    resolutionNote: string,
    files: File[]
  ) => Promise<void>;
}

export function ComplaintDetailDrawer({
  complaint,
  events,
  role,
  departments,
  officers,
  mapsConfigured,
  onClose,
  onAdminSave,
  onOfficerSave,
}: ComplaintDetailDrawerProps) {
  const [status, setStatus] = useState<ComplaintStatus>('submitted');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');
  const [departmentId, setDepartmentId] = useState('');
  const [assignedOfficerId, setAssignedOfficerId] = useState('');
  const [adminNote, setAdminNote] = useState('');

  const [officerStatus, setOfficerStatus] = useState<'in_progress' | 'resolved'>('in_progress');
  const [resolutionNote, setResolutionNote] = useState('');
  const [resolutionFiles, setResolutionFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!complaint) return;
    setStatus(complaint.status);
    setPriority(complaint.priority);
    setDepartmentId(complaint.departmentId);
    setAssignedOfficerId(complaint.assignedOfficerId);
    setAdminNote(complaint.adminNote);
    setOfficerStatus(complaint.status === 'resolved' ? 'resolved' : 'in_progress');
    setResolutionNote(complaint.resolutionNote);
    setResolutionFiles([]);
    setFeedback(null);
  }, [complaint]);

  if (!complaint) return null;

  const filteredOfficers = departmentId
    ? officers.filter((o) => o.departmentId === departmentId || !o.departmentId)
    : officers;

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAdminSave) return;
    setSaving(true);
    setFeedback(null);
    try {
      const dept = departments.find((d) => d.id === departmentId);
      const officer = officers.find((o) => o.uid === assignedOfficerId);
      await onAdminSave({
        status,
        priority,
        departmentId,
        departmentName: dept?.name ?? '',
        assignedOfficerId,
        assignedOfficerName: officer?.displayName ?? '',
        adminNote,
      });
      setFeedback({ type: 'success', text: 'Complaint updated and timeline notified.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save update.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOfficerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onOfficerSave) return;
    if (officerStatus === 'resolved' && resolutionNote.trim().length < 5) {
      setFeedback({
        type: 'error',
        text: 'Add a brief resolution summary before marking the issue resolved.',
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onOfficerSave(officerStatus, resolutionNote, resolutionFiles);
      setResolutionFiles([]);
      setFeedback({ type: 'success', text: 'Field progress recorded.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update progress.',
      });
    } finally {
      setSaving(false);
    }
  };

  const isTerminal = complaint.status === 'resolved' || complaint.status === 'rejected';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${complaint.complaintNumber}`}
    >
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <aside className="relative w-full max-w-2xl bg-[#081224] h-full overflow-y-auto border-l border-slate-700/70 flex flex-col text-slate-100">
        <div className="sticky top-0 z-10 bg-[#081224]/92 backdrop-blur-xl border-b border-slate-800 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono tabular-nums font-medium text-sky-300">
                {complaint.complaintNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${statusTextColor(complaint.status)}`}>
                {STATUS_LABELS[complaint.status]}
              </span>
              <span aria-hidden="true">·</span>
              <span>{PRIORITY_LABELS[complaint.priority]} Priority</span>
            </div>
            <h2 className="text-lg font-semibold text-white mt-1 leading-snug">
              {complaint.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close complaint details"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-b border-slate-800 pb-5">
            <div>
              <p className="text-xs text-slate-400">Category</p>
              <p className="font-medium text-slate-100 mt-0.5">
                {CATEGORY_LABELS[complaint.category]}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Assigned Department</p>
              <p className="font-medium text-slate-100 mt-0.5">
                {complaint.departmentName || 'Pending triage'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Assigned Officer</p>
              <p className="font-medium text-slate-100 mt-0.5">
                {complaint.assignedOfficerName || 'Unassigned'}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Reported On</p>
              <p className="font-medium text-slate-100 mt-0.5 tabular-nums font-mono text-xs">
                {new Date(complaint.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          <section>
            <h3 className="text-sm font-semibold text-white mb-1.5">Description</h3>
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
              {complaint.description}
            </p>
          </section>

          {complaint.aiRationale && (
            <section className="bg-sky-500/[0.07] border border-sky-400/25 rounded-xl p-4">
              <p className="text-xs font-semibold text-sky-300 mb-1">AI Triage Assessment</p>
              <p className="text-xs text-slate-200 leading-relaxed">{complaint.aiRationale}</p>
              <p className="text-xs text-slate-400 mt-2">
                Suggested:{' '}
                {CATEGORY_LABELS[complaint.aiSuggestedCategory as Complaint['category']] ||
                  complaint.aiSuggestedCategory}{' '}
                · {complaint.aiSuggestedPriority} priority · Dept{' '}
                <span className="font-mono text-slate-200">
                  {complaint.aiSuggestedDepartmentCode}
                </span>
              </p>
              {complaint.duplicateOfNumber && (
                <p className="text-xs text-amber-300 mt-1.5 font-medium">
                  Possible duplicate of {complaint.duplicateOfNumber} (
                  {Math.round(complaint.duplicateConfidence * 100)}% match)
                </p>
              )}
            </section>
          )}

          <section>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-white">Reported Location</h3>
              <span className="font-mono text-xs text-sky-300/90 tabular-nums">
                {complaint.locationLat.toFixed(5)}, {complaint.locationLng.toFixed(5)}
              </span>
            </div>
            <p className="text-xs text-slate-300 flex items-center gap-1.5 mb-2.5">
              <MapPin className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              {complaint.locationAddress}
            </p>
            <CivicMap
              mode="view"
              items={[complaintToMapItem(complaint)]}
              selectedLat={complaint.locationLat}
              selectedLng={complaint.locationLng}
              heightClass="h-[220px]"
              mapsConfigured={mapsConfigured}
            />
          </section>

          {(complaint.issuePhotoUrls.length > 0 || complaint.resolutionPhotoUrls.length > 0) && (
            <section className="space-y-4">
              {complaint.issuePhotoUrls.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-white mb-2">
                    Citizen Issue Photographs
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {complaint.issuePhotoUrls.map((url, idx) => (
                      <SafeImage
                        key={url + idx}
                        src={url}
                        alt={`Issue photo ${idx + 1} for ${complaint.complaintNumber}`}
                      />
                    ))}
                  </div>
                </div>
              )}
              {complaint.resolutionPhotoUrls.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-emerald-300 mb-2">
                    Resolution Photographs
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {complaint.resolutionPhotoUrls.map((url, idx) => (
                      <SafeImage
                        key={url + idx}
                        src={url}
                        alt={`Resolution photo ${idx + 1} for ${complaint.complaintNumber}`}
                      />
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {complaint.resolutionNote && (
            <section className="bg-emerald-500/[0.08] border border-emerald-400/25 rounded-xl p-4">
              <p className="text-xs font-semibold text-emerald-300 mb-1">Resolution Note</p>
              <p className="text-sm text-emerald-100 leading-relaxed">
                {complaint.resolutionNote}
              </p>
            </section>
          )}

          {feedback && (
            <div
              className={`flex items-center gap-2 text-xs px-3.5 py-2.5 rounded-lg border ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {role === 'admin' && onAdminSave && (
            <form onSubmit={handleAdminSubmit} className="border-t border-slate-800 pt-5 space-y-4">
              <h3 className="text-sm font-semibold text-white">Admin Verification & Assignment</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ComplaintStatus)}
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  >
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  >
                    {PRIORITY_LIST.map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Department
                  </label>
                  <select
                    value={departmentId}
                    onChange={(e) => {
                      setDepartmentId(e.target.value);
                      setAssignedOfficerId('');
                    }}
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  >
                    <option value="">Select department...</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Field Officer
                  </label>
                  <select
                    value={assignedOfficerId}
                    onChange={(e) => setAssignedOfficerId(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  >
                    <option value="">Unassigned</option>
                    {filteredOfficers.map((o) => (
                      <option key={o.uid} value={o.uid}>
                        {o.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Admin Verification Note
                </label>
                <textarea
                  rows={2}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  maxLength={1000}
                  placeholder="Document verification decision or dispatch instructions..."
                  className="w-full rounded-lg px-3 py-2 text-sm command-input"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Save Assignment
              </button>
            </form>
          )}

          {role === 'officer' && onOfficerSave && !isTerminal && (
            <form
              onSubmit={handleOfficerSubmit}
              className="border-t border-slate-800 pt-5 space-y-4"
            >
              <h3 className="text-sm font-semibold text-white">Update Field Progress</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Next Stage
                  </label>
                  <select
                    value={officerStatus}
                    onChange={(e) => setOfficerStatus(e.target.value as 'in_progress' | 'resolved')}
                    className="w-full rounded-lg px-3 py-2 text-sm command-input"
                  >
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Resolution Photo (optional)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-slate-600 rounded-lg text-xs text-slate-300 hover:border-sky-400 hover:text-white cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {resolutionFiles.length > 0
                        ? `${resolutionFiles.length} file(s) ready`
                        : 'Upload completion photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="sr-only"
                      onChange={(e) => setResolutionFiles(Array.from(e.target.files ?? []).slice(0, 3))}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Field / Resolution Note
                </label>
                <textarea
                  rows={3}
                  value={resolutionNote}
                  onChange={(e) => setResolutionNote(e.target.value)}
                  maxLength={1000}
                  placeholder="Describe repair work completed, materials used, or crew status..."
                  className="w-full rounded-lg px-3 py-2 text-sm command-input"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#060D1A] bg-emerald-400 rounded-lg hover:bg-emerald-300 transition-colors disabled:opacity-60"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {officerStatus === 'resolved' ? 'Mark Resolved' : 'Save Progress Update'}
              </button>
            </form>
          )}

          <section className="border-t border-slate-800 pt-5">
            <h3 className="text-sm font-semibold text-white mb-3">Status Timeline</h3>
            {events.length === 0 ? (
              <p className="text-xs text-slate-400">No timeline entries recorded yet.</p>
            ) : (
              <ol className="space-y-4">
                {events.map((ev) => (
                  <li
                    key={ev.id}
                    className="pb-4 border-b border-slate-800/80 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="font-semibold text-sky-300 capitalize">
                        {ev.eventType.replace('_', ' ')}
                      </span>
                      <span className="tabular-nums font-mono">
                        {new Date(ev.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 mt-1 leading-relaxed">{ev.message}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {ev.actorName} · {ev.actorRole}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
