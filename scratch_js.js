function runGlobalSearch(query) {
  const results = document.getElementById('globalSearchResults');
  const trimmed = query.trim();
  if (!trimmed) {
    results.classList.remove('open');
    results.innerHTML = '';
    return;
  }

  try {
    // Search both posts and people in parallel
    const [postsRes, usersRes] = await Promise.all([
      fetch(`/api/posts/search?q=${encodeURIComponent(trimmed)}&limit=5`, {
        headers: authHeaders()
      }),
      fetch(`/api/relationships/users/search?q=${encodeURIComponent(trimmed)}&limit=5`, {
        headers: authHeaders()
      })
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

    // Render posts
    if (posts.length > 0) {
      html += posts.map(post => `
        <div class="search-result-row" style="flex-direction: column; cursor: pointer; padding: 12px;" onclick="document.getElementById('globalSearchInput').value = ''; document.getElementById('globalSearchResults').classList.remove('open'); location.hash = '#post-${post.post_id}'">
          <div style="display: flex; gap: 10px; width: 100%; align-items: flex-start;">
            ${renderAvatarHtml(post.author?.dp_url, post.author?.full_name, 'person-avi', 'width: 32px; height: 32px; font-size: 12px; flex-shrink: 0;')}
            <div style="flex: 1; min-width: 0;">
              <div style="font-weight: 600; font-size: 13px; color: var(--li-text-primary);">${escapeHtml(post.author?.full_name || 'User')}</div>
              <div style="font-size: 12px; color: var(--li-text-secondary); margin-top: 2px; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">${escapeHtml(post.content.substring(0, 120))}</div>
              <div style="font-size: 11px; color: var(--li-text-tertiary); margin-top: 4px;">${new Date(post.created_at).toLocaleDateString()} ${getVisibilityBadge(post.visibility)}</div>
            </div>
          </div>
        </div>
      `).join('');
    }

    // Render people
    if (users.length > 0) {
      if (posts.length > 0) {
        html += '<div style="border-top: 1px solid var(--li-border); padding: 8px 0;"></div>';
      }
      html += users.map(user => {
        const relationship = user.relationship || {};
        const action = relationship.is_connected
          ? '<span class="search-result-meta">Connected</span>'
          : relationship.pending_direction === 'outgoing'
            ? '<span class="search-result-meta">Request sent</span>'
            : relationship.pending_direction === 'incoming'
              ? '<span class="search-result-meta">Request received</span>'
              : `<button class="connect-btn" onclick="event.stopPropagation(); connectUser('${escapeHtml(user.user_id)}')">Connect</button>`;

        return `
          <div class="search-result-row" onclick="viewUserProfile('${escapeHtml(user.user_id)}')">
            ${renderAvatarHtml(user.dp_url, user.full_name || user.user_id, 'person-avi', 'width: 36px; height: 36px; font-size: 14px;')}
            <div style="flex: 1; min-width: 0;">
              <div class="search-result-name">${escapeHtml(user.full_name || user.user_id)}</div>
              <div class="search-result-meta">${escapeHtml(user.industry || user.location || user.user_id)}</div>
            </div>
            ${action}
          </div>
        `;
      }).join('');
    }

    results.innerHTML = html;
    results.classList.add('open');
  } catch (err) {
    console.error('Search error:', err);
    results.innerHTML = '<div class="state-msg">Search failed.</div>';
    results.classList.add('open');
  }
}

// loadProfile is no longer needed â€” fresh data is fetched in init() via /api/auth/profile.
// Kept as a no-op to avoid reference errors from any lingering call sites.
function loadProfile() {}

// The inline profile edit form was removed from the home page in the layout refactor.
// Profile editing is now handled via /edit-profile.html.
// This block is intentionally left empty to avoid runtime errors.

function loadJobs() {
  const c = document.getElementById('jobsContainer');
  fetch('/api/jobs?limit=10')
    .then(r => r.json())
    .then(data => {
      const jobs = data.jobs || [];
      if (!jobs.length) { c.innerHTML = '<div class="state-msg">No jobs available right now.</div>'; return; }
      c.innerHTML = jobs.map(job => {
        const match = (currentUser.industry && job.industry === currentUser.industry) ? 80 : 0;
        const skills = (job.required_skills || []).slice(0, 3).map(s => `<span class="skill-tag">${s}</span>`).join('');
        const co = job.company?.full_name || 'Company';
        const coInit = co.charAt(0).toUpperCase();
        return `
        <div class="job-card" onclick="openJobDetails(${job.job_id})">
          <div class="job-card-top">
            ${renderAvatarHtml(job.company?.logo_url, co, 'job-company-logo')}
            <div class="job-info">
              <div class="job-title-text">${job.title}</div>
              <div class="job-company-name">${co}</div>
              <div class="job-meta-row">${job.location || 'Remote'} Â· ${job.industry || 'General'}</div>
              ${match ? `<div class="match-pill">${match}% match</div>` : ''}
            </div>
          </div>
          ${skills ? `<div class="job-skills-row">${skills}</div>` : ''}
          <div class="job-card-actions">
            <button class="btn-primary" onclick="event.stopPropagation(); applyJob(${job.job_id})">Apply</button>
            <button class="btn-secondary" onclick="event.stopPropagation(); saveJob(${job.job_id})">Save</button>
          </div>
        </div>`;
      }).join('');
    })
    .catch(() => { c.innerHTML = '<div class="state-msg">Failed to load jobs.</div>'; });
}

async function loadMyApplications() {
  const c = document.getElementById('myApplicationsContainer');
  if (!c) return; // element removed in new layout
  try {
    const response = await fetch('/api/jobs/my-applications', {
      headers: authHeaders()
    });
    if (!response.ok) throw new Error('Failed to load');
    const data = await response.json();
    const applications = data.data || data.applications || [];
    updateApplicationStats(applications);

    if (!applications.length) {
      c.innerHTML = '<div class="state-msg">You haven\'t applied to any jobs yet. Start applying now! ðŸš€</div>';
      return;
    }

    c.innerHTML = applications.slice(0, 5).map(app => {
      const statusColor = app.status === 'Selected' ? '#31a24c' : app.status === 'Rejected' ? '#d32f2f' : '#0a66c2';
      const statusBg = app.status === 'Selected' ? '#d4edda' : app.status === 'Rejected' ? '#f8d7da' : '#e7f3ff';
      return `
        <div style="background: white; padding: 12px; border-radius: 6px; border-left: 4px solid ${statusColor}; cursor: pointer; transition: all 0.2s;" onclick="openJobDetails('${app.job?.job_id || app.job_id}')">
          <div style="display: flex; justify-content: space-between; align-items: start;">
            <div style="flex: 1;">
              <div style="font-weight: 600; color: var(--li-text-primary); margin-bottom: 4px;">${app.job?.title || 'Job'}</div>
              <div style="font-size: 13px; color: var(--li-text-tertiary); margin-bottom: 6px;">${app.job?.company?.full_name || 'Unknown Company'}</div>
              <div style="font-size: 12px; color: var(--li-text-secondary);">Applied: ${app.applied_at ? new Date(app.applied_at).toLocaleDateString() : 'Recently'}</div>
            </div>
            <span style="background: ${statusBg}; color: ${statusColor}; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; white-space: nowrap;">${app.status}</span>
          </div>
        </div>
      `;
    }).join('');
  } catch (error) {
    if (c) c.innerHTML = '<div class="state-msg" style="color: #d32f2f;">Failed to load applications</div>';
  }
}

function updateApplicationStats(applications) {
  const stats = {
    total: applications.length,
    selected: applications.filter(a => a.status === 'Selected').length,
    rejected: applications.filter(a => a.status === 'Rejected').length
  };
  // Safely set stat elements (may not exist in all layouts)
  const setEl = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
  setEl('statsApplications', stats.total);
  setEl('statsSelected', stats.selected);
  setEl('statsRejected', stats.rejected);

  fetch('/corporate/api/companies/my-companies', { headers: authHeaders() })
    .then(r => r.ok ? r.json() : {})
    .then(data => setEl('statsCompanies', (data.companies || []).length))
    .catch(() => {});
}

function loadPeople() {
  const c = document.getElementById('recommendationsContainer');
  if (!c) return;
  c.innerHTML = '<div style="padding:16px;text-align:center;color:var(--li-text-secondary);font-size:13px;">Loading...</div>';

  fetch('/api/relationships/users/search?limit=8', { headers: authHeaders() })
    .then(r => r.json())
    .then(data => {
      const allUsers = (data.users || []);
      // Show only users the current user is NOT already following
      const users = allUsers.filter(u =>
        u.user_id !== currentUser.user_id &&
        !(u.relationship && u.relationship.is_following)
      ).slice(0, 6);

      if (!users.length) {
        c.innerHTML = '<div style="padding:16px;text-align:center;color:var(--li-text-secondary);font-size:13px;">No new suggestions right now.</div>';
        return;
      }

      c.innerHTML = users.map(u => {
        const uid = escapeHtml(u.user_id || '');
        const name = escapeHtml(u.full_name || u.user_id || 'User');
        const industry = escapeHtml(u.industry || 'ConnectSphere member');
        const otwBadge = u.is_open_to_work
          ? '<span style="display:inline-block;background:#057642;color:white;font-size:9px;font-weight:700;padding:2px 5px;border-radius:3px;margin-left:4px;vertical-align:middle;">#OpenToWork</span>'
          : '';

        // Mutual connection text â€” backend currently returns summary; mutuals not yet in API response.
        // Placeholder: show first 40 chars of summary as a stand-in until mutuals endpoint is available.
        const mutualText = u.mutual_connection_name
          ? `<div style="font-size:11px;color:var(--li-text-tertiary);margin-top:2px;">Followed by ${escapeHtml(u.mutual_connection_name)}</div>`
          : (u.summary
            ? `<div style="font-size:11px;color:var(--li-text-tertiary);margin-top:2px;">${escapeHtml(u.summary.slice(0,40))}${u.summary.length > 40 ? 'â€¦' : ''}</div>`
            : '');

        let followBtn = '';
        if (u.relationship && u.relationship.pending_direction === 'outgoing') {
          followBtn = '<button disabled style="margin-top:6px;padding:5px 14px;border:1.5px solid var(--li-border);border-radius:16px;background:transparent;color:var(--li-text-secondary);font-size:12px;font-weight:600;font-family:var(--font);cursor:default;">Requested</button>';
        } else {
          followBtn = `<button id="followBtn-${uid}" onclick="followUserFromRec('${uid}')" style="margin-top:6px;padding:5px 14px;border:1.5px solid var(--li-blue);border-radius:16px;background:transparent;color:var(--li-blue);font-size:12px;font-weight:600;font-family:var(--font);cursor:pointer;transition:background 0.15s;" onmouseover="this.style.background='var(--li-blue-light)'" onmouseout="this.style.background='transparent'">Follow</button>`;
        }

        return `<div style="display:flex;align-items:flex-start;gap:10px;padding:10px 14px;border-bottom:1px solid var(--li-border);">
          <div style="position:relative;flex-shrink:0;cursor:pointer;" onclick="viewUserProfile('${uid}')">
            ${renderAvatarHtml(u.dp_url, u.full_name || u.user_id, 'person-avi', 'width:44px;height:44px;font-size:16px;')}
          </div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:13px;font-weight:600;color:var(--li-text-primary);cursor:pointer;line-height:1.3;" onclick="viewUserProfile('${uid}')">${name}${otwBadge}</div>
            <div style="font-size:12px;color:var(--li-text-secondary);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${industry}</div>
            ${mutualText}
            ${followBtn}
          </div>
        </div>`;
      }).join('');
    })
    .catch(() => {
      c.innerHTML = '<div style="padding:16px;text-align:center;color:#d32f2f;font-size:13px;">Failed to load suggestions.</div>';
    });
}

async function followUserFromRec(userId) {
  const btn = document.getElementById('followBtn-' + userId);
  if (btn) { btn.disabled = true; btn.textContent = 'Following...'; }
  try {
    const res = await fetch(`/api/relationships/follow/${encodeURIComponent(userId)}`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' })
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (btn) { btn.textContent = 'Following'; btn.style.borderColor = 'var(--li-border)'; btn.style.color = 'var(--li-text-secondary)'; }
      initializeSocialStats();
    } else {
      if (btn) { btn.disabled = false; btn.textContent = 'Follow'; }
      alert(data.error || 'Could not follow user.');
    }
  } catch {
    if (btn) { btn.disabled = false; btn.textContent = 'Follow'; }

document.addEventListener('DOMContentLoaded', () => {
  // Char counter
  const postContentTextarea = document.getElementById('postContent');
  if (postContentTextarea) {
    postContentTextarea.addEventListener('input', () => {
      const count = postContentTextarea.value.length;
      document.getElementById('charCount').textContent = `${count} / 3000`;
      if (count > 3000) {
        postContentTextarea.value = postContentTextarea.value.slice(0, 3000);
        document.getElementById('charCount').textContent = '3000 / 3000';
      }
    });
  }

  // Media upload
  const mediaUploadArea = document.getElementById('mediaUploadArea');
  const mediaFiles = document.getElementById('mediaFiles');
  if (mediaUploadArea && mediaFiles) {
    mediaUploadArea.addEventListener('click', () => mediaFiles.click());
    mediaFiles.addEventListener('change', handleMediaSelect);
    // Drag and drop
    mediaUploadArea.addEventListener('dragover', (e) => {
      e.preventDefault();
      mediaUploadArea.style.background = 'rgba(10, 102, 194, 0.05)';
    });
    mediaUploadArea.addEventListener('dragleave', () => {
      mediaUploadArea.style.background = 'var(--li-bg)';
    });
    mediaUploadArea.addEventListener('drop', (e) => {
      e.preventDefault();
      mediaUploadArea.style.background = 'var(--li-bg)';
      mediaFiles.files = e.dataTransfer.files;
      handleMediaSelect();
    });
  }

  // Form submission
  const createPostForm = document.getElementById('createPostForm');
  if (createPostForm) {
    createPostForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await submitCreatePost();
    });
  }
});

function handleMediaSelect() {
  const mediaFiles = document.getElementById('mediaFiles');
  const mediaPreview = document.getElementById('mediaPreview');
  mediaPreview.innerHTML = '';

  if (mediaFiles.files.length > 0) {
    Array.from(mediaFiles.files).forEach((file, index) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const preview = document.createElement('div');
        preview.style.cssText = 'position: relative; width: 80px; height: 80px; border-radius: 4px; overflow: hidden;';
        preview.innerHTML = `
          <img src="${e.target.result}" style="width: 100%; height: 100%; object-fit: cover;" alt="Preview">
          <button type="button" style="position: absolute; top: 2px; right: 2px; background: rgba(0,0,0,0.6); color: white; border: none; border-radius: 50%; width: 24px; height: 24px; cursor: pointer; font-size: 16px;" onclick="removeMediaPreview(${index})">Ã—</button>
        `;
        mediaPreview.appendChild(preview);
      };
      reader.readAsDataURL(file);
    });
  }
}

