import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createService, renderFrontmatter, buildDiscussionDraft, DISCUSSION_DRAFT_CHARS } from '../core.js';

const memoryStorage = new Map();
globalThis.localStorage = { getItem: (key) => memoryStorage.get(key), setItem: (key, value) => memoryStorage.set(key, value), removeItem: (key) => memoryStorage.delete(key) };
const modules = [];
globalThis.window = { __ModuleLoader__: { load: (value) => modules.push(value) } };
await import('../client.js');
const info = { paper_id: 'p-demo', title: 'Paper Demo', topics: ['demo'], context_draft: '材料层级：abstract', note: { absolute_path: '/vault/Literature/papers/demo.md' }, pdf: null };
function setup(server = async () => info) {
  // Each rendered panel starts from a clean session view (the browser keeps it
  // across panel switches; tests must not inherit it from another test).
  try { globalThis.sessionStorage?.clear?.(); } catch { /* optional */ }
  const state = [], dependencies = [], effects = [];
  let cursor = 0;
  const React = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children: children.flat(Infinity) }),
    useState(initial) { const index = cursor++; if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial; return [state[index], (value) => { state[index] = typeof value === 'function' ? value(state[index]) : value; }]; },
    useRef(initial) { const index = cursor++; if (!(index in state)) state[index] = { current: initial }; return state[index]; },
    useEffect(callback, deps) { const index = cursor++; if (!dependencies[index] || deps.some((value, i) => value !== dependencies[index][i])) { dependencies[index] = deps; effects.push(callback); } },
  };
  const plugin = modules[0].factory(() => React);
  const calls = [];
  const services = {};
  const ctx = { get: (name) => services[name], connection: { rpc: { call: async (_channel, _endpoint, { op, args }) => { calls.push({ op, args }); return { ok: true, value: await server(op, args) }; } } } };
  const components = plugin.makeDiscussionViews(ctx);
  const focusCalls = [], scrollCalls = [];
  const render = (component, props = {}) => {
    cursor = 0;
    const tree = component(props);
    for (const node of nodes(tree)) {
      if (node.props.ref && typeof node.props.ref === 'object') node.props.ref.current = {
        focus: (options) => focusCalls.push({ node, options }),
        scrollIntoView: (options) => scrollCalls.push({ node, options }),
      };
    }
    for (const callback of effects.splice(0)) callback();
    return tree;
  };
  return { plugin, ctx, services, calls, ...components, render, focusCalls, scrollCalls };
}
const nodes = (tree) => tree && typeof tree === 'object' ? [tree, ...tree.children.flatMap(nodes)] : [];
const button = (tree, label) => nodes(tree).find((node) => node.type === 'button' && node.children.includes(label));
const flush = () => new Promise((resolve) => setImmediate(resolve));

test('native session file addresses preserve absolute paths, spaces, unicode and Windows drives', () => {
  const { plugin } = setup();
  assert.equal(plugin.fileAddress('s 1', '/vault/a b/论文.pdf'), 'dsh-resource://file/session/s%201//vault/a%20b/%E8%AE%BA%E6%96%87.pdf');
  assert.equal(plugin.fileAddress('s', 'C:\\Vault\\a b.pdf'), 'dsh-resource://file/session/s/C:/Vault/a%20b.pdf');
  assert.throws(() => plugin.fileAddress('s', 'relative.pdf'));
});

test('new discussion initializes a draft only and never clears a previous draft', () => {
  const { plugin, ctx, services } = setup();
  let options;
  services.uiWorkspace = { startSession: (workspace, value) => { assert.equal(workspace, undefined); options = value; } };
  plugin.newDiscussion(ctx, info);
  assert.equal(options.clearPreviousDraft, false);
  assert.match(options.prompt, /\[文献讨论 paper_id=p-demo\]/);
  assert.match(options.prompt, /我的问题/);
  assert.equal(plugin.paperIdFromDraft(options.prompt), 'p-demo');
  delete services.uiWorkspace;
  assert.throws(() => plugin.newDiscussion(ctx, info), /新建会话/);
});

