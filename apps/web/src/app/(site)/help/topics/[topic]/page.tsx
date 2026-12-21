import type { HelpTopic } from "@hype/contracts/support";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Num } from "@/components/core/num";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { ArticleList } from "@/components/support/article-list";
import { HelpSearch } from "@/components/support/help-search";
import { load } from "@/components/support/server-api";
import { SupportTabs } from "@/components/support/support-tabs";
import { pageMetadata } from "@/lib/seo";
import { firstText, listOf } from "@/lib/seo-schema-content";

const TOPIC = /^(?:[a-f0-9]{24}|my|general|all)$/i;

interface Props {
	params: Promise<{ topic: string }>;
	searchParams: Promise<{ q?: string }>;
}

/**
 * The topic, for metadata and page alike (apiGet shares the read per
 * render). A malformed or unknown topic → notFound(); "my" signed out is
 * not ok (401) and shows the sign-in prompt.
 */
async function loadTopic(props: Props) {
	const [{ topic }, { q }] = await Promise.all([
		props.params,
		props.searchParams,
	]);
	if (!TOPIC.test(topic)) {
		notFound();
	}
	const res = await load<HelpTopic>(`/api/support/help/topics/${topic}`, {
		q: q?.slice(0, 100) || undefined,
	});
	if (!res.ok && res.status === 404) {
		notFound();
	}
	return { res, topic: topic.toLowerCase() };
}

/** Article titles named in a topic's description when it has none of its own. */
const NAMED_ARTICLES = 3;

export async function generateMetadata(props: Props): Promise<Metadata> {
	const { res, topic } = await loadTopic(props);
	const path = `/help/topics/${topic}`;
	if (!res.ok) {
		return pageMetadata({
			description: "The help articles you wrote for the titan.tf Help Center.",
			noindex: true,
			path,
			title: "Your articles · Help Center",
		});
	}
	const { data } = res;
	const titles = data.articles.slice(0, NAMED_ARTICLES).map((a) => a.title);
	return pageMetadata({
		description: firstText(
			data.topic.description,
			titles.length > 0
				? `${data.topic.name} in the titan.tf Help Center: ${listOf(titles)}.`
				: null,
			`${data.topic.name} in the titan.tf Help Center.`
		),
		// A player's own list and search results stay out of search.
		noindex: topic === "my" || Boolean(data.search),
		path,
		title: `${data.topic.name} · Help Center`,
	});
}

function emptyCopy(
	search: string | null | undefined,
	topic: string
): { title: string; text: string } {
	if (search) {
		return {
			text: "Try fewer or shorter words, or search every topic.",
			title: `No articles match “${search}”`,
		};
	}
	if (topic === "my") {
		return {
			text: "Share what you know: staff review each article before it goes live.",
			title: "You haven't written an article",
		};
	}
	return {
		text: "Search the whole help center, or open a ticket and staff will answer you.",
		title: "No articles in this topic",
	};
}

/** No articles: what to try next (write one on "my", else open a ticket). */
function TopicEmpty({
	search,
	topic,
}: {
	search: string | null | undefined;
	topic: string;
}) {
	const copy = emptyCopy(search, topic);
	return (
		<Empty className="rounded-2xl bg-card">
			<EmptyHeader>
				<EmptyTitle>{copy.title}</EmptyTitle>
				<EmptyDescription>{copy.text}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent className="flex-row flex-wrap justify-center gap-2">
				{topic === "my" ? (
					<Button nativeButton={false} render={<Link href="/help/new" />}>
						Write an article
					</Button>
				) : (
					<Button
						nativeButton={false}
						render={<Link href="/tickets/new" />}
						variant="outline"
					>
						Open a ticket
					</Button>
				)}
			</EmptyContent>
		</Empty>
	);
}

export default async function HelpTopicPage(props: Props) {
	const { res, topic } = await loadTopic(props);
	const back = (
		<BackLink className="mb-3" href="/help">
			Help Center
		</BackLink>
	);
	if (!res.ok) {
		return (
			<PageContainer>
				<SupportTabs />
				{back}
				<SignInRequired description="Sign in with Steam to see your articles." />
			</PageContainer>
		);
	}
	const { data } = res;
	const searching = Boolean(data.search);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Help Center", path: "/help" },
					{ name: data.topic.name, path: `/help/topics/${topic}` },
				])}
			/>
			<SupportTabs />
			{back}
			<PageHeader
				description={
					searching ? (
						<span className="inline-flex flex-wrap items-center gap-2">
							<Num value={data.total} />{" "}
							{data.total === 1 ? "result" : "results"} ({data.elapsedSeconds}{" "}
							seconds)
							{topic === "all" ? null : (
								<Badge variant="secondary">{data.topic.name}</Badge>
							)}
						</span>
					) : (
						data.topic.description
					)
				}
				title={searching ? "Search results" : data.topic.name}
			/>
			<div className="mb-6 max-w-2xl">
				<HelpSearch
					defaultValue={data.search ?? ""}
					placeholder={
						topic === "all" ? undefined : `Search in ${data.topic.name}`
					}
					scope={topic}
				/>
			</div>
			{data.articles.length === 0 ? (
				<TopicEmpty search={data.search} topic={topic} />
			) : (
				<ArticleList
					articles={data.articles}
					showCategory={topic === "my" || topic === "all"}
				/>
			)}
		</PageContainer>
	);
}
