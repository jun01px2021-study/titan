// The class you play where TF2 shows its 3D model, and the class menu's
// tips. The model panels place the model with a camera (fov, origin_x away,
// origin_z down), which sets how tall the class stands in the panel and
// where; the board draws TF2's class picture (class/, CREDITS.txt) at that
// size and place. The tips are TF2's own (tf_english.txt ClassTips_<n>_<i>,
// the ones not marked _MvM), laid out as classtipslist.res and
// classtipsitem.res set them.

import type { TfClass } from "@hype/tf-stage";

import { units } from "@/lib/tf2/hud/paint";
import { classFile } from "@/lib/tf2/hud/pictures";

import type { ArtProps, ArtTable } from "./context";
import { at, FaceWords } from "./kit";
import { Picture } from "./pictures";

/**
 * classselection.res TFPlayerModel: 480 square, fov 25, the class 320 away
 * and 49 below the camera, so it stands 278 tall from y 128 to its feet at
 * y 406, its middle at x 206. The picture shows the class from the head to
 * the thighs (190 at that scale); it fades where it ends.
 */
function ClassFigure({ ctx }: ArtProps) {
	return (
		<Picture
			name={`class/${classFile(ctx.state.cls, "blu")}`}
			style={{
				height: "39.6%",
				left: "23.1%",
				maskImage: "linear-gradient(#000 70%, transparent)",
				top: "26.7%",
				width: "39.6%",
			}}
		/>
	);
}

/**
 * scoreboard.res classmodelpanel: 130 by 260, fov 25, the class 145 away and
 * 90 below the camera, so the panel's foot cuts it at the thighs and its
 * head is at y 146: the same crop as the class picture, 114 tall.
 */
function ScoreFigure({ ctx }: ArtProps) {
	return (
		<Picture
			name={`class/${classFile(ctx.state.cls, "blu")}`}
			style={{
				height: "43.8%",
				left: "13.8%",
				top: "56.2%",
				width: "87.7%",
			}}
		/>
	);
}

/** Each class's tips, as tf_english.txt words them (ClassTips_1 to _9). */
const TIPS: Readonly<Record<TfClass, readonly string[]>> = {
	demoman: [
		"Remote detonate your stickybombs when enemies are near them!",
		"Stickybomb jump by standing on a stickybomb and jumping as you detonate it!",
	],
	engineer: [
		"Collect metal from fallen ammo boxes to build with!",
		"Build sentry guns to defend your base! Upgrade them to level 3!",
		"Build teleporters to help teammates get to the front lines!",
	],
	heavy: [
		"Spin your minigun without firing to be ready for approaching enemies!",
	],
	medic: [
		"Fill your ÜberCharge by healing your teammates!",
		"Use a full ÜberCharge to gain invulnerability for you and your Medi Gun target!",
	],
	pyro: [
		"Ambush enemies at corners!",
		"Your flamethrower is more effective the closer you are to your target!",
	],
	scout: [
		"You capture points faster than other classes!",
		"Double jump while in the air!",
	],
	sniper: [
		"Your sniper rifle will power up to do more damage while you are zoomed in!",
		"Aim for the head to do critical hits!",
	],
	soldier: [
		"Shoot your rocket launcher at enemy's feet!",
		"Use your rocket launcher to rocket jump!",
	],
	spy: [
		"Disguise yourself as a enemy and infiltrate the enemy base!",
		"Cloak yourself to avoid being seen!",
		"Backstab your enemies with your knife for an instant kill!",
		"Plant sappers on enemy sentry guns to destroy them!",
	],
};

/** ChalkboardText: the tips' font. */
const CHALKBOARD = { family: "TF2 Professor", tall: 14, weight: 500 } as const;
const TAN_LIGHT = "rgb(235 226 202)";

/**
 * The class menu's tips: no background (bgcolor 0 0 0 0), a row of at least
 * 30 a tip, its icon (pve/chalf_circle) 16 square at 0,4 and its words at
 * 25,2, 140 wide and wrapping.
 */
function ClassTips({ ctx }: ArtProps) {
	return (
		<span
			className="hb-fill"
			style={{ display: "flex", flexDirection: "column" }}
		>
			{TIPS[ctx.state.cls].map((tip) => (
				<span
					key={tip}
					style={{
						display: "flex",
						minHeight: units(30),
						position: "relative",
					}}
				>
					<Picture name="tip-circle" style={at(0, 4, 16, 16)} />
					<FaceWords
						colour={TAN_LIGHT}
						ctx={ctx}
						face={CHALKBOARD}
						style={{
							marginLeft: units(25),
							marginTop: units(2),
							whiteSpace: "normal",
							width: units(140),
						}}
					>
						{tip}
					</FaceWords>
				</span>
			))}
		</span>
	);
}

export const CLASS_ART: ArtTable = {
	"classes:model": ClassFigure,
	"classes:tips": ClassTips,
	"scores:scoreboard.classModel": ScoreFigure,
};
