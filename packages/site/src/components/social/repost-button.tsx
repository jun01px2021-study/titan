"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { Repeat2Icon } from "lucide-react";
import { type ComponentProps, lazy, useState } from "react";
import { preloadChunk } from "@/components/core/lazy-dialog";
import { LazyMenu } from "@/components/core/lazy-menu";
import { RollingNumber } from "@/components/core/micro/rolling-number";
import { ROW_BUTTON, ROW_ICON, ROW_TEXT } from "./action-row";
import { compactOrNothing, fullOrNothing } from "./like-button";
import {
	type Shares,
	sameShares,
	sharesLabel,
	sharesOf,
} from "./repost-shares";
import type { FeedPost } from "./types";

/* The menu, what it saves and the quote composer load when it is opened. */
const loadMenu = () => import("./repost-menu");
const RepostMenu = lazy(() =>
	loadMenu().then((m) => ({ default: m.RepostMenu }))
);
const preloadMenu = preloadChunk(loadMenu);

/** The icon with the reposts and quotes in one count, green once reposted. */
function RepostTrigger({
	shares,
	...props
}: Omit<ComponentProps<typeof Button>, "aria-label" | "children"> & {
	shares: Shares;
}) {
	const count = shares.repostCount + shares.quoteCount;
	const label = sharesLabel(shares);
	return (
		<Button
			aria-label={label}
			className={cn(
				ROW_BUTTON,
				"gap-1.5 px-[7px]",
				count > 0 && "pr-2.5",
				shares.reposted && "text-success hover:text-success"
			)}
			data-tap=""
			title={label}
			variant="ghost"
			{...props}
		>
			<Repeat2Icon className={ROW_ICON} strokeWidth={2} />
			{/* The quiet look writes the action as a word (site-looks.css). */}
			<span data-quiet-word="">{shares.reposted ? "reposted" : "repost"}</span>
			{/* Always mounted, so the first repost's count rolls in too. */}
			<RollingNumber
				className={cn(ROW_TEXT, "tabular-nums")}
				format={compactOrNothing}
				full={fullOrNothing}
				value={count}
			/>
		</Button>
	);
}

/**
 * Repost and Quote behind one icon in a post's action row (#789). It shows a
 * press at once; the menu saves it, and puts it back if the server says no.
 */
export function RepostButton({ post }: { post: FeedPost }) {
	const said = sharesOf(post);
	const [shares, setShares] = useState(said);
	const [sent, setSent] = useState(said);
	// The list was read again and the server says something else now.
	if (!sameShares(sent, said)) {
		setSent(said);
		setShares(said);
	}
	const trigger = <RepostTrigger shares={shares} />;
	return (
		<LazyMenu
			popup={
				<RepostMenu
					onShares={setShares}
					post={post}
					shares={shares}
					trigger={trigger}
				/>
			}
			preload={preloadMenu}
			trigger={trigger}
		/>
	);
}
