"use client";

import { hasRole } from "@hype/auth/role-rank";
import { buttonVariants } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import Link from "next/link";

import { StaffPage } from "../kit/surface";
import { useUrlFilters } from "../kit/use-url-filters";
import { POST_FILTER_DEFAULTS } from "./post-filters";
import { PostsList } from "./posts-list";

/** Staff console: the blog posts. Mods read the list, admins and up act. */
export function BlogManager({ role }: { role: string }) {
	const [filters, setFilters] = useUrlFilters(POST_FILTER_DEFAULTS);
	const canManage = hasRole(role, "admin");
	const action = canManage ? (
		<Link className={buttonVariants()} href="/blog/new">
			<PlusIcon aria-hidden /> New blog post
		</Link>
	) : null;
	return (
		<StaffPage
			actions={action}
			description="The longer stories. What is new on Titan goes in Updates."
			title="Blog"
		>
			<PostsList
				canManage={canManage}
				filters={filters}
				newAction={action}
				setFilters={setFilters}
			/>
		</StaffPage>
	);
}
