"use client";

// The Randomize button of the HUD builder (#1660). A roll is one step of the
// board's own undo, and shows the game screen, where the rolled parts are.

import type { HudLayout } from "@hype/tf-hud";

import { RandomizeButton } from "@/components/studio/randomize/randomize-button";
import { RollChoices } from "@/components/studio/randomize/roll-choices";
import { useKeptChoice } from "@/components/studio/randomize/use-kept";
import type { BuilderState } from "@/components/tf2/hud/use-builder-state";
import { useHudDefaults } from "@/components/tf2/hud/use-defaults";
import { makeDice } from "@/lib/randomize/dice";
import {
	HUD_PARTS,
	type HudPart,
	MOODS,
	type Mood,
	type RolledHud,
	rollHud,
} from "@/lib/tf2/hud/randomize";
import { toast } from "@/lib/toast";

const MOOD_IDS = MOODS.map(({ id }) => id) as [Mood, ...Mood[]];

/** The layouts that came out of a roll: undo is the roll's while one shows. */
const ROLLED = new WeakSet<HudLayout>();

const NAMES: Readonly<Record<HudPart, string>> = {
	ammo: "New ammo.",
	colours: "New colours.",
	crosshair: "New crosshair.",
	damage: "New damage numbers.",
	fonts: "New fonts.",
	health: "New health.",
	killfeed: "New kill feed.",
	meters: "New Über and meters.",
	positions: "New positions.",
};

function rolledWords(
	parts: readonly HudPart[],
	{ palette, place }: RolledHud
): string {
	const [only, second] = parts;
	const where = place && `Your health and ammo are ${place}.`;
	if (only && !second) {
		return only === "colours"
			? `New colours: ${palette}.`
			: (where ?? NAMES[only]);
	}
	const what = parts.includes("colours")
		? `New HUD in ${palette}.`
		: "New HUD.";
	return where ? `${what} ${where}` : what;
}

export function HudRandomize({ state }: { state: BuilderState }) {
	const { data: defaults } = useHudDefaults();
	const [mood, setMood] = useKeptChoice("hud.mood", MOOD_IDS);
	const { edit, history, layout, pickScreen, screen } = state;

	const roll = (ids: readonly string[], locked: readonly string[]) => {
		if (!defaults) {
			return null;
		}
		const parts = ids as readonly HudPart[];
		const rolled = rollHud({
			defaults,
			dice: makeDice(),
			keep: locked as readonly HudPart[],
			layout,
			mood,
			parts,
		});
		if (!rolled) {
			toast.info("There is nothing else to change here.");
			return null;
		}
		ROLLED.add(rolled.layout);
		edit(() => rolled.layout);
		if (screen !== "game") {
			pickScreen("game");
		}
		return rolledWords(parts, rolled);
	};

	return (
		<RandomizeButton
			canUndo={history.canUndo && ROLLED.has(layout)}
			compact
			disabled={!defaults}
			onRoll={roll}
			onUndo={history.undo}
			ownUndoKey
			parts={HUD_PARTS}
			tool="hud"
		>
			<RollChoices
				choices={MOODS}
				label="Colour mood"
				onChange={setMood}
				value={mood}
			/>
		</RandomizeButton>
	);
}
