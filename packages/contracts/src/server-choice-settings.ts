/**
 * Choices that plugins of the game servers kept for themselves, on one server or
 * until the player left (#1828, #668). titan-cosmetics keeps them on the account
 * (server_choices.sp, zombie.sp); the Amplifier plugin reads its own. Rows of
 * `./player-settings`.
 */
import { flag, rows } from "./player-setting-types";

const GAME = ["game"] as const;

/** A voice of `!pitch`: `value` is the pitch in percent the voicepitch plugin gets. */
const pitch = (label: string, value: number) => ({ label, value });

export const SERVER_CHOICE_SETTINGS = [
	...rows("general", GAME, [
		flag("engineerPads", "Engineer Pads", false, {
			description:
				"As an Engineer, build boost and jump pads in place of a teleporter, on servers that have them. In game: !pads.",
		}),
		flag("amplifier", "Amplifier", false, {
			description:
				"As an Engineer, build an Amplifier in place of a Dispenser, on servers that have it. In game: !amp.",
		}),
		flag("maHints", "Machine Attacks Hints", true, {
			description:
				"Say what to do next when the team is stuck on a Machine Attacks map. Off, !hint still shows it. In game: !hint off.",
		}),
	]),
	...rows("chat", GAME, [
		flag("tradeChat", "Trade Chat", true, {
			description:
				"See what players write in trade chat. In game: !togglechat.",
		}),
	]),
	...rows("items", GAME, [
		flag("zombieSkin", "Zombie Skin", false, {
			description:
				"Play as a zombie of your class, with its Halloween voice. In game: !zombie.",
		}),
	]),
	...rows(
		"items",
		GAME,
		[
			flag("trailGun", "Trail Gun", true, {
				description:
					"Launch a random prop with a right click of your melee weapon. In game: !propgun.",
			}),
		],
		"plus"
	),
	...rows("sounds", GAME, [
		{
			default: 100,
			description:
				"How high your character's voice sounds, on servers that have it. In game: !pitch.",
			key: "voicePitch" as const,
			label: "Voice Pitch",
			options: [
				pitch("Lowest", 50),
				pitch("Low", 70),
				pitch("Slightly Low", 85),
				pitch("Normal", 100),
				pitch("Slightly High", 115),
				pitch("High", 130),
				pitch("Very High", 150),
				pitch("Highest", 200),
			],
			type: "choice" as const,
		},
	]),
];
