// What the plugins page shows for each plugin: its state, what has it off, the
// note on a change the server has not applied yet, and the search and sorts.
import {
	type PluginServerSummary,
	SERVER_PLUGIN_STATUS_LABELS,
	type ServerPlugin,
} from "@hype/contracts/staff-server-plugins";
import type { Route } from "next";

import type {
	ListFilter,
	ListSort,
} from "@/components/admin/kit/list-tools-rows";
import type { Tone } from "@/components/admin/kit/status-pill";

import {
	ALL_SERVERS_HREF,
	exceptionsHref,
	templateHref,
} from "../server-links";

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

/** If a plugin is on, or which page has it off, with the way there. */
export function pluginPlace(
	plugin: ServerPlugin,
	server: Pick<PluginServerSummary, "id" | "template">
): { href?: Route; label: string } {
	if (plugin.core) {
		return { label: "Always on" };
	}
	if (!plugin.switchable) {
		return { label: "Map config" };
	}
	switch (plugin.offFrom) {
		case "flag":
			return { label: "Off with its feature flag" };
		case "all":
			return { href: ALL_SERVERS_HREF, label: "Off for all servers" };
		case "template":
			if (!server.template) {
				return { label: "Off by its template" };
			}
			return {
				href: `${templateHref(server.template.id)}/plugins` as Route,
				label: "Off by its template",
			};
		case "server":
			return { href: exceptionsHref(server.id), label: "Off on this server" };
		default:
			return {
				label: plugin.neededBy.length > 0 ? "On: others need it" : "On",
			};
	}
}

/** A change the server has not applied yet, in words; null when none. */
export function pendingNote(plugin: ServerPlugin): string | null {
	if (!plugin.pending) {
		return null;
	}
	return plugin.wantedOff
		? "Goes off at the next map change"
		: "Comes back on at the next map change";
}
