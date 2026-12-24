/**
 * Farm defence in 3D: the ground of the fight. Harvest's own yard with five
 * lanes of ploughed soil on it, the barn that takes the hits at one end and
 * the gate the robots come in by at the other. Field space, in metres.
 */
import { DEFENCE } from "@hype/contracts/farm-defence-rules";
import { cloneSurface, type StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import { disposeClone, type FarmModels } from "../farm-3d-models";
import type { FarmTheme } from "../farm-3d-world";
import type { DefenceFx } from "./defence-3d-fx";
import {
	BARN_DEBRIS,
	DEFENCE_BARN,
	DEFENCE_CLEAR,
	DEFENCE_GATE,
	DEFENCE_YARD,
} from "./defence-3d-spec";
import { FIELD, TILE, zAt } from "./defence-3d-view";

const DEG = Math.PI / 180;
const SOIL = "/arcade/farm/tf2/soil.webp";
/** How far a lane's soil reaches past its first and last tile. */
const PAST = 0.45;
/** Things of the map wider than this are not cleared away: walls, ground. */
const SMALL = 3.2;

/** What our own things are toned by, so they sit in the map's light: at night
 * Harvest is dim and violet. The soil stays lighter than the yard round it,
 * for the lanes have to read. */
const SHADES: Readonly<
	Record<FarmTheme, { barn: number; soil: number; yard: number }>
> = {
	day: { barn: 0xff_ff_ff, soil: 0xff_ff_ff, yard: 0xff_ff_ff },
	night: { barn: 0xe0_d2_ee, soil: 0xb4_9c_be, yard: 0x86_70_98 },
};

export interface DefenceLand {
	dispose: () => void;
	/** The barn is hit: it shakes and bursts. */
	hit: (lane: number) => void;
	/** The hits the barn has left. */
	setBarn: (left: number) => void;
	/** Day or night: how dark our own things stand on the map. */
	setTheme: (theme: FarmTheme) => void;
	step: (dt: number) => void;
}

/** The edges of a strip of soil fade into the grass. */
function softEdges(THREE: typeof Three): Three.Texture {
	const canvas = document.createElement("canvas");
	canvas.width = 256;
	canvas.height = 64;
	const paint = canvas.getContext("2d");
	if (paint) {
		const cells = paint.createImageData(256, 64);
		for (let y = 0; y < 64; y += 1) {
			for (let x = 0; x < 256; x += 1) {
				const side = Math.min(x, 255 - x) / 14;
				const edge = Math.min(y, 63 - y) / 12;
				// A ragged edge, not a ruled one.
				const rough = Math.sin(x * 0.55) * 0.12 + Math.sin(x * 0.21 + y) * 0.1;
				const shown = Math.min(1, Math.max(0, Math.min(side, edge + rough)));
				const at = (y * 256 + x) * 4;
				cells.data.set([255 * shown, 255 * shown, 255 * shown, 255], at);
			}
		}
		paint.putImageData(cells, 0, 0);
	}
	return new THREE.CanvasTexture(canvas);
}

/** The five lanes. */
function createSoil(THREE: typeof Three, parent: Three.Object3D) {
	const map = new THREE.TextureLoader().load(SOIL);
	map.colorSpace = THREE.SRGBColorSpace;
	map.wrapS = THREE.RepeatWrapping;
	map.wrapT = THREE.RepeatWrapping;
	map.repeat.set(9, 1.25);
	map.anisotropy = 4;
	const alphaMap = softEdges(THREE);
	const long = FIELD.wide + PAST * 2;
	const wide = TILE.deep * 0.9;
	const geometry = new THREE.PlaneGeometry(long, wide);
	geometry.rotateX(-Math.PI / 2);
	const material = new THREE.MeshStandardMaterial({
		alphaMap,
		depthWrite: false,
		map,
		polygonOffset: true,
		polygonOffsetFactor: -2,
		polygonOffsetUnits: -2,
		roughness: 1,
		transparent: true,
	});
	const lanes = new THREE.InstancedMesh(geometry, material, DEFENCE.lanes);
	const at = new THREE.Matrix4();
	for (let lane = 0; lane < DEFENCE.lanes; lane += 1) {
		lanes.setMatrixAt(
			lane,
			at.makeTranslation(FIELD.wide / 2, 0.015, zAt(lane))
		);
	}
	lanes.receiveShadow = true;
	lanes.frustumCulled = false;
	lanes.renderOrder = -2;
	parent.add(lanes);
	return {
		dispose() {
			lanes.removeFromParent();
			lanes.dispose();
			geometry.dispose();
			material.dispose();
			map.dispose();
			alphaMap.dispose();
		},
		material,
	};
}

/** Takes the map's small things off the field: rocks, grass, barrels. */
export function clearField(
	THREE: typeof Three,
	map: Three.Object3D,
	field: Three.Object3D
) {
	const box = new THREE.Box3(
		new THREE.Vector3(...DEFENCE_CLEAR.least),
		new THREE.Vector3(...DEFENCE_CLEAR.most)
	);
	const matrix = new THREE.Matrix4();
	const spot = new THREE.Vector3();
	const none = new THREE.Matrix4().makeScale(0, 0, 0);
	const size = new THREE.Vector3();
	const bounds = new THREE.Box3();
	map.updateMatrixWorld(true);
	const inField = (world: Three.Vector3) =>
		box.containsPoint(field.worldToLocal(world));
	map.traverse((node) => {
		const mesh = node as Three.Mesh & Partial<Three.InstancedMesh>;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		if (mesh.isInstancedMesh && mesh.instanceMatrix) {
			const many = mesh as unknown as Three.InstancedMesh;
			for (let i = 0; i < many.count; i += 1) {
				many.getMatrixAt(i, matrix);
				spot.setFromMatrixPosition(matrix).applyMatrix4(many.matrixWorld);
				if (inField(spot)) {
					many.setMatrixAt(i, none);
					many.instanceMatrix.needsUpdate = true;
				}
			}
			return;
		}
		bounds.setFromObject(mesh);
		bounds.getSize(size);
		if (Math.max(size.x, size.z) < SMALL && inField(bounds.getCenter(spot))) {
			mesh.visible = false;
		}
	});
}

/** Gives `root` materials of its own, and answers them with their colours. */
function ownMaterials(root: Three.Object3D) {
	const own: { colour: Three.Color; material: Three.MeshStandardMaterial }[] =
		[];
	root.traverse((node) => {
		const mesh = node as Three.Mesh;
		if ((node as Partial<Three.Mesh>).isMesh !== true) {
			return;
		}
		const copy = (from: Three.Material) => {
			const material = cloneSurface(from) as Three.MeshStandardMaterial;
			own.push({ colour: material.color.clone(), material });
			return material;
		};
		mesh.material = Array.isArray(mesh.material)
			? mesh.material.map(copy)
			: copy(mesh.material);
		mesh.userData.ownMaterial = true;
	});
	return own;
}

export async function createDefenceLand(
	kit: StageKit,
	models: FarmModels,
	parent: Three.Object3D,
	fx: DefenceFx,
	{ calm, still, theme }: { calm: boolean; still: boolean; theme: FarmTheme }
): Promise<DefenceLand> {
	const { THREE } = kit;
	const soil = createSoil(THREE, parent);
	const [barn, gate, debris, yard] = await Promise.all([
		models.piece(DEFENCE_BARN),
		models.piece({ ...DEFENCE_GATE, turn: 0 }),
		Promise.all(BARN_DEBRIS.map((spec) => models.piece(spec))),
		Promise.all(DEFENCE_YARD.map((spec) => models.piece(spec))),
	]);
	const own = ownMaterials(barn);
	const round = [gate, ...debris, ...yard].flatMap(ownMaterials);
	const tone = new THREE.Color();
	/** The barn leans and shakes round its foot. */
	const leaning = new THREE.Group();
	leaning.position.set(...DEFENCE_BARN.at);
	barn.position.set(0, 0, 0);
	leaning.add(barn);
	parent.add(leaning, gate, ...yard, ...debris);
	const across = new THREE.Box3().setFromObject(gate);
	const wide = across.getSize(new THREE.Vector3());
	gate.scale.z *= DEFENCE_GATE.width / Math.max(wide.x, wide.z);
	for (const piece of debris) {
		piece.visible = false;
	}

	let left: number = DEFENCE.barn;
	/** Seconds since the last hit. */
	let since = 9;
	let smoking = 0;
	const spot = new THREE.Vector3();

	/** Smoke and fire out of a barn that lost some of its hits. */
	function burn(dt: number) {
		const lost = DEFENCE.barn - left;
		if (lost === 0) {
			return;
		}
		smoking += dt * (calm ? 1.6 : 3.2) * lost;
		while (smoking > 1) {
			smoking -= 1;
			const lane = Math.floor(Math.random() * lost);
			const z = DEFENCE_BARN.at[2] + (lane - (lost - 1) / 2) * 0.75;
			spot.set(-0.7 - Math.random() * 1.2, 1.5 + Math.random() * 1.1, z);
			fx.smoke(spot, 0.4, 1.1 + lost * 0.12, 0.5);
			if (left <= 2) {
				spot.y -= 0.5;
				fx.fire(spot, 0.7);
			}
		}
	}

	/** The barn's colour: sooty as it is hit, never black, for it still has to
	 * read as the red barn. */
	function paintBarn() {
		const lost = DEFENCE.barn - left;
		for (const { colour, material } of own) {
			material.color
				.copy(colour)
				.multiply(tone)
				.multiplyScalar(1 - lost * 0.13);
		}
	}

	function setTheme(next: FarmTheme) {
		const shades = SHADES[next];
		soil.material.color.set(shades.soil);
		tone.set(shades.yard);
		for (const { colour, material } of round) {
			material.color.copy(colour).multiply(tone);
		}
		tone.set(shades.barn);
		paintBarn();
	}
	setTheme(theme);

	return {
		dispose() {
			soil.dispose();
			for (const piece of [barn, gate, ...debris, ...yard]) {
				disposeClone(piece);
			}
			leaning.removeFromParent();
		},
		hit(lane) {
			since = 0;
			spot.set(-0.35, 0.6, zAt(lane));
			fx.boom(spot, 1.7);
		},
		setBarn(next) {
			left = next;
			const lost = DEFENCE.barn - next;
			paintBarn();
			for (const [index, piece] of debris.entries()) {
				piece.visible = lost >= (BARN_DEBRIS[index]?.from ?? 1);
			}
		},
		setTheme,
		step(dt) {
			since += dt;
			const lost = DEFENCE.barn - left;
			const shake =
				still || since > 0.7
					? 0
					: Math.sin(since * 46) * (0.7 - since) * 2.2 * DEG;
			leaning.rotation.z = lost * 1.3 * DEG + shake;
			leaning.rotation.x = lost * 0.5 * DEG;
			burn(dt);
		},
	};
}
