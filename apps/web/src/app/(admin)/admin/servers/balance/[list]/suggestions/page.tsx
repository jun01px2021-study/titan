import { hasRole } from "@hype/auth/role-rank";
import { isBalanceList } from "@hype/contracts/balance/lists";
import type {
	BalanceLive,
	BalanceSuggestionPage,
} from "@hype/contracts/balance/suggestions";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { requireAdminRole } from "@/components/admin/require-role";
import { BalanceBase } from "@/components/balance/balance-base";
import {
	SuggestionList,
	suggestionQuery,
} from "@/components/balance/suggestions/suggestion-list";
import { SuggestionCard } from "@/components/balance/suggestions/suggestion-parts";
import { balanceSuggestionsHref } from "@/components/servers/admin/balance/balance-links";
import { BalancePage } from "@/components/servers/admin/balance/balance-page";
import { SuggestionActions } from "@/components/servers/admin/balance/suggestion-actions";
import { apiGet } from "@/lib/api";

export const metadata: Metadata = { title: "Weapon votes · Weapon balance" };

/**
 * Changes players voted for. Staff vote on the passed ones in Workshop reviews;
 * admins may change the values first, like the API.
 */
export default async function Page({
	params,
	searchParams,
}: {
	params: Promise<{ list: string }>;
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const { list } = await params;
	const me = await requireAdminRole(
		"mod",
		`/admin/servers/balance/${list}/suggestions`
	);
	if (!isBalanceList(list)) {
		notFound();
	}
	const query = suggestionQuery(await searchParams, "passed");
	const [result, live] = await Promise.all([
		apiGet<BalanceSuggestionPage>(`/api/balance/${list}/suggestions`, {
			...query,
		}),
		apiGet<BalanceLive>(`/api/balance/${list}`),
	]);
	return (
		<BalancePage list={list}>
			<BalanceBase list={list}>
				<SuggestionList
					defaultView="passed"
					name="staff-balance-suggestions"
					pathname={balanceSuggestionsHref(list)}
					query={query}
					result={result}
				>
					{(suggestion) => (
						<SuggestionCard
							actions={
								<SuggestionActions
									canPropose={
										hasRole(me.user.role, "admin") &&
										suggestion.author?.id !== me.user.id
									}
									live={live}
									suggestion={suggestion}
								/>
							}
							key={suggestion.id}
							suggestion={suggestion}
							title={
								<Link
									className="hover:underline"
									href={`/workshop/balance/${suggestion.id}` as Route}
								>
									{suggestion.weapon.name}
								</Link>
							}
							viewerId={me.user.id}
						/>
					)}
				</SuggestionList>
			</BalanceBase>
		</BalancePage>
	);
}
