"use client";

// One option of a dropdown (#2008): a small mark, then its name. The mark is
// the picture of an Unusual effect, or a dot in the colour of a quality. The
// name always stays, so a mark is never the only sign. LookSelect and the
// site's other dropdowns draw their rows and their closed button with these.

import { cn } from "cn";
import { useState } from "react";

export type OptionMark =
	/** Any CSS colour; null is an empty ring, for "Any quality". */
	| { color: string | null }
	/** The address of a see-through picture drawn for a dark background. */
	| { picture: string };

/** Addresses with no picture: a search brings a row back without a flash. */
const missing = new Set<string>();

function Picture({ small, src }: { small?: boolean; src: string }) {
	const [gone, setGone] = useState(() => missing.has(src));
	if (gone) {
		return null;
	}
	return (
		<span
			className={cn(
				"aspect-7/4 shrink-0 self-center overflow-hidden rounded-md bg-[#2a241e]",
				small ? "h-5" : "h-7"
			)}
			data-slot="option-picture"
		>
			{/* biome-ignore lint/performance/noImgElement: a small static still, loaded once its row is near */}
			<img
				alt=""
				className="size-full object-cover"
				decoding="async"
				height={small ? 20 : 28}
				loading="lazy"
				onError={() => {
					missing.add(src);
					setGone(true);
				}}
				src={src}
				width={small ? 35 : 49}
			/>
		</span>
	);
}

/** The mark alone, for the closed button (`small`) or a row of its own. */
export function OptionSign({
	mark,
	small,
}: {
	mark: OptionMark | undefined;
	small?: boolean;
}) {
	if (!mark) {
		return null;
	}
	if ("picture" in mark) {
		return <Picture key={mark.picture} small={small} src={mark.picture} />;
	}
	return (
		<span
			aria-hidden
			className={cn(
				"size-3 shrink-0 self-center rounded-full border",
				// A thin edge, so a pale colour can be seen in light mode.
				mark.color ? "border-foreground/35" : "border-muted-foreground"
			)}
			data-slot="option-dot"
			style={mark.color ? { backgroundColor: mark.color } : undefined}
		/>
	);
}

/** The inside of a row; the row itself lays its parts out side by side. */
export function OptionRow({
	inline,
	mark,
	name,
	note,
}: {
	/** The note after the name, not under it. */
	inline?: boolean;
	mark?: OptionMark | undefined;
	name: string;
	note?: string | null | undefined;
}) {
	return (
		<>
			<OptionSign mark={mark} />
			<span className={cn("min-w-0 whitespace-normal", !inline && "flex-1")}>
				{name}
				{note && !inline ? (
					<span className="block text-muted-foreground text-xs">{note}</span>
				) : null}
			</span>
			{note && inline ? (
				<span className="self-center text-xs">{note}</span>
			) : null}
		</>
	);
}
