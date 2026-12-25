import type { ChatMention } from "@hype/contracts/chat";
import { splitMentions } from "@hype/contracts/chat-mentions";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties } from "react";

import { NameTagText } from "@/components/name-tags/tagged-name";
import { PlayerLink } from "@/components/social/profile-hover";
import { RoleMarks } from "@/components/social/role-mark";
import { readableColor } from "@/lib/name-color";

import { EmoteText } from "./emote-text";

/** On the viewer's own bubble the pill takes the colour of its text. */
const OWN_STYLE = { "--mention-color": "currentColor" } as CSSProperties;

/**
 * A mentioned player as their name looks everywhere: role marks, name tags and
 * the name in its colour (titantf/titan#1568). On the viewer's own bubble all
 * of it takes the colour of the text, which the bubble's fill needs.
 */
function MentionPill({ mention, own }: { mention: ChatMention; own: boolean }) {
	const { badge, name, nameColor, steamId, tags } = mention;
	const color = own ? undefined : readableColor(nameColor);
	const style = color
		? ({ "--mention-color": color } as CSSProperties)
		: undefined;
	const tag = (worn: NonNullable<typeof tags>["front"]) =>
		worn && (own ? worn.text : <NameTagText tag={worn} />);
	return (
		<PlayerLink
			className={cn("mention whitespace-normal!", color && "mention-plus")}
			steamId={steamId}
			style={own ? OWN_STYLE : style}
			tapOpensCard
		>
			{badge && !own ? (
				<>
					<span className="inline-flex gap-0.5">
						<RoleMarks player={mention} />
					</span>{" "}
				</>
			) : null}
			{tags?.front ? <>{tag(tags.front)} </> : null}
			{name}
			{tags?.back ? <> {tag(tags.back)}</> : null}
		</PlayerLink>
	);
}

/**
 * A chat message (titantf/titan#1568): the players it mentions as the pills of
 * posts (mention.css), which open the player's card (a sheet on a phone), the
 * rest as text with emotes. A name is React text, never markup.
 */
export function MessageText({
	emotes,
	mentions,
	own = false,
	text,
}: {
	emotes: Record<string, string>;
	mentions?: ChatMention[];
	/** On the viewer's own bubble (accent fill). */
	own?: boolean;
	text: string;
}) {
	let offset = 0;
	return splitMentions(text, mentions).map(({ mention, text: part }) => {
		const key = offset;
		offset += part.length;
		return mention ? (
			<MentionPill key={key} mention={mention} own={own} />
		) : (
			<EmoteText emotes={emotes} key={key} text={part} />
		);
	});
}
