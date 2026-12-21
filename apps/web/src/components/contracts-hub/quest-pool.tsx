// Legacy: quests.php (+ load_quest_reports.php modal). The daily pool of the
// Daily tab (`/contracts/daily?view=pool`): every daily contract that can
// drop, the disabled ones and the reported. The daily contracts a player
// holds are the tab itself.
import { filterByWords, searchWords } from "@hype/contracts/search-words";
import { CircleHelpIcon } from "lucide-react";

import { UnknownProgressList } from "@/components/progression/quest-list";
import { ReportedQuests } from "@/components/progression/reported-quests";
import { Section, SectionEmpty } from "@/components/progression/section";
import type {
	QuestSummary,
	QuestsResponse,
} from "@/components/progression/types";
import { ListSearch } from "@/components/site/list-search";
import { NoMatches, SearchSummary } from "@/components/site/list-search-states";

import { DAILY_POOL_HREF } from "./hub-tabs";

function Hint({ children }: { children: string }) {
	return (
		<span className="inline-flex items-center gap-1">
			<CircleHelpIcon className="size-3 shrink-0" />
			{children}
		</span>
	);
}

/** The pool's lists with only the contracts whose description holds every word. */
function searchQuests(quests: QuestsResponse, query: string) {
	const match = <T extends QuestSummary>(rows: T[]) =>
		filterByWords(rows, query, (q) => q.description);
	const shown = {
		disabled: match(quests.disabled),
		gallery: match(quests.gallery),
		reported: match(quests.reported),
	};
	// A contract can be in more than one list (disabled and reported).
	const count = new Set(
		[...shown.disabled, ...shown.gallery, ...shown.reported].map((q) => q.id)
	).size;
	return { count, shown };
}

export function QuestPool({
	quests,
	query,
}: {
	quests: QuestsResponse;
	query: string;
}) {
	const words = searchWords(query);
	const { count, shown } = searchQuests(quests, query);
	const noneFound =
		words.length > 0 ? "No matching contracts." : "No contracts yet.";

	return (
		<div className="space-y-4">
			<div className="max-w-xl space-y-2">
				<ListSearch
					hidden={{ view: "pool" }}
					label="Search contracts"
					placeholder="Search by description, e.g. medic or capture"
				/>
				<SearchSummary
					clearHref={DAILY_POOL_HREF}
					count={count}
					noun={["contract", "contracts"]}
					query={words.length > 0 ? query : ""}
				/>
			</div>
			{words.length > 0 && count === 0 ? (
				<NoMatches clearHref={DAILY_POOL_HREF} query={query} what="contracts" />
			) : (
				<div className="grid gap-4 lg:grid-cols-2">
					<div className="space-y-4">
						<Section
							description={
								<Hint>These contracts have been disabled from the game.</Hint>
							}
							title="Disabled contracts"
						>
							{shown.disabled.length === 0 ? (
								<SectionEmpty>{noneFound}</SectionEmpty>
							) : (
								<UnknownProgressList quests={shown.disabled} words={words} />
							)}
						</Section>
						<Section
							description={
								<Hint>
									Reported by players, in game or on the Contracts page, on a
									daily contract they hold.
								</Hint>
							}
							title="Reported contracts"
						>
							{words.length > 0 && shown.reported.length === 0 ? (
								<SectionEmpty>{noneFound}</SectionEmpty>
							) : (
								<ReportedQuests quests={shown.reported} words={words} />
							)}
						</Section>
					</div>
					<Section
						description={
							<Hint>
								Every daily contract you might get next while you play.
							</Hint>
						}
						title="Daily pool"
					>
						{shown.gallery.length === 0 ? (
							<SectionEmpty>{noneFound}</SectionEmpty>
						) : (
							<UnknownProgressList quests={shown.gallery} words={words} />
						)}
					</Section>
				</div>
			)}
		</div>
	);
}
