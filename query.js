const db = require('./config/db');
db.query("SELECT sql FROM sqlite_master WHERE type='table' AND name='user_skills'").then(res => console.log(res[0][0].sql)).catch(err => console.log(err));
