import { COUPLE_SORT_OPTIONS } from "@hype/contracts/chat-lists";

import { TablePageSkeleton } from "@/components/chat/page-skeletons";
import { ListSort, ListToolbar } from "@/components/site/list-controls";
import { ListSearch } from "@/components/site/list-search";

export default function CouplesLoading() {
	return (
		<TablePageSkeleton
			columns={["#", "Couple", "Score"]}
			description="Married couples ranked by their shared score. Score is earned when either one of the two partners eliminates players; time together counts while both play on the same server."
			id="couples"
			label="Loading the couples"
			ranked
			title="Couple leaderboards"
			toolbar={
				<ListToolbar
					search={
						<ListSearch
							label="Search couples"
							placeholder="Search by player name or SteamID"
						/>
					}
				>
					<ListSort
						defaultValue="rank"
						options={COUPLE_SORT_OPTIONS}
						value="rank"
					/>
				</ListToolbar>
			}
		/>
	);
}
