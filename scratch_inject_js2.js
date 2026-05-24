const fs = require('fs');

let dashboardHtml = fs.readFileSync('public/user-profile-dashboard.html', 'utf8');

const missingFunctions = `
  function renderAvatarHtml(url, name, className = 'post-avi', extraStyle = '', extraAttrs = '') {
    if (url) {
      return \`<div class="\${className}" style="\${extraStyle}; padding:0; overflow:hidden;" \${extraAttrs}><img src="\${esc(url)}" alt="DP" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;border-radius:50%;"></div>\`;
    }
    const init = (name || 'U').charAt(0).toUpperCase();
    return \`<div class="\${className}" style="\${extraStyle}" \${extraAttrs}>\${esc(init)}</div>\`;
  }

  function escapeHtml(value) {
    return esc(value);
  }

  // Handle outside clicks for dropdown and search results
  document.addEventListener('click', (e) => {
    const results = document.getElementById('globalSearchResults');
    const input = document.getElementById('globalSearchInput');
    if (results && !results.contains(e.target) && e.target !== input) {
      results.classList.remove('open');
    }
  });

  // Also setup logout
  function logout() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = '/login.html';
  }
`;

dashboardHtml = dashboardHtml.replace('</script>', missingFunctions + '\n</script>');

fs.writeFileSync('public/user-profile-dashboard.html', dashboardHtml);
console.log('Fixed missing functions');
