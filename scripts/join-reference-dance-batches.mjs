#!/usr/bin/env node
/**
 * Join the two reference-animation video batches without changing their
 * frame cadence. Requires ffmpeg and ffprobe on PATH.
 *
 * Usage:
 *   node scripts/join-reference-dance-batches.mjs <part-01.mp4> <part-02.mp4> <original-with-audio.mp4> <output.mp4>
 */
import { spawnSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [part1Arg, part2Arg, sourceArg, outputArg] = process.argv.slice(2);
if (![part1Arg, part2Arg, sourceArg, outputArg].every(Boolean)) {
  console.error('Expected: part-01.mp4 part-02.mp4 original-with-audio.mp4 output.mp4');
  process.exit(2);
}
const part1 = resolve(part1Arg), part2 = resolve(part2Arg);
const source = resolve(sourceArg), output = resolve(outputArg);
const run = (bin, args) => {
  const r = spawnSync(bin, args, { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr || `${bin} failed`);
  return r.stdout;
};
const probe = (file) => JSON.parse(run('ffprobe', [
  '-v','error','-count_frames','-show_streams','-show_format','-of','json',file
]));
const video = (meta) => meta.streams.find(s => s.codec_type === 'video');
const a = probe(part1), b = probe(part2), src = probe(source);
const va = video(a), vb = video(b), vs = video(src);
for (const [label, v] of [['part 1',va],['part 2',vb]]) {
  if (!v || Number(v.width)!==1440 || Number(v.height)!==2560 ||
      v.r_frame_rate!=='30/1' || Number(v.nb_read_frames)!==211) {
    throw new Error(`${label} must be 1440x2560, 30 FPS, exactly 211 decoded frames`);
  }
}
if (!vs || Number(vs.nb_frames)!==422 || vs.r_frame_rate!=='30/1') {
  throw new Error('Source reference must contain exactly 422 frames at 30 FPS');
}
const dir = await mkdtemp(join(tmpdir(),'codelab-dance-'));
try {
  const list = join(dir,'concat.txt');
  const quote = p => p.replaceAll("'", "'\\''");
  await writeFile(list, `file '${quote(part1)}'\\nfile '${quote(part2)}'\\n`);
  run('ffmpeg',['-hide_banner','-y','-f','concat','-safe','0','-i',list,
    '-c:v','copy','-an','-movflags','+faststart',join(dir,'joined-silent.mp4')]);
  run('ffmpeg',['-hide_banner','-y','-i',join(dir,'joined-silent.mp4'),'-i',source,
    '-map','0:v:0','-map','1:a:0?','-c:v','copy','-af','apad','-c:a','aac',
    '-b:a','128k','-t','14.066667','-movflags','+faststart',output]);
  const final = probe(output), vf = video(final);
  if (Number(vf?.nb_read_frames)!==422 || Number(vf?.width)!==1440 ||
      Number(vf?.height)!==2560 || vf?.r_frame_rate!=='30/1') {
    throw new Error('Joined output failed frame count / dimensions / FPS validation');
  }
  console.log(JSON.stringify({
    output, width: vf.width, height: vf.height, fps: vf.r_frame_rate,
    frames: vf.nb_read_frames, duration: final.format.duration,
    audio: final.streams.some(s=>s.codec_type==='audio')
  },null,2));
} finally {
  await rm(dir,{recursive:true,force:true});
}
