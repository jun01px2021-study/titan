// Staff review of player bounties (paid contracts designed by players).
import { pickOption } from "@hype/contracts/list-options";
import {
	PLAYER_CONTRACT_QUEUES,
	type PlayerContractQueue,
} from "@hype/contracts/player-contract-rules";
import type { PlayerContractQueuePage } from "@hype/contracts/player-contracts";
import { BOUNTY_QUEUE_SORTS } from "@hype/contracts/staff-list-options";
import type { Metadata } from "next";

import { requireAdminRole } from "@/components/admin/require-role";
import { PlayerContractQueueView } from "@/components/player-contracts/admin-queue";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";

export const metadata: Metadata = { title: "Player bounties" };

const PATH = "/admin/progression/player-contracts";
const PAGE_RE = /^\d{1,4}$/;

export default async function PlayerJobsAdminPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	await requireAdminRole("mod", PATH);
	const params = await searchParams;
	const tab = (PLAYER_CONTRACT_QUEUES as readonly string[]).includes(
		String(params.tab)
	)
		? (params.tab as PlayerContractQueue)
		: "pending";
	const page = PAGE_RE.test(String(params.page)) ? String(params.page) : "1";
	const q = typeof params.q === "string" ? params.q.trim().slice(0, 500) : "";
	const sort = pickOption(
		typeof params.sort === "string" ? params.sort : null,
		BOUNTY_QUEUE_SORTS,
		"queue"
	);
	const data = await apiGetForPage<PlayerContractQueuePage>(
		"/api/player-contracts/admin/queue",
		{ page, q, sort, tab },
		{ callbackURL: PATH }
	);
	return (
		<PageContainer>
			<PageHeader
				description="Contracts players designed and paid for. New authors wait here; unreviewed contracts are refunded after 72 hours."
				title="Player bounties"
			/>
			<PlayerContractQueueView data={data} q={q} sort={sort} tab={tab} />
		</PageContainer>
	);
}
