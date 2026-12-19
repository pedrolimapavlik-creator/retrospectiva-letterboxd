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
const MESL = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const DIA = ["domingo","segunda","terça","quarta","quinta","sexta","sábado"];
const stars = (r) => "★".repeat(Math.floor(r)) + (r % 1 ? "½" : "");
const fit = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

async function drawCard(d) {
  try {
    await document.fonts.load('800 100px "Bricolage Grotesque"');
    await document.fonts.load('600 40px "Bricolage Grotesque"');
  } catch {}
  const W = 1080, H = 1920;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#2a1d0d"); g.addColorStop(1, "#0b0b0e");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const F = '"Bricolage Grotesque", system-ui, -apple-system, "Segoe UI", sans-serif';
  const put = (s, px, py, size, weight, color, align = "left") => {
    x.font = `${weight} ${size}px ${F}`; x.fillStyle = color; x.textAlign = align; x.fillText(s, px, py);
  };
  x.fillStyle = "rgba(255,203,71,.28)";
  for (let i = 30; i < W; i += 70) { x.fillRect(i, 44, 38, 26); x.fillRect(i, H - 70, 38, 26); }

  put(`RETROSPECTIVA ${d.year}`, 90, 230, 46, 800, "#ffcb47");
  const big = String(d.total);
  put(big, 80, 620, big.length > 3 ? 300 : 380, 800, "#f4f1ea");
  put("filmes vistos", 90, 720, 58, 600, "#9a968c");

  const mi = d.months.indexOf(Math.max(...d.months));
  const rows = [];
  if (d.hours !== null) rows.push(["Horas de cinema", `${d.hours} h`]);
  if (d.avgRating) rows.push(["Nota média", `${d.avgRating.toFixed(2).replace(".", ",")} / 5`]);
  rows.push(["Mês mais ativo", MESL[mi]]);
  if (d.genres[0]) rows.push(["Género", fit(d.genres[0].name, 20)]);
  if (d.directors[0]) rows.push(["Realizador", fit(d.directors[0].name, 20)]);
  rows.forEach((r, i) => {
    const y = 930 + i * 125;
    x.fillStyle = "rgba(244,241,234,.12)"; x.fillRect(90, y + 38, 900, 2);
    put(r[0], 90, y, 40, 600, "#9a968c");
    put(r[1], 990, y, 54, 800, "#f4f1ea", "right");
  });

  const b = d.best[0];
  if (b) {
    put("Melhor do ano", 90, 1580, 40, 800, "#ffcb47");
    put(fit(b.name, 26), 90, 1655, 62, 800, "#f4f1ea");
    put(stars(b.rating), 90, 1730, 56, 600, "#ffcb47");
  }
  put(location.host, W / 2, 1805, 34, 600, "#9a968c", "center");
  return c.toDataURL("image/png");
}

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
  const [card, setCard] = useState(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function go(e) {
    e.preventDefault();
    setErr(""); setData(null); setCard(null); setLoading(true);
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
    setErr(""); setData(null); setCard(null); setLoading(true);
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

  async function makeCard() {
    setErr("");
    try { setCard(await drawCard(data)); } catch { setErr("Não consegui criar o cartão."); }
  }

  async function share() {
    try {
      const blob = await (await fetch(card)).blob();
      const file = new File([blob], "retrospectiva.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
      else setErr("Este browser não partilha daqui. Usa o botão Guardar imagem.");
    } catch {}
  }

  const mm = data ? Math.max(...data.months, 1) : 1;
  const bd = data ? data.weekdays.indexOf(Math.max(...data.weekdays)) : 0;

  return (
    <main>
      <p className="kicker">RETROSPECTIVA</p>
      <h1>O teu ano em filmes</h1>
      <p className="lead">Vê quantos filmes viste, quantas horas, os teus géneros e realizadores, e cria um cartão para partilhar.</p>

      <details className="how" open>
        <summary>Como obter o ZIP do Letterboxd</summary>
        <ol>
          <li>Abre <b>letterboxd.com</b> no browser do celular (não na app) e inicia sessão. Se não vires o menu, ativa o "Site para computador".</li>
          <li>Abre o menu, toca no teu nome e depois em <b>Settings</b>.</li>
          <li>Vai ao separador <b>Data</b>.</li>
          <li>Toca em <b>Export Your Data</b>. O ZIP descarrega para o celular.</li>
          <li>Volta aqui e carrega esse ZIP na opção 1. Não precisas de o abrir nem descompactar.</li>
        </ol>
        <p className="mute">O Letterboxd está em inglês, por isso os nomes dos botões aparecem assim.</p>
      </details>

      <div className="opt">
        <h3>Opção 1: ZIP da exportação (ano completo)</h3>
        <p className="mute">Recomendado: apanha todos os filmes do ano.</p>
        <label className="filebtn">
          {loading ? "A carregar…" : "Escolher ficheiro ZIP"}
          <input type="file" accept=".zip,.csv" onChange={onFile} disabled={loading} hidden />
        </label>
      </div>

      <div className="opt">
        <h3>Opção 2: só o username</h3>
        <p className="mute">Mais rápido, mas só vê as últimas ~50 entradas. O perfil tem de ser público.</p>
        <form onSubmit={go}>
          <input type="text" value={user} onChange={(e) => setUser(e.target.value)} placeholder="utilizador" autoCapitalize="none" />
          <select value={year} onChange={(e) => setYear(e.target.value)}>
            {[0,1,2,3,4].map((i) => <option key={i}>{now - i}</option>)}
          </select>
          <button disabled={loading}>{loading ? "A carregar…" : "Ver"}</button>
        </form>
      </div>

      <div className="opt">
        <h3>Ano da retrospectiva</h3>
        <p className="mute">Vale para a opção 1. Escolhe antes de carregar o ZIP.</p>
        <select value={year} onChange={(e) => setYear(e.target.value)}>
          {[0,1,2,3,4].map((i) => <option key={i}>{now - i}</option>)}
        </select>
      </div>

      {err && <p className="err">{err}</p>}

      {data && (
        <>
          <div className="hero">
            <p className="kicker" style={{ margin: 0 }}>{data.source === "csv" ? "A TUA RETROSPECTIVA" : data.user.toUpperCase()} · {data.year}</p>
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
          <ol className="list">
            {data.best.map((f) => (
              <li className="film" key={f.name}>
                <span>{f.name} <small className="mute">{f.year}</small></span>
                <span className="star">{stars(f.rating)}</span>
              </li>
            ))}
          </ol>

          <div className="cardbox">
            <h2 style={{ marginTop: 0 }}>O teu cartão</h2>
            {!card && <button onClick={makeCard}>Criar cartão para partilhar</button>}
            {card && (
              <>
                <img className="cardimg" src={card} alt="Cartão da tua retrospectiva" />
                <div className="actions">
                  <a className="btn" href={card} download="retrospectiva.png">Guardar imagem</a>
                  <button className="ghost" onClick={share}>Partilhar</button>
                </div>
                <p className="mute" style={{ fontSize: ".85rem" }}>Se não guardar, mantém o dedo na imagem e escolhe Guardar.</p>
              </>
            )}
          </div>

          <p className="mute" style={{ marginTop: 32, fontSize: ".85rem" }}>
            {data.source === "csv" ? "Dados da tua exportação" : "Dados do feed público do Letterboxd (últimas ~50 entradas)"}{data.tmdbOn ? " e do TMDB." : ". Sem chave do TMDB não há horas, géneros nem realizadores."}
          </p>
        </>
      )}
    </main>
  );
}
