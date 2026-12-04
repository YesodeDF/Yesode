(function () {
  try {
    var savedTheme = localStorage.getItem('yesod-theme');
    var theme =
      savedTheme ||
      (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light');
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark-theme');
    }
  } catch {
    // ignore storage access errors
  }
})();
