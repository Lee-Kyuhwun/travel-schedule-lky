// ECC 설치 상태·호환성·Registry 신선도 검사.
// `npm run check`에 연결되어 있어, 스킬을 추가하고 Registry를 갱신하지 않으면 실패한다.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DOCS_DIR, ECC_DIR, ROOT, readJson, sha256, skillSources, sourceForSkill } from './lib.mjs';

const errors = [];
const warnings = [];
const passes = [];

function pass(message) {
  passes.push(message);
}
function fail(message) {
  errors.push(message);
}
function warn(message) {
  warnings.push(message);
}

// 1. ECC pin과 vendoring 일치
const pinFile = path.join(DOCS_DIR, '.ecc-pin.json');
const vendorVersionFile = path.join(ECC_DIR, 'VERSION');
if (!fs.existsSync(pinFile)) fail('docs/ecc/.ecc-pin.json 없음');
else if (!fs.existsSync(vendorVersionFile)) fail('vendor/ecc/VERSION 없음');
else {
  const pin = readJson(pinFile);
  const version = fs.readFileSync(vendorVersionFile, 'utf8').trim();
  if (pin.version !== version) fail(`ECC 버전 불일치: pin ${pin.version} / vendor ${version}`);
  else pass(`ECC pin v${version}`);
}

// 2. 필수 경로
for (const rel of ['vendor/ecc/skills', 'vendor/ecc/agents', 'vendor/ecc/rules/common', 'vendor/ecc/rules/typescript', 'vendor/ecc/scripts/consult.js']) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) fail(`필수 ECC 경로 없음: ${rel}`);
}
if (!errors.length) pass('vendor 구조 확인');

// 3. Registry 신선도: 현재 소스 서명을 다시 계산해 digest 비교
const registryFile = path.join(DOCS_DIR, 'registry.json');
if (!fs.existsSync(registryFile)) fail('docs/ecc/registry.json 없음 — `npm run ecc:registry`');
else {
  const registry = readJson(registryFile);
  const registrySkills = registry.skills.filter((skill) => (skill.source ?? 'ecc') === 'ecc').map((skill) => skill.id).sort();
  const sourceSkills = fs
    .readdirSync(path.join(ECC_DIR, 'skills'))
    .filter((id) => fs.existsSync(path.join(ECC_DIR, 'skills', id, 'SKILL.md')))
    .sort();
  if (JSON.stringify(registrySkills) !== JSON.stringify(sourceSkills)) {
    fail('Registry의 ECC 스킬 목록이 vendor/ecc와 다르다 — `npm run ecc:registry`');
  } else if (registry.counts.skills !== registry.skills.length) {
    fail('Registry counts.skills 불일치 — `npm run ecc:registry`');
  } else if (registry.ecc?.version !== readJson(pinFile).version) {
    fail('Registry의 ECC 버전이 pin과 다르다 — `npm run ecc:registry`');
  } else {
    const bySource = registry.counts.bySource ?? {};
    pass(`Registry ${registry.counts.skills}개 스킬 인덱싱 (ECC ${registry.ecc.version}) ${JSON.stringify(bySource)}`);
  }
}

