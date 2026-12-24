// The HUDs this PC has: the one TF2 uses and the parked ones, with one step
// to switch. Switching never deletes one; Delete asks first. The Builder tab
// (#huds/builder) makes a new one (components/hud-builder-tab.tsx).
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { PencilRulerIcon } from "lucide-react";
import { lazy, Suspense, useCallback, useState } from "react";

import { DlButton } from "../components/download-item";
import { useHudActions } from "../components/hud-actions";
import { HudList, HudRow, InUse, NoneInUse } from "../components/hud-items";
import { LoadError } from "../components/load-error";
import { PageBody, PageHeader } from "../components/page";
import { type Hud, type HudDesign, hudName, splitHuds } from "../lib/huds";
import { useContent, useHuds } from "../lib/queries";
import "../components/downloads.css";
import "../components/downloads-items.css";

const HudBuilderTab = lazy(() =>
	import("../components/hud-builder-tab").then((m) => ({
		default: m.HudBuilderTab,
	}))
);
const HudStartCards = lazy(() =>
	import("../components/hud-starts").then((m) => ({
		default: m.HudStartCards,
	}))
);

const BUILDER = "builder";
const PANEL = "flex min-h-0 flex-1 flex-col text-base";

/** The builder's presets, and the way into it. */
function BuildYourOwn({
	onBuild,
}: {
	/** null: goes on with the HUD being built. */
	onBuild: (design: HudDesign | null) => void;
}) {
	return (
		<section aria-label="Build your own" className="mt-9">
			<div className="dl-sec">
				<div>
					<h2>Build your own</h2>
					<p>Start from one of these and change every part of it.</p>
				</div>
				<DlButton
					icon={<PencilRulerIcon />}
					label="Open the builder"
					onClick={() => onBuild(null)}
				/>
			</div>
			<Suspense fallback={null}>
				<HudStartCards onPick={onBuild} />
			</Suspense>
		</section>
	);
}

export function HudsPage({
	item,
	onGo,
}: {
	/** `builder` opens that tab. */
	item: string | null;
	onGo: (page: string) => void;
}) {
	const query = useHuds();
	const packs = useContent().data?.packs ?? [];
	const huds = query.data ?? [];
	const nameOf = (hud: Hud) => hudName(hud, packs);
	const [design, setDesign] = useState<HudDesign | null>(null);
	const onOpened = useCallback(() => setDesign(null), []);
	const build = (next: HudDesign | null) => {
		setDesign(next);
		onGo(`huds/${BUILDER}`);
	};
	const actions = useHudActions(huds, nameOf, build);
	const { alsoOn, inUse, parked } = splitHuds(huds);
	const building = item === BUILDER;
	const rows = (list: Hud[]) =>
		list.map((hud) => (
			<HudRow
				actions={actions}
				hud={hud}
				key={`${hud.enabled}:${hud.name}`}
				name={nameOf(hud)}
			/>
		));
	return (
		<Tabs
			className="isolate min-h-0 flex-1 gap-0"
			onValueChange={(tab) =>
				onGo(tab === BUILDER ? `huds/${BUILDER}` : "huds")
			}
			value={building ? BUILDER : "mine"}
		>
			<PageHeader
				actions={
					<TabsList aria-label="HUDs">
						<TabsTrigger value="mine">My HUDs</TabsTrigger>
						<TabsTrigger value={BUILDER}>Builder</TabsTrigger>
					</TabsList>
				}
				description={
					building
						? "Move, size and colour every part, then put it in TF2."
						: "The one TF2 uses, and the ones you keep for later."
				}
				title="HUDs"
			/>
			<TabsContent className={PANEL} value="mine">
				<PageBody className="dl-page">
					{query.error ? (
						<LoadError
							error={query.error}
							query={query}
							title="HUDs unavailable"
						/>
					) : null}
					{query.isPending ? <Skeleton className="h-62 rounded-3xl" /> : null}
					{query.data && inUse ? (
						<InUse
							actions={actions}
							hud={inUse}
							mixed={alsoOn.length > 0}
							name={nameOf(inUse)}
						/>
					) : null}
					{query.data && !inUse ? (
						<NoneInUse onGo={onGo} parked={parked.length > 0} />
					) : null}
					{alsoOn.length > 0 ? (
						<HudList
							note="TF2 mixes the files of HUDs that are on together. Keep one; the rest get parked."
							title="Also on"
						>
							{rows(alsoOn)}
						</HudList>
					) : null}
					{parked.length > 0 ? (
						<HudList
							note="Kept on this PC and not loaded by TF2. TF2 uses one HUD at a time."
							title="Parked"
						>
							{rows(parked)}
						</HudList>
					) : null}
					<BuildYourOwn onBuild={build} />
					{actions.dialog}
				</PageBody>
			</TabsContent>
			<TabsContent className={PANEL} value={BUILDER}>
				<PageBody className="[--hud-top:var(--ln-header-room)]">
					<Suspense fallback={null}>
						<HudBuilderTab
							design={design}
							inUse={huds.filter((h) => h.enabled).map(nameOf)}
							onOpened={onOpened}
							onShow={() => onGo("huds")}
						/>
					</Suspense>
				</PageBody>
			</TabsContent>
		</Tabs>
	);
}
