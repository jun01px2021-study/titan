"use client";

/*
 * The body of a post, comment or reply: its text, with each run of pictures
 * shown as one card stack where it stood (split-pictures.ts). A body with no
 * picture paragraphs is the same single Prose as before.
 */

import { cn } from "@hype/ui/lib/utils";
import { useMemo } from "react";

import { Prose } from "@/components/site/prose";

import { PhotoStack } from "./photo-stack";
import { splitPictures } from "./split-pictures";

/** A post is short: its headings, lines and pictures stand close together. */
const CLOSE =
	"prose-headings:mt-3 prose-headings:mb-1 prose-p:my-2 [&>:first-child]:mt-0 [&>:last-child]:mb-0";

export function PostBody({
	className,
	eager,
	html,
	size,
	textClassName,
}: {
	/** Layout of the whole body: margins, padding. */
	className?: string;
	/** Load the first picture at once, for a body that is on screen first. */
	eager?: boolean;
	/** HTML that the API already sanitized. Never pass raw user input. */
	html: string;
	size?: "sm" | "base";
	/** Type of the text parts, such as their size. */
	textClassName?: string;
}) {
	const parts = useMemo(() => splitPictures(html), [html]);
	if (!parts.some((part) => part.kind === "pictures")) {
		return (
			<Prose
				className={cn(CLOSE, className, textClassName)}
				html={html}
				size={size}
			/>
		);
	}
	return (
		<div className={className}>
			{parts.map((part, index) =>
				part.kind === "html" ? (
					<Prose
						className={cn(CLOSE, textClassName)}
						html={part.html}
						// biome-ignore lint/suspicious/noArrayIndexKey: parts only change with the HTML
						key={index}
						size={size}
					/>
				) : (
					<PhotoStack
						className="my-2 first:mt-0 last:mb-0"
						eager={eager && index === 0}
						// biome-ignore lint/suspicious/noArrayIndexKey: parts only change with the HTML
						key={index}
						photos={part.photos}
					/>
				)
			)}
		</div>
	);
}
