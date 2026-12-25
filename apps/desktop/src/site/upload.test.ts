import { describe, expect, test } from "bun:test";

import { isUpload } from "./upload";

describe("isUpload", () => {
	test("is only the website's own picture upload", () => {
		expect(isUpload("/api/media/uploads", "POST")).toBe(true);
		expect(isUpload("/api/media/uploads", "DELETE")).toBe(false);
		expect(isUpload("/api/media/uploads/status", "POST")).toBe(false);
		expect(isUpload("/api/social/posts", "POST")).toBe(false);
	});
});
