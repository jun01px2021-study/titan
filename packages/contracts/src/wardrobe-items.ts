// Every item of the Wardrobe (#1837): what it is called and what it says.
// ./wardrobe-catalog has the prices and the lookups; import from there. What
// an item does on a figure is in the web app, components/wardrobe/wardrobe-acts.
import { wardrobeArt } from "./wardrobe-art";

export const WARDROBE_KINDS = ["stance", "taunt", "avatar", "unusual"] as const;
export type WardrobeKind = (typeof WARDROBE_KINDS)[number];

export interface WardrobeItem {
	blurb: string;
	/** The moving picture of the preview, when there is one. */
	clip?: string;
	id: string;
	/** Still for the tile (apps/web/public/wardrobe). */
	image: string;
	kind: WardrobeKind;
	name: string;
}

/** One held pose: a still picture is all it needs. */
const stance = (n: number, name: string, blurb: string): WardrobeItem => ({
	blurb,
	id: `stance-${n}`,
	image: wardrobeArt(`pose-${n}.webp`),
	kind: "stance",
	name,
});

/** An item that moves: a still for the tile, and a loop of it. */
const moving =
	(kind: Exclude<WardrobeKind, "stance">) =>
	(slug: string, name: string, blurb: string): WardrobeItem => ({
		blurb,
		clip: wardrobeArt(`${kind}-${slug}-loop.webp`),
		id: `${kind}-${slug}`,
		image: wardrobeArt(`${kind}-${slug}.webp`),
		kind,
		name,
	});

const taunt = moving("taunt");
const avatar = moving("avatar");
const unusual = moving("unusual");

