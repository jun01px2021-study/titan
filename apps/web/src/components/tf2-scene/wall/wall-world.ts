/**
 * A spray on a wall of a TF2 map, as the game puts it there (spray.sp: a
 * decal on the surface the player aims at). It uses the map and the stage of
 * the merc scene. It knows no React; wall-scene.tsx drives it.
 */
import { createPlayStage, type PlayStage } from "@hype/tf-stage";

import { RING, RUN_PLACE } from "../merc/run-path";
import {
	bestSeen,
	squareOn,
	type Vec,
	VIEW_DISTANCE,
	viewFrom,
	type WallHit,
	wallDirections,
	wallsToTry,
} from "./wall-spot";

const FOV = 45;
/** A player's eyes over the ground. */
const EYES = 1.6;
/** Walls further than this are not worth walking to. */
const REACH = 30;
/** How far the decal floats off the wall, so the two do not flicker. */
const OFF_WALL = 0.02;
/** A corner this far off the wall's plane means it is not flat there. */
const FLAT = 0.06;
/** The wall must be flat for this much more than the spray. */
const ROOM = 1.2;
/** The picture must show from its middle out to these parts of its size. */
const LOOKED_AT = [0, 0.5, 1] as const;
/** Flat walls looked at for one that nothing stands in front of. */
const MOST_WALLS = 8;
/** A decal is lit by its wall; half shade is close to it in the open. */
const SHADE = 0xd0_d0_d0;

export interface WallWorld {
	dispose: () => void;
	/** Draws the wall with the picture as its canvas is now. */
	draw: () => void;
	resize: (width: number, height: number) => void;
}

/** The first flat wall near the spot, or null. */
function findWall(stage: PlayStage, side: number): WallHit | null {
	const map = stage.liveMap();
	if (!map) {
		return null;
	}
	const { THREE } = stage;
	const caster = new THREE.Raycaster();
	const cast = (from: Vec, way: Vec, far: number): WallHit | null => {
		const direction = new THREE.Vector3(...way);
		caster.set(new THREE.Vector3(...from), direction);
		caster.far = far;
		const found = caster
			.intersectObject(map, true)
			.find((one) => one.face && one.object.visible);
		if (!found?.face) {
			return null;
		}
		const normal = found.face.normal
			.clone()
			.transformDirection(found.object.matrixWorld);
		if (normal.dot(direction) > 0) {
			normal.negate();
		}
		return {
			distance: found.distance,
			normal: [normal.x, normal.y, normal.z],
			point: [found.point.x, found.point.y, found.point.z],
		};
	};
	const [x, z] = RING.centre;
	const hits = wallDirections().flatMap(
		(way) => cast([x, EYES, z], way, REACH) ?? []
	);
	// Flat behind the whole spray.
	const flat = (wall: WallHit) => {
		const [nx, ny, nz] = wall.normal;
		return squareOn(wall, side).every(([cx, cy, cz]) => {
			const hit = cast(
				[
					cx + nx * VIEW_DISTANCE,
					cy + ny * VIEW_DISTANCE,
					cz + nz * VIEW_DISTANCE,
				],
				[-nx, -ny, -nz],
				VIEW_DISTANCE + 1
			);
			return hit !== null && Math.abs(hit.distance - VIEW_DISTANCE) < FLAT;
		});
	};
	// Barrels and posts can stand between the picture and the camera.
	const spots = (wall: WallHit) =>
		LOOKED_AT.flatMap((part) => squareOn(wall, side * part));
	const seen = (wall: WallHit) => {
		const from = viewFrom(wall);
		return spots(wall).filter((spot) => {
			const way = new THREE.Vector3(...spot).sub(new THREE.Vector3(...from));
			const far = way.length();
			const hit = cast(from, way.divideScalar(far).toArray(), far + 1);
			return hit !== null && far - hit.distance < FLAT;
		}).length;
	};
	// One at a time: each look costs rays, and the first wall is often fine.
	function* walls() {
		let left = MOST_WALLS;
		for (const wall of wallsToTry(hits)) {
			if (flat(wall)) {
				yield wall;
				left -= 1;
			}
			if (left === 0) {
				return;
			}
		}
	}
	return bestSeen(walls(), seen, LOOKED_AT.length * 4);
}

/** Stands the map up and puts the picture on a wall, `side` metres wide. */
export async function createWallWorld(
	canvas: HTMLCanvasElement,
	picture: HTMLCanvasElement,
	side: number
): Promise<WallWorld> {
	const stage = await createPlayStage(canvas, { fov: FOV });
	let wall: WallHit | null = null;
	try {
		const problem = await stage.showMap(RUN_PLACE);
		if (problem) {
			throw new Error(problem);
		}
		wall = findWall(stage, side * ROOM);
		if (!wall) {
			throw new Error("no-wall");
		}
	} catch (error) {
		stage.dispose();
		throw error;
	}
	const { THREE } = stage;
	const [nx, ny, nz] = wall.normal;
	const [px, py, pz] = wall.point;

	let { height, width } = picture;
	const texture = new THREE.CanvasTexture(picture);
	texture.colorSpace = THREE.SRGBColorSpace;
	const material = new THREE.MeshBasicMaterial({
		color: SHADE,
		map: texture,
		toneMapped: false,
		transparent: true,
	});
	const shape = new THREE.PlaneGeometry(side, side);
	const decal = new THREE.Mesh(shape, material);
	decal.position.set(
		px + nx * OFF_WALL,
		py + ny * OFF_WALL,
		pz + nz * OFF_WALL
	);
	decal.lookAt(px + nx, py + ny, pz + nz);
	stage.scene.add(decal);

	stage.camera.position.set(...viewFrom(wall));
	stage.camera.lookAt(px, py, pz);

	return {
		dispose() {
			stage.scene.remove(decal);
			shape.dispose();
			material.dispose();
			texture.dispose();
			stage.dispose();
		},
		draw() {
			if (picture.width !== width || picture.height !== height) {
				// The GPU's copy has a fixed size: make a new one.
				({ height, width } = picture);
				texture.dispose();
			}
			texture.needsUpdate = true;
			stage.frame(0);
		},
		resize: stage.resize,
	};
}
