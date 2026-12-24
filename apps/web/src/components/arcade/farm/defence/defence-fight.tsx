"use client";

/** A run under way: the numbers on top, the field, the belt and the buttons. */
import {
	type DefenceMove,
	waveRobots,
} from "@hype/contracts/farm-defence-game";
import { DEFENCE, type DefenceTwist } from "@hype/contracts/farm-defence-rules";
import { Button } from "@hype/ui/components/button";
import { useCallback, useEffect, useRef, useState } from "react";

import { useStoredValue } from "@/hooks/use-stored-value";
import { formatNumber } from "@/lib/format";
import { DefenceRobotArt } from "./defence-art";
import { DefenceBelt } from "./defence-belt";
import { DefenceField } from "./defence-field";
import type { DefenceView } from "./defence-loop";
import {
	type DefenceTool,
	isTool,
	type Refusal,
	refusalText,
	tallyRobots,
} from "./defence-text";
import { useDefence3d } from "./use-defence-3d";
import { useDefenceMoments } from "./use-defence-moments";

const TOOL_KEY = "titan-arcade:farm-defence:tool";
/** How long "End run" waits for the second press. */
const ASK_MS = 4000;
/** How long the tiles stay lit after a tool is picked or used. */
const LIT_MS = 4000;

/** The crop picked last time, unless today does not sell it. */
function useTool(twist: DefenceTwist) {
	const [stored, setStored] = useStoredValue(TOOL_KEY);
	const tool: DefenceTool =
		isTool(stored) && stored !== twist.ban ? stored : "squash";
	return { pick: (next: DefenceTool) => setStored(next), tool };
}

/** The tiles light up while the player places or digs, not all the time. */
function useLit() {
	const [lit, setLit] = useState(false);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const light = useCallback(() => {
		clearTimeout(timer.current);
		setLit(true);
		timer.current = setTimeout(() => setLit(false), LIT_MS);
	}, []);
	useEffect(() => () => clearTimeout(timer.current), []);
	return { light, lit };
}

/** Ends the run on the second press, so one slip costs no run. */
function EndButton({ onEnd }: { onEnd: () => void }) {
	const [asked, setAsked] = useState(false);
	useEffect(() => {
		if (!asked) {
			return;
		}
		const timer = setTimeout(() => setAsked(false), ASK_MS);
		return () => clearTimeout(timer);
	}, [asked]);
	return (
		<Button
			className="fd-button"
			onClick={() => (asked ? onEnd() : setAsked(true))}
			size="lg"
			variant="ghost"
		>
			{asked ? "Press again to end" : "End run"}
		</Button>
	);
}

/** The robots of the wave that comes next, or how the fight goes. */
function WaveLine({ view }: { view: DefenceView }) {
	if (view.phase !== "break") {
		return (
			<p className="fd-wave-line">
				{formatNumber(view.destroyed)} robots destroyed
			</p>
		);
	}
	return (
		<ul aria-label={`Robots of wave ${view.wave}`} className="fd-wave-line">
			{tallyRobots(waveRobots(view.seed, view.wave)).map(
				({ count, kind, name }) => (
					<li className="fd-coming" key={kind}>
						<DefenceRobotArt kind={kind} />
						<span className="tabular-nums">
							<span className="sr-only">{name} </span>
							{count}
						</span>
					</li>
				)
			)}
		</ul>
	);
}

export function DefenceFight({
	act,
	onEnd,
	pause,
	view,
}: {
	/** Does a move, or says why it is not possible. */
	act: (move: DefenceMove) => Refusal | null;
	onEnd: () => void;
	/** Holds the clock while the field loads. */
	pause: (on: boolean) => void;
	view: DefenceView;
}) {
	const { pick, tool } = useTool(view.twist);
	const [note, setNote] = useState<string | null>(null);
	const { light, lit } = useLit();
	const field = useDefence3d(view);
	const banner = useDefenceMoments(view);
	const resting = view.phase === "break";
	const loading = field.mode === "loading";

	useEffect(() => {
		pause(loading);
		return () => pause(false);
	}, [loading, pause]);

	const onTile = (lane: number, tile: number) => {
		light();
		const refusal = act(
			tool === "dig"
				? { act: "dig", lane, tile }
				: { act: "plant", crop: tool, lane, tile }
		);
		setNote(refusal ? refusalText(refusal) : null);
	};
	const onPick = (next: DefenceTool) => {
		setNote(null);
		light();
		pick(next);
	};

	return (
		<>
			<dl className="fd-hud">
				<div>
					<dt>Wave</dt>
					<dd className="tabular-nums">{view.wave}</dd>
				</div>
				<div>
					<dt>Barn</dt>
					<dd
						className="tabular-nums"
						data-low={view.barn < 3 ? "" : undefined}
					>
						{view.barn}/{DEFENCE.barn}
					</dd>
				</div>
				<div>
					<dt>Scrap</dt>
					<dd className="tabular-nums">{formatNumber(view.scrap)}</dd>
				</div>
			</dl>
			<WaveLine view={view} />
			<DefenceField
				banner={banner}
				field={field}
				lit={lit || view.crops.length === 0}
				onTile={onTile}
				tool={tool}
				view={view}
			/>
			<DefenceBelt
				note={note}
				onPick={onPick}
				pictures={field.pictures}
				scrap={view.scrap}
				tool={tool}
				twist={view.twist}
			/>
			<div className="fd-actions">
				<Button
					className="fd-button fd-button-main"
					disabled={!resting || loading || view.breakLeft === 0}
					onClick={() => act({ act: "ready" })}
					size="lg"
				>
					{resting ? (
						<>
							Start wave {view.wave}
							<span className="tabular-nums">
								({Math.ceil(view.breakLeft / DEFENCE.ticksPerSecond)} s)
							</span>
						</>
					) : (
						`Wave ${view.wave} is on`
					)}
				</Button>
				<EndButton onEnd={onEnd} />
			</div>
		</>
	);
}
