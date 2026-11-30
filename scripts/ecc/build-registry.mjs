// ECC Registry 빌더.
// vendor/ecc의 SKILL.md, agent md, command, rule을 스캔해 이름·설명·사용 조건·
// 필수 도구·의존성·Freebuff 호환 등급을 담은 registry.json을 만든다.
// 스킬을 추가/업데이트한 뒤 `npm run ecc:registry`를 실행하면 자동 반영된다.
import fs from 'node:fs';
import path from 'node:path';
import {
  DOCS_DIR,
  ECC_DIR,
  ROOT,
  extractTriggerLines,
  skillSources,
  listDirs,
  listResources,
  parseFrontmatter,
  readJson,
  relative,
  sha256,
  writeJson,
} from './lib.mjs';

const SKILLS_DIR = path.join(ECC_DIR, 'skills');
const AGENTS_DIR = path.join(ECC_DIR, 'agents');
const COMMANDS_DIR = path.join(ECC_DIR, 'commands');
const RULES_DIR = path.join(ECC_DIR, 'rules');

// Claude Code 전용 표면. Freebuff에는 같은 이벤트 훅/설정 로더가 없다.
const CLAUDE_ONLY = [
  { re: /AgentShield|agentshield/i, need: 'agentshield', why: 'AgentShield 스캐너 전용' },
  { re: /\bhooks?\.json\b|PreToolUse|PostToolUse|SessionStart hook|Stop hook|PreCompact/i, need: 'claude-hooks', why: 'Claude Code hook 이벤트' },
  { re: /~\/\.claude\/settings|\.claude\/settings\.json/i, need: 'claude-settings', why: 'Claude Code 설정 파일' },
  { re: /Workflow tool|scriptPath:\s*["']workflows\//i, need: 'claude-workflow', why: 'Claude Code Workflow 도구' },
];

// 있으면 유용하지만 현재 환경에 없거나 부분 대체가 필요한 외부 표면.
const PARTIAL = [
  { re: /\bfirecrawl\b/i, need: 'mcp:firecrawl', why: 'firecrawl MCP 미설정' },
  { re: /\bexa\b|Exa MCP/i, need: 'mcp:exa', why: 'Exa MCP 미설정' },
  { re: /context7/i, need: 'mcp:context7', why: 'Context7 MCP 미설정' },
  { re: /\bplaywright MCP\b|claude-in-chrome|Puppeteer MCP/i, need: 'mcp:browser', why: '브라우저 MCP 미설정' },
  { re: /\bgh (pr|issue|api)\b|GitHub MCP/i, need: 'cli:gh', why: 'GitHub MCP/gh 인증 미확인' },
  { re: /git worktree|dmux|tmux/i, need: 'cli:tmux', why: 'tmux/worktree 오케스트레이션 미구성' },
];

// 한 번 언급됐다는 이유로 Claude 전용으로 분류하면 search-first·verification-loop 같은
// 핵심 스킬이 부당하게 감점된다. 의존이 실제로 강한 경우만 claude-only로 본다.
function markerCount(body, re) {
  return (body.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`)) ?? []).length;
}

function isClaudeDependent(body, description) {
  if (/AgentShield|agentshield/i.test(body)) return { need: 'agentshield', why: 'AgentShield 스캐너 전용' };
  if (/Workflow tool|scriptPath:\s*["']workflows\//i.test(body)) return { need: 'claude-workflow', why: 'Claude Code Workflow 도구' };
  if (/requires?\s+Claude Code/i.test(body)) return { need: 'claude-runtime', why: 'Claude Code 런타임 요구' };
  // 설명이 훅/게이트로 자기 자신을 정의하면 절차가 아니라 하네스 부품이다.
  if (/\b(Stop|PreToolUse|PostToolUse|SessionStart|SessionEnd)\b[^.]{0,30}hook|hookify|via hooks|hook-driven/i.test(description)) {
    return { need: 'claude-hooks', why: 'Claude Code hook 이벤트에 구현 의존' };
  }
  // hooks.json을 직접 설치/수정하는 스킬.
  if (markerCount(body, /hooks\.json/g) >= 1) return { need: 'claude-hooks', why: 'Claude Code hook 설정 파일' };
  // ~/.claude/settings를 여러 번 전제로 삼는 설정 관리 스킬.
  const settingsMarkers = markerCount(body, /~?\/\.claude\/settings(?:\.json)?/g);
  if (settingsMarkers >= 2) return { need: 'claude-settings', why: 'Claude Code 설정 파일 의존' };
  return null;
}

function classify(body, tools, description) {
  const found = [];
  let compat = 'native';
  let reason = '프롬프트 지침만으로 실행 가능';

  const claude = isClaudeDependent(body, description);
  if (claude) {
    found.push(claude.need);
    compat = 'claude-only';
    reason = claude.why;
  }
  if (compat === 'native') {
    for (const rule of PARTIAL) {
      if (rule.re.test(body)) {
        found.push(rule.need);
        compat = 'partial';
      }
    }
    if (compat === 'partial') reason = `부분 대체 필요 (${found.join(', ')})`;
  }
  if (tools.includes('Task')) {
    found.push('subagent');
    if (compat === 'native') {
      compat = 'partial';
      reason = 'Task(서브에이전트) 위임 전제';
    }
  }
  return { compat, reason, requires: [...new Set(found)].sort() };
}

function detectRisk(tools) {
  return tools.some((tool) => ['Write', 'Edit', 'Bash', 'MultiEdit'].includes(tool)) ? 'write' : 'read';
}

// ECC + vendor/skills의 모든 소스를 같은 형식으로 인덱싱한다.
function buildSkills() {
  const skills = [];
  for (const source of skillSources()) {
    for (const id of listDirs(source.absRoot)) {
    const dir = path.join(source.absRoot, id);
    const file = path.join(dir, 'SKILL.md');
    if (!fs.existsSync(file)) continue;
    const text = fs.readFileSync(file, 'utf8');
    const { data, body } = parseFrontmatter(text);
    const tools = String(data.tools ?? data['allowed-tools'] ?? '')
      .split(',')
      .map((tool) => tool.trim())
      .filter(Boolean);
    const description = String(data.description ?? '').trim();
    const classification = classify(body, tools, description);
    skills.push({
      id,
      kind: 'skill',
      source: source.id,
      sourceLabel: source.label ?? source.id,
      name: data.name || id,
      description,
      path: relative(file),
      dir: relative(dir),
      origin: data.metadata?.origin ?? data.origin ?? 'unknown',
      tools,
      risk: detectRisk(tools),
      triggers: extractTriggerLines(body),
      resources: listResources(dir),
      compat: classification.compat,
      compatReason: classification.reason,
      requires: classification.requires,
      bytes: Buffer.byteLength(text),
    });
    }
  }
  return skills;
}

function buildAgents() {
  if (!fs.existsSync(AGENTS_DIR)) return [];
  return fs
    .readdirSync(AGENTS_DIR)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => {
      const file = path.join(AGENTS_DIR, name);
      const { data, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
      const tools = String(data.tools ?? '')
        .split(',')
        .map((tool) => tool.trim())
        .filter(Boolean);
      return {
        id: name.replace(/\.md$/, ''),
        kind: 'agent',
        name: data.name || name.replace(/\.md$/, ''),
        description: String(data.description ?? '').trim(),
        model: data.model ?? '',
        tools,
        risk: detectRisk(tools),
        path: relative(file),
        // Freebuff의 .agents 로더는 TS/generator 에이전트만 실행한다.
        // ECC의 markdown 에이전트는 역할 프롬프트로만 쓸 수 있다.
        compat: 'prompt-only',
        compatReason: 'markdown 역할 정의 → spawn_agents 역할 프롬프트 또는 단일 모델 단계로 대체',
        triggers: extractTriggerLines(body, 4),
      };
    });
}

function buildCommands() {
  if (!fs.existsSync(COMMANDS_DIR)) return [];
  return fs
    .readdirSync(COMMANDS_DIR)
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => {
      const file = path.join(COMMANDS_DIR, name);
      const { data, body } = parseFrontmatter(fs.readFileSync(file, 'utf8'));
      return {
        id: name.replace(/\.md$/, ''),
        kind: 'command',
        name: data.name || name.replace(/\.md$/, ''),
        description: String(data.description ?? '').trim(),
        path: relative(file),
        // Freebuff Desktop에는 slash-command 실행기가 없다. 절차 문서/워크플로로 읽는다.
        compat: 'workflow',
        compatReason: 'slash command → Router 정책 또는 수동 절차로 변환',
        bytes: Buffer.byteLength(body),
      };
    });
}

function buildRules() {
  const rules = [];
  for (const scope of ['common', 'typescript']) {
    const dir = path.join(RULES_DIR, scope);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir).filter((file) => file.endsWith('.md')).sort()) {
      const file = path.join(dir, name);
      const text = fs.readFileSync(file, 'utf8');
      const title = /^#\s+(.+)$/m.exec(text)?.[1] ?? name;
      rules.push({
        id: `${scope}/${name.replace(/\.md$/, '')}`,
        kind: 'rule',
        scope,
        title,
        path: relative(file),
      });
    }
  }
  return rules;
}

/** 소스가 바뀌면 digest가 바뀐다. check가 Registry 신선도를 판단하는 근거. */
function computeDigest(groups) {
  const signature = Object.values(groups)
    .flat()
    .map((item) => `${item.kind}:${item.id}:${String(item.description ?? item.title ?? '').length}:${item.bytes ?? 0}`)
    .sort()
    .join('\n');
  return sha256(Buffer.from(signature));
}

function installedIds() {
  const dir = path.join(ROOT, '.agents', 'skills');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

function main() {
  const pin = readJson(path.join(DOCS_DIR, '.ecc-pin.json'));
  const sources = skillSources();
  const groups = { skills: buildSkills(), agents: buildAgents(), commands: buildCommands(), rules: buildRules() };
  const seen = new Set();
  for (const skill of groups.skills) {
    if (seen.has(skill.id)) {
      console.error(`스킬 id 충돌: ${skill.id} (${skill.source}). 소스 간 id는 유일해야 한다.`);
      process.exit(1);
    }
    seen.add(skill.id);
  }
  const bySource = groups.skills.reduce((acc, skill) => {
    acc[skill.source] = (acc[skill.source] ?? 0) + 1;
    return acc;
  }, {});
  const digest = computeDigest(groups);
  const installed = installedIds();
  const compatCounts = groups.skills.reduce((acc, skill) => {
    acc[skill.compat] = (acc[skill.compat] ?? 0) + 1;
    return acc;
  }, {});

  const registry = {
    schemaVersion: 1,
    ecc: { version: pin.version, commit: pin.commit, source: pin.source, license: pin.license },
    digest,
    sources: sources.map((source) => ({
      id: source.id,
      label: source.label,
      role: source.role ?? '',
      license: source.license ?? '',
      skillsRoot: source.skillsRoot,
      url: source.url ?? '',
      autoUpdate: source.autoUpdate !== true,
    })),
    counts: {
      skills: groups.skills.length,
      agents: groups.agents.length,
      commands: groups.commands.length,
      rules: groups.rules.length,
      installedNative: installed.length,
      bySource,
    },
    compat: compatCounts,
    installed,
    ...groups,
  };

  writeJson(path.join(DOCS_DIR, 'registry.json'), registry);
  fs.writeFileSync(path.join(DOCS_DIR, 'registry.md'), renderMarkdown(registry));
  console.log(
    `ECC registry: ${registry.counts.skills} skills ${JSON.stringify(bySource)}, ${registry.counts.agents} agents, ` +
      `${registry.counts.commands} commands, ${registry.counts.rules} rules ` +
      `(native ${compatCounts.native ?? 0}, partial ${compatCounts.partial ?? 0}, claude-only ${compatCounts['claude-only'] ?? 0})`,
  );
  console.log(`digest ${digest.slice(0, 12)} → docs/ecc/registry.json`);
}

function renderMarkdown(registry) {
  const lines = [
    '# ECC Registry (자동 생성)',
    '',
    '`npm run ecc:registry`로만 갱신한다. 직접 수정하지 않는다.',
    '',
    `- ECC ${registry.ecc.version} (\`${registry.ecc.commit.slice(0, 12)}\`)`,
    `- skills ${registry.counts.skills} · agents ${registry.counts.agents} · commands ${registry.counts.commands} · rules ${registry.counts.rules}`,
    `- 네이티브 설치 ${registry.counts.installedNative}개 (\`* \` 표시)`,
    `- 소스: ${(registry.sources ?? []).map((source) => `${source.id} ${registry.counts.bySource?.[source.id] ?? 0}`).join(' · ')}`,
    `- 호환 등급: native ${registry.compat.native ?? 0} / partial ${registry.compat.partial ?? 0} / claude-only ${registry.compat['claude-only'] ?? 0}`,
    '',
    '## Skills',
    '',
    '| | id | 소스 | 호환 | 위험 | 설명 |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  const installed = new Set(registry.installed);
  for (const skill of registry.skills) {
    const mark = installed.has(skill.id) ? '*' : '';
    const desc = skill.description.replace(/\|/g, '\\|').slice(0, 110);
    lines.push(`| ${mark} | \`${skill.id}\` | ${skill.source ?? 'ecc'} | ${skill.compat} | ${skill.risk} | ${desc} |`);
  }
  lines.push('', '## Agents', '', '| id | 모델 | 도구 | 호환 |', '| --- | --- | --- | --- |');
  for (const agent of registry.agents) {
    lines.push(`| \`${agent.id}\` | ${agent.model || '-'} | ${agent.tools.join(', ') || '-'} | ${agent.compat} |`);
  }
  lines.push('', '## Commands', '', '| id | 변환 |', '| --- | --- |');
  for (const command of registry.commands) {
    lines.push(`| \`${command.id}\` | ${command.compat} |`);
  }
  lines.push('', '## Rules', '', '| id | 제목 |', '| --- | --- |');
  for (const rule of registry.rules) {
    lines.push(`| \`${rule.id}\` | ${rule.title} |`);
  }
  return `${lines.join('\n')}\n`;
}

main();
