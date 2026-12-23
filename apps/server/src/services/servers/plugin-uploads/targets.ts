// Which servers an uploaded plugin goes to (titantf/titan#1749): picked one by
// one, by server template, or by game mode (a mode pack). On a server that has
// it only through a mode pack it loads on that pack's maps alone.
import { packForMap } from "@hype/contracts/staff-server-configs";
import {
	GameServerModel,
	type mongoose,
	type PluginUploadRow,
	ServerConfigModel,
	ServerPluginsModel,
	ServerTemplateModel,
} from "@hype/db";

import { STAFF_PLACE_FIELDS } from "../format";
import type { TemplateDoc } from "../templates/lookup";
import { wantedOff } from "../templates/resolve";

type Id = mongoose.Types.ObjectId;

export interface GroundServer {
	_id: Id;
	address: string;
	alias?: string | null;
	countryId?: string | null;
	flagId?: string | null;
	region?: string | null;
}
interface GroundPack {
	_id: Id;
	matches: string[];
	name: string;
	serverIds: Id[];
}
export interface ReportDoc {
	off?: string[];
	plugins?: { error: string; file: string; status: string }[];
	reportedAt?: Date | null;
	serverId: Id;
}

/** The servers, templates, packs and plugin reports the reads below share. */
export interface Ground {
	packs: GroundPack[];
	reports: Map<string, ReportDoc>;
	servers: GroundServer[];
	templateOf: Map<string, TemplateDoc>;
	templates: TemplateDoc[];
}

/**
 * Everything, or what matters for one server. Four reads side by side, so it
 * never runs on the session of a transaction.
 */
export async function loadGround(serverId: Id | null = null): Promise<Ground> {
	const [servers, templates, packs, reports] = await Promise.all([
		GameServerModel.find(serverId ? { _id: serverId } : {})
			.select(STAFF_PLACE_FIELDS)
			.lean<GroundServer[]>(),
		ServerTemplateModel.find(serverId ? { serverIds: serverId } : {}).lean<
			TemplateDoc[]
		>(),
		ServerConfigModel.find({ kind: "pack" })
			.select("matches name serverIds")
			.lean<GroundPack[]>(),
		ServerPluginsModel.find(serverId ? { serverId } : {})
			.select("off plugins reportedAt serverId")
			.lean<ReportDoc[]>(),
	]);
	const templateOf = new Map<string, TemplateDoc>();
	for (const template of templates) {
		for (const id of template.serverIds) {
			templateOf.set(String(id), template);
		}
	}
	return {
		packs,
		reports: new Map(reports.map((doc) => [String(doc.serverId), doc])),
		servers,
		templateOf,
		templates,
	};
}

/** The mode packs of a server: its template's when it is on one. */
export function packsOf(ground: Ground, serverId: string): GroundPack[] {
	const template = ground.templateOf.get(serverId);
	if (template) {
		const mine = new Set(template.packIds.map(String));
		return ground.packs.filter(({ _id }) => mine.has(String(_id)));
	}
	return ground.packs.filter(({ serverIds }) =>
		serverIds.some((id) => String(id) === serverId)
	);
}

export type UploadMode = "always" | "mode";
type Targets = Pick<PluginUploadRow, "packIds" | "serverIds" | "templateIds">;

const has = (list: readonly Id[], id: string) =>
	list.some((item) => String(item) === id);

/** How a server gets an upload; null when it does not. */
export function modeOn(
	targets: Targets,
	serverId: string,
	ground: Ground
): UploadMode | null {
	const template = ground.templateOf.get(serverId);
	if (
		has(targets.serverIds, serverId) ||
		(template && has(targets.templateIds, String(template._id)))
	) {
		return "always";
	}
	return packsOf(ground, serverId).some(({ _id }) =>
		has(targets.packIds, String(_id))
	)
		? "mode"
		: null;
}

/** Is this map one of the upload's game modes on this server? */
export function onModeMap(
	targets: Targets,
	serverId: string,
	map: string,
	ground: Ground
): boolean {
	const pack = packForMap(packsOf(ground, serverId), map);
	return pack !== null && has(targets.packIds, String(pack._id));
}

/** Every server an upload goes to. */
export const serversOf = (targets: Targets, ground: Ground): string[] =>
	ground.servers
		.map(({ _id }) => String(_id))
		.filter((id) => modeOn(targets, id, ground) !== null);

/** Lowercase plugin files staff switched off on a server, here or by template. */
export function offOn(ground: Ground, serverId: string): Set<string> {
	const off = wantedOff(
		ground.reports.get(serverId)?.off ?? [],
		ground.templateOf.get(serverId)?.plugins
	);
	return new Set(off.map((file) => file.toLowerCase()));
}
