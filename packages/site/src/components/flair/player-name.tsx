import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { TitleRef } from "@hype/contracts/titles-catalog";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";

import { BirthdayBadge } from "@/components/birthday/birthday-badge";
import { TaggedName } from "@/components/name-tags/tagged-name";
import type { NameTags } from "@/components/name-tags/types";
import { WornTitle } from "@/components/name-tags/worn-title";
import { nameColorStyle } from "@/lib/name-color";

import {
	type FlairContext,
	nameplateClass,
	nameStyleClass,
	ownerAttr,
	wornId,
} from "./flair-model";

/**
 * A player's display name: the existing coloured name (Titan+ colour through
 * `nameColorStyle`, same element and classes the callers used), plus the
 * player's nameplate strip behind it and name style on the text.
 *
 * An equipped name style wins over the Titan+ colour: the style paints the
 * text itself (`-webkit-text-fill-color`), and the colour stays underneath,
 * so it comes back when the style is hidden (quiet look in lists, or "Show
 * other players' flair" off). Without flair this is the plain coloured span.
 *
 * `tags` are the name tags of the player's loadout: one in front of the name,
 * one after it (components/name-tags). They sit inside the same span, so a
 * caller's `truncate` still cuts one line.
 *
 * A name given as text is shown as a reader sees it (`plainPlayerName`): a
 * Steam name like "<#ef8141>Name" reads "Name" on every page. A name that is
 * only codes stays as written, so it never shows empty. Other children (a
 * caller's own markup) are drawn as they are.
 */
export function PlayerName({
	birthday = false,
	title,
	...props
}: PlayerNameProps & {
	/** On their birthday: the birthday badge right after the name (a sibling, so a truncated name never hides it). */
	birthday?: boolean;
	/** The title they wear (#945), after the name and badge; the Titan+ one shimmers (#1256). */
	title?: TitleRef | null;
}) {
	if (!(birthday || title)) {
		return <FlairName {...props} />;
	}
	return (
		<>
			<FlairName {...props} />
			{birthday ? <BirthdayBadge label={props.context === "profile"} /> : null}
			<WornTitle
				// The profile header's name is a heading: the title stays body size.
				className={props.context === "profile" ? "text-[0.6em]" : undefined}
				title={title}
			/>
		</>
	);
}

interface PlayerNameProps {
	children: ReactNode;
	className?: string;
	context?: FlairContext;
	flair?: FlairLoadout | null;
	nameColor?: string | null;
	steamId?: string | null;
	tags?: NameTags | null;
}

function FlairName({
	children: given,
	className,
	context = "list",
	flair,
	nameColor,
	steamId,
	tags,
}: PlayerNameProps) {
	const children =
		typeof given === "string" ? plainPlayerName(given) || given : given;
	const style = wornId(flair, "nameStyle");
	// Nameplates are a list piece; the profile header shows the banner instead.
	const plate = context === "list" ? wornId(flair, "nameplate") : undefined;
	const tagged = (name: ReactNode) =>
		tags?.front || tags?.back ? (
			<TaggedName
				name={typeof children === "string" ? children : ""}
				roomy={context === "profile"}
				tags={tags}
			>
				{name}
			</TaggedName>
		) : (
			name
		);
	if (!(style || plate)) {
		return (
			<span className={className} style={nameColorStyle(nameColor)}>
				{tagged(children)}
			</span>
		);
	}
	return (
		<span
			className={cn(plate && "flair-plate-host", className)}
			data-flair-context={context}
			data-flair-owner={ownerAttr(steamId)}
			style={nameColorStyle(nameColor)}
		>
			{plate ? (
				<span aria-hidden className={nameplateClass(plate)} data-flair-art="" />
			) : null}
			{tagged(
				style ? (
					<span className={nameStyleClass(style)}>{children}</span>
				) : (
					children
				)
			)}
		</span>
	);
}
