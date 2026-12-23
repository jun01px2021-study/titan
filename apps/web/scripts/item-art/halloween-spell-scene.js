// The Halloween spells (titan#1681). Every spell is a vial in TF2, one per
// spell, so each picture has that spell's own vial. The paint spells use
// Valve's icon with the spilled paint. The rest stand their vial in front of
// a real game object that tells what the spell does: the class's Halloween
// paper mask for a voice, the Spooky Shoes for footprints, the Faun Feet's
// shod hooves for the horseshoes, the weapon it changes, a ghost for Exorcism.
// All of it is from the TF2 Wiki, credited in public/art/tf2/CREDITS.md.
import { place, wikiRender } from "./merc-render.js";

/** Where a render goes, as shares of the frame. */
const box = (x, y, w, h) => ({ h, w, x, y });

/** The picture of `layers`, [wiki file, box] from back to front. */
function picture(...layers) {
	let renders = [];
	return {
		draw(ctx, size) {
			for (const [i, render] of renders.entries()) {
				place(ctx, size, render, layers[i][1], { shadow: i > 0 });
			}
		},
		async load() {
			renders = await Promise.all(layers.map(([file]) => wikiRender(file)));
		},
	};
}

const vial = (file) => `${file}_%28halloween_spell%29.png`;

const paint = (file) => picture([file, box(0.08, 0.08, 0.84, 0.84)]);

const voice = (mask, flask) =>
	picture(
		[mask, box(0.04, 0.05, 0.72, 0.84)],
		[vial(flask), box(0.5, 0.42, 0.46, 0.54)]
	);

const BOTTLE = box(0.27, 0.38, 0.7, 0.58);

const footprints = (bottle) =>
	picture(
		["4/4f/Backpack_Spooky_Shoes.png", box(0.04, 0.04, 0.72, 0.72)],
		[vial(bottle), BOTTLE]
	);

/** What a pumpkin spell changes, its jar, and the pumpkin bomb it makes. */
const pumpkins = (thing, thingBox, jar) =>
	picture(
		[thing, thingBox],
		[vial(jar), box(0.5, 0.48, 0.46, 0.48)],
		["2/2c/Pumpkinbomb.png", box(0.05, 0.46, 0.42, 0.5)]
	);

export const halloweenSpells = {
	"spell-bruised-purple-footprints": footprints(
		"1/1a/Bruised_Purple_Footprints"
	),
	"spell-chromatic-corruption": paint(
		"e/ea/Backpack_Halloween_Spell_Chromatic_Corruption.png"
	),
	"spell-corpse-gray-footprints": footprints("9/9e/Corpse_Gray_Footprints"),
	"spell-demomans-cadaverous-croak": voice(
		"2/23/Demoman_Mask.png",
		"1/1e/Demoman%27s_Cadaverous_Croak"
	),
	"spell-die-job": paint("0/03/Backpack_Halloween_Spell_Die_Job.png"),
	"spell-engineers-gravelly-growl": voice(
		"4/4c/Engineer_Mask.png",
		"7/74/Engineer%27s_Gravelly_Growl"
	),
	"spell-exorcism": picture(
		["e/e5/Tf2Ghost_nohat.png", box(0.06, 0.04, 0.7, 0.88)],
		[vial("8/89/Exorcism"), box(0.46, 0.44, 0.48, 0.52)]
	),
	"spell-gangreen-footprints": footprints("5/58/Gangreen_Footprints"),
	"spell-gourd-grenades": pumpkins(
		"7/74/Backpack_Grenade_Launcher.png",
		box(0.02, 0.06, 0.96, 0.6),
		"4/48/Gourd_Grenades"
	),
	"spell-headless-horseshoes": picture(
		["a/ab/Backpack_Faun_Feet.png", box(0.04, 0.04, 0.72, 0.76)],
		[vial("1/1b/Headless_Horseshoes"), BOTTLE]
	),
	"spell-heavys-bottomless-bass": voice(
		"f/fe/Heavy_Mask.png",
		"2/28/Heavy%27s_Bottomless_Bass"
	),
	"spell-medics-blood-curdling-bellow": voice(
		"f/f1/Medic_Mask.png",
		"2/27/Medic%27s_Blood_Curdling_Bellow"
	),
	"spell-putrescent-pigmentation": paint(
		"1/17/Backpack_Halloween_Spell_Putrescent_Pigmentation.png"
	),
	"spell-pyros-muffled-moan": voice(
		"c/c5/Pyro_Mask.png",
		"3/34/Pyro%27s_Muffled_Moan"
	),
	"spell-rotten-orange-footprints": footprints("c/cd/Rotten_Orange_Footprints"),
	"spell-scouts-spectral-snarl": voice(
		"2/25/Scout_Mask.png",
		"3/31/Scout%27s_Spectral_Snarl"
	),
	"spell-sentry-quad-pumpkins": pumpkins(
		"7/78/RED_Level_3_Sentry_Gun.png",
		box(0.03, 0.03, 0.76, 0.86),
		"3/3c/Sentry_Quad-Pumpkins"
	),
	"spell-sinister-staining": paint(
		"8/8a/Backpack_Halloween_Spell_Sinister_Staining.png"
	),
	"spell-snipers-deep-downunder-drawl": voice(
		"8/8c/Sniper_Mask.png",
		"e/e5/Sniper%27s_Deep_Downunder_Drawl"
	),
	"spell-soldiers-booming-bark": voice(
		"2/22/Soldier_Mask.png",
		"7/76/Soldier%27s_Booming_Bark"
	),
	"spell-spectral-flame": picture(
		["3/33/Backpack_Flame_Thrower.png", box(0.02, 0.08, 0.96, 0.6)],
		[vial("3/3d/Spectral_Flame"), box(0.42, 0.4, 0.55, 0.56)]
	),
	"spell-spectral-spectrum": paint(
		"a/a1/Backpack_Halloween_Spell_Spectral_Spectrum.png"
	),
	"spell-spys-creepy-croon": voice(
		"c/ce/Spy_Mask.png",
		"8/86/Spy%27s_Creepy_Croon"
	),
	"spell-squash-rockets": pumpkins(
		"1/1d/Backpack_Rocket_Launcher.png",
		box(0.02, 0.04, 0.96, 0.66),
		"3/35/Squash_Rockets"
	),
	"spell-team-spirit-footprints": footprints("a/a0/Team_Spirit_Footprints"),
	"spell-violent-violet-footprints": footprints(
		"e/e2/Violent_Violet_Footprints"
	),
};
