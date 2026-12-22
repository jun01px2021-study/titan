import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import { OptionSelect } from "@hype/ui/components/option-select";
import { PlayIcon, SquareIcon } from "lucide-react";
import { useState } from "react";

import { usePlay } from "../lib/game-run";
import {
	idleOptions,
	idlePick,
	idleServerName,
	idleServers,
} from "../lib/idle-mode";
import { keys, useCommand, useServers, useSettings } from "../lib/queries";
import { SETTINGS } from "../lib/settings-index";
import { Dot } from "./page";
import { Row } from "./settings-rows";

/** Why Start can't be pressed now, under the row's description. */
function blocker(
	running: boolean,
	loading: boolean,
	count: number
): string | null {
	if (running) {
		return "TF2 is running. Close it to start Idle mode.";
	}
	if (loading) {
		return null;
	}
	return count === 0 ? "No Titan server can be joined right now." : null;
}

/**
 * Settings → Game (#1211): pick a titan server, Start runs TF2 text-only on
 * it, and while that TF2 runs the row shows it with Stop.
 */
export function IdleModeRow() {
	const servers = useServers();
	const saved = useSettings().data?.idleServer;
	const play = usePlay();
	const start = useCommand("start_idle", [keys.settings]);
	const [chosen, setChosen] = useState<string | null>(null);
	const joinable = idleServers(servers.data);
	const pick = idlePick(joinable, chosen, saved);
	const { idle } = play;
	const runningOn = idleServerName(servers.data, saved);
	const busy = idle === "starting" || start.isPending;
	const stopNote = play.canStop
		? null
		: "To stop it, press Stop on TF2 in your Steam library.";
	const note = idle
		? stopNote
		: blocker(play.running, servers.isPending, joinable.length);

	return (
		<Row
			description={
				<>
					{SETTINGS["idle-mode"].description}
					{note ? <span className="mt-1 block">{note}</span> : null}
				</>
			}
			id="idle-mode"
			setting="idle-mode"
		>
			{idle === "running" ? (
				<>
					<Badge variant="secondary">
						<Dot tone="ok" />
						{runningOn ? `Running on ${runningOn}` : "Running"}
					</Badge>
					{play.canStop ? (
						<Button
							disabled={play.stopping}
							onClick={play.stop}
							variant="outline"
						>
							<SquareIcon className="fill-current" data-icon="inline-start" />
							{play.stopping ? "Stopping…" : "Stop"}
						</Button>
					) : null}
				</>
			) : (
				<>
					<OptionSelect
						className="w-72"
						disabled={busy || play.running || joinable.length === 0}
						id="idle-mode"
						onValueChange={setChosen}
						options={idleOptions(joinable)}
						placeholder={
							servers.isPending ? "Loading servers…" : "Pick a server"
						}
						value={pick?.serverId ?? ""}
					/>
					<Button
						disabled={busy || play.running || !pick}
						onClick={() => pick && start.mutate({ serverId: pick.serverId })}
						variant="outline"
					>
						<PlayIcon data-icon="inline-start" />
						{busy ? "Starting…" : "Start"}
					</Button>
				</>
			)}
		</Row>
	);
}
