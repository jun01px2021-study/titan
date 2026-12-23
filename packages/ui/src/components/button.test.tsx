import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { Button } from "./button";

describe("Button busy (#1533)", () => {
	test("locks the button while the save runs and says so", () => {
		const html = renderToStaticMarkup(<Button busy>Save</Button>);
		expect(html).toContain('aria-busy="true"');
		expect(html).toContain('aria-disabled="true"');
		expect(html).toContain("Save");
	});

	test("is an ordinary button when nothing runs", () => {
		const html = renderToStaticMarkup(<Button busy={false}>Save</Button>);
		expect(html).not.toContain('aria-disabled="true"');
		expect(html).toContain('data-slot="button"');
	});

	test("stays locked for another reason", () => {
		const html = renderToStaticMarkup(
			<Button busy={false} disabled>
				Save
			</Button>
		);
		expect(html).toContain('aria-disabled="true"');
	});

	test("a button that never saves carries no busy state", () => {
		expect(renderToStaticMarkup(<Button>Close</Button>)).not.toContain(
			"aria-busy"
		);
	});
});
