// GameBanana's TF2 hit sounds and kill sounds (#downloads/sounds, #844):
// what TF2 plays now, and both lists to listen to and pick from.
import { OptionSelect } from "@hype/ui/components/option-select";
import { Skeleton } from "@hype/ui/components/skeleton";
import { Slider } from "@hype/ui/components/slider";
import { useInfiniteQuery } from "@tanstack/react-query";
import { cn } from "cn";
import { ChevronDownIcon, SearchIcon, Volume2Icon } from "lucide-react";
import { useEffect, useState } from "react";

import { BackLink } from "../components/download-frame";
import { DlButton } from "../components/download-item";
import { LoadError } from "../components/load-error";
import { PageBody } from "../components/page";
import { SoundRow } from "../components/sound-row";
import { SoundsInUse } from "../components/sounds-in-use";
import { isSearch } from "../lib/gamebanana";
import { keys, useContentProgress } from "../lib/queries";
import { setListeningVolume, stopListening } from "../lib/sound-player";
import { useSoundsBusy, useSoundsInUse, useSoundUse } from "../lib/sound-use";
import {
	KINDS,
	NOUN,
	SORTS,
	SOUNDS,
	type SoundList,
	soundsArgs,
	soundsOf,
	TITLE,
} from "../lib/sounds";
import { setSoundsView, useSoundsView } from "../lib/sounds-view";
import { call } from "../lib/tauri";

const MINUTE = 60_000;
const TYPING_MS = 300;
const SKELETONS = ["a", "b", "c", "d", "e", "f"];

function SearchBox() {
	const [text, setText] = useState(useSoundsView().query);
	useEffect(() => {
		const timer = setTimeout(() => setSoundsView({ query: text }), TYPING_MS);
		return () => clearTimeout(timer);
	}, [text]);
	return (
		<label className="dl-search">
			<SearchIcon aria-hidden="true" />
			<input
				aria-label="Search sounds"
				onChange={(event) => setText(event.target.value)}
				placeholder="Search sounds"
				type="search"
				value={text}
			/>
		</label>
	);
}

function Filters() {
	const { kind: list, sort, volume } = useSoundsView();
	return (
		<div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2.5">
			<fieldset className="flex flex-wrap gap-1.5">
				<legend className="sr-only">Which sounds</legend>
				{KINDS.map((kind) => (
					<button
						aria-pressed={kind === list}
						className={cn(
							"h-8 rounded-full px-3.5 font-semibold text-sm transition-colors",
							kind === list
								? "bg-foreground text-background"
								: "bg-card text-foreground hover:bg-tint-strong"
						)}
						key={kind}
						onClick={() => setSoundsView({ kind })}
						type="button"
					>
						{TITLE[kind]}s
					</button>
				))}
			</fieldset>
			<OptionSelect
				aria-label="Sort by"
				className="w-44"
				onValueChange={(next) => setSoundsView({ sort: next })}
				options={SORTS}
				value={sort}
			/>
			<div className="ml-auto flex w-44 items-center gap-2.5">
				<Volume2Icon
					aria-hidden="true"
					className="size-4 shrink-0 text-muted-foreground"
				/>
				<Slider
					className="min-w-0 flex-1 py-2"
					max={100}
					min={0}
					onValueChange={(next) =>
						setListeningVolume(
							typeof next === "number" ? next : (next[0] ?? volume)
						)
					}
					step={5}
					thumbLabel="Listening volume"
					value={[volume]}
				/>
				<span
					aria-hidden="true"
					className="w-9 shrink-0 text-right text-sm tabular-nums"
				>
					{volume}%
				</span>
			</div>
		</div>
	);
}

function Results() {
	const view = useSoundsView();
	const progress = useContentProgress();
	const busy = useSoundsBusy();
	const inUse = useSoundsInUse().data ?? [];
	const { startUse } = useSoundUse();
	const list = useInfiniteQuery({
		gcTime: 30 * MINUTE,
		getNextPageParam: (last: SoundList) =>
			last.more ? last.page + 1 : undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			call("gamebanana_sounds", soundsArgs(view, pageParam)),
		queryKey: [...keys.gamebanana, "sounds", soundsArgs(view, 1)],
		retry: false,
		staleTime: 10 * MINUTE,
	});
	const { data, error, fetchNextPage, isFetching, isFetchingNextPage } = list;
	if (!data) {
		return error ? (
			<LoadError error={error} query={list} title="Sounds didn't load" />
		) : (
			<div aria-busy="true" className="space-y-2">
				{SKELETONS.map((id) => (
					<Skeleton className="h-15 rounded-2xl" key={id} />
				))}
			</div>
		);
	}
	const sounds = soundsOf(data.pages);
	if (sounds.length === 0) {
		return (
			<p className="dl-empty">
				{isSearch(view.query)
					? `GameBanana has no TF2 ${NOUN[view.kind]} called "${view.query.trim()}".`
					: `GameBanana has no TF2 ${NOUN[view.kind]}s now.`}
			</p>
		);
	}
	return (
		<>
			<ul className="space-y-2">
				{sounds.map((sound) => (
					<SoundRow
						busy={busy}
						key={sound.id}
						list={view.kind}
						onUse={(kind) => startUse(kind, sound)}
						progress={progress}
						sound={sound}
						used={inUse
							.filter(({ mine, off }) => mine?.id === sound.id && !off)
							.map(({ kind }) => kind)}
					/>
				))}
			</ul>
			{error ? (
				<div className="mt-5">
					<LoadError
						error={error}
						query={{ isFetching, refetch: () => fetchNextPage() }}
						title="More sounds didn't load"
					/>
				</div>
			) : null}
			{list.hasNextPage && !error ? (
				<div className="mt-6 flex justify-center">
					<DlButton
						big
						disabled={isFetchingNextPage}
						icon={<ChevronDownIcon />}
						label={isFetchingNextPage ? "Loading" : "Load more"}
						onClick={() => fetchNextPage()}
					/>
				</div>
			) : null}
		</>
	);
}

export function SoundsPage({ onBack }: { onBack: () => void }) {
	useEffect(() => stopListening, []);
	return (
		<PageBody className="dl-page pt-6">
			<BackLink onBack={onBack} />
			<header className="dl-top !mb-4">
				<div className="flex-1">
					<h1 className="dl-title">{SOUNDS.name}</h1>
					<p className="mt-1 text-muted-foreground text-sm">
						What TF2 plays when you hit or kill an enemy. Sounds by GameBanana's
						community.
					</p>
				</div>
				<SearchBox />
			</header>
			<SoundsInUse />
			<Filters />
			<Results />
		</PageBody>
	);
}
