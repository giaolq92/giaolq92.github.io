(function () {
  'use strict';

  const root = document.documentElement;
  root.classList.add('js-ready');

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

  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const value = btn.getAttribute('data-copy');
      if (!value) return;
      const original = btn.textContent;
      copyText(value)
        .then(function () {
          btn.textContent = 'Đã chép';
          setTimeout(function () {
            btn.textContent = original;
          }, 1600);
        })
        .catch(function () {});
    });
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
      window.location.href = mailtoUrl;
    });
  }
})();
