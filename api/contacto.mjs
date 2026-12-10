/* Formulario de contacto → info@keyword.com.ec
   Variables en Vercel (nunca en el código):
     RESEND_API_KEY        envía el correo (resend.com)
     TURNSTILE_SITE_KEY    verificación anti-bots (Cloudflare Turnstile)
     TURNSTILE_SECRET_KEY
     CORREO_DESDE          opcional; remitente de un dominio verificado en Resend
   Si falta alguna, el formulario no envía nada: nunca queda abierto sin protección. */

const DESTINO = "info@keyword.com.ec";
const env = k => globalThis.process?.env?.[k] || "";
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
});
const listo = () => ["RESEND_API_KEY", "TURNSTILE_SITE_KEY", "TURNSTILE_SECRET_KEY"].every(env);

/* ---- sello de hora firmado: nadie llena el formulario en menos de 3 segundos ---- */
const enc = new TextEncoder();
async function firma(t) {
  const k = await crypto.subtle.importKey("raw", enc.encode(env("RESEND_API_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const b = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode("contacto:" + t)));
  return [...b].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function selloValido(sello) {
  const [t, f] = String(sello || "").split(".");
  const edad = Date.now() - Number(t);
  return /^\d{13}$/.test(t) && f === await firma(t) && edad >= 3000 && edad < 12 * 3600e3;
}

/* ---- máximo 3 envíos por persona cada 10 minutos (por instancia del servidor) ---- */
const envios = new Map();
function demasiados(ip) {
  const ahora = Date.now();
  if (envios.size > 5000) envios.clear();
  const v = (envios.get(ip) || []).filter(t => ahora - t < 600e3);
  v.push(ahora);
  envios.set(ip, v);
  return v.length > 3;
}

/* ---- texto basura: letras al azar, enlaces, código, otros alfabetos ---- */
function rara(p) {
  const w = p.normalize("NFD").replace(/[^A-Za-z]/g, "");
  if (w.length < 9) return false;
  const saltos = (w.match(/[a-z][A-Z]/g) || []).length;
  const vocales = (w.match(/[aeiouy]/gi) || []).length;
  return saltos >= 3 || /[^aeiouy]{6}/i.test(w) || vocales / w.length < 0.15;
}
export function basura(nombre, mensaje) {
  const enlaces = (mensaje.match(/https?:\/\/|www\./gi) || []).length;
  if (enlaces > 1 || /https?:|www\.|[<>@]/i.test(nombre)) return true;
  if (/<\/?[a-z][^>]*>|\[\/?(url|link)/i.test(mensaje)) return true;
  if ((mensaje.match(/[Ѐ-ӿ؀-ۿ぀-ヿ一-鿿가-힯]/g) || []).length > mensaje.length * 0.2) return true;
  if (nombre.split(/\s+/).some(rara)) return true;
  if (mensaje.length >= 20 && !/\s/.test(mensaje)) return true;
  const largas = mensaje.split(/\s+/).filter(p => p.length >= 9 && !/[:/.@]/.test(p));
  return largas.length > 0 && largas.filter(rara).length / largas.length >= 0.5;
}

/* ---- el dominio del correo tiene que existir y recibir correo ---- */
async function dominioExiste(correo) {
  try {
    const { resolveMx } = await import("node:dns/promises");
    const mx = await resolveMx(correo.split("@")[1]);
    return mx.some(m => m.exchange);
  } catch (e) {
    return !["ENOTFOUND", "ENODATA"].includes(e.code);   // si falla el DNS, no se castiga a la persona
  }
}

async function esPersona(token, ip, host) {
  if (!token) return false;
  const body = new URLSearchParams({ secret: env("TURNSTILE_SECRET_KEY"), response: token });
  if (ip) body.set("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
  const d = await r.json();
  return d.success === true && d.hostname === host.split(":")[0];
}

export async function GET() {
  if (!listo()) return json({ error: "config" }, 503);
  const t = String(Date.now());
  return json({ clave: env("TURNSTILE_SITE_KEY"), sello: t + "." + await firma(t) });
}

export async function POST(req) {
  try {
    if (!listo()) return json({ error: "config" }, 503);
    const host = req.headers.get("host") || "";
    let origen = "";
    try { origen = new URL(req.headers.get("origin")).host; } catch {}
    if (!origen || origen !== host) return json({ error: "origen" }, 403);
    if (!(req.headers.get("content-type") || "").startsWith("application/json")) return json({ error: "formato" }, 415);
    const crudo = await req.text();
    if (crudo.length > 12000) return json({ error: "tamano" }, 413);
    let d;
    try { d = JSON.parse(crudo); } catch { return json({ error: "formato" }, 400); }
    if (!d || typeof d !== "object") return json({ error: "formato" }, 400);

    const s = k => (typeof d[k] === "string" ? d[k].trim() : "");
    if (s("empresa_web")) return json({ ok: true });   // trampa: el bot cree que envió
    const nombre = s("nombre").replace(/[\x00-\x1F\x7F]+/g, " "), correo = s("correo"), mensaje = s("mensaje");
    if (nombre.length < 2 || nombre.length > 100 || mensaje.length < 10 || mensaje.length > 2000 || d.acepto !== true ||
        correo.length > 254 || !/^[^\s@<>,;"]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(correo)) return json({ error: "datos" }, 400);

    const ip = req.headers.get("x-real-ip") || "";
    if (demasiados(ip)) return json({ error: "limite" }, 429);
    if (!await selloValido(d.sello)) return json({ error: "verificacion" }, 403);
    if (basura(nombre, mensaje)) return json({ error: "contenido" }, 422);
    if (!await esPersona(s("token"), ip, host)) return json({ error: "verificacion" }, 403);
    if (!await dominioExiste(correo)) return json({ error: "correo" }, 422);

    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + env("RESEND_API_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env("CORREO_DESDE") || "Web Keyword <onboarding@resend.dev>",
        to: [DESTINO], reply_to: correo, subject: "Contacto web: " + nombre,
        text: "Nombre: " + nombre + "\nCorreo: " + correo + "\n\n" + mensaje
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) { console.error("Resend", r.status); return json({ error: "envio" }, 502); }
    return json({ ok: true });
  } catch (e) {
    console.error("contacto", e?.name);
    return json({ error: "envio" }, 500);
  }
}
