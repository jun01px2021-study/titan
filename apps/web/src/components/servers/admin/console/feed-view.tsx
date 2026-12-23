"use client";

import {
	type ConsoleFilter,
	consoleLineMatches,
} from "@hype/contracts/server-console";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import { ArrowDownIcon, DownloadIcon, PauseIcon, PlayIcon } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import {
	CopyCheckIcon,
	useCopied,
} from "@/components/core/micro/copy-check-icon";
import { errorMessage } from "@/lib/api-client";
import { saveBlob } from "@/lib/file-downloads";
import { countLabel } from "@/lib/format";
import { toast } from "@/lib/toast";

import { readHistory } from "./console-queries";
import {
	type ConsoleRow,
	consoleText,
	type FeedState,
	joinRows,
	newSince,
	rowKey,
	rowsOf,
} from "./feed";
import { FeedLine } from "./feed-line";

/** Lines drawn at first, and added by each "Older lines". */
const PAGE = 500;
/** This close to the end still counts as at the end. */
const END_PX = 40;
/** One click looks back through at most this many reads for a match. */
const LOOK_BACK = 5;

/** What stands still while new lines go on arriving. */
export interface Hold {
	by: "button" | "scroll";
	feed: FeedState;
}

interface Older {
	/** Where the next read starts, per server; null = nothing older is kept. */
	before: Readonly<Record<string, number | null>>;
	rows: readonly ConsoleRow[];
}

/** Older lines of one server that pass the filter: the next few there are. */
async function lookBack(
	serverId: string,
	from: number | null,
	filter: ConsoleFilter
) {
	let before = from;
	for (let read = 0; read < LOOK_BACK; read += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each read starts where the last one ended
		const found = await readHistory(serverId, before, filter);
		({ before } = found);
		if (found.lines.length > 0 || before === null) {
			return { before, rows: rowsOf(serverId, found.lines), serverId };
		}
	}
	return { before, rows: [], serverId };
}

/**
 * The lines, newest last. It follows the end until someone scrolls up or
 * pauses; then the lines stand still and the new ones are only counted.
 */
export function FeedView({
	feed,
	filter,
	hold,
	names,
	onHold,
	serverIds,
}: {
	feed: FeedState;
	filter: ConsoleFilter;
	hold: Hold | null;
	/** Names for the start of each line; null with one server. */
	names: ReadonlyMap<string, string> | null;
	onHold: (hold: Hold | null) => void;
	serverIds: readonly string[];
}) {
	const [older, setOlder] = useState<Older>({ before: {}, rows: [] });
	const [limit, setLimit] = useState(PAGE);
	const { copied, copy } = useCopied();
	const box = useRef<HTMLDivElement>(null);
	const height = useRef(0);

	const source = hold ? hold.feed.rows : feed.rows;
	const matching = useMemo(() => {
		const now = source.filter((row) => consoleLineMatches(row, filter));
		return older.rows.length > 0 ? joinRows(older.rows, now) : now;
	}, [filter, older.rows, source]);
	const waiting = useMemo(
		() =>
			hold
				? newSince(
						feed.rows.filter((row) => consoleLineMatches(row, filter)),
						hold.feed.cursors
					)
				: 0,
		[feed.rows, filter, hold]
	);
	const shown = matching.slice(-limit);
	const unread = serverIds.filter((id) => older.before[id] !== null);

	const load = useMutation({
		mutationFn: () =>
			Promise.all(
				unread.map((id) =>
					lookBack(
						id,
						older.before[id] ??
							source.find((row) => row.serverId === id)?.seq ??
							null,
						filter
					)
				)
			),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not read older lines")),
		onSuccess: (parts) => {
			setOlder((last) => ({
				before: {
					...last.before,
					...Object.fromEntries(parts.map((p) => [p.serverId, p.before])),
				},
				rows: joinRows(last.rows, ...parts.map((p) => p.rows)),
			}));
			setLimit((last) => last + PAGE);
		},
	});
	const showOlder = () => {
		if (!hold) {
			onHold({ by: "scroll", feed });
		}
		if (matching.length > limit) {
			setLimit(limit + PAGE);
		} else {
			load.mutate();
		}
	};

	// After every draw: stay at the end, or, held, stay on the same line when
	// older ones come in above it.
	useLayoutEffect(() => {
		const list = box.current;
		if (!list) {
			return;
		}
		const grown = list.scrollHeight - height.current;
		if (!hold) {
			list.scrollTop = list.scrollHeight;
		} else if (grown !== 0) {
			list.scrollTop += grown;
		}
		height.current = list.scrollHeight;
	});
	const onScroll = () => {
		const list = box.current;
		if (!list) {
			return;
		}
		const atEnd =
			list.scrollHeight - list.scrollTop - list.clientHeight < END_PX;
		if (atEnd && hold?.by === "scroll") {
			onHold(null);
		} else if (!(atEnd || hold)) {
			onHold({ by: "scroll", feed });
		}
	};

	const paused = hold?.by === "button";
	const text = () => consoleText(matching, names);
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<Button
					onClick={() =>
						onHold(paused ? null : { by: "button", feed: hold?.feed ?? feed })
					}
					variant="outline"
				>
					{paused ? (
						<PlayIcon data-icon="inline-start" />
					) : (
						<PauseIcon data-icon="inline-start" />
					)}
					{paused ? "Resume" : "Pause"}
				</Button>
				<Button
					disabled={matching.length === 0}
					onClick={async () => {
						if (!(await copy(text()))) {
							toast.error("The browser did not allow the copy");
						}
					}}
					variant="outline"
				>
					<CopyCheckIcon className="size-4" copied={copied} />
					Copy
				</Button>
				<Button
					disabled={matching.length === 0}
					onClick={() =>
						saveBlob(
							new Blob([`${text()}\n`], { type: "text/plain" }),
							"console.txt"
						)
					}
					variant="outline"
				>
					<DownloadIcon data-icon="inline-start" />
					Download
				</Button>
				<p className="text-muted-foreground text-sm">
					{countLabel(matching.length, "line")}
				</p>
			</div>
			<div className="relative">
				<div
					aria-label="Console lines"
					aria-live="off"
					className="h-[50dvh] min-h-64 overflow-y-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed [overflow-anchor:none] md:h-[60dvh]"
					onScroll={onScroll}
					ref={box}
					role="log"
					// biome-ignore lint/a11y/noNoninteractiveTabindex: a scroll box must take focus to scroll with the keyboard.
					tabIndex={0}
				>
					{matching.length > limit || unread.length > 0 ? (
						<div className="flex justify-center pb-3 font-sans">
							<Button
								busy={load.isPending}
								onClick={showOlder}
								size="sm"
								variant="outline"
							>
								{load.isPending ? <Spinner /> : null}
								Older lines
							</Button>
						</div>
					) : (
						<p className="pb-3 text-center font-sans text-muted-foreground">
							Nothing older is kept.
						</p>
					)}
					{shown.map((row) => (
						<FeedLine
							key={rowKey(row)}
							name={names?.get(row.serverId) ?? null}
							row={row}
						/>
					))}
					{matching.length === 0 ? (
						<p className="py-10 text-center font-sans text-muted-foreground text-sm">
							{source.length > 0
								? "None of the recent lines match."
								: "No lines yet."}
						</p>
					) : null}
				</div>
				{hold ? (
					<Button
						className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-md"
						onClick={() => onHold(null)}
						size="sm"
					>
						<ArrowDownIcon data-icon="inline-start" />
						{waiting > 0 ? `Jump to newest (${waiting} new)` : "Jump to newest"}
					</Button>
				) : null}
			</div>
		</div>
	);
}
