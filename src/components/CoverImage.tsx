import { memo, useEffect, useState } from 'react';
import { getThumbnailBlob } from '../db/database';
import type { BookRecord } from '../types';
import { formatLabel, getCoverPalette } from '../utils/format';

// Bounded ObjectURL cache so library thumbnails stay instant without leaking RAM
const urlCache = new Map<string, string>();
const MAX_CACHE = 80;

function setCachedUrl(id: string, url: string) {
  if (urlCache.has(id)) {
    urlCache.delete(id);
  } else if (urlCache.size >= MAX_CACHE) {
    const oldestKey = urlCache.keys().next().value;
    if (oldestKey) {
      const oldestUrl = urlCache.get(oldestKey);
      if (oldestUrl) URL.revokeObjectURL(oldestUrl);
      urlCache.delete(oldestKey);
    }
  }
  urlCache.set(id, url);
}

export function evictCoverCache(id: string) {
  const url = urlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    urlCache.delete(id);
  }
}

export function clearCoverCache() {
  for (const url of urlCache.values()) {
    URL.revokeObjectURL(url);
  }
  urlCache.clear();
}

interface CoverImageProps {
  book: BookRecord;
  className?: string;
  compact?: boolean;
}

export const CoverImage = memo(function CoverImage({
  book,
  className = '',
  compact = false,
}: CoverImageProps) {
  const [src, setSrc] = useState<string | null>(() =>
    book.hasCover ? urlCache.get(book.id) ?? null : null
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!book.hasCover) {
      setSrc(null);
      return;
    }
    const cached = urlCache.get(book.id);
    if (cached) {
      setSrc(cached);
      return;
    }
    let alive = true;
    getThumbnailBlob(book.id)
      .then((blob) => {
        if (!alive) return;
        if (!blob || blob.size === 0) {
          setSrc(null);
          return;
        }
        const url = URL.createObjectURL(blob);
        setCachedUrl(book.id, url);
        setSrc(url);
      })
      .catch(() => {
        if (alive) setSrc(null);
      });
    return () => {
      alive = false;
    };
  }, [book.id, book.hasCover]);

  const palette = getCoverPalette(book.paletteSeed);

  if (src && !failed) {
    return (
      <div
        className={`relative aspect-[2/3] w-full overflow-hidden rounded-lg cover-frame ${className}`}
      >
        <img
          src={src}
          alt={book.title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover block"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-[2/3] w-full overflow-hidden rounded-lg cover-frame flex flex-col justify-between ${
        compact ? 'p-2' : 'p-3'
      } ${className}`}
      style={{
        backgroundImage: `linear-gradient(155deg, ${palette.from} 0%, ${palette.to} 100%)`,
        color: palette.ink,
      }}
      aria-hidden="true"
    >
      <div
        className="w-6 h-[1.5px] opacity-80"
        style={{ backgroundColor: palette.accent }}
      />
      <div className="my-auto py-1">
        <div
          className={`font-book font-semibold leading-tight break-words ${
            compact ? 'text-[10px] line-clamp-3' : 'text-[13px] line-clamp-4'
          }`}
        >
          {book.title}
        </div>
        {!compact && book.author && (
          <div
            className="mt-1.5 text-[10px] leading-snug line-clamp-2 opacity-75"
            style={{ color: palette.ink }}
          >
            {book.author}
          </div>
        )}
      </div>
      <div
        className={`text-[9px] tracking-wider opacity-65 ${compact ? 'hidden' : 'block'}`}
        style={{ color: palette.accent }}
      >
        {formatLabel(book.format)}
      </div>
    </div>
  );
});
