(() => {
  let preference = 'light';
  try {
    const stored = localStorage.getItem('yesode-mail-theme');
    if (stored === 'dark' || stored === 'system') preference = stored;
  } catch {
    // The default theme remains available when storage is blocked.
  }
  const dark = preference === 'dark' ||
    (preference === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
