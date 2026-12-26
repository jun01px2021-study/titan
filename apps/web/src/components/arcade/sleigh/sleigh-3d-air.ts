/**
 * Smissmas Sleigh Run in 3D: the night round the town: the sky, the snow on
 * the ground, the flakes in the air and the streaks of a boost.
 */
import type * as Three from "three";

import { hash, NIGHT, skyPicture, snowPicture } from "./sleigh-3d-art";
import { GROUND } from "./sleigh-3d-spec";

type Kit = typeof Three;

/** The space round the camera that always has flakes in it, metres. */
const BOX = { deep: 70, high: 34, wide: 56 } as const;

/** The ground under the camera, and how much of it one picture covers. */
const WIDE = 720;
const DEEP = 900;
const TILE = 36;

const FLAKES_VERTEX = /* glsl */ `
uniform vec3 box;
uniform vec3 eye;
uniform float time;
uniform float size;
uniform float streak;
attribute float seed;
varying float vSoft;
void main() {
	vec3 at = position * box;
	at.y -= time * ( 2.2 + seed * 1.8 );
	at.x += sin( time * ( 0.5 + seed ) + seed * 40.0 ) * 1.1;
	vec3 low = eye - box * vec3( 0.5, 0.5, 0.92 );
	at = low + mod( at - low, box );
	vec4 seen = viewMatrix * vec4( at, 1.0 );
	gl_Position = projectionMatrix * seen;
	float near = max( 0.5, -seen.z );
	gl_PointSize = size * ( 0.6 + seed * 0.9 ) * ( 1.0 + streak ) / near;
	vSoft = smoothstep( 0.8, 5.0, near ) * ( 1.0 - smoothstep( 40.0, 62.0, near ) );
}`;

const FLAKES_FRAGMENT = /* glsl */ `
varying float vSoft;
void main() {
	float far = length( gl_PointCoord - 0.5 ) * 2.0;
	gl_FragColor = vec4( 0.92, 0.95, 1.0, ( 1.0 - smoothstep( 0.3, 1.0, far ) ) * 0.85 * vSoft );
	if ( gl_FragColor.a < 0.01 ) discard;
}`;

export interface Air {
	dispose: () => void;
	/** How far one sees: beyond `far` metres is only night. */
	reach: (far: number) => void;
	/** The size of the picture, in pixels: a flake is as big on every screen. */
	size: (pixelsHigh: number) => void;
	/** Moves it all along with the camera. */
	step: (eye: Three.Vector3, elapsed: number, fast: number) => void;
}

export function createAir(
	THREE: Kit,
	scene: Three.Scene,
	{ calm, phone }: { calm: boolean; phone: boolean }
): Air {
	const sky = new THREE.Mesh(
		new THREE.SphereGeometry(900, 40, 24),
		new THREE.MeshBasicMaterial({
			depthTest: false,
			depthWrite: false,
			fog: false,
			map: skyPicture(THREE),
			side: THREE.BackSide,
			toneMapped: false,
		})
	);
	sky.renderOrder = -10;
	// The picture's middle, with the moon, is straight ahead.
	sky.rotation.y = -Math.PI / 2;
	sky.scale.x = -1;
	sky.frustumCulled = false;

	const snowMap = snowPicture(THREE);
	snowMap.repeat.set(WIDE / TILE, DEEP / TILE);
	const ground = new THREE.Mesh(
		new THREE.PlaneGeometry(WIDE, DEEP).rotateX(-Math.PI / 2),
		new THREE.MeshLambertMaterial({ color: 0x9c_96_96, map: snowMap })
	);
	ground.position.y = GROUND;

	const count = phone || calm ? 320 : 900;
	const flakes = new THREE.BufferGeometry();
	const spots = new Float32Array(count * 3);
	const seeds = new Float32Array(count);
	for (let i = 0; i < count; i += 1) {
		spots.set([hash(i, 1), hash(i, 2), hash(i, 3)], i * 3);
		seeds[i] = hash(i, 4);
	}
	flakes.setAttribute("position", new THREE.BufferAttribute(spots, 3));
	flakes.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
	const uniforms = {
		box: { value: new THREE.Vector3(BOX.wide, BOX.high, BOX.deep) },
		eye: { value: new THREE.Vector3() },
		size: { value: 100 },
		streak: { value: 0 },
		time: { value: 0 },
	};
	const snow = new THREE.Points(
		flakes,
		new THREE.ShaderMaterial({
			depthWrite: false,
			fragmentShader: FLAKES_FRAGMENT,
			transparent: true,
			uniforms,
			vertexShader: FLAKES_VERTEX,
		})
	);
	snow.frustumCulled = false;
	snow.renderOrder = 8;

	scene.add(sky, ground, snow);
	const fog = new THREE.Fog(NIGHT.fog, 60, phone ? 175 : 230);
	scene.fog = fog;
	const moon = new THREE.DirectionalLight(0xbf_d0_ff, 2.1);
	moon.position.set(60, 90, 40);
	const front = new THREE.DirectionalLight(0xff_d9_b0, 1.25);
	front.position.set(-40, 30, 90);
	const all = new THREE.HemisphereLight(0x9f_b4_ff, 0x5a_4a_78, 2.1);
	scene.add(moon, front, all);

	return {
		dispose() {
			for (const thing of [sky, ground, snow]) {
				thing.removeFromParent();
				thing.geometry.dispose();
				thing.material.dispose();
			}
			sky.material.map?.dispose();
			snowMap.dispose();
			for (const lamp of [moon, front, all]) {
				lamp.removeFromParent();
				lamp.dispose();
			}
		},
		reach(far) {
			fog.far = far + 5;
			fog.near = Math.min(60, far * 0.35);
		},
		size(pixelsHigh) {
			uniforms.size.value = pixelsHigh * 0.16;
		},
		step(eye, elapsed, fast) {
			sky.position.copy(eye);
			// Whole pictures at a time, so the drifts stay where they are.
			ground.position.set(0, GROUND, Math.round((eye.z - 300) / TILE) * TILE);
			uniforms.eye.value.copy(eye);
			uniforms.time.value = elapsed;
			uniforms.streak.value = fast;
		},
	};
}
