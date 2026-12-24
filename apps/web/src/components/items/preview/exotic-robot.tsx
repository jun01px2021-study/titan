"use client";

// The top of an Exotic weapon's card (#1987): the item's picture, and in its
// place the robot the weapon turns you into, in 3D with the weapon in its
// hands. The room is there from the start. The 3D code and the model load only
// when the card has stayed on the same copy for a moment, so the mouse can
// cross an inventory without loading one, and leaving the copy frees it. The
// picture stays for good in low performance mode, on a weak phone and for a
// robot or weapon without a model.
import type { ItemWeapon } from "@hype/contracts/item-details";
import dynamic from "next/dynamic";
import { type ReactNode, useEffect, useState } from "react";

import { keepsStill } from "@/components/inventory/keeps-still";
import { plainText } from "@/components/name-tags/coloured-text";
import { useLite } from "@/hooks/use-lite";

import { cardRobotOf, hasRobotStage } from "./exotic-robot-rule";
import type { PreviewItem } from "./preview-data";

const RobotFigure = dynamic(
	() => import("./robot-figure").then((m) => m.RobotFigure),
	{ loading: () => null, ssr: false }
);

/** How long the card stays on one copy before its robot loads (ms). */
const STAYS_MS = 400;

/** The robot of one copy. Mounted anew for every copy, so the wait is too. */
function StayedRobot({
	name,
	weapon,
}: {
	name: string;
	weapon: ItemWeapon | null | undefined;
}) {
	const lite = useLite();
	const [stayed, setStayed] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setStayed(!keepsStill()), STAYS_MS);
		return () => clearTimeout(timer);
	}, []);
	const robot = stayed && lite === false ? cardRobotOf(weapon) : null;
	return robot ? <RobotFigure name={name} robot={robot} /> : null;
}

/** The top of a card: its picture, with room for the robot on an Exotic's. */
export function CardStage({
	children,
	item,
	weapon,
}: {
	/** The item's picture. */
	children: ReactNode;
	item: PreviewItem;
	/** The copy's own weapon; nothing while its details are asked for. */
	weapon: ItemWeapon | null | undefined;
}) {
	return hasRobotStage(item) ? (
		<div className="item-tip-stage">
			{children}
			<StayedRobot
				key={item.serial}
				name={plainText(item.name)}
				weapon={weapon}
			/>
		</div>
	) : (
		children
	);
}
