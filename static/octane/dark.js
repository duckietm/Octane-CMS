// Dark mode before the first paint (a file, not an inline script, so the Content Security Policy allows it).
try {
	if (localStorage.getItem('theme') === 'dark') document.documentElement.classList.add('dark');
} catch (e) {}
