// The rows of each element's right-click menu (issue #568), as pure builders:
// the page passes what the row knows and the commands it already runs, so a
// menu never does anything its row's own buttons don't.
import {
	ArrowDownIcon,
	ArrowLeftRightIcon,
	ArrowUpIcon,
	CopyIcon,
	DownloadIcon,
	EyeOffIcon,
	FolderIcon,
	InfoIcon,
	PencilIcon,
	PowerIcon,
	RefreshCwIcon,
	SaveIcon,
	ShieldCheckIcon,
	SlidersHorizontalIcon,
	Trash2Icon,
	UserIcon,
	WrenchIcon,
	XIcon,
} from "lucide-react";

import type { MenuEntry } from "./context-menu";
import { separator } from "./context-menu";
import { canFetchPack } from "./pack-target";
import type { PackView } from "./types";

export interface ChatMenuActions {
	copyText: () => void;
	/** Staff only. */
	delete?: () => void;
	/** Someone else's message: their titan.tf profile. */
	viewProfile?: () => void;
}

/**
 * A chat message: Copy text, View profile, and Delete for staff. Reply and
 * Copy link need chat features the API doesn't have (no replies, no message
 * pages), so they aren't offered.
 */
export function chatMenuItems(actions: ChatMenuActions): MenuEntry[] {
	const entries: MenuEntry[] = [
		{
			icon: CopyIcon,
			id: "copy-text",
			label: "Copy text",
			run: actions.copyText,
		},
	];
	if (actions.viewProfile) {
		entries.push({
			icon: UserIcon,
			id: "profile",
			label: "View profile",
			run: actions.viewProfile,
		});
	}
	if (actions.delete) {
		entries.push(separator("staff"), {
			danger: true,
			icon: Trash2Icon,
			id: "delete",
			label: "Delete message",
			run: actions.delete,
		});
	}
	return entries;
}

export interface CustomMenuActions {
	/** Asks first, like the row's delete button. Absent for Titan packs (uninstalled from Downloads). */
	delete?: () => void;
	open: () => void;
	/** A GameBanana mod's own page. */
	page?: () => void;
	toggle: () => void;
	/** A GameBanana mod with a newer file. */
	update?: () => void;
}

/**
 * An entry of the Installations page: Enable or Disable, Show in folder, for a
 * GameBanana mod its page and update, Delete.
 */
export function customMenuItems(
	entry: { enabled: boolean },
	actions: CustomMenuActions
): MenuEntry[] {
	const entries: MenuEntry[] = [
		{
			icon: PowerIcon,
			id: "toggle",
			label: entry.enabled ? "Disable" : "Enable",
			run: actions.toggle,
		},
		{
			icon: FolderIcon,
			id: "open",
			label: "Show in folder",
			run: actions.open,
		},
	];
	if (actions.page) {
		entries.push({
			icon: InfoIcon,
			id: "page",
			label: "Open its page",
			run: actions.page,
		});
	}
	if (actions.update) {
		entries.push({
			icon: RefreshCwIcon,
			id: "update",
			label: "Update",
			run: actions.update,
		});
	}
	if (actions.delete) {
		entries.push(separator("delete"), {
			danger: true,
			icon: Trash2Icon,
			id: "delete",
			keys: { key: "Delete" },
			label: "Delete",
			run: actions.delete,
		});
	}
	return entries;
}

export interface HudMenuActions {
	/** Asks first. */
	delete: () => void;
	/** Only for one made in the launcher's builder. */
	edit?: () => void;
	open: () => void;
	/** Absent for a parked one. */
	park?: () => void;
	save: () => void;
	/** Absent for the only one in use. */
	use?: () => void;
}

