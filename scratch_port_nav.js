const fs = require('fs');

function portNav() {
    const homeHtml = fs.readFileSync('public/home.html', 'utf8');
    let dashboardHtml = fs.readFileSync('public/user-profile-dashboard.html', 'utf8');

    // Extract nav HTML
    const navHtmlMatch = homeHtml.match(/<!-- NAV -->(.*?)<\/nav>/s);
    if (!navHtmlMatch) {
        console.log("Could not find nav HTML in home.html");
        return;
    }
    const navHtml = '<!-- NAV -->' + navHtmlMatch[1] + '</nav>';

    // Extract nav CSS
    const navCssMatch = homeHtml.match(/\/\*.*?NAVBAR.*?\*\/(.*?)\/\*.*?PAGE LAYOUT.*?\*\//s);
    if (!navCssMatch) {
        console.log("Could not find nav CSS in home.html");
        return;
    }
    let navCss = '/* NAVBAR */' + navCssMatch[1];

    // Extract dropdown CSS
    const dropdownCssMatch = homeHtml.match(/\.me-dropdown-container:hover[\s\S]*?\.me-dropdown a:hover\s*\{[^\}]*\}/);
    if (dropdownCssMatch) {
        navCss += '\n' + dropdownCssMatch[0] + '\n';
    }

    // Replace HTML in dashboard
    dashboardHtml = dashboardHtml.replace(/<nav class="topnav">.*?<\/nav>/s, navHtml);

    // Replace CSS in dashboard
    dashboardHtml = dashboardHtml.replace(/\.topnav \{[\s\S]*?\/\*.*PROFILE CARD.*?\*\//, navCss + '\n    /* PROFILE CARD */');

    fs.writeFileSync('public/user-profile-dashboard.html', dashboardHtml, 'utf8');
    console.log("Nav ported successfully!");
}

portNav();
