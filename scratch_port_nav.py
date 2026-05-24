import re

def port_nav():
    home_html = open('public/home.html', 'r', encoding='utf-8').read()
    dashboard_html = open('public/user-profile-dashboard.html', 'r', encoding='utf-8').read()

    # Extract nav HTML from home.html
    nav_html_match = re.search(r'<!-- NAV -->(.*?)</nav>', home_html, re.DOTALL)
    if not nav_html_match:
        print("Could not find nav HTML in home.html")
        return
    nav_html = '<!-- NAV -->' + nav_html_match.group(1) + '</nav>'

    # Extract nav CSS from home.html
    # In home.html, navbar css starts around /* "?"? NAVBAR "?"? */ and goes to /* "?"? PAGE LAYOUT "?"? */
    nav_css_match = re.search(r'/\*.*NAVBAR.*\*/(.*?)/\*.*PAGE LAYOUT.*\*/', home_html, re.DOTALL)
    if not nav_css_match:
        print("Could not find nav CSS in home.html")
        return
    nav_css = '/* NAVBAR */' + nav_css_match.group(1)

    # Add ENHANCED NAV css and dark mode css
    enhanced_css_match = re.search(r'/\* \ud83d\udca0 ENHANCED NAV \ud83d\udca0 \*/.*?(?=/\*)', home_html, re.DOTALL)
    if enhanced_css_match:
        nav_css += enhanced_css_match.group(0)

    # Extract dropdown css
    dropdown_css_match = re.search(r'\.me-dropdown-container.*?\}', home_html, re.DOTALL)
    if dropdown_css_match:
        # Actually in home.html dropdown css is at the bottom of the style tag?
        # Let's just find everything from .me-dropdown-container:hover to .me-dropdown a:hover { ... }
        dropdown_css_full = re.search(r'\.me-dropdown-container:hover[\s\S]*?\.me-dropdown a:hover\s*\{[^\}]*\}', home_html)
        if dropdown_css_full:
            nav_css += '\n' + dropdown_css_full.group(0) + '\n'

    # Extract JS from home.html (global search, dark toggle, logout, avatar populate)
    # The JS for this is inside <script>
    search_js = re.search(r'function runGlobalSearch[\s\S]*?\} catch \{[\s\S]*?\}', home_html)
    toggle_dark_js = re.search(r'function toggleDark[\s\S]*?\}', home_html)
    logout_js = re.search(r'function logout[\s\S]*?\}', home_html)
    
    # We will inject this into dashboard_html

    # Replace HTML in dashboard
    dashboard_html = re.sub(r'<nav class="topnav">.*?</nav>', nav_html.replace('\\', '\\\\'), dashboard_html, flags=re.DOTALL)

    # Replace CSS in dashboard
    # Replace topnav css to end of topnav
    dashboard_html = re.sub(r'\.topnav \{[\s\S]*?/\* \ud83d\udca0 PROFILE CARD', nav_css.replace('\\', '\\\\') + '\n    /* PROFILE CARD', dashboard_html)

    # Find the init() function in dashboard to add avatar population and search listeners
    # wait, it's better to just append the missing functions before </script>

    with open('public/user-profile-dashboard.html', 'w', encoding='utf-8') as f:
        f.write(dashboard_html)

    print("Nav ported. Still need to port JS manually to ensure correctness.")

port_nav()
