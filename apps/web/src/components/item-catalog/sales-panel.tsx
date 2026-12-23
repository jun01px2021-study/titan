"use client";

import type { ItemSales } from "@hype/contracts/item-sales";

import { LineChart } from "@/components/servers/sparkline-chart";
import { formatDayUtc } from "@/lib/format";

import { PANEL, PANEL_TITLE } from "./panel";

/** Copies the shop sold per day; nothing when no day of the chart has a sale. */
export function SalesPanel({ shop }: { shop: NonNullable<ItemSales["shop"]> }) {
	if (shop.days.length < 2 || shop.days.every(({ sold }) => sold === 0)) {
		return null;
	}
	return (
		<section aria-labelledby="item-sales" className={PANEL}>
			<h2 className={PANEL_TITLE} id="item-sales">
				Shop sales per day
			</h2>
			<LineChart
				className="mt-3"
				height={120}
				points={shop.days.map(({ day, sold }) => ({
					label: formatDayUtc(day),
					value: sold,
				}))}
				unit="sales"
			/>
		</section>
	);
}
