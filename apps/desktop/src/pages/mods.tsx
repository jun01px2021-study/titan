// GameBanana's TF2 mods (#downloads/mods, #684): search them, browse them by
// category as a grid, a list or compact tiles, and install one with a click. A mod's own page is pages/mod.tsx, at
// #downloads/mods/<id>; this list stays mounted behind it.
import { OptionSelect } from "@hype/ui/components/option-select";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	useInfiniteQuery,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { cn } from "cn";
import { ChevronDownIcon, SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { BackLink } from "../components/download-frame";
import { DlButton } from "../components/download-item";
import { LAYOUT, ViewSwitch } from "../components/downloads-head";
import { LoadError } from "../components/load-error";
import { ModCard } from "../components/mod-card";
import { PageBody } from "../components/page";
import {
	browseArgs,
	isSearch,
	type ModCard as Mod,
	type ModList,
	modKey,
	modsOf,
	SORTS,
} from "../lib/gamebanana";
import {
	modQuery,
	useInstalledMods,
	useModInstall,
	useModUpdates,
} from "../lib/mod-install";
import { setModsView, useModsView } from "../lib/mods-view";
import { keys, useCommand, useContentProgress } from "../lib/queries";
import { call, errorMessage } from "../lib/tauri";
import type { ViewMode } from "../lib/view-mode";
import { ModPage } from "./mod";

const MINUTE = 60_000;
const TYPING_MS = 300;
const EVERY = "all";
const LIST = "#downloads/mods";
const SKELETONS = ["a", "b", "c", "d", "e", "f"];
/** The shape of an item that is still loading, in each view. */
const PLACEHOLDER: Record<ViewMode, string> = {
	compact: "h-[54px] rounded-[14px]",
	grid: "aspect-[16/13] rounded-[20px]",
	list: "h-[79px] rounded-2xl",
};

function Filters() {
	const view = useModsView();
	const { data: categories = [] } = useQuery({
		queryFn: () => call("gamebanana_categories"),
		queryKey: [...keys.gamebanana, "categories"],
		retry: false,
		staleTime: 60 * MINUTE,
	});
	// A search looks through every category and has its own order.
	if (isSearch(view.query)) {
		return null;
	}
	return (
		<div className="mb-5 flex flex-wrap gap-2.5">
			<OptionSelect
				aria-label="Category"
				className="w-56"
				onValueChange={(id) =>
					setModsView({ category: id === EVERY ? null : Number(id) })
				}
				options={[
					{ label: "All categories", value: EVERY },
					...categories.map(({ id, name }) => ({
						label: name,
						value: String(id),
					})),
				]}
				// A saved category has no name before the list is there.
				placeholder="Category"
				value={view.category === null ? EVERY : String(view.category)}
			/>
			<OptionSelect
				aria-label="Sort by"
				className="w-48"
				onValueChange={(sort) => setModsView({ sort })}
				options={SORTS}
				value={view.sort}
			/>
		</div>
	);
}

function SearchBox() {
	const [text, setText] = useState(useModsView().query);
	useEffect(() => {
		const timer = setTimeout(() => setModsView({ query: text }), TYPING_MS);
		return () => clearTimeout(timer);
	}, [text]);
	return (
		<label className="dl-search">
			<SearchIcon aria-hidden="true" />
			<input
				aria-label="Search GameBanana"
				onChange={(event) => setText(event.target.value)}
				placeholder="Search GameBanana"
				type="search"
				value={text}
			/>
		</label>
	);
}

function ModsViewSwitch() {
	return (
		<ViewSwitch
			onView={(view) => setModsView({ view })}
			view={useModsView().view}
		/>
	);
}

/** Installs from a card; a mod with more than one file opens its page. */
function useCardInstall(onOpen: (id: number) => void) {
	const client = useQueryClient();
	const { start } = useModInstall();
	const [starting, setStarting] = useState<readonly number[]>([]);
	const install = async ({ id, name }: Mod) => {
		setStarting((ids) => [...ids, id]);
		try {
			const { files } = await client.fetchQuery(modQuery(id));
			const [file] = files;
			if (file?.clean && files.length === 1) {
				await start({ id, name }, file.id);
			} else if (window.location.hash === LIST) {
				onOpen(id);
			}
		} catch (error) {
			toast.error(errorMessage(error));
		}
		setStarting((ids) => ids.filter((other) => other !== id));
	};
	return { install, starting };
}

function Results({
	hidden,
	onOpen,
}: {
	hidden: boolean;
	onOpen: (id: number) => void;
}) {
	const view = useModsView();
	const progress = useContentProgress();
	const installed = useInstalledMods();
	const updates = useModUpdates(installed.size > 0);
	const cancel = useCommand("cancel_content_operation");
	const client = useQueryClient();
	const { install, starting } = useCardInstall(onOpen);
	const list = useInfiniteQuery({
		enabled: !hidden,
		gcTime: 30 * MINUTE,
		getNextPageParam: (last: ModList) =>
			last.more ? last.page + 1 : undefined,
		initialPageParam: 1,
		queryFn: ({ pageParam }) =>
			call("gamebanana_browse", browseArgs(view, pageParam)),
		queryKey: [...keys.gamebanana, "list", browseArgs(view, 1)],
		retry: false,
		staleTime: 10 * MINUTE,
	});
	const { data, error, fetchNextPage, isFetching, isFetchingNextPage } = list;
	if (!data) {
		return error ? (
			<LoadError
				error={error}
				query={{
					isFetching,
					// The categories too: they went with the list.
					refetch: () =>
						client.refetchQueries({
							queryKey: keys.gamebanana,
							type: "active",
						}),
				}}
				title="Mods didn't load"
			/>
		) : (
			<div aria-busy="true" className={LAYOUT[view.view]}>
				{SKELETONS.map((id) => (
					<Skeleton className={PLACEHOLDER[view.view]} key={id} />
				))}
			</div>
		);
	}
	const mods = modsOf(data.pages);
	if (mods.length === 0) {
		return (
			<p className="dl-empty">
				{isSearch(view.query)
					? `GameBanana has no TF2 mod called "${view.query.trim()}".`
					: "GameBanana has no TF2 mods in this category."}
			</p>
		);
	}
	return (
		<>
			<div className={LAYOUT[view.view]}>
				{mods.map((mod) => (
					<ModCard
						entry={installed.get(mod.id)}
						key={mod.id}
						mod={mod}
						onCancel={() => cancel.mutate({ key: modKey(mod.id) })}
						onInstall={() => install(mod)}
						onOpen={() => onOpen(mod.id)}
						progress={progress}
						starting={starting.includes(mod.id)}
						update={updates.find(({ id }) => id === mod.id)}
						view={view.view}
					/>
				))}
			</div>
			{error ? (
				<div className="mt-5">
					<LoadError
						error={error}
						query={{ isFetching, refetch: () => fetchNextPage() }}
						title="More mods didn't load"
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

export function ModsPage({
	id,
	onBack,
	onOpen,
}: {
	/** The mod whose own page is open. */
	id: number | null;
	onBack: () => void;
	onOpen: (id: number) => void;
}) {
	return (
		<>
			{id === null ? null : <ModPage id={id} key={id} onBack={onBack} />}
			<PageBody className={cn("dl-page pt-6", id !== null && "hidden")}>
				<BackLink onBack={onBack} />
				<header className="dl-top !mb-4">
					<div className="flex-1">
						<h1 className="dl-title">Mods</h1>
						<p className="mt-1 text-muted-foreground text-sm">
							TF2 mods from GameBanana, made by its community.
						</p>
					</div>
					<SearchBox />
					<ModsViewSwitch />
				</header>
				<Filters />
				<Results hidden={id !== null} onOpen={onOpen} />
			</PageBody>
		</>
	);
}
