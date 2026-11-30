// ECC 네이티브 스킬 설치/업데이트/복구/삭제.
// Freebuff는 `{cwd}/.agents/skills/<name>/SKILL.md`를 프로젝트 스킬로 발견한다.
// Registry는 293개 전체를 인덱싱하지만, 매 요청 이름·설명이 노출되는 네이티브
// 스킬은 docs/ecc/skill-set.json의 부분집합으로 제한한다 (무료 모델 컨텍스트 보호).
import fs from 'node:fs';
import path from 'node:path';
import {
  DOCS_DIR,
  ECC_DIR,
  ROOT,
  listResources,
  readJson,
  sha256,
  skillSources,
  sourceForSkill,
  writeJson,
} from './lib.mjs';

const SOURCE = path.join(ECC_DIR, 'skills');
const TARGET = path.join(ROOT, '.agents', 'skills');
const RECORD = path.join(DOCS_DIR, 'installed.json');

function fileHashes(dir) {
  const files = {};
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else files[path.relative(dir, full).split(path.sep).join('/')] = sha256(fs.readFileSync(full));
    }
  };
  walk(dir);
  return files;
}

function loadSet() {
  const set = readJson(path.join(DOCS_DIR, 'skill-set.json'));
  return set.skills.map((item) => ({ id: item.id, source: item.source }));
}

function loadRecord() {
  if (!fs.existsSync(RECORD)) return { schemaVersion: 1, eccVersion: null, skills: {} };
  return readJson(RECORD);
}

function sync() {
  const entries = loadSet();
  const ids = entries.map((entry) => entry.id);
  const sources = skillSources();
  // id → 소스 루트. sources.json의 명시 목록에 없으면 ECC가 맡는다.
  const roots = new Map();
  for (const entry of entries) {
    const source = sourceForSkill(sources, entry.id);
    if (!source) {
      console.error(`소스를 찾을 수 없는 스킬 id: ${entry.id}`);
      process.exit(1);
    }
    roots.set(entry.id, { root: source.absRoot, sourceId: source.id });
  }
  const previous = loadRecord();
  const record = { schemaVersion: 1, eccVersion: readJson(path.join(DOCS_DIR, '.ecc-pin.json')).version, skills: {} };
  const missing = ids.filter((id) => !fs.existsSync(path.join(roots.get(id).root, id, 'SKILL.md')));
  if (missing.length) {
    console.error(`소스에 없는 스킬 id: ${missing.join(', ')}`);
    process.exit(1);
  }

  // 이전 설치물 중 집합에서 빠진 것은 지운다 (사용자가 만든 다른 스킬은 건드리지 않는다).
  for (const id of Object.keys(previous.skills)) {
    if (!ids.includes(id)) fs.rmSync(path.join(TARGET, id), { recursive: true, force: true });
  }

  fs.mkdirSync(TARGET, { recursive: true });
  for (const id of ids) {
    const src = path.join(roots.get(id).root, id);
    const dst = path.join(TARGET, id);
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, { recursive: true });
    record.skills[id] = {
      source: roots.get(id).sourceId,
      files: fileHashes(dst),
      resources: listResources(dst).length,
    };
  }
  writeJson(RECORD, record);
  const bySource = Object.values(record.skills).reduce((acc, item) => {
    acc[item.source ?? 'ecc'] = (acc[item.source ?? 'ecc'] ?? 0) + 1;
    return acc;
  }, {});
  console.log(`네이티브 스킬 ${ids.length}개 동기화 → .agents/skills/ ${JSON.stringify(bySource)}`);
}

function remove() {
  const record = loadRecord();
  const ids = Object.keys(record.skills);
  for (const id of ids) fs.rmSync(path.join(TARGET, id), { recursive: true, force: true });
  writeJson(RECORD, { schemaVersion: 1, eccVersion: record.eccVersion, skills: {} });
  console.log(`ECC 네이티브 스킬 ${ids.length}개 삭제 (vendor/ecc와 Registry는 유지)`);
}

function verify() {
  const record = loadRecord();
  const ids = Object.keys(record.skills);
  if (!ids.length) {
    console.error('설치 기록이 없다. `npm run ecc:install`을 실행한다.');
    process.exit(1);
  }
  let drift = 0;
  for (const id of ids) {
    const expected = record.skills[id].files;
    const actual = fileHashes(path.join(TARGET, id));
    const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
    for (const key of keys) {
      if (expected[key] !== actual[key]) {
        console.error(`drift: .agents/skills/${id}/${key}`);
        drift += 1;
      }
    }
  }
  if (drift) {
    console.error(`설치본이 원본과 다르다 (${drift}개 파일). \`npm run ecc:install\`로 복구한다.`);
    process.exit(1);
  }
  console.log(`ECC 네이티브 스킬 ${ids.length}개 무결성 확인`);
}

const command = process.argv[2] ?? 'sync';
if (command === 'sync' || command === 'update' || command === 'repair') sync();
else if (command === 'remove') remove();
else if (command === 'verify') verify();
else {
  console.error('usage: node scripts/ecc/install.mjs [sync|update|repair|remove|verify]');
  process.exit(2);
}
