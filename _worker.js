const API_ORIGIN = "https://br-dawn-frost-bes3y64p-feedbackapi.compute.c-9.us-east-2.aws.neon.tech";
const AUTH_BASE = "https://ep-round-surf-be88xps2.neonauth.c-9.us-east-2.aws.neon.tech/feedback/auth";

const AUTH_HEADERS = new Set([
  "accept", "accept-language", "authorization", "content-type",
  "cookie", "origin", "referer", "user-agent"
]);

async function proxyApi(request, url) {
  const upstreamUrl = API_ORIGIN + url.pathname + url.search;
  const upstreamRequest = new Request(upstreamUrl, request);
  return fetch(upstreamRequest);
}

async function proxyAuth(request, url) {
  const suffix = url.pathname.slice("/auth".length) || "/";
  const upstreamUrl = AUTH_BASE.replace(/\/$/, "") + suffix + url.search;
  const headers = new Headers();

  for (const [name, value] of request.headers) {
    const key = name.toLowerCase();
    if (AUTH_HEADERS.has(key)) headers.set(key, value);
  }

  const init = {
    method: request.method,
    headers,
    redirect: "manual"
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
  }

  const upstream = await fetch(upstreamUrl, init);
  const responseHeaders = new Headers();

  upstream.headers.forEach((value, name) => {
    if (name.toLowerCase() !== "set-cookie") {
      responseHeaders.append(name, value);
    }
  });

  const cookies = upstream.headers.getSetCookie?.() || [];
  for (let cookie of cookies) {
    // Bind the Neon session cookie to the Cloudflare Pages hostname.
    cookie = cookie.replace(/;[ ]*Domain=[^;]*/gi, "");
    responseHeaders.append("Set-Cookie", cookie);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
        return await proxyApi(request, url);
      }
      if (url.pathname === "/auth" || url.pathname.startsWith("/auth/")) {
        return await proxyAuth(request, url);
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("feedback proxy error", error);
      return new Response(JSON.stringify({
        error: "上游服务暂时无法连接，请稍后重试"
      }), {
        status: 502,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    }
  }
};
