"use client";

// The choices inside the avatar picker (avatar-picker.tsx): the two big tiles
// (Steam and titan 3D) and, for titan 3D, the class and the backdrop.

import {
	AVATAR_BACKDROP_IDS,
	AVATAR_CLASSES,
	type AvatarBackdropId,
	type AvatarClass,
} from "@hype/contracts/avatar-choice";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";

import { classTitle } from "@/components/tf2/classes";
import { backdropName, backdropStyle } from "./avatar-backdrops";

/** A row that scrolls sideways on a phone and wraps on a computer. */
const STRIP =
	"page-bleed flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0";

/** The mark of the picked one. */
function CheckBadge({ className }: { className?: string }) {
	return (
		<span
			aria-hidden="true"
			className={cn(
				"grid place-items-center rounded-full bg-foreground text-background",
				className
			)}
		>
			<CheckIcon className="size-3.5" strokeWidth={3} />
		</span>
	);
}

/**
 * One avatar as a big tile: its picture and what it is. The picked one has a
 * stronger fill and a check. Side by side on a computer, stacked on a phone.
 */
export function AvatarTile({
	children,
	name,
	note,
	onPick,
	picked,
}: {
	/** The picture. */
	children: ReactNode;
	name: string;
	note: string;
	onPick: () => void;
	picked: boolean;
}) {
	return (
		<button
			aria-pressed={picked}
			className={cn(
				"relative flex min-w-0 items-center gap-4 rounded-2xl p-4 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring sm:flex-col sm:py-6 sm:text-center",
				picked ? "bg-foreground/15" : "bg-foreground/5 hover:bg-foreground/10"
			)}
			onClick={onPick}
			type="button"
		>
			{children}
			<span className="min-w-0 pr-7 sm:pr-0">
				<span className="block font-semibold">{name}</span>
				<span className="block text-pretty text-muted-foreground text-sm">
					{note}
				</span>
			</span>
			{picked ? <CheckBadge className="absolute top-3 right-3 size-6" /> : null}
		</button>
	);
}

/** The nine classes of a titan 3D avatar. */
export function ClassChoices({
	onPick,
	picked,
}: {
	onPick: (tfClass: AvatarClass) => void;
	picked: AvatarClass;
}) {
	return (
		<fieldset className="min-w-0">
			<legend className="mb-1 font-medium text-sm">Class</legend>
			<div className={STRIP}>
				{AVATAR_CLASSES.map((tfClass) => (
					<Button
						aria-pressed={picked === tfClass}
						className="shrink-0"
						key={tfClass}
						onClick={() => onPick(tfClass)}
						size="sm"
						variant={picked === tfClass ? "default" : "secondary"}
					>
						{classTitle(tfClass)}
					</Button>
				))}
			</div>
		</fieldset>
	);
}

/** The backdrops of a titan 3D avatar, as swatches; the tile follows live. */
export function BackdropChoices({
	onPick,
	picked,
	team,
}: {
	onPick: (backdrop: AvatarBackdropId) => void;
	picked: AvatarBackdropId;
	team: "red" | "blu";
}) {
	return (
		<fieldset className="min-w-0">
			<legend className="mb-1 font-medium text-sm">
				Backdrop:{" "}
				<span className="text-muted-foreground">{backdropName(picked)}</span>
			</legend>
			<div className={STRIP}>
				{AVATAR_BACKDROP_IDS.map((id) => (
					<button
						aria-label={backdropName(id)}
						aria-pressed={picked === id}
						className="grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
						key={id}
						onClick={() => onPick(id)}
						style={backdropStyle(id, team)}
						title={backdropName(id)}
						type="button"
					>
						{picked === id ? <CheckBadge className="size-5" /> : null}
					</button>
				))}
			</div>
		</fieldset>
	);
}
