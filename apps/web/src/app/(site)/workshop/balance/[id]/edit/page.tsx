// Change your own suggestion in its first 24 hours (#1825). Everybody else, and
// its creator after that, gets the suggestion itself.
import {
	type BalanceLive,
	type BalanceSuggestion,
	isEditable,
} from "@hype/contracts/balance/suggestions";
import type { Metadata, Route } from "next";
import { notFound, redirect } from "next/navigation";

import { BalanceBase } from "@/components/balance/balance-base";
import { EditSuggestionForm } from "@/components/balance/suggestions/edit-form";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { RelativeTime } from "@/components/site/relative-time";
import { apiGet, apiGetOrNull } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	...NOINDEX,
	description: "Change your suggestion while that is still possible.",
	title: "Edit your suggestion",
};

const OBJECT_ID = /^[a-f0-9]{24}$/i;

export default async function EditSuggestionPage({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	const [suggestion, me] = await Promise.all([
		OBJECT_ID.test(id)
			? apiGetOrNull<BalanceSuggestion>(`/api/balance/suggestions/${id}`)
			: null,
		getMe(),
	]);
	if (!suggestion) {
		notFound();
	}
	const { author, editableUntil, list, weapon } = suggestion;
	const back = `/workshop/balance/${id}` as Route;
	if (me?.user.id !== author.id || !isEditable(suggestion)) {
		redirect(back);
	}
	const live = await apiGet<BalanceLive>(`/api/balance/${list}`);
	return (
		<PageContainer className="max-w-4xl">
			<BackLink href={back}>{weapon.name}</BackLink>
			<PageHeader
				description={
					<RelativeTime date={editableUntil} prefix="Editing ends" />
				}
				title="Edit your suggestion"
			/>
			<BalanceBase list={list}>
				<EditSuggestionForm live={live} suggestion={suggestion} />
			</BalanceBase>
		</PageContainer>
	);
}