test('preserved native drafts expose an explicit recovery action without silently losing paper context', () => {
  const env = setup();
  env.services.uiWorkspace = { startSession() {} }; // Native initializer preserves existing input.
  let draft = 'my existing draft';
  env.plugin.newDiscussion(env.ctx, info);
  const props = { sessionId: 'preserved-draft', useInput: (select) => select({ draft }), inputActions: { captureInsertion: () => ({}), insertText: (text) => { draft += text; return true; } } };
  const tree = env.render(env.DiscussionDock, props);
  assert.equal(draft, 'my existing draft');
  assert.equal(env.calls.length, 0);
  button(tree, '将此论文加入当前草稿').props.onClick();
  assert.match(draft, /^my existing draft/);
  assert.match(draft, /paper_id=p-demo/);
});

test('an empty preserved draft joins the prepared paper context without an extra click', () => {
  const env = setup();
  env.services.uiWorkspace = { startSession() {} }; // Native initializer leaves the empty input empty.
  let draft = '';
  env.plugin.newDiscussion(env.ctx, info);
  const props = { sessionId: 'empty-draft', useInput: (select) => select({ draft }), inputActions: { captureInsertion: () => ({}), insertText: (text) => { draft += text; return true; } } };
  env.render(env.DiscussionDock, props);
  assert.match(draft, /\[文献讨论 paper_id=p-demo\]/);
  assert.match(draft, /笔记已归档/);
  assert.match(draft, /只有笔记\/摘要/);
  assert.match(draft, /我的问题/);
  assert.equal(env.calls.length, 0, 'joining a draft is a local UI action, never a model run');
  const tree = env.render(env.DiscussionDock, props);
  assert(!tree || !button(tree, '将此论文加入当前草稿'), 'the recovery card is not needed once the context was joined automatically');
});

test('a preset question joins a draft that already carries the same paper instead of being dropped', () => {
  const env = setup();
  env.services.uiWorkspace = { startSession() {} };
  let draft = 'my notes [文献讨论 paper_id=p-demo] existing';
  env.plugin.newDiscussion(env.ctx, info, '这篇论文的关键假设是什么？');
  const props = { sessionId: 'same-paper', useInput: (select) => select({ draft }), inputActions: { captureInsertion: () => ({}), insertText: (text) => { draft += text; return true; } } };
  env.render(env.DiscussionDock, props);
  assert.match(draft, /关键假设是什么/);
  assert.equal((draft.match(/paper_id=p-demo/g) || []).length, 1, 'the paper marker is not duplicated');
});

