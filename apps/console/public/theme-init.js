(function () {
  try {
    var savedTheme = localStorage.getItem('yesod-theme');
    var theme = savedTheme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark-theme');
    } else {
      document.documentElement.classList.remove('dark-theme');
    }
  } catch {
    // ignore storage access errors
  }
})();
