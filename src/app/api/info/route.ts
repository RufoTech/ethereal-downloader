import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";

const execAsync = promisify(exec);

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const videoUrl = url.searchParams.get("url");

    if (!videoUrl || !videoUrl.includes("youtu")) {
      return NextResponse.json({ error: "Invalid YouTube URL" }, { status: 400 });
    }

    let cleanUrl = videoUrl;
    if (videoUrl.includes('&')) {
      cleanUrl = videoUrl.split('&')[0];
    }

    const ytdlpPath = path.resolve(process.cwd(), "node_modules/yt-dlp-exec/bin/yt-dlp");

    // Get video info
    const { stdout } = await execAsync(`"${ytdlpPath}" --dump-json "${cleanUrl}"`);
    const info = JSON.parse(stdout);

    // Filter and format available qualities
    const formats = info.formats || [];
    
    // Get unique video resolutions that have both video and audio or can be downloaded as standard formats
    // yt-dlp usually provides best merged formats
    const resolutions = new Set();
    const availableFormats = formats
      .filter((f: any) => f.vcodec !== 'none' && f.height)
      .map((f: any) => {
        return {
          format_id: f.format_id,
          resolution: `${f.height}p`,
          height: f.height,
          ext: f.ext,
          vcodec: f.vcodec,
          acodec: f.acodec,
          filesize: f.filesize || f.filesize_approx || 0,
        };
      })
      .filter((f: any) => {
        if (resolutions.has(f.height)) return false;
        resolutions.add(f.height);
        return true;
      })
      .sort((a: any, b: any) => b.height - a.height); // Highest to lowest

    return NextResponse.json({
      title: info.title,
      thumbnail: info.thumbnail,
      duration: info.duration,
      formats: availableFormats,
    });

  } catch (error: any) {
    console.error("Error fetching video info:", error);
    return NextResponse.json(
      { error: "Failed to fetch video info" },
      { status: 500 }
    );
  }
}