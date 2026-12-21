"use client";

import { buttonVariants } from "@hype/ui/components/button";
import { GiftIcon, SwordsIcon } from "lucide-react";

import { RewardList } from "@/components/challenges/reward-tile";
import { SIDE_TITLE } from "@/components/site/section-title";

import type { EventChallenge } from "./types";

/** "any 3 of 5 tasks" or "every task". */
const needed = (pack: EventChallenge) => {
	const total = pack.tasks.length;
	return pack.required > 0 && pack.required < total
		? `any ${pack.required} of ${total} tasks`
		: "every task";
};

/**
 * The event's challenge pack as cards: the pack and its reward first, then
 * one card per task with its own rewards, then how to start it.
 */
export function EventPack({
	pack,
	linkOn,
}: {
	pack: EventChallenge;
	/** The campaign tab is on (its feature flag). */
	linkOn: boolean;
}) {
	return (
		<section aria-labelledby="event-pack" className="space-y-3">
			<h2 className={SIDE_TITLE} id="event-pack">
				Campaign
			</h2>
			<div className="overflow-hidden rounded-2xl bg-card">
				<div className="flex items-start gap-3 p-4">
					<span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
						<SwordsIcon className="size-5" />
					</span>
					<div className="min-w-0 space-y-1">
						<p className="font-semibold leading-tight">{pack.name}</p>
						{pack.description ? (
							<p className="text-muted-foreground text-sm">
								{pack.description}
							</p>
						) : null}
					</div>
				</div>
				{pack.rewards.length > 0 ? (
					<div className="space-y-2 bg-amber-500/10 px-4 py-3">
						<p className="flex items-center gap-1.5 font-medium text-sm">
							<GiftIcon className="size-4 text-amber-700 dark:text-amber-300" />
							Finish {needed(pack)} to earn
						</p>
						<RewardList rewards={pack.rewards} />
					</div>
				) : null}
				{pack.tasks.length > 0 ? (
					<ul className="grid gap-2 p-4 sm:grid-cols-2">
						{pack.tasks.map((t) => (
							<li
								className="flex flex-col gap-2 rounded-xl bg-tint p-3"
								key={t.id}
							>
								<div>
									<p className="font-medium text-sm leading-snug">{t.name}</p>
									{t.description ? (
										<p className="text-muted-foreground text-xs">
											{t.description}
										</p>
									) : null}
								</div>
								{t.rewards.length > 0 ? (
									<div className="mt-auto">
										<RewardList rewards={t.rewards} />
									</div>
								) : null}
							</li>
						))}
					</ul>
				) : null}
				<div className="px-4 pb-4">
					{linkOn ? (
						<a
							className={buttonVariants({ className: "w-full", size: "sm" })}
							href={
								pack.code
									? `/contracts/campaign?code=${encodeURIComponent(pack.code)}`
									: "/contracts/campaign"
							}
						>
							{pack.code ? "Redeem event code" : "See the campaign"}
						</a>
					) : (
						<p className="text-muted-foreground text-xs">
							{pack.code
								? `Event code: ${pack.code}`
								: "Starts on its own when you play on a titan.tf server during the event. Progress counts in game."}
						</p>
					)}
				</div>
			</div>
		</section>
	);
}
