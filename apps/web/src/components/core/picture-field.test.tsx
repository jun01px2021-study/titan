// The picture field with uploads off (no media storage set up) and on: off, it
// is the link box alone and works as a plain address field.
import { describe, expect, test } from "bun:test";
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { PictureField } from "@/components/core/picture-field";
import { mediaUploadStatusQuery } from "@/lib/media-upload";

const LINK = "https://example.com/banner.png";
const { animatedBytes, perDay, perHour, stillBytes } = MEDIA_UPLOAD_LIMITS;

/** The field as first shown; `enabled` undefined: the server's answer is not there. */
function render(enabled: boolean | undefined) {
	const client = new QueryClient();
	if (enabled !== undefined) {
		client.setQueryData(mediaUploadStatusQuery.queryKey, {
			enabled,
			limits: { animatedBytes, perDay, perHour, stillBytes },
		});
	}
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<PictureField id="banner" onChange={() => undefined} value={LINK} />
		</QueryClientProvider>
	);
}

describe("PictureField", () => {
	test("uploads off, or not known: the link box, no upload control", () => {
		for (const enabled of [false, undefined]) {
			const html = render(enabled);
			expect(html).toContain(`value="${LINK}"`);
			expect(html).toContain('id="banner"');
			expect(html).not.toContain("Upload");
			expect(html).not.toContain('type="file"');
		}
	});

	test("uploads on: the link box and the upload button", () => {
		const html = render(true);
		expect(html).toContain(`value="${LINK}"`);
		expect(html).toContain("Upload");
		expect(html).toContain('type="file"');
	});
});
