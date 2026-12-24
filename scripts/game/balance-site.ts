// The website's side of game/tests/balance-lists.sh (titantf/titan#1706): it
// answers a TF2 server as GET /balance/:list and POST /balance/:list/loaded do,
// with the lists the website itself makes from the config files.
//
//   version 0  nobody changed a list
//   version 1  one weapon of each list is changed
//   version 2  rolled back to version 0: a new version with the old values
//
//   bun scripts/game/balance-site.ts <port>
//   POST /version/<0 | 1 | 2>   what the lists are from now on
//
// It writes "<list> asked: version 1" and "<list> in use: version 1".
import { serve } from "bun";
import { balanceBans } from "../../packages/contracts/src/balance/bans";
import { baseWeapon } from "../../packages/contracts/src/balance/base";
import {
	balanceDiffs,
	balanceWeapons,
} from "../../packages/contracts/src/balance/changes";
import {
	BAN,
	type BalanceChange,
	type BalanceListId,
	isBanList,
} from "../../packages/contracts/src/balance/lists";
import type { BalanceListResponse } from "../../packages/game-contract/src/domains/balance";

const LIST_PATH = /^\/api\/game\/v1\/balance\/([a-z0-9-]+)(\/loaded)?$/u;
const VERSION_PATH = /^\/version\/([0-2])$/u;

/** The weapon with one value changed, all its other attributes as they are. */
function change(
	list: BalanceListId,
	id: string,
	name: string,
	value: string
): BalanceChange {
	const attributes = baseWeapon(list, id)?.attributes ?? [];
	if (!attributes.some((row) => row.name === name)) {
		throw new Error(`${list}: ${id} has no "${name}" any more`);
	}
	return {
		attributes: attributes.map((row) =>
			row.name === name ? { ...row, value } : row
		),
		id,
	};
}

/** Version 1 of each list; game/tests/balance-lists.sh looks for these. */
const CHANGED = new Map<BalanceListId, BalanceChange[]>([
	["ff2", [change("ff2", "tf_weapon_bat", "damage bonus", "2")]],
	[
		"ma-bans",
		[
			{ attributes: [BAN], id: "56", reason: "Banned by the test" },
			{ attributes: [BAN], id: "230", reason: "Banned by the test" },
			{ attributes: [], id: "752" },
		],
	],
	["x10", [change("x10", "10", "damage bonus", "1.5")]],
	[
		"x1000-mvm",
		[change("x1000-mvm", "tf_weapon_bat", "damage bonus HIDDEN", "5")],
	],
]);

let live = 0;
/** What the server said it uses. */
const used = new Map<string, number>();

const changesOf = (list: BalanceListId, version: number) =>
	version === 1 ? (CHANGED.get(list) ?? []) : [];

function weapons(
	list: BalanceListId,
	version: number
): BalanceListResponse["weapons"] {
	const changes = changesOf(list, version);
	if (isBanList(list)) {
		return balanceBans(list, changes).map(({ keys, name, reason }) => ({
			attributes: [BAN],
			keys,
			name,
			reason,
		}));
	}
	return version === 0
		? []
		: balanceWeapons(list, changes).map(({ attributes, keys }) => ({
				attributes,
				keys,
			}));
}

function answer(list: BalanceListResponse["list"]): BalanceListResponse {
	const version = CHANGED.has(list) ? live : 0;
	const had = used.get(list) ?? version;
	return {
		changed:
			had === version
				? []
				: balanceDiffs(
						list,
						changesOf(list, had),
						changesOf(list, version)
					).map(({ name }) => name),
		list,
		version,
		weapons: weapons(list, version),
	};
}

const isGameList = (list: string): list is BalanceListResponse["list"] =>
	list === "x1000" || CHANGED.has(list as BalanceListId);

async function respond(request: Request): Promise<Response> {
	const { pathname } = new URL(request.url);
	const version = VERSION_PATH.exec(pathname)?.[1];
	if (version) {
		live = Number(version);
		console.log(`the lists are now version ${live}`);
		return Response.json({ ok: true });
	}
	if (pathname === "/api/game/v1/ping") {
		return Response.json({ serverTime: Math.floor(Date.now() / 1000) });
	}
	const [, list = "", loaded] = LIST_PATH.exec(pathname) ?? [];
	if (!isGameList(list)) {
		return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
	}
	if (loaded) {
		const body = (await request.json()) as { version: number };
		used.set(list, body.version);
		console.log(`${list} in use: version ${body.version}`);
		return Response.json({ ok: true });
	}
	const body = answer(list);
	console.log(`${list} asked: version ${body.version}`);
	return Response.json(body);
}

const site = serve({
	fetch: respond,
	hostname: "127.0.0.1",
	port: Number(process.argv[2]),
});
console.log(`listening on ${site.port}`);
