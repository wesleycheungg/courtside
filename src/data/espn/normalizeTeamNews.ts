/**
 * ESPN team news -> NewsItem[].
 *
 * The category shown is ESPN's `type` — Preview, Recap, Story — rather than
 * anything from `categories[]`, which is mostly the word "NBA" repeated and
 * tells a reader nothing they did not know from being on a team page.
 */

import type { NewsItem } from '../types';
import type { EspnNews, EspnNewsImage } from './espnSchemas';

/**
 * A photograph if there is one, otherwise whatever there is.
 *
 * Images arrive in kinds. `header` is a real photograph; `stitcher` is a
 * generated matchup graphic, which ESPN lists first on previews and recaps.
 * The graphic is a reasonable thumbnail for a fixture, so it is a fallback
 * rather than a rejection — but a photograph wins where both exist.
 */
export function pickThumbnail(images: EspnNewsImage[] | undefined): string | undefined {
  const photo = images?.find((image) => image.type === 'header');
  return photo?.url ?? images?.[0]?.url;
}

export function normalizeEspnTeamNews(payload: EspnNews): NewsItem[] {
  return payload.articles.flatMap((article) => {
    const url = article.links?.web?.href;
    // An article we cannot open is not a news item, it is a dead row.
    if (!url) return [];

    const published = new Date(article.published);
    if (Number.isNaN(published.getTime())) return [];

    const thumbnailUrl = pickThumbnail(article.images);
    const category = article.type?.trim();

    return [
      {
        // A number here, unlike every other id ESPN sends.
        id: String(article.id),
        headline: article.headline,
        ...(category ? { category } : {}),
        // Normalized to a full instant: the source omits milliseconds, and
        // the domain schema asks for something Date can round-trip.
        publishedAt: published.toISOString(),
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
        url,
      },
    ];
  });
}