/** A HUD on the HUDs page: the same steps as its buttons. */
export function hudMenuItems(actions: HudMenuActions): MenuEntry[] {
	const entries: MenuEntry[] = [
		{ icon: SaveIcon, id: "save", label: "Save as file", run: actions.save },
		{
			icon: FolderIcon,
			id: "open",
			label: "Show in folder",
			run: actions.open,
		},
	];
	if (actions.edit) {
		entries.unshift({
			icon: PencilIcon,
			id: "edit",
			label: "Edit in builder",
			run: actions.edit,
		});
	}
	if (actions.use) {
		entries.unshift({
			icon: ArrowLeftRightIcon,
			id: "use",
			label: "Use this",
			run: actions.use,
		});
	}
	if (actions.park) {
		entries.push({
			icon: PowerIcon,
			id: "park",
			label: "Turn off",
			run: actions.park,
		});
	}
	entries.push(separator("delete"), {
		danger: true,
		icon: Trash2Icon,
		id: "delete",
		keys: { key: "Delete" },
		label: "Delete",
		run: actions.delete,
	});
	return entries;
}

export interface PackMenuActions {
	cancel: () => void;
	install: () => void;
	openFolder: () => void;
	/** Downloads the files that are missing or damaged. */
	repair: () => void;
	turnOn: () => void;
	/** Asks first, like the pack's uninstall button. */
	uninstall: () => void;
	verify: () => void;
}

export interface PackMenuState {
	/** An install, update or verify is running for this pack. */
	running: boolean;
	tf2Found: boolean;
}

/**
 * A content pack (components/pack-row.tsx). Running: only Cancel. Otherwise
 * Install or Update when the server has a newer build, Turn on when it is
 * turned off, Verify files when it
 * is installed and the server can be reached, Open folder, Uninstall.
 */
export function packMenuItems(
	pack: Pick<PackView, "local" | "remote" | "status"> &
		Partial<Pick<PackView, "target">>,
	actions: PackMenuActions,
	state: PackMenuState
): MenuEntry[] {
	if (state.running) {
		return [
			{ icon: XIcon, id: "cancel", label: "Cancel", run: actions.cancel },
		];
	}
	const installed = pack.local !== null;
	const canFetch = canFetchPack(pack, state.tf2Found);
	const outdated = pack.status === "outdated";
	const entries: MenuEntry[] = [];
	if (canFetch && pack.status !== "installed" && pack.status !== "disabled") {
		entries.push({
			icon: outdated ? RefreshCwIcon : DownloadIcon,
			id: "install",
			label: outdated ? "Update" : "Install",
			run: actions.install,
		});
	}
	if (pack.status === "disabled") {
		entries.push({
			icon: PowerIcon,
			id: "turn-on",
			label: "Turn on",
			run: actions.turnOn,
		});
	}
	if (installed) {
		if (canFetch) {
			entries.push({
				icon: ShieldCheckIcon,
				id: "verify",
				label: "Verify files",
				run: actions.verify,
			});
			entries.push({
				icon: WrenchIcon,
				id: "repair",
				label: "Repair",
				run: actions.repair,
			});
		}
		entries.push(
			{
				icon: FolderIcon,
				id: "open",
				label: "Open folder",
				run: actions.openFolder,
			},
			separator("uninstall"),
			{
				danger: true,
				icon: Trash2Icon,
				id: "uninstall",
				keys: { key: "Delete" },
				label: "Uninstall",
				run: actions.uninstall,
			}
		);
	}
	return entries;
}

export interface NavMenuActions {
	customise: () => void;
	hide: () => void;
	move: (delta: -1 | 1) => void;
}

/**
 * A sidebar item: Hide, Move up, Move down, Customise sidebar. Rows that
 * can't be used now are greyed out rather than left out, so the rows are
 * always in the same place. `at` is its place among the `count` items shown.
 */
export function navMenuItems(
	item: { at: number; count: number; locked: boolean },
	actions: NavMenuActions
): MenuEntry[] {
	return [
		{
			disabled: item.locked,
			icon: EyeOffIcon,
			id: "hide",
			label: "Hide",
			run: actions.hide,
		},
		{
			disabled: item.at <= 0,
			icon: ArrowUpIcon,
			id: "up",
			keys: { alt: true, key: "ArrowUp" },
			label: "Move up",
			run: () => actions.move(-1),
		},
		{
			disabled: item.at >= item.count - 1,
			icon: ArrowDownIcon,
			id: "down",
			keys: { alt: true, key: "ArrowDown" },
			label: "Move down",
			run: () => actions.move(1),
		},
		separator("customise"),
		{
			icon: SlidersHorizontalIcon,
			id: "customise",
			label: "Customise sidebar",
			run: actions.customise,
		},
	];
}
