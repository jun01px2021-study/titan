interface UpdatesPageCopy {
	/** Under the page's title. */
	description: string;
	/** For search results and share cards. */
	seo: string;
	title: string;
}

/** The two lists the hub draws (#1962): the updates and the blog. */
export const UPDATES_PAGES: Readonly<
	Record<"blog" | "updates", UpdatesPageCopy>
> = {
	blog: {
		description: "Posts from the Titan team, newest first.",
		seo: "The titan.tf blog: posts and articles from the team behind the Titan Team Fortress 2 servers, newest first. Follow it by RSS.",
		title: "Blog",
	},
	updates: {
		description: "What is new on Titan, newest first.",
		seo: "What is new on the Titan Team Fortress 2 servers and on titan.tf: new features, fixes and promos, newest first. Filter by label or year, or follow by RSS.",
		title: "Updates",
	},
};
