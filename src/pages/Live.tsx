import { useMemo, useState } from "react";
import { WideCard } from "../components/Cards.tsx";
import { Row } from "../components/Row.tsx";
import { useLibrary } from "../lib/library.tsx";
import { href } from "../lib/router.ts";
import { cleanCategory, fold, groupBy } from "../lib/format.ts";
import type { LiveStream } from "../lib/xc.ts";
import { Loading } from "./Loading.tsx";
import { IconSearch } from "../components/icons.tsx";

const PER_ROW = 30;
const MAX_GRID = 400;

type LiveCat = { id: string; name: string; channels: LiveStream[] };

function hueOf(text: string): number {
  return [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
}

/** Channel logo that disappears instead of showing a broken image. */
function Logo(props: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return <img src={props.src} alt={props.alt} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

/** Category thumbnail built from its channels' logos: one big logo, or a 2×2 mosaic when there are enough. */
function CategoryThumb(props: { cat: LiveCat }) {
  // Affiliates of one network share a logo: keep distinct images so the mosaic doesn't repeat itself.
  const seen = new Set<string>();
  const logos = props.cat.channels
    .filter((c) => {
      if (!c.icon || seen.has(c.icon)) return false;
      seen.add(c.icon);
      return true;
    })
    .slice(0, 4);
  const hue = hueOf(props.cat.name);
  const style = { background: `linear-gradient(135deg, hsl(${hue} 55% 30%), hsl(${(hue + 40) % 360} 60% 14%))` };
  if (logos.length === 0) {
    return (
      <div className="live-thumb initials" style={style}>
        <span>{props.cat.name.slice(0, 2).toUpperCase()}</span>
      </div>
    );
  }
  const mosaic = logos.length >= 4;
  return (
    <div className={`live-thumb ${mosaic ? "mosaic" : "single"}`} style={style}>
      {(mosaic ? logos : logos.slice(0, 1)).map((c) => (
        <div key={c.id} className="live-thumb-cell">
          <Logo src={c.icon} alt={c.name} />
        </div>
      ))}
    </div>
  );
}

function CategoryTile(props: { cat: LiveCat }) {
  const n = props.cat.channels.length;
  return (
    <a className="live-tile" href={href({ name: "live", cat: props.cat.id })} title={props.cat.name}>
      <CategoryThumb cat={props.cat} />
      <strong>{props.cat.name}</strong>
      <span>
        {n.toLocaleString("pt-BR")} {n === 1 ? "canal" : "canais"}
      </span>
    </a>
  );
}

export function Live(props: { cat?: string }) {
  const { catalog, catalogError, play } = useLibrary();
  const [query, setQuery] = useState("");

  const cats = useMemo<LiveCat[]>(() => {
    if (!catalog) return [];
    const byCat = groupBy(catalog.live, (c) => c.categoryId);
    return catalog.liveCats
      .map((c) => ({ id: c.id, name: cleanCategory(c.name), channels: byCat.get(c.id) ?? [] }))
      .filter((c) => c.channels.length > 0);
  }, [catalog]);

  const active = props.cat ? cats.find((c) => c.id === props.cat) : undefined;

  const results = useMemo(() => {
    const q = fold(query.trim());
    const base = active ? active.channels : (catalog?.live ?? []);
    if (!q) return base;
    return base.filter((c) => fold(c.name).includes(q));
  }, [catalog, active, query]);

  if (catalogError) return <Loading error={catalogError} />;
  if (!catalog) return <Loading />;

  const playFrom = (list: LiveStream[], index: number) =>
    play({ items: list.map((x) => ({ kind: "live", id: x.id, ext: "m3u8", title: x.name, image: x.icon })), index });

  const channelCard = (list: LiveStream[]) => (c: LiveStream, i: number) => (
    <WideCard key={c.id} title={c.name} image={c.icon} live contain onClick={() => playFrom(list, i)} />
  );

  const search = (
    <label className="search-inline">
      <IconSearch width={18} height={18} />
      <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={active ? `Filtrar em ${active.name}` : "Buscar canal"} />
    </label>
  );

  const grid =
    results.length === 0 ? (
      <p className="empty">Nenhum canal encontrado.</p>
    ) : (
      <div className="grid wide">{results.slice(0, MAX_GRID).map(channelCard(results))}</div>
    );

  /* ---------- single category: chips + grid ---------- */
  if (props.cat) {
    return (
      <main className="page live-page">
        <div className="catalog-head">
          <div>
            <a className="crumb" href={href({ name: "live" })}>
              Ao vivo
            </a>
            <h1>{active?.name ?? "Categoria"}</h1>
          </div>
          <span className="count">{(active?.channels.length ?? 0).toLocaleString("pt-BR")} canais</span>
        </div>
        <nav className="genre-bar" aria-label="Categorias">
          <a className="genre-chip" href={href({ name: "live" })}>
            Todos
          </a>
          {cats.map((c) => (
            <a key={c.id} className={`genre-chip ${c.id === props.cat ? "on" : ""}`} href={href({ name: "live", cat: c.id })}>
              {c.name}
              <span>{c.channels.length}</span>
            </a>
          ))}
        </nav>
        {search}
        {grid}
      </main>
    );
  }

  /* ---------- landing: category tiles + one shelf per category ---------- */
  return (
    <main className="page live-page">
      <div className="live-head">
        <h1 className="catalog-title">Ao vivo</h1>
        {search}
      </div>

      {query.trim() ? (
        grid
      ) : (
        <>
          <Row title="Categorias" variant="tile">
            {cats.map((c) => (
              <CategoryTile key={c.id} cat={c} />
            ))}
          </Row>
          {cats.map((cat) => (
            <Row
              key={cat.id}
              title={cat.name}
              variant="wide"
              moreHref={href({ name: "live", cat: cat.id })}
              moreLabel={`Ver todos (${cat.channels.length})`}
            >
              {cat.channels.slice(0, PER_ROW).map(channelCard(cat.channels))}
            </Row>
          ))}
        </>
      )}
    </main>
  );
}
