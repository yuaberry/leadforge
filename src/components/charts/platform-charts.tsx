"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { monthLabel } from "@/server/services/goals";

/** Cores por plataforma — consistentes com os cards da página. */
const PLATFORM_COLORS: Record<string, string> = {
  kiwify: "hsl(84 81% 60%)",
  kirvano: "hsl(262 83% 72%)",
  hotmart: "hsl(29 92% 64%)",
  eduzz: "hsl(199 89% 62%)",
  braip: "hsl(43 96% 60%)",
  monetizze: "hsl(174 62% 55%)",
  custom: "hsl(215 20% 65%)",
};

function seriesName(platform: string): string {
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

/**
 * Receita mensal por plataforma — uma série (barras) por checkout conectada.
 * Client component (recharts exige DOM).
 */
export function PlatformRevenueChart({
  data,
}: {
  data: { month: string; [platform: string]: string | number | null }[];
}) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Sem vendas pagas nos últimos 6 meses.
      </p>
    );
  }

  const platforms = [
    ...new Set(data.flatMap((row) => Object.keys(row).filter((k) => k !== "month"))),
  ];
  const chartData = data.map((row) => ({ ...row, label: monthLabel(row.month) }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(222 30% 16%)" vertical={false} />
          <XAxis
            dataKey="label"
            stroke="hsl(218 15% 65%)"
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            stroke="hsl(218 15% 65%)"
            fontSize={11}
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(value: number) => `${Math.round(value / 1000)}k`}
          />
          <Tooltip
            cursor={{ fill: "hsl(222 40% 12% / 0.4)" }}
            contentStyle={{
              backgroundColor: "hsl(224 40% 7%)",
              border: "1px solid hsl(222 30% 16%)",
              borderRadius: 8,
              fontSize: 12,
            }}
            labelStyle={{ color: "hsl(210 40% 98%)" }}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          {platforms.map((platform) => (
            <Bar
              key={platform}
              dataKey={platform}
              name={seriesName(platform)}
              fill={PLATFORM_COLORS[platform] ?? "hsl(217 91% 60%)"}
              radius={[4, 4, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
