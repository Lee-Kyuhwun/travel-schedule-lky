// 스킬 실행·참조 기록. 어떤 스킬을 골랐고 실제로 어떤 파일을 읽고 무엇을 검증했는지
// 남긴다. "스킬 이름만 출력하고 사용하지 않는" 행위를 나중에 감사할 수 있게 한다.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const LOG = path.join(ROOT, '.ecc', 'skill-usage.jsonl');

function parseArgs(argv) {
  const args = { read: [], verify: [], check: 'pass' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--task') args.task = argv[++i];
    else if (arg === '--type') args.type = argv[++i];
    else if (arg === '--risk') args.risk = argv[++i];
    else if (arg === '--skills') args.skills = String(argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (arg === '--read') args.read.push(argv[++i]);
    else if (arg === '--verify') args.verify.push(argv[++i]);
    else if (arg === '--check') args.check = argv[++i];
    else if (arg === '--show') args.show = true;
    else if (arg === '--fallback') args.fallback = argv[++i];
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));

if (args.show) {
  if (!fs.existsSync(LOG)) {
    console.log('기록 없음');
    process.exit(0);
  }
  for (const line of fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).slice(-10)) console.log(line);
  process.exit(0);
}

if (!args.task) {
  console.error('usage: node scripts/ecc/log-usage.mjs --task "..." [--type bugfix] [--skills a,b] [--read path]... [--verify "cmd: pass"]... [--fallback "이유"]');
  process.exit(2);
}

// 실제로 읽은 파일이 존재하는지 확인한다. 읽지 않은 스킬을 "사용"으로 기록하지 않는다.
const readFiles = args.read.map((file) => {
  const full = path.isAbsolute(file) ? file : path.join(ROOT, file);
  return { path: file, exists: fs.existsSync(full) };
});
const missingReads = readFiles.filter((item) => !item.exists).map((item) => item.path);

const entry = {
  at: new Date().toISOString(),
  task: args.task,
  type: args.type ?? null,
  risk: args.risk ?? null,
  skills: args.skills ?? [],
  read: readFiles,
  verify: args.verify,
  check: args.check,
  fallback: args.fallback ?? null,
};

fs.mkdirSync(path.dirname(LOG), { recursive: true });
fs.appendFileSync(LOG, `${JSON.stringify(entry)}\n`);
console.log(`기록: ${entry.skills.join(', ') || '스킬 없음'}${missingReads.length ? ` (없는 파일: ${missingReads.join(', ')})` : ''}`);
process.exit(missingReads.length ? 1 : 0);
