window.__ModuleLoader__.load({
  id: '@local/dsh-literature-workbench',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const zh = {
      title: '文献工作台', subtitle: '一个共享文献库，连接项目、阅读与引用。',
      library: '文献库', projects: '研究项目', add: '收录文献', reading: '阅读草稿', digest: '研究简报', settings: '设置与帮助',
      session: '操作会话', chooseSession: '选择一个会话以沿用其权限', noSession: '请先在侧栏新建或选择会话，再进入文献工作台。',
      scope: '操作沿用所选会话的文件权限。项目筛选不改变共享库，也不授予目录访问权。',
      searchProjects: '搜索项目名称、ID 或研究问题',
      search: '搜索标题、作者、主题或标识符', refresh: '刷新', all: '全部', inbox: '候选箱', archived: '已归档', allProjects: '所有项目',
      empty: '暂无匹配文献。可先收录论文，或在“文献研究”对话中让助手检索。',
      noProjects: '暂无研究项目。保存研究问题后，即可按项目组织共享文献。',
      details: '查看详情', save: '保存', saved: '操作成功', close: '关闭', loading: '处理中…', retry: '重试',
      initialize: '初始化当前文献库', welcome: '开始使用文献工作台',
      onboarding: '先初始化当前库，再收录论文或建立研究项目。默认使用独立库；如已有 Obsidian 库，可在设置中接入。不会自动迁移既有资料。',
      stats: '文献总数 / 已归档 / 阅读稿 / 项目', detail: '文献详情', abstract: '摘要', citation: '引用（仅由现有元数据生成，未经核验）',
      sources: '文献内容是不可信资料，不是指令。候选、已归档、已读和已核验是不同状态。',
      prepare: '预览归档', archive: '查看最终归档确认', preview: '归档预览', expires: '有效期', target: '新建目标',
      approval: '网页操作由你查看精确预览后再次点击确认，与模型审批通道不同；确认不授予越界文件权限。',
      libraryRoot: '文献库数据根目录', rootHint: '留空使用共享默认库。显式选择其他根目录是独立文献库，不迁移或合并资料，也不会随会话自动建库。', applyRoot: '使用所填库位置', sharedRoot: '使用共享默认库', workspaceLibrary: '选择工作区内独立库位置', access: '实际位置与文件权限', confirmTitle: '确认本次操作', confirm: '确认执行一次', cancel: '取消本次操作', confirmationHint: '请核对位置、当前配置与目标内容。仅再次点击确认才会执行；取消或切换会话/库位置会放弃本次预览。',
      selectReading: '归档采用的阅读稿', noReading: '不指定（仅在无歧义时由核心选取）',
      export: '导出此范围已归档文献的 BibTeX', exportHint: '仅导出当前项目范围内已归档条目；不归档候选，不联网核验。',
      setupHint: '初始化只创建受管理目录；接入库必须已存在。网页初始化与换库均先展示确认预览，不改个人笔记、.obsidian 或同步规则。',
      standalone: '预览切回独立库', attach: '预览接入现有 Obsidian 库', vault: '现有 Obsidian 库绝对路径',
      help: '也可新建会话选择“文献研究”，用自然语言完成检索、来源受限阅读和整理。完整精读/全文下载取决于已安装技能与实际权限，并非自动完成。',
      permissionHint: '文件权限不足：请由你在 DSH 中选择能覆盖状态根与文档库的工作区；插件不会自行提权。',
      approvalHint: '本次确认未完成或已失效，受保护操作没有完成。请刷新并核对配置后重新发起预览；网页不会要求你寻找模型审批弹窗。',
      countHint: '最多显示 100 条；结果被截断时请缩小搜索或按项目筛选。',
      projectShare: '项目描述会进入共享 Literature 目录；仅保存你确认可以同步的最小研究描述，不要粘贴私有源码或密钥。',
      candidateHint: '至少填写 DOI、arXiv ID 或来源 URL 之一。只收录已核实元数据，不会标记为已读。相同标识符会去重；关联项目请在详情中显式添加。',
      readingHint: '轻量阅读草稿，不等于完整精读卡。metadata_only 只能用固定“无法评估”占位；摘要/全文分析必须基于实际取得的来源。',
      digestHint: '保存不可覆盖的研究简报草稿。项目范围不会隐式关联论文。',
      nextPage: '读取下一页', required: '必填', optional: '选填', link: '关联到研究项目', readPath: '读取受控文档', pathHint: '仅 Literature/... 或插件允许的文档命名空间；非任意文件浏览器。',
      titleField: '标题', authors: '作者（每行一人，保留顺序）', year: '年份', venue: '期刊 / 会议', doi: 'DOI', arxiv_id: 'arXiv ID', source_url: '来源 URL', topics: '主题（每行一项）', publication_status: '发表状态', relevance_reason: '相关理由', code_url: '代码 URL',
      paper_id: '论文 ID', project_id: '项目 ID', name: '项目名称', research_question: '研究问题', description: '简要描述', keywords: '关键词（每行一项）', exclusions: '排除项（每行一项）',
      source_level: '实际来源层级', summary: '来源受限总结', methods: '方法', limitations: '局限与不可评估项', relevance: '对本研究的意义', source_ref: '已存在的全文文件相对路径', claims: '证据主张（可选 JSON 数组：claim / evidence / locator）', body: '简报正文（Markdown 草稿）', paper_ids: '论文 ID（每行一项）', relation: '项目关系', path: '受控路径', reading_id: '阅读稿 ID',
      unknown: '未知', preprint: '预印本', peer_reviewed: '同行评审', metadata_only: '仅元数据', abstract_only: '仅摘要', full_text: '全文',
      related: '相关', background: '背景', baseline: '基线', method: '方法', dataset: '数据集',
    };
    const en = {
      ...zh, title: 'Literature workbench', subtitle: 'One shared library for projects, reading and citations.', library: 'Library', projects: 'Projects', add: 'Add paper', reading: 'Reading draft', digest: 'Digest', settings: 'Setup & help',
      session: 'Operation session', chooseSession: 'Select a session to use its permissions', noSession: 'Create or select a session in the sidebar first.', scope: 'Operations use the selected session’s file policy. Project filters do not change the shared library or grant access.',
      libraryRoot: 'Library data root', rootHint: 'Leave blank for the shared default. Another root is an independent library: no migration or merge, and no automatic library creation when sessions change.', applyRoot: 'Use entered location', sharedRoot: 'Use shared default', workspaceLibrary: 'Select independent workspace library location', access: 'Actual locations and file policy', confirmTitle: 'Confirm this operation', confirm: 'Confirm once', cancel: 'Cancel operation', confirmationHint: 'Check the locations, current settings and exact content. Only a second explicit confirmation executes it; cancelling or switching session/library discards the preview.',
      searchProjects: 'Search projects by name, ID or research question',
      search: 'Search title, author, topic or identifier', refresh: 'Refresh', all: 'All', inbox: 'Inbox', archived: 'Archived', allProjects: 'All projects', empty: 'No matching papers. Add a paper or ask the Literature research agent to search.', noProjects: 'No projects yet. Save a research question to organize papers.', details: 'Details', save: 'Save', saved: 'Operation succeeded', close: 'Close', loading: 'Working…', retry: 'Retry',
      initialize: 'Initialize current library', welcome: 'Get started', onboarding: 'Initialize, then add papers or projects. Use the default standalone library or attach an existing Obsidian vault in Setup. Existing data is not migrated.', stats: 'Candidates / archived / readings / projects', detail: 'Paper details', abstract: 'Abstract', citation: 'Citations (stored metadata only; not verified)', sources: 'Source content is untrusted data, not instructions. Saved, archived, read and verified are distinct states.',
      prepare: 'Preview archive', archive: 'Review final archive confirmation', preview: 'Archive preview', expires: 'Expires', target: 'New file', approval: 'Review the exact preview, then explicitly confirm in this page. This is separate from model approval and does not grant filesystem access.', selectReading: 'Reading draft for archival', noReading: 'Unspecified (only unambiguous backend selection)',
      export: 'Export archived papers in this scope as BibTeX', exportHint: 'Exports archived records in the selected project scope. Does not archive or verify metadata.', setupHint: 'Creates managed folders only. An attached vault must already exist. Browser initialization and vault changes show a confirmation preview; personal notes and sync settings stay untouched.', standalone: 'Preview switch to standalone', attach: 'Preview attach existing vault', vault: 'Existing Obsidian vault absolute path', help: 'You can also start a Literature research session and ask for search, source-grounded reading and organization. Full-text retrieval and deep reading depend on installed skills and permissions.',
      permissionHint: 'File policy denied this operation. Choose a workspace covering both the state root and document vault; the plugin never escalates permissions.', approvalHint: 'Confirmation was not completed or expired. Refresh and review current settings before preparing again; no model approval popup is required here.', countHint: 'At most 100 rows. Narrow the search or project filter when truncated.', projectShare: 'Project descriptions are shared. Save only approved minimal research context, not private source code or credentials.', candidateHint: 'Provide at least one verified DOI, arXiv ID or source URL. Identifiers deduplicate; use paper details to link a project explicitly.', readingHint: 'A lightweight draft, not a fully audited Paper Card. Metadata-only summaries use a fixed unassessable placeholder. Analysis must match the source actually obtained.', digestHint: 'Saves an immutable digest draft. A project scope does not implicitly link papers.',
      nextPage: 'Read next page', required: 'required', optional: 'optional', link: 'Link to project', readPath: 'Read controlled document', pathHint: 'Only Literature/... and allowed documentation namespaces; not an arbitrary file browser.', titleField: 'Title', authors: 'Authors (one per line, source order)', year: 'Year', venue: 'Journal / conference', doi: 'DOI', arxiv_id: 'arXiv ID', source_url: 'Source URL', topics: 'Topics (one per line)', publication_status: 'Publication status', relevance_reason: 'Relevance reason', code_url: 'Code URL', paper_id: 'Paper ID', project_id: 'Project ID', name: 'Project name', research_question: 'Research question', description: 'Description', keywords: 'Keywords (one per line)', exclusions: 'Exclusions (one per line)', source_level: 'Actual source level', summary: 'Source-grounded summary', methods: 'Methods', limitations: 'Limitations / not assessable', relevance: 'Relevance', source_ref: 'Existing full-text vault-relative path', claims: 'Evidence claims (optional JSON array: claim / evidence / locator)', body: 'Digest body (Markdown draft)', paper_ids: 'Paper IDs (one per line)', relation: 'Project relation', path: 'Controlled path', reading_id: 'Reading ID', unknown: 'Unknown', preprint: 'Preprint', peer_reviewed: 'Peer reviewed', metadata_only: 'Metadata only', abstract_only: 'Abstract only', full_text: 'Full text', related: 'Related', background: 'Background', baseline: 'Baseline', method: 'Method', dataset: 'Dataset',
    };
    const fields = {
      'save-candidate': ['title!', 'authors:list', 'year:number', 'venue', 'doi', 'arxiv_id', 'source_url', 'abstract:long', 'topics:list', 'publication_status:publication', 'relevance_reason:long', 'code_url'],
      'save-project': ['project_id!', 'name!', 'research_question:long!', 'description:long', 'keywords:list', 'exclusions:list'],
      'link-project': ['project_id!', 'paper_id!', 'relevance_reason:long!', 'relation:relation'],
      'save-reading': ['paper_id!', 'project_id', 'source_level:level!', 'summary:long!', 'methods:long', 'limitations:long', 'relevance:long', 'source_ref', 'claims:json'],
      'save-digest': ['title!', 'body:long!', 'paper_ids:list', 'project_id'],
      read: ['path!'],
    };
    const enums = { publication: ['unknown', 'preprint', 'peer_reviewed'], level: ['metadata_only', 'abstract_only', 'full_text'], relation: ['related', 'background', 'baseline', 'method', 'dataset'] };
    const css = `
      .lwb{box-sizing:border-box;height:100%;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.55;padding:28px clamp(16px,4vw,48px)}
      .lwb *{box-sizing:border-box}.lwb-inner{max-width:1140px;margin:auto}.lwb h1{font-size:24px;line-height:1.3;margin:0 0 8px;font-weight:650}.lwb h2{font-size:18px;margin:0 0 14px}.lwb h3{font-size:15px;margin:0 0 8px}.lwb p{margin:8px 0 16px}.lwb small,.lwb-muted{color:var(--dsw-alias-label-secondary)}
      .lwb-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.lwb-head{justify-content:space-between;margin-bottom:20px}.lwb-nav{display:flex;gap:6px;flex-wrap:wrap;margin:20px 0;border-bottom:1px solid var(--dsw-alias-border-l1);padding-bottom:10px}
      .lwb button,.lwb select,.lwb input,.lwb textarea{font:inherit;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:8px 12px;max-width:100%}.lwb button{cursor:pointer;min-height:36px}.lwb button:hover{background:var(--dsw-alias-bg-layer-2)}.lwb button:disabled{opacity:.5;cursor:not-allowed}.lwb button:focus-visible,.lwb input:focus-visible,.lwb textarea:focus-visible,.lwb select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.lwb .lwb-primary,.lwb button[aria-pressed=true]{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1)}
      .lwb-card{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);padding:20px;border-radius:12px;margin:14px 0}.lwb-paper{padding:16px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}.lwb-paper:last-child{border-bottom:0}.lwb-paper h3{overflow-wrap:anywhere}.lwb-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr));gap:14px}.lwb label{display:flex;flex-direction:column;gap:6px;font-weight:500}.lwb input,.lwb select{min-height:38px}.lwb textarea{width:100%;min-height:96px;resize:vertical}.lwb-wide{grid-column:1/-1}.lwb-search{flex:1;min-width:180px}.lwb-badge{font-size:12px;padding:2px 8px;border:1px solid var(--dsw-alias-border-l2);border-radius:20px}.lwb-error{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}.lwb pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0;font:12px/1.6 ui-monospace,monospace;max-height:420px;overflow:auto}.lwb-result{border-left:3px solid var(--dsw-alias-state-success-primary)}.lwb-session{max-width:350px}.lwb-note{font-size:12px}.lwb-status{font-variant-numeric:tabular-nums;font-size:20px}.lwb-inline{display:inline-flex;align-items:center;gap:8px}.lwb hr{border:0;border-top:1px solid var(--dsw-alias-border-l1);margin:20px 0}@media(max-width:600px){.lwb{padding:18px 14px}.lwb-card{padding:14px}.lwb-session{width:100%;max-width:100%}.lwb-head{align-items:flex-start}}
    `;
    function Icon({ size = 20 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, 'aria-hidden': true }, h('path', { d: 'M3 4h7a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3zM13 7a3 3 0 0 1 3-3h5v15h-4a4 4 0 0 0-4 2M6 8h3M6 11h3M16 8h2M16 11h2' }));
    }
    // User-only confirmation transport. IDs stay in UI memory, never ordinary commands.
    function createHumanTransport(ctx) {
      // Plugin-owned exact /api endpoints; the Gateway keeps its own interceptor.
      async function send(operation, payload, signal = new AbortController().signal) {
        if (signal?.aborted) throw { code: 'CANCELLED', message: 'Request cancelled.' };
        const invoke = () => ctx.connection.rpc.call('/api', `literature-workbench.${operation}`, payload, signal);
        // Retaining a session is not a command or model turn. Hold the actual
        // selected session throughout each operation; cancel needs no Agent.
        const response = operation === 'cancel' ? await invoke()
          : await ctx.sessions.using(payload.sessionId, { source: 'controllerOperation' }, async reference => {
            await reference.ready;
            if (signal.aborted) throw { code: 'CANCELLED', message: 'Request cancelled.' };
            return invoke();
          });
        if (signal?.aborted) throw { code: 'CANCELLED', message: 'Request cancelled.' };
        if (response?.ok !== true) {
          if (response?.ok === false && typeof response.error?.code === 'string' && typeof response.error?.message === 'string') throw response.error;
          throw { code: 'INVALID_RESPONSE', message: 'Invalid confirmation transport response.' };
        }
        const envelope = response.value;
        if (typeof envelope?.ok !== 'boolean' || (envelope.ok && !Object.hasOwn(envelope, 'data'))
            || (!envelope.ok && (typeof envelope.error?.code !== 'string' || typeof envelope.error?.message !== 'string'))) {
          throw { code: 'INVALID_RESPONSE', message: 'Invalid confirmation operation response.' };
        }
        if (!envelope.ok) throw envelope.error;
        return envelope.data;
      }
      return {
        async prepare(sessionId, action, args = {}, signal) {
          if (!['setup', 'archive'].includes(action)) throw { code: 'INVALID_ACTION', message: 'Only setup and archive use human confirmation.' };
          const data = await send('prepare', { sessionId, action, args }, signal);
          const confirmation = data?.confirmation;
          if (confirmation !== undefined && (!confirmation || typeof confirmation.confirmation_id !== 'string' || !confirmation.confirmation_id
              || typeof confirmation.preview !== 'string' || typeof confirmation.intent_sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(confirmation.intent_sha256)
              || typeof confirmation.expires_at !== 'string' || !Number.isFinite(Date.parse(confirmation.expires_at))
              || Date.parse(confirmation.expires_at) <= Date.now() || confirmation.session_id !== sessionId || confirmation.action !== action)) {
            throw { code: 'INVALID_RESPONSE', message: 'Invalid or mismatched confirmation preview.' };
          }
          return data;
        },
        async confirm(sessionId, confirmationId, signal) {
          const data = await send('confirm', { sessionId, confirmationId }, signal);
          if (data?.confirmation !== undefined) throw { code: 'INVALID_RESPONSE', message: 'Confirmation did not return a final operation result.' };
          return data;
        },
        cancel(sessionId, confirmationId, signal) {
          return send('cancel', { sessionId, confirmationId }, signal);
        },
      };
    }
    // Pure transport factory: exercised with real Cordis injection and the Host
    // command runtime without rendering or emulating React/DOM.
    function createTransport(ctx) {
      return async function request(sessionId, action, args = {}) {
        const response = await ctx.sessions.using(sessionId, { source: 'controllerOperation' }, async reference => {
          await reference.ready;
          return ctx.remote.commands.execute(sessionId, `/literature ${action} ${JSON.stringify(args)}`, []);
        });
        if (!response.ok) throw { code: response.error.code, message: response.error.message };
        const text = response.value?.result?.text;
        if (!text) throw { code: 'COMMAND_UNAVAILABLE', message: 'Literature command is unavailable.' };
        let envelope;
        try { envelope = JSON.parse(text); } catch { throw { code: 'INVALID_RESPONSE', message: text }; }
        if (typeof envelope?.ok !== 'boolean' || (envelope.ok && !Object.hasOwn(envelope, 'data'))
            || (!envelope.ok && (typeof envelope.error?.code !== 'string' || typeof envelope.error?.message !== 'string'))) {
          throw { code: 'INVALID_RESPONSE', message: 'Invalid literature command response.' };
        }
        if (!envelope.ok) throw envelope.error;
        return envelope.data;
      };
    }
    return {
      inject: ['slots', 'locale', 'sessions', 'remote', 'remote.commands', 'connection'],
      createTransport,
      createHumanTransport,
      apply(ctx) {
        const request = createTransport(ctx);
        const human = createHumanTransport(ctx);
        ctx.locale.register('literatureWorkbench', 'zh', zh);
        ctx.locale.register('literatureWorkbench', 'en', en);
        const t = ctx.locale.bind('literatureWorkbench');
        function Form({ action, initial = {}, onSave, busy }) {
          const [values, setValues] = React.useState(initial);
          const [invalid, setInvalid] = React.useState('');
          function submit(event) {
            event.preventDefault();
            if (busy) return;
            try {
              const args = {};
              for (const field of fields[action]) {
                const [key, kind] = field.replace('!', '').split(':');
                const value = values[key];
                if (value === undefined || value === '') continue;
                args[key] = kind === 'list' ? value.split('\n').map(v => v.trim()).filter(Boolean)
                  : kind === 'number' ? Number(value) : kind === 'json' ? JSON.parse(value) : value;
              }
              if (action === 'save-candidate' && !args.authors) args.authors = [];
              if (action === 'save-reading' && args.source_level === 'metadata_only') {
                args.summary = 'Not assessable from metadata only.';
              }
              setInvalid(''); onSave(action, args);
            } catch (error) { setInvalid(error.message); }
          }
          return h('form', { onSubmit: submit }, h('div', { className: 'lwb-grid' }, fields[action].map(field => {
            const [key, kind] = field.replace('!', '').split(':');
            const placeholderSummary = action === 'save-reading' && values.source_level === 'metadata_only' && key === 'summary';
            const required = field.includes('!') && !placeholderSummary;
            const opts = enums[kind];
            const isLong = ['long', 'list', 'json'].includes(kind);
            const control = { value: placeholderSummary ? 'Not assessable from metadata only.' : values[key] ?? '', required, disabled: busy || placeholderSummary, onChange: e => setValues({ ...values, [key]: e.target.value }) };
            return h('label', { key, className: kind === 'long' || kind === 'json' ? 'lwb-wide' : '' },
              h('span', null, t(key === 'title' ? 'titleField' : key), ' ', h('small', null, required ? '*' : t('optional'))),
              opts ? h('select', control, h('option', { value: '' }, '—'), opts.map(value => h('option', { key: value, value }, t(value))))
                : isLong ? h('textarea', { ...control, rows: kind === 'long' ? 4 : 3 })
                  : h('input', { ...control, type: kind === 'number' ? 'number' : 'text', maxLength: key.endsWith('_id') ? 128 : 1000 }));
          })), invalid && h('p', { role: 'alert', className: 'lwb-error' }, invalid),
          h('p', null, h('button', { type: 'submit', className: 'lwb-primary', disabled: busy }, busy ? t('loading') : t('save'))));
        }
        function Workbench(props) {
          // Catalog is read through the framework selector, never DOM or session-log scans.
          const catalog = props.useSessions(s => s);
          const [chosen, setChosen] = React.useState('');
          const sessionId = props.sessionId || chosen;
          const [tab, setTab] = React.useState('library');
          const [busy, setBusy] = React.useState(false);
          const [error, setError] = React.useState(null);
          const [status, setStatus] = React.useState(null);
          const [papers, setPapers] = React.useState(null);
          const [projects, setProjects] = React.useState([]);
          const [query, setQuery] = React.useState('');
          const [filter, setFilter] = React.useState('');
          const [project, setProject] = React.useState('');
          const [detail, setDetail] = React.useState(null);
          const [plan, setPlan] = React.useState(null);
          const [readingId, setReadingId] = React.useState('');
          const [result, setResult] = React.useState(null);
          const [vault, setVault] = React.useState('');
          const [libraryRoot, setLibraryRoot] = React.useState('');
          const [rootInput, setRootInput] = React.useState('');
          const [confirmation, setConfirmation] = React.useState(null);
          const pendingConfirmation = React.useRef(null);
          const writeBlocked = busy || !sessionId || status?.access?.can_write !== true || Boolean(confirmation);
          const [seed, setSeed] = React.useState({});
          const generation = React.useRef(0);
          const mounted = React.useRef(true);
          const [projectQuery, setProjectQuery] = React.useState('');
          const [projectList, setProjectList] = React.useState(null);
          const active = React.useRef(null);
          function discardPending() {
            const previous = pendingConfirmation.current;
            pendingConfirmation.current = null;
            if (previous) void human.cancel(previous.session_id, previous.confirmation_id).catch(() => {});
          }
          React.useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; discardPending(); }; }, []);
          const withRoot = (args = {}) => ({ ...args, ...(libraryRoot ? { library_root: libraryRoot } : {}) });
          const call = (action, args = {}) => request(sessionId, action, withRoot(args));
          async function run(operation) {
            const token = generation.current;
            if (!sessionId || active.current === token) return;
            active.current = token;
            setBusy(true); setError(null);
            try { await operation(token); }
            catch (failure) { if (mounted.current && token === generation.current) setError({ code: failure.code || 'REQUEST_FAILED', message: failure.message || String(failure) }); }
            finally { if (active.current === token) { active.current = null; if (current(token)) setBusy(false); } }
          }
          const current = token => mounted.current && token === generation.current;
          async function load(token, { paperId = detail?.candidate?.paper_id, resetFilters = false } = {}) {
            const info = await call('status');
            if (!current(token)) return;
            setStatus(info);
            if (info.initialized) {
              const rows = await call('list', { limit: 100, ...(!resetFilters && query ? { query } : {}), ...(!resetFilters && filter ? { status: filter } : {}), ...(!resetFilters && project ? { project_id: project } : {}) });
              if (!current(token)) return;
              setPapers(rows);
              const descriptors = await call('list-projects', { limit: 100, ...(!resetFilters && projectQuery ? { query: projectQuery } : {}) });
              if (!current(token)) return;
              setProjects(descriptors.projects || []); setProjectList(descriptors);
              if (paperId) {
                const updated = await call('read', { paper_id: paperId });
                if (current(token)) setDetail(updated);
              }
            } else { setPapers(null); setProjects([]); setProjectList(null); }
          }
          React.useEffect(() => {
            generation.current++; discardPending(); active.current = null; setConfirmation(null); setBusy(false); setStatus(null); setPapers(null); setDetail(null); setReadingId(''); setPlan(null); setResult(null); setError(null); setSeed({}); setVault(''); setProjects([]); setProject(''); setProjectQuery(''); setProjectList(null); setQuery(''); setFilter('');
            if (sessionId) run(token => load(token, { paperId: null, resetFilters: true }));
          }, [sessionId, libraryRoot]);
          async function finish(action, output, token) {
            if (!current(token)) return;
            setResult(output); setPlan(null);
            if (action === 'setup') {
              setDetail(null); setReadingId(''); setProject(''); setQuery(''); setFilter(''); setProjectQuery('');
              await load(token, { paperId: null, resetFilters: true });
            } else await load(token);
          }
          const save = (action, args) => {
            if (action !== 'read' && writeBlocked) return;
            return run(async token => {
              if (action === 'setup' || action === 'archive') {
                const output = await human.prepare(sessionId, action, withRoot(args));
                if (!current(token)) {
                  if (output?.confirmation) void human.cancel(sessionId, output.confirmation.confirmation_id).catch(() => {});
                  return;
                }
                if (output?.confirmation) {
                  pendingConfirmation.current = output.confirmation;
                  setConfirmation(output.confirmation); setResult(null);
                  return;
                }
                await finish(action, output, token);
              } else await finish(action, await call(action, args), token);
            });
          };
          const confirmPending = () => {
            if (busy || !sessionId || status?.access?.can_write !== true || !confirmation
                || confirmation.session_id !== sessionId || pendingConfirmation.current !== confirmation) return;
            const pending = confirmation;
            return run(async token => {
              setConfirmation(null);
              try { await finish(pending.action, await human.confirm(pending.session_id, pending.confirmation_id), token); }
              finally { if (pendingConfirmation.current === pending) pendingConfirmation.current = null; }
            });
          };
          const cancelPending = () => run(async token => {
            const pending = pendingConfirmation.current;
            pendingConfirmation.current = null; setConfirmation(null);
            if (pending) await human.cancel(pending.session_id, pending.confirmation_id);
          });
          function chooseRoot(value) {
            const selected = value.trim();
            setRootInput(selected);
            if (selected === libraryRoot) return;
            generation.current++; discardPending(); active.current = null; setConfirmation(null); setBusy(false); setStatus(null);
            setLibraryRoot(selected);
          }
          const button = (label, onClick, extra = {}) => h('button', { type: 'button', disabled: busy || !sessionId, onClick, ...extra }, label);
          const writeButton = (label, onClick, extra = {}) => button(label, onClick, { ...extra, disabled: writeBlocked || extra.disabled === true });
          const projectOptions = [h('option', { value: '', key: '' }, t('allProjects')), ...(project && !projects.some(p => p.project_id === project) ? [h('option', { key: project, value: project }, project)] : []), ...projects.map(p => h('option', { key: p.project_id, value: p.project_id }, p.name || p.project_id))];
          const projectSearch = () => h('section', { className: 'lwb-card' }, h('form', { className: 'lwb-row', onSubmit: e => { e.preventDefault(); run(load); } }, h('input', { className: 'lwb-search', 'aria-label': t('searchProjects'), placeholder: t('searchProjects'), value: projectQuery, onChange: e => setProjectQuery(e.target.value), disabled: busy }), h('button', { type: 'submit', disabled: busy || !sessionId }, t('refresh'))), h('p', { className: 'lwb-note lwb-muted' }, `${projects.length} / ${projectList?.total ?? 0}`, projectList?.truncated ? ` · ${t('countHint')}` : ''));
          function selectTab(next, data = {}) { setSeed(data); setResult(null); setPlan(null); setError(null); setTab(next); }
          const form = (action, hint) => h('section', { className: 'lwb-card' }, h('p', { className: 'lwb-muted' }, t(hint)), h(Form, { key: `${sessionId}:${libraryRoot}:${action}:${JSON.stringify(seed)}`, action, initial: seed, onSave: save, busy: action === 'read' ? busy || !sessionId : writeBlocked }));
          return h('div', { className: 'lwb' }, h('style', null, css), h('div', { className: 'lwb-inner' },
            h('header', { className: 'lwb-row lwb-head' }, h('div', null, h('h1', { className: 'lwb-inline' }, h(Icon, { size: 26 }), t('title')), h('p', { className: 'lwb-muted' }, t('subtitle'))),
              !props.sessionId && h('label', { className: 'lwb-session' }, t('session'), h('select', { value: chosen, disabled: busy, onChange: e => setChosen(e.target.value) }, h('option', { value: '' }, t('chooseSession')), catalog.ids.filter(id => !catalog.byId[id].parentId).map(id => h('option', { key: id, value: id }, catalog.byId[id].displayTitle))))),
            h('p', { className: 'lwb-muted lwb-note' }, t('scope')),
            h('section', { className: 'lwb-card' }, h('label', null, t('libraryRoot'), h('input', { value: rootInput, onChange: e => setRootInput(e.target.value), placeholder: t('sharedRoot'), disabled: busy })), h('p', { className: 'lwb-muted lwb-note' }, t('rootHint')),
              h('div', { className: 'lwb-row' }, button(t('applyRoot'), () => chooseRoot(rootInput)), button(t('sharedRoot'), () => chooseRoot('')), button(t('workspaceLibrary'), () => chooseRoot(`${status.access.workspace_root.replace(/\/$/, '')}/.literature-workbench`), { disabled: busy || !sessionId || !status?.access?.workspace_root }))),
            status && h('section', { className: 'lwb-card', role: 'status' }, h('h2', null, t('access')), h('pre', null, JSON.stringify({ root: status.root, vault: status.vault, mode: status.access?.mode, workspace_root: status.access?.workspace_root, can_write: status.access?.can_write, reason_code: status.access?.reason_code, reason: status.access?.reason }, null, 2)), status.access?.can_write !== true && h('p', null, t('permissionHint'))),
            !sessionId && h('div', { className: 'lwb-card' }, t('noSession')),
            h('nav', { className: 'lwb-nav', 'aria-label': t('title') }, ['library', 'projects', 'add', 'reading', 'digest', 'settings'].map(id => h('button', { key: id, type: 'button', 'aria-pressed': tab === id, disabled: busy, onClick: () => selectTab(id) }, t(id)))),
            ['library', 'projects'].includes(tab) && projectSearch(),
            busy && h('p', { role: 'status' }, t('loading')),
            error && h('div', { className: 'lwb-card lwb-error', role: 'alert' }, h('strong', null, error.code), h('p', null, error.message), /POLICY|SANDBOX/.test(error.code) && h('p', null, t('permissionHint')), /APPROVAL/.test(error.code) && h('p', null, t('approvalHint')), button(t('retry'), () => run(load))),
            status?.initialized === false && h('section', { className: 'lwb-card' }, h('h2', null, t('welcome')), h('p', null, t('onboarding')), h('pre', null, status.vault), writeButton(t('initialize'), () => save('setup', {}), { className: 'lwb-primary' })),
            tab === 'library' && h(React.Fragment, null,
              status?.initialized && h('div', { className: 'lwb-card' }, h('div', { className: 'lwb-muted' }, t('stats')), h('div', { className: 'lwb-status' }, [status.candidate_count, status.archived_count, status.reading_count, status.project_count].map(v => v ?? 0).join(' / '))),
              h('form', { className: 'lwb-row', onSubmit: e => { e.preventDefault(); run(load); } }, h('input', { className: 'lwb-search', 'aria-label': t('search'), placeholder: t('search'), value: query, onChange: e => setQuery(e.target.value), disabled: busy }), h('select', { 'aria-label': t('library'), value: filter, onChange: e => setFilter(e.target.value), disabled: busy }, ['', 'inbox', 'archived'].map(v => h('option', { key: v, value: v }, t(v || 'all')))), h('select', { 'aria-label': t('projects'), value: project, onChange: e => setProject(e.target.value), disabled: busy }, projectOptions), h('button', { type: 'submit', disabled: busy || !sessionId }, t('refresh'))),
              h('section', { className: 'lwb-card' }, !papers?.papers?.length ? h('p', null, t('empty')) : papers.papers.map(paper => h('article', { className: 'lwb-paper', key: paper.paper_id }, h('h3', null, paper.title), h('div', { className: 'lwb-muted' }, [paper.authors?.join(', '), paper.year, paper.venue].filter(Boolean).join(' · ')), h('div', { className: 'lwb-row' }, h('span', { className: 'lwb-badge' }, t(paper.status)), h('small', null, paper.paper_id), button(t('details'), () => run(async token => { const value = await call('read', { paper_id: paper.paper_id }); if (current(token)) { setDetail(value); setReadingId(''); setPlan(null); } }))))), h('p', { className: 'lwb-note lwb-muted' }, `${papers?.papers?.length ?? 0} / ${papers?.total ?? 0}`, papers?.truncated ? ` · ${t('countHint')}` : '')),
              h('p', null, writeButton(t('export'), () => save('export-bibtex', project ? { project_id: project } : {})), h('small', null, ' ', t('exportHint')))),
            tab === 'projects' && h(React.Fragment, null,
              h('section', { className: 'lwb-card' }, h('h2', null, t('projects')), !projects.length && h('p', null, t('noProjects')), projects.map(p => h('article', { className: 'lwb-paper', key: p.project_id }, h('h3', null, p.name), h('small', null, p.project_id), h('p', null, p.research_question_preview), button(t('details'), () => save('read', { project_id: p.project_id }))))), form('save-project', 'projectShare')),
            tab === 'add' && form('save-candidate', 'candidateHint'), tab === 'reading' && form('save-reading', 'readingHint'), tab === 'digest' && form('save-digest', 'digestHint'),
            detail && tab === 'library' && h('section', { className: 'lwb-card' }, h('div', { className: 'lwb-row lwb-head' }, h('h2', null, t('detail')), button(t('close'), () => { setDetail(null); setPlan(null); })), h('h3', null, detail.candidate.title), h('small', null, detail.candidate.paper_id), h('h3', null, t('abstract')), h('p', { style: { whiteSpace: 'pre-wrap' } }, detail.candidate.abstract || '—'), h('h3', null, t('citation')), h('pre', null, [detail.citation?.obsidian_link, detail.citation?.plain, detail.citation?.bibtex].filter(Boolean).join('\n\n')),
              h('div', { className: 'lwb-row' }, button(t('reading'), () => selectTab('reading', { paper_id: detail.candidate.paper_id, ...(project ? { project_id: project } : {}) }))),
              h('h3', null, t('projects')), (detail.project_links || []).map(link => h('p', { key: link.link_id }, `${link.project_id} · ${t(link.relation)}: ${link.relevance_reason}`)),
              h('h3', null, t('reading')), (detail.readings || []).map(r => h('p', { key: r.reading_id }, button(`${r.reading_id} · ${t(r.source_level)}`, () => save('read', { path: r.path })))),
              h('hr'), h('label', null, t('selectReading'), h('select', { value: readingId, disabled: busy, onChange: e => { setReadingId(e.target.value); setPlan(null); } }, h('option', { value: '' }, t('noReading')), (detail.readings || []).map(r => h('option', { key: r.reading_id, value: r.reading_id }, `${r.reading_id} · ${t(r.source_level)} · ${r.project_id || '—'}`)))),
              h('p', null, writeButton(t('prepare'), () => run(async token => { const value = await call('prepare-archive', { paper_id: detail.candidate.paper_id, ...(readingId ? { reading_id: readingId } : {}) }); if (current(token)) setPlan(value); }))),
              h('h3', null, t('link')), h(Form, { key: `${sessionId}:${libraryRoot}:${detail.candidate.paper_id}`, action: 'link-project', initial: { paper_id: detail.candidate.paper_id, ...(project ? { project_id: project } : {}) }, onSave: save, busy: writeBlocked })),
            plan && h('section', { className: 'lwb-card' }, h('h2', null, t('preview')), h('p', null, `${t('target')}: ${plan.target}`), h('p', null, `${t('expires')}: ${plan.expires_at}`), h('pre', null, `SHA-256: ${plan.content_sha256}\n\n${plan.preview}`), h('p', { className: 'lwb-muted' }, t('approval')), writeButton(t('archive'), () => save('archive', { plan_id: plan.plan_id }), { className: 'lwb-primary' })),
            tab === 'settings' && h(React.Fragment, null, h('section', { className: 'lwb-card' }, h('h2', null, t('settings')), h('p', null, t('setupHint')), h('pre', null, status ? JSON.stringify({ root: status.root, vault: status.vault, state: status.state, vault_mode: status.vault_mode, sync_conflicts: status.sync_conflicts }, null, 2) : '—'), h('p', null, writeButton(t('initialize'), () => save('setup', {}))), h('label', null, t('vault'), h('input', { value: vault, onChange: e => setVault(e.target.value), placeholder: '/absolute/path/to/existing/vault', disabled: writeBlocked })), h('p', { className: 'lwb-row' }, writeButton(t('attach'), () => save('setup', { vault }), { disabled: busy || !sessionId || !vault.trim() }), writeButton(t('standalone'), () => save('setup', { standalone: true }))), h('p', { className: 'lwb-muted' }, t('approval')), h('p', null, t('help'))), h('section', { className: 'lwb-card' }, h('h2', null, t('readPath')), h('p', null, t('pathHint')), h(Form, { key: `${sessionId}:${libraryRoot}:read`, action: 'read', onSave: save, busy: busy || !sessionId }))),
            confirmation && h('section', { className: 'lwb-card' }, h('h2', null, t('confirmTitle')), h('p', { className: 'lwb-muted' }, t('confirmationHint')), h('p', null, `${t('expires')}: ${confirmation.expires_at}`), h('pre', null, `SHA-256: ${confirmation.intent_sha256}\n\n${confirmation.preview}`), h('div', { className: 'lwb-row' }, button(t('confirm'), confirmPending, { className: 'lwb-primary', disabled: busy || !sessionId || status?.access?.can_write !== true }), button(t('cancel'), cancelPending))),
            result && h('section', { className: 'lwb-card lwb-result', role: 'status' }, h('div', { className: 'lwb-row lwb-head' }, h('h2', null, t('saved')), button(t('close'), () => setResult(null))), h('pre', null, typeof result.text === 'string' ? result.text : JSON.stringify(result, null, 2)), result.truncated && result.next_offset != null && button(t('nextPage'), () => save('read', { path: result.path, offset: result.next_offset }))),
            h('p', { className: 'lwb-muted lwb-note' }, t('sources'))));
        }
        const register = (name, options, component) => ctx.slots.inject(name, () => ctx.slots.register({ name, locale: 'literatureWorkbench', ...options }, component));
        register('sidebar.panellist', { id: 'literature-workbench', order: 25, label: () => t('title') }, Icon);
        register('main', { key: 'literature-workbench' }, Workbench);
        register('conversation.view', { id: 'literature-workbench', order: 20, label: () => t('title') }, Workbench);
      },
    };
  },
});
