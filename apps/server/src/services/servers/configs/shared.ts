// What the config service files share: the stored shape, the answers of a
// refused save, and the rows staff get.
import {
	ALL_SERVERS_KEY,
	CONFIG_LEVEL_LABELS,
	type ConfigContent,
	type ConfigKind,
	parseConfigKey,
	type ServerConfig,
	type ServerConfigList,
	type ServerConfigSummary,
	serverKey,
} from "@hype/contracts/staff-server-configs";
import { GameServerModel, type mongoose, ServerConfigModel } from "@hype/db";

import { HttpError, notFound } from "../../../lib/errors";
import { byPlace, STAFF_PLACE_FIELDS, staffPlace } from "../format";
import { liveHostnames } from "../live-names";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export interface ConfigDoc extends ConfigContent {
	_id: Id;
	key: string;
	kind: ConfigKind;
	revision: number;
	updatedAt: Date;
}

/** Runs in the transaction of a save: the staff log row belongs to it. */
export type LogSave = (text: string, session: Session) => Promise<unknown>;

export const PACK_NAME_TAKEN = {
	code: "PACK_NAME_TAKEN",
	description: "Another game mode has this name (case is ignored)",
	status: 409,
};
export const CONFIG_CHANGED = {
	code: "CONFIG_CHANGED",
	description: "Somebody saved this config after `revision` was read",
	status: 409,
};
export const PACK_IN_USE = {
	code: "PACK_IN_USE",
	description: "A server template still uses this game mode",
	status: 409,
};
export const PACKS_CLASH = {
	code: "PACKS_CLASH",
	description: "Two game modes of one template would be for the same maps",
	status: 409,
};

export const configGone = () => notFound("Config not found");
export const changedError = () =>
	new HttpError(
		409,
		CONFIG_CHANGED.code,
		"Somebody else saved this config. Reload it and make your change again."
	);

export const EMPTY: ConfigContent = {
	description: "",
	maps: [],
	matches: [],
	name: "",
	plugins: [],
	settings: [],
};

export const contentOf = (doc: ConfigContent): ConfigContent => ({
	description: doc.description,
	maps: doc.maps.map(({ map, plugins, settings }) => ({
		map,
		plugins,
		settings,
	})),
	matches: doc.matches,
	name: doc.name,
	plugins: doc.plugins,
	settings: doc.settings,
});

/** What a config that nobody saved yet looks like: empty, revision 0. */
interface Level extends ConfigContent {
	key: string;
	kind: ConfigKind;
	revision: number;
	updatedAt: Date | null;
}
const unsaved = (key: string, kind: ConfigKind): Level => ({
	...EMPTY,
	key,
	kind,
	revision: 0,
	updatedAt: null,
});

/** `name`: a game mode has its own, a server config goes by the server's address. */
const toSummary = (level: Level, name: string): ServerConfigSummary => ({
	description: level.description,
	key: level.key,
	kind: level.kind,
	mapCount: level.maps.length,
	matches: level.matches,
	name,
	pluginCount: level.plugins.length,
	revision: level.revision,
	settingCount: level.settings.length,
	updatedAt: level.updatedAt?.toISOString() ?? null,
});

export const toConfig = (level: Level, name: string): ServerConfig => {
	const { maps, plugins, settings } = contentOf(level);
	return { ...toSummary(level, name), maps, plugins, settings };
};

export const listServers = () =>
	GameServerModel.find().select(`${STAFF_PLACE_FIELDS} enabled`).lean();

export async function listConfigs(): Promise<ServerConfigList> {
	const [docs, rows, names] = await Promise.all([
		ServerConfigModel.find()
			.sort({ name: 1 })
			.collation({ locale: "en", strength: 2 })
			.lean<ConfigDoc[]>(),
		listServers(),
		liveHostnames(),
	]);
	const servers = rows
		.map((row) => ({
			...staffPlace(row, names.get(String(row._id))),
			row,
		}))
		.sort(byPlace);
	const byKey = new Map(docs.map((doc) => [doc.key, doc]));
	const levelOf = (key: string, kind: ConfigKind) =>
		byKey.get(key) ?? unsaved(key, kind);
	return {
		items: [
			toSummary(levelOf(ALL_SERVERS_KEY, "all"), CONFIG_LEVEL_LABELS.all),
			...docs
				.filter((doc) => doc.kind === "pack")
				.map((doc) => toSummary(doc, doc.name)),
			...servers.map((server) =>
				toSummary(
					levelOf(serverKey(String(server.row._id)), "server"),
					server.name
				)
			),
		],
		servers: servers.map(({ row, ...place }) => ({
			...place,
			enabled: row.enabled !== false,
			id: String(row._id),
		})),
	};
}

/** Kind and display name of a key, or 404 when there is no such thing. */
export async function targetOf(key: string): Promise<{
	kind: ConfigKind;
	/** Null for a game mode: it has its own name. */
	name: string | null;
}> {
	const parsed = parseConfigKey(key);
	if (!parsed) {
		throw configGone();
	}
	if (parsed.kind !== "server") {
		return {
			kind: parsed.kind,
			name: parsed.kind === "all" ? CONFIG_LEVEL_LABELS.all : null,
		};
	}
	const server = await GameServerModel.findById(parsed.id)
		.select(STAFF_PLACE_FIELDS)
		.lean();
	if (!server) {
		throw configGone();
	}
	return { kind: "server", name: staffPlace(server).name };
}

export async function getConfig(key: string): Promise<ServerConfig> {
	const [{ kind, name }, doc] = await Promise.all([
		targetOf(key),
		ServerConfigModel.findOne({ key }).lean<ConfigDoc>(),
	]);
	if (kind === "pack" && !doc) {
		throw configGone();
	}
	return toConfig(doc ?? unsaved(key, kind), name ?? doc?.name ?? "");
}
