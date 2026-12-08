/**
 * Paper card content template.
 *
 * The template is the Markdown body only (no YAML frontmatter). It is used for
 * newly created paper cards only. Updating an existing card keeps that card's
 * own preface, section order and unknown sections; managed sections only get
 * their content refreshed. Metadata lines rendered from the template are a
 * creation-time snapshot, not a promise to stay in sync with frontmatter.
 *
 * This module is deliberately standalone: plain JavaScript, no imports, no
 * eval, no external template engine. Values are inserted exactly once, so a
 * value that happens to contain `{{...}}` stays literal Markdown text.
 */

export const PAPER_TEMPLATE_FILENAME = 'paper-template.md';

export const PAPER_TEMPLATE_MAX_BYTES = 64 * 1024;
const TEMPLATE_MAX_BYTES = PAPER_TEMPLATE_MAX_BYTES;
const OUTPUT_MAX_BYTES = 1024 * 1024;

/* The generated sections that must appear as level-2 headings exactly once.
 * Custom level-2 headings may be added around them. */
const RESERVED_HEADINGS = Object.freeze([
  '摘要',
  'AI 总结',
  '方法与关键假设',
  '局限与适用边界',
  '与我研究的关系',
  '主张与证据',
  '引用',
  '我的笔记',
]);

const SECTION_PLACEHOLDERS = Object.freeze({
  abstract: '摘要',
  summary: 'AI 总结',
  methods: '方法与关键假设',
  limitations: '局限与适用边界',
  relevance: '与我研究的关系',
  claims: '主张与证据',
  citation: '引用',
  my_notes: '我的笔记',
});

const FRONT_PLACEHOLDERS = Object.freeze([
  'title', 'authors', 'year', 'venue', 'doi', 'arxiv_id', 'url', 'pdf', 'topics', 'paper_id', 'citekey',
]);

const SUPPORTED_PLACEHOLDERS = new Set([...FRONT_PLACEHOLDERS, ...Object.keys(SECTION_PLACEHOLDERS)]);
const PLACEHOLDER_PATTERN = /\{\{\s*([^{}]*?)\s*\}\}/g;
const HEADING_PATTERN = /^##\s+(.+?)\s*$/;

class PaperTemplateError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PaperTemplateError';
    this.code = 'INVALID_PAPER_TEMPLATE';
  }
}

function fail(message) {
  throw new PaperTemplateError(message);
}

function frontText(value) {
  if (value === undefined || value === null) return '';
  if (Array.isArray(value)) {
    return value.filter((item) => item !== undefined && item !== null).map((item) => String(item)).join(', ');
  }
  return String(value);
}

function sectionText(sections, heading) {
  if (!sections) return '';
  let value;
  if (sections instanceof Map) value = sections.get(heading);
  else if (typeof sections === 'object') value = sections[heading];
  if (value === undefined || value === null) return '';
  return String(value);
}

function validateNoFrontmatter(template) {
  const withoutBom = template.replace(/^\uFEFF/, '');
  const firstContentLine = withoutBom.split(/\r?\n/).find((line) => line.trim() !== '');
  if (firstContentLine !== undefined && /^---[ \t]*$/.test(firstContentLine)) {
    fail('模板必须是正文，不能包含 YAML frontmatter（首个非空行不能是 ---）。');
  }
}

function collectHeadings(template) {
  const headings = [];
  let fence = null, titles = 0;
  for (const line of template.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1][0] === fence.char && marker[1].length >= fence.length && !marker[2].trim()) fence = null;
      continue;
    }
    if (marker) { fence = { char: marker[1][0], length: marker[1].length }; continue; }
    if (/^#\s+/.test(line)) titles++;
    const match = HEADING_PATTERN.exec(line);
    if (match) headings.push(match[1]);
  }
  return { headings, titles };
}