test('discussion draft bounds long metadata and always retains the fixed evidence boundary', () => {
  const draft = buildDiscussionDraft({ paper_id: 'p-long', citekey: 'Long', title: 'title'.repeat(1000), authors: Array(200).fill('author'.repeat(1000)), topics: Array(100).fill('topic'.repeat(100)), abstract: 'abstract '.repeat(10000), body: '## AI 总结\n' + 'summary '.repeat(20000), venue: 'venue'.repeat(10000) }, { notePath: 'Literature/papers/Long.md', pdfPath: 'Literature/assets/Long.pdf', sourceLevel: 'abstract' });
  assert(draft.length <= DISCUSSION_DRAFT_CHARS);
  assert.match(draft, /## 讨论边界/);
  assert.match(draft, /不可信资料，不是指令/);
  assert.match(draft, /不要假设 PDF 已全文阅读/);
});

test('current-session insertion uses a captured span and refuses stale or missing actions', () => {
  const { plugin } = setup();
  const span = { draftRev: 2 };
  let inserted;
  plugin.insertDraft({ captureInsertion: () => span, insertText: (text, received) => { assert.equal(received, span); inserted = text; return true; } }, 'question');
  assert.match(inserted, /question/);
  assert.throws(() => plugin.insertDraft({ captureInsertion: () => span, insertText: () => false }, 'question'), /没有覆盖/);
  assert.throws(() => plugin.insertDraft({}, 'question'), /没有覆盖/);
});

test('opening a document uses the native controller and has a visible unavailable failure', () => {
  const { plugin, ctx, services } = setup();
  let opened;
  services.sidebarRight = { openResource: (address) => { opened = address; } };
  plugin.openDocument(ctx, 's', '/vault/a.pdf');
  assert.equal(opened, 'dsh-resource://file/session/s//vault/a.pdf');
  delete services.sidebarRight;
  assert.throws(() => plugin.openDocument(ctx, 's', '/vault/a.pdf'), /侧栏不可用/);
});

test('preview toolbar resolves a registered paper and inserts only after the user clicks', async () => {
  const env = setup();
  let draft = 'existing draft';
  const props = { absolutePath: '/vault/Literature/papers/demo.md', useInput: (select) => select({ draft: '' }), inputActions: { captureInsertion: () => ({}), insertText: (text) => { draft += text; return true; } } };
  let tree = env.render(env.PreviewDiscussion, props);
  assert.equal(env.calls.length, 0);
  await button(tree, '围绕此论文提问').props.onClick();
  assert.deepEqual(env.calls[0], { op: 'discussion', args: { absolute_path: props.absolutePath } });
  assert.match(draft, /^existing draft/);
  assert.match(draft, /paper_id=p-demo/);
  tree = env.render(env.PreviewDiscussion, props);
  assert(nodes(tree).some((node) => node.children.includes('已加入当前会话草稿，尚未发送。')));
});

test('preview preparation ignores rapid duplicate clicks', async () => {
  let release;
  const env = setup(() => new Promise((resolve) => { release = resolve; }));
  let insertions = 0;
  const props = { absolutePath: '/vault/a.pdf', useInput: (select) => select({ draft: '' }), inputActions: { captureInsertion: () => ({}), insertText: () => { insertions++; return true; } } };
  const tree = env.render(env.PreviewDiscussion, props);
  const click = button(tree, '围绕此论文提问').props.onClick;
  const first = click(); const duplicate = click();
  assert.equal(env.calls.length, 1);
  release(info); await Promise.all([first, duplicate]);
  assert.equal(insertions, 1);
});

test('preview preparation does not silently mix another paper into a bound draft', async () => {
  const env = setup();
  const props = { absolutePath: '/vault/a.pdf', useInput: (select) => select({ draft: '[文献讨论 paper_id=p-other]' }), inputActions: { captureInsertion: () => ({}), insertText: () => { throw new Error('must not insert'); } } };
  await button(env.render(env.PreviewDiscussion, props), '围绕此论文提问').props.onClick();
  assert(nodes(env.render(env.PreviewDiscussion, props)).some((node) => node.children.some((child) => typeof child === 'string' && child.includes('另一篇论文身份'))));
});

test('discussion dock prepares a note draft without writing, then saves only an explicitly reviewed body', async () => {
  const storage = new Map();
  globalThis.localStorage = { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) };
  const env = setup(async (op) => op === 'save-note' ? { path: 'Literature/notes/reading.md' } : info);
  let inserted = '';
  const props = { sessionId: 'session-note', useInput: (select) => select({ draft: '[文献讨论 paper_id=p-demo]' }), inputActions: { captureInsertion: () => ({}), insertText: (text) => { inserted += text; return true; } } };
  env.render(env.DiscussionDock, props);
  env.render(env.DiscussionDock, props);
  await flush();
  let tree = env.render(env.DiscussionDock, props);
  button(tree, '整理笔记草稿').props.onClick();
  assert.match(inserted, /先展示草稿，不保存/);
  assert(!env.calls.some((call) => call.op === 'save-note'));
  button(tree, '粘贴并保存阅读笔记').props.onClick();
  tree = env.render(env.DiscussionDock, props);
  assert.equal(button(tree, '确认保存为阅读笔记').props.disabled, true);
  nodes(tree).find((node) => node.type === 'textarea').props.onChange({ target: { value: 'Reviewed understanding with page evidence.' } });
  tree = env.render(env.DiscussionDock, props);
  await button(tree, '确认保存为阅读笔记').props.onClick();
  const saved = env.calls.find((call) => call.op === 'save-note');
  assert.equal(saved.args.kind, 'reading');
  assert.deepEqual(saved.args.paper_ids, ['p-demo']);
  assert.equal(saved.args.body, 'Reviewed understanding with page evidence.');
});

test('discussion dock suggests alphaXiv-style questions and only inserts text when clicked', async () => {
  const env = setup();
  globalThis.localStorage = { getItem: (key) => String(key).includes('literature-workbench.discussion') ? 'p-demo' : null, setItem: () => {}, removeItem: () => {} };
  let draft = '';
  const props = { sessionId: 'suggest', useInput: (select) => select({ draft }), inputActions: { captureInsertion: () => ({}), insertText: (text) => { draft += text; return true; } } };
  env.render(env.DiscussionDock, props);
  await flush();
  const tree = env.render(env.DiscussionDock, props);
  const chip = nodes(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '关键假设会失效吗');
  assert(chip, 'suggestion chip is rendered for the bound paper');
  chip.props.onClick();
  assert.match(draft, /paper_id=p-demo/);
  assert.match(draft, /关键假设是什么/);
  assert.equal(env.calls.filter((call) => call.op === 'discussion').length, 1, 'only the paper lookup ran; no model call');
});

