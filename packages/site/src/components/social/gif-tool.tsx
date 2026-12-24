"use client";

import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { ImagePlayIcon } from "lucide-react";
import { lazy } from "react";

import { preloadChunk } from "@/components/core/lazy-dialog";
import { LazyMenu } from "@/components/core/lazy-menu";
import { useMe } from "@/hooks/use-me";
import { gifConfigQuery } from "@/lib/gifs";
import { platform } from "@/lib/platform";

/* The picker and what asks KLIPY load on the first press. */
const loadPicker = () => import("./gif-picker");
const GifPicker = lazy(() =>
	loadPicker().then((m) => ({ default: m.GifPicker }))
);
const preloadPicker = preloadChunk(loadPicker);

/** Takes a GIF by its address; `onPosted` is to be called once it is posted. */
export type OnGif = (url: string, onPosted?: () => void) => void;

const LABEL = "Add a GIF";

function GifButton({
	className,
	iconClassName,
	onOpenChange,
	onPick,
}: {
	className?: string;
	iconClassName?: string;
	onOpenChange?: (open: boolean) => void;
	onPick: OnGif;
}) {
	const signedIn = Boolean(useMe().data);
	const config = useQuery({ ...gifConfigQuery, enabled: signedIn });
	const key = signedIn && config.data?.enabled ? config.data.key : null;
	if (!key) {
		return null;
	}
	const icon = <ImagePlayIcon aria-hidden="true" className={iconClassName} />;
	const trigger = (
		<button
			aria-label={LABEL}
			className={className}
			// Keep the caret in the text while the tool is pressed.
			onMouseDown={(event) => event.preventDefault()}
			title={LABEL}
			type="button"
		/>
	);
	return (
		<LazyMenu
			haspopup="dialog"
			popup={
				<GifPicker
					gifKey={key}
					label={icon}
					onOpenChange={onOpenChange}
					onPick={onPick}
					title={LABEL}
					trigger={trigger}
				/>
			}
			preload={preloadPicker}
			trigger={trigger}
		>
			{icon}
		</LazyMenu>
	);
}

/**
 * The "Add a GIF" button of the composers (#239). Nothing at all without a
 * taker, in Titan Desktop, signed out, or while the server has no key.
 */
export function GifTool({
	onPick,
	...tool
}: {
	className?: string;
	iconClassName?: string;
	onOpenChange?: (open: boolean) => void;
	onPick?: OnGif;
}) {
	return onPick && platform().gifs ? (
		<GifButton {...tool} onPick={onPick} />
	) : null;
}

/** The same in a chat composer: a round button beside the text. */
export function ChatGifTool({
	onPick,
	second,
}: {
	onPick?: OnGif;
	/** It stands after the picture button. */
	second: boolean;
}) {
	return (
		<GifTool
			className={cn(
				"relative mb-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none after:absolute after:inset-x-0 after:-inset-y-1.5 focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/10",
				second ? "-ml-2" : "-ml-2.5"
			)}
			iconClassName="size-5"
			onPick={onPick}
		/>
	);
}
