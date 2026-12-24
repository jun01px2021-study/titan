"use client";

import type { WardrobeItemDto } from "@hype/contracts/wardrobe";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import {
	CLASS_NAME,
	TeamToggle,
	WornStageRoom,
} from "@/components/worn-look/worn-look-stage";
import { useLook } from "@/hooks/use-look";
import { accentTeam, type FigureTeam } from "@/lib/accent";
import { TF_CLASSES, type TfClass } from "@/lib/class-avatar";
import { WardrobeMerc } from "./wardrobe-merc";
import { wardrobeMerc } from "./wardrobe-models";

/**
 * A Wardrobe item on a live 3D figure: a stance holds its pose, a taunt or
 * animated avatar plays, an unusual effect circles his head. It stands in
 * the team of the viewer's accent; RED and BLU switch it, and every item can
 * be tried on every class. `picture` (the item's still or clip) shows while
 * the model loads and when it cannot.
 */
export function Wardrobe3D({
	item,
	picture,
}: {
	item: WardrobeItemDto;
	picture: ReactNode;
}) {
	const { look } = useLook();
	// Until the player picks a team, the team of their accent (#463).
	const [picked, setTeam] = useState<FigureTeam | null>(null);
	const team = picked ?? accentTeam(look.accent);
	const [tfClass, setTfClass] = useState<TfClass>("soldier");
	const step = (by: number) => {
		const at = TF_CLASSES.indexOf(tfClass);
		const next = TF_CLASSES[(at + by + TF_CLASSES.length) % TF_CLASSES.length];
		if (next) {
			setTfClass(next);
		}
	};
	const bar = (
		<>
			<span className="worn-stage-row">
				<TeamToggle onChange={setTeam} team={team} />
			</span>
			<span className="worn-stage-row worn-stage-stepper">
				<button
					aria-label="Previous class"
					className="worn-chip worn-chip-icon"
					onClick={() => step(-1)}
					type="button"
				>
					<ChevronLeftIcon aria-hidden="true" className="size-4" />
				</button>
				<span aria-live="polite" className="worn-stage-class" role="status">
					{CLASS_NAME[tfClass]}
				</span>
				<button
					aria-label="Next class"
					className="worn-chip worn-chip-icon"
					onClick={() => step(1)}
					type="button"
				>
					<ChevronRightIcon aria-hidden="true" className="size-4" />
				</button>
			</span>
		</>
	);
	const label = `${item.name} on the ${CLASS_NAME[tfClass]}, ${team === "red" ? "RED" : "BLU"}, 3D model`;
	const merc = wardrobeMerc(item, tfClass, team);
	if (!merc) {
		return picture;
	}
	return (
		<WornStageRoom
			bar={bar}
			figure={<WardrobeMerc label={label} picture={picture} spec={merc} />}
			fill
			hint="Drag to turn, tap to jump"
			team={team}
		/>
	);
}