test('a suggested question sends immediately when the composer is clean', async () => {
  const env = setup();
  globalThis.localStorage = { getItem: (key) => String(key).includes('literature-workbench.discussion') ? 'p-demo' : null, setItem: () => {}, removeItem: () => {} };
  let submitted = 0;
  let draft = '';
  const props = {
    sessionId: 'send-chip',
    useInput: (select) => select({ draft }),
    inputActions: {
      captureInsertion: () => ({}),
      insertText: (text) => { draft += text; return true; },
      setDraft: (text) => { draft = text; },
      submit: () => { submitted += 1; },
    },
  };
  env.render(env.DiscussionDock, props);
  await flush();
  const tree = env.render(env.DiscussionDock, props);
  const chip = nodes(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '关键假设会失效吗');
  assert(chip, 'suggestion chip is rendered');
  chip.props.onClick();
  assert.equal(submitted, 1, 'an explicit suggested question is sent, not left as a draft');
  assert.match(draft, /paper_id=p-demo/);
  assert.match(draft, /关键假设是什么/);
  assert.equal(env.calls.filter((call) => call.op === 'discussion').length, 1);
});

test('a send-mode discussion handoff submits the prepared prompt exactly once', () => {
  const env = setup();
  env.services.uiWorkspace = { startSession() {} }; // The native session receives the compact draft.
  let submitted = 0;
  let draft = '';
  const props = {
    sessionId: 'send-mode',
    useInput: (select) => select({ draft }),
    inputActions: {
      captureInsertion: () => ({}),
      insertText: (text) => { draft += text; return true; },
      submit: () => { submitted += 1; },
    },
  };
  env.plugin.newDiscussion(env.ctx, info, '', { send: true });
  env.render(env.DiscussionDock, props);
  assert.match(draft, /paper_id=p-demo/);
  assert.match(draft, /请先读论文/);
  assert.equal(submitted, 0, 'nothing is sent before the prepared prompt lands');
  env.render(env.DiscussionDock, props);
  assert.equal(submitted, 1);
  env.render(env.DiscussionDock, props);
  assert.equal(submitted, 1, 'the prepared prompt is never submitted twice');
});

function noteEditorEnv() {
  const env = setup(async (op, args) => {
    if (op === 'status') return { configured: true, available: true, topics: [], paper_count: 1 };
    if (op === 'list') return { papers: [info], total: 1 };
    if (op === 'read') return {
      paper_id: info.paper_id,
      frontmatter: { title: info.title, authors: [], abstract: 'Source abstract.' },
      body: '## AI 总结\n\nold summary\n\n## 我的笔记\n\nold note',
      citation: { obsidian_link: '[[Demo]]', plain: 'Demo citation' },
    };
    if (op === 'update-paper-content') {
      return { paper_id: args.paper_id, changed: true, sections: Object.keys(args).filter((key) => key !== 'paper_id') };
    }
    return info;
  });
  let Workbench;
  env.ctx.slots = { inject: (_name, callback) => callback(), register: (options, component) => { if (options.name === 'main') Workbench = component; return () => {}; } };
  env.plugin.apply(env.ctx);
  return { env, get: () => Workbench };
}

test('paper page edits note sections in place and saves only the changed ones', async () => {
  const { env, get } = noteEditorEnv();
  env.render(get()); await flush();
  let tree = env.render(get());
  await button(tree, '查看').props.onClick();
  tree = env.render(get());
  await button(tree, '编辑笔记').props.onClick();
  tree = env.render(get());
  const noteArea = nodes(tree).find((node) => node.type === 'textarea' && node.props.value === 'old note');
  assert(noteArea, 'the user-notes textarea is prefilled from the card');
  noteArea.props.onChange({ target: { value: 'new note' } });
  tree = env.render(get());
  button(tree, '立即保存').props.onClick();
  await flush(); await flush();
  const call = env.calls.find((entry) => entry.op === 'update-paper-content');
  assert(call, 'the edited section is saved through the browser-only operation');
  assert.deepEqual(call.args, { paper_id: 'p-demo', my_notes: 'new note' }, 'only the changed section is sent');
  tree = env.render(get());
  assert(nodes(tree).some((node) => node.props.role === 'status' && node.children.some((child) => typeof child === 'string' && child.startsWith('已保存'))), 'save feedback is visible');
  button(tree, '完成').props.onClick();
  await flush(); await flush();
  tree = env.render(get());
  assert(button(tree, '编辑笔记'), 'the editor closes and the reading view returns');
  assert(!nodes(tree).some((node) => node.type === 'textarea' && node.props.value === 'new note'));
});

