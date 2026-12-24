/**
 * Compute a deterministic content hash for duplicate detection.
 * Uses SHA-256 via Web Crypto when available, and samples head/mid/tail chunks
 * for very large files (> 24 MB) to stay responsive on budget mobile devices.
 */
export async function computeFileHash(blob: Blob): Promise<string> {
  const MAX_FULL_HASH = 24 * 1024 * 1024;
  let buffer: ArrayBuffer;

  if (blob.size <= MAX_FULL_HASH) {
    buffer = await blob.arrayBuffer();
  } else {
    const chunk = 512 * 1024;
    const mid = Math.floor(blob.size / 2) - Math.floor(chunk / 2);
    const parts = await Promise.all([
      blob.slice(0, chunk).arrayBuffer(),
      blob.slice(mid, mid + chunk).arrayBuffer(),
      blob.slice(Math.max(0, blob.size - chunk)).arrayBuffer(),
    ]);
    const sizeBytes = new Float64Array([blob.size]).buffer;
    const total = parts.reduce((acc, p) => acc + p.byteLength, sizeBytes.byteLength);
    const merged = new Uint8Array(total);
    let offset = 0;
    merged.set(new Uint8Array(sizeBytes), offset);
    offset += sizeBytes.byteLength;
    for (const p of parts) {
      merged.set(new Uint8Array(p), offset);
      offset += p.byteLength;
    }
    buffer = merged.buffer;
  }

  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    try {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // Fall through to JS hash
    }
  }

  // Deterministic fallback hash (non-crypto) for insecure contexts
  const bytes = new Uint8Array(buffer);
  let h1 = 0xdeadbeef ^ bytes.length;
  let h2 = 0x41c6ce57 ^ bytes.length;
  const step = bytes.length > 200_000 ? Math.floor(bytes.length / 200_000) : 1;
  for (let i = 0; i < bytes.length; i += step) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb-${blob.size.toString(16)}-${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}
