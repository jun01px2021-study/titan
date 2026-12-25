import { SAMPLE_PARTNER } from "@/components/market/samples";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

/** Drawn as one solid block by Skullet (see SKULLET_BLOCK in site/skullet). */
const BLOCK = { "skullet-block": "" } as const;
const TILES = Array.from({ length: 24 }, (_, i) => `tile-${i + 1}`);

/** One side of the offer, still empty (offer-side-panel.tsx). */
function Side({ children }: { children: React.ReactNode }) {
	return (
		<div className="min-w-0 flex-1 space-y-2 rounded-lg bg-tint p-3">
			<div className="flex items-center justify-between gap-2 text-sm">
				{children}
				<span className="text-xs">0 items</span>
			</div>
			<div className="flex min-h-16 items-center text-xs">
				Nothing added yet.
			</div>
		</div>
	);
}

/**
 * A new trade offer while it loads, laid out like the offer builder. It does
 * not draw the builder itself: a loading screen is a bundle of its own, so
 * every visit loaded the builder and its item picker twice (40 KB).
 */
export default function NewTradeLoading() {
	return (
		<PageContainer>
			<SampleSkeleton id="trading-new" label="Loading the trade offer">
				<PageHeader
					description="Pick what each side gives. Nothing is held until your partner accepts."
					title={`Trading with ${SAMPLE_PARTNER.name}`}
				/>
				<div className="space-y-4">
					<div className="flex flex-col items-stretch gap-3 md:flex-row md:items-center">
						<Side>
							<span>You</span>
						</Side>
						<div className="mx-auto size-5 shrink-0" {...BLOCK} />
						<Side>
							<span className="inline-flex items-center gap-1.5">
								<span className="size-8 rounded-full" {...BLOCK} />
								{SAMPLE_PARTNER.name}
							</span>
						</Side>
					</div>
					<div className="flex flex-col gap-2 sm:flex-row sm:items-end">
						<div className="flex-1 space-y-1">
							<div className="text-sm leading-none">Message</div>
							<div className="min-h-16 rounded-lg" {...BLOCK} />
						</div>
						<div className="h-8 w-36 rounded-lg" {...BLOCK} />
					</div>
					<div className="rounded-lg bg-tint">
						<div className="border-b p-2">
							<div className="h-8 w-64 max-w-full rounded-lg" {...BLOCK} />
						</div>
						<div className="p-2">
							<div className="h-8 rounded-lg md:hidden" {...BLOCK} />
							<div className="grid h-[32rem] grid-cols-[repeat(auto-fill,minmax(5rem,1fr))] content-start gap-2 overflow-hidden max-md:hidden">
								{TILES.map((tile) => (
									<div
										className="aspect-square rounded-lg"
										key={tile}
										{...BLOCK}
									/>
								))}
							</div>
						</div>
					</div>
				</div>
			</SampleSkeleton>
		</PageContainer>
	);
}