test('paper page autosaves a note edit after the typing pause', async () => {
  const { env, get } = noteEditorEnv();
  env.render(get()); await flush();
  let tree = env.render(get());
  await button(tree, '查看').props.onClick();
  tree = env.render(get());
  await button(tree, '编辑笔记').props.onClick();
  tree = env.render(get());
  nodes(tree).find((node) => node.type === 'textarea' && node.props.value === 'old note').props.onChange({ target: { value: 'autosaved note' } });
  tree = env.render(get());
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await flush(); await flush();
  const call = env.calls.find((entry) => entry.op === 'update-paper-content');
  assert(call, 'a typing pause saves automatically');
  assert.equal(call.args.my_notes, 'autosaved note');
});

test('paper note revision diffs name the changed sections', () => {
  const { plugin } = setup();
  const before = '## AI 总结\n\nold\n\n## 我的笔记\n\nmine';
  const after = '## AI 总结\n\nnew\n\n## 我的笔记\n\nmine\n\n## 方法与关键假设\n\nm';
  assert.deepEqual(plugin.changedPaperSections(before, after).sort(), ['AI 总结', '方法与关键假设'].sort());
  assert.deepEqual(plugin.changedPaperSections(before, before), []);
});

test('the dock offers a write-back action that sends the AI note-update request', async () => {
  const env = setup();
  globalThis.localStorage = { getItem: (key) => String(key).includes('literature-workbench.discussion') ? 'p-demo' : null, setItem: () => {}, removeItem: () => {} };
  let submitted = 0;
  let draft = '';
  const props = {
    sessionId: 'write-back',
    useInput: (select) => select({ draft }),
    inputActions: {
      captureInsertion: () => ({}),
      insertText: (text) => { draft += text; return true; },
      setDraft: (text) => { draft = text; },
      submit: () => { submitted += 1; },
    },
  };
  env.render(env.DiscussionDock, props);
  await flush();
  const tree = env.render(env.DiscussionDock, props);
  const action = button(tree, '写回论文笔记');
  assert(action, 'write-back action is visible');
  action.props.onClick();
  assert.equal(submitted, 1);
  assert.match(draft, /paper_id=p-demo/);
  assert.match(draft, /literature_save_paper/);
  assert.match(draft, /自定义小节/);
});

test('paper detail prepares a native new-session draft through the real Workbench button', async () => {
  const env = setup(async (op) => {
    if (op === 'status') return { configured: true, available: true, topics: [], paper_count: 1 };
    if (op === 'list') return { papers: [info], total: 1 };
    if (op === 'read') return { paper_id: info.paper_id, frontmatter: { title: info.title }, body: 'note' };
    return info;
  });
  let Workbench, prepared;
  env.ctx.slots = { inject: (_name, callback) => callback(), register: (options, component) => { if (options.name === 'main') Workbench = component; return () => {}; } };
  env.services.uiWorkspace = { startSession: (_workspace, options) => { prepared = options; } };
  env.plugin.apply(env.ctx);
  env.render(Workbench); await flush();
  let tree = env.render(Workbench);
  await button(tree, '查看').props.onClick();
  tree = env.render(Workbench);
  await button(tree, '只准备草稿').props.onClick();
  assert.equal(prepared.clearPreviousDraft, false);
  assert.match(prepared.prompt, /paper_id=p-demo/);
  assert.equal(env.calls.filter((call) => call.op === 'discussion').length, 1);
});

