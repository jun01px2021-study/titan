// Death Ragdoll: Gold (titan#2025): the Heavy as the statue TF2 leaves behind
// when a Saxxy, a Golden Frying Pan or a Golden Wrench kills. He is TF2's own
// model with his Minigun and a hat, in his own stand pose, and all of him wears
// the game's statue material (materials/models/player/shared/gold_player): a
// dark brown that is all shine, the gold reflection of the 3D stage laid over
// everything, a soft highlight and a bright rim.
import {
	Color,
	MeshPhongMaterial,
	NoColorSpace,
	SRGBColorSpace,
	TextureLoader,
} from "three";
import {
	assetBase,
	classModelUrl,
	skinTextureUrl,
} from "../../../../packages/tf-stage/src/assets";
import { GOLD_SHINE } from "../../../../packages/tf-stage/src/gold";
import { loadStageKit } from "../../../../packages/tf-stage/src/kit";
import { buildMerc } from "../../../../packages/tf-stage/src/merc-build";
import { fetchStances } from "../../../../packages/tf-stage/src/stance";
import { eachMesh } from "../../../../packages/tf-stage/src/tree";
import { pack } from "./cash-piles-scene.js";

const BASE = assetBase("/remote/titan.tf/assets/tf");
const ITEMS = [
	{
		held: true,
		model: "weapons/c_models/c_minigun/c_minigun",
	},
	{
		bodygroups: { hat: 1 },
		model: "player/items/heavy/heavy_ushanka",
	},
];

/** The mean colour of gold_player.vtf, linear. */
const BROWN = [0.037, 0.0199, 0.0041];
/** Its $envmaptint: how strongly the gold reflects, red, green and blue. */
const REFLECTS = "vec3( 1.5, 1.2, 0.2 )";
/** Its $rimlightexponent and $rimlightboost. */
const RIM = { boost: "2.0", exponent: "4.0" };

/** The reflection is read by the way the surface faces the camera, as the
 * stage's gold weapons do (packages/tf-stage/src/gold.ts). */
const STATUE = `
	vec3 statueEye = normalize( vViewPosition );
	vec3 statueRight = normalize( vec3( statueEye.z, 0.0, - statueEye.x ) );
	vec3 statueUp = cross( statueEye, statueRight );
	vec2 statueUv = vec2( dot( statueRight, normal ), dot( statueUp, normal ) ) * 0.48 + 0.5;
	vec3 statueGold = texture2D( goldShine, statueUv ).rgb * ${REFLECTS};
	float statueRim = pow( 1.0 - saturate( dot( statueEye, normal ) ), ${RIM.exponent} );
	outgoingLight += statueGold;
	outgoingLight += vec3( 1.0, 0.78, 0.3 ) * statueRim * ${RIM.boost} * 0.12 * saturate( normal.y + 0.4 );
#include <opaque_fragment>`;

function statueMaterial(shine) {
	const material = new MeshPhongMaterial({
		color: new Color().setRGB(...BROWN, NoColorSpace),
		shininess: 10,
		specular: new Color(0.3, 0.2, 0.05),
	});
	material.onBeforeCompile = (shader) => {
		shader.uniforms.goldShine = { value: shine };
		shader.fragmentShader = `uniform sampler2D goldShine;\n${shader.fragmentShader.replace(
			"#include <opaque_fragment>",
			STATUE
		)}`;
	};
	return material;
}

async function statue() {
	const kit = await loadStageKit();
	const loader = new kit.GLTFLoader().setMeshoptDecoder(kit.MeshoptDecoder);
	const load = (url) => loader.loadAsync(url);
	const [gltf, stances, shine] = await Promise.all([
		load(classModelUrl(BASE, "heavy")),
		fetchStances(BASE, "heavy"),
		new TextureLoader().loadAsync(skinTextureUrl(BASE, GOLD_SHINE)),
	]);
	shine.colorSpace = SRGBColorSpace;
	const { root } = await buildMerc({
		base: BASE,
		gltf,
		items: ITEMS,
		kit,
		load,
		pose: "primary",
		reducedMotion: true,
		skin: null,
		stances,
	});
	const gold = statueMaterial(shine);
	const hidden = [];
	let shown = 0;
	eachMesh(root, (mesh) => {
		if (mesh.visible) {
			mesh.material = gold;
			shown += 1;
		} else {
			hidden.push(mesh);
		}
	});
	// Not drawn, but they would count in the frame.
	for (const mesh of hidden) {
		mesh.removeFromParent();
	}
	if (shown < 3) {
		throw new Error("the statue misses his hat or his Minigun");
	}
	return root;
}

export const ragdollGold = pack(statue, {
	fit: 0.94,
	pose: { x: 0.06, y: -0.35, z: 0 },
});
