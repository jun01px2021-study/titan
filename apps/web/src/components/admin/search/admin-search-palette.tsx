"use client";

import { ADMIN_SEARCH_MAX } from "@hype/contracts/admin-search";
import {
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
} from "@hype/ui/components/command";
import { Spinner } from "@hype/ui/components/spinner";
import { HistoryIcon, SearchIcon, XIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { SearchStatus } from "@/components/core/search-status";
import { SearchDialog } from "@/components/site/search-dialog";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { errorMessage } from "@/lib/api-client";

import { consoleEntries } from "./admin-search-index";
import { matchEntries } from "./admin-search-match";
import {
	AdminHitGroups,
	ConsoleEntryGroup,
	entryValue,
	hitValue,
	useAdminSearch,
	useOpenConsole,
} from "./admin-search-results";
import { useRecentSearches } from "./recent-searches";

/** Pages and settings shown under the server's results. */
const LOCAL_LIMIT = 8;
/** Pages shown before anything is typed. */
const START_PAGES = 6;

/** The keys that move through the list. */
const MOVES = new Set(["ArrowDown", "ArrowUp", "End", "Home"]);
/** The row that searches the whole site for the same words. */
const EVERYWHERE = "site search";
const recentValue = (words: string) => `r ${words}`;

/** Mounted while the search is open, so each opening starts empty. */
function AdminSearchBody({
	onDone,
	onLight,
}: {
	onDone: () => void;
	/** Lights up a row: Enter opens it. */
	onLight: (value: string) => void;
}) {
	const open = useOpenConsole();
	const { data: me } = useMe();
	const flags = useFlags();
	const { clear, recent, remember } = useRecentSearches();
	const [query, setQuery] = useState("");
	const trimmed = query.trim();
	const entries = useMemo(
		() => consoleEntries(me?.user?.role, flags, me?.staffAccess),
		[me?.user?.role, flags, me?.staffAccess]
	);
	const local = trimmed
		? matchEntries(entries, trimmed, LOCAL_LIMIT)
		: entries.filter((e) => !e.href.includes("#")).slice(0, START_PAGES);
	const { error, groups, searching } = useAdminSearch(trimmed);
	const list = useRef<HTMLDivElement>(null);
	// The viewer moved to a row themself: later answers leave it there.
	const moved = useRef(false);
	const hold = () => {
		moved.current = true;
	};
	const search = (words: string) => {
		moved.current = false;
		setQuery(words);
	};

	// The best match is lit, also when the server's results land after the
	// row "Search all of titan.tf" was the only one there.
	const [page] = local;
	const [group] = groups;
	const [hit] = group?.items ?? [];
	const [last] = recent;
	let first = EVERYWHERE;
	if (!trimmed && last) {
		first = recentValue(last);
	} else if (page) {
		first = entryValue(page);
	} else if (group && hit) {
		first = hitValue(group.kind, hit);
	}
	useEffect(() => {
		if (!moved.current) {
			onLight(first);
		}
	}, [first, onLight]);

	// New words start at the top. While the rows change, cmdk lights up a row
	// further down for a moment and scrolls to it, so this waits a frame.
	// biome-ignore lint/correctness/useExhaustiveDependencies: runs again for every new word.
	useEffect(() => {
		const frame = requestAnimationFrame(() =>
			list.current?.scrollTo({ top: 0 })
		);
		return () => cancelAnimationFrame(frame);
	}, [trimmed]);

	const go = (href: string) => {
		if (trimmed) {
			remember(trimmed);
		}
		onDone();
		open(href);
	};

	return (
		<>
			<CommandInput
				aria-label="Search the console"
				maxLength={ADMIN_SEARCH_MAX}
				onKeyDown={(event) => {
					if (MOVES.has(event.key)) {
						hold();
					}
				}}
				onValueChange={search}
				placeholder="Players, orders, items, servers, settings…"
				value={query}
			/>
			<SearchStatus
				groups={groups}
				more={local.length}
				searching={searching}
				typed={trimmed !== ""}
			/>
			{/* Before the row under the pointer lights up by itself. */}
			<CommandList onPointerMoveCapture={hold} ref={list}>
				{searching ? (
					<div className="flex items-center gap-2 px-3 py-2 text-muted-foreground text-sm">
						<Spinner className="size-4" />
						Searching…
					</div>
				) : null}
				{error ? (
					<p className="px-3 py-2 text-destructive text-sm" role="alert">
						{errorMessage(error, "The search did not work.")}
					</p>
				) : null}
				{trimmed && groups.length + local.length === 0 && !searching ? (
					<CommandEmpty className="px-4">
						Nothing in the console matches. Try a name, SteamID, order or ticket
						number.
					</CommandEmpty>
				) : null}
				{!trimmed && recent.length > 0 ? (
					<CommandGroup heading="Recent searches">
						{recent.map((r) => (
							<CommandItem
								key={r}
								onSelect={() => search(r)}
								value={recentValue(r)}
							>
								<HistoryIcon />
								{r}
							</CommandItem>
						))}
						<CommandItem onSelect={clear} value="clear recent">
							<XIcon />
							<span className="text-muted-foreground">
								Clear recent searches
							</span>
						</CommandItem>
					</CommandGroup>
				) : null}
				{/* First, and there from the first letter: what the server finds
				    joins below and moves no row under the pointer. */}
				<ConsoleEntryGroup
					entries={local}
					heading={trimmed ? "Pages and settings" : "Pages"}
					onPick={go}
				/>
				<AdminHitGroups groups={groups} onPick={go} />
				{trimmed ? (
					<CommandGroup heading="Everywhere">
						<CommandItem
							onSelect={() => go(`/search?q=${encodeURIComponent(trimmed)}`)}
							value={EVERYWHERE}
						>
							<SearchIcon />
							Search all of titan.tf for “{trimmed}”
						</CommandItem>
					</CommandGroup>
				) : null}
			</CommandList>
		</>
	);
}

/**
 * The staff console search (#1126), opened by the button at the top of the
 * console's rail or phone bar and by ⌘K / Ctrl K (site/command-menu.tsx):
 * players, orders, items, servers, tickets, reports, issues, ban reviews and
 * invoices from `/api/admin/search` (each group only for the roles that may
 * open it), plus the console's pages and settings found right here. Picking a
 * setting opens its page and lights up its row.
 */
export function AdminSearchPalette({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const [selected, setSelected] = useState("");
	return (
		<SearchDialog
			description="Find players, orders, items, servers, tickets, reports, issues and settings, or jump to a staff page."
			filter={false}
			onOpenChange={onOpenChange}
			onSelectedChange={setSelected}
			open={open}
			selected={selected}
			title="Search the console"
		>
			{open ? (
				<AdminSearchBody
					onDone={() => onOpenChange(false)}
					onLight={setSelected}
				/>
			) : null}
		</SearchDialog>
	);
}
