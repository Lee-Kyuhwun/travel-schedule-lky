// ECC Skill Router.
// 작업 요청 → 의도/스택/파일/위험도 분석 → Registry 검색 → 1~3개 스킬 선택.
// 키워드만 보지 않고 (1) 정책 가중치, (2) 이름·설명·When to Use 절, (3) 변경 대상
// 파일 힌트, (4) 프로젝트 스택, (5) 호환 등급, (6) 위험도를 함께 점수화한다.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DOCS_DIR, ECC_DIR, ROOT, readJson, tokenize, expandTokens, includesToken, jaccard } from './lib.mjs';

const REGISTRY = path.join(DOCS_DIR, 'registry.json');
const POLICIES = path.join(DOCS_DIR, 'skill-routing.json');
const CONSULT = path.join(ECC_DIR, 'scripts', 'consult.js');

function parseArgs(argv) {
  const args = { files: [], limit: 3, json: false, consult: true, record: false, changed: false, explain: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') args.json = true;
    else if (arg === '--record') args.record = true;
    else if (arg === '--no-consult') args.consult = false;
    else if (arg === '--changed') args.changed = true;
    else if (arg === '--explain') args.explain = true;
    else if (arg === '--task') args.task = argv[++i];
    else if (arg === '--files') args.files = String(argv[++i] ?? '').split(',').map((f) => f.trim()).filter(Boolean);
    else if (arg === '--type') args.type = argv[++i];
    else if (arg === '--limit') args.limit = Number(argv[++i]);
  }
  if (!args.task) {
    console.error('usage: node scripts/ecc/router.mjs --task "요청 내용" [--files a,b] [--type bugfix] [--limit 3] [--json] [--record]');
    process.exit(2);
  }
  return args;
}

function changedFiles() {
  const result = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
  if (result.status !== 0) return [];
  return result.stdout
    .split('\n')
    .map((line) => line.slice(3).trim())
    .filter(Boolean);
}

/** 한국어 키워드는 교착어라 토큰 경계가 없다. 한글이 섞인 키워드는 부분 문자열로 본다. */
function matchesKeyword(lower, tokens, keyword) {
  const normalized = keyword.toLowerCase();
  if (/[가-힣]/.test(normalized)) return lower.includes(normalized);
  if (normalized.includes(' ')) return lower.includes(normalized);
  return tokens.includes(normalized);
}

function classifyTypes(task, policies, forced) {
  const lower = task.toLowerCase();
  const tokens = tokenize(task);
  if (forced) {
    if (!policies.types[forced]) {
      console.error(`unknown --type "${forced}". 사용 가능: ${Object.keys(policies.types).join(', ')}`);
      process.exit(2);
    }
    return { types: [{ type: forced, weight: 1 }], tokens: expandTokens(tokens) };
  }
  const raw = [];
  for (const [type, def] of Object.entries(policies.types)) {
    let hits = 0;
    for (const keyword of def.keywords) {
      if (!matchesKeyword(lower, tokens, keyword)) continue;
      // "api"처럼 흔한 단어보다 "캐싱"·"마이그레이션"처럼 구체적인 단어를 더 신뢰한다.
      hits += keyword.length >= 4 ? 1.5 : 1;
    }
    if (hits > 0) raw.push({ type, hits });
  }
  if (!raw.length) return { types: [], tokens };
  const max = Math.max(...raw.map((item) => item.hits));
  const types = raw
    .map((item) => ({ type: item.type, weight: Number((item.hits / max).toFixed(2)) }))
    .filter((item) => item.weight >= 0.4)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 2);
  return { types, tokens: expandTokens(tokens) };
}

