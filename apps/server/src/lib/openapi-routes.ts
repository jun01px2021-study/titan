// The API's own description: the OpenAPI document of every route and the page
// that shows it.
import type { Hono } from "hono";

import { type AppEnv, cacheFor } from "./http";
import { API_INFO, apiDocsHtml, generateOpenApi } from "./openapi";
import { describe } from "./route-meta";

/** Adds both to the app; the document is made on its first read. */
export function apiDescriptionRoutes(app: Hono<AppEnv>): void {
	let spec: ReturnType<typeof generateOpenApi> | null = null;
	app.get(
		"/api/openapi.json",
		describe({ summary: "This API as an OpenAPI document" }),
		(c) => {
			spec ??= generateOpenApi(app, API_INFO);
			cacheFor(c, 300);
			return c.json(spec);
		}
	);
	app.get(
		"/api/docs",
		describe({ contentType: "text/html", summary: "The API reference page" }),
		(c) => {
			cacheFor(c, 300);
			return c.html(apiDocsHtml("/api/openapi.json"));
		}
	);
}
