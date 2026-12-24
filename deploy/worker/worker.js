// Proxy del link fijo (https://shipit-dojo.<cuenta>.workers.dev) hacia el túnel del Mac.
// ORIGIN: link actual del túnel (lo pone publicar.sh al desplegar).
// PROXY_KEY: secreto compartido con la app, para que confíe en la IP real del visitante.

const DOWN_PAGE = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Dojo Shipit</title><body style="font-family:system-ui;max-width:32rem;margin:15vh auto;padding:0 1.5rem;color:#222">
<h1 style="font-size:1.4rem">El Dojo está apagado en este momento</h1>
<p>Corre en el computador de Allan y ahora no está conectado. Prueba de nuevo en un rato o avísale.</p></body></html>`;

export default {
  async fetch(req, env) {
    if (!env.ORIGIN) return down();
    const inUrl = new URL(req.url);
    const target = new URL(inUrl.pathname + inUrl.search, env.ORIGIN);

    const headers = new Headers(req.headers);
    headers.delete("x-dojo-client-ip");
    headers.delete("x-dojo-proxy-key");
    if (env.PROXY_KEY) {
      headers.set("x-dojo-proxy-key", env.PROXY_KEY);
      headers.set("x-dojo-client-ip", req.headers.get("cf-connecting-ip") || "");
    }

    let res;
    try {
      res = await fetch(target, {
        method: req.method,
        headers,
        body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
        redirect: "manual",
      });
    } catch {
      return down();
    }
    // Túnel caído (530) o app apagada detrás del túnel (502).
    if (res.status === 530 || res.status === 502) return down();

    const out = new Headers(res.headers);
    const loc = out.get("location");
    if (loc && loc.startsWith(env.ORIGIN)) out.set("location", inUrl.origin + loc.slice(env.ORIGIN.length));
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
  },
};

function down() {
  return new Response(DOWN_PAGE, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
