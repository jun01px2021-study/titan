// The theme of each game server's map: its sky, light and fog
// (titantf/titan#330). A server reports what is on and why at every map start
// and after every change. Staff choose one in the admin panel (Servers >
// Themes): the choice goes to the server as an `sm_theme` command through the
// command queue, so it is the same as one made in game with `!themes`, the
// server keeps it, and a server that is down gets it when it is back.
import {
	type ServerThemeAsked,
	type ServerThemeFrom,
	type ServerThemeList,
	type ServerThemeState,
	THEME_AUTO,
	THEME_NONE,
	type ThemeWhere,
} from "@hype/contracts/staff-server-themes";
import {
	GameServerModel,
	type mongoose,
	RconCommandModel,
	ServerThemesModel,
} from "@hype/db";
import type { ThemeReportBody } from "@hype/game-contract";

import { HttpError, notFound } from "../../lib/errors";
import { logStaffAction, type StaffActor } from "../admin/logs";
import { addConsoleLines } from "./console/store";
import {
	byPlace,
	connectTarget,
	STAFF_PLACE_FIELDS,
	staffPlace,
} from "./format";
import { queueRconCommand } from "./game";
import { liveHostnames } from "./live-names";
import { themeChoiceTitle } from "./theme-presets";

type Id = mongoose.Types.ObjectId;

export const THEME_NO_REPORT = {
	code: "THEME_NO_REPORT",
	description: "The server has not reported its theme yet",
	status: 409,
};
export const THEME_MAP_CHANGED = {
	code: "THEME_MAP_CHANGED",
	description: "The server runs another map by now",
	status: 409,
};

/** A running server answers within seconds; after this it is not waited for. */
export const ANSWER_WAIT_MS = 90_000;
/** The report comes a second or two after the answer. */
export const REPORT_WAIT_MS = 20_000;

interface ThemesDoc {
	always: string;
	asked?: {
		at: Date;
		commandId: Id;
		map: string;
		theme: string;
		where: string;
	} | null;
	every: string;
	from: string;
	map: string;
	next: string;
	night: boolean;
	now: string;
	reportedAt: Date | null;
	serverId: Id;
	theme: string;
}

interface ServerRow {
	_id: Id;
	address: string;
	alias?: string | null;
	countryId?: string | null;
	enabled?: boolean | null;
	flagId?: string | null;
	region?: string | null;
}

const SERVER_FIELDS = `${STAFF_PLACE_FIELDS} enabled`;

/** POST /api/game/v1/themes/report: replaces the server's last report. */
export async function recordThemeReport(
	serverId: Id,
	report: ThemeReportBody,
	now = new Date()
): Promise<void> {
	await ServerThemesModel.updateOne(
		{ serverId },
		{ $set: { ...report, reportedAt: now } },
		{ upsert: true }
	);
}

/** The server's answers to the last choices, by command. */
async function answersTo(
	docs: readonly (ThemesDoc | null)[]
): Promise<Map<string, string>> {
	const ids = docs.flatMap((doc) => (doc?.asked ? [doc.asked.commandId] : []));
	if (ids.length === 0) {
		return new Map();
	}
	const rows = await RconCommandModel.find({ _id: { $in: ids } })
		.select("response")
		.lean<{ _id: Id; response?: string | null }[]>();
	return new Map(
		rows.flatMap((row) =>
			row.response ? [[String(row._id), row.response] as const] : []
		)
	);
}

function askedOf(
	doc: ThemesDoc | null,
	answers: ReadonlyMap<string, string>,
	now: Date
): ServerThemeAsked | null {
	if (!doc?.asked) {
		return null;
	}
	const { at, commandId, map, theme, where } = doc.asked;
	const answer = answers.get(String(commandId)) ?? null;
	const age = now.getTime() - at.getTime();
	const reported = (doc.reportedAt?.getTime() ?? 0) >= at.getTime();
	return {
		answer,
		at: at.toISOString(),
		map,
		theme,
		waiting: answer ? !reported && age < REPORT_WAIT_MS : age < ANSWER_WAIT_MS,
		where,
	};
}

