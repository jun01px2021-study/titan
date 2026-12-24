// The plugins page: which plugins a chip and a search keep, the order,
// and the words for a change the server has not applied yet.
import { describe, expect, test } from "bun:test";

import type { ServerPlugin } from "@hype/contracts/staff-server-plugins";

import { applyListTools } from "@/components/admin/kit/list-tools-rows";

import {
	PLUGIN_FILTERS,
	PLUGIN_SORTS,
	pendingNote,
	pluginPlace,
	pluginState,
	pluginText,
	pluginTitle,
} from "./plugin-model";

const plugin = (file: string, patch: Partial<ServerPlugin> = {}) =>
	({
		core: false,
		error: "",
		file,
		name: "",
		neededBy: [],
		offFrom: null,
		pending: false,
		status: "running",
		switchable: true,
		version: "1.0",
		wantedOff: false,
		...patch,
	}) satisfies ServerPlugin;

const PLUGINS = [
	plugin("titan-api.smx", { core: true, name: "Titan API", switchable: false }),
	plugin("funcommands.smx", { name: "Fun Commands" }),
	plugin("broken.smx", { error: "Native missing", status: "failed" }),
	plugin("rtd.smx", { pending: true, wantedOff: true }),
	plugin("old.smx", { status: "disabled", wantedOff: true }),
	plugin("gone.smx", { status: null, wantedOff: true }),
];

const keep = (show: string, q = "", sort = "name") =>
	applyListTools(
		PLUGINS,
		{ q, show, sort },
		{ filters: PLUGIN_FILTERS, sorts: PLUGIN_SORTS, textOf: pluginText }
	).map((p) => p.file);

describe("the list", () => {
	test("each chip keeps its plugins", () => {
		expect(keep("all")).toHaveLength(PLUGINS.length);
		expect(keep("running").sort()).toEqual([
			"funcommands.smx",
			"rtd.smx",
			"titan-api.smx",
		]);
		expect(keep("failed")).toEqual(["broken.smx"]);
		expect(keep("off").sort()).toEqual(["gone.smx", "old.smx", "rtd.smx"]);
		expect(keep("waiting")).toEqual(["rtd.smx"]);
	});

	test("search looks at the file and the name, in any case", () => {
		expect(keep("all", "FUN")).toEqual(["funcommands.smx"]);
		expect(keep("all", " titan api ")).toEqual(["titan-api.smx"]);
		expect(keep("failed", "fun")).toEqual([]);
	});

	test("failed plugins come first, then the waiting ones", () => {
		expect(PLUGIN_SORTS[0]?.value).toBe("trouble");
		expect(keep("all", "", "trouble").slice(0, 2)).toEqual([
			"broken.smx",
			"rtd.smx",
		]);
	});
});

describe("words", () => {
	test("the pill follows the last report", () => {
		expect(pluginState(PLUGINS[1] as ServerPlugin).tone).toBe("good");
		expect(pluginState(PLUGINS[2] as ServerPlugin)).toEqual({
			label: "Failed to load",
			tone: "bad",
		});
		expect(pluginState(PLUGINS[5] as ServerPlugin).label).toBe(
			"Not in the last report"
		);
	});

	test("a change not applied yet says when it will be", () => {
		expect(pendingNote(PLUGINS[3] as ServerPlugin)).toBe(
			"Goes off at the next map change"
		);
		expect(
			pendingNote(plugin("x.smx", { pending: true, status: "disabled" }))
		).toBe("Comes back on at the next map change");
		expect(pendingNote(PLUGINS[1] as ServerPlugin)).toBeNull();
	});

	test("each plugin says if it is on, and what has it off", () => {
		const server = { id: "s1", template: { id: "t1", name: "MvM" } };
		const place = (
			patch: Partial<ServerPlugin>
		): { href?: string; label: string } =>
			pluginPlace(plugin("x.smx", patch), server);
		expect(place({})).toEqual({ label: "On" });
		expect(place({ core: true, switchable: false }).label).toBe("Always on");
		expect(place({ switchable: false }).label).toBe("Map config");
		expect(place({ offFrom: "all", wantedOff: true })).toEqual({
			href: "/admin/servers/templates/all",
			label: "Off for all servers",
		});
		expect(place({ offFrom: "template", wantedOff: true })).toEqual({
			href: "/admin/servers/templates/t1/plugins",
			label: "Off by its template",
		});
		expect(place({ offFrom: "flag", wantedOff: true })).toEqual({
			label: "Off with its feature flag",
		});
		expect(place({ neededBy: ["mvm_speedmode.smx"] })).toEqual({
			label: "On: others need it",
		});
		expect(place({ offFrom: "server", wantedOff: true })).toEqual({
			href: "/admin/servers/s1/exceptions",
			label: "Off on this server",
		});
	});

	test("a plugin without a name goes by its file", () => {
		expect(pluginTitle(PLUGINS[2] as ServerPlugin)).toBe("broken.smx");
		expect(pluginTitle(PLUGINS[1] as ServerPlugin)).toBe("Fun Commands");
	});
});
