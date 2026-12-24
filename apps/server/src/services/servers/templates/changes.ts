// What a save of a server template changed, in words for the staff log and
// the version list (titantf/titan#690).
import type { TemplateContent } from "@hype/contracts/staff-server-templates";

/** Names shown in a change, the rest counted. */
const NAMES_SHOWN = 5;

const keyOf = (name: string) => name.toLowerCase();

function listed(names: readonly string[]): string {
	const shown = names.slice(0, NAMES_SHOWN).join(", ");
	const more = names.length - NAMES_SHOWN;
	return more > 0 ? `${shown} and ${more} more` : shown;
}

/** Entries added, removed or changed between two lists of name/value. */
function listChange(
	what: string,
	before: readonly { name: string; value: string }[],
	after: readonly { name: string; value: string }[]
): string[] {
	const old = new Map(before.map((entry) => [keyOf(entry.name), entry]));
	const now = new Map(after.map((entry) => [keyOf(entry.name), entry]));
	const added = after.filter((entry) => !old.has(keyOf(entry.name)));
	const removed = before.filter((entry) => !now.has(keyOf(entry.name)));
	const changed = after.filter((entry) => {
		const was = old.get(keyOf(entry.name));
		return was !== undefined && was.value !== entry.value;
	});
	return [
		added.length > 0
			? `${what} added: ${listed(added.map((e) => `${e.name} ${e.value}`))}`
			: "",
		removed.length > 0
			? `${what} removed: ${listed(removed.map((e) => e.name))}`
			: "",
		changed.length > 0
			? `${what} changed: ${listed(changed.map((e) => `${e.name} ${e.value}`))}`
			: "",
	].filter(Boolean);
}

const plugins = (content: TemplateContent) =>
	content.plugins.map(({ name, on }) => ({ name, value: on ? "on" : "off" }));

/**
 * The change from `before` to `after`; "" when nothing changed. `poolName`
 * and `packName` name a pool and a game mode by id.
 */
export function describeTemplateChange(
	before: TemplateContent,
	after: TemplateContent,
	poolName: (id: string) => string,
	packName: (id: string) => string
): string {
	const parts: string[] = [];
	if (before.name !== after.name) {
		parts.push(`renamed to ${after.name}`);
	}
	if (before.description !== after.description) {
		parts.push("description changed");
	}
	if (before.poolId !== after.poolId) {
		parts.push(
			after.poolId
				? `map pool ${poolName(after.poolId)}`
				: "no map pool (servers keep their own rotation)"
		);
	}
	const packsAdded = after.packIds.filter((id) => !before.packIds.includes(id));
	const packsRemoved = before.packIds.filter(
		(id) => !after.packIds.includes(id)
	);
	if (packsAdded.length > 0) {
		parts.push(`game modes added: ${listed(packsAdded.map(packName))}`);
	}
	if (packsRemoved.length > 0) {
		parts.push(`game modes removed: ${listed(packsRemoved.map(packName))}`);
	}
	parts.push(...listChange("plugins", plugins(before), plugins(after)));
	parts.push(...listChange("settings", before.settings, after.settings));
	return parts.join("; ");
}
