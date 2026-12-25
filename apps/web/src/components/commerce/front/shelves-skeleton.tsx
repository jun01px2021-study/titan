import { cn } from "@hype/ui/lib/utils";

import { SWIPE_ROW } from "@/components/site/shelf";

/** Six deals and six new items, in the places the real tiles take. */
const SMALL = ["a", "b", "c", "d"];
const NEW = ["a", "b", "c", "d", "e", "f"];

function Lines({ large }: { large?: boolean }) {
	return (
		<div className="flex flex-col gap-2 p-2.5">
			<span
				className={cn(
					"w-3/4 rounded-full bg-tint-strong",
					large ? "h-7" : "h-3.5"
				)}
			/>
			<span className="h-3 w-1/3 rounded-full bg-tint-strong" />
			<span
				className={cn(
					"w-1/2 rounded-full bg-tint-strong",
					large ? "h-8" : "h-5"
				)}
			/>
		</div>
	);
}

function SmallTile({ className }: { className?: string }) {
	return (
		<div
			className={cn(
				"@2xl:w-auto w-39 shrink-0 overflow-hidden rounded-xl bg-card",
				className
			)}
		>
			<div className="h-36 bg-tint" />
			<Lines />
		</div>
	);
}

function Title() {
	return <div className="h-6 w-44 rounded-full bg-tint-strong" />;
}

/** The deals and the new items on their way, only when the first HTML has none. */
export function ShelvesSkeleton() {
	return (
		<div
			aria-hidden
			className="space-y-8 motion-safe:animate-pulse md:space-y-9"
		>
			<div className="@container space-y-3">
				<Title />
				<div className="@2xl:grid @2xl:auto-rows-[minmax(228px,auto)] @2xl:grid-cols-4 @4xl:grid-cols-5 @2xl:gap-3 @2xl:space-y-0 space-y-2.5">
					<div className="@2xl:col-span-2 @2xl:row-span-2 flex min-h-[372px] flex-col overflow-hidden rounded-xl bg-card">
						<div className="flex-1 bg-tint" />
						<Lines large />
					</div>
					<div className={SWIPE_ROW}>
						<div className="@2xl:col-span-2 @2xl:flex @2xl:w-auto w-39 shrink-0 overflow-hidden rounded-xl bg-card">
							<div className="@2xl:h-auto h-36 @2xl:w-[45%] bg-tint" />
							<div className="@2xl:flex-1">
								<Lines large />
							</div>
						</div>
						{SMALL.map((key, index) => (
							<SmallTile
								className={
									index < 2 ? "@2xl:col-span-2 @4xl:col-span-1" : undefined
								}
								key={key}
							/>
						))}
					</div>
				</div>
			</div>
			<div className="@container space-y-3">
				<Title />
				<div className="@2xl:grid @2xl:grid-cols-4 @4xl:grid-cols-6 @2xl:gap-3">
					<div className={SWIPE_ROW}>
						{NEW.map((key, index) => (
							<SmallTile
								className={index < 4 ? undefined : "@4xl:block @2xl:hidden"}
								key={key}
							/>
						))}
					</div>
				</div>
			</div>
		</div>
	);
}
