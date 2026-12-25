// The sheen of a Specialized or Professional Killstreak weapon: a band of
// light in the sheen's colour that runs over it. TF2 draws the weapon a second
// time for it (weapon_sheen_pass, Source SDK 2013): a cube texture reflected
// off its surface, in the sheen's colour, seen only where one picture of a
// 60 picture band lets it through (sheen-plane.ts says where the band lies).
// The stage works the same light into the weapon's own material, so it comes
// with gold, paint and every look. Both textures are the game's, exported by
// tools/tf-assets/sheen.py next to the unusual effects.

import type * as Three from "three";

import { type PromiseCache, promiseCache } from "./cache";
import { type Killstreaked, sheenColours } from "./killstreaks";
import { type Points, sheenPlane, sheenUvs } from "./sheen-plane";
import type { TeamId } from "./team";
import { eachMesh, materialsOf } from "./tree";

const FILES = "/assets/tf2/fx-all/fx/tex/";
/** What the band reflects: the six faces of the cube in a row, +x, -x, +y,
 * -y, +z, -z in the game's axes. */
const CUBE = `${FILES}cubemaps__cubemap_sheen001.png`;
/** The running band: its pictures, eight in a row. */
const BAND = `${FILES}effects__animatedsheen__animatedsheen0.png`;

/** The game plays the band at 25 pictures a second and starts again after
 * the last. */
const RATE = 25;
const PICTURES = 60;
/** What stands still for reduced motion, on a slow device and in a picture of
 * him: the band just past the middle of the weapon. On the middle itself (27)
 * his hands and head hide most of it on a Rocket Launcher, Scattergun, Medi
 * Gun or Grenade Launcher; here it shows on every class's weapon. */
export const STILL_PICTURE = 30;
/** An Australium's sheen is this much brighter. */
const AUSTRALIUM = 1.8;

/** The picture of the band to show at this second; null is standing still. */
export function sheenPicture(seconds: number | null): number {
	if (seconds === null) {
		return STILL_PICTURE;
	}
	return Math.floor(RATE * Math.max(seconds, 0)) % PICTURES;
}

const VERTEX = `#include <uv_vertex>
	vSheenUv = sheenUv;`;

/** The game leaves the first picture out, and starts the band again where a
 * weapon goes past the picture's edge. The reflection is looked up in the
 * game's axes: z is up, and x is the way three's z points. */
const FRAGMENT = `if ( sheenPicture > 0.5 ) {
		vec3 sheenBack = reflect( - normalize( vViewPosition ), nonPerturbedNormal );
		vec3 sheenWay = ( vec4( sheenBack, 0.0 ) * viewMatrix ).xyz;
		vec3 sheenLight = textureCube( sheenCube, sheenWay.zxy ).rgb * sheenTint * 10.0;
		vec2 sheenAt = clamp( fract( vSheenUv ), 0.5 / 128.0, 127.5 / 128.0 );
		vec2 sheenCell = vec2( mod( sheenPicture, 8.0 ), floor( sheenPicture / 8.0 ) );
		vec3 sheenBand = texture2D( sheenPictures, ( sheenCell + sheenAt ) / 8.0 ).rgb;
		float sheenCover = max( sheenLight.r, max( sheenLight.g, sheenLight.b ) ) * sheenBand.r;
		outgoingLight = mix( outgoingLight, clamp( sheenLight * sheenBand, 0.0, 1.0 ), clamp( sheenCover, 0.0, 1.0 ) );
	}
#include <opaque_fragment>`;

/** What a material needs for its sheen. */
export interface Sheen {
	cube: Three.CubeTexture;
	/** The picture of the band shown now, one for the whole weapon. */
	picture: { value: number };
	pictures: Three.Texture;
	/** The sheen's colour, 0 to 1, as the game multiplies it in. */
	tint: Three.Vector3;
}

/** Each material's sheen. Not in userData, as gold.ts says. */
const sheens = new WeakMap<Three.Material, Sheen>();

/** The sheen on a material, or undefined for one without. */
export function sheenOf(material: Three.Material): Sheen | undefined {
	return sheens.get(material);
}

/** Puts the sheen into a lit shader, over its paint and gold. The mesh needs
 * its `sheenUv` (sheenFor's lay). */
export function sheenShader(
	shader: Three.WebGLProgramParametersWithUniforms,
	{ cube, picture, pictures, tint }: Sheen
): void {
	Object.assign(shader.uniforms, {
		sheenCube: { value: cube },
		sheenPicture: picture,
		sheenPictures: { value: pictures },
		sheenTint: { value: tint },
	});
	shader.vertexShader = `attribute vec2 sheenUv;\nvarying vec2 vSheenUv;\n${shader.vertexShader.replace(
		"#include <uv_vertex>",
		VERTEX
	)}`;
	shader.fragmentShader = `uniform samplerCube sheenCube;
uniform float sheenPicture;
uniform sampler2D sheenPictures;
uniform vec3 sheenTint;
varying vec2 vSheenUv;
${shader.fragmentShader.replace("#include <opaque_fragment>", FRAGMENT)}`;
}

