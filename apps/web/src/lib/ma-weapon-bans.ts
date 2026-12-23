/**
 * Machine Attacks weapon bans (titantf/titan#1201). The list is `weapon-bans.json` on main of
 * titantf/Machine-Attacks, the same file the game plugin `ma-weapon-bans` is built from, so a
 * change there reaches the servers and this site without a titan deploy. Read at most every
 * 10 minutes; when GitHub cannot be reached or the file does not parse, the copy below is shown.
 */

export interface MaWeaponBan {
	/** TF2 item index. */
	id: number;
	name: string;
	/** Class that carries it ("Sniper"). */
	playerClass: string;
	/** Why it is banned, as players read it in game. */
	reason: string;
	/** The report or issue behind the ban. */
	source: string;
}

export const MA_WEAPON_BANS_URL =
	"https://raw.githubusercontent.com/titantf/Machine-Attacks/main/weapon-bans.json";

export const MA_WEAPON_BANS_REPO = "https://github.com/titantf/Machine-Attacks";

const REVALIDATE_SECONDS = 600;

/** The list as of 23 Dec 2026, shown when the repo file cannot be read. */
export const MA_WEAPON_BANS_FALLBACK: readonly MaWeaponBan[] = [
	{
		id: 752,
		name: "Hitman's Heatmaker",
		playerClass: "Sniper",
		reason:
			"With max firing speed and extra bullets per shot, its Focus fires so many shots that everyone else on the server crashes.",
		source: "https://github.com/titantf/Issue-Tracking/issues/85",
	},
	{
		id: 441,
		name: "Cow Mangler 5000",
		playerClass: "Soldier",
		reason:
			"Players used its upgrades to crash other players' games on purpose.",
		source: "https://github.com/titantf/Issue-Tracking/issues/41",
	},
	{
		id: 526,
		name: "Machina",
		playerClass: "Sniper",
		reason:
			"Banned on the old Machine Attacks servers together with the Heatmaker. No crash report is on file, so it stays banned until it is tested.",
		source: "https://github.com/titantf/titan/issues/1201",
	},
	{
		id: 30_665,
		name: "Shooting Star",
		playerClass: "Sniper",
		reason:
			"It is a reskin of the Machina and can crash the server the same way on Machine Attacks maps.",
		source: "https://github.com/titantf/titan/issues/1674",
	},
];

const text = (v: unknown, max: number): string | null =>
	typeof v === "string" && v.trim() !== "" && v.length <= max ? v : null;

/** The repo file's `weapons`, or null when any entry is not what the plugin needs. */
export function parseMaWeaponBans(data: unknown): MaWeaponBan[] | null {
	const weapons = (data as { weapons?: unknown } | null)?.weapons;
	if (!Array.isArray(weapons) || weapons.length === 0 || weapons.length > 100) {
		return null;
	}
	const out: MaWeaponBan[] = [];
	for (const entry of weapons as unknown[]) {
		if (typeof entry !== "object" || entry === null) {
			return null;
		}
		const w = entry as Record<string, unknown>;
		const { id } = w;
		const name = text(w.name, 63);
		const playerClass = text(w.class, 15);
		const reason = text(w.reason, 191);
		const source = text(w.source, 300);
		if (
			typeof id !== "number" ||
			!Number.isInteger(id) ||
			id < 0 ||
			!(name && playerClass && reason && source?.startsWith("https://"))
		) {
			return null;
		}
		out.push({ id, name, playerClass, reason, source });
	}
	return out;
}

export async function loadMaWeaponBans(): Promise<readonly MaWeaponBan[]> {
	try {
		const res = await fetch(MA_WEAPON_BANS_URL, {
			next: { revalidate: REVALIDATE_SECONDS },
			signal: AbortSignal.timeout(5000),
		});
		if (!res.ok) {
			return MA_WEAPON_BANS_FALLBACK;
		}
		return parseMaWeaponBans(await res.json()) ?? MA_WEAPON_BANS_FALLBACK;
	} catch {
		return MA_WEAPON_BANS_FALLBACK;
	}
}

const MA_MAP_PREFIXES = ["mvm_ma_", "mvm_machine_attacks_", "ma_"];
const MA_NAME = /machine attacks/i;

/** A server that runs Machine Attacks now: its name says so, or its map or mission is one. */
export function runsMachineAttacks(server: {
	alias?: string | null;
	state?: { hostname?: string; map?: string; mission?: string } | null;
}): boolean {
	const name = `${server.state?.hostname ?? ""} ${server.alias ?? ""}`;
	const map = (server.state?.map ?? "").toLowerCase();
	return (
		MA_NAME.test(name) ||
		MA_MAP_PREFIXES.some((p) => map.startsWith(p)) ||
		(server.state?.mission ?? "").toLowerCase().includes("machineattacks")
	);
}
