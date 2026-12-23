"use client";

// "Use in game": the player wears this saved loadout on Titan's servers. One
// loadout per class is in use; the one that is shows a check, and a press on
// it goes back to the player's own items.

import type { TfClass } from "@hype/tf-stage";
import { Button } from "@hype/ui/components/button";
import { CheckIcon, Gamepad2Icon } from "lucide-react";
import type { ComponentProps } from "react";

import { useActiveLoadouts, useStopWearing } from "./loadout-queries";

export function WearToggle({
	busy = false,
	cls,
	name,
	onWear,
	slug,
	...button
}: Pick<ComponentProps<typeof Button>, "className" | "disabled" | "size"> & {
	/** Whether `onWear` is under way. */
	busy?: boolean;
	cls: TfClass;
	name: string;
	onWear: () => void;
	/** Null for a loadout that isn't saved yet. */
	slug: string | null;
}) {
	const { data } = useActiveLoadouts();
	const stop = useStopWearing();
	const on =
		slug !== null && data?.active.some((row) => row.slug === slug) === true;
	return (
		<Button
			{...button}
			aria-label={name ? `Use ${name} in game` : undefined}
			aria-pressed={on}
			busy={busy || stop.isPending}
			onClick={() => (on ? stop.mutate(cls) : onWear())}
			title={on ? "In use. Press to stop." : undefined}
			variant={on ? "default" : "secondary"}
		>
			{on ? <CheckIcon aria-hidden /> : <Gamepad2Icon aria-hidden />}
			{on ? "In use" : "Use in game"}
		</Button>
	);
}
