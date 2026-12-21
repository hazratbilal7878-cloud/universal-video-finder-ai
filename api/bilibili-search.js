export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  try {
    const input = req.query.url;
    if (!input) {
      return res.status(400).json({ error: "Bilibili URL required" });
    }

    const parsed = new URL(input);
    if (!/(^|\.)bilibili\.com$|(^|\.)b23\.tv$/i.test(parsed.hostname)) {
      return res.status(400).json({ error: "Invalid Bilibili URL" });
    }

    const page = await fetch(input, {
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0" }
    });

    const html = await page.text();

    function getMeta(property) {
      const patterns = [
        new RegExp('<meta[^>]+property=["\\']' + property + '["\\'][^>]+content=["\\']([^"\\']*)', "i"),
        new RegExp('<meta[^>]+content=["\\']([^"\\']*)["\\'][^>]+property=["\\']' + property + '["\\']', "i")
      ];
      for (const p of patterns) {
        const m = html.match(p);
        if (m) return m[1];
      }
      return "";
    }

    let title = getMeta("og:title") || getMeta("twitter:title");

    if (!title) {
      const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      if (m) title = m[1];
    }

    title = title
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s*[-|]\s*哔哩哔哩.*$/i, "")
      .trim();

    if (!title) {
      return res.status(502).json({
        error: "Bilibili did not provide video title. Please try another video link."
      });
    }

    const key = process.env.YOUTUBE_API_KEY;
    if (!key) {
      return res.status(503).json({ error: "YouTube API key missing" });
    }

    const searchUrl = new URL("https://www.googleapis.com/youtube/v3/search");
    searchUrl.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "10",
      q: title,
      key
    });

    const ytResponse = await fetch(searchUrl);
    const ytText = await ytResponse.text();

    let ytData;
    try {
      ytData = JSON.parse(ytText);
    } catch {
      throw new Error("YouTube returned an invalid response");
    }

    if (!ytResponse.ok) {
      throw new Error(ytData.error?.message || "YouTube search failed");
    }

    return res.status(200).json({
      sourceTitle: title,
      results: (ytData.items || []).map(item => ({
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        link: "https://www.youtube.com/watch?v=" + item.id.videoId
      }))
    });

  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
