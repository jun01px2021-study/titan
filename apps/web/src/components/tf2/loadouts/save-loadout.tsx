"use client";

// Saving needs an account: the button leads a signed-out visitor to Steam
// sign-in and back to this very loadout, where it can be saved and worn.

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";

import { TOUCH_ROW } from "@/components/mvm/touch";
import { SteamIcon } from "@/components/site/steam-sign-in-button";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import type { LoadoutLink } from "../loadout-link";
import { loadoutHref } from "./loadout-payload";

export function SaveLoadout({ loadout }: { loadout: LoadoutLink }) {
	return (
		<Button
			className={cn("flex-1 sm:flex-none", TOUCH_ROW)}
			nativeButton={false}
			render={<a href={steamSignInUrl(loadoutHref(loadout))} />}
		>
			<SteamIcon className="size-4" />
			Sign in to save
		</Button>
	);
}
