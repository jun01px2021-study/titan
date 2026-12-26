"use client";

import type { PetEggStock } from "@hype/contracts/pets/api";
import {
	EggIcon,
	type LucideIcon,
	PackageOpenIcon,
	ShirtIcon,
} from "lucide-react";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type ReactNode, useState } from "react";

import { useChestList } from "@/components/inventory/use-chest-list";
import { useOwnPets } from "@/components/pets/pet-api";
import { usePetsShown } from "@/components/pets/use-pets-shown";
import { useFlags } from "@/hooks/use-flags";
import { useT } from "@/i18n/provider";
import { formatNumber } from "@/lib/format";

const HatchDialog = dynamic(
	() => import("@/components/pets/hatch-dialog").then((m) => m.HatchDialog),
	{ ssr: false }
);

/** Where chests and eggs are opened. */
const CHESTS = "/inventory?category=Chest";
const TILE =
	"flex min-h-16 min-w-0 flex-1 select-none flex-col items-center justify-center gap-1.5 rounded-xl bg-foreground/[0.06] px-1.5 py-2.5 text-center font-medium text-xs outline-none transition-colors hover:bg-foreground/[0.1] focus-visible:ring-2 focus-visible:ring-ring";

function TileWords({
	children,
	count,
	icon: Icon,
}: {
	children: ReactNode;
	count?: number;
	icon: LucideIcon;
}) {
	return (
		<>
			<span className="flex items-center gap-1.5">
				<Icon aria-hidden="true" className="size-5 text-muted-foreground" />
				{count === undefined ? null : (
					<span className="font-semibold text-sm tabular-nums">
						{formatNumber(count)}
					</span>
				)}
			</span>
			{children}
		</>
	);
}

const TileLoading = () => (
	<span
		aria-busy="true"
		className="min-h-16 flex-1 animate-pulse rounded-xl bg-foreground/[0.06]"
	/>
);

function EggsTile({ eggs }: { eggs: readonly PetEggStock[] }) {
	const t = useT();
	const [open, setOpen] = useState(false);
	const count = eggs.reduce((sum, { count: held }) => sum + held, 0);
	const [egg] = eggs;
	if (!egg || count === 0) {
		return null;
	}
	const words = (
		<TileWords count={count} icon={EggIcon}>
			{t("Hatch eggs")}
		</TileWords>
	);
	// Several kinds of eggs: the page where the player picks one.
	if (eggs.length > 1) {
		return (
			<Link className={TILE} href={CHESTS as Route}>
				{words}
			</Link>
		);
	}
	return (
		<>
			<button className={TILE} onClick={() => setOpen(true)} type="button">
				{words}
			</button>
			{open ? (
				<HatchDialog
					egg={{
						function: egg.item.function,
						id: egg.id,
						itemId: egg.item.itemId,
					}}
					onOpenChange={setOpen}
					open
				/>
			) : null}
		</>
	);
}

/** Chests and eggs to open, with how many, and the loadout. */
export function QuickShortcuts() {
	const t = useT();
	const { minor } = useFlags();
	const petsShown = usePetsShown() && !minor;
	const pets = useOwnPets(petsShown);
	const { query: chests, total } = useChestList(!minor);
	return (
		<nav aria-label={t("Shortcuts")} className="flex gap-2">
			{chests.isLoading ? <TileLoading /> : null}
			{!minor && total > 0 ? (
				<Link className={TILE} href={CHESTS as Route}>
					<TileWords count={total} icon={PackageOpenIcon}>
						{t("Open chests")}
					</TileWords>
				</Link>
			) : null}
			{petsShown && pets.data ? <EggsTile eggs={pets.data.eggs} /> : null}
			<Link className={TILE} href="/loadout">
				<TileWords icon={ShirtIcon}>{t("Loadout")}</TileWords>
			</Link>
		</nav>
	);
}
