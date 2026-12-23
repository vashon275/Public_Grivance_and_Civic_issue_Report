import { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';

interface LandingViewProps {
  isSignedIn: boolean;
  authLoading: boolean;
  onSignIn: () => void;
  onOpenSandbox: () => void;
  onOpenLivePortal: () => void;
  onOpenPhotoUpload: () => void;
}

export function LandingView({
  isSignedIn,
  authLoading,
  onSignIn,
  onOpenSandbox,
  onOpenLivePortal,
  onOpenPhotoUpload,
}: LandingViewProps) {
  const [heroImgError, setHeroImgError] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Three-zone Top Bar Contract */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#0F2342] whitespace-nowrap shrink-0 font-[var(--font-display)]"
          >
            CivicConnect
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workflows" className="hover:text-[#0F2342] transition-colors whitespace-nowrap shrink-0">
              Workflows
            </a>
            <button
              type="button"
              onClick={onOpenSandbox}
              className="hover:text-[#0F2342] transition-colors whitespace-nowrap shrink-0"
            >
              Demo Sandbox
            </button>
            <button
              type="button"
              onClick={isSignedIn ? onOpenLivePortal : onSignIn}
              className="hover:text-[#0F2342] transition-colors whitespace-nowrap shrink-0"
            >
              Citizen Portal
            </button>
            <button
              type="button"
              onClick={onOpenSandbox}
              className="hover:text-[#0F2342] transition-colors whitespace-nowrap shrink-0"
            >
              Staff Portals
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onOpenLivePortal}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2342] rounded-lg hover:bg-[#16325C] transition-colors whitespace-nowrap shrink-0"
              >
                Open Portal
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={authLoading}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0F2342] rounded-lg hover:bg-[#16325C] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                Sign In with Google
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Split Hero Section */}
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold text-emerald-700 tracking-wide mb-3">
                Municipal Grievance & Infrastructure Reporting
              </p>
              <h1 className="text-4xl lg:text-[46px] font-bold tracking-tight text-[#0F2342] leading-[1.12] [text-wrap:balance]">
                Report local issues. Track every repair from intake to resolution.
              </h1>
              <p className="text-base text-slate-600 leading-relaxed mt-5 max-w-xl">
                CivicConnect connects residents, dispatch administrators, and municipal field
                officers inside one transparent workflow with GPS pin mapping, AI-assisted triage,
                and verified resolution records.
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-8">
                <button
                  type="button"
                  onClick={onOpenPhotoUpload}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 transition-colors whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Upload Photo & Report
                </button>
                <button
                  type="button"
                  onClick={onOpenSandbox}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2342] rounded-lg hover:bg-[#16325C] transition-colors whitespace-nowrap"
                >
                  Open Demo Sandbox
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={isSignedIn ? onOpenLivePortal : onSignIn}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#0F2342] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  {isSignedIn ? 'Go to Live Portal' : 'Sign In for Live Filing'}
                </button>
              </div>
              <p className="text-xs text-slate-500 mt-4">
                Sample data is strictly isolated inside the Demo Sandbox and never mixed into live
                municipal collections.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-[340px] lg:h-full lg:min-h-[420px] rounded-xl overflow-hidden border border-slate-200 bg-slate-200">
                {heroImgError ? (
                  <div className="w-full h-full bg-gradient-to-br from-[#0F2342] via-[#16325C] to-emerald-900 flex items-center justify-center p-8 text-white">
                    <div className="text-center">
                      <Building2 className="w-10 h-10 mx-auto mb-3 text-emerald-300" />
                      <p className="font-semibold text-lg">CivicConnect Municipal Operations</p>
                    </div>
                  </div>
                ) : (
                  <img
                    src="/src/assets/images/civic_hero_plaza_1797987830613.jpg"
                    alt="Modern clean municipal civic plaza and tree-lined city avenue"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>

          {/* 4-column workflow strip directly below split hero */}
          <div
            id="workflows"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-12 pt-10 border-t border-slate-200"
          >
            <div>
              <MapPin className="w-5 h-5 text-[#1D4ED8] mb-3" />
              <h2 className="text-sm font-semibold text-slate-900">01. GPS Pin & Evidence</h2>
              <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                Drop a pin on Google Maps, capture browser GPS coordinates, and attach issue
                photographs with automatic tracking IDs.
              </p>
            </div>
            <div>
              <SlidersHorizontal className="w-5 h-5 text-[#1D4ED8] mb-3" />
              <h2 className="text-sm font-semibold text-slate-900">02. AI Triage & Deduplication</h2>
              <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                Server-side Gemini analysis suggests category, urgency, department routing, and
                flags nearby duplicate complaints.
              </p>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-[#0F2342] mb-3" />
              <h2 className="text-sm font-semibold text-slate-900">03. Role-Gated Dispatch</h2>
              <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                Administrators verify reports, assign departments and field officers, and monitor
                live analytics across the city.
              </p>
            </div>
            <div>
              <CheckCircle2 className="w-5 h-5 text-emerald-700 mb-3" />
              <h2 className="text-sm font-semibold text-slate-900">04. Verified Resolution</h2>
              <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                Assigned officers update progress, upload completion photographs, and notify the
                reporting citizen automatically.
              </p>
            </div>
          </div>
        </section>

        {/* Role Overview Band */}
        <section className="bg-white border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-[#0F2342]">For Citizens</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                File road, water, sanitation, drainage, footpath, and lighting issues with sequential
                tracking numbers like CC-2026-000001 and real-time status notifications.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-[#0F2342]">For Administrators</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Verify incoming reports, assign teams, review interactive category and status charts,
                explore issue clusters on the map, and govern user roles safely.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="text-base font-semibold text-[#0F2342]">For Department Officers</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Work through assigned field queues, view exact site pins, move work orders from in
                progress to resolved, and attach before-and-after proof.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0F2342] text-slate-300 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs">
          <span>CivicConnect Municipal Grievance Portal</span>
          <span className="text-slate-400">
            Role-based access · PII isolation · Live Google Maps & AI-assisted triage
          </span>
        </div>
      </footer>
    </div>
  );
}
