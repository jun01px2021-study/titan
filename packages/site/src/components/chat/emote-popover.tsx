"use client";

import type { EmoteItem } from "@hype/contracts/chat";
import { Button } from "@hype/ui/components/button";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { ScrollArea } from "@hype/ui/components/scroll-area";
import { SheetBody, SheetFooter } from "@hype/ui/components/sheet-parts";
import { cn } from "@hype/ui/lib/utils";
import { SettingsIcon, SmileIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type ReactElement, useState } from "react";

import { useOpenedOnce } from "@/components/core/lazy-dialog";
import { SkeletonOf, useIsSample } from "@/components/site/skullet";

import { SAMPLE_EMOTES } from "./chat-samples";
import { useEmotes } from "./emote-picker";
import { EmoteImage } from "./emote-text";

const EmotesDialog = dynamic(
	() => import("./emotes-dialog").then((m) => m.EmotesDialog),
	{ ssr: false }
);

function EmoteGrid({
	title,
	items,
	onPick,
	roomy,
}: {
	title: string;
	items: EmoteItem[];
	onPick: (name: string) => void;
	/** Finger-sized buttons, in the drawer. */
	roomy: boolean;
}) {
	// The skeleton's buttons are drawn as blocks: no pictures to load.
	const sample = useIsSample();
	return (
		<div className="space-y-1.5">
			<p className="font-medium text-muted-foreground text-xs">{title}</p>
			{items.length === 0 ? (
				<p className="text-muted-foreground text-xs">None yet.</p>
			) : (
				<div
					className={cn(
						"grid grid-cols-8 gap-1",
						roomy && "justify-items-center"
					)}
				>
					{items.map((e) => (
						<button
							className={cn(
								"flex items-center justify-center rounded-md hover:bg-muted",
								roomy ? "size-10" : "size-8"
							)}
							key={e.id}
							onClick={() => onPick(e.name)}
							title={`:${e.name}:`}
							type="button"
						>
							{sample ? null : <EmoteImage name={e.name} src={e.image} />}
						</button>
					))}
				</div>
			)}
		</div>
	);
}

/**
 * The emote menu's popover (see emote-picker.tsx): a chunk of its own that
 * mounts open on the trigger's first press. On a phone it is a drawer.
 */
export function EmotePopover({
	onPick,
	trigger,
	align,
}: {
	onPick: (token: string) => void;
	trigger: ReactElement;
	align: "start" | "end";
}) {
	const [open, setOpen] = useState(true);
	const [managing, setManaging] = useState(false);
	const dialog = useOpenedOnce(managing);
	const emotes = useEmotes();
	const pick = (name: string) => {
		onPick(`:${name}:`);
		setOpen(false);
	};
	const list = (sheet: boolean) => (
		<div className="space-y-3 p-3">
			{emotes.isError ? (
				<div className="space-y-2 text-center text-muted-foreground text-xs">
					<p>Couldn't load emotes.</p>
					<Button onClick={() => emotes.refetch()} size="xs" variant="outline">
						Retry
					</Button>
				</div>
			) : null}
			{emotes.isError && !emotes.data ? null : (
				<SkeletonOf
					data={emotes.data?.items}
					label="Loading emotes"
					sample={SAMPLE_EMOTES}
				>
					{(items) => (
						<div className="space-y-3">
							<EmoteGrid
								items={items.filter((e) => e.mine)}
								onPick={pick}
								roomy={sheet}
								title="My Emotes"
							/>
							<EmoteGrid
								items={items.filter((e) => e.isFavourite)}
								onPick={pick}
								roomy={sheet}
								title="My Favourites"
							/>
							<EmoteGrid
								items={items.filter((e) => !(e.mine || e.isFavourite))}
								onPick={pick}
								roomy={sheet}
								title="All Emotes"
							/>
						</div>
					)}
				</SkeletonOf>
			)}
		</div>
	);
	const manage = (
		<Button
			className="w-full justify-start"
			onClick={() => {
				setOpen(false);
				setManaging(true);
			}}
			size="sm"
			type="button"
			variant="ghost"
		>
			<SettingsIcon /> Manage emotes
		</Button>
	);
	return (
		<>
			<PopoverSheet
				align={align}
				className="w-80 p-0"
				label={<SmileIcon />}
				onOpenChange={setOpen}
				open={open}
				title="Emotes"
				trigger={trigger}
			>
				{(sheet) =>
					sheet ? (
						<>
							<SheetBody>{list(true)}</SheetBody>
							<SheetFooter>{manage}</SheetFooter>
						</>
					) : (
						<>
							<ScrollArea className="max-h-80">{list(false)}</ScrollArea>
							<div className="bg-tint p-1">{manage}</div>
						</>
					)
				}
			</PopoverSheet>
			{dialog ? (
				<EmotesDialog onOpenChange={setManaging} open={managing} />
			) : null}
		</>
	);
}
