import type { HubTask } from "@hype/contracts/contracts-hub";
import type {
	GuildContractWeek,
	GuildPickedContract,
} from "@hype/contracts/guild-contracts";

import { BoardTabs } from "@/components/contracts-hub/board-tabs";
import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { GuildWeekTotals } from "@/components/contracts-hub/guild-week-totals";
import { PickedContracts } from "@/components/guilds-hq/live/picked-contracts-lazy";
import { PageContainer } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

const START = "2026-01-05T00:00:00.000Z";

const sampleTask = (id: string): HubTask => ({
	goal: 10,
	id,
	label: "One task of a run",
	progress: 0,
	rule: {
		filter: null,
		module: "kill",
		moduleClass: "count",
		moduleDescription: "",
	},
});

const SAMPLE: GuildPickedContract = {
	cap: 1000,
	category: "job",
	completed: false,
	contractId: "sample-a",
	contributors: 4,
	description: "One line on what this contract is about.",
	goal: 5000,
	medal: null,
	mine: { counted: 300, raw: 300 },
	minimum: 100,
	name: "A guild contract",
	pickedAt: START,
	pickedBy: null,
	pinned: false,
	progress: 2000,
	qualified: 3,
	run: {
		score: 0,
		scoreGoal: 0,
		status: null,
		tasks: [sampleTask("one"), sampleTask("two")],
	},
	tasks: [],
	top: [],
};

const WEEK: GuildContractWeek = {
	canManage: false,
	contracts: [
		SAMPLE,
		{ ...SAMPLE, contractId: "sample-b" },
		{ ...SAMPLE, contractId: "sample-c" },
	],
	picksMax: 3,
	weekEnd: "2026-01-12T00:00:00.000Z",
	weekStart: START,
};

/**
 * The Guild tab while it loads: the real tabs, header and cards drawn from a
 * layout sample, every word hidden behind Skullet's bars.
 */
export default function GuildContractsLoading() {
	return (
		<PageContainer>
			<SampleSkeleton id="guild-contracts-tab" label="Loading guild contracts">
				<ContractsHeader tab="guild" />
				<div className="space-y-6">
					<BoardTabs tab="guild" />
					<GuildWeekTotals week={WEEK} />
					<PickedContracts members={12} nowMs={Date.parse(START)} week={WEEK} />
				</div>
			</SampleSkeleton>
		</PageContainer>
	);
}
