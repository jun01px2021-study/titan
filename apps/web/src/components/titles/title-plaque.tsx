import {
	presetTitleGradient,
	titleGradientStyle,
} from "@hype/contracts/title-gradient";
import type {
	TitleCard,
	TitlePlayer,
	TitleRaceRow,
	TitleStanding,
} from "@hype/contracts/titles";
import { cn } from "@hype/ui/lib/utils";
import { LockIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { PlayerName } from "@/components/flair/player-name";
import { TAG_FILL_DARK, themed } from "@/components/name-tags/tag-style";
import { PlayerLevel } from "@/components/player/player-level";
import { AuthorAvatar } from "@/components/social/author";
import { PlayerLink } from "@/components/social/profile-hover";
import { TitleGlyph, titleToneClass } from "./title-chip";

const ORDINAL_RULES = new Intl.PluralRules("en-US", { type: "ordinal" });
const ORDINAL_SUFFIX: Record<string, string> = {
	few: "rd",
	one: "st",
	other: "th",
	two: "nd",
};

/** 1 → "1st", 22 → "22nd". */
export const ordinal = (n: number): string =>
	`${n}${ORDINAL_SUFFIX[ORDINAL_RULES.select(n)] ?? "th"}`;

/** A face and a linked name, or the stand-in for a private profile. */
function Player({
	large = false,
	player,
}: {
	large?: boolean;
	player: TitlePlayer | null;
}) {
	if (!player) {
		return (
			<span className="flex min-w-0 items-center gap-2 text-muted-foreground">
				<span
					aria-hidden="true"
					className={cn(
						"grid shrink-0 place-items-center rounded-full bg-tint-strong",
						large ? "size-10" : "size-6"
					)}
				>
					<LockIcon className={large ? "size-4" : "size-3"} />
				</span>
				<span className={cn("truncate", large && "font-medium")}>
					A private player
				</span>
			</span>
		);
	}
	return (
		<PlayerLink
			className="flex min-w-0 items-center gap-2 rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
			steamId={player.steamId}
		>
			<AuthorAvatar
				author={{ ...player, plus: false }}
				className={large ? undefined : "size-6"}
				size={large ? "default" : "sm"}
			/>
			<PlayerName
				className={cn("truncate", large ? "font-semibold" : "font-medium")}
				flair={player.flair}
				nameColor={player.nameColor}
				steamId={player.steamId}
				tags={player.tags}
			>
				{player.name}
			</PlayerName>
			<PlayerLevel marks={large ? true : "icon"} steamId={player.steamId} />
		</PlayerLink>
	);
}

const RESTING: Record<Exclude<TitleCard["state"], "held">, string> = {
	pending: "Being decided right now. Check back in a few minutes.",
	resting: "Resting. Nobody reached the minimum, so nobody holds it.",
	revoked: "Taken away by staff. It rests until it moves on.",
};

function Holder({ action, card }: { action?: ReactNode; card: TitleCard }) {
	if (card.state !== "held" || !card.holder) {
		return (
			<p className="rounded-xl bg-tint px-3 py-3 text-[13px] text-muted-foreground">
				{RESTING[card.state === "held" ? "resting" : card.state]}
			</p>
		);
	}
	return (
		<div className="flex items-center gap-3 rounded-xl bg-tint px-3 py-2.5">
			<div className="min-w-0 flex-1">
				<Player large player={card.holder.player} />
				<p className="mt-1 text-[13px] text-muted-foreground">
					{card.holder.text}
					{card.boostPct > 0 ? `, earns ${card.boostPct}% more XP in game` : ""}
				</p>
			</div>
			{action}
		</div>
	);
}

function RaceRow({ card, row }: { card: TitleCard; row: TitleRaceRow }) {
	return (
		<li className="flex items-center gap-2.5 py-1 text-sm">
			<span className="w-4 shrink-0 text-center font-display font-extrabold text-muted-foreground tabular-nums">
				{row.place}
			</span>
			<span className="min-w-0 flex-1">
				<Player player={row.player} />
			</span>
			<span className="shrink-0 text-right tabular-nums">
				{row.text}
				{row.qualified ? null : (
					<span className="block text-[11px] text-muted-foreground">
						{card.region ? "needs 5 hours played" : "below the minimum"}
					</span>
				)}
			</span>
		</li>
	);
}

function Mine({ card, me }: { card: TitleCard; me: TitleStanding }) {
	let text: string;
	if (me.place === null) {
		text = "You: nothing counted yet";
	} else if (me.qualified) {
		text = `You: ${ordinal(me.place)} with ${me.text}`;
	} else {
		text = `You: ${ordinal(me.place)} with ${me.text}, ${card.region ? "play 5 hours to qualify" : "below the minimum"}`;
	}
	return (
		<p className="mt-1.5 rounded-lg bg-brand/10 px-2.5 py-1.5 text-[13px] tabular-nums">
			{text}
		</p>
	);
}

/**
 * The title's name in the gradient it has beside a player's name (#1343:
 * each title of the day has its own; worn-title.tsx). The stops are light,
 * so the light theme puts it on TF2's dark chat fill. Region titles have no
 * gradient and stay plain.
 */
function TitleName({ card }: { card: TitleCard }) {
	const gradient = presetTitleGradient(`leaderboard.daily.${card.id}`);
	if (!gradient) {
		return card.label;
	}
	const look = titleGradientStyle(gradient);
	return (
		<span
			className="-ms-1 inline-block rounded-md px-1.5 py-1 dark:ms-0 dark:p-0"
			style={{ backgroundColor: themed(TAG_FILL_DARK, null) }}
		>
			<span
				className={cn("flair-name--spectrum flair-anim", look.className)}
				data-title-gradient={gradient.mode}
				style={look.style as CSSProperties}
			>
				{card.label}
			</span>
		</span>
	);
}

/**
 * One title on /titles: a medal in its tone, its name, who holds it now with
 * the number that won it in plain words, and under it the running race: the
 * three who are leading for the next period, and the viewer's own place.
 */
export function TitlePlaque({
	action,
	card,
	nextLabel,
}: {
	/** Staff: the control that takes the title away. */
	action?: ReactNode;
	card: TitleCard;
	/** "tomorrow" for daily titles, "next week" for region owners. */
	nextLabel: string;
}) {
	return (
		<article
			aria-label={card.label}
			className={cn(
				"flex scroll-mt-24 flex-col gap-3 rounded-2xl bg-card p-4",
				titleToneClass(card.tone)
			)}
			// The home page's title holders link here (/titles#<id>).
			id={card.id}
		>
			<header className="flex items-center gap-3">
				<span className="title-fill title-medal size-11">
					<TitleGlyph className="size-5" icon={card.icon} />
				</span>
				<div className="min-w-0">
					<h3 className="text-balance font-display font-extrabold text-[22px] uppercase leading-[0.95]">
						<TitleName card={card} />
					</h3>
					<p className="mt-1 text-[13px] text-muted-foreground leading-snug">
						{card.how}
					</p>
				</div>
			</header>
			<Holder action={action} card={card} />
			<div>
				<h4 className="font-semibold text-[11px] text-muted-foreground uppercase tracking-wide">
					Leading now for {nextLabel}
				</h4>
				{card.race.length > 0 ? (
					<ol className="mt-1">
						{card.race.map((row) => (
							<RaceRow card={card} key={row.place} row={row} />
						))}
					</ol>
				) : (
					<p className="mt-1 text-[13px] text-muted-foreground">
						Nobody yet. The first number counted takes the lead.
					</p>
				)}
				{card.me ? <Mine card={card} me={card.me} /> : null}
				<p className="mt-2 text-[12px] text-muted-foreground">
					Minimum to win: {card.minimumText}
				</p>
			</div>
		</article>
	);
}