function removeMediaPreview(index) {
  const mediaFiles = document.getElementById('mediaFiles');
  const dataTransfer = new DataTransfer();
  Array.from(mediaFiles.files).forEach((file, i) => {
    if (i !== index) {
      dataTransfer.items.add(file);
    }
  });
  mediaFiles.files = dataTransfer.files;
  handleMediaSelect();
}

async function submitCreatePost() {
  const postContent = document.getElementById('postContent').value.trim();
  const postVisibility = document.getElementById('postVisibility').value;
  const postLinkUrl = document.getElementById('postLinkUrl').value.trim();
  const mediaFiles = document.getElementById('mediaFiles');
  const postMsg = document.getElementById('postMsg');

  if (!postContent) {
    postMsg.innerHTML = '<div style="color: #d32f2f; padding: 10px; background: #ffebee; border-radius: 4px;">Please write something to post</div>';
    return;
  }

  try {
    // Upload media if present
    let media_urls = [];
    if (mediaFiles.files.length > 0) {
      const formData = new FormData();
      Array.from(mediaFiles.files).forEach(file => {
        formData.append('media', file);
      });

      const mediaRes = await fetch('/api/media/upload-post-media', {
        method: 'POST',
        headers: authHeaders(),
        body: formData
      });

      if (!mediaRes.ok) {
        throw new Error('Failed to upload media');
      }

      const mediaData = await mediaRes.json();
      media_urls = mediaData.media_urls || [];
    }

    // Create post
    const postData = {
      content: postContent,
      visibility: postVisibility,
      link_url: postLinkUrl || undefined,
      media_urls
    };

    const res = await fetch('/api/posts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders()
      },
      body: JSON.stringify(postData)
    });

    if (!res.ok) {
      const errorData = await res.json();
      throw new Error(errorData.error || 'Failed to create post');
    }

    const result = await res.json();
    const newPost = result.post;
    
    postMsg.innerHTML = '<div style="color: #057642; padding: 10px; background: #e7f3ee; border-radius: 4px;">âœ“ Post created successfully</div>';
    
    setTimeout(() => {
      closeCreatePostModal();
      // Prepend new post to feed (no full reload)
      if (newPost && currentTab === 'home') {
        prependPostToFeed(newPost);
      }
    }, 800);
  } catch (err) {
    console.error('Error creating post:', err);
    postMsg.innerHTML = `<div style="color: #d32f2f; padding: 10px; background: #ffebee; border-radius: 4px;">Error: ${err.message}</div>`;
  }
}


