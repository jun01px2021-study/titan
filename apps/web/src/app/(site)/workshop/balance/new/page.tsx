// Suggest a change of a weapon or a subtitle (#1706). `?list=` picks the
// servers, `?weapon=<id>` starts with that weapon or subtitle.
import {
	BALANCE_LISTS,
	type BalanceListId,
	isBanList,
	isTextList,
	listItem,
} from "@hype/contracts/balance/lists";
import type { BalanceLive } from "@hype/contracts/balance/suggestions";
import type { Metadata } from "next";

import { BalanceBase } from "@/components/balance/balance-base";
import { SuggestForm } from "@/components/balance/suggestions/suggest-form";
import {
	balanceListParam,
	suggestHref,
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
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { list: rawList, weapon } = await searchParams;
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
	const live = await apiGet<BalanceLive>(`/api/balance/${list}`);
	const { note } = BALANCE_LISTS[list];
	return (
		<PageContainer className="max-w-4xl">
			<BackLink href={votesHref(list)}>{votesTitle(list)}</BackLink>
			<PageHeader
				description={`${howTo(list)} ${note ? `${note} ` : ""}Players vote on it, then staff decide.`}
				title={`Suggest a ${listItem(list)} change`}
			/>
			<BalanceBase list={list}>
				<SuggestForm key={list} list={list} live={live} weaponId={weaponId} />
			</BalanceBase>
		</PageContainer>
	);
}
