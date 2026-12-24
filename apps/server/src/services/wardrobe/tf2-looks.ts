import { UNUSUAL_EFFECTS } from "@hype/contracts/unusual-effect-list";
import type { WardrobeItem } from "@hype/contracts/wardrobe-catalog";
import {
	type EffectGroup,
	type Tf2Wardrobe,
	tf2Wardrobe,
	tf2WardrobeBlurb,
	tf2WardrobeId,
	tf2WardrobeImage,
} from "@hype/contracts/wardrobe-tf2";
import {
	clipTitle,
	TF_CLASSES,
	type TfClass,
	tauntClipsFor,
} from "@hype/tf-equipped";
import { z } from "zod";

import {
	Tf2CatalogUnavailable,
	type Tf2JsonSource,
} from "../tf2/catalog/json-source";
import { tf2JsonSource } from "../tf2/catalog/source";
import { createLookData } from "../tf2/creations/look-data";

/** A Wardrobe item, with what only TF2's own looks have. */
export interface LookItem extends WardrobeItem {
	/** The classes that can do it; missing for all of them. */
	classes?: string[];
	group?: EffectGroup;
}

const clipsSchema = z.object({
	clips: z.array(
		z.object({ category: z.string(), name: z.string(), title: z.string() })
	),
});
type Clip = z.infer<typeof clipsSchema>["clips"][number];
type ClassClips = Readonly<Record<TfClass, readonly Clip[]>>;

export interface TauntRow {
	classes: readonly string[];
	name: string;
	/** A full address, or null while there is no picture. */
	picture: string | null;
}

/** An item of its own, or none when an older item shows the same. */
function lookItem(
	look: Tf2Wardrobe,
	name: string,
	has: {
		classes?: readonly TfClass[];
		group?: EffectGroup;
		image?: string;
	} = {}
): LookItem[] {
	const id = tf2WardrobeId(look);
	if (!tf2Wardrobe(id)) {
		return [];
	}
	const classes =
		has.classes && has.classes.length < TF_CLASSES.length
			? [...has.classes]
			: undefined;
	return [
		{
			blurb: tf2WardrobeBlurb({ classes, group: has.group, id, name }),
			...(classes ? { classes } : {}),
			...(has.group ? { group: has.group } : {}),
			id,
			image: has.image ?? tf2WardrobeImage(id),
			kind: look.kind,
			name,
		},
	];
}

/** Every Unusual effect there is, by TF2's own name. */
export const TF2_EFFECT_ITEMS: readonly LookItem[] = UNUSUAL_EFFECTS.flatMap(
	({ id, kind, name }) =>
		lookItem({ effect: id, kind: "unusual" }, name, { group: kind })
);

const TAUNT_PREFIX = /^Taunt: /;

/** The taunts at least one class has the animation of, and a held moment of each. */
function tauntItems(
	taunts: Readonly<Record<string, TauntRow>>,
	clips: ClassClips
): LookItem[] {
	const able = Object.entries(taunts).flatMap(([key, row]) => {
		const taunt = Number(key);
		const classes = TF_CLASSES.filter(
			(cls) =>
				row.classes.includes(cls) &&
				tauntClipsFor(taunt, cls).some((clip) =>
					clips[cls].some((has) => has.name === clip)
				)
		);
		const name = row.name.replace(TAUNT_PREFIX, "");
		return classes.length > 0
			? [{ classes, image: row.picture ?? undefined, name, taunt }]
			: [];
	});
	return [
		...able.flatMap(({ classes, image, name, taunt }) =>
			lookItem({ kind: "taunt", taunt }, name, { classes, image })
		),
		...able.flatMap(({ classes, name, taunt }) =>
			lookItem({ kind: "stance", taunt }, `${name} Pose`, { classes })
		),
	];
}

/** Weapon sets that are the same thing on every class. The others ("item1")
 * are another weapon on each, so each class has an item of its own. */
const SHARED_SET =
	/^(?:stand|crouch)_(?:primary|secondary|melee|melee_allclass)$/;

const POSE_NAME: Readonly<Record<string, string>> = {
	loser: "Loser Pose",
	menu_idle: "Class Select Pose",
	winner: "Winner Pose",
};

