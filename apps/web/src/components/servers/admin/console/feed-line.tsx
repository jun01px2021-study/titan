"use client";

import type { ConsoleKind } from "@hype/contracts/server-console";
import { cn } from "@hype/ui/lib/utils";
import { memo } from "react";

import { formatDateTime } from "@/lib/format";

import { type ConsoleRow, lineClock } from "./feed";

const TONE: Record<ConsoleKind, string> = {
	chat: "text-foreground",
	commands: "text-primary",
	errors: "text-destructive",
	joins: "text-success",
	kills: "text-muted-foreground",
	other: "text-muted-foreground",
	plugins: "text-warning",
};

function Line({ name, row }: { name: string | null; row: ConsoleRow }) {
	return (
		<p className={cn("wrap-anywhere whitespace-pre-wrap", TONE[row.kind])}>
			<time
				className="mr-2 text-muted-foreground tabular-nums"
				dateTime={new Date(row.t).toISOString()}
				title={formatDateTime(row.t)}
			>
				{lineClock(row.t)}
			</time>
			{name ? (
				<span className="mr-2 font-semibold text-foreground">{name}</span>
			) : null}
			{row.by ? <span className="mr-2 font-semibold">{row.by}</span> : null}
			{row.text}
		</p>
	);
}

/** One line: its time, its server when there are several, and the text. */
export const FeedLine = memo(Line);
