/**
 * Renders only the 54-second social cut (the full film is video/build.mjs).
 *   node video/build-cut.mjs
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const shots = join(root, "video", "shots");
const vo = join(root, "video", "vo");
const out = join(root, "video", "out");
const clips = join(out, "cut-clips");
mkdirSync(clips, { recursive: true });

const FPS = 30;
const W = 1920;
const H = 1080;
const PLEX = join(root, "video", "fonts", "plex-mono.ttf");

function run(command, args) {
  execFileSync(command, args, { stdio: ["ignore", "pipe", "pipe"] });
}
function duration(file) {
  return Number(
    execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file])
      .toString()
      .trim(),
  );
}
function esc(text) {
  return text.replace(/\\/g, "\\\\\\\\").replace(/'/g, "\\\\'").replace(/:/g, "\\:");
}

const voDuration = {
  hook: duration(join(vo, "hook.mp3")),
  problem: duration(join(vo, "problem.mp3")),
  sentry: duration(join(vo, "sentry.mp3")),
  close: duration(join(vo, "close.mp3")),
};
const pad = 0.55;

const scenes = [
  { image: "title", seconds: 1.4, zoom: "in" },
  { image: "console-broken", narration: "hook", zoom: "in", caption: "HTTP 200. Wrong answer." },
  { image: "console-evidence", narration: "problem", split: 2, zoom: "in", caption: "3 retries, same arguments, error ignored" },
  { image: "landing-finding", narration: "problem", split: 2, zoom: "out", caption: "The answer says 30 days. No tool returned 30." },
  { image: "landing-sentry", narration: "sentry", split: 2, zoom: "in", caption: "Traced with Sentry gen_ai spans" },
  { image: "console-fixed", narration: "sentry", split: 2, zoom: "out", caption: "3,251 to 1,292 tokens, FAIL to PASS" },
  { image: "end", narration: "close", zoom: "in" },
];

for (const scene of scenes) {
  if (scene.narration) scene.seconds = (voDuration[scene.narration] + pad) / (scene.split ?? 1);
}
let cursor = 0;
for (const scene of scenes) {
  scene.start = cursor;
  cursor += scene.seconds;
  scene.end = cursor;
}
console.log("cut total", cursor.toFixed(2));

const files = scenes.map((scene, index) => {
  const file = join(clips, `${String(index).padStart(2, "0")}-${scene.image}.mp4`);
  const frames = Math.round(scene.seconds * FPS);
  const rate = (scene.zoom === "in" ? 1 : -1) * (0.09 / frames);
  const zoomExpr =
    scene.zoom === "in"
      ? `min(1+${rate.toFixed(8)}*on,1.10)`
      : `max(1.10+${rate.toFixed(8)}*on,1)`;
  const caption = scene.caption
    ? `,drawbox=x=96:y=${H - 132}:w=6:h=46:color=#C63D24@0.95:t=fill,drawtext=fontfile=${PLEX}:text='${esc(scene.caption)}':fontcolor=#15140F:fontsize=27:x=124:y=${H - 128}:box=1:boxcolor=#F1EDE2@0.92:boxborderw=16`
    : "";
  run("ffmpeg", [
    "-y", "-loop", "1", "-i", join(shots, `${scene.image}.png`),
    "-t", scene.seconds.toFixed(3),
    "-vf", `scale=3840:2160,zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS},format=yuv420p,fade=t=in:st=0:d=0.25,fade=t=out:st=${(scene.seconds - 0.25).toFixed(3)}:d=0.25${caption},setsar=1`,
    "-r", String(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
    file,
  ]);
  return file;
});

const list = join(clips, "list.txt");
writeFileSync(list, files.map((file) => `file '${file}'`).join("\n") + "\n");
const cutVideo = join(out, "cut-video.mp4");
run("ffmpeg", [
  "-y", "-f", "concat", "-safe", "0", "-i", list,
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS),
  cutVideo,
]);

const starts = {};
for (const scene of scenes) {
  if (scene.narration && starts[scene.narration] === undefined) starts[scene.narration] = scene.start + 0.3;
}
const order = ["hook", "problem", "sentry", "close"];
const inputs = order.flatMap((name) => ["-i", join(vo, `${name}.mp3`)]);
const delays = order
  .map((name, index) => `[${index}]adelay=${Math.round(starts[name] * 1000)}|${Math.round(starts[name] * 1000)}[a${index}]`)
  .join(";");
const mix = order.map((_, index) => `[a${index}]`).join("");
const cutAudio = join(out, "cut-audio.wav");
run("ffmpeg", [
  "-y", ...inputs,
  "-filter_complex", `${delays};${mix}amix=inputs=${order.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]`,
  "-map", "[out]", "-ar", "48000", cutAudio,
]);

const final = join(out, "spanhound-demo-60s.mp4");
run("ffmpeg", [
  "-y", "-i", cutVideo, "-i", cutAudio,
  "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart",
  final,
]);
console.log("wrote", final);
