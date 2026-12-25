// Makes the Discord roles of the Maniac titles (#779). The backend names the
// roles that are missing and those to look after (/roles/due, `maniac`); this
// part makes a missing one, once, and reports its id. A role is made with a
// name and a colour and nothing else: no permissions, not listed apart, not
// to be mentioned. Discord puts a new role at the bottom, so it is below the
// bot's own. No role is ever changed or deleted here.
//
// Discord may have made a role whose answer or report was lost. Such a role is
// taken over instead of making a second one, only when everything fits: name,
// colour, no permissions, and made after the backend first asked for it.
import type { BackendPost } from "./backend-post";

/** After a failure: Discord refused, or something is down. */
const PAUSE_MS = 60 * 60_000;
/** The backend's clock may be this far ahead of Discord's. */
const CLOCK_SLACK_MS = 60_000;
const SNOWFLAKE = /^\d{15,22}$/;
/** A Discord id holds its time from bit 22 on, in ms since 2015. */
const ID_TIME_UNIT = 4_194_304n;
const DISCORD_EPOCH_MS = 1_420_070_400_000;
const NO_PERMISSIONS = "0";

export interface ManiacRoleDeps {
	backend: BackendPost;
	/** One call on the server ("/roles"); throws unless success or refusal. */
	discord: (method: string, path: string, body?: unknown) => Promise<Response>;
	guildId: string;
	log: (line: string) => void;
	now?: () => number;
}

interface Make {
	color: number;
	name: string;
	since: number;
	title: string;
}

interface Check {
	roleId: string;
	title: string;
}

interface GuildRole {
	color?: unknown;
	id: string;
	name?: unknown;
	permissions?: unknown;
}

const rowsOf = (value: unknown): Record<string, unknown>[] =>
	Array.isArray(value)
		? value.filter((row) => typeof row === "object" && row !== null)
		: [];

const makesOf = (value: unknown): Make[] =>
	rowsOf(value).flatMap(({ color, name, since, title }) =>
		typeof color === "number" &&
		typeof name === "string" &&
		name !== "" &&
		typeof since === "number" &&
		typeof title === "string"
			? [{ color, name, since, title }]
			: []
	);

const checksOf = (value: unknown): Check[] =>
	rowsOf(value).flatMap(({ roleId, title }) =>
		typeof roleId === "string" && typeof title === "string"
			? [{ roleId, title }]
			: []
	);

const rolesOf = (value: unknown): GuildRole[] =>
	rowsOf(value).flatMap((row) =>
		typeof row.id === "string" && SNOWFLAKE.test(row.id)
			? [{ ...row, id: row.id }]
			: []
	);

const madeAt = (id: string): number =>
	Number(BigInt(id) / ID_TIME_UNIT) + DISCORD_EPOCH_MS;

/** Whether `role` is the one an earlier round made for `make`. */
const isOurs = (role: GuildRole, make: Make): boolean =>
	role.name === make.name &&
	role.color === make.color &&
	role.permissions === NO_PERMISSIONS &&
	madeAt(role.id) >= make.since - CLOCK_SLACK_MS;

/** Does what `/roles/due` asks for in `maniac`. Throws when it could not. */
export function createManiacRoles(deps: ManiacRoleDeps) {
	const { backend, discord, guildId, log, now = Date.now } = deps;
	let pausedUntil = 0;

	async function guildRoles(): Promise<GuildRole[]> {
		const res = await discord("GET", "/roles");
		if (!res.ok) {
			await res.body?.cancel();
			throw new Error("the bot may not read the roles of this server");
		}
		const roles = rolesOf(await res.json());
		// @everyone has the server's own id. A list without it is not the list.
		if (!roles.some((role) => role.id === guildId)) {
			throw new Error("discord sent no list of roles");
		}
		return roles;
	}

	async function create({ color, name }: Make): Promise<string> {
		const res = await discord("POST", "/roles", {
			color,
			hoist: false,
			mentionable: false,
			name,
			permissions: NO_PERMISSIONS,
		});
		if (!res.ok) {
			await res.body?.cancel();
			throw new Error(
				"Discord refused to make a role: the bot needs Manage Roles"
			);
		}
		const [role] = rolesOf([await res.json()]);
		if (!role) {
			throw new Error("discord sent no id for a new role");
		}
		log(`presence: roles: made the role ${JSON.stringify(name)}`);
		return role.id;
	}

	async function work(make: Make[], check: Check[]): Promise<void> {
		const roles = await guildRoles();
		for (const { roleId, title } of check) {
			const state = roles.some((role) => role.id === roleId) ? "kept" : "gone";
			// biome-ignore lint/performance/noAwaitInLoops: one role at a time
			await backend("/roles/maniac", { roleId, state, title });
		}
		for (const role of make) {
			const known = roles.find((one) => isOurs(one, role));
			// biome-ignore lint/performance/noAwaitInLoops: one role at a time
			const roleId = known ? known.id : await create(role);
			await backend("/roles/maniac", {
				roleId,
				state: "made",
				title: role.title,
			});
		}
	}

	return async (asked: unknown): Promise<void> => {
		const { check, make } = (asked ?? {}) as {
			check?: unknown;
			make?: unknown;
		};
		const makes = makesOf(make);
		const checks = checksOf(check);
		if (makes.length + checks.length === 0 || now() < pausedUntil) {
			return;
		}
		try {
			await work(makes, checks);
		} catch (err) {
			pausedUntil = now() + PAUSE_MS;
			throw err;
		}
	};
}