function renderPostCard(post) {
  return `
    <div class="card" data-post-id="${post.post_id}">
      <div style="padding: 16px;">
        <div style="display: flex; align-items: center; margin-bottom: 12px; justify-content: space-between;">
          <div style="display: flex; align-items: center; gap: 8px;">
            ${renderAvatarHtml(post.author?.dp_url, post.author?.full_name, 'post-avi')}
            <div>
              <div style="font-weight: 600; font-size: 14px; cursor: pointer;" onclick="viewUserProfile('${post.author?.user_id}')">${post.author?.full_name || 'User'}</div>
              <div style="font-size: 12px; color: var(--li-text-secondary);">
                ${new Date(post.created_at).toLocaleDateString()}
                <span style="margin-left: 8px;">${getVisibilityBadge(post.visibility)}</span>
              </div>
            </div>
          </div>
          ${post.author_id === (currentUser?.user_id || '') ? `
            <div style="position: relative;">
              <button class="post-menu-btn" onclick="this.nextElementSibling.classList.toggle('open')" title="More options" style="background: none; border: none; color: var(--li-text-secondary); cursor: pointer; font-size: 20px; padding: 0;">â‹¯</button>
              <div class="post-menu" onclick="this.classList.remove('open')">
                <button onclick="editPostVisibility('${post.post_id}', '${post.visibility}')" style="display: block; width: 100%; padding: 8px 16px; border: none; background: none; color: var(--li-text-primary); text-align: left; font-size: 14px; cursor: pointer; font-family: var(--font);" onmouseover="this.style.background='var(--li-bg)'" onmouseout="this.style.background='transparent'">Edit visibility</button>
                <button onclick="archivePost('${post.post_id}')" style="display: block; width: 100%; padding: 8px 16px; border: none; background: none; color: var(--li-text-primary); text-align: left; font-size: 14px; cursor: pointer; font-family: var(--font);" onmouseover="this.style.background='var(--li-bg)'" onmouseout="this.style.background='transparent'">Archive</button>
                <button onclick="deletePost('${post.post_id}')" style="display: block; width: 100%; padding: 8px 16px; border: none; background: none; color: #d32f2f; text-align: left; font-size: 14px; cursor: pointer; font-family: var(--font);" onmouseover="this.style.background='#ffebee'" onmouseout="this.style.background='transparent'">Delete</button>
              </div>
            </div>
          ` : ''}
        </div>
        <div style="margin-bottom: 12px; font-size: 14px; line-height: 1.5;">${post.content}</div>
        ${post.media_urls && post.media_urls.length > 0 ? `
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; margin-bottom: 12px;">
            ${post.media_urls.map(url => `<img src="${escapeHtml(url)}" style="width: 100%; height: auto; border-radius: 4px; object-fit: cover;" alt="Post media">`).join('')}
          </div>
        ` : ''}
        ${post.link_url ? `
          <div style="padding: 8px; background: var(--li-bg); border-radius: 4px; margin-bottom: 12px; font-size: 12px;">
            <a href="${escapeHtml(post.link_url)}" target="_blank" style="color: var(--li-blue); text-decoration: none;">ðŸ”— ${escapeHtml(post.link_url)}</a>
          </div>
        ` : ''}
        <div style="display: flex; gap: 16px; font-size: 12px; color: var(--li-text-secondary); padding-top: 12px; border-top: 1px solid var(--li-border);">
          <button id="likeBtn-${post.post_id}" onclick="toggleLike('${post.post_id}')" style="background: none; border: none; color: var(--li-text-secondary); cursor: pointer; font-size: 13px; padding: 0; font-family: var(--font);">
            <span id="likeEmoji-${post.post_id}">ðŸ‘</span> <span id="likeCount-${post.post_id}" style="cursor: pointer; text-decoration: underline;" onclick="event.stopPropagation(); openLikersModal('${post.post_id}')">${post.likes_count || 0}</span> Likes
          </button>
        </div>
      </div>
    </div>
  `;
}

function loadFeedPosts(append = false) {
  if (feedIsLoading) return;
  feedIsLoading = true;

  const feed = document.getElementById('feedPosts');
  
  // Show loading on first load
  if (!append) {
    feedOffset = 0;
    feedHasMore = true;
    feed.innerHTML = '<div class="state-msg">Loading posts...</div>';
  }

  fetch(`/api/feed?limit=${FEED_LIMIT}&offset=${feedOffset}${activeFeedFilter === 'following' ? '&filter=following' : ''}`, {
    headers: authHeaders()
  })
    .then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    })
    .then(data => {
      const posts = Array.isArray(data.posts) ? data.posts : [];
      feedIsLoading = false;

      if (!append) {
        // First load
        if (posts.length === 0) {
          feed.innerHTML = '<div class="card"><div style="padding: 24px; text-align: center; color: var(--li-text-secondary);">No posts yet. Be the first to share something!</div></div>';
          feedHasMore = false;
          return;
        }
        feed.innerHTML = posts.map(post => renderPostCard(post)).join('');
      } else {
        // Append mode (infinite scroll)
        const html = posts.map(post => renderPostCard(post)).join('');
        feed.insertAdjacentHTML('beforeend', html);
      }

      // Update pagination state
      feedOffset += posts.length;
      feedHasMore = posts.length === FEED_LIMIT;

      // Setup infinite scroll if not already done
      if (!append) {
        setupInfiniteScroll();
      }
    })
    .catch(err => {
      console.error('Error loading posts:', err);
      feedIsLoading = false;
      if (!append) {
        feed.innerHTML = '<div class="card"><div style="padding: 24px; text-align: center; color: #d32f2f;">Failed to load posts</div></div>';
      }
    });
}

function setupInfiniteScroll() {
  // Remove old sentinel if it exists
  const oldSentinel = document.getElementById('feedSentinel');
  if (oldSentinel) oldSentinel.remove();

  // Create sentinel element
  const feed = document.getElementById('feedPosts');
  const sentinel = document.createElement('div');
  sentinel.id = 'feedSentinel';
  sentinel.style.height = '20px';
  feed.appendChild(sentinel);

  // Setup IntersectionObserver for infinite scroll
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting && feedHasMore && !feedIsLoading) {
        loadFeedPosts(true); // append mode
      }
    });
  }, { threshold: 0.1 });

  observer.observe(sentinel);
}

function prependPostToFeed(post) {
  const feed = document.getElementById('feedPosts');
  
  // Check if feed is empty or has placeholder
  if (feed.innerHTML.includes('No posts yet') || feed.innerHTML.includes('Failed to load')) {
    feed.innerHTML = renderPostCard(post);
  } else {
    feed.insertAdjacentHTML('afterbegin', renderPostCard(post));
  }
  
  // Re-setup infinite scroll
  setupInfiniteScroll();
}

function getVisibilityBadge(visibility) {
  const badges = {
    'public': 'ðŸŒ Public',
    'private': 'ðŸ”’ Private',
    'archived': 'ðŸ“ Archived'
  };
  return badges[visibility] || visibility;
}

async function toggleLike(postId) {
  try {
    const likeBtn = document.getElementById(`likeBtn-${postId}`);
    const likeCountEl = document.getElementById(`likeCount-${postId}`);
    const emoji = document.getElementById(`likeEmoji-${postId}`);
    
    // Store original state for rollback
    const originalCount = parseInt(likeCountEl.textContent) || 0;
    const originalEmoji = emoji.textContent;
    
    // Check if already liked (visual indicator)
    const isCurrentlyLiked = emoji.textContent === 'â¤ï¸';
    
    // Optimistic update
    emoji.textContent = isCurrentlyLiked ? 'ðŸ‘' : 'â¤ï¸';
    if (!isCurrentlyLiked) {
      likeCountEl.textContent = originalCount + 1;
    } else {
      likeCountEl.textContent = Math.max(0, originalCount - 1);
    }

    // Make API call
    const method = isCurrentlyLiked ? 'DELETE' : 'POST';
    const res = await fetch(`/api/posts/${postId}/like`, {
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders()
      },
      body: method === 'POST' ? JSON.stringify({ reaction: 'like' }) : undefined
    });

    if (!res.ok) {
      // Rollback on error
      emoji.textContent = originalEmoji;
      likeCountEl.textContent = originalCount;
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    // Sync with server response
    likeCountEl.textContent = data.likes_count || originalCount;
  } catch (err) {
    console.error('Error toggling like:', err);
  }
}

async function openLikersModal(postId) {
  const modal = document.getElementById('likersModal');
  const likersList = document.getElementById('likersList');
  
  modal.classList.add('open');
  likersList.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--li-text-secondary);">Loading likers...</div>';

  try {
    const res = await fetch(`/api/posts/${postId}/likes`, {
      headers: authHeaders()
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    
    const data = await res.json();
    const likes = data.likes || [];

    if (likes.length === 0) {
      likersList.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--li-text-secondary);">No likes yet</div>';
      return;
    }

    likersList.innerHTML = likes.map(like => `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; border-bottom: 1px solid var(--li-border); cursor: pointer;" onclick="viewUserProfile('${like.liker.user_id}')">
        <div style="display: flex; align-items: center; gap: 12px;">
          ${renderAvatarHtml(like.liker.dp_url, like.liker.full_name, 'post-avi', 'width: 40px; height: 40px;')}
          <div>
            <div style="font-weight: 600; font-size: 14px;">${like.liker.full_name}</div>
            <div style="font-size: 12px; color: var(--li-text-secondary);">${like.liker.industry || 'Professional'}</div>
          </div>
        </div>
        <span style="font-size: 18px;">${like.reaction === 'like' ? 'ðŸ‘' : like.reaction === 'celebrate' ? 'ðŸŽ‰' : like.reaction === 'support' ? 'ðŸ’ª' : like.reaction === 'love' ? 'â¤ï¸' : like.reaction === 'insightful' ? 'ðŸ’¡' : like.reaction === 'funny' ? 'ðŸ˜‚' : 'ðŸ‘'}</span>
      </div>
    `).join('');
  } catch (err) {
    console.error('Error fetching likers:', err);
    likersList.innerHTML = '<div style="padding: 20px; text-align: center; color: #d32f2f;">Failed to load likers</div>';
  }
}

function closeLikersModal() {
  const modal = document.getElementById('likersModal');
  modal.classList.remove('open');
}

