import { Prose } from "@/components/site/prose";
import { youtubeEmbedUrl, youtubeIdOfLink } from "@/lib/video-embeds";

/**
 * The YouTube video a submission credits as its source, played by YouTube's
 * own player. Nothing for any other link. The site never downloads a video
 * from YouTube: its terms do not allow that.
 */
export function SourceVideo({ link }: { link: string }) {
	const id = youtubeIdOfLink(link);
	// The id is 11 letters, digits, dashes or underscores: safe in the markup.
	return id ? (
		<Prose
			html={`<p class="embed"><iframe src="${youtubeEmbedUrl(id)}"></iframe></p>`}
		/>
	) : null;
}
