/**
 * The live preview of a designed item, per kind: chat lines in the shared
 * TF2 chat renderer, small pictures of the game for the rest
 * (`game-scenes.tsx`, `chat-bubble-scene.tsx`). The Item Designer feeds it
 * the state being edited; the submission page feeds it the stored design. No
 * hooks: it renders on the server too.
 */

import { renderEffectTemplate } from "@hype/contracts/item-effect-functions";
import { PAINTABLE_WORDS } from "@hype/contracts/item-paint";
import type {
	DesignerKind,
	DesignerKindId,
} from "@hype/contracts/workshop-designer";
import { decodeTagText } from "@hype/contracts/workshop-tags";
import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";
import type { ReactNode } from "react";

import { WornTitle } from "@/components/name-tags/worn-title";
import { readableColor } from "@/lib/name-color";

import { ChatBubbleScene } from "./chat-bubble-scene";
import {
	type ChatTeam,
	cssHex,
	TEAM_LABEL,
	TF2_BLU,
	TF2_CARD_NAME,
	TF2_RED,
	TF2_WHITE,
} from "./chat-colors";
import {
	DeathCard,
	DeathRagdoll,
	Gravestone,
	TargetHud,
	TitleOverBuilding,
	TitleOverHead,
} from "./game-scenes";
import { BadgePreview, SpritePicturePreview } from "./picture-preview";
import {
	type ChatLook,
	Ink,
	StripNote,
	Tf2ChatLine,
	Tf2ChatStrip,
	Tf2ServerLine,
} from "./tf2-chat";

// A profile, a profile card and a chat message in a page of their own: only
// for the looks of the website (#1630).
const LookPreview = dynamic(
	() => import("./look-preview").then((m) => m.LookPreview),
	{ loading: () => <Skeleton className="h-[45dvh] lg:h-136" />, ssr: false }
);

/** The designed values a preview reads (hex colours without `#`). */
export interface PreviewValues {
	color: string;
	dyeBlu: string;
	dyeRed: string;
	/** A Title's gradient spec, "" for one colour. */
	gradient: string;
	/** A Death Ragdoll's look or the id of a designed one, "" for the rest. */
	look: string;
	/** Address of the picture of a Trail, an Emote or a Badge, else "". */
	picture: string;
	tagAfterName: boolean;
	/** A Name Tag's text with its colour codes, a text kind's line or a title. */
	tagText: string;
}

interface PreviewProps {
	kind: DesignerKind;
	name: string;
	v: PreviewValues;
}

const TEAMS: ChatTeam[] = ["red", "blu"];
const SAMPLE = "gg, nice shot";
/** The title a Paint Can is tried on. */
const SAMPLE_TITLE = "Rocket Man";

/**
 * A message with `{name}` and `{team}` filled in by the game's own
 * `renderEffectTemplate`: the whole line in the item's colour, as
 * `titan-chat/item-messages.sp` prints it.
 */
function Template({
	color,
	name,
	team,
	text,
}: {
	color: string;
	name: string;
	team: ChatTeam | null;
	text: string;
}) {
	const line = renderEffectTemplate(text, {
		name,
		team: team ? TEAM_LABEL[team] : undefined,
	});
	return (
		<Tf2ServerLine>
			<Ink color={color}>{line}</Ink>
		</Tf2ServerLine>
	);
}

/** How the website shows the same colours next to a name (both themes). */
function OnTheWebsite({ children }: { children: ReactNode }) {
	return (
		<div className="rounded-xl bg-tint px-3 py-2.5">
			<p className="font-display font-extrabold text-[11px] text-muted-foreground uppercase tracking-wide">
				On the website
			</p>
			<p className="mt-1 break-words font-medium text-sm">{children}</p>
		</div>
	);
}

/** A colour as the site draws it: adjusted to stay readable in both themes. */
const site = (hex: string) => ({ color: readableColor(`#${hex}`) });

