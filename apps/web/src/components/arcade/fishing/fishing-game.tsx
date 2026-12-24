"use client";

/**
 * /arcade/fishing: The Old Pond. The scene plays the round, the panel holds the
 * basket, the catch book and the week's heaviest catches. Every rule and
 * number is the server's (`/api/fishing` of apps/server).
 */
import "./fishing.css";
import "./fishing-round.css";
import "./fishing-panel.css";

import type { FishingState } from "@hype/contracts/fishing";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { PAGE_FLUSH } from "@/components/site/page-header";
import { FishingBasket } from "./fishing-basket";
import { FishingBoardList } from "./fishing-board";
import { FishingBook } from "./fishing-book";
import { FISHING_PAGE } from "./fishing-page";
import { FishingStage } from "./fishing-stage";
import { useFishing } from "./use-fishing";

export function FishingGame({ initial }: { initial: FishingState }) {
	const { onLanded, refresh, release, sell, state } = useFishing(initial);
	return (
		<div className={FISHING_PAGE} data-shell-wide="" {...PAGE_FLUSH}>
			<section aria-label="The Old Pond" className="op-scene md:rounded-2xl">
				<div className="op-grid">
					<FishingStage
						initial={initial}
						onLanded={onLanded}
						refresh={refresh}
						state={state}
					/>
					<Tabs className="op-panel" defaultValue="basket">
						<TabsList className="op-tabs">
							<TabsTrigger className="op-tab" value="basket">
								Basket
								{state.basket.length > 0 ? (
									<span className="op-count tabular-nums">
										{state.basket.length}
										<span className="sr-only"> in it</span>
									</span>
								) : null}
							</TabsTrigger>
							<TabsTrigger className="op-tab" value="book">
								Catch book
							</TabsTrigger>
							<TabsTrigger className="op-tab" value="board">
								This week
							</TabsTrigger>
						</TabsList>
						<TabsContent className="op-panel-body" value="basket">
							<FishingBasket
								locked={sell.isPending || release.isPending}
								onRelease={release.mutate}
								onSell={sell.mutate}
								selling={sell.isPending}
								state={state}
							/>
						</TabsContent>
						<TabsContent className="op-panel-body" value="book">
							<FishingBook book={state.book} />
						</TabsContent>
						<TabsContent className="op-panel-body" value="board">
							<FishingBoardList />
						</TabsContent>
					</Tabs>
				</div>
			</section>
		</div>
	);
}
