/**
 * Farm defence in 3D: the pictures that hang in the air (fire, smoke, sparks,
 * splashes), always turned to the camera. All that show one picture are drawn
 * with a single draw call.
 */
import type * as Three from "three";

type Kit = typeof Three;

/** One picture in the air from its first moment to its last. */
export interface Puff {
	alpha?: number;
	at: Three.Vector3;
	/** Seconds it waits first. */
	delay?: number;
	/** Metres a second it moves at first. */
	drift?: Three.Vector3;
	/** How much it falls, metres a second squared (below 0 it rises). */
	drop?: number;
	/** The picture it starts with, for a sheet of several. */
	frame?: number;
	/** Its size in metres at the start and at the end. */
	from: number;
	life: number;
	/** Radians it is turned by. */
	roll?: number;
	tint?: Three.Color;
	to: number;
}

interface Living extends Puff {
	age: number;
	speed: Three.Vector3;
	spot: Three.Vector3;
}

export interface SpriteSheet {
	columns: number;
	/** Adds its light to what is behind it, as fire does. */
	glows: boolean;
	/** The pictures of the sheet that are played one after another. */
	plays: number;
	rows: number;
	texture: Three.Texture;
}

export interface Sprites {
	add: (puff: Puff) => void;
	dispose: () => void;
	/** How bright what does not glow is drawn, 1 as its picture is. */
	setShade: (shade: Three.Color) => void;
	step: (dt: number) => void;
}

const VERTEX = /* glsl */ `
attribute vec4 spot;
attribute vec3 look;
attribute vec3 tint;
uniform vec2 cells;
varying vec2 vPlace;
varying vec4 vTint;
void main() {
	vec2 cell = vec2( mod( look.y, cells.x ), floor( look.y / cells.x ) );
	vPlace = vec2( uv.x + cell.x, cells.y - 1.0 - cell.y + uv.y ) / cells;
	vTint = vec4( tint, look.z );
	float c = cos( look.x );
	float s = sin( look.x );
	vec4 seen = modelViewMatrix * vec4( spot.xyz, 1.0 );
	seen.xy += mat2( c, s, -s, c ) * position.xy * spot.w;
	gl_Position = projectionMatrix * seen;
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform vec3 shade;
varying vec2 vPlace;
varying vec4 vTint;
void main() {
	vec4 texel = texture2D( map, vPlace );
	gl_FragColor = vec4( texel.rgb * vTint.rgb * shade, texel.a * vTint.a );
	if ( gl_FragColor.a < 0.004 ) discard;
	#include <colorspace_fragment>
}`;

export function createSprites(
	THREE: Kit,
	parent: Three.Object3D,
	{ columns, glows, plays, rows, texture }: SpriteSheet,
	most: number
): Sprites {
	const plane = new THREE.PlaneGeometry(1, 1);
	const geometry = new THREE.InstancedBufferGeometry();
	geometry.index = plane.index;
	geometry.setAttribute("position", plane.getAttribute("position"));
	geometry.setAttribute("uv", plane.getAttribute("uv"));
	const list = (size: number) => {
		const attribute = new THREE.InstancedBufferAttribute(
			new Float32Array(most * size),
			size
		);
		attribute.setUsage(THREE.DynamicDrawUsage);
		return attribute;
	};
	const spot = list(4);
	const look = list(3);
	const tint = list(3);
	geometry.setAttribute("spot", spot);
	geometry.setAttribute("look", look);
	geometry.setAttribute("tint", tint);
	geometry.instanceCount = 0;
	const shade = new THREE.Color(0xff_ff_ff);
	const material = new THREE.ShaderMaterial({
		blending: glows ? THREE.AdditiveBlending : THREE.NormalBlending,
		depthWrite: false,
		fragmentShader: FRAGMENT,
		toneMapped: false,
		transparent: true,
		uniforms: {
			cells: { value: new THREE.Vector2(columns, rows) },
			map: { value: texture },
			shade: { value: shade },
		},
		vertexShader: VERTEX,
	});
	const mesh = new THREE.Mesh(geometry, material);
	mesh.frustumCulled = false;
	mesh.visible = false;
	mesh.renderOrder = glows ? 6 : 5;
	parent.add(mesh);

	const white = new THREE.Color(0xff_ff_ff);
	let living: Living[] = [];

	function write(place: number, puff: Living) {
		const { age, alpha = 1, frame = 0, from, life, roll = 0, to } = puff;
		const k = Math.min(1, age / life);
		const size = from + (to - from) * (1 - (1 - k) * (1 - k));
		// A sheet of pictures ends by itself; a single one fades away.
		const fade = plays > 1 ? 1 : 1 - k * k;
		const picture =
			plays > 1 ? Math.min(plays - 1, Math.floor(k * plays)) : frame;
		const colour = puff.tint ?? white;
		spot.setXYZW(place, puff.spot.x, puff.spot.y, puff.spot.z, size);
		look.setXYZ(place, roll, picture, alpha * fade);
		tint.setXYZ(place, colour.r, colour.g, colour.b);
	}

	return {
		add(puff) {
			if (living.length < most) {
				living.push({
					...puff,
					age: -(puff.delay ?? 0),
					speed: puff.drift?.clone() ?? new THREE.Vector3(),
					spot: puff.at.clone(),
				});
			}
		},
		dispose() {
			mesh.removeFromParent();
			geometry.dispose();
			plane.dispose();
			material.dispose();
			texture.dispose();
		},
		setShade(next) {
			if (!glows) {
				shade.copy(next);
			}
		},
		step(dt) {
			if (living.length === 0) {
				mesh.visible = false;
				return;
			}
			let shown = 0;
			for (const puff of living) {
				puff.age += dt;
				if (puff.age < 0 || puff.age >= puff.life) {
					continue;
				}
				puff.speed.y -= (puff.drop ?? 0) * dt;
				puff.spot.addScaledVector(puff.speed, dt);
				write(shown, puff);
				shown += 1;
			}
			living = living.filter(({ age, life }) => age < life);
			geometry.instanceCount = shown;
			mesh.visible = shown > 0;
			spot.needsUpdate = true;
			look.needsUpdate = true;
			tint.needsUpdate = true;
		},
	};
}

/** A soft round light, drawn once: for flashes and electricity. */
export function softGlow(THREE: Kit): Three.Texture {
	const canvas = document.createElement("canvas");
	canvas.width = 64;
	canvas.height = 64;
	const paint = canvas.getContext("2d");
	if (paint) {
		const fall = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
		fall.addColorStop(0, "rgb(255 255 255 / 1)");
		fall.addColorStop(0.25, "rgb(255 255 255 / 0.65)");
		fall.addColorStop(1, "rgb(255 255 255 / 0)");
		paint.fillStyle = fall;
		paint.fillRect(0, 0, 64, 64);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	return texture;
}
