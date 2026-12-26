import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { TrailerVideo } from "./trailer-video";

test("the served page asks for neither the film nor its still", () => {
	const html = renderToStaticMarkup(
		<TrailerVideo
			className="aspect-video"
			labelledBy="title"
			large="/film-1080p.mp4"
			poster="/still.jpg"
			small="/film-720p.mp4"
		/>
	);
	expect(html).toContain('preload="none"');
	expect(html).not.toContain("still.jpg");
	// The player has its size without them, so nothing moves when they come.
	expect(html).toContain('width="1920"');
	expect(html).toContain('height="1080"');
});
