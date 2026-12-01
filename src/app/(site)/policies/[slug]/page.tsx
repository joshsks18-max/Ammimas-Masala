import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSettings } from "@/lib/settings";
import { POLICIES, SITE } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const p = POLICIES.find((x) => x.slug === slug);
  return { title: p?.title ?? "Policy", alternates: { canonical: `/policies/${slug}` } };
}

export default async function PolicyPage({ params }: Props) {
  const { slug } = await params;
  const policy = POLICIES.find((p) => p.slug === slug);
  if (!policy) notFound();
  const settings = await getSettings();
  const body = settings.policies[slug]?.trim();
  return (
    <article className="wrap max-w-3xl pb-24 pt-12 sm:pt-16">
      <h1 className="text-5xl sm:text-6xl">{policy.title}</h1>
      {body ? (
        <div className="prose-plain mt-10 whitespace-pre-line text-lg leading-[1.75] text-ink">{body}</div>
      ) : (
        <div className="mt-10 rounded-3xl bg-lavender-soft p-8">
          <p className="font-semibold">This policy is being finalised.</p>
          <p className="mt-2 text-ink-soft">
            For questions in the meantime, call {SITE.phone} or email {SITE.email}.
          </p>
        </div>
      )}
    </article>
  );
}
