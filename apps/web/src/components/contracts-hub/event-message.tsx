"use client";

import { Button } from "@hype/ui/components/button";
import { SparklesIcon, XIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { countLabel, formatNumber } from "@/lib/format";

import { closeEvent, useEventClosed } from "./closed-events";
import type { EventProgress } from "./hub-board";
import { TAB_HREF } from "./hub-tabs";

/**
 * One line over the board while an event counts finished contracts: how many
 * are in, how many it needs and what it pays. It leads to the campaign and
 * can be closed; the next event shows again.
 */
export function EventMessage({ event }: { event: EventProgress }) {
	const closed = useEventClosed(event.id);
	if (closed) {
		return null;
	}
	return (
		<aside
			aria-label="Event"
			className="flex items-center gap-3 rounded-2xl border-(--accent-blue) border-2 bg-card py-1.5 pr-1.5 pl-4"
		>
			<SparklesIcon
				aria-hidden="true"
				className="size-4 shrink-0 text-(--accent-blue)"
			/>
			<p className="min-w-0 flex-1 text-sm">
				<Link
					className="underline-offset-2 hover:underline"
					href={TAB_HREF.campaign as Route}
				>
					<span className="font-semibold tabular-nums">
						{formatNumber(event.done)} of {countLabel(event.goal, "contract")}
					</span>{" "}
					toward {event.reward}
				</Link>
			</p>
			<Button
				aria-label="Close the event message"
				onClick={() => closeEvent(event.id)}
				size="icon-sm"
				variant="ghost"
			>
				<XIcon />
			</Button>
		</aside>
	);
}
