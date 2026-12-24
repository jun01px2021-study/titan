// One weapon of a balance list (#1870): what it does now, its other versions,
// and the changes players vote on. A subtitle has no page: its card opens its
// vote.
import {
	BALANCE_LISTS,
	type BalanceListId,
	isBalanceList,
	isBanList,
	isTextList,
	listTitle,
} from "@hype/contracts/balance/lists";
import type {
	BalanceLive,
	BalanceSuggestionPage,
} from "@hype/contracts/balance/suggestions";
import { Badge } from "@hype/ui/components/badge";
import { buttonVariants } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";

import { WeaponNow } from "@/components/balance/overview-card";
import { SuggestionCard } from "@/components/balance/suggestions/suggestion-parts";
import {
	decidedHref,
	suggestHref,
	votesHref,
	votesTitle,
	weaponHref,
} from "@/components/balance/suggestions/vote-links";
import { WeaponStage } from "@/components/balance/weapon-tile";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { CLASSES } from "@/components/tf2/classes";
import { apiGet } from "@/lib/api";
import {
	balanceOverview,
	type OverviewWeapon,
	otherVersions,
} from "@/lib/balance/overview";
import { countLabel } from "@/lib/format";
import { describe, pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

interface Props {
	params: Promise<{ id: string; list: string }>;
}

/** One read for metadata and page; a list or a weapon nobody knows is a 404. */
const load = cache(async (list: string, id: string) => {
	if (!isBalanceList(list) || isTextList(list)) {
		notFound();
	}
	const live = await apiGet<BalanceLive>(`/api/balance/${list}`);
	const weapons = balanceOverview(list, live);
	const weapon = weapons.find((one) => one.id === id);
	if (!weapon) {
		notFound();
	}
	return { list, versions: otherVersions(weapons, id), weapon };
});

/** "Scout and Sniper · Secondary" */
function fitsText({ fits }: OverviewWeapon): string {
	const pairs = fits.map((fit) => fit.split(" "));
	const classes = CLASSES.filter(({ id }) => pairs.some(([cls]) => cls === id));
	const slots = [...new Set(pairs.map(([, slot = ""]) => slot))]
		.filter((slot) => slot !== "" && slot !== "other")
		.map((slot) => slot.charAt(0).toUpperCase() + slot.slice(1));
	const names =
		classes.length === CLASSES.length
			? "Every class"
			: classes.map(({ name }) => name).join(", ");
	return [names, slots.join(", ")].filter(Boolean).join(" · ");
}

/** What it does now, in a sentence. */
function nowText(list: BalanceListId, { stats }: OverviewWeapon): string {
	if (isBanList(list)) {
		return stats.length > 0 ? "banned" : "allowed";
	}
	return stats.length > 0
		? stats.map(({ text }) => text).join(", ")
		: "same as in normal TF2";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const { id, list: raw } = await params;
	const { list, weapon } = await load(raw, id);
	return pageMetadata({
		description: describe(
			`${weapon.name} on Titan's ${BALANCE_LISTS[list].where}: ${nowText(list, weapon)}. Suggest a change or vote on what other players suggest.`
		),
		image: null,
		path: `/workshop/balance/weapon/${list}/${id}`,
		title: `${weapon.name} · ${listTitle(list)}`,
	});
}

/** Its Strange or its normal version, each with votes of its own. */
function Versions({
	list,
	versions,
}: {
	list: BalanceListId;
	versions: ReturnType<typeof otherVersions>;
}) {
	return versions.length === 0 ? null : (
		<section className="space-y-2">
			<h2 className="font-semibold">Other versions</h2>
			<ul className="grid gap-2 sm:grid-cols-2">
				{versions.map(({ id, name, open, same }) => (
					<li key={id}>
						<Link
							className="flex h-full min-w-0 items-center gap-3 rounded-lg bg-tint p-2 outline-none hover:bg-tint-strong focus-visible:ring-3 focus-visible:ring-ring"
							href={weaponHref(list, id)}
						>
							<WeaponStage
								className="size-12 shrink-0 rounded-md p-1"
								id={id}
							/>
							<span className="grid min-w-0 gap-0.5">
								<span className="break-words font-medium text-sm leading-tight">
									{name}
								</span>
								<span className="text-muted-foreground text-xs">
									{same ? "Does the same now" : "Has other stats"}
								</span>
								{open.length > 0 ? (
									<Badge className="justify-self-start">
										{countLabel(open.length, "open vote")}
									</Badge>
								) : null}
							</span>
						</Link>
					</li>
				))}
			</ul>
		</section>
	);
}

export default async function BalanceWeaponPage({ params }: Props) {
	const { id, list: raw } = await params;
	const { list, versions, weapon } = await load(raw, id);
	const read = (view: "decided" | "open") =>
		apiGet<BalanceSuggestionPage>(`/api/balance/${list}/suggestions`, {
			view,
			weapon: id,
		});
	const [open, decided, me] = await Promise.all([
		read("open"),
		read("decided"),
		getMe(),
	]);
	const { note, where } = BALANCE_LISTS[list];
	const title = votesTitle(list);
	return (
		<PageContainer className="max-w-6xl">
			<JsonLd
				data={breadcrumbList([
					{ name: "Workshop", path: "/workshop" },
					{ name: title, path: votesHref(list) },
					{ name: weapon.name, path: weaponHref(list, id) },
				])}
			/>
			<BackLink href={votesHref(list)}>{title}</BackLink>
			<PageHeader
				actions={
					<Link className={buttonVariants()} href={suggestHref(list, id)}>
						<PlusIcon />
						Suggest a change
					</Link>
				}
				badge={
					weapon.voted ? (
						<Badge variant="secondary">Changed by votes</Badge>
					) : undefined
				}
				description={fitsText(weapon)}
				title={weapon.name}
			/>
			<div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
				<WeaponStage
					className="h-52 w-full rounded-xl md:h-80 md:p-8"
					id={id}
				/>
				<div className="min-w-0 space-y-5">
					<section className="space-y-2">
						<h2 className="font-semibold">Now on the {where}</h2>
						<WeaponNow list={list} stats={weapon.stats} />
						{note ? (
							<p className="text-muted-foreground text-sm">{note}</p>
						) : null}
					</section>
					<Versions list={list} versions={versions} />
				</div>
			</div>
			<section aria-labelledby="votes" className="mt-10 space-y-4">
				<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
					<h2 className="font-semibold text-xl" id="votes">
						Open votes
					</h2>
					{decided.total > 0 ? (
						<Link className="text-sm underline" href={decidedHref(list, id)}>
							{countLabel(decided.total, "decided vote")}
						</Link>
					) : null}
				</div>
				{open.items.length === 0 ? (
					<p className="text-sm">
						Nobody has a change of this weapon open to votes right now.
					</p>
				) : (
					<ul className="grid items-stretch gap-3 lg:grid-cols-2">
						{open.items.map((suggestion) => (
							<SuggestionCard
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
								viewerId={me?.user.id ?? null}
							/>
						))}
					</ul>
				)}
				{open.total > open.items.length ? (
					<Link className="text-sm underline" href={votesHref(list, id)}>
						All {open.total} open votes
					</Link>
				) : null}
			</section>
		</PageContainer>
	);
}
