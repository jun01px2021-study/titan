import { ArrowUpIcon, HeartIcon, StarIcon } from "lucide-react";
import type { ComponentType } from "react";

import type { ChatDrawing } from "@/lib/setting-previews";

import { iconOf } from "./icons";
import {
	Box,
	type DrawingProps,
	GameScreen,
	Mark,
	Meter,
	Part,
	Word,
} from "./shapes";

/* ------------------------------------ chat ---------------------------------- */

const CHAT = { h: 16, w: 72, x: 4, y: 54 };

/** The older lines above the one the setting is about. */
function OlderChat() {
	return (
		<>
			<Box h={3.5} w={42} x={6} y={40} />
			<Box h={3.5} w={30} x={6} y={47} />
		</>
	);
}

function ChatLine({ id, on }: DrawingProps) {
	return (
		<GameScreen weapon={false}>
			<OlderChat />
			<Part {...CHAT} on={on}>
				<Mark icon={iconOf(id)} size={10} x={8} y={57} />
				<Box className="fill-foreground/60" h={3.5} w={16} x={22} y={60.5} />
				<Box className="fill-brand" h={3.5} w={30} x={41} y={60.5} />
			</Part>
		</GameScreen>
	);
}

/** What each prefix may look like, by its number (CHAT_PREFIXES). */
const PREFIXES: Readonly<Record<number, string>> = {
	0: "?",
	1: "Lvl 12★",
	2: "Lvl 12",
	3: "9,400 XP",
	4: "#120",
	5: "US #8",
	6: "500 cr",
	7: "75 gems",
	8: "840 K",
	9: "310 A",
	10: "620 D",
	11: "95 won",
	12: "1.35",
	13: "9k bots",
	14: "4k bots",
	15: "88 bots",
	16: "102.3",
	17: "US",
	18: "USA",
	19: "YouTube",
	20: "Twitch",
	21: "Titan+",
	22: "Staff",
	23: "Mod",
	24: "Admin",
	25: "Dev",
	26: "Contrib",
	27: "#12 S3",
	28: "#4 S2",
	29: "R3",
	30: "[TTN]",
	31: "S3 top 10",
	32: "Hero",
};

function ChatPrefix({ value }: DrawingProps) {
	const text = PREFIXES[Number(value)];
	return (
		<GameScreen weapon={false}>
			<OlderChat />
			<Part h={16} on={text !== undefined} w={42} x={4} y={54}>
				<Word className="fill-brand-text" middle x={25} y={65}>
					{text}
				</Word>
			</Part>
			<Box className="fill-foreground/60" h={3.5} w={18} x={50} y={60.5} />
			<Box h={3.5} w={32} x={72} y={60.5} />
		</GameScreen>
	);
}

function ShortPrefix({ on }: DrawingProps) {
	const w = on ? 14 : 40;
	return (
		<GameScreen weapon={false}>
			<OlderChat />
			<Part h={16} on w={w} x={4} y={54}>
				<Box className="fill-brand" h={3.5} w={w - 8} x={8} y={60.5} />
			</Part>
			<Box className="fill-foreground/60" h={3.5} w={18} x={w + 8} y={60.5} />
			<Box h={3.5} w={28} x={w + 30} y={60.5} />
		</GameScreen>
	);
}

/** The star and the heart before a name in game chat. */
function RoleIcons({ on }: DrawingProps) {
	return (
		<GameScreen weapon={false}>
			<OlderChat />
			<Part h={16} on={on} w={28} x={4} y={54}>
				<Mark icon={StarIcon} size={10} x={7} y={57} />
				<Mark icon={HeartIcon} size={10} x={19} y={57} />
			</Part>
			<Box className="fill-foreground/60" h={3.5} w={22} x={36} y={60.5} />
			<Box h={3.5} w={38} x={62} y={60.5} />
		</GameScreen>
	);
}

/* ------------------------------- notifications ------------------------------ */

const TOP = { h: 17, w: 64, x: 24, y: 6 };

function NoticeBody({ id }: { id: string }) {
	if (id === "waveNotifications") {
		return (
			<Word x={42} y={17.5}>
				Wave 3/7
			</Word>
		);
	}
	if (id === "tankNotifications") {
		return <Meter part={0.75} w={40} x={42} y={13} />;
	}
	return (
		<>
			<Box className="fill-foreground/60" h={3} w={36} x={42} y={10} />
			<Box h={3} w={26} x={42} y={16} />
		</>
	);
}

/** One message at the top of the screen. */
function Notice({ id, on }: DrawingProps) {
	return (
		<GameScreen>
			<Part {...TOP} on={on}>
				<Mark icon={iconOf(id)} size={11} x={28} y={9} />
				<NoticeBody id={id} />
			</Part>
		</GameScreen>
	);
}

function RoundSummary({ on }: DrawingProps) {
	return (
		<GameScreen hud={false} weapon={false}>
			<Part h={52} on={on} w={68} x={22} y={14}>
				<Box className="fill-brand" h={4.5} w={36} x={38} y={20} />
				<Box className="fill-foreground/50" h={3} w={54} x={29} y={32} />
				<Box h={3} w={54} x={29} y={40} />
				<Box h={3} w={54} x={29} y={48} />
				<Box h={3} w={38} x={29} y={56} />
			</Part>
		</GameScreen>
	);
}

/** Off, on the screen and in a menu, only a menu, only on the screen. */
function LevelUp({ value }: DrawingProps) {
	const choice = Number(value);
	const menu = choice === 1 || choice === 2;
	const onScreen = choice === 1 || choice === 3;
	return (
		<GameScreen weapon={false}>
			<Part h={34} on={menu} w={34} x={4} y={26}>
				<Mark icon={ArrowUpIcon} size={9} x={8} y={29} />
				<Box className="fill-foreground/60" h={3} w={14} x={19} y={32} />
				<Box h={3} w={25} x={8} y={42} />
				<Box h={3} w={19} x={8} y={49} />
			</Part>
			<Part h={16} on={onScreen} w={58} x={46} y={8}>
				<Mark icon={ArrowUpIcon} size={10} x={49} y={11} />
				<Word x={61} y={19}>
					Level 26
				</Word>
			</Part>
		</GameScreen>
	);
}

/** The Today feed, open over the game when you connect. */
function Today({ on }: DrawingProps) {
	return (
		<GameScreen hud={false} weapon={false}>
			<Part h={56} on={on} w={48} x={6} y={10}>
				<Word className="fill-brand-text" x={12} y={22}>
					Today
				</Word>
				<Box className="fill-foreground/50" h={3} w={36} x={12} y={30} />
				<Box h={3} w={28} x={12} y={38} />
				<Box className="fill-foreground/50" h={3} w={34} x={12} y={46} />
				<Box h={3} w={24} x={12} y={54} />
			</Part>
		</GameScreen>
	);
}

export const CHAT_DRAWINGS: Record<ChatDrawing, ComponentType<DrawingProps>> = {
	chatLine: ChatLine,
	chatPrefix: ChatPrefix,
	levelUp: LevelUp,
	notice: Notice,
	roleIcons: RoleIcons,
	roundSummary: RoundSummary,
	shortPrefix: ShortPrefix,
	today: Today,
};
