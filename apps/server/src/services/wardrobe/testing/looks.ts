// A small copy of TF2's taunt and animation data for the Wardrobe's tests:
// real taunt numbers and clip names, few enough to read.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TF_CLASSES } from "@hype/tf-equipped";

const clip = (category: string, name: string, title: string) => ({
	category,
	length: 1,
	loop: true,
	name,
	title,
});

const EVERYONE = [
	clip("stance", "stand_secondary", "Stand, secondary"),
	clip("stance", "crouch_melee", "Crouch, melee"),
	clip("stance", "stand_melee_allclass", "Stand, melee_allclass"),
	clip("move", "run_melee", "Run, melee"),
	clip("pose", "winner", "Winner"),
	clip("taunt", "kazotsky_kick", "Kazotsky Kick"),
	clip("taunt", "schadenfreude", "Schadenfreude"),
	clip("partner", "bear_hug", "Bear Hug"),
];

const picture = "https://media.titan.tf/tf2/icons/backpack/taunt.webp";

/** The files by name, as the asset folder has them. */
export const LOOK_FILES: Readonly<Record<string, unknown>> = {
	...Object.fromEntries(
		TF_CLASSES.map((cls) => [
			`anims/${cls}.json`,
			{
				class: cls,
				clips: [
					...EVERYONE,
					...(cls === "scout" || cls === "heavy"
						? [clip("stance", "stand_item1", "Stand, item1")]
						: []),
					...(cls === "spy"
						? [clip("taunt", "box_trot", "Box Trot")]
						: [clip("stance", "stand_primary", "Stand, primary")]),
				],
				v: 1,
			},
		])
	),
	"taunts.json": {
		items: {
			"463": { classes: TF_CLASSES, name: "Taunt: The Schadenfreude", picture },
			"1157": { classes: TF_CLASSES, name: "Taunt: Kazotsky Kick", picture },
			"1172": { classes: ["scout"], name: "Taunt: The Victory Lap", picture },
			"30615": { classes: ["spy"], name: "Taunt: The Box Trot", picture: null },
			"31519": { classes: ["heavy"], name: "Taunt: Bear Hug", picture },
		},
		v: 1,
	},
};

/** Writes the files to a folder of their own; its path. */
export function writeLookFiles(): string {
	const dir = mkdtempSync(join(tmpdir(), "titan-looks-"));
	mkdirSync(join(dir, "anims"));
	for (const [name, value] of Object.entries(LOOK_FILES)) {
		writeFileSync(join(dir, name), JSON.stringify(value));
	}
	return dir;
}
