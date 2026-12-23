"use client";

import { isBountyHeadType } from "@hype/contracts/bounty-head-item";
import { plainText, shownName } from "@hype/contracts/colour-codes";
import { isKeepsakeItemType } from "@hype/contracts/item-schema";
import { styledName } from "@hype/contracts/item-styles";
import { unusualName } from "@hype/contracts/unusual-effects";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useMutation } from "@tanstack/react-query";
import {
	HeartIcon,
	HeartOffIcon,
	PackageOpenIcon,
	ShirtIcon,
	Trash2Icon,
	WandIcon,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { HeadFacts } from "@/components/bounty-heads/head-facts";
import { ChemistryInventoryLink } from "@/components/chemistry/inventory-link";
import { creditsToastIcon } from "@/components/core/credits-toast";
import { CreditsIcon } from "@/components/core/currency-icon";
import { HoldButton } from "@/components/core/micro/hold-button";
import { Credits } from "@/components/core/num";
import {
	type RevealOptions,
	useBrandReveal,
} from "@/components/items/brand-cards/brand-card-reveal";
import { ItemDetailsBlock, WeaponStats } from "@/components/items/item-details";
import { TypeExplanation } from "@/components/items/item-type-info";
import { OwnershipLine } from "@/components/items/ownership-line";
import { ItemPlaceLinks } from "@/components/items/places/item-place-links";
import { asPresent } from "@/components/items/present";
import { LazyItemPreview } from "@/components/items/preview/lazy-item-preview";
import {
	CopyCommandButton,
	PreviewToggle,
} from "@/components/items/preview/preview-actions";
import { fromItemDef } from "@/components/items/preview/preview-from";
import { SoundPackNote } from "@/components/items/preview/sound-pack-note";
import { useItemPreview } from "@/components/items/preview/use-item-preview";
import { ShareInventoryButton } from "@/components/items/share/share-inventory";
import { UnusualEffectLine } from "@/components/items/unusual-look";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { StylePicker } from "@/components/styles/style-picker";
import { isToolItem, ToolPanels } from "@/components/tool-items/tool-panels";
import { useFlags } from "@/hooks/use-flags";
import { api } from "@/lib/api-client";
import { formatCredits } from "@/lib/format";
import { toast } from "@/lib/toast";
import { OpenManyPanel } from "./chest-kinds";
import { previewCommand, qualityColor } from "./constants";
import { EquipPanel } from "./equip-panel";
import { GiftWrapPanel } from "./gift-wrap";
import { toastError, useInvalidateInventory } from "./hooks";
import { InspectBadges } from "./inspect-badges";
import { InspectPicture } from "./inspect-picture";
import { ItemEffectPanel, useOwnedItemText } from "./item-text-editor";
import { ListOnMarket } from "./list-on-market";
import { medalInspect } from "./medal-inspect-lazy";
import { redeemReveal } from "./redeem-reveal";
import { SiteLookButton } from "./site-look-link";
import type { FragmentOpenResult, InspectResult, InventoryRow } from "./types";
import { useInspect } from "./use-inspect";
import { useKindOpening } from "./use-kind-opening";

/**
 * The buttons sit side by side and wrap, on phones too: one below the other
 * (the footer's own phone layout) they covered most of the window (#1473).
 */
const ACTION_ROWS = "flex-row flex-wrap justify-start gap-2 sm:justify-start";

type ActionKind = "sell" | "delete" | "use" | "open-fragment" | "favourite";
type Actions = NonNullable<InspectResult["actions"]>;

/** Opening the chest in the window, or several of its kind. */
type ChestActions = Pick<ReturnType<typeof useKindOpening>, "busy" | "open">;

/** Run an owner action and return the toast message. */
async function runAction(
	kind: ActionKind,
	item: InventoryRow
): Promise<{ message: string; credits?: boolean }> {
	const name = unusualName(
		item.unusual,
		`${item.quality} ${plainText(item.name)}`
	);
	const base = `/api/inventory/items/${item.id}`;
	if (kind === "sell") {
		const { payout } = await api.post<{ payout: number }>(`${base}/sell`);
		return {
			credits: true,
			message: `${name} was successfully sold for ${formatCredits(payout)}.`,
		};
	}
	if (kind === "delete") {
		await api.delete(base);
		return { message: `${name} was deleted.` };
	}
	if (kind === "use") {
		const { message } = await api.post<{ message: string }>(`${base}/use`);
		return { message };
	}
	if (kind === "open-fragment") {
		// The server names what the fragment gave in `message`.
		const { message } = await api.post<FragmentOpenResult>(
			"/api/inventory/fragments/open",
			{ id: item.id }
		);
		return { message };
	}
	await api.post(`${base}/favourite`, { favourite: !item.favourite });
	return { message: item.favourite ? "Unfavourited" : "Favourited" };
}

/** load_inventory_item.php: inspect modal with owner actions. */
export function InspectDialog({
	id,
	onOpenChange,
}: {
	id: string | null;
	onOpenChange: (open: boolean) => void;
}) {
	const { data } = useInspect(id);
	const close = () => onOpenChange(false);
	// Both live here, not in the dialog body, so they outlast it closing.
	const brandReveal = useBrandReveal();
	const chests = useKindOpening(close);

	return (
		<>
			{brandReveal.layer}
			{chests.layer}
			<Dialog
				onOpenChange={(open) => (open ? null : close())}
				open={Boolean(id)}
			>
				<DialogContent className="sm:max-w-lg">
					{data ? (
						<InspectBody
							actions={data.actions}
							chests={chests}
							details={data.details}
							item={asPresent(data.item)}
							onDone={close}
							onRedeemed={brandReveal.reveal}
							owner={data.owner}
							ownership={data.ownership}
						/>
					) : (
						<div className="space-y-3">
							<DialogTitle className="sr-only">Loading item</DialogTitle>
							<Skeleton className="h-6 w-2/3" />
							<Skeleton className="mx-auto size-40" />
							<Skeleton className="h-4 w-full" />
						</div>
					)}
				</DialogContent>
			</Dialog>
		</>
	);
}

/** The window's content (exported for its test). */
export function InspectBody({
	item,
	actions,
	chests,
	details,
	onDone,
	onRedeemed,
	owner,
	ownership,
}: {
	item: InventoryRow;
	actions: InspectResult["actions"];
	/** Opens the chest, or several of its kind. */
	chests?: ChestActions;
	/** What the copy is and what can be done with it (#1651). */
	details?: InspectResult["details"];
	onDone: () => void;
	onRedeemed?: (reveal: RevealOptions) => void;
	/** Whose item it is: a medal opens with their levels. */
	owner?: InspectResult["owner"];
	/** How many of the item they have and ever had (#1666). */
	ownership?: InspectResult["ownership"];
}) {
	const [equipping, setEquipping] = useState(false);
	// No opening for a player under 18.
	const { minor } = useFlags();
	const openable = !minor && actions?.primary === "open" ? chests : undefined;
	// Preview shows the item's in-game preview in place of its picture; an
	// owned blank text item previews its owner's own text.
	const [previewing, setPreviewing] = useState(false);
	const ownText = useOwnedItemText(item, Boolean(actions));
	const preview = useItemPreview(
		fromItemDef({ ...item, function: ownText.fn })
	);
	const shown = previewing && preview.kind !== "none";
	const previewToggle =
		preview.kind === "none" ? null : (
			<PreviewToggle onToggle={() => setPreviewing((on) => !on)} open={shown} />
		);
	const medalButton = medalInspect(item, owner, onDone);
	return (
		<>
			<DialogHeader>
				<DialogTitle style={{ color: qualityColor(item.quality) }}>
					{unusualName(item.unusual, item.quality)}{" "}
					<ColouredText text={styledName(shownName(item), item.styles)} />
				</DialogTitle>
				<UnusualEffectLine unusual={item.unusual} />
				<DialogDescription className="flex flex-wrap gap-1.5">
					<InspectBadges item={item} />
				</DialogDescription>
			</DialogHeader>
			<WeaponStats place="window" weapon={details?.weapon} />
			{shown ? (
				// The phone drawer is a flex column: a preview that hides its overflow
				// would shrink to a strip there.
				<div className="min-w-0 shrink-0">
					<LazyItemPreview item={preview.item} />
				</div>
			) : (
				<InspectPicture item={item} />
			)}
			<OwnershipLine ownership={ownership} />
			<ItemDetailsBlock details={details} place="window" wear={item.wear} />
			{item.head ? <HeadFacts head={item.head} /> : null}
			{item.description ? (
				<p className="whitespace-pre-line text-muted-foreground text-sm">
					{item.description}
				</p>
			) : null}
			<SoundPackNote item={preview.item} />
			<TypeExplanation text={item.typeExplanation} />
			<ItemPlaceLinks
				copy={item.id}
				itemId={item.itemId}
				name={item.name}
				onDone={onDone}
				place="window"
				quality={item.quality}
				serial={item.serial}
			/>
			<ShareInventoryButton item={item} />
			{actions ? <ChemistryInventoryLink item={item} onDone={onDone} /> : null}
			<ItemEffectPanel item={item} owned={Boolean(actions)} />
			<ToolPanels item={item} onDone={onDone} owned={Boolean(actions)} />
			<StylePicker item={item} owned={Boolean(actions)} />
			{actions ? <GiftWrapPanel item={item} onDone={onDone} /> : null}
			{actions && equipping ? (
				<EquipPanel
					copyId={item.id}
					framed
					itemId={item.itemId}
					onDone={onDone}
					slots={actions.equipSlots}
				/>
			) : null}
			{openable && !item.wrap ? (
				<OpenManyPanel
					busy={openable.busy}
					itemId={item.itemId}
					onOpen={(count) => openable.open(item, count)}
				/>
			) : null}
			{actions && !item.wrap ? (
				<ActionBar
					actions={actions}
					chests={openable}
					equipping={equipping}
					item={item}
					medalButton={medalButton}
					onDone={onDone}
					onRedeemed={onRedeemed}
					onToggleEquip={() => setEquipping((v) => !v)}
					previewToggle={previewToggle}
				/>
			) : null}
			{!actions && (medalButton || previewToggle) ? (
				<DialogFooter className={ACTION_ROWS}>
					{medalButton}
					{previewToggle}
				</DialogFooter>
			) : null}
		</>
	);
}

function PrimaryAction({
	primary,
	pending,
	onOpenChest,
	run,
}: {
	primary: Actions["primary"];
	pending: boolean;
	/** Absent when chests cannot be opened (a player under 18). */
	onOpenChest?: () => void;
	run: (kind: ActionKind) => void;
}) {
	if (primary === "open") {
		return onOpenChest ? (
			<Button busy={pending} onClick={onOpenChest} size="sm">
				<PackageOpenIcon />
				Open chest
			</Button>
		) : null;
	}
	if (primary === "open-fragment") {
		return (
			<Button busy={pending} onClick={() => run("open-fragment")} size="sm">
				<PackageOpenIcon />
				Open fragment
			</Button>
		);
	}
	if (primary === "use") {
		return (
			<Button busy={pending} onClick={() => run("use")} size="sm">
				<WandIcon />
				Use item
			</Button>
		);
	}
	if (primary === "in-game") {
		return (
			<Button disabled size="sm" variant="secondary">
				Only usable in-game
			</Button>
		);
	}
	return null;
}

function ActionBar({
	item,
	actions,
	chests,
	equipping,
	medalButton,
	onToggleEquip,
	onDone,
	onRedeemed,
	previewToggle,
}: {
	item: InventoryRow;
	actions: Actions;
	chests?: ChestActions;
	equipping: boolean;
	/** Inspect, on a medal. */
	medalButton: ReactNode;
	onToggleEquip: () => void;
	onDone: () => void;
	onRedeemed?: (reveal: RevealOptions) => void;
	/** The Preview button, when the item gets a preview. */
	previewToggle: ReactNode;
}) {
	const invalidate = useInvalidateInventory();
	const [confirmDelete, setConfirmDelete] = useState(false);
	const action = useMutation({
		mutationFn: (kind: ActionKind) => runAction(kind, item),
		onError: toastError,
		onSuccess: ({ credits, message }, kind) => {
			const reveal = kind === "use" ? redeemReveal(item, message) : null;
			if (reveal && onRedeemed) {
				onRedeemed(reveal);
			} else {
				toast.success(
					message,
					credits ? { icon: creditsToastIcon } : undefined
				);
			}
			onDone();
			invalidate();
		},
	});
	const protectedItem = item.favourite;
	// A trophy (#52): nothing sells it, so it has no selling buttons at all.
	const trophy = isBountyHeadType(item.type);

	return (
		<DialogFooter className={ACTION_ROWS}>
			{medalButton}
			{protectedItem || trophy ? null : (
				<>
					{/* Selling to the shop is instant and final: hold to confirm. */}
					{actions.sellable ? (
						<HoldButton
							disabled={action.isPending}
							onConfirm={() => action.mutate("sell")}
							size="sm"
							variant="outline"
						>
							Hold to sell for <CreditsIcon className="size-3.5 scale-100" />
							<Credits cents={actions.sellPrice} /> (60%)
						</HoldButton>
					) : (
						<Button disabled size="sm" variant="outline">
							Cannot be sold to the shop
						</Button>
					)}
					{actions.marketLocked ? null : (
						<ListOnMarket id={item.id} onDone={onDone} />
					)}
				</>
			)}
			<PrimaryAction
				onOpenChest={chests && (() => chests.open(item, 1))}
				pending={action.isPending || Boolean(chests?.busy)}
				// A Paint Can or Title Resizer is used from its card above.
				primary={isToolItem(item) ? null : actions.primary}
				run={(kind) => action.mutate(kind)}
			/>
			{actions.equipSlots.length ? (
				<Button
					onClick={onToggleEquip}
					size="sm"
					variant={equipping ? "secondary" : "outline"}
				>
					<ShirtIcon />
					Equip
				</Button>
			) : null}
			<SiteLookButton item={item} />
			{previewToggle}
			{actions.preview ? (
				<CopyCommandButton command={previewCommand(item)} />
			) : null}
			<Button
				busy={action.isPending}
				onClick={() => action.mutate("favourite")}
				size="icon-sm"
				title={item.favourite ? "Unfavourite item" : "Favourite item"}
				variant="ghost"
			>
				{item.favourite ? <HeartOffIcon /> : <HeartIcon />}
			</Button>
			{protectedItem || isKeepsakeItemType(item.type) ? null : (
				<Button
					busy={action.isPending}
					onClick={() => setConfirmDelete(true)}
					size="icon-sm"
					title="Delete item"
					variant="destructive"
				>
					<Trash2Icon />
				</Button>
			)}
			<AlertDialog onOpenChange={setConfirmDelete} open={confirmDelete}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Delete this item?</AlertDialogTitle>
						<AlertDialogDescription>
							{unusualName(item.unusual, item.quality)}{" "}
							<ColouredText text={shownName(item)} /> will be permanently
							removed from your inventory.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => {
								setConfirmDelete(false);
								action.mutate("delete");
							}}
							variant="destructive"
						>
							Delete
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</DialogFooter>
	);
}
