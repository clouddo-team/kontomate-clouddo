// Cash flow as a Sankey diagram (Dashboard): income categories on the left flow into one "cash flow" node,
// which flows out to the expense categories and what was left (surplus) on the right. When more went out than
// came in, the difference comes in on the left as "from savings". On phones (narrower than MIN_WIDTH) it has two
// columns: all money in as one bar on the left flowing straight into the categories, labelled on the right, with
// the income sources listed under it. Plain SVG, no chart library; colours are the chart tokens. The lists under
// the chart are the text alternative.
import { useEffect, useMemo, useRef, useState } from "react";
import { formatEur, SERIES_COLORS } from "@/lib/format";
import { displayName } from "@/lib/seed-names";
import { t } from "@/i18n";

export interface CashflowData {
  from: string;
  to: string;
  income_eur: number;
  expenses_eur: number;
  net_eur: number;
  income: { name: string | null; eur: number }[];
  expenses: { name: string | null; eur: number }[];
}

interface Node { key: string; label: string; value: number; color: string }
interface Placed extends Node { y: number; h: number }

const INCOME = "hsl(var(--success))";
const LOSS = "hsl(var(--destructive))";
const NODE_W = 12;
const GAP = 10;
const LABEL_MIN_GAP = 34;
const MIN_WIDTH = 560;

const nameOf = (name: string | null) =>
  name === "__other" ? t("cashflow.other") : name ? displayName(name) : t("cashflow.uncategorised");

/** Stacks nodes top-down with GAP between them, centred in the height; every node at least 2px. */
function stack(nodes: Node[], k: number, height: number): Placed[] {
  const total = nodes.reduce((s, n) => s + Math.max(2, n.value * k), 0) + GAP * Math.max(0, nodes.length - 1);
  let y = (height - total) / 2;
  return nodes.map((n) => {
    const h = Math.max(2, n.value * k);
    const p = { ...n, y, h };
    y += h + GAP;
    return p;
  });
}

/** Label centres: at the node's middle, pushed apart so two labels never overlap, kept inside the chart. */
function labelYs(nodes: Placed[], height: number): number[] {
  const ys = nodes.map((n) => n.y + n.h / 2);
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + LABEL_MIN_GAP);
  const overflow = ys.length ? ys[ys.length - 1] - (height - 14) : 0;
  if (overflow > 0) for (let i = 0; i < ys.length; i++) ys[i] -= overflow;
  for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], 14 + i * LABEL_MIN_GAP);
  return ys;
}

/** A band between two vertical segments, curved in the middle. */
const band = (x0: number, y0: number, x1: number, y1: number, h: number) => {
  const xm = (x0 + x1) / 2;
  return `M${x0},${y0} C${xm},${y0} ${xm},${y1} ${x1},${y1} L${x1},${y1 + h} C${xm},${y1 + h} ${xm},${y0 + h} ${x0},${y0 + h} Z`;
};

