"use client";

import type { HireBoard, HireMine } from "@hype/contracts/hire";
import type { HireKind } from "@hype/contracts/hire-rules";

import { SignInRequired } from "@/components/site/sign-in-required";

import { AsksPanel } from "./asks-panel";
import { HistoryList } from "./history-list";
import { JobPanel } from "./job-panel";
import { MyOffer } from "./my-offer";
import { OfferBoard } from "./offer-board";
import { useHireBoard, useHireMine } from "./use-hire";

/** Player hire: my job and questions on top, the offers, my own offer. */
export function HireView({
	board: firstBoard,
	kind,
	mine: firstMine,
	signedIn,
	steamId,
}: {
	board: HireBoard;
	kind: HireKind | null;
	mine: HireMine | null;
	signedIn: boolean;
	steamId: string | null;
}) {
	const { data: board } = useHireBoard(firstBoard);
	const mine = useHireMine(firstMine).data ?? null;
	const { feePercent, offers } = board;
	return (
		<div className="space-y-4">
			{mine?.job && steamId ? (
				<JobPanel job={mine.job} steamId={steamId} />
			) : null}
			{mine?.asks.length && steamId ? (
				<AsksPanel mine={mine} steamId={steamId} />
			) : null}
			<div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
				<OfferBoard
					feePercent={feePercent}
					kind={kind}
					mine={mine}
					offers={offers}
					steamId={steamId}
				/>
				<div className="space-y-4 max-lg:order-first">
					{signedIn ? null : (
						<SignInRequired
							callbackURL="/hire"
							description="Sign in to hire a target or to stand as one."
							title="Sign in to make a deal"
						/>
					)}
					{mine && steamId ? (
						<>
							<MyOffer feePercent={feePercent} mine={mine} />
							<HistoryList jobs={mine.history} steamId={steamId} />
						</>
					) : null}
				</div>
			</div>
		</div>
	);
}
