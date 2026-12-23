"use client";

import type { HireJobView } from "@hype/contracts/hire";
import { HIRE_END_TEXT, hireSplit } from "@hype/contracts/hire-rules";

import { CurrencyAmount } from "@/components/core/currency-amount";
import { RelativeTime } from "@/components/site/relative-time";

import { otherOf, sideOf } from "./hire-model";
import { HirePerson } from "./hire-person";

/** My last ended jobs: who, how long, what it came to. */
export function HistoryList({
	jobs,
	steamId,
}: {
	jobs: readonly HireJobView[];
	steamId: string;
}) {
	return (
		<section
			aria-label="My last jobs"
			className="space-y-3 rounded-2xl bg-card p-4 sm:p-5"
		>
			<h2 className="font-semibold">My last jobs</h2>
			{jobs.length === 0 ? (
				<p className="text-muted-foreground text-sm">No jobs yet.</p>
			) : (
				<ul className="grid gap-3">
					{jobs.map((job) => {
						const iPaid = sideOf(job, steamId) === "hirer";
						return (
							<li className="space-y-1" key={job.id}>
								<div className="flex items-center justify-between gap-3">
									<HirePerson
										player={otherOf(job, steamId)}
										sub={iPaid ? "Your target" : "Hired you"}
									/>
									<CurrencyAmount
										amount={iPaid ? job.paidGems + job.feeGems : job.paidGems}
										className="font-medium text-sm"
										currency="gems"
										sign={iPaid ? "-" : "+"}
									/>
								</div>
								<p className="text-muted-foreground text-xs">
									{hireSplit(job).workedMinutes} of {job.minutes} minutes.{" "}
									{job.endedWhy ? HIRE_END_TEXT[job.endedWhy] : null}{" "}
									{job.endedAt ? <RelativeTime date={job.endedAt} /> : null}
								</p>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
