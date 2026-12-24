// The id of a player's repost of a post (#789), made from the two ids. The
// same press twice, two tabs or a retry all write the same row, so a player
// has one repost per post whatever happens in between.
import { createHash } from "node:crypto";
import { mongoose } from "@hype/db";

type Id = string | mongoose.Types.ObjectId;

export const repostIdOf = (userId: Id, postId: Id): mongoose.Types.ObjectId =>
	new mongoose.Types.ObjectId(
		createHash("sha256")
			.update(`repost:${String(userId)}:${String(postId)}`)
			.digest("hex")
			.slice(0, 24)
	);
