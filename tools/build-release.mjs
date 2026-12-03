import { createHash } from 'node:crypto';
import { finishHarley25 } from './harley-finish25.mjs';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const digestName = (name, extension, bytes) =>
  `${name}.${digest(bytes).slice(0, 20)}.${extension}`;
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const [sourceModel, motion, characterSource, htmlSource, buildSource] = await Promise.all([
  readFile('assets/character.glb'),
  readFile('motion.js'),
  readFile('characters.js', 'utf8'),
  readFile('index.html', 'utf8'),
  readFile('BUILD_VERSION', 'utf8'),
]);

const model = finishHarley25(sourceModel);
const version = buildSource.trim();
if (!/^\.\d{2,}$/.test(version)) throw new Error('Invalid BUILD_VERSION');

function replaceMarker(source, marker, replacement) {
  if (source.split(marker).length !== 2) throw new Error(`Expected one build marker: ${marker}`);
  return source.replace(marker, () => replacement);
}

const modelPath = 'assets/' + digestName('character', 'glb', model);
let characters = replaceMarker(characterSource,
  "loadCharacters('assets/character.glb');", `loadCharacters('${modelPath}');`);
const ivy = await readFile('assets/ivy.glb').catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const ivyPath = ivy ? 'assets/' + digestName('ivy','glb',ivy) : null;
if(ivyPath) characters = replaceMarker(characters,"'assets/ivy.glb'",`'${ivyPath}'`);
const harleyV2 = await readFile('assets/harley-v2.glb');
const harleyV2Path = 'assets/' + digestName('harley-v2', 'glb', harleyV2);
characters = replaceMarker(characters, "'assets/harley-v2.glb'", `'${harleyV2Path}'`);
const characterPath = digestName('characters', 'js', characters);
const motionPath = digestName('motion', 'js', motion);
let html = replaceMarker(htmlSource, 'src="characters.js"', `src="${characterPath}"`);
html = replaceMarker(html, 'src="motion.js"', `src="${motionPath}"`);
html = replaceMarker(html, '<small id="release"></small>',
  `<small id="release">Build ${version} · Commit ${commit.slice(0, 7)} · Model ${digest(model).slice(0, 8)}</small>`);

const release = { version, commit, modelPath, modelSha256: digest(model), harleyV2Path, harleyV2Sha256: digest(harleyV2), ...(ivyPath ? {ivyPath,ivySha256:digest(ivy)} : {}) };
await rm('dist', { recursive: true, force: true });
await mkdir('dist/assets', { recursive: true });
await Promise.all([
  writeFile('dist/index.html', html),
  readFile('assets/tv-test-wpt-5.mp4').then(bytes=>writeFile('dist/assets/tv-test-wpt-5.mp4',bytes)),
  readFile('assets/tv-test-wpt-1.mp4').then(bytes=>writeFile('dist/assets/tv-test-wpt-1.mp4',bytes)),
  readFile('assets/tv-test-license.txt').then(bytes=>writeFile('dist/tv-test-license.txt',bytes)),
  readFile('belly-590.js').then(bytes=>writeFile('dist/belly-590.js',bytes)),
  readFile('asset-studio.html').then(bytes => writeFile('dist/asset-studio.html', bytes)),
  writeFile('dist/' + characterPath, characters),
  writeFile('dist/' + motionPath, motion),
  writeFile('dist/' + modelPath, model),
  writeFile('dist/' + harleyV2Path, harleyV2),
  ...(ivyPath ? [writeFile('dist/' + ivyPath, ivy)] : []),
  writeFile('dist/release.json', JSON.stringify(release, null, 2) + '\n'),
  writeFile('dist/_headers', '/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n'),
]);
console.log(JSON.stringify(release));
