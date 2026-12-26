"use client";

import type { BulkDrop, BulkJob } from "@hype/contracts/bulk-jobs";
import type { PetCopyView } from "@hype/contracts/pets/copy-view";
import { Button } from "@hype/ui/components/button";
import {
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { EggIcon } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { bulkTitle, kindNote } from "@/components/bulk-jobs/bulk-words";
import { useMarkSeen } from "@/components/bulk-jobs/use-bulk-jobs";
import { OpeningFooter } from "@/components/inventory/chest-reel/opening-footer";
import { readSkipRollChoice } from "@/components/inventory/chest-reel/skip-roll";
import { GotItems } from "@/components/inventory/got-items";
import {
	UnusualBehind,
	UnusualEffectLine,
} from "@/components/items/unusual-look";
import { wantsCalmMotion } from "@/components/unbox/item-reveal-card";
import { formatNumberFull } from "@/lib/format";
import { qualityTextColor } from "@/lib/name-color";
import { playSfx } from "@/lib/sfx";

import {
	articleOf,
	HATCH_EGG_MS,
	HATCH_KNOCKS_MS,
	type HatchPhase,
	hatchMoment,
} from "./hatch-moment";
import { HatchStage } from "./hatch-stage";
import { useOwnPets } from "./pet-api";
import { PetFacts } from "./pet-facts";
import { PetPortrait } from "./pet-portrait";
import { PetWearButton } from "./pet-wear-button";
import { useEggHatching } from "./use-egg-hatching";

/** The pet's cry comes as it stands up, after the shell broke. */
const REVEAL_MS = 250;

/** Skip is gone when the pet is there: the title is read next. */
const focusTitle = (title: HTMLHeadingElement | null) => title?.focus();

/**
 * The egg, the pet, the result, on timers. A result that was looked at, the
 * remembered skip choice, reduced motion, low performance mode and the Quiet
 * look start at the result.
 */
function useHatching(job: BulkJob) {
	const rarity = job.best?.pet?.rarity;
	const unusual = Boolean(job.best?.unusual);
	const [phase, setPhase] = useState<HatchPhase>(() =>
		!rarity || job.seen || readSkipRollChoice() || wantsCalmMotion()
			? "done"
			: "egg"
	);
	const heard = useRef<boolean>(job.seen);
	useEffect(() => {
		if (!rarity) {
			return;
		}
		const { holdMs, sound } = hatchMoment(rarity, unusual);
		const timers: number[] = [];
		const at = (ms: number, run: () => void) => {
			timers.push(window.setTimeout(run, ms));
		};
		const reveal = () => {
			if (!heard.current) {
				heard.current = true;
				playSfx(sound);
			}
		};
		if (phase === "egg") {
			for (const [k, ms] of HATCH_KNOCKS_MS.entries()) {
				at(ms, () =>
					playSfx("crateRattle", {
						pitch: 1.2 + k * 0.08,
						volume: 0.4 + k * 0.2,
					})
				);
			}
			at(HATCH_EGG_MS, () => setPhase("pet"));
		} else if (phase === "pet") {
			playSfx("crateBurst", { pitch: 1.2, volume: 0.8 });
			at(REVEAL_MS, reveal);
			at(holdMs, () => setPhase("done"));
		} else {
			reveal();
		}
		return () => {
			for (const timer of timers) {
				window.clearTimeout(timer);
			}
		};
	}, [phase, rarity, unusual]);
	return { finish: () => setPhase("done"), phase };
}

/** "Hatching 12 eggs", then "You hatched an Epic Seal" or "Hatched 12 eggs". */
function Title({ job, settled }: { job: BulkJob; settled: boolean }) {
	const pet = job.best?.pet;
	if (!settled) {
		return job.done === 1
			? "Hatching your egg"
			: `Hatching ${formatNumberFull(job.done)} eggs`;
	}
	if (!pet || job.total > 1) {
		return bulkTitle(job);
	}
	return (
		<>
			You hatched {job.best?.unusual ? "an Unusual" : articleOf(pet.rarity)}{" "}
			<span style={{ color: qualityTextColor(pet.rarity) }}>
				{pet.rarity} {pet.speciesName}
			</span>
		</>
	);
}

/** Put the new pet on, or see it in the inventory, right there (#2058). */
function PetButtons({
	copyId,
	item,
	onLeave,
}: {
	copyId: string;
	item: BulkDrop["item"];
	onLeave: () => void;
}) {
	const pets = useOwnPets();
	return (
		<div className="flex flex-wrap gap-2 pt-1">
			<PetWearButton
				copyId={copyId}
				item={item}
				worn={pets.data?.worn?.id === copyId}
			/>
			{/* A pet has its own "Put on", so only the way to it comes from here. */}
			<GotItems
				items={[{ copyId: null, itemId: item.itemId }]}
				onLeave={onLeave}
				size="sm"
			/>
		</div>
	);
}

/** The only pet with all of its facts, or the rarest one of a batch. */
function Best({
	alone,
	copyId,
	item,
	onLeave,
	pet,
	unusual,
}: {
	alone: boolean;
	copyId: string | undefined;
	item: BulkDrop["item"];
	/** Closes the window. */
	onLeave: () => void;
	pet: PetCopyView;
	unusual: BulkDrop["unusual"];
}) {
	// On a phone the facts go under the picture: a long species name stays whole.
	return (
		<div className={cn("flex items-center gap-4", alone && "flex-wrap")}>
			<div className="relative isolate w-28 shrink-0 overflow-hidden rounded-lg bg-muted p-1 sm:w-36">
				<UnusualBehind unusual={unusual} />
				<PetPortrait item={item} pet={pet} />
			</div>
			{alone ? (
				<div className="min-w-56 flex-1 space-y-2">
					<UnusualEffectLine unusual={unusual} />
					<PetFacts pet={pet} />
					{copyId ? (
						<PetButtons copyId={copyId} item={item} onLeave={onLeave} />
					) : null}
				</div>
			) : (
				<div className="min-w-0 space-y-1">
					<p className="text-muted-foreground text-xs">Rarest of them all</p>
					<p
						className="font-medium"
						style={{ color: qualityTextColor(pet.rarity) }}
					>
						{pet.rarity} {pet.speciesName}
					</p>
					<UnusualEffectLine unusual={unusual} />
				</div>
			)}
		</div>
	);
}

/** After the hatching: the pet's own window, the next egg, done. */
function Actions({
	copyId,
	onClose,
	onInspect,
}: {
	/** The one pet that hatched. */
	copyId: string | undefined;
	onClose: () => void;
	onInspect: (copyId: string) => void;
}) {
	const pets = useOwnPets();
	const { busy, hatch } = useEggHatching();
	// Not while the list is read again: it may still count the egg just used.
	const egg = pets.isFetching ? undefined : pets.data?.eggs[0];
	return (
		<>
			{copyId ? (
				<Button onClick={() => onInspect(copyId)} variant="ghost">
					Open pet
				</Button>
			) : null}
			{egg || busy ? (
				<Button
					busy={busy}
					onClick={() =>
						egg ? hatch({ count: 1, itemId: egg.item.itemId }) : undefined
					}
					variant="secondary"
				>
					<EggIcon />
					Hatch another
				</Button>
			) : null}
			<Button onClick={onClose}>Done</Button>
		</>
	);
}

/**
 * What a hatching gave (#1997), inside the result window of bulk jobs: one
 * animation for the whole job, of its rarest pet, then every pet. All of them
 * are in the inventory before the egg on the screen moves.
 */
export function EggsResult({
	children,
	job,
	lines,
	onClose,
	onInspect,
}: {
	/** Every pet of a batch, rarest first. */
	children: ReactNode;
	job: BulkJob;
	/** What did not hatch, and why. */
	lines: ReactNode;
	onClose: () => void;
	/** Opens a pet's own window. */
	onInspect: (copyId: string) => void;
}) {
	const { finish, phase } = useHatching(job);
	const markSeen = useMarkSeen();
	const settled = phase === "done";
	const unseen = settled && !job.seen;
	// Closed before the pet was there: the toast offers the result again.
	useEffect(() => {
		if (unseen) {
			markSeen(job.id);
		}
	}, [job.id, markSeen, unseen]);

	const { best } = job;
	const pet = best?.pet;
	const alone = job.total === 1;
	const batch = alone ? null : children;
	return (
		<>
			<DialogHeader>
				<DialogTitle
					className="outline-none"
					key={settled ? "done" : "hatching"}
					ref={settled ? focusTitle : undefined}
					tabIndex={-1}
				>
					<Title job={job} settled={settled} />
				</DialogTitle>
				<DialogDescription>
					{alone && pet ? "It is in your inventory." : kindNote(job)}
				</DialogDescription>
			</DialogHeader>
			{best && pet && !settled ? (
				<HatchStage
					eggImage={best.eggImage}
					item={best.item}
					pet={pet}
					phase={phase}
					unusual={best.unusual}
				/>
			) : null}
			{settled ? (
				<>
					{best && pet ? (
						<Best
							alone={alone}
							copyId={best.copyId}
							item={best.item}
							onLeave={onClose}
							pet={pet}
							unusual={best.unusual}
						/>
					) : null}
					{lines}
					{batch}
				</>
			) : null}
			<OpeningFooter label="Skip the animation" settled={settled}>
				{settled ? (
					<Actions
						copyId={alone ? best?.copyId : undefined}
						onClose={onClose}
						onInspect={onInspect}
					/>
				) : (
					<Button onClick={finish} variant="secondary">
						Skip
					</Button>
				)}
			</OpeningFooter>
		</>
	);
}
