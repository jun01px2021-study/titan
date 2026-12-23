import type { ReactNode } from "react";

/** "Dec 23, 2026": the day of a payment on /billing. */
export const billingDate = (iso: string) =>
	new Date(iso).toLocaleDateString("en-US", { dateStyle: "medium" });

/** One titled block of /billing; without children it says `empty`. */
export function BillingSection({
	title,
	empty,
	children,
}: {
	title: string;
	empty: string;
	children: ReactNode;
}) {
	return (
		<section className="space-y-2">
			<h2 className="font-semibold">{title}</h2>
			<div className="rounded-lg bg-tint">
				{children ?? (
					<p className="p-3 text-muted-foreground text-sm">{empty}</p>
				)}
			</div>
		</section>
	);
}
