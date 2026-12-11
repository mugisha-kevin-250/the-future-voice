const DEFAULT_ORIGIN = "https://the-future-voice.onrender.com";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const configuredOrigin = env.RENDER_ORIGIN || DEFAULT_ORIGIN;
    const origin = configuredOrigin.endsWith("/") ? configuredOrigin.slice(0, -1) : configuredOrigin;
    const upstreamUrl = new URL(incoming.pathname + incoming.search, origin);

    // Reuse the original Request so uploads and other request bodies remain streamed.
    const upstreamRequest = new Request(upstreamUrl.toString(), request);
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
