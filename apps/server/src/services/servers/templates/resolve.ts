// What a server template means for a server (titantf/titan#690, #1746), in
// one place: which pool it plays, which plugin files are off, and what the
// server applies per map. Pure, so the rules are tested without a database
// (resolve.test.ts); the reads are in ./lookup.ts.
import type {
	ConfigPlugin,
	ResolvedConfig,
} from "@hype/contracts/staff-server-configs";
import type { ServerPluginOffFrom } from "@hype/contracts/staff-server-plugins";
import {
	type ConfigsCurrentResponse,
	isSwitchablePlugin,
	type TemplateRef,
} from "@hype/game-contract";

/** What these rules read of a template. */
export interface TemplateRules<PoolId> {
	plugins: readonly ConfigPlugin[];
	poolId: PoolId | null;
}

/**
 * The pool a server plays: its template's pool wins over the pool staff gave
 * the server itself. A template without a pool leaves the server's own.
 */
export function poolOf<PoolId>(
	own: PoolId | null | undefined,
	template: TemplateRules<PoolId> | null | undefined
): PoolId | null {
	return template?.poolId ?? own ?? null;
}

/** A plugin file that is off on a server, and the level that has it off. */
export interface OffPlugin {
	file: string;
	from: ServerPluginOffFrom;
}

/** The plugin lists that hold for a whole server, whatever its map. */
export interface PluginLevels {
	/** The All servers template: every server reads it, with a template or not. */
	all: readonly ConfigPlugin[];
	/** Files staff switched off one by one before the exceptions. */
	own: readonly string[];
	/** The server's exceptions. */
	server: readonly ConfigPlugin[];
	/** Empty for a server on no template. */
	template: readonly ConfigPlugin[];
}

/**
 * The files a server moves to `plugins/disabled/`, each once: a later level
 * wins, so an exception that has a plugin on keeps it although the template
 * has it off. Left out are the core plugins (titan-api, titan-server) and
 * names below `disabled/` (a map config loads those; off is how they already
 * are).
 */
export function offPlugins(levels: PluginLevels): OffPlugin[] {
	const out = new Map<string, OffPlugin>();
	const apply = (from: ServerPluginOffFrom, file: string, on: boolean) => {
		const key = file.toLowerCase();
		if (key.startsWith("disabled/") || !isSwitchablePlugin(file)) {
			return;
		}
		if (on) {
			out.delete(key);
		} else {
			out.set(key, { file: out.get(key)?.file ?? file, from });
		}
	};
	const applyList = (
		from: ServerPluginOffFrom,
		plugins: readonly ConfigPlugin[]
	) => {
		for (const { name, on } of plugins) {
			apply(from, `${name}.smx`, on);
		}
	};
	applyList("all", levels.all);
	applyList("template", levels.template);
	for (const file of levels.own) {
		apply("server", file, false);
	}
	applyList("server", levels.server);
	return [...out.values()];
}

/**
 * GET /configs/current from the resolved config of a server and map: every
 * setting, and only the plugins a game mode or a map line decides (what holds
 * for the whole server is in GET /plugins/wanted).
 */
export function currentConfigs(
	resolved: Pick<ResolvedConfig, "plugins" | "settings">,
	template: TemplateRef | null
): ConfigsCurrentResponse {
	return {
		plugins: resolved.plugins
			.filter((entry) => entry.from === "pack" || entry.from === "map")
			.map((entry) => ({ name: entry.name, on: entry.value === "on" })),
		settings: resolved.settings.map(({ name, value }) => ({ name, value })),
		template,
	};
}
