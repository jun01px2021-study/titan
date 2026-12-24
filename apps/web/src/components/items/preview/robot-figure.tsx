"use client";

// The robot on an Exotic weapon's card (#1987): the 3D player of the Weapons
// card, in a smaller size. A chunk of its own, loaded by exotic-robot.tsx. It
// is unseen until the robot stands there, and the item's picture is under it
// until then, so a model that does not load leaves the picture.
import { WeaponMerc } from "@/components/inventory/weapon-merc";
import { hasWeaponModel } from "@/components/inventory/weapon-merc-spec";
import { useCatalog } from "@/components/tf2/use-catalog";

import type { CardRobot } from "./exotic-robot-rule";

export function RobotFigure({
	name,
	robot: { body, cls, defindex, slot },
}: {
	name: string;
	robot: CardRobot;
}) {
	const { catalog } = useCatalog(cls.id);
	if (!(catalog && hasWeaponModel(catalog, cls.id, slot, defindex))) {
		return null;
	}
	return (
		<div className="item-tip-robot">
			<WeaponMerc
				body={body}
				className="size-full"
				cls={cls}
				holding={name}
				items={[]}
				kept={{ [slot]: defindex }}
				slot={slot}
			/>
		</div>
	);
}
