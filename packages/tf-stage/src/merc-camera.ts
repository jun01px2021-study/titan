// The camera of the one-merc stage: which frame it stands in for the merc
// who is there (merc-frame.ts and head-view.ts say where that is), and how it
// gets from one to the next. A new merc is cut to, as he is himself; the
// close-up, and the way back for a taunt that needs more room, are moves.

import type * as Three from "three";

import type { Vec3 } from "./camera";
import { createCloseUp } from "./close-up";
import { createFrameGlide } from "./frame-glide";
import { type HeadView, headFrame } from "./head-view";
import type { BuiltMerc } from "./merc-build";
import {
	closerFrame,
	type MercFrame,
	mercFrame,
	reachFrame,
} from "./merc-frame";
import { SHADOW_DEEP } from "./room";
import { haloReach } from "./unusual-sprite";

/** Vertical field of view, in degrees. */
export const FOV = 24;
/** The view frames the tallest class with a little room over his hat. */
export const FRAME_HEIGHT = 1.1;
/** The same for a taunt: most arms and kicks stay in, and he stays big. One
 * that needs more is seen from further back (reachFrame). */
export const TAUNT_HEIGHT = 1.35;
/** The same for a cut-out, with room for raised arms and kicks. */
const CUTOUT_HEIGHT = 1.65;

/** The height the picture leaves for him, before an effect adds to it. */
export function roomOf(taunt?: boolean): number {
	return taunt ? TAUNT_HEIGHT : FRAME_HEIGHT;
}

/** Who the camera looks at. */
export interface MercSubject {
	built: Pick<
		BuiltMerc,
		"crown" | "foot" | "height" | "soles" | "top" | "width"
	>;
	head: HeadView | null;
	/** The outermost points of the taunt he plays (reachOf); null when the
	 * camera does not move back for him. */
	reach: readonly Vec3[] | null;
	robot: { scale: number } | null;
	/** The height his view holds, for one of normal size. */
	room: number;
	/** How tall he stands in the scene. */
	tall: number;
	/** An effect plays on him. */
	unusual: boolean;
}

/** What he stands on: the size it gives him, and how far it is turned. */
interface Turntable {
	scale: number;
	yaw: number;
}

/** All of him as he was last seen, the close-up left out. */
export interface Seen {
	/** The camera stood further back there than he needs without a taunt. */
	back: boolean;
	frame: MercFrame;
}

interface MercCameraOptions {
	cutout: boolean;
	grounded: boolean;
	/** Holds still: every move is there at once. */
	still: boolean;
	/** He can be turned by hand. */
	turns: boolean;
}

export function createMercCamera(
	camera: Three.PerspectiveCamera,
	{ cutout, grounded, still, turns }: MercCameraOptions
) {
	const closeUp = createCloseUp(still);
	const glide = createFrameGlide(still);
	let eye = 0;
	let seen: Seen | null = null;

	function stand({ position, target }: MercFrame) {
		camera.position.set(...position);
		[, eye] = position;
		camera.lookAt(...target);
		camera.updateProjectionMatrix();
	}

	/** The height the picture holds: a giant is framed from further back, and
	 * so is a sword over his head, all of it in view. On a podium and in a
	 * cut-out he stays as big as the others. */
	function heightOf(who: MercSubject | null, scale: number): number {
		const normal = Math.max(1, who?.robot?.scale ?? 1);
		if (cutout) {
			return CUTOUT_HEIGHT * normal;
		}
		const room = (who?.room ?? FRAME_HEIGHT) * normal;
		// A taunt has its own way back (reachFrame).
		return grounded || !who || who.reach
			? room
			: Math.max(room, who.built.top * scale);
	}

	/** Where all of him shows, once the camera is there. */
	function frameOf(who: MercSubject | null, { scale, yaw }: Turntable): Seen {
		// Grounded, the front of his soles touches the bottom edge (a model
		// without foot bones: half his footprint).
		const soles = who
			? (who.built.soles ?? (who.built.foot * SHADOW_DEEP) / 2)
			: 0;
		const view = {
			aspect: camera.aspect,
			fov: FOV,
			height: heightOf(who, scale),
			width: who ? who.built.width * scale : 0,
		};
		const plain = mercFrame({
			...view,
			ground: grounded ? { reach: soles * scale } : undefined,
		});
		if (!who?.reach) {
			return { back: false, frame: plain };
		}
		const frame = reachFrame(view, who.reach, yaw);
		return { back: frame.position[2] > plain.position[2], frame };
	}

	return {
		/** Stands the camera where it sees him. */
		aim(who: MercSubject | null, { scale, yaw }: Turntable) {
			if (who?.head) {
				const { distance, x, y } = headFrame(who.head, {
					aspect: camera.aspect,
					effect: who.unusual ? haloReach(who.built.height) : null,
					fov: FOV,
					scale,
					turns,
				});
				seen = null;
				stand({ position: [x, y, distance], target: [x, y, 0] });
				return;
			}
			const { back, frame } = frameOf(who, { scale, yaw });
			const whole = glide.frame(frame);
			seen = who && { back, frame: whole };
			stand(
				closerFrame(whole, {
					aspect: camera.aspect,
					crown: who ? who.built.crown * scale : 0,
					fov: FOV,
					height: who?.tall ?? 1,
					near: closeUp.near(),
				})
			);
		},
		/** How high the camera stands without a jump. */
		eye: () => eye,
		/** Into a taunt that needs the camera further back, and out of one, it
		 * moves there from where he was `before`. Call it once the camera is
		 * aimed at who came next; answers whether to aim it again. */
		moveFrom(before: Seen | null): boolean {
			if (!(before && seen && (before.back || seen.back))) {
				return false;
			}
			glide.start(before.frame);
			return true;
		},
		near: closeUp.near,
		/** The outermost points of the taunt he plays, in the scene's units
		 * before he turns; null in a view that keeps its size: on a podium and
		 * in a cut-out he stays as big as the others. */
		reachOf(built: BuiltMerc, tall: number): readonly Vec3[] | null {
			if (grounded || cutout || built.height <= 0) {
				return null;
			}
			const scale = tall / built.height;
			const out = built.reach();
			return out.map(([x, y, z]): Vec3 => [x * scale, y * scale, z * scale]);
		},
		seen: () => seen,
		setCloseUp: closeUp.set,
		/** Moves on; answers whether to aim it again. */
		step(delta: number): boolean {
			const closing = closeUp.step(delta);
			return glide.step(delta) || closing;
		},
	};
}
