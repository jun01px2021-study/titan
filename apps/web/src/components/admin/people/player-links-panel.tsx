"use client";

import type { AdminUserDetail } from "@hype/contracts/admin";
import { ChevronRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import type { PlayerTab } from "@/config/player-pages";

import { playerLinks } from "./player-links";

/**
 * The pages that hold this player's records, already filtered to them
 * (#1702): all of them on the overview, or those of one tab.
 */
export function PlayerLinksPanel({
	tab,
	user,
	viewerRole,
}: {
	tab: PlayerTab;
	user: AdminUserDetail["user"];
	viewerRole: string;
}) {
	const links = playerLinks(user, viewerRole).filter(
		(link) => tab === "overview" || link.tab === tab
	);
	if (links.length === 0) {
		return null;
	}
	return (
		<Panel>
			<PanelTitle
				hint="Each page opens with only this player on it"
				title="Records"
			/>
			<ul className="mt-4 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
				{links.map(({ hint, href, label }) => (
					<li key={href}>
						<Link
							className="flex min-h-12 items-center gap-2 rounded-lg bg-tint px-3 py-2 hover:bg-muted"
							href={href as Route}
							prefetch={false}
						>
							<span className="min-w-0 flex-1">
								<span className="block font-medium">{label}</span>
								<span className="block text-muted-foreground text-xs">
									{hint}
								</span>
							</span>
							<ChevronRightIcon
								aria-hidden
								className="size-4 shrink-0 text-muted-foreground"
							/>
						</Link>
					</li>
				))}
			</ul>
		</Panel>
	);
}
