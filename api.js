
const http = require("http");

const PORT = process.env.PORT || 3000;

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/health") {
    res.writeHead(200);
    return res.end(JSON.stringify({
      status: "ok",
      message: "Video Finder API is running"
    }));
  }

  if (url.pathname === "/api/search") {
    const query = url.searchParams.get("q");

    if (!query) {
      res.writeHead(400);
      return res.end(JSON.stringify({
        error: "Search query is required"
      }));
    }

    const key = process.env.YOUTUBE_API_KEY;

    if (!key) {
      res.writeHead(503);
      return res.end(JSON.stringify({
        error: "YouTube API key is not configured on the server"
      }));
    }

    try {
      const apiURL = new URL(
        "https://www.googleapis.com/youtube/v3/search"
      );

      apiURL.search = new URLSearchParams({
        part: "snippet",
        type: "video",
        maxResults: "10",
        q: query,
        key: key
      }).toString();

      const response = await fetch(apiURL);
      const data = await response.json();

      if (!response.ok) {
        res.writeHead(response.status);
        return res.end(JSON.stringify({
          error: "YouTube search failed",
          details: data.error?.message || "Unknown error"
        }));
      }

      res.writeHead(200);
      return res.end(JSON.stringify({
        results: (data.items || []).map(item => ({
          title: item.snippet.title,
          description: item.snippet.description,
          channel: item.snippet.channelTitle,
          videoId: item.id.videoId,
          link: "https://www.youtube.com/watch?v=" + item.id.videoId
        }))
      }));
    } catch (error) {
      res.writeHead(500);
      return res.end(JSON.stringify({
        error: "Server error"
      }));
    }
  }

  res.writeHead(404);
  res.end(JSON.stringify({ error: "Not found" }));
});

server.listen(PORT, () => {
  console.log("Video Finder API running on port " + PORT);
});