// 3c. Registry의 installed 표시가 실제 .agents/skills와 일치하는지
//     (`ecc:registry`를 `ecc:install`보다 먼저 돌리면 native 표시가 낡는다)
const installDir = path.join(ROOT, '.agents', 'skills');
const actualInstalled = fs.existsSync(installDir)
  ? fs.readdirSync(installDir, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()
  : [];
const registryInstalled = [...(fs.existsSync(registryFile) ? readJson(registryFile).installed ?? [] : [])].sort();
if (JSON.stringify(actualInstalled) !== JSON.stringify(registryInstalled)) {
  fail('Registry.installed가 .agents/skills와 다르다 — `npm run ecc:install && npm run ecc:registry` 순서로 재생성');
} else {
  pass(`Registry native 설치 목록 일치 (${actualInstalled.length})`);
}

// 4. 정책이 실제 존재하는 스킬/에이전트만 가리키는지
const registry = fs.existsSync(registryFile) ? readJson(registryFile) : { skills: [], agents: [] };
const knownSkills = new Set(registry.skills.map((skill) => skill.id));
const knownAgents = new Set(registry.agents.map((agent) => agent.id));
const policies = readJson(path.join(DOCS_DIR, 'skill-routing.json'));

// 3b. 외부 소스 고정과 사본 무결성
const sources = skillSources();
const registrySources = fs.existsSync(registryFile) ? readJson(registryFile).sources ?? [] : [];
if (sources.length < 2) warn('외부 스킬 소스가 없다 — docs/skills/sources.json 확인');
for (const source of sources) {
  if (!fs.existsSync(source.absRoot)) {
    fail(`소스 경로 없음: ${source.skillsRoot} (${source.id})`);
    continue;
  }
  if (source.absPin) {
    if (!fs.existsSync(source.absPin)) fail(`pin 없음: ${source.pin} (${source.id})`);
    else {
      const pin = readJson(source.absPin);
      if (!pin.license) fail(`pin에 license 없음: ${source.pin}`);
      if (pin.autoUpdate || source.autoUpdate) fail(`자동 업데이트가 켜져 있음: ${source.id} — 버전 고정 원칙`);
    }
  }
  for (const id of source.skills ?? []) {
    if (!fs.existsSync(path.join(source.absRoot, id, 'SKILL.md'))) fail(`선언된 스킬 누락: ${source.id}/${id}`);
  }
  const registrySource = registrySources.find((item) => item.id === source.id);
  if (!registrySource) fail(`Registry에 소스 없음: ${source.id} — \`npm run ecc:registry\``);
  else if (registrySource.license !== source.license) fail(`Registry 라이선스 불일치: ${source.id}`);
}
if (!errors.length) pass(`스킬 소스 ${sources.length}개 고정·라이선스 확인`);
const dangling = [];
for (const [type, def] of Object.entries(policies.types)) {
  for (const item of def.skills) if (!knownSkills.has(item.id)) dangling.push(`${type} → ${item.id}`);
  for (const id of def.verify ?? []) if (!knownSkills.has(id)) dangling.push(`${type} verify → ${id}`);
}
for (const hint of policies.fileHints) {
  for (const id of hint.skills) if (!knownSkills.has(id)) dangling.push(`fileHint ${hint.pattern} → ${id}`);
}
if (dangling.length) fail(`정책이 없는 스킬을 참조: ${dangling.join(', ')}`);
else pass(`정책 ${Object.keys(policies.types).length}개 유형 참조 유효`);

// 5. 네이티브 설치 무결성
const recordFile = path.join(DOCS_DIR, 'installed.json');
const setFile = path.join(DOCS_DIR, 'skill-set.json');
if (!fs.existsSync(setFile)) fail('docs/ecc/skill-set.json 없음');
else {
  const setEntries = readJson(setFile).skills;
  const setIds = setEntries.map((item) => item.id);
  const missingSource = setEntries.filter((item) => {
    const source = sourceForSkill(sources, item.id);
    return !source || !fs.existsSync(path.join(source.absRoot, item.id, 'SKILL.md'));
  });
  if (missingSource.length) fail(`소스에 없는 skill-set 항목: ${missingSource.map((item) => item.id).join(', ')}`);

  if (!fs.existsSync(recordFile)) fail('docs/ecc/installed.json 없음 — `npm run ecc:install`');
  else {
    const record = readJson(recordFile);
    const installedIds = Object.keys(record.skills).sort();
    if (JSON.stringify(installedIds) !== JSON.stringify([...setIds].sort())) {
      fail('설치 기록과 skill-set이 다르다 — `npm run ecc:install`');
    } else {
      let drift = 0;
      for (const id of installedIds) {
        const dir = path.join(ROOT, '.agents', 'skills', id);
        if (!fs.existsSync(path.join(dir, 'SKILL.md'))) {
          fail(`네이티브 스킬 누락: .agents/skills/${id}`);
          continue;
        }
        for (const [rel, hash] of Object.entries(record.skills[id].files)) {
          const full = path.join(dir, rel);
          if (!fs.existsSync(full) || sha256(fs.readFileSync(full)) !== hash) drift += 1;
        }
      }
      if (drift) fail(`네이티브 스킬 ${drift}개 파일이 원본과 다르다 — \`npm run ecc:install\``);
      else pass(`네이티브 스킬 ${installedIds.length}개 무결성`);
    }
  }
}

// 6. 실행 가능한 위험 표면이 켜져 있지 않은지
if (fs.existsSync(path.join(ROOT, '.agents', 'mcp.json'))) {
  warn('.agents/mcp.json이 있다 — MCP 서버가 실행될 수 있으므로 보안 검토 후 유지 여부를 확인한다.');
}
if (fs.existsSync(path.join(ECC_DIR, 'hooks'))) {
  fail('vendor/ecc/hooks가 존재한다 — Claude 전용 hook은 vendoring하지 않는다.');
}

// 7. Freebuff 런타임 확인 (없어도 Registry 기반 절차는 유지된다)
const appVersion = process.env.FREEBUFF_APP_VERSION;
let cliVersion = null;
const npmRoot = spawnSync('npm', ['root', '-g'], { encoding: 'utf8' });
if (npmRoot.status === 0) {
  const pkg = path.join(npmRoot.stdout.trim(), 'freebuff', 'package.json');
  if (fs.existsSync(pkg)) cliVersion = readJson(pkg).version;
}
if (appVersion || cliVersion) {
  pass(`Freebuff ${appVersion ? `Desktop ${appVersion}` : ''}${appVersion && cliVersion ? ' / ' : ''}${cliVersion ? `CLI ${cliVersion}` : ''}`);
} else {
  warn('Freebuff 버전을 확인하지 못했다 (CLI 미설치 또는 다른 호스트)');
}

// 8. 사용 기록
const usage = path.join(ROOT, '.ecc', 'skill-usage.jsonl');
if (fs.existsSync(usage)) {
  const count = fs.readFileSync(usage, 'utf8').split('\n').filter(Boolean).length;
  pass(`스킬 사용 기록 ${count}건`);
} else {
  warn('아직 스킬 사용 기록이 없다 — 작업 후 `npm run ecc:log -- ...`로 남긴다.');
}

console.log(`ECC check: ${passes.length} passed, ${warnings.length} warnings, ${errors.length} errors`);
for (const message of passes) console.log(`  ok   ${message}`);
for (const message of warnings) console.log(`  warn ${message}`);
for (const message of errors) console.log(`  FAIL ${message}`);
process.exit(errors.length ? 1 : 0);
