"use client";

import Script from "next/script";
import { useState } from "react";
import { SITE } from "@/lib/site";

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

/** Official Instagram embeds for posts the owner picks in the admin. Loaded on request, since embeds set third-party cookies. */
export function InstagramFeed({ posts }: { posts: string[] }) {
  const [load, setLoad] = useState(false);
  return (
    <div>
      {posts.length === 0 ? (
        <p className="max-w-md text-ink-soft">
          Recipes, new batches and what&rsquo;s cooking in our kitchen are on Instagram.
        </p>
      ) : !load ? (
        <div className="rounded-2xl bg-white/60 p-6">
          <p className="max-w-md text-ink-soft">Showing these posts loads content from Instagram, which may set its own cookies.</p>
          <button type="button" className="btn btn-ghost mt-4" onClick={() => setLoad(true)}>
            Show Instagram posts
          </button>
        </div>
      ) : (
        <>
          <div className="grid items-start gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.slice(0, 6).map((url) => (
              <blockquote key={url} className="instagram-media !m-0 !min-w-0 !max-w-full" data-instgrm-permalink={url} data-instgrm-version="14">
                <a href={url} target="_blank" rel="noopener noreferrer">
                  View this post on Instagram
                </a>
              </blockquote>
            ))}
          </div>
          <Script src="https://www.instagram.com/embed.js" strategy="lazyOnload" onLoad={() => window.instgrm?.Embeds.process()} />
        </>
      )}
      <a href={SITE.instagram} target="_blank" rel="noopener noreferrer" className="btn btn-primary mt-8">
        Follow Us on Instagram
      </a>
    </div>
  );
}
