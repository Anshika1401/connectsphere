// --- My Network Page State & Logic ---
const NetworkState = {
    connectionState: new Map(),
    suggestionCursor: null,
    suggestionLoading: false,
    rosterConnections: [],
    rosterSearchQuery: '',
    milestoneCursor: null,
    milestoneItems: [],

    setConnectionState(userId, state) {
        this.connectionState.set(userId, state)
    },
    getConnectionState(userId) {
        return this.connectionState.get(userId) ?? 'none'
    }
}

async function loadNetwork() {
    const container = document.getElementById('networkContent');
    container.innerHTML = renderNetworkShell();

    const [invites, suggestions, roster, milestones] = await Promise.allSettled([
        fetchPendingInvitations(),
        fetchSuggestions(),
        fetchConnectionRoster(),
        fetchMilestones()
    ]);

    withErrorBoundary('invitationSection', 'Invitations', (el) => renderInvitationManager(el, invites.value ?? []));
    
    withErrorBoundary('suggestionsList', 'Suggestions', (el) => {
        const val = suggestions.value ?? { suggestions: [], next_cursor: null };
        NetworkState.suggestionCursor = val.next_cursor;
        renderDiscoveryCarousel(el, val.suggestions);
        const sent = document.getElementById('suggestionSentinel');
        if (sent) attachInfiniteScroll(sent, loadMoreSuggestions);
    });

    withErrorBoundary('rosterSection', 'Connections', (el) => {
        const data = roster.value ?? { connections: [] };
        NetworkState.rosterConnections = data.connections;
        renderConnectionRoster(el, NetworkState.rosterConnections);
    });

    withErrorBoundary('milestoneSection', 'Milestones', (el) => {
        const val = milestones.value ?? { milestones: [], next_cursor: null };
        NetworkState.milestoneCursor = val.next_cursor;
        NetworkState.milestoneItems = val.milestones;
        renderMilestoneFeed(el, val.milestones);
        const sent = document.getElementById('milestoneSentinel');
        if (sent) attachInfiniteScroll(sent, loadMoreMilestones);
    });

    const searchInput = document.getElementById('rosterSearch');
    if (searchInput) {
        let debounceTimer;
        searchInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            NetworkState.rosterSearchQuery = e.target.value;
            debounceTimer = setTimeout(() => {
                const filtered = NetworkState.rosterConnections.filter(c => {
                    const name = c.peer_user && c.peer_user.full_name ? c.peer_user.full_name.toLowerCase() : '';
                    return name.includes(NetworkState.rosterSearchQuery.toLowerCase());
                });
                renderConnectionRoster(document.getElementById('rosterSection'), filtered);
            }, 300);
        });
    }
}

// --- Fetch Helpers ---
async function fetchPendingInvitations() {
    const r = await fetch('/api/relationships/requests/received', { headers: authHeaders() });
    if(!r.ok) throw new Error('API failed');
    const d = await r.json();
    return d.requests || [];
}

