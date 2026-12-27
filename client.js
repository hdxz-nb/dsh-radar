window.__ModuleLoader__.load({
  id: 'dsh-radar',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useRef, useCallback, useMemo } = React;

    const CSS = [
      '.dsh-radar-root{position:relative;display:inline-flex;align-items:center;font-family:inherit;}',
      '.dsh-radar-btn{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:8px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary,#666);font-size:12px;font-weight:500;cursor:pointer;transition:background .15s,color .15s,border-color .15s;}',
      '.dsh-radar-btn:hover{background:var(--dsw-alias-card-fill-hover,rgba(128,128,128,.2));color:var(--dsw-alias-label-primary,#222);border-color:var(--dsw-alias-border-selected,rgba(128,128,128,.45));}',
      '.dsh-radar-btn:disabled{opacity:.45;cursor:not-allowed;}',
      '.dsh-radar-count{font-size:10px;padding:0 5px;min-width:16px;height:16px;line-height:16px;text-align:center;border-radius:8px;background:var(--dsw-alias-brand-primary,#4d6bfe);color:var(--dsw-alias-label-primary-inverted,#fff);}',
      '.dsh-radar-svg{width:14px;height:14px;flex:none;}',
      '.dsh-radar-panel{position:absolute;bottom:calc(100% + 8px);right:0;width:520px;max-width:min(520px,92vw);max-height:72vh;display:flex;flex-direction:column;background:var(--dsw-alias-bg-layer-1,var(--dsw-alias-card-fill,#fff));color:var(--dsw-alias-label-primary,#222);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));border-radius:14px;box-shadow:0 12px 36px rgba(0,0,0,.18);z-index:60;overflow:hidden;font-size:12px;line-height:1.5;}',
      '.dsh-radar-head{display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:var(--dsw-alias-bg-layer-2,transparent);}',
      '.dsh-radar-title{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;}',
      '.dsh-radar-ver{font-size:10px;font-weight:400;color:var(--dsw-alias-label-caption,#888);}',
      '.dsh-radar-icon-btn{border:none;background:transparent;color:var(--dsw-alias-label-secondary,#666);font-size:16px;line-height:1;cursor:pointer;padding:2px 6px;border-radius:6px;}',
      '.dsh-radar-icon-btn:hover{background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));}',
      '.dsh-radar-controls{padding:10px 14px;display:flex;flex-direction:column;gap:8px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));}',
      '.dsh-radar-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.dsh-radar-input,.dsh-radar-select{flex:1;min-width:110px;height:28px;padding:0 8px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-primary,#222);font-size:12px;font-family:inherit;box-sizing:border-box;}',
      '.dsh-radar-select{flex:0 0 auto;min-width:74px;}',
      '.dsh-radar-check{display:inline-flex;align-items:center;gap:4px;cursor:pointer;color:var(--dsw-alias-label-secondary,#666);font-size:11px;white-space:nowrap;}',
      '.dsh-radar-action{height:28px;padding:0 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:var(--dsw-alias-button-primary-fill,#4d6bfe);color:var(--dsw-alias-label-primary-inverted,#fff);font-size:12px;font-weight:500;cursor:pointer;}',
      '.dsh-radar-action:hover{opacity:.88;}',
      '.dsh-radar-action:disabled{opacity:.55;cursor:not-allowed;}',
      '.dsh-radar-ghost{height:26px;padding:0 9px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:transparent;color:var(--dsw-alias-label-secondary,#666);font-size:11px;cursor:pointer;}',
      '.dsh-radar-ghost:hover{background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));}',
      '.dsh-radar-dismiss{height:24px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:transparent;color:var(--dsw-alias-label-caption,#888);font-size:10.5px;cursor:pointer;}',
      '.dsh-radar-dismiss:hover{background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));color:var(--dsw-alias-state-error-primary,#d13438);}',
      '.dsh-radar-body{overflow:auto;padding:10px 14px 14px;flex:1;}',
      '.dsh-radar-meta{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-bottom:10px;color:var(--dsw-alias-label-secondary,#666);font-size:11px;}',
      '.dsh-radar-chip{display:inline-flex;align-items:center;padding:1px 7px;border-radius:99px;background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));color:var(--dsw-alias-label-secondary,#666);font-size:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));}',
      '.dsh-radar-item{padding:10px 11px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:var(--dsw-alias-card-fill,var(--dsw-alias-bg-layer-2,transparent));margin-bottom:8px;}',
      '.dsh-radar-item:hover{border-color:var(--dsw-alias-border-selected,rgba(128,128,128,.4));}',
      '.dsh-radar-item-head{display:flex;align-items:baseline;gap:7px;flex-wrap:wrap;}',
      '.dsh-radar-rank{font-size:11px;font-weight:700;color:var(--dsw-alias-brand-primary,#4d6bfe);}',
      '.dsh-radar-name{font-size:13px;font-weight:600;color:var(--dsw-alias-link,#4d6bfe);text-decoration:none;}',
      '.dsh-radar-name:hover{text-decoration:underline;}',
      '.dsh-radar-badges{display:inline-flex;gap:4px;flex-wrap:wrap;margin-left:auto;}',
      '.dsh-radar-badge{font-size:10px;padding:1px 6px;border-radius:5px;color:var(--dsw-alias-label-secondary,#666);background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));}',
      '.dsh-radar-badge-ok{color:var(--dsw-alias-state-success-primary,#1a9d5b);}',
      '.dsh-radar-badge-warn{color:var(--dsw-alias-state-warn-primary,#c47b00);}',
      '.dsh-radar-why{margin:6px 0;color:var(--dsw-alias-label-secondary,#666);font-size:11.5px;}',
      '.dsh-radar-signals{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:6px;}',
      '.dsh-radar-install{display:flex;align-items:center;gap:6px;margin-top:6px;}',
      '.dsh-radar-code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 7px;border-radius:6px;background:var(--dsw-alias-bg-base,rgba(128,128,128,.08));border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));color:var(--dsw-alias-label-primary,#222);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10.5px;}',
      '.dsh-radar-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));color:var(--dsw-alias-label-caption,#888);font-size:10.5px;}',
      '.dsh-radar-link{color:var(--dsw-alias-link,#4d6bfe);text-decoration:none;}',
      '.dsh-radar-link:hover{text-decoration:underline;}',
      '.dsh-radar-state{padding:20px 10px;text-align:center;color:var(--dsw-alias-label-secondary,#666);font-size:12px;}',
      '.dsh-radar-err{color:var(--dsw-alias-state-error-primary,#d13438);font-size:11px;margin-top:4px;}',
      '.dsh-radar-toggle{height:26px;padding:0 8px;border-radius:6px;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.28));background:transparent;color:var(--dsw-alias-label-secondary,#666);font-size:11px;cursor:pointer;}',
      '.dsh-radar-toggle.active{background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.16));color:var(--dsw-alias-label-primary,#222);}',
      '.dsh-radar-excluded-detail{margin:-4px 0 10px;padding:7px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:var(--dsw-alias-bg-base,transparent);color:var(--dsw-alias-label-secondary,#666);font-size:10.5px;line-height:1.6;}',
      '.dsh-radar-compact-item{display:flex;align-items:center;gap:7px;padding:6px 9px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:var(--dsw-alias-card-fill,var(--dsw-alias-bg-layer-2,transparent));margin-bottom:5px;min-width:0;}',
      '.dsh-radar-compact-why{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary,#666);font-size:11px;}',
      '.dsh-radar-toast{padding:4px 9px;border-radius:7px;background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.16));color:var(--dsw-alias-label-primary,#222);font-size:10.5px;}',
      '.dsh-radar-group{margin-bottom:14px;}',
      '.dsh-radar-group-head{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 8px;padding:0 0 5px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));color:var(--dsw-alias-label-primary,#222);font-size:12px;font-weight:600;}',
      '.dsh-radar-item-actions{display:flex;align-items:center;justify-content:flex-end;gap:6px;margin-top:6px;}',
      '.dsh-radar-detail{margin-top:7px;padding:7px 9px;border-radius:7px;background:var(--dsw-alias-bg-base,transparent);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));color:var(--dsw-alias-label-secondary,#666);font-size:10.5px;line-height:1.6;}',
      '.dsh-radar-detail-row{overflow-wrap:anywhere;}',
      '.dsh-radar-group-toggle{margin-left:auto;height:22px;padding:0 7px;border-radius:5px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:transparent;color:var(--dsw-alias-label-secondary,#666);font-size:10.5px;cursor:pointer;}',
      '.dsh-radar-group-toggle:hover{background:var(--dsw-alias-button-ghost-active-fill,rgba(128,128,128,.12));}',
      '.dsh-radar-foot-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap;}',
      '.dsh-radar-resources{margin-top:12px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));}',
      '.dsh-radar-resources-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}',
      '.dsh-radar-resources-title{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,#222);}',
      '.dsh-radar-resources-hint{color:var(--dsw-alias-label-caption,#888);font-size:10.5px;}',
      '.dsh-radar-resource-note{margin-top:6px;color:var(--dsw-alias-label-secondary,#666);font-size:10.5px;line-height:1.5;}'
    ].join('');

    const TEXT = {
      zh: {
        button: '插件雷达', scan: '扫描', refresh: '刷新', search: '搜索插件 / 关键词',
        unverified: '含未核验', experimental: '实验性', installed: '含已安装',
        stack: '技术栈', deps: '依赖', project: '项目目录', projects: '成员项目', excluded: '已排除',
        copy: '复制', copied: '已复制', card: '分享卡片', open: '打开雷达',
        empty: '还没有扫描结果，点击「扫描」按当前项目技术栈推荐插件。',
        scanning: '正在扫描项目并生成推荐…', noResults: '没有匹配的插件，试试放宽筛选条件。',
        fail: '扫描失败', lang: '语言', limit: '数量', compact: '紧凑', detailed: '详细',
        close: '关闭', copiedToast: '已复制到剪贴板', dismiss: '不感兴趣', dismissedToast: '已标记为不感兴趣', resetFeedback: '恢复反馈',
        details: '详情', hide: '收起', collapse: '折叠', expand: '展开',
        copyAll: '复制全部命令', download: '下载 SVG', downloaded: 'SVG 已下载',
        alias: '别名匹配', score: '评分', verifiedAt: '核验于', breakdown: '明细',
        excludedExp: '实验性', excludedUnverified: '未核验/风险未知', excludedSearch: '搜索不匹配', excludedInstalled: '已安装',
        resources: '相关项目', resourcesHint: '以下不是 DSH 插件，仅供参考', kindApp: '应用', kindList: '清单',
        breakdownLabels: { base: '基础', evidenceBonus: '证据', popularity: '热度', verifiedBonus: '核验', riskPenalty: '风险', installedPenalty: '已安装', dismissedPenalty: '不感兴趣', diversityPenalty: '多样性' }
      },
      en: {
        button: 'Plugin Radar', scan: 'Scan', refresh: 'Refresh', search: 'Search plugins / keywords',
        unverified: 'Unverified', experimental: 'Experimental', installed: 'Including installed',
        stack: 'Stack', deps: 'Deps', project: 'Project', projects: 'Workspace members', excluded: 'Excluded',
        copy: 'Copy', copied: 'Copied', card: 'Share card', open: 'Open radar',
        empty: 'No results yet. Click Scan to get recommendations for this project.',
        scanning: 'Scanning project and ranking plugins…', noResults: 'No matches. Try relaxing the filters.',
        fail: 'Scan failed', lang: 'Lang', limit: 'Count', compact: 'Compact', detailed: 'Detailed',
        close: 'Close', copiedToast: 'Copied to clipboard', dismiss: 'Not interested', dismissedToast: 'Marked as not interested', resetFeedback: 'Reset feedback',
        details: 'Details', hide: 'Hide', collapse: 'Collapse', expand: 'Expand',
        copyAll: 'Copy all commands', download: 'Download SVG', downloaded: 'SVG downloaded',
        alias: 'Alias match', score: 'Score', verifiedAt: 'Verified', breakdown: 'Breakdown',
        excludedExp: 'Experimental', excludedUnverified: 'Unverified / unknown risk', excludedSearch: 'Search mismatch', excludedInstalled: 'Installed',
        resources: 'Related projects', resourcesHint: 'Not DSH plugins — listed for reference', kindApp: 'App', kindList: 'List',
        breakdownLabels: { base: 'Base', evidenceBonus: 'Evidence', popularity: 'Popularity', verifiedBonus: 'Verified', riskPenalty: 'Risk', installedPenalty: 'Installed', dismissedPenalty: 'Not interested', diversityPenalty: 'Diversity' }
      }
    };
    const tr = (lang, key) => (TEXT[lang] || TEXT.zh)[key] || TEXT.en[key] || key;
    const fmtStars = n => n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n || 0);
    const STORE_KEY = 'dsh-radar:prefs:v1';
    function loadPrefs() {
      try { return JSON.parse(globalThis.localStorage ? globalThis.localStorage.getItem(STORE_KEY) : 'null') || {}; }
      catch { return {}; }
    }
    function savePrefs(value) {
      try { if (globalThis.localStorage) globalThis.localStorage.setItem(STORE_KEY, JSON.stringify(value)); }
      catch { /* storage may be unavailable in restricted contexts */ }
    }
    const FEEDBACK_KEY = 'dsh-radar:feedback:v1';
    function loadFeedback() {
      try {
        const raw = globalThis.localStorage ? globalThis.localStorage.getItem(FEEDBACK_KEY) : null;
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
          .filter(item => typeof item === 'string')
          .map(item => String(item).toLowerCase())
          .filter(item => item.length > 0)
          .slice(-200);
      }
      catch { return []; }
    }
    function saveFeedback(list) {
      try { if (globalThis.localStorage) globalThis.localStorage.setItem(FEEDBACK_KEY, JSON.stringify((list || []).slice(-200))); }
      catch { /* storage may be unavailable in restricted contexts */ }
    }

    function resolveUiLang(selected) {
      if (selected === 'zh' || selected === 'en') return selected
      const nav = typeof navigator !== 'undefined'
        ? (navigator.language || (navigator.languages && navigator.languages[0]) || '')
        : ''
      return /^zh/i.test(nav) ? 'zh' : 'en'
    }

    function buildOptions(state) {
      return {
        limit: Number(state.limit) || 5,
        language: resolveUiLang(state.lang),
        search: state.search.trim(),
        includeExperimental: Boolean(state.experimental),
        includeUnverified: Boolean(state.unverified),
        includeInstalled: Boolean(state.installed),
        compact: Boolean(state.compact),
        card: true,
        dismissed: loadFeedback()
      };
    }

    async function runRadar(sessionId, options) {
      if (!sessionId) throw new Error('Radar requires an active session');
      const response = await fetch('api/dsh-radar/report', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, options })
      });
      const payload = await response.json();
      if (!response.ok || !payload || !payload.ok) {
        throw new Error(String((payload && payload.error) || ('HTTP ' + response.status)));
      }
      const parsed = payload.value;
      if (!parsed || !Array.isArray(parsed.recommendations)) throw new Error('Invalid radar report');
      return parsed;
    }

    async function downloadCard(sessionId, options) {
      if (!sessionId) throw new Error('Radar requires an active session');
      const response = await fetch('api/dsh-radar/report', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId, options: Object.assign({}, options, { card: false }), action: 'card' })
      });
      const payload = await response.json();
      if (!response.ok || !payload || !payload.ok || typeof payload.svg !== 'string') {
        throw new Error(String((payload && payload.error) || ('HTTP ' + response.status)));
      }
      const url = URL.createObjectURL(new Blob([payload.svg], { type: 'image/svg+xml;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dsh-radar-' + Date.now() + '.svg';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function RadarIcon() {
      return h('svg', { className: 'dsh-radar-svg', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
        h('circle', { cx: '12', cy: '12', r: '9' }),
        h('circle', { cx: '12', cy: '12', r: '5' }),
        h('circle', { cx: '12', cy: '12', r: '1.5', fill: 'currentColor', stroke: 'none' }),
        h('path', { d: 'M12 12 L18.4 5.6' })
      );
    }

    function RadarDock(props) {
      const { sessionId } = props;
      const prefs = loadPrefs();
      const [open, setOpen] = useState(false);
      const [search, setSearch] = useState(prefs.search || '');
      const [limit, setLimit] = useState(String(prefs.limit || '5'));
      const [lang, setLang] = useState(prefs.lang || '');
      const [experimental, setExperimental] = useState(Boolean(prefs.experimental));
      const [unverified, setUnverified] = useState(Boolean(prefs.unverified));
      const [installed, setInstalled] = useState(Boolean(prefs.installed));
      const [compact, setCompact] = useState(Boolean(prefs.compact));
      const [report, setReport] = useState(null);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');
      const [copied, setCopied] = useState('');
      const [showExcluded, setShowExcluded] = useState(false);
      const [showResources, setShowResources] = useState(false);
      const [details, setDetails] = useState({});
      const [collapsed, setCollapsed] = useState({});
      const [notice, setNotice] = useState('');
      const [started, setStarted] = useState(false);
      const [dismissed, setDismissed] = useState(loadFeedback);
      const alive = useRef(true);
      const searchRef = useRef(null);
      const lastAuto = useRef('');
      useEffect(() => () => { alive.current = false; }, []);

      useEffect(() => {
        savePrefs({ search, limit, lang, experimental, unverified, installed, compact });
      }, [search, limit, lang, experimental, unverified, installed, compact]);

      useEffect(() => {
        if (!open) return;
        const onKey = e => {
          if (e.key === 'Escape') { setOpen(false); return; }
          if (e.key === '/' && !(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || ''))) {
            e.preventDefault();
            if (searchRef.current) searchRef.current.focus();
          }
        };
        globalThis.addEventListener('keydown', onKey);
        return () => globalThis.removeEventListener('keydown', onKey);
      }, [open]);

      const state = { search, limit, lang, experimental, unverified, installed, compact };
      const visibleReport = useMemo(() => {
        if (!report) return null;
        const set = new Set(dismissed);
        const keep = report.recommendations.map(item => !set.has(String(item.id).toLowerCase()));
        return {
          ...report,
          recommendations: report.recommendations.filter((_, i) => keep[i]),
          installCommands: (report.installCommands || []).filter((_, i) => keep[i]),
          groups: report.groups ? report.groups.map(group => ({
            ...group,
            recommendations: (group.recommendations || []).filter(item => !set.has(String(item.id).toLowerCase()))
          })) : report.groups
        };
      }, [report, dismissed]);
      const l = report && report.language === 'en' ? 'en' : 'zh';
      const groups = visibleReport && visibleReport.groups && visibleReport.groups.length >= 2 ? visibleReport.groups : null;
      const renderItems = (list, keyPrefix) => {
        if (compact) return list.map((item, index) => h('div', { key: keyPrefix + index, className: 'dsh-radar-compact-item' },
          h('span', { className: 'dsh-radar-rank' }, '#' + (index + 1)),
          h('a', { className: 'dsh-radar-name', href: item.repo, target: '_blank', rel: 'noopener noreferrer' }, item.name),
          h('span', { className: 'dsh-radar-compact-why', title: item.why }, item.why),
          h('button', { type: 'button', className: 'dsh-radar-ghost', onClick: () => void copy(item.install, keyPrefix + index) },
            copied === keyPrefix + index ? tr(l, 'copied') : tr(l, 'copy')
          ),
          h('button', { type: 'button', className: 'dsh-radar-dismiss', title: tr(l, 'dismiss'), onClick: () => dismiss(item.id) }, tr(l, 'dismiss'))
        ));
        return list.map((item, index) => h('div', { key: keyPrefix + index, className: 'dsh-radar-item' },
          h('div', { className: 'dsh-radar-item-head' },
            h('span', { className: 'dsh-radar-rank' }, '#' + (index + 1)),
            h('a', { className: 'dsh-radar-name', href: item.repo, target: '_blank', rel: 'noopener noreferrer' }, item.name),
            h('span', { className: 'dsh-radar-badges' },
              item.verified ? h('span', { className: 'dsh-radar-badge dsh-radar-badge-ok' }, '✓ Verified') : null,
              h('span', { className: 'dsh-radar-badge' + (item.risk === 'unknown' || item.risk === 'experimental' ? ' dsh-radar-badge-warn' : '') }, item.risk),
              item.stars ? h('span', { className: 'dsh-radar-badge' }, '★ ' + fmtStars(item.stars)) : null,
              item.category ? h('span', { className: 'dsh-radar-badge' }, item.category) : null
            )
          ),
          h('div', { className: 'dsh-radar-why' }, item.why),
          (item.matchedTags && item.matchedTags.length || item.matchedDeps && item.matchedDeps.length)
            ? h('div', { className: 'dsh-radar-signals' },
                (item.matchedTags || []).map(t => h('span', { key: 't' + t, className: 'dsh-radar-chip' }, t)),
                (item.matchedDeps || []).map(d => h('span', { key: 'd' + d, className: 'dsh-radar-chip' }, d))
              )
            : null,
          h('div', { className: 'dsh-radar-install' },
            h('code', { className: 'dsh-radar-code', title: item.install }, item.install)
          ),
          h('div', { className: 'dsh-radar-item-actions' },
            h('button', {
              type: 'button', className: 'dsh-radar-ghost',
              onClick: () => setDetails(v => Object.assign({}, v, { [keyPrefix + index]: !v[keyPrefix + index] }))
            }, details[keyPrefix + index] ? tr(l, 'hide') : tr(l, 'details')),
            h('button', { type: 'button', className: 'dsh-radar-ghost', onClick: () => void copy(item.install, keyPrefix + index) },
              copied === keyPrefix + index ? tr(l, 'copied') : tr(l, 'copy')
            ),
            h('button', { type: 'button', className: 'dsh-radar-dismiss', title: tr(l, 'dismiss'), onClick: () => dismiss(item.id) }, tr(l, 'dismiss'))
          ),
          details[keyPrefix + index] ? h('div', { className: 'dsh-radar-detail' },
            h('div', { className: 'dsh-radar-detail-row' },
              tr(l, 'score') + ': ' + item.score + ' (T' + item.tier + ')' +
              (item.verifiedAt ? ' · ' + tr(l, 'verifiedAt') + ': ' + item.verifiedAt : '')
            ),
            h('div', { className: 'dsh-radar-detail-row' },
              tr(l, 'breakdown') + ': ' + Object.entries(item.scoreBreakdown || {}).map(([k, v]) =>
                (tr(l, 'breakdownLabels')[k] || k) + '=' + v
              ).join(' · ')
            )
          ) : null
        ));
      };
      const copy = useCallback(async (value, key) => {
        if (!value) return;
        try {
          if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
          await navigator.clipboard.writeText(value);
          if (alive.current) { setCopied(key); setTimeout(() => { if (alive.current) setCopied(''); }, 1600); }
        } catch {
          if (alive.current) setError(String(tr(l, 'fail')) + ': clipboard');
        }
      }, [l]);

      const copyAll = useCallback(async () => {
        if (!visibleReport || !visibleReport.installCommands || !visibleReport.installCommands.length) return;
        await copy(visibleReport.installCommands.join('\n'), 'all');
        if (alive.current) { setNotice(tr(l, 'copiedToast')); setTimeout(() => { if (alive.current) setNotice(''); }, 1800); }
      }, [visibleReport, copy, l]);

      const download = useCallback(async () => {
        if (!visibleReport || !visibleReport.recommendations.length || !sessionId) return;
        try {
          await downloadCard(sessionId, buildOptions(state));
          if (alive.current) { setNotice(tr(l, 'downloaded')); setTimeout(() => { if (alive.current) setNotice(''); }, 1800); }
        } catch (err) {
          if (alive.current) setError(String(tr(l, 'fail')) + ': ' + (err && err.message ? err.message : err));
        }
      }, [visibleReport, sessionId, state, l]);

      const scan = useCallback(async (overrideState) => {
        if (busy || !sessionId) return;
        setBusy(true); setError('');
        try {
          const data = await runRadar(sessionId, buildOptions(overrideState || state));
          if (alive.current) setReport(data);
        } catch (err) {
          if (alive.current) setError(String(err && err.message ? err.message : err));
        } finally {
          if (alive.current) setBusy(false);
        }
      }, [busy, sessionId, search, limit, lang, experimental, unverified, installed, compact]);

      const dismiss = useCallback((id) => {
        const key = String(id == null ? '' : id).toLowerCase();
        if (!key) return;
        if (dismissed.indexOf(key) !== -1) return;
        const next = dismissed.concat(key).slice(-200);
        setDismissed(next);
        saveFeedback(next);
        if (alive.current) { setNotice(tr(l, 'dismissedToast')); setTimeout(() => { if (alive.current) setNotice(''); }, 1800); }
      }, [dismissed, l]);

      const resetFeedback = useCallback(() => {
        saveFeedback([]);
        setDismissed([]);
        void scan();
      }, [scan]);

      useEffect(() => {
        if (open && !started && sessionId) {
          setStarted(true);
          lastAuto.current = JSON.stringify(state);
          void scan();
        }
      }, [open, started, sessionId]);

      useEffect(() => {
        if (!open || !started || !sessionId) return;
        const key = JSON.stringify(state);
        if (key === lastAuto.current) return;
        const timer = setTimeout(() => { lastAuto.current = key; void scan(); }, 280);
        return () => clearTimeout(timer);
      }, [open, started, sessionId, search, limit, lang, experimental, unverified, installed, compact]);

      return h('div', { className: 'dsh-radar-root' },
        h('style', { 'data-dsh-radar': '1' }, CSS),
        h('button', {
          type: 'button', className: 'dsh-radar-btn', disabled: !sessionId,
          title: tr(l, 'open'), 'aria-expanded': open ? 'true' : 'false',
          onClick: () => setOpen(v => !v)
        },
          h(RadarIcon),
          h('span', null, tr(l, 'button')),
          visibleReport && visibleReport.recommendations ? h('span', { className: 'dsh-radar-count' }, String(visibleReport.recommendations.length)) : null
        ),
        open ? h('div', { className: 'dsh-radar-panel', role: 'dialog', 'aria-label': tr(l, 'button') },
          h('div', { className: 'dsh-radar-head' },
            h('div', { className: 'dsh-radar-title' },
              h(RadarIcon),
              h('span', null, tr(l, 'button')),
              report && report.version ? h('span', { className: 'dsh-radar-ver' }, 'v' + report.version) : null
            ),
            h('button', { type: 'button', className: 'dsh-radar-icon-btn', title: tr(l, 'close'), 'aria-label': tr(l, 'close'), onClick: () => setOpen(false) }, '×')
          ),
          h('div', { className: 'dsh-radar-controls' },
            h('div', { className: 'dsh-radar-row' },
              h('input', {
                ref: searchRef, type: 'search', className: 'dsh-radar-input', value: search,
                placeholder: tr(l, 'search'), 'aria-label': tr(l, 'search'),
                onChange: e => setSearch(e.target.value),
                onKeyDown: e => { if (e.key === 'Enter') { lastAuto.current = JSON.stringify(state); void scan(); } }
              }),
              h('select', { className: 'dsh-radar-select', value: limit, 'aria-label': tr(l, 'limit'), onChange: e => setLimit(e.target.value) },
                [1,2,3,4,5,6,7,8,9,10].map(n => h('option', { key: n, value: String(n) }, String(n)))
              ),
              h('select', { className: 'dsh-radar-select', value: lang, 'aria-label': tr(l, 'lang'), onChange: e => setLang(e.target.value) },
                h('option', { value: '' }, 'Auto'),
                h('option', { value: 'zh' }, '中文'),
                h('option', { value: 'en' }, 'English')
              ),
              h('button', { type: 'button', className: 'dsh-radar-action', disabled: busy || !sessionId, onClick: () => void scan() },
                busy ? '…' : tr(l, started ? 'refresh' : 'scan')
              )
            ),
            h('div', { className: 'dsh-radar-row' },
              h('label', { className: 'dsh-radar-check' }, h('input', { type: 'checkbox', checked: unverified, onChange: e => setUnverified(e.target.checked) }), tr(l, 'unverified')),
              h('label', { className: 'dsh-radar-check' }, h('input', { type: 'checkbox', checked: experimental, onChange: e => setExperimental(e.target.checked) }), tr(l, 'experimental')),
              h('label', { className: 'dsh-radar-check' }, h('input', { type: 'checkbox', checked: installed, onChange: e => setInstalled(e.target.checked) }), tr(l, 'installed')),
              h('button', {
                type: 'button', className: 'dsh-radar-toggle' + (compact ? ' active' : ''),
                title: compact ? tr(l, 'detailed') : tr(l, 'compact'),
                onClick: () => setCompact(v => !v)
              }, compact ? tr(l, 'detailed') : tr(l, 'compact'))
            ),
            error ? h('div', { className: 'dsh-radar-err' }, tr(l, 'fail') + ': ' + error) : null
          ),
          h('div', { className: 'dsh-radar-body' },
            !report && !busy ? h('div', { className: 'dsh-radar-state' }, tr(l, 'empty')) : null,
            busy && !report ? h('div', { className: 'dsh-radar-state' }, tr(l, 'scanning')) : null,
            report ? h('div', null,
              h('div', { className: 'dsh-radar-meta' },
                h('span', null, tr(l, 'stack') + ':'),
                (report.stack || []).map(tag => h('span', { key: tag, className: 'dsh-radar-chip' }, tag)),
                report.projectDir ? h('span', { className: 'dsh-radar-chip' }, tr(l, 'project') + ': ' + report.projectDir) : null,
                groups ? h('span', { className: 'dsh-radar-chip' }, tr(l, 'projects') + ': ' + groups.length) : null,
                report.searchTerms && report.searchTerms.length > 1
                  ? h('span', { className: 'dsh-radar-chip', title: report.searchTerms.join(', ') }, tr(l, 'alias') + ': ' + report.searchTerms.slice(1, 5).join(', '))
                  : null,
                (report.dependencies || []).slice(0, 4).map(dep => h('span', { key: dep, className: 'dsh-radar-chip' }, dep)),
                report.excluded && (report.excluded.experimental + report.excluded.unverified + report.excluded.search > 0)
                  ? h('button', {
                      type: 'button', className: 'dsh-radar-toggle' + (showExcluded ? ' active' : ''),
                      onClick: () => setShowExcluded(v => !v)
                    }, tr(l, 'excluded') + ': ' + (report.excluded.experimental + report.excluded.unverified + report.excluded.search))
                  : null
              ),
              showExcluded && report.excluded ? h('div', { className: 'dsh-radar-excluded-detail' },
                tr(l, 'excludedExp') + ': ' + (report.excluded.experimental || 0) + ' · ' +
                tr(l, 'excludedUnverified') + ': ' + (report.excluded.unverified || 0) + ' · ' +
                tr(l, 'excludedSearch') + ': ' + (report.excluded.search || 0) + ' · ' +
                tr(l, 'excludedInstalled') + ': ' + (report.excluded.installed || []).length +
                ((report.excluded.installed || []).length ? ' (' + report.excluded.installed.slice(0, 6).join(', ') + ')' : '')
              ) : null,
              visibleReport.recommendations.length === 0 ? h('div', { className: 'dsh-radar-state' }, tr(l, 'noResults')) : null,
              groups ? groups.map((group, gi) => h('div', { key: group.dir, className: 'dsh-radar-group' },
                h('div', { className: 'dsh-radar-group-head' },
                  h('span', null, tr(l, 'project') + ': ' + group.dir),
                  (group.stack || []).slice(0, 4).map(tag => h('span', { key: tag, className: 'dsh-radar-chip' }, tag)),
                  h('button', {
                    type: 'button', className: 'dsh-radar-group-toggle',
                    onClick: () => setCollapsed(v => Object.assign({}, v, { [group.dir]: !v[group.dir] }))
                  }, collapsed[group.dir] ? tr(l, 'expand') : tr(l, 'collapse'))
                ),
                collapsed[group.dir]
                  ? h('span', { className: 'dsh-radar-chip' }, (group.recommendations || []).length + ' ' + tr(l, 'button'))
                  : renderItems(group.recommendations, 'g' + gi + '-')
              )) : renderItems(visibleReport.recommendations, 'i'),
              Array.isArray(report.resources) && report.resources.length ? h('div', { className: 'dsh-radar-resources' },
                h('div', { className: 'dsh-radar-resources-head' },
                  h('span', { className: 'dsh-radar-resources-title' }, tr(l, 'resources') + ' (' + report.resources.length + ')'),
                  h('button', {
                    type: 'button', className: 'dsh-radar-ghost', 'aria-expanded': showResources ? 'true' : 'false',
                    onClick: () => setShowResources(v => !v)
                  }, showResources ? tr(l, 'collapse') : tr(l, 'expand')),
                  h('span', { className: 'dsh-radar-resources-hint' }, tr(l, 'resourcesHint'))
                ),
                showResources ? report.resources.map((item, index) => h('div', { key: 'r' + index, className: 'dsh-radar-item' },
                  h('div', { className: 'dsh-radar-item-head' },
                    h('a', { className: 'dsh-radar-name', href: item.repo, target: '_blank', rel: 'noopener noreferrer' }, item.name),
                    h('span', { className: 'dsh-radar-badges' },
                      h('span', { className: 'dsh-radar-badge' }, tr(l, item.kind === 'app' ? 'kindApp' : 'kindList')),
                      item.stars ? h('span', { className: 'dsh-radar-badge' }, '★ ' + fmtStars(item.stars)) : null
                    )
                  ),
                  item.why ? h('div', { className: 'dsh-radar-why' }, item.why) : null,
                  item.install ? h('div', { className: 'dsh-radar-resource-note' }, item.install) : null
                )) : null
              ) : null
            ) : null
          ),
          h('div', { className: 'dsh-radar-foot' },
            h('div', { className: 'dsh-radar-foot-actions' },
              h('button', {
                type: 'button', className: 'dsh-radar-ghost',
                disabled: !visibleReport || !visibleReport.recommendations || !visibleReport.recommendations.length,
                onClick: () => void copyAll()
              }, tr(l, 'copyAll')),
              h('button', {
                type: 'button', className: 'dsh-radar-ghost', disabled: !visibleReport || !visibleReport.recommendations.length || busy,
                title: report && report.cardPath || tr(l, 'download'),
                onClick: () => void download()
              }, tr(l, 'download')),
              dismissed.length ? h('button', { type: 'button', className: 'dsh-radar-ghost', onClick: resetFeedback }, tr(l, 'resetFeedback')) : null
            ),
            notice ? h('span', { className: 'dsh-radar-toast' }, notice) : null,
            h('a', { className: 'dsh-radar-link', href: 'https://github.com/hdxz-nb/dsh-radar', target: '_blank', rel: 'noopener noreferrer' }, 'GitHub')
          )
        ) : null
      );
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register(
          { name: 'conversation.composer.dock', id: 'dsh-radar', order: 100, label: 'Plugin Radar' },
          props => h(RadarDock, { sessionId: props.sessionId })
        ));
      }
    };
  },
});
