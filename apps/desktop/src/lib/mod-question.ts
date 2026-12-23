// What the launcher asks before it installs a GameBanana mod
// (components/mod-window.tsx): which of the mods in the file, what else in
// `tf/custom` has the same files, and its settings files (pure, unit tested).
import type { ModClash, ModPart, ModQuestion } from "./gamebanana";
import { goesIn, type PlanCheck } from "./huds";

/** Every one replaces every other, such as the colours of a HUD: pick one. */
export const pickOne = (parts: readonly ModPart[]) =>
	parts.length > 1 &&
	parts.every((part) => part.overlaps.length === parts.length - 1);

/** The picked parts in the order of the list, after a tick. */
export function tick(
	parts: readonly ModPart[],
	picked: readonly string[],
	id: string,
	on: boolean
): string[] {
	if (pickOne(parts)) {
		return on ? [id] : [...picked];
	}
	return parts
		.filter((part) => (part.id === id ? on : picked.includes(part.id)))
		.map((part) => part.id);
}

const taken = (parts: readonly ModPart[], picked: readonly string[]) =>
	parts.filter((part) => picked.includes(part.id));

/** How many settings files the picked parts have. */
export const configCount = (
	parts: readonly ModPart[],
	picked: readonly string[]
) => taken(parts, picked).reduce((sum, part) => sum + part.configs, 0);

/** Something goes in: a part that is only settings files needs its tick. */
export const canInstall = (
	parts: readonly ModPart[],
	picked: readonly string[],
	configs: boolean
) => taken(parts, picked).some((part) => configs || part.files > part.configs);

function byName(clashes: readonly ModClash[]): ModClash[] {
	const all = new Map<string, ModClash>();
	for (const clash of clashes) {
		const files = (all.get(clash.name)?.files ?? 0) + clash.files;
		all.set(clash.name, { ...clash, files });
	}
	return [...all.values()];
}

/** TF2 reads `tf/custom` by name and keeps the first copy of a file. */
const readsFirst = (name: string, key: string) =>
	name.toLowerCase() < key.toLowerCase();

const sameFiles = (count: number) =>
	count === 1 ? "1 of the same files" : `${count} of the same files`;

export function questionChecks(
	{ key, parts }: Pick<ModQuestion, "key" | "parts">,
	picked: readonly string[]
): PlanCheck[] {
	const chosen = taken(parts, picked);
	const makesRoom = byName(chosen.flatMap((part) => part.turnsOff));
	const clashes = byName(chosen.flatMap((part) => part.conflicts));
	const mixed = chosen.filter((part) =>
		part.overlaps.some((id) => picked.includes(id))
	);
	return [
		goesIn(key),
		...makesRoom.map(
			({ label }): PlanCheck => ({
				text: "TF2 can use only one of them. It gets parked, not deleted.",
				title: `${label} is turned off`,
				tone: "swap",
			})
		),
		...clashes.map(
			({ files, label, name }): PlanCheck => ({
				text: readsFirst(name, key)
					? `TF2 keeps using the ones of ${label}. Turn it off to see this mod's.`
					: "TF2 uses the ones of this mod.",
				title: `${label} has ${sameFiles(files)}`,
				tone: "info",
			})
		),
		...(mixed.length > 1
			? [
					{
						text: "The one lower in the list is used for those.",
						title: `${mixed.map((part) => part.name).join(" and ")} share files`,
						tone: "info" as const,
					},
				]
			: []),
	];
}
