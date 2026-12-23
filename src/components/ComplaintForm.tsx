import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCw,
  ScanSearch,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AiTriageResult,
  CATEGORY_LABELS,
  CATEGORY_LIST,
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ImageScanResult,
  PRIORITY_LABELS,
  PRIORITY_LIST,
} from '../types/civic';
import {
  BLUEPRINT_LIMITS,
  findNearbyComplaints,
  formatScannedTitle,
  suggestDefaultDepartmentCode,
  validateComplaintDraft,
  validateImageFile,
} from '../utils/civicLogic';
import { CivicMap } from './CivicMap';
import { runServerAiTriage, scanComplaintImageWithAi } from '../lib/civicService';

interface ComplaintFormProps {
  mode: 'live' | 'sandbox';
  existingForDuplicateCheck: Complaint[];
  mapsConfigured: boolean;
  onSubmit: (payload: {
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
  }) => Promise<{ complaintNumber: string; warning?: string }>;
}

export function ComplaintForm({
  mode,
  existingForDuplicateCheck,
  mapsConfigured,
  onSubmit,
}: ComplaintFormProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('road_damage');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');
  const [locationAddress, setLocationAddress] = useState('');
  const [locationLat, setLocationLat] = useState<number>(37.7755);
  const [locationLng, setLocationLng] = useState<number>(-122.4194);
  const [files, setFiles] = useState<File[]>([]);
  const [previewUrls, setPreviewUrls] = useState<string[]>([]);

  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ImageScanResult | null>(null);
  const [scanError, setScanError] = useState('');
  const [lastScannedIndex, setLastScannedIndex] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [aiTriage, setAiTriage] = useState<AiTriageResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedResult, setSubmittedResult] = useState<{
    complaintNumber: string;
    warning?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const addressInputRef = useRef<HTMLInputElement | null>(null);

  const nearbyCandidates = useMemo(
    () => findNearbyComplaints(locationLat, locationLng, existingForDuplicateCheck, 350, 5),
    [locationLat, locationLng, existingForDuplicateCheck]
  );

  const runImageScan = async (file: File, index: number) => {
    setScanError('');
    setScanning(true);
    setLastScannedIndex(index);
    try {
      const result = await scanComplaintImageWithAi({
        file,
        lat: locationLat,
        lng: locationLng,
        nearbyComplaints: nearbyCandidates,
      });
      setScanResult(result);

      if (result.detectedIssue) {
        const nextCategory = result.suggestedCategory;
        const nextTitle = formatScannedTitle(result.title, nextCategory);
        const nextDescription = result.description.trim();

        setTitle(nextTitle);
        setDescription(nextDescription);
        setCategory(nextCategory);
        setPriority(result.suggestedPriority);
        setAiTriage({
          suggestedCategory: nextCategory,
          suggestedPriority: result.suggestedPriority,
          suggestedDepartmentCode: result.suggestedDepartmentCode,
          rationale: result.rationale,
          safetyFlag: result.safetyFlag,
          duplicateAssessment: result.duplicateAssessment,
        });
        setErrors((prev) => {
          const next = { ...prev };
          delete next.title;
          delete next.description;
          delete next.category;
          delete next.photos;
          return next;
        });
      }
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : 'Unable to scan this photograph right now. You can still fill the details manually below.'
      );
    } finally {
      setScanning(false);
    }
  };

  const ingestFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;

    const nextFiles: File[] = [];
    const nextPreviews: string[] = [];
    let validationMsg = '';

    for (const file of incoming) {
      if (files.length + nextFiles.length >= BLUEPRINT_LIMITS.MAX_PHOTOS) break;
      const err = validateImageFile(file);
      if (err) {
        validationMsg = err;
        continue;
      }
      nextFiles.push(file);
      nextPreviews.push(URL.createObjectURL(file));
    }

    if (validationMsg && nextFiles.length === 0) {
      setErrors((prev) => ({ ...prev, photos: validationMsg }));
      return;
    }

    if (validationMsg) {
      setErrors((prev) => ({ ...prev, photos: validationMsg }));
    } else {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.photos;
        return copy;
      });
    }

    const firstNewIndex = files.length;
    setFiles((prev) => [...prev, ...nextFiles]);
    setPreviewUrls((prev) => [...prev, ...nextPreviews]);
    setSubmittedResult(null);

    if (nextFiles.length > 0) {
      void runImageScan(nextFiles[0], firstNewIndex);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    ingestFiles(selected);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files ?? []);
    ingestFiles(dropped);
  };

  const removePhoto = (index: number) => {
    URL.revokeObjectURL(previewUrls[index]);
    const remainingFiles = files.filter((_, i) => i !== index);
    const remainingUrls = previewUrls.filter((_, i) => i !== index);
    setFiles(remainingFiles);
    setPreviewUrls(remainingUrls);

    if (remainingFiles.length === 0) {
      setScanResult(null);
      setScanError('');
      setLastScannedIndex(null);
    } else if (lastScannedIndex === index) {
      setScanResult(null);
      setLastScannedIndex(null);
    } else if (lastScannedIndex !== null && lastScannedIndex > index) {
      setLastScannedIndex(lastScannedIndex - 1);
    }
  };

  const handleRescan = () => {
    if (files.length === 0) return;
    const idx = lastScannedIndex !== null && files[lastScannedIndex] ? lastScannedIndex : 0;
    void runImageScan(files[idx], idx);
  };

  const handleRunAiTriage = async () => {
    setAiError('');
    if (title.trim().length < 5 || description.trim().length < 15) {
      setAiError('Enter a clear title (5+ chars) and description (15+ chars) before running triage.');
      return;
    }
    setAiLoading(true);
    try {
      if (mode === 'live') {
        const res = await runServerAiTriage({
          title: title.trim(),
          description: description.trim(),
          selectedCategory: category,
          lat: locationLat,
          lng: locationLng,
          nearbyComplaints: nearbyCandidates,
        });
        setAiTriage(res);
      } else {
        const text = `${title} ${description}`.toLowerCase();
        let suggestedCategory: ComplaintCategory = category;
        if (text.includes('leak') || text.includes('pipe') || text.includes('water')) {
          suggestedCategory = 'water_leakage';
        } else if (text.includes('drain') || text.includes('flood') || text.includes('grate')) {
          suggestedCategory = 'drainage';
        } else if (text.includes('light') || text.includes('lamp') || text.includes('dark')) {
          suggestedCategory = 'streetlights';
        } else if (text.includes('garbage') || text.includes('trash') || text.includes('waste')) {
          suggestedCategory = 'garbage_collection';
        } else if (text.includes('sidewalk') || text.includes('footpath') || text.includes('curb')) {
          suggestedCategory = 'damaged_footpaths';
        } else if (text.includes('pothole') || text.includes('road') || text.includes('asphalt')) {
          suggestedCategory = 'road_damage';
        }
        const safetyFlag =
          text.includes('main break') ||
          text.includes('live wire') ||
          text.includes('open manhole') ||
          text.includes('hazard');
        const suggestedPriority: ComplaintPriority = safetyFlag
          ? 'critical'
          : text.includes('bus') || text.includes('school') || text.includes('deep')
          ? 'high'
          : 'medium';
        const match = nearbyCandidates.find((c) => c.category === suggestedCategory);
        setAiTriage({
          suggestedCategory,
          suggestedPriority,
          suggestedDepartmentCode: suggestDefaultDepartmentCode(suggestedCategory),
          rationale: safetyFlag
            ? 'Sandbox preview flagged urgent public-safety keywords and escalated priority for immediate dispatch.'
            : `Sandbox preview recommends routing to ${suggestDefaultDepartmentCode(suggestedCategory)} based on report text and category match.`,
          safetyFlag,
          duplicateAssessment: match
            ? {
                isLikelyDuplicate: true,
                duplicateNumber: match.complaintNumber,
                confidence: 0.78,
                reason: `Matches existing ${CATEGORY_LABELS[match.category]} report ${match.complaintNumber} located ${match.distanceMeters}m away.`,
              }
            : {
                isLikelyDuplicate: false,
                duplicateNumber: '',
                confidence: 0.08,
                reason: 'No matching active complaint found within 350 meters.',
              },
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to complete AI triage.');
    } finally {
      setAiLoading(false);
    }
  };

  const applyAiSuggestions = () => {
    if (!aiTriage) return;
    setCategory(aiTriage.suggestedCategory);
    setPriority(aiTriage.suggestedPriority);
  };

  const submitCurrentDraft = async () => {
    setSubmitError('');
    setSubmittedResult(null);

    const validation = validateComplaintDraft({
      title,
      description,
      category,
      priority,
      locationAddress,
      locationLat,
      locationLng,
    });
    setErrors(validation.errors);
    if (!validation.valid) {
      if (validation.errors.locationAddress && addressInputRef.current) {
        addressInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        addressInputRef.current.focus();
      }
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit({
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        locationLat,
        locationLng,
        locationAddress: locationAddress.trim(),
        files,
        previewDataUrls: previewUrls,
        aiTriage,
      });
      setSubmittedResult(result);
      setTitle('');
      setDescription('');
      setLocationAddress('');
      setFiles([]);
      setPreviewUrls([]);
      setScanResult(null);
      setScanError('');
      setLastScannedIndex(null);
      setAiTriage(null);
      setErrors({});
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCurrentDraft();
  };

  const activePreviewIndex =
    lastScannedIndex !== null && previewUrls[lastScannedIndex] ? lastScannedIndex : 0;
  const primaryPreviewUrl = previewUrls[activePreviewIndex] ?? null;

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {submittedResult && (
        <div
          className="bg-emerald-500/12 border border-emerald-400/35 rounded-xl p-4 flex items-start gap-3"
          role="status"
        >
          <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
          <div className="text-sm text-emerald-100">
            <p className="font-semibold">
              Complaint submitted — Tracking ID:{' '}
              <span className="font-mono tabular-nums text-white">
                {submittedResult.complaintNumber}
              </span>
            </p>
            <p className="text-xs text-emerald-200/80 mt-1">
              {mode === 'sandbox'
                ? 'Saved inside the isolated Demo Sandbox session. Open My Complaints to inspect its timeline.'
                : 'Your report is saved and queued for municipal verification.'}
            </p>
            {submittedResult.warning && (
              <p className="text-xs text-amber-300 mt-1.5">{submittedResult.warning}</p>
            )}
          </div>
        </div>
      )}

      {submitError && (
        <div className="bg-rose-500/10 border border-rose-400/30 rounded-xl p-4 flex items-center gap-2.5 text-sm text-rose-200">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* HIGHLIGHTED STEP 1: PHOTO UPLOAD & AUTOMATIC AI ISSUE SCAN */}
      <section
        aria-label="Step 1: Upload photo to scan and detect civic issue"
        className="command-panel-static rounded-2xl border-2 border-sky-400/60 shadow-[0_0_40px_-18px_rgba(56,189,248,0.45)] p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-sky-300 tracking-wide">
              Step 1 · Start Here
            </p>
            <h2 className="text-lg font-bold text-white mt-0.5">
              Upload a Photo to Scan the Issue
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Upload or take a photo of the problem. Our scanner identifies what the issue is and
              auto-fills the complaint form for you.
            </p>
          </div>
          <span className="text-xs font-mono text-sky-200/80 tabular-nums whitespace-nowrap shrink-0">
            {files.length}/{BLUEPRINT_LIMITS.MAX_PHOTOS} photos
          </span>
        </div>

        <input
          ref={fileInputRef}
          id="complaint-photo-upload"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="sr-only"
          onChange={handleFileInputChange}
        />
        <input
          ref={cameraInputRef}
          id="complaint-photo-camera"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          className="sr-only"
          onChange={handleFileInputChange}
        />

        {!primaryPreviewUrl ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`rounded-xl border-2 border-dashed p-8 sm:p-10 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-sky-300 bg-sky-500/18'
                : 'border-sky-400/50 bg-sky-500/[0.06] hover:bg-sky-500/[0.11] hover:border-sky-300/80'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-sky-400/15 border border-sky-400/35 text-sky-300 flex items-center justify-center mx-auto mb-3.5">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-sm sm:text-base font-semibold text-white">
              Drop your photo here, or tap to upload
            </p>
            <p className="text-xs text-slate-300 mt-1">
              JPG, PNG, or WebP (max 5 MB) · Automatic issue detection begins immediately
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 mt-5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors whitespace-nowrap shrink-0"
              >
                <ScanSearch className="w-4 h-4" />
                Upload Photo & Scan Issue
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cameraInputRef.current?.click();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-100 bg-slate-800/80 border border-slate-600/80 rounded-lg hover:bg-slate-700/80 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4" />
                Take Photo
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            <div className="md:col-span-5 space-y-3">
              <div className="relative rounded-xl overflow-hidden border border-slate-700/80 bg-[#071122] aspect-[4/3]">
                <img
                  src={primaryPreviewUrl}
                  alt="Uploaded civic issue photograph"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                {scanning && (
                  <div className="absolute inset-0 bg-[#060D1A]/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2.5 text-white p-4 text-center">
                    <Loader2 className="w-7 h-7 animate-spin text-sky-300" />
                    <p className="text-sm font-semibold">Scanning photo for civic issues...</p>
                    <p className="text-xs text-slate-300">
                      Identifying defect type, urgency, and department
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {files.length < BLUEPRINT_LIMITS.MAX_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-200 bg-sky-500/12 border border-sky-400/35 rounded-lg hover:bg-sky-500/20 whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Add Photo
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleRescan}
                  disabled={scanning}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/80 border border-slate-700 rounded-lg hover:bg-slate-700/80 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
                  Re-scan Photo
                </button>
              </div>

              {previewUrls.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {previewUrls.map((url, idx) => (
                    <div
                      key={url}
                      className={`relative rounded-lg overflow-hidden border-2 ${
                        idx === activePreviewIndex ? 'border-sky-400' : 'border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => void runImageScan(files[idx], idx)}
                        title="Scan this photograph"
                        className="block w-full h-16"
                      >
                        <img
                          src={url}
                          alt={`Evidence thumbnail ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label={`Remove photo ${idx + 1}`}
                        className="absolute top-1 right-1 p-1 bg-black/75 text-white rounded hover:bg-rose-600 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="md:col-span-7">
              {scanning ? (
                <div className="rounded-xl border border-sky-400/25 bg-sky-500/[0.06] p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                    <ScanSearch className="w-4 h-4 text-sky-300" />
                    <span>Analyzing your photograph...</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Once the scan finishes, we will tell you what issue appears in the photo and
                    fill in the complaint title, category, urgency, and description below.
                  </p>
                </div>
              ) : scanError ? (
                <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-5 space-y-3">
                  <div className="flex items-start gap-2.5 text-sm text-rose-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Photo Scan Unavailable</p>
                      <p className="text-xs mt-1 leading-relaxed">{scanError}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRescan}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 whitespace-nowrap"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      Retry Scan
                    </button>
                    <span className="text-xs text-rose-200/80">
                      Or enter issue details manually below and submit.
                    </span>
                  </div>
                </div>
              ) : scanResult ? (
                <div
                  className={`rounded-xl border p-5 space-y-3.5 ${
                    scanResult.detectedIssue
                      ? 'border-emerald-400/35 bg-emerald-500/[0.08]'
                      : 'border-amber-400/35 bg-amber-500/[0.08]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {scanResult.detectedIssue ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                      ) : (
                        <AlertCircle className="w-5 h-5 text-amber-300 shrink-0" />
                      )}
                      <span
                        className={`text-xs font-semibold tracking-wide ${
                          scanResult.detectedIssue ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {scanResult.detectedIssue
                          ? 'Issue Detected · Form Auto-Filled'
                          : 'No Clear Civic Defect Visible'}
                      </span>
                    </div>
                    <span className="text-xs font-mono font-medium text-slate-200 tabular-nums">
                      {Math.round(scanResult.confidence * 100)}% confidence
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-white">
                      {scanResult.title || CATEGORY_LABELS[scanResult.suggestedCategory]}
                    </h3>
                    <p className="text-xs text-slate-300 mt-1">
                      <span className="font-semibold text-white">
                        {CATEGORY_LABELS[scanResult.suggestedCategory]}
                      </span>{' '}
                      · Priority:{' '}
                      <span className="font-semibold text-white">
                        {PRIORITY_LABELS[scanResult.suggestedPriority]}
                      </span>{' '}
                      · Dept{' '}
                      <span className="font-mono font-semibold text-sky-300">
                        {scanResult.suggestedDepartmentCode}
                      </span>
                    </p>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    {scanResult.description}
                  </p>

                  {scanResult.rationale && (
                    <p className="text-xs text-slate-300 leading-relaxed border-t border-slate-700/70 pt-2.5">
                      {scanResult.rationale}
                    </p>
                  )}

                  {scanResult.safetyFlag && (
                    <div className="flex items-start gap-2 text-xs font-semibold text-rose-200 bg-rose-500/15 border border-rose-400/35 rounded-lg p-2.5">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>Potential public safety hazard flagged for expedited review.</span>
                    </div>
                  )}

                  {scanResult.duplicateAssessment.isLikelyDuplicate && (
                    <p className="text-xs font-medium text-amber-200 bg-amber-500/15 border border-amber-400/35 rounded-lg p-2.5">
                      Possible duplicate of{' '}
                      <span className="font-mono font-semibold">
                        {scanResult.duplicateAssessment.duplicateNumber}
                      </span>
                      : {scanResult.duplicateAssessment.reason}
                    </p>
                  )}

                  {scanResult.detectedIssue ? (
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void submitCurrentDraft()}
                        disabled={submitting}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#060D1A] bg-emerald-400 rounded-lg hover:bg-emerald-300 transition-colors disabled:opacity-60 whitespace-nowrap"
                      >
                        {submitting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        File This Complaint Now
                      </button>
                      <span className="text-xs text-slate-300">
                        {locationAddress.trim().length >= BLUEPRINT_LIMITS.ADDRESS_MIN
                          ? 'Ready to file with your confirmed address.'
                          : 'Confirm the street address below, then file.'}
                      </span>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-slate-800 border border-slate-600 rounded-lg hover:bg-slate-700 whitespace-nowrap"
                      >
                        Upload Another Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTitle(formatScannedTitle(scanResult.title, scanResult.suggestedCategory));
                          setDescription(scanResult.description);
                          setCategory(scanResult.suggestedCategory);
                          setPriority(scanResult.suggestedPriority);
                        }}
                        className="text-xs font-semibold text-sky-300 hover:underline whitespace-nowrap"
                      >
                        Copy notes into form anyway
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-700/70 bg-slate-800/40 p-5 text-xs text-slate-300">
                  Photo attached. Select <strong>Re-scan Photo</strong> to detect the issue
                  automatically.
                </div>
              )}
            </div>
          </div>
        )}

        {errors.photos && <p className="text-xs font-medium text-rose-300">{errors.photos}</p>}
      </section>

      {/* STEP 2 & 3 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 command-panel-static rounded-xl p-6 space-y-5">
          <div>
            <p className="text-xs font-semibold text-slate-400 tracking-wide">Step 2</p>
            <h2 className="text-base font-semibold text-white mt-0.5">
              Review or Edit Complaint Details
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Auto-filled after scanning your photo — adjust anything before submitting.
            </p>
          </div>

          <div>
            <label htmlFor="complaint-title" className="block text-xs font-medium text-slate-300 mb-1">
              Issue Title
            </label>
            <input
              id="complaint-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
              placeholder="e.g., Large pothole blocking eastbound lane near Elm St"
              className="w-full rounded-lg px-3.5 py-2 text-sm command-input"
            />
            {errors.title && <p className="text-xs text-rose-300 mt-1">{errors.title}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="complaint-category" className="block text-xs font-medium text-slate-300 mb-1">
                Category
              </label>
              <select
                id="complaint-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ComplaintCategory)}
                className="w-full rounded-lg px-3 py-2 text-sm command-input"
              >
                {CATEGORY_LIST.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              {errors.category && <p className="text-xs text-rose-300 mt-1">{errors.category}</p>}
            </div>

            <div>
              <label htmlFor="complaint-priority" className="block text-xs font-medium text-slate-300 mb-1">
                Perceived Urgency
              </label>
              <select
                id="complaint-priority"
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
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="complaint-description" className="text-xs font-medium text-slate-300">
                Detailed Description
              </label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {description.length}/{BLUEPRINT_LIMITS.DESC_MAX}
              </span>
            </div>
            <textarea
              id="complaint-description"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.DESC_MAX}
              placeholder="Describe exact dimensions, safety impact, landmarks, and how long the issue has existed."
              className="w-full rounded-lg px-3.5 py-2 text-sm command-input"
            />
            {errors.description && (
              <p className="text-xs text-rose-300 mt-1">{errors.description}</p>
            )}
          </div>

          <div className="border-t border-slate-800/80 pt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-slate-200">
                  Text Triage & Duplicate Check
                </p>
                <p className="text-xs text-slate-400">
                  Optional if you edited the text manually or filed without a photo.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunAiTriage}
                disabled={aiLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-200 bg-sky-500/12 border border-sky-400/35 rounded-lg hover:bg-sky-500/20 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ScanSearch className="w-3.5 h-3.5" />
                )}
                Analyze Report
              </button>
            </div>

            {aiError && <p className="text-xs text-rose-300">{aiError}</p>}

            {aiTriage && (
              <div className="bg-[#071122] border border-slate-700/80 rounded-xl p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-300">
                    Recommended:{' '}
                    <span className="font-semibold text-white">
                      {CATEGORY_LABELS[aiTriage.suggestedCategory]}
                    </span>{' '}
                    ·{' '}
                    <span className="font-semibold text-white">
                      {PRIORITY_LABELS[aiTriage.suggestedPriority]}
                    </span>{' '}
                    · Dept{' '}
                    <span className="font-mono font-semibold text-sky-300">
                      {aiTriage.suggestedDepartmentCode}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={applyAiSuggestions}
                    className="text-xs font-semibold text-sky-300 hover:underline whitespace-nowrap"
                  >
                    Apply Recommendations
                  </button>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{aiTriage.rationale}</p>
                {aiTriage.safetyFlag && (
                  <p className="text-xs font-semibold text-rose-300">
                    Safety hazard flagged for expedited review.
                  </p>
                )}
                {aiTriage.duplicateAssessment.isLikelyDuplicate && (
                  <p className="text-xs text-amber-300 font-medium">
                    Possible duplicate of {aiTriage.duplicateAssessment.duplicateNumber}:{' '}
                    {aiTriage.duplicateAssessment.reason}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="command-panel-static rounded-xl p-6 space-y-4">
            <div>
              <p className="text-xs font-semibold text-slate-400 tracking-wide">Step 3</p>
              <h2 className="text-base font-semibold text-white mt-0.5">Pin Location</h2>
            </div>

            <CivicMap
              mode="picker"
              selectedLat={locationLat}
              selectedLng={locationLng}
              heightClass="h-[300px]"
              mapsConfigured={mapsConfigured}
              onPickLocation={({ lat, lng, address }) => {
                setLocationLat(Number(lat.toFixed(6)));
                setLocationLng(Number(lng.toFixed(6)));
                if (address) setLocationAddress(address);
              }}
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="coord-lat" className="block text-xs font-medium text-slate-300 mb-1">
                  Latitude
                </label>
                <input
                  id="coord-lat"
                  type="number"
                  step="any"
                  value={locationLat}
                  onChange={(e) => setLocationLat(Number(e.target.value))}
                  className="w-full rounded-lg px-3 py-1.5 font-mono text-xs tabular-nums command-input"
                />
              </div>
              <div>
                <label htmlFor="coord-lng" className="block text-xs font-medium text-slate-300 mb-1">
                  Longitude
                </label>
                <input
                  id="coord-lng"
                  type="number"
                  step="any"
                  value={locationLng}
                  onChange={(e) => setLocationLng(Number(e.target.value))}
                  className="w-full rounded-lg px-3 py-1.5 font-mono text-xs tabular-nums command-input"
                />
              </div>
            </div>
            {errors.location && <p className="text-xs text-rose-300">{errors.location}</p>}

            <div>
              <label htmlFor="complaint-address" className="block text-xs font-medium text-slate-300 mb-1">
                Street Address or Landmark
              </label>
              <input
                ref={addressInputRef}
                id="complaint-address"
                type="text"
                value={locationAddress}
                onChange={(e) => setLocationAddress(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.ADDRESS_MAX}
                placeholder="e.g., 412 Elmwood Ave, opposite North Bus Stop"
                className={`w-full rounded-lg px-3.5 py-2 text-sm command-input ${
                  errors.locationAddress ? '!border-rose-400 !ring-2 !ring-rose-400/25' : ''
                }`}
              />
              {errors.locationAddress && (
                <p className="text-xs text-rose-300 mt-1">{errors.locationAddress}</p>
              )}
            </div>
          </div>

          <div className="command-panel-static rounded-xl p-6 space-y-3">
            <h3 className="text-sm font-semibold text-white">
              Nearby Reports Within 350m ({nearbyCandidates.length})
            </h3>
            {nearbyCandidates.length === 0 ? (
              <p className="text-xs text-slate-400">
                No existing civic issues recorded within 350 meters of this pin.
              </p>
            ) : (
              <ul className="divide-y divide-slate-800/80">
                {nearbyCandidates.map((c) => (
                  <li key={c.complaintNumber} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono tabular-nums font-medium text-sky-300">
                        {c.complaintNumber}
                      </span>
                      <span className="text-slate-400 tabular-nums">{c.distanceMeters}m away</span>
                    </div>
                    <p className="text-xs font-medium text-slate-100 mt-0.5">{c.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      {CATEGORY_LABELS[c.category]} · {c.status.replace('_', ' ')}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 pt-2">
        <button
          type="submit"
          disabled={submitting || scanning}
          className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-[#060D1A] bg-sky-400 rounded-lg hover:bg-sky-300 transition-colors disabled:opacity-60 whitespace-nowrap"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          Submit Civic Complaint
        </button>
      </div>
    </form>
  );
}
