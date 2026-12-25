"use client";

import {
	type LegendModifier,
	type LegendVote,
	legendsMeSchema,
} from "@hype/contracts/legends-hunt";
import { fullNumber } from "@hype/contracts/number-format";
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { useState } from "react";

import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { ApiError, api, errorMessage } from "@/lib/api-client";

import { FIGHT_HREF, votedOptions, voteShare } from "./legends-fight-text";
import { LEGENDS_ME_KEY, useLegendYou } from "./legends-me";
import { LegendsTimeLeft } from "./legends-time-left";

const VOTE_PATH = "/api/legends/vote";

/** The answer's words for a failed vote. */
function voteError(error: unknown): string {
	if (error instanceof ApiError && error.code === "LEGENDS_VOTE_CLOSED") {
		return "The vote has closed.";
	}
	return errorMessage(error, "Your vote did not go through. Try again.");
}

/** The viewer's vote when the page was read, and their pick since. */
interface Picked {
	after: LegendModifier;
	before: LegendModifier | null;
}

/**
 * The vote on how the community fights the legend on the stage, large while
 * it is open: two modifiers with their votes and share, the viewer's pick
 * lit. One vote per account, changeable until it closes. Signed out, a
 * Steam sign-in in place of the buttons. Nothing once it closed (the phase
 * line shows the winner).
 */
export function FightVote({
	legendName,
	slot,
	vote,
}: {
	legendName: string;
	slot: number;
	vote: LegendVote;
}) {
	const client = useQueryClient();
	const { signedIn, you } = useLegendYou(slot);
	const [picked, setPicked] = useState<Picked | null>(null);
	const known = you?.vote ?? null;
	const mutation = useMutation({
		mutationFn: (choice: LegendModifier) =>
			api.post<unknown>(VOTE_PATH, { choice, slot }),
		// The vote the page's counts hold: the first one known, kept.
		onMutate: () => ({ before: picked ? picked.before : known }),
		onSuccess: (answer, choice, context) => {
			const me = legendsMeSchema.safeParse(answer);
			if (me.success) {
				client.setQueryData(LEGENDS_ME_KEY, me.data);
			}
			setPicked({ after: choice, before: context?.before ?? null });
		},
	});
	if (!vote.open) {
		return null;
	}
	const options = picked
		? votedOptions(vote.options, picked.before, picked.after)
		: vote.options;
	const mine = picked?.after ?? known;
	const titleId = "rotl-vote-title";
	return (
		<section aria-labelledby={titleId} className="rotl-board-card rotl-vote">
			<header className="rotl-board-head">
				<h4 id={titleId}>Vote: how do we fight {legendName}?</h4>
				<p>
					<LegendsTimeLeft ended="Closing now" until={vote.closesAt} />
					{" · "}the winner holds for the rest of the fight
				</p>
			</header>
			<ul className="rotl-vote-options">
				{options.map((option) => {
					const percent = voteShare(option, options);
					const chosen = mine === option.id;
					const saving = mutation.isPending && mutation.variables === option.id;
					return (
						<li data-chosen={chosen ? "" : undefined} key={option.id}>
							<div className="rotl-vote-top">
								<b>{option.label}</b>
								<span>
									{fullNumber(option.votes)}{" "}
									{option.votes === 1 ? "vote" : "votes"} · {percent}%
								</span>
							</div>
							<p>{option.text}</p>
							<span aria-hidden="true" className="rotl-vote-bar">
								<span style={{ width: `${percent}%` }} />
							</span>
							{signedIn ? (
								<button
									aria-busy={saving}
									aria-pressed={chosen}
									className="rotl-vote-pick"
									disabled={mutation.isPending || chosen}
									onClick={() => mutation.mutate(option.id)}
									type="button"
								>
									{saving ? <Spinner /> : null}
									{chosen ? (
										<>
											<CheckIcon aria-hidden="true" className="size-4" />
											Your vote
										</>
									) : (
										`Vote ${option.label}`
									)}
								</button>
							) : null}
						</li>
					);
				})}
			</ul>
			{signedIn ? null : (
				<div className="rotl-vote-signin">
					<p>Sign in to vote. One vote each, changeable until it closes.</p>
					<SteamSignInButton callbackURL={FIGHT_HREF} />
				</div>
			)}
			{mutation.isError ? (
				<p className="rotl-vote-error" role="alert">
					{voteError(mutation.error)}
				</p>
			) : null}
		</section>
	);
}
