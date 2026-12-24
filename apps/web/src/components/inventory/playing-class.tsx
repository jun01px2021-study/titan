"use client";

// While the player is on a Titan server as another class than the one open on
// the Loadout page: one press opens the class they play (#1910).

import {
	WEAPON_CLASSES,
	type WeaponClassId,
} from "@hype/contracts/weapon-loadout";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Gamepad2Icon } from "lucide-react";

import { findSelf } from "@/components/servers/lobby/lobby-model";
import type { BrowserResponse } from "@/components/servers/types";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { serverBrowserKey } from "@/lib/live/query-keys";

const STALE_MS = 60_000;

export function PlayingClass({
	at,
	onPick,
}: {
	/** The class open now. */
	at: WeaponClassId;
	onPick: (cls: WeaponClassId) => void;
}) {
	const steamId = useMe().data?.user.steamId ?? null;
	const { data } = useQuery({
		enabled: steamId !== null,
		queryFn: () => api.get<BrowserResponse>("/api/servers"),
		queryKey: serverBrowserKey(""),
		staleTime: STALE_MS,
	});
	const played = findSelf(data?.servers ?? [], steamId)?.player.className;
	const cls = WEAPON_CLASSES.find(({ id }) => id === played);
	if (!cls || cls.id === at) {
		return null;
	}
	return (
		<Button
			className="w-full"
			onClick={() => onPick(cls.id)}
			variant="secondary"
		>
			<Gamepad2Icon data-icon="inline-start" />
			You play {cls.name} now: open it
		</Button>
	);
}
