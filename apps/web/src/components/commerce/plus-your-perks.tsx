"use client";

import {
	Tabs,
	TabsContent,
	TabsList,
	TabsScroller,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { CreditCardIcon, SlidersHorizontalIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import { SettingsSkeleton } from "@/components/core/setting-controls";

/** The Titan+ page's parts for members, as `?tab=` names them. */
export type PlusTab = "perks" | "plan";

// The settings and the in-game preview load only for members.
const PlusSettings = dynamic(
	() =>
		import("@/components/loadout/plus-settings").then((m) => m.PlusSettings),
	{ loading: () => <SettingsSkeleton rows={3} /> }
);

/**
 * The member tab. It is kept in the address in place, so a reload, Back and
 * Forward come back to it; a link to another `?tab=` hands in a new
 * `initialTab`. The header's Personalize button selects it too.
 */
export function usePlusTab(initialTab: PlusTab) {
	const [tab, setTab] = useState<PlusTab>(initialTab);
	const [seenInitial, setSeenInitial] = useState(initialTab);
	if (seenInitial !== initialTab) {
		setSeenInitial(initialTab);
		setTab(initialTab);
	}
	const select = (next: PlusTab) => {
		setTab(next);
		const url = new URL(window.location.href);
		url.searchParams.set("tab", next);
		url.hash = "";
		window.history.replaceState(window.history.state, "", url);
	};
	return [tab, select] as const;
}

/** With Titan+: Your perks (every Titan+ setting) and the plan page. */
export function PlusMemberTabs({
	onSelect,
	plan,
	tab,
}: {
	onSelect: (tab: PlusTab) => void;
	plan: ReactNode;
	tab: PlusTab;
}) {
	return (
		<Tabs onValueChange={(value) => onSelect(value as PlusTab)} value={tab}>
			<TabsScroller className="mb-4">
				<TabsList variant="line">
					<TabsTrigger value="perks">
						<SlidersHorizontalIcon />
						Your perks
					</TabsTrigger>
					<TabsTrigger value="plan">
						<CreditCardIcon />
						Plan and billing
					</TabsTrigger>
				</TabsList>
			</TabsScroller>
			<TabsContent className="max-w-5xl" id="perks" value="perks">
				<PlusSettings returnTo="/plus?tab=perks" />
			</TabsContent>
			<TabsContent value="plan">{plan}</TabsContent>
		</Tabs>
	);
}
