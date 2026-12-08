import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_PAPER_TEMPLATE,
  PAPER_TEMPLATE_FILENAME,
  renderPaperTemplate,
} from '../paper-template.js';

test('template heading validation ignores fenced examples but requires real reserved headings', () => {
  const examples = '\n```markdown\n# example\n## 摘要\n```\n~~~\n## 我的笔记\n~~~\n';
  assert.doesNotThrow(() => renderPaperTemplate(DEFAULT_PAPER_TEMPLATE + examples));
  const missing = DEFAULT_PAPER_TEMPLATE.replace('## 摘要\n', '### 摘要\n');
  assert.throws(() => renderPaperTemplate(missing + examples), (error) => error.code === 'INVALID_PAPER_TEMPLATE' && error.message.includes('缺少'));
});

test('template requires exactly one real level-one title', () => {
  assert.throws(() => renderPaperTemplate(DEFAULT_PAPER_TEMPLATE.replace('# {{title}}\n', '')), { code: 'INVALID_PAPER_TEMPLATE' });
  assert.throws(() => renderPaperTemplate(DEFAULT_PAPER_TEMPLATE + '\n# second\n'), { code: 'INVALID_PAPER_TEMPLATE' });
});

const FRONT = {
  title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
  authors: ['Patrick Lewis', 'Ethan Perez'],
  year: 2020,
  venue: 'NeurIPS',
  doi: '10.48550/arXiv.2005.11401',
  arxiv_id: '2005.11401',
  url: 'https://arxiv.org/abs/2005.11401',
  pdf: 'Literature/assets/Lewis2020Retrieval.pdf',
  topics: ['RAG', '检索增强'],
  paper_id: 'p-1234567890abcdef',
  citekey: 'Lewis2020Retrieval',
};

const RESERVED_HEADINGS = [
  '摘要',
  'AI 总结',
  '方法与关键假设',
  '局限与适用边界',
  '与我研究的关系',
  '主张与证据',
  '引用',
  '我的笔记',
];

const SECTION_PLACEHOLDERS = {
  摘要: 'abstract',
  'AI 总结': 'summary',
  方法与关键假设: 'methods',
  局限与适用边界: 'limitations',
  与我研究的关系: 'relevance',
  主张与证据: 'claims',
  引用: 'citation',
  我的笔记: 'my_notes',
};

function sampleSections() {
  return new Map([
    ['摘要', '这是一段摘要正文。'],
    ['AI 总结', '这是 AI 总结正文。'],
    ['方法与关键假设', '这是方法与关键假设正文。'],
    ['局限与适用边界', '这是局限与适用边界正文。'],
    ['与我研究的关系', '这是与我研究的关系正文。'],
    ['主张与证据', '- **主张**：主张内容。\n  - 证据：逐字证据。'],
    ['引用', '- Obsidian：`[[Lewis2020Retrieval]]`\n\n```bibtex\n@article{Lewis2020Retrieval}\n```'],
    ['我的笔记', '<!-- 你的笔记写在这里 -->\n我的笔记正文，更新时不覆盖。'],
  ]);
}

