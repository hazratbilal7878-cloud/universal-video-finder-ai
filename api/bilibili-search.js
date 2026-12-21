export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const input = req.query.url;
    if (!input) {
      return res.status(400).json({ error: "Bilibili URL is required" });
    }

    const parsed = new URL(input);
    if (!/(^|\.)bilibili\.com$|(^|\.)b23\.tv$/i.test(parsed.hostname)) {
      return res.status(400).json({ error: "Invalid Bilibili URL" });
    }

    const page = await fetch(input, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://www.bilibili.com/"
      }
    });

    const finalUrl = page.url || input;
    const html = await page.text();
    const match = finalUrl.match(/BV[a-zA-Z0-9]+/) ||
                  input.match(/BV[a-zA-Z0-9]+/);

    let title = "";

    if (match) {
      const infoUrl =
        "https://api.bilibili.com/x/web-interface/view?bvid=" + match[0];

      const infoResponse = await fetch(infoUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0",
          "Referer": "https://www.bilibili.com/"
        }
      });

      const info = await infoResponse.json();

      if (info.code !== 0 || !info.data) {
        throw new Error("Could not read Bilibili video information");
      }

      title = info.data.title;
    } else {
      const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      title = titleMatch
        ? titleMatch[1].replace(/&amp;/g, "&").replace(/ - 哔哩哔哩.*/, "").trim()
        : "";
    }

    if (!title) {
      throw new Error("Could not extract Bilibili video title");
    }

    const key = process.env.YOUTUBE_API_KEY;
    if (!key) {
      throw new Error("YouTube API key is missing");
    }

    const searchUrl = new URL(
      "https://www.googleapis.com/youtube/v3/search"
    );

    searchUrl.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "10",
      q: title,
      key
    });

    const ytResponse = await fetch(searchUrl);
    const ytData = await ytResponse.json();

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