function TagPreview({ name, v }: PreviewProps) {
	const segments = decodeTagText(v.tagText, v.color || TF2_WHITE);
	const look: ChatLook = { tag: { afterName: v.tagAfterName, segments } };
	const tag = segments.map((s, i) => (
		// biome-ignore lint/suspicious/noArrayIndexKey: positional runs of one string
		<span key={i} style={site(s.color)}>
			{s.text}
		</span>
	));
	return (
		<>
			<Tf2ChatStrip>
				{TEAMS.map((team) => (
					<Tf2ChatLine
						key={team}
						look={look}
						message={SAMPLE}
						name={name}
						team={team}
					/>
				))}
				<Tf2ChatLine
					dead
					look={look}
					message="push the cart"
					name={name}
					team="red"
					teamOnly
				/>
			</Tf2ChatStrip>
			<OnTheWebsite>
				{v.tagAfterName ? `${name} ` : null}
				{tag}
				{v.tagAfterName ? null : ` ${name}`}
			</OnTheWebsite>
		</>
	);
}

function NameDyePreview({ name, v }: PreviewProps) {
	const red = v.dyeRed || TF2_RED;
	const blu = v.dyeBlu || TF2_BLU;
	return (
		<>
			<Tf2ChatStrip>
				<Tf2ChatLine
					look={{ nameColor: red }}
					message="on RED"
					name={name}
					team="red"
				/>
				<Tf2ChatLine
					look={{ nameColor: blu }}
					message="on BLU"
					name={name}
					team="blu"
				/>
				<Tf2ChatLine
					dead
					look={{ nameColor: blu }}
					message="medic!"
					name={name}
					team="blu"
					teamOnly
				/>
			</Tf2ChatStrip>
			<OnTheWebsite>
				<span style={site(red)}>{name}</span> on RED,{" "}
				<span style={site(blu)}>{name}</span> on BLU
			</OnTheWebsite>
		</>
	);
}

function ChatDyePreview({ name, v }: PreviewProps) {
	return (
		<>
			<Tf2ChatStrip>
				{TEAMS.map((team) => (
					<Tf2ChatLine
						key={team}
						look={{ messageColor: v.color }}
						message={SAMPLE}
						name={name}
						team={team}
					/>
				))}
			</Tf2ChatStrip>
			<OnTheWebsite>
				{name}: <span style={site(v.color || TF2_WHITE)}>{SAMPLE}</span>
			</OnTheWebsite>
		</>
	);
}

function DividerPreview({ name, v }: PreviewProps) {
	const text = v.tagText.trim();
	const look: ChatLook = { divider: text ? { color: v.color, text } : null };
	return (
		<Tf2ChatStrip>
			<StripNote>With your item</StripNote>
			{TEAMS.map((team) => (
				<Tf2ChatLine
					key={team}
					look={look}
					message={SAMPLE}
					name={name}
					team={team}
				/>
			))}
			<StripNote>Without it</StripNote>
			<Tf2ChatLine message={SAMPLE} name={name} team="red" />
		</Tf2ChatStrip>
	);
}

function JoinLeavePreview({ kind, name, v }: PreviewProps) {
	const stock =
		kind.id === "join-message"
			? `${name} has joined the game`
			: `${name} left the game (Disconnect by user.)`;
	return (
		<Tf2ChatStrip>
			<StripNote>With your item</StripNote>
			<Template
				color={v.color}
				name={name}
				team={null}
				text={v.tagText.trim()}
			/>
			<StripNote>Without it</StripNote>
			<Tf2ServerLine>{stock}</Tf2ServerLine>
		</Tf2ChatStrip>
	);
}

function JoinTeamPreview({ name, v }: PreviewProps) {
	return (
		<Tf2ChatStrip>
			<StripNote>With your item</StripNote>
			{TEAMS.map((team) => (
				<Template
					color={v.color}
					key={team}
					name={name}
					team={team}
					text={v.tagText.trim()}
				/>
			))}
			<StripNote>Without it</StripNote>
			<Tf2ServerLine>{`${name} joined team RED`}</Tf2ServerLine>
		</Tf2ChatStrip>
	);
}

function StateTagPreview({ kind, name, v }: PreviewProps) {
	const dead = kind.id === "dead-tag";
	const team: ChatTeam = dead ? "red" : "spec";
	const own = { color: v.color, text: v.tagText.trim() };
	return (
		<Tf2ChatStrip>
			<StripNote>With your item</StripNote>
			<Tf2ChatLine
				dead={dead}
				look={dead ? { deadTag: own } : { specTag: own }}
				message={SAMPLE}
				name={name}
				team={team}
			/>
			<StripNote>Without it</StripNote>
			<Tf2ChatLine dead={dead} message={SAMPLE} name={name} team={team} />
		</Tf2ChatStrip>
	);
}

