"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { Maximize2Icon } from "lucide-react";
import { useState } from "react";

import { StageViewer } from "@/components/media-viewer/stage-viewer";
import { formatDayUtc } from "@/lib/format";

import type { GuildFlag, Trophy } from "../types";
import { GuildTrophy, TrophyStill } from "./guild-trophy";
import { TROPHY_NAMES } from "./trophy-names";

/** The big view's square, in CSS px before ramka fits it to the screen. */
const STAGE = 720;
/** The trophies' 6 by 7 box in it. */
const FULL = "aspect-[6/7] h-full w-auto";

const wonOn = (trophy: Trophy) => `Won ${formatDayUtc(trophy.wonAt)}`;

/** "Rival Cup · Week 51 · beat [OWL] · Won 21 Dec 2026" */
const captionOf = (trophy: Trophy) =>
	[TROPHY_NAMES[trophy.kind], trophy.label, trophy.note, wonOn(trophy)].join(
		" · "
	);

/**
 * A guild trophy opened big, the way a medal is: on a desktop it fills the
 * screen, to turn with a drag, with arrows to the guild's next trophy. On a
 * phone it opens in a sheet with a button to that same view.
 */
export function TrophyViewer({
	flag,
	onSelect,
	open,
	trophies,
}: {
	flag: GuildFlag;
	/** Another trophy, or null to close. */
	onSelect: (id: string | null) => void;
	/** The open trophy's id, or null when closed. */
	open: string | null;
	trophies: readonly Trophy[];
}) {
	const phone = useIsMobile();
	const [full, setFull] = useState(false);
	const trophy = trophies.find((t) => t.id === open) ?? null;
	const items = trophies.map((t) => ({
		caption: captionOf(t),
		id: t.id,
		trophy: t,
	}));
	return (
		<>
			{phone ? (
				<BottomSheet
					onOpenChange={(next) => {
						if (!next) {
							setFull(false);
							onSelect(null);
						}
					}}
					open={trophy !== null && !full}
					title={trophy ? TROPHY_NAMES[trophy.kind] : ""}
				>
					<SheetBody className="px-4 pt-2 pb-6">
						{trophy ? (
							<div className="flex flex-col items-center gap-3 text-center">
								<GuildTrophy
									className="h-56 w-48"
									flag={flag}
									kind={trophy.kind}
									when={trophy.engraved ?? trophy.label}
								/>
								<p className="font-semibold text-sm">
									{trophy.label} · {trophy.note}
								</p>
								<p className="text-muted-foreground text-sm">{wonOn(trophy)}</p>
								<Button
									onClick={() => setFull(true)}
									size="sm"
									variant="outline"
								>
									<Maximize2Icon aria-hidden="true" />
									Full screen
								</Button>
							</div>
						) : null}
					</SheetBody>
				</BottomSheet>
			) : null}
			<StageViewer
				items={items}
				label="Trophy"
				onOpenChange={(next) => {
					if (next) {
						return;
					}
					if (phone) {
						setFull(false);
					} else {
						onSelect(null);
					}
				}}
				onValueChange={onSelect}
				open={trophy !== null && (!phone || full)}
				render={({ trophy: t }, active) => (
					<div className="flex size-full items-center justify-center">
						{active ? (
							<GuildTrophy
								className={FULL}
								flag={flag}
								interactive
								kind={t.kind}
								when={t.engraved ?? t.label}
							/>
						) : (
							<TrophyStill className={FULL} kind={t.kind} />
						)}
					</div>
				)}
				size={STAGE}
				value={trophy?.id}
			/>
		</>
	);
}

/** A trophy that opens in the viewer. */
export function TrophyButton({
	className,
	flag,
	onOpen,
	trophy,
}: {
	className?: string;
	flag: GuildFlag;
	onOpen: (id: string) => void;
	trophy: Trophy;
}) {
	return (
		<button
			aria-label={`${captionOf(trophy)}. Open in 3D`}
			className="inline-flex cursor-pointer rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
			onClick={() => onOpen(trophy.id)}
			type="button"
		>
			<GuildTrophy
				className={className}
				flag={flag}
				kind={trophy.kind}
				when={trophy.engraved ?? trophy.label}
			/>
		</button>
	);
}
