"use client";

import {
	fitsPlace,
	hideInPlace,
	isDefaultPlaces,
	movePlace,
} from "@hype/contracts/nav-places";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { LogoMark } from "@/components/site/logo";
import { PlaceList } from "@/components/site/place-list";
import type { PlaceItem } from "@/components/site/place-row";
import { NAV_RULES, submenuOf } from "@/config/nav-places";
import { useMe } from "@/hooks/use-me";
import { closeCustomise, useEditNav, useNav } from "@/hooks/use-nav-layout";
import { useNavPlaces } from "@/hooks/use-nav-places";
import { useT } from "@/i18n/provider";
import { emptyLayout } from "@/lib/nav-layout";

const HELP =
	"Drag a row up or down. Pull it right to put it under the item above, left to make it a main item. The eye hides it.";

/** The logo itself, as on the submenu's row in the account menu. */
const TitanIcon = ({ className }: { className?: string }) => (
	<LogoMark className={cn("text-current", className)} small />
);

/**
 * Every item of the sidebar and the account menu in the player's order
 * (place-list.tsx, shared with the launcher). Every change is saved at once.
 */
function CustomiseList({ roomy = false }: { roomy?: boolean }) {
	const t = useT();
	const nav = useNavPlaces();
	const edit = useEditNav();
	const signedIn = Boolean(useMe().data);
	const itemOf = (id: string): PlaceItem | undefined => {
		const group = NAV_RULES.holds?.[id];
		const menu = submenuOf(id);
		if (menu) {
			return {
				group,
				icon: menu.place === "titan" ? TitanIcon : menu.icon,
				title: t(menu.title),
			};
		}
		const entry = nav.entry(id);
		return entry && { group, icon: entry.icon, title: entry.title };
	};
	return (
		<PlaceList
			fits={(id, place) => fitsPlace(NAV_RULES, id, place)}
			headings={[
				{ id: "main", title: roomy ? t("Menu") : t("Sidebar") },
				{ id: "menu", title: signedIn ? t("Account menu") : t("Explore") },
			]}
			here={nav.here}
			itemOf={itemOf}
			locked={nav.locked}
			onHide={(id, hidden) =>
				edit((layout, now) =>
					hideInPlace(layout, NAV_RULES, {
						hidden,
						id,
						locked: nav.locked,
						now,
					})
				)
			}
			onMove={(id, to) =>
				edit((layout, now) => movePlace(layout, NAV_RULES, { ...to, id, now }))
			}
			places={nav.places}
			roomy={roomy}
		/>
	);
}

function ResetButton({
	className,
	label,
}: {
	className: string;
	label: string;
}) {
	const edit = useEditNav();
	const layout = useNav()?.layout ?? null;
	return (
		<Button
			className={className}
			disabled={isDefaultPlaces(layout, NAV_RULES)}
			onClick={() => edit((_, now) => emptyLayout(now))}
			variant="secondary"
		>
			{label}
		</Button>
	);
}

const DONE =
	"rounded-full bg-brand font-semibold text-brand-foreground hover:bg-brand/90";

/** From `md` up: the rail itself turns into the list, open until Done or Esc. */
export function CustomiseRail() {
	const t = useT();
	const box = useRef<HTMLElement>(null);
	useEffect(() => {
		box.current
			?.querySelector<HTMLElement>("[data-row] button")
			?.focus({ preventScroll: true });
		const onKey = (event: globalThis.KeyboardEvent) => {
			// A menu or dialog over the page takes its own Esc. Inside the list a
			// disabled button (Reset, once used) claims every key, so that counts.
			const ours =
				!event.defaultPrevented || box.current?.contains(event.target as Node);
			if (event.key === "Escape" && ours) {
				closeCustomise();
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);
	// As wide as the open rail from the start (the Quiet look has a rail of its
	// own width): while the rail still opened, the text above the list wrapped
	// anew and the rows jumped up under a drag that had begun.
	return (
		<section
			aria-labelledby="customise-sidebar"
			className="flex min-h-0 min-w-64 flex-1 flex-col [[data-quiet]_&]:min-w-0"
			ref={box}
		>
			<div className="shrink-0 px-2.5 pb-3">
				<p className="font-bold text-[15px]" id="customise-sidebar">
					{t("Customise sidebar")}
				</p>
				<p className="mt-1 text-muted-foreground text-xs leading-snug">
					{t(HELP)}
				</p>
			</div>
			<div
				className="rail-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain"
				data-row-scroll=""
			>
				<CustomiseList />
			</div>
			<div className="flex shrink-0 flex-wrap gap-2 py-3">
				<ResetButton
					className="flex-1 rounded-full font-semibold"
					label={t("Reset to default")}
				/>
				<Button className={cn(DONE, "flex-1")} onClick={closeCustomise}>
					<CheckIcon aria-hidden="true" data-icon="inline-start" />
					{t("Done")}
				</Button>
			</div>
		</section>
	);
}

/** On a phone: the same list in a sheet over the page. */
export function CustomiseSheet() {
	const t = useT();
	const pathname = usePathname();
	const openedOn = useRef(pathname);
	useEffect(() => {
		// Back or Forward under the sheet: it belongs to the page it opened on.
		if (openedOn.current !== pathname) {
			closeCustomise();
		}
	}, [pathname]);
	return (
		<BottomSheet
			actions={
				<>
					<ResetButton
						className="h-9 rounded-full px-4 font-semibold"
						label={t("Reset")}
					/>
					<Button className={cn(DONE, "h-9 px-4")} onClick={closeCustomise}>
						{t("Done")}
					</Button>
				</>
			}
			onOpenChange={(open) => {
				if (!open) {
					closeCustomise();
				}
			}}
			open
			title={t("Customise menu")}
		>
			<SheetBody className="px-3 pt-3 pb-6">
				<p className="px-3 pb-2 text-muted-foreground text-sm leading-snug">
					{t(HELP)}
				</p>
				<CustomiseList roomy />
			</SheetBody>
		</BottomSheet>
	);
}
