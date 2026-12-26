import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { profileHref } from "@/config/profile-pages";

export type ProfileView = "player" | "staff";

/**
 * Player | Staff under a staff member's profile header (#1333), for staff
 * and the person only. Plain links in the same tab, so Back returns to the
 * other view; on phones it stays under the header while the page scrolls.
 */
export function StaffViewSwitch({
	steamId,
	view,
}: {
	steamId: string;
	view: ProfileView;
}) {
	const options = [
		{
			href: profileHref(steamId, "activity"),
			label: "Player",
			value: "player",
		},
		{ href: profileHref(steamId, "staff"), label: "Staff", value: "staff" },
	] as const;
	return (
		<nav
			aria-label="Profile view"
			className="pointer-events-none z-20 py-1 max-md:sticky max-md:top-(--page-top)"
		>
			{/* Only the pill is filled: the page scrolls past on both sides of it. */}
			<div className="pointer-events-auto w-fit rounded-full max-md:bg-background">
				<div className="flex gap-1 rounded-full bg-card p-1">
					{options.map((o) => {
						const active = o.value === view;
						return (
							<Link
								aria-current={active ? "page" : undefined}
								className={cn(
									"flex h-9 items-center rounded-full px-4 font-medium text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
									active
										? "bg-foreground text-background"
										: "text-muted-foreground hover:bg-tint hover:text-foreground"
								)}
								href={o.href as Route}
								key={o.value}
								scroll={false}
							>
								{o.label}
							</Link>
						);
					})}
				</div>
			</div>
		</nav>
	);
}
