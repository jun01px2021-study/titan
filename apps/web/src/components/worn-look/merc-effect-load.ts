// The half of ./merc-effect that needs three.js and the particle player:
// loaded with the first effect a merc wears.

import type { EffectGroup } from "@hype/contracts/wardrobe-tf2";
import type { EffectStand } from "@hype/tf-stage";
import type { Object3D } from "three";

import { LOST_FX_BASE } from "@/components/commerce/plus-lost";
import { dropEffect } from "@/components/worn-look/drop-effect";
import { loadEffect } from "@/components/worn-look/fx-player";
import { bodyOf, feetPoint } from "./engine-effects";
import { findBone } from "./engine-rig";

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

export async function loadMercEffect(
	id: number,
	group: EffectGroup,
	{ root, scale, scene }: EffectStand
): Promise<MercEffect | null> {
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