async function deletePost(postId) {
  if (!confirm('Are you sure you want to delete this post?')) return;

  try {
    const res = await fetch(`/api/posts/${postId}`, {
      method: 'DELETE',
      headers: authHeaders()
    });

    if (res.ok) {
      // Remove post card from DOM
      const postCard = document.querySelector(`[data-post-id="${postId}"]`);
      if (postCard) {
        postCard.remove();
      }
    } else {
      alert('Failed to delete post');
    }
  } catch (err) {
    console.error('Error deleting post:', err);
    alert('Error deleting post');
  }
}

async function editPostVisibility(postId, currentVisibility) {
  const newVisibility = prompt('Change visibility to:\npublic - Everyone can see this post\nprivate - Only your followers can see this\narchived - Hidden from your feed', currentVisibility);
  
  if (!newVisibility || !['public', 'private', 'archived'].includes(newVisibility)) {
    return;
  }

  try {
    const res = await fetch(`/api/posts/${postId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders()
      },
      body: JSON.stringify({ visibility: newVisibility })
    });

    if (res.ok) {
      // Remove post card since it may no longer be visible
      const postCard = document.querySelector(`[data-post-id="${postId}"]`);
      if (postCard) {
        postCard.remove();
      }
    } else {
      alert('Failed to update post visibility');
    }
  } catch (err) {
    console.error('Error updating post visibility:', err);
    alert('Error updating post visibility');
  }
}

async function archivePost(postId) {
  if (!confirm('Archive this post? It will be hidden from your feed.')) return;

  try {
    const res = await fetch(`/api/posts/${postId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders()
      },
      body: JSON.stringify({ visibility: 'archived' })
    });

    if (res.ok) {
      // Remove post card from DOM (archived posts are hidden)
      const postCard = document.querySelector(`[data-post-id="${postId}"]`);
      if (postCard) {
        postCard.remove();
      }
    } else {
      alert('Failed to archive post');
    }
  } catch (err) {
    console.error('Error archiving post:', err);
    alert('Error archiving post');
  }
}

function editPost(postId) {
  alert('Edit functionality will be implemented in a future update');
}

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
                    const u2 = c.user || c.peer_user || {}; const name = (u2.full_name || u2.user_id || '').toLowerCase();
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
    const url = cursor ? `/api/discover/people?cursor=${encodeURIComponent(cursor)}` : '/api/discover/people';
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
    const url = cursor ? `/api/network/milestones?cursor=${encodeURIComponent(cursor)}` : '/api/network/milestones';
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
        const res = await fetch(`/api/relationships/connections/request/${userId}`, {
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
        const res = await fetch(`/api/relationships/connections/${requestId}/accept`, {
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
        const res = await fetch(`/api/relationships/requests/${requestId}`, {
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
        pending:  { label: 'âœ“ Pending',  cls: 'connect-btn pending',  disabled: true  },
        accepted: { label: 'âœ“ Connected',cls: 'connect-btn connected', disabled: true  }
    };
    const { label, cls, disabled } = configs[state] || configs.none;
    el.className = cls;
    el.textContent = label;
    el.disabled = disabled;
}

const renderInviteSkeleton = (count = 3) => Array.from({ length: count }, () => `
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
    </div>`).join('');

const renderSuggestionSkeleton = (count = 4) => Array.from({ length: count }, () => `
    <div class="suggestion-sk">
      <div class="skeleton suggestion-sk-avi"></div>
      <div class="skeleton suggestion-sk-line" style="width:80%"></div>
      <div class="skeleton suggestion-sk-line" style="width:55%"></div>
      <div class="skeleton suggestion-sk-btn" style="width:100%"></div>
    </div>`).join('');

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
        console.error(`[${sectionName}] render error`, err);
        container.innerHTML = `
            <div class="state-msg" style="padding:20px 16px;">
              <div style="font-size:20px;margin-bottom:8px;">âš ï¸</div>
              <div style="font-weight:600;color:var(--li-text-primary);">Couldn't load ${sectionName}</div>
              <div style="font-size:12px;color:var(--li-text-secondary);margin-top:4px;">
                  <button onclick="loadNetwork()" style="color:var(--li-blue);background:none;border:none;cursor:pointer;font:inherit;font-size:12px;">
                    Try again
                  </button>
              </div>
            </div>`;
    }
}

function showToast(message, type = 'default', durationMs = 3000) {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = `toast${type === 'error' ? ' error' : ''}`;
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
        new_project:      `${name} launched a new project: ${p.title} ðŸš€`,
        contest_win:      `${name} won ${p.position} place at ${p.contest_name} ðŸ†`,
        skill_added:      `${name} added ${p.skill_name} to their skillset`,
        new_role:         `${name} started a new role as ${p.title} at ${p.company}`,
        education_update: `${name} updated their education`,
        open_to_work:     `${name} is open to new opportunities ðŸŸ¢`
    }
    return labels[event.event_type] ?? `${name} has an update`;
}

// --- Component Renderers ---
function renderNetworkShell() {
    return `
    <div id="networkPage" style="display:flex;flex-direction:column;gap:8px;">
      <!-- Invitation Manager -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--li-border);">
          <span style="font-size:15px;font-weight:600;">Invitations</span>
          <span id="inviteCount" style="font-size:13px;color:var(--li-text-secondary);margin-left:6px;"></span>
        </div>
        <div id="invitationSection">${renderInviteSkeleton(3)}</div>
      </div>
      <!-- Discovery Carousel -->
      <div class="card">
        <div style="padding:12px 16px 8px;border-bottom:1px solid var(--li-border);">
          <span style="font-size:15px;font-weight:600;">People You May Know</span>
        </div>
        <div style="overflow-x:auto;padding:12px 16px;">
          <div id="suggestionsList" style="display:flex;gap:12px;min-width:max-content;">
            ${renderSuggestionSkeleton(4)}
          </div>
          <div id="suggestionSentinel" style="width:1px;height:1px;flex-shrink:0;"></div>
        </div>
      </div>
      <!-- Connection Roster -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--li-border); display:flex;align-items:center;justify-content:space-between;">
          <span style="font-size:15px;font-weight:600;">My Connections</span>
          <input id="rosterSearch" type="text" placeholder="Search connectionsâ€¦" style="border:1px solid var(--li-border);border-radius:20px; padding:5px 12px;font-family:var(--font);font-size:13px; outline:none;width:180px;" />
        </div>
        <div id="rosterSection">${renderInviteSkeleton(4)}</div>
      </div>
      <!-- Milestone Feed -->
      <div class="card">
        <div style="padding:12px 16px;border-bottom:1px solid var(--li-border);">
          <span style="font-size:15px;font-weight:600;">Network Catch-up</span>
        </div>
        <div id="milestoneSection">${renderInviteSkeleton(3)}</div>
        <div id="milestoneSentinel" style="height:1px;"></div>
      </div>
    </div>`;
}

function renderInvitationManager(el, invites) {
    const inviteCountEl = document.getElementById('inviteCount');
    if (inviteCountEl) inviteCountEl.textContent = invites.length > 0 ? `(${invites.length})` : '';

    if (!invites || !invites.length) {
        el.innerHTML = '<div style="padding:16px; color:var(--li-text-secondary); text-align:center;">No pending invitations</div>';
        return;
    }
    
    el.innerHTML = invites.map(req => {
        const u = req.requester || {};
        const uid = escapeHtml(u.user_id || '');
        const name = escapeHtml(u.full_name || uid);
        const ind = escapeHtml(u.industry || '');
        return `
        <div class="connection-item invite-card" style="display:flex; padding:12px; border-bottom:1px solid var(--li-border);">
            ${renderAvatarHtml(u.dp_url, name, 'post-avi')}
            <div style="margin-left:12px; flex:1; display:flex; flex-direction:column;">
                <span class="person-name-link" style="font-weight:600;" onclick="viewUserProfile('${uid}')">${name}</span>
                <span style="font-size:13px; color:var(--li-text-secondary);">${ind}</span>
                <div style="margin-top:8px; display:flex; gap:8px;">
                    <button class="btn-primary" onclick="handleAcceptInvite('${req.request_id}', this.closest('.invite-card'))" style="border-radius:20px; padding:4px 16px;">Accept</button>
                    <button class="btn-secondary" onclick="handleIgnoreInvite('${req.request_id}', this.closest('.invite-card'))" style="border-radius:20px; padding:4px 16px;">Ignore</button>
                </div>
            </div>
        </div>`;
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
        const ind = escapeHtml(u.industry || '');
        const btnState = NetworkState.getConnectionState(uid);
        const idStr = `sugg-btn-${uid}`;
        return `
        <div class="suggestion-card" style="width:140px; flex-shrink:0; padding:12px; border:1px solid var(--li-border); border-radius:8px; text-align:center;">
            <div style="display:flex; justify-content:center; margin-bottom:8px;">${renderAvatarHtml(u.dp_url, name, 'post-avi')}</div>
            <div class="person-name-link" style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" onclick="viewUserProfile('${uid}')">${name}</div>
            <div style="font-size:12px; color:var(--li-text-secondary); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-bottom:12px;">${ind}</div>
            <button id="${idStr}" class="connect-btn ${btnState === 'pending' ? 'pending' : ''}" onclick="handleConnect('${uid}', this)" style="width:100%; border-radius:20px; padding:4px 0;">${btnState === 'pending' ? 'âœ“ Pending' : '+ Connect'}</button>
        </div>`;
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
        // API returns conn.user (not conn.peer_user)
        const u = conn.user || conn.peer_user || {};
        const uid = escapeHtml(u.user_id || '');
        const name = escapeHtml(u.full_name || u.user_id || 'User');
        const ind = escapeHtml(u.industry || u.location || '');
        return `
        <div class="connection-card connection-item" style="display:flex; padding:12px; border-bottom:1px solid var(--li-border); align-items:center;">
            ${renderAvatarHtml(u.dp_url, name, 'post-avi')}
            <div style="margin-left:12px; flex:1;">
                <div class="person-name-link" style="font-weight:600; cursor:pointer;" onclick="viewUserProfile('${uid}')">${name}</div>
                <div style="font-size:13px; color:var(--li-text-secondary);">${ind}</div>
            </div>
            <button class="btn-secondary" style="border-radius:20px; padding:4px 16px; flex-shrink:0;"
                onclick="messageUser('${uid}', '${name}')">Message</button>
        </div>`;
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
        return `
        <div class="milestone-item" style="display:flex; padding:12px 16px; border-bottom:1px solid var(--li-border);">
            ${renderAvatarHtml(act.dp_url, act.full_name || 'U', 'post-avi')}
            <div style="margin-left:12px; flex:1;">
                <div style="font-weight:400; font-size:14px; line-height:1.4;">${title}</div>
                <div style="font-size:12px; color:var(--li-text-secondary); margin-top:2px;">${dt}</div>
            </div>
        </div>`;
    }).join('');

    if (append) el.insertAdjacentHTML('beforeend', html);
    else el.innerHTML = html;
}

function loadJobsTab() {
  const jobs = document.getElementById('jobsContent');
  // Add filter bar if not present
  if (!jobs.querySelector('.job-filter-bar')) {
    jobs.insertAdjacentHTML('afterbegin', `
      <div class="job-filter-bar">
        <input type="text" id="jobSearch" placeholder="🔍  Search jobs, companies…" oninput="filterJobCards()" style="flex:1;">
        <select id="jobLocationFilter" onchange="filterJobCards()">
          <option value="">All Locations</option>
        </select>
      </div>
      <div id="jobCardsList"></div>
    `);
  }
  fetch('/api/jobs?limit=20')
    .then(r => r.json())
    .then(data => {
      const jobList = data.jobs || [];
      window._allJobsData = jobList;
      // Populate location filter
      const locs = [...new Set(jobList.map(j => j.location).filter(Boolean))];
      const locSel = document.getElementById('jobLocationFilter');
      if (locSel) locs.forEach(l => { const o = document.createElement('option'); o.value = l; o.textContent = l; locSel.appendChild(o); });
      renderJobCards(jobList);
    })
    .catch(() => {
      const list = document.getElementById('jobCardsList') || jobs;
      list.innerHTML = '<div style="text-align:center;padding:32px;color:var(--li-text-secondary);">Error loading jobs</div>';
    });
}

function filterJobCards() {
  const q = (document.getElementById('jobSearch')?.value || '').toLowerCase();
  const loc = document.getElementById('jobLocationFilter')?.value || '';
  const filtered = (window._allJobsData || []).filter(j =>
    (!q || (j.title||'').toLowerCase().includes(q) || (j.company?.full_name||'').toLowerCase().includes(q))
    && (!loc || j.location === loc)
  );
  renderJobCards(filtered);
}

function renderJobCards(jobList) {
  const list = document.getElementById('jobCardsList');
  if (!list) return;
  if (!jobList.length) {
    list.innerHTML = '<div style="text-align:center;padding:40px;color:var(--li-text-secondary);font-size:14px;">No jobs found</div>';
    return;
  }
  list.innerHTML = jobList.map(job => {
    const logoHtml = job.company?.logo_url
      ? `<img src="${escapeHtml(job.company.logo_url)}" alt="${escapeHtml(job.company.full_name||'')}" loading="lazy">`
      : (job.company?.full_name || 'J').charAt(0).toUpperCase();
    const deadline = job.open_till ? new Date(job.open_till).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}) : '';
    const posted = job.opened_at ? new Date(job.opened_at).toLocaleDateString('en-US',{month:'short',day:'numeric'}) : '';
    return `
      <div class="job-li-card">
        <div class="job-li-card-inner">
          <div class="job-li-logo">${logoHtml}</div>
          <div class="job-li-info">
            <div class="job-li-title">${escapeHtml(job.title)}</div>
            <div class="job-li-company">${escapeHtml(job.company?.full_name || 'Company')} · ${escapeHtml(job.location || 'Remote')}</div>
            <div class="job-li-meta">
              ${job.industry ? `<span>🏭 ${escapeHtml(job.industry)}</span>` : ''}
              ${job.salary ? `<span>💰 ${escapeHtml(job.salary)}</span>` : ''}
              ${posted ? `<span>📅 Posted ${escapeHtml(posted)}</span>` : ''}
              ${deadline ? `<span>⏰ Closes ${escapeHtml(deadline)}</span>` : ''}
            </div>
            ${job.summary ? `<div class="job-li-summary">${escapeHtml(job.summary)}</div>` : ''}
          </div>
        </div>
        <div class="job-li-footer">
          <span class="job-li-date">Job ID: ${escapeHtml(job.job_id)}</span>
          <button class="job-apply-btn" id="applybtn-${escapeHtml(job.job_id)}" onclick="applyForJob('${escapeHtml(job.job_id)}', this)">Apply Now</button>
        </div>
      </div>`;
  }).join('');
}

