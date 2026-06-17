// Global state management
let releaseNotes = [];
let currentCategoryFilter = 'all';
let currentSearchQuery = '';

// DOM Elements
const refreshBtn = document.getElementById('refresh-btn');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search-btn');
const categoryFiltersContainer = document.getElementById('category-filters');
const feedGrid = document.getElementById('feed-grid');
const feedSkeleton = document.getElementById('feed-skeleton');
const errorState = document.getElementById('error-state');
const errorMessageEl = document.getElementById('error-message');
const retryBtn = document.getElementById('retry-btn');
const emptyState = document.getElementById('empty-state');
const resetFiltersBtn = document.getElementById('reset-filters-btn');
const resultsCountEl = document.getElementById('results-count');
const syncStatusEl = document.getElementById('sync-status');
const cacheTimeEl = document.getElementById('cache-time');

// Stats Elements
const statCards = document.querySelectorAll('.stat-card');
const statTotal = document.getElementById('stat-total');
const statFeatures = document.getElementById('stat-features');
const statAnnouncements = document.getElementById('stat-announcements');
const statIssues = document.getElementById('stat-issues');

// Tweet Modal Elements
const tweetModal = document.getElementById('tweet-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
const postTweetBtn = document.getElementById('post-tweet-btn');
const tweetTextarea = document.getElementById('tweet-textarea');
const charCounter = document.getElementById('char-counter');
const progressCircle = document.getElementById('progress-circle');
const lengthAlert = document.getElementById('length-alert');
const twCardDate = document.getElementById('tw-card-date');
const twCardCategory = document.getElementById('tw-card-category');
const twCardSnippet = document.getElementById('tw-card-snippet');

// Active selected update for tweeting
let activeUpdateForTweet = null;

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    loadReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    refreshBtn.addEventListener('click', () => loadReleaseNotes(true));
    retryBtn.addEventListener('click', () => loadReleaseNotes(true));
    
    // Search Handlers
    searchInput.addEventListener('input', (e) => {
        currentSearchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = currentSearchQuery.length > 0 ? 'flex' : 'none';
        filterAndRender();
    });
    
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        currentSearchQuery = '';
        clearSearchBtn.style.display = 'none';
        filterAndRender();
    });
    
    // Category Filter Pills
    categoryFiltersContainer.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (!pill) return;
        
        // Remove active state from all and add to clicked
        document.querySelectorAll('.pill').forEach(btn => btn.classList.remove('active'));
        pill.classList.add('active');
        
        currentCategoryFilter = pill.dataset.category;
        
        // Sync active state with stats cards if matches
        updateActiveStatCard(currentCategoryFilter);
        filterAndRender();
    });
    
    // Stats Cards Click Handlers (shortcuts to filters)
    statCards.forEach(card => {
        card.addEventListener('click', () => {
            const statType = card.dataset.stat;
            let targetCategory = 'all';
            
            if (statType === 'feature') targetCategory = 'Feature';
            else if (statType === 'announcement') targetCategory = 'Announcement';
            else if (statType === 'issue') targetCategory = 'Issue';
            
            currentCategoryFilter = targetCategory;
            
            // Sync pill buttons
            document.querySelectorAll('.pill').forEach(btn => {
                if (btn.dataset.category === targetCategory) {
                    btn.classList.add('active');
                } else {
                    btn.classList.remove('active');
                }
            });
            
            updateActiveStatCard(statType);
            filterAndRender();
        });
    });
    
    // Reset Filters Handler
    resetFiltersBtn.addEventListener('click', resetFilters);
    
    // Tweet Modal Handlers
    closeModalBtn.addEventListener('click', closeTweetModal);
    cancelTweetBtn.addEventListener('click', closeTweetModal);
    tweetTextarea.addEventListener('input', handleTweetInput);
    postTweetBtn.addEventListener('click', submitTweet);
    
    // Click outside modal to close
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetModal();
    });
}

