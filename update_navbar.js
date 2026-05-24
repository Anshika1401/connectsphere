const fs = require('fs');

const homePath = 'd:/Group Projects/ConnectSphere/public/home.html';
const profilePath = 'd:/Group Projects/ConnectSphere/public/user-profile-dashboard.html';

const homeHTML = fs.readFileSync(homePath, 'utf8');
let profileHTML = fs.readFileSync(profilePath, 'utf8');

// 1. EXTRACT CSS from home.html
const cssStart = homeHTML.indexOf(':root {');
const cssEnd = homeHTML.indexOf('.profile-card {');
let homeCSS = homeHTML.substring(cssStart, cssEnd);

const styleToInject = '<style>\n/* --- IMPORTED HOME.HTML NAVBAR CSS --- */\n' + homeCSS + '\n</style>\n</head>';
profileHTML = profileHTML.replace('</head>', styleToInject);

// 2. EXTRACT HTML from home.html
const navStart = homeHTML.indexOf('<!-- NAV -->');
let navHtmlBlock = '';
if(navStart !== -1) {
  const navEnd = homeHTML.indexOf('</nav>', navStart) + 6;
  navHtmlBlock = homeHTML.substring(navStart, navEnd);
} else {
  const navStartAlt = homeHTML.indexOf('<nav class="nav">');
  const navEndAlt = homeHTML.indexOf('</nav>', navStartAlt) + 6;
  navHtmlBlock = homeHTML.substring(navStartAlt, navEndAlt);
}

// Modify navHtmlBlock for dashboard:
// Add save button
navHtmlBlock = navHtmlBlock.replace('</div>\n</nav>', '  <button class="nav-save-btn" id="navSaveBtn" style="display:none" onclick="saveAll()">Save</button>\n  </div>\n</nav>');

// Change tab buttons to links to home.html
navHtmlBlock = navHtmlBlock.replace(/<button id="navBtnHome"[\s\S]*?switchTab\('home'\)">[\s\S]*?<svg([\s\S]*?)<\/svg>\s*Home\s*<\/button>/, '<a href="/home.html" id="navBtnHome" class="nav-item"><svg$1</svg>Home</a>');
navHtmlBlock = navHtmlBlock.replace(/<button id="navBtnJobs"[\s\S]*?switchTab\('jobs'\)">[\s\S]*?<svg([\s\S]*?)<\/svg>\s*Jobs\s*<\/button>/, '<a href="/home.html?tab=jobs" id="navBtnJobs" class="nav-item"><svg$1</svg>Jobs</a>');
navHtmlBlock = navHtmlBlock.replace(/<button id="navBtnNetwork"[\s\S]*?switchTab\('network'\)">[\s\S]*?<svg([\s\S]*?)<\/svg>\s*My Network\s*<\/button>/, '<a href="/home.html?tab=network" id="navBtnNetwork" class="nav-item"><svg$1</svg>My Network</a>');
navHtmlBlock = navHtmlBlock.replace(/<button id="navBtnNotifications"[\s\S]*?switchTab\('notifications'\)"[\s\S]*?>([\s\S]*?)<\/button>/, '<a href="/home.html?tab=notifications" id="navBtnNotifications" class="nav-item" style="position:relative;">$1</a>');
navHtmlBlock = navHtmlBlock.replace(/<button id="navBtnMessaging"[\s\S]*?onNavMessagingClick\(\)"[\s\S]*?>([\s\S]*?)<\/button>/, '<a href="/home.html?tab=messaging" id="navBtnMessaging" class="nav-item" style="position:relative;">$1</a>');

// Ensure logout points to logoutUser if needed
navHtmlBlock = navHtmlBlock.replace('logout()', 'logoutUser()');

// Replace topnav in dashboard
const oldNavStart = profileHTML.indexOf('<!-- ══ TOPNAV ══ -->');
const oldNavEnd = profileHTML.indexOf('</nav>', oldNavStart) + 6;
profileHTML = profileHTML.substring(0, oldNavStart) + navHtmlBlock + profileHTML.substring(oldNavEnd);


// 3. EXTRACT JS
const jsFuncsToCopy = [
  'function renderAvatarHtml',
  'function escapeHtml',
  'function getVisibilityBadge',
  'function toggleDark',
  'function setupGlobalSearch',
  'async function runGlobalSearch',
  'async function connectUser'
];

let extractedJS = '';

for(const func of jsFuncsToCopy) {
  const startIdx = homeHTML.indexOf(func);
  if(startIdx === -1) continue;
  
  let openBraces = 0;
  let i = startIdx;
  let started = false;
  while(i < homeHTML.length) {
    if(homeHTML[i] === '{') {
      openBraces++;
      started = true;
    } else if (homeHTML[i] === '}') {
      openBraces--;
      if(started && openBraces === 0) {
        break;
      }
    }
    i++;
  }
  extractedJS += homeHTML.substring(startIdx, i + 1) + '\n\n';
}

extractedJS = 'let searchDebounce = null;\n\n' + extractedJS;

extractedJS += `
document.addEventListener('DOMContentLoaded', () => {
  const saved = localStorage.getItem('cs_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  
  setupGlobalSearch();
});
`;

const jsToInject = '<script>\n/* --- IMPORTED HOME.HTML NAVBAR JS --- */\n' + extractedJS + '</script>\n</body>';
profileHTML = profileHTML.replace('</body>', jsToInject);

fs.writeFileSync(profilePath, profileHTML);
console.log('Successfully updated user-profile-dashboard.html');
