"use client";

import { Button } from "@hype/ui/components/button";
import { Card } from "@hype/ui/components/card";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@hype/ui/components/input-group";
import { Kbd } from "@hype/ui/components/kbd";
import { ChevronRightIcon, SearchIcon, SearchXIcon, XIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

import { isSubmitEnter } from "@/lib/keys";
import {
	entryHref,
	type Range,
	type SettingsEntry,
	searchSettings,
} from "@/lib/settings-index";
import { onRevealSetting, takeRevealSetting } from "@/lib/settings-reveal";

/** How long a row found by the search stays lit after the jump. */
const FLASH_MS = 1800;
const FLASH = [
	"rounded-md",
	"bg-brand/10",
	"outline-2",
	"outline-brand/50",
	"outline-offset-2",
];
/** How long to wait for a page's settings to load before giving up. */
const WAIT_MS = 5000;
/** Without its row (not shown to this player), the card is shown instead. */
const CARD_AFTER_MS = 800;

/** The query in the address bar, so Back and Forward bring the results back. */
const queryInUrl = () =>
	new URLSearchParams(window.location.search).get("q") ?? "";

function writeQuery(query: string) {
	const url = new URL(window.location.href);
	if (query) {
		url.searchParams.set("q", query);
		url.hash = "";
	} else {
		url.searchParams.delete("q");
	}
	window.history.replaceState(window.history.state, "", url);
}

const isTyping = (target: EventTarget | null) =>
	target instanceof HTMLElement &&
	(target.isContentEditable ||
		["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));

/** A field lights up as a whole, not just its box. */
const flashTarget = (element: HTMLElement) =>
	["INPUT", "TEXTAREA"].includes(element.tagName)
		? (element.closest<HTMLElement>("form, .space-y-1\\.5") ??
			element.parentElement ??
			element)
		: element;

/** Scrolls to a setting once its page has drawn it, and lights it up. */
function reveal(target: Pick<SettingsEntry, "anchor" | "card">) {
	const started = performance.now();
	let frame = 0;
	let flash: ReturnType<typeof setTimeout> | undefined;
	const tick = () => {
		const waited = performance.now() - started;
		const row = target.anchor ? document.getElementById(target.anchor) : null;
		const shown = row?.offsetParent ? row : null;
		const card =
			!shown && target.card && waited > CARD_AFTER_MS
				? document.getElementById(target.card)
				: null;
		const element = shown ?? card;
		if (!element) {
			if (waited < WAIT_MS) {
				frame = requestAnimationFrame(tick);
			}
			return;
		}
		const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		element.scrollIntoView({
			behavior: still ? "auto" : "smooth",
			block: "center",
		});
		const lit = flashTarget(element);
		lit.classList.add(...FLASH);
		flash = setTimeout(() => lit.classList.remove(...FLASH), FLASH_MS);
	};
	frame = requestAnimationFrame(tick);
	return () => {
		cancelAnimationFrame(frame);
		clearTimeout(flash);
	};
}

/** A text with the matched parts marked. */
function Marked({ ranges, text }: { ranges: Range[]; text: string }) {
	const parts: ReactNode[] = [];
	let at = 0;
	for (const [start, end] of ranges) {
		parts.push(text.slice(at, start));
		parts.push(
			<mark
				className="rounded-sm bg-brand/20 text-inherit"
				key={`${start}-${end}`}
			>
				{text.slice(start, end)}
			</mark>
		);
		at = end;
	}
	parts.push(text.slice(at));
	return <>{parts}</>;
}

/**
 * The search over every setting, at the top of the settings pages. While
 * something is typed its results stand in for the page; picking one goes to
 * its tab and lights the setting up. `/` jumps to the box.
 */
export function SettingsSearch({ children }: { children: ReactNode }) {
	const params = useSearchParams();
	const pathname = usePathname();
	const router = useRouter();
	const input = useRef<HTMLInputElement>(null);
	const [query, setQuery] = useState(() => params.get("q") ?? "");
	const [target, setTarget] = useState<Pick<
		SettingsEntry,
		"anchor" | "card"
	> | null>(null);
	const groups = useMemo(() => searchSettings(query), [query]);
	const count = groups.reduce((sum, group) => sum + group.matches.length, 0);
	const searching = query.trim() !== "";

	// Another tab, or Back and Forward: the query of the address now shown.
	// biome-ignore lint/correctness/useExhaustiveDependencies: read again on every tab, whose address may have no query.
	useEffect(() => {
		const sync = () => setQuery(queryInUrl());
		sync();
		window.addEventListener("popstate", sync);
		return () => window.removeEventListener("popstate", sync);
	}, [pathname]);

	// Straight to a setting picked in the ⌘K command menu, or from a shared
	// link. Picked while a settings page is open, it comes as a request.
	useEffect(() => {
		const picked = takeRevealSetting();
		const anchor = decodeURIComponent(window.location.hash.slice(1));
		if (picked) {
			setTarget(picked);
		} else if (anchor.startsWith("setting-")) {
			setTarget({ anchor });
		}
		return onRevealSetting((next) => {
			setQuery("");
			setTarget({ ...next });
		});
	}, []);

	useEffect(() => (target ? reveal(target) : undefined), [target]);

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (
				event.key === "/" &&
				!(event.metaKey || event.ctrlKey || event.altKey) &&
				!isTyping(event.target)
			) {
				event.preventDefault();
				input.current?.focus();
				input.current?.select();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	const change = (next: string) => {
		setQuery(next);
		writeQuery(next.trim() ? next : "");
	};
	const open = (entry: SettingsEntry) => {
		setQuery("");
		setTarget({ anchor: entry.anchor, card: entry.card });
	};
	const first = groups[0]?.matches[0]?.entry;

	return (
		<>
			<search className="w-full">
				<InputGroup className="h-10 sm:h-9">
					<InputGroupAddon>
						<SearchIcon aria-hidden="true" />
					</InputGroupAddon>
					<InputGroupInput
						aria-label="Search settings"
						autoComplete="off"
						enterKeyHint="search"
						onChange={(event) => change(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === "Escape" && query) {
								event.preventDefault();
								change("");
							} else if (event.key === "Escape") {
								event.currentTarget.blur();
							} else if (isSubmitEnter(event) && first) {
								event.preventDefault();
								open(first);
								router.push(entryHref(first) as Route);
							}
						}}
						placeholder="Search settings"
						ref={input}
						value={query}
					/>
					<InputGroupAddon align="inline-end">
						{query ? (
							<InputGroupButton
								aria-label="Clear search"
								onClick={() => {
									change("");
									input.current?.focus();
								}}
								size="icon-xs"
							>
								<XIcon />
							</InputGroupButton>
						) : (
							<Kbd className="max-md:hidden">/</Kbd>
						)}
					</InputGroupAddon>
				</InputGroup>
			</search>
			<p aria-live="polite" className="sr-only" role="status">
				{searching ? `${count} ${count === 1 ? "setting" : "settings"}` : ""}
			</p>
			{searching && count === 0 ? (
				<Empty className="border">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<SearchXIcon />
						</EmptyMedia>
						<EmptyTitle>No settings match “{query.trim()}”</EmptyTitle>
						<EmptyDescription>
							Try another word, like volume, privacy or theme.
						</EmptyDescription>
					</EmptyHeader>
					<EmptyContent>
						<Button
							onClick={() => {
								change("");
								input.current?.focus();
							}}
							size="sm"
							variant="outline"
						>
							Clear search
						</Button>
					</EmptyContent>
				</Empty>
			) : null}
			{searching && count > 0 ? (
				<Card className="gap-0 py-2" size="sm">
					{groups.map((group) => (
						<section aria-label={group.title} key={group.title}>
							<h2 className="px-4 pt-3 pb-1 font-medium text-muted-foreground text-xs">
								{group.title}
							</h2>
							<ul className="px-1.5">
								{group.matches.map(({ description, entry, label }) => (
									<li key={`${entry.anchor ?? entry.card}-${entry.label}`}>
										<Link
											className="flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
											href={entryHref(entry) as Route}
											onClick={() => open(entry)}
										>
											<span className="min-w-0 flex-1">
												<span className="block font-medium text-sm">
													<Marked ranges={label} text={entry.label} />
												</span>
												{entry.description ? (
													<span className="line-clamp-2 block text-muted-foreground text-xs">
														<Marked
															ranges={description}
															text={entry.description}
														/>
													</span>
												) : null}
											</span>
											<ChevronRightIcon
												aria-hidden="true"
												className="size-4 shrink-0 text-muted-foreground"
											/>
										</Link>
									</li>
								))}
							</ul>
						</section>
					))}
				</Card>
			) : null}
			<div className="min-w-0 space-y-4" hidden={searching}>
				{children}
			</div>
		</>
	);
}
