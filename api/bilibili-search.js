export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "GET method required" });
  }

  try {
    let input = req.query.url;

    if (!input) {
      return res.status(400).json({ error: "Bilibili link required" });
    }

    let parsed = new URL(input);

    if (!/(^|\.)bilibili\.com$|(^|\.)b23\.tv$/i.test(parsed.hostname)) {
      return res.status(400).json({ error: "Invalid Bilibili link" });
    }

    let bvMatch = input.match(/BV[a-zA-Z0-9]+/);

    if (!bvMatch && parsed.hostname === "b23.tv") {
      const redirect = await fetch(input, {
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0"
        }
      });

      const finalUrl = redirect.url;
      bvMatch = finalUrl.match(/BV[a-zA-Z0-9]+/);
    }

    if (!bvMatch) {
      return res.status(400).json({
        error: "Video ID not found. Please use Bilibili app share link."
      });
    }

    const bvid = bvMatch[0];

    const apiUrl =
      "https://api.bilibili.com/x/web-interface/view?bvid=" +
      encodeURIComponent(bvid);

    const biliResponse = await fetch(apiUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0",
        "Referer": "https://www.bilibili.com/",
        "Origin": "https://www.bilibili.com",
        "Accept": "application/json, text/plain, */*"
      }
    });

    const biliText = await biliResponse.text();

    let biliData;

    try {
      biliData = JSON.parse(biliText);
    } catch {
      return res.status(502).json({
        error: "Bilibili server returned HTML instead of JSON.",
        details: "The Bilibili API request from Vercel was blocked."
      });
    }

    if (!biliResponse.ok || biliData.code !== 0 || !biliData.data) {
      return res.status(502).json({
        error: "Could not retrieve Bilibili video information.",
        details: biliData.message || "Bilibili API error"
      });
    }

    const video = biliData.data;
    const title = video.title;

    const key = process.env.YOUTUBE_API_KEY;

    if (!key) {
      return res.status(503).json({
        error: "YouTube API key is missing."
      });
    }

    const youtubeUrl = new URL(
      "https://www.googleapis.com/youtube/v3/search"
    );

    youtubeUrl.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "10",
      q: title,
      key: key
    });

    const ytResponse = await fetch(youtubeUrl);
    const ytText = await ytResponse.text();

    let ytData;

    try {
      ytData = JSON.parse(ytText);
    } catch {
      return res.status(502).json({
        error: "YouTube returned an invalid response."
      });
    }

    if (!ytResponse.ok) {
      return res.status(502).json({
        error: "YouTube search failed.",
        details: ytData.error?.message || "Unknown error"
      });
    }

    return res.status(200).json({
      sourceTitle: title,
      bvid: video.bvid,
      duration: video.duration,
      description: video.desc,
      thumbnail: video.pic,
      results: (ytData.items || []).map(item => ({
        title: item.snippet.title,
        channel: item.snippet.channelTitle,
        link: "https://www.youtube.com/watch?v=" +
          item.id.videoId
      }))
    });

  } catch (error) {
    return res.status(500).json({
      error: "Server error",
      details: error.message
    });
  }
}
