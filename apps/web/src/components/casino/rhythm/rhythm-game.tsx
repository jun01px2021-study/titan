"use client";

import type { RhythmPlayed, RhythmView } from "@hype/contracts/rhythm";
import {
	type RhythmPress,
	type RhythmResult,
	scoreRhythm,
} from "@hype/contracts/rhythm-rules";
import { Card, CardContent } from "@hype/ui/components/card";
import { Skeleton } from "@hype/ui/components/skeleton";
import { Slider } from "@hype/ui/components/slider";
import type { Route } from "next";
import Link from "next/link";
import { useRef, useState } from "react";

import { SfxToggle } from "@/components/core/micro/sfx-toggle";
import { QueryError } from "@/components/site/query-state";
import { announce, scrollBehavior } from "@/lib/a11y";
import { playTf2Sound, warmTf2Sounds } from "@/lib/tf2-sound-player";
import {
	DELAY_MAX,
	DELAY_STEP,
	keepPress,
	keptPresses,
	setRhythmDelay,
	useRhythmDelay,
} from "./rhythm-keep";
import { RhythmLanes } from "./rhythm-lanes";
import {
	CountingPanel,
	ElsewherePanel,
	PracticePanel,
	ReadyPanel,
	ResultPanel,
} from "./rhythm-panels";
import { RHYTHM_SOUNDS } from "./rhythm-run";
import { FIRST_STAKE, RhythmStart } from "./rhythm-start";
import {
	type SeenView,
	useFinishRound,
	usePractice,
	useRhythm,
	useStartRound,
} from "./use-rhythm";
import type { Playing } from "./use-round-clock";
import { scoreText } from "./words";
import "./rhythm.css";

/** What the stage shows between two rounds. */
type Shown =
	| { kind: "counting" | "elsewhere" | "ready" }
	| { kind: "practice"; result: RhythmResult }
	| { kind: "result"; round: RhythmPlayed };

const READY: Shown = { kind: "ready" };

function SoundDelay() {
	const delay = useRhythmDelay();
	return (
		<div className="space-y-1">
			<div className="flex items-baseline justify-between gap-2">
				<h3 className="font-semibold">Sound delay</h3>
				<span className="text-sm tabular-nums">{delay} ms</span>
			</div>
			<Slider
				className="px-1.5 py-3"
				max={DELAY_MAX}
				min={0}
				onValueChange={(next) => {
					const [value = 0] = Array.isArray(next) ? next : [next];
					setRhythmDelay(value);
				}}
				step={DELAY_STEP}
				thumbLabel="Sound delay in milliseconds"
				value={[delay]}
			/>
			<p className="text-muted-foreground text-sm">
				For wireless headphones and speakers that play late. Practice once and
				the page tells you what fits. This device remembers it.
			</p>
		</div>
	);
}

function Shows({
	onCheck,
	shown,
	stake,
}: {
	onCheck: () => void;
	shown: Shown;
	stake: { atMostStake: boolean; coins: number };
}) {
	switch (shown.kind) {
		case "counting":
			return <CountingPanel />;
		case "elsewhere":
			return <ElsewherePanel onCheck={onCheck} />;
		case "practice":
			return <PracticePanel result={shown.result} />;
		case "result":
			return <ResultPanel round={shown.round} />;
		default:
			return <ReadyPanel stake={stake} />;
	}
}

