// A merc's team skin. Class models and items are converted in their RED
// look; skins/blu.json (tools/tf-assets/skins.py) says, per RED material,
// what BLU changes: another texture, another tint. A BLU merc wears the
// same loaded model with those swapped in, so a model is loaded once
// whichever team wears it:
//
// - the class body's materials are shared by every clone of the model, so
//   a BLU body gets twins, made once per stage and shared by every BLU clone;
// - an item's materials are its own (one load per merc), so they change in
//   place, before the item is painted.

import type * as Three from "three";
import { z } from "zod";

import { fetchJsonOnce, skinIndexUrl, skinTextureUrl } from "./assets";
import { promiseCache } from "./cache";
import { hexColorSchema } from "./hex-color";
import type { StageKit } from "./kit";
import type { TeamId } from "./team";
import { eachMesh, materialsOf } from "./tree";

export const SKIN_INDEX_VERSION = 1;

const skinLookSchema = z
	.object({
		/** The team's texture, by its path under TF2's materials/. */
		map: z.string().min(1).max(300).optional(),
		/** The team's unpainted tint, "#rrggbb". */
		tint: hexColorSchema.optional(),
	})
	.strict();

export type SkinLook = z.infer<typeof skinLookSchema>;

/** skins/<team>.json: what the team changes, by RED material path. */
export const skinIndexSchema = z.object({
	materials: z.record(z.string(), skinLookSchema),
	version: z.literal(SKIN_INDEX_VERSION),
});

const BACKSLASHES = /\\/g;
const MATERIALS_PREFIX = /^\/?materials\//;
const VMT_EXTENSION = /\.vmt$/;

/** A material's path as the skin index keys it: the TF2 material path the
 * converter names it by, lower case, forward slashes, no materials/ or
 * .vmt. */
export function materialKey(name: string): string {
	return name
		.toLowerCase()
		.replace(BACKSLASHES, "/")
		.replace(MATERIALS_PREFIX, "")
		.replace(VMT_EXTENSION, "");
}

/** Blender keeps 63 bytes of a name, and a second material cut to the same
 * 63 loses one more; anything this long may be cut short. */
const CUT_NAME_LENGTH = 59;

type Looks = Readonly<Record<string, SkinLook>>;

/** Finds a material's team look by its name and its base texture's name.
 * A long TF2 path comes out of the converter cut short ("…/xmas2013_jacket
 * _s2/xmas2" for "…/xmas2013_jacket_s2_1"), so a name not in the index
 * that may be cut is read as the start of a key, and of the keys it starts
 * the one whose own last part the texture is named after (its "<name>" or
 * "<name>_…", the longest when several are) is it. No match keeps the RED
 * look. */
export function skinLookup(
	looks: Looks
): (name: string, textureName?: string) => SkinLook | undefined {
	const keys = Object.keys(looks);
	const found = new Map<string, string | null>();
	return (name, textureName = "") => {
		const key = materialKey(name);
		if (key in looks || key.length < CUT_NAME_LENGTH) {
			return looks[key];
		}
		const texture = textureName.toLowerCase();
		const memo = `${key}\n${texture}`;
		let match = found.get(memo);
		if (match === undefined) {
			match = cutKeyMatch(keys, key, texture);
			found.set(memo, match);
		}
		return match === null ? undefined : looks[match];
	};
}

function cutKeyMatch(
	keys: readonly string[],
	start: string,
	texture: string
): string | null {
	let best: string | null = null;
	let bestLength = 0;
	for (const key of keys) {
		if (!key.startsWith(start)) {
			continue;
		}
		const own = key.slice(key.lastIndexOf("/") + 1);
		const named = texture === own || texture.startsWith(`${own}_`);
		if (named && own.length > bestLength) {
			best = key;
			bestLength = own.length;
		}
	}
	return best;
}

/** The tint key the converter writes on an item material (materials.ts
 * reads it when it paints the item). */
const TINT_EXTRA = "rn_tint";

export interface TeamSkin {
	/** The team it is (only BLU so far: RED is the models' own look). */
	team: TeamId;
	/** A class model clone in the team's skin: its shared materials swapped
	 * for the team's twins. Call it before any item is put on. */
	wearBody: (root: Three.Object3D) => Promise<void>;
	/** An item in the team's skin, its own materials changed in place.
	 * Call it before the item is painted. */
	wearItem: (root: Three.Object3D) => Promise<void>;
}

