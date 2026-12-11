#!/usr/bin/env node
/**
 * Enhance the original reference dance as two contiguous batches, then join
 * them and restore the original audio. Requires ffmpeg and ffprobe.
 * No generative redraw, geometric warp, or frame interpolation.
 *
 * Usage: node enhance-reference-dance-two-batches.mjs <source.mp4> <output-dir>
 */
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';

const [sourceArg, outArg] = process.argv.slice(2);
if (!sourceArg || !outArg) {
  console.error('Usage: node enhance-reference-dance-two-batches.mjs <source.mp4> <output-dir>');
  process.exit(2);
}
const source = resolve(sourceArg), outDir = resolve(outArg);
await mkdir(outDir, { recursive: true });
const run = (bin, args) => {
  const r = spawnSync(bin, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (r.status !== 0) throw new Error(r.stderr || `${bin} failed (${r.status})`);
  return r.stdout;
};
const probe = file => JSON.parse(run('ffprobe', [
  '-v','error','-count_frames','-show_streams','-show_format','-of','json',file
]));
const video = meta => meta.streams.find(s => s.codec_type === 'video');
const src = probe(source), sv = video(src);
if (!sv || Number(sv.width) !== 1080 || Number(sv.height) !== 1920 ||
    sv.r_frame_rate !== '30/1' || Number(sv.nb_read_frames) !== 422) {
  throw new Error('Expected source: 1080x1920, 30 FPS, exactly 422 decoded frames');
}
const filter = 'scale=1440:2560:flags=lanczos+accurate_rnd+full_chroma_int,unsharp=5:5:0.28:5:5:0';
const parts = [
  { name: 'dance-batch-01-enhanced-1440p.mp4', first: 0, last: 210 },
  { name: 'dance-batch-02-enhanced-1440p.mp4', first: 211, last: 421 }
];
for (const part of parts) {
  const output = join(outDir, part.name);
  run('ffmpeg', ['-hide_banner','-y','-i',source,
    '-vf',`select='between(n,${part.first},${part.last})',${filter}`,
    '-fps_mode','passthrough','-an','-c:v','libx264','-preset','medium','-crf','15',
    '-pix_fmt','yuv420p','-movflags','+faststart',output]);
  const v = video(probe(output));
  if (!v || Number(v.width)!==1440 || Number(v.height)!==2560 ||
      v.r_frame_rate!=='30/1' || Number(v.nb_read_frames)!==211) {
    throw new Error(`${part.name} failed 1440x2560 / 30 FPS / 211-frame validation`);
  }
  console.log(JSON.stringify({ batch: part.name, frames: v.nb_read_frames,
    dimensions: `${v.width}x${v.height}`, fps: v.r_frame_rate }));
}
const list = join(outDir, 'enhanced-concat.txt');
const quote = p => p.replaceAll("'", "'\\''");
await writeFile(list, parts.map(p => `file '${quote(join(outDir,p.name))}'`).join('\n')+'\n');
const silent = join(outDir, 'dance-joined-silent.mp4');
run('ffmpeg',['-hide_banner','-y','-f','concat','-safe','0','-i',list,
  '-c:v','copy','-an',silent]);
const finalPath = join(outDir, 'dance-enhanced-1440p-30fps.mp4');
run('ffmpeg',['-hide_banner','-y','-i',silent,'-i',source,
  '-map','0:v:0','-map','1:a:0?','-c:v','copy','-af','apad','-c:a','aac',
  '-b:a','192k','-t','14.066667','-movflags','+faststart',finalPath]);
const final = probe(finalPath), fv = video(final);
if (!fv || Number(fv.width)!==1440 || Number(fv.height)!==2560 ||
    fv.r_frame_rate!=='30/1' || Number(fv.nb_read_frames)!==422 ||
    !final.streams.some(s=>s.codec_type==='audio') ||
    Math.abs(Number(final.format.duration)-14.066667)>.02) {
  throw new Error('Final joined video failed frame, size, FPS, duration, or audio validation');
}
console.log(JSON.stringify({ output: finalPath, width: fv.width, height: fv.height,
  fps: fv.r_frame_rate, frames: fv.nb_read_frames, duration: final.format.duration,
  audio: true, method: 'Lanczos upscale + mild spatial sharpening; no frame interpolation' }, null, 2));
