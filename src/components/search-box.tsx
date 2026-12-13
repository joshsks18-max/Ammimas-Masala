export function SearchBox({ q = "" }: { q?: string }) {
  return (
    <form action="/search" role="search" className="flex max-w-md gap-2">
      <label htmlFor="site-search" className="sr-only">Search products</label>
      <input id="site-search" name="q" type="search" defaultValue={q} placeholder="Ghee, podi, paste…" className="field" maxLength={60} />
      <button className="btn btn-secondary">Search</button>
    </form>
  );
}
