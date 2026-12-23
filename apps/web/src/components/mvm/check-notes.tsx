"use client";

// The mission's checks on the wave or squad they are about (#1303).

import { cn } from "@hype/ui/lib/utils";
import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";

import type { Check } from "@/lib/mvm/mission-checks";

export function CheckIcon({
	className,
	level,
}: {
	className?: string;
	level: Check["level"];
}) {
	return level === "error" ? (
		<CircleAlertIcon
			aria-label="Problem"
			className={cn("size-4 shrink-0 text-destructive", className)}
			role="img"
		/>
	) : (
		<TriangleAlertIcon
			aria-label="Warning"
			className={cn("size-4 shrink-0 text-warning", className)}
			role="img"
		/>
	);
}

/** The worst level among the checks; null when there are none. */
export function worstOf(checks: readonly Check[]): Check["level"] | null {
	if (checks.length === 0) {
		return null;
	}
	return checks.some((check) => check.level === "error") ? "error" : "warning";
}

const sentence = (text: string) =>
	`${text.charAt(0).toUpperCase()}${text.slice(1)}`;

export function CheckNotes({ checks }: { checks: readonly Check[] }) {
	const notes = [
		...new Map(checks.map((check) => [check.detail, check])).values(),
	];
	if (notes.length === 0) {
		return null;
	}
	return (
		<ul className="grid gap-1" data-checks="">
			{notes.map((check) => (
				<li
					className={cn(
						"flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-sm",
						check.level === "error" ? "bg-destructive/10" : "bg-warning/16"
					)}
					key={check.detail}
				>
					<CheckIcon className="mt-0.5" level={check.level} />
					<span className="min-w-0">{sentence(check.detail)}</span>
				</li>
			))}
		</ul>
	);
}
