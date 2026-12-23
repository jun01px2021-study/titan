import type { HireSplit } from "@hype/contracts/hire-rules";
import type { ReactNode } from "react";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { countLabel } from "@/lib/format";

import { fullSplit } from "./hire-model";

const RULES = [
	"The clock runs only while you are both on the Idle server, on opposite teams, with the target in place.",
	"Every full minute worked is paid. The rest goes back to the hirer, without a fee.",
	"Left, wrong team or out of place: 5 minutes to come back. Map change or restart: 15 minutes. Then the job ends.",
	"Kills on a hired target pay nothing.",
	"Gems a target earns are gems from another player: for spending here, not for withdrawing. Refunded gems go back as they were.",
] as const;

function Row({ children, label }: { children: ReactNode; label: string }) {
	return (
		<div className="flex items-center justify-between gap-3">
			<dt className="text-muted-foreground">{label}</dt>
			<dd className="font-medium tabular-nums">{children}</dd>
		</div>
	);
}

/** The price, the fee and the rules both players say yes to. */
export function DealSummary({
	feePercent,
	minutes,
	pricePerMinute,
}: {
	feePercent: number;
	minutes: number;
	pricePerMinute: number;
}) {
	const split = fullSplit({ feePercent, minutes, pricePerMinute });
	return (
		<div className="space-y-3 text-left text-sm">
			<dl className="space-y-1.5 rounded-xl bg-muted/50 p-3">
				<Row label="Time">{countLabel(minutes, "minute")}</Row>
				<Row label="Price per minute">
					<CurrencyAmount amount={pricePerMinute} currency="gems" />
				</Row>
				<Row label="The hirer pays">
					<CurrencyAmount amount={split.grossGems} currency="gems" />
				</Row>
				<Row label={`Fee (${feePercent}%), out of that`}>
					<CurrencyAmount amount={split.feeGems} currency="gems" />
				</Row>
				<Row label="The target gets">
					<CurrencyAmount amount={split.paidGems} currency="gems" />
				</Row>
			</dl>
			<ul className="list-disc space-y-1 pl-4 text-muted-foreground text-xs">
				{RULES.map((rule) => (
					<li key={rule}>{rule}</li>
				))}
			</ul>
		</div>
	);
}

/** What ending now would do with the gems. */
export function EndSummary({ split }: { split: HireSplit }) {
	return (
		<dl className="space-y-1.5 rounded-xl bg-muted/50 p-3 text-left text-sm">
			<Row label="Worked">{countLabel(split.workedMinutes, "full minute")}</Row>
			<Row label="To the target">
				<CurrencyAmount amount={split.paidGems} currency="gems" />
			</Row>
			<Row label="Fee">
				<CurrencyAmount amount={split.feeGems} currency="gems" />
			</Row>
			<Row label="Back to the hirer">
				<CurrencyAmount amount={split.refundedGems} currency="gems" />
			</Row>
		</dl>
	);
}