const SET_TITLE = /^(.+?), (.+)$/;
const WORD_START = /(?<=^|[\s-])[a-z]/g;
const UPPER = /[A-Z]/;

/** "Crouch, all-class melee" reads "All-Class Melee Crouch". */
function stanceName(cls: TfClass, clip: Clip): string {
	const title = clipTitle(cls, clip);
	const [, move, set] = SET_TITLE.exec(title) ?? [];
	if (!(move && set)) {
		return POSE_NAME[clip.name] ?? `${title} Pose`;
	}
	const weapon = UPPER.test(set)
		? set
		: set.replace(WORD_START, (letter) => letter.toUpperCase());
	return `${weapon} ${move}`;
}

/** The standing clips and poses of the nine classes. */
function clipStances(clips: ClassClips): LookItem[] {
	const shared = new Map<string, { classes: TfClass[]; name: string }>();
	const own: LookItem[] = [];
	for (const cls of TF_CLASSES) {
		for (const clip of clips[cls]) {
			const pose = clip.category === "pose";
			if (!(pose || clip.category === "stance")) {
				continue;
			}
			const name = stanceName(cls, clip);
			if (pose || SHARED_SET.test(clip.name)) {
				const entry = shared.get(clip.name) ?? { classes: [], name };
				entry.classes.push(cls);
				shared.set(clip.name, entry);
			} else {
				own.push(
					...lookItem({ clip: clip.name, kind: "stance", only: cls }, name, {
						classes: [cls],
					})
				);
			}
		}
	}
	return [
		...[...shared].flatMap(([clip, { classes, name }]) =>
			lookItem({ clip, kind: "stance" }, name, { classes })
		),
		...own,
	];
}

export interface Tf2Looks {
	/** The item with this id; undefined when TF2 has none. Throws
	 * Tf2CatalogUnavailable while the data of a taunt or stance can't be read. */
	find: (id: string) => Promise<LookItem | undefined>;
	/** Every item. While TF2's data can't be read, the effects alone. */
	list: () => Promise<readonly LookItem[]>;
}

export function createTf2Looks(source: Tf2JsonSource): Tf2Looks {
	const data = createLookData(source);
	const checked = new WeakMap<object, readonly Clip[]>();
	let built: { from: readonly unknown[]; items: readonly LookItem[] } | null =
		null;

	async function clipsOf(cls: TfClass): Promise<readonly Clip[]> {
		const name = `anims/${cls}.json`;
		const raw = await source.load(name);
		const known = checked.get(raw as object);
		if (known) {
			return known;
		}
		const result = clipsSchema.safeParse(raw);
		if (!result.success) {
			throw new Tf2CatalogUnavailable(
				`${name} does not have the shape the Wardrobe expects`,
				result.error
			);
		}
		checked.set(raw as object, result.data.clips);
		return result.data.clips;
	}

	/** Taunts and stances. The source gives the same objects until it reads
	 * its files again, so they are put together once per read. */
	async function animated(): Promise<readonly LookItem[]> {
		const [{ items: taunts }, ...lists] = await Promise.all([
			data.taunts(),
			...TF_CLASSES.map(clipsOf),
		]);
		const from = [taunts, ...lists];
		if (built?.from.every((part, i) => part === from[i])) {
			return built.items;
		}
		const clips = Object.fromEntries(
			TF_CLASSES.map((cls, i) => [cls, lists[i] ?? []])
		) as unknown as ClassClips;
		const items = [...tauntItems(taunts, clips), ...clipStances(clips)];
		built = { from, items };
		return items;
	}

	return {
		async find(id) {
			const look = tf2Wardrobe(id);
			if (!look) {
				return;
			}
			const items =
				look.kind === "unusual" ? TF2_EFFECT_ITEMS : await animated();
			return items.find((item) => item.id === id);
		},
		async list() {
			try {
				return [...TF2_EFFECT_ITEMS, ...(await animated())];
			} catch (error) {
				if (error instanceof Tf2CatalogUnavailable) {
					return TF2_EFFECT_ITEMS;
				}
				throw error;
			}
		},
	};
}

let looks: Tf2Looks | undefined;

/** The running server's TF2 looks. */
export function tf2Looks(): Tf2Looks {
	looks ??= createTf2Looks(tf2JsonSource());
	return looks;
}
