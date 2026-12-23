import { outpostSeo } from "@/config/outpost-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(outpostSeo("mine"));

/** The Outpost itself is drawn by the layout, so it stays between its pages. */
export default function OutpostMinePage() {
	return null;
}
