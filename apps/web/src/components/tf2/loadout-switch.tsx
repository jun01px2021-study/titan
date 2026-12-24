// The Loadout's three parts (#1944): Game, what you wear on the Titan servers
// (presets A to H); Website, how you look on the site (flair, Titan+ look,
// wallet, page background: #933); and Builder, the TF2 loadouts you make and
// share. Bigger than a tab row and shaped differently on purpose, so it never
// reads as one more row next to the A to H presets under it. Each part is its
// name alone: nothing under it explains the page.

import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import Link from "next/link";

import { LOADOUT_PAGES } from "@/config/loadout-pages";

export type LoadoutHalf = "titan" | "site" | "tf2";

const HALVES: readonly {
	href: Route;
	id: LoadoutHalf;
	name: string;
}[] = [
	{
		href: LOADOUT_PAGES.titan.path,
		id: "titan",
		name: "Game",
	},
	{
		href: LOADOUT_PAGES.site.path,
		id: "site",
		name: "Website",
	},
	{
		href: LOADOUT_PAGES.tf2.path,
		id: "tf2",
		name: "Builder",
	},
];

export function LoadoutSwitch({
	at,
	className,
}: {
	at: LoadoutHalf;
	className?: string;
}) {
	return (
		<nav
			aria-label="Loadout"
			className={cn(
				"grid grid-cols-3 gap-1 rounded-2xl bg-muted p-1 sm:inline-grid sm:min-w-[27rem] lg:min-w-[33rem]",
				className
			)}
		>
			{HALVES.map((half) => (
				<Link
					aria-current={half.id === at ? "page" : undefined}
					className="min-w-0 rounded-xl px-1.5 py-2 outline-none transition-colors hover:bg-background/60 focus-visible:ring-3 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:shadow-sm sm:px-4 sm:py-2.5"
					href={half.href}
					key={half.id}
					prefetch={false}
					scroll={false}
				>
					<span className="block truncate text-center font-display font-extrabold text-sm uppercase leading-tight sm:text-lg">
						{half.name}
					</span>
				</Link>
			))}
		</nav>
	);
}
