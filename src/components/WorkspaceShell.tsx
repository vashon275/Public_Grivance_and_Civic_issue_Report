import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { UserRole } from '../types/civic';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface WorkspaceShellProps {
  mode: 'live' | 'sandbox';
  activeRole: UserRole;
  userName: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  onExitToHome: () => void;
  onSignOut?: () => void;
  onSwitchSandboxRole?: (role: UserRole) => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}

export function WorkspaceShell({
  mode,
  activeRole,
  userName,
  navItems,
  activeTab,
  onSelectTab,
  onExitToHome,
  onSignOut,
  onSwitchSandboxRole,
  headerAction,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Dashboard';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#071020]/95 backdrop-blur-xl text-slate-100 border-r border-slate-800/80">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/70">
        <button
          type="button"
          onClick={onExitToHome}
          className="text-base font-bold tracking-tight text-white hover:text-sky-300 transition-colors whitespace-nowrap font-[var(--font-display)]"
        >
          CivicConnect
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/80"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {mode === 'sandbox' && onSwitchSandboxRole && (
        <div className="px-4 py-4 border-b border-slate-800/70">
          <p className="text-[11px] font-medium text-amber-300/90 mb-2">Sandbox Role Preview</p>
          <div className="grid grid-cols-3 gap-1 bg-[#0D1A30] border border-slate-800/90 p-1 rounded-lg">
            {(['citizen', 'admin', 'officer'] as UserRole[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => {
                  onSwitchSandboxRole(role);
                  setMobileMenuOpen(false);
                }}
                className={`py-1.5 text-[11px] font-semibold rounded-md capitalize transition-colors whitespace-nowrap ${
                  activeRole === role
                    ? 'bg-sky-400 text-[#060D1A]'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                {role}
              </button>
            ))}
          </div>
        </div>
      )}

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap border ${
                active
                  ? 'bg-sky-500/14 text-sky-200 border-sky-400/35 shadow-[0_0_20px_-8px_rgba(56,189,248,0.55)]'
                  : 'border-transparent text-slate-300 hover:bg-slate-800/60 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0 truncate">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="font-mono text-[11px] tabular-nums bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-1.5 py-0.5 rounded">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/70 space-y-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white truncate">{userName}</p>
          <p className="text-[11px] text-slate-400 capitalize">
            {activeRole} · {mode === 'sandbox' ? 'Demo Sandbox' : 'Live Account'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitToHome}
            className="flex-1 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/70 border border-slate-700/70 rounded-lg hover:bg-slate-700/70 hover:text-white transition-colors whitespace-nowrap"
          >
            Home
          </button>
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sign out"
              className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800/70 border border-slate-700/70 rounded-lg hover:bg-rose-600/80 hover:border-rose-500/60 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen command-canvas text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 h-full shrink-0 relative z-10">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        {mode === 'sandbox' && (
          <div className="bg-amber-500/10 border-b border-amber-400/20 px-4 sm:px-6 py-2 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="font-semibold text-amber-100">Isolated Demo Sandbox</strong> —
              Showing sample civic records strictly in memory. Nothing here writes to the live
              database.
            </span>
          </div>
        )}

        <header className="h-16 bg-[#060D1A]/80 backdrop-blur-xl border-b border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-slate-800/80 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-400 truncate">
                {mode === 'sandbox' ? 'Demo Sandbox' : 'CivicConnect Live'} /{' '}
                <span className="capitalize text-sky-300/90">{activeRole}</span>
              </p>
              <h1 className="text-base font-semibold text-white tracking-wide truncate leading-tight">
                {currentNavLabel}
              </h1>
            </div>
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
