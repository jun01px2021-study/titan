"use client";

import { WIN_RUN_RULES } from "@hype/contracts/win-run";
import { Skeleton } from "@hype/ui/components/skeleton";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";
import { SIDE_TITLE } from "@/components/site/section-title";
import { SignInRequired } from "@/components/site/sign-in-required";
import { useMe } from "@/hooks/use-me";

import { LastRuns } from "./last-runs";
import { RunCard } from "./run-card";
import { RunRewards } from "./run-rewards";
import { StartCard } from "./start-card";
import { useWinRun } from "./use-win-run";

function Rules() {
	return (
		<section
			aria-labelledby="rules-heading"
			className="space-y-3 rounded-xl bg-card p-5 sm:p-6"
		>
			<h2 className={SIDE_TITLE} id="rules-heading">
				Which games count
			</h2>
			<ul className="list-disc space-y-2 pl-5 text-muted-foreground text-sm">
				{WIN_RUN_RULES.map((rule) => (
					<li key={rule}>{rule}</li>
				))}
			</ul>
		</section>
	);
}

function WinRunBody() {
	const { data, error, refetch } = useWinRun();
	if (error && !data) {
		return (
			<QueryError
				error={error}
				onRetry={() => refetch()}
				title="Couldn't load your win run"
			/>
		);
	}
	if (!data) {
		return (
			<div className="grid gap-4 lg:grid-cols-2">
				<Skeleton className="h-80 w-full rounded-xl" />
				<Skeleton className="h-80 w-full rounded-xl" />
			</div>
		);
	}
	const { last, run, week } = data;
	return (
		<div className="grid items-start gap-4 lg:grid-cols-2">
			<div className="min-w-0 space-y-4">
				{run ? <RunCard run={run} /> : <StartCard week={week} />}
				<Rules />
			</div>
			<div className="min-w-0 space-y-4">
				<RunRewards wins={run?.wins ?? 0} />
				{last.length > 0 ? <LastRuns runs={last} /> : null}
			</div>
		</div>
	);
}

/** /win-run: the run or the start of one first, then rewards and rules. */
export function WinRunPage() {
	const { data: me } = useMe();
	return (
		<PageContainer>
			<PageHeader
				description="Win rounds and MvM missions. Every win raises the reward."
				title="Win run"
			/>
			{me ? (
				<WinRunBody />
			) : (
				<SignInRequired
					callbackURL="/win-run"
					description="Sign in with Steam to start a win run."
				/>
			)}
		</PageContainer>
	);
}
