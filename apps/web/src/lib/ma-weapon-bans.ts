/** The plugin that takes the banned weapons away on Machine Attacks maps (titantf/titan#1201). */
export const MA_WEAPON_BANS_REPO = "https://github.com/titantf/Machine-Attacks";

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
