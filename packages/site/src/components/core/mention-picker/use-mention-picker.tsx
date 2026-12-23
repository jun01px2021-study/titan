"use client";

import { type MentionQuery, stepPick } from "@hype/contracts/mentions";
import type { PageTarget } from "@hype/contracts/page-mentions";
import { cn } from "@hype/ui/lib/utils";
import {
	type ReactNode,
	useCallback,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";

import { MentionRow, MentionRowCard } from "./mention-row";
import { PageOptions } from "./page-row";
import { type CaretBox, type ListPlace, placeList, screenBox } from "./place";
import {
	type MentionCandidate,
	type MentionSearchState,
	useMentionSearch,
} from "./use-mention-search";
import { usePageSearch } from "./use-page-search";

/** The `@query` a text box has at its caret, and where it is on screen. */
export interface TypedMention {
	at: MentionQuery;
	/** The text box: the list goes in the dialog it is in, if any. */
	box: HTMLElement;
	/** The box of the `@` on screen now (it moves when the page scrolls). */
	measure: () => CaretBox | null;
}

/** The keys the list answers; a React keyboard event fits. */
interface PickerKey {
	altKey: boolean;
	ctrlKey: boolean;
	key: string;
	metaKey: boolean;
	nativeEvent: { isComposing?: boolean };
	preventDefault: () => void;
	shiftKey: boolean;
	stopPropagation: () => void;
}

export interface MentionPicker {
	/** For the text box: it controls the list while it is open. */
	boxProps: {
		"aria-activedescendant"?: string;
		"aria-autocomplete": "list";
		"aria-controls"?: string;
	};
	/** The list in a portal: render it anywhere, null when closed. */
	list: ReactNode;
	/**
	 * Arrows, Enter, Tab and Esc while the list is open; true when used. Call
	 * it from the box's capture handler, ahead of the editor's own keys.
	 */
	onKeyDown: (event: PickerKey) => boolean;
	/** What is typed at the caret now, or null when there is no `@query`. */
	show: (typed: TypedMention | null) => void;
}

/** About six rows; less on a short screen. */
const LIST_SIZE = { height: 320, width: 320 };

const ARROWS: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

const NOTES: Record<Exclude<MentionSearchState, "found">, string> = {
	error: "Couldn't search players. Try again.",
	hint: "Type a name to mention a player",
	none: "No players found",
	searching: "Searching…",
};

/** The same where the list has the site's pages too (#1757). */
const PAGE_NOTES: typeof NOTES = {
	error: "Couldn't search. Try again.",
	hint: "Type a name to mention a player or a page",
	none: "Nothing found",
	searching: NOTES.searching,
};

/** What the list has for a query: players first, then pages by kind. */
function useFound(query: string | null, withPages: boolean) {
	const { players, state } = useMentionSearch(query);
	const pages = usePageSearch(withPages ? query : null);
	const hits = pages.groups.flatMap((group) => group.items);
	const count = players.length + hits.length;
	let shown = state;
	if (count > 0) {
		shown = "found";
	} else if (pages.state === "searching") {
		shown = "searching";
	}
	return {
		count,
		groups: pages.groups,
		hits,
		label: withPages ? "Mention" : "Players to mention",
		notes: withPages ? PAGE_NOTES : NOTES,
		players,
		state: shown,
	};
}

/** The key is the list's: the box and a dialog around it do not see it. */
const used = (event: PickerKey) => {
	event.preventDefault();
	event.stopPropagation();
};

const sameTyped = (a: TypedMention | null, b: TypedMention | null) =>
	a === b ||
	(a !== null &&
		b !== null &&
		a.box === b.box &&
		a.at.start === b.at.start &&
		a.at.end === b.at.end &&
		a.at.query === b.at.query);

/**
 * The site's one @ picker (#770): a small list of players at the caret of
 * any text box, searched from the first letter; a bare `@` lists the
 * viewer's recent contacts and online players first (#1056). Arrows move, Enter or Tab
 * picks, Esc closes it until a new `@` is typed. A tap picks too: the list
 * never takes the focus, so a phone keyboard stays up, and it sits inside
 * what the keyboard leaves of the screen (`visualViewport`).
 *
 * The text box tells it what is typed (`show`) and puts the pick in place of
 * the `@query` (`onPick`). Neither happens while a phone keyboard is building
 * a word (#911): the box passes null then, and picks after compositionend.
 *
 * With `onPage` the list goes on with the site's pages (#1757): giveaways,
 * contracts, shop items and listings, each kind under its name.
 */
export function useMentionPicker({
	onPage,
	onPick,
	prefer = "below",
}: {
	/** A page was picked. Without it the list has players only. */
	onPage?: (page: PageTarget, at: MentionQuery) => void;
	onPick: (player: MentionCandidate, at: MentionQuery) => void;
	/** The side of the caret the list goes when both fit. */
	prefer?: "above" | "below";
}): MentionPicker {
	const listId = useId();
	const [typed, setTyped] = useState<TypedMention | null>(null);
	// Esc closes the list for the `@` at this place.
	const [dismissed, setDismissed] = useState<number | null>(null);
	const [active, setActive] = useState({ index: 0, key: "" });
	const open = typed !== null && typed.at.start !== dismissed;
	const { count, groups, hits, label, notes, players, state } = useFound(
		open ? typed.at.query : null,
		Boolean(onPage)
	);
	const key = typed ? `${typed.at.start}:${typed.at.query}` : "";
	const index = active.key === key ? Math.min(active.index, count - 1) : 0;
	const picking = open && count > 0;
	const optionId = (at: number) => `${listId}-${at}`;

	const show = useCallback((next: TypedMention | null) => {
		setTyped((previous) => (sameTyped(previous, next) ? previous : next));
		if (!next) {
			setDismissed(null);
		}
	}, []);

	/** The row at `at`: a player, or a page after the last of them. */
	const pick = (at: number) => {
		const player = players[at];
		const page = hits[at - players.length];
		if (typed && player) {
			onPick(player, typed.at);
		} else if (typed && page) {
			onPage?.(page, typed.at);
		}
		setTyped(null);
	};
	const hover = (at: number) => {
		if (at !== index) {
			setActive({ index: at, key });
		}
	};

	const onKeyDown = (event: PickerKey): boolean => {
		if (!(open && typed) || event.nativeEvent.isComposing) {
			return false;
		}
		const step = ARROWS[event.key];
		if (step !== undefined && picking) {
			used(event);
			const next = stepPick(index, count, step);
			setActive({ index: next, key });
			document
				.getElementById(optionId(next))
				?.scrollIntoView({ block: "nearest" });
			return true;
		}
		const modified =
			event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
		if ((event.key === "Enter" || event.key === "Tab") && !modified) {
			if (!picking) {
				return false;
			}
			used(event);
			pick(index);
			return true;
		}
		if (event.key === "Escape") {
			// Only the list closes, not a dialog around the box.
			used(event);
			setDismissed(typed.at.start);
			return true;
		}
		return false;
	};

	// Placed in the frame of the portal's own origin, so a dialog that moves
	// or scales its content does not move the list off the caret.
	const origin = useRef<HTMLDivElement>(null);
	const [place, setPlace] = useState<ListPlace | null>(null);
	useLayoutEffect(() => {
		if (!(open && typed)) {
			setPlace(null);
			return;
		}
		const update = () => {
			const caret = typed.measure();
			const frame = origin.current?.getBoundingClientRect();
			if (!(caret && frame)) {
				setPlace(null);
				return;
			}
			const next = placeList(caret, screenBox(), LIST_SIZE, prefer);
			setPlace({
				...next,
				left: next.left - frame.left,
				top: next.top - frame.top,
			});
		};
		update();
		const view = window.visualViewport;
		view?.addEventListener("resize", update);
		view?.addEventListener("scroll", update);
		window.addEventListener("resize", update);
		window.addEventListener("scroll", update, true);
		return () => {
			view?.removeEventListener("resize", update);
			view?.removeEventListener("scroll", update);
			window.removeEventListener("resize", update);
			window.removeEventListener("scroll", update, true);
		};
	}, [open, typed, prefer]);

	// In the dialog around the box, if any: a press outside a dialog closes it.
	const host =
		open && typed
			? (typed.box.closest<HTMLElement>("[role=dialog]") ?? document.body)
			: null;
	const list = host
		? createPortal(
				<div
					className="pointer-events-none fixed top-0 left-0 z-50 size-0"
					ref={origin}
				>
					<div
						aria-label={label}
						className={cn(
							"pointer-events-auto absolute overflow-y-auto overscroll-contain rounded-lg border bg-popover p-1 text-popover-foreground shadow-md",
							place?.side === "above" && "-translate-y-full",
							!place && "invisible"
						)}
						id={listId}
						// The text box keeps the focus (and a phone its keyboard).
						onPointerDown={(event) => event.preventDefault()}
						role="listbox"
						style={
							place
								? {
										left: place.left,
										maxHeight: place.maxHeight,
										top: place.top,
										width: place.width,
									}
								: undefined
						}
						tabIndex={-1}
					>
						{state === "found" ? (
							<>
								{players.map((player, at) => (
									<MentionRow
										active={at === index}
										id={optionId(at)}
										key={player.steamId}
										onHover={() => hover(at)}
										onPick={() => pick(at)}
										player={player}
									/>
								))}
								<PageOptions
									active={index}
									first={players.length}
									groups={groups}
									idOf={optionId}
									onHover={hover}
									onPick={pick}
								/>
							</>
						) : (
							<p className="px-2 py-2.5 text-muted-foreground text-sm">
								{notes[state]}
							</p>
						)}
					</div>
					<MentionRowCard />
				</div>,
				host
			)
		: null;

	return {
		boxProps: {
			"aria-activedescendant": picking ? optionId(index) : undefined,
			"aria-autocomplete": "list",
			"aria-controls": open ? listId : undefined,
		},
		list,
		onKeyDown,
		show,
	};
}
