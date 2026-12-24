// Puts a 2D unusual effect (unusual-effects.ts) over a 3D merc's head: two
// camera-facing sprites painted from the effect's back and front layers.
// The back sprite sits behind the head and is hidden by it; the front one
// draws over the head and hat, so things circle the hat as in TF2.

import type * as Three from "three";

import { blankCanvas, paintedCanvas } from "./canvas";
import { EFFECT_FRAME_SECONDS, MAX_EFFECT_STEP } from "./ticker";
import { createUnusual, UNUSUAL_BOX, UNUSUAL_HEAD } from "./unusual-effects";
import type { UnusualEffectId } from "./unusual-ids";

/** Pixels per box unit on the sprites' canvases, for a crisp effect. */
const SHARPNESS = 2;
/** The box's width as a share of the merc's height. */
const BOX_SHARE = 0.36;
/** How far the crown sits above the head bone, as a share of the height. */
const CROWN_LIFT = 0.085;

/** How far in from each edge of the box an effect fades out, in box units, so
 * nothing ends in a straight line. The bottom one ends where a head shown
 * alone is cut off below the jaw (head-view.ts). */
const FADE = { bottom: [146, 168], side: 14, top: 18 } as const;

/** The box, solid in the middle and clear at its edges. */
function fadeMask(): HTMLCanvasElement {
	return paintedCanvas(UNUSUAL_BOX, (context) => {
		const across = context.createLinearGradient(0, 0, UNUSUAL_BOX, 0);
		const down = context.createLinearGradient(0, 0, 0, UNUSUAL_BOX);
		const side = FADE.side / UNUSUAL_BOX;
		const [from, to] = FADE.bottom;
		for (const [gradient, stops] of [
			[across, [0, side, 1 - side, 1]],
			[down, [0, FADE.top / UNUSUAL_BOX, from / UNUSUAL_BOX, to / UNUSUAL_BOX]],
		] as const) {
			const [start, solid, end, clear] = stops;
			gradient.addColorStop(start, "rgba(0,0,0,0)");
			gradient.addColorStop(solid, "#000");
			gradient.addColorStop(end, "#000");
			gradient.addColorStop(clear, "rgba(0,0,0,0)");
		}
		context.fillStyle = across;
		context.fillRect(0, 0, UNUSUAL_BOX, UNUSUAL_BOX);
		context.globalCompositeOperation = "destination-in";
		context.fillStyle = down;
		context.fillRect(0, 0, UNUSUAL_BOX, UNUSUAL_BOX);
	});
}

/** How far an effect reaches from the head bone of a merc of this height: to
 * each side, and up. A camera that shows the head alone leaves room for it. */
export function haloReach(height: number): { side: number; up: number } {
	const size = height * BOX_SHARE;
	return {
		side: size / 2,
		up: height * CROWN_LIFT + (size * UNUSUAL_HEAD.y) / UNUSUAL_BOX,
	};
}

export interface UnusualHalo {
	dispose: () => void;
	/** Moves the sprites to the head and, at most 30 times a second, steps
	 * and repaints the effect. */
	update: (seconds: number, camera: Three.Camera) => void;
}

function layer(THREE: typeof Three, front: boolean) {
	const { canvas, context } = blankCanvas(UNUSUAL_BOX * SHARPNESS);
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	const material = new THREE.SpriteMaterial({
		depthTest: !front,
		depthWrite: false,
		map: texture,
		transparent: true,
	});
	const sprite = new THREE.Sprite(material);
	sprite.renderOrder = front ? 10 : 1;
	return {
		canvas,
		context,
		material,
		sprite,
		texture,
	};
}

/**
 * An unusual effect on the head bone of a merc. `height` is the merc's body
 * height in world units, for the effect's size.
 */
export function unusualHalo(
	THREE: typeof Three,
	effectId: UnusualEffectId,
	head: Three.Object3D,
	height: number,
	parent: Three.Object3D
): UnusualHalo {
	const effect = createUnusual(effectId);
	const back = layer(THREE, false);
	const front = layer(THREE, true);
	const mask = fadeMask();
	const size = height * BOX_SHARE;
	for (const part of [back, front]) {
		part.sprite.scale.set(size, size, 1);
		parent.add(part.sprite);
	}
	const crown = new THREE.Vector3();
	const away = new THREE.Vector3();
	const toCenter = (size * (UNUSUAL_BOX / 2 - UNUSUAL_HEAD.y)) / UNUSUAL_BOX;
	let last = -1;

	function paint() {
		for (const [part, draw] of [
			[back, effect.back],
			[front, effect.front],
		] as const) {
			const { canvas, context } = part;
			if (!context) {
				continue;
			}
			context.setTransform(1, 0, 0, 1, 0, 0);
			context.clearRect(0, 0, canvas.width, canvas.height);
			context.setTransform(SHARPNESS, 0, 0, SHARPNESS, 0, 0);
			draw(context);
			context.globalAlpha = 1;
			context.globalCompositeOperation = "destination-in";
			context.drawImage(mask, 0, 0);
			context.globalCompositeOperation = "source-over";
			part.texture.needsUpdate = true;
		}
	}

	return {
		dispose() {
			for (const part of [back, front]) {
				part.sprite.removeFromParent();
				part.material.dispose();
				part.texture.dispose();
			}
		},
		update(seconds, camera) {
			head.getWorldPosition(crown);
			crown.y += height * CROWN_LIFT - toCenter;
			away.copy(crown).sub(camera.position).normalize();
			back.sprite.position.copy(crown).addScaledVector(away, height * 0.07);
			front.sprite.position.copy(crown).addScaledVector(away, -height * 0.07);
			if (last < 0) {
				last = seconds;
				paint();
				return;
			}
			const elapsed = seconds - last;
			if (elapsed < EFFECT_FRAME_SECONDS) {
				return;
			}
			last = seconds;
			effect.step(Math.min(elapsed, MAX_EFFECT_STEP));
			paint();
		},
	};
}
