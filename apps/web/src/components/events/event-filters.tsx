"use client";

import { isAgentTagsTag } from "@hype/contracts/agent-tags";
import { eventEffectOf } from "@hype/contracts/event-effects";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { RememberedReset } from "@/components/site/remembered-list";

import type { EventItem } from "./types";

/** At most this many type chips; the rest of the tags stay on the cards. */
const MAX_TYPES = 8;

/**
 * The list filters in the URL (`?type=MvM&going=1`), so a filtered view can be
 * shared and Back and Forward bring it back. Next keeps `useSearchParams` in
 * step with `history.replaceState`, so a filter change does not reload the page.
 */
export function useEventFilters() {
	const params = useSearchParams();
	const set = (key: string, value: string | null) => {
		const query = new URLSearchParams(params.toString());
		if (value) {
			query.set(key, value);
		} else {
			query.delete(key);
		}
		const qs = query.toString();
		window.history.replaceState(
			null,
			"",
			`${window.location.pathname}${qs ? `?${qs}` : ""}`
		);
	};
	return {
		going: params.get("going") === "1",
		param: (key: string) => params.get(key),
		set,
		type: params.get("type"),
	};
}

/** The event types (tags) in these events, most used first. */
export function eventTypes(events: readonly EventItem[]): string[] {
	const counts = new Map<string, number>();
	for (const e of events) {
		for (const tag of e.tags.filter(
			(t) => !(eventEffectOf(t) || isAgentTagsTag(t))
		)) {
			counts.set(tag, (counts.get(tag) ?? 0) + 1);
		}
	}
	return [...counts]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, MAX_TYPES)
		.map(([tag]) => tag);
}

/** Keeps the events of one type, and only the ones I'm going to. */
export function applyFilters(
	events: readonly EventItem[],
	{ going, type }: { going: boolean; type: string | null }
): EventItem[] {
	return events.filter(
		(e) => (!type || e.tags.includes(type)) && (!going || e.myRsvp === "yes")
	);
}

function Chip({
	active,
	children,
	onClick,
}: {
	active: boolean;
	children: React.ReactNode;
	onClick: () => void;
}) {
	return (
		<button
			aria-pressed={active}
			className={cn(
				"inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 font-medium text-sm transition-colors",
				active
					? "bg-foreground text-background"
					: "bg-muted text-muted-foreground hover:text-foreground"
			)}
			onClick={onClick}
			type="button"
		>
			{children}
		</button>
	);
}

/** "Going" (signed in), then All and one chip per event type. Scrolls sideways on a phone. */
export function EventFilters({
	types,
	signedIn,
}: {
	types: readonly string[];
	signedIn: boolean;
}) {
	const { going, set, type } = useEventFilters();
	// A shared link may name a type with no events in this range: keep its chip.
	const shown = type && !types.includes(type) ? [...types, type] : types;
	if (!signedIn && shown.length === 0) {
		return null;
	}
	return (
		<div
			aria-label="Filter events"
			className="page-bleed flex gap-1.5 overflow-x-auto [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
			role="toolbar"
		>
			{signedIn ? (
				<Chip active={going} onClick={() => set("going", going ? null : "1")}>
					{going ? <CheckIcon className="size-3.5" /> : null}
					Going
				</Chip>
			) : null}
			{shown.length > 0 ? (
				<>
					<Chip active={!type} onClick={() => set("type", null)}>
						All types
					</Chip>
					{shown.map((t) => (
						<Chip
							active={type === t}
							key={t}
							onClick={() => set("type", type === t ? null : t)}
						>
							{t}
						</Chip>
					))}
				</>
			) : null}
			<RememberedReset className="shrink-0" />
		</div>
	);
}
