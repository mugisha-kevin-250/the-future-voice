const DEFAULT_ORIGIN = "https://the-future-voice.onrender.com";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const configuredOrigin = env.RENDER_ORIGIN || DEFAULT_ORIGIN;
    const origin = configuredOrigin.endsWith("/") ? configuredOrigin.slice(0, -1) : configuredOrigin;
    const upstreamUrl = new URL(incoming.pathname + incoming.search, origin);
    const headers = new Headers(request.headers);
    headers.set("x-forwarded-host", incoming.host);
    headers.set("x-forwarded-proto", incoming.protocol.replace(":", ""));
    headers.set("x-edge-platform", "cloudflare");
    headers.delete("host");

    const method = request.method.toUpperCase();
    const upstreamRequest = new Request(upstreamUrl.toString(), {
      method,
      headers,
      body: method === "GET" || method === "HEAD" ? undefined : request.body,
      redirect: "manual",
    });

    const upstreamResponse = await fetch(upstreamRequest);
    const responseHeaders = new Headers(upstreamResponse.headers);
    responseHeaders.set("x-served-through", "cloudflare-worker");
    if (incoming.pathname.startsWith("/api/") || incoming.pathname.startsWith("/admin")) {
      responseHeaders.set("Cache-Control", "no-store");
    }
    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  },
};
