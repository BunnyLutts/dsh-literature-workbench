window.__ModuleLoader__.load({
  id: '@bunnylutts/dsh-literature-workbench',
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
      .lw-discuss-entry{display:flex;gap:12px;align-items:flex-start;margin:16px 0;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-2)}
      .lw-discuss-entry-glyph{flex:none;width:36px;height:36px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-brand-primary);display:inline-flex;align-items:center;justify-content:center}
      .lw-discuss-entry-body{flex:1;min-width:0}
      .lw-discuss-entry-body h4{margin:0 0 4px;font-size:14px;font-weight:600}
      .lw-discuss-entry-body p{margin:0 0 10px;font-size:12px;line-height:1.6}
      .lw-paperpage{background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;padding:24px clamp(16px,3vw,34px)}
      .lw-overline{margin:0 0 2px;font-size:11px;line-height:1.5;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
      .lw-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
      .lw-paperpage-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 12px}
      .lw-paper-title{margin:0 0 14px;font-size:clamp(22px,2.4vw,30px);line-height:1.24;font-weight:650;letter-spacing:-.01em;overflow-wrap:anywhere;max-width:82ch}
      .lw-author-row{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}
      .lw-author-chip{display:inline-flex;align-items:center;gap:7px;padding:3px 11px 3px 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-1);font-size:12px;color:var(--dsw-alias-label-primary);max-width:100%}
      .lw-author-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .lw-avatar{flex:none;width:20px;height:20px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary);font-size:10px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}
      .lw-chiprow{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 18px}
      .lw-tag{font-size:11px;line-height:20px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);white-space:nowrap}
      .lw-tag[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
      .lw-tag[data-tone=brand]{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}
      .lw-actionrow{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 20px}
      button.lw-action{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;white-space:nowrap;min-height:0}
      button.lw-action:hover{background:var(--dsw-alias-bg-layer-2)}
      button.lw-action[data-variant=primary]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
      button.lw-action[data-variant=primary]:hover{background:var(--dsw-alias-brand-primary);opacity:.92}
      button.lw-action:disabled{opacity:.5;cursor:not-allowed}
      button.lw-action:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
      .lw-tabs{display:inline-flex;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);margin:0 0 22px}
      button.lw-tab{border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;font-weight:500;padding:5px 14px;min-height:0;cursor:pointer}
      button.lw-tab[aria-selected=true]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-border-l1)}
      button.lw-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
      .lw-papergrid{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:30px;align-items:start}
      @media (max-width:880px){.lw-papergrid{grid-template-columns:minmax(0,1fr)}}
      .lw-papermain{min-width:0}
      .lw-paperrail{display:flex;flex-direction:column;gap:12px;min-width:0}
      .lw-widget{border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-2);padding:14px}
      .lw-widget .lw-overline{margin-bottom:8px}
      .lw-widget p{margin:0 0 8px;font-size:12px;line-height:1.6}
      .lw-widget p:last-child{margin-bottom:0}
      .lw-widget code{font-size:11px;overflow-wrap:anywhere}
      .lw-widget-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
      button.lw-mini-btn{display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:11px;white-space:nowrap;min-height:0;cursor:pointer}
      button.lw-mini-btn:hover{background:var(--dsw-alias-bg-layer-2)}
      button.lw-mini-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
      .lw-sec{margin:0 0 26px}
      .lw-sec h4{margin:0 0 10px;font-size:16px;font-weight:600}
      .lw-abstract{margin:0;max-width:76ch;font-family:"Source Serif 4","Source Serif Pro",Georgia,"Noto Serif SC","Songti SC",serif;font-size:15.5px;line-height:1.78;color:var(--dsw-alias-label-primary)}
      .lw-summary-card{margin:0 0 24px;padding:18px 20px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-2)}
      .lw-summary-card p{margin:0;font-size:14px;line-height:1.75;white-space:pre-wrap}
      .lw-prose{font-size:13.5px;line-height:1.72;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
      .lw-prose p{margin:0 0 12px;white-space:pre-wrap}
      .lw-prose ul{margin:0 0 12px;padding-left:20px;display:flex;flex-direction:column;gap:5px}
      .lw-prose li{line-height:1.66}
      .lw-prose blockquote{margin:0 0 12px;padding:8px 12px;border-left:3px solid var(--dsw-alias-brand-primary);border-radius:0 8px 8px 0;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary)}
      .lw-prose blockquote p{margin:0}
      .lw-prose .lw-prose-h{margin:16px 0 8px;font-size:13px;font-weight:600}
      .lw-prose code,.lw-abstract code{font-family:ui-monospace,monospace;font-size:.92em;background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:4px;padding:0 4px}
      .lw-prose pre.lw-codeblock{margin:0 0 12px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2);font:12px/1.6 ui-monospace,monospace;overflow:auto;max-height:420px;white-space:pre-wrap}
      .lw-note-sec{border-top:1px solid var(--dsw-alias-border-l1);padding-top:18px;margin-top:18px}
      .lw-promptsection{margin:28px 0 4px}
      .lw-promptgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}
      @media (max-width:720px){.lw-promptgrid{grid-template-columns:minmax(0,1fr)}}
      button.lw-promptcard{display:flex;align-items:center;gap:12px;text-align:left;padding:13px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);min-height:0;cursor:pointer}
      button.lw-promptcard:hover{border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}
      button.lw-promptcard:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
      button.lw-promptcard:disabled{opacity:.5;cursor:not-allowed}
      .lw-prompticon{flex:none;width:38px;height:38px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;display:inline-flex;align-items:center;justify-content:center;background:color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, var(--dsw-alias-bg-base));color:var(--dsw-alias-brand-primary)}
      .lw-prompttext{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
      .lw-prompttext strong{font-size:13px;font-weight:600}
      .lw-prompttext span{font-size:11.5px;color:var(--dsw-alias-label-secondary)}
      .lw-promptarrow{flex:none;display:inline-flex;color:var(--dsw-alias-label-secondary)}
      .lw-prompth{margin:0;font-size:18px;line-height:1.35;font-weight:600}
      .lw-rawdetails{margin-top:10px}
      .lw-rawdetails summary{cursor:pointer;font-size:12px;color:var(--dsw-alias-label-secondary)}
      .lw-rawdetails summary:hover{color:var(--dsw-alias-label-primary)}
      .lw-inline-msg{display:flex;align-items:flex-start;gap:6px;margin:0 0 16px;font-size:12px;line-height:1.5;overflow-wrap:anywhere}
      .lw-inline-msg[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
      .lw-inline-msg[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
      .lw-inline-msg svg{flex:none;margin-top:2px}
      .lw-syncbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:0 0 16px;padding:8px 12px;border:1px solid var(--dsw-alias-state-success-primary);border-radius:10px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:1.5;color:var(--dsw-alias-state-success-primary)}
      .lw-syncbar .lw-muted{color:var(--dsw-alias-label-secondary)}
      .lw-syncbar button{margin-left:auto}
      .lw-noteditor{display:flex;flex-direction:column;gap:16px}
      .lw-noteditor-head{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;justify-content:space-between}
      .lw-noteditor-hint{margin:4px 0 0;font-size:12px;line-height:1.6;max-width:60ch}
      .lw-noteditor-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
      .lw-editstatus{font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;gap:5px}
      .lw-editstatus[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
      .lw-editstatus[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
      .lw-editstatus[data-tone=saving]{color:var(--dsw-alias-brand-primary)}
      .lw-notegrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
      @media (max-width:760px){.lw-notegrid{grid-template-columns:minmax(0,1fr)}}
      .lw-notefield{display:flex;flex-direction:column;gap:5px;min-width:0}
      .lw-notefield span{font-size:12px;font-weight:600}
      .lw-notefield small{font-size:11px;line-height:1.5;margin-bottom:2px}
      .lw-notefield:last-child{grid-column:1/-1}
      .lw-notefield textarea{width:100%;min-height:96px;resize:vertical;font-family:inherit;font-size:12.5px;line-height:1.7;padding:9px 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
      .lw-notefield textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:0}
    `;

    // Paper-discussion surfaces render in the conversation dock and the native
    // document toolbar, outside the .lw page, so they carry their own tokens-only
    // stylesheet. Only --dsw-alias-* theme tokens and literal geometry are used.
    const discussionCss = `
      .lw-dock{box-sizing:border-box;width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.5;padding:12px 14px;margin:6px 0}
      .lw-dock *{box-sizing:border-box}
      .lw-dock button{font:inherit;cursor:pointer}
      .lw-dock-row{display:flex;align-items:flex-start;gap:10px;min-width:0}
      .lw-dock-glyph{flex:none;width:32px;height:32px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary);display:inline-flex;align-items:center;justify-content:center}
      .lw-dock-glyph[data-tone=warn]{color:var(--dsw-alias-state-warn-primary)}
      .lw-dock-titles{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
      .lw-dock-title{font-size:13px;font-weight:600;line-height:1.45;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
      .lw-dock-meta{font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .lw-dock-copy{margin:4px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
      .lw-dock-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}
      .lw-chip{font-size:11px;line-height:18px;padding:0 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);white-space:nowrap}
      .lw-chip[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
      .lw-chip[data-tone=warn]{color:var(--dsw-alias-state-warn-primary)}
      .lw-chip[data-tone=idle]{color:var(--dsw-alias-state-idle-primary)}
      .lw-iconbtn{flex:none;width:26px;height:26px;padding:0;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);display:inline-flex;align-items:center;justify-content:center}
      .lw-iconbtn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
      .lw-iconbtn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
      .lw-dock-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px}
      .lw-btn{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 11px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12px;font-weight:500;white-space:nowrap}
      .lw-btn:hover{background:var(--dsw-alias-bg-layer-2)}
      .lw-btn:disabled{opacity:.5;cursor:not-allowed}
      .lw-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
      .lw-btn[data-variant=primary]{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
      .lw-btn[data-variant=primary]:hover{background:var(--dsw-alias-brand-primary);opacity:.92}
      .lw-btn[data-variant=ghost]{border-color:transparent;background:transparent;color:var(--dsw-alias-label-secondary)}
      .lw-btn[data-variant=ghost]:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
      .lw-btn svg{flex:none}
      .lw-dock-spacer{flex:1 1 auto}
      .lw-dock-hint{display:flex;align-items:flex-start;gap:6px;margin:9px 0 0;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
      .lw-dock-hint svg{flex:none;margin-top:2px}
      .lw-dock-msg{display:flex;align-items:flex-start;gap:6px;margin:9px 0 0;font-size:12px;line-height:1.5;overflow-wrap:anywhere}
      .lw-dock-msg[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
      .lw-dock-msg[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
      .lw-dock-msg svg{flex:none;margin-top:2px}
      .lw-editor{display:flex;flex-direction:column;gap:10px;margin-top:12px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
      .lw-editor label{display:flex;flex-direction:column;gap:5px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
      .lw-editor input,.lw-editor textarea{width:100%;font-family:inherit;font-size:12px;line-height:1.6;padding:7px 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);resize:vertical}
      .lw-editor textarea{min-height:132px}
      .lw-editor input:focus-visible,.lw-editor textarea:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:0}
      .lw-editor-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
      .lw-editor-count{margin-left:auto;font-size:11px;color:var(--dsw-alias-label-secondary)}
      .lw-editor-note{margin:0;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
      .lw-preview{display:inline-flex;align-items:center;gap:8px;min-width:0}
      .lw-preview-btn{display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;white-space:nowrap;cursor:pointer}
      .lw-preview-btn:hover{background:var(--dsw-alias-bg-layer-2)}
      .lw-preview-btn:disabled{opacity:.55;cursor:not-allowed}
      .lw-preview-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
      .lw-preview-msg{max-width:240px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
      .lw-preview-msg[data-tone=ok]{color:var(--dsw-alias-state-success-primary)}
      .lw-preview-msg[data-tone=error]{color:var(--dsw-alias-state-error-primary)}
      .lw-dock-sync{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;padding:7px 10px;border:1px solid var(--dsw-alias-state-success-primary);border-radius:9px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:1.5;color:var(--dsw-alias-state-success-primary)}
      .lw-dock-sync svg{flex:none}
      .lw-dock-sync .lw-suggest-chip{margin-left:auto}
      .lw-dock-suggest{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1)}
      .lw-dock-suggest-label{flex:none;margin:0 2px 0 0;font-size:10px;line-height:18px;letter-spacing:.08em;font-weight:600;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}
      .lw-suggest-chip{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap;cursor:pointer}
      .lw-suggest-chip:hover{color:var(--dsw-alias-label-primary);border-color:var(--dsw-alias-border-l2)}
      .lw-suggest-chip:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
      .lw-suggest-chip:disabled{opacity:.45;cursor:not-allowed}
    `;

    const GLYPHS = {
      book: ['M3 4h7a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3z', 'M13 7a3 3 0 0 1 3-3h5v15h-4a4 4 0 0 0-4 2', 'M6 8h3', 'M6 11h3', 'M16 8h2', 'M16 11h2'],
      file: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
      pencil: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
      save: ['M20 6 9 17l-5-5'],
      unlink: ['M4 4l16 16', 'M9 17H7A5 5 0 0 1 7 7h2', 'M15 7h2a5 5 0 0 1 4.5 7'],
      info: ['M12 16v-4', 'M12 8h.01', 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
      alert: ['M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z', 'M12 9v4', 'M12 17h.01'],
      chevron: ['m6 9 6 6 6-6'],
      plus: ['M12 5v14', 'M5 12h14'],
      code: ['m8 6-6 6 6 6', 'm16 6 6 6-6 6'],
      branch: ['M6 3v12', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a9 9 0 0 1-9 9'],
      users: ['M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M23 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
      copy: ['M9 9h10v10H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
      external: ['M14 3h7v7', 'M10 14 21 3', 'M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5'],
    };
    function Glyph({ name, size = 16, rotate = false }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false', style: rotate ? { transform: 'rotate(180deg)' } : undefined },
        (GLYPHS[name] || []).map((d, index) => h('path', { key: index, d })));
    }

    // alphaXiv-style discussion starters: understand, challenge, and extend the
    // paper instead of just asking for a summary. Every entry stays a local text
    // insertion; the model is only invoked when the user sends the draft.
    const PAPER_PROMPTS = [
      { id: 'hardest', glyph: 'code', label: '讲清最难的部分', hint: '从直觉到方法，再落到关键公式', question: '请把这篇论文最难理解的部分讲清楚：从直觉到方法，再到关键公式或伪代码；引用原文时标注 PDF 物理页码或章节。' },
      { id: 'assumptions', glyph: 'alert', label: '关键假设会失效吗', hint: '跳出论文的实验或仿真条件', question: '这篇论文的关键假设是什么？如果离开它的实验或仿真条件，哪些结论可能失效？请区分作者明确说明与你自己的推断。' },
      { id: 'followup', glyph: 'branch', label: '后续工作的检验', hint: '复现、反驳或推进了哪一步', question: '有哪些后续工作检验、复现或挑战了这篇论文的主要结论？请给出可核验的来源；不确定的不要编造。' },
      { id: 'authors', glyph: 'users', label: '作者后来做了什么', hint: '作者后续工作对本文的补充', question: '作者在这篇论文之后做了什么相关工作？对理解本文有什么补充？请给出可核验的来源。' },
    ];

    const EDITABLE_NOTE_FIELDS = [
      { key: 'summary', label: 'AI 总结', rows: 6, hint: '论文做了什么、结论和关键数字；引用需能回到原文。' },
      { key: 'methods', label: '方法与关键假设', rows: 8, hint: '数据流、判据、实验设置与假设。' },
      { key: 'limitations', label: '局限与适用边界', rows: 6, hint: '作者明确说明的局限与你自己的分析。' },
      { key: 'relevance', label: '与我研究的关系', rows: 5, hint: '可复现、可延伸或值得对照的点。' },
      { key: 'my_notes', label: '我的笔记', rows: 10, hint: '你自己的记录；工具更新论文时不会覆盖这一节。' },
    ];
    const VIEW_STATE_KEY = 'literature-workbench.view.v1';
    function readViewState() {
      try {
        if (typeof sessionStorage === 'undefined') return null;
        const parsed = JSON.parse(sessionStorage.getItem(VIEW_STATE_KEY) || 'null');
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch { return null; }
    }
    function writeViewState(value) {
      try { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(VIEW_STATE_KEY, JSON.stringify(value)); } catch { /* UI-only state is optional. */ }
    }
    function fieldsFromDetail(detail) {
      const sections = paperSections(detail?.body ?? '').sections;
      const field = (title) => sectionText(sections, title);
      return {
        summary: field('AI 总结'),
        methods: field('方法与关键假设'),
        limitations: field('局限与适用边界'),
        relevance: field('与我研究的关系'),
        my_notes: field('我的笔记'),
      };
    }
    function sameNoteFields(left, right) {
      return EDITABLE_NOTE_FIELDS.every(({ key }) => String(left?.[key] ?? '') === String(right?.[key] ?? ''));
    }

    function clockLabel(iso) {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '';
      return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
    }
    /** Section titles whose rendered content differs between two note bodies. */
    function changedPaperSections(beforeBody, afterBody) {
      const toMap = (body) => new Map(paperSections(body ?? '').sections.map((section) => [section.title, section.text.trim()]));
      const before = toMap(beforeBody);
      const after = toMap(afterBody);
      const titles = new Set([...before.keys(), ...after.keys()]);
      return [...titles].filter((title) => (before.get(title) ?? '') !== (after.get(title) ?? ''));
    }

    /**
     * Compact handoff used for both prepared drafts and direct sends. The typed
     * paper material stays in the workbench card; the model reads the note and
     * PDF itself so the composer never carries a wall of generated context.
     */
    function discussionPrompt(info, question = '', options = {}) {
      const title = String(info?.title ?? '').trim();
      const pdfState = info?.pdf ? 'PDF 已归档（按物理页码读取）' : info?.availability?.pdf_state === 'missing' ? 'PDF 缺失' : '只有笔记/摘要';
      const lines = [
        `[文献讨论 paper_id=${info?.paper_id ?? ''}]`,
        title ? `论文：${title}${info?.citekey ? `（${info.citekey}）` : ''}` : '论文：未知',
        `材料：笔记已归档；${pdfState}。`,
        '请加载 literature-workbench 技能：先用 literature_read 读论文笔记，需要时用 literature_read_pages 按物理页码读 PDF；引用标注 PDF 页码或章节，未读内容不要声称已读。',
      ];
      const ask = String(question ?? '').trim();
      if (ask) lines.push(`我的问题：${ask}`);
      else if (options.send === true) lines.push('请先读论文并给出：核心贡献、方法与关键假设、主要局限，以及值得讨论的 3–5 个问题。');
      else lines.push('我的问题：');
      return lines.join('\n');
    }

    /** Split a paper note body into its level-2 sections plus the metadata preamble. */
    function paperSections(body) {
      const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n');
      const sections = []; const preamble = []; let current = null;
      for (const line of lines) {
        const match = /^##\s+(.+?)\s*$/.exec(line);
        if (match) { current = { title: match[1], lines: [] }; sections.push(current); }
        else if (current) current.lines.push(line);
        else preamble.push(line);
      }
      return {
        preamble: preamble.join('\n').trim(),
        sections: sections.map((section) => ({ title: section.title, text: section.lines.join('\n').trim() })),
      };
    }
    function sectionText(sections, title) {
      return sections.find((section) => section.title === title)?.text ?? '';
    }

    /** Minimal inline markdown: bold, inline code, wiki links and external links. */
    function inlineNodes(text, keyPrefix) {
      const source = String(text ?? '');
      const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\[\[[^\]]+\]\]|\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\))/g;
      const nodes = []; let lastIndex = 0; let index = 0; let match;
      while ((match = pattern.exec(source)) !== null) {
        if (match.index > lastIndex) nodes.push(source.slice(lastIndex, match.index));
        const token = match[0];
        const key = `${keyPrefix}-${index++}`;
        if (token.startsWith('`')) nodes.push(h('code', { key }, token.slice(1, -1)));
        else if (token.startsWith('**')) nodes.push(h('strong', { key }, token.slice(2, -2)));
        else if (token.startsWith('[[')) nodes.push(h('code', { key }, token));
        else {
          const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
          nodes.push(h('a', { key, href: link[2], target: '_blank', rel: 'noreferrer noopener' }, link[1]));
        }
        lastIndex = pattern.lastIndex;
      }
      if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
      return nodes;
    }

    /** Turn one note section into readable paragraphs, lists, quotes and code. */
    function markdownBlocks(text, keyPrefix) {
      const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
      const blocks = []; let buffer = []; let mode = 'p'; let index = 0;
      const flush = () => {
        if (!buffer.length) return;
        const content = buffer; buffer = [];
        const key = `${keyPrefix}-b${index++}`;
        if (mode === 'ul') blocks.push(h('ul', { key }, content.map((line, item) => h('li', { key: item }, inlineNodes(line, `${key}-i${item}`)))));
        else if (mode === 'quote') blocks.push(h('blockquote', { key }, content.map((line, item) => h('p', { key: item }, inlineNodes(line, `${key}-q${item}`)))));
        else blocks.push(h('p', { key }, content.flatMap((line, item) => [...inlineNodes(line, `${key}-l${item}`), item < content.length - 1 ? '\n' : null])));
        mode = 'p';
      };
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^```/.test(line)) {
          flush();
          const code = []; i++;
          while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
          blocks.push(h('pre', { key: `${keyPrefix}-code${index++}`, className: 'lw-codeblock' }, code.join('\n')));
          continue;
        }
        const heading = /^#{3,6}\s+(.+)$/.exec(line);
        if (heading) { flush(); blocks.push(h('h5', { key: `${keyPrefix}-h${index++}`, className: 'lw-prose-h' }, inlineNodes(heading[1], `${keyPrefix}-h`))); continue; }
        const bullet = /^[-*]\s+(.+)$/.exec(line);
        if (bullet) { if (mode !== 'ul') { flush(); mode = 'ul'; } buffer.push(bullet[1]); continue; }
        const quote = /^>\s?(.*)$/.exec(line);
        if (quote) { if (mode !== 'quote') { flush(); mode = 'quote'; } buffer.push(quote[1]); continue; }
        if (!line.trim()) { flush(); continue; }
        if (mode !== 'p') { flush(); mode = 'p'; }
        buffer.push(line);
      }
      flush();
      return blocks;
    }

    async function copyToClipboard(value) {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(String(value ?? ''));
          return true;
        }
      } catch { /* Clipboard permission can be denied; callers fall back to visible text. */ }
      return false;
    }

    function createTransport(ctx) {
      return async function request(op, args = {}) {
        if (typeof ctx.connection?.rpc?.call !== 'function') {
          throw { code: 'TRANSPORT_UNAVAILABLE', message: '当前客户端不支持工作台 RPC；请刷新页面。' };
        }
        let response;
        try { response = await ctx.connection.rpc.call('/api', ENDPOINT, { op, args }); }
        catch (failure) { throw { code: 'TRANSPORT_FAILED', message: failure?.message || '工作台请求失败。' }; }
        if (response?.ok !== true) {
          const error = response?.error;
          throw { code: error?.code || 'REQUEST_FAILED', message: error?.message || '工作台请求失败。' };
        }
        return response.value;
      };
    }

    const getService = (ctx, name) => typeof ctx.get === 'function' ? ctx.get(name) : ctx[name];
    const discussionMarker = (id) => `[文献讨论 paper_id=${id}]`;
    function paperIdFromDraft(text) {
      return /\[文献讨论 paper_id=([A-Za-z0-9_-]+)\]/.exec(String(text ?? ''))?.[1] || '';
    }
    function fileAddress(sessionId, path) {
      if (!sessionId || !path || !(/^(\/|[A-Za-z]:[\\/])/.test(path))) throw new Error('需要会话身份与绝对文件路径。');
      const encode = (part) => encodeURIComponent(part).replace(/%3A/gi, ':');
      return `dsh-resource://file/session/${encodeURIComponent(sessionId)}/${path.replace(/\\/g, '/').split('/').map(encode).join('/')}`;
    }
    function insertDraft(inputActions, text, span = inputActions?.captureInsertion?.()) {
      if (!span || typeof inputActions?.insertText !== 'function' || !inputActions.insertText(`\n\n${text}\n`, span)) {
        throw new Error('草稿已变化或输入框正在提交，请重试；没有覆盖现有内容。');
      }
      inputActions.persistDraft?.();
    }
    // Ephemeral UI recovery only: never injected into a model or silently bound
    // to a Session. The user must insert it if native draft initialization preserves old input.
    let pendingDiscussion = null;
    const pendingListeners = new Set();
    function setPendingDiscussion(info) { pendingDiscussion = info; for (const listener of pendingListeners) listener(info); }
    function newDiscussion(ctx, info, question = '', options = {}) {
      const workspace = getService(ctx, 'uiWorkspace');
      if (!workspace?.startSession) throw new Error('当前客户端没有新建会话能力，请刷新页面后重试。');
      const ask = String(question ?? '').trim();
      const send = options.send === true;
      setPendingDiscussion({ ...info, question: ask, send });
      try {
        workspace.startSession(undefined, { prompt: discussionPrompt(info, ask, { send }), clearPreviousDraft: false });
      } catch (error) { setPendingDiscussion(null); throw error; }
    }
    function openDocument(ctx, sessionId, path) {
      const sidebar = getService(ctx, 'sidebarRight');
      if (!sidebar?.openResource) throw new Error('原生文件侧栏不可用，请确认文件预览插件已启用。');
      // Called only from a foreground Session-scoped slot. The native controller
      // owns navigation and authorization; do not reach into its internal store.
      sidebar.openResource(fileAddress(sessionId, path));
    }
    function makeDiscussionViews(ctx) {
      const request = createTransport(ctx);

      // The dock is the only place that owns the browser-level paper association
      // for the current session. It never injects that association on its own
      // except when the composer draft is still empty, where joining cannot lose
      // anything the user typed.
      function DiscussionDock(props) {
        const draftText = props.useInput((state) => String(state.draft ?? ''));
        const draftId = paperIdFromDraft(draftText);
        const storageKey = `literature-workbench.discussion.v1.${props.sessionId}`;
        const [pending, setPending] = React.useState(() => pendingDiscussion);
        const [paperId, setPaperId] = React.useState(() => { try { return localStorage.getItem(storageKey) || ''; } catch { return ''; } });
        const [info, setInfo] = React.useState(null);
        const [error, setError] = React.useState('');
        const [notice, setNotice] = React.useState('');
        const [editing, setEditing] = React.useState(false);
        const [collapsed, setCollapsed] = React.useState(false);
        const [title, setTitle] = React.useState('');
        const [body, setBody] = React.useState('');
        const [saving, setSaving] = React.useState(false);
        const [paperSync, setPaperSync] = React.useState(null);
        const autoInserted = React.useRef(false);
        const autoSent = React.useRef(false);
        const revisionRef = React.useRef('');
        React.useEffect(() => { pendingListeners.add(setPending); setPending(pendingDiscussion); return () => pendingListeners.delete(setPending); }, []);
        React.useEffect(() => { if (draftId) setPaperId((current) => current === draftId ? current : draftId); }, [draftId]);
        React.useEffect(() => {
          if (autoInserted.current || !pending) return;
          const question = String(pending.question ?? '').trim();
          if (draftId) {
            if (draftId !== pending.paper_id) return;
            if (!question || draftText.includes(question)) { setPendingDiscussion(null); return; }
            // Same paper already in the draft: add the missing question only. The
            // existing draft belongs to the user, so it is never auto-sent.
            autoInserted.current = true;
            try {
              insertDraft(props.inputActions, question);
              setNotice('已把建议问题加入草稿，请按 Enter 发送。');
              setPendingDiscussion(null);
            } catch (failure) { setError(failure.message || String(failure)); }
            return;
          }
          if (draftText.trim()) return;
          const span = props.inputActions?.captureInsertion?.();
          if (!span) return;
          autoInserted.current = true;
          try {
            insertDraft(props.inputActions, discussionPrompt(pending, question, { send: pending.send === true }), span);
            if (!pending.send) setPendingDiscussion(null);
          } catch (failure) { setError(failure.message || String(failure)); }
        }, [pending, draftId, draftText]);
        React.useEffect(() => {
          if (autoSent.current || !pending?.send || !draftText.trim()) return;
          // Only the exact compact handoff this plugin prepared may be sent
          // automatically; a preserved user draft is never submitted here.
          const expected = discussionPrompt(pending, pending.question ?? '', { send: true });
          if (draftText.trim() !== expected.trim()) return;
          autoSent.current = true;
          const submit = props.inputActions?.submit;
          if (typeof submit !== 'function') { setError('当前输入框不支持直接发送，请按 Enter 发送已准备的讨论草稿。'); return; }
          try { submit(); setPendingDiscussion(null); setNotice('已发送，讨论开始。'); }
          catch (failure) { setError(failure.message || String(failure)); }
        }, [pending, draftText]);
        React.useEffect(() => {
          let active = true;
          setInfo(null); setError(''); setNotice(''); setEditing(false); setBody('');
          try { if (paperId) localStorage.setItem(storageKey, paperId); else localStorage.removeItem(storageKey); } catch { /* UI-only recovery is optional. */ }
          if (paperId) request('discussion', { paper_id: paperId }).then((value) => {
            if (active) {
              revisionRef.current = String(value.updated ?? '');
              setInfo(value);
              setTitle(`阅读讨论：${value.title}`);
            }
          }, (failure) => { if (active) setError(failure.message || String(failure)); });
          return () => { active = false; };
        }, [paperId, storageKey]);
        React.useEffect(() => {
          // AI edits the card through tools while this session is open; poll the
          // lightweight discussion payload so the dock can surface the change
          // without the user refreshing anything. Browser-only: the test double
          // window has no timer surface.
          if (!paperId) return undefined;
          if (typeof window === 'undefined' || typeof window.setInterval !== 'function') return undefined;
          const timer = window.setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            void (async () => {
              try {
                const value = await request('discussion', { paper_id: paperId });
                if (!value) return;
                const next = String(value.updated ?? '');
                if (!next) return;
                if (!revisionRef.current) { revisionRef.current = next; return; }
                if (next === revisionRef.current) return;
                revisionRef.current = next;
                setInfo(value);
                setPaperSync({ at: next });
              } catch { /* live sync is best-effort */ }
            })();
          }, 5000);
          return () => window.clearInterval(timer);
        }, [paperId]);
        const openPaperPage = () => {
          writeViewState({ tab: 'detail', detailPaperId: paperId, query: '', topic: '' });
          const layout = getService(ctx, 'layout');
          setPaperSync(null);
          if (layout?.selectPanel) { layout.selectPanel('literature-workbench'); return; }
          setNotice('当前客户端不能切换面板，请手动打开「文献工作台」。');
        };
        const act = (operation) => { try { operation(); setError(''); } catch (failure) { setError(failure.message || String(failure)); } };
        const insertNoteRequest = () => act(() => {
          const prefix = draftId === info.paper_id ? '' : `${discussionMarker(info.paper_id)}\n`;
          insertDraft(props.inputActions, `${prefix}请基于本会话整理阅读笔记草稿：本次理解、原文依据（PDF物理页码/章节）、推断、未解决问题、下一步验证。先展示草稿，不保存，等我确认。`);
        });
        const sendOrInsert = (text, sentNotice, insertedNotice) => act(() => {
          const submit = props.inputActions?.submit;
          const setDraft = props.inputActions?.setDraft;
          if (!draftText.trim() && typeof submit === 'function' && typeof setDraft === 'function') {
            // An explicit click on a suggested action asks it: prepare the
            // compact handoff and submit it like pressing Enter.
            setDraft(text);
            props.inputActions.persistDraft?.();
            submit();
            setNotice(sentNotice);
            return;
          }
          insertDraft(props.inputActions, text);
          setNotice(insertedNotice);
        });
        const insertQuestion = (question) => {
          const bound = draftId === info.paper_id;
          sendOrInsert(
            bound ? question : discussionPrompt(info, question, { send: true }),
            '已发送建议问题，讨论开始。',
            '已把问题加入草稿，请按 Enter 发送。',
          );
        };
        const writeBackNote = () => {
          const bound = draftId === info.paper_id;
          const message = '请把本次讨论中已经核实、值得长期保留的结论写回这篇论文卡片：按内容自行组织结构——语义适合管理章节时就更新它们，讨论记录、专题分析或复核结论等更适合自由结构时，用 literature_save_paper 的 sections 新增/追加自定义小节（例如「讨论记录 2026-11-03」）。不要改摘要原文、主张与证据中的引文和「我的笔记」。先说明你改了或新增了哪些小节，再写回。';
          sendOrInsert(
            bound ? message : discussionPrompt(info, message, { send: true }),
            '已发送写回请求，等 Agent 更新论文笔记。',
            '已把写回请求加入草稿，请按 Enter 发送。',
          );
        };
        const save = async () => {
          setSaving(true); setError(''); setNotice('');
          try {
            const result = await request('save-note', { title, body, kind: 'reading', paper_ids: [info.paper_id], topics: info.topics });
            setNotice(`已保存阅读笔记：${result.path}`); setEditing(false); setBody('');
          } catch (failure) { setError(failure.message || String(failure)); }
          finally { setSaving(false); }
        };
        const unbind = () => { setPaperId(''); setEditing(false); setNotice(''); setError(''); };
        const showPending = Boolean(pending && pending.paper_id !== draftId);
        if (!paperId && !showPending) return null;

        const chip = (key, label, tone, hint) => h('span', { key, className: 'lw-chip', 'data-tone': tone, title: hint || undefined }, label);
        const chips = [];
        if (info) {
          const pdfMissing = info.availability?.pdf_state === 'missing';
          chips.push(chip('pdf', info.pdf ? 'PDF 已归档' : pdfMissing ? 'PDF 缺失' : '仅笔记/摘要', info.pdf ? 'ok' : pdfMissing ? 'warn' : 'idle', info.availability?.message));
          chips.push(chip('status', info.status === 'summarized' ? '已总结' : '待总结', info.status === 'summarized' ? 'ok' : 'idle'));
          if (info.source_level) chips.push(chip('level', `材料层级 ${info.source_level}`, 'idle', '材料层级只表示已取得并记录的材料，不代表本次已读全文。'));
        }
        const authorLine = Array.isArray(info?.authors) && info.authors.length
          ? info.authors.length > 3 ? `${info.authors.slice(0, 3).join(', ')} 等` : info.authors.join(', ')
          : '';
        const metaLine = info ? [authorLine, info.year, info.venue].filter(Boolean).join(' · ') : '';

        const pendingCard = showPending ? h('section', { className: 'lw-dock', 'aria-label': '论文讨论材料待加入', key: 'pending' },
          h('div', { className: 'lw-dock-row' },
            h('span', { className: 'lw-dock-glyph', 'data-tone': 'warn' }, h(Glyph, { name: 'alert', size: 17 })),
            h('div', { className: 'lw-dock-titles' },
              h('div', { className: 'lw-dock-title', title: pending.title || pending.paper_id }, pending.title || pending.paper_id),
              h('div', { className: 'lw-dock-meta' }, pending.question ? '论文上下文待加入 · 已准备建议问题' : '论文上下文待加入 · 空白会话里已有的草稿或附件不会被覆盖')),
              pending.question ? h('p', { className: 'lw-dock-copy' }, `建议问题：${pending.question}`) : null),
          h('div', { className: 'lw-dock-actions' },
            h('button', { type: 'button', className: 'lw-btn', 'data-variant': 'primary', onClick: () => act(() => {
              if (draftId && draftId !== pending.paper_id) throw new Error('当前草稿已有另一篇论文身份，请另开会话或移除旧身份标记后重试；未改动草稿。');
              insertDraft(props.inputActions, discussionPrompt(pending, pending.question ?? '', { send: false }));
              setPendingDiscussion(null);
            }) }, h(Glyph, { name: 'plus', size: 14 }), '将此论文加入当前草稿'),
            h('button', { type: 'button', className: 'lw-btn', 'data-variant': 'ghost', onClick: () => setPendingDiscussion(null) }, '取消准备'))) : null;

        const boundCard = paperId ? h('section', { className: 'lw-dock', 'aria-label': '论文讨论材料', key: 'bound' },
          h('div', { className: 'lw-dock-row' },
            h('span', { className: 'lw-dock-glyph' }, h(Glyph, { name: 'book', size: 17 })),
            h('div', { className: 'lw-dock-titles' },
              h('div', { className: 'lw-dock-title', title: info?.title || paperId }, info?.title || (error ? '论文材料读取失败' : '正在读取论文材料…')),
              metaLine ? h('div', { className: 'lw-dock-meta', title: metaLine }, metaLine) : null),
            h('button', {
              type: 'button', className: 'lw-iconbtn',
              'aria-label': collapsed ? '展开论文讨论材料' : '收起论文讨论材料',
              'aria-expanded': !collapsed,
              title: collapsed ? '展开' : '收起',
              onClick: () => setCollapsed((value) => !value),
            }, h(Glyph, { name: 'chevron', size: 15, rotate: !collapsed }))),
          chips.length && !collapsed ? h('div', { className: 'lw-dock-chips' }, chips) : null,
          collapsed || !paperSync ? null : h('div', { className: 'lw-dock-sync', role: 'status' },
            h(Glyph, { name: 'save', size: 13 }),
            h('span', null, `论文笔记已更新${clockLabel(paperSync.at) ? ` · ${clockLabel(paperSync.at)}` : ''}`),
            h('button', { type: 'button', className: 'lw-suggest-chip', onClick: openPaperPage }, '查看笔记'),
            h('button', { type: 'button', className: 'lw-iconbtn', 'aria-label': '关闭论文笔记更新提示', title: '关闭', onClick: () => setPaperSync(null) }, '×')),
          collapsed ? null : h('div', { className: 'lw-dock-actions' },
            info ? h('button', { type: 'button', className: 'lw-btn', 'data-variant': 'primary', onClick: () => act(() => openDocument(ctx, props.sessionId, (info.pdf || info.note).absolute_path)) },
              h(Glyph, { name: 'file', size: 14 }), info.pdf ? '打开原文' : '打开论文笔记') : null,
            info ? h('button', { type: 'button', className: 'lw-btn', onClick: insertNoteRequest },
              h(Glyph, { name: 'pencil', size: 14 }), '整理笔记草稿') : null,
            info ? h('button', { type: 'button', className: 'lw-btn', onClick: writeBackNote, title: '让 Agent 把本次讨论中已核实的结论写回论文卡片的管理章节' },
              h(Glyph, { name: 'save', size: 14 }), '写回论文笔记') : null,
            info ? h('button', {
              type: 'button', className: 'lw-btn', 'aria-expanded': editing, 'aria-controls': 'lw-note-editor',
              onClick: () => setEditing((value) => !value),
            }, h(Glyph, { name: 'save', size: 14 }), '粘贴并保存阅读笔记') : null,
            h('span', { className: 'lw-dock-spacer' }),
            h('button', { type: 'button', className: 'lw-btn', 'data-variant': 'ghost', title: '只解除浏览器里的界面关联，不改论文、笔记或草稿', onClick: unbind },
              h(Glyph, { name: 'unlink', size: 14 }), '解除界面关联')),
          collapsed ? null : h('p', { className: 'lw-dock-hint' }, h(Glyph, { name: 'info', size: 13 }), '关联只保存在本浏览器，不会自动发送给 Agent；讨论依据是你的问题与实际读取结果。'),
          collapsed || !info ? null : h('div', { className: 'lw-dock-suggest' },
            h('span', { className: 'lw-dock-suggest-label' }, '建议提问'),
            PAPER_PROMPTS.map((prompt) => h('button', {
              key: prompt.id, type: 'button', className: 'lw-suggest-chip',
              'aria-label': prompt.label, title: prompt.question,
              onClick: () => insertQuestion(prompt.question),
            }, h(Glyph, { name: prompt.glyph, size: 13 }), prompt.label))),
          error ? h('p', { className: 'lw-dock-msg', 'data-tone': 'error', role: 'alert' }, h(Glyph, { name: 'alert', size: 13 }), error) : null,
          notice ? h('p', { className: 'lw-dock-msg', 'data-tone': 'ok', role: 'status' }, h(Glyph, { name: 'save', size: 13 }), notice) : null,
          !collapsed && editing && info ? h('div', {
            className: 'lw-editor', id: 'lw-note-editor',
            onKeyDown: (event) => { if (event.key === 'Escape') { event.stopPropagation(); setEditing(false); } },
          },
            h('label', null, h('span', null, '笔记标题'), h('input', { value: title, onChange: (event) => setTitle(event.target.value) })),
            h('label', null, h('span', null, '粘贴并审阅讨论草稿（Markdown）'),
              h('textarea', { value: body, placeholder: '把 Agent 整理好的阅读笔记粘贴到这里，确认后再保存。', onChange: (event) => setBody(event.target.value) })),
            h('div', { className: 'lw-editor-foot' },
              h('button', { type: 'button', className: 'lw-btn', 'data-variant': 'primary', disabled: saving || !title.trim() || !body.trim(), onClick: save },
                h(Glyph, { name: 'save', size: 14 }), saving ? '保存中…' : '确认保存为阅读笔记'),
              h('button', { type: 'button', className: 'lw-btn', 'data-variant': 'ghost', disabled: saving, onClick: () => setEditing(false) }, '取消'),
              h('span', { className: 'lw-editor-count' }, `${body.length} 字`)),
            h('p', { className: 'lw-editor-note' }, '保存会新建一篇 reading 笔记并关联本论文；不会覆盖已有笔记或「我的笔记」。')) : null) : null;

        return h('div', null, h('style', null, discussionCss), pendingCard, boundCard);
      }

      function PreviewDiscussion(props) {
        const draftPaperId = props.useInput((state) => paperIdFromDraft(state.draft));
        const inFlight = React.useRef(false);
        const [busy, setBusy] = React.useState(false);
        const [message, setMessage] = React.useState('');
        const [tone, setTone] = React.useState('');
        const prepare = async () => {
          if (inFlight.current) return;
          inFlight.current = true;
          setBusy(true); setMessage(''); setTone('');
          try {
            const span = props.inputActions?.captureInsertion?.();
            const info = await request('discussion', { absolute_path: props.absolutePath });
            if (draftPaperId && draftPaperId !== info.paper_id) throw new Error('当前草稿已有另一篇论文身份，请另开会话或移除旧身份标记后重试；未改动草稿。');
            insertDraft(props.inputActions, discussionPrompt(info, '', { send: false }), span);
            setMessage('已加入当前会话草稿，尚未发送。'); setTone('ok');
          } catch (error) { setMessage(error.message || String(error)); setTone('error'); }
          finally { inFlight.current = false; setBusy(false); }
        };
        return h('span', { className: 'lw-preview' },
          h('style', null, discussionCss),
          h('button', { type: 'button', className: 'lw-preview-btn', disabled: busy || !props.absolutePath, onClick: prepare, title: '仅为已收录论文准备提问草稿，不发送消息' },
            h(Glyph, { name: 'book', size: 14 }), busy ? '读取论文…' : '围绕此论文提问'),
          message ? h('small', { className: 'lw-preview-msg', 'data-tone': tone, role: 'status' }, message) : null);
      }
      return { PreviewDiscussion, DiscussionDock };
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
        const [openingPaperId, setOpeningPaperId] = React.useState('');
        const detailHeading = React.useRef(null);
        const errorMessage = React.useRef(null);
        React.useEffect(() => {
          if (error) {
            errorMessage.current?.focus({ preventScroll: true });
            errorMessage.current?.scrollIntoView({ block: 'start' });
          }
        }, [error]);
        React.useEffect(() => {
          if (tab === 'detail' && detail) {
            detailHeading.current?.focus({ preventScroll: true });
            detailHeading.current?.scrollIntoView({ block: 'start' });
          }
        }, [tab, detail]);
        const [vaultInput, setVaultInput] = React.useState('');
        const [autoDownloadRead, setAutoDownloadRead] = React.useState(true);
        const [paper, setPaper] = React.useState({});
        const [note, setNote] = React.useState({});
        const [detailTab, setDetailTab] = React.useState('abstract');
        const [detailNotice, setDetailNotice] = React.useState(null);
        const [pageEditing, setPageEditing] = React.useState(false);
        const [editFields, setEditFields] = React.useState({});
        const [editStatus, setEditStatus] = React.useState({ kind: 'idle', message: '' });
        const [syncNotice, setSyncNotice] = React.useState(null);
        const editSnapshot = React.useRef(null);
        const editTimer = React.useRef(null);
        const detailRevision = React.useRef('');
        const detailBody = React.useRef('');

        const run = async (operation) => {
          setBusy(true); setError(null);
          try { await operation(); }
          catch (failure) { setError({ code: failure.code || 'REQUEST_FAILED', message: failure.message || String(failure) }); }
          finally { setBusy(false); }
        };

        const load = async (options = {}) => {
          const info = await transport('status');
          setStatus(info);
          setAutoDownloadRead(info.preferences?.auto_download_read !== false);
          if (!(info.configured && info.available)) { setData(null); return; }
          const args = { limit: 200 };
          if (options.query) args.query = options.query;
          if (options.topic) args.topic = options.topic;
          setData(await transport('list', args));
        };

        React.useEffect(() => {
          void run(async () => {
            const saved = readViewState();
            if (saved && typeof saved.query === 'string') setQuery(saved.query);
            if (saved && typeof saved.topic === 'string') setTopic(saved.topic);
            await load(saved ? { query: saved.query ?? '', topic: saved.topic ?? '' } : {});
            if (saved?.detailPaperId) {
              const value = await transport('read', { paper_id: saved.detailPaperId }).catch(() => null);
              if (value?.frontmatter && value.paper_id === saved.detailPaperId) {
                applyDetail(value);
                setDetailTab('abstract');
                setTab('detail');
              }
            }
          });
        }, []);
        React.useEffect(() => {
          writeViewState({
            tab: tab === 'detail' ? 'detail' : 'library',
            detailPaperId: detail?.paper_id ?? '',
            query,
            topic,
          });
        }, [tab, detail?.paper_id, query, topic]);

        const refresh = (options) => run(() => load(options));
        const showResult = (value) => { setNotice(value); setError(null); };

        const applyDetail = (value) => {
          if (!value?.frontmatter) return;
          detailRevision.current = String(value.frontmatter.updated ?? '');
          detailBody.current = String(value.body ?? '');
          setDetail(value);
        };
        const openDetail = async (paperId) => {
          setOpeningPaperId(paperId);
          try {
            await run(async () => {
              const value = await transport('read', { paper_id: paperId });
              if (!value?.frontmatter || value.paper_id !== paperId) throw new Error('论文详情返回不完整，请刷新后重试。');
              applyDetail(value);
              setDetailTab('abstract');
              setDetailNotice(null);
              setPageEditing(false);
              setEditStatus({ kind: 'idle', message: '' });
              setSyncNotice(null);
              setTab('detail');
            });
          } finally { setOpeningPaperId(''); }
        };

        const reloadDetailSilently = async (paperId = detail?.paper_id) => {
          if (!paperId) return;
          try {
            const value = await transport('read', { paper_id: paperId });
            if (value?.frontmatter && value.paper_id === paperId) applyDetail(value);
          } catch { /* silent refresh is best-effort */ }
        };
        React.useEffect(() => {
          // While the paper page is visible, notice AI/host writes to the card
          // in place (no refresh, no scroll jump) and name the changed sections.
          // Browser-only: the test double window has no timer surface.
          if (tab !== 'detail' || !detail?.paper_id || pageEditing) return undefined;
          if (typeof window === 'undefined' || typeof window.setInterval !== 'function') return undefined;
          const paperId = detail.paper_id;
          const timer = window.setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            void (async () => {
              try {
                const value = await transport('read', { paper_id: paperId });
                if (!value?.frontmatter) return;
                const next = String(value.frontmatter.updated ?? '');
                if (!next || !detailRevision.current || next === detailRevision.current) return;
                const sections = changedPaperSections(detailBody.current, value.body ?? '');
                applyDetail(value);
                setSyncNotice({ at: next, sections });
              } catch { /* live sync is best-effort */ }
            })();
          }, 5000);
          return () => window.clearInterval(timer);
        }, [tab, detail?.paper_id, pageEditing]);

        const openPageEditor = () => {
          const fields = fieldsFromDetail(detail);
          editSnapshot.current = fields;
          setEditFields(fields);
          setEditStatus({ kind: 'idle', message: '' });
          setPageEditing(true);
        };
        const closePageEditor = () => {
          if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
          setPageEditing(false);
        };
        const persistEdits = async (fields = editFields) => {
          if (!detail || !editSnapshot.current) return;
          const changed = {};
          for (const { key } of EDITABLE_NOTE_FIELDS) {
            const next = String(fields[key] ?? '');
            if (next !== String(editSnapshot.current[key] ?? '')) changed[key] = next;
          }
          if (!Object.keys(changed).length) { setEditStatus({ kind: 'idle', message: '' }); return; }
          setEditStatus({ kind: 'saving', message: '保存中…' });
          try {
            const result = await transport('update-paper-content', { paper_id: detail.paper_id, ...changed });
            editSnapshot.current = { ...fields };
            const now = new Date();
            const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
            setEditStatus({ kind: 'saved', message: `已保存 · ${clock}` });
            if (result?.changed !== false) void reloadDetailSilently(detail.paper_id);
          } catch (failure) {
            setEditStatus({ kind: 'error', message: failure.message || String(failure) });
          }
        };
        const saveEditsNow = async () => {
          if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; }
          await persistEdits(editFields);
        };
        const finishPageEditor = async () => {
          await saveEditsNow();
          closePageEditor();
        };
        const cancelPageEditor = () => {
          if (editSnapshot.current) setEditFields({ ...editSnapshot.current });
          setEditStatus({ kind: 'idle', message: '' });
          closePageEditor();
        };
        const updateEditField = (key) => (value) => setEditFields((current) => ({ ...current, [key]: value }));
        React.useEffect(() => {
          if (!pageEditing || !detail) return undefined;
          if (sameNoteFields(editFields, editSnapshot.current)) return undefined;
          if (editTimer.current) clearTimeout(editTimer.current);
          editTimer.current = setTimeout(() => { editTimer.current = null; void persistEdits(editFields); }, 900);
          return () => { if (editTimer.current) { clearTimeout(editTimer.current); editTimer.current = null; } };
        }, [editFields, pageEditing, detail?.paper_id]);
        React.useEffect(() => {
          if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
          const doc = typeof document === 'undefined' ? null : document;
          const refreshOnFocus = () => {
            if (doc && doc.visibilityState === 'hidden') return;
            if (tab === 'detail' && detail?.paper_id && !pageEditing) void reloadDetailSilently(detail.paper_id);
            else if (tab === 'library') void load({ query, topic }).catch(() => {});
          };
          window.addEventListener('focus', refreshOnFocus);
          doc?.addEventListener('visibilitychange', refreshOnFocus);
          return () => {
            window.removeEventListener('focus', refreshOnFocus);
            doc?.removeEventListener('visibilitychange', refreshOnFocus);
          };
        }, [tab, detail?.paper_id, pageEditing, query, topic]);

        const submitPaper = (prepareReading = false) => run(async () => {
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
          const saved = await transport('save-paper', args);
          showResult(saved);
          setPaper({});
          await load();
          if (prepareReading) {
            const info = await transport('discussion', { paper_id: saved.paper_id });
            newDiscussion(ctx, info, '本次明确请求：请对这个 paper_id 执行自动入库精读。先读取其论文笔记，再调用 literature_save_paper 对同一论文传 auto_read:true，由原生后续任务尝试合法下载并阅读；不扩展其他论文，不下载 SI。只有发送本草稿后才执行。');
          }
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

        const savePreferences = () => run(async () => {
          const saved = await transport('setup', { auto_download_read: autoDownloadRead });
          if (saved.preferences?.auto_download_read !== autoDownloadRead) {
            throw { code: 'PLUGIN_RELOAD_REQUIRED', message: '文献插件服务端尚未更新阅读设置，请在插件管理器重新加载文献工作台后重试。' };
          }
          showResult({ message: '阅读偏好已保存，对后续对话入库生效；没有启动后台下载任务。', ...saved });
          await load();
        });

        const exportBibtex = () => run(async () => {
          showResult(await transport('export-bibtex', topic ? { topic } : {}));
          await load();
        });

        const button = (label, onClick, extra = {}) => h('button', { type: 'button', disabled: busy, onClick, ...extra }, label);
        const badge = (text) => h('span', { className: 'lw-badge', key: text }, text);
        const tabButton = (id, label) => h('button', { key: id, type: 'button', 'aria-pressed': tab === id, disabled: busy, onClick: () => {
          if (pageEditing) void finishPageEditor();
          setTab(id); setError(null); setNotice(null);
        } }, label);

        const header = h('header', { className: 'lw-row lw-head' },
          h('div', null,
            h('h1', { className: 'lw-row' }, h(Icon, { size: 24 }), '文献工作台'),
            h('p', { className: 'lw-muted' }, 'Obsidian 文献库：检索下载交给 nature-skills，这里负责分类、总结与笔记。')),
          button('刷新', () => refresh()));

        const blocks = [];
        if (error) blocks.push(h('div', { className: 'lw-card lw-error', role: 'alert', key: 'error', ref: errorMessage, tabIndex: -1 }, h('strong', null, error.code), h('p', null, error.message)));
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
                button(openingPaperId === entry.paper_id ? '打开中…' : '查看', () => openDetail(entry.paper_id)))));

          blocks.push(h('section', { className: 'lw-card', key: 'papers' }, paperList));
          blocks.push(h('p', { className: 'lw-note lw-muted', key: 'count' }, `显示 ${data?.papers?.length ?? 0} / ${data?.total ?? 0} 篇${data?.truncated ? '（已截断）' : ''}`));


          if ((data?.notes ?? []).length) {
            blocks.push(h('section', { className: 'lw-card', key: 'notes' },
              h('h2', null, '最近笔记'),
              data.notes.map((entry) => h('article', { className: 'lw-paper', key: entry.path },
                h('h3', null, entry.title),
                h('div', { className: 'lw-row' }, h('small', { className: 'lw-muted' }, entry.kind), (entry.topics ?? []).map(badge), h('small', { className: 'lw-muted' }, entry.path))))));
          }
        }

        if (status?.available && tab === 'detail' && detail) {
          const front = detail.frontmatter;
          const parsed = paperSections(detail.body);
          const abstractText = front.abstract || sectionText(parsed.sections, '摘要');
          const summaryText = sectionText(parsed.sections, 'AI 总结');
          const noteSections = parsed.sections.filter((section) => section.title !== '摘要');
          const authors = Array.isArray(front.authors) ? front.authors : [];
          const tags = [];
          const seenTags = new Set();
          const addTag = (key, label, tone = 'idle') => {
            const value = String(label ?? '').trim();
            if (!value || seenTags.has(value)) return;
            seenTags.add(value);
            tags.push({ key, label: value, tone });
          };
          addTag('year', front.year ? String(front.year) : '');
          addTag('venue', front.venue);
          if (front.status) addTag('status', front.status === 'summarized' ? '已总结' : '待总结', front.status === 'summarized' ? 'ok' : 'idle');
          if (front.source_level) addTag('level', `材料层级 ${front.source_level}`);
          for (const entry of front.topics ?? []) addTag(`topic:${entry}`, entry);
          const startDiscussion = (question = '', options = {}) => run(async () => {
            const info = await transport('discussion', { paper_id: detail.paper_id });
            newDiscussion(ctx, info, question, options);
          });
          const copyCitation = async () => {
            const copied = await copyToClipboard(detail.citation?.plain || front.title || '');
            setDetailNotice(copied
              ? { tone: 'ok', text: '已复制引用到剪贴板。' }
              : { tone: 'error', text: '浏览器没有授权剪贴板；请从右侧「引用」卡片手动选择复制。' });
          };
          const exportOne = () => run(async () => {
            const result = await transport('export-bibtex', { paper_ids: [detail.paper_id] });
            setDetailNotice({ tone: 'ok', text: `已导出 BibTeX：${result.path}` });
          });
          const externalLink = (label, href) => h('a', { key: href, href, target: '_blank', rel: 'noreferrer noopener' }, label);
          const syncedTitles = new Set(syncNotice?.sections ?? []);
          const updatedTag = (title) => (syncedTitles.has(title) ? h('span', { className: 'lw-tag', 'data-tone': 'brand', style: { marginLeft: '8px', verticalAlign: 'middle' } }, '更新') : null);
          const abstractPanel = h('div', null,
            h('section', { className: 'lw-sec' },
              h('p', { className: 'lw-overline' }, 'Abstract · 摘要', updatedTag('摘要')),
              abstractText
                ? h('p', { className: 'lw-abstract' }, inlineNodes(abstractText, 'abstract'))
                : h('p', { className: 'lw-muted' }, '这条记录还没有摘要原文；可在「笔记」标签查看正文，或在 Obsidian 中补齐。')),
            summaryText ? h('section', { className: 'lw-sec' },
              h('p', { className: 'lw-overline' }, 'AI 总结', updatedTag('AI 总结')),
              h('div', { className: 'lw-summary-card' }, h('p', null, summaryText))) : null,
            h('section', { className: 'lw-promptsection' },
              h('p', { className: 'lw-overline' }, '理解 · 质疑 · 推进'),
              h('h4', { className: 'lw-prompth' }, '点一个问题，直接开始讨论'),
              h('div', { className: 'lw-promptgrid' },
                PAPER_PROMPTS.map((prompt) => h('button', {
                  key: prompt.id, type: 'button', className: 'lw-promptcard',
                  disabled: busy, 'aria-label': prompt.label, title: prompt.question,
                  onClick: () => startDiscussion(prompt.question, { send: true }),
                },
                  h('span', { className: 'lw-prompticon' }, h(Glyph, { name: prompt.glyph, size: 18 })),
                  h('span', { className: 'lw-prompttext' }, h('strong', null, prompt.label), h('span', null, prompt.hint)),
                  h('span', { className: 'lw-promptarrow' }, h(Glyph, { name: 'chevron', size: 14 })))))));

          const notesPanel = h('div', null,
            noteSections.length
              ? noteSections.map((section, index) => h('section', { key: section.title, className: index === 0 ? 'lw-sec' : 'lw-sec lw-note-sec' },
                h('p', { className: 'lw-overline' }, section.title, updatedTag(section.title)),
                h('div', { className: 'lw-prose' }, markdownBlocks(section.text, `sec-${index}`))))
              : h('p', { className: 'lw-muted' }, '论文笔记还没有正文；可以用「收录/更新论文」补充，或在对话里让助手整理后保存。'),
            h('section', { className: 'lw-sec lw-note-sec' },
              h('p', { className: 'lw-overline' }, '原始 Markdown'),
              h('details', { className: 'lw-rawdetails' },
                h('summary', null, '查看/复制笔记原文'),
                h('pre', { className: 'lw-codeblock' }, detail.body))));

          const citationWidget = h('div', { className: 'lw-widget' },
            h('p', { className: 'lw-overline' }, '引用'),
            h('p', null, h('code', null, detail.citation?.obsidian_link || `[[${front.citekey || ''}]]`)),
            h('div', { className: 'lw-widget-actions' },
              h('button', { type: 'button', className: 'lw-mini-btn', onClick: copyCitation }, h(Glyph, { name: 'copy', size: 12 }), '复制引用'),
              h('button', { type: 'button', className: 'lw-mini-btn', onClick: exportOne }, h(Glyph, { name: 'file', size: 12 }), '导出 BibTeX')));

          const filesWidget = h('div', { className: 'lw-widget' },
            h('p', { className: 'lw-overline' }, '附件'),
            front.pdf ? h('p', null, h('code', { className: 'lw-filelink' }, front.pdf)) : h('p', null, '未归档 PDF，仅笔记与摘要。'),
            h('p', { className: 'lw-muted' }, '在「阅读与讨论」会话里可打开原文、按物理页码提问。'));

          const metaWidget = h('div', { className: 'lw-widget' },
            h('p', { className: 'lw-overline' }, '元数据'),
            front.doi ? h('p', null, 'DOI · ', externalLink(front.doi, `https://doi.org/${front.doi}`)) : null,
            front.arxiv_id ? h('p', null, 'arXiv · ', externalLink(front.arxiv_id, `https://arxiv.org/abs/${front.arxiv_id}`)) : null,
            front.url ? h('p', null, externalLink(front.url, front.url)) : null,
            h('p', { className: 'lw-muted' }, `paper_id ${detail.paper_id}`),
            front.updated ? h('p', { className: 'lw-muted' }, `更新 ${String(front.updated).slice(0, 10)}`) : null);

          const topicsWidget = (front.topics ?? []).length ? h('div', { className: 'lw-widget' },
            h('p', { className: 'lw-overline' }, '主题'),
            h('div', { className: 'lw-chiprow', style: { margin: 0 } }, (front.topics ?? []).map((entry) => h('span', { key: entry, className: 'lw-tag' }, entry)))) : null;

          const editorStatus = editStatus.kind === 'saving'
            ? h('span', { className: 'lw-editstatus', 'data-tone': 'saving' }, '保存中…')
            : editStatus.kind === 'saved'
              ? h('span', { className: 'lw-editstatus', 'data-tone': 'ok', role: 'status' }, h(Glyph, { name: 'save', size: 12 }), editStatus.message)
              : editStatus.kind === 'error'
                ? h('span', { className: 'lw-editstatus', 'data-tone': 'error', role: 'alert' }, editStatus.message)
                : h('span', { className: 'lw-editstatus' }, '停止输入后自动保存');
          const editorPanel = h('div', { className: 'lw-noteditor' },
            h('div', { className: 'lw-noteditor-head' },
              h('div', null,
                h('p', { className: 'lw-overline' }, '直接编辑'),
                h('h4', { className: 'lw-prompth' }, '编辑论文笔记'),
                h('p', { className: 'lw-muted lw-noteditor-hint' }, '改动会直接写回 Obsidian 论文卡片，只更新你改过的章节；摘要、证据和其他小节保持不变。Ctrl/⌘ + S 立即保存。')),
              h('div', { className: 'lw-noteditor-actions' },
                editorStatus,
                h('button', { type: 'button', className: 'lw-mini-btn', disabled: busy, onClick: () => { void saveEditsNow(); } }, h(Glyph, { name: 'save', size: 12 }), '立即保存'),
                h('button', { type: 'button', className: 'lw-mini-btn', disabled: busy, onClick: () => { void finishPageEditor(); } }, '完成'),
                h('button', { type: 'button', className: 'lw-mini-btn', onClick: cancelPageEditor }, '取消'))),
            h('div', { className: 'lw-notegrid' }, EDITABLE_NOTE_FIELDS.map(({ key, label, rows, hint }) => h('label', { key, className: 'lw-notefield' },
              h('span', null, label),
              h('small', { className: 'lw-muted' }, hint),
              h('textarea', {
                value: editFields[key] ?? '',
                rows,
                placeholder: key === 'my_notes' ? '记录你的理解、疑问或复现计划……' : `${label}（Markdown）`,
                onChange: (event) => updateEditField(key)(event.target.value),
                onBlur: () => { if (!sameNoteFields(editFields, editSnapshot.current)) void persistEdits(editFields); },
              })))));

          blocks.push(h('section', { className: 'lw-paperpage', key: 'detail' },
            h('div', { className: 'lw-paperpage-head' },
              h('div', null,
                h('p', { className: 'lw-overline' }, `Paper · ${front.citekey || detail.citekey || ''}`),
                h('h2', { ref: detailHeading, tabIndex: -1, className: 'lw-sr-only' }, '论文详情')),
              h('button', { type: 'button', className: 'lw-mini-btn', onClick: () => { setTab('library'); setDetailNotice(null); } }, '返回文献库')),
            h('h3', { className: 'lw-paper-title' }, front.title),
            authors.length ? h('div', { className: 'lw-author-row' },
              authors.slice(0, 8).map((name, index) => h('span', { key: index, className: 'lw-author-chip' },
                h('span', { className: 'lw-avatar' }, String(name).trim().slice(0, 1).toUpperCase()),
                h('span', { title: String(name) }, String(name)))),
              authors.length > 8 ? h('span', { key: 'more', className: 'lw-author-chip' }, `+${authors.length - 8}`) : null) : null,
            tags.length ? h('div', { className: 'lw-chiprow' }, tags.map((tag) => h('span', { key: tag.key, className: 'lw-tag', 'data-tone': tag.tone }, tag.label))) : null,
            h('div', { className: 'lw-actionrow' },
              h('button', { type: 'button', className: 'lw-action', 'data-variant': 'primary', disabled: busy, onClick: () => startDiscussion('', { send: true }) },
                h(Glyph, { name: 'book', size: 15 }), '开始讨论'),
              h('button', { type: 'button', className: 'lw-action', disabled: busy, onClick: () => startDiscussion('') },
                h(Glyph, { name: 'pencil', size: 15 }), '只准备草稿'),
              h('button', { type: 'button', className: 'lw-action', disabled: busy, onClick: () => {
                if (pageEditing) void finishPageEditor();
                else openPageEditor();
              } }, h(Glyph, { name: 'pencil', size: 15 }), pageEditing ? '完成编辑' : '编辑笔记'),
              h('button', { type: 'button', className: 'lw-action', disabled: busy, onClick: copyCitation },
                h(Glyph, { name: 'copy', size: 15 }), '复制引用'),
              h('button', { type: 'button', className: 'lw-action', disabled: busy, onClick: exportOne },
                h(Glyph, { name: 'file', size: 15 }), '导出 BibTeX')),
            detailNotice ? h('p', { className: 'lw-inline-msg', 'data-tone': detailNotice.tone, role: detailNotice.tone === 'error' ? 'alert' : 'status' },
              h(Glyph, { name: detailNotice.tone === 'error' ? 'alert' : 'save', size: 13 }), detailNotice.text) : null,
            syncNotice ? h('div', { className: 'lw-syncbar', role: 'status' },
              h(Glyph, { name: 'save', size: 13 }),
              h('span', null, `论文笔记已更新${clockLabel(syncNotice.at) ? ` · ${clockLabel(syncNotice.at)}` : ''}`),
              syncNotice.sections.length ? h('span', { className: 'lw-muted' }, `（${syncNotice.sections.slice(0, 3).join('、')}${syncNotice.sections.length > 3 ? ' 等' : ''}）`) : null,
              h('button', { type: 'button', className: 'lw-mini-btn', onClick: () => setSyncNotice(null) }, '知道了')) : null,
            pageEditing ? null : h('div', { className: 'lw-tabs', role: 'tablist' },
              [['abstract', '摘要'], ['notes', '笔记']].map(([id, label]) => h('button', {
                key: id, type: 'button', role: 'tab', className: 'lw-tab', 'aria-selected': detailTab === id,
                onClick: () => setDetailTab(id),
              }, label))),
            h('div', { className: 'lw-papergrid' },
              h('div', { className: 'lw-papermain' }, pageEditing ? editorPanel : (detailTab === 'abstract' ? abstractPanel : notesPanel)),
              h('aside', { className: 'lw-paperrail' }, citationWidget, filesWidget, metaWidget, topicsWidget))));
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
            h('p', { className: 'lw-row' },
              button('保存论文', () => submitPaper(false), { className: 'primary', disabled: busy || !String(paper.title ?? '').trim() }),
              button('保存并准备精读草稿', () => submitPaper(true), { disabled: busy || !String(paper.title ?? '').trim() })),
            h('p', { className: 'lw-muted lw-note' }, '普通保存不调用模型；准备精读只打开会话草稿，发送后才执行，会使用当前模型和权限。')));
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
          blocks.push(h('section', { className: 'lw-card', key: 'reading-preferences' },
            h('h2', null, '阅读偏好'),
            h('label', { style: { flexDirection: 'row', alignItems: 'center', gap: '10px' } },
              h('input', {
                type: 'checkbox', checked: autoDownloadRead, disabled: busy,
                'aria-describedby': 'lw-auto-read-hint',
                onChange: (event) => setAutoDownloadRead(event.target.checked),
              }),
              h('span', null, '自动尝试下载并阅读论文')),
            h('p', { className: 'lw-muted lw-note', id: 'lw-auto-read-hint' }, '默认开启：对话工具入库后，插件在当前会话原生继续，尝试合法获取正文并精读；优先复用已有或上传正文。不自动下载 SI。默认每个当前会话实例最多3篇、每篇20页和1次下载任务；部分阅读如实标注。会消耗当前模型 token，页数是任务约束，不是硬 token 上限，插件重载/Agent重建后计数重置。'),
            h('p', { className: 'lw-muted lw-note' }, '用户当次明确要求优先。关闭后不自动联网获取正文；此设置不启动后台任务，也不追溯下载整个库。网页手动收录表单仍只保存输入。'),
            h('p', null, button('保存阅读偏好', savePreferences, {
              className: 'primary', disabled: busy || autoDownloadRead === (status.preferences?.auto_download_read !== false),
            })),
            h('small', { className: 'lw-muted' }, `已保存：${status.preferences?.auto_download_read !== false ? '开启' : '关闭'}`)));
          blocks.push(h('section', { className: 'lw-card', key: 'paper-template' },
            h('h2', null, '论文卡片模板'),
            h('p', null, status.paper_template?.exists ? '已生成，可在 Obsidian 中直接编辑。' : '尚未生成默认模板。'),
            h('p', null, h('code', null, status.paper_template?.absolute_path || `${status.vault}/Literature/paper-template.md`)),
            h('p', { className: 'lw-muted lw-note' }, '仅用于新建 papers 卡片。支持 {{title}}、{{pdf}}、{{summary}}、{{methods}} 等占位符；保留模板中8个系统二级章节名，可调整顺序并增加自定义章节。旧卡片保持原排版与我的笔记。'),
            h('p', null, button('生成默认模板（不覆盖）', () => run(async () => {
              const initialized = await transport('setup', {});
              if (!initialized.paper_template?.exists) throw new Error('宿主模板能力未就绪，请重新加载文献插件。');
              showResult(initialized); await load();
            }), { disabled: busy || Boolean(status.paper_template?.exists) }))));
          blocks.push(h('section', { className: 'lw-card', key: 'setup' },
            h('h2', null, 'Obsidian 库设置'),
            h('pre', null, JSON.stringify({ vault: status.vault, settings: status.settings_path, dirs: status.dirs, papers: status.paper_count, notes: status.note_count, assets: status.asset_count, exports: status.export_count }, null, 2)),
            h(Field, { label: '切换 Obsidian 库（绝对路径，必须已存在）', value: vaultInput, onChange: setVaultInput }),
            h('p', null, button('保存并初始化目录', setupVault, { disabled: busy || !vaultInput.trim() })),
            h('p', { className: 'lw-muted lw-note' }, '切换库不会搬迁或合并旧资料，也不会重置阅读偏好；Literature/ 下的四个目录会自动补齐。')));
        }

        return h('div', { className: 'lw' },
          h('style', null, css),
          h('div', { className: 'lw-inner' }, header, blocks));
      }

      return Workbench;
    }

    return {
      inject: ['slots', 'connection'],
      // Exposed as a seam for the transport unit test; the host never calls it.
      createTransport,
      fileAddress, insertDraft, newDiscussion, openDocument, paperIdFromDraft, makeDiscussionViews, changedPaperSections,
      apply(ctx) {
        const Workbench = makeWorkbench(ctx);
        const register = (name, options, component) => ctx.slots.inject(name, () => ctx.slots.register({ name, ...options }, component));
        register('sidebar.panellist', { id: 'literature-workbench', order: 25, label: () => '文献工作台' }, Icon);
        register('main', { key: 'literature-workbench' }, Workbench);
        const { PreviewDiscussion, DiscussionDock } = makeDiscussionViews(ctx);
        register('sidebar.right.tab.document.actions', { id: 'literature-workbench-discuss', order: 40, label: '围绕此论文提问' }, PreviewDiscussion);
        register('sidebar.right.tab.document.unpreviewable', { id: 'literature-workbench-discuss', order: 40, label: '围绕此论文提问' }, PreviewDiscussion);
        register('conversation.input.dock', { id: 'literature-workbench-discussion', order: 30, label: '论文讨论材料' }, DiscussionDock);
      },
    };
  },
});
