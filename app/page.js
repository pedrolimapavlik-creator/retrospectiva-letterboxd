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
    put("Mel
