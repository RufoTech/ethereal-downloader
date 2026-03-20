import { NextRequest, NextResponse } from "next/server";
import { exec } from "child_process";
import { promisify } from "util";
import path from "path";

const execAsync = promisify(exec);

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const videoUrl = url.searchParams.get("url");
    const format = url.searchParams.get("format") || "mp4";

    if (!videoUrl || !videoUrl.includes("youtu")) {
      return NextResponse.json({ error: "Invalid YouTube URL" }, { status: 400 });
    }

    let cleanUrl = videoUrl;
    if (videoUrl.includes('&')) {
      cleanUrl = videoUrl.split('&')[0];
    }

    const isAudio = format === "mp3";
    const mimeType = isAudio ? "audio/mpeg" : "video/mp4";
    const extension = isAudio ? "mp3" : "mp4";

    // node_modules içindəki yt-dlp binary-sini tapırıq
    const ytdlpPath = path.resolve(process.cwd(), "node_modules/yt-dlp-exec/bin/yt-dlp");

    // Məlumatları çəkirik
    const { stdout } = await execAsync(`"${ytdlpPath}" --dump-json "${cleanUrl}"`);
    const info = JSON.parse(stdout);
    const title = info.title.replace(/[^\w\s-]/gi, '').trim() || 'video';

    const formatFlag = isAudio 
      ? "-x --audio-format mp3 -f bestaudio" 
      : (req.nextUrl.searchParams.get("quality_id") 
          ? `-f "${req.nextUrl.searchParams.get("quality_id")}+bestaudio[ext=m4a]/best[ext=mp4]/best"`
          : "-f best[ext=mp4]/best");
      
    const command = `"${ytdlpPath}" ${formatFlag} -o - "${cleanUrl}"`;

    const child = require("child_process").spawn(command, { shell: true });

    const readableWebStream = new ReadableStream({
      start(controller) {
        child.stdout.on("data", (chunk: any) => {
          controller.enqueue(chunk);
        });
        child.stdout.on("end", () => {
          controller.close();
        });
        child.on("error", (err: any) => {
          controller.error(err);
        });
      },
      cancel() {
        child.kill();
      },
    });

    const responseHeaders = new Headers({
      "Content-Disposition": `attachment; filename="${title}.${extension}"`,
      "Content-Type": mimeType,
    });

    return new NextResponse(readableWebStream, {
      headers: responseHeaders,
    });
  } catch (error: any) {
    console.error("Error downloading video:", error);
    return NextResponse.json(
      { error: "Failed to download video. YouTube might be blocking the request.", details: error.toString() },
      { status: 500 }
    );
  }
}