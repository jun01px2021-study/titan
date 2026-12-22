// One MvM challenge pack as a public page (titantf/titan#435): how
// challenges work, then every mission with each of its challenges, read from
// the game contract's catalogue (packs.ts). Server component, no client code.
import {
	MVM_CHALLENGE_REWARDS_PER_HOUR,
	MVM_CHALLENGE_WIN_XP,
	MVM_CHALLENGE_XP,
	type MvmChallengeDef,
} from "@hype/game-contract";
import { Badge } from "@hype/ui/components/badge";
import { buttonVariants } from "@hype/ui/components/button";
import { TrophyIcon } from "lucide-react";
import Link from "next/link";

import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";

import {
	challengeXp,
	type MissionView,
	MVM_CHALLENGE_PAGES,
	type MvmChallengeSlug,
	missionsOf,
	mvmChallengePath,
	packCounts,
	pageCopy,
	pageTitle,
} from "./packs";

const SLUGS = Object.keys(MVM_CHALLENGE_PAGES) as MvmChallengeSlug[];

const LINK = "font-medium text-foreground underline underline-offset-4";

/** What every pack shares, with the contract's numbers. */
const RULES = [
	"Challenges are bonus goals the server checks by itself while you play. When one is done, every RED player on the server gets it, once per run.",
	`Each one pays ${MVM_CHALLENGE_XP} XP. A mission's win condition is a bonus win on top of finishing the map and pays ${MVM_CHALLENGE_WIN_XP} XP.`,
	`Every completion pays, up to ${MVM_CHALLENGE_REWARDS_PER_HOUR} per player each hour. Completions past that are still recorded, but not paid.`,
	"Challenges never change the result of the round.",
];

function ChallengeRow({ def }: { def: MvmChallengeDef }) {
	return (
		<li className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
			<div className="min-w-0 space-y-1">
				<div className="flex flex-wrap items-center gap-x-2 gap-y-1">
					<h3 className="font-medium">{def.name}</h3>
					{def.win ? (
						<Badge>
							<TrophyIcon aria-hidden />
							Win condition
						</Badge>
					) : null}
					{def.auto ? (
						<Badge variant="outline">Awarded automatically</Badge>
					) : null}
				</div>
				<p className="text-muted-foreground text-sm">{def.desc}</p>
			</div>
			<span className="shrink-0 whitespace-nowrap font-semibold text-sm tabular-nums">
				{challengeXp(def)} XP
			</span>
		</li>
	);
}

function MissionCard({ mission }: { mission: MissionView }) {
	const titleId = `${mission.id}-title`;
	return (
		<section
			aria-labelledby={titleId}
			className="scroll-mt-20 rounded-2xl border bg-card p-4 sm:p-5"
			id={mission.id}
		>
			<div className="mb-3 space-y-0.5">
				<h2 className="font-semibold text-lg" id={titleId}>
					{mission.name}
				</h2>
				<p className="break-all text-muted-foreground text-xs">
					{mission.maps.map((map) => `${map}*`).join(", ")}
				</p>
			</div>
			<ul className="divide-y">
				{mission.challenges.map(({ def, id }) => (
					<ChallengeRow def={def} key={id} />
				))}
			</ul>
		</section>
	);
}

function HowItWorks({ note }: { note?: string }) {
	const rules = note ? [...RULES, note] : RULES;
	return (
		<section
			aria-labelledby="how-challenges-work"
			className="rounded-2xl border bg-card p-4 sm:p-6"
		>
			<h2 className="font-semibold text-lg" id="how-challenges-work">
				How challenges work
			</h2>
			<ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted-foreground text-sm">
				{rules.map((rule) => (
					<li key={rule}>{rule}</li>
				))}
			</ul>
			<p className="mt-3 text-muted-foreground text-sm">
				In game,{" "}
				<Link className={LINK} href="/commands?q=mvmc">
					<code>!mvmc</code>
				</Link>{" "}
				lists this map's challenges and how far your team is.
			</p>
		</section>
	);
}

function MissionIndex({ missions }: { missions: MissionView[] }) {
	return (
		<nav aria-label="Missions" className="flex flex-wrap gap-2">
			{missions.map((mission) => (
				<a
					className="rounded-full bg-tint px-3 py-1.5 font-medium text-sm transition-colors hover:bg-tint-strong"
					href={`#${mission.id}`}
					key={mission.id}
				>
					{mission.name}
				</a>
			))}
		</nav>
	);
}

/** The page of one pack: `/challenges/machine-attacks`. */
export function MvmChallengePackPage({ slug }: { slug: MvmChallengeSlug }) {
	const copy = pageCopy(slug);
	const title = pageTitle(slug);
	const missions = missionsOf(slug);
	const counts = packCounts(slug);
	const others = SLUGS.filter((other) => other !== slug);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Play", path: "/servers" },
					{ name: title, path: mvmChallengePath(slug) },
				])}
			/>
			<PageHeader
				actions={
					<>
						<Link className={buttonVariants()} href="/servers">
							Find a server
						</Link>
						{others.map((other) => (
							<Link
								className={buttonVariants({ variant: "outline" })}
								href={mvmChallengePath(other)}
								key={other}
							>
								{pageTitle(other)}
							</Link>
						))}
					</>
				}
				description={copy.lead}
				title={title}
			/>
			<HowItWorks note={copy.note} />
			<div className="mt-8 mb-4 space-y-3">
				<p className="font-medium text-sm">
					{counts.challenges} challenges in {counts.missions} missions
				</p>
				<MissionIndex missions={missions} />
			</div>
			<div className="grid items-start gap-4 lg:grid-cols-2">
				{missions.map((mission) => (
					<MissionCard key={mission.id} mission={mission} />
				))}
			</div>
		</PageContainer>
	);
}