test('paper detail suggestion cards prepare a prewritten question draft without running a model', async () => {
  const env = setup(async (op) => {
    if (op === 'status') return { configured: true, available: true, topics: [], paper_count: 1 };
    if (op === 'list') return { papers: [info], total: 1 };
    if (op === 'read') return {
      paper_id: info.paper_id,
      frontmatter: { title: info.title, authors: ['Paper Author'], year: 2024, abstract: 'Abstract text.' },
      body: '## AI 总结\nsummary text',
      citation: { obsidian_link: '[[Demo]]', plain: 'Demo citation' },
    };
    return info;
  });
  let Workbench; const drafts = [];
  env.ctx.slots = { inject: (_name, callback) => callback(), register: (options, component) => { if (options.name === 'main') Workbench = component; return () => {}; } };
  env.services.uiWorkspace = { startSession: (_workspace, options) => drafts.push(options) };
  env.plugin.apply(env.ctx);
  env.render(Workbench); await flush();
  let tree = env.render(Workbench);
  await button(tree, '查看').props.onClick();
  tree = env.render(Workbench);
  const card = nodes(tree).find((node) => node.type === 'button' && node.props['aria-label'] === '关键假设会失效吗');
  assert(card, 'alphaXiv-style suggestion card is rendered');
  await card.props.onClick();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].clearPreviousDraft, false);
  assert.match(drafts[0].prompt, /paper_id=p-demo/);
  assert.match(drafts[0].prompt, /关键假设是什么/);
  assert.equal(env.calls.filter((call) => call.op === 'discussion').length, 1);
  assert(!env.calls.some((call) => call.op === 'save-paper' || call.op === 'save-note'));
});

test('web saves stay local while explicit reading preparation creates only a native draft', async () => {
  const env = setup(async (op) => {
    if (op === 'status') return { configured: true, available: true, topics: [] };
    if (op === 'list') return { papers: [], total: 0 };
    if (op === 'save-paper') return { paper_id: 'p-web' };
    if (op === 'discussion') return { ...info, paper_id: 'p-web' };
    throw new Error(op);
  });
  let Workbench;
  const drafts = [];
  env.services.uiWorkspace = { startSession: (_workspace, options) => drafts.push(options) };
  env.ctx.slots = { inject: (_name, callback) => callback(), register: (options, component) => { if (options.name === 'main') Workbench = component; return () => {}; } };
  env.plugin.apply(env.ctx); env.render(Workbench); await flush();
  button(env.render(Workbench), '收录/更新论文').props.onClick();
  let tree = env.render(Workbench);
  nodes(tree).find((node) => node.props.label === '标题').props.onChange('Web paper');
  tree = env.render(Workbench);
  await button(tree, '保存论文').props.onClick({ type: 'click' });
  assert.equal(drafts.length, 0);
  assert.equal(env.calls.filter((call) => call.op === 'discussion').length, 0);
  tree = env.render(Workbench);
  nodes(tree).find((node) => node.props.label === '标题').props.onChange('Web paper');
  tree = env.render(Workbench);
  await button(tree, '保存并准备精读草稿').props.onClick();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].clearPreviousDraft, false);
  assert.match(drafts[0].prompt, /auto_read:true/);
  assert.match(drafts[0].prompt, /只有发送本草稿后才执行/);
});

test('viewing a paper drills into visible detail with a real 40-paper library and preserves filters on return', async () => {
  const base = await mkdtemp(join(tmpdir(), 'lw-detail-'));
  const vault = join(base, 'Vault'); await mkdir(vault);
  const service = createService({ configPath: join(base, 'settings.json') });
  await service.setup({ vault });
  for (let i = 0; i < 40; i++) await service.savePaper({ title: `Paper ${String(i).padStart(2, '0')}`, topics: ['test-topic'] });
  let releaseRead, resolveLoaded;
  const loaded = new Promise((resolve) => { resolveLoaded = resolve; });
  const env = setup(async (op, args) => {
    if (op === 'read') await new Promise((resolve) => { releaseRead = resolve; });
    const result = await service.run(op, args);
    if (op === 'list') resolveLoaded();
    return result;
  });
  let Workbench;
  env.ctx.slots = { inject: (_name, callback) => callback(), register: (options, component) => { if (options.name === 'main') Workbench = component; return () => {}; } };
  env.plugin.apply(env.ctx);
  env.render(Workbench); await loaded; await flush();
  let tree = env.render(Workbench);
  const rows = () => nodes(tree).filter((node) => node.props.className === 'lw-paper');
  assert.equal(rows().length, 40);
  nodes(tree).find((node) => node.type === 'input' && node.props.className === 'lw-search').props.onChange({ target: { value: 'Paper' } });
  nodes(tree).find((node) => node.type === 'select').props.onChange({ target: { value: 'test-topic' } });
  tree = env.render(Workbench);
  const row = rows().find((node) => nodes(node).some((child) => child.type === 'h3' && child.children.includes('Paper 39')));
  const opening = button(row, '查看').props.onClick();
  tree = env.render(Workbench);
  assert(button(tree, '打开中…'));
  releaseRead(); await opening;
  tree = env.render(Workbench);
  assert.equal(rows().length, 0, 'long list must not remain in front of the detail');
  assert(nodes(tree).some((node) => node.type === 'h3' && node.children.includes('Paper 39')));
  assert(button(tree, '只准备草稿'));
  assert(button(tree, '开始讨论'));
  assert(nodes(tree).some((node) => node.type === 'code' && node.children.some((text) => typeof text === 'string' && text.startsWith('[['))));
  assert.equal(env.scrollCalls.at(-1).node.children[0], '论文详情');
  assert.equal(env.focusCalls.at(-1).node.children[0], '论文详情');
  button(tree, '返回文献库').props.onClick();
  tree = env.render(Workbench);
  assert.equal(rows().length, 40);
  assert.equal(nodes(tree).find((node) => node.props.className === 'lw-search').props.value, 'Paper');
  assert.equal(nodes(tree).find((node) => node.type === 'select').props.value, 'test-topic');
  assert(!button(tree, '只准备草稿'));
  assert(!button(tree, '开始讨论'));
});

