const AUTH_ORIGIN = "https://ep-round-surf-be88xps2.neonauth.c-9.us-east-2.aws.neon.tech/feedback/auth";

const ALLOWED_HEADERS = new Set([
  "accept", "accept-language", "authorization", "content-type",
  "cookie", "origin", "referer", "user-agent"
]);

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const suffix = incoming.pathname.slice("/auth".length) || "/";
  const upstreamUrl = AUTH_ORIGIN.replace(/\/$/, "") + suffix + incoming.search;

  const headers = new Headers();
  for (const [name, value] of request.headers) {
    const key = name.toLowerCase();
    if (ALLOWED_HEADERS.has(key)) headers.set(key, value);
  }

  const init = {
    method: request.method,
    headers,
    redirect: "manual"
  };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;

  const upstream = await fetch(upstreamUrl, init);
  const responseHeaders = new Headers();
  upstream.headers.forEach((value, name) => {
    if (name.toLowerCase() !== "set-cookie") responseHeaders.append(name, value);
  });

  const cookies = upstream.headers.getSetCookie?.() || [];
  for (let cookie of cookies) {
    // The browser must store the Neon session cookie for this Pages hostname.
    cookie = cookie.replace(/;[ ]*Domain=[^;]*/gi, "");
    responseHeaders.append("Set-Cookie", cookie);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}