function headingsOf(markdown) {
  return markdown.split(/\r?\n/)
    .map((line) => /^##\s+(.+?)\s*$/.exec(line))
    .filter(Boolean)
    .map((match) => match[1]);
}

function templateErrorPattern() {
  return { code: 'INVALID_PAPER_TEMPLATE' };
}

test('the template filename is fixed to paper-template.md', () => {
  assert.equal(PAPER_TEMPLATE_FILENAME, 'paper-template.md');
});

test('the default template renders the title, metadata, every generated section and user notes', () => {
  const rendered = renderPaperTemplate(DEFAULT_PAPER_TEMPLATE, {
    front: FRONT,
    sections: sampleSections(),
  });

  assert.ok(rendered.startsWith('<!--'), 'HTML guidance comments are preserved');
  assert.match(rendered, /仅用于新建卡片/);
  assert.match(rendered, /保留二级章节标题/);
  assert.match(rendered, /默认模板(?:也)?可以直接编辑/);
  assert.match(rendered, /系统章节内容会被后续回填替换/);

  assert.ok(rendered.includes(`# ${FRONT.title}`), 'renders the level-1 title');
  assert.ok(rendered.includes('Patrick Lewis, Ethan Perez'));
  assert.ok(rendered.includes('2020'));
  assert.ok(rendered.includes('NeurIPS'));
  assert.ok(rendered.includes(FRONT.doi));
  assert.ok(rendered.includes(FRONT.arxiv_id));
  assert.ok(rendered.includes(FRONT.url));
  assert.ok(rendered.includes(`- PDF：${FRONT.pdf}`), 'renders the archived PDF link line');
  assert.ok(rendered.includes('RAG, 检索增强'));
  assert.ok(rendered.includes(FRONT.paper_id));
  assert.ok(rendered.includes(FRONT.citekey));

  for (const heading of RESERVED_HEADINGS) {
    assert.equal(headingsOf(rendered).filter((item) => item === heading).length, 1, `## ${heading} appears once`);
  }
  for (const [heading, text] of sampleSections()) {
    assert.ok(rendered.includes(`## ${heading}`), `renders ## ${heading}`);
    assert.ok(rendered.includes(text), `renders the body of ## ${heading}`);
  }
  assert.ok(rendered.includes('我的笔记正文，更新时不覆盖。'));
});

test('custom templates may reorder reserved sections and add custom sections', () => {
  const order = ['我的笔记', '摘要', 'AI 总结', '方法与关键假设', '局限与适用边界', '与我研究的关系', '主张与证据', '引用'];
  const generated = order
    .map((heading) => `## ${heading}\n\n{{${SECTION_PLACEHOLDERS[heading]}}}`)
    .join('\n\n');
  const template = `# {{title}}\n\n## 自定义信息\n\n固定文字：{{venue}}\n\n${generated}\n\n## 自定义附录\n\n附录内容。\n`;

  const rendered = renderPaperTemplate(template, { front: FRONT, sections: sampleSections() });

  assert.ok(rendered.indexOf('## 我的笔记') < rendered.indexOf('## 摘要'), 'moved section keeps the requested order');
  assert.ok(rendered.includes('## 自定义信息'));
  assert.ok(rendered.includes('固定文字：NeurIPS'));
  assert.ok(rendered.includes('## 自定义附录'));
  assert.ok(rendered.includes('附录内容。'));
  assert.deepEqual(headingsOf(rendered), ['自定义信息', ...order, '自定义附录']);
});

test('inserted values are not expanded recursively', () => {
  const front = { ...FRONT, title: '标题 {{year}} 不展开', authors: ['{{citekey}}'] };
  const sections = sampleSections();
  sections.set('AI 总结', '总结引用 {{title}} 和 {{doi}}，也保持字面量。');

  const rendered = renderPaperTemplate(DEFAULT_PAPER_TEMPLATE, { front, sections });

  assert.ok(rendered.includes('# 标题 {{year}} 不展开'));
  assert.ok(rendered.includes('- 作者：{{citekey}}'));
  assert.ok(rendered.includes('总结引用 {{title}} 和 {{doi}}，也保持字面量。'));
  assert.ok(!rendered.includes('# 标题 2020 不展开'), 'metadata is not used as a template');
});

test('unknown placeholders are rejected', () => {
  const template = DEFAULT_PAPER_TEMPLATE.replace('# {{title}}', '# {{title}} {{unknown_field}}');
  assert.throws(
    () => renderPaperTemplate(template, { front: FRONT, sections: sampleSections() }),
    templateErrorPattern(),
  );
});

test('missing reserved section headings are rejected', () => {
  const template = DEFAULT_PAPER_TEMPLATE.replace('## 摘要\n\n', '');
  assert.ok(!template.includes('## 摘要\n'));
  assert.throws(
    () => renderPaperTemplate(template, { front: FRONT, sections: sampleSections() }),
    templateErrorPattern(),
  );
});

test('duplicate reserved section headings are rejected', () => {
  const template = DEFAULT_PAPER_TEMPLATE.replace('## 摘要\n\n', '## 摘要\n\n## 摘要\n\n');
  assert.throws(
    () => renderPaperTemplate(template, { front: FRONT, sections: sampleSections() }),
    templateErrorPattern(),
  );
});

test('templates with YAML frontmatter are rejected', () => {
  const template = `---\ntitle: injected\n---\n\n${DEFAULT_PAPER_TEMPLATE}`;
  assert.throws(
    () => renderPaperTemplate(template, { front: FRONT, sections: sampleSections() }),
    templateErrorPattern(),
  );
});

test('templates longer than 64 KiB are rejected before rendering', () => {
  const template = 'x'.repeat(64 * 1024 + 1);
  assert.throws(
    () => renderPaperTemplate(template, { front: FRONT, sections: sampleSections() }),
    templateErrorPattern(),
  );
});

test('rendered output larger than 1 MiB is rejected', () => {
  const front = { ...FRONT, title: 'x'.repeat(1024 * 1024 + 1) };
  assert.throws(
    () => renderPaperTemplate(DEFAULT_PAPER_TEMPLATE, { front, sections: sampleSections() }),
    templateErrorPattern(),
  );
});
