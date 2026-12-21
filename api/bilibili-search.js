export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  try {
    const input = req.query.url;
    if (!input) {
      return res.status(400).json({ error: "Bilibili URL missing" });
    }

    const parsed = new URL(input);
    if (!/(^|\.)bilibili\.com$|(^|\.)b23\.tv$/i.test(parsed.hostname)) {
      return res.status(400).json({ error: "Invalid Bilibili URL" });
    }

    const response = await fetch(input, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    const html = await response.text();

    const meta = html.match(/<meta[^>]*property=["']og:title["'][^>]*>/i);
    let title = "";

    if (meta) {
      const content = meta[0].match(/content=["']([^"']+)["']/i);
      if (content) title = content[1];
    }

    if (!title) {
      const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (match) title = match[1];
    }

    title = title
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/ - 哔哩哔哩.*/i, "")
      .trim();

    if (!title) {
      return res.status(502).json({
        error: "Could not read Bilibili video title. Bilibili may be blocking access."
      });
    }

    const key = process.env.YOUTUBE_API_KEY;
    if (!key) {
      return res.status(503).json({ error: "YouTube API key missing" });
    }

    const search = new URL("https://www.googleapis.com/youtube/v3/search");
    search.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "10",
      q: title,
      key
    });

    const ytResponse = await fetch(search);
    const data = await ytResponse.json();

    if (!ytResponse.ok) {
      return res.status(502).json({
        error: data.error?.message || "YouTube search failed"
      });
    }

    return res.status(200).json({
      sourceTitle: title,
      results: (data.items || []).map(item => ({
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        link: "https://www.youtube.com/watch?v=" + item.id.videoId
      }))
    });

  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
