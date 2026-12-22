import { cn } from "cn";
import { PlayIcon, SquareIcon } from "lucide-react";

import { usePlay } from "../lib/game-run";

const TITLE =
	"block whitespace-nowrap font-display font-extrabold @max-[14.5rem]:text-base text-lg uppercase leading-none tracking-tight";
const BLOCK =
	"flex w-full items-center @max-[14.5rem]:gap-2.5 gap-3 rounded-2xl @max-[14.5rem]:px-3 px-4 py-3.5 text-left";

/** The rail's round PLAY, and PLAYING as a dot over Stop (#736). */
function RailPlay({ play }: { play: ReturnType<typeof usePlay> }) {
	const { canStop, launch, launching, running, status, stop, stopping } = play;
	if (!running) {
		return (
			<button
				className="ln-play flex size-12 items-center justify-center rounded-2xl"
				data-hold-tip=""
				data-tip-side="right"
				disabled={launching}
				onClick={launch}
				title={status}
				type="button"
			>
				<span className="flex size-8 items-center justify-center rounded-full bg-brand-foreground text-brand">
					<PlayIcon className="size-4 translate-x-px fill-current" />
				</span>
				<span className="sr-only">Play Team Fortress 2</span>
			</button>
		);
	}
	return (
		<div className="ln-playing flex w-12 flex-col items-center gap-2 rounded-2xl py-2.5">
			<span
				className="flex size-5 items-center justify-center"
				data-hold-tip=""
				data-tip-side="right"
				title={status}
			>
				<span
					aria-hidden="true"
					className={cn(
						"size-2.5 rounded-full bg-brand",
						!stopping && "motion-safe:animate-pulse"
					)}
				/>
				<span className="sr-only" role="status">
					{stopping ? "Closing" : "Playing"}
				</span>
			</span>
			{canStop ? (
				<button
					className="ln-stop flex size-9 items-center justify-center rounded-full"
					data-hold-tip=""
					data-tip-side="right"
					disabled={stopping}
					onClick={stop}
					title="Closes TF2, like its X"
					type="button"
				>
					<SquareIcon aria-hidden="true" className="size-3 fill-current" />
					<span className="sr-only">Stop</span>
				</button>
			) : null}
		</div>
	);
}

/**
 * The game's name, short until the sidebar is wide enough for all of it.
 * Screen readers always get the full name. The button has no label of its own:
 * a label that is not the visible text fails the accessibility check.
 */
const GameName = () => (
	<>
		<span className="@max-[19rem]:sr-only">Team Fortress 2</span>
		<span aria-hidden="true" className="@max-[19rem]:inline hidden">
			TF2
		</span>
	</>
);

/**
 * The sidebar's one big button: PLAY starts TF2. While TF2 runs it is
 * PLAYING, with Stop beside the word, which closes the game like its X. The
 * tooltip says which TF2 this is; on touch, a press and hold shows it.
 */
export function PlayButton({ rail = false }: { rail?: boolean }) {
	const play = usePlay();
	if (rail) {
		return <RailPlay play={play} />;
	}
	const { canStop, launch, launching, running, status, stop, stopping } = play;
	if (!running) {
		return (
			<button
				className={`ln-play ${BLOCK}`}
				data-hold-tip=""
				disabled={launching}
				onClick={launch}
				title={status}
				type="button"
			>
				<span className="flex @max-[14.5rem]:size-8 size-9 shrink-0 items-center justify-center rounded-full bg-brand-foreground text-brand">
					<PlayIcon className="size-4 translate-x-px fill-current" />
				</span>
				<span className="min-w-0">
					<span className={TITLE}>Play</span>
					<span className="mt-1 block truncate text-[12px] opacity-80">
						<GameName />
					</span>
				</span>
			</button>
		);
	}
	return (
		<div className={`ln-playing ${BLOCK}`}>
			<div className="min-w-0 flex-1" data-hold-tip="" title={status}>
				<span className={TITLE} role="status">
					{stopping ? "Closing" : "Playing"}
				</span>
				<span className="mt-1 block truncate text-[12px] text-muted-foreground">
					<GameName />
				</span>
			</div>
			{canStop ? (
				<button
					className="ln-stop flex h-9 @max-[14.5rem]:w-9 shrink-0 items-center @max-[14.5rem]:justify-center gap-1.5 rounded-full @max-[14.5rem]:px-0 px-3 font-semibold text-[13px]"
					data-hold-tip=""
					disabled={stopping}
					onClick={stop}
					title="Closes TF2, like its X"
					type="button"
				>
					<SquareIcon aria-hidden="true" className="size-3 fill-current" />
					{/* Servers sits beside this block (#1266): at the narrow end
					    Stop is its square alone, so PLAYING still fits. */}
					<span className="@max-[14.5rem]:sr-only">Stop</span>
				</button>
			) : null}
		</div>
	);
}
