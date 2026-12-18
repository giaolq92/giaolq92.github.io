(function () {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js-ready');

  function trackEvent(eventName, params) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', eventName, params || {});
      }
    } catch (e) {}
  }

  // 1. Theme toggle (Light Editorial mặc định; Dark tuỳ chọn)
  const themeBtn = document.getElementById('themeBtn');
  function syncThemeButton() {
    if (!themeBtn) return;
    const isDark = root.dataset.theme === 'dark';
    themeBtn.setAttribute('aria-pressed', String(isDark));
    themeBtn.title = isDark ? 'Chuyển sang giao diện Sáng' : 'Chuyển sang giao diện Tối';
  }
  syncThemeButton();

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
      syncThemeButton();
      trackEvent('theme_toggle', { theme: nextDark ? 'dark' : 'light' });
    });
  }

  // 2. Mobile navigation drawer
  const menuBtn = document.getElementById('menuBtn');
  const mobileDrawer = document.getElementById('mobileDrawer');
  function closeDrawer() {
    if (!menuBtn || !mobileDrawer) return;
    mobileDrawer.classList.remove('open');
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  if (menuBtn && mobileDrawer) {
    menuBtn.addEventListener('click', function () {
      const willOpen = !mobileDrawer.classList.contains('open');
      mobileDrawer.classList.toggle('open', willOpen);
      menuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    mobileDrawer.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeDrawer);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeDrawer();
    });
  }

  // 3. Subtle reveal on scroll (progressive enhancement)
  const revealEls = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && revealEls.length) {
    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
    revealEls.forEach(function (el) {
      observer.observe(el);
    });
  } else {
    revealEls.forEach(function (el) {
      el.classList.add('in');
    });
  }

  // 4. Copy helper with fallback
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        resolve();
      } catch (err) {
        reject(err);
      }
    });
  }

  function detectCopyChannel(btn, value) {
    const row = btn.closest('.channel-row');
    const link = row ? row.querySelector('a[href]') : null;
    const href = link ? (link.getAttribute('href') || '') : '';
    if (href.indexOf('https://zalo.me/') === 0) return 'zalo';
    if (href.indexOf('tel:') === 0) return 'phone';
    if (href.indexOf('mailto:') === 0) return 'email';
    return value.indexOf('@') !== -1 ? 'email' : 'phone';
  }

  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const value = btn.getAttribute('data-copy');
      if (!value) return;
      const original = btn.textContent;
      copyText(value)
        .then(function () {
          trackEvent('contact_copy', { channel: detectCopyChannel(btn, value) });
          btn.textContent = 'Đã chép';
          setTimeout(function () {
            btn.textContent = original;
          }, 1600);
        })
        .catch(function () {});
    });
  });

  document.addEventListener('click', function (e) {
    const link = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!link) return;
    const href = link.getAttribute('href') || '';
    let channel = '';
    if (href.indexOf('https://zalo.me/') === 0) {
      channel = 'zalo';
    } else if (href.indexOf('tel:') === 0) {
      channel = 'phone';
    } else if (href.indexOf('mailto:') === 0) {
      channel = 'email';
    } else if (href.indexOf('facebook.com') !== -1) {
      channel = 'facebook';
    } else {
      return;
    }
    let location = 'contact';
    if (link.closest('footer')) {
      location = 'footer';
    } else if (link.closest('#formFeedback')) {
      location = 'form_feedback';
    }
    trackEvent('contact_click', { channel: channel, location: location });
  });

  // 5. Contact form: ưu tiên Sao chép gửi Zalo + dự phòng mailto
  const form = document.getElementById('contactForm');
  const copyZaloBtn = document.getElementById('copyZaloBtn');
  const feedback = document.getElementById('formFeedback');

  function buildPayload() {
    const data = new FormData(form);
    const name = String(data.get('name') || '').trim();
    const topic = String(data.get('topic') || '').trim();
    const message = String(data.get('message') || '').trim();
    return {
      name: name,
      topic: topic,
      message: message,
      body: 'Người gửi: ' + name + '\nNhóm bài toán: ' + topic + '\n\nNội dung:\n' + message
    };
  }

  if (form && copyZaloBtn) {
    copyZaloBtn.addEventListener('click', function () {
      if (!form.reportValidity()) return;
      const payload = buildPayload();
      copyText(payload.body)
        .then(function () {
          trackEvent('generate_lead', { method: 'zalo_copy', topic: payload.topic });
          if (feedback) {
            feedback.innerHTML =
              'Đã sao chép nội dung. Bạn có thể dán thẳng vào <a href="https://zalo.me/0345506003" target="_blank" rel="noopener" style="text-decoration:underline;color:#fff">Zalo 034.550.6003</a>.';
          }
        })
        .catch(function () {
          if (feedback) {
            feedback.textContent = 'Không thể tự sao chép trên trình duyệt này. Bạn hãy nhấn trực tiếp vào Zalo 034.550.6003.';
          }
        });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const payload = buildPayload();
      const mailtoUrl =
        'mailto:giaolq92@gmail.com?subject=' +
        encodeURIComponent('Trao đổi dự án: ' + payload.topic) +
        '&body=' +
        encodeURIComponent(payload.body);
      if (feedback) {
        feedback.textContent = 'Đang mở ứng dụng Email mặc định... Nếu máy chưa cấu hình mail, hãy dùng nút "Sao chép để gửi Zalo".';
      }
      trackEvent('generate_lead', { method: 'email_mailto', topic: payload.topic });
      window.location.href = mailtoUrl;
    });
  }
})();