function projectStack() {
  const tokens = new Set();
  try {
    const pkg = readJson(path.join(ROOT, 'package.json'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    const mapping = {
      next: ['next', 'react'],
      react: ['react'],
      typescript: ['typescript'],
      '@supabase/supabase-js': ['supabase', 'postgres'],
      '@playwright/test': ['playwright'],
      '@axe-core/playwright': ['accessibility', 'axe'],
      '@types/google.maps': ['map', 'google-maps'],
    };
    for (const dep of Object.keys(deps)) {
      for (const token of mapping[dep] ?? []) tokens.add(token);
    }
  } catch {
    // package.json이 없어도 Router는 동작해야 한다.
  }
  if (fs.existsSync(path.join(ROOT, 'supabase', 'migrations'))) tokens.add('supabase');
  return [...tokens];
}

// 이 저장소(Next.js + React + TypeScript + Supabase + Playwright)에 없는 스택 표식.
const OFF_STACK = [
  // 다른 언어·런타임
  'windows', 'swiftui', 'swift', 'kotlin', 'android', 'ios', 'flutter', 'dart',
  'golang', 'rust', 'django', 'laravel', 'rails', 'angular', 'vue', 'nuxt',
  'spring', 'quarkus', 'dotnet', 'csharp', 'php', 'perl', 'cpp',
  // 이 프로젝트가 다루지 않는 도메인
  'solidity', 'defi', 'amm', 'blockchain', 'evm', 'crypto', 'hipaa', 'healthcare',
  'clinical', 'emr', 'freight', 'logistics', 'homelab', 'cisco', 'vlan', 'bgp',
  'truckload', 'customs', 'pubmed', 'genomics', 'blender', 'manim', 'remotion',
  'podcast', 'trading', 'x402', 'scientific', 'uspto',
];

function assessRisk(task, files, policies) {
  const lower = task.toLowerCase();
  const byKeyword = policies.riskKeywords.some((keyword) => lower.includes(keyword.toLowerCase()));
  const byPath = files.some((file) => policies.highRiskPaths.some((prefix) => file.startsWith(prefix)));
  return byKeyword || byPath ? 'high' : 'normal';
}

function scoreSkill(skill, ctx) {
  let score = 0;
  const reasons = [];
  const nameTokens = tokenize(`${skill.id} ${skill.name}`);
  const descTokens = tokenize(skill.description);
  const triggerTokens = tokenize(skill.triggers.join(' '));

  for (const { type, weight } of ctx.types) {
    const entry = ctx.policies.types[type]?.skills.find((item) => item.id === skill.id);
    if (entry) {
      score += entry.weight * weight;
      reasons.push(`policy:${type}`);
    }
    // 소스별 역할 분담: 같은 목적이면 정해진 소스를 우선한다(중복 지침 방지).
    if ((ctx.policies.sourcePreference?.[type] ?? []).includes(skill.source)) {
      score += 0.6;
      reasons.push(`source:${skill.source}`);
    }
  }

  let nameHits = 0;
  for (const token of ctx.tokens) {
    if (includesToken(nameTokens, token) && nameHits < 3) {
      score += 1.6;
      nameHits += 1;
      reasons.push(`name:${token}`);
    }
  }
  let descHits = 0;
  for (const token of ctx.tokens) {
    if (includesToken(descTokens, token) && descHits < 4) {
      score += 0.5;
      descHits += 1;
      reasons.push(`desc:${token}`);
    }
  }
  let triggerHits = 0;
  for (const token of ctx.tokens) {
    if (includesToken(triggerTokens, token) && triggerHits < 3) {
      score += 1.0;
      triggerHits += 1;
      reasons.push(`when:${token}`);
    }
  }

  for (const hint of ctx.policies.fileHints) {
    if (!hint.skills.includes(skill.id)) continue;
    const typeMatch = hint.types.some((type) => ctx.types.some((item) => item.type === type));
    const fileMatch = ctx.files.some((file) => file.includes(hint.pattern));
    if (fileMatch || (typeMatch && ctx.files.length === 0)) {
      score += fileMatch ? 1.2 : 0.5;
      reasons.push(fileMatch ? `file:${hint.pattern}` : `type-file:${hint.pattern}`);
    }
  }

  const stackHits = ctx.stack.filter((token) => includesToken(nameTokens, token) || includesToken(descTokens, token));
  if (stackHits.length) {
    score += Math.min(stackHits.length, 3) * 0.3;
    reasons.push(`stack:${stackHits.slice(0, 3).join('/')}`);
  }

  if (skill.compat === 'claude-only') {
    score -= 3;
    reasons.push('compat:claude-only-감점');
  } else if (skill.compat === 'partial') {
    score -= 0.3;
  }
  // 이 프로젝트에 없는 플랫폼 전용 스킬(Windows 데스크톱, Swift, Django 등)은 제외한다.
  const offStack = OFF_STACK.find((token) => includesToken(nameTokens, token) || includesToken(descTokens, token));
  if (offStack && !ctx.stack.includes(offStack)) {
    score -= 2.5;
    reasons.push(`off-stack:${offStack}`);
  }

  if (ctx.installed.has(skill.id)) score += 0.4;
  if (ctx.risk === 'high' && ['verification-loop', 'security-review'].includes(skill.id)) {
    score += 0.6;
    reasons.push('risk:high-검증강화');
  }
  // ECC의 orch-* 스킬은 여러 서브에이전트 위임을 전제한다. 단일 모델에서도 읽을 수는
  // 있지만 1순위로 올리면 실행되지 않는 절차를 고르게 되므로 감점한다.
  if (skill.id.startsWith('orch-')) {
    score -= 1.5;
    reasons.push('orchestration:단일모델 대체');
  }
  return { score: Number(score.toFixed(2)), reasons };
}

function pick(registry, ctx, limit) {
  const scored = registry.skills
    .map((skill) => ({ skill, ...scoreSkill(skill, ctx) }))
    .filter((item) => item.score > 1.5)
    .sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id));

  const selected = [];
  for (const item of scored) {
    if (selected.length >= limit) break;
    const duplicate = selected.some((chosen) => jaccard(tokenize(chosen.skill.triggers.join(' ')), tokenize(item.skill.triggers.join(' '))) > 0.65);
    if (duplicate) continue;
    selected.push(item);
  }
  return selected;
}

