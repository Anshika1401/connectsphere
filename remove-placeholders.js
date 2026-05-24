const fs = require('fs');
const file = 'public/user-profile-dashboard.html';
let data = fs.readFileSync(file, 'utf8');
data = data.replace(/ placeholder="[^"]*"/g, '');
fs.writeFileSync(file, data);
console.log('Removed placeholders');
