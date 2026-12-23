import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Complaint } from '../types/civic';
import { computeDashboardMetrics } from '../utils/civicLogic';

const STATUS_COLORS: Record<string, string> = {
  submitted: '#F43F5E',
  verified: '#F59E0B',
  assigned: '#818CF8',
  in_progress: '#38BDF8',
  resolved: '#10B981',
  rejected: '#64748B',
};

const PRIORITY_COLORS: Record<string, string> = {
  low: '#64748B',
  medium: '#38BDF8',
  high: '#F59E0B',
  critical: '#F43F5E',
};

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(6, 13, 26, 0.96)',
  border: '1px solid rgba(56, 189, 248, 0.35)',
  borderRadius: '10px',
  color: '#F1F5F9',
  fontSize: '12px',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
};

export function AnalyticsView({ complaints }: { complaints: Complaint[] }) {
  const metrics = computeDashboardMetrics(complaints);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="command-panel rounded-xl p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-white tracking-wide">
                Complaints by Category
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Volume distribution across all seven municipal reporting categories
              </p>
            </div>
            <span className="font-mono text-xs text-sky-300 tabular-nums whitespace-nowrap shrink-0">
              {metrics.total} total
            </span>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.byCategory}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 16, bottom: 4 }}
              >
                <defs>
                  <linearGradient id="cmdCategoryGrad" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#0284C7" stopOpacity={0.95} />
                    <stop offset="65%" stopColor="#38BDF8" stopOpacity={1} />
                    <stop offset="100%" stopColor="#10B981" stopOpacity={1} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(148, 163, 184, 0.12)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#94A3B8', fontSize: 12 }}
                  axisLine={{ stroke: 'rgba(148, 163, 184, 0.2)' }}
                  tickLine={false}
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={144}
                  tick={{ fill: '#CBD5E1', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                  contentStyle={TOOLTIP_STYLE}
                  itemStyle={{ color: '#38BDF8' }}
                  labelStyle={{ color: '#F8FAFC', fontWeight: 600, marginBottom: '2px' }}
                />
                <Bar
                  dataKey="count"
                  fill="url(#cmdCategoryGrad)"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={20}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="command-panel rounded-xl p-6">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-white tracking-wide">
                Complaints by Status
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Lifecycle breakdown from intake submission through verified closure
              </p>
            </div>
            <span className="font-mono text-xs text-emerald-300 tabular-nums whitespace-nowrap shrink-0">
              {metrics.resolved} closed
            </span>
          </div>
          <div className="relative h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={metrics.byStatus.filter((s) => s.count > 0)}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={3}
                  stroke="rgba(6, 13, 26, 0.9)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {metrics.byStatus
                    .filter((s) => s.count > 0)
                    .map((entry) => (
                      <Cell key={entry.key} fill={STATUS_COLORS[entry.key] || '#38BDF8'} />
                    ))}
                </Pie>
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  itemStyle={{ color: '#E2E8F0' }}
                  labelStyle={{ color: '#F8FAFC', fontWeight: 600 }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-bold text-white tabular-nums leading-none">
                {metrics.resolutionRate}%
              </span>
              <span className="text-[11px] text-slate-400 mt-1">Resolved</span>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5 pt-3 border-t border-slate-800/80 text-xs">
            {metrics.byStatus.map((s) => (
              <div key={s.key} className="flex items-center justify-between gap-2">
                <span className="text-slate-300 flex items-center gap-1.5 min-w-0 truncate">
                  <span
                    className="w-2 h-2 rounded-sm shrink-0"
                    style={{ backgroundColor: STATUS_COLORS[s.key] }}
                  />
                  <span className="truncate">{s.name}</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-white">{s.count}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="command-panel rounded-xl p-6">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white tracking-wide">
              Complaints by Priority
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Urgency tiers used to schedule field crews and enforce SLA targets
            </p>
          </div>
          <span className="font-mono text-xs text-rose-300 tabular-nums whitespace-nowrap shrink-0">
            {metrics.criticalOpen} critical open
          </span>
        </div>
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={metrics.byPriority} margin={{ top: 8, right: 20, left: 0, bottom: 4 }}>
              <defs>
                {Object.entries(PRIORITY_COLORS).map(([key, color]) => (
                  <linearGradient key={key} id={`cmdPri-${key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={1} />
                    <stop offset="100%" stopColor={color} stopOpacity={0.35} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.12)"
                vertical={false}
              />
              <XAxis
                dataKey="name"
                tick={{ fill: '#CBD5E1', fontSize: 12 }}
                axisLine={{ stroke: 'rgba(148, 163, 184, 0.2)' }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: '#94A3B8', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(56, 189, 248, 0.08)' }}
                contentStyle={TOOLTIP_STYLE}
                itemStyle={{ color: '#F1F5F9' }}
                labelStyle={{ color: '#F8FAFC', fontWeight: 600 }}
              />
              <Bar
                dataKey="count"
                radius={[6, 6, 0, 0]}
                maxBarSize={64}
                isAnimationActive={false}
              >
                {metrics.byPriority.map((entry) => (
                  <Cell
                    key={entry.key}
                    fill={`url(#cmdPri-${entry.key})`}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
