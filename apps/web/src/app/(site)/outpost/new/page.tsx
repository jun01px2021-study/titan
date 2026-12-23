import { outpostSeo } from "@/config/outpost-pages";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata(outpostSeo("post"));

/** The Outpost itself is drawn by the layout, so it stays between its pages. */
export default function OutpostPostPage() {
	return null;
}
