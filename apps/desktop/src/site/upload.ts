// A picture upload of the website's components (#2034): its form crosses to
// Rust as bytes (src-tauri/src/site_upload.rs), which sends it to titan.tf as
// the launcher's account.
import {
	MEDIA_UPLOAD_ATTEMPT_FIELD,
	MEDIA_UPLOAD_FIELD,
	MEDIA_UPLOADS_PATH,
} from "@hype/contracts/media-uploads";

import { isTauri } from "../lib/tauri";
import type { SiteAnswer } from "./answer";

export const isUpload = (path: string, method: string) =>
	path === MEDIA_UPLOADS_PATH && method === "POST";

export async function sendUpload(
	form: FormData,
	idempotencyKey: string | null
): Promise<SiteAnswer> {
	const picture = form.get(MEDIA_UPLOAD_FIELD);
	const attempt = form.get(MEDIA_UPLOAD_ATTEMPT_FIELD);
	if (!(picture instanceof Blob) || typeof attempt !== "string") {
		throw new TypeError("This is not a picture upload.");
	}
	if (isTauri()) {
		const { invoke } = await import("@tauri-apps/api/core");
		return invoke<SiteAnswer>("site_upload", await picture.arrayBuffer(), {
			headers: {
				"upload-attempt": attempt,
				"upload-key": idempotencyKey ?? "",
			},
		});
	}
	if (import.meta.env.DEV) {
		const { mockUpload } = await import("./mock-api");
		return mockUpload(picture);
	}
	throw new Error("Titan Launcher runs only in its app window.");
}
