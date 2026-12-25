"use client";

import { cn } from "@hype/ui/lib/utils";

import { useT } from "@/i18n/provider";
import { BuildStamp } from "./build-stamp";

/**
 * The foot of the account menu and "Explore" (signed out), desktop dropdown
 * and phone drawer alike: two quiet lines, the build the site runs and,
 * under it, the owner line (#1054). The old footer's pages sit in the rail
 * (Community, Downloads) and the menus' submenus (Discord and the Steam group
 * under More from Titan); Snow is in the Theme menu.
 */
export function MenuFinePrint({ className }: { className?: string }) {
	const t = useT();
	const year = new Date().getFullYear();
	return (
		<div
			className={cn(
				"flex flex-col gap-1 text-muted-foreground text-xs",
				className
			)}
			data-menu-fine-print=""
		>
			<p>
				<BuildStamp />
			</p>
			<p>
				{t("© {year} Titan · Not affiliated with Valve Corporation or Steam.", {
					year,
				})}
			</p>
		</div>
	);
}
