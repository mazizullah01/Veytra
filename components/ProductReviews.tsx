"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useAuth } from "@/lib/store";
import { adminFetch } from "@/lib/admin-client";

interface Review {
  id: string;
  rating: number;
  body: string;
  created_at: string;
  author?: string | null;
  avatar?: string | null;
}

type Sort = "recent" | "high" | "low";

function displayName(author?: string | null) {
  const name = author?.trim();
  if (!name) return "Customer";
  const parts = name.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}

function initials(label: string) {
  const parts = label.replace(".", "").split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "C") + (parts[1]?.[0] ?? "")).toUpperCase();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function reviewDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
}

function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="reviews-stars" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((step) => (
        <StarGlyph key={step} filled={value >= step - 0.25} size={size} />
      ))}
    </span>
  );
}

function StarGlyph({ filled = false, size = 16 }: { filled?: boolean; size?: number }) {
  return (
    <svg className={filled ? "reviews-glyph is-on" : "reviews-glyph"} width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path
        d="m10 1.8 2.2 4.7 5.1.6-3.8 3.5.9 5.1L10 13.2 5.6 15.7l.9-5.1L2.7 7.1l5.1-.6L10 1.8Z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function ProductReviews({ productId }: { productId: string }) {
  const { user } = useAuth();
  const sortId = useId();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sort, setSort] = useState<Sort>("recent");

  const load = () => {
    void fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { reviews?: Review[] }) => {
        if (data.reviews) setReviews(data.reviews);
      })
      .catch(() => setError("Unable to load reviews."));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const summary = useMemo(() => {
    const counts = [0, 0, 0, 0, 0];
    let total = 0;
    for (const review of reviews) {
      const score = Math.min(5, Math.max(1, review.rating));
      counts[score - 1] += 1;
      total += score;
    }
    const count = reviews.length;
    return {
      count,
      average: count ? total / count : 0,
      bars: [5, 4, 3, 2, 1].map((score) => ({
        score,
        count: counts[score - 1],
        percent: count ? Math.round((counts[score - 1] / count) * 100) : 0,
      })),
    };
  }, [reviews]);

  const visible = useMemo(() => {
    const next = [...reviews];
    if (sort === "high") next.sort((a, b) => b.rating - a.rating || +new Date(b.created_at) - +new Date(a.created_at));
    else if (sort === "low") next.sort((a, b) => a.rating - b.rating || +new Date(b.created_at) - +new Date(a.created_at));
    else next.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
    return next;
  }, [reviews, sort]);

  const submit = async () => {
    if (!user) {
      setError("Sign in to leave a review.");
      return;
    }
    if (rating < 1) {
      setError("Choose a rating.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await adminFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({ productId, rating, body }),
      });
      setBody("");
      setRating(0);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save review.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="section reviews">
      <div className="container">
        <header className="reviews__head">
          <h2>Reviews</h2>
          <p>Honest customer feedback used for product health diagnosis.</p>
        </header>

        <div className="reviews__layout">
          <div className="reviews__main">
          <article className="reviews-summary">
            <div className="reviews-summary__score">
              <strong>
                {summary.average.toFixed(1)}
                <span>/5</span>
              </strong>
              <Stars value={summary.average} size={18} />
              <p>{summary.count === 1 ? "1 review" : `${summary.count} reviews`}</p>
            </div>
            <ul className="reviews-bars">
              {summary.bars.map((bar) => (
                <li key={bar.score}>
                  <span>{bar.score}</span>
                  <StarGlyph filled size={12} />
                  <span className="reviews-bars__track">
                    <span style={{ width: `${bar.percent}%` }} />
                  </span>
                  <span className="reviews-bars__pct">{bar.percent}%</span>
                </li>
              ))}
            </ul>
          </article>

        <div className="reviews__list-head">
          <h3>Customer Reviews ({summary.count})</h3>
          <label htmlFor={sortId}>
            <span className="sr-only">Sort reviews</span>
            <select id={sortId} value={sort} onChange={(event) => setSort(event.target.value as Sort)}>
              <option value="recent">Most Recent</option>
              <option value="high">Highest rated</option>
              <option value="low">Lowest rated</option>
            </select>
          </label>
        </div>

        {visible.length === 0 ? (
          <p className="reviews__empty">No reviews yet.</p>
        ) : (
          <ul className="reviews-list">
            {visible.map((review) => {
              const name = displayName(review.author);
              const date = reviewDate(review.created_at);
              return (
                <li key={review.id}>
                  <span className="reviews-list__avatar" aria-hidden="true">
                    {review.avatar ? (
                      // Reviewer photos are optional profile URLs, not catalog images.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={review.avatar} alt="" />
                    ) : (
                      initials(name)
                    )}
                  </span>
                  <div>
                    <div className="reviews-list__meta">
                      <strong>{name}</strong>
                      <Stars value={review.rating} size={14} />
                      <time dateTime={review.created_at}>{date}</time>
                    </div>
                    <p>{review.body || "No written review."}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
          </div>

          <form
            className="reviews-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <h3>Write a review</h3>
            <p>Share your thoughts. Your feedback helps other shoppers make confident choices.</p>
            <fieldset>
              <legend>
                Rating <span aria-hidden="true">*</span>
              </legend>
              <div className="reviews-picker" role="radiogroup" aria-label="Rating">
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} star${value === 1 ? "" : "s"}`}
                    className={value <= rating ? "is-on" : undefined}
                    onClick={() => setRating((current) => (current === value ? 0 : value))}
                  >
                    <StarGlyph filled={value <= rating} size={20} />
                  </button>
                ))}
              </div>
            </fieldset>
            <label>
              <span>
                Review <span aria-hidden="true">*</span>
              </span>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                maxLength={2000}
                rows={5}
                required
                placeholder="Tell us about the fit, fabric, quality, or delivery..."
              />
            </label>
            {error && (
              <p className="field__error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="reviews-form__submit" disabled={busy}>
              {busy ? "Saving…" : "Submit review"}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
