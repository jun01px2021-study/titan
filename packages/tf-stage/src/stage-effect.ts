// The unusual effect on a stage's merc (merc-stage.ts), and the killstreaker
// in his eyes. An effect by TF2's own id is played by the page (`playEffect`), which brings the game's particle
// data; one drawn here (unusual-sprite.ts) stands on two sprites. Also how the
// stage draws while TF2's particles play: they add up in linear light.

import type * as Three from "three";

import type { Eyes } from "./killstreaks";
import type { StageCore } from "./stage-core";
import { type UnusualEffectId, unusualId } from "./unusual-ids";
import { type UnusualHalo, unusualHalo } from "./unusual-sprite";

/** What an effect plays on. */
export interface EffectStand {
	/** Asks for a new frame: a stage that holds still draws only then. */
	changed: () => void;
	/** Set for a killstreaker: the attachments of the class model
	 * (`root.userData.attachments`) it plays at, all of them, and its colour. */
	eyes?: Pick<Eyes, "colour" | "points">;
	/** The stage shows the head alone. */
	head: boolean;
	/** The class model, on its turntable. */
	root: Three.Object3D;
	/** How large he is drawn (1, the game's own size). */
	scale: number;
	scene: Three.Scene;
	/** Shows one moment of the effect. */
	still: boolean;
}

export interface PlayingEffect {
	dispose: () => void;
	/** Whether there is something of it to draw: not before it is loaded, and
	 * never when it could not be. Left out, there always is. */
	loaded?: () => boolean;
	/** Settles once the effect is loaded, or could not be. */
	ready?: Promise<unknown>;
	/** The height the view must hold for it, for a merc of normal size. */
	room?: number;
	/** Moves it on; seconds since the stage started. */
	update: (seconds: number) => void;
}

/** Plays TF2's effect with this id on the merc; null when it has no place in
 * this view. */
export type PlayEffect = (
	effect: number,
	on: EffectStand
) => PlayingEffect | null;

/** The merc an effect goes on. */
interface Wearer {
	/** The stage shows the head alone. */
	alone: boolean;
	/** The killstreaker in his eyes. */
	eyes?: Eyes;
	head: Three.Object3D | null;
	/** How tall he stands in the scene. */
	height: number;
	root: Three.Object3D;
	scale: number;
}

export interface StageEffect {
	/** Takes the effect off. */
	clear: () => void;
	/** Draws the scene onto the canvas. */
	draw: () => void;
	/** Puts an effect on, and a killstreaker next to it; null when there is no
	 * effect to show. */
	put: (
		asked: UnusualEffectId | number | undefined,
		on: Wearer
	) => { room?: number } | null;
	/** Settles once the effect that is on can be drawn. */
	ready: () => Promise<unknown>;
	update: (seconds: number) => void;
}

const COPY_VERTEX =
	"varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

/**
 * A pixel holds its colour times its opacity, in linear light; the page wants
 * that product in sRGB, so the colour is taken out first. Else what is half
 * see-through, such as the light on the floor, comes out far too bright.
 * What a pixel has over its opacity is glow, light with no opacity, which the
 * light mood's tone mapping must leave alone. A browser may leave out a fully
 * transparent pixel: glow gets the smallest opacity there is.
 */
const COPY_FRAGMENT = `uniform sampler2D t;
varying vec2 vUv;
vec3 shown(vec3 light) {
	return linearToOutputTexel(vec4(light, 1.0)).rgb;
}
void main() {
	vec4 c = texture2D(t, vUv);
	vec3 solid = min(c.rgb, c.a) / max(c.a, 0.001);
	#ifdef TONE_MAPPING
		solid = toneMapping(solid);
	#endif
	vec3 glow = shown(max(c.rgb, c.a)) - shown(vec3(c.a));
	vec3 lit = shown(solid) * c.a + glow;
	gl_FragColor = vec4(lit, max(c.a, step(0.002, max(lit.r, max(lit.g, lit.b))) / 255.0));
}`;

/**
 * The game adds glowing particles up in linear light; a plain canvas adds them
 * up in sRGB, which turns dense effects white. So the scene is drawn into an
 * sRGB target, where the GPU blends in linear light, and copied to the canvas.
 */
function linearDraw({ camera, kit, renderer, scene }: StageCore) {
	const { THREE } = kit;
	const size = renderer.getDrawingBufferSize(new THREE.Vector2());
	const target = new THREE.WebGLRenderTarget(size.x, size.y, {
		colorSpace: THREE.SRGBColorSpace,
		samples: 4,
	});
	const material = new THREE.ShaderMaterial({
		blending: THREE.NoBlending,
		depthTest: false,
		depthWrite: false,
		fragmentShader: COPY_FRAGMENT,
		uniforms: { t: { value: target.texture } },
		vertexShader: COPY_VERTEX,
	});
	const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
	copy.frustumCulled = false;
	const copyScene = new THREE.Scene().add(copy);
	const copyCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
	return {
		dispose() {
			target.dispose();
			material.dispose();
			copy.geometry.dispose();
		},
		draw() {
			renderer.getDrawingBufferSize(size);
			if (target.width !== size.x || target.height !== size.y) {
				target.setSize(size.x, size.y);
			}
			renderer.setRenderTarget(target);
			renderer.render(scene, camera);
			renderer.setRenderTarget(null);
			renderer.render(copyScene, copyCamera);
		},
	};
}

const shows = (effect: PlayingEffect | null) =>
	effect !== null && (effect.loaded?.() ?? true);

export function createStageEffect(
	core: StageCore,
	options: {
		changed: () => void;
		playEffect?: PlayEffect;
		still: boolean;
	}
): StageEffect {
	const { changed, playEffect, still } = options;
	const { camera, kit, renderer, scene } = core;
	let halo: UnusualHalo | null = null;
	let playing: PlayingEffect | null = null;
	let glow: PlayingEffect | null = null;
	let linear: ReturnType<typeof linearDraw> | null = null;

	function clear() {
		halo?.dispose();
		playing?.dispose();
		glow?.dispose();
		linear?.dispose();
		halo = null;
		playing = null;
		glow = null;
		linear = null;
	}

	return {
		clear,
		draw() {
			if (linear && (shows(playing) || shows(glow))) {
				linear.draw();
			} else {
				renderer.render(scene, camera);
			}
		},
		put(asked, { alone, eyes, head, height, root, scale }) {
			clear();
			const on = { changed, head: alone, root, scale, scene, still };
			if (eyes && playEffect && !alone) {
				const { colour, effect, points } = eyes;
				glow = playEffect(effect, { ...on, eyes: { colour, points } });
			}
			if (glow) {
				linear = linearDraw(core);
			}
			if (typeof asked === "number" && playEffect) {
				playing = playEffect(asked, on);
				if (!playing) {
					return null;
				}
				linear ??= linearDraw(core);
				return { room: playing.room };
			}
			const drawn = unusualId(asked);
			if (!(drawn && head)) {
				return null;
			}
			halo = unusualHalo(kit.THREE, drawn, head, height, scene);
			return {};
		},
		ready: () => Promise.all([playing?.ready, glow?.ready]),
		update(seconds) {
			halo?.update(still ? 0 : seconds, camera);
			playing?.update(seconds);
			glow?.update(seconds);
		},
	};
}
