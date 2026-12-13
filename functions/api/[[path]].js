const API_ORIGIN = "https://br-dawn-frost-bes3y64p-feedbackapi.compute.c-9.us-east-2.aws.neon.tech";

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const upstream = new URL(incoming.pathname + incoming.search, API_ORIGIN);

  // Forward the original method, headers, authorization and body to Neon.
  // The browser only talks to this same-origin Cloudflare Pages endpoint.
  const forwarded = new Request(upstream.toString(), request);
  return fetch(forwarded);
}
