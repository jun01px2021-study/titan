"use client";

// My loadouts and Browse next to the slots (#2031): a sheet from the right, a
// drawer on phones, with the loadouts of the class on the page. Wear leaves it
// open, so the next one can be tried right after. Signed-out visitors have it
// too: Browse to try on, and My loadouts asks them to sign in.

import type { WeaponClass } from "@hype/contracts/weapon-loadout";
import {
	Sheet,
	SheetContent,
	SheetHeader,
	SheetTitle,
} from "@hype/ui/components/sheet";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { type ReactNode, useRef, useState } from "react";

import { SignInRequired } from "@/components/site/sign-in-required";
import {
	BrowseWall,
	SortChoices,
	sortOf,
} from "@/components/tf2/loadouts/browse-wall";
import type { LoadoutSummary } from "@/components/tf2/loadouts/loadout-queries";
import { MyLoadouts } from "@/components/tf2/loadouts/my-loadouts";
import { LOADOUT_PAGES } from "@/config/loadout-pages";
import { useMe } from "@/hooks/use-me";
import { useStoredValue } from "@/hooks/use-stored-value";

import { SHEET_VIEWS, type SheetView } from "./use-sheet-view";

const SORT_KEY = "titan:loadout-browse-sort";
const BACK_TO = LOADOUT_PAGES.titan.path;

function Nothing({ children }: { children: ReactNode }) {
	return (
		<p className="text-pretty py-8 text-center text-muted-foreground text-sm">
			{children}
		</p>
	);
}

export function LoadoutSheet({
	cls: { id, name },
	onView,
	view,
	wearFor,
}: {
	cls: WeaponClass;
	/** Null closes the sheet. */
	onView: (view: SheetView | null) => void;
	view: SheetView | null;
	wearFor: (row: LoadoutSummary) => ReactNode;
}) {
	const { data: me } = useMe();
	const phone = useIsMobile();
	const popupRef = useRef<HTMLDivElement>(null);
	const [sort, setSort] = useStoredValue(SORT_KEY);
	// The list stays while the sheet closes.
	const [last, setLast] = useState<SheetView>(view ?? "mine");
	if (view && view !== last) {
		setLast(view);
	}
	const list =
		"min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-4";
	return (
		<Sheet
			onOpenChange={(open) => {
				if (!open) {
					onView(null);
				}
			}}
			open={view !== null}
		>
			<SheetContent
				className="gap-0 outline-none data-[side=bottom]:h-[50dvh] data-[side=right]:w-[calc(100%-2*var(--sheet-gap))] data-[side=right]:sm:max-w-[420px]"
				initialFocus={popupRef}
				ref={popupRef}
				side={phone ? "bottom" : "right"}
			>
				<Tabs
					className="min-h-0 flex-1 gap-0"
					onValueChange={(next) => {
						const picked = SHEET_VIEWS.find((entry) => entry.id === next);
						if (picked) {
							onView(picked.id);
						}
					}}
					value={last}
				>
					<SheetHeader className="gap-3 pb-3">
						<SheetTitle>{name} loadouts</SheetTitle>
						<TabsList>
							{SHEET_VIEWS.map((entry) => (
								<TabsTrigger className="px-3" key={entry.id} value={entry.id}>
									{entry.name}
								</TabsTrigger>
							))}
						</TabsList>
					</SheetHeader>
					<TabsContent className={list} value="mine">
						{me ? (
							<MyLoadouts
								backTo={BACK_TO}
								cls={id}
								empty={
									<Nothing>
										No saved {name} loadouts yet. Press Save next to the slots
										to keep what the {name} wears.
									</Nothing>
								}
								wearFor={wearFor}
							/>
						) : (
							<SignInRequired
								action="see them"
								callbackURL={`${BACK_TO}?loadouts=mine`}
								description="The loadouts you save are kept on your account."
								title="Your loadouts"
							/>
						)}
					</TabsContent>
					<TabsContent className={`${list} space-y-3`} value="browse">
						<SortChoices onSort={setSort} sort={sortOf(sort)} />
						<BrowseWall
							backTo={BACK_TO}
							cls={id}
							empty={
								<Nothing>
									Nobody has shared a {name} loadout in Browse yet.
								</Nothing>
							}
							sort={sortOf(sort)}
							wearFor={wearFor}
						/>
					</TabsContent>
				</Tabs>
			</SheetContent>
		</Sheet>
	);
}
