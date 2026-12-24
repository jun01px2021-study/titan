import { docsUrl } from "@/components/core/docs-link";
import { HELP_ARTICLES } from "@/lib/help-articles";

/**
 * The most asked questions on the support page, by topic. Each is an answer
 * in the docs, named by its number in lib/help-articles.ts.
 */
const TOPICS: { numbers: number[]; page: string; title: string }[] = [
	{
		numbers: [1, 101, 22, 112],
		page: "getting-started",
		title: "Getting started",
	},
	{
		numbers: [103, 105, 106, 108],
		page: "getting-started/account",
		title: "Account",
	},
	{
		numbers: [27, 28, 11, 120],
		page: "help/troubleshooting",
		title: "Troubleshooting",
	},
	{ numbers: [31, 123, 122, 126], page: "progression", title: "Progression" },
	{
		numbers: [132, 8, 10, 171],
		page: "economy",
		title: "Gems, credits and coins",
	},
	{
		numbers: [140, 142, 141, 19],
		page: "economy/buying",
		title: "Payments and Titan+",
	},
	{
		numbers: [148, 159, 156, 158],
		page: "economy/market",
		title: "Market and trading",
	},
	{ numbers: [172, 174, 176, 173], page: "casino", title: "Arcade" },
	{
		numbers: [205, 208, 209, 204],
		page: "help/reporting",
		title: "Reports",
	},
	{ numbers: [13, 212, 220, 210], page: "help/bans", title: "Bans" },
];

const BY_NUMBER = new Map(
	HELP_ARTICLES.map((article) => [article.number, article])
);

export const HELP_TOPICS = TOPICS.map(({ numbers, page, title }) => ({
	href: docsUrl(page),
	questions: numbers.flatMap((number) => BY_NUMBER.get(number) ?? []),
	title,
}));
