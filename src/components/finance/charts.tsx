// Chart building blocks (Recharts) in the app theme. Lines use --primary-text (yellow in dark,
// deep gold in light so it keeps 3:1 on white); bars and slices use SERIES_COLORS. Every chart has a text alternative next to it (legend list).
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ASSET_CLASS_LABEL, SERIES_COLORS, formatEur, formatShortDate, valuesHidden } from "@/lib/format";
import { cn } from "@/lib/utils";
import { intlLocale, t } from "@/i18n";
import { displayName } from "@/lib/seed-names";

// Axis ticks give the scale away, so they go blank while amounts are hidden.
// Thousands keep one decimal (26.5k), so close ticks never read the same ("27k, 27k").
const axisMoney = (v: number) => {
  if (valuesHidden()) return "";
  const k = Math.abs(v) >= 1000;
  return new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: k ? 1 : 0 }).format(k ? v / 1000 : v) + (k ? "k" : "");
};

export function NetWorthChart({ data, height = 220 }: { data: { date: string; total: number }[]; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={t("chart.netWorthLabel")}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="nw-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--chart-1))" stopOpacity={0.22} />
              <stop offset="100%" stopColor="hsl(var(--chart-1))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={formatShortDate} minTickGap={32} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={axisMoney} width={44} tickLine={false} axisLine={false} domain={["auto", "auto"]} />
          <Tooltip formatter={(v: number) => [formatEur(v), t("common.total")]} labelFormatter={(l) => formatShortDate(l)} />
          <Area type="monotone" dataKey="total" stroke="hsl(var(--chart-1))" strokeWidth={2.5} fill="url(#nw-fill)" isAnimationActive={false}
            activeDot={{ r: 5, fill: "hsl(var(--chart-1))", stroke: "hsl(var(--card))", strokeWidth: 3 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Sparkline({ data, up }: { data: { close: number }[]; up?: boolean }) {
  if (data.length < 2) return <span className="text-xs text-muted-foreground">{t("common.noHistory")}</span>;
  return (
    <div className="h-10 w-28" aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <YAxis hide domain={["auto", "auto"]} />
          <Area type="monotone" dataKey="close" stroke={up === false ? "hsl(var(--destructive))" : "hsl(var(--success))"} fill="transparent" strokeWidth={2} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Donut + legend list (the list doubles as the accessible text version). */
export function Breakdown({ data, labels = ASSET_CLASS_LABEL, total, stack }: { data: Record<string, number>; labels?: Record<string, string>; total?: number; stack?: boolean }) {
  const rows = Object.entries(data ?? {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const sum = total ?? rows.reduce((s, [, v]) => s + v, 0);
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">{t("chart.noBreakdown")}</p>;
  return (
    <div className={cn("flex flex-col items-center gap-4", !stack && "sm:flex-row sm:items-center")}>
      <div className="h-40 w-40 shrink-0" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={rows.map(([k, v]) => ({ name: labels[k] ?? displayName(k), value: v }))} dataKey="value" innerRadius={48} outerRadius={72} paddingAngle={1} stroke="hsl(var(--card))" isAnimationActive={false}>
              {rows.map((_, i) => <Cell key={i} fill={SERIES_COLORS[i % SERIES_COLORS.length]} />)}
            </Pie>
            <Tooltip formatter={(v: number) => formatEur(v)} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {rows.map(([k, v], i) => (
          <li key={k} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{labels[k] ?? displayName(k)}</span>
            <span className="stat-number w-10 shrink-0 text-right text-muted-foreground">{sum ? `${Math.round((v / sum) * 100)}%` : ""}</span>
            <span className="stat-number shrink-0 text-right">{formatEur(v)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function IncomeExpenseBars({ data, height = 200 }: { data: { period: string; income_eur: number; expenses_eur: number }[]; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={t("chart.incomeExpensesLabel")}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="period" tickFormatter={(p: string) => p.slice(5) + "." + p.slice(2, 4)} tickLine={false} axisLine={false} />
          <YAxis tickFormatter={axisMoney} width={44} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v: number, n: string) => [formatEur(v), n === "income_eur" ? t("common.income") : t("common.expenses")]} />
          <Bar dataKey="income_eur" fill="hsl(var(--success))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="expenses_eur" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleBars({ data, height = 180, label }: { data: { label: string; value: number }[]; height?: number; label: string }) {
  return (
    <div style={{ height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis tickFormatter={axisMoney} width={44} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v: number) => formatEur(v)} />
          <Bar dataKey="value" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