async function applyForJob(jobId, btn) {
  try {
    const token = localStorage.getItem('authToken');
    const response = await fetch('/api/jobs/apply', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ job_id: jobId })
    });
    
    if (response.ok) {
      if (btn) { btn.textContent = '✓ Applied'; btn.classList.add('applied'); btn.disabled = true; }
      else alert('Application submitted successfully!');
    } else {
      const err = await response.json();
      alert('Application failed: ' + (err.error || 'Unknown error'));
    }
  } catch (error) {
    alert('Network error: ' + error.message);
  }
}

// ─── CHAT / MESSAGING ────────────────────────────────────────────────────────

// ── State ────────────────────────────────────────────────────────────────────
const _seenMsgIds = new Set();
let _bgPollTimer = null; // background unread badge poller (all tabs)
let _cpConnections = []; // cached connections for picker
let _cpThreadMap = {};   // peerId -> thread info for picker

// ── Chat Picker ───────────────────────────────────────────────────────────────
async function openChatPicker() {
  const overlay = document.getElementById('chatPickerOverlay');
  if (!overlay) return;
  overlay.classList.add('open');
  document.getElementById('chatPickerSearch').value = '';
  document.getElementById('chatPickerSearch').focus();
  await loadChatPickerConnections();
}

function closeChatPicker() {
  const panel = document.getElementById('chatPickerPanel');
  const overlay = document.getElementById('chatPickerOverlay');
  if (!panel || !overlay) return;
  panel.classList.add('closing');
  setTimeout(() => {
    overlay.classList.remove('open');
    panel.classList.remove('closing');
  }, 220);
}

async function loadChatPickerConnections() {
  const list = document.getElementById('chatPickerList');
  if (!list) return;
  list.innerHTML = '<div class="chat-picker-empty"><div class="chat-picker-empty-icon">⏳</div>Loading connections…</div>';
  try {
    // Fetch connections and threads in parallel
    const [connRes, threadRes] = await Promise.all([
      fetch('/api/network/connections', { headers: authHeaders() }).catch(() => null),
      fetch('/api/messages/threads', { headers: authHeaders() }).catch(() => null)
    ]);

    // Build thread map from threads response
    _cpThreadMap = {};
    if (threadRes && threadRes.ok) {
      const td = await threadRes.json();
      (td.threads || []).forEach(t => { _cpThreadMap[t.peer_id] = t; });
    }

    // Try multiple endpoints for connections
    let connections = [];
    if (connRes && connRes.ok) {
      const cd = await connRes.json();
      connections = cd.connections || cd.data || cd || [];
    }

    // Fallback: try relationships/connections
    if (!connections.length) {
      const r2 = await fetch('/api/relationships/connections', { headers: authHeaders() }).catch(() => null);
      if (r2 && r2.ok) {
        const rd = await r2.json();
        connections = Array.isArray(rd) ? rd : (rd.connections || rd.data || []);
      }
    }

    _cpConnections = connections;
    renderChatPickerList(connections);
  } catch (e) {
    list.innerHTML = '<div class="chat-picker-empty"><div class="chat-picker-empty-icon">⚠️</div>Could not load connections.</div>';
  }
}

