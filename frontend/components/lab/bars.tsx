"use client";

import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export interface BarItem {
  label: string;
  count: number;
  muted?: boolean;
}

/** Горизонтальные столбцы одного цвета. Те же числа всегда есть рядом в таблице. */
export function Bars({
  items,
  title,
  countLabel,
  max,
}: {
  items: BarItem[];
  title: string;
  countLabel: string;
  /** Конец шкалы, если он известен заранее, например 100 для процентов. */
  max?: number;
}) {
  const data = items.map((item) => ({ ...item, fill: item.muted ? "var(--muted-foreground)" : "var(--primary)" }));
  const longest = Math.max(...items.map((item) => item.label.length), 4);
  return (
    <figure className="grid gap-2">
      <figcaption className="font-medium">{title}</figcaption>
      <ResponsiveContainer width="100%" height={items.length * 30 + 10}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 48, top: 0, bottom: 0 }} barCategoryGap={6}>
          <XAxis type="number" hide domain={[0, max ?? "dataMax"]} />
          <YAxis
            type="category"
            dataKey="label"
            width={Math.min(longest * 9 + 12, 170)}
            tickLine={false}
            axisLine={false}
            interval={0}
            tick={{ fontSize: 15, fill: "var(--foreground)" }}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            formatter={(value) => [String(value), countLabel]}
            itemStyle={{ color: "var(--foreground)" }}
          />
          <Bar minPointSize={1} dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fill="var(--foreground)" fontSize={14} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
