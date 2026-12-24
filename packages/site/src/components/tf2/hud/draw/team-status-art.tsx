// The players along the top of a match (hudmatchstatus.res): your team left
// of the timer as class portraits with their health under them, the enemy
// right of it as silhouettes, as TF2 keeps their classes to itself.

import { classFile } from "@/lib/tf2/hud/pictures";

import type { ArtProps, ArtTable } from "./context";
import { Silhouette } from "./icons";
import { at } from "./kit";
import { Picture } from "./pictures";

const TEAM_CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"medic",
	"sniper",
] as const;

/** Where each team's row starts from the middle, a tile, the gap in 6v6 and the health bar. */
const TEAM_ROW = { blu: -45, red: 47 } as const;
const TILE = 19;
const TILE_GAP = 4;
const HEALTH_BAR = 2;

/** hudmatchstatus.res BGFrame: the match bar's frame behind both rows, in a match only. */
const MATCH_FRAME = { tall: 28, top: -5, wide: 365 } as const;

function TeamStatus({ panel }: ArtProps) {
	const middle = panel.frame.wide / 2;
	const { tall, top, wide } = MATCH_FRAME;
	return (
		<>
			<Picture
				name="color-panel-brown"
				style={at(middle - wide / 2, top, wide, tall)}
			/>
			{TEAM_CLASSES.map((cls, index) => {
				const step = index * (TILE + TILE_GAP);
				return (
					<span key={cls}>
						<span
							className="hb-portrait hb-portrait--blu"
							style={at(
								middle + TEAM_ROW.blu - TILE - step,
								0,
								TILE,
								TILE + HEALTH_BAR
							)}
						>
							<Picture
								name={`portrait/${classFile(cls, "blu")}`}
								style={at(0, 0, TILE, TILE)}
							/>
						</span>
						<span
							className="hb-portrait hb-portrait--red"
							style={at(middle + TEAM_ROW.red + step, 0, TILE, TILE)}
						>
							<Silhouette />
						</span>
					</span>
				);
			})}
		</>
	);
}

export const TEAM_STATUS_ART: ArtTable = {
	"game:teamStatus": TeamStatus,
};
