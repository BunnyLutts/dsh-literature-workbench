import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService, createToolDefinitions } from '../core.js';

async function makeVault() {
  const base = await mkdtemp(join(tmpdir(), 'lw-note-edit-'));
  const vault = join(base, 'Vault');
  await mkdir(vault);
  const service = createService({ configPath: join(base, 'settings.json') });
  await service.setup({ vault });
  return { service, vault, base };
}
async function paperFile(vault, citekey) {
  return join(vault, 'Literature', 'papers', `${citekey}.md`);
}

test('inline edits rewrite only the changed sections and preserve the rest', async () => {
  const { service, vault } = await makeVault();
  const paper = await service.savePaper({
    title: 'Editable paper',
    abstract: 'Source abstract.',
    summary: 'old summary',
    methods: 'old methods',
    limitations: 'old limits',
    relevance: 'old relation',
    claims: [{ claim: 'c1', evidence: 'Source abstract.', locator: 'abstract' }],
  });
  const file = await paperFile(vault, paper.citekey);
  const original = await readFile(file, 'utf8');
  await writeFile(file, original.replace('## 我的笔记', '## 自定义小节\n\nkeep me\n\n## 我的笔记\n\nold note'));

  const result = await service.updatePaperContent({ paper_id: paper.paper_id, summary: 'new summary', my_notes: 'new note' });
  assert.equal(result.changed, true);
  assert.deepEqual([...result.sections].sort(), ['AI 总结', '我的笔记'].sort());
  const body = await readFile(file, 'utf8');
  assert.match(body, /## AI 总结\n\nnew summary/);
  assert.match(body, /## 我的笔记\n\nnew note/);
  assert.match(body, /## 自定义小节\n\nkeep me/);
  assert.match(body, /## 方法与关键假设\n\nold methods/);
  assert.match(body, /## 局限与适用边界\n\nold limits/);
  assert.match(body, /## 与我研究的关系\n\nold relation/);
  assert.match(body, /## 主张与证据/);
  assert.match(body, /Source abstract\./);
  assert.match(body, /## 引用/);

  const again = await service.updatePaperContent({ paper_id: paper.paper_id, summary: 'new summary', my_notes: 'new note' });
  assert.equal(again.changed, false, 'unchanged content does not rewrite the file');

  const cleared = await service.updatePaperContent({ paper_id: paper.paper_id, my_notes: '' });
  assert.equal(cleared.changed, true);
  assert.match(await readFile(file, 'utf8'), /## 我的笔记\n*$/);
});

test('discussion exposes the note revision and save-paper reports changed sections', async () => {
  const { service } = await makeVault();
  const paper = await service.savePaper({ title: 'Syncable paper', summary: 'old summary' });
  const first = await service.run('discussion', { paper_id: paper.paper_id });
  assert.match(first.updated, /^\d{4}-\d{2}-\d{2}T/);
  const result = await service.savePaper({ title: 'Syncable paper', summary: 'new summary' });
  assert.deepEqual([...result.changed_sections].sort(), ['AI 总结']);
  const second = await service.run('discussion', { paper_id: paper.paper_id });
  assert.notEqual(second.updated, first.updated);
});

test('free-form sections append without a fixed template and protect system headings', async () => {
  const { service } = await makeVault();
  const paper = await service.savePaper({ title: 'Free form paper', summary: 'summary' });
  const first = await service.savePaper({ title: 'Free form paper', sections: [{ heading: '讨论记录 2026-11-03', content: 'Q5: TCP-only 时代的风险。' }] });
  assert(first.changed_sections.includes('讨论记录 2026-11-03'));
  const second = await service.savePaper({ title: 'Free form paper', sections: [{ heading: '讨论记录 2026-11-03', content: '补充：QUIC 章节的页码需要核对。' }] });
  assert(second.changed_sections.includes('讨论记录 2026-11-03'));
  const read = await service.read({ paper_id: paper.paper_id });
  assert.match(read.body, /## 讨论记录 2026-11-03/);
  assert.match(read.body, /Q5: TCP-only 时代的风险。/);
  assert.match(read.body, /补充：QUIC 章节的页码需要核对。/);
  assert.match(read.body, /## 我的笔记/);
  await assert.rejects(service.savePaper({ title: 'Free form paper', sections: [{ heading: '我的笔记', content: 'x' }] }), /不能写入系统章节/);
  await assert.rejects(service.savePaper({ title: 'Free form paper', sections: [{ heading: 'AI 总结', content: 'x' }] }), /不能写入系统章节/);
  await assert.rejects(service.savePaper({ title: 'Free form paper', sections: [{ heading: 'X', content: '' }] }), /sections\[0\]\.content/);
  await assert.rejects(service.savePaper({ title: 'Free form paper', sections: [{ heading: 'X', content: 'y', mode: 'replace' }] }), /未知字段/);
});

test('a brand new card can carry free-form sections too', async () => {
  const { service } = await makeVault();
  const paper = await service.savePaper({ title: 'Fresh free form', summary: 'summary', sections: [{ heading: '阅读记录', content: '第一遍通读。' }] });
  const read = await service.read({ paper_id: paper.paper_id });
  assert.match(read.body, /## 阅读记录/);
  assert.match(read.body, /第一遍通读。/);
  assert.match(read.body, /## 我的笔记/);
});

test('the save-paper tool advertises free-form sections', () => {
  const tools = createToolDefinitions({ tools: { register() {} }, logger: { warn() {} } }, { service: {} });
  const savePaper = tools.find((tool) => tool.name === 'literature_save_paper');
  assert.equal(savePaper.parameters.properties.sections.type, 'array');
  assert.deepEqual(savePaper.parameters.properties.sections.items.required, ['heading', 'content']);
});

test('inline edits reject unknown papers and empty updates without touching files', async () => {
  const { service } = await makeVault();
  const paper = await service.savePaper({ title: 'Guarded', summary: 'summary' });
  await assert.rejects(service.updatePaperContent({ paper_id: 'p-missing', summary: 'x' }), { code: 'NOT_FOUND' });
  await assert.rejects(service.updatePaperContent({ paper_id: paper.paper_id }), { code: 'INVALID_ARGUMENT' });
  await assert.rejects(service.updatePaperContent({ paper_id: paper.paper_id, summary: 'x'.repeat(100_001) }), { code: 'INVALID_ARGUMENT' });
});

test('inline editing is browser-only and never an agent tool', () => {
  const names = createToolDefinitions({ tools: { register() {} }, logger: { warn() {} } }, { service: {} }).map((tool) => tool.name);
  assert(!names.includes('update-paper-content'));
  assert.equal(names.length, 8);
});
