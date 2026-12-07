(function (root) {
  'use strict';
  function remaining(now, launch) {
    const milliseconds = Date.parse(launch) - now;
    if (!Number.isFinite(milliseconds)) return null;
    const seconds = Math.max(0, Math.floor(milliseconds / 1000));
    return {days: Math.floor(seconds / 86400), hours: Math.floor(seconds / 3600) % 24,
      minutes: Math.floor(seconds / 60) % 60, seconds: seconds % 60, elapsed: milliseconds <= 0};
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {remaining};
  if (!root.document) return;
  root.document.querySelectorAll('[data-outlook-countdown]').forEach(function (element) {
    let timer;
    function refresh() {
      const result = remaining(Date.now(), element.dataset.launch);
      if (!result) { element.querySelector('.countdown-grid').hidden = true; return; }
      ['days', 'hours', 'minutes', 'seconds'].forEach(function (unit) {
        element.querySelector('[data-unit="' + unit + '"]').textContent = String(result[unit]).padStart(2, '0');
      });
      if (result.elapsed) {
        element.querySelector('.countdown-status').textContent = 'The tentative launch date has arrived. Check this page for the publication update; free registration remains open.';
        if (timer) root.clearInterval(timer);
      }
    }
    refresh();
    if (!remaining(Date.now(), element.dataset.launch)?.elapsed) timer = root.setInterval(refresh, 1000);
  });
})(typeof window === 'undefined' ? {} : window);
