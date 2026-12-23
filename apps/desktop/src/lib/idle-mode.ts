// Idle mode (#1211): which titan servers it can join and which one PLAY's
// menu and the row in Settings offer. The launcher itself starts and stops TF2 (src-tauri/src/idle.rs).
import type { PickOption } from "@hype/ui/components/option-select";

import type { AutoRun, IdlePhase } from "./game-run";
import type { Server } from "./types";

/** The pick that lets titan.tf name the server (#1691; `PICK` in idle/auto.rs). */
export const AUTO = "auto";

/** The Auto row's second line; it needs an account, for the XP. */
export const autoNote = (signedIn: boolean): string =>
	signedIn
		? "Goes where players are needed, for extra XP"
		: "Sign in to use it";

/** Why Auto has the player where they are. */
const AUTO_REASONS: Record<AutoRun["reason"], string> = {
	helping: "This server still needs players.",
	hourlyLimit: "Auto moved you enough for this hour, so you stay here for now.",
	launcher: "You stay here for now.",
	minStay: "Auto keeps you here a while before it moves you again.",
	needed: "This server needs players most.",
	noBetterServer: "No other server needs players more right now.",
	noServer: "No other server can be joined right now.",
	off: "Auto is switched off right now, so you stay here.",
	offline: "Titan can't be reached. Auto asks again in a minute.",
	playing: "You are playing, so Auto leaves you here.",
	roundRunning: "Auto can move you after this round.",
	signedOut: "You are signed out, so Auto can't move you.",
};

/** Auto's lines under "Running on …": the extra XP there, then the reason. */
export function autoLines({ boost, reason }: AutoRun): string[] {
	const why = AUTO_REASONS[reason];
	if (!boost) {
		return [why];
	}
	const { activePlayers, endsAtPlayers, percent } = boost;
	return [
		percent > 0
			? `+${percent}% Time Played XP until ${endsAtPlayers} people play here (${activePlayers} now).`
			: "You got all of today's extra XP.",
		why,
	];
}

/** Every live titan server without a password (`can_idle_on` in idle.rs). */
export const canIdleOn = (server: Server): boolean =>
	server.live && !server.state?.locked;

export const idleServers = (servers: readonly Server[] | undefined): Server[] =>
	(servers ?? []).filter(canIdleOn);

const nameOf = (server: Server): string =>
	server.state?.hostname || server.alias || server.address;

/** The picker's rows: Auto, then each server's name, its map and how full it is. */
export const idleOptions = (
	servers: readonly Server[],
	signedIn: boolean
): PickOption[] => [
	{
		disabled: !signedIn,
		label: "Auto",
		note: autoNote(signedIn),
		value: AUTO,
	},
	...servers.map((server) => ({
		label: nameOf(server),
		note: server.state?.mapName
			? `${server.state.mapName} · ${server.state.players}/${server.state.slots}`
			: null,
		value: server.serverId,
	})),
];

export interface IdleRow {
	id: string;
	/** The map's name, or null while the server doesn't say. */
	map: string | null;
	name: string;
	/** "18/24", or null while the server doesn't say. */
	players: string | null;
}

/** The same servers as rows of PLAY's menu, each part in its own place. */
export const idleRows = (servers: readonly Server[]): IdleRow[] =>
	servers.map((server) => ({
		id: server.serverId,
		map: server.state?.mapName || null,
		name: nameOf(server),
		players: server.state
			? `${server.state.players}/${server.state.slots}`
			: null,
	}));

/** The phases in which TF2 runs but Idle mode isn't sure to work. */
const DOUBTS = {
	noServer: {
		label: "Not on a server",
		why: "TF2 opened without the server to join, so you are not idling.",
	},
	unknown: {
		label: "Server not checked",
		why: "TF2 is open, but the launcher can't see here whether it got your server.",
	},
} as const;

/** What to say instead of "Running", or null while there is no doubt. */
export function idleDoubt(
	idle: IdlePhase | null,
	canStop: boolean
): { label: string; note: string } | null {
	if (idle === null || idle === "running" || idle === "starting") {
		return null;
	}
	const { label, why } = DOUBTS[idle];
	const stop = canStop ? "Stop" : "Close";
	const act =
		idle === "unknown"
			? `If a normal game opened, ${stop.toLowerCase()}`
			: stop;
	return { label, note: `${why} ${act} it and start Idle mode again.` };
}

/**
 * The server the row offers: the one picked here, else the last one Idle
 * mode started on, while it can still be joined; else none, so a start
 * never goes somewhere the player didn't choose. Auto counts as such a pick
 * while the player is signed in and a server can be joined.
 */
export function idlePick(
	servers: readonly Server[],
	chosen: string | null,
	saved: string | undefined,
	signedIn: boolean
): string | null {
	const can = (id: string | null | undefined) =>
		id === AUTO
			? signedIn && servers.length > 0
			: servers.some((server) => server.serverId === id);
	return [chosen, saved].find(can) ?? null;
}

/** The row's name for the server Idle mode runs on; Auto knows its own. */
export function idleServerName(
	servers: readonly Server[] | undefined,
	saved: string | undefined,
	auto: AutoRun | null
): string | null {
	if (auto) {
		return auto.server.name;
	}
	const server = servers?.find((s) => s.serverId === saved);
	return server ? nameOf(server) : null;
}

/** Why Start can't be pressed now, or null. */
export function idleBlocker(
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
