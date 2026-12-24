/**
 * Staff console: the plugins of each game server
 * (`/api/servers/admin/plugins*`, titantf/titan#690).
 *
 * A server reports the plugins SourceMod loaded at every map start
 * (`POST /api/game/v1/plugins/report`) and reads the files that are off
 * (`GET /api/game/v1/plugins/wanted`). It moves those to `plugins/disabled/`
 * at the next map change. This list only shows them: a plugin is switched on
 * the All servers template, in the server's template or as an exception of the
 * server (titantf/titan#1746), or goes off with the feature flag it belongs to
 * (titantf/titan#329).
 * Response types only; the rules live in `@hype/game-contract`
 * (domains/server-plugins.ts).
 */

import type { StaffServerPlace } from "./staff-server-place";

/** How a plugin stood at the server's last report. */
export type ServerPluginStatus = "running" | "failed" | "disabled";

export const SERVER_PLUGIN_STATUS_LABELS: Record<ServerPluginStatus, string> = {
	disabled: "Off",
	failed: "Failed to load",
	running: "Running",
};

/** Where an off plugin is switched; `flag`: with its feature flag. */
export type ServerPluginOffFrom = "all" | "flag" | "server" | "template";

/** One game server on the plugins list: name, country, region and address. */
export interface PluginServerSummary extends StaffServerPlace {
	/** Plugins per status in the last report. */
	counts: Record<ServerPluginStatus, number>;
	enabled: boolean;
	id: string;
	/** Files that are off, on any level. */
	offCount: number;
	/** Switches the server has not applied yet (its last report differs). */
	pending: number;
	/** When the server last read the switched-off list; null = never. */
	readAt: string | null;
	/** The revision it got then. */
	readRevision: number | null;
	/** When the server last reported its plugins; null = never. */
	reportedAt: string | null;
	/**
	 * Goes up by one when the plugins of all servers, of the server's template
	 * or of the server were saved; 0 = never.
	 */
	revision: number;
	/** The server template the server is on; null when none. */
	template: { id: string; name: string } | null;
}

export interface PluginServerList {
	items: PluginServerSummary[];
}

/** One plugin of a server: its last report plus what staff want. */
export interface ServerPlugin {
	/** A protected plugin (`PLUGIN_CORE_FILES`): never switched off. */
	core: boolean;
	/** SourceMod's load error ("" unless it failed). */
	error: string;
	/** File relative to `plugins/`, e.g. `titan-mvm.smx`. */
	file: string;
	/** `myinfo` name ("" when unknown). */
	name: string;
	/** Switched off, but on because these files of the server need it. */
	neededBy: string[];
	/** The level that has it off, where it is switched; null: it is on. */
	offFrom: ServerPluginOffFrom | null;
	/** The server has not applied the switch yet: it does at the next map change. */
	pending: boolean;
	/** Null: not in the last report (an off file the server does not have). */
	status: ServerPluginStatus | null;
	/** Can be switched off: not core, and not loaded from `plugins/disabled/` by a map config. */
	switchable: boolean;
	version: string;
	/** Off on one of the levels. */
	wantedOff: boolean;
}

export interface ServerPluginList {
	plugins: ServerPlugin[];
	server: PluginServerSummary;
}
