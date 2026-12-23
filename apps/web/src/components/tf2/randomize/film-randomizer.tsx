"use client";

// The Randomize button of the film tab (#1660). It rolls the call sheet's own
// choices and puts them on the stage as if they were picked by hand.

import type { ClipInfo, MapInfo, SfmStage, TfClass } from "@hype/tf-stage";
import { LOOKS } from "@hype/tf-stage";
import { useEffect, useRef } from "react";

import { RandomizeButton } from "@/components/studio/randomize/randomize-button";
import { RollChoices } from "@/components/studio/randomize/roll-choices";
import { useKeptChoice } from "@/components/studio/randomize/use-kept";
import { useRollUndo } from "@/components/studio/randomize/use-roll-undo";
import { makeDice } from "@/lib/randomize/dice";
import { toast } from "@/lib/toast";

import { CLASSES, classTitle } from "../classes";
import { findStand } from "../sfm/sfm-sets";
import {
	FILM_PARTS,
	FILM_SETS,
	type FilmChoices,
	type FilmPart,
	type FilmSets,
	rollCast,
	rollFilm,
} from "./roll-film";

const SET_IDS = FILM_SETS.map(({ id }) => id) as [FilmSets, ...FilmSets[]];
const CLASS_IDS = CLASSES.map(({ id }) => id);

const same = (a: FilmChoices, b: FilmChoices) =>
	JSON.stringify(a) === JSON.stringify(b);

interface Cast {
	clips: readonly ClipInfo[];
	cls: TfClass;
}

/** The first of these classes that can play the kept moment (any class when
 * the moment is rolled too); null when none can. */
async function castFor(
	stage: SfmStage,
	order: readonly TfClass[],
	moment: string | null
): Promise<Cast | null> {
	for (const cls of order) {
		// One class at a time: the first nearly always does, and each one more
		// is a class model to load.
		// biome-ignore lint/performance/noAwaitInLoops: the next is only read when this one can't play it
		const clips = await stage.clips(cls);
		if (moment === null || clips.some(({ name }) => name === moment)) {
			return { clips, cls };
		}
	}
	return null;
}

/** "Scout, Kazotsky Kick. 2Fort, Bridge. Noir." */
function filmWords(
	film: FilmChoices,
	clips: readonly ClipInfo[],
	maps: readonly MapInfo[]
): string {
	const moment = clips.find(({ name }) => name === film.clipName)?.title;
	const cast = classTitle(film.cls);
	return [
		moment ? `${cast}, ${moment}` : cast,
		findStand(film.standId, maps).name,
		LOOKS[film.look].name,
	]
		.map((part) => `${part}.`)
		.join(" ");
}

export function FilmRandomizer({
	clips,
	maps,
	now,
	onFilm,
	stage,
}: {
	/** The clips of the class on now; empty while they are read. */
	clips: readonly ClipInfo[];
	/** The site's TF2 maps; null while the list is read. */
	maps: readonly MapInfo[] | null;
	now: FilmChoices;
	/** Puts all of these choices on at once. */
	onFilm: (film: FilmChoices) => void;
	stage: SfmStage | null;
}) {
	const [sets, setSets] = useKeptChoice("film.sets", SET_IDS);
	const rolls = useRollUndo(now, onFilm, same);
	// Another class loads its moves first; what was changed meanwhile stands.
	const latest = useRef(now);
	useEffect(() => {
		latest.current = now;
	});

	const deal = (parts: ReadonlySet<FilmPart>, cast: Cast): string => {
		const before = latest.current;
		const after = rollFilm({
			clips: cast.clips,
			dice: makeDice(),
			maps: maps ?? [],
			now: { ...before, cls: cast.cls },
			parts,
			sets,
		});
		rolls.rolled(before, after);
		onFilm(after);
		return filmWords(after, cast.clips, maps ?? []);
	};

	const dealCast = async (
		parts: ReadonlySet<FilmPart>,
		on: SfmStage
	): Promise<string | null> => {
		const cast = await castFor(
			on,
			rollCast(makeDice(), now.cls, CLASS_IDS),
			parts.has("moment") ? null : now.clipName
		);
		if (cast) {
			return deal(parts, cast);
		}
		// Only this class has the kept moment, so he stays.
		const rest = new Set([...parts].filter((part) => part !== "class"));
		if (rest.size === 0) {
			toast.info(`Only ${classTitle(now.cls)} has this moment.`);
			return null;
		}
		return deal(rest, { clips, cls: now.cls });
	};

	const roll = (ids: readonly string[]) => {
		if (!stage) {
			return null;
		}
		const parts = new Set(ids as readonly FilmPart[]);
		return parts.has("class")
			? dealCast(parts, stage)
			: deal(parts, { clips, cls: now.cls });
	};

	return (
		<RandomizeButton
			canUndo={rolls.canUndo}
			compact
			disabled={!(stage && maps && clips.length > 0)}
			onRoll={roll}
			onUndo={rolls.undo}
			parts={FILM_PARTS}
			tool="film"
		>
			<RollChoices
				choices={FILM_SETS}
				label="Sets"
				onChange={setSets}
				value={sets}
			/>
		</RandomizeButton>
	);
}
