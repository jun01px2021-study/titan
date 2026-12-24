"use client";

import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { useListMemory } from "@hype/ui/hooks/use-list-memory";
import { defineList, flag } from "@hype/ui/lib/list-memory";
import { type ReactNode, useId } from "react";

const PROFILE_RUNS = defineList("profile-missions", { invalid: flag() });

/** The player's runs that do not count (#1831), hidden until asked for. */
export function ProfileInvalidRuns({ children }: { children: ReactNode }) {
	const id = useId();
	const { pending, set, values } = useListMemory(PROFILE_RUNS);
	return (
		<div className="mt-3 space-y-2" {...pending}>
			<span className="flex min-h-9 items-center gap-2">
				<Switch
					checked={values.invalid}
					id={id}
					onCheckedChange={(invalid) => set({ invalid })}
				/>
				<Label htmlFor={id}>Show invalid runs</Label>
			</span>
			{values.invalid ? children : null}
		</div>
	);
}
