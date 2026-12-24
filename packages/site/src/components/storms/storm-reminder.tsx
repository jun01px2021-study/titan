"use client";

import { Switch } from "@hype/ui/components/switch";
import { useId } from "react";

import { useMe } from "@/hooks/use-me";
import {
	useNotificationPrefs,
	useSaveNotificationPrefs,
} from "@/lib/notification-prefs";
import { platform } from "@/lib/platform";
import { currentPath, steamSignInUrl } from "@/lib/steam-sign-in";

/**
 * "Remind me", off until the player turns it on: the same setting as Storm
 * reminders in Settings. Signed out it leads to the sign-in.
 */
export function StormReminder() {
	const me = useMe();
	const prefs = useNotificationPrefs({ enabled: Boolean(me.data) });
	const save = useSaveNotificationPrefs();
	const id = useId();
	if (me.data === null) {
		return (
			<button
				className="rounded-sm font-medium text-muted-foreground text-sm outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => platform().signIn(steamSignInUrl(currentPath()))}
				type="button"
			>
				Sign in for reminders
			</button>
		);
	}
	if (!prefs.data) {
		return null;
	}
	return (
		<div className="flex items-center gap-3">
			<label className="cursor-pointer font-medium text-sm" htmlFor={id}>
				Remind me 10 min before
			</label>
			<Switch
				checked={prefs.data.stormReminders}
				id={id}
				onCheckedChange={(stormReminders) => save.mutate({ stormReminders })}
			/>
		</div>
	);
}
