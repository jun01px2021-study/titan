/** How the last run ended, and what became of it on the server. */
import { DEFENCE } from "@hype/contracts/farm-defence-rules";
import { CheckIcon, CloudOffIcon, LoaderIcon } from "lucide-react";

import { playRewardText } from "@/components/arcade/play-reward";
import { CurrencyText } from "@/components/core/currency-amount";
import { countLabel } from "@/lib/format";
import { goalsText, heldText, raidText } from "./defence-text";
import type { FinishedDefence, SaveStatus } from "./use-defence-save";

function endOf({ barn, waves }: FinishedDefence): string {
	if (barn <= 0) {
		return "The barn fell";
	}
	return waves >= DEFENCE.maxWaves
		? `All ${DEFENCE.maxWaves} waves held`
		: "Run ended";
}

/** What a saved run changed, in one line. */
function savedText(
	{ result }: Extract<SaveStatus, { kind: "saved" }>,
	counted: number
): string {
	return [
		result.waves === counted
			? "Saved."
			: `Saved: the server's replay counts ${countLabel(result.waves, "wave")}.`,
		result.newBest ? "A new best on the leaderboard." : null,
		goalsText(result),
		raidText(result),
		result.play ? playRewardText(result.play) : null,
	]
		.filter(Boolean)
		.join(" ");
}

function SaveLine({
	status,
	waves,
}: {
	status: SaveStatus;
	/** The waves the page counted. */
	waves: number;
}) {
	switch (status.kind) {
		case "saving":
			return (
				<p className="fd-save" role="status">
					<LoaderIcon aria-hidden className="motion-safe:animate-spin" />
					Saving this run.
				</p>
			);
		case "saved":
			return (
				<p className="fd-save" role="status">
					<CheckIcon aria-hidden />
					<span>
						<CurrencyText>{savedText(status, waves)}</CurrencyText>
					</span>
				</p>
			);
		case "stored":
			return (
				<p className="fd-save" role="status">
					<CheckIcon aria-hidden />
					Saved. The leaderboard shows your best.
				</p>
			);
		default:
			return (
				<p className="fd-save" role="status">
					<CloudOffIcon aria-hidden />
					{status.kept
						? `This run is not saved yet. ${status.why} It is sent again when you are back online or open Farm defence again within two hours.`
						: `This run was not saved. ${status.why}`}
				</p>
			);
	}
}

export function DefenceResult({
	finished,
	status,
}: {
	finished: FinishedDefence;
	status: SaveStatus | null;
}) {
	return (
		<div className="fd-result">
			<h2 className="fd-title">{endOf(finished)}</h2>
			<p>{heldText(finished.waves, finished.destroyed)}.</p>
			{status ? <SaveLine status={status} waves={finished.waves} /> : null}
		</div>
	);
}