async function fetchSuggestions(cursor = null) {
    const url = cursor ? \`/api/discover/people?cursor=\${encodeURIComponent(cursor)}\` : '/api/discover/people';
    const r = await fetch(url, { headers: authHeaders() });
    if(!r.ok) throw new Error('API failed');
    return await r.json(); // expected { suggestions: [], next_cursor }
}

async function fetchConnectionRoster() {
    const r = await fetch('/api/relationships/connections', { headers: authHeaders() });
    if(!r.ok) throw new Error('API failed');
    return await r.json(); // expected { connections: [] }
}

async function fetchMilestones(cursor = null) {
    const url = cursor ? \`/api/network/milestones?cursor=\${encodeURIComponent(cursor)}\` : '/api/network/milestones';
    const r = await fetch(url, { headers: authHeaders() });
    if(!r.ok) throw new Error('API failed');
    return await r.json(); // expected { milestones: [], next_cursor, has_more }
}


// --- API Handlers ---
async function handleConnect(userId, buttonEl) {
    const prev = NetworkState.getConnectionState(userId);
    NetworkState.setConnectionState(userId, 'pending');
    renderConnectButton(buttonEl, 'pending');

    try {
        const res = await fetch(\`/api/relationships/connections/request/\${userId}\`, {
            method: 'POST', headers: authHeaders()
        });
        if (!res.ok) throw new Error('API failed');
    } catch (err) {
        NetworkState.setConnectionState(userId, prev);
        renderConnectButton(buttonEl, prev);
        showToast('Could not send request. Try again.', 'error');
    }
}

async function handleAcceptInvite(requestId, cardEl) {
    cardEl.style.transition = 'opacity 0.25s, max-height 0.3s';
    cardEl.style.opacity = '0';
    cardEl.style.maxHeight = '0';
    cardEl.style.overflow = 'hidden';

    try {
        const res = await fetch(\`/api/relationships/connections/\${requestId}/accept\`, {
            method: 'POST', headers: authHeaders()
        });
        if (!res.ok) throw new Error('API failed');
        setTimeout(() => cardEl.remove(), 300);
        updateNetworkStatsCount('connections', +1);
    } catch (err) {
        cardEl.style.opacity = '1';
        cardEl.style.maxHeight = '';
        showToast('Failed to accept. Try again.', 'error');
    }
}

async function handleIgnoreInvite(requestId, cardEl) {
    cardEl.style.transition = 'opacity 0.25s, max-height 0.3s';
    cardEl.style.opacity = '0';
    cardEl.style.maxHeight = '0';
    cardEl.style.overflow = 'hidden';

    try {
        const res = await fetch(\`/api/relationships/requests/\${requestId}\`, {
            method: 'DELETE', headers: authHeaders()
        });
        if (!res.ok) throw new Error('API failed');
        setTimeout(() => cardEl.remove(), 300);
    } catch (err) {
        cardEl.style.opacity = '1';
        cardEl.style.maxHeight = '';
        showToast('Failed to ignore. Try again.', 'error');
    }
}

// --- Rendering & Skeletons ---
function renderConnectButton(el, state) {
    const configs = {
        none:     { label: '+ Connect',  cls: 'connect-btn',          disabled: false },
        pending:  { label: '✓ Pending',  cls: 'connect-btn pending',  disabled: true  },
        accepted: { label: '✓ Connected',cls: 'connect-btn connected', disabled: true  }
    };
    const { label, cls, disabled } = configs[state] || configs.none;
    el.className = cls;
    el.textContent = label;
    el.disabled = disabled;
}

const renderInviteSkeleton = (count = 3) => Array.from({ length: count }, () => \`
    <div class="invite-skeleton">
      <div class="skeleton invite-sk-avi"></div>
      <div class="invite-sk-body">
        <div class="skeleton invite-sk-line w80"></div>
        <div class="skeleton invite-sk-line w50"></div>
        <div class="invite-sk-btns">
          <div class="skeleton invite-sk-btn"></div>
          <div class="skeleton invite-sk-btn"></div>
        </div>
      </div>
    </div>\`).join('');

const renderSuggestionSkeleton = (count = 4) => Array.from({ length: count }, () => \`
    <div class="suggestion-sk">
      <div class="skeleton suggestion-sk-avi"></div>
      <div class="skeleton suggestion-sk-line" style="width:80%"></div>
      <div class="skeleton suggestion-sk-line" style="width:55%"></div>
      <div class="skeleton suggestion-sk-btn" style="width:100%"></div>
    </div>\`).join('');

function updateNetworkStatsCount(type, delta) {
    const el = document.getElementById('inviteCount');
    if (el) {
        // we can update generic text here or stats header
    }
}

function withErrorBoundary(containerId, sectionName, renderFn) {
    const container = document.getElementById(containerId);
    if (!container) return;
    try {
        renderFn(container);
    } catch (err) {
        console.error(\`[\${sectionName}] render error\`, err);
        container.innerHTML = \`
            <div class="state-msg" style="padding:20px 16px;">
              <div style="font-size:20px;margin-bottom:8px;">⚠️</div>
              <div style="font-weight:600;color:var(--li-text-primary);">Couldn't load \${sectionName}</div>
              <div style="font-size:12px;color:var(--li-text-secondary);margin-top:4px;">
                  <button onclick="loadNetwork()" style="color:var(--li-blue);background:none;border:none;cursor:pointer;font:inherit;font-size:12px;">
                    Try again
                  </button>
              </div>
            </div>\`;
    }
}

function showToast(message, type = 'default', durationMs = 3000) {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = \`toast\${type === 'error' ? ' error' : ''}\`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), durationMs);
}

function attachInfiniteScroll(sentinelEl, onIntersect) {
    const observer = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting) onIntersect();
    }, { rootMargin: '0px 0px 200px 0px' });
    observer.observe(sentinelEl);
    return observer;
}

async function loadMoreSuggestions() {
    if (NetworkState.suggestionLoading || !NetworkState.suggestionCursor) return;
    NetworkState.suggestionLoading = true;
    const carouselEl = document.getElementById('suggestionsList');
    carouselEl.insertAdjacentHTML('beforeend', renderSuggestionSkeleton(2));

    try {
        const data = await fetchSuggestions(NetworkState.suggestionCursor);
        carouselEl.querySelectorAll('.suggestion-sk').forEach(el => el.remove());
        NetworkState.suggestionCursor = data.next_cursor;
        renderDiscoveryCarousel(carouselEl, data.suggestions, true); // append true
    } catch (e) {
        carouselEl.querySelectorAll('.suggestion-sk').forEach(el => el.remove());
    } finally {
        NetworkState.suggestionLoading = false;
    }
}

async function loadMoreMilestones() {
    if (!NetworkState.milestoneCursor) return;
    const feedEl = document.getElementById('milestoneSection');
    feedEl.insertAdjacentHTML('beforeend', renderInviteSkeleton(2));

    try {
        const data = await fetchMilestones(NetworkState.milestoneCursor);
        feedEl.querySelectorAll('.invite-skeleton').forEach(el => el.remove());
        NetworkState.milestoneCursor = data.next_cursor;
        renderMilestoneFeed(feedEl, data.milestones, true);
    } catch(e) {
        feedEl.querySelectorAll('.invite-skeleton').forEach(el => el.remove());
    }
}

function getMilestoneLabel(event) {
    const name = event.actor ? event.actor.full_name : 'Someone';
    const p    = event.payload || {};
    const labels = {
        new_project:      \`\${name} launched a new project: \${p.title} 🚀\`,
        contest_win:      \`\${name} won \${p.position} place at \${p.contest_name} 🏆\`,
        skill_added:      \`\${name} added \${p.skill_name} to their skillset\`,
        new_role:         \`\${name} started a new role as \${p.title} at \${p.company}\`,
        education_update: \`\${name} updated their education\`,
        open_to_work:     \`\${name} is open to new opportunities 🟢\`
    }
    return labels[event.event_type] ?? \`\${name} has an update\`;
}

// --- Component Renderers ---
function renderNetworkShell() {
    return \`
    <div id="networkPage" style="display:flex;flex-direction:column;gap:8px;">
      <!-- Invitation Manager -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--li-border);">
          <span style="font-size:15px;font-weight:600;">Invitations</span>
          <span id="inviteCount" style="font-size:13px;color:var(--li-text-secondary);margin-left:6px;"></span>
        </div>
        <div id="invitationSection">\${renderInviteSkeleton(3)}</div>
      </div>
      <!-- Discovery Carousel -->
      <div class="card">
        <div style="padding:12px 16px 8px;border-bottom:1px solid var(--li-border);">
          <span style="font-size:15px;font-weight:600;">People You May Know</span>
        </div>
        <div style="overflow-x:auto;padding:12px 16px;">
          <div id="suggestionsList" style="display:flex;gap:12px;min-width:max-content;">
            \${renderSuggestionSkeleton(4)}
          </div>
          <div id="suggestionSentinel" style="width:1px;height:1px;flex-shrink:0;"></div>
        </div>
      </div>
      <!-- Connection Roster -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--li-border); display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:15px;font-weight:600;">My Connections</span>
          <input id="rosterSearch" type="text" placeholder="Search connections…" style="border:1px solid var(--li-border);border-radius:20px; padding:5px 12px;font-family:var(--font);font-size:13px; outline:none;width:180px;" />
        </div>
        <div id="rosterSection">\${renderInviteSkeleton(4)}</div>
      </div>
      <!-- Milestone Feed -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--li-border);">
          <span style="font-size:15px;font-weight:600;">Network Catch-up</span>
        </div>
        <div id="milestoneSection">\${renderInviteSkeleton(3)}</div>
        <div id="milestoneSentinel" style="height:1px;"></div>
      </div>
    </div>\`;
}

function renderInvitationManager(el, invites) {
    const inviteCountEl = document.getElementById('inviteCount');
    if (inviteCountEl) inviteCountEl.textContent = invites.length > 0 ? \`(\${invites.length})\` : '';

    if (!invites || !invites.length) {
        el.innerHTML = '<div style="padding:16px; color:var(--li-text-secondary); text-align:center;">No pending invitations</div>';
        return;
    }
    
    el.innerHTML = invites.map(req => {
        const u = req.requester || {};
        const uid = escapeHtml(u.user_id || '');
        const name = escapeHtml(u.full_name || uid);
        const ind = escapeHtml(u.industry || '');
        return \`
        <div class="connection-item invite-card" style="display:flex; padding:12px; border-bottom:1px solid var(--li-border);">
            \${renderAvatarHtml(u.dp_url, name, 'post-avi')}
            <div style="margin-left:12px; flex:1; display:flex; flex-direction:column;">
                <span class="person-name-link" style="font-weight:600;" onclick="viewUserProfile('\${uid}')">\${name}</span>
                <span style="font-size:13px; color:var(--li-text-secondary);">\${ind}</span>
                <div style="margin-top:8px; display:flex; gap:8px;">
                    <button class="btn-primary" onclick="handleAcceptInvite('\${req.request_id}', this.closest('.invite-card'))" style="border-radius:20px; padding:4px 16px;">Accept</button>
                    <button class="btn-secondary" onclick="handleIgnoreInvite('\${req.request_id}', this.closest('.invite-card'))" style="border-radius:20px; padding:4px 16px;">Ignore</button>
                </div>
            </div>
        </div>\`;
    }).join('');
}

function renderDiscoveryCarousel(el, items, append = false) {
    if (!items || !items.length) {
        if (!append) el.innerHTML = '<div style="padding:16px; color:var(--li-text-secondary);">No suggestions right now</div>';
        return;
    }
    
    const html = items.map(s => {
        const u = s; // based on discovery route
        const uid = escapeHtml(u.user_id || u.id || '');
        const name = escapeHtml(u.full_name || uid);
        const isBusiness = u.account_type === 'business';
        const ind = isBusiness ? 'Company Profile' : escapeHtml(u.industry || '');
        const indColor = isBusiness ? '#0a66c2' : 'var(--li-text-secondary)';
        const companyBadge = isBusiness ? '<div style="font-size:10px;background:#e8f1fb;color:#0a66c2;border-radius:10px;padding:2px 7px;margin:0 auto 4px;display:inline-block;font-weight:600;">🏢 Company</div>' : '';
        const btnState = NetworkState.getConnectionState(uid);
        const idStr = \`sugg-btn-\${uid}\`;
        return \`
        <div class="suggestion-card" style="width:140px; flex-shrink:0; padding:12px; border:1px solid var(--li-border); border-radius:8px; text-align:center;">
            <div style="display:flex; justify-content:center; margin-bottom:8px;">\${renderAvatarHtml(u.dp_url, name, 'post-avi')}</div>
            <div class="person-name-link" style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" onclick="viewUserProfile('\${uid}')">\${name}</div>
            <div style="font-size:12px; color:var(--li-text-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-bottom:12px;">\${ind}</div>
            <button id="\${idStr}" class="connect-btn \${btnState === 'pending' ? 'pending' : ''}" onclick="handleConnect('\${uid}', this)" style="width:100%; border-radius:20px; padding:4px 0;">\${btnState === 'pending' ? '✓ Pending' : '+ Connect'}</button>
        </div>\`;
    }).join('');

    if (append) el.insertAdjacentHTML('beforeend', html);
    else el.innerHTML = html;
}

function renderConnectionRoster(el, connections) {
    if (!connections || !connections.length) {
        el.innerHTML = '<div style="padding:16px; text-align:center; color:var(--li-text-secondary);">No connections found</div>';
        return;
    }
    el.innerHTML = connections.map(conn => {
        const u = conn.peer_user || {};
        const uid = escapeHtml(u.user_id || '');
        const name = escapeHtml(u.full_name || uid);
        const isBiz = u.account_type === 'business';
        const ind = isBiz ? 'Company Profile' : escapeHtml(u.industry || '');
        return \`
        <div class="connection-card connection-item" style="display:flex; padding:12px; border-bottom:1px solid var(--li-border); align-items:center;">
            \${renderAvatarHtml(u.dp_url, name, 'post-avi')}
            <div style="margin-left:12px; flex:1;">
                <div class="person-name-link" style="font-weight:600;" onclick="viewUserProfile('\${uid}')">\${name}</div>
                <div style="font-size:13px; color:var(--li-text-secondary);">\${ind}</div>
            </div>
            <button class="btn-secondary" onclick="messageUser('\${uid}')" style="border-radius:20px; padding:4px 16px;">Message</button>
        </div>\`;
    }).join('');
}

function renderMilestoneFeed(el, milestones, append = false) {
    if (!milestones || !milestones.length) {
        if (!append) el.innerHTML = '<div style="padding:16px; text-align:center; color:var(--li-text-secondary);">All caught up!</div>';
        return;
    }
    const html = milestones.map(m => {
        const act = m.actor || {};
        const title = escapeHtml(m.label || getMilestoneLabel(m));
        const dt = new Date(m.created_at).toLocaleDateString();
        return \`
        <div class="milestone-item" style="display:flex; padding:12px 16px; border-bottom:1px solid var(--li-border);">
            \${renderAvatarHtml(act.dp_url, act.full_name || 'U', 'post-avi')}
            <div style="margin-left:12px; flex:1;">
                <div style="font-weight:400; font-size:14px; line-height:1.4;">\${title}</div>
                <div style="font-size:12px; color:var(--li-text-secondary); margin-top:2px;">\${dt}</div>
            </div>
        </div>\`;
    }).join('');

    if (append) el.insertAdjacentHTML('beforeend', html);
    else el.innerHTML = html;
}
