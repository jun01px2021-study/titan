"use client";

import { UserChip } from "@/components/core/user-chip";
import { ViewerDate } from "@/components/core/viewer-date";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";

import { LevelCard } from "./level-card";
import { ThankForm } from "./thank-form";
import { type Helpers, useHelpers } from "./use-helpers";

const HEADING = "font-display font-extrabold text-xl uppercase";

/** /helpers (#178): say who helped you, your own level, whom you thanked. */
export function HelpersView({ initial }: { initial: Helpers }) {
	const {
		data = initial,
		error,
		refetch,
	} = useHelpers({
		initialData: initial,
	});
	const { mine, newcomer, rules, thanks } = data;
	return (
		<PageContainer className="space-y-5">
			<PageHeader
				description={`New on Titan? Say who helped you. Every different newcomer raises the helper's level. You count as a newcomer for ${rules.newcomerDays} days after your first game.`}
				title="Helpers"
			/>
			{error ? (
				<QueryError
					error={error}
					onRetry={() => refetch()}
					title="Couldn't refresh this page"
				/>
			) : null}
			<section
				aria-labelledby="thank-heading"
				className="space-y-3 rounded-xl bg-card p-4 sm:p-5"
			>
				<h2 className={HEADING} id="thank-heading">
					Who helped you?
				</h2>
				{newcomer.can ? (
					<ThankForm data={data} />
				) : (
					<p className="text-muted-foreground text-sm">{newcomer.reason}</p>
				)}
			</section>
			<LevelCard count={mine.count} level={mine.level} />
			<section aria-labelledby="thanked-heading" className="space-y-2">
				<h2 className={HEADING} id="thanked-heading">
					Players you thanked
				</h2>
				{thanks.length === 0 ? (
					<p className="rounded-xl bg-card px-4 py-6 text-muted-foreground text-sm">
						You have not thanked anybody.
					</p>
				) : (
					<ul className="rounded-xl bg-card p-1.5">
						{thanks.map(({ createdAt, player }) => (
							<li
								className="flex min-h-11 items-center justify-between gap-3 px-2.5 py-1.5"
								key={player.steamId}
							>
								<UserChip user={player} />
								<span className="shrink-0 text-muted-foreground text-xs tabular-nums">
									<ViewerDate at={createdAt} />
								</span>
							</li>
						))}
					</ul>
				)}
			</section>
		</PageContainer>
	);
}
