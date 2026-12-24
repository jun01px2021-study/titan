// Gold weapons: every Australium, the Golden Frying Pan, the Golden Wrench
// and the Saxxy. TF2 makes one gold by drawing the plain weapon's model in
// another skin: a dark brown texture, and over it a gold reflection wherever
// that texture's alpha says so. The converted models carry only the plain
// skin (a near-black pan, a grey wrench), so the stage lays both on:
// skins/gold.json (tools/tf-assets/gold.py) says which gold texture a
// material takes, and skins/cubemaps/cubemap_gold001.webp is the reflection,
// as a sphere map.

import type * as Three from "three";

import { fetchJsonOnce, skinIndexUrl, skinTextureUrl } from "./assets";
import { type PromiseCache, promiseCache } from "./cache";
import { type SkinLook, skinIndexSchema, skinLookup } from "./team-skins";
import { eachMesh, materialsOf } from "./tree";

/** The gold reflection, by its path under TF2's materials/. */
export const GOLD_SHINE = "cubemaps/cubemap_gold001";
/** How strongly the gold reflects, red, green and blue: the materials'
 * $envmaptint is 2.5, 2.5, 1.15. */
const SHINE_TINT = "vec3( 2.5, 2.5, 1.15 )";

/** The reflection added where the map's alpha is high. The sphere map is
 * read by the way the surface faces the camera, so the shine moves over the
 * weapon as it turns. */
const GOLD_FRAGMENT = `#ifdef USE_MAP
	vec3 goldEye = normalize( vViewPosition );
	vec3 goldRight = normalize( vec3( goldEye.z, 0.0, - goldEye.x ) );
	vec3 goldUp = cross( goldEye, goldRight );
	vec2 goldUv = vec2( dot( goldRight, normal ), dot( goldUp, normal ) ) * 0.48 + 0.5;
	outgoingLight += texture2D( goldShine, goldUv ).rgb * ${SHINE_TINT} * texture2D( map, vMapUv ).a;
#endif
#include <opaque_fragment>`;

/** Each gold material's reflection. Not in userData: three copies that
 * through JSON when a material is cloned. */
const shines = new WeakMap<Three.Material, Three.Texture>();

/** The reflection of a gold material, or undefined for any other. */
export function shineOf(material: Three.Material): Three.Texture | undefined {
	return shines.get(material);
}

/** Puts the gold reflection into a lit shader whose material has a map. */
export function goldShader(
	shader: Three.WebGLProgramParametersWithUniforms,
	shine: Three.Texture
): void {
	shader.uniforms.goldShine = { value: shine };
	shader.fragmentShader = `uniform sampler2D goldShine;\n${shader.fragmentShader.replace(
		"#include <opaque_fragment>",
		GOLD_FRAGMENT
	)}`;
}

/** Turns one material gold, after it is painted (paintItem). It keeps its
 * own copy of both pictures, so freeing it leaves them for the next weapon. */
function gild(
	material: Three.MeshStandardMaterial,
	map: Three.Texture,
	shine: Three.Texture
) {
	const own = shine.clone();
	material.map?.dispose();
	material.map = map.clone();
	// Its alpha is where it shines, not where it is see-through.
	material.alphaTest = 0;
	material.transparent = false;
	material.depthWrite = true;
	shines.set(material, own);
	material.addEventListener("dispose", () => own.dispose());
	material.onBeforeCompile = (shader) => goldShader(shader, own);
	material.customProgramCacheKey = () => "gold";
	material.needsUpdate = true;
}

type Textures = PromiseCache<Three.Texture>;

/** The pictures of each asset folder, loaded once a page. */
const loaded = new Map<string, Textures>();

function texturesOf(THREE: typeof Three, base: string): Textures {
	let textures = loaded.get(base);
	if (!textures) {
		const loader = new THREE.TextureLoader();
		textures = promiseCache(async (path) => {
			const texture = await loader.loadAsync(skinTextureUrl(base, path));
			texture.colorSpace = THREE.SRGBColorSpace;
			if (path !== GOLD_SHINE) {
				// As glTF lays its textures: not flipped, repeating.
				texture.flipY = false;
				texture.wrapS = THREE.RepeatWrapping;
				texture.wrapT = THREE.RepeatWrapping;
			}
			return texture;
		});
		loaded.set(base, textures);
	}
	return textures;
}

async function goldLooks(base: string): Promise<Record<string, SkinLook>> {
	const raw = await fetchJsonOnce<unknown>(skinIndexUrl(base, "gold"));
	return skinIndexSchema.parse(raw).materials;
}

/**
 * Finds what an item needs to be gold and answers the step that turns it
 * gold, or null when TF2 has no gold for it or a picture did not load (it
 * stays plain then). Ask before the item takes a team's skin, whose textures
 * hide the names the index goes by; run the step after it is painted.
 */
export async function goldFor(
	THREE: typeof Three,
	base: string,
	root: Three.Object3D
): Promise<(() => void) | null> {
	try {
		const find = skinLookup(await goldLooks(base));
		const wanted = new Map<Three.MeshStandardMaterial, string>();
		eachMesh(root, (mesh) => {
			for (const material of materialsOf(mesh)) {
				const standard = material as Three.MeshStandardMaterial;
				const map = find(standard.name, standard.map?.name)?.map;
				if (map) {
					wanted.set(standard, map);
				}
			}
		});
		if (wanted.size === 0) {
			return null;
		}
		const textures = texturesOf(THREE, base);
		const shine = await textures.get(GOLD_SHINE);
		const steps = await Promise.all(
			[...wanted].map(async ([material, path]) => {
				const map = await textures.get(path);
				return () => gild(material, map, shine);
			})
		);
		return () => {
			for (const step of steps) {
				step();
			}
		};
	} catch {
		return null;
	}
}
