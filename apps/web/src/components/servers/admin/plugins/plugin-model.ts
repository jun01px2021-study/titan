// What the plugins page shows for each plugin: its state, the note on a
// switch the server has not applied yet, and the search, filters and sorts.
import {
	SERVER_PLUGIN_STATUS_LABELS,
	type ServerPlugin,
} from "@hype/contracts/staff-server-plugins";

import type {
	ListFilter,
	ListSort,
} from "@/components/admin/kit/list-tools-rows";
import type { Tone } from "@/components/admin/kit/status-pill";

/** The title of a plugin: its own name, else its file. */
export const pluginTitle = (plugin: ServerPlugin): string =>
	plugin.name || plugin.file;

const byTitle = (a: ServerPlugin, b: ServerPlugin): number =>
	pluginTitle(a).localeCompare(pluginTitle(b));

/** The chips above the list. */
export const PLUGIN_FILTERS: readonly ListFilter<ServerPlugin>[] = [
	{ label: "Failed", match: (p) => p.status === "failed", value: "failed" },
	{
		label: "Waiting for map change",
		match: (p) => p.pending,
		value: "waiting",
	},
	{ label: "Running", match: (p) => p.status === "running", value: "running" },
	{
		label: "Off",
		match: (p) => p.wantedOff || p.status === "disabled",
		value: "off",
	},
];

/** Failed first, then the ones a map change still has to apply. */
const trouble = (p: ServerPlugin): number => {
	if (p.status === "failed") {
		return 0;
	}
	return p.pending ? 1 : 2;
};

export const PLUGIN_SORTS: readonly ListSort<ServerPlugin>[] = [
	{
		compare: (a, b) => trouble(a) - trouble(b) || byTitle(a, b),
		label: "Problems first",
		value: "trouble",
	},
	{ compare: byTitle, label: "Name", value: "name" },
];

/** What the search reads. */
export const pluginText = (p: ServerPlugin): string => `${p.name} ${p.file}`;

/** The status pill of a plugin as of the server's last report. */
export function pluginState(plugin: ServerPlugin): {
	label: string;
	tone: Tone;
} {
	switch (plugin.status) {
		case "running":
			return { label: SERVER_PLUGIN_STATUS_LABELS.running, tone: "good" };
		case "failed":
			return { label: SERVER_PLUGIN_STATUS_LABELS.failed, tone: "bad" };
		case "disabled":
			return { label: SERVER_PLUGIN_STATUS_LABELS.disabled, tone: "neutral" };
		default:
			return { label: "Not in the last report", tone: "neutral" };
	}
}

/** A switch the server has not applied yet, in words; null when none. */
export function pendingNote(plugin: ServerPlugin): string | null {
	if (!plugin.pending) {
		return null;
	}
	return plugin.wantedOff
		? "Goes off at the next map change"
		: "Comes back on at the next map change";
}
