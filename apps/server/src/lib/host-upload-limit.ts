// The body limit of the route that takes files for a game server's machine
// (titantf/titan#666). The limits in app.ts are for fixed paths; this route
// has the id of the server in its path.
import {
	HOST_UPLOAD_BODY_BYTES,
	HOST_UPLOAD_PATH_RE,
} from "@hype/contracts/staff-server-hosts";
import { bodyLimit } from "hono/body-limit";

import { errorBody } from "./errors";

export const isHostUpload = (path: string): boolean =>
	HOST_UPLOAD_PATH_RE.test(path);

export const hostUploadLimit = bodyLimit({
	maxSize: HOST_UPLOAD_BODY_BYTES,
	onError: (c) =>
		c.json(errorBody("PAYLOAD_TOO_LARGE", "Request body too large"), 413),
});