function Hall({ onCheck, view }: { onCheck: () => void; view: SeenView }) {
	const stage = useRef<HTMLElement>(null);
	const practised = useRef<RhythmPress[]>([]);
	const [coins, setCoins] = useState(FIRST_STAKE);
	const [playing, setPlaying] = useState<Playing | null>(null);
	/** The last round that was over here, so an old answer does not start it again. */
	const [over, setOver] = useState<string | null>(null);
	const [shown, setShown] = useState<Shown>(READY);

	const { open, paying, seenAt } = view;
	if (open && !playing && open.id !== over) {
		// Just started, or still running after a reload.
		const { bpm, elapsed, id, notes } = open;
		setPlaying({
			coins: open.coins,
			id,
			origin: seenAt - elapsed,
			song: { bpm, notes },
		});
	}

	const finish = useFinishRound((done) => {
		if (!done) {
			setShown(READY);
			return;
		}
		const { round } = done;
		setShown({ kind: "result", round });
		announce(
			`The round is over. ${scoreText(round.score)}, ${
				round.payout > 0
					? `you get ${round.payout} lucky coins`
					: "no coins this time"
			}.`
		);
		if (round.payout > 0) {
			playTf2Sound(round.payout > round.coins ? "crowd-cheer" : "coins");
		}
	});
	const start = useStartRound();
	const practice = usePractice((song) => {
		practised.current = [];
		setPlaying({ coins: null, id: null, origin: performance.now(), song });
	});

	/** A click: the sounds can be loaded, and the stage comes into view. */
	const ready = () => {
		setShown(READY);
		warmTf2Sounds([...RHYTHM_SOUNDS, "coins", "crowd-cheer"]);
		stage.current?.scrollIntoView({
			behavior: scrollBehavior(),
			block: "start",
		});
	};

	const end = ({ id, song }: Playing) => {
		setPlaying(null);
		if (id === null) {
			const result = scoreRhythm(song.notes, practised.current);
			setShown({ kind: "practice", result });
			announce(`Practice is over. ${scoreText(result.score)}.`);
			return;
		}
		setOver(id);
		const presses = keptPresses(id);
		if (!presses) {
			setShown({ kind: "elsewhere" });
			return;
		}
		setShown({ kind: "counting" });
		finish.mutate({ id, presses });
	};

	const waiting = practice.isPending ? "practice" : null;
	return (
		<div className="flex flex-col gap-4">
			<section
				aria-label="Stage"
				className="rhythm-stage"
				data-playing={playing ? "" : undefined}
				ref={stage}
			>
				{playing ? (
					<RhythmLanes
						earlier={(playing.id && keptPresses(playing.id)) || []}
						key={playing.id ?? playing.origin}
						onEnd={() => end(playing)}
						onPress={(press) => {
							if (playing.id) {
								keepPress(playing.id, press);
							} else {
								practised.current.push(press);
							}
						}}
						playing={playing}
					/>
				) : (
					<Shows
						onCheck={() => {
							setShown(READY);
							onCheck();
						}}
						shown={shown}
						stake={{ atMostStake: paying === 0, coins }}
					/>
				)}
			</section>
			{playing || finish.isPending ? null : (
				<RhythmStart
					busy={start.isPending ? "play" : waiting}
					coins={coins}
					first={shown.kind === "ready"}
					onCoins={setCoins}
					onPlay={() => {
						ready();
						start.mutate({ coins });
					}}
					onPractice={() => {
						ready();
						practice.mutate();
					}}
					paying={paying}
				/>
			)}
			<Card>
				<CardContent className="grid gap-6 md:grid-cols-2">
					<div className="space-y-2">
						<div className="flex items-center gap-2">
							<h2 className="flex-1 font-semibold text-lg">How it works</h2>
							<SfxToggle />
						</div>
						<p className="text-muted-foreground text-sm">
							Within 45 ms of the beat is Perfect, within 90 ms is Good and
							counts half. A press that hits no note costs a quarter of a note.
							Every round has new notes, and you can play with the sound off.{" "}
							<Link
								className="underline underline-offset-2"
								href={"/docs/casino/hold-the-beat" as Route}
							>
								All rules
							</Link>
						</p>
					</div>
					<SoundDelay />
				</CardContent>
			</Card>
		</div>
	);
}

/** Hold the Beat (#210): forty seconds of notes in four lanes. */
export function RhythmGame({ initial }: { initial: RhythmView | null }) {
	const query = useRhythm(initial);
	if (query.data) {
		return <Hall onCheck={() => query.refetch()} view={query.data} />;
	}
	if (query.error) {
		return (
			<QueryError
				className="rounded-lg bg-tint"
				error={query.error}
				onRetry={() => query.refetch()}
				title="Couldn't load the game"
			/>
		);
	}
	return <Skeleton className="h-[40rem]" />;
}
