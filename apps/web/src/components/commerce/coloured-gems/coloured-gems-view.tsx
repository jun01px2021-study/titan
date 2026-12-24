"use client";

import { Skeleton } from "@hype/ui/components/skeleton";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";
import { SignInRequired } from "@/components/site/sign-in-required";
import { BANK_PAGES } from "@/config/bank-pages";
import { useMe } from "@/hooks/use-me";

import { GemBalances } from "./gem-balances";
import { GemChange } from "./gem-change";
import { GemLooks } from "./gem-looks";
import { useColouredGems } from "./use-coloured-gems";

function ColouredGemsBody() {
	const { data, error, isPending, refetch } = useColouredGems();
	if (error && !data) {
		return (
			<QueryError
				error={error}
				onRetry={() => refetch()}
				title="Couldn't load your coloured gems"
			/>
		);
	}
	if (isPending || !data) {
		return (
			<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
				<Skeleton className="h-72 w-full rounded-xl" />
				<Skeleton className="h-72 w-full rounded-xl" />
				<Skeleton className="h-72 w-full rounded-xl" />
				<Skeleton className="h-72 w-full rounded-xl" />
			</div>
		);
	}
	return (
		<div className="space-y-8">
			<GemBalances summary={data} />
			<GemLooks summary={data} />
			<GemChange summary={data} />
			<p className="text-muted-foreground text-sm">
				Coloured gems are earned by playing only. They are not for sale, can't
				be traded and never become gems, credits or lucky coins.
			</p>
		</div>
	);
}

/** /bank/coloured-gems (#184): what the player has, buys and can change. */
export function ColouredGemsView() {
	const { data: me } = useMe();
	const { description, path, title } = BANK_PAGES.colouredGems;
	return (
		<PageContainer>
			<PageHeader description={description} title={title} />
			{me ? (
				<ColouredGemsBody />
			) : (
				<SignInRequired
					callbackURL={path}
					description="Sign in with Steam to see your coloured gems and spend them."
				/>
			)}
		</PageContainer>
	);
}
