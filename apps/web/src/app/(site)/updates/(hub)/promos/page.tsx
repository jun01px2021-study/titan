import {
	type HubPageProps,
	hubMetadata,
	UpdatesHub,
} from "@/components/updates/hub-page";

export const generateMetadata = (props: HubPageProps) =>
	hubMetadata(props, "promo");

export default function PromosPage({ searchParams }: HubPageProps) {
	return <UpdatesHub searchParams={searchParams} type="promo" />;
}
