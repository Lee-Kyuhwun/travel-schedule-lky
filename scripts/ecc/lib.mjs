// ECC × Freebuff 호환 계층의 공통 유틸.
// ECC의 SKILL.md/agent md/rules md를 파싱해 Registry를 만들고, Router가 같은
// 파싱 결과를 재사용한다. 외부 의존성 없이 Node 표준 라이브러리만 쓴다.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// scripts/ecc/lib.mjs → 프로젝트 루트
export const ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const ECC_DIR = path.join(ROOT, 'vendor', 'ecc');
export const DOCS_DIR = path.join(ROOT, 'docs', 'ecc');
export const SKILL_INSTALL_DIR = path.join(ROOT, '.agents', 'skills');
export const SKILL_SOURCES_FILE = path.join(ROOT, 'docs', 'skills', 'sources.json');

/**
 * 설치된 스킬 소스 목록. ECC + vendor/skills/* 를 같은 형식으로 다룬다.
 * sources.json이 없으면 ECC만 쓰는 예전 동작으로 되돌아간다(하위 호환).
 */
export function skillSources() {
  const fallback = [
    { id: 'ecc', label: 'Everything Claude Code', role: '기본', skillsRoot: 'vendor/ecc/skills', license: 'MIT' },
  ];
  if (!fs.existsSync(SKILL_SOURCES_FILE)) return fallback.map((s) => ({ ...s, absRoot: path.join(ROOT, s.skillsRoot) }));
  const data = readJson(SKILL_SOURCES_FILE);
  return (data.sources ?? fallback).map((source) => ({
    ...source,
    absRoot: path.join(ROOT, source.skillsRoot),
    absPin: source.pin ? path.join(ROOT, source.pin) : null,
  }));
}

/** id가 어느 소스에 속하는지 찾는다. 명시 목록이 없는 소스(ECC)가 나머지를 맡는다. */
export function sourceForSkill(sources, id) {
  return sources.find((source) => Array.isArray(source.skills) && source.skills.includes(id)) ?? sources.find((source) => !Array.isArray(source.skills));
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

/**
 * ECC frontmatter는 YAML 전체가 아니라 `key: value` + `metadata:` 하위 블록만 쓴다.
 * 전체 YAML 파서를 의존성으로 들이지 않기 위해 필요한 형태만 처리한다.
 */
export function parseFrontmatter(text) {
  const normalized = text.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) return { data: {}, body: normalized };
  const end = normalized.indexOf('\n---', 4);
  if (end === -1) return { data: {}, body: normalized };
  const raw = normalized.slice(4, end);
  const body = normalized.slice(normalized.indexOf('\n', end + 1) + 1);
  const data = {};
  const lines = raw.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i]);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (rawValue === '') {
      // 하위 블록(metadata: 등)은 들여쓰기된 `k: v`만 수집한다.
      const nested = {};
      while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) {
        i += 1;
        const child = /^\s+([A-Za-z_][\w-]*):\s*(.*)$/.exec(lines[i]);
        if (child) nested[child[1]] = unquote(child[2]);
      }
      data[key] = nested;
      continue;
    }
    if (rawValue === '>' || rawValue === '|') {
      const parts = [];
      while (i + 1 < lines.length && /^\s{2,}\S/.test(lines[i + 1])) {
        i += 1;
        parts.push(lines[i].trim());
      }
      data[key] = parts.join(rawValue === '|' ? '\n' : ' ');
      continue;
    }
    data[key] = unquote(rawValue);
  }
  return { data, body };
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

/** `## When to Use` 같은 절의 첫 불릿/문장을 뽑아 검색 신호로 쓴다. */
export function extractTriggerLines(body, max = 8) {
  const lines = body.split('\n');
  const triggers = [];
  let inSection = false;
  for (const line of lines) {
    const heading = /^#{2,3}\s+(.*)$/.exec(line);
    if (heading) {
      inSection = /when to (use|activate)|사용할 때|언제 사용/i.test(heading[1]);
      continue;
    }
    if (!inSection) continue;
    const bullet = /^\s*[-*]\s+(.+)$/.exec(line);
    if (bullet) {
      triggers.push(stripMarkdown(bullet[1]));
    } else if (/^\s*[A-Za-z가-힣].{10,}$/.test(line) && !line.startsWith('#')) {
      triggers.push(stripMarkdown(line));
    }
    if (triggers.length >= max) break;
  }
  return triggers.filter(Boolean);
}