function HudTitlePreview({ name, v }: PreviewProps) {
	return (
		<TargetHud
			color={cssHex(v.color, TF2_WHITE)}
			name={name}
			title={v.tagText.trim()}
		/>
	);
}

function DeathCardPreview({ name, v }: PreviewProps) {
	const quote = v.tagText.trim();
	return (
		<>
			<DeathCard color={cssHex(v.color, TF2_WHITE)} name={name} quote={quote} />
			<Tf2ChatStrip label="In their chat, when their target HUD is off">
				<Tf2ServerLine>
					<Ink color={TF2_CARD_NAME}>{`${name}:`}</Ink>{" "}
					<Ink color={v.color || TF2_WHITE}>{quote}</Ink>
				</Tf2ServerLine>
			</Tf2ChatStrip>
		</>
	);
}

function ChatBubblePreview({ v }: PreviewProps) {
	return <ChatBubbleScene phrase={v.tagText} />;
}

function GravestonePreview({ name, v }: PreviewProps) {
	return <Gravestone name={name} text={v.tagText.trim()} />;
}

function TitlePreview({ name, v }: PreviewProps) {
	const words = v.tagText.trim();
	return (
		<>
			<TitleOverHead
				color={cssHex(v.color, TF2_WHITE)}
				gradient={v.gradient}
				words={words}
			/>
			<OnTheWebsite>
				{name}
				<WornTitle
					title={{
						color: v.color.toUpperCase(),
						gradient: v.gradient || undefined,
						id: "design",
						name: words,
					}}
				/>
			</OnTheWebsite>
		</>
	);
}

function BuildingTitlePreview({ v }: PreviewProps) {
	return (
		<TitleOverBuilding
			color={cssHex(v.color, TF2_WHITE)}
			words={v.tagText.trim()}
		/>
	);
}

/** A can has no words of its own: its paint on a sample title. */
function PaintCanPreview({ kind, name, v }: PreviewProps) {
	return (
		<>
			<TitlePreview
				kind={kind}
				name={name}
				v={{ ...v, tagText: SAMPLE_TITLE }}
			/>
			<p className="text-muted-foreground text-xs">
				Tried on the title "{SAMPLE_TITLE}". The can paints one{" "}
				{PAINTABLE_WORDS} you own.
			</p>
		</>
	);
}

function DeathRagdollPreview({ v }: PreviewProps) {
	return <DeathRagdoll look={v.look} />;
}

function SiteLookPreview({ v }: PreviewProps) {
	return <LookPreview look={v.look} />;
}

function SpriteKindPreview({ kind, v }: PreviewProps) {
	return (
		<SpritePicturePreview
			kind={kind.id === "trail" ? "trail" : "emote"}
			picture={v.picture}
		/>
	);
}

function BadgeKindPreview({ name, v }: PreviewProps) {
	return <BadgePreview name={name} picture={v.picture} />;
}

/** One preview per kind. Sound kinds have none: their preview is the player. */
const PREVIEWS: Partial<
	Record<DesignerKindId, (props: PreviewProps) => ReactNode>
> = {
	"avatar-frame": SiteLookPreview,
	badge: BadgeKindPreview,
	"building-title": BuildingTitlePreview,
	"chat-bubble": ChatBubblePreview,
	"chat-dye": ChatDyePreview,
	"dead-tag": StateTagPreview,
	"death-card": DeathCardPreview,
	"death-ragdoll": DeathRagdollPreview,
	emote: SpriteKindPreview,
	"gravestone-message": GravestonePreview,
	"hud-title": HudTitlePreview,
	"join-message": JoinLeavePreview,
	"join-team-message": JoinTeamPreview,
	"leave-message": JoinLeavePreview,
	"name-dye": NameDyePreview,
	"name-style": SiteLookPreview,
	"name-tag": TagPreview,
	nameplate: SiteLookPreview,
	"paint-can": PaintCanPreview,
	"prefix-divider": DividerPreview,
	"spectator-tag": StateTagPreview,
	title: TitlePreview,
	trail: SpriteKindPreview,
};

/** Everything a player sees of a designed item, for its kind. */
export function DesignPreview({
	kind,
	playerName = "Player",
	values,
}: {
	kind: DesignerKind;
	playerName?: string;
	values: PreviewValues;
}) {
	const Preview = PREVIEWS[kind.id];
	if (!Preview) {
		return null;
	}
	return (
		<div className="space-y-3">
			<Preview kind={kind} name={playerName} v={values} />
		</div>
	);
}
