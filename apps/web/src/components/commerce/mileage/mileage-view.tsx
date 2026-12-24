"use client";

import { Skeleton } from "@hype/ui/components/skeleton";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";
import { SignInRequired } from "@/components/site/sign-in-required";
import { useMe } from "@/hooks/use-me";

import { MileageBalance } from "./mileage-balance";
import { MileageHistory } from "./mileage-history";
import { MileageRewards } from "./mileage-rewards";
import { useMileage } from "./use-mileage";

function MileageBody({ owner }: { owner: string }) {
	const { data, error, refetch } = useMileage();
	if (error && !data) {
		return (
			<QueryError
				error={error}
				onRetry={() => refetch()}
				title="Couldn't load your Mileage"
			/>
		);
	}
	if (!data) {
		return (
			<div className="grid gap-4 lg:grid-cols-2">
				<Skeleton className="h-56 w-full rounded-xl" />
				<Skeleton className="h-56 w-full rounded-xl" />
			</div>
		);
	}
	return (
		<div className="space-y-8">
			<MileageBalance summary={data} />
			<MileageRewards owner={owner} summary={data} />
			<MileageHistory />
		</div>
	);
}

/**
 * /mileage: the balance and how it grows first, then the looks to claim and
 * the ledger. The wallet's Mileage card leads here.
 */
export function MileageView() {
	const { data: me } = useMe();
	return (
		<PageContainer>
			<PageHeader
				description="Points for the days you play on Titan servers. Claim looks with them."
				title="Mileage"
			/>
			{me ? (
				<MileageBody owner={me.user.steamId ?? ""} />
			) : (
				<SignInRequired
					callbackURL="/mileage"
					description="Sign in with Steam to see your Mileage and claim looks."
				/>
			)}
		</PageContainer>
	);
}
