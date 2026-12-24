"use client";

import type { ThemeMovePart, ThemeMoves } from "@hype/contracts/theme-parts";

import { GroupToggle } from "./group-toggle";
import { MOVE_NAMES, withMove } from "./parts-model";
import type { Designer } from "./use-designer";

const NONE = { id: "none", name: "None" } as const;

/** One part of the profile and the ways it can move. */
function Move<Part extends ThemeMovePart>({
	designer,
	moves,
	part,
}: {
	designer: Designer;
	moves: ThemeMoves | undefined;
	part: Part;
}) {
	const { choices, label } = MOVE_NAMES[part];
	return (
		<section className="space-y-2">
			<h2 className="font-medium text-sm">{label}</h2>
			<GroupToggle<(typeof choices)[number]["id"] | "none">
				groups={[NONE, ...choices]}
				label={label}
				onGroup={(next) =>
					designer.setLook((old) =>
						withMove(old, part, choices.find(({ id }) => id === next)?.id)
					)
				}
				value={moves?.[part] ?? NONE.id}
			/>
		</section>
	);
}

/** How the profile comes in and answers the pointer (#1835). */
export function MovesPart({
	designer,
	moves,
}: {
	designer: Designer;
	moves: ThemeMoves | undefined;
}) {
	return (
		<>
			<Move designer={designer} moves={moves} part="entrance" />
			<Move designer={designer} moves={moves} part="card" />
			<Move designer={designer} moves={moves} part="button" />
		</>
	);
}
