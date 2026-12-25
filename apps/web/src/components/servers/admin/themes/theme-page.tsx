"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeftIcon, PaletteIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState, StaffPage } from "@/components/admin/kit/surface";
import { Flag } from "@/components/core/flag";

import { placeFlag, placeLine } from "../server-place";
import { LoadError, SkeletonRows } from "../staff-list-parts";
import { ThemeChooser } from "./theme-chooser";
import { ThemeNow } from "./theme-now";
import { serverThemeQuery, THEMES_HREF, useChooseTheme } from "./theme-queries";

function AllServersButton() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={THEMES_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All servers
		</Button>
	);
}

/** One game server's theme: what is on and why, and the choice for admins. */
export function ThemePage({ canAdmin, id }: { canAdmin: boolean; id: string }) {
	const query = useQuery(serverThemeQuery(id));
	const choose = useChooseTheme(id);
	const { data } = query;
	if (!data) {
		return (
			<StaffPage actions={<AllServersButton />} title="Map theme">
				{query.error ? (
					<LoadError
						error={query.error}
						onRetry={() => query.refetch()}
						title="Could not load this server's theme"
					/>
				) : (
					<SkeletonRows className="h-40 rounded-xl" count={2} />
				)}
			</StaffPage>
		);
	}
	return (
		<StaffPage
			actions={<AllServersButton />}
			description={`Map theme · ${placeLine(data)}`}
			title={
				<span className="flex items-center gap-2">
					<Flag className="h-4 w-6 shrink-0" code={placeFlag(data)} />
					<span className="wrap-anywhere min-w-0">{data.name}</span>
				</span>
			}
		>
			{data.reportedAt ? (
				<>
					<ThemeNow canAdmin={canAdmin} choose={choose} state={data} />
					{canAdmin ? (
						<ThemeChooser choose={choose} state={data} />
					) : (
						<p className="text-muted-foreground text-sm">
							Choosing a theme is for admins.
						</p>
					)}
				</>
			) : (
				<EmptyState
					hint="A server reports its theme at every map start. Change its map, or check that it is running, then look again."
					icon={PaletteIcon}
					title="This server has not reported its theme yet"
				/>
			)}
		</StaffPage>
	);
}
