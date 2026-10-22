window.__ModuleLoader__.load({
  id: '@local/dsh-literature-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const ENDPOINT = 'literature-workbench.rpc';

    const css = `
      .lw{box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55;padding:24px clamp(14px,4vw,44px)}
      .lw *{box-sizing:border-box}.lw-inner{max-width:1080px;margin:auto}
      .lw h1{font-size:22px;margin:0 0 6px;font-weight:650}.lw h2{font-size:17px;margin:0 0 12px}.lw h3{font-size:15px;margin:0 0 6px;overflow-wrap:anywhere}
      .lw p{margin:6px 0 12px}.lw small,.lw-muted{color:var(--dsw-alias-label-secondary)}.lw-note{font-size:12px}
      .lw-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.lw-head{justify-content:space-between;margin-bottom:16px}
      .lw button,.lw select,.lw input,.lw textarea{font:inherit;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:8px 11px;max-width:100%}
      .lw button{cursor:pointer;min-height:36px}.lw button:hover{background:var(--dsw-alias-bg-layer-2)}.lw button:disabled{opacity:.5;cursor:not-allowed}
      .lw .primary{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
      .lw-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:18px;margin:12px 0}
      .lw-nav{display:flex;gap:6px;flex-wrap:wrap;margin:16px 0;border-bottom:1px solid var(--dsw-alias-border-l1);padding-bottom:10px}
      .lw-nav button[aria-pressed=true]{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
      .lw-paper{padding:14px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}.lw-paper:last-child{border-bottom:0}
      .lw-badge{font-size:12px;padding:1px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:20px;margin-right:6px}
      .lw-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px}
      .lw label{display:flex;flex-direction:column;gap:5px;font-weight:500}.lw-wide{grid-column:1/-1}
      .lw textarea{width:100%;min-height:84px;resize:vertical}.lw-search{flex:1;min-width:180px}
      .lw pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;font:12px/1.6 ui-monospace,monospace;max-height:460px;overflow:auto;background:var(--dsw-alias-bg-base);padding:10px;border-radius:8px}
      .lw-error{color:var(--dsw-alias-state-error-primary)}.lw-ok{color:var(--dsw-alias-state-success-primary)}
      .lw-stat{font-variant-numeric:tabular-nums;font-size:18px;font-weight:600}
    `;

    function createTransport(ctx) {
      return async function request(op, args = {}) {
        if (typeof ctx.connection?.rpc?.call !== 'function') {
          throw { code: 'TRANSPORT_UNAVAILABLE', message: '当前客户端不支持工作台 RPC；请刷新页面。' };
        }
        const response = await ctx.connection.rpc.call('/api', ENDPOINT, { op, args });
        if (response?.ok !== true) {
          if (response?.ok === false && typeof response.error?.code === 'string') throw response.error;
          throw { code: 'TRANSPORT_FAILED', message: '工作台请求失败。' };
        }
        const envelope = response.value;
        if (!envelope || typeof envelope.ok !== 'boolean') throw { code: 'INVALID_RESPONSE', message: '工作台返回格式无效。' };
        if (!envelope.ok) throw envelope.error;
        return envelope.data;
      };
    }

    function Icon({ size = 20 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true },
        h('path', { d: 'M3 4h7a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3zM13 7a3 3 0 0 1 3-3h5v15h-4a4 4 0 0 0-4 2M6 8h3M6 11h3M16 8h2M16 11h2' }));
    }

    function Field({ label, value, onChange, kind = 'text', rows = 3, hint, wide = false }) {
      const control = kind === 'textarea'
        ? h('textarea', { value: value ?? '', rows, onChange: (event) => onChange(event.target.value) })
        : h('input', { value: value ?? '', type: kind, onChange: (event) => onChange(event.target.value) });
      return h('label', { className: wide || kind === 'textarea' ? 'lw-wide' : '' },
        h('span', null, label, hint ? h('small', { className: 'lw-muted' }, ' ', hint) : null), control);
    }

    function splitLines(value) {
      return String(value ?? '').split('\n').map((line) => line.trim()).filter(Boolean);
    }

    function splitTags(value) {
      return String(value ?? '').split(/[\n,，]/).map((line) => line.trim()).filter(Boolean);
    }

    function makeWorkbench(ctx) {
      const transport = createTransport(ctx);

      function Workbench() {
        const [status, setStatus] = React.useState(null);
        const [data, setData] = React.useState(null);
        const [tab, setTab] = React.useState('library');
        const [query, setQuery] = React.useState('');
        const [topic, setTopic] = React.useState('');
        const [busy, setBusy] = React.useState(false);
        const [error, setError] = React.useState(null);
        const [notice, setNotice] = React.useState(null);
        const [detail, setDetail] = React.useState(null);
        const [vaultInput, setVaultInput] = React.useState('');
        const [paper, setPaper] = React.useState({});
        const [note, setNote] = React.useState({});

        const run = async (operation) => {
          setBusy(true); setError(null);
          try { await operation(); }
          catch (failure) { setError({ code: failure.code || 'REQUEST_FAILED', message: failure.message || String(failure) }); }
          finally { setBusy(false); }
        };

        const load = async (options = {}) => {
          const info = await transport('status');
          setStatus(info);
          if (!(info.configured && info.available)) { setData(null); return; }
          const args = { limit: 200 };
          if (options.query) args.query = options.query;
          if (options.topic) args.topic = options.topic;
          setData(await transport('list', args));
        };

        React.useEffect(() => { void run(() => load()); }, []);

        const refresh = (options) => run(() => load(options));
        const showResult = (value) => { setNotice(value); setError(null); };

        const openDetail = (paperId) => run(async () => { setDetail(await transport('read', { paper_id: paperId })); });

        const submitPaper = () => run(async () => {
          const args = {};
          for (const [key, value] of Object.entries(paper)) {
            if (value !== undefined && value !== '' && !['authors', 'topics'].includes(key)) args[key] = value;
          }
          const year = Number(paper.year);
          if (Number.isInteger(year) && year > 0) args.year = year;
          const authors = splitLines(paper.authors);
          const topics = splitTags(paper.topics);
          if (authors.length) args.authors = authors;
          if (topics.length) args.topics = topics;
          showResult(await transport('save-paper', args));
          setPaper({});
          await load();
        });

        const submitNote = () => run(async () => {
          const args = { title: note.title ?? '', body: note.body ?? '', kind: note.kind || 'digest' };
          const topics = splitTags(note.topics);
          const paperIds = splitLines(note.paper_ids);
          if (topics.length) args.topics = topics;
          if (paperIds.length) args.paper_ids = paperIds;
          showResult(await transport('save-note', args));
          setNote({});
          await load();
        });

        const setupVault = () => run(async () => {
          showResult(await transport('setup', { vault: vaultInput.trim() }));
          setVaultInput('');
          await load();
        });

        const exportBibtex = () => run(async () => {
          showResult(await transport('export-bibtex', topic ? { topic } : {}));
          await load();
        });

        const button = (label, onClick, extra = {}) => h('button', { type: 'button', disabled: busy, onClick, ...extra }, label);
        const badge = (text) => h('span', { className: 'lw-badge', key: text }, text);
        const tabButton = (id, label) => h('button', { key: id, type: 'button', 'aria-pressed': tab === id, disabled: busy, onClick: () => { setTab(id); setError(null); setNotice(null); } }, label);

        const header = h('header', { className: 'lw-row lw-head' },
          h('div', null,
            h('h1', { className: 'lw-row' }, h(Icon, { size: 24 }), '文献工作台'),
            h('p', { className: 'lw-muted' }, 'Obsidian 文献库：检索下载交给 nature-skills，这里负责分类、总结与笔记。')),
          button('刷新', () => refresh()));

        const blocks = [];
        if (error) blocks.push(h('div', { className: 'lw-card lw-error', role: 'alert', key: 'error' }, h('strong', null, error.code), h('p', null, error.message)));
        if (notice) blocks.push(h('div', { className: 'lw-card lw-ok', key: 'notice' },
          h('div', { className: 'lw-row lw-head' }, h('h2', null, '完成'), button('关闭', () => setNotice(null))),
          h('pre', null, JSON.stringify(notice, null, 2))));

        if (!status && busy) blocks.push(h('p', { key: 'loading' }, '读取中…'));

        if (status && !status.configured) {
          blocks.push(h('section', { className: 'lw-card', key: 'setup' },
            h('h2', null, '先设置 Obsidian 库'),
            h('p', null, status.hint),
            h(Field, { label: '已有库的绝对路径（必须已存在）', value: vaultInput, onChange: setVaultInput, hint: '例如 /home/me/MyVault' }),
            h('p', null, button('设置并初始化', setupVault, { className: 'primary', disabled: busy || !vaultInput.trim() }))));
        }

        if (status && status.configured && !status.available) {
          blocks.push(h('section', { className: 'lw-card lw-error', key: 'unavailable' },
            h('h2', null, '库不可用'),
            h('p', null, status.error || status.vault),
            h(Field, { label: '重新设置库路径', value: vaultInput, onChange: setVaultInput }),
            h('p', null, button('保存', setupVault, { disabled: busy || !vaultInput.trim() }))));
        }

        if (status?.available) {
          blocks.push(h('section', { className: 'lw-card', role: 'status', key: 'stats' },
            h('div', { className: 'lw-row lw-head' },
              h('div', null, h('small', { className: 'lw-muted' }, '当前库'), h('p', null, h('code', null, status.vault))),
              h('div', { className: 'lw-row' },
                h('span', null, h('span', { className: 'lw-stat' }, status.paper_count), ' ', h('small', null, '论文')),
                h('span', null, h('span', { className: 'lw-stat' }, status.summarized_count), ' ', h('small', null, '已总结')),
                h('span', null, h('span', { className: 'lw-stat' }, status.note_count), ' ', h('small', null, '笔记')),
                h('span', null, h('span', { className: 'lw-stat' }, status.topics.length), ' ', h('small', null, '主题')))),
            status.warnings?.length ? h('p', { className: 'lw-muted lw-note' }, `有 ${status.warnings.length} 个文件无法解析，已跳过。`) : null));

          blocks.push(h('nav', { className: 'lw-nav', key: 'nav' },
            [tabButton('library', '文献库'), tabButton('add', '收录/更新论文'), tabButton('note', '写笔记'), tabButton('setup', '设置')]));
        }

        if (status?.available && tab === 'library') {
          blocks.push(h('form', { className: 'lw-row', key: 'search', onSubmit: (event) => { event.preventDefault(); refresh({ query, topic }); } },
            h('input', { className: 'lw-search', placeholder: '搜索标题 / 作者 / 摘要 / 主题', value: query, onChange: (event) => setQuery(event.target.value) }),
            h('select', { value: topic, onChange: (event) => setTopic(event.target.value) },
              h('option', { value: '' }, '全部主题'),
              (data?.topics ?? []).map((entry) => h('option', { key: entry.name, value: entry.name }, `${entry.name} (${entry.count})`))),
            h('button', { type: 'submit', disabled: busy }, '搜索'),
            button('导出 BibTeX', exportBibtex, { disabled: busy })));

          if (topic) blocks.push(h('p', { className: 'lw-note lw-muted', key: 'topic' }, `当前按主题「${topic}」筛选；导出也只包含该主题。`));

          const paperList = (data?.papers ?? []).length === 0
            ? h('p', { className: 'lw-muted' }, '还没有论文。用「收录/更新论文」手动登记，或在对话里让助手用 nature-skills 检索并调用 literature_save_paper。')
            : (data?.papers ?? []).map((entry) => h('article', { className: 'lw-paper', key: entry.paper_id },
              h('h3', null, entry.title),
              h('div', { className: 'lw-muted' }, [entry.authors?.join(', '), entry.year, entry.venue].filter(Boolean).join(' · ')),
              h('div', { className: 'lw-row', style: { marginTop: '6px' } },
                badge(entry.status === 'summarized' ? '已总结' : '待总结'),
                (entry.topics ?? []).map(badge),
                h('small', { className: 'lw-muted' }, entry.citekey),
                button('查看', () => openDetail(entry.paper_id)))));

          blocks.push(h('section', { className: 'lw-card', key: 'papers' }, paperList));
          blocks.push(h('p', { className: 'lw-note lw-muted', key: 'count' }, `显示 ${data?.papers?.length ?? 0} / ${data?.total ?? 0} 篇${data?.truncated ? '（已截断）' : ''}`));

          if (detail) {
            blocks.push(h('section', { className: 'lw-card', key: 'detail' },
              h('div', { className: 'lw-row lw-head' }, h('h2', null, '论文详情'), button('关闭', () => setDetail(null))),
              h('h3', null, detail.frontmatter.title),
              h('p', { className: 'lw-muted' }, [detail.frontmatter.authors?.join(', '), detail.frontmatter.year, detail.frontmatter.venue].filter(Boolean).join(' · ')),
              h('p', null, h('code', null, detail.citation?.obsidian_link), detail.frontmatter.pdf ? ' · ' : null, detail.frontmatter.pdf ? h('code', null, detail.frontmatter.pdf) : null),
              h('pre', null, detail.body)));
          }

          if ((data?.notes ?? []).length) {
            blocks.push(h('section', { className: 'lw-card', key: 'notes' },
              h('h2', null, '最近笔记'),
              data.notes.map((entry) => h('article', { className: 'lw-paper', key: entry.path },
                h('h3', null, entry.title),
                h('div', { className: 'lw-row' }, h('small', { className: 'lw-muted' }, entry.kind), (entry.topics ?? []).map(badge), h('small', { className: 'lw-muted' }, entry.path))))));
          }
        }

        if (status?.available && tab === 'add') {
          const set = (key) => (value) => setPaper({ ...paper, [key]: value });
          blocks.push(h('section', { className: 'lw-card', key: 'add' },
            h('h2', null, '收录或更新论文'),
            h('p', { className: 'lw-muted lw-note' }, '按 DOI / arXiv ID / 标题去重更新；「我的笔记」节不会被覆盖。摘要与证据请用来源原文。'),
            h('div', { className: 'lw-grid' },
              h(Field, { label: '标题', value: paper.title, onChange: set('title'), wide: true }),
              h(Field, { label: '作者（每行一人）', kind: 'textarea', value: paper.authors, onChange: set('authors') }),
              h(Field, { label: '主题（每行或逗号分隔）', kind: 'textarea', value: paper.topics, onChange: set('topics') }),
              h(Field, { label: '年份', kind: 'number', value: paper.year, onChange: set('year') }),
              h(Field, { label: '期刊/会议', value: paper.venue, onChange: set('venue') }),
              h(Field, { label: 'DOI', value: paper.doi, onChange: set('doi') }),
              h(Field, { label: 'arXiv ID', value: paper.arxiv_id, onChange: set('arxiv_id') }),
              h(Field, { label: '来源 URL', value: paper.url, onChange: set('url') }),
              h(Field, { label: '本机 PDF 绝对路径（可选，复制进 assets/）', value: paper.pdf_path, onChange: set('pdf_path') }),
              h(Field, { label: '摘要原文（可选）', kind: 'textarea', value: paper.abstract, onChange: set('abstract') }),
              h(Field, { label: '一句话总结', kind: 'textarea', value: paper.summary, onChange: set('summary') }),
              h(Field, { label: '方法与关键假设', kind: 'textarea', value: paper.methods, onChange: set('methods') }),
              h(Field, { label: '局限与适用边界', kind: 'textarea', value: paper.limitations, onChange: set('limitations') }),
              h(Field, { label: '与我研究的关系', kind: 'textarea', value: paper.relevance, onChange: set('relevance') })),
            h('p', null, button('保存论文', submitPaper, { className: 'primary', disabled: busy || !String(paper.title ?? '').trim() }))));
        }

        if (status?.available && tab === 'note') {
          const set = (key) => (value) => setNote({ ...note, [key]: value });
          blocks.push(h('section', { className: 'lw-card', key: 'note' },
            h('h2', null, '写笔记 / 专题综述'),
            h('div', { className: 'lw-grid' },
              h(Field, { label: '标题', value: note.title, onChange: set('title'), wide: true }),
              h(Field, { label: '类型', value: note.kind ?? 'digest', onChange: set('kind'), hint: 'digest / reading / memo' }),
              h(Field, { label: '主题（每行或逗号分隔）', value: note.topics, onChange: set('topics') }),
              h(Field, { label: '关联论文 ID（每行一个）', kind: 'textarea', value: note.paper_ids, onChange: set('paper_ids') }),
              h(Field, { label: '正文（Markdown）', kind: 'textarea', rows: 6, value: note.body, onChange: set('body') })),
            h('p', null, button('保存笔记', submitNote, { className: 'primary', disabled: busy || !String(note.title ?? '').trim() || !String(note.body ?? '').trim() }))));
        }

        if (status?.available && tab === 'setup') {
          blocks.push(h('section', { className: 'lw-card', key: 'setup' },
            h('h2', null, '设置'),
            h('pre', null, JSON.stringify({ vault: status.vault, settings: status.settings_path, dirs: status.dirs, papers: status.paper_count, notes: status.note_count, assets: status.asset_count, exports: status.export_count }, null, 2)),
            h(Field, { label: '切换 Obsidian 库（绝对路径，必须已存在）', value: vaultInput, onChange: setVaultInput }),
            h('p', null, button('保存并初始化目录', setupVault, { disabled: busy || !vaultInput.trim() })),
            h('p', { className: 'lw-muted lw-note' }, '切换库不会搬迁或合并旧资料；Literature/ 下的四个目录会自动补齐。')));
        }

        return h('div', { className: 'lw' },
          h('style', null, css),
          h('div', { className: 'lw-inner' }, header, blocks));
      }

      return Workbench;
    }

    return {
      inject: ['slots', 'connection'],
      apply(ctx) {
        const Workbench = makeWorkbench(ctx);
        const register = (name, options, component) => ctx.slots.inject(name, () => ctx.slots.register({ name, ...options }, component));
        register('sidebar.panellist', { id: 'literature-workbench', order: 25, label: () => '文献工作台' }, Icon);
        register('main', { key: 'literature-workbench' }, Workbench);
      },
    };
  },
});
