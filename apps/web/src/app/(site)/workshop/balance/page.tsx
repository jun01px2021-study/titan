// Balance Workshop (#1706): weapon changes that players suggest and vote on,
// `?list=` picks the servers. Staff decide about the ones that pass.
import { baseWeapon } from "@hype/contracts/balance/base";
import { BALANCE_LISTS, isBanList } from "@hype/contracts/balance/lists";
import {
	BALANCE_PASS_SHARE,
	BALANCE_VOTE_DAYS,
	BALANCE_VOTES_MIN,
	type BalanceLive,
	type BalanceSuggestionPage,
} from "@hype/contracts/balance/suggestions";
import { buttonVariants } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import {
	SuggestionList,
	suggestionQuery,
} from "@/components/balance/suggestions/suggestion-list";
import { SuggestionCard } from "@/components/balance/suggestions/suggestion-parts";
import {
	balanceListParam,
	suggestHref,
	votesHref,
} from "@/components/balance/suggestions/vote-links";
import { WeaponOverview } from "@/components/balance/weapon-overview";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import { balanceOverview } from "@/lib/balance/overview";
import { balanceTotals } from "@/lib/balance-totals";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PATH = "/workshop/balance";

export const metadata: Metadata = pageMetadata({
	description:
		"Suggest new weapon stats for Titan's x1000, x1000 MvM and Freak Fortress servers or weapon bans for Machine Attacks, vote on what other players suggest, and see every weapon as it is now. Changes that pass go to staff and then into the game.",
	path: PATH,
	title: "Weapon balance votes",
});

export default async function BalanceWorkshopPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const params = await searchParams;
	const list = balanceListParam(params.list);
	const { note, where } = BALANCE_LISTS[list];
	const what = isBanList(list)
		? `Weapons nobody can use on the ${where}, picked by players.`
		: `Weapon stats of the ${where}, changed by players.`;
	const query = suggestionQuery(params, "open");
	const [result, live, totals, me] = await Promise.all([
		apiGet<BalanceSuggestionPage>(`/api/balance/${list}/suggestions`, {
			...query,
		}),
		apiGet<BalanceLive>(`/api/balance/${list}`),
		balanceTotals("open"),
		getMe(),
	]);
	const weapon = query.weapon ? baseWeapon(list, query.weapon) : null;
	return (
		<PageContainer className="max-w-7xl">
			<JsonLd
				data={breadcrumbList([
					{ name: "Workshop", path: "/workshop" },
					{ name: "Weapon balance votes", path: PATH },
				])}
			/>
			<BackLink href="/workshop">Workshop</BackLink>
			<PageHeader
				actions={
					<Link
						className={buttonVariants()}
						href={suggestHref(list, weapon?.id)}
					>
						<PlusIcon />
						Suggest a change
					</Link>
				}
				description={`${what} ${note ? `${note} ` : ""}A vote runs ${BALANCE_VOTE_DAYS} days and passes with ${BALANCE_VOTES_MIN} votes or more and ${BALANCE_PASS_SHARE}% of them for it. Staff decide what goes into the game.`}
				title="Weapon balance votes"
			/>
			{weapon ? (
				<p className="mb-4 text-sm">
					Only {weapon.name}.{" "}
					<Link className="underline" href={votesHref(list)}>
						Show every weapon
					</Link>
				</p>
			) : null}
			<SuggestionList
				defaultView="open"
				list={list}
				name="balance-suggestions"
				pathname={PATH}
				query={query}
				result={result}
				totals={totals}
			>
				{(suggestion) => (
					<SuggestionCard
						key={suggestion.id}
						suggestion={suggestion}
						title={
							<Link
								className="hover:underline"
								href={`${PATH}/${suggestion.id}` as Route}
							>
								{suggestion.weapon.name}
							</Link>
						}
						viewerId={me?.user.id ?? null}
					/>
				)}
			</SuggestionList>
			<WeaponOverview list={list} weapons={balanceOverview(list, live)} />
		</PageContainer>
	);
}