function renderChatPickerList(connections) {
  const list = document.getElementById('chatPickerList');
  if (!list) return;
  if (!connections.length) {
    list.innerHTML = '<div class="chat-picker-empty"><div class="chat-picker-empty-icon">🤝</div>No connections yet.<br>Connect with people to start chatting!</div>';
    return;
  }

  // Sort: those with existing threads first (by recency), then rest alphabetically
  const withThread = connections.filter(c => {
    const uid = extractUserId(c);
    return uid && _cpThreadMap[uid];
  }).sort((a, b) => {
    const ta = _cpThreadMap[extractUserId(a)];
    const tb = _cpThreadMap[extractUserId(b)];
    return new Date(tb.last_time) - new Date(ta.last_time);
  });
  const withoutThread = connections.filter(c => {
    const uid = extractUserId(c);
    return uid && !_cpThreadMap[uid];
  }).sort((a, b) => extractName(a).localeCompare(extractName(b)));
  const sorted = [...withThread, ...withoutThread];

  list.innerHTML = sorted.map(conn => {
    const uid = extractUserId(conn);
    const name = extractName(conn);
    const dp = extractDp(conn);
    const thread = uid ? _cpThreadMap[uid] : null;
    const unread = thread ? (thread.unread_count || 0) : 0;
    const lastTime = thread ? formatChatTime(thread.last_time) : '';
    const preview = thread ? escapeHtml((thread.last_message || '').slice(0, 40)) : '';
    const initial = (name || '?').charAt(0).toUpperCase();
    const avatarHtml = dp
      ? `<img src="${escapeHtml(dp)}" alt="${escapeHtml(name)}" onerror="this.parentNode.textContent='${initial}'">`
      : initial;
    return `<div class="chat-picker-user" onclick="pickChatUser('${escapeHtml(uid)}','${escapeHtml(name)}')">
      <div class="chat-picker-user-avatar">${avatarHtml}</div>
      <div class="chat-picker-user-info">
        <div class="chat-picker-user-name">${escapeHtml(name)}</div>
        <div class="chat-picker-user-sub">${preview || 'Start a conversation'}</div>
      </div>
      <div class="chat-picker-user-right">
        ${lastTime ? `<span class="chat-picker-last-time">${escapeHtml(lastTime)}</span>` : ''}
        ${unread > 0 ? `<span class="chat-picker-unread-badge">${unread > 9 ? '9+' : unread}</span>` : ''}
      </div>
    </div>`;
  }).join('');
}

function filterChatPickerList(query) {
  const q = query.trim().toLowerCase();
  if (!q) { renderChatPickerList(_cpConnections); return; }
  const filtered = _cpConnections.filter(c => extractName(c).toLowerCase().includes(q));
  renderChatPickerList(filtered);
}

function pickChatUser(uid, name) {
  closeChatPicker();
  setTimeout(() => {
    if (currentTab !== 'messaging') switchTab('messaging');
    openChat(uid, name);
  }, 60);
}

// Helper: extract user id from various connection shapes
function extractUserId(conn) {
  if (!conn) return null;
  const u = conn.user || conn.peer_user || conn.connected_user || conn;
  return u.user_id || u.id || conn.user_id || conn.id || null;
}
function extractName(conn) {
  if (!conn) return '';
  const u = conn.user || conn.peer_user || conn.connected_user || conn;
  return u.full_name || u.name || conn.full_name || conn.name || '';
}
function extractDp(conn) {
  if (!conn) return null;
  const u = conn.user || conn.peer_user || conn.connected_user || conn;
  return u.dp_url || u.profile_picture || conn.dp_url || null;
}

