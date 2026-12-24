/**
 * The Titan+ chat settings with a text of their own: another Custom Title for
 * each team (issue #369), the message chat shows when the player joins a server
 * (#375) and the rainbow colours (#168, `./chat-rainbow`). Rows of
 * `./player-settings`; the server checks the message with the rules of a Join
 * Message item.
 */
import { colour, flag } from "./player-setting-types";

/** Longest join message: that of a Join Message item (`ITEM_MESSAGE_MAX`). */
export const PLUS_JOIN_MESSAGE_LENGTH = 64;

const teamTitle = <K extends string>(key: K, team: "BLU" | "RED") => ({
	default: "",
	description: `Shown instead of your custom title while you play on ${team}. Empty: your custom title.`,
	key,
	label: `${team} Custom Title`,
	maxLength: 32,
	type: "text" as const,
});

const teamColour = <K extends string>(key: K, team: "BLU" | "RED") =>
	colour(
		key,
		`${team} Custom Title Colour`,
		`Colour of your title on ${team}. Empty: your custom title colour.`
	);

export const PLUS_CHAT_SETTINGS = [
	teamTitle("customTitleRed", "RED"),
	teamColour("customTitleRedColor", "RED"),
	teamTitle("customTitleBlu", "BLU"),
	teamColour("customTitleBluColor", "BLU"),
	{
		default: "",
		description:
			"Shown to everyone in chat when you join a server. Write {name} where your name goes.",
		key: "joinMessage" as const,
		label: "Join Message",
		maxLength: PLUS_JOIN_MESSAGE_LENGTH,
		type: "text" as const,
	},
	flag("chatRainbowTag", "Rainbow Chat Tag", false, {
		description: "Your custom title in rainbow colours. In game: !chatrainbow.",
	}),
	flag("chatRainbowName", "Rainbow Chat Name", false, {
		description:
			"Your name in rainbow colours, in game chat and website chat. In game: !chatrainbow.",
	}),
	flag("chatRainbowMessage", "Rainbow Chat Message", false, {
		description:
			"Your messages in rainbow colours in game chat. In game: !chatrainbow.",
	}),
];
