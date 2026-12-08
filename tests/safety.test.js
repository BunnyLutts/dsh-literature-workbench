import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  createService, createToolDefinitions, parseFrontmatter, splitSections,
} from '../core.js';

const DOI = '10.48550/arXiv.2005.11401';
const PAPER = {
  title: 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks',
  authors: ['Patrick Lewis'],
  year: 2020,
  doi: DOI,
  abstract: 'We introduce RAG models where the parametric memory is a pre-trained seq2seq model.',
  summary: '初始总结。',
  methods: '初始方法。',
};

async function environment() {
  const base = await mkdtemp(join(tmpdir(), 'lw-safety-'));
  const vault = join(base, 'Vault');
  await mkdir(join(vault, '.obsidian'), { recursive: true });
  const configPath = join(base, 'settings.json');
  const service = createService({ configPath });
  await service.setup({ vault });
  return { base, vault, configPath, service };
}

function section(body, heading) {
  return splitSections(body).find((entry) => entry.heading === heading)?.content ?? '';
}

test('concurrent field updates to the same paper across service instances keep both fields', async () => {
  const { vault, configPath, service } = await environment();
  const other = createService({ configPath });
  const first = await service.savePaper(PAPER);

  const [summaryResult, methodsResult] = await Promise.all([
    service.savePaper({ doi: DOI, title: PAPER.title, summary: '并发写入的总结。' }),
    other.savePaper({ doi: DOI, title: PAPER.title, methods: '并发写入的方法。' }),
  ]);
  assert.equal(summaryResult.paper_id, first.paper_id);
  assert.equal(methodsResult.paper_id, first.paper_id);

  const note = parseFrontmatter(await readFile(join(vault, first.path), 'utf8'));
  assert.equal(note.fields.paper_id, first.paper_id);
  assert.equal(section(note.body, 'AI 总结'), '并发写入的总结。');
  assert.equal(section(note.body, '方法与关键假设'), '并发写入的方法。');
  assert.match(section(note.body, '摘要'), /parametric memory/);

  const reread = await other.read({ paper_id: first.paper_id });
  assert.equal(reread.frontmatter.doi, DOI);
});

test('a failed save releases the vault lock for the next call', async () => {
  const { vault, configPath, service } = await environment();
  const other = createService({ configPath });

  const [failed, saved] = await Promise.allSettled([
    service.savePaper({}),
    other.savePaper({ title: 'Failure then success', authors: ['Someone'], year: 2024 }),
  ]);
  assert.equal(failed.status, 'rejected');
  assert.equal(failed.reason.code, 'INVALID_ARGUMENT');
  assert.equal(saved.status, 'fulfilled');

  const afterFailure = await service.savePaper({ title: 'Failure then success', summary: '失败后仍然可写。' });
  assert.equal(afterFailure.created, false);
  const { body } = parseFrontmatter(await readFile(join(vault, afterFailure.path), 'utf8'));
  assert.equal(section(body, 'AI 总结'), '失败后仍然可写。');
});

test('a throwing sandbox policy check refuses writes with PERMISSION_UNAVAILABLE and writes no file', async () => {
  const { vault, service } = await environment();
  const ctx = {
    get(key) {
      if (key !== 'sandboxPolicy') return undefined;
      return {
        async resolve() {
          throw new Error('policy backend offline');
        },
      };
    },
  };
  const tools = createToolDefinitions(ctx, { service });
  const savePaper = tools.find((tool) => tool.name === 'literature_save_paper');
  const exec = { agent: { id: 'agent-1', session: { id: 'session-1' } } };

  const denied = await savePaper.execute({ title: 'Must not be written' }, exec);
  assert.equal(denied.ok, false);
  assert.equal(denied.error.code, 'PERMISSION_UNAVAILABLE');
  assert.match(denied.error.message, /拒绝写入/);
  assert.deepEqual(await readdir(join(vault, 'Literature', 'papers')), []);
});

test('fenced headings in user notes and custom sections survive a summary update', async () => {
  const { vault, service } = await environment();
  const saved = await service.savePaper(PAPER);
  const notePath = join(vault, saved.path);
  let text = await readFile(notePath, 'utf8');

  text = text.replace('<!-- 你的笔记写在这里；工具更新论文时不会覆盖本节。 -->', [
    '我自己的笔记。',
    '',
    '```markdown',
    '# 代码里的标题',
    '## 我的笔记',
    '代码中的示例笔记',
    '```',
  ].join('\n'));

  // A fence before the first real section: its `#` must not become the card title.
  text = text.replace('\n## 摘要\n', [
    '',
    '~~~markdown',
    '# 前言里的代码标题',
    '## 摘要',
    '前言代码里的示例',
    '~~~~',
    '',
    '## 摘要',
    '',
  ].join('\n'));

  text += '\n## 自定义节\n\n~~~text\n## 摘要\n自定义代码里的示例\n~~~~\n';
  await writeFile(notePath, text);

  await service.savePaper({ doi: DOI, title: '更新后的标题', summary: '更新后的总结。' });
  const { fields, body } = parseFrontmatter(await readFile(notePath, 'utf8'));

  assert.equal(fields.title, '更新后的标题');
  assert.match(body, /# 更新后的标题/);
  assert.match(body, /# 前言里的代码标题/);
  assert.match(body, /# 代码里的标题/);

  const headings = splitSections(body).map((entry) => entry.heading);
  assert.equal(headings.filter((heading) => heading === '摘要').length, 1);
  assert.equal(headings.filter((heading) => heading === '我的笔记').length, 1);
  assert.equal(headings.includes('代码里的标题'), false);
  assert.equal(section(body, 'AI 总结'), '更新后的总结。');
  assert.match(section(body, '摘要'), /parametric memory/);

  const notes = section(body, '我的笔记');
  assert.match(notes, /我自己的笔记。/);
  assert.match(notes, /## 我的笔记\n代码中的示例笔记/);

  const custom = section(body, '自定义节');
  assert.match(custom, /## 摘要\n自定义代码里的示例/);
  assert.match(custom, /~~~~/);
});
