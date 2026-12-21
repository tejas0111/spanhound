/**
 * Builds the Spanhound demo film from captured stills + edge-tts narration.
 *
 *   node video/build.mjs
 *
 * Output: video/out/spanhound-demo.mp4 (1920x1080, ~85s)
 *         video/out/spanhound-demo-60s.mp4 (social cut)
 *         video/out/spanhound-demo.srt
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const shots = join(root, "video", "shots");
const vo = join(root, "video", "vo");
const out = join(root, "video", "out");
const clips = join(out, "clips");
const fonts = join(root, "video", "fonts");
mkdirSync(clips, { recursive: true });

const FPS = 30;
const W = 1920;
const H = 1080;
const PLEX = join(fonts, "plex-mono.ttf");

function run(command, args) {
  execFileSync(command, args, { stdio: ["ignore", "pipe", "pipe"] });
}

function duration(file) {
  const value = execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file,
  ]).toString().trim();
  return Number(value);
}

const voDuration = {
  hook: duration(join(vo, "hook.mp3")),
  problem: duration(join(vo, "problem.mp3")),
  solution: duration(join(vo, "solution.mp3")),
  sentry: duration(join(vo, "sentry.mp3")),
  close: duration(join(vo, "close.mp3")),
};

// A scene is a still with a slow camera move, optionally carrying a narration
// segment and a caption. `narration` segments are laid end to end, so the
// scenes that share a segment split its duration.
const scenes = [
  { image: "title", seconds: 2.6, zoom: "in", caption: null },
  { image: "console-broken", narration: "hook", zoom: "in", caption: "HTTP 200. Wrong answer." },
  { image: "console-evidence", narration: "problem", split: 2, zoom: "in", caption: "3 retries, same arguments, error ignored" },
  { image: "landing-finding", narration: "problem", split: 2, zoom: "out", caption: "The answer says 30 days. No tool returned 30." },
  { image: "landing", narration: "solution", split: 3, zoom: "in", caption: "7 detectors, every finding cites span IDs" },
  { image: "console-evidence", narration: "solution", split: 3, zoom: "out", caption: "One payload, re-sent on every turn" },
  { image: "landing-finding", narration: "solution", split: 3, zoom: "in", caption: "Quoted payloads, not vibes" },
  { image: "landing-sentry", narration: "sentry", split: 3, zoom: "in", caption: "Traced with Sentry gen_ai spans" },
  { image: "console-fixed", narration: "sentry", split: 3, zoom: "out", caption: "3,251 to 1,292 input tokens" },
  { image: "docs", narration: "sentry", split: 3, zoom: "in", caption: "5 to 0 findings. FAIL to PASS." },
  { image: "end", narration: "close", zoom: "in", caption: null },
];

// Resolve durations: narration segment length spread over its scenes, plus pad.
const pad = 0.55;
for (const scene of scenes) {
  if (scene.narration) {
    const total = voDuration[scene.narration] + pad;
    scene.seconds = total / (scene.split ?? 1);
  }
}

let cursor = 0;
for (const scene of scenes) {
  scene.start = cursor;
  cursor += scene.seconds;
  scene.end = cursor;
}
const totalSeconds = cursor;
console.log("timeline", scenes.map((s) => `${s.image} ${s.seconds.toFixed(2)}s`).join(" | "));
console.log("total", totalSeconds.toFixed(2));

function esc(text) {
  return text.replace(/\\/g, "\\\\\\\\").replace(/'/g, "\\\\'").replace(/:/g, "\\:");
}

function clipFor(scene, index) {
  const frames = Math.round(scene.seconds * FPS);
  const zoomIn = scene.zoom === "in";
  const rate = zoomIn ? 0.09 / frames : -0.09 / frames;
  const zoomExpr = zoomIn
    ? `min(1+${rate.toFixed(8)}*on,1.10)`
    : `max(1.10+${rate.toFixed(8)}*on,1)`;
  const caption = scene.caption
    ? [
        `drawbox=x=96:y=${H - 132}:w=6:h=46:color=#C63D24@0.95:t=fill:enable='between(t,0.25,${(scene.seconds - 0.25).toFixed(3)})'`,
        `drawtext=fontfile=${PLEX}:text='${esc(scene.caption)}':fontcolor=#15140F:fontsize=27:x=124:y=${H - 128}:box=1:boxcolor=#F1EDE2@0.92:boxborderw=16:enable='between(t,0.25,${(scene.seconds - 0.25).toFixed(3)})'`,
      ].join(",")
    : "";
  const fade = `fade=t=in:st=0:d=0.3,fade=t=out:st=${(scene.seconds - 0.3).toFixed(3)}:d=0.3`;
  const filter = [
    `scale=3840:2160`,
    `zoompan=z='${zoomExpr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS}`,
    `format=yuv420p`,
    fade,
    ...(caption ? [caption] : []),
    `setsar=1`,
  ].join(",");
  const file = join(clips, `${String(index).padStart(2, "0")}-${scene.image}.mp4`);
  run("ffmpeg", [
    "-y", "-loop", "1", "-i", join(shots, `${scene.image}.png`),
    "-t", scene.seconds.toFixed(3),
    "-vf", filter,
    "-r", String(FPS),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
    file,
  ]);
  return file;
}

const files = scenes.map((scene, index) => clipFor(scene, index));
const listFile = join(clips, "list.txt");
writeFileSync(listFile, files.map((file) => `file '${file}'`).join("\n") + "\n");
const videoOnly = join(out, "video-only.mp4");
run("ffmpeg", [
  "-y", "-f", "concat", "-safe", "0", "-i", listFile,
  "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
  "-r", String(FPS), videoOnly,
]);

// Ambience: three detuned sines plus a soft noise floor, very low.
const music = join(out, "music.wav");
run("ffmpeg", [
  "-y",
  "-f", "lavfi", "-i", `sine=frequency=110:duration=${totalSeconds.toFixed(2)}`,
  "-f", "lavfi", "-i", `sine=frequency=110.4:duration=${totalSeconds.toFixed(2)}`,
  "-f", "lavfi", "-i", `sine=frequency=164.81:duration=${totalSeconds.toFixed(2)}`,
  "-f", "lavfi", "-i", `anoisesrc=color=brown:duration=${totalSeconds.toFixed(2)}:amplitude=0.02`,
  "-filter_complex", "[0][1][2]amix=inputs=3:normalize=0,lowpass=f=600,tremolo=f=0.12:d=0.3,volume=0.6[n];[3]lowpass=f=900[n2];[n][n2]amix=inputs=2:normalize=0,afade=t=in:st=0:d=3,afade=t=out:st=" + (totalSeconds - 3).toFixed(2) + ":d=3[m]",
  "-map", "[m]", music,
]);

// Narration starts 0.35s into each segment's first scene.
const narrationStarts = {};
for (const scene of scenes) {
  if (scene.narration && narrationStarts[scene.narration] === undefined) {
    narrationStarts[scene.narration] = scene.start + 0.35;
  }
}
const narrationOrder = ["hook", "problem", "solution", "sentry", "close"];
const inputs = narrationOrder.flatMap((name) => ["-i", join(vo, `${name}.mp3`)]);
const delays = narrationOrder
  .map((name, index) => `[${index}]adelay=${Math.round(narrationStarts[name] * 1000)}|${Math.round(narrationStarts[name] * 1000)}[a${index}]`)
  .join(";");
const mixInputs = narrationOrder.map((_, index) => `[a${index}]`).join("");
const voiceMix = `${delays};${mixInputs}amix=inputs=${narrationOrder.length}:normalize=0[voice]`;
const audioOut = join(out, "audio-mix.wav");
run("ffmpeg", [
  "-y", ...inputs, "-i", music,
  "-filter_complex", `${voiceMix};[voice]volume=1.0[v];[${narrationOrder.length}]volume=0.18[m];[v][m]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]`,
  "-map", "[out]", "-ar", "48000", audioOut,
]);

const final = join(out, "spanhound-demo.mp4");
run("ffmpeg", [
  "-y", "-i", videoOnly, "-i", audioOut,
  "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest",
  "-movflags", "+faststart", final,
]);

// Poster frame + SRT.
run("ffmpeg", ["-y", "-i", final, "-ss", "6", "-frames:v", "1", join(out, "poster.jpg")]);
const srt = scenes
  .filter((scene) => scene.narration)
  .map((scene, index) => {
    const next = scenes.find((s, i) => i > scenes.indexOf(scene) && s.narration !== scene.narration);
    const end = next ? next.start : totalSeconds;
    const start = narrationStarts[scene.narration];
    return `${index + 1}\n${srtTime(start)} --> ${srtTime(Math.min(end, start + voDuration[scene.narration]))}\n${scene.caption ?? ""}\n`;
  })
  .join("\n");
writeFileSync(join(out, "spanhound-demo.srt"), srt);

// 60-second cut: hook, problem, sentry, close (drop the solution segment).
const cutScenes = [
  { image: "title", seconds: 1.4, zoom: "in" },
  { image: "console-broken", narration: "hook", zoom: "in", caption: "HTTP 200. Wrong answer." },
  { image: "console-evidence", narration: "problem", split: 2, zoom: "in", caption: "3 retries, same arguments, error ignored" },
  { image: "landing-finding", narration: "problem", split: 2, zoom: "out", caption: "The answer says 30 days. No tool returned 30." },
  { image: "landing-sentry", narration: "sentry", split: 2, zoom: "in", caption: "Traced with Sentry gen_ai spans" },
  { image: "console-fixed", narration: "sentry", split: 2, zoom: "out", caption: "3,251 to 1,292 tokens, FAIL to PASS" },
  { image: "end", narration: "close", zoom: "in" },
];
for (const scene of cutScenes) {
  if (scene.narration) scene.seconds = (voDuration[scene.narration] + pad) / (scene.split ?? 1);
}
let cut = 0;
for (const scene of cutScenes) {
  scene.start = cut;
  cut += scene.seconds;
}
const cutClips = cutScenes.map((scene, index) => {
  const file = join(clips, `cut-${String(index).padStart(2, "0")}-${scene.image}.mp4`);
  const frames = Math.round(scene.seconds * FPS);
  const rate = (scene.zoom === "in" ? 1 : -1) * 0.09 / frames;
  const zoomExpr = scene.zoom === "in" ? `min(1+${rate.toFixed(8)}*on,1.10)` : `max(1.10+${rate.toFixed(8)}*on,1)`;
  const caption = scene.caption
    ? `,drawtext=fontfile=${PLEX}:text='${esc(scene.caption)}':fontcolor=#15140F:fontsize=27:x=124:y=${H - 128}:box=1:boxcolor=#F1EDE2@0.92:boxborderw=16`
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
const cutList = join(clips, "cut-list.txt");
writeFileSync(cutList, cutClips.map((file) => `file '${file}'`).join("\n") + "\n");
const cutVideo = join(out, "cut-video.mp4");
run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", cutList, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), cutVideo]);

const cutStarts = {};
for (const scene of cutScenes) {
  if (scene.narration && cutStarts[scene.narration] === undefined) cutStarts[scene.narration] = scene.start + 0.3;
}
const cutOrder = ["hook", "problem", "sentry", "close"];
const cutInputs = cutOrder.flatMap((name) => ["-i", join(vo, `${name}.mp3`)]);
const cutDelays = cutOrder.map((name, index) => `[${index}]adelay=${Math.round(cutStarts[name] * 1000)}|${Math.round(cutStarts[name] * 1000)}[a${index}]`).join(";");
const cutMixInputs = cutOrder.map((_, index) => `[a${index}]`).join("");
const cutAudio = join(out, "cut-audio.wav");
run("ffmpeg", [
  "-y", ...cutInputs,
  "-filter_complex", `${cutDelays};${cutMixInputs}amix=inputs=${cutOrder.length}:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]`,
  "-map", "[out]", "-ar", "48000", cutAudio,
]);
run("ffmpeg", [
  "-y", "-i", cutVideo, "-i", cutAudio,
  "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart",
  join(out, "spanhound-demo-60s.mp4"),
]);

console.log("wrote", final);
console.log("wrote", join(out, "spanhound-demo-60s.mp4"));

function srtTime(seconds) {
  const ms = Math.round((seconds % 1) * 1000);
  const whole = Math.floor(seconds);
  const s = whole % 60;
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}
