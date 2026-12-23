// Balance Workshop (#1706): weapon changes of the x1000 servers that players
// suggest and vote on. Staff decide about the ones that pass.
import { baseWeapon } from "@hype/contracts/balance/base";
import {
	BALANCE_PASS_SHARE,
	BALANCE_VOTE_DAYS,
	BALANCE_VOTES_MIN,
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
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

const PATH = "/workshop/balance";
const LIST = "x1000";

export const metadata: Metadata = pageMetadata({
	description:
		"Suggest new weapon stats for Titan's x1000 servers and vote on what other players suggest. Changes that pass go to staff and then into the game.",
	path: PATH,
	title: "Weapon balance votes",
});

export default async function BalanceWorkshopPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const query = suggestionQuery(await searchParams, "open");
	const [result, me] = await Promise.all([
		apiGet<BalanceSuggestionPage>(`/api/balance/${LIST}/suggestions`, {
			...query,
		}),
		getMe(),
	]);
	const weapon = query.weapon ? baseWeapon(LIST, query.weapon) : null;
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
						href={
							(weapon
								? `${PATH}/new?weapon=${encodeURIComponent(weapon.id)}`
								: `${PATH}/new`) as Route
						}
					>
						<PlusIcon />
						Suggest a change
					</Link>
				}
				description={`Weapon stats of the x1000 servers, changed by players. A vote runs ${BALANCE_VOTE_DAYS} days and passes with ${BALANCE_VOTES_MIN} votes or more and ${BALANCE_PASS_SHARE}% of them for it. Staff decide what goes into the game.`}
				title="Weapon balance votes"
			/>
			{weapon ? (
				<p className="mb-4 text-sm">
					Only {weapon.name}.{" "}
					<Link className="underline" href={PATH as Route}>
						Show every weapon
					</Link>
				</p>
			) : null}
			<SuggestionList
				defaultView="open"
				name="balance-suggestions"
				pathname={PATH}
				query={query}
				result={result}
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
		</PageContainer>
	);
}