// ── Time formatting ───────────────────────────────────────────────────────────
function formatChatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const diffDays = Math.floor((now - d) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatMsgTime(dateStr) {
  const d = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor((now - d) / 86400000);
  if (diffDays === 0) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Yesterday ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// ── Thread list ───────────────────────────────────────────────────────────────
async function loadMessageThreads() {
  const threads = document.getElementById('messageThreads');
  if (!threads) return;
  try {
    const res = await fetch('/api/messages/threads', { headers: authHeaders() });
    if (res.status === 401) { renderThreadList([]); return; }
    if (!res.ok) throw new Error('failed');
    const data = await res.json();
    renderThreadList(data.threads || []);
    // Update picker thread map
    (data.threads || []).forEach(t => { _cpThreadMap[t.peer_id] = t; });
  } catch (e) {
    // Show empty state on error rather than scary error message
    threads.innerHTML = '<div class="chat-empty"><div class="chat-empty-icon">✉️</div><div>No messages yet.<br>Click <b>+</b> to start chatting!</div></div>';
  }
}

function renderThreadList(threads) {
  const totalUnread = threads.reduce((s, t) => s + (t.unread_count || 0), 0);
  updateMsgNavBadge(totalUnread);

  const badge = document.getElementById('unreadBadgeTotal');
  if (badge) {
    badge.textContent = totalUnread > 9 ? '9+' : totalUnread;
    badge.style.display = totalUnread > 0 ? 'inline-block' : 'none';
  }

  const el = document.getElementById('messageThreads');
  if (!el) return;

  if (!threads.length) {
    el.innerHTML = '<div class="chat-empty"><div class="chat-empty-icon">✉️</div><div>No messages yet.</div><button class="chat-empty-action" onclick="openChatPicker()">Start a conversation</button></div>';
    return;
  }

  const activePeer = window.currentChatUser;
  el.innerHTML = threads.map(t => {
    const isActive = t.peer_id === activePeer;
    const unread = t.unread_count || 0;
    const unreadDot = unread > 0
      ? `<span class="chat-thread-unread-dot">${unread > 9 ? '9+' : unread}</span>`
      : '';
    const avatarHtml = renderAvatarHtml(t.peer_dp, t.peer_name, 'post-avi', 'flex-shrink:0;');
    return `
    <div onclick="openChat('${escapeHtml(t.peer_id)}','${escapeHtml(t.peer_name)}')"
      class="chat-thread-item${isActive ? ' active' : ''}${unread > 0 ? ' has-unread' : ''}">
      ${avatarHtml}
      <div class="chat-thread-info">
        <div class="chat-thread-top">
          <span class="chat-thread-name">${escapeHtml(t.peer_name)}</span>
          <span class="chat-thread-time">${formatChatTime(t.last_time)}</span>
        </div>
        <div class="chat-thread-bottom">
          <span class="chat-thread-preview">${escapeHtml((t.last_message || '').slice(0, 45))}</span>
          ${unreadDot}
        </div>
      </div>
    </div>`;
  }).join('');
}

// ── Open chat ─────────────────────────────────────────────────────────────────
async function openChat(peerId, peerName) {
  if (!peerId) return;

  window.currentChatUser = peerId;
  window.currentChatPeerName = peerName || peerId;

  // Update header
  const headerName = document.getElementById('chatHeaderName');
  if (headerName) headerName.textContent = window.currentChatPeerName;

  const headerSub = document.getElementById('chatHeaderSub');
  if (headerSub) headerSub.innerHTML = '<span class="chat-online-pill"><span class="chat-online-dot-sm"></span>Connected</span>';

  // Avatar in header - try to get dp_url from thread map
  const headerAvi = document.getElementById('chatHeaderAvatar');
  if (headerAvi) {
    const thread = _cpThreadMap[peerId];
    const dp = thread ? thread.peer_dp : null;
    const initial = (window.currentChatPeerName || '?').charAt(0).toUpperCase();
    if (dp) {
      headerAvi.innerHTML = `<img src="${escapeHtml(dp)}" alt="${escapeHtml(initial)}" style="width:100%;height:100%;object-fit:cover;" onerror="this.parentNode.textContent='${initial}'">`;
    } else {
      headerAvi.textContent = initial;
    }
  }

  const inputArea = document.getElementById('chatInputArea');
  if (inputArea) inputArea.style.display = 'block';

  const chatEl = document.getElementById('chatMessages');
  if (chatEl) chatEl.innerHTML = '<div class="chat-empty"><div style="font-size:24px">⏳</div><div>Loading…</div></div>';

  // Update active state in sidebar
  document.querySelectorAll('.chat-thread-item').forEach(item => {
    item.classList.remove('active');
    if (item.onclick && item.onclick.toString().includes(peerId)) item.classList.add('active');
  });

  await fetchAndRenderMessages(peerId);
  loadMessageThreads();
  startPolling(peerId);
  setTimeout(() => document.getElementById('messageInput')?.focus(), 80);
}

// ── Fetch & render messages ───────────────────────────────────────────────────
async function fetchAndRenderMessages(peerId) {
  try {
    const res = await fetch(`/api/messages/conversation/${encodeURIComponent(peerId)}?limit=50`, { headers: authHeaders() });
    if (res.status === 403) {
      // Not connected - show friendly message
      const chatEl = document.getElementById('chatMessages');
      if (chatEl) chatEl.innerHTML = '<div class="chat-empty"><div class="chat-empty-icon">🔒</div><div>Connect with this user to start messaging</div></div>';
      return;
    }
    if (!res.ok) throw new Error('failed');
    const data = await res.json();
    const msgs = data.messages || [];
    // Seed seen IDs so we don't re-notify on open
    msgs.forEach(msg => {
      const id = msg.message_id || msg.id || (msg.sender_id + '_' + msg.created_at);
      _seenMsgIds.add(id);
    });
    renderMessages(msgs);
    if (msgs.length) chatLastMsgTime = msgs[msgs.length - 1].created_at;
  } catch (e) {
    const chatEl = document.getElementById('chatMessages');
    if (chatEl) chatEl.innerHTML = '<div class="chat-empty"><div class="chat-empty-icon">👋</div><div>No messages yet. Say hello!</div></div>';
  }
}

function renderMessages(msgs) {
  const chatEl = document.getElementById('chatMessages');
  if (!chatEl) return;

  if (!msgs.length) {
    chatEl.innerHTML = '<div class="chat-empty"><div class="chat-empty-icon">👋</div><div>No messages yet. Say hello!</div></div>';
    return;
  }

  const myId = currentUser?.user_id;
  let lastDate = '';
  let lastSender = null;

  chatEl.innerHTML = msgs.map((msg, i) => {
    const isMe = msg.sender_id === myId;
    const d = new Date(msg.created_at);
    const dateLabel = d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
    let sep = '';
    if (dateLabel !== lastDate) {
      lastDate = dateLabel;
      sep = `<div class="chat-date-sep"><span>${escapeHtml(dateLabel)}</span></div>`;
    }
    const senderChanged = msg.sender_id !== lastSender;
    lastSender = msg.sender_id;
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const groupGap = senderChanged && i > 0 && !sep ? ' chat-msg-group-gap' : '';
    return `${sep}
    <div class="chat-msg-row ${isMe ? 'me' : 'them'}${groupGap}">
      <div class="chat-bubble ${isMe ? 'me' : 'them'}">${escapeHtml(msg.content)}</div>
      <span class="chat-bubble-time">${timeStr}</span>
    </div>`;
  }).join('');

  // Smooth scroll to bottom
  requestAnimationFrame(() => { chatEl.scrollTop = chatEl.scrollHeight; });
}

// ── Notification sound ────────────────────────────────────────────────────────
let _audioCtx = null;
function playNotificationSound() {
  try {
    if (!_audioCtx) _audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = _audioCtx.createOscillator();
    const gain = _audioCtx.createGain();
    osc.connect(gain);
    gain.connect(_audioCtx.destination);
    osc.frequency.setValueAtTime(880, _audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, _audioCtx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.15, _audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, _audioCtx.currentTime + 0.3);
    osc.start(_audioCtx.currentTime);
    osc.stop(_audioCtx.currentTime + 0.3);
  } catch(e) { /* audio not available */ }
}

// ── Push notifications ────────────────────────────────────────────────────────
let _notifPermission = null;
async function requestNotifPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') { _notifPermission = 'granted'; return; }
  if (Notification.permission !== 'denied') {
    _notifPermission = await Notification.requestPermission();
  }
}

function showPushNotification(title, body) {
  if (_notifPermission !== 'granted') return;
  if (!document.hidden && currentTab === 'messaging') return;
  try {
    const n = new Notification(title, { body, icon: '/favicon.ico', tag: 'cs-chat' });
    n.onclick = () => { window.focus(); switchTab('messaging'); n.close(); };
    setTimeout(() => n.close(), 5000);
  } catch(e) { /* ignore */ }
}

// ── In-app toast ──────────────────────────────────────────────────────────────
let _toastTimer = null;
function showChatToast(name, preview, peerId, peerName) {
  const ex = document.getElementById('chatToastBanner');
  if (ex) ex.remove();
  if (_toastTimer) { clearTimeout(_toastTimer); _toastTimer = null; }

  const div = document.createElement('div');
  div.id = 'chatToastBanner';
  div.style.cssText = 'position:fixed;bottom:80px;right:24px;z-index:9999;background:#fff;border-radius:14px;padding:12px 16px;box-shadow:0 8px 32px rgba(0,0,0,0.18);display:flex;align-items:center;gap:12px;max-width:300px;border-left:4px solid #0a66c2;cursor:pointer;animation:chatToastIn 0.3s cubic-bezier(0.34,1.56,0.64,1);font-family:var(--font);';
  const initial = (name || '?').charAt(0).toUpperCase();
  div.innerHTML = `
    <div style="width:36px;height:36px;border-radius:50%;background:#0a66c2;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;flex-shrink:0;">${initial}</div>
    <div style="flex:1;min-width:0;">
      <div style="font-weight:700;font-size:13px;color:#0a0a0a;margin-bottom:2px;">${escapeHtml(name)}</div>
      <div style="font-size:12px;color:#555;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(preview)}</div>
    </div>
    <button onclick="event.stopPropagation();document.getElementById('chatToastBanner').remove();" style="background:none;border:none;cursor:pointer;color:#aaa;font-size:18px;padding:0;line-height:1;flex-shrink:0;">×</button>`;
  div.addEventListener('click', () => {
    div.remove();
    switchTab('messaging');
    setTimeout(() => openChat(peerId, peerName), 60);
  });
  document.body.appendChild(div);
  _toastTimer = setTimeout(() => { if (div.parentNode) div.remove(); }, 6000);
}

// ── Handle new messages ───────────────────────────────────────────────────────
function handleNewMessages(msgs, peerId) {
  if (!msgs.length) return false;
  const myId = currentUser ? currentUser.user_id : null;
  let hasNew = false;
  let lastNewMsg = null;
  msgs.forEach(msg => {
    const id = msg.message_id || msg.id || (msg.sender_id + '_' + msg.created_at);
    if (_seenMsgIds.has(id)) return;
    _seenMsgIds.add(id);
    if (msg.sender_id !== myId) { hasNew = true; lastNewMsg = msg; }
  });
  if (hasNew && lastNewMsg) {
    const senderName = window.currentChatPeerName || 'New message';
    playNotificationSound();
    showPushNotification(senderName, (lastNewMsg.content || '').slice(0, 80));
    if (document.hidden || currentTab !== 'messaging') {
      showChatToast(senderName, (lastNewMsg.content || '').slice(0, 60), peerId, senderName);
    }
  }
  return hasNew;
}

// ── Polling ───────────────────────────────────────────────────────────────────
// Chat poll: runs while messaging tab is open with a conversation selected
function startPolling(peerId) {
  stopPolling();
  chatPollTimer = setInterval(async () => {
    if (window.currentChatUser !== peerId) { stopPolling(); return; }
    try {
      const res = await fetch(`/api/messages/conversation/${encodeURIComponent(peerId)}?limit=50`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      const msgs = data.messages || [];
      if (!msgs.length) return;
      const latestTime = msgs[msgs.length - 1].created_at;
      if (latestTime !== chatLastMsgTime) {
        chatLastMsgTime = latestTime;
        handleNewMessages(msgs, peerId);
        renderMessages(msgs);
        loadMessageThreads();
      }
    } catch (e) { /* ignore poll errors */ }
  }, 3000);
}

function stopPolling() {
  if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; }
}

// Background unread badge poll (runs always, lightweight)
function startBgPoll() {
  if (_bgPollTimer) return;
  _bgPollTimer = setInterval(async () => {
    if (!localStorage.getItem('authToken') && !localStorage.getItem('token')) return;
    try {
      const r1 = await fetch('/api/messages/unread-count', { headers: authHeaders() });
      if (r1.ok) { const d = await r1.json(); updateMsgNavBadge(d.unread_count || 0); }
    } catch (e) {}
    try {
      const r2 = await fetch('/api/notifications/unread-count', { headers: authHeaders() });
      if (r2.ok) { const d = await r2.json(); if (typeof d.unread_count === "number") updateNotifBadge(d.unread_count); }
    } catch (e) {}
  }, 20000);
}

function stopBgPoll() {
  if (_bgPollTimer) { clearInterval(_bgPollTimer); _bgPollTimer = null; }
}

// ── Send message ──────────────────────────────────────────────────────────────
async function sendMessage() {
  const input = document.getElementById('messageInput');
  const content = (input?.value || '').trim();
  if (!content) return;

  if (!window.currentChatUser) {
    return;
  }

  const chatEl = document.getElementById('chatMessages');
  const tempId = '__temp__' + Date.now();
  const tempDiv = document.createElement('div');
  tempDiv.className = 'chat-msg-row me';
  tempDiv.id = tempId;
  tempDiv.style.opacity = '0.55';
  tempDiv.innerHTML = `<div class="chat-bubble me">${escapeHtml(content)}</div><span class="chat-bubble-time">Sending…</span>`;
  if (chatEl) {
    chatEl.appendChild(tempDiv);
    requestAnimationFrame(() => { chatEl.scrollTop = chatEl.scrollHeight; });
  }

  input.value = '';
  input.style.height = 'auto';
  input.focus();

  try {
    const res = await fetch('/api/messages/send', {
      method: 'POST',
      headers: { ...authHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ receiver_id: window.currentChatUser, content })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'send failed');
    }
    await fetchAndRenderMessages(window.currentChatUser);
    loadMessageThreads();
  } catch (e) {
    const t = document.getElementById(tempId);
    if (t) t.remove();
    input.value = content;
    const msg = e.message || 'Failed to send message.';
    // Show inline error instead of alert
    const errDiv = document.createElement('div');
    errDiv.style.cssText = 'color:#d32f2f;font-size:12px;padding:4px 16px;';
    errDiv.textContent = msg;
    document.getElementById('chatInputArea')?.prepend(errDiv);
    setTimeout(() => errDiv.remove(), 4000);
  }
}

// ── messageUser (called from network tab) ─────────────────────────────────────
function onNavMessagingClick() {
  switchTab('messaging');
  // If no active conversation, open the picker after a short delay
  if (!window.currentChatUser) {
    setTimeout(openChatPicker, 180);
  }
}

function messageUser(userId, userName) {
  if (!userId) return;

  if (!userName || userName === userId) {
    if (window.NetworkState && window.NetworkState.rosterConnections) {
      const conn = NetworkState.rosterConnections.find(c => (c.user || c.peer_user || {}).user_id === userId);
      if (conn) { const u = conn.user || conn.peer_user || {}; userName = u.full_name || userId; }
    }
  }
  userName = userName || userId;

  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));
  const msgTab = document.getElementById('messagingTab');
  if (msgTab) msgTab.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(item => {
    item.classList.toggle('active', (item.textContent || '').trim().toLowerCase().includes('messaging'));
  });
  currentTab = 'messaging';
  loadMessageThreads();

  setTimeout(() => openChat(userId, userName), 80);
}


