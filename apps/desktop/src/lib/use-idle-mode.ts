// Idle mode's one state for its two places, PLAY's menu (#1505) and the row
// in Settings → Game (#1211): the server picked, whether Start can be pressed
// and why not. The rules themselves are in idle-mode.ts.
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

import type { usePlay } from "./game-run";
import {
	autoLines,
	idleBlocker,
	idleDoubt,
	idlePick,
	idleServerName,
	idleServers,
} from "./idle-mode";
import {
	keys,
	useAccount,
	useCommand,
	useServers,
	useSettings,
} from "./queries";
import { call } from "./tauri";

/** The server (or Auto) picked since the launcher opened, in the menu or in Settings. */
let chosen: string | null = null;
const listeners = new Set<() => void>();

const readChosen = () => chosen;

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

function choose(pick: string) {
	chosen = pick;
	for (const listener of listeners) {
		listener();
	}
}

/** The name of the server Idle mode runs on; asks for the list only then. */
export function useIdleServerName({
	auto,
	idle,
}: Pick<ReturnType<typeof usePlay>, "auto" | "idle">): string | null {
	const saved = useSettings().data?.idleServer;
	const servers = useQuery({
		enabled: idle !== null && auto === null,
		queryFn: () => call("list_servers"),
		queryKey: keys.servers,
	});
	return idle ? idleServerName(servers.data, saved, auto) : null;
}

export function useIdleMode(play: ReturnType<typeof usePlay>) {
	const servers = useServers();
	const signedIn = Boolean(useAccount().data);
	const saved = useSettings().data?.idleServer;
	const start = useCommand("start_idle", [keys.settings]);
	const picked = useSyncExternalStore(subscribe, readChosen);
	const joinable = idleServers(servers.data);
	const pick = idlePick(joinable, picked, saved, signedIn);
	const busy = play.idle === "starting" || start.isPending;
	const manual = play.canStop
		? null
		: "To stop it, press Stop on TF2 in your Steam library.";
	const doubt = idleDoubt(play.idle, play.canStop);
	return {
		/** What Auto says about the server it is on. */
		autoLines: play.auto && !doubt ? autoLines(play.auto) : [],
		/** Start was pressed and TF2 isn't open yet. */
		busy,
		canStart: !(busy || play.running) && pick !== null,
		choose,
		/** What is wrong with the TF2 that runs, in two or three words. */
		doubt: doubt?.label ?? null,
		joinable,
		loading: servers.isPending,
		/** Why Start or Stop can't be pressed now. */
		note: play.idle
			? (doubt?.note ?? manual)
			: idleBlocker(play.running, servers.isPending, joinable.length),
		pick,
		runningOn: idleServerName(servers.data, saved, play.auto),
		/** Auto needs an account. */
		signedIn,
		start: (onStarted?: () => void) => {
			if (pick) {
				start.mutate({ serverId: pick }, { onSuccess: () => onStarted?.() });
			}
		},
	};
}
