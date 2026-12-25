"use client";

/** The numbers over a run, and the buttons a thumb throws with. */
import { SLEIGH } from "@hype/contracts/sleigh-rules";
import type { SleighLoad } from "@hype/contracts/sleigh-state";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import {
	FlameIcon,
	GiftIcon,
	HeartIcon,
	type LucideIcon,
	PauseIcon,
	ShieldIcon,
	StarIcon,
	TreePineIcon,
	ZapIcon,
} from "lucide-react";
import { formatNumberFull } from "@/lib/format";
import type { SleighHint, SleighHud } from "./sleigh-text";
import type { SleighPlay } from "./use-sleigh";

const HEARTS = Array.from({ length: SLEIGH.hearts }, (_, i) => i);

/** Something that wears off, with what is left of it. */
function Timer({
	icon: Icon,
	label,
	left,
}: {
	icon: LucideIcon;
	label: string;
	/** 0 to 1. */
	left: number;
}) {
	return left > 0 ? (
		<span className="sleigh-chip text-sm">
			<Icon aria-hidden className="size-4 text-(--sleigh-gold)" />
			{label}
			<span className="sleigh-way w-10">
				<i style={{ transform: `scaleX(${left})` }} />
			</span>
		</span>
	) : null;
}

/** The same thing said for a mouse and for a finger. */
const HINTS: Readonly<Record<SleighHint, { mouse: string; touch: string }>> = {
	coal: {
		mouse: "Red chimney: naughty. Right click drops coal",
		touch: "Red chimney: naughty. Give them coal",
	},
	drop: {
		mouse: "Click to drop a present down a golden chimney",
		touch: "Tap to drop a present down a golden chimney",
	},
	steer: {
		mouse: "Steer with the mouse or the arrow keys",
		touch: "Drag anywhere to steer",
	},
};

function Hint({ hint }: { hint: SleighHint }) {
	const { mouse, touch } = HINTS[hint];
	return (
		<p className="sleigh-chip px-4 py-2 text-center text-sm sm:text-base">
			<span className="pointer-coarse:hidden">{mouse}</span>
			<span className="pointer-coarse:inline hidden">{touch}</span>
		</p>
	);
}

function Throw({
	label,
	load,
	onThrow,
}: {
	label: string;
	load: SleighLoad;
	onThrow: (load: SleighLoad) => void;
}) {
	const Icon = load === "coal" ? FlameIcon : GiftIcon;
	return (
		<button
			className="sleigh-throw"
			data-load={load}
			// The moment it is touched: a click comes too late for a chimney.
			onPointerDown={(event) => {
				event.preventDefault();
				onThrow(load);
			}}
			type="button"
		>
			<Icon aria-hidden className="size-7" />
			{label}
		</button>
	);
}

function Numbers({ hud, onPause }: { hud: SleighHud; onPause: () => void }) {
	return (
		<div className="flex items-start justify-between gap-3">
			<div className="min-w-0">
				<p className="sleigh-ink font-display font-extrabold text-4xl tabular-nums leading-none sm:text-5xl">
					{formatNumberFull(hud.score)}
				</p>
				{hud.times > 1 ? (
					<p className="sleigh-ink mt-1 font-display font-extrabold text-(--sleigh-gold) text-xl leading-none sm:text-2xl">
						x{hud.times}
					</p>
				) : null}
			</div>
			<div className="flex items-start gap-2">
				<div className="flex flex-col items-end gap-1.5">
					<span
						aria-label={`${hud.hearts} of ${SLEIGH.hearts} hits left`}
						className="sleigh-chip"
						role="img"
					>
						{HEARTS.map((i) => (
							<HeartIcon
								aria-hidden
								className={cn(
									"size-4 sm:size-5",
									i < hud.hearts
										? "fill-[#ff5a52] text-[#ff5a52]"
										: "text-white/35"
								)}
								key={i}
							/>
						))}
					</span>
					<span
						className={cn(
							"sleigh-chip tabular-nums",
							hud.presents === 0 && "text-[#ffb3a8]"
						)}
					>
						<GiftIcon aria-hidden className="size-4 sm:size-5" />
						<span className="sr-only">Presents</span>
						{hud.presents}
					</span>
				</div>
				<Button
					aria-label="Pause"
					className="sleigh-button pointer-events-auto size-10 p-0"
					onClick={onPause}
					type="button"
				>
					<PauseIcon aria-hidden />
				</Button>
			</div>
		</div>
	);
}

export function SleighHudLayer({
	hud,
	play,
}: {
	hud: SleighHud;
	play: SleighPlay;
}) {
	const { hint, pause, paused, pop, throwNow } = play;
	// On a short stage these lie where the pause menu is.
	const said = paused ? null : pop;
	return (
		<div className="sleigh-layer flex flex-col">
			<div className="mb-3 flex items-center gap-2">
				<span className="sleigh-way flex-1">
					<i style={{ transform: `scaleX(${hud.done})` }} />
				</span>
				<TreePineIcon aria-hidden className="size-5 text-[#8fe08a]" />
			</div>
			<Numbers hud={hud} onPause={() => pause(true)} />
			<div className="mt-3 flex min-h-12 flex-col items-center gap-2">
				{said ? (
					<p
						aria-hidden
						className="sleigh-pop sleigh-ink"
						data-tone={said.tone}
						key={said.id}
					>
						{said.text}
					</p>
				) : null}
				{hint && !(pop || paused) ? <Hint hint={hint} /> : null}
			</div>
			<div className="mt-auto flex items-end justify-between gap-3">
				<div className="flex flex-col items-start gap-1.5">
					{hud.shield ? (
						<span className="sleigh-chip text-sm">
							<ShieldIcon aria-hidden className="size-4 text-[#7cc8ff]" />
							Shield
						</span>
					) : null}
					<Timer icon={StarIcon} label="Double" left={hud.star} />
					<Timer icon={ZapIcon} label="Boost" left={hud.boost} />
				</div>
				<div className="flex items-end gap-3">
					<Throw label="Coal" load="coal" onThrow={throwNow} />
					<Throw label="Present" load="present" onThrow={throwNow} />
				</div>
			</div>
		</div>
	);
}
