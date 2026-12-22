// What stands behind a titan 3D avatar (#1335): the team wall of the "Worn in
// game" card, the accent light of the merc posters, or a TF2 paint. Each is
// one round light in three tones, so the live preview (CSS) and the saved
// picture (canvas, avatar-still.ts) are the same.
import {
	type AvatarBackdropId,
	avatarPaint,
} from "@hype/contracts/avatar-choice";
import type { CSSProperties } from "react";

import { POSTER_TONES } from "@/components/tf2/merc-poster";

export interface BackdropTones {
	edge: string;
	mid: string;
	/** The light behind the head. */
	spot: string;
}

type Team = "red" | "blu";

/** The team walls of `.worn-avatar` (backdrops-look.css), as sRGB. */
const WALLS: Record<Team, BackdropTones> = {
	blu: { edge: "#0e2433", mid: "#2b5b78", spot: "#5f9abc" },
	red: { edge: "#37120e", mid: "#7e3029", spot: "#c86556" },
};

/** Where the middle tone sits between the light and the edge. */
export const BACKDROP_MID = 0.46;

export function backdropTones(id: AvatarBackdropId, team: Team): BackdropTones {
	if (id === "accent") {
		return POSTER_TONES;
	}
	const paint = avatarPaint(id);
	return paint
		? { edge: paint.edge, mid: paint.base, spot: paint.glow }
		: WALLS[team];
}

export function backdropName(id: AvatarBackdropId): string {
	if (id === "accent") {
		return "Your accent";
	}
	return avatarPaint(id)?.name ?? "Team wall";
}

export function backdropStyle(id: AvatarBackdropId, team: Team): CSSProperties {
	const { edge, mid, spot } = backdropTones(id, team);
	return {
		backgroundImage: `radial-gradient(circle at 50% 38%, ${spot}, ${mid} ${BACKDROP_MID * 100}%, ${edge})`,
	};
}
