"use client";

import type { ReactNode } from "react";

import { formatDuration } from "@/components/casino/format";
import { Num } from "@/components/core/num";
import { useNow } from "@/hooks/use-now";

/** What a card shows of its game right now. */
export interface GameStatus {
	/** The one value that matters most, large. */
	big?: ReactNode;
	/** In place of the value when there is none: what to do next. */
	hint?: string;
	/** Small facts below it. */
	line?: ReactNode;
}

/** What stands behind the large value, smaller: "3 open flips". */
export function Unit({ children }: { children: ReactNode }) {
	return (
		<span className="font-medium font-sans text-muted-foreground text-sm">
			{children}
		</span>
	);
}

/** A number and its word: "1 player", "1,309 attempts". */
export function Count({
	n,
	one,
	other = `${one}s`,
}: {
	n: number;
	one: string;
	other?: string;
}) {
	const word = n === 1 ? one : other;
	return (
		<span>
			<Num value={n} /> {word}
		</span>
	);
}

/** "draws in 2d 4h 1m 9s", and `ended` once the time is up. */
export function Until({
	before,
	ended,
	to,
}: {
	before?: string;
	ended: string;
	to: string;
}) {
	const left = Math.round((Date.parse(to) - useNow()) / 1000);
	const time = left > 0 ? formatDuration(left) : ended;
	return (
		<span suppressHydrationWarning>
			{left > 0 && before ? `${before} ` : ""}
			<span className="tabular-nums" suppressHydrationWarning>
				{time}
			</span>
		</span>
	);
}
