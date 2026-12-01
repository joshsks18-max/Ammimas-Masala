import Image from "next/image";

/** Uses the owner's uploaded photo when present, otherwise the temporary 3D product render. */
export function productImageSrc(slug: string, imageId: string | null) {
  return imageId ? `/api/media/${imageId}` : `/renders/${slug}.webp`;
}

export function ProductImage({
  slug,
  name,
  imageId,
  sizes = "(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 90vw",
  priority,
  className,
}: {
  slug: string;
  name: string;
  imageId: string | null;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={productImageSrc(slug, imageId)}
      alt={imageId ? `${name} by Ammima's Masala` : `${name} jar with an explosion of spice, illustrative 3D render`}
      fill
      sizes={sizes}
      priority={priority}
      className={className ?? "object-cover"}
    />
  );
}
