import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, true);

export default function BlogPage({ searchParams }: HubPageProps) {
	return <UpdatesHub blog searchParams={searchParams} />;
}
