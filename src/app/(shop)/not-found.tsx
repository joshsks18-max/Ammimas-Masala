import Link from "next/link";

export default function NotFound() {
  return (
    <div className="container" style={{ padding: "64px 18px", maxWidth: 640 }}>
      <h1>We couldn&apos;t find that page</h1>
      <p>It may have moved. Our full menu is just a tap away.</p>
      <Link href="/menu" className="btn btn-primary">Browse the menu</Link>
    </div>
  );
}