// Reset filters back to default
function resetFilters() {
    searchInput.value = '';
    currentSearchQuery = '';
    clearSearchBtn.style.display = 'none';
    currentCategoryFilter = 'all';
    
    document.querySelectorAll('.pill').forEach(btn => {
        if (btn.dataset.category === 'all') btn.classList.add('active');
        else btn.classList.remove('active');
    });
    
    updateActiveStatCard('all');
    filterAndRender();
    showToast('Filters cleared');
}

// Helper to highlight active stat card
function updateActiveStatCard(category) {
    statCards.forEach(card => card.classList.remove('active'));
    
    let targetStat = 'all';
    if (category === 'Feature') targetStat = 'feature';
    else if (category === 'Announcement') targetStat = 'announcement';
    else if (category === 'Issue') targetStat = 'issue';
    
    const activeCard = Array.from(statCards).find(card => card.dataset.stat === targetStat);
    if (activeCard) activeCard.classList.add('active');
}

// Fetch Release Notes from backend
async function loadReleaseNotes(forceRefresh = false) {
    showLoadingState();
    
    try {
        const url = `/api/release-notes${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const result = await response.json();
        
        if (result.status === 'success') {
            releaseNotes = result.data;
            updateStats(releaseNotes);
            filterAndRender();
            updateSyncStatus(result.source, result.last_fetched);
            
            if (forceRefresh) {
                showToast('Release notes updated successfully!', 'success');
            }
        } else {
            throw new Error(result.message || 'Unknown server error');
        }
    } catch (err) {
        console.error('Error fetching release notes:', err);
        showErrorState(err.message);
    }
}

// UI State Toggles
function showLoadingState() {
    refreshBtn.classList.add('spinning');
    feedSkeleton.style.display = 'grid';
    feedGrid.style.display = 'none';
    errorState.style.display = 'none';
    emptyState.style.display = 'none';
    syncStatusEl.textContent = 'Refreshing feed...';
    cacheTimeEl.textContent = '';
}

function showErrorState(message) {
    refreshBtn.classList.remove('spinning');
    feedSkeleton.style.display = 'none';
    feedGrid.style.display = 'none';
    errorState.style.display = 'flex';
    errorMessageEl.textContent = message;
    syncStatusEl.textContent = 'Sync failed';
    showToast('Failed to load release notes', 'error');
}

function updateSyncStatus(source, timestamp) {
    refreshBtn.classList.remove('spinning');
    
    const date = new Date(timestamp * 1000);
    const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    if (source === 'live') {
        syncStatusEl.textContent = 'Synchronized in real-time';
    } else if (source === 'cache') {
        syncStatusEl.textContent = 'Loaded from cache';
    } else {
        syncStatusEl.textContent = 'Offline fallback';
    }
    
    cacheTimeEl.textContent = `(Last checked: ${timeStr})`;
}

// Calculate Dashboard Stats counts
function updateStats(notes) {
    statTotal.textContent = notes.length;
    
    const featuresCount = notes.filter(n => n.category === 'Feature').length;
    const announcementsCount = notes.filter(n => n.category === 'Announcement').length;
    const issuesCount = notes.filter(n => n.category === 'Issue').length;
    
    statFeatures.textContent = featuresCount;
    statAnnouncements.textContent = announcementsCount;
    statIssues.textContent = issuesCount;
}

// Filtering and Rendering Engine
function filterAndRender() {
    feedSkeleton.style.display = 'none';
    
    // Filter release notes
    const filteredNotes = releaseNotes.filter(note => {
        // Category Filter
        const matchesCategory = currentCategoryFilter === 'all' || 
            (currentCategoryFilter === 'Update' ? 
                !['Feature', 'Announcement', 'Issue', 'Changed'].includes(note.category) : 
                note.category === currentCategoryFilter);
                
        // Search Filter
        const matchesSearch = currentSearchQuery === '' || 
            note.date.toLowerCase().includes(currentSearchQuery) ||
            note.category.toLowerCase().includes(currentSearchQuery) ||
            note.text.toLowerCase().includes(currentSearchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    // Update Results Bar
    resultsCountEl.textContent = `Showing ${filteredNotes.length} update${filteredNotes.length !== 1 ? 's' : ''}`;
    
    if (filteredNotes.length === 0) {
        feedGrid.style.display = 'none';
        emptyState.style.display = 'flex';
        return;
    }
    
    emptyState.style.display = 'none';
    feedGrid.style.display = 'grid';
    
    // Generate Cards
    feedGrid.innerHTML = '';
    filteredNotes.forEach(note => {
        feedGrid.appendChild(createCard(note));
    });
}

// Create Card Element
function createCard(note) {
    const card = document.createElement('div');
    card.className = 'feed-card';
    
    // CSS variable mapping for custom border/glow
    let colorVar = 'var(--color-update)';
    let bgVar = 'var(--bg-update)';
    
    if (note.category === 'Feature') { colorVar = 'var(--color-feature)'; bgVar = 'var(--bg-feature)'; }
    else if (note.category === 'Announcement') { colorVar = 'var(--color-announcement)'; bgVar = 'var(--bg-announcement)'; }
    else if (note.category === 'Issue') { colorVar = 'var(--color-issue)'; bgVar = 'var(--bg-issue)'; }
    else if (note.category === 'Changed') { colorVar = 'var(--color-changed)'; bgVar = 'var(--bg-changed)'; }
    
    card.style.setProperty('--card-accent-color', colorVar);
    card.style.setProperty('--card-border-glow', `hsla(${colorVar.replace(/[^\d,]/g, '')}, 0.2)`);
    card.style.setProperty('--card-glow-glow', `0 0 20px ${bgVar}`);

    // Category Lowercase for badging class
    const badgeClass = `badge-${note.category.toLowerCase()}`;
    
    // Build Card Content
    card.innerHTML = `
        <div class="card-header">
            <div class="card-meta">
                <span class="badge ${badgeClass}">${note.category}</span>
                <span class="card-date">${note.date}</span>
            </div>
        </div>
        <div class="card-body">
            ${note.html}
        </div>
        <div class="card-actions">
            <button class="btn btn-card btn-link btn-view-doc" data-link="${note.link}">
                <span>View Docs</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px; height:14px;">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                    <polyline points="15 3 21 3 21 9"></polyline>
                    <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
            </button>
            <button class="btn btn-card btn-tweet btn-tweet-trigger">
                <svg class="btn-tweet-icon" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>Tweet</span>
            </button>
        </div>
    `;
    
    // External link safety and design polish
    card.querySelectorAll('.card-body a').forEach(a => {
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener noreferrer');
    });
    
    // View Doc listener
    card.querySelector('.btn-view-doc').addEventListener('click', () => {
        window.open(note.link, '_blank');
    });
    
    // Tweet listener
    card.querySelector('.btn-tweet-trigger').addEventListener('click', () => {
        openTweetModal(note);
    });
    
    return card;
}

// X/Twitter Character Count Logic
// Shortens link sizes to exactly 23 characters per X specification
function calculateTwitterLength(text) {
    const urlRegex = /https?:\/\/[^\s]+/g;
    const urls = text.match(urlRegex) || [];
    let length = text.replace(urlRegex, '').length;
    length += urls.length * 23;
    return length;
}

// Format default pre-filled tweet based on selected update
function generateDefaultTweet(note) {
    const header = `Google #BigQuery Release 🚀\n\n[${note.category}] `;
    const footer = `\n\nDocs: ${note.link}`;
    
    // Compute total characters taken by headers/footers
    const staticTextLength = calculateTwitterLength(header) + calculateTwitterLength(footer);
    const remainingBudget = 280 - staticTextLength;
    
    let cleanText = note.text;
    
    // Truncate clean text if it exceeds the remaining budget
    if (cleanText.length > remainingBudget) {
        cleanText = cleanText.slice(0, remainingBudget - 4) + '...';
    }
    
    return `${header}${cleanText}${footer}`;
}

// Modal functions
function openTweetModal(note) {
    activeUpdateForTweet = note;
    
    // Pre-populate modal mock card details
    twCardDate.textContent = note.date;
    twCardCategory.textContent = note.category;
    
    // Set category colors on preview card
    twCardCategory.className = 'tw-card-category';
    let badgeClass = 'badge-update';
    if (note.category === 'Feature') badgeClass = 'badge-feature';
    else if (note.category === 'Announcement') badgeClass = 'badge-announcement';
    else if (note.category === 'Issue') badgeClass = 'badge-issue';
    twCardCategory.classList.add(badgeClass);
    
    // Preview snippet text
    twCardSnippet.textContent = note.text;
    
    // Build default tweet
    const prefilledText = generateDefaultTweet(note);
    tweetTextarea.value = prefilledText;
    
    // Update character counters
    updateTweetValidation();
    
    // Open modal
    tweetModal.style.display = 'flex';
    // Small timeout for css scale transition to apply
    setTimeout(() => {
        tweetModal.classList.add('open');
        tweetTextarea.focus();
    }, 10);
}

function closeTweetModal() {
    tweetModal.classList.remove('open');
    setTimeout(() => {
        tweetModal.style.display = 'none';
        activeUpdateForTweet = null;
    }, 300);
}

// Textarea edit handler
function handleTweetInput() {
    updateTweetValidation();
}

// Validations and SVG Progress ring update
function updateTweetValidation() {
    const text = tweetTextarea.value;
    const len = calculateTwitterLength(text);
    
    charCounter.textContent = `${len} / 280`;
    
    // Calculate progress ring
    const radius = 9;
    const circumference = 2 * Math.PI * radius; // ~56.54
    const percentage = Math.min(len, 280) / 280;
    const offset = circumference - (percentage * circumference);
    
    progressCircle.style.strokeDashoffset = offset;
    
    // Color alerts on overflow
    if (len > 280) {
        progressCircle.style.stroke = 'var(--color-issue)';
        charCounter.style.color = 'var(--color-issue)';
        lengthAlert.style.display = 'flex';
        postTweetBtn.disabled = true;
        postTweetBtn.style.opacity = '0.5';
        postTweetBtn.style.pointerEvents = 'none';
    } else {
        // Orange warning if close to limit (>= 260)
        if (len >= 260) {
            progressCircle.style.stroke = 'var(--color-warning)';
            charCounter.style.color = 'var(--color-warning)';
        } else {
            progressCircle.style.stroke = 'var(--accent-blue)';
            charCounter.style.color = 'var(--text-secondary)';
        }
        lengthAlert.style.display = 'none';
        postTweetBtn.disabled = false;
        postTweetBtn.style.opacity = '1';
        postTweetBtn.style.pointerEvents = 'auto';
    }
}

// Redirect client to X Web Intent
function submitTweet() {
    const tweetText = tweetTextarea.value.trim();
    
    if (calculateTwitterLength(tweetText) > 280) {
        showToast('Cannot tweet, text exceeds 280 characters', 'error');
        return;
    }
    
    if (tweetText.length === 0) {
        showToast('Cannot tweet empty status', 'error');
        return;
    }
    
    // Open X Intent
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
    window.open(url, '_blank');
    
    closeTweetModal();
    showToast('Redirected to Twitter/X composer', 'success');
}

// Custom Toast Message System
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    // Set appropriate symbol SVGs based on toast type
    let iconSvg = '';
    if (type === 'success') {
        iconSvg = `
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-feature)" stroke-width="2" style="width:20px; height:20px;">
                <polyline points="20 6 9 17 4 12"></polyline>
            </svg>
        `;
    } else if (type === 'error') {
        iconSvg = `
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--color-issue)" stroke-width="2" style="width:20px; height:20px;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="8" x2="12" y2="12"></line>
                <line x1="12" y1="16" x2="12.01" y2="16"></line>
            </svg>
        `;
    } else {
        iconSvg = `
            <svg viewBox="0 0 24 24" fill="none" stroke="var(--accent-blue)" stroke-width="2" style="width:20px; height:20px;">
                <circle cx="12" cy="12" r="10"></circle>
                <line x1="12" y1="16" x2="12" y2="12"></line>
                <line x1="12" y1="8" x2="12.01" y2="8"></line>
            </svg>
        `;
    }
    
    toast.innerHTML = `
        ${iconSvg}
        <span>${message}</span>
    `;
    
    container.appendChild(toast);
    
    // Fade out and remove toast after 3.5s
    setTimeout(() => {
        toast.classList.add('toast-exit');
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, 3500);
}
