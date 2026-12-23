import { feedMetadata } from "@/components/forum/feed-metadata";
import { ForumListPage } from "@/components/forum/forum-list-page";

export const metadata = feedMetadata("subscribed");

export default function SubscribedThreadsPage() {
	return <ForumListPage feed="subscribed" />;
}
