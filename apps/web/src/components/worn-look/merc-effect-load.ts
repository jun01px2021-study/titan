// The half of ./merc-effect that needs three.js and the particle player:
// loaded with the first effect a merc wears.

import type { EffectGroup } from "@hype/contracts/wardrobe-tf2";
import type { EffectStand } from "@hype/tf-stage";
import type { Object3D } from "three";

import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { dropEffect } from "@/components/worn-look/drop-effect";
import { loadEffect } from "@/components/worn-look/fx-player";
import {
	type Attachment,
	attachmentPoint,
	bodyOf,
	feetPoint,
} from "./engine-effects";
import { findBone } from "./engine-rig";

/** Where an effect plays: its group's place, or his eyes. */
export type EffectSpot = EffectGroup | "eyes";

export interface MercEffect {
	dispose: () => void;
	/** Moves it to this second of its own time. */
	moveTo: (seconds: number) => void;
}

/** Where TF2 puts an effect of this group; null when the model lacks it. */
function anchorOf(group: EffectGroup, root: Object3D): Object3D | null {
	if (group === "taunt") {
		// The turntable's middle is the floor under him.
		return feetPoint(root.parent ?? root);
	}
	return findBone(root, group === "hat" ? "bip_head" : "weapon_bone");
}

/** The killstreaker at each eye the class model has, in the sheen's colour.
 * Null for a model with none, as some robots are. */
async function loadEyes(
	id: number,
	{ colour, points }: NonNullable<EffectStand["eyes"]>,
	{ root, scale, scene }: EffectStand
): Promise<MercEffect | null> {
	const attachments = root.userData.attachments as Attachment[] | undefined;
	const eyes = points.flatMap(
		(name) => attachmentPoint(root, attachments, name) ?? []
	);
	const loads = await Promise.allSettled(
		eyes.map((eye, i) =>
			loadEffect(LOST_FX_BASE, id, scene, eye, { colour, scale, seed: 7 + i })
		)
	);
	const effects = loads.flatMap((load) =>
		load.status === "fulfilled" ? [load.value] : []
	);
	const dispose = () => {
		for (const effect of effects) {
			dropEffect(effect);
		}
		for (const eye of eyes) {
			eye.removeFromParent();
		}
	};
	if (effects.length === 0) {
		dispose();
		return null;
	}
	return {
		dispose,
		moveTo(seconds) {
			for (const effect of effects) {
				effect.update(seconds);
			}
		},
	};
}

export async function loadMercEffect(
	id: number,
	group: EffectSpot,
	on: EffectStand
): Promise<MercEffect | null> {
	const { eyes, root, scale, scene } = on;
	if (group === "eyes") {
		return eyes ? loadEyes(id, eyes, on) : null;
	}
	const anchor = anchorOf(group, root);
	if (!anchor) {
		return null;
	}
	const own = group === "taunt";
	const forget = () => {
		if (own) {
			anchor.removeFromParent();
		}
	};
	try {
		const effect = await loadEffect(LOST_FX_BASE, id, scene, anchor, {
			body: own ? bodyOf(root) : null,
			scale,
		});
		return {
			dispose() {
				dropEffect(effect);
				forget();
			},
			moveTo: (seconds) => effect.update(seconds),
		};
	} catch (error) {
		forget();
		throw error;
	}
}