export function CashflowSankey({ data }: { data: CashflowData }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { left, right } = useMemo(() => {
    const left: Node[] = data.income.map((r, i) => ({ key: `in-${i}`, label: nameOf(r.name), value: r.eur, color: INCOME }));
    const right: Node[] = data.expenses.map((r, i) => ({ key: `out-${i}`, label: nameOf(r.name), value: r.eur, color: SERIES_COLORS[i % SERIES_COLORS.length] }));
    if (data.net_eur > 0) right.push({ key: "surplus", label: t("cashflow.surplus"), value: data.net_eur, color: INCOME });
    if (data.net_eur < 0) left.push({ key: "savings", label: t("cashflow.fromSavings"), value: -data.net_eur, color: LOSS });
    return { left, right };
  }, [data]);

  const total = Math.max(data.income_eur, data.expenses_eur);
  const rows = Math.max(left.length, right.length);
  const height = Math.max(300, rows * (LABEL_MIN_GAP + 4));
  const wide = width >= MIN_WIDTH;

  let chart = null;
  if (!wide && width > 0 && total > 0) {
    // Phones: money in (one bar, its sources stacked) → the categories, labels to the right of their nodes.
    const labelW = Math.min(170, Math.round(width * 0.48));
    const xR = width - labelW - NODE_W;
    const h = Math.max(260, right.length * (LABEL_MIN_GAP + 4));
    const usable = h - 8;
    const k = (usable - GAP * Math.max(0, right.length - 1)) / total;
    const R = stack(right, k, h);
    const rYs = labelYs(R, h);
    const inH = total * k;
    const inTop = (h - inH) / 2;
    const maxChars = Math.max(8, Math.floor((labelW - 8) / 7.2));
    const cut = (v: string) => (v.length > maxChars ? `${v.slice(0, maxChars - 1)}…` : v);
    let segY = inTop;
    let outY = inTop;
    chart = (
      <svg width={width} height={h} role="img" aria-label={t("cashflow.chartLabel", { income: formatEur(data.income_eur), expenses: formatEur(data.expenses_eur) })}>
        {R.map((n) => {
          const bh = n.value * k;
          const d = band(NODE_W, outY, xR, n.y, bh);
          outY += bh;
          return <path key={`m-${n.key}`} d={d} fill={n.color} opacity={0.18}><title>{`${n.label}: ${formatEur(n.value)}`}</title></path>;
        })}
        {left.map((n, i) => {
          const sh = n.value * k;
          const y = segY;
          segY += sh;
          return <rect key={n.key} x={0} y={y} width={NODE_W} height={Math.max(1, sh - (i < left.length - 1 ? 1 : 0))} fill={n.color} opacity={n.color === INCOME ? 1 - Math.min(i, 4) * 0.15 : 1} />;
        })}
        {R.map((n) => <rect key={n.key} x={xR} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.color} />)}
        {R.map((n, i) => (
          <text key={`mt-${n.key}`} x={xR + NODE_W + 6} y={rYs[i]} className="fill-foreground text-[12px]">
            <tspan x={xR + NODE_W + 6} dy="-0.2em" fontWeight={500}>{cut(n.label)}</tspan>
            <tspan x={xR + NODE_W + 6} dy="1.25em" className="fill-muted-foreground label-mono text-[11px]">{formatEur(n.value)}</tspan>
          </text>
        ))}
      </svg>
    );
  }
  if (wide && total > 0) {
    const pad = 4;
    const usable = height - 2 * pad;
    const k = Math.min(
      (usable - GAP * Math.max(0, left.length - 1)) / total,
      (usable - GAP * Math.max(0, right.length - 1)) / total,
    );
    const L = stack(left, k, height);
    const R = stack(right, k, height);
    const midH = total * k;
    const midY = (height - midH) / 2;
    const xL = 0;
    const xM = Math.round(width / 2 - NODE_W / 2);
    const xR = width - NODE_W;
    const lYs = labelYs(L, height);
    const rYs = labelYs(R, height);
    let inY = midY;
    let outY = midY;
    chart = (
      <svg width={width} height={height} role="img" aria-label={t("cashflow.chartLabel", { income: formatEur(data.income_eur), expenses: formatEur(data.expenses_eur) })}>
        {L.map((n) => {
          const h = n.value * k;
          const d = band(xL + NODE_W, n.y, xM, inY, h);
          inY += h;
          return <path key={`l-${n.key}`} d={d} fill={n.color} opacity={0.16}><title>{`${n.label}: ${formatEur(n.value)}`}</title></path>;
        })}
        {R.map((n) => {
          const h = n.value * k;
          const d = band(xM + NODE_W, outY, xR, n.y, h);
          outY += h;
          return <path key={`r-${n.key}`} d={d} fill={n.color} opacity={0.16}><title>{`${n.label}: ${formatEur(n.value)}`}</title></path>;
        })}
        {L.map((n) => <rect key={n.key} x={xL} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.color} />)}
        {R.map((n) => <rect key={n.key} x={xR} y={n.y} width={NODE_W} height={n.h} rx={2} fill={n.color} />)}
        <rect x={xM} y={midY} width={NODE_W} height={midH} rx={2} fill={INCOME} />
        {L.map((n, i) => (
          <text key={`lt-${n.key}`} x={xL + NODE_W + 8} y={lYs[i]} className="fill-foreground text-[12px]">
            <tspan x={xL + NODE_W + 8} dy="-0.2em" fontWeight={500}>{n.label}</tspan>
            <tspan x={xL + NODE_W + 8} dy="1.25em" className="fill-muted-foreground label-mono text-[11px]">{formatEur(n.value)}</tspan>
          </text>
        ))}
        <text x={xM + NODE_W + 8} y={height / 2} className="fill-foreground text-[12px]">
          <tspan x={xM + NODE_W + 8} dy="-0.2em" fontWeight={600}>{t("cashflow.node")}</tspan>
          <tspan x={xM + NODE_W + 8} dy="1.25em" className="fill-muted-foreground label-mono text-[11px]">{formatEur(data.income_eur)}</tspan>
        </text>
        {R.map((n, i) => (
          <text key={`rt-${n.key}`} x={xR - 8} y={rYs[i]} textAnchor="end" className="fill-foreground text-[12px]">
            <tspan x={xR - 8} dy="-0.2em" fontWeight={500}>{n.label}</tspan>
            <tspan x={xR - 8} dy="1.25em" className="fill-muted-foreground label-mono text-[11px]">{formatEur(n.value)}</tspan>
          </text>
        ))}
      </svg>
    );
  }

  return (
    <div className="space-y-4">
      <div ref={box} className="w-full">{chart}</div>
      {/* The text alternative. On phones the income sources stay visible (the chart shows only their total). */}
      <div className={wide ? "sr-only" : undefined}>
        <FlowList title={t("cashflow.in")} total={data.income_eur} items={left} />
      </div>
      <div className="sr-only">
        <FlowList title={t("cashflow.out")} total={data.expenses_eur} items={right} />
      </div>
    </div>
  );
}

function FlowList({ title, total, items }: { title: string; total: number; items: Node[] }) {
  return (
    <div>
      <p className="mb-2 flex justify-between text-sm font-medium"><span>{title}</span><span className="stat-number">{formatEur(total)}</span></p>
      <ul className="space-y-1.5 text-sm">
        {items.map((n) => (
          <li key={n.key} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: n.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{n.label}</span>
            <span className="stat-number text-muted-foreground">{formatEur(n.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
