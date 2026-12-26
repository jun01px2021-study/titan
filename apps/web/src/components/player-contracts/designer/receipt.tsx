// The designer's receipt: the reward and the bonuses x completions = pool,
// + fee, = total and the balance after. A line that breaks a rule turns to the
// warning tone and says why in plain words.
import { cn } from "@hype/ui/lib/utils";
import { TriangleAlertIcon } from "lucide-react";

import { CurrencyText, withCurrency } from "@/components/core/currency-amount";

import type { ReceiptLine } from "./cost";

const STRONG = new Set(["Pool (escrow)", "Total"]);

export function Receipt({ lines }: { lines: ReceiptLine[] }) {
	return (
		<section aria-label="Cost" className="rounded-xl bg-card p-4">
			<h2 className="mb-2 font-semibold text-sm">What you pay</h2>
			<dl className="space-y-1">
				{lines.map((line) => (
					<div
						className={cn(
							"grid grid-cols-[1fr_auto] items-baseline gap-x-3 rounded-md px-2 py-1.5 text-sm",
							line.problem && "bg-warning/15",
							STRONG.has(line.label) && !line.problem && "bg-muted/60"
						)}
						key={line.label}
					>
						<dt
							className={cn(
								"text-muted-foreground",
								STRONG.has(line.label) && "font-medium text-foreground"
							)}
						>
							<CurrencyText>{line.label}</CurrencyText>
						</dt>
						<dd
							className={cn(
								"text-right tabular-nums",
								STRONG.has(line.label) && "font-semibold",
								line.problem && "text-warning"
							)}
						>
							<CurrencyText>{line.value}</CurrencyText>
						</dd>
						{line.problem ? (
							<dd className="col-span-2 mt-0.5 flex items-center gap-1 text-warning text-xs">
								<TriangleAlertIcon className="size-3 shrink-0" />
								<span>
									<CurrencyText>{line.problem}</CurrencyText>
								</span>
							</dd>
						) : null}
					</div>
				))}
			</dl>
			<p className="mt-3 text-muted-foreground text-xs">
				The pool and the items from your inventory are held and pay each
				completion. What is left when the contract ends, also of bonuses nobody
				finished, comes back to you. The listing fee is not refunded.
			</p>
		</section>
	);
}

/** Phone and tablet: the total and balance after, kept in view at the bottom. */
export function ReceiptBar({ lines }: { lines: ReceiptLine[] }) {
	const total = lines.find((l) => l.label === "Total");
	const after = lines.find((l) => l.label === "Balance after");
	const problem = lines.find((l) => l.problem)?.problem ?? null;
	return (
		<div
			className={cn(
				"sticky bottom-20 z-10 rounded-xl px-4 py-2.5 text-sm shadow-lg md:bottom-4 lg:hidden",
				problem ? "bg-warning/90 text-background" : "bg-card"
			)}
			data-bottom-bar=""
		>
			<div className="flex items-center justify-between gap-3">
				<span>
					Total{" "}
					<strong className="tabular-nums">{withCurrency(total?.value)}</strong>
				</span>
				<span className="text-xs">
					Balance after{" "}
					<strong className="tabular-nums">{withCurrency(after?.value)}</strong>
				</span>
			</div>
			{problem ? (
				<p className="mt-0.5 text-xs">
					<CurrencyText>{problem}</CurrencyText>
				</p>
			) : null}
		</div>
	);
}
