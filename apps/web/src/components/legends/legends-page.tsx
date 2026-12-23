import type { AdventState } from "@hype/contracts/advent";
import type { LegendsHunt as Hunt } from "@hype/contracts/legends-hunt";
import type { UpdateCard } from "@hype/contracts/updates";
import { ArrowDownIcon, ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { OpenSection } from "@/components/core/open-section";
import { PAGE_FLUSH } from "@/components/site/page-header";

import { featuredAdvent, LegendsAdvent } from "./legends-advent";
import { ChapterArt } from "./legends-art";
import { LegendsChapter } from "./legends-chapter";
import { LegendsComic } from "./legends-comic";
import { CHAPTERS, chapterCopy, UPDATE_NAME } from "./legends-data";
import { LegendsHeroScene } from "./legends-hero-scene";
import { LegendsHunt } from "./legends-hunt";
import { LegendsMore } from "./legends-more";
import { LegendsNav, type NavStop } from "./legends-nav";
import { LegendsNotes } from "./legends-notes";
import { LegendsSeven } from "./legends-seven";
import { SEVEN } from "./legends-seven-data";
import { LegendsThenNow } from "./legends-then-now";
import { LegendsTrailer } from "./legends-trailer";
import "./legends.css";
import "./legends-story.css";
import "./legends-strip.css";
import "./legends-then-now.css";
import "./legends-trailer.css";
import "./legends-hunt.css";
import "./legends-fight.css";
import "./legends-more.css";
import "./legends-advent.css";
import "./legends-seven.css";
import "./legends-up-close.css";
import "./legends-art.css";

const STOPS: readonly NavStop[] = [
	{ id: "legends", label: "The Seven", numeral: "I" },
	{ id: "trailer", label: "Trailer" },
	{ id: "prologue", label: "Prologue" },
	{ id: "advent", label: "Advent" },
	{ id: "then-now", label: "Then and now" },
	...CHAPTERS.map((c) => ({ id: c.id, label: c.nav, numeral: c.numeral })),
	{ id: "more", label: "And more" },
	{ id: "notes", label: "Update notes" },
];

/**
 * The update page of Return of the Legends, the 2026 major update. Built
 * like a Valve major update page: an illustrated opening with the seven
 * legends at the gate, then the legends themselves (the boss fight first
 * while the hunt is on, then the seven, each once), the trailer, a comic that
 * tells the story, a poster from a real Titan screenshot per feature, and
 * the plain update notes at the end. It spans the full width
 * of the window (`data-shell-wide`), away from the site's content column.
 * `festiveOpen` (lib/festive-contracts.ts) adds the festive contracts and
 * Santa Hat 2026 while the season's API offers them. `hunt`
 * (lib/legends-hunt.ts) turns chapter I into Defeat the 7 Legends while the
 * hunt's API serves it open; the roster of seven stays under it either way.
 * `advent` (GET /api/advent) features the advent calendar in its own band
 * after the story while the season runs. `feed`
 * (lib/legends-feed.ts) is the Updates hub's newest entries, shown as the
 * latest notes and the "Latest" tiles, so a new update note shows here by
 * itself.
 */
export function LegendsPage({
	advent = null,
	feed = [],
	festiveOpen,
	hunt = null,
}: {
	advent?: AdventState | null;
	feed?: readonly UpdateCard[];
	festiveOpen: boolean;
	hunt?: Hunt | null;
}) {
	const stops = featuredAdvent(advent)
		? STOPS
		: STOPS.filter((stop) => stop.id !== "advent");
	return (
		<article className="rotl" data-shell-wide="" {...PAGE_FLUSH}>
			<LegendsNav stops={stops} />

			<header className="rotl-hero" id="rotl-top">
				<LegendsHeroScene />
				<div className="rotl-hero-copy">
					<p className="rotl-kicker">Titan major update · Winter 2026</p>
					<h1 className="rotl-title">
						<span className="rotl-title-top">Return of the</span>
						<span className="rotl-title-main">Legends</span>
					</h1>
					<p className="rotl-lede">
						The gate is open. The banners are back up.{" "}
						<OpenSection fallback="The hats are new." href="/servers">
							The servers are warm and the hats are new.
						</OpenSection>
					</p>
					<div className="rotl-actions">
						<OpenSection href="/servers">
							<Link
								className="rotl-button rotl-button--gold"
								href={"/servers" as Route}
							>
								Play now
								<ArrowRightIcon aria-hidden="true" className="size-4" />
							</Link>
						</OpenSection>
						<a className="rotl-button rotl-button--ghost" href="#legends">
							{hunt ? "See the fight" : "Meet the seven"}
							<ArrowDownIcon aria-hidden="true" className="size-4" />
						</a>
					</div>
				</div>
				<ul aria-label="The seven legends" className="rotl-hero-lineup">
					{SEVEN.map((legend) => (
						<li data-team={legend.team} key={legend.id}>
							<a href="#legends">
								{/* biome-ignore lint/performance/noImgElement: a cut-out with see-through edges, already sized. */}
								<img
									alt={legend.name}
									decoding="async"
									height={1000}
									src={legend.poster}
									width={640}
								/>
							</a>
						</li>
					))}
				</ul>
			</header>

			<LegendsSeven hunt={hunt}>
				{hunt ? <LegendsHunt hunt={hunt} /> : null}
			</LegendsSeven>

			<LegendsTrailer />

			<section
				aria-labelledby="rotl-prologue-title"
				className="rotl-prologue"
				id="prologue"
			>
				<div className="rotl-prologue-head">
					<p className="rotl-chapter-kicker">Prologue</p>
					<h2 className="rotl-band-title" id="rotl-prologue-title">
						The lights went out. The legends{" "}
						<mark className="rotl-tag">did not.</mark>
					</h2>
				</div>
				<LegendsComic />
			</section>

			<LegendsAdvent state={advent} />

			<LegendsThenNow />

			{CHAPTERS.map((c, i) => (
				<LegendsChapter
					chapter={chapterCopy(c, festiveOpen)}
					flip={i % 2 === 1}
					key={c.id}
					scene={<ChapterArt festiveOpen={festiveOpen} id={c.id} />}
				/>
			))}

			<LegendsMore feed={feed} />

			<LegendsNotes feed={feed} festiveOpen={festiveOpen} />

			<footer className="rotl-finale">
				<ul aria-label="The seven legends" className="rotl-finale-lineup">
					{SEVEN.map((legend) => (
						<li data-team={legend.team} key={legend.id}>
							{legend.poster ? (
								// biome-ignore lint/performance/noImgElement: a cut-out with see-through edges, already sized.
								<img
									alt={legend.name}
									decoding="async"
									height={1000}
									loading="lazy"
									src={legend.poster}
									width={640}
								/>
							) : (
								<span className="rotl-finale-mystery">
									<span aria-hidden="true">?</span>
									<span className="sr-only">{legend.name}</span>
								</span>
							)}
						</li>
					))}
				</ul>
				<p className="rotl-finale-title rotl-hard">
					The legends are <mark className="rotl-tag">back</mark>
				</p>
				<div className="rotl-actions rotl-actions--center">
					<OpenSection href="/servers">
						<Link
							className="rotl-button rotl-button--gold"
							href={"/servers" as Route}
						>
							Find a server
							<ArrowRightIcon aria-hidden="true" className="size-4" />
						</Link>
					</OpenSection>
					<Link
						className="rotl-button rotl-button--ghost"
						href={"/updates/patches" as Route}
					>
						All patch notes
					</Link>
				</div>
				<p className="rotl-signoff">
					{UPDATE_NAME}, the Titan major update of winter 2026.
				</p>
			</footer>
		</article>
	);
}
