"use client";

// "Open N of this chest" (#1077): one row per kind the player holds, with
// its count from the server (every kind, not only the drawn page), and the
// same amount field in a chest's inspect window.
import { plainText, shownName } from "@hype/contracts/colour-codes";
import type { ChestKind } from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { PackageOpenIcon } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Num } from "@/components/core/num";
import { ItemPicture } from "@/components/items/item-picture";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { formatNumber } from "@/lib/format";
import { qualityTextColor } from "@/lib/name-color";
import { toast } from "@/lib/toast";
import { kindAmount } from "./open-chests";
import { useChestList } from "./use-chest-list";

/**
 * The chests of each rarity are all called "Chest", so their rarity goes
 * before the name.
 */
export const chestLabel = (
	chest: Pick<ChestKind, "function" | "name" | "quality">
): string => {
	const name = shownName(chest);
	return plainText(name) === "Chest" ? `${chest.quality} ${name}` : name;
};

/** How many of one kind to open: a number (one when left empty), or all. */
function KindAmount({
	kind,
	busy,
	className,
	onOpen,
}: {
	kind: ChestKind;
	busy: boolean;
	className?: string;
	onOpen: (count: number) => void;
}) {
	const [amount, setAmount] = useState("");

	function submit(event: FormEvent) {
		event.preventDefault();
		const n = kindAmount(amount, kind);
		if (typeof n === "string") {
			toast.error(n);
			return;
		}
		onOpen(n);
		setAmount("");
	}

	return (
		<form
			className={cn("flex items-center gap-2", className)}
			onSubmit={submit}
		>
			{kind.count > 1 ? (
				<>
					<Input
						aria-label={`How many ${plainText(chestLabel(kind))} to open`}
						className="w-20 flex-1 sm:flex-none"
						inputMode="numeric"
						onChange={(e) => setAmount(e.target.value)}
						placeholder="1"
						value={amount}
					/>
					<Button
						onClick={() => setAmount(String(kind.count))}
						size="sm"
						type="button"
						variant="ghost"
					>
						All {formatNumber(kind.count)}
					</Button>
				</>
			) : null}
			<Button busy={busy} size="sm" type="submit" variant="secondary">
				<PackageOpenIcon />
				Open
			</Button>
		</form>
	);
}

/** Every kind of chest the player holds, each openable N at a time. */
export function ChestKinds({
	kinds,
	busy,
	onOpen,
}: {
	kinds: ChestKind[];
	busy: boolean;
	onOpen: (kind: ChestKind, count: number) => void;
}) {
	if (kinds.length === 0) {
		return null;
	}
	return (
		<section aria-label="Open by kind">
			<ul className="divide-y rounded-xl bg-card">
				{kinds.map((kind) => (
					<li
						className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2"
						key={kind.itemId}
					>
						<div className="size-10 shrink-0">
							<ItemPicture
								alt={plainText(chestLabel(kind))}
								count={kind.count}
								item={kind}
							/>
						</div>
						<div className="min-w-0 flex-1">
							<p
								className="truncate font-medium text-sm"
								style={{ color: qualityTextColor(kind.quality) }}
							>
								<ColouredText text={chestLabel(kind)} />
							</p>
							<p className="text-muted-foreground text-xs">
								<Num value={kind.count} /> owned
							</p>
						</div>
						<KindAmount
							busy={busy}
							// On a phone the amount gets its own line, the name the first.
							className={kind.count > 1 ? "max-sm:w-full" : "max-sm:ml-auto"}
							kind={kind}
							onOpen={(count) => onOpen(kind, count)}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}

/**
 * In a chest's inspect window, for a player who holds more of the same kind:
 * open several of them at once.
 */
export function OpenManyPanel({
	itemId,
	busy,
	onOpen,
}: {
	itemId: string;
	busy: boolean;
	onOpen: (count: number) => void;
}) {
	const kind = useChestList().kinds.find((k) => k.itemId === itemId);
	if (!kind || kind.count < 2) {
		return null;
	}
	return (
		<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2">
			<p className="text-sm">
				You have <Num value={kind.count} /> of this chest
			</p>
			<KindAmount busy={busy} kind={kind} onOpen={onOpen} />
		</div>
	);
}
