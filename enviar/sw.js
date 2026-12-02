// Service worker de Enviar: la deja instalar como app y abrir sin wifi.
// Lo escribe enviar.py en sitio/enviar/sw.js; VERSION cambia con cada publicación y borra la copia vieja.
const VERSION = "e035fbdf1b6d";
const PAGINA = "enviar-" + VERSION;
const FOTOS = "enviar-fotos";
const MAX_FOTOS = 200;

self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(PAGINA).then(c => c.addAll(["./", "/marca/logo-header.png", "/marca/favicon.png", "/marca/app-192.png"])));
});

self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("enviar-") && k !== PAGINA && k !== FOTOS).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

// La página: primero la red (precios al día); sin red o si tarda más de 4 s, la última copia guardada.
async function redPrimero(req) {
  const c = await caches.open(PAGINA);
  try {
    const r = await Promise.race([fetch(req, { cache: "no-cache" }),
      new Promise((_, no) => setTimeout(() => no(new Error("lento")), 4000))]);
    if (r.ok) c.put("./", r.clone());
    return r;
  } catch (e) {
    return (await c.match("./")) || Response.error();
  }
}

// Fotos y fuentes: no cambian (el nombre de cada foto es su huella), así que primero la copia guardada.
async function copiaPrimero(req, nombre, max) {
  const c = await caches.open(nombre);
  const guardada = await caches.match(req);
  if (guardada) return guardada;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === "opaque") {
      await c.put(req, r.clone());
      const ks = await c.keys();
      for (const k of ks.slice(0, Math.max(0, ks.length - max))) await c.delete(k);
    }
    return r;
  } catch (e) {
    return Response.error();
  }
}

self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.hostname.endsWith("workers.dev")) return; // Editor y CRM: solo con red
  if (e.request.mode === "navigate") return e.respondWith(redPrimero(e.request));
  if (u.origin === location.origin && (u.pathname.startsWith("/fotos/") || u.pathname.startsWith("/marca/")))
    return e.respondWith(copiaPrimero(e.request, FOTOS, MAX_FOTOS));
  if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return e.respondWith(copiaPrimero(e.request, FOTOS, MAX_FOTOS));
});

// La página manda la lista de fotos de portada para tenerlas todas sin wifi.
self.addEventListener("message", e => {
  if (e.data && e.data.precargar) e.waitUntil(Promise.all(e.data.precargar.map(u => copiaPrimero(new Request(u), FOTOS, MAX_FOTOS))));
});
