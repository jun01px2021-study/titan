// The catalog the backpack's skeleton is measured from while the class's
// real one loads. It is never shown: Skullet lays the backpack out unseen
// from it and draws a block per tile. Its tiles load no icon (Tf2ItemTile
// skips the picture inside a sample). Enough items of every kind to fill the
// backpack's window, and enough facts for its filters.

import type { CatalogEntry, ClassCatalog } from "@hype/tf-stage";

const PER_KIND = 40;
const KINDS = [
	"primary",
	"secondary",
	"melee",
	"pda2",
	"cosmetic",
	"taunt",
] as const;

/** One of every fact a filter reads, so its row is as full as the real one. */
const SAMPLE_FACTS: readonly Partial<CatalogEntry>[] = [
	{ c: 1, d: 1, k: "stock", p: 1, r: ["hat"] },
	{ c: 3, e: "halloween", f: 1, r: ["glasses"], y: 1 },
	{ e: "smissmas", k: "reskin", r: ["back"] },
];

function sampleItems(): Record<string, CatalogEntry> {
	const items: Record<string, CatalogEntry> = {};
	for (const [k, kind] of KINDS.entries()) {
		for (let n = 0; n < PER_KIND; n += 1) {
			const defindex = k * PER_KIND + n + 1;
			items[String(defindex)] = {
				...SAMPLE_FACTS[n % SAMPLE_FACTS.length],
				i: "sample",
				m: `sample/${defindex}`,
				n: "Item name",
				s: kind,
			};
		}
	}
	return items;
}

export const SAMPLE_CATALOG: ClassCatalog = {
	class: "sample",
	items: sampleItems(),
	stock: {},
	v: 1,
};
