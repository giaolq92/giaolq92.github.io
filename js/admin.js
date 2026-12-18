(function () {
  'use strict';

  const cfg = window.SITE_ANALYTICS_CONFIG;
  if (!cfg || !cfg.supabaseUrl || !cfg.publishableKey) return;

  const SESSION_KEY = 'site_admin_supabase_session';
  const PAGE_SIZE = 25;
  const VN_TZ = 'Asia/Ho_Chi_Minh';

  const root = document.documentElement;
  const themeBtn = document.getElementById('adminThemeBtn');
  const loginView = document.getElementById('loginView');
  const dashboardView = document.getElementById('dashboardView');
  const loginForm = document.getElementById('loginForm');
  const loginEmail = document.getElementById('loginEmail');
  const loginPassword = document.getElementById('loginPassword');
  const rememberSession = document.getElementById('rememberSession');
  const loginSubmitBtn = document.getElementById('loginSubmitBtn');
  const loginError = document.getElementById('loginError');

  const dashStatusBanner = document.getElementById('dashStatusBanner');
  const lastUpdatedText = document.getElementById('lastUpdatedText');
  const signedInEmail = document.getElementById('signedInEmail');
  const toggleIgnoreBtn = document.getElementById('toggleIgnoreBtn');
  const refreshBtn = document.getElementById('refreshBtn');
  const logoutBtn = document.getElementById('logoutBtn');

  const kpiViews = document.getElementById('kpiViews');
  const kpiViewsSub = document.getElementById('kpiViewsSub');
  const kpiVisitors = document.getElementById('kpiVisitors');
  const kpiSessions = document.getElementById('kpiSessions');
  const kpiContacts = document.getElementById('kpiContacts');
  const kpiRate = document.getElementById('kpiRate');
  const kpiToday = document.getElementById('kpiToday');
  const kpiTodaySub = document.getElementById('kpiTodaySub');

  const dailyChartWrap = document.getElementById('dailyChartWrap');
  const sourceList = document.getElementById('sourceList');
  const contactList = document.getElementById('contactList');
  const deviceList = document.getElementById('deviceList');
  const hourlyChartWrap = document.getElementById('hourlyChartWrap');

  const eventTypeFilter = document.getElementById('eventTypeFilter');
  const logSearchInput = document.getElementById('logSearchInput');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');
  const selectAllRows = document.getElementById('selectAllRows');
  const logTableBody = document.getElementById('logTableBody');
  const logCountText = document.getElementById('logCountText');
  const pageInfoText = document.getElementById('pageInfoText');
  const prevPageBtn = document.getElementById('prevPageBtn');
  const nextPageBtn = document.getElementById('nextPageBtn');

  const passwordModal = document.getElementById('passwordModal');
  const openPasswordModalBtn = document.getElementById('openPasswordModalBtn');
  const closePasswordModalBtn = document.getElementById('closePasswordModalBtn');
  const cancelPasswordBtn = document.getElementById('cancelPasswordBtn');
  const passwordForm = document.getElementById('passwordForm');
  const newPasswordInput = document.getElementById('newPasswordInput');
  const confirmPasswordInput = document.getElementById('confirmPasswordInput');
  const savePasswordBtn = document.getElementById('savePasswordBtn');
  const passwordMsg = document.getElementById('passwordMsg');

  let session = null;
  let currentRange = '30d';
  let allEvents = [];
  let filteredLogEvents = [];
  let currentPage = 1;
  const selectedIds = new Set();

  // 1. Theme toggle đồng bộ với trang chính
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      const nextDark = root.dataset.theme !== 'dark';
      if (nextDark) {
        root.dataset.theme = 'dark';
      } else {
        delete root.dataset.theme;
      }
      try {
        localStorage.setItem('theme', nextDark ? 'dark' : 'light');
      } catch (e) {}
    });
  }

  // 2. Nút "Không tính lượt truy cập từ máy này"
  function syncIgnoreButton() {
    if (!toggleIgnoreBtn) return;
    let ignored = false;
    try {
      ignored = localStorage.getItem(cfg.ignoreKey) === '1';
    } catch (e) {}
    toggleIgnoreBtn.setAttribute('aria-pressed', String(ignored));
    toggleIgnoreBtn.classList.toggle('btn-ignore-on', ignored);
    toggleIgnoreBtn.textContent = ignored
      ? '✓ Đang bỏ qua lượt từ máy này'
      : 'Bỏ qua lượt từ máy này';
  }

  if (toggleIgnoreBtn) {
    syncIgnoreButton();
    toggleIgnoreBtn.addEventListener('click', function () {
      try {
        const next = localStorage.getItem(cfg.ignoreKey) !== '1';
        if (next) {
          localStorage.setItem(cfg.ignoreKey, '1');
        } else {
          localStorage.removeItem(cfg.ignoreKey);
        }
        syncIgnoreButton();
        showBanner(
          next
            ? 'Đã bật: các lần bạn tự mở web trên trình duyệt này sẽ không bị tính vào thống kê.'
            : 'Đã tắt: trình duyệt này sẽ được tính lại như khách bình thường.',
          'ok'
        );
      } catch (e) {}
    });
  }

  // 3. Tiện ích định dạng & chống XSS
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(n) {
    return Number(n || 0).toLocaleString('en-US');
  }

  function toVnParts(isoStr) {
    const d = new Date(isoStr);
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: VN_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    const parts = {};
    fmt.formatToParts(d).forEach(function (p) {
      parts[p.type] = p.value;
    });
    return {
      dateKey: parts.year + '-' + parts.month + '-' + parts.day,
      shortDate: parts.day + '/' + parts.month,
      full: parts.day + '/' + parts.month + '/' + parts.year + ' ' + parts.hour + ':' + parts.minute,
      hour: Number(parts.hour === '24' ? 0 : parts.hour)
    };
  }

  function getTodayVnKey() {
    return toVnParts(new Date().toISOString()).dateKey;
  }

  function getDateKeyDaysAgo(daysAgo) {
    const ms = Date.now() - daysAgo * 86400000;
    return toVnParts(new Date(ms).toISOString()).dateKey;
  }

  function getRangeStartIso(range) {
    if (range === 'all') return null;
    if (range === 'today') {
      return getTodayVnKey() + 'T00:00:00+07:00';
    }
    const map = { '7d': 6, '30d': 29, '90d': 89 };
    const days = map[range] || 29;
    return getDateKeyDaysAgo(days) + 'T00:00:00+07:00';
  }

  function showBanner(msg, type) {
    if (!dashStatusBanner) return;
    if (!msg) {
      dashStatusBanner.className = 'status-banner hidden';
      dashStatusBanner.textContent = '';
      return;
    }
    dashStatusBanner.className = 'status-banner ' + (type || '');
    dashStatusBanner.textContent = msg;
  }

  // 4. Quản lý phiên Supabase Auth
  function loadStoredSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.access_token ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(nextSession, persist) {
    session = nextSession;
    try {
      localStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(SESSION_KEY);
      if (nextSession) {
        const storage = persist ? localStorage : sessionStorage;
        storage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      }
    } catch (e) {}
  }

  function clearSession() {
    saveSession(null, false);
  }

  async function refreshAccessToken() {
    if (!session || !session.refresh_token) return false;
    const wasLocal = Boolean(localStorage.getItem(SESSION_KEY));
    const res = await fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: {
        apikey: cfg.publishableKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (!data || !data.access_token) return false;
    saveSession(
      {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + (data.expires_in || 3600) * 1000,
        user: data.user || session.user
      },
      wasLocal
    );
    return true;
  }

  async function authFetch(path, options) {
    if (session && session.expires_at && Date.now() > session.expires_at - 60000) {
      await refreshAccessToken();
    }
    const opts = Object.assign({}, options || {});
    opts.headers = Object.assign(
      {
        apikey: cfg.publishableKey,
        Authorization: 'Bearer ' + (session ? session.access_token : '')
      },
      opts.headers || {}
    );
    let res = await fetch(cfg.supabaseUrl + path, opts);
    if (res.status === 401 && session && session.refresh_token) {
      const ok = await refreshAccessToken();
      if (ok) {
        opts.headers.Authorization = 'Bearer ' + session.access_token;
        res = await fetch(cfg.supabaseUrl + path, opts);
      }
    }
    return res;
  }

  async function verifyAdminAccess() {
    const res = await authFetch('/rest/v1/admin_users?select=user_id&limit=1', { method: 'GET' });
    if (!res.ok) return false;
    const rows = await res.json();
    return Array.isArray(rows) && rows.length > 0;
  }

  // 5. Đăng nhập & Đăng xuất
  if (loginForm) {
    loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      loginError.textContent = '';
      loginSubmitBtn.disabled = true;
      loginSubmitBtn.textContent = 'Đang kiểm tra...';

      try {
        const res = await fetch(cfg.supabaseUrl + '/auth/v1/token?grant_type=password', {
          method: 'POST',
          headers: {
            apikey: cfg.publishableKey,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            email: loginEmail.value.trim(),
            password: loginPassword.value
          })
        });

        const data = await res.json().catch(function () { return {}; });
        if (!res.ok || !data.access_token) {
          loginError.textContent = 'Email hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.';
          return;
        }

        saveSession(
          {
            access_token: data.access_token,
            refresh_token: data.refresh_token,
            expires_at: Date.now() + (data.expires_in || 3600) * 1000,
            user: data.user || { email: loginEmail.value.trim() }
          },
          Boolean(rememberSession && rememberSession.checked)
        );

        const isAdmin = await verifyAdminAccess();
        if (!isAdmin) {
          clearSession();
          loginError.textContent = 'Tài khoản này không có quyền xem thống kê quản trị.';
          return;
        }

        loginPassword.value = '';
        enterDashboard();
      } catch (err) {
        loginError.textContent = 'Không thể kết nối tới máy chủ thống kê. Hãy thử lại sau ít giây.';
      } finally {
        loginSubmitBtn.disabled = false;
        loginSubmitBtn.textContent = 'Đăng nhập';
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener('click', async function () {
      try {
        if (session && session.access_token) {
          await authFetch('/auth/v1/logout', { method: 'POST' });
        }
      } catch (e) {}
      clearSession();
      allEvents = [];
      selectedIds.clear();
      dashboardView.classList.add('hidden');
      loginView.classList.remove('hidden');
      showBanner('');
    });
  }

  // 6. Tải dữ liệu thống kê (phân trang tự động nếu > 1000 dòng)
  async function fetchAllEvents(range) {
    const startIso = getRangeStartIso(range);
    const batchSize = 1000;
    const maxRows = 10000;
    let offset = 0;
    let collected = [];

    while (offset < maxRows) {
      let query =
        '/rest/v1/analytics_events?select=id,created_at,event_type,path,visitor_id,session_id,referrer_host,utm_source,device_type,browser,os,screen_size,timezone,meta&order=created_at.desc&limit=' +
        batchSize +
        '&offset=' +
        offset;
      if (startIso) {
        query += '&created_at=gte.' + encodeURIComponent(startIso);
      }

      const res = await authFetch(query, { method: 'GET' });
      if (res.status === 401 || res.status === 403) {
        throw new Error('AUTH_EXPIRED');
      }
      if (!res.ok) {
        throw new Error('FETCH_FAILED');
      }
      const chunk = await res.json();
      if (!Array.isArray(chunk) || chunk.length === 0) break;
      collected = collected.concat(chunk);
      if (chunk.length < batchSize) break;
      offset += batchSize;
    }

    return collected;
  }

  async function loadDashboardData() {
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = 'Đang tải...';
    }
    showBanner('');
    try {
      allEvents = await fetchAllEvents(currentRange);
      selectedIds.clear();
      currentPage = 1;
      renderAll();
      if (lastUpdatedText) {
        lastUpdatedText.textContent =
          'Cập nhật lúc ' + toVnParts(new Date().toISOString()).full + ' · ' + formatNumber(allEvents.length) + ' sự kiện trong kỳ';
      }
    } catch (err) {
      if (err && err.message === 'AUTH_EXPIRED') {
        clearSession();
        dashboardView.classList.add('hidden');
        loginView.classList.remove('hidden');
        loginError.textContent = 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      } else {
        showBanner('Không tải được dữ liệu từ Supabase. Hãy bấm Làm mới để thử lại.', 'error');
      }
    } finally {
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = 'Làm mới';
      }
    }
  }

  // 7. Phân loại nguồn & nhãn sự kiện thân thiện
  function classifySource(ev) {
    const utm = (ev.utm_source || '').trim().toLowerCase();
    const ref = (ev.referrer_host || '').trim().toLowerCase();
    const browser = (ev.browser || '').toLowerCase();
    const raw = utm || ref;

    if (!raw) {
      if (browser === 'zalo') return 'Zalo (trình duyệt trong app)';
      if (browser === 'facebook') return 'Facebook (trình duyệt trong app)';
      return 'Truy cập trực tiếp';
    }
    if (raw.includes('zalo')) return 'Zalo';
    if (raw.includes('facebook') || raw === 'fb' || raw === 'fb.com' || raw.includes('messenger')) return 'Facebook / Messenger';
    if (raw.includes('google')) return 'Google';
    if (raw.includes('linkedin') || raw === 'lnkd.in') return 'LinkedIn';
    if (raw.includes('github')) return 'GitHub';
    if (raw.includes('youtube') || raw === 'youtu.be') return 'YouTube';
    if (raw.includes('tiktok')) return 'TikTok';
    if (raw.includes('bing') || raw.includes('duckduckgo')) return 'Tìm kiếm khác';
    return utm ? 'UTM: ' + ev.utm_source : ev.referrer_host;
  }

  function eventLabel(type) {
    const labels = {
      page_view: 'Xem trang',
      contact_click: 'Bấm liên hệ',
      contact_copy: 'Sao chép liên hệ',
      generate_lead: 'Gửi form liên hệ',
      theme_toggle: 'Đổi Sáng / Tối'
    };
    return labels[type] || type;
  }

  function eventBadgeClass(type) {
    if (type === 'generate_lead') return 'badge-ev lead';
    if (type === 'contact_click' || type === 'contact_copy') return 'badge-ev contact';
    if (type === 'theme_toggle') return 'badge-ev muted';
    return 'badge-ev';
  }

  function channelLabel(ch) {
    const map = {
      zalo: 'Zalo',
      phone: 'Điện thoại',
      email: 'Email',
      facebook: 'Facebook',
      zalo_copy: 'Form → Sao chép gửi Zalo',
      email_mailto: 'Form → Mở ứng dụng Email'
    };
    return map[ch] || ch || 'Khác';
  }

  function formatEventDetail(ev) {
    const m = ev.meta && typeof ev.meta === 'object' ? ev.meta : {};
    if (ev.event_type === 'page_view') return ev.path || '/';
    if (ev.event_type === 'contact_click') {
      return channelLabel(m.channel) + (m.location ? ' (' + m.location + ')' : '');
    }
    if (ev.event_type === 'contact_copy') {
      return 'Chép ' + channelLabel(m.channel);
    }
    if (ev.event_type === 'generate_lead') {
      return channelLabel(m.method) + (m.topic ? ' · ' + m.topic : '');
    }
    if (ev.event_type === 'theme_toggle') {
      return m.theme === 'dark' ? 'Giao diện Tối' : 'Giao diện Sáng';
    }
    return '';
  }

  function deviceLabel(dev) {
    if (dev === 'mobile') return 'Điện thoại';
    if (dev === 'tablet') return 'Máy tính bảng';
    return 'Máy tính';
  }

  // 8. Render toàn bộ báo cáo
  function renderAll() {
    const pageViews = allEvents.filter(function (e) { return e.event_type === 'page_view'; });
    const contactEvents = allEvents.filter(function (e) {
      return e.event_type === 'contact_click' || e.event_type === 'contact_copy' || e.event_type === 'generate_lead';
    });

    const uniqueVisitors = new Set(pageViews.map(function (e) { return e.visitor_id; }));
    const uniqueSessions = new Set(pageViews.map(function (e) { return e.session_id; }));
    const contactVisitors = new Set(contactEvents.map(function (e) { return e.visitor_id; }));

    const todayKey = getTodayVnKey();
    const todayViews = pageViews.filter(function (e) { return toVnParts(e.created_at).dateKey === todayKey; });
    const todayVisitors = new Set(todayViews.map(function (e) { return e.visitor_id; }));

    const rate = uniqueVisitors.size > 0
      ? ((contactVisitors.size / uniqueVisitors.size) * 100).toFixed(1)
      : '0.0';

    kpiViews.textContent = formatNumber(pageViews.length);
    kpiViewsSub.textContent = rangeDisplayName(currentRange);
    kpiVisitors.textContent = formatNumber(uniqueVisitors.size);
    kpiSessions.textContent = formatNumber(uniqueSessions.size);
    kpiContacts.textContent = formatNumber(contactEvents.length);
    kpiRate.textContent = rate + '%';
    kpiToday.textContent = formatNumber(todayViews.length);
    kpiTodaySub.textContent = formatNumber(todayVisitors.size) + ' khách riêng biệt';

    renderDailyChart(pageViews);
    renderSources(pageViews);
    renderContacts(contactEvents);
    renderDevices(pageViews);
    renderHourly(pageViews);
    applyLogFilters();
  }

  function rangeDisplayName(range) {
    const names = {
      today: 'Trong ngày hôm nay',
      '7d': '7 ngày gần nhất',
      '30d': '30 ngày gần nhất',
      '90d': '90 ngày gần nhất',
      all: 'Toàn thời gian'
    };
    return names[range] || '';
  }

  function renderDailyChart(pageViews) {
    if (!dailyChartWrap) return;
    const byDay = new Map();
    pageViews.forEach(function (ev) {
      const p = toVnParts(ev.created_at);
      if (!byDay.has(p.dateKey)) {
        byDay.set(p.dateKey, { key: p.dateKey, label: p.shortDate, views: 0, visitors: new Set() });
      }
      const bucket = byDay.get(p.dateKey);
      bucket.views += 1;
      bucket.visitors.add(ev.visitor_id);
    });

    const days = [];
    if (currentRange === '7d' || currentRange === '30d' || currentRange === 'today') {
      const count = currentRange === 'today' ? 1 : currentRange === '7d' ? 7 : 30;
      for (let i = count - 1; i >= 0; i--) {
        const key = getDateKeyDaysAgo(i);
        const existing = byDay.get(key);
        days.push({
          key: key,
          label: key.slice(8, 10) + '/' + key.slice(5, 7),
          views: existing ? existing.views : 0,
          visitors: existing ? existing.visitors.size : 0
        });
      }
    } else {
      Array.from(byDay.keys()).sort().forEach(function (k) {
        const b = byDay.get(k);
        days.push({ key: k, label: b.label, views: b.views, visitors: b.visitors.size });
      });
    }

    if (days.length === 0 || pageViews.length === 0) {
      dailyChartWrap.innerHTML = '<div class="empty-state">Chưa có lượt truy cập nào trong khoảng thời gian này.</div>';
      return;
    }

    const maxVal = Math.max(
      1,
      days.reduce(function (m, d) { return Math.max(m, d.views); }, 0)
    );
    const width = Math.max(600, days.length * 26);
    const height = 225;
    const padL = 38;
    const padR = 16;
    const padT = 18;
    const padB = 34;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const step = plotW / days.length;
    const barW = Math.max(5, Math.min(20, step * 0.42));

    const tickValues = [];
    if (maxVal <= 4) {
      for (let v = 0; v <= maxVal; v++) tickValues.push(v);
    } else {
      const stepVal = Math.ceil(maxVal / 4);
      for (let i = 0; i <= 4; i++) tickValues.push(stepVal * i);
    }
    const yMax = tickValues[tickValues.length - 1] || 1;

    const gridLines = tickValues.map(function (val) {
      const y = padT + plotH * (1 - val / yMax);
      return (
        '<line x1="' + padL + '" y1="' + y.toFixed(1) + '" x2="' + (width - padR) + '" y2="' + y.toFixed(1) + '" stroke="var(--line)" stroke-dasharray="3 3" />' +
        '<text x="' + (padL - 8) + '" y="' + (y + 4).toFixed(1) + '" text-anchor="end" fill="var(--faint)" font-size="11" font-family="var(--font-mono)">' + val + '</text>'
      );
    }).join('');

    const labelEvery = days.length > 20 ? Math.ceil(days.length / 10) : 1;
    const bars = days.map(function (d, idx) {
      const cx = padL + idx * step + step / 2;
      const hViews = (d.views / yMax) * plotH;
      const hVis = (d.visitors / yMax) * plotH;
      const yViews = padT + plotH - hViews;
      const yVis = padT + plotH - hVis;
      const showLbl = idx % labelEvery === 0 || idx === days.length - 1;

      return (
        '<g class="day-bar-group" data-idx="' + idx + '" style="cursor:pointer">' +
          '<rect x="' + (cx - step / 2).toFixed(1) + '" y="' + padT + '" width="' + step.toFixed(1) + '" height="' + plotH + '" fill="transparent" />' +
          '<rect x="' + (cx - barW - 1).toFixed(1) + '" y="' + yViews.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(d.views > 0 ? 2 : 0, hViews).toFixed(1) + '" rx="3" fill="var(--accent)" />' +
          '<rect x="' + (cx + 1).toFixed(1) + '" y="' + yVis.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(d.visitors > 0 ? 2 : 0, hVis).toFixed(1) + '" rx="3" fill="var(--warm)" />' +
          (showLbl
            ? '<text x="' + cx.toFixed(1) + '" y="' + (height - 10) + '" text-anchor="middle" fill="var(--faint)" font-size="11" font-family="var(--font-mono)">' + escapeHtml(d.label) + '</text>'
            : '') +
        '</g>'
      );
    }).join('');

    dailyChartWrap.innerHTML =
      '<div class="chart-tooltip hidden" id="chartTooltip"></div>' +
      '<svg class="chart-svg" viewBox="0 0 ' + width + ' ' + height + '" preserveAspectRatio="none" role="img" aria-label="Biểu đồ lượt xem và khách truy cập theo ngày">' +
      gridLines + bars + '</svg>';

    const tooltip = document.getElementById('chartTooltip');
    dailyChartWrap.querySelectorAll('.day-bar-group').forEach(function (g) {
      g.addEventListener('mouseenter', function () {
        const d = days[Number(g.getAttribute('data-idx'))];
        if (!d || !tooltip) return;
        tooltip.innerHTML =
          '<strong>' + escapeHtml(d.key.split('-').reverse().join('/')) + '</strong><br>' +
          'Lượt xem: <strong>' + formatNumber(d.views) + '</strong><br>' +
          'Khách riêng biệt: <strong>' + formatNumber(d.visitors) + '</strong>';
        tooltip.classList.remove('hidden');
      });
      g.addEventListener('mousemove', function (e) {
        if (!tooltip) return;
        const rect = dailyChartWrap.getBoundingClientRect();
        tooltip.style.left = Math.max(70, Math.min(rect.width - 70, e.clientX - rect.left)) + 'px';
        tooltip.style.top = Math.max(46, e.clientY - rect.top) + 'px';
      });
      g.addEventListener('mouseleave', function () {
        if (tooltip) tooltip.classList.add('hidden');
      });
    });
  }

  function renderBarRows(countsMap, total, fillClass, limit) {
    const entries = Array.from(countsMap.entries())
      .sort(function (a, b) { return b[1] - a[1]; })
      .slice(0, limit || 8);

    if (entries.length === 0) {
      return '<div class="empty-state">Chưa có dữ liệu trong kỳ này.</div>';
    }
    const maxVal = entries[0][1] || 1;
    return entries.map(function (item) {
      const pct = total > 0 ? ((item[1] / total) * 100).toFixed(1) : '0.0';
      const w = Math.max(4, Math.round((item[1] / maxVal) * 100));
      return (
        '<div class="bar-row">' +
          '<div class="bar-meta">' +
            '<span class="bar-name" title="' + escapeHtml(item[0]) + '">' + escapeHtml(item[0]) + '</span>' +
            '<span class="bar-num">' + formatNumber(item[1]) + ' (' + pct + '%)</span>' +
          '</div>' +
          '<div class="bar-track"><div class="bar-fill ' + (fillClass || '') + '" style="width:' + w + '%"></div></div>' +
        '</div>'
      );
    }).join('');
  }

  function countBy(items, fn) {
    const map = new Map();
    items.forEach(function (item) {
      const k = fn(item);
      if (!k) return;
      map.set(k, (map.get(k) || 0) + 1);
    });
    return map;
  }

  function renderSources(pageViews) {
    if (!sourceList) return;
    const map = countBy(pageViews, classifySource);
    sourceList.innerHTML = renderBarRows(map, pageViews.length, '', 8);
  }

  function renderContacts(contactEvents) {
    if (!contactList) return;
    if (contactEvents.length === 0) {
      contactList.innerHTML = '<div class="empty-state">Chưa có lượt bấm liên hệ nào trong kỳ này.</div>';
      return;
    }

    const byAction = countBy(contactEvents, function (ev) {
      const m = ev.meta && typeof ev.meta === 'object' ? ev.meta : {};
      if (ev.event_type === 'contact_click') return 'Bấm mở ' + channelLabel(m.channel);
      if (ev.event_type === 'contact_copy') return 'Sao chép ' + channelLabel(m.channel);
      if (ev.event_type === 'generate_lead') return channelLabel(m.method);
      return eventLabel(ev.event_type);
    });

    const leads = contactEvents.filter(function (e) { return e.event_type === 'generate_lead'; });
    const byTopic = countBy(leads, function (ev) {
      return ev.meta && ev.meta.topic ? String(ev.meta.topic) : '';
    });

    let html = '<div class="bar-group-title">Theo kênh / hành động</div>' +
      renderBarRows(byAction, contactEvents.length, 'warm', 8);

    if (byTopic.size > 0) {
      html += '<div class="bar-group-title">Nhóm bài toán khách chọn ở form</div>' +
        renderBarRows(byTopic, leads.length, 'ok', 6);
    }
    contactList.innerHTML = html;
  }

  function renderDevices(pageViews) {
    if (!deviceList) return;
    if (pageViews.length === 0) {
      deviceList.innerHTML = '<div class="empty-state">Chưa có dữ liệu thiết bị.</div>';
      return;
    }
    const byDevice = countBy(pageViews, function (e) { return deviceLabel(e.device_type); });
    const byBrowser = countBy(pageViews, function (e) { return e.browser || 'Khác'; });
    const byOS = countBy(pageViews, function (e) { return e.os || 'Khác'; });

    deviceList.innerHTML =
      '<div class="bar-group-title">Loại thiết bị</div>' +
      renderBarRows(byDevice, pageViews.length, '', 4) +
      '<div class="bar-group-title">Trình duyệt</div>' +
      renderBarRows(byBrowser, pageViews.length, 'ok', 5) +
      '<div class="bar-group-title">Hệ điều hành</div>' +
      renderBarRows(byOS, pageViews.length, 'warm', 5);
  }

  function renderHourly(pageViews) {
    if (!hourlyChartWrap) return;
    if (pageViews.length === 0) {
      hourlyChartWrap.innerHTML = '<div class="empty-state">Chưa có dữ liệu theo khung giờ.</div>';
      return;
    }
    const hours = new Array(24).fill(0);
    pageViews.forEach(function (ev) {
      const h = toVnParts(ev.created_at).hour;
      if (h >= 0 && h < 24) hours[h] += 1;
    });
    const maxH = Math.max(1, Math.max.apply(null, hours));

    hourlyChartWrap.innerHTML =
      '<div class="hourly-grid">' +
      hours.map(function (count, h) {
        const pct = count > 0 ? Math.max(6, Math.round((count / maxH) * 100)) : 2;
        const lbl = h % 3 === 0 ? h + 'h' : '&nbsp;';
        return (
          '<div class="hour-col" title="' + h + ':00 – ' + h + ':59 · ' + formatNumber(count) + ' lượt xem">' +
            '<div class="hour-bar" style="height:' + pct + '%;opacity:' + (count > 0 ? '0.9' : '0.18') + '"></div>' +
            '<span class="hour-lbl">' + lbl + '</span>' +
          '</div>'
        );
      }).join('') +
      '</div>';
  }

  // 9. Nhật ký sự kiện, lọc, phân trang, xuất CSV & xóa dữ liệu thử
  function applyLogFilters() {
    const typeVal = eventTypeFilter ? eventTypeFilter.value : 'all';
    const q = (logSearchInput ? logSearchInput.value : '').trim().toLowerCase();

    filteredLogEvents = allEvents.filter(function (ev) {
      if (typeVal !== 'all' && ev.event_type !== typeVal) return false;
      if (!q) return true;
      const hay = [
        eventLabel(ev.event_type),
        formatEventDetail(ev),
        classifySource(ev),
        deviceLabel(ev.device_type),
        ev.browser || '',
        ev.os || '',
        ev.visitor_id || ''
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });

    currentPage = 1;
    renderLogTable();
  }

  function syncDeleteButton() {
    if (!deleteSelectedBtn) return;
    if (selectedIds.size > 0) {
      deleteSelectedBtn.classList.remove('hidden');
      deleteSelectedBtn.textContent = 'Xóa đã chọn (' + selectedIds.size + ')';
    } else {
      deleteSelectedBtn.classList.add('hidden');
    }
  }

  function renderLogTable() {
    if (!logTableBody) return;
    const total = filteredLogEvents.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    const start = (currentPage - 1) * PAGE_SIZE;
    const slice = filteredLogEvents.slice(start, start + PAGE_SIZE);

    if (logCountText) {
      logCountText.textContent = formatNumber(total) + ' bản ghi khớp bộ lọc';
    }
    if (pageInfoText) {
      pageInfoText.textContent = total > 0
        ? 'Trang ' + currentPage + ' / ' + totalPages + ' (hiển thị ' + (start + 1) + '–' + (start + slice.length) + ')'
        : 'Không có bản ghi nào';
    }
    if (prevPageBtn) prevPageBtn.disabled = currentPage <= 1;
    if (nextPageBtn) nextPageBtn.disabled = currentPage >= totalPages;

    if (slice.length === 0) {
      logTableBody.innerHTML = '<tr><td colspan="7"><div class="empty-state">Chưa có sự kiện nào phù hợp bộ lọc.</div></td></tr>';
      if (selectAllRows) selectAllRows.checked = false;
      syncDeleteButton();
      return;
    }

    logTableBody.innerHTML = slice.map(function (ev) {
      const checked = selectedIds.has(ev.id) ? ' checked' : '';
      const shortVisitor = (ev.visitor_id || '').slice(0, 10);
      return (
        '<tr>' +
          '<td class="col-check"><input class="row-check" type="checkbox" data-id="' + ev.id + '"' + checked + '></td>' +
          '<td class="mono">' + escapeHtml(toVnParts(ev.created_at).full) + '</td>' +
          '<td><span class="' + eventBadgeClass(ev.event_type) + '">' + escapeHtml(eventLabel(ev.event_type)) + '</span></td>' +
          '<td>' + escapeHtml(formatEventDetail(ev)) + '</td>' +
          '<td>' + escapeHtml(classifySource(ev)) + '</td>' +
          '<td>' + escapeHtml(deviceLabel(ev.device_type) + ' · ' + (ev.browser || 'Khác') + ' (' + (ev.os || 'Khác') + ')') + '</td>' +
          '<td class="mono" title="' + escapeHtml(ev.visitor_id) + '">' + escapeHtml(shortVisitor) + '</td>' +
        '</tr>'
      );
    }).join('');

    logTableBody.querySelectorAll('.row-check').forEach(function (cb) {
      cb.addEventListener('change', function () {
        const id = Number(cb.getAttribute('data-id'));
        if (cb.checked) selectedIds.add(id);
        else selectedIds.delete(id);
        syncDeleteButton();
      });
    });

    if (selectAllRows) {
      selectAllRows.checked = slice.every(function (ev) { return selectedIds.has(ev.id); });
    }
    syncDeleteButton();
  }

  if (selectAllRows) {
    selectAllRows.addEventListener('change', function () {
      const start = (currentPage - 1) * PAGE_SIZE;
      const slice = filteredLogEvents.slice(start, start + PAGE_SIZE);
      slice.forEach(function (ev) {
        if (selectAllRows.checked) selectedIds.add(ev.id);
        else selectedIds.delete(ev.id);
      });
      renderLogTable();
    });
  }

  if (deleteSelectedBtn) {
    deleteSelectedBtn.addEventListener('click', async function () {
      if (selectedIds.size === 0) return;
      const ok = window.confirm('Bạn có chắc muốn xóa vĩnh viễn ' + selectedIds.size + ' bản ghi đã chọn không?');
      if (!ok) return;

      deleteSelectedBtn.disabled = true;
      try {
        const ids = Array.from(selectedIds);
        const res = await authFetch(
          '/rest/v1/analytics_events?id=in.(' + ids.join(',') + ')',
          { method: 'DELETE' }
        );
        if (!res.ok) throw new Error('DELETE_FAILED');
        selectedIds.clear();
        showBanner('Đã xóa ' + ids.length + ' bản ghi thành công.', 'ok');
        await loadDashboardData();
      } catch (e) {
        showBanner('Xóa bản ghi thất bại. Vui lòng thử lại.', 'error');
      } finally {
        deleteSelectedBtn.disabled = false;
      }
    });
  }

  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', function () {
      if (filteredLogEvents.length === 0) {
        showBanner('Không có dữ liệu để xuất CSV.', 'error');
        return;
      }
      const headers = ['ID', 'Thoi_gian_GMT7', 'Su_kien', 'Chi_tiet', 'Nguon', 'Thiet_bi', 'Trinh_duyet', 'He_dieu_hanh', 'Man_hinh', 'Ma_khach'];
      function csvCell(v) {
        const s = String(v == null ? '' : v).replace(/"/g, '""');
        return '"' + s + '"';
      }
      const lines = [headers.join(',')].concat(
        filteredLogEvents.map(function (ev) {
          return [
            ev.id,
            toVnParts(ev.created_at).full,
            eventLabel(ev.event_type),
            formatEventDetail(ev),
            classifySource(ev),
            deviceLabel(ev.device_type),
            ev.browser || '',
            ev.os || '',
            ev.screen_size || '',
            ev.visitor_id || ''
          ].map(csvCell).join(',');
        })
      );
      const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'thong-ke-web-' + getTodayVnKey() + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  // 10. Bộ lọc & nút thao tác
  document.querySelectorAll('.range-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const nextRange = btn.getAttribute('data-range');
      if (!nextRange || nextRange === currentRange) return;
      currentRange = nextRange;
      document.querySelectorAll('.range-pill').forEach(function (b) {
        b.classList.toggle('active', b === btn);
      });
      loadDashboardData();
    });
  });

  if (refreshBtn) refreshBtn.addEventListener('click', loadDashboardData);
  if (eventTypeFilter) eventTypeFilter.addEventListener('change', applyLogFilters);
  if (logSearchInput) logSearchInput.addEventListener('input', applyLogFilters);
  if (prevPageBtn) {
    prevPageBtn.addEventListener('click', function () {
      if (currentPage > 1) {
        currentPage -= 1;
        renderLogTable();
      }
    });
  }
  if (nextPageBtn) {
    nextPageBtn.addEventListener('click', function () {
      const totalPages = Math.max(1, Math.ceil(filteredLogEvents.length / PAGE_SIZE));
      if (currentPage < totalPages) {
        currentPage += 1;
        renderLogTable();
      }
    });
  }

  // 11. Đổi mật khẩu quản trị ngay trên web
  function closePasswordModal() {
    if (!passwordModal) return;
    passwordModal.classList.add('hidden');
    if (passwordForm) passwordForm.reset();
    if (passwordMsg) {
      passwordMsg.className = 'form-msg';
      passwordMsg.textContent = '';
    }
  }

  if (openPasswordModalBtn) {
    openPasswordModalBtn.addEventListener('click', function () {
      passwordModal.classList.remove('hidden');
      if (newPasswordInput) newPasswordInput.focus();
    });
  }
  if (closePasswordModalBtn) closePasswordModalBtn.addEventListener('click', closePasswordModal);
  if (cancelPasswordBtn) cancelPasswordBtn.addEventListener('click', closePasswordModal);
  if (passwordModal) {
    passwordModal.addEventListener('click', function (e) {
      if (e.target === passwordModal) closePasswordModal();
    });
  }

  if (passwordForm) {
    passwordForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      passwordMsg.className = 'form-msg';
      passwordMsg.textContent = '';
      const p1 = newPasswordInput.value;
      const p2 = confirmPasswordInput.value;
      if (p1.length < 8) {
        passwordMsg.className = 'form-msg error';
        passwordMsg.textContent = 'Mật khẩu mới cần tối thiểu 8 ký tự.';
        return;
      }
      if (p1 !== p2) {
        passwordMsg.className = 'form-msg error';
        passwordMsg.textContent = 'Hai lần nhập mật khẩu chưa khớp nhau.';
        return;
      }

      savePasswordBtn.disabled = true;
      savePasswordBtn.textContent = 'Đang lưu...';
      try {
        const res = await authFetch('/auth/v1/user', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: p1 })
        });
        const data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          passwordMsg.className = 'form-msg error';
          passwordMsg.textContent = data.msg || data.message || 'Không đổi được mật khẩu. Vui lòng thử lại.';
          return;
        }
        passwordMsg.className = 'form-msg ok';
        passwordMsg.textContent = 'Đã đổi mật khẩu thành công!';
        setTimeout(closePasswordModal, 1200);
      } catch (err) {
        passwordMsg.className = 'form-msg error';
        passwordMsg.textContent = 'Lỗi kết nối khi đổi mật khẩu.';
      } finally {
        savePasswordBtn.disabled = false;
        savePasswordBtn.textContent = 'Lưu mật khẩu mới';
      }
    });
  }

  // 12. Khởi chạy
  function enterDashboard() {
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    if (signedInEmail && session && session.user && session.user.email) {
      signedInEmail.textContent = session.user.email;
    }
    syncIgnoreButton();
    loadDashboardData();
  }

  async function init() {
    const stored = loadStoredSession();
    if (!stored) return;
    session = stored;
    try {
      const ok = await verifyAdminAccess();
      if (ok) {
        enterDashboard();
      } else {
        clearSession();
      }
    } catch (e) {
      clearSession();
    }
  }

  init();
})();