function pickAgent(registry, ctx) {
  const scored = registry.agents
    .map((agent) => {
      const tokens = tokenize(`${agent.id} ${agent.description}`);
      let score = 0;
      for (const token of ctx.tokens) if (includesToken(tokens, token)) score += 1;
      for (const { type, weight } of ctx.types) if (includesToken(tokenize(agent.id), type)) score += weight;
      return { agent, score };
    })
    .filter((item) => item.score >= 2)
    .sort((a, b) => b.score - a.score);
  return scored[0] ?? null;
}

function verificationSkills(registry, ctx) {
  const ids = new Set();
  for (const { type } of ctx.types) for (const id of ctx.policies.types[type]?.verify ?? []) ids.add(id);
  return [...ids]
    .map((id) => registry.skills.find((skill) => skill.id === id))
    .filter(Boolean)
    .map((skill) => ({ id: skill.id, path: skill.path, compat: skill.compat, installed: ctx.installed.has(skill.id) }));
}

function consult(task) {
  if (!fs.existsSync(CONSULT)) return { available: false };
  const result = spawnSync('node', [CONSULT, task, '--json'], { cwd: ROOT, encoding: 'utf8', timeout: 8000 });
  if (result.status !== 0) return { available: true, ok: false, top: [] };
  try {
    const parsed = JSON.parse(result.stdout.slice(result.stdout.indexOf('{')));
    const matches = parsed.matches ?? parsed.recommendations ?? parsed.components ?? [];
    return {
      available: true,
      ok: true,
      top: matches.slice(0, 3).map((item) => item.componentId ?? item.id).filter(Boolean),
    };
  } catch {
    return { available: true, ok: false, top: [] };
  }
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(REGISTRY)) {
    console.error('docs/ecc/registry.json이 없다. `npm run ecc:registry`를 먼저 실행한다.');
    process.exit(2);
  }
  const registry = readJson(REGISTRY);
  const policies = readJson(POLICIES);
  const files = [...args.files, ...(args.changed ? changedFiles() : [])];
  const { types, tokens } = classifyTypes(args.task, policies, args.type);
  const ctx = {
    policies,
    types,
    tokens,
    files,
    stack: projectStack(),
    risk: assessRisk(args.task, files, policies),
    installed: new Set(registry.installed),
  };

  const selected = pick(registry, ctx, Number.isFinite(args.limit) ? Math.max(1, args.limit) : 3);
  const agent = pickAgent(registry, ctx);
  const verify = verificationSkills(registry, ctx);
  const advisor = args.consult ? consult(args.task) : { available: false };
  // ECC의 일반 지침이 이 프로젝트 규칙과 충돌하는 경우의 가드.
  const GUARDS = {
    'design-system': '프로젝트 DESIGN.md·src/ui 토큰이 우선이다. ECC 지침으로 기존 트리플 디자인을 바꾸지 않는다.',
    'frontend-design-direction': '프로젝트 DESIGN.md가 우선이다. 새 색·폰트·그림자 체계를 도입하지 않는다.',
    'deep-research': 'firecrawl/exa MCP가 없으면 web_search·read_url로 대체한다.',
    'documentation-lookup': 'Context7 MCP가 없으면 공식 문서를 read_url로 직접 읽는다.',
    'security-scan': 'AgentShield 전용이다. security-review와 프로젝트 검증 스크립트로 대체한다.',
    'systematic-debugging': 'AGENTS.md Phase 1~5와 함께 적용한다. 테스트를 삭제·약화해 통과시키지 않는다.',
    'supabase-postgres-best-practices': 'supabase/migrations 순서와 이 저장소 RLS 테스트가 우선이다. 원격 적용은 승인 후.',
    'next-bundle-optimizer': '빌드 설정을 임의로 바꾸지 않고 측정·제안까지만 한다.',
    'requesting-code-review': 'Commit·Push·PR 없이 로컬 diff 리뷰로 수행한다.',
    'dispatching-parallel-agents': 'spawn_agents가 있는 세션에서만 병렬 실행하고, 없으면 순차 단계로 대체한다.',
  };
  const guards = selected.map((item) => GUARDS[item.skill.id]).filter(Boolean);

  const payload = {
    task: args.task,
    types: types.map((item) => item.type),
    typeWeights: types,
    risk: ctx.risk,
    stack: ctx.stack,
    files,
    selected: selected.map((item) => ({
      id: item.skill.id,
      kind: item.skill.kind,
      source: item.skill.source ?? 'ecc',
      score: item.score,
      compat: item.skill.compat,
      compatReason: item.skill.compatReason,
      risk: item.skill.risk,
      path: item.skill.path,
      resources: item.skill.resources.length,
      installed: ctx.installed.has(item.skill.id),
      reasons: [...new Set(item.reasons)].slice(0, 6),
    })),
    agent: agent ? { id: agent.agent.id, score: agent.score, path: agent.agent.path, compat: agent.agent.compat } : null,
    verification: verify,
    advisor,
    guards,
  };

  if (args.json) {
    console.log(JSON.stringify(payload, null, 2));
  } else {
    console.log(`Skill Router (ECC + 설치 소스) — ${args.task}`);
    console.log(`유형: ${payload.types.join(', ') || '분류 없음'} | 위험도: ${ctx.risk} | 스택: ${ctx.stack.slice(0, 6).join(', ')}`);
    if (files.length) console.log(`파일 신호: ${files.slice(0, 5).join(', ')}`);
    console.log('');
    if (!selected.length) {
      console.log('적합한 ECC 스킬을 찾지 못했다. AGENTS.md Phase 1~5 기본 절차로 진행하고');
      console.log('그 이유를 docs/ecc/README.md "스킬이 없을 때" 형식으로 기록한다.');
    }
    selected.forEach((item, index) => {
      const flags = [item.skill.compat, ctx.installed.has(item.skill.id) ? 'native-install' : 'registry-only'].filter(Boolean);
      console.log(`${index + 1}. ${item.skill.id} [${item.skill.source ?? 'ecc'}]  (score ${item.score}, ${flags.join(', ')})`);
      console.log(`   이유: ${[...new Set(item.reasons)].slice(0, 4).join(', ') || '설명 일치'}`);
      console.log(`   읽기: ${item.skill.path}${item.skill.resources.length ? ` (+리소스 ${item.skill.resources.length}개)` : ''}`);
    });
    if (verify.length) console.log(`\n검증: ${verify.map((item) => `${item.id}(${item.path})`).join(', ')}`);
    if (agent) console.log(`에이전트: ${agent.agent.id} → spawn_agents 지원 시 역할 프롬프트, 아니면 단일 모델 단계로 대체`);
    if (guards.length) guards.forEach((guard) => console.log(`가드: ${guard}`));
    if (advisor.available) {
      console.log(`ECC 공식 consult 교차확인(보조 신호): ${advisor.ok ? advisor.top.join(', ') || '추천 없음' : '실행 실패(무시 가능)'}`);
    }
    if (args.explain) {
      console.log('\n[explain] 전체 후보 상위 10:');
      const all = registry.skills
        .map((skill) => ({ skill, ...scoreSkill(skill, ctx) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10);
      for (const item of all) console.log(`  ${item.score}\t${item.skill.id}\t${item.reasons.join(',')}`);
    }
    console.log('\n다음: 선택된 SKILL.md를 실제로 읽고 그 절차를 따른 뒤, 검증 스킬까지 실행한다.');
  }

  if (args.record) {
    const log = path.join(ROOT, '.ecc', 'skill-usage.jsonl');
    fs.mkdirSync(path.dirname(log), { recursive: true });
    fs.appendFileSync(
      log,
      `${JSON.stringify({ at: new Date().toISOString(), task: args.task, types: payload.types, risk: ctx.risk, skills: payload.selected.map((item) => item.id), files })}\n`,
    );
  }
}

main();
