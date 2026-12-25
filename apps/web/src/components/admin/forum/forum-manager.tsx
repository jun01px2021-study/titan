"use client";

import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";

import {
	FORUM_ADMIN_PAGES,
	type ForumAdminTab,
} from "@/config/admin-tab-pages";
import { usePageTab } from "@/hooks/use-page-tab";

import { ListSkeleton } from "../content/parts";
import { FilterChips, type FilterOption } from "../kit/controls";
import { ThreadsView } from "./threads-view";

/*
 * Threads is the view staff open the page on; Replies and Categories are
 * chunks of their own (still rendered on the server when the address asks
 * for them), loaded when staff switch to them.
 */
const RepliesView = dynamic(
	() => import("./replies-view").then((m) => m.RepliesView),
	{ loading: () => <ListSkeleton /> }
);
const CategoriesView = dynamic(
	() => import("./categories-view").then((m) => m.CategoriesView),
	{ loading: () => <ListSkeleton /> }
);

const VIEWS: FilterOption<ForumAdminTab>[] = (
	Object.keys(FORUM_ADMIN_PAGES) as ForumAdminTab[]
).map((value) => ({ label: FORUM_ADMIN_PAGES[value].label, value }));

/**
 * Forum manager: threads, replies and categories. Each view has an address
 * and keeps its own filters there. Changing the view leaves the filters
 * behind, except the author, so a player's threads and replies are one click
 * apart.
 */
export function ForumManager({
	viewerId,
	canEditArchive,
	canManageCategories,
}: {
	viewerId: string;
	/** Admin and up: edit the archive age. */
	canEditArchive: boolean;
	/** Admin, or the role the owner chose (#498): edit the categories. */
	canManageCategories: boolean;
}) {
	const author = useSearchParams().get("author") ?? "";
	const [view, select] = usePageTab(FORUM_ADMIN_PAGES, "threads", "Admin");
	return (
		<>
			<FilterChips
				label="View"
				onChange={(next) => select(next, { author })}
				options={VIEWS}
				value={view}
			/>
			{view === "threads" ? (
				<ThreadsView canEditArchive={canEditArchive} viewerId={viewerId} />
			) : null}
			{view === "replies" ? <RepliesView viewerId={viewerId} /> : null}
			{view === "categories" ? (
				<CategoriesView canManage={canManageCategories} />
			) : null}
		</>
	);
}
