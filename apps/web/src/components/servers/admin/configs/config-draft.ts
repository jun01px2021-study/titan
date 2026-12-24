// The unsaved state of the config editor: what staff changed on the page
// before they press Save. Pure, so every edit is covered by a test.
import {
	CONFIG_NAME_MAX,
	type ConfigContent,
	type ConfigKind,
	type ConfigPart,
	cleanPlugin,
	configProblem,
	type ServerConfig,
} from "@hype/contracts/staff-server-configs";

export type ConfigDraft = ConfigContent;

/** Where an edit goes: the config itself, or one map of a game mode. */
export type PartTarget = { map: string } | null;

export const draftOf = ({
	description,
	maps,
	matches,
	name,
	plugins,
	settings,
}: ServerConfig): ConfigDraft => ({
	description,
	maps,
	matches,
	name,
	plugins,
	settings,
});

const same = (a: unknown, b: unknown) =>
	JSON.stringify(a) === JSON.stringify(b);

/** The fields to send: only what differs from the saved config. */
export function draftChanges(
	draft: ConfigDraft,
	saved: ConfigDraft
): Partial<ConfigDraft> {
	const name = draft.name.trim();
	const description = draft.description.trim();
	const out: Partial<ConfigDraft> = {};
	if (name !== saved.name) {
		out.name = name;
	}
	if (description !== saved.description) {
		out.description = description;
	}
	for (const field of ["maps", "matches", "plugins", "settings"] as const) {
		if (!same(draft[field], saved[field])) {
			Object.assign(out, { [field]: draft[field] });
		}
	}
	return out;
}

/** Why the draft cannot be saved, in words; null when it can. */
export function draftProblem(
	draft: ConfigDraft,
	kind: ConfigKind
): string | null {
	if (kind === "pack") {
		const name = draft.name.trim();
		if (!name) {
			return "Give the game mode a name.";
		}
		if (name.length > CONFIG_NAME_MAX) {
			return `A name has at most ${CONFIG_NAME_MAX} characters.`;
		}
	}
	const problem = configProblem(draft, kind);
	return problem ? `${problem}.` : null;
}

const keyOf = (name: string) => name.toLowerCase();

/** Switch a plugin on or off here; a new name goes at the end. */
export function setPlugin<T extends ConfigPart>(
	part: T,
	name: string,
	on: boolean
): T {
	const clean = cleanPlugin(name);
	const at = part.plugins.findIndex((p) => keyOf(p.name) === keyOf(clean));
	const plugins =
		at === -1
			? [...part.plugins, { name: clean, on }]
			: part.plugins.map((p, i) => (i === at ? { ...p, on } : p));
	return { ...part, plugins };
}

export function setSetting<T extends ConfigPart>(
	part: T,
	name: string,
	value: string
): T {
	const clean = name.trim();
	const at = part.settings.findIndex((s) => keyOf(s.name) === keyOf(clean));
	const settings =
		at === -1
			? [...part.settings, { name: clean, value }]
			: part.settings.map((s, i) => (i === at ? { ...s, value } : s));
	return { ...part, settings };
}

export const removePlugin = <T extends ConfigPart>(
	part: T,
	name: string
): T => ({
	...part,
	plugins: part.plugins.filter((p) => keyOf(p.name) !== keyOf(name)),
});

export const removeSetting = <T extends ConfigPart>(
	part: T,
	name: string
): T => ({
	...part,
	settings: part.settings.filter((s) => keyOf(s.name) !== keyOf(name)),
});

/** Add what a pasted `.cfg` holds; a name already here takes the new value. */
export function addPart<T extends ConfigPart>(part: T, add: ConfigPart): T {
	let next = part;
	for (const plugin of add.plugins) {
		next = setPlugin(next, plugin.name, plugin.on);
	}
	for (const setting of add.settings) {
		next = setSetting(next, setting.name, setting.value);
	}
	return next;
}

/** The part an edit goes to: the config, or the map of a game mode. */
export function partOf(draft: ConfigDraft, target: PartTarget): ConfigPart {
	if (!target) {
		return draft;
	}
	const map = draft.maps.find((m) => keyOf(m.map) === keyOf(target.map));
	return map ?? { plugins: [], settings: [] };
}

/** Apply `edit` to the config, or to one map of a game mode. */
export function editPart(
	draft: ConfigDraft,
	target: PartTarget,
	edit: (part: ConfigPart) => ConfigPart
): ConfigDraft {
	if (!target) {
		const { plugins, settings } = edit(draft);
		return { ...draft, plugins, settings };
	}
	return {
		...draft,
		maps: draft.maps.map((m) =>
			keyOf(m.map) === keyOf(target.map) ? { ...m, ...edit(m) } : m
		),
	};
}

/** A map of the game mode with its own plugins and settings, empty at first. */
export function addMap(draft: ConfigDraft, map: string): ConfigDraft {
	const name = map.trim();
	if (!name || draft.maps.some((m) => keyOf(m.map) === keyOf(name))) {
		return draft;
	}
	return {
		...draft,
		maps: [...draft.maps, { map: name, plugins: [], settings: [] }],
	};
}

export const removeMap = (draft: ConfigDraft, map: string): ConfigDraft => ({
	...draft,
	maps: draft.maps.filter((m) => keyOf(m.map) !== keyOf(map)),
});

const LIST_RE = /[\s,]+/;

/** `vsh_*, ff2_*` or one per line: the maps a game mode is for. */
export function parseMatches(text: string): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const word of text.split(LIST_RE)) {
		if (word && !seen.has(keyOf(word))) {
			seen.add(keyOf(word));
			out.push(word);
		}
	}
	return out;
}
