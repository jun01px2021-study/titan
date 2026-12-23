// Suggest a weapon change (#1706). `?list=` picks the servers, `?weapon=<id>`
// starts with that weapon.
import { BALANCE_LISTS, isBanList } from "@hype/contracts/balance/lists";
import type { BalanceLive } from "@hype/contracts/balance/suggestions";
import type { Metadata } from "next";

import { SuggestForm } from "@/components/balance/suggestions/suggest-form";
import {
	balanceListParam,
	suggestHref,
	votesHref,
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
		"Suggest new stats for a weapon of Titan's servers and let players vote on it.",
	title: "Suggest a weapon change",
};

export default async function SuggestWeaponChangePage({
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
					description="Sign in with Steam to suggest a weapon change."
				/>
			</PageContainer>
		);
	}
	const live = await apiGet<BalanceLive>(`/api/balance/${list}`);
	const { note, where } = BALANCE_LISTS[list];
	const what = isBanList(list)
		? `Pick a weapon to ban it on the ${where}, or a banned one to allow it again.`
		: `Pick a weapon of the ${where} and change what it does.`;
	return (
		<PageContainer className="max-w-4xl">
			<BackLink href={votesHref(list)}>Weapon balance votes</BackLink>
			<PageHeader
				description={`${what} ${note ? `${note} ` : ""}Players vote on it, then staff decide.`}
				title="Suggest a weapon change"
			/>
			<SuggestForm key={list} list={list} live={live} weaponId={weaponId} />
		</PageContainer>
	);
}
