const fs = require('fs');
let html = fs.readFileSync('public/user-profile-dashboard.html', 'utf8');

// Fix navigation links to go back to home.html
html = html.replace(/onclick="switchTab\('home'\)"/g, 'onclick="window.location.href=\'/home.html\'"');
html = html.replace(/onclick="switchTab\('jobs'\)"/g, 'onclick="window.location.href=\'/home.html#jobs\'"');
html = html.replace(/onclick="switchTab\('network'\)"/g, 'onclick="window.location.href=\'/home.html#network\'"');
html = html.replace(/onclick="switchTab\('notifications'\)"/g, 'onclick="window.location.href=\'/home.html#notifications\'"');
html = html.replace(/onclick="onNavMessagingClick\(\)"/g, 'onclick="window.location.href=\'/home.html#messaging\'"');

fs.writeFileSync('public/user-profile-dashboard.html', html);
console.log('Fixed nav links');
