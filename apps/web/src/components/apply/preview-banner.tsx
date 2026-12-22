import type { StaffPosition } from "@hype/contracts/staff-applications";
import type { ViewAs } from "@hype/contracts/staff-eligibility";
import { cn } from "@hype/ui/lib/utils";
import { EyeIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

const VIEWS: { label: string; view: ViewAs | null }[] = [
	{ label: "My account", view: null },
	{ label: "Eligible", view: "eligible" },
	{ label: "Ineligible", view: "ineligible" },
];

/** /apply?position=…&preview=1[&view=…]: links keep the view in the URL. */
export const previewHref = (position: StaffPosition, view: ViewAs | null) =>
	`/apply?position=${position}&preview=1${view ? `&view=${view}` : ""}` as Route;

/**
 * Top of the apply form when a staff member previews it (#1360): what this
 * is, that nothing is sent, and who to see the checklist as. The choice is a
 * link, so Back and Forward step through the views.
 */
export function PreviewBanner({
	position,
	view,
}: {
	position: StaffPosition;
	view: ViewAs | null;
}) {
	return (
		<section
			aria-label="Preview"
			className="mb-6 space-y-3 rounded-2xl bg-warning/15 p-4 sm:p-5"
		>
			<div className="flex gap-3">
				<EyeIcon aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
				<div className="space-y-1">
					<p className="font-display font-extrabold text-sm uppercase tracking-wide">
						Preview
					</p>
					<p className="text-sm">
						You're on the staff team, so this is the form exactly as applicants
						see it. Submitting runs a dry run: the server checks your answers
						and stores nothing, opens no ticket and alerts nobody.
					</p>
				</div>
			</div>
			<nav
				aria-label="View the checklist as"
				className="flex flex-wrap items-center gap-2 sm:pl-8"
			>
				<span className="text-muted-foreground text-xs">Checklist as</span>
				<div className="inline-flex rounded-full bg-background/70 p-1">
					{VIEWS.map((v) => {
						const active = v.view === view;
						return (
							<Link
								aria-current={active ? "page" : undefined}
								className={cn(
									"rounded-full px-3 py-1.5 text-xs transition-colors",
									active
										? "bg-foreground font-medium text-background"
										: "text-muted-foreground hover:text-foreground"
								)}
								href={previewHref(position, v.view)}
								key={v.label}
								scroll={false}
							>
								{v.label}
							</Link>
						);
					})}
				</div>
			</nav>
		</section>
	);
}
