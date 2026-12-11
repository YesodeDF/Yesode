(function () {
  try {
    var theme = null;
    var cookiePairs = (document.cookie || '').split(';');
    for (var i = 0; i < cookiePairs.length; i++) {
      var part = cookiePairs[i].trim();
      if (part.indexOf('yesod-theme=') === 0) {
        var val = decodeURIComponent(part.slice('yesod-theme='.length));
        if (val === 'light' || val === 'dark') {
          theme = val;
          break;
        }
      }
    }
    if (!theme && typeof localStorage !== 'undefined') {
      var saved = localStorage.getItem('yesod-theme');
      if (saved === 'light' || saved === 'dark') theme = saved;
    }
    if (!theme) theme = 'light';

    var root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    if (theme === 'dark') {
      root.classList.add('dark-theme');
    } else {
      root.classList.remove('dark-theme');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#000022' : '#FBF5F2');
  } catch {
    // ignore bootstrap errors
  }
})();
