import { BoardLoading, LoadingPodium } from "@/components/stats/board-loading";
import { LoadingBlock } from "@/components/stats/loading-block";

export default function SeasonsLoading() {
	return (
		<BoardLoading id="seasons">
			<div className="space-y-10">
				{/* The season's banner (season-hero.tsx). */}
				<LoadingBlock className="h-[440px] rounded-3xl sm:h-[508px]" />
				<section className="min-w-0 space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-3">
						<h2 className="font-bold text-lg">Leaderboard</h2>
						<LoadingBlock className="h-8 max-w-80 rounded-lg" />
					</div>
					<LoadingPodium />
				</section>
			</div>
		</BoardLoading>
	);
}
