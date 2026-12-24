// Who shows a pose in its tile (#1968), and in what: the class that was asked
// for, else the one the player last wore in game that can do it, in that look.
import type { WardrobeKind } from "@hype/contracts/wardrobe-catalog";
import type { WornClassLook } from "@hype/contracts/worn-look";
import type { ClassCatalog, MercSpec } from "@hype/tf-stage";

import { wornSpec } from "@/components/worn-look/worn-spec";
import type { TfClass } from "@/lib/class-avatar";

import { wardrobeMerc } from "./wardrobe-models";

export interface PoseFigureOf {
	cls: TfClass;
	/** What he wears; null as the class comes. */
	look: WornClassLook | null;
}

/** `looks` are the player's own, the newest first; `able` can do the pose. */
export function poseFigure(
	able: readonly TfClass[],
	asked: string | undefined,
	looks: readonly WornClassLook[]
): PoseFigureOf {
	const wanted = able.find((one) => one === asked);
	const look = looks.find((one) =>
		wanted ? one.class === wanted : able.includes(one.class)
	);
	const cls =
		wanted ??
		look?.class ??
		able.find((one) => one === "soldier") ??
		able[0] ??
		"soldier";
	return { cls, look: look ?? null };
}

/** The figure in the pose; null when it has none. A tile draws no effect. */
export function poseSpec(
	item: { id: string; kind: WardrobeKind },
	{ cls, look }: PoseFigureOf,
	catalog: ClassCatalog | null
): MercSpec | null {
	const spec =
		look && catalog
			? wornSpec(catalog, look, { [item.kind]: item.id })
			: wardrobeMerc(item, cls, look?.team ?? "red", catalog);
	if (!spec?.act) {
		return null;
	}
	const { unusual: _none, ...plain } = spec;
	return plain;
}
