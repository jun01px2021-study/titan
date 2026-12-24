import { cn } from "@hype/ui/lib/utils";
import { Fragment, type ReactNode } from "react";

/** Same token regex as legacy (`/:[^:\s]*(?:::[^:\s]*)*:/`). */
const EMOTE_TOKEN_RE = /(:[^:\s]*(?:::[^:\s]*)*:)/g;
/** The text may hold an emote. */
export const MAYBE_EMOTE_RE = /:[^:\s]+:/;

/** Emote image (user-supplied https URL; next/image can't allow-list arbitrary hosts). */
export function EmoteImage({
	src,
	name,
	className,
}: {
	src: string;
	name: string;
	className?: string;
}) {
	return (
		// biome-ignore lint/performance/noImgElement: arbitrary user-supplied emote hosts
		// biome-ignore lint/correctness/useImageSize: sized via CSS
		<img
			alt={`:${name}:`}
			className={cn(
				"inline-block size-6 object-contain align-middle",
				className
			)}
			decoding="async"
			loading="lazy"
			referrerPolicy="no-referrer"
			src={src}
			title={`:${name}:`}
		/>
	);
}

/**
 * Plain-text message with `:name:` tokens replaced by emote images when the
 * emote exists. Everything else is rendered as text (React escapes it).
 */
export function EmoteText({
	text,
	emotes,
	imageClassName,
	plain = (part) => part,
}: {
	text: string;
	/** Lowercased emote name → image URL. */
	emotes: Record<string, string>;
	/** Emote size override (one-line previews use `size-4`). */
	imageClassName?: string;
	/** Draws the text around the emotes, as it is without this. */
	plain?: (text: string) => ReactNode;
}) {
	// Odd indexes of the split are `:token:` matches; key each part by its offset.
	let offset = 0;
	const parts = text.split(EMOTE_TOKEN_RE).map((part, i) => {
		const key = `${offset}`;
		offset += part.length;
		const name = part.replaceAll(":", "").trim();
		const src = i % 2 === 1 && name ? emotes[name.toLowerCase()] : undefined;
		return { key, name, part, src };
	});
	return (
		<>
			{parts.map(({ key, name, part, src }) =>
				src ? (
					<EmoteImage
						className={imageClassName}
						key={key}
						name={name}
						src={src}
					/>
				) : (
					<Fragment key={key}>{plain(part)}</Fragment>
				)
			)}
		</>
	);
}
