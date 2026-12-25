import { XIcon } from "lucide-react";
import Link from "next/link";

import {
	ClearListFilters,
	ListFilter,
	ListToolbar,
} from "@/components/site/list-controls";
import { ListFilters } from "@/components/site/list-filters";
import { ListSearch } from "@/components/site/list-search";
import {
	BAN_STATUS_OPTIONS,
	BAN_TYPE_OPTIONS,
	type BanBoardView,
	banBoardHref,
} from "@/lib/ban-board";

/** The URL params the filters set (the search box has `q`). */
const FILTER_PARAMS = ["type", "status", "steamId"] as const;

/**
 * The search box and the type and status filters (behind a Filters button in a
 * sheet from the bottom on a phone), all kept in the address.
 */
export function BanBoardToolbar({ view }: { view: BanBoardView }) {
	return (
		<ListToolbar
			search={
				<ListSearch
					label="Search bans"
					placeholder="Search by player name or SteamID64"
				/>
			}
		>
			<ListFilters params={FILTER_PARAMS} showLabel="Show bans">
				<ListFilter
					allLabel="All types"
					label="Type"
					options={BAN_TYPE_OPTIONS}
					param="type"
					value={view.type === "all" ? "" : view.type}
				/>
				<ListFilter
					allLabel="Any status"
					label="Status"
					options={BAN_STATUS_OPTIONS}
					param="status"
					value={view.status === "all" ? "" : view.status}
				/>
			</ListFilters>
			<ClearListFilters params={FILTER_PARAMS} />
		</ListToolbar>
	);
}

/**
 * "Bans of <player>" while the board shows one player (`?steamId=`, the
 * profile's "See all" link), with a button back to every player.
 */
export function PlayerFilterChip({
	view,
	name,
}: {
	view: BanBoardView;
	/** The player's name when a listed ban says it. */
	name: string | undefined;
}) {
	if (!view.steamId) {
		return null;
	}
	return (
		<p className="inline-flex max-w-full items-center gap-1 rounded-full border bg-muted/50 py-0.5 pr-1 pl-3 text-sm">
			<span className="truncate">
				Bans of <span className="font-medium">{name || view.steamId}</span>
			</span>
			<Link
				aria-label="Show bans of every player"
				className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
				href={banBoardHref({ ...view, steamId: "" })}
				title="Show every player"
			>
				<XIcon className="size-4" />
			</Link>
		</p>
	);
}
