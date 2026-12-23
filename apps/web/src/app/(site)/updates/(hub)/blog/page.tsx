import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, "blog");

export default function BlogPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} type="blog" />;
}
