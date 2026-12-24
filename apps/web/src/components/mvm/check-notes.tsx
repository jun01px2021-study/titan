"use client";

// The mission's checks beside the setting they are about, or on the wave or
// squad when they are about all of it, with a one tap fix (#1303, #1618).

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import { createContext, type ReactNode, useContext } from "react";

import type { Check, Place } from "@/lib/mvm/mission-checks";

import { useMissionScene } from "./mission-scene";
import { TOUCH_ROW } from "./touch";

const FixContext = createContext<((check: Check) => void) | null>(null);

/** Puts a check's fix into the open mission. */
export const CheckFixProvider = FixContext.Provider;

const PlaceContext = createContext<Place>({});

/** The wave, squad or support mission the settings inside belong to. */
export const CheckPlaceProvider = PlaceContext.Provider;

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

/** The button that puts a check right; nothing where there is no safe way. */
export function FixButton({ check }: { check: Check }) {
	const fix = useContext(FixContext);
	return check.fix && fix ? (
		<Button
			className={cn("shrink-0", TOUCH_ROW)}
			onClick={() => fix(check)}
			size="sm"
			variant="outline"
		>
			{check.fix.label}
		</Button>
	) : null;
}

/** What a check can be about that has no box of its own to stand under. */
const NO_BOX: ReadonlySet<Check["field"]> = new Set<Check["field"]>([
	undefined,
	"extra",
	"spawner",
	"turns",
	"waits",
]);

/** The checks that stand above the settings: the others are at their own. */
export const looseChecks = (checks: readonly Check[]) =>
	checks.filter(({ field }) => NO_BOX.has(field));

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
						"flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg px-2.5 py-1.5 text-sm",
						check.level === "error" ? "bg-destructive/10" : "bg-warning/16"
					)}
					key={check.detail}
				>
					<span className="flex min-w-0 flex-1 basis-40 items-start gap-2">
						<CheckIcon className="mt-0.5" level={check.level} />
						<span className="wrap-anywhere min-w-0">
							{sentence(check.detail)}
						</span>
					</span>
					<FixButton check={check} />
				</li>
			))}
		</ul>
	);
}

/** A setting with the checks about it below. */
export function CheckedField({
	children,
	field,
}: {
	children: ReactNode;
	field: NonNullable<Check["field"]>;
}) {
	const { checks } = useMissionScene();
	const { entryId, spawnId, waveId } = useContext(PlaceContext);
	return (
		// `grid-cols-1` holds a wide child, like the strip of waves, to the room
		// there is, so it scrolls. Without it the strip grows past the screen.
		<div className="grid min-w-0 grid-cols-1 content-start gap-1.5">
			{children}
			<CheckNotes
				checks={checks.filter(
					(check) =>
						check.field === field &&
						check.entryId === entryId &&
						check.spawnId === spawnId &&
						check.waveId === waveId
				)}
			/>
		</div>
	);
}
