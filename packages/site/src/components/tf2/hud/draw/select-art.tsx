// The team menu and the class select as TF2 draws them: the team doors in
// their frames with the team's sign and its lamp above and the hotkey in the
// corner, the spectate television on its stand, and the row of class
// portraits, the class you pick lit up. The pictures are TF2's own (team/ and class-sel/, CREDITS.txt).

import type { TfClass } from "@hype/tf-stage";

import { faceFont, panelColour, panelFont } from "@/lib/tf2/hud/paint";

import type { ArtProps, ArtTable } from "./context";
import { FaceWords, Words } from "./kit";
import { Picture } from "./pictures";

/** MenuMainTitle: the team buttons' hotkeys. */
const MAIN_TITLE = { family: "TF2", tall: 24, weight: 500 } as const;
/** MenuKeys: the class buttons' hotkeys. */
const MENU_KEYS = { family: "TF2", tall: 12, weight: 500 } as const;
/** MenuSmallFont: "RANDOM" on the random door's sign (TeamMenuAuto). */
const MENU_SMALL = { family: "TF2", tall: 14, weight: 300 } as const;

/** A team button's door, its key (teammenu.res "&1".."&4") and its sign. */
const DOORS: Readonly<
	Record<string, { file: "blu" | "random" | "red"; hotkey: string }>
> = {
	auto: { file: "random", hotkey: "1" },
	blue: { file: "blu", hotkey: "3" },
	red: { file: "red", hotkey: "4" },
};

/** The hotkey in a button's corner, in the button's font and colour (south-west). */
function Hotkey({
	ctx,
	face,
	hotkey,
	panel,
}: Pick<ArtProps, "ctx" | "panel"> & {
	face: typeof MAIN_TITLE | typeof MENU_KEYS;
	hotkey: string;
}) {
	return (
		<span className="hb-hotkey">
			<Words
				colour={panelColour(panel, ctx.layout, ctx.state)}
				font={panelFont(panel, ctx.layout) ?? faceFont(face, ctx.layout)}
			>
				{hotkey}
			</Words>
		</span>
	);
}

/**
 * A team door. The button is the door leaf; TF2's model draws the frame
 * around it and the team's sign above it, so both reach past the box.
 */
function Door({ ctx, element, panel }: ArtProps) {
	const door = DOORS[element.def.id];
	if (!door) {
		return null;
	}
	return (
		<span className="hb-fill">
			<span className="hb-door-frame">
				<Picture name={`team/door-${door.file}`} />
			</span>
			<span className="hb-door-sign">
				<i className="hb-door-lamp" />
				<Picture name={`team/sign-${door.file}`} />
				{door.file === "random" && (
					<span className="hb-centre hb-fill">
						<FaceWords colour="#000" ctx={ctx} face={MENU_SMALL}>
							RANDOM
						</FaceWords>
					</span>
				)}
			</span>
			<Hotkey ctx={ctx} face={MAIN_TITLE} hotkey={door.hotkey} panel={panel} />
		</span>
	);
}

/**
 * The television's stand and rabbit ears, which the model draws around the
 * button, in the box's hundredths (the TV is 100 by 100): a shelf under it,
 * the pole down to the floor, its foot, and two antennas up from its top.
 */
function TelevisionStand() {
	return (
		<svg
			aria-hidden="true"
			className="hb-tv-stand"
			focusable="false"
			preserveAspectRatio="none"
			viewBox="0 0 100 100"
		>
			<g stroke="#2b2420" strokeLinecap="round" strokeWidth="1.4">
				<line x1="40" x2="-6" y1="-2" y2="-118" />
				<line x1="58" x2="88" y1="-2" y2="-124" />
			</g>
			<ellipse cx="49" cy="-1" fill="#3a302a" rx="12" ry="4" />
			<ellipse cx="51" cy="330" fill="#56463d" rx="46" ry="9" />
			<rect fill="#6e5a4e" height="222" width="8" x="47" y="106" />
			<rect fill="#5b4a40" height="8" width="104" x="-2" y="100" />
		</svg>
	);
}

/** The television you spectate from (teambutton3, key "&2"); its label is a panel of its own. */
function Television({ ctx, panel }: ArtProps) {
	return (
		<span className="hb-fill">
			<TelevisionStand />
			<Picture name="team/tv" />
			<Hotkey ctx={ctx} face={MAIN_TITLE} hotkey="2" panel={panel} />
		</span>
	);
}

/** The class select's buttons, in order, with their keys and the class they pick. */
const CLASS_BUTTONS: readonly (readonly [
	string,
	TfClass | "random",
	string,
])[] = [
	["scout", "scout", "1"],
	["soldier", "soldier", "2"],
	["pyro", "pyro", "3"],
	["demoman", "demoman", "4"],
	["heavyweapons", "heavy", "5"],
	["engineer", "engineer", "6"],
	["medic", "medic", "7"],
	["sniper", "sniper", "8"],
	["spy", "spy", "9"],
	["random", "random", ""],
];

/**
 * A class button: TF2's small portrait, dimmed (image_drawcolor alpha 180)
 * until it is the class you pick, which shows its lit picture.
 */
const classButton =
	(cls: TfClass | "random", hotkey: string) =>
	({ ctx, panel }: ArtProps) => {
		const picked = cls === ctx.state.cls;
		return (
			<span className="hb-fill">
				<Picture
					name={`class-sel/${cls}${picked ? "-blu" : ""}`}
					style={picked ? undefined : { opacity: 180 / 255 }}
				/>
				{hotkey ? (
					<Hotkey ctx={ctx} face={MENU_KEYS} hotkey={hotkey} panel={panel} />
				) : null}
			</span>
		);
	};

export const SELECT_ART: ArtTable = {
	...Object.fromEntries(
		CLASS_BUTTONS.map(([id, cls, hotkey]) => [
			`classes:${id}`,
			classButton(cls, hotkey),
		])
	),
	...Object.fromEntries(Object.keys(DOORS).map((id) => [`team:${id}`, Door])),
	"team:spectate": Television,
};
