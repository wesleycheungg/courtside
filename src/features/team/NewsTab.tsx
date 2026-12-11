import { timeAgo } from '../../lib/date';
import type { NewsItem } from '../../data/types';

export function NewsTab({ items, now }: { items: NewsItem[]; now: number }) {
  return (
    <section className="panel">
      <h2 className="panel__title">News</h2>
      <ul className="news">
        {items.map((item) => (
          <li className="news__item" key={item.id}>
            <a
              className="news__link"
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
            >
              <div className="news__text">
                <p className="news__headline">{item.headline}</p>
                <p className="news__meta">
                  {item.category ? (
                    <span className="news__category">{item.category}</span>
                  ) : null}
                  <span>{timeAgo(item.publishedAt, now)}</span>
                </p>
              </div>
              {item.thumbnailUrl ? (
                <img
                  className="news__thumb"
                  src={item.thumbnailUrl}
                  alt=""
                  loading="lazy"
                  width="96"
                  height="64"
                />
              ) : null}
              {/* The link leaves the app, and that should not be a surprise. */}
              <span className="visually-hidden"> (opens on ESPN)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