function openSocialModal(type) {
  const modal = document.getElementById('socialModal');
  const title = document.getElementById('socialModalTitle');
  const list = document.getElementById('socialModalList');
  modal.style.display = 'flex';
  list.innerHTML = '<div style="padding:24px;text-align:center;color:var(--li-text-secondary);">Loading...</div>';

  const endpoints = {
    followers: '/api/relationships/followers',
    following: '/api/relationships/following',
    connections: '/api/relationships/connections'
  };
  const titles = { followers: 'Followers', following: 'Following', connections: 'Connections' };
  title.textContent = titles[type];

  fetch(endpoints[type], { headers: authHeaders() })
    .then(r => r.json())
    .then(data => {
      const items = data.followers || data.following || data.connections || [];
      if (!items.length) {
        list.innerHTML = '<div style="padding:20px;text-align:center;color:var(--li-text-secondary);">No ' + titles[type].toLowerCase() + ' yet.</div>';
        return;
      }
      list.innerHTML = items.map(item => {
        const user = item.follower || item.followee || item.user || item;
        const uid = escapeHtml(user.user_id || '');
        const name = escapeHtml(user.full_name || user.user_id || 'User');
        const industry = escapeHtml(user.industry || 'ConnectSphere member');
        const otw = user.is_open_to_work
          ? '<span style="background:#057642;color:white;font-size:9px;font-weight:700;padding:2px 5px;border-radius:3px;margin-left:6px;">#OpenToWork</span>' : '';
        let actionBtn = '';
        if (type === 'followers') {
          actionBtn = `<button onclick="removeFollower('${uid}')" style="padding:5px 12px;border:1.5px solid #d32f2f;border-radius:16px;background:transparent;color:#d32f2f;font-size:12px;font-weight:600;cursor:pointer;font-family:var(--font);">Remove</button>`;
        } else if (type === 'following') {
          actionBtn = `<button onclick="unfollowUser('${uid}')" style="padding:5px 12px;border:1.5px solid var(--li-blue);border-radius:16px;background:transparent;color:var(--li-blue);font-size:12px;font-weight:600;cursor:pointer;font-family:var(--font);">Unfollow</button>`;
        } else {
          actionBtn = `<button onclick="removeConnection('${uid}')" style="padding:5px 12px;border:1.5px solid rgba(0,0,0,0.4);border-radius:16px;background:transparent;color:var(--li-text-secondary);font-size:12px;font-weight:600;cursor:pointer;font-family:var(--font);">Remove</button>`;
        }
        return `<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 16px;border-bottom:1px solid var(--li-border);">
          <div style="display:flex;align-items:center;gap:10px;cursor:pointer;" onclick="viewUserProfile('${uid}')">
            ${renderAvatarHtml(user.dp_url, user.full_name || user.user_id, 'person-avi', 'width:40px;height:40px;font-size:14px;flex-shrink:0;')}
            <div><div style="font-weight:600;font-size:14px;">${name}${otw}</div><div style="font-size:12px;color:var(--li-text-secondary);">${industry}</div></div>
          </div>
          ${actionBtn}
        </div>`;
      }).join('');
    })
    .catch(() => { list.innerHTML = '<div style="padding:20px;text-align:center;color:#d32f2f;">Failed to load.</div>'; });
}

function closeSocialModal() {
  document.getElementById('socialModal').style.display = 'none';
}

async function removeFollower(userId) {
  const res = await fetch(`/api/relationships/followers/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: authHeaders() });
  if (res.ok) { initializeSocialStats(); openSocialModal('followers'); }
  else alert('Could not remove follower.');
}

async function unfollowUser(userId) {
  const res = await fetch(`/api/relationships/follow/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: authHeaders() });
  if (res.ok) { initializeSocialStats(); openSocialModal('following'); }
  else alert('Could not unfollow.');
}

async function removeConnection(userId) {
  const res = await fetch(`/api/relationships/connections/user/${encodeURIComponent(userId)}`, { method: 'DELETE', headers: authHeaders() });
  if (res.ok) { initializeSocialStats(); openSocialModal('connections'); }
  else alert('Could not remove connection.');
}

async function init() {
  const userStore = localStorage.getItem('user');
  const authToken = localStorage.getItem('authToken') || localStorage.getItem('token');
  if (!authToken) { window.location.href = '/login.html'; return; }
  // Use whatever we have from localStorage to render immediately
  currentUser = userStore ? JSON.parse(userStore) : {};
  setupGlobalSearch();
  updateUI(); // first pass with cached data

  // Fetch fresh profile from backend to get dp_url, industry, is_open_to_work etc.
  try {
    const res = await fetch('/api/auth/profile', {
      headers: { 'Authorization': `Bearer ${authToken}` }
    });
    if (res.status === 401) { window.location.href = '/login.html'; return; }
    if (res.ok) {
      const data = await res.json();
      const freshUser = data.user || data;
      // Merge fresh data into currentUser (keep token fields)
      currentUser = { ...currentUser, ...freshUser };
      localStorage.setItem('user', JSON.stringify(currentUser));
      updateUI(); // second pass with fresh data
    }
  } catch (e) {
    console.warn('Could not refresh profile from backend:', e);
  }

  initializeSocialStats();
  loadFeedPosts();
  loadMyApplications();
  loadPeople();
  loadUserCompanies();
  // Request notification permission (non-blocking)
  setTimeout(requestNotifPermission, 2000);
  // Start background unread badge polling
  setTimeout(startBgPoll, 3000);
}

function updateUI() {
  const initial = (currentUser.full_name || currentUser.user_id || 'U').charAt(0).toUpperCase();
  // Update all avatar elements with the current user's dp_url or initials
  ['navAvatar', 'postAvi', 'rightProfileAvi'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    if (currentUser.dp_url) {
      el.innerHTML = `<img src="${currentUser.dp_url}" alt="DP" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">`;
      el.style.padding = '0';
      el.style.overflow = 'hidden';
    } else {
      el.innerHTML = '';
      el.textContent = initial;
      el.style.padding = '';
      el.style.overflow = '';
    }
  });

  // #OpenToWork badge in navbar
  if (currentUser.is_open_to_work === true) {
    const navAvatarEl = document.getElementById('navAvatar');
    if (navAvatarEl) {
      const existingBadge = document.getElementById('navOTWBadge');
      if (!existingBadge) {
        const badge = document.createElement('span');
        badge.id = 'navOTWBadge';
        badge.textContent = '#OTW';
        badge.style.cssText = 'position:absolute;bottom:-4px;right:-4px;background:#057642;color:white;font-size:8px;font-weight:700;padding:1px 3px;border-radius:4px;white-space:nowrap;';
        navAvatarEl.parentElement.style.position = 'relative';
        navAvatarEl.parentElement.appendChild(badge);
      }
    }
  } else {
    const existingBadge = document.getElementById('navOTWBadge');
    if (existingBadge) existingBadge.remove();
  }

  // Right profile card â€” name and headline
  const displayName = currentUser.full_name || currentUser.user_id || 'User';
  const displayHeadline = (currentUser.industry || 'Professional') + ' Â· ConnectSphere';
  const rightProfileName = document.getElementById('rightProfileName');
  const rightProfileHeadline = document.getElementById('rightProfileHeadline');
  if (rightProfileName) rightProfileName.textContent = displayName;
  if (rightProfileHeadline) rightProfileHeadline.textContent = displayHeadline;

  // #OpenToWork badge on right profile card
  const otwBadge = document.getElementById('rightOTWBadge');
  if (otwBadge) otwBadge.style.display = currentUser.is_open_to_work ? 'inline-block' : 'none';
}

function initializeSocialStats() {
  const followersEl = document.getElementById('followersCount');
  const followingEl = document.getElementById('followingCount');
  const connectionsEl = document.getElementById('connectionsCount');

  Promise.all([
    fetch('/api/relationships/followers', { headers: authHeaders() }).then(r => r.ok ? r.json() : {}),
    fetch('/api/relationships/following', { headers: authHeaders() }).then(r => r.ok ? r.json() : {}),
    fetch('/api/relationships/connections', { headers: authHeaders() }).then(r => r.ok ? r.json() : {})
  ]).then(([followers, following, connections]) => {
    // API may return count directly, or an array of items â€” handle both
    const getCount = (d, keys) => {
      for (const k of keys) if (typeof d[k] === 'number') return d[k];
      for (const k of keys) if (Array.isArray(d[k])) return d[k].length;
      return 0;
    };
    if (followersEl) followersEl.textContent = getCount(followers, ['count', 'total', 'followers']);
    if (followingEl) followingEl.textContent = getCount(following, ['count', 'total', 'following']);
    if (connectionsEl) connectionsEl.textContent = getCount(connections, ['count', 'total', 'connections']);
  }).catch(() => {
    if (followersEl) followersEl.textContent = '0';
    if (followingEl) followingEl.textContent = '0';
    if (connectionsEl) connectionsEl.textContent = '0';
  });
}

function goToProfileEdit() {
  window.location.href = '/user-profile-dashboard.html';
}

function setupGlobalSearch() {
  const input = document.getElementById('globalSearchInput');
  const results = document.getElementById('globalSearchResults');
  if (!input || !results) return;

  input.addEventListener('input', () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => runGlobalSearch(input.value), 400);
  });

