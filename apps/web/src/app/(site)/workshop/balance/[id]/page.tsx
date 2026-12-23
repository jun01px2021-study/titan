// One suggested weapon change (#1706): old and new values, the vote, what
// staff decided, and the comments.
import { BALANCE_LISTS } from "@hype/contracts/balance/lists";
import {
	BALANCE_PASS_SHARE,
	BALANCE_VOTES_MIN,
	type BalanceSuggestion,
	suggestedChanges,
} from "@hype/contracts/balance/suggestions";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import {
	SuggestionByline,
	SuggestionStatus,
	SuggestionValues,
	SuggestionVotes,
} from "@/components/balance/suggestions/suggestion-parts";
import { votesHref } from "@/components/balance/suggestions/vote-links";
import { WeaponTile } from "@/components/balance/weapon-tile";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { PageThread } from "@/components/social/page-thread";
import { apiGetOrNull } from "@/lib/api";
import { describe, pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

interface Props {
	params: Promise<{ id: string }>;
}

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** One read for metadata and page; a bad or unknown id is a 404. */
const load = cache(async (id: string) => {
	const suggestion = OBJECT_ID.test(id)
		? await apiGetOrNull<BalanceSuggestion>(`/api/balance/suggestions/${id}`)
		: null;
	if (!suggestion) {
		notFound();
	}
	return suggestion;
});

/** "fire rate bonus 0.4 to 0.5, damage bonus removed" */
const changesText = ({ after, before }: BalanceSuggestion) =>
	suggestedChanges(before, after)
		.map(({ after: next, before: old, name }) =>
			next === null
				? `${name} removed`
				: `${name} ${old ?? "not set"} to ${next}`
		)
		.join(", ");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const suggestion = await load((await params).id);
	return pageMetadata({
		description: describe(
			`A weapon change for Titan's ${BALANCE_LISTS[suggestion.list].where}, suggested by ${suggestion.author.name}: ${changesText(suggestion)}. ${suggestion.reason}`
		),
		noindex: suggestion.status !== "open",
		path: `/workshop/balance/${suggestion.id}`,
		title: `${suggestion.weapon.name} · Weapon balance votes`,
	});
}

const NEXT: Record<BalanceSuggestion["status"], string> = {
	accepted: "It went into the game at the next map change of each server.",
	declined: "Staff said no to it.",
	failed: `It needed ${BALANCE_VOTES_MIN} votes and ${BALANCE_PASS_SHARE}% of them for it.`,
	open: `It passes with ${BALANCE_VOTES_MIN} votes or more and ${BALANCE_PASS_SHARE}% of them for it. Then staff decide.`,
	passed: "It passed. Staff decide if it goes into the game.",
};

export default async function SuggestionPage({ params }: Props) {
	const [suggestion, me] = await Promise.all([
		load((await params).id),
		getMe(),
	]);
	const { id, list, note, reason, status, weapon } = suggestion;
	return (
		<PageContainer className="max-w-4xl">
			<JsonLd
				data={breadcrumbList([
					{ name: "Workshop", path: "/workshop" },
					{ name: "Weapon balance votes", path: "/workshop/balance" },
					{ name: weapon.name, path: `/workshop/balance/${id}` },
				])}
			/>
			<BackLink href={votesHref(list)}>Weapon balance votes</BackLink>
			<PageHeader
				badge={<SuggestionStatus status={status} />}
				description={reason}
				title={
					<span className="flex items-center gap-3">
						<WeaponTile className="size-14" id={weapon.id} />
						<span className="min-w-0 break-words">{weapon.name}</span>
					</span>
				}
			/>
			<div className="space-y-4">
				<section className="space-y-4 rounded-xl bg-card p-4">
					<SuggestionValues suggestion={suggestion} />
					<p className="text-muted-foreground text-sm">
						For the {BALANCE_LISTS[list].where}. {BALANCE_LISTS[list].note}
					</p>
					<SuggestionByline suggestion={suggestion} />
				</section>
				<section className="space-y-3 rounded-xl bg-card p-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h2 className="font-semibold text-sm">Vote</h2>
						{me || status !== "open" ? (
							<SuggestionVotes
								suggestion={suggestion}
								viewerId={me?.user.id ?? null}
							/>
						) : (
							<SteamSignInButton
								callbackURL={`/workshop/balance/${id}`}
								label="Sign in to vote"
							/>
						)}
					</div>
					<p className="text-muted-foreground text-sm">{NEXT[status]}</p>
					{note ? <p className="break-words text-sm">Staff: {note}</p> : null}
					<Link className="text-sm underline" href={votesHref(list, weapon.id)}>
						Other votes on this weapon
					</Link>
				</section>
				<PageThread id={id} type="balance" />
			</div>
		</PageContainer>
	);
}