/** The six faces of a cube texture laid in a row. */
function cubeOf(THREE: typeof Three, strip: Three.Texture): Three.CubeTexture {
	const image = strip.image as HTMLImageElement;
	const size = image.height;
	const faces = Array.from({ length: 6 }, (_, i) => {
		const face = document.createElement("canvas");
		face.width = size;
		face.height = size;
		face
			.getContext("2d")
			?.drawImage(image, i * size, 0, size, size, 0, 0, size, size);
		return face;
	});
	const cube = new THREE.CubeTexture(faces);
	cube.colorSpace = THREE.SRGBColorSpace;
	return cube;
}

type Textures = PromiseCache<Three.Texture>;

/** Both textures, loaded once a page. */
const loaded = new WeakMap<typeof Three.TextureLoader, Textures>();

function texturesOf(THREE: typeof Three): Textures {
	let textures = loaded.get(THREE.TextureLoader);
	if (!textures) {
		const loader = new THREE.TextureLoader();
		textures = promiseCache(async (url) => {
			const picture = await loader.loadAsync(url);
			// The band's brightness is a plain number, with no colour space.
			const texture = url === CUBE ? cubeOf(THREE, picture) : picture;
			texture.flipY = false;
			texture.generateMipmaps = false;
			texture.magFilter = THREE.LinearFilter;
			texture.minFilter = THREE.LinearFilter;
			texture.needsUpdate = true;
			return texture;
		});
		loaded.set(THREE.TextureLoader, textures);
	}
	return textures;
}

/** Each corner of a mesh in the item model's own space, as the game has it.
 * The converted GLBs keep it as (x, z, -y): measured on twelve weapons
 * against the game's own files. */
function modelPoints(THREE: typeof Three, mesh: Three.Mesh): Points {
	const { count } = mesh.geometry.getAttribute("position");
	const points = new Float32Array(count * 3);
	const at = new THREE.Vector3();
	for (let i = 0; i < count; i += 1) {
		mesh.getVertexPosition(i, at).applyMatrix4(mesh.matrixWorld);
		points.set([at.x, -at.z, at.y], i * 3);
	}
	return points;
}

/** Gives a material the sheen, after its paint and gold. It keeps its own
 * copy of both textures, so freeing it leaves them for the next weapon. */
function shineOn(material: Three.Material, sheen: Sheen) {
	const own: Sheen = {
		...sheen,
		cube: sheen.cube.clone(),
		pictures: sheen.pictures.clone(),
	};
	sheens.set(material, own);
	material.addEventListener("dispose", () => {
		own.cube.dispose();
		own.pictures.dispose();
	});
	const key = `sheen-${material.customProgramCacheKey()}`;
	const before = material.onBeforeCompile;
	material.onBeforeCompile = (shader, renderer) => {
		before.call(material, shader, renderer);
		sheenShader(shader, own);
	};
	material.customProgramCacheKey = () => key;
	material.needsUpdate = true;
}

/** A sheen ready to go on a weapon. */
export interface SheenCoat {
	/** Puts it on the weapon's own model, at rest, after paint and gold and
	 * before the weapon goes into his hands. */
	lay: (root: Three.Object3D) => void;
	/** Moves the band on; null puts it where it stands still. */
	step: (seconds: number | null) => void;
}

/**
 * Loads what a killstreak weapon's sheen needs. Null for a sheen the game
 * does not have, or when a texture did not load: the weapon stays plain then.
 */
export async function sheenFor(
	THREE: typeof Three,
	{ australium, sheen }: Killstreaked,
	team: TeamId
): Promise<SheenCoat | null> {
	const colours = sheenColours(sheen, team);
	if (!colours) {
		return null;
	}
	try {
		const textures = texturesOf(THREE);
		const [cube, pictures] = await Promise.all([
			textures.get(CUBE),
			textures.get(BAND),
		]);
		const picture = { value: STILL_PICTURE };
		const look: Sheen = {
			cube: cube as Three.CubeTexture,
			picture,
			pictures,
			tint: new THREE.Vector3(...colours.band).multiplyScalar(
				(australium ? AUSTRALIUM : 1) / 255
			),
		};
		return {
			lay(root) {
				root.updateMatrixWorld(true);
				const meshes: { mesh: Three.Mesh; points: Points }[] = [];
				eachMesh(root, (mesh) => {
					meshes.push({ mesh, points: modelPoints(THREE, mesh) });
				});
				const plane = sheenPlane(meshes.map(({ points }) => points));
				for (const { mesh, points } of meshes) {
					mesh.geometry.setAttribute(
						"sheenUv",
						new THREE.BufferAttribute(sheenUvs(points, plane), 2)
					);
					for (const material of materialsOf(mesh)) {
						const lit = (material as Three.MeshStandardMaterial)
							.isMeshStandardMaterial;
						if (lit && !sheens.has(material)) {
							shineOn(material, look);
						}
					}
				}
			},
			step(seconds) {
				picture.value = sheenPicture(seconds);
			},
		};
	} catch {
		return null;
	}
}
