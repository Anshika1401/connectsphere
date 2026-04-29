const fs = require('fs');
let html = fs.readFileSync('public/home.html', 'utf-8');

html = html.replace(/function escapeHtml\(value\) \{/, `
function renderAvatarHtml(url, name, className = 'post-avi', extraStyle = '', extraAttrs = '') {
  if (url) {
    return \`<div class="\${className}" style="\${extraStyle}; padding:0; overflow:hidden;" \${extraAttrs}><img src="\${escapeHtml(url)}" alt="DP" style="width:100%;height:100%;object-fit:cover;border-radius:50%;"></div>\`;
  }
  const init = (name || 'U').charAt(0).toUpperCase();
  return \`<div class="\${className}" style="\${extraStyle}" \${extraAttrs}>\${escapeHtml(init)}</div>\`;
}

function escapeHtml(value) {`);

// Fix loadProfile
html = html.replace(/function loadProfile\(\) \{[\s\S]*?\.catch\(\(\) => \{\}\);\n\}/, `function loadProfile() {
  fetch(\`/api/auth/user/\${currentUser.user_id}\`)
    .then(r => r.json())
    .then(u => {
      if (!u) return;
      currentUser = { ...currentUser, ...u };
      localStorage.setItem('user', JSON.stringify(currentUser));
      updateUI();
      document.getElementById('bio').value = u.summary || '';
      document.getElementById('industry').value = u.industry || '';
      document.getElementById('location').value = u.location || '';
      document.getElementById('website').value = u.website_url || '';
      document.getElementById('openToWork').value = u.is_open_to_work ? 'true' : 'false';
      if (u.industry) {
        const rightProfileHeadline = document.getElementById('rightProfileHeadline');
        if (rightProfileHeadline) {
          rightProfileHeadline.textContent = u.industry + ' · ConnectSphere';
        }
      }
    })
    .catch(() => {});
}`);

// Fix loadFeedPosts
html = html.replace(/<div class="post-avi">\$\{\(post\.user_name \|\| 'U'\)\.charAt\(0\)\.toUpperCase\(\)\}<\/div>/g, 
  `\${renderAvatarHtml(post.dp_url || post.user?.dp_url, post.user_name, 'post-avi')}`);

// Fix renderPersonLine
html = html.replace(/<div class="post-avi">\$\{escapeHtml\(init\)\}<\/div>/g,
  `\${renderAvatarHtml(user?.dp_url, user?.full_name || user?.user_id, 'post-avi')}`);

// Fix loadJobsTab
html = html.replace(/<div class="post-avi">\$\{\(job\.company\?\.full_name \|\| 'C'\)\.charAt\(0\)\.toUpperCase\(\)\}<\/div>/g,
  `\${renderAvatarHtml(job.company?.logo_url, job.company?.full_name || 'C', 'post-avi')}`);

// Fix runGlobalSearch
html = html.replace(/<div class="person-avi" style="width: 36px; height: 36px; font-size: 14px;">\$\{escapeHtml\(init\)\}<\/div>/g,
  `\${renderAvatarHtml(user.dp_url, user.full_name || user.user_id, 'person-avi', 'width: 36px; height: 36px; font-size: 14px;')}`);

// Fix loadJobs
html = html.replace(/<div class="job-company-logo">\$\{coInit\}<\/div>/g,
  `\${renderAvatarHtml(job.company?.logo_url, co, 'job-company-logo')}`);

// Fix loadPeople
html = html.replace(/<div class="person-avi" onclick="viewUserProfile\('\$\{escapeHtml\(u\.user_id\)\}'\)" style="cursor:pointer;">\$\{escapeHtml\(init\)\}<\/div>/g,
  `\${renderAvatarHtml(u.dp_url, u.full_name || u.user_id, 'person-avi', 'cursor:pointer;', \`onclick="viewUserProfile('\${escapeHtml(u.user_id)}')"\`)}`);

// Fix loadUserCompanies
html = html.replace(/<div class="company-logo-box">\$\{init\}<\/div>/g,
  `\${renderAvatarHtml(co.logo_url, co.full_name || co.handle, 'company-logo-box')}`);

fs.writeFileSync('public/home.html', html);
console.log('Fixed home.html');
