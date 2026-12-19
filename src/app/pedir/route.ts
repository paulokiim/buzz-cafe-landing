function redirectPedir(request: Request) {
  const source = new URL(request.url);
  const target = new URL(`/${source.search}`, source.origin);

  return new Response(null, {
    headers: {
      "cache-control": "public, max-age=3600, s-maxage=86400",
      location: target.toString(),
    },
    status: 308,
  });
}

export { redirectPedir as GET, redirectPedir as HEAD };