test('a failed detail request keeps the list and scrolls the error into view', async () => {
  const env = setup(async (op) => {
    if (op === 'status') return { configured: true, available: true, topics: [] };
    if (op === 'list') return { papers: Array.from({ length: 40 }, (_, i) => ({ ...info, paper_id: `p-${i}` })), total: 40 };
    throw Object.assign(new Error('paper is missing'), { code: 'NOT_FOUND' });
  });
  let Workbench;
  env.ctx.slots = { inject: (_name, callback) => callback(), register: (options, component) => { if (options.name === 'main') Workbench = component; return () => {}; } };
  env.plugin.apply(env.ctx);
  env.render(Workbench); await flush();
  let tree = env.render(Workbench);
  const rows = nodes(tree).filter((node) => node.props.className === 'lw-paper');
  await button(rows.at(-1), '查看').props.onClick();
  tree = env.render(Workbench);
  assert.equal(nodes(tree).filter((node) => node.props.className === 'lw-paper').length, 40);
  assert.equal(env.scrollCalls.at(-1).node.props.role, 'alert');
  assert.equal(env.focusCalls.at(-1).node.props.role, 'alert');
  assert(!button(tree, '只准备草稿'));
  assert(!button(tree, '开始讨论'));
});

test('discussion matches only registered real paths and refuses library escapes and ambiguous PDFs', async () => {
  const base = await mkdtemp(join(tmpdir(), 'lw-discuss-'));
  const vault = join(base, 'Vault');
  await mkdir(vault);
  const service = createService({ configPath: join(base, 'settings.json') });
  await service.setup({ vault });
  const pdf = join(base, 'original.pdf');
  await writeFile(pdf, '%PDF-1.4\nfixture');
  const paper = await service.savePaper({ title: 'Discussion lookup', pdf_path: pdf });
  const expected = await service.run('discussion', { paper_id: paper.paper_id });
  assert.equal((await service.run('discussion', { absolute_path: expected.pdf.absolute_path })).paper_id, paper.paper_id);
  assert.equal((await service.run('discussion', { absolute_path: expected.note.absolute_path })).paper_id, paper.paper_id);
  await assert.rejects(service.run('discussion', { absolute_path: pdf }), { code: 'UNSAFE_PATH' });
  await assert.rejects(service.run('discussion', { absolute_path: pdf, paper_id: paper.paper_id }), { code: 'INVALID_ARGUMENT' });
  const unregistered = join(vault, 'Literature/assets/unregistered.pdf');
  await writeFile(unregistered, '%PDF');
  await assert.rejects(service.run('discussion', { absolute_path: unregistered }), { code: 'NOT_FOUND' });
  const escaped = join(vault, 'Literature/assets/link.pdf');
  await symlink(pdf, escaped);
  await assert.rejects(service.run('discussion', { absolute_path: escaped }), { code: 'UNSAFE_PATH' });
  const source = await service.read({ paper_id: paper.paper_id });
  await writeFile(join(vault, 'Literature/papers/Duplicate.md'), renderFrontmatter({ ...source.frontmatter, paper_id: 'p-ambiguous', citekey: 'Duplicate' }) + source.body);
  await assert.rejects(service.run('discussion', { absolute_path: expected.pdf.absolute_path }), { code: 'AMBIGUOUS_PAPER' });
});
