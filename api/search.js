export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const query = req.query.q;
  if (!query) {
    return res.status(400).json({ error: "Search query is required" });
  }

  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return res.status(503).json({
      error: "YouTube API key is not configured"
    });
  }

  try {
    const url = new URL("https://www.googleapis.com/youtube/v3/search");
    url.search = new URLSearchParams({
      part: "snippet",
      type: "video",
      maxResults: "10",
      q: query,
      key
    });

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: "YouTube search failed",
        details: data.error?.message || "Unknown error"
      });
    }

    return res.status(200).json({
      results: (data.items || []).map(item => ({
        title: item.snippet.title,
        description: item.snippet.description,
        channel: item.snippet.channelTitle,
        videoId: item.id.videoId,
        link: "https://www.youtube.com/watch?v=" + item.id.videoId
      }))
    });
  } catch (error) {
    return res.status(500).json({ error: "Server error" });
  }
}