function validateHeadings(template) {
  const { headings, titles } = collectHeadings(template);
  if (titles !== 1) fail('模板必须包含且仅包含一个一级标题（例如 # {{title}}）。');
  const counts = new Map();
  for (const heading of headings) counts.set(heading, (counts.get(heading) ?? 0) + 1);
  const missing = RESERVED_HEADINGS.filter((heading) => !counts.has(heading));
  if (missing.length) {
    fail(`模板缺少保留章节标题：${missing.map((heading) => `## ${heading}`).join('、')}。`);
  }
  const duplicated = RESERVED_HEADINGS.filter((heading) => (counts.get(heading) ?? 0) > 1);
  if (duplicated.length) {
    fail(`模板重复了保留章节标题：${duplicated.map((heading) => `## ${heading}`).join('、')}。`);
  }
}

function validatePlaceholders(template) {
  const unknown = new Set();
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    const name = match[1];
    if (!SUPPORTED_PLACEHOLDERS.has(name)) unknown.add(name);
  }
  if (unknown.size) {
    fail(`模板包含未知占位符：${[...unknown].map((name) => `{{${name}}}`).join('、')}。`);
  }
}

/**
 * Render a paper-card template.
 *
 * @param {string} template Markdown body template.
 * @param {{front?: object, sections?: Map<string, string>}} input Metadata from
 *   the paper frontmatter and the generated sections (heading -> Markdown body).
 * @returns {string} The rendered Markdown body.
 * @throws {Error & {code: 'INVALID_PAPER_TEMPLATE'}}
 */
export function renderPaperTemplate(template, { front = {}, sections = new Map() } = {}) {
  if (typeof template !== 'string') fail('模板必须是字符串。');
  if (!template.trim()) fail('模板不能为空。');
  if (Buffer.byteLength(template, 'utf8') > TEMPLATE_MAX_BYTES) {
    fail(`模板超过 ${TEMPLATE_MAX_BYTES} 字节（64 KiB）上限。`);
  }

  validateNoFrontmatter(template);
  validatePlaceholders(template);
  validateHeadings(template);

  const source = front && typeof front === 'object' ? front : {};
  const values = {
    title: frontText(source.title),
    authors: frontText(source.authors),
    year: frontText(source.year),
    venue: frontText(source.venue),
    doi: frontText(source.doi),
    arxiv_id: frontText(source.arxiv_id),
    url: frontText(source.url),
    pdf: frontText(source.pdf),
    topics: frontText(source.topics),
    paper_id: frontText(source.paper_id),
    citekey: frontText(source.citekey),
  };
  for (const [placeholder, heading] of Object.entries(SECTION_PLACEHOLDERS)) {
    values[placeholder] = sectionText(sections, heading);
  }

  // A single replace pass: replacement text is inserted verbatim and is never
  // scanned again, so metadata cannot inject further template placeholders.
  const rendered = template.replace(PLACEHOLDER_PATTERN, (match, name) => {
    if (!Object.hasOwn(values, name)) fail(`未知占位符：{{${name}}}。`);
    return values[name];
  });

  if (Buffer.byteLength(rendered, 'utf8') > OUTPUT_MAX_BYTES) {
    fail(`渲染结果超过 ${OUTPUT_MAX_BYTES} 字节（1 MiB）上限。`);
  }
  return rendered;
}

export const DEFAULT_PAPER_TEMPLATE = `<!--
论文卡片正文模板：仅用于新建卡片；已有论文更新沿用该卡片自身的开头、章节顺序与自定义章节，只刷新受管理章节内容，并保留「我的笔记」。
标题行和八个保留二级章节标题必须各出现一次：摘要、AI 总结、方法与关键假设、局限与适用边界、与我研究的关系、主张与证据、引用、我的笔记。
可以调整章节顺序、新增自定义二级章节；固定说明请放前言、自定义节或「我的笔记」，系统章节内容会被后续回填替换。本默认模板可以直接编辑。
支持的双花括号占位符：title、authors、year、venue、doi、arxiv_id、url、pdf、topics、paper_id、citekey、abstract、summary、methods、limitations、relevance、claims、citation、my_notes。
正文中的元数据是新建时的快照；frontmatter 才是元数据真相，更新论文不会回写这些行。
元数据按普通 Markdown 文本填入；不执行脚本，填入内容不会再次作为模板展开。
-->
# {{title}}

- 作者：{{authors}}
- 年份：{{year}}
- 期刊或来源：{{venue}}
- DOI：{{doi}}
- arXiv：{{arxiv_id}}
- 链接：{{url}}
- PDF：{{pdf}}
- 主题：{{topics}}
- 论文 ID：{{paper_id}}
- 引用键：{{citekey}}

## 摘要

{{abstract}}

## AI 总结

{{summary}}

## 方法与关键假设

{{methods}}

## 局限与适用边界

{{limitations}}

## 与我研究的关系

{{relevance}}

## 主张与证据

{{claims}}

## 引用

{{citation}}

## 我的笔记

{{my_notes}}
`;
