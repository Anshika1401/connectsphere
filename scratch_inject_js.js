const fs = require('fs');

let homeHtml = fs.readFileSync('public/home.html', 'utf8');
let dashboardHtml = fs.readFileSync('public/user-profile-dashboard.html', 'utf8');

// Get runGlobalSearch
let searchJs = homeHtml.match(/async function runGlobalSearch[\s\S]*?\} catch \(err\) \{[\s\S]*?\}\n\}/);
if(!searchJs) searchJs = homeHtml.match(/async function runGlobalSearch.*?^\}/m);

// Get setupGlobalSearch
let setupJs = homeHtml.match(/function setupGlobalSearch[\s\S]*?^\}/m);

// Get toggleDark
let toggleDarkJs = homeHtml.match(/function toggleDark[\s\S]*?^\}/m);

// Extract the dark mode initializer block (if it exists)
let darkModeInit = homeHtml.match(/const savedTheme = localStorage.getItem\('theme'\)[\s\S]*?setTheme\(savedTheme\);\n\}/);

let extraJs = `\n
  // --- PORTED NAV JS ---
  let searchDebounce;
  ${setupJs ? setupJs[0] : ''}
  
  // The actual search fetch
  async function runGlobalSearch(query) {
    const results = document.getElementById('globalSearchResults');
    const trimmed = query.trim();
    if (!trimmed) {
      results.classList.remove('open');
      results.innerHTML = '';
      return;
    }

    try {
      const [postsRes, usersRes] = await Promise.all([
        fetch(\`/api/posts/search?q=\${encodeURIComponent(trimmed)}&limit=5\`, { headers: tok() }),
        fetch(\`/api/relationships/users/search?q=\${encodeURIComponent(trimmed)}&limit=5\`, { headers: tok() })
      ]);

      const postsData = await postsRes.json();
      const usersData = await usersRes.json();
      const posts = postsData.posts || [];
      const users = usersData.users || [];

      if (!posts.length && !users.length) {
        results.innerHTML = '<div class="state-msg">No posts or people found.</div>';
        results.classList.add('open');
        return;
      }

      let html = '';

      if (posts.length > 0) {
        html += posts.map(post => \`
          <div class="search-result-row" style="flex-direction: column; cursor: pointer; padding: 12px;" onclick="document.getElementById('globalSearchInput').value = ''; document.getElementById('globalSearchResults').classList.remove('open'); window.location.href = '/home.html#post-\${post.post_id}'">
            <div style="display: flex; gap: 10px; width: 100%; align-items: flex-start;">
              <div style="font-weight: 600; font-size: 13px; color: var(--li-text-primary);\">\${escapeHtml(post.author?.full_name || 'User')}</div>
            </div>
            <div style="font-size: 12px; color: var(--li-text-secondary); margin-top: 2px;">\${escapeHtml(post.content.substring(0, 120))}</div>
          </div>
        \`).join('');
      }

      if (users.length > 0) {
        if (posts.length > 0) html += '<div style="border-top: 1px solid var(--li-border); padding: 8px 0;"></div>';
        html += users.map(user => \`
          <div class="search-result-row" onclick="window.location.href='/user-profile-dashboard.html?user_id=\${encodeURIComponent(user.user_id)}'">
            <div style="flex: 1; min-width: 0;">
              <div class="search-result-name">\${escapeHtml(user.full_name || user.user_id)}</div>
              <div class="search-result-meta">\${escapeHtml(user.industry || user.location || user.user_id)}</div>
            </div>
          </div>
        \`).join('');
      }

      results.innerHTML = html;
      results.classList.add('open');
    } catch (err) {
      console.error('Search error:', err);
      results.innerHTML = '<div class="state-msg" style="color:#d32f2f;">Search failed.</div>';
      results.classList.add('open');
    }
  }

  function toggleDark() {
    const html = document.documentElement;
    const isDark = html.getAttribute('data-theme') === 'dark';
    if (isDark) {
      html.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    } else {
      html.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    }
  }
`;

dashboardHtml = dashboardHtml.replace('</script>', extraJs + '\n</script>');

// Make sure setupGlobalSearch is called on DOMContentLoaded
dashboardHtml = dashboardHtml.replace(/document\.addEventListener\('DOMContentLoaded',\s*\(\)\s*=>\s*\{/, "document.addEventListener('DOMContentLoaded', () => {\n      setupGlobalSearch();\n");

// Also let's set dropdown name correctly inside loadProfile()
let nameUpdateJs = `
      // Update Dropdown Name/Headline
      const dropdownName = document.getElementById('dropdownName');
      const dropdownHeadline = document.getElementById('dropdownHeadline');
      if (dropdownName) dropdownName.textContent = u.full_name || u.user_id;
      if (dropdownHeadline) dropdownHeadline.textContent = u.industry || 'Professional';
`;
dashboardHtml = dashboardHtml.replace(/(setAvatarEl\(document\.getElementById\('navAvatar'\), u, 12\);)/, "$1\n" + nameUpdateJs);

fs.writeFileSync('public/user-profile-dashboard.html', dashboardHtml);
console.log('JS injected!');