export const WARDROBE: readonly WardrobeItem[] = [
	stance(1, "At Ease", "Weight on one leg, hands loose. The calm default."),
	stance(2, "Hunker Down", "Low and coiled, ready to bolt."),
	stance(3, "Strut", "Mid-step, all swagger."),
	stance(4, "Kick Step", "Arms crossed, one knee up."),
	stance(5, "Applause", "For when somebody earned it."),
	stance(6, "Open Arms", "Come at me."),
	stance(7, "Lunge", "Leaning in for the next fight."),
	stance(8, "Wave", "A friendly hello on your profile."),
	stance(9, "Big Win", "Both arms up. The scoreboard may disagree."),
	stance(10, "Boost Me", "Knees bent, hands ready, nobody to lift."),
	stance(
		11,
		"Pick Me",
		"One hand all the way up, in case the others missed it."
	),
	stance(12, "Always Rock", "Fist on palm. Everyone knows what comes next."),
	stance(
		13,
		"Haymaker",
		"A very large punch, paused before anyone has to take it."
	),
	stance(14, "Tiptoes", "Sneaking past, in full view."),
	stance(15, "Not the Face", "Arms first, questions later."),
	stance(16, "Facepalm", "Saw what you did and wishes otherwise."),
	stance(17, "Hocus Pocus", "Casting something. Results have not arrived."),
	stance(18, "Hover", "Sitting on nothing and doing fine."),
	stance(19, "Say Again", "The explosions were loud. Once more, please."),
	stance(20, "Running Late", "Mid-stride, and staying there."),
	taunt(
		"kazotsky",
		"Kazotsky Kick",
		"Your avatar dances the Kazotsky Kick on a loop."
	),
	taunt("house-style", "Nine Left Feet", "Each merc trained alone. It shows."),
	taunt(
		"load-bearing-air",
		"Load-Bearing Air",
		"Sit down. Nobody built you a chair."
	),
	taunt(
		"no-license",
		"No License, No Vehicle",
		"Excellent mileage. Questionable existence."
	),
	taunt(
		"protagonist-syndrome",
		"Protagonist Syndrome",
		"The other eleven players are extras."
	),
	taunt(
		"hr-incident",
		"Reportable Incident",
		"HR has been notified. HR is a Heavy."
	),
	taunt(
		"frequent-flyer",
		"Involuntary Gymnast",
		"Sticks the landing. Claims it was planned."
	),
	avatar(
		"laugh",
		"Last Laugh",
		"Your avatar laughs every time someone opens your profile."
	),
	avatar(
		"undefeated",
		"Undefeated",
		"One win. It will be mentioned for weeks."
	),
	avatar(
		"left-hanging",
		"Left Hanging",
		"The hand stayed up. So did the shame."
	),
	avatar(
		"air-five",
		"Self-Service Five",
		"Looked for a partner. Settled for air."
	),
	avatar(
		"brave-after",
		"Brave Afterwards",
		"The danger has passed. Now hear the roar."
	),
	avatar("tough-crowd", "Comedy Hour", "The punchline is you."),
	avatar(
		"trophy-speech",
		"Scoreboard Speech",
		"Bottom fragger would like to say a few words."
	),
	avatar("headfirst", "Use Your Head", "The only tool that never needs metal."),
	avatar(
		"bump-pending",
		"Bump Pending",
		"Waited ages. Made a whole thing of it."
	),
	avatar("solo-snap", "Imaginary Victim", "Great takedown. Nobody was there."),
	avatar(
		"peace-talks",
		"Ceasefire, Briefly",
		"Terms expire when the round starts."
	),
	avatar("afk", "AFK No Longer", "Stood there a while. Then had opinions."),
	avatar(
		"warm-up",
		"Hoedown Warning",
		"You have three seconds to leave the barn."
	),
	avatar("extra-credit", "Bonus Workout", "Nobody asked for a second set."),
	avatar(
		"best-of-nine",
		"Best of Nine",
		"Lost. Suggests the format was the problem."
	),
	unusual(
		"burning-flames",
		"Burning Flames",
		"Flames lick up from your hat, everywhere your avatar shows."
	),
	unusual("circling-heart", "Circling Heart", "A heart circles your head."),
	unusual(
		"blizzardy-storm",
		"Blizzardy Storm",
		"A small storm follows you around."
	),
	unusual("open-jar", "Open Jar", "The lid is gone. Stand somewhere else."),
	unusual(
		"falling-paperwork",
		"Falling Paperwork",
		"Your whole file, in no particular order."
	),
	unusual("foul-balls", "Foul Balls", "Every one of them finds your head."),
	unusual(
		"pumpkin-committee",
		"Pumpkin Committee",
		"Three lanterns, one head, no agreement."
	),
	unusual(
		"contested-points",
		"Contested Points",
		"A, B and C, none of them yours for long."
	),
	unusual(
		"arrow-practice",
		"Arrow Practice",
		"They keep missing the important part."
	),
	unusual(
		"ghost-conga",
		"Ghost Conga",
		"The one at the back never gets the steps."
	),
	unusual(
		"hats-on-hats",
		"Hats on Hats",
		"It holds right up until it does not."
	),
	unusual(
		"circling-sandvich",
		"Circling Sandvich",
		"Somebody large has not given up on lunch."
	),
	unusual(
		"circling-doves",
		"Circling Doves",
		"Sterile on the way out, less so on the way back."
	),
	unusual(
		"sticky-halo",
		"Sticky Halo",
		"A crown with a button, and you do not hold it."
	),
	unusual(
		"rocket-crossfire",
		"Rocket Crossfire",
		"Two Soldiers have a difference of opinion."
	),
	unusual(
		"pocket-sentry",
		"Pocket Sentry",
		"Small gun, small wrench, full-size attitude."
	),
	unusual("bread-teleport", "Bread Teleport", "It went in as lunch."),
	unusual(
		"tiny-abduction",
		"Tiny Abduction",
		"They only wanted the gnome, and not for long."
	),
	unusual(
		"payload-lap",
		"Payload Lap",
		"The only cart that ever had a volunteer."
	),
	unusual(
		"unboxing-loop",
		"Unboxing Loop",
		"One more key. This one feels lucky."
	),
];