export function stripMarkdown(text) {
  return text
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_]{1,3}/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'when', 'use', 'using', 'used',
  'your', 'you', 'are', 'not', 'but', 'can', 'will', 'should', 'must', 'have', 'has', 'had',
  'its', 'it', 'is', 'be', 'as', 'at', 'an', 'a', 'of', 'to', 'in', 'on', 'or', 'by', 'if',
  'any', 'all', 'each', 'more', 'than', 'then', 'so', 'such', 'also', 'only', 'how', 'what',
  'which', 'who', 'where', 'why', 'do', 'does', 'done', 'make', 'making', 'need', 'needs',
  'want', 'wants', 'user', 'users', 'task', 'tasks', 'work', 'works', 'skill', 'skills',
  'code', 'file', 'files', 'project', 'projects', 'existing', 'new', 'own', 'via', 'per',
  '그리고', '또는', '있는', '없는', '한다', '했다', '해서', '하면', '에서', '으로', '하는',
  '것을', '것은', '위해', '대한', '관련', '좀', '해줘', '해주세요', '부탁', '작업',
]);

/**
 * 키워드 매칭만으로는 "수정" 같은 일반어가 과대평가된다.
 * 소문자 영숫자/한글 토큰으로 나누고 불용어와 1글자를 버린다.
 * 어간 축약(복수형 s 제거)은 하지 않는다 — `windows`→`window`처럼 플랫폼 이름이
 * 깨져 스택 판별이 틀리는 부작용이 있었다.
 */
export function tokenize(text) {
  const tokens = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, ' ')
    .split(' ')
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
  return [...new Set(tokens)];
}

/**
 * 한글 요청과 영어 스킬 설명 사이의 간극을 줄이는 별칭표.
 * Router는 사용자 요청 토큰만 확장한다 (스킬 쪽은 이미 영어로 쓰여 있다).
 */
const TOKEN_ALIASES = {
  '캐싱': ['cache', 'caching'],
  '캐시': ['cache'],
  '성능': ['performance'],
  '최적화': ['optimization', 'optimize'],
  '오류': ['bug', 'error'],
  '에러': ['error'],
  '버그': ['bug'],
  '수정': ['fix'],
  '고치': ['fix'],
  '실패': ['fail', 'failing'],
  '테스트': ['test', 'testing'],
  '지도': ['map'],
  '마커': ['marker'],
  '클릭': ['click'],
  '화면': ['ui', 'screen'],
  '디자인': ['design'],
  '레이아웃': ['layout'],
  '접근성': ['accessibility', 'a11y'],
  '반응형': ['responsive'],
  '보안': ['security'],
  '취약': ['vulnerability'],
  '점검': ['review', 'audit'],
  '마이그레이션': ['migration'],
  '스키마': ['schema'],
  '쿼리': ['query'],
  '추천': ['recommendation', 'ranking'],
  '알고리즘': ['algorithm'],
  '랭킹': ['ranking'],
  '배포': ['deploy', 'deployment'],
  '문서': ['docs', 'documentation'],
  '위키': ['wiki'],
  '조사': ['research'],
  '리서치': ['research'],
  '구현': ['implement'],
  '추가': ['add'],
  '기능': ['feature'],
  '리팩토링': ['refactor'],
  '중복': ['duplication'],
  '호출': ['request', 'call'],
  '할당량': ['quota'],
};

export function expandTokens(tokens) {
  const expanded = new Set(tokens);
  for (const token of tokens) {
    // "캐싱을", "지도에서"처럼 조사가 붙은 경우도 잡기 위해 접두 일치를 허용한다.
    for (const [korean, aliases] of Object.entries(TOKEN_ALIASES)) {
      if (token.startsWith(korean)) for (const alias of aliases) expanded.add(alias);
    }
  }
  return [...expanded];
}

/**
 * 어간을 일괄 삭제하지 않고 비교 시점에만 단수/복수/진행형을 허용한다.
 * `windows`는 그대로 두면서 `migration`↔`migrations`, `test`↔`testing`을 맞춘다.
 */
export function sameToken(a, b) {
  if (a === b) return true;
  if (a.length < 3 || b.length < 3) return false;
  return a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es` || a === `${b}ing` || b === `${a}ing`;
}

export function includesToken(tokens, token) {
  return tokens.some((candidate) => sameToken(candidate, token));
}

export function jaccard(a, b) {
  if (!a.length || !b.length) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const value of setA) if (setB.has(value)) intersection += 1;
  return intersection / (setA.size + setB.size - intersection);
}

/** 스킬 디렉터리에서 SKILL.md 외 리소스 목록을 상대 경로로 모은다. */
export function listResources(dir) {
  const resources = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name !== 'SKILL.md') resources.push(path.relative(dir, full).split(path.sep).join('/'));
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return resources.sort();
}

export function exists(file) {
  return fs.existsSync(file);
}

export function listDirs(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}
