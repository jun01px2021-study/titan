// Suggest a change of a weapon or a subtitle (#1706). The path can go on
// with the list and the weapon or subtitle to start with (vote-links.ts); links
// from before #2015 have them as `?list=` and `?weapon=`.
import {
	BALANCE_LISTS,
	type BalanceListId,
	isBanList,
	isTextList,
	listItem,
} from "@hype/contracts/balance/lists";
import {
	type BalanceLive,
	type BalancePlaces,
	placesLeft,
} from "@hype/contracts/balance/suggestions";
import type { Metadata } from "next";

import { BalanceBase } from "@/components/balance/balance-base";
import { PlacesLeft } from "@/components/balance/suggestions/places-left";
import { SuggestForm } from "@/components/balance/suggestions/suggest-form";
import {
	balanceListParam,
	suggestHref,
	suggestPick,
	votesHref,
	votesTitle,
} from "@/components/balance/suggestions/vote-links";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGet } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	...NOINDEX,
	description:
		"Suggest new stats for a weapon or a better subtitle for Titan's servers and let players vote on it.",
	title: "Suggest a change",
};

/** What to do here, for the text below the title. */
function howTo(list: BalanceListId): string {
	const { where } = BALANCE_LISTS[list];
	if (isTextList(list)) {
		return `Pick a subtitle of the ${where} and write it the way it should be.`;
	}
	return isBanList(list)
		? `Pick a weapon to ban it on the ${where}, or a banned one to allow it again.`
		: `Pick a weapon of the ${where} and change what it does.`;
}

export default async function SuggestChangePage({
	params,
	searchParams,
}: {
	params: Promise<{ pick?: string[] }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const [{ pick }, query] = await Promise.all([params, searchParams]);
	const { list: rawList, weapon } = pick ? suggestPick(pick) : query;
	const list = balanceListParam(rawList);
	const weaponId = typeof weapon === "string" && weapon ? weapon : null;
	const me = await getMe();
	if (!me?.profile) {
		return (
			<PageContainer className="max-w-4xl">
				<SignInRequired
					callbackURL={suggestHref(list, weaponId ?? undefined)}
					description={`Sign in with Steam to suggest a ${listItem(list)} change.`}
				/>
			</PageContainer>
		);
	}
	const [live, places] = await Promise.all([
		apiGet<BalanceLive>(`/api/balance/${list}`),
		apiGet<BalancePlaces>("/api/balance/places"),
	]);
	const { note } = BALANCE_LISTS[list];
	return (
		<PageContainer className="max-w-6xl">
			<BackLink href={votesHref(list)}>{votesTitle(list)}</BackLink>
			<PageHeader
				description={`${howTo(list)} ${note ? `${note} ` : ""}Players vote on it, then staff decide.`}
				title={`Suggest a ${listItem(list)} change`}
			/>
			<div className="space-y-4">
				<PlacesLeft places={places} />
				{placesLeft(places) === 0 ? null : (
					<BalanceBase list={list}>
						<SuggestForm
							key={list}
							list={list}
							live={live}
							weaponId={weaponId}
						/>
					</BalanceBase>
				)}
			</div>
		</PageContainer>
	);
}