function stateOf(
	server: ServerRow,
	doc: ThemesDoc | null,
	answers: ReadonlyMap<string, string>,
	hostname: string | undefined,
	now: Date
): ServerThemeState {
	return {
		...staffPlace(server, hostname),
		always: doc?.always ?? "",
		asked: askedOf(doc, answers, now),
		enabled: server.enabled !== false,
		every: doc?.every ?? "",
		from: (doc?.from ?? "nobody") as ServerThemeFrom,
		id: String(server._id),
		map: doc?.map ?? "",
		next: doc?.next ?? "",
		night: doc?.night ?? false,
		now: doc?.now ?? "",
		reportedAt: doc?.reportedAt?.toISOString() ?? null,
		theme: doc?.theme ?? THEME_NONE,
	};
}

/** Every game server with the theme it reported last. */
export async function listThemeServers(
	now = new Date()
): Promise<ServerThemeList> {
	const [servers, docs, names] = await Promise.all([
		GameServerModel.find().select(SERVER_FIELDS).lean<ServerRow[]>(),
		ServerThemesModel.find().lean<ThemesDoc[]>(),
		liveHostnames(),
	]);
	const answers = await answersTo(docs);
	const docOf = new Map(docs.map((doc) => [String(doc.serverId), doc]));
	return {
		items: servers
			.map((server) => {
				const id = String(server._id);
				return stateOf(
					server,
					docOf.get(id) ?? null,
					answers,
					names.get(id),
					now
				);
			})
			.sort(byPlace),
	};
}

async function serverOrThrow(id: string) {
	const server = await GameServerModel.findById(id)
		.select(SERVER_FIELDS)
		.lean<ServerRow>();
	if (!server) {
		throw notFound("Game server not found");
	}
	return server;
}

/** One server's theme, its saved choices and the last one staff sent. */
export async function serverTheme(
	id: string,
	now = new Date()
): Promise<ServerThemeState> {
	const server = await serverOrThrow(id);
	const [doc, names] = await Promise.all([
		ServerThemesModel.findOne({ serverId: server._id }).lean<ThemesDoc>(),
		liveHostnames(),
	]);
	return stateOf(
		server,
		doc,
		await answersTo([doc]),
		names.get(String(server._id)),
		now
	);
}

const WHERE_TEXT: Record<ThemeWhere, (map: string) => string> = {
	always: (map) => `for ${map}, always`,
	every: () => "for every map",
	now: (map) => `for ${map}, until it ends`,
};

/**
 * Send a choice to a server. `map` is the map staff were looking at: a choice
 * for "this map now" is refused when another one runs by then, here and again
 * on the server.
 */
export async function chooseTheme(
	actor: StaffActor,
	id: string,
	input: { map: string; theme: string; where: ThemeWhere },
	now = new Date()
): Promise<ServerThemeState> {
	const server = await serverOrThrow(id);
	const doc = await ServerThemesModel.findOne({
		serverId: server._id,
	}).lean<ThemesDoc>();
	if (!doc?.reportedAt) {
		throw new HttpError(
			409,
			THEME_NO_REPORT.code,
			"This server has not reported its theme yet. It does at its next map start."
		);
	}
	const { map, theme, where } = input;
	if (where === "now" && map !== doc.map) {
		throw new HttpError(
			409,
			THEME_MAP_CHANGED.code,
			`${map} is over: the server runs ${doc.map} now. Choose again for that map.`
		);
	}
	const title = await themeChoiceTitle(theme);
	const command = `sm_theme ${theme === THEME_NONE ? "off" : theme} ${where} ${map}`;
	const queued = await queueRconCommand({
		command,
		issuerSteamId: actor.steamId,
		issuerUserId: actor.id,
		serverId: server._id,
	});
	await ServerThemesModel.updateOne(
		{ serverId: server._id },
		{ $set: { asked: { at: now, commandId: queued._id, map, theme, where } } }
	);
	const what =
		theme === THEME_AUTO ? "took back the theme" : `chose the theme "${title}"`;
	await logStaffAction(
		actor,
		`${what} ${WHERE_TEXT[where](map)} on ${connectTarget(server)} (${server._id})`,
		{ hostname: "RCON" }
	);
	await addConsoleLines(server._id, [{ by: actor.name, text: `> ${command}` }]);
	return serverTheme(id, now);
}
