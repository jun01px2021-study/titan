/**
 * The pictures of Farm defence, all of them the farm's and TF2's own: the ripe
 * crops of the farm (../farm-art-crops), TF2's sapper on a cabbage plant for
 * the vine, and the class icons of the robots.
 */
import type {
	DefenceCropId,
	DefenceRobotId,
} from "@hype/contracts/farm-defence-rules";
import { cn } from "@hype/ui/lib/utils";

import { RobotIcon } from "@/components/mvm/robot-face";
import { CropArt, type FarmStage } from "../farm-art-crops";

const PLANTS: Readonly<
	Record<DefenceCropId, { id: string; stage: FarmStage }>
> = {
	cabbage: { id: "cabbage", stage: 3 },
	peppers: { id: "peppers", stage: 3 },
	pumpkin: { id: "pumpkin", stage: 3 },
	squash: { id: "squash", stage: 3 },
	vine: { id: "cabbage", stage: 1 },
};

/** A defence crop, standing on the bottom of its box. */
export function DefenceCropArt({
	className,
	id,
}: {
	className?: string;
	id: DefenceCropId;
}) {
	const plant = PLANTS[id];
	return (
		<span aria-hidden className={cn("fd-art", className)}>
			<CropArt className="fd-art-plant" id={plant.id} stage={plant.stage} />
			{id === "vine" ? <span className="fd-art-sapper" /> : null}
		</span>
	);
}

/** A robot by its class icon, on red for the giant. */
export function DefenceRobotArt({
	className,
	kind,
}: {
	className?: string;
	kind: DefenceRobotId;
}) {
	const giant = kind === "giant";
	return (
		<span
			className={cn("fd-bot", className)}
			data-giant={giant ? "" : undefined}
		>
			<RobotIcon face={{ giant, look: giant ? "heavy" : kind }} size="sm" />
		</span>
	);
}
