window.EvidenceView = (() => {
  const conditions = { clear: '清晰', contrast: '低对比', blur: '模糊', small: '低分辨率' };
  const modes = { rgb: 'RGB 彩色', gray: '灰度' };
  const statuses = { match: '编号全对', wrong: '编号错配', missing: '编号缺失' };

  function el(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function link(href, label) {
    const node = el('a', 'text-link', label);
    node.href = href;
    return node;
  }

  function title(level, label, copy) {
    const section = el('header', 'evidence-heading');
    section.append(el(level, '', label), el('p', '', copy));
    return section;
  }

  function filter(label, options, onChange) {
    const field = el('label', 'evidence-filter');
    const select = el('select', '');
    for (const [value, label] of options) {
      const option = el('option', '', label);
      option.value = value;
      select.append(option);
    }
    select.addEventListener('change', () => onChange(select.value));
    field.append(el('span', '', label), select);
    return field;
  }

  function dataLink(key, label) {
    const node = link(`assets/evidence/${key}-results.json`, label);
    node.download = `${key}-results.json`;
    if (location.protocol === 'file:') {
      const content = JSON.stringify(window.RECOGNITION_EVIDENCE[key], null, 2) + '\n';
      node.href = 'data:application/json;charset=utf-8,' + encodeURIComponent(content);
    }
    return node;
  }

  function table(headers, rows, caption, className = '') {
    const wrapper = el('div', 'evidence-table-wrap');
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-label', caption);
    const grid = el('table', 'evidence-table ' + className);
    grid.append(el('caption', 'sr-only', caption));
    const head = grid.createTHead().insertRow();
    for (const header of headers) {
      const cell = el('th', '', header);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = grid.createTBody();
    for (const [label, ...values] of rows) {
      const row = body.insertRow();
      const heading = el('th', '', label);
      heading.scope = 'row';
      row.append(heading);
      for (const value of values) row.append(el('td', '', value));
    }
    wrapper.append(grid);
    return wrapper;
  }

  function renderField(root, data, entryLink) {
    root.append(title('h2', '从调研线索走到验证', '这三条是原稿里的场景线索。图中按问题展开，原访谈材料、人数和频次仍待补充。'));
    const list = el('ol', 'evidence-flow');
    for (const finding of data.findings) {
      const item = el('li', '');
      const test = finding.target ? link(`#evidence?section=${finding.target}`, '看实测结果 →') : entryLink(finding.node, '看产品案例 →');
      item.append(el('div','finding',finding.title), el('div', 'finding-question', finding.question), el('p', 'finding-note', finding.note));
      const links = el('div', 'evidence-links');
      links.append(test);
      if (finding.target) links.append(entryLink(finding.node, '打开领域卡片'));
      item.append(links);
      list.append(item);
    }
    const related = el('div', 'evidence-links');
    related.append(entryLink('c-revision','原稿的认识修正'), entryLink('c-field-summary','调研摘要与依据'), entryLink('e-stakeholders','用药者、照护者与药师'));
    root.append(list, related);
  }

  function renderTurns(root, data, entryLink) {
    root.append(title('h2', '两次选题转向', '从原来的技术方向和课堂案例出发，逐步确定居家核对中的两个识别问题。'));
    const list = el('ol', 'evidence-turns');
    for (const turn of data.turns) {
      const item = el('li','');
      const nav = el('div','evidence-links');
      nav.append(entryLink(turn.node,'认知地图'), entryLink(turn.domain, '领域地图'), link(`#updates?version=${turn.date}`, `${turn.date} 记录`));
      if (turn.secondary) nav.append(entryLink(turn.secondary, 'OCR 概念'));
      item.append(el('h3','',`${turn.before} → ${turn.after}`), el('p','',turn.summary), nav);
      list.append(item);
    }
    root.append(list);
  }

  function renderOCR(root, result, entryLink) {
    root.append(title('h2', '编号读对了吗？', `${result.engine} 逐张识别 6 张原创模拟标签的 4 种条件。人工参照来自生成文本，图片及逐图结果可复查。`));
    const summaries = Object.entries(conditions).map(([condition, name]) => {
      const samples = result.samples.filter(row => row.condition === condition);
      const chars = samples.reduce((n, row) => n + row.N, 0);
      const errors = samples.reduce((n, row) => n + row.S + row.D + row.I, 0);
      const count = status => samples.filter(row => row.fieldStatus === status).length;
      return [name, `${count('match')}/${samples.length}`, count('wrong'), count('missing'), `${errors}/${chars}（${(100 * errors / chars).toFixed(1)}%）`];
    });
    root.append(table(['条件', '编号全对', '错配', '缺失', 'CER'], summaries, '各条件编号和字符错误率'));
    const caseBox = el('div', 'evidence-case');
    let label = 'B';
    let condition = 'clear';
    function showSample() {
      const record = result.samples.find(sample => sample.label === label && sample.condition === condition);
      const img = el('img', 'ocr-image');
      img.src = `assets/evidence/${record.image}`;
      img.alt = `${conditions[condition]}条件下的样本 ${label}。人工参照为${record.reference}。`;
      const comparison = el('dl', 'evidence-comparison');
      for (const [key, value] of [['人工参照', record.reference], ['OCR 原始输出', record.prediction || '无输出'], ['编号结果', statuses[record.fieldStatus]], ['字符差异', `替换 ${record.S} · 删除 ${record.D} · 插入 ${record.I} · 参照 ${record.N} 字符`]]) {
        comparison.append(el('dt','',key), el('dd','',value));
      }
      caseBox.replaceChildren(img, comparison);
    }
    const controls = el('div', 'evidence-controls');
    const order = ['B','A','C','D','E','F'];
    controls.append(
      filter('样本', order.map(id => [id, id]), value => { label = value; showSample(); }),
      filter('图像条件', Object.entries(conditions), value => { condition = value; showSample(); })
    );
    caseBox.setAttribute('aria-live', 'polite');
    const nav = el('div', 'evidence-links');
    nav.append(dataLink('ocr','下载逐图结果 JSON'), entryLink('d-ocr-run','实测卡片与方法'), link('#inquiry?step=d-field-check','追问编号完全匹配'));
    root.append(el('h3','','打开一张样本核对'), controls, caseBox,
      el('p','evidence-note','计分时去除空白，保留字母与数字差异。每种条件都覆盖同一组六个对象，空输出按删除计分。这里测的是预设条件下的文本识别，真实药盒、现场拍摄和独立保留组待补。'), nav);
    showSample();
  }

  function renderPill(root, result, entryLink) {
    root.append(title('h2', '药片照片能排到第几？', 'ePillID v1.0 真实单面照片。6 类各取 1 张参考、4 张库内查询，另用 2 个库外类别各 2 张查询。比较 24×24 缩略图的均方像素距离。'));
    const area = el('div', 'pill-results');
    const labels = result.references.map(ref => ref.label);
    const known = result.samples.filter(row => row.inGallery);
    const unknown = result.samples.filter(row => !row.inGallery);
    function showResults(mode) {
      const top1 = known.filter(row => row.predictions[mode][0].label === row.label).length;
      const top3 = known.filter(row => row.predictions[mode].some(candidate => candidate.label === row.label)).length;
      const report = el('div', 'pill-metrics');
      for (const [value, label] of [[`${top1}/${known.length}`,'首选匹配正确'],[`${top3}/${known.length}`,'前三含正确类别'],[`${unknown.length}/${unknown.length}`,'库外图仍收到候选']]) {
        const box = el('div','');
        box.append(el('strong','',value),el('span','',label));
        report.append(box);
      }
      const matrix = table(['真实／首选', ...labels], labels.map(reference => [
        reference, ...labels.map(predicted => known.filter(row => row.label === reference && row.predictions[mode][0].label === predicted).length)
      ]), '库内首选混淆矩阵', 'confusion-matrix');
      for (const [i, row] of [...matrix.querySelectorAll('tbody tr')].entries()) {
        for (const [j, cell] of [...row.querySelectorAll('td')].entries()) {
          if (Number(cell.textContent) > 0) cell.classList.add(i === j ? 'hit' : 'mismatch');
        }
      }
      const examples = el('details', 'pill-samples');
      examples.append(el('summary','','逐张查看 28 条查询'), table(
        ['真实类别','来源图像文件','Top 1','Top 2','Top 3'],
        result.samples.map(row => [row.label + (row.inGallery ? '' : '（库外）'), row.member.split('/').slice(-2).join('/'), ...row.predictions[mode].map(p => p.label)]),
        '药片查询的逐样本记录'
      ));
      area.replaceChildren(report, matrix, el('p','evidence-note','行是真实类别，列是首选预测。绿色是正确匹配，棕色是错配。小屏可横向滑动表格。'), examples);
    }
    const nav = el('div', 'evidence-links');
    nav.append(dataLink('pill','下载逐图结果 JSON'), entryLink('d-pill-run','实测卡片与数据出处'), entryLink('d-review','识别失败与人工核对'));
    root.append(filter('图像表示',Object.entries(modes),showResults), area,
      el('p','evidence-note','类号是实验代号。六个候选类别固定，库外测试只能说明这个基线会强制返回候选。小样本、单面和美国研究照片的结果不可用于确认个人用药。'), nav);
    showResults('rgb');
  }

  function init(data, entryById) {
    const root = document.getElementById('evidence-root');
    const labels = data.evidence.labels;
    const tabs = el('nav', 'evidence-tabs');
    tabs.setAttribute('aria-label','证据主题');
    const links = Object.fromEntries(Object.entries(labels).map(([key, label]) => [key, link(`#evidence?section=${key}`, label)]));
    tabs.append(...Object.values(links));
    const main = el('div', 'evidence-content');
    root.append(tabs, main);
    const entryLink = (id, label) => {
      const found = entryById(id);
      return link(`#${found.mapKey}?entry=${id}`, label || found.entry.name);
    };
    const renderers = {
      field: () => renderField(main, data.evidence, entryLink),
      turns: () => renderTurns(main, data.evidence, entryLink),
      ocr: () => renderOCR(main, window.RECOGNITION_EVIDENCE.ocr, entryLink),
      pill: () => renderPill(main, window.RECOGNITION_EVIDENCE.pill, entryLink)
    };
    function route() {
      const [view, search = ''] = location.hash.slice(1).split('?');
      if (view !== 'evidence') return;
      const requested = new URLSearchParams(search).get('section');
      const key = Object.hasOwn(renderers, requested) ? requested : 'field';
      for (const [id, anchor] of Object.entries(links)) anchor.setAttribute('aria-current', id === key ? 'page' : 'false');
      main.replaceChildren();
      renderers[key]();
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
    window.addEventListener('hashchange', route);
    route();
  }

  return { init };
})();
