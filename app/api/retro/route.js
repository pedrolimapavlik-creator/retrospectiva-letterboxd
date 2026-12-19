import { XMLParser } from "fast-xml-parser";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const top = (map, n = 5) =>
  Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n).map(([name, count]) => ({ name, count }));
const fail = (error, status) => Response.json({ error }, { status });

// Corre tarefas em pequenos grupos para não exceder os limites do TMDB
async function pool(items, size, fn) {
  for (let i = 0; i < items.length; i += size) await Promise.all(items.slice(i, i + size).map(fn));
}

async function enrich(films, key) {
  const info = {};
  const detailsCache = {};
  const unique = [...new Map(films.map((f) => [f.key, f])).values()];
  await pool(unique, 15, async (f) => {
    try {
      let id = f.tmdb;
      if (!id) {
        const q = encodeURIComponent(f.name);
        let r = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${key}&query=${q}${f.year ? `&year=${f.year}` : ""}`);
        let d = await r.json();
        if (!d.results?.length && f.year) {
          r = await fetch(`https://api.themoviedb.org/3/search/movie?api_key=${key}&query=${q}`);
          d = await r.json();
        }
        id = d.results?.[0]?.id;
      }
      if (!id) return;
      if (!detailsCache[id]) {
        const r = await fetch(`https://api.themoviedb.org/3/movie/${id}?api_key=${key}&language=pt-PT&append_to_response=credits`);
        if (!r.ok) return;
        const d = await r.json();
        detailsCache[id] = {
          runtime: d.runtime || 0,
          genres: (d.genres || []).map((g) => g.name),
          directors: (d.credits?.crew || []).filter((c) => c.job === "Director").map((c) => c.name),
        };
      }
      info[f.key] = detailsCache[id];
    } catch {}
  });
  return info;
}

function buildStats(user, year, films, info, hasKey, source) {
  let minutes = 0;
  const genres = {}, directors = {}, perDay = {}, months = Array(12).fill(0), weekdays = Array(7).fill(0);
  for (const f of films) {
    const t = info[f.key];
    if (t) {
      minutes += t.runtime;
      t.genres.forEach((g) => (genres[g] = (genres[g] || 0) + 1));
      t.directors.forEach((d) => (directors[d] = (directors[d] || 0) + 1));
    }
    perDay[f.date] = (perDay[f.date] || 0) + 1;
    months[Number(f.date.slice(5, 7)) - 1]++;
    weekdays[new Date(f.date + "T12:00:00").getDay()]++;
  }
  const rated = films.filter((f) => f.rating > 0);
  const marathon = Object.entries(perDay).sort((a, b) => b[1] - a[1])[0];
  const seen = new Set();
  const best = [...rated].sort((a, b) => b.rating - a.rating)
    .filter((f) => !seen.has(f.name) && seen.add(f.name)).slice(0, 5);
  return {
    user, year, source,
    total: films.length,
    rewatches: films.filter((f) => f.rewatch).length,
    avgRating: rated.length ? rated.reduce((a, f) => a + f.rating, 0) / rated.length : 0,
    hours: hasKey ? Math.round(minutes / 60) : null,
    genres: top(genres), directors: top(directors), months, weekdays,
    marathon: marathon && marathon[1] > 1 ? { date: marathon[0], count: marathon[1] } : null,
    best, tmdbOn: hasKey,
  };
}

const keyOf = (f) => (f.tmdb ? `t${f.tmdb}` : `${f.name}|${f.year}`);

// Opção 1: pelo username (feed RSS público)
export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const user = (searchParams.get("user") || "").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  const year = searchParams.get("year") || String(new Date().getFullYear());
  if (!user) return fail("Escreve um nome de utilizador.", 400);

  let xml;
  try {
    const res = await fetch(`https://letterboxd.com/${user}/rss/`, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; RetrospectivaApp/1.0)" },
      cache: "no-store",
    });
    if (res.status === 404) return fail("Não encontrei esse utilizador. Confirma o nome.", 404);
    if (!res.ok) return fail("O Letterboxd recusou o pedido. Tenta daqui a pouco ou carrega o ficheiro da exportação.", 502);
    xml = await res.text();
  } catch {
    return fail("Não consegui ligar ao Letterboxd.", 502);
  }

  const items = arr(new XMLParser({ ignoreAttributes: true }).parse(xml)?.rss?.channel?.item);
  const films = items
    .filter((i) => i["letterboxd:filmTitle"] && i["letterboxd:watchedDate"])
    .map((i) => {
      const f = {
        name: String(i["letterboxd:filmTitle"]),
        year: Number(i["letterboxd:filmYear"]) || 0,
        rating: Number(i["letterboxd:memberRating"]) || 0,
        rewatch: String(i["letterboxd:rewatch"]).toLowerCase() === "yes",
        date: String(i["letterboxd:watchedDate"]).slice(0, 10),
        tmdb: i["tmdb:movieId"] ? Number(i["tmdb:movieId"]) : null,
      };
      f.key = keyOf(f);
      return f;
    })
    .filter((f) => f.date.startsWith(year));

  if (!films.length)
    return fail(`Não há filmes vistos em ${year} no feed público de ${user}. O feed só mostra as últimas ~50 entradas. Para o ano completo, carrega o ficheiro da exportação.`, 404);

  const key = process.env.TMDB_API_KEY;
  const info = key ? await enrich(films, key) : {};
  return Response.json(buildStats(user, year, films, info, Boolean(key), "rss"));
}

// Opção 2: ficheiro da exportação (o browser envia os filmes já lidos)
export async function POST(req) {
  let body;
  try { body = await req.json(); } catch { return fail("Pedido inválido.", 400); }
  const year = String(body.year || new Date().getFullYear());
  const films = arr(body.films).slice(0, 1500).map((r) => {
    const f = {
      name: String(r.name || "").slice(0, 200),
      year: Number(r.year) || 0,
      rating: Number(r.rating) || 0,
      rewatch: Boolean(r.rewatch),
      date: String(r.date || "").slice(0, 10),
      tmdb: null,
    };
    f.key = keyOf(f);
    return f;
  }).filter((f) => f.name && f.date.startsWith(year));

  if (!films.length) return fail(`O ficheiro não tem filmes vistos em ${year}.`, 404);

  const key = process.env.TMDB_API_KEY;
  const info = key ? await enrich(films, key) : {};
  return Response.json(buildStats("exportação", year, films, info, Boolean(key), "csv"));
}
