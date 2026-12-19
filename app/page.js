"use client";
import { useState } from "react";
import JSZip from "jszip";

function parseCSV(t) {
  const out = []; let row = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cur); cur = ""; if (row.length > 1 || row[0]) out.push(row); row = [];
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  const h = out.shift().map((x) => x.trim());
  return out.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] || ""])));
}

const MES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];
const DIA = ["domingo","segunda","terça","quarta","quinta","sexta","sábado"];
const stars = (r) => "★".repeat(Math.floor(r)) + (r % 1 ? "½" : "");

function Bars({ list }) {
  const max = Math.max(...list.map((x) => x.count), 1);
  return list.map((x) => (
    <div className="row" key={x.name}>
      <span className="name">{x.name}</span>
      <span className="bar"><i style={{ width: `${(x.count / max) * 100}%` }} /></span>
      <span className="n">{x.count}</span>
    </div>
  ));
}

export default function Home() {
  const now = new Date().getFullYear();
  const [user, setUser] = useState("");
  const [year, setYear] = useState(now);
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function go(e) {
    e.preventDefault();
    setErr(""); setData(null); setLoading(true);
    try {
      const r = await fetch(`/api/retro?user=${encodeURIComponent(user)}&year=${year}`);
      const j = await r.json();
      if (!r.ok) setErr(j.error || "Algo correu mal."); else setData(j);
    } catch { setErr("Falhou a ligação ao servidor."); }
    setLoading(false);
  }

  async function onFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    setErr(""); setData(null); setLoading(true);
    try {
      let text;
      if (/\.zip$/i.test(file.name)) {
        const z = await JSZip.loadAsync(file);
        const f = Object.values(z.files).find((f) => /(^|\/)diary\.csv$/i.test(f.name));
        if (!f) throw new Error("Não encontrei o diary.csv dentro do ZIP.");
        text = await f.async("string");
      } else text = await file.text();
      const films = parseCSV(text).map((r) => ({
        name: r.Name, year: r.Year, rating: r.Rating, rewatch: /yes/i.test(r.Rewatch || ""),
        date: (r["Watched Date"] || r.Date || "").slice(0, 10),
      })).filter((f) => f.name && /^\d{4}-\d\d-\d\d$/.test(f.date));
      if (!films.length) throw new Error("O ficheiro não tem entradas com data. Usa o diary.csv.");
      const r = await fetch("/api/retro", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, films }),
      });
      const j = await r.json();
      if (!r.ok) setErr(j.error || "Algo correu mal."); else setData(j);
    } catch (x) { setErr(x.message || "Não consegui ler o ficheiro."); }
    setLoading(false);
    e.target.value = "";
  }

  const mm = data ? Math.max(...data.months, 1) : 1;
  const bd = data ? data.weekdays.indexOf(Math.max(...data.weekdays)) : 0;

  return (
    <main>
      <div className="dots"><i /><i /><i /></div>
      <h1>A tua retrospectiva de cinema</h1>
      <p className="lead">Escreve o teu utilizador do Letterboxd. O perfil e o diário têm de ser públicos.</p>
      <form onSubmit={go}>
        <input value={user} onChange={(e) => setUser(e.target.value)} placeholder="utilizador" autoCapitalize="none" />
        <select value={year} onChange={(e) => setYear(e.target.value)}>
          {[0,1,2,3,4].map((i) => <option key={i}>{now - i}</option>)}
        </select>
        <button disabled={loading}>{loading ? "A carregar…" : "Ver retrospectiva"}</button>
      </form>
      <p className="mute" style={{ marginBottom: 6 }}>Ou, para o ano completo, carrega o ZIP da exportação (Definições → Dados → Exportar):</p>
      <input type="file" accept=".zip,.csv" onChange={onFile} disabled={loading} />
      {err && <p className="err">{err}</p>}

      {data && (
        <>
          <div className="hero">
            <p className="mute" style={{ margin: 0 }}>{data.source === "csv" ? "A tua retrospectiva" : data.user}, {data.year}</p>
            <p className="big">{data.total}</p>
            <p className="mute" style={{ margin: 0 }}>
              filmes vistos{data.rewatches ? `, ${data.rewatches} revistos` : ""}.
            </p>
          </div>
          <div className="grid">
            {data.hours !== null && <div className="st"><b>{data.hours} h</b><span>passadas a ver filmes</span></div>}
            <div className="st"><b>{data.avgRating ? data.avgRating.toFixed(2).replace(".", ",") : "—"}</b><span>nota média em 5</span></div>
            <div className="st"><b>{MES[data.months.indexOf(Math.max(...data.months))]}</b><span>mês mais ativo</span></div>
            <div className="st"><b>{DIA[bd]}</b><span>dia favorito para cinema</span></div>
          </div>

          {data.genres.length > 0 && (<><h2>Géneros</h2><Bars list={data.genres} /></>)}
          {data.directors.length > 0 && (<><h2>Realizadores mais vistos</h2><Bars list={data.directors} /></>)}

          <h2>Mês a mês</h2>
          <div className="months">
            {data.months.map((v, i) => (
              <div key={i}>{v || ""}<i style={{ height: `${(v / mm) * 100}%` }} /></div>
            ))}
          </div>
          <div className="lab">{MES.map((m) => <span key={m}>{m}</span>)}</div>

          {data.marathon && (
            <>
              <h2>Maior maratona</h2>
              <p className="lead">
                No dia {data.marathon.date.slice(8)}/{data.marathon.date.slice(5, 7)} viste {data.marathon.count} filmes.
              </p>
            </>
          )}

          <h2>Os teus melhores</h2>
          <ol>
            {data.best.map((f) => (
              <li className="film" key={f.name}>
                <span>{f.name} <small className="mute">{f.year}</small></span>
                <span className="star">{stars(f.rating)}</span>
              </li>
            ))}
          </ol>

          <p className="mute" style={{ marginTop: 32, fontSize: ".85rem" }}>
            {data.source === "csv" ? "Dados da tua exportação" : "Dados do feed público do Letterboxd (últimas ~50 entradas)"}{data.tmdbOn ? " e do TMDB." : ". Sem chave do TMDB não há horas, géneros nem realizadores."}
          </p>
        </>
      )}
    </main>
  );
}
