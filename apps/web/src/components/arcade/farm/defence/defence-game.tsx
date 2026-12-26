"use client";

/**
 * Farm defence (/arcade/farm/defence), signed in: the raid on the row of the
 * player's guild, the day's challenge with the two ways to play it, and the
 * fight itself. The server issues each run and plays
 * it again when it ends; what it answers is what counts.
 */
import "./defence.css";

import type { DefenceMode } from "@hype/contracts/farm-defence";
import type { FarmRaids } from "@hype/contracts/farm-raid";
import { Button } from "@hype/ui/components/button";
import { useCallback, useState } from "react";

import { toast } from "@/lib/toast";
import { useFarmRaids } from "../use-farm-raids";
import { DefenceChallenge } from "./defence-challenge";
import { DefenceFight } from "./defence-fight";
import { DefenceRaid } from "./defence-raid";
import { DefenceResult } from "./defence-result";
import { useDefence } from "./use-defence";
import { useDefenceBoard } from "./use-defence-board";
import {
	defenceFailure,
	type FinishedDefence,
	useDefenceSave,
} from "./use-defence-save";

export function DefenceGame({
	initialRaids,
	today,
}: {
	initialRaids: FarmRaids;
	today: number;
}) {
	const board = useDefenceBoard();
	const raids = useFarmRaids(initialRaids);
	const save = useDefenceSave();
	const { close, leave } = save;
	const [last, setLast] = useState<FinishedDefence | null>(null);
	const [starting, setStarting] = useState<DefenceMode | null>(null);
	const onOver = useCallback(
		(finished: FinishedDefence) => {
			setLast(finished);
			close(finished).catch(() => undefined);
		},
		[close]
	);
	const { act, begin, end, pause, view } = useDefence({
		onLeave: leave,
		onOver,
	});

	const day = board.data?.day ?? today;
	const start = async (mode: DefenceMode) => {
		setStarting(mode);
		try {
			begin(await save.open(mode, mode === "raid" ? raids.data.day : day));
			setLast(null);
		} catch (error) {
			toast.error(defenceFailure(error));
			// The day may have changed while the page was open.
			board.refetch().catch(() => undefined);
			raids.refetch().catch(() => undefined);
		}
		setStarting(null);
	};

	return (
		<section aria-label="Farm defence" className="fd max-sm:-mx-4">
			{view ? (
				<DefenceFight act={act} onEnd={end} pause={pause} view={view} />
			) : (
				<>
					{last ? <DefenceResult finished={last} status={save.status} /> : null}
					<DefenceRaid raids={raids.data}>
						<Button
							busy={starting === "raid"}
							className="fd-button fd-button-main"
							disabled={starting !== null}
							onClick={() => start("raid")}
							size="lg"
						>
							Defend your row
						</Button>
					</DefenceRaid>
					<DefenceChallenge day={day} waves={board.data?.today.me?.waves ?? 0}>
						<Button
							busy={starting === "daily"}
							className="fd-button fd-button-main"
							disabled={starting !== null}
							onClick={() => start("daily")}
							size="lg"
						>
							Play today's challenge
						</Button>
						<Button
							busy={starting === "free"}
							className="fd-button"
							disabled={starting !== null}
							onClick={() => start("free")}
							size="lg"
							variant="ghost"
						>
							Free run
						</Button>
					</DefenceChallenge>
				</>
			)}
		</section>
	);
}