export interface TeamSkins {
	/** Frees every texture and twin made. */
	dispose: () => void;
	/** True when the site has the team's skins (RED always: the models'
	 * own look). */
	has: (team: TeamId) => Promise<boolean>;
	/** The team's skin, or null for RED (the models' own look). */
	skin: (team: TeamId) => Promise<TeamSkin | null>;
}

export function createTeamSkins(kit: StageKit, base: string): TeamSkins {
	const { THREE } = kit;
	const loader = new THREE.TextureLoader();
	const textures = promiseCache(async (path): Promise<Three.Texture> => {
		const loaded = await loader.loadAsync(skinTextureUrl(base, path));
		// As glTF lays its textures: not flipped, sRGB, repeating.
		loaded.flipY = false;
		loaded.colorSpace = THREE.SRGBColorSpace;
		loaded.wrapS = THREE.RepeatWrapping;
		loaded.wrapT = THREE.RepeatWrapping;
		return loaded;
	});
	/** A team without an index (not converted yet) wears the RED look. */
	const indexes = promiseCache(async (team): Promise<Looks> => {
		try {
			const raw = await fetchJsonOnce<unknown>(skinIndexUrl(base, team));
			return skinIndexSchema.parse(raw).materials;
		} catch {
			return {};
		}
	});
	const twins = new Map<Three.Material, Promise<Three.Material>>();

	/** The team's texture, or null when it does not load (the RED one
	 * stays). */
	function texture(look: SkinLook): Promise<Three.Texture | null> {
		return look.map
			? textures.get(look.map).catch(() => null)
			: Promise.resolve(null);
	}

	function bodyTwin(material: Three.Material, look: SkinLook) {
		let twin = twins.get(material);
		if (!twin) {
			twin = texture(look).then((map) => {
				const made = material.clone() as Three.MeshStandardMaterial;
				made.name = material.name;
				if (map) {
					made.map = map;
				}
				if (look.tint) {
					made.color.multiply(new THREE.Color(look.tint));
				}
				return made;
			});
			twins.set(material, twin);
		}
		return twin;
	}

	async function wearItemMaterial(material: Three.Material, look: SkinLook) {
		const standard = material as Three.MeshStandardMaterial;
		const map = await texture(look);
		if (map) {
			standard.map?.dispose();
			// A copy on the same image: the item frees its own copy, the image
			// stays for every other merc wearing it.
			standard.map = map.clone();
		}
		if (look.tint) {
			standard.userData[TINT_EXTRA] = look.tint;
		}
		standard.needsUpdate = true;
	}

	function skinFor(team: TeamId, looks: Looks): TeamSkin {
		const find = skinLookup(looks);
		const lookOf = (material: Three.Material) =>
			find(
				material.name,
				(material as Three.MeshStandardMaterial).map?.name ?? undefined
			);
		return {
			team,
			async wearBody(root) {
				const swaps: Promise<void>[] = [];
				eachMesh(root, (mesh) => {
					const own = materialsOf(mesh);
					if (!own.some(lookOf)) {
						return;
					}
					const worn = own.map((material) => {
						const look = lookOf(material);
						return look ? bodyTwin(material, look) : material;
					});
					swaps.push(
						Promise.all(worn).then((materials) => {
							mesh.material = Array.isArray(mesh.material)
								? materials
								: (materials[0] as Three.Material);
						})
					);
				});
				await Promise.all(swaps);
			},
			async wearItem(root) {
				const changes: Promise<void>[] = [];
				eachMesh(root, (mesh) => {
					for (const material of materialsOf(mesh)) {
						const look = lookOf(material);
						if (look) {
							changes.push(wearItemMaterial(material, look));
						}
					}
				});
				await Promise.all(changes);
			},
		};
	}

	return {
		dispose() {
			for (const twin of twins.values()) {
				twin.then((made) => made.dispose()).catch(() => undefined);
			}
			twins.clear();
			for (const pending of textures.pending()) {
				pending.then((loaded) => loaded.dispose()).catch(() => undefined);
			}
		},
		async has(team) {
			if (team === "red") {
				return true;
			}
			return Object.keys(await indexes.get(team)).length > 0;
		},
		async skin(team) {
			if (team === "red") {
				return null;
			}
			return skinFor(team, await indexes.get(team));
		},
	};
}
