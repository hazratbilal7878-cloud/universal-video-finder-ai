export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "GET method required" });
  }

  try {
    const input = req.query.url;

    if (!input) {
      return res.status(400).json({ error: "Bilibili URL required" });
    }

    const parsed = new URL(input);

    if (!["b23.tv", "www.bilibili.com", "m.bilibili.com", "bilibili.com"].includes(parsed.hostname)) {
      return res.status(400).json({ error: "Invalid Bilibili link" });
    }

    let videoUrl = input;

    if (parsed.hostname === "b23.tv") {
      const redirect = await fetch(input, {
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0" }
      });
      videoUrl = redirect.url;
    }

    const bvMatch = videoUrl.match(/BV[a-zA-Z0-9]+/);

    if (!bvMatch) {
      return res.status(400).json({
        error: "Could not find BV video ID",
        resolvedUrl: videoUrl
      });
    }

    const bv = bvMatch[0];

    const apiUrl = "https://api.bilibili.com/x/web-interface/view?bvid=" + bv;

    const response = await fetch(apiUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://www.bilibili.com/"
      }
    });

    const data = await response.json();

    if (data.code !== 0 || !data.data) {
      return res.status(502).json({
        error: "Bilibili API could not provide video information",
        bilibiliCode: data.code,
        bilibiliMessage: data.message
      });
    }

    const video = data.data;

    const title = video.title;
    const description = video.desc || "";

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
    const ytData = await ytResponse.json();

    if (!ytResponse.ok) {
      return res.status(502).json({
        error: "YouTube search failed",
        details: ytData.error?.message
      });
    }

    return res.status(200).json({
      bilibili: {
        bvid: video.bvid,
        title: title,
        description: description,
        duration: video.duration,
        url: "https://www.bilibili.com/video/" + video.bvid
      },
      results: (ytData.items || []).map(item => ({
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        link: "https://www.youtube.com/watch?v=" + item.id.videoId
      }))
    });

  } catch (error) {
    return res.status(500).json({
      error: error.message
    });
  }
}
