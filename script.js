(function () {
  'use strict';

  const state = {
    mode: 'single',
    level: 1,
    unlocked: [1],
    devMode: false,
    range: 100,
    operations: [],
    correctStreak: 0,
    isAutoAdvance: false,
    autoTimer: null,
    current: null,
    feedback: null,
    answered: false,
    table: {
      questions: [],
      submitted: false,
      correctCount: 0,
    },
  };

  const LEVELS = [
    { level: 1,  ops: ['+', '-'],           maxNum: 10,   allowNeg: false, mulRange: [1, 5],   multi: false },
    { level: 2,  ops: ['+', '-'],           maxNum: 25,   allowNeg: false, mulRange: [1, 8],   multi: false },
    { level: 3,  ops: ['+', '-', '*'],      maxNum: 50,   allowNeg: false, mulRange: [1, 10],  multi: false },
    { level: 4,  ops: ['+', '-', '*', '/'], maxNum: 100,  allowNeg: true,  mulRange: [1, 12],  multi: false },
    { level: 5,  ops: ['+', '-', '*', '/'], maxNum: 1000, allowNeg: true,  mulRange: [1, 15],  multi: true  },
    { level: 6,  ops: ['+', '-', '*', '/'], maxNum: 200,  allowNeg: true,  mulRange: [1, 12],  multi: true  },
    { level: 7,  ops: ['+', '-', '*', '/'], maxNum: 500,  allowNeg: true,  mulRange: [1, 15],  multi: true  },
    { level: 8,  ops: ['+', '-', '*', '/'], maxNum: 1000, allowNeg: true,  mulRange: [1, 18],  multi: true  },
    { level: 9,  ops: ['+', '-', '*', '/'], maxNum: 2000, allowNeg: true,  mulRange: [1, 20],  multi: true  },
    { level: 10, ops: ['+', '-', '*', '/'], maxNum: 5000, allowNeg: true,  mulRange: [1, 25],  multi: true  },
  ];

  const STREAK_UNLOCK = 10;

  const $ = (id) => document.getElementById(id);

  const dom = {
    singleView: $('singleView'),
    tableView: $('tableView'),
    question: $('question'),
    options: $('options'),
    feedback: $('feedback'),
    nextBtn: $('nextBtn'),
    progressFill: $('progressFill'),
    progressText: $('progressText'),
    levelBadge: $('levelBadge'),
    tableBody: $('tableBody'),
    tableTitle: $('tableTitle'),
    tableFeedback: $('tableFeedback'),
    tableActionBtn: $('tableActionBtn'),
    settingsBtn: $('settingsBtn'),
    settingsOverlay: $('settingsOverlay'),
    settingsClose: $('settingsClose'),
    modeToggle: $('modeToggle'),
    rangeToggle: $('rangeToggle'),
    opToggle: $('opToggle'),
    levelToggle: $('levelToggle'),
    toggleSwitch: $('toggleSwitch'),
    devBtn: $('devBtn'),
    devStatus: $('devStatus'),
  };

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function getLevelConfig(level) {
    return LEVELS.find((l) => l.level === level) || LEVELS[LEVELS.length - 1];
  }

  // ==============================
  //  MODE SWITCHING
  // ==============================
  function switchMode(mode) {
    state.mode = mode;
    if (mode === 'single') {
      dom.singleView.classList.remove('hidden');
      dom.tableView.classList.add('hidden');
    } else {
      dom.singleView.classList.add('hidden');
      dom.tableView.classList.remove('hidden');
    }
    // Update mode toggle buttons
    const btns = dom.modeToggle.querySelectorAll('.toggle-btn');
    btns.forEach((btn) => btn.classList.toggle('active', btn.dataset.value === mode));
  }

  function showNextTask() {
    if (state.autoTimer) {
      clearTimeout(state.autoTimer);
      state.autoTimer = null;
    }
    dom.levelBadge.classList.remove('level-up');

    if (state.mode === 'single') {
      generateTask();
      renderSingle();
    } else {
      generateTableTask();
      renderTable();
    }
    dom.nextBtn.classList.remove('visible');
  }

  // ==============================
  //  TASK GENERATOR (shared)
  // ==============================
  function generateTask() {
    const config = getLevelConfig(state.level);
    const effectiveRange = state.range === 1000
      ? Math.min(config.maxNum, 1000)
      : Math.min(config.maxNum, 100);

    if (config.multi && Math.random() < 0.7) {
      generateMultiStep(config, effectiveRange);
    } else {
      generateSimpleTask(config, effectiveRange);
    }
  }

  function generateSimpleTask(config, range) {
    let ops = config.ops;
    if (state.operations.length > 0) {
      ops = ops.filter((o) => state.operations.includes(o));
    }
    if (ops.length === 0) ops = config.ops;

    const op = ops[randInt(0, ops.length - 1)];
    let a, b, answer, question;

    switch (op) {
      case '+': {
        a = randInt(1, range);
        b = randInt(1, Math.max(1, range - a));
        answer = a + b;
        question = a + ' + ' + b;
        break;
      }
      case '-': {
        a = randInt(1, range);
        b = randInt(1, range);
        if (!config.allowNeg && a < b) [a, b] = [b, a];
        answer = a - b;
        question = a + ' − ' + b;
        break;
      }
      case '*': {
        const [minF, maxF] = config.mulRange;
        const fa = randInt(minF, Math.min(maxF, Math.floor(range / minF) || 1));
        const fb = randInt(minF, Math.min(maxF, Math.floor(range / fa) || 1));
        a = fa; b = fb;
        answer = a * b;
        question = a + ' · ' + b;
        break;
      }
      case '/': {
        const [minF, maxF] = config.mulRange;
        b = randInt(Math.max(1, minF), Math.min(maxF, range));
        const maxA = Math.floor(range / b) || 1;
        a = randInt(Math.max(1, minF), Math.min(maxF, maxA));
        answer = a;
        question = (a * b) + ' : ' + b;
        break;
      }
    }

    state.current = { question, answer, options: generateOptions(answer, config) };
    state.feedback = null;
    state.answered = false;
  }

  function generateMultiStep(config, range) {
    const opPool = buildOpPool(config);
    const numOps = (config.level >= 8 && Math.random() < 0.4) ? 3 : 2;
    const [minF, maxF] = config.mulRange;

    for (let attempt = 0; attempt < 40; attempt++) {
      const ops = [];
      for (let i = 0; i < numOps; i++) ops.push(opPool[randInt(0, opPool.length - 1)]);

      const nums = [];
      for (let i = 0; i < numOps + 1; i++) {
        let max = range;
        if ((i < numOps && ops[i] === '*') || (i > 0 && ops[i - 1] === '*')) max = Math.min(range, maxF);
        if (i < numOps && ops[i] === '/') max = Math.min(range, Math.min(maxF, Math.floor(range / 2)));
        if (i > 0 && ops[i - 1] === '/') max = Math.min(range, Math.floor(range / 2));
        nums.push(randInt(1, Math.max(1, max)));
      }

      for (let i = 0; i < numOps; i++) {
        if (ops[i] === '/') {
          nums[i] = nums[i] - (nums[i] % nums[i + 1]);
          if (nums[i] <= 0) nums[i] = nums[i + 1];
        }
      }

      const { result, wrongOrder } = evaluateExpression(nums, ops);
      const limit = state.range >= 1000 ? state.range * 1.5 : state.range;
      if (Math.abs(result) > limit) continue;
      if (new Set(nums).size === 1) continue;

      const question = formatExpression(nums, ops);
      const options = generateMultiOptions(result, wrongOrder, config);
      state.current = { question, answer: result, options };
      state.feedback = null;
      state.answered = false;
      return;
    }
    generateSimpleTask(config, range);
  }

  function buildOpPool(config) {
    let pool = [];
    if (state.operations.length > 0) {
      pool = config.ops.filter((o) => state.operations.includes(o));
    }
    if (pool.length === 0) pool = config.ops.slice();
    if (pool.length > 1 && config.level >= 6 && Math.random() < 0.4) pool = ['*', '+', '-', '*'];
    return pool;
  }

  function evaluateExpression(nums, ops) {
    const n = [...nums];
    const o = [...ops];

    let leftRight = n[0];
    for (let i = 0; i < o.length; i++) {
      if (o[i] === '+') leftRight += n[i + 1];
      else if (o[i] === '-') leftRight -= n[i + 1];
      else if (o[i] === '*') leftRight *= n[i + 1];
      else if (o[i] === '/') leftRight = Math.floor(leftRight / n[i + 1]);
    }

    for (let i = 0; i < o.length; i++) {
      if (o[i] === '*' || o[i] === '/') {
        if (o[i] === '*') n[i] = n[i] * n[i + 1];
        else n[i] = Math.floor(n[i] / n[i + 1]);
        n.splice(i + 1, 1);
        o.splice(i, 1);
        i--;
      }
    }

    let result = n[0];
    for (let i = 0; i < o.length; i++) {
      if (o[i] === '+') result += n[i + 1];
      else result -= n[i + 1];
    }

    return { result, wrongOrder: leftRight !== result ? leftRight : null };
  }

  function formatExpression(nums, ops) {
    let s = '';
    for (let i = 0; i < ops.length; i++) {
      s += nums[i];
      switch (ops[i]) {
        case '+': s += ' + '; break;
        case '-': s += ' − '; break;
        case '*': s += ' · '; break;
        case '/': s += ' : '; break;
      }
    }
    s += nums[nums.length - 1];
    return s;
  }

  // ==============================
  //  OPTIONS GENERATOR
  // ==============================
  function generateOptions(correct, config) {
    const distractors = new Set();
    const absCorrect = Math.abs(correct);
    let maxOffset;
    if (absCorrect <= 10) maxOffset = 3;
    else if (absCorrect <= 25) maxOffset = 5;
    else if (absCorrect <= 50) maxOffset = 8;
    else if (absCorrect <= 100) maxOffset = 15;
    else if (absCorrect <= 500) maxOffset = 30;
    else maxOffset = 60;

    let attempts = 0;
    while (distractors.size < 3 && attempts < 100) {
      attempts++;
      const sign = Math.random() > 0.5 ? 1 : -1;
      const offset = randInt(1, maxOffset);
      const candidate = correct + sign * offset;
      if (candidate === correct || distractors.has(candidate)) continue;
      if (!config.allowNeg && candidate < 0) continue;
      distractors.add(candidate);
    }

    if (distractors.size < 3) {
      let fb = 1, guard = 0;
      while (distractors.size < 3 && guard < 1000) {
        guard++;
        const c1 = correct + fb;
        if (c1 !== correct && !distractors.has(c1) && (config.allowNeg || c1 >= 0)) distractors.add(c1);
        if (distractors.size < 3) {
          const c2 = correct - fb;
          if (c2 !== correct && !distractors.has(c2) && (config.allowNeg || c2 >= 0)) distractors.add(c2);
        }
        fb++;
      }
    }

    return shuffle([correct, ...distractors]);
  }

  function generateMultiOptions(correct, wrongOrder, config) {
    const distractors = new Set();
    if (wrongOrder != null) distractors.add(wrongOrder);

    const absCorrect = Math.abs(correct);
    let maxOffset;
    if (absCorrect <= 10) maxOffset = 3;
    else if (absCorrect <= 25) maxOffset = 5;
    else if (absCorrect <= 50) maxOffset = 8;
    else if (absCorrect <= 100) maxOffset = 15;
    else if (absCorrect <= 500) maxOffset = 30;
    else maxOffset = 60;

    let attempts = 0;
    while (distractors.size < 3 && attempts < 100) {
      attempts++;
      const sign = Math.random() > 0.5 ? 1 : -1;
      const offset = randInt(1, maxOffset);
      const candidate = correct + sign * offset;
      if (candidate === correct || distractors.has(candidate)) continue;
      if (!config.allowNeg && candidate < 0) continue;
      distractors.add(candidate);
    }

    if (distractors.size < 3) {
      let fb = 1, guard = 0;
      while (distractors.size < 3 && guard < 1000) {
        guard++;
        const c1 = correct + fb;
        if (c1 !== correct && !distractors.has(c1) && (config.allowNeg || c1 >= 0)) distractors.add(c1);
        if (distractors.size < 3) {
          const c2 = correct - fb;
          if (c2 !== correct && !distractors.has(c2) && (config.allowNeg || c2 >= 0)) distractors.add(c2);
        }
        fb++;
      }
    }

    return shuffle([correct, ...distractors]);
  }

  // ==============================
  //  TABLE GENERATOR
  // ==============================
  function generateTableTask() {
    state.table.questions = [];
    const config = getLevelConfig(state.level);
    const effectiveRange = state.range === 1000
      ? Math.min(config.maxNum, 1000)
      : Math.min(config.maxNum, 100);

    for (let i = 0; i < 10; i++) {
      let ops = config.ops;
      if (state.operations.length > 0) {
        ops = ops.filter((o) => state.operations.includes(o));
      }
      if (ops.length === 0) ops = config.ops;
      const op = ops[randInt(0, ops.length - 1)];
      const tempConfig = { ...config, ops: [op] };

      if (config.multi && Math.random() < 0.7) {
        generateMultiStepForTable(config, effectiveRange, i);
      } else {
        generateSimpleForTable(tempConfig, effectiveRange, i);
      }
    }

    state.table.submitted = false;
    state.table.correctCount = 0;
  }

  function generateSimpleForTable(config, range, idx) {
    const op = config.ops[0];
    let a, b, answer, question;

    switch (op) {
      case '+': {
        a = randInt(1, range);
        b = randInt(1, Math.max(1, range - a));
        answer = a + b;
        question = a + ' + ' + b;
        break;
      }
      case '-': {
        a = randInt(1, range);
        b = randInt(1, range);
        if (!config.allowNeg && a < b) [a, b] = [b, a];
        answer = a - b;
        question = a + ' − ' + b;
        break;
      }
      case '*': {
        const [minF, maxF] = config.mulRange;
        const fa = randInt(minF, Math.min(maxF, Math.floor(range / minF) || 1));
        const fb = randInt(minF, Math.min(maxF, Math.floor(range / fa) || 1));
        a = fa; b = fb;
        answer = a * b;
        question = a + ' · ' + b;
        break;
      }
      case '/': {
        const [minF, maxF] = config.mulRange;
        b = randInt(Math.max(1, minF), Math.min(maxF, range));
        const maxA = Math.floor(range / b) || 1;
        a = randInt(Math.max(1, minF), Math.min(maxF, maxA));
        answer = a;
        question = (a * b) + ' : ' + b;
        break;
      }
    }

    state.table.questions[idx] = {
      question,
      answer,
      options: generateOptions(answer, config),
      selected: null,
    };
  }

  function generateMultiStepForTable(config, range, idx) {
    const opPool = buildOpPool(config);
    const numOps = (config.level >= 8 && Math.random() < 0.4) ? 3 : 2;
    const [minF, maxF] = config.mulRange;

    for (let attempt = 0; attempt < 40; attempt++) {
      const ops = [];
      for (let i = 0; i < numOps; i++) ops.push(opPool[randInt(0, opPool.length - 1)]);

      const nums = [];
      for (let i = 0; i < numOps + 1; i++) {
        let max = range;
        if ((i < numOps && ops[i] === '*') || (i > 0 && ops[i - 1] === '*')) max = Math.min(range, maxF);
        if (i < numOps && ops[i] === '/') max = Math.min(range, Math.min(maxF, Math.floor(range / 2)));
        if (i > 0 && ops[i - 1] === '/') max = Math.min(range, Math.floor(range / 2));
        nums.push(randInt(1, Math.max(1, max)));
      }

      for (let i = 0; i < numOps; i++) {
        if (ops[i] === '/') {
          nums[i] = nums[i] - (nums[i] % nums[i + 1]);
          if (nums[i] <= 0) nums[i] = nums[i + 1];
        }
      }

      const { result, wrongOrder } = evaluateExpression(nums, ops);
      const limit = state.range >= 1000 ? state.range * 1.5 : state.range;
      if (Math.abs(result) > limit) continue;
      if (new Set(nums).size === 1) continue;

      const question = formatExpression(nums, ops);
      const options = generateMultiOptions(result, wrongOrder, config);
      state.table.questions[idx] = { question, answer: result, options, selected: null };
      return;
    }

    // Fallback: filtered simple task
    let fbOps = config.ops;
    if (state.operations.length > 0) {
      fbOps = fbOps.filter((o) => state.operations.includes(o));
    }
    if (fbOps.length === 0) fbOps = config.ops;
    const fbOp = fbOps[randInt(0, fbOps.length - 1)];
    generateSimpleForTable({ ...config, ops: [fbOp] }, range, idx);
  }

  // ==============================
  //  SINGLE MODE RENDER
  // ==============================
  function renderSingle() {
    renderSingleQuestion();
    renderSingleOptions();
    renderFeedback();
    renderProgress();
    renderLevelBadge();
  }

  function renderSingleQuestion() {
    dom.question.textContent = state.current ? state.current.question + ' = ?' : '';
  }

  function renderSingleOptions() {
    dom.options.innerHTML = '';
    if (!state.current) return;
    state.current.options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn';
      btn.textContent = opt;
      if (state.answered) {
        btn.disabled = true;
        if (opt === state.current.answer) btn.classList.add('correct');
        else if (state.feedback && opt === state.selectedAnswer && opt !== state.current.answer) btn.classList.add('wrong');
      }
      btn.dataset.value = opt;
      dom.options.appendChild(btn);
    });
  }

  // ==============================
  //  TABLE RENDER
  // ==============================
  function renderTable() {
    const config = getLevelConfig(state.level);
    dom.tableTitle.textContent = '10 Aufgaben – Level ' + state.level;

    dom.tableBody.innerHTML = '';
    state.table.questions.forEach((q, i) => {
      const row = document.createElement('div');
      row.className = 'table-row';
      row.dataset.index = i;

      if (state.table.submitted) {
        row.classList.add(q.selected === q.answer ? 'table-row-correct' : 'table-row-wrong');
      }

      const idxEl = document.createElement('span');
      idxEl.className = 'table-index';
      idxEl.textContent = (i + 1) + '.';
      row.appendChild(idxEl);

      const qEl = document.createElement('span');
      qEl.className = 'table-q';
      qEl.textContent = q.question + ' = ?';
      row.appendChild(qEl);

      const optsDiv = document.createElement('div');
      optsDiv.className = 'table-opts';

      q.options.forEach((opt) => {
        const btn = document.createElement('button');
        btn.className = 'table-opt';
        btn.textContent = opt;
        btn.dataset.index = i;
        btn.dataset.value = opt;

        if (state.table.submitted) {
          btn.disabled = true;
          if (opt === q.answer) btn.classList.add('correct');
          else if (opt === q.selected && opt !== q.answer) btn.classList.add('wrong');
        } else if (q.selected === opt) {
          btn.classList.add('selected');
        }

        optsDiv.appendChild(btn);
      });

      row.appendChild(optsDiv);
      dom.tableBody.appendChild(row);
    });

    // Table footer
    if (state.table.submitted) {
      const total = state.table.correctCount;
      if (total === 10) {
        dom.tableFeedback.className = 'correct';
        dom.tableFeedback.textContent = '🎉 Alle 10 richtig!';
        dom.tableActionBtn.textContent = 'Nächste Runde';
      } else {
        dom.tableFeedback.className = 'wrong';
        dom.tableFeedback.textContent = total + ' / 10 richtig – versuche es erneut';
        dom.tableActionBtn.textContent = 'Neuer Versuch';
      }
    } else {
      const answered = state.table.questions.filter((q) => q.selected !== null).length;
      dom.tableFeedback.className = '';
      dom.tableFeedback.textContent = answered + ' / 10 beantwortet';
      dom.tableActionBtn.textContent = 'Alle prüfen';
    }

    renderProgress();
    renderLevelBadge();
  }

  // ==============================
  //  SHARED RENDER
  // ==============================
  function renderFeedback() {
    if (!state.feedback) {
      dom.feedback.textContent = '';
      dom.feedback.className = '';
      return;
    }

    if (state.feedback === 'levelup') {
      dom.feedback.className = 'correct level-up-feedback';
      dom.feedback.textContent = '🎉 Level ' + state.level + ' erreicht!';
      dom.levelBadge.classList.add('level-up');
      createSparkles();
      return;
    }

    dom.feedback.className = state.feedback;
    dom.feedback.textContent = '';
    if (state.feedback === 'correct') {
      dom.feedback.textContent = '✅ Richtig!';
    } else {
      const t = document.createTextNode('❌ Falsch');
      const br = document.createElement('br');
      const hint = document.createElement('span');
      hint.className = 'correct-answer';
      hint.textContent = 'Richtig wäre: ' + state.current.answer;
      dom.feedback.appendChild(t);
      dom.feedback.appendChild(br);
      dom.feedback.appendChild(hint);
    }
  }

  function renderProgress() {
    if (state.mode === 'single') {
      const pct = (state.correctStreak / STREAK_UNLOCK) * 100;
      dom.progressFill.style.width = Math.min(pct, 100) + '%';
      dom.progressText.textContent = state.correctStreak + ' / ' + STREAK_UNLOCK;
    } else {
      const answered = state.table.questions.filter((q) => q.selected !== null).length;
      const pct = (answered / 10) * 100;
      dom.progressFill.style.width = pct + '%';
      dom.progressText.textContent = answered + ' / 10';
    }
  }

  function renderLevelBadge() {
    const config = getLevelConfig(state.level);
    let label = 'Level ' + state.level;
    if (config.multi) label += ' ★';
    dom.levelBadge.textContent = label;
  }

  function renderSettings() {
    // Mode toggle
    const modeBtns = dom.modeToggle.querySelectorAll('.toggle-btn');
    modeBtns.forEach((btn) => btn.classList.toggle('active', btn.dataset.value === state.mode));

    const rangeBtns = dom.rangeToggle.querySelectorAll('.toggle-btn');
    rangeBtns.forEach((btn) => btn.classList.toggle('active', parseInt(btn.dataset.value, 10) === state.range));

    const opBtns = dom.opToggle.querySelectorAll('.toggle-btn');
    opBtns.forEach((btn) => {
      if (btn.dataset.value === 'all') btn.classList.toggle('active', state.operations.length === 0);
      else btn.classList.toggle('active', state.operations.includes(btn.dataset.value));
    });

    dom.levelToggle.innerHTML = '';
    LEVELS.forEach((lvl) => {
      const btn = document.createElement('button');
      btn.className = 'toggle-btn';
      btn.dataset.value = lvl.level;
      let label = '' + lvl.level;
      if (lvl.multi) label += ' ★';
      btn.textContent = label;
      const unlocked = state.unlocked.includes(lvl.level) || state.devMode;
      if (!unlocked) {
        btn.disabled = true;
        btn.textContent = lvl.level + ' 🔒';
      }
      btn.classList.toggle('active', lvl.level === state.level);
      dom.levelToggle.appendChild(btn);
    });

    dom.devBtn.classList.toggle('active', state.devMode);
    dom.devStatus.classList.toggle('visible', state.devMode);
    if (state.devMode) dom.devStatus.textContent = '✅ Dev-Modus aktiv';
  }

  // ==============================
  //  LEVEL-UP EFFECTS
  // ==============================
  function createSparkles() {
    const colors = ['#f59e0b', '#7c3aed', '#10b981', '#ef4444', '#f1f5f9', '#ec4899'];
    for (let i = 0; i < 16; i++) {
      const el = document.createElement('div');
      el.className = 'sparkle';
      const angle = (i / 16) * 360 + Math.random() * 30;
      const dist = 60 + Math.random() * 80;
      el.style.setProperty('--tx', Math.cos(angle * Math.PI / 180) * dist + 'px');
      el.style.setProperty('--ty', Math.sin(angle * Math.PI / 180) * dist + 'px');
      el.style.background = colors[i % colors.length];
      const size = 4 + Math.random() * 5;
      el.style.width = size + 'px';
      el.style.height = size + 'px';
      el.style.left = '50%';
      el.style.top = '50%';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 800);
    }
  }

  // ==============================
  //  TABLE ACTIONS
  // ==============================
  function handleTableOptionClick(e) {
    const btn = e.target.closest('.table-opt');
    if (!btn || btn.disabled) return;

    const idx = parseInt(btn.dataset.index, 10);
    const value = parseInt(btn.dataset.value, 10);

    state.table.questions[idx].selected = value;

    // Remove selected from other options in same row
    const row = btn.closest('.table-row');
    if (row) {
      row.querySelectorAll('.table-opt').forEach((b) => b.classList.remove('selected'));
    }
    btn.classList.add('selected');
    renderProgress();
    dom.tableTitle.textContent = '10 Aufgaben – Level ' + state.level;
    const answered = state.table.questions.filter((q) => q.selected !== null).length;
    dom.tableFeedback.textContent = answered + ' / 10 beantwortet';
  }

  function handleTableAction() {
    if (state.table.submitted) {
      // New round or retry
      if (state.table.correctCount === 10) {
        // Level up advance
        if (state.level < LEVELS.length) {
          state.level++;
          state.correctStreak = 0;
          dom.levelBadge.classList.add('level-up');
          dom.tableFeedback.className = 'correct';
          dom.tableFeedback.textContent = '🎉 Level ' + state.level + ' erreicht!';
          createSparkles();
          state.autoTimer = setTimeout(() => {
            dom.levelBadge.classList.remove('level-up');
            generateTableTask();
            renderTable();
          }, 2000);
          return;
        }
      }
      // Retry (same level)
      generateTableTask();
      renderTable();
      return;
    }

    // Submit
    const allAnswered = state.table.questions.every((q) => q.selected !== null);
    if (!allAnswered) return;

    let correct = 0;
    state.table.questions.forEach((q) => {
      if (q.selected === q.answer) correct++;
    });

    state.table.submitted = true;
    state.table.correctCount = correct;

    if (correct === 10) {
      // Level unlock
      if (state.level < LEVELS.length) {
        const nextLevel = state.level + 1;
        if (!state.unlocked.includes(nextLevel)) {
          state.unlocked.push(nextLevel);
          state.unlocked.sort((a, b) => a - b);
          renderSettings();
        }
      }
    }

    renderTable();

    // Auto-advance after perfect round
    if (correct === 10 && state.isAutoAdvance) {
      state.autoTimer = setTimeout(() => {
        // Level up + new round
        if (state.level < LEVELS.length) {
          state.level++;
          state.correctStreak = 0;
          dom.levelBadge.classList.add('level-up');
          dom.tableFeedback.className = 'correct';
          dom.tableFeedback.textContent = '🎉 Level ' + state.level + ' erreicht!';
          createSparkles();
          setTimeout(() => {
            dom.levelBadge.classList.remove('level-up');
            generateTableTask();
            renderTable();
          }, 2000);
        } else {
          generateTableTask();
          renderTable();
        }
      }, 2000);
    }
  }

  // ==============================
  //  UI ACTIONS (Single)
  // ==============================
  function handleOptionClick(e) {
    const btn = e.target.closest('.option-btn');
    if (!btn || state.answered) return;

    const selected = parseInt(btn.dataset.value, 10);
    const correct = state.current.answer;

    state.answered = true;
    state.selectedAnswer = selected;

    if (selected === correct) {
      state.correctStreak++;

      if (state.correctStreak >= STREAK_UNLOCK && state.level < LEVELS.length) {
        const nextLevel = state.level + 1;
        if (!state.unlocked.includes(nextLevel)) {
          state.unlocked.push(nextLevel);
          state.unlocked.sort((a, b) => a - b);
          renderSettings();
        }
        state.level = nextLevel;
        state.correctStreak = 0;
        state.feedback = 'levelup';
      } else {
        state.feedback = 'correct';
      }
    } else {
      state.feedback = 'wrong';
      state.correctStreak = 0;
    }

    renderSingle();

    if (state.feedback === 'levelup') {
      state.autoTimer = setTimeout(showNextTask, 2000);
    } else if (state.isAutoAdvance) {
      state.autoTimer = setTimeout(showNextTask, 2000);
    } else {
      dom.nextBtn.classList.add('visible');
    }
  }

  function toggleSettings() {
    const willOpen = !dom.settingsOverlay.classList.contains('open');
    if (willOpen) {
      dom.settingsOverlay.classList.add('open');
      renderSettings();
    } else {
      closeSettings();
    }
  }

  function closeSettings() {
    dom.settingsOverlay.classList.remove('open');
    showNextTask();
  }

  function setMode(mode) {
    state.mode = mode;
    switchMode(mode);
    renderSettings();
  }

  function setOperation(op) {
    if (op === 'all') {
      state.operations = [];
    } else {
      const idx = state.operations.indexOf(op);
      if (idx >= 0) state.operations.splice(idx, 1);
      else state.operations.push(op);
    }
    renderSettings();
  }

  function setRange(range) {
    state.range = parseInt(range, 10);
    renderSettings();
  }

  function setLevel(level) {
    const lvl = parseInt(level, 10);
    if (!state.unlocked.includes(lvl) && !state.devMode) return;
    state.level = lvl;
    state.correctStreak = 0;
    renderSettings();
  }

  function toggleAutoAdvance() {
    state.isAutoAdvance = !state.isAutoAdvance;
    dom.toggleSwitch.setAttribute('aria-checked', state.isAutoAdvance);
  }

  function toggleDevMode() {
    if (state.devMode) {
      state.devMode = false;
      dom.devStatus.textContent = '';
      dom.devStatus.classList.remove('visible');
      dom.devBtn.classList.remove('active');
      renderSettings();
      return;
    }

    const pin = prompt('Entwickler-PIN eingeben:');
    if (pin === '0000') {
      state.devMode = true;
      dom.devStatus.textContent = '✅ Dev-Modus aktiv';
      dom.devStatus.classList.add('visible');
      dom.devBtn.classList.add('active');
      renderSettings();
    } else if (pin !== null) {
      alert('❌ Falsche PIN');
    }
  }

  // ==============================
  //  STORAGE
  // ==============================
  function saveState() {
    // nicht mehr verwendet
  }

  function loadState() {
    // nicht mehr verwendet
  }

  // ==============================
  //  EVENTS
  // ==============================
  function bindEvents() {
    dom.options.addEventListener('click', handleOptionClick);
    dom.nextBtn.addEventListener('click', showNextTask);

    // Table
    dom.tableBody.addEventListener('click', handleTableOptionClick);
    dom.tableActionBtn.addEventListener('click', handleTableAction);

    dom.settingsBtn.addEventListener('click', toggleSettings);
    dom.settingsOverlay.addEventListener('click', (e) => {
      if (e.target === dom.settingsOverlay) closeSettings();
    });
    dom.settingsClose.addEventListener('click', closeSettings);

    dom.modeToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.toggle-btn');
      if (btn) setMode(btn.dataset.value);
    });

    dom.rangeToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.toggle-btn');
      if (btn) setRange(btn.dataset.value);
    });

    dom.opToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.toggle-btn');
      if (btn) setOperation(btn.dataset.value);
    });

    dom.levelToggle.addEventListener('click', (e) => {
      const btn = e.target.closest('.toggle-btn');
      if (btn && !btn.disabled) setLevel(btn.dataset.value);
    });

    dom.devBtn.addEventListener('click', toggleDevMode);

    dom.toggleSwitch.addEventListener('click', toggleAutoAdvance);
    dom.toggleSwitch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleAutoAdvance();
      }
    });
  }

  // ==============================
  //  INIT
  // ==============================
  function init() {
    // Alte localStorage-Daten bereinigen
    try {
      localStorage.removeItem('kopfrechner_unlocked');
      localStorage.removeItem('kopfrechner');
    } catch { /* ignorieren */ }

    switchMode('single');
    generateTask();
    renderSingle();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
