// ==============================================================================
// FEST MANAGER PRO - MEMBER CONTROLLER (STRICTLY MOBILE-OPTIMIZED)
// ==============================================================================

function getMemberSession() {
    let s = {};
    try {
        s = JSON.parse(sessionStorage.getItem('FEST_SESSION') || '{}');
    } catch (_) { s = {}; }

    if (!s || s.role !== 'member') {
        try {
            const saved = JSON.parse(localStorage.getItem('FEST_MEMBER_SAVED_SESSION') || '{}');
            if (saved && saved.role === 'member') {
                sessionStorage.setItem('FEST_SESSION', JSON.stringify(saved));
                s = saved;
            }
        } catch (_) {}
    }
    return s;
}

let session = getMemberSession();

let mMember = null;
let mTeam = null;
let mAllTeams = [];
let mAllMembers = [];
let mPrograms = [];
let mAllRegistrations = [];
let mScores = [];
let qrScannerStream = null;
let qrScanInterval = null;
let activeMemberTab = 'schedule';
let mRealtimeSubscriptions = [];
let isAuthenticating = false;
let mLoadMemberDataDebounce = null;

function debouncedLoadMemberData(showLoading = false) {
    if (mLoadMemberDataDebounce) clearTimeout(mLoadMemberDataDebounce);
    mLoadMemberDataDebounce = setTimeout(() => {
        if (session.role === 'member') loadMemberData(showLoading);
    }, 300);
}

// Schedule time formatting helpers (standalone - not dependent on admin.js)
if (typeof window.timeToMinutes !== 'function') {
    window.timeToMinutes = function(tStr) {
        if (!tStr) return 0;
        const parts = String(tStr).split(':');
        return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
    };
}
if (typeof window.formatMinutesTo12H !== 'function') {
    window.formatMinutesTo12H = function(mins) {
        const h24 = Math.floor(mins / 60) % 24;
        const m = Math.floor(mins % 60);
        const ampm = h24 >= 12 ? 'PM' : 'AM';
        const h12 = h24 % 12 || 12;
        return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
    };
}

// ── SVG Icon Strings (for dynamic HTML) ──────────────────────────────────────
const SVG_ICONS = {
    calendar: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    pin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>',
    ticket: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>',
    trophy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    medal: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/></svg>',
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    stopwatch: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/><path d="M6.38 18.7 4 21"/><path d="M17.64 18.67 20 21"/></svg>',
    hourglass: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/></svg>',
    live: '<svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="currentColor"/></svg>',
    info: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>',
    checkCircle: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    alertCircle: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
};

window.addEventListener('DOMContentLoaded', async () => {
    setupInputListeners();

    // 1. Check for URL parameters (?chest=... or ?c=...)
    const urlParams = new URLSearchParams(window.location.search);
    const queryChest = (urlParams.get('chest') || urlParams.get('c') || '').trim();

    if (queryChest) {
        await authenticateWithChestNumber(queryChest, true);
    } else if (session.role === 'member' && session.memberId) {
        showDashboardView();
        await loadMemberData();
    } else {
        showLoginView();
    }

    // Realtime listeners
    if (typeof FestDB !== 'undefined' && FestDB.subscribeToChanges) {
        const subProgs = FestDB.subscribeToChanges('programs', () => debouncedLoadMemberData(false));
        const subScores = FestDB.subscribeToChanges('scores', () => debouncedLoadMemberData(false));
        const subRegs = FestDB.subscribeToChanges('program_registrations', () => debouncedLoadMemberData(false));
        if (subProgs) mRealtimeSubscriptions.push(subProgs);
        if (subScores) mRealtimeSubscriptions.push(subScores);
        if (subRegs) mRealtimeSubscriptions.push(subRegs);
    }

    FestDB.onRealtime?.((msg) => {
        if (!msg) return;
        if (msg.event === 'SCORING_MODE_CHANGED' && msg.data?.mode) {
            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                RulesEngine.setActiveScoringMode(msg.data.mode);
            }
            debouncedLoadMemberData(false);
        } else if (msg.event === 'POINTS_SCOPE_CHANGED' && msg.data?.scope) {
            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
                RulesEngine.setActivePointsScope(msg.data.scope);
            }
            debouncedLoadMemberData(false);
        } else if (msg.event === 'QUIZ_DISPATCHED' && msg.data) {
            const q = msg.data.quiz || msg.data;
            handleIncomingQuizDispatched(q);
        } else if (msg.event === 'QUIZ_WINNER_ANNOUNCED' && msg.data) {
            handleIncomingQuizWinner(msg.data);
        } else if (msg.event === 'POLL_DISPATCHED' && msg.data) {
            const p = msg.data.poll || msg.data;
            handleIncomingPollDispatched(p);
        } else if (msg.event === 'POLL_VOTE_RECORDED' && msg.data) {
            handleIncomingPollVote(msg.data);
        } else if (msg.event === 'POLL_CLOSED' && msg.data) {
            handleIncomingPollClosed(msg.data);
        } else if (msg.event === 'NEW_COMMUNICATION' && msg.data) {
            handleIncomingMemberCommunication(msg.data);
        } else if (msg.event === 'LEADER_GRAPH_UPDATED') {
            if (msg.data) window.mPublishedGraph = msg.data;
            debouncedLoadMemberData(false);
        }
    });

    window.addEventListener('fest-scoring-mode-changed', (e) => {
        if (e && e.detail && e.detail.mode) {
            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                RulesEngine.setActiveScoringMode(e.detail.mode);
            }
            debouncedLoadMemberData(false);
        }
    });

    // Custom window events for fallback/intra-window bus
    window.addEventListener('fest-quiz-dispatched', e => e.detail && handleIncomingQuizDispatched(e.detail));
    window.addEventListener('fest-quiz-winner', e => e.detail && handleIncomingQuizWinner(e.detail));
    window.addEventListener('fest-poll-dispatched', e => e.detail && handleIncomingPollDispatched(e.detail));
    window.addEventListener('fest-poll-vote', e => e.detail && handleIncomingPollVote(e.detail));
    window.addEventListener('fest-poll-closed', e => e.detail && handleIncomingPollClosed(e.detail));
    window.addEventListener('fest-comms-updated', () => loadMemberNotifications());

    // Bind strict anti-cheat monitoring
    bindAntiCheatListeners();
});

// Setup touch input listeners for instant UX
function setupInputListeners() {
    const chestInput = document.getElementById('directChestInput');
    const clearBtn = document.getElementById('btnClearChest');

    if (chestInput && clearBtn) {
        chestInput.addEventListener('input', () => {
            clearBtn.style.display = chestInput.value.trim() ? 'block' : 'none';
        });
    }
}

function clearChestInput() {
    const chestInput = document.getElementById('directChestInput');
    const clearBtn = document.getElementById('btnClearChest');
    if (chestInput) {
        chestInput.value = '';
        chestInput.focus();
    }
    if (clearBtn) clearBtn.style.display = 'none';
}
window.clearChestInput = clearChestInput;

function quickSelectChest(chestCode) {
    const input = document.getElementById('directChestInput');
    if (input) {
        input.value = chestCode;
        const clearBtn = document.getElementById('btnClearChest');
        if (clearBtn) clearBtn.style.display = 'block';
    }
    authenticateWithChestNumber(chestCode);
}
window.quickSelectChest = quickSelectChest;

function toggleManualLogin(force) {
    const sec = document.getElementById('memberManualSection');
    const btn = document.getElementById('btnToggleManualLogin');
    const textEl = document.getElementById('btnToggleManualText');
    const chevronEl = document.getElementById('btnToggleManualChevron');
    const input = document.getElementById('directChestInput');
    if (!sec) return;

    const isCurrentlyOpen = sec.style.display !== 'none';
    const shouldOpen = (typeof force === 'boolean') ? force : !isCurrentlyOpen;

    if (shouldOpen) {
        sec.style.display = 'block';
        if (btn) {
            btn.classList.add('is-open');
            btn.setAttribute('aria-expanded', 'true');
        }
        if (textEl) textEl.innerText = 'Hide Manual Entry';
        if (chevronEl) chevronEl.style.transform = 'rotate(180deg)';
        if (input) {
            setTimeout(() => {
                input.focus();
            }, 100);
        }
    } else {
        sec.style.display = 'none';
        if (btn) {
            btn.classList.remove('is-open');
            btn.setAttribute('aria-expanded', 'false');
        }
        if (textEl) textEl.innerText = 'Tap to enter Chest Number manually';
        if (chevronEl) chevronEl.style.transform = 'rotate(0deg)';
    }
}
window.toggleManualLogin = toggleManualLogin;

function showLoginView() {
    const loginView = document.getElementById('memberLoginView');
    const dashView = document.getElementById('memberDashboardView');
    const navBar = document.getElementById('memberSegmentedNav');
    const topbarActions = document.getElementById('memberTopbarActions');
    const headerName = document.getElementById('memberHeaderName');
    const headerChest = document.getElementById('memberHeaderChest');

    if (loginView) loginView.style.display = 'block';
    if (dashView) dashView.style.display = 'none';
    if (navBar) navBar.style.display = 'none';
    if (topbarActions) topbarActions.style.display = 'none';
    if (headerName) headerName.innerText = 'Student Portal';
    if (headerChest) headerChest.innerText = '#—';

    // Strictly ensure PWA install options are disabled when logged out
    deactivateMemberPwa();

    clearChestInput();
    populateQuickChips();

    // Ensure manual entry is hidden by default (Tap to open)
    toggleManualLogin(false);

    // Embedded scanner on login card is always open
    setTimeout(() => {
        if (!mMember && loginView && loginView.style.display !== 'none') {
            openQrScannerModal();
        }
    }, 150);
}

async function populateQuickChips() {
    try {
        const pillsContainer = document.getElementById('quickChestPillsContainer');
        if (!pillsContainer || typeof FestDB === 'undefined' || !FestDB.getMembers) return;

        const members = await FestDB.getMembers();
        if (!members || members.length === 0) return;

        const sampleMembers = members.filter(m => m && m.chest_number).slice(0, 6);
        if (sampleMembers.length > 0) {
            const escape = (typeof escapeHtml === 'function') ? escapeHtml : (s => String(s || ''));
            pillsContainer.innerHTML = sampleMembers.map(m => {
                const chest = (m.chest_number || '').trim().toUpperCase();
                return `<button type="button" class="quick-chest-pill" onclick="quickSelectChest('${escape(chest)}')">${escape(chest)}</button>`;
            }).join('');
        }
    } catch (e) {
        // Keep fallback chips
    }
}

function showDashboardView() {
    closeQrScannerModal();
    const loginView = document.getElementById('memberLoginView');
    const dashView = document.getElementById('memberDashboardView');
    const navBar = document.getElementById('memberSegmentedNav');
    const topbarActions = document.getElementById('memberTopbarActions');
    const headerName = document.getElementById('memberHeaderName');
    const headerChest = document.getElementById('memberHeaderChest');

    if (loginView) loginView.style.display = 'none';
    if (dashView) dashView.style.display = 'block';
    if (navBar) navBar.style.display = 'flex';
    if (topbarActions) topbarActions.style.display = 'flex';
    if (headerName) headerName.innerText = session.memberName || 'Student Portal';
    if (headerChest) headerChest.innerText = `#${session.chestNumber || '—'}`;

    // Update avatar monogram
    const avatar = document.querySelector('.m-avatar');
    if (avatar && session.memberName) {
        avatar.textContent = session.memberName.charAt(0).toUpperCase();
    }

    // Activate PWA Installation & Offline Support ONLY for logged-in members
    activateMemberPwa();
}

// ── Mobile Bottom Tab Navigation ─────────────────────────────────────────────
function switchMemberTab(tabName) {
    // Map legacy 'badge' to digital ID modal
    if (tabName === 'badge') {
        openDigitalIdModal();
        return;
    }

    activeMemberTab = tabName;

    // Update tab bar buttons
    const tabs = document.querySelectorAll('.segmented-tab');
    tabs.forEach(tab => {
        const isCurrent = tab.getAttribute('data-tab') === tabName;
        if (isCurrent) {
            tab.classList.add('active');
            tab.setAttribute('aria-selected', 'true');
        } else {
            tab.classList.remove('active');
            tab.setAttribute('aria-selected', 'false');
        }
    });

    // Update tab view panes (using active class for opacity fade)
    const panes = {
        schedule: document.getElementById('tabContentSchedule'),
        results: document.getElementById('tabContentResults'),
        quiz: document.getElementById('tabContentQuiz'),
        team: document.getElementById('tabContentTeam')
    };

    Object.keys(panes).forEach(k => {
        if (panes[k]) {
            if (k === tabName) {
                panes[k].classList.add('active');
                panes[k].style.display = 'block';
            } else {
                panes[k].classList.remove('active');
                panes[k].style.display = 'none';
            }
        }
    });

    if (tabName === 'quiz') {
        if (typeof renderFinalizedQuizAndPollFeed === 'function') {
            renderFinalizedQuizAndPollFeed();
        }
    } else if (tabName === 'team') {
        renderTeamStandings();
    }

    // Scroll smoothly to top on tab switch
    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.switchMemberTab = switchMemberTab;

window.openDigitalIdModal = function() {
    const modal = document.getElementById('digitalIdModal');
    if (modal) {
        modal.style.display = 'flex';
        modal.classList.remove('hidden');
        renderDigitalIdBadge();
    }
};

window.closeDigitalIdModal = function() {
    const modal = document.getElementById('digitalIdModal');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.add('hidden');
    }
};

// ── Live Refresh Control ─────────────────────────────────────────────────────
async function refreshMemberData() {
    const btn = document.getElementById('btnMemberRefresh');
    const icon = btn?.querySelector('svg, i');
    if (icon) icon.classList.add('fa-spin', 'spin-active');

    try {
        await loadMemberData(false);
        showToast("Live data refreshed", "info");
    } catch (e) {
        showToast("Refresh error", "error");
    } finally {
        setTimeout(() => {
            if (icon) icon.classList.remove('fa-spin', 'spin-active');
        }, 500);
    }
}
window.refreshMemberData = refreshMemberData;

// ── Authentication ───────────────────────────────────────────────────────────
async function handleDirectChestLogin(e) {
    if (e && e.preventDefault) e.preventDefault();
    const input = document.getElementById('directChestInput');
    const chest = (input?.value || '').trim();

    if (!chest) {
        showToast("Please enter your chest number.", "error");
        input?.focus();
        return;
    }

    await authenticateWithChestNumber(chest);
}
window.handleDirectChestLogin = handleDirectChestLogin;

function showLoginButtonError(btn, errorMsg = 'Invalid Access Code', defaultHtml = null, inputEl = null) {
    if (!btn) return;
    if (btn._errorTimeout) {
        clearTimeout(btn._errorTimeout);
        btn._errorTimeout = null;
    }
    const restoreHtml = defaultHtml || btn._defaultHtml || 'View My Schedule →';
    btn._defaultHtml = restoreHtml;

    if (typeof toggleManualLogin === 'function') toggleManualLogin(true);
    btn.disabled = false;
    btn.classList.remove('silm-btn-error');
    void btn.offsetWidth; // Trigger DOM reflow to replay shake animation
    btn.classList.add('silm-btn-error');
    const errIconSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="mr-1"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
    btn.innerHTML = `${errIconSvg} ${errorMsg}`;

    if (inputEl) {
        inputEl.classList.add('silm-input-error');
        try {
            inputEl.focus();
            if (typeof inputEl.select === 'function') inputEl.select();
        } catch (_) {}

        const onInput = () => {
            btn.classList.remove('silm-btn-error');
            btn.innerHTML = restoreHtml;
            inputEl.classList.remove('silm-input-error');
            inputEl.removeEventListener('input', onInput);
            if (btn._errorTimeout) {
                clearTimeout(btn._errorTimeout);
                btn._errorTimeout = null;
            }
        };
        inputEl.addEventListener('input', onInput);
    }

    btn._errorTimeout = setTimeout(() => {
        btn.classList.remove('silm-btn-error');
        btn.innerHTML = restoreHtml;
        if (inputEl) inputEl.classList.remove('silm-input-error');
        btn._errorTimeout = null;
    }, 2800);
}
window.showLoginButtonError = showLoginButtonError;

async function authenticateWithChestNumber(chestInput, fromUrl = false) {
    if (isAuthenticating) return false;
    isAuthenticating = true;

    const inputEl = document.getElementById('directChestInput') || document.getElementById('chest') || document.getElementById('chestLoginInput');
    const btn = document.getElementById('btnChestLogin');
    const defaultBtnHtml = `<span>View My Schedule &amp; Pass</span> <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="ml-1"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>`;

    if (btn) {
        if (btn._errorTimeout) {
            clearTimeout(btn._errorTimeout);
            btn._errorTimeout = null;
        }
        btn.classList.remove('silm-btn-error');
        btn.disabled = true;
        const spinnerSvg = `<svg class="spin-active mr-1" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"></path></svg>`;
        btn.innerHTML = `${spinnerSvg} Looking up…`;
    }

    try {
        const [members, teams] = await Promise.all([
            FestDB.getMembers(),
            FestDB.getTeams()
        ]);

        const searchChest = chestInput.trim().toUpperCase();
        const matchedMember = members.find(m => (m.chest_number || '').trim().toUpperCase() === searchChest);

        if (!matchedMember) {
            showLoginButtonError(btn, "Invalid Chest Number", defaultBtnHtml, inputEl);
            showToast(`No student found with Chest #${chestInput}.`, "error");
            if (fromUrl) showLoginView();
            return false;
        }

        const memberTeam = teams.find(t => t.id === matchedMember.team_id);

        session = {
            role: 'member',
            memberId: matchedMember.id,
            chestNumber: matchedMember.chest_number,
            memberName: matchedMember.name,
            section: matchedMember.section,
            teamName: memberTeam ? memberTeam.name : 'Independent',
            teamId: matchedMember.team_id
        };
        sessionStorage.setItem('FEST_SESSION', JSON.stringify(session));
        try { localStorage.setItem('FEST_MEMBER_SAVED_SESSION', JSON.stringify(session)); } catch (_) {}

        showDashboardView();
        await loadMemberData();
        showToast(`Welcome, ${matchedMember.name}!`, "success");
        if (btn) {
            btn.disabled = false;
            btn.classList.remove('silm-btn-error');
            btn.innerHTML = defaultBtnHtml;
        }
        return true;
    } catch (err) {
        console.error("Direct chest login error:", err);
        showLoginButtonError(btn, "Connection Error", defaultBtnHtml, inputEl);
        showToast("Connection error looking up member.", "error");
        return false;
    } finally {
        isAuthenticating = false;
        if (btn && !btn.classList.contains('silm-btn-error')) {
            btn.disabled = false;
            btn.innerHTML = defaultBtnHtml;
        }
    }
}
window.authenticateWithChestNumber = authenticateWithChestNumber;

function logout() {
    sessionStorage.removeItem('FEST_SESSION');
    try { localStorage.removeItem('FEST_MEMBER_SAVED_SESSION'); } catch (_) {}
    session = {};
    if (mRealtimeSubscriptions && mRealtimeSubscriptions.length > 0) {
        mRealtimeSubscriptions.forEach(sub => {
            try { if (sub && typeof sub.unsubscribe === 'function') sub.unsubscribe(); } catch (_) {}
        });
        mRealtimeSubscriptions = [];
    }
    if (window.history && window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname);
    }
    showLoginView();
    showToast("Switched student profile", "info");
}
window.logout = logout;

function toggleMemberActionSheet(show) {
    const sheet = document.getElementById('memberActionSheet');
    const backdrop = document.getElementById('actionSheetBackdrop');
    if (!sheet) return;
    if (show) {
        sheet.classList.add('show');
        if (backdrop) backdrop.classList.add('show');
    } else {
        sheet.classList.remove('show');
        if (backdrop) backdrop.classList.remove('show');
    }
}
window.toggleMemberActionSheet = toggleMemberActionSheet;

// ── Camera QR Scanner ────────────────────────────────────────────────────────
window.openQrScannerModal = async function() {
    const statusEl = document.getElementById('qrScanStatus');
    const video = document.getElementById('qrVideoFeed');
    const fallback = document.getElementById('qrScannerFallback');
    const fallbackMsg = document.getElementById('qrFallbackMsg');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (statusEl) statusEl.innerText = "Camera not supported. Upload photo instead.";
        if (fallback) fallback.style.display = 'flex';
        if (fallbackMsg) fallbackMsg.innerText = "Camera not supported on this browser. Upload photo instead.";
        return;
    }

    try {
        if (statusEl) statusEl.innerText = "Starting camera...";
        qrScannerStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' }
        });
        if (video) {
            video.srcObject = qrScannerStream;
            video.play().catch(e => console.warn("Video play error:", e));
        }

        if (fallback) fallback.style.display = 'none';
        if (statusEl) statusEl.innerText = "Point camera at badge QR code";

        // Check BarcodeDetector support
        if ('BarcodeDetector' in window) {
            if (qrScanInterval) clearInterval(qrScanInterval);
            const barcodeDetector = new BarcodeDetector({ formats: ['qr_code'] });
            qrScanInterval = setInterval(async () => {
                if (!video || video.readyState < 2) return;
                try {
                    const codes = await barcodeDetector.detect(video);
                    if (codes && codes.length > 0) {
                        const raw = codes[0].rawValue || '';
                        handleDetectedQrCode(raw);
                    }
                } catch (err) {}
            }, 250);
        } else {
            if (statusEl) statusEl.innerText = "Scanner active. Hold still or upload badge photo.";
        }
    } catch (err) {
        console.warn("Camera access error:", err);
        if (fallback) fallback.style.display = 'flex';
        if (fallbackMsg) fallbackMsg.innerText = "Camera access needed to scan pass. Tap Start Camera to allow.";
        if (statusEl) statusEl.innerText = "Camera offline. Tap to allow or enter chest number.";
    }
};

window.closeQrScannerModal = function() {
    if (qrScanInterval) {
        clearInterval(qrScanInterval);
        qrScanInterval = null;
    }
    if (qrScannerStream) {
        qrScannerStream.getTracks().forEach(track => track.stop());
        qrScannerStream = null;
    }
    const video = document.getElementById('qrVideoFeed');
    if (video) video.srcObject = null;
};

function handleDetectedQrCode(rawCode) {
    if (!rawCode) return;
    closeQrScannerModal();

    // Parse URL parameter ?chest=... or raw string
    let chest = '';
    const match = rawCode.match(/[?&](?:chest|c)=([^&]+)/i);
    if (match) {
        chest = decodeURIComponent(match[1]);
    } else {
        chest = rawCode.trim();
    }

    if (chest) {
        showToast(`QR Detected: Chest #${chest}`, "info");
        authenticateWithChestNumber(chest);
    } else {
        showToast("Invalid QR code format", "error");
    }
}

window.handleQrImageUpload = function(input) {
    const file = input?.files?.[0];
    if (!file) return;

    const statusEl = document.getElementById('qrScanStatus');
    if (statusEl) statusEl.innerText = "Processing badge image...";

    if ('BarcodeDetector' in window) {
        const img = new Image();
        img.onload = async () => {
            try {
                const detector = new BarcodeDetector({ formats: ['qr_code'] });
                const barcodes = await detector.detect(img);
                if (barcodes && barcodes.length > 0) {
                    handleDetectedQrCode(barcodes[0].rawValue);
                } else {
                    showToast("No QR code detected in the uploaded image.", "error");
                }
            } catch (e) {
                showToast("Error processing image.", "error");
            }
        };
        img.src = URL.createObjectURL(file);
    } else {
        showToast("Barcode detection not supported on this device. Please type chest number.", "info");
    }
};

if (typeof window !== 'undefined' && typeof window.escapeHtml !== 'function') {
    window.escapeHtml = function(str) {
        if (str === null || str === undefined) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    };
}

function showToast(message, type = 'info', options = {}) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    let category = 'Announcement';
    let iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;
    let iconBg = 'background: rgba(59, 130, 246, 0.12); color: #2563eb;';
    let targetTab = null;
    let actionText = null;

    const lower = String(message || '').toLowerCase();

    if (lower.includes('poll') || lower.includes('vote')) {
        category = 'Live Festival Poll';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`;
        iconBg = 'background: rgba(14, 165, 233, 0.12); color: #0284c7;';
        targetTab = 'quiz';
        actionText = 'Vote →';
    } else if (lower.includes('quiz') || lower.includes('arena') || lower.includes('anti-cheat')) {
        category = 'Live Quiz Arena';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`;
        iconBg = 'background: rgba(245, 158, 11, 0.15); color: #d97706;';
        targetTab = 'quiz';
        actionText = 'Play →';
    } else if (lower.includes('champion') || lower.includes('winner') || lower.includes('congratulations')) {
        category = 'Round Champion';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.45 1-1 1H8v2h8v-2h-1c-.55 0-1-.45-1-1v-2.34c3.27-.47 5.75-3.23 5.75-6.66V4H4v4c0 3.43 2.48 6.19 5.75 6.66z"/></svg>`;
        iconBg = 'background: rgba(245, 158, 11, 0.18); color: #b45309;';
        targetTab = 'quiz';
        actionText = 'View →';
    } else if (lower.includes('result') || lower.includes('published') || lower.includes('score')) {
        category = 'Event Results';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>`;
        iconBg = 'background: rgba(99, 102, 241, 0.14); color: #4f46e5;';
        targetTab = 'results';
        actionText = 'Check →';
    } else if (lower.includes('schedule') || lower.includes('stage call') || lower.includes('lot') || lower.includes('venue')) {
        category = 'Stage Call';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`;
        iconBg = 'background: rgba(16, 185, 129, 0.14); color: #059669;';
        targetTab = 'schedule';
        actionText = 'Schedule →';
    } else if (type === 'success') {
        category = 'Success';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>`;
        iconBg = 'background: rgba(16, 185, 129, 0.14); color: #059669;';
    } else if (type === 'error') {
        category = 'Alert';
        iconSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
        iconBg = 'background: rgba(239, 68, 68, 0.14); color: #dc2626;';
    }

    if (options.category) category = options.category;
    if (options.targetTab) targetTab = options.targetTab;
    if (options.actionText) actionText = options.actionText;

    const langCls = typeof detectScriptLanguage === 'function' ? detectScriptLanguage(message) : '';

    const banner = document.createElement('div');
    banner.className = `m-banner m-banner--${type}`;
    banner.innerHTML = `
        <div class="m-banner__icon" style="${iconBg}">
            ${iconSvg}
        </div>
        <div class="m-banner__content">
            <div class="m-banner__header">
                <span class="m-banner__tag font-800" style="color:var(--text-2);">${escapeHtml(category)}</span>
                <span class="m-banner__time font-mono">Just now</span>
            </div>
            <div class="m-banner__text ${langCls}" dir="auto">${escapeHtml(message)}</div>
        </div>
        ${actionText ? `<div class="m-banner__action">${escapeHtml(actionText)}</div>` : ''}
    `;

    function dismissBanner(el) {
        if (!el || el._dismissed) return;
        el._dismissed = true;
        el.classList.remove('show');
        el.classList.add('dismissing');
        setTimeout(() => {
            if (el.remove) el.remove();
            else if (el.parentNode) el.parentNode.removeChild(el);
        }, 250);
    }

    banner.addEventListener('click', () => {
        if (targetTab && typeof switchMemberTab === 'function') {
            switchMemberTab(targetTab);
        }
        dismissBanner(banner);
    });

    let startY = 0;
    banner.addEventListener('touchstart', (e) => {
        startY = e.touches[0].clientY;
    }, { passive: true });
    banner.addEventListener('touchmove', (e) => {
        if (e.touches[0].clientY - startY < -15) {
            dismissBanner(banner);
        }
    }, { passive: true });

    while (container.children.length >= 2) {
        const first = container.firstElementChild;
        if (first.remove) first.remove();
        else first.parentNode.removeChild(first);
    }

    container.appendChild(banner);
    requestAnimationFrame(() => banner.classList.add('show'));
    setTimeout(() => dismissBanner(banner), 4200);
}

// ── Core Data Loader & Multi-Tab Renderer ────────────────────────────────────
async function loadMemberData(fullReload = true) {
    try {
        const [members, teams, progs, regs, scores, activeMode, activeScope, publishedGraph] = await Promise.all([
            FestDB.getMembers(),
            FestDB.getTeams(),
            FestDB.getPrograms(),
            FestDB.getRegistrations(),
            FestDB.getScores(),
            (typeof FestDB !== 'undefined' && typeof FestDB.getScoringMode === 'function') ? FestDB.getScoringMode() : null,
            (typeof FestDB !== 'undefined' && typeof FestDB.getPointsScope === 'function') ? FestDB.getPointsScope() : null,
            (typeof FestDB !== 'undefined' && typeof FestDB.getPublishedLeaderGraph === 'function') ? FestDB.getPublishedLeaderGraph() : null
        ]);
        window.mPublishedGraph = publishedGraph;

        if (activeMode && typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
            RulesEngine.setActiveScoringMode(activeMode);
        }
        if (activeScope && typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
            RulesEngine.setActivePointsScope(activeScope);
        }

        mAllMembers = members;
        const matched = members.find(m => m.id === session.memberId);
        if (matched) {
            mMember = matched;
            session.memberName = matched.name;
            session.chestNumber = matched.chest_number;
            session.section = matched.section;
            session.teamId = matched.team_id;
            const updatedTeam = teams.find(t => t.id === matched.team_id);
            session.teamName = updatedTeam ? updatedTeam.name : 'Independent';
            try {
                sessionStorage.setItem('FEST_SESSION', JSON.stringify(session));
                localStorage.setItem('FEST_MEMBER_SAVED_SESSION', JSON.stringify(session));
            } catch (_) {}
        } else {
            mMember = {
                id: session.memberId,
                name: session.memberName,
                chest_number: session.chestNumber,
                section: session.section,
                team_id: session.teamId
            };
        }
        mAllTeams = teams;
        mTeam = teams.find(t => t.id === mMember.team_id);
        mPrograms = progs;
        mAllRegistrations = regs;
        mScores = scores;

        // Profile Snapshot & Hero Card
        const memberName = mMember.name || 'Student';
        const memberChest = mMember.chest_number || '—';
        const teamName = mTeam ? mTeam.name : 'Independent';
        const sectionName = mMember.section || 'General';

        document.getElementById('memberHeaderName').innerText = memberName;
        document.getElementById('memberHeaderChest').innerText = `#${memberChest}`;

        // Update avatar monogram
        const avatarEl = document.querySelector('.m-avatar');
        if (avatarEl) avatarEl.textContent = memberName.charAt(0).toUpperCase();

        document.getElementById('memberProfileName').innerText = memberName;
        document.getElementById('memberProfileChest').innerText = `#${memberChest}`;
        document.getElementById('memberProfileTeam').innerText = escapeHtml(teamName);
        document.getElementById('memberProfileSection').innerText = escapeHtml(sectionName);

        // Digital ID Tab sync
        const idName = document.getElementById('digitalIdName');
        const idTeam = document.getElementById('digitalIdTeam');
        const idChest = document.getElementById('digitalIdChest');
        if (idName) idName.innerText = memberName;
        if (idTeam) idTeam.innerText = `${teamName} • ${sectionName}`;
        if (idChest) idChest.innerText = `#${memberChest}`;

        // Compute rankings & personal medals
        computeTeamRankingsAndStats();

        // Render Views
        renderScheduleViews();
        renderResultsViews();
        renderTeamStandings();

        // Check if currently on badge tab
        if (activeMemberTab === 'badge') {
            renderDigitalIdBadge();
        }

        // Live Comms: Notifications, Quiz & Polls
        loadMemberNotifications();
        checkActiveQuizOrPollOnLoad();
        if (typeof renderFinalizedQuizAndPollFeed === 'function') {
            renderFinalizedQuizAndPollFeed();
        }
    } catch (err) {
        console.error("Member data load error:", err);
        showToast("Error loading profile", "error");
    }
}

// ── Compute Team Rankings and Personal Statistics ────────────────────────────
function computeTeamRankingsAndStats() {
    const graph = window.mPublishedGraph;
    let teamRankText = '—';
    let teamPointsText = '0.0 pts';

    if (graph && graph.isSuspense) {
        teamRankText = '—';
        teamPointsText = 'Suspense';
    } else if (graph && Array.isArray(graph.teams) && graph.teams.length > 0) {
        const myTeamIndex = graph.teams.findIndex(t => t.id === (mTeam ? mTeam.id : null) || (t.code && (mTeam ? (mTeam.code || '').toUpperCase() : null) === t.code.toUpperCase()));
        const myTeamStanding = myTeamIndex >= 0 ? graph.teams[myTeamIndex] : null;
        teamRankText = myTeamIndex >= 0 ? `#${myTeamIndex + 1}` : '—';
        const pts = myTeamStanding ? (myTeamStanding.formattedTotal || myTeamStanding.total || '0') : '0';
        teamPointsText = `${pts} pts`;
    } else {
        teamRankText = '—';
        teamPointsText = '0.0 pts';
    }

    const statTeamEl = document.getElementById('statTeamRankPoints');
    const statTeamLbl = document.getElementById('statTeamRankPointsLabel');
    if (statTeamEl) statTeamEl.innerText = teamRankText;
    if (statTeamLbl) statTeamLbl.innerText = (graph && graph.isSuspense) ? 'Rank · In Suspense' : `Rank · ${teamPointsText}`;

    // Personal Enrolled Count
    const myRegs = mAllRegistrations.filter(r => r.member_id === mMember.id && r.status !== 'cancelled');
    const enrolledEl = document.getElementById('statEnrolledCount');
    if (enrolledEl) enrolledEl.innerText = myRegs.length;

    // Personal Medals count (1st, 2nd, 3rd)
    let medalCount = 0;
    let publishedCount = 0;

    myRegs.forEach(reg => {
        const prog = mPrograms.find(p => p.id === reg.program_id) || {};
        const isCompleted = (prog.status === 'completed' || prog.status === 'finished' || prog.status === 'published' || !!prog.is_published);
        if (isCompleted && prog.is_published) {
            publishedCount++;
            const res = RulesEngine.rankProgramCandidates(prog, mAllRegistrations, mAllMembers, mScores, mAllTeams);
            const myCand = res.ranked.find(c => 
                c.reg.id === reg.id || 
                (c.reg._siblingRegs && c.reg._siblingRegs.some(sr => sr.id === reg.id))
            );
            if (myCand && myCand.rank && typeof myCand.rank === 'number' && myCand.rank <= 3) {
                medalCount++;
            }
        }
    });

    const medalsEl = document.getElementById('statMyMedals');
    if (medalsEl) medalsEl.innerText = medalCount;

    // Tab counts
    const tabSchedCount = document.getElementById('tabCountSchedule');
    const tabResCount = document.getElementById('tabCountResults');
    const schedSub = document.getElementById('scheduleTotalSub');
    const resSub = document.getElementById('resultsTotalSub');

    if (tabSchedCount) {
        tabSchedCount.innerText = myRegs.length;
        tabSchedCount.style.display = myRegs.length > 0 ? 'inline-flex' : 'none';
    }
    if (tabResCount) {
        tabResCount.innerText = medalCount;
        tabResCount.style.display = medalCount > 0 ? 'inline-flex' : 'none';
    }
    if (schedSub) schedSub.innerText = `${myRegs.length} Events Total`;
    if (resSub) resSub.innerText = `${medalCount} Medal${medalCount === 1 ? '' : 's'}`;
}

// ── Render Schedule: Mobile Cards + Desktop Table ───────────────────────────
function renderScheduleViews() {
    const cardsContainer = document.getElementById('memberScheduleCardsContainer');
    const tbody = document.getElementById('memberScheduleTableBody');
    const liveAlert = document.getElementById('liveStageAlert');

    if (cardsContainer) cardsContainer.innerHTML = '';
    if (tbody) tbody.innerHTML = '';

    const myRegs = mAllRegistrations.filter(r => r.member_id === mMember.id && r.status !== 'cancelled');

    if (myRegs.length === 0) {
        const emptyMsg = `
            <div class="card text-center" style="padding: 30px 16px; margin: 12px;">
                <div style="font-size: 32px; color: var(--text-3); margin-bottom: 8px;">${SVG_ICONS.calendar}</div>
                <div class="fs-15 font-700 text-0">No Events Enrolled</div>
                <div class="fs-12 text-muted mt-1">You are not currently registered for any festival programmes.</div>
            </div>
        `;
        if (cardsContainer) cardsContainer.innerHTML = emptyMsg;
        if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted" style="padding:24px;">No events registered.</td></tr>';
        if (liveAlert) liveAlert.style.display = 'none';
        return;
    }

    let activeLiveEvent = null;

    myRegs.forEach(reg => {
        const prog = mPrograms.find(p => p.id === reg.program_id) || {};
        const isCompleted = (prog.status === 'completed' || prog.status === 'finished' || prog.status === 'published' || !!prog.is_published);
        const isLiveNow = (prog.status === 'deployed' && prog.active_code && reg.lot_code && prog.active_code.toString().trim().toUpperCase() === reg.lot_code.toString().trim().toUpperCase());
        const isDeployed = (prog.status === 'deployed');

        if (isLiveNow && !activeLiveEvent) {
            activeLiveEvent = { prog, reg };
        }

        // Status badge for registration/application
        let statusBadge = '<span class="badge status-pending">Pending Approval</span>';
        if (reg.status === 'confirmed') statusBadge = `<span class="badge status-confirmed">${SVG_ICONS.checkCircle} Confirmed</span>`;
        if (reg.status === 'revision_requested') statusBadge = `<span class="badge badge-amber" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a;">${SVG_ICONS.edit} Revision</span>`;

        // Event status badge
        let progEventBadge = `<span class="badge" style="background:var(--surface-2); color:var(--text-2); border:1px solid var(--border); font-weight:600;">${SVG_ICONS.clock} Scheduled</span>`;
        if (isCompleted) {
            progEventBadge = `<span class="badge" style="background:#dcfce7; color:#15803d; border:1px solid #bbf7d0; font-weight:700;">${SVG_ICONS.checkCircle} Completed</span>`;
        } else if (isLiveNow || isDeployed) {
            progEventBadge = `<span class="badge badge-green" style="background:rgba(16,185,129,0.15); color:#059669; border:1px solid #a7f3d0; font-weight:700;">${SVG_ICONS.live} Live on Stage</span>`;
        }

        // Lot badge: if completed and no lot code, show Completed chip
        let lotBadgeHtml = '';
        if (reg.lot_code) {
            lotBadgeHtml = `<span class="lot-badge">${SVG_ICONS.ticket} LOT #${escapeHtml(reg.lot_code)}</span>`;
        } else if (isCompleted) {
            lotBadgeHtml = `<span class="lot-badge" style="background: linear-gradient(135deg, #059669, #10b981); color:#fff; font-size:11px;">${SVG_ICONS.checkCircle} Completed</span>`;
        } else {
            lotBadgeHtml = `<span class="lot-badge no-lot">${SVG_ICONS.clock} No Lot Yet</span>`;
        }

        const schedDateStr = prog.schedule_date || '';
        const schedTimeStr = prog.schedule_time && typeof window.formatMinutesTo12H === 'function' && typeof window.timeToMinutes === 'function' ? window.formatMinutesTo12H(window.timeToMinutes(prog.schedule_time)) : (prog.schedule_time || '');
        const fullSchedText = [schedDateStr, schedTimeStr].filter(Boolean).join(' • ');

        // 1. Render Mobile Card
        if (cardsContainer) {
            const cardEl = document.createElement('div');
            cardEl.className = `event-card ${isLiveNow ? 'card-highlight-active' : (isCompleted ? 'card-completed' : '')}`;
            cardEl.innerHTML = `
                ${isLiveNow ? `<div class="badge badge-green mb-2 fs-10 uppercase font-800">${SVG_ICONS.live} LIVE ON STAGE NOW</div>` : ''}
                ${isCompleted ? `
                <div class="badge mb-2 fs-10 uppercase font-800" style="background: rgba(16, 185, 129, 0.12); color: #047857; border: 1px solid rgba(16, 185, 129, 0.35); display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 6px;">
                    ${SVG_ICONS.checkCircle} COMPLETED ${prog.is_published ? '• RESULT OUT' : ''}
                </div>` : ''}
                <div class="event-card__top">
                    <div style="flex: 1; min-width: 0;">
                        <div class="event-card__title">${escapeHtml(prog.name || 'Event')}</div>
                        <div class="flex items-c gap-2 mt-1">
                            <span class="badge" style="background:var(--surface-2); color:var(--text-1); font-size:10px;">${escapeHtml(prog.type || 'Stage')}</span>
                            <span class="badge" style="background:var(--surface-2); color:var(--text-2); font-size:10px;">${escapeHtml(prog.section || 'General')}</span>
                        </div>
                    </div>
                    <div>
                        ${lotBadgeHtml}
                    </div>
                </div>

                <div class="event-meta-grid">
                    <div class="event-meta-item">
                        ${SVG_ICONS.pin}
                        <span>Venue: <b>${escapeHtml(prog.venue || 'Main Stage')}</b></span>
                    </div>
                    <div class="event-meta-item">
                        ${SVG_ICONS.stopwatch}
                        <span>Time: <b>${prog.std_time_minutes ? prog.std_time_minutes + 'm' : '—'}</b></span>
                    </div>
                    ${fullSchedText ? `
                    <div class="event-meta-item" style="grid-column: span 2; background: rgba(14,165,233,0.06); padding: 4px 8px; border-radius: 4px;">
                        <span style="color:#0284c7; font-size:11px; font-weight:600; display:inline-flex; align-items:center; gap:4px;">${SVG_ICONS.calendar} Scheduled: <b>${escapeHtml(fullSchedText)}</b></span>
                    </div>` : ''}
                    <div class="event-meta-item" style="grid-column: span 2; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px; padding-top: 4px;">
                        <div style="display: flex; align-items: center; gap: 6px;">
                            <span class="text-muted">Event Status:</span>
                            ${progEventBadge}
                        </div>
                        <div style="display: flex; align-items: center; gap: 6px;">
                            <span class="text-muted">Application:</span>
                            ${statusBadge}
                        </div>
                    </div>
                </div>
            `;
            cardsContainer.appendChild(cardEl);
        }

        // 2. Render Desktop Table Row
        if (tbody) {
            tbody.innerHTML += `
                <tr class="${isLiveNow ? 'highlight-row' : ''}">
                    <td>
                        <b>${escapeHtml(prog.name || 'Event')}</b>
                        ${isLiveNow ? '<span class="badge badge-green ml-1 fs-10">LIVE</span>' : ''}
                        ${isCompleted ? '<span class="badge ml-1 fs-10" style="background:#dcfce7; color:#15803d; font-weight:700;">COMPLETED</span>' : ''}
                        ${fullSchedText ? `<div style="font-size:11px; color:#0284c7; margin-top:2px; display:inline-flex; align-items:center; gap:4px;">${SVG_ICONS.clock} ${escapeHtml(fullSchedText)}</div>` : ''}
                    </td>
                    <td><span class="badge" style="background:#f1f5f9; color:#475569;">${escapeHtml(prog.type || 'Stage')} • ${escapeHtml(prog.section || 'General')}</span></td>
                    <td><span class="badge" style="background:#e0f2fe; color:#0369a1;">${SVG_ICONS.pin} ${escapeHtml(prog.venue || 'Main Stage')}</span></td>
                    <td>
                        ${progEventBadge}
                        <div class="mt-1">${statusBadge}</div>
                    </td>
                    <td><b style="font-size:16px; color:var(--blue);">${escapeHtml(reg.lot_code || (isCompleted ? '—' : '—'))}</b></td>
                </tr>
            `;
        }
    });

    // Handle Live Stage Alert Banner
    if (liveAlert) {
        if (activeLiveEvent) {
            liveAlert.style.display = 'flex';
            document.getElementById('liveStageProgName').innerText = activeLiveEvent.prog.name || 'Active Event';
            document.getElementById('liveStageVenueMeta').innerHTML = `
                ${SVG_ICONS.pin} ${escapeHtml(activeLiveEvent.prog.venue || 'Main Stage')} &bull; Your Lot: <b>${escapeHtml(activeLiveEvent.reg.lot_code)}</b>
            `;
        } else {
            liveAlert.style.display = 'none';
        }
    }
}

// ── Render Results: Mobile Cards + Desktop Table (Medal Winning Programmes Only) ─
function renderResultsViews() {
    const cardsContainer = document.getElementById('memberResultsCardsContainer');
    const tbody = document.getElementById('memberResultsTableBody');
    const resSub = document.getElementById('resultsTotalSub');

    if (cardsContainer) cardsContainer.innerHTML = '';
    if (tbody) tbody.innerHTML = '';

    const myRegs = mAllRegistrations.filter(r => r.member_id === mMember.id && r.status !== 'cancelled');

    // Filter to ONLY programmes where the candidate earned a podium medal (1st, 2nd, or 3rd place)
    const medalEntries = [];

    myRegs.forEach(reg => {
        const prog = mPrograms.find(p => p.id === reg.program_id) || {};
        const isCompleted = (prog.status === 'completed' || prog.status === 'finished' || prog.status === 'published' || !!prog.is_published);
        const isPublished = !!(isCompleted && prog.is_published);

        if (!isPublished) return;

        const res = RulesEngine.rankProgramCandidates(prog, mAllRegistrations, mAllMembers, mScores, mAllTeams);
        const myCand = res.ranked.find(c => 
            c.reg.id === reg.id || 
            (c.reg._siblingRegs && c.reg._siblingRegs.some(sr => sr.id === reg.id))
        );

        if (myCand && myCand.rank && typeof myCand.rank === 'number' && myCand.rank <= 3) {
            medalEntries.push({ reg, prog, myCand });
        }
    });

    if (resSub) {
        resSub.innerText = `${medalEntries.length} Medal${medalEntries.length === 1 ? '' : 's'}`;
    }

    if (medalEntries.length === 0) {
        const emptyMsg = `
            <div class="card text-center" style="padding: 36px 16px; margin: 12px; background: var(--surface-1); border: 1px solid var(--border); border-radius: 16px;">
                <div style="font-size: 36px; color: var(--text-3); margin-bottom: 10px;">${SVG_ICONS.trophy}</div>
                <div class="fs-15 font-700 text-0">No Medals Yet</div>
                <div class="fs-12 text-muted mt-1" style="max-width: 280px; margin: 4px auto 0;">Programmes where you secure a 1st, 2nd, or 3rd place podium medal will be showcased here.</div>
            </div>
        `;
        if (cardsContainer) cardsContainer.innerHTML = emptyMsg;
        if (tbody) tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted" style="padding:28px;">No medal achievements yet.</td></tr>';
        return;
    }

    medalEntries.forEach(({ reg, prog, myCand }) => {
        const r = myCand.rank;
        let medalClass = '';
        let rankMedalHtml = '';
        let tableRankDisplay = '';

        if (r === 1) {
            medalClass = 'gold';
            rankMedalHtml = `<span class="rank-medal-chip gold-medal">${SVG_ICONS.medal} 1st Place (Gold)</span>`;
            tableRankDisplay = '<span class="rank-badge rank-1">1</span>';
        } else if (r === 2) {
            medalClass = 'silver';
            rankMedalHtml = `<span class="rank-medal-chip silver-medal">${SVG_ICONS.medal} 2nd Place (Silver)</span>`;
            tableRankDisplay = '<span class="rank-badge rank-2">2</span>';
        } else if (r === 3) {
            medalClass = 'bronze';
            rankMedalHtml = `<span class="rank-medal-chip bronze-medal">${SVG_ICONS.medal} 3rd Place (Bronze)</span>`;
            tableRankDisplay = '<span class="rank-badge rank-3">3</span>';
        }

        const isIndiv = (typeof RulesEngine !== 'undefined' && RulesEngine.isIndividualEligible)
            ? RulesEngine.isIndividualEligible(prog)
            : (!RulesEngine.isGroup(prog) && !RulesEngine.isGeneral(prog) && !RulesEngine.isSpecial(prog));

        let scoreSummaryHtml = '';
        let tableScoreDisplay = '';

        if (myCand.championshipPoints > 0) {
            if (isIndiv) {
                scoreSummaryHtml = `
                    <div class="result-score-highlight">${myCand.formattedPoints} pts</div>
                    <div class="fs-11 text-muted">Exact: <b>${escapeHtml(myCand.exactDisplay)}</b> (${myCand.exactPercentage})</div>
                `;
                tableScoreDisplay = `<b style="font-size:15px; color:var(--blue);">${myCand.formattedPoints} pts</b> <span class="text-muted fs-11" style="display:block;">${escapeHtml(myCand.exactDisplay)} (${myCand.exactPercentage})</span>`;
            } else {
                const tagLabel = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup && RulesEngine.isGroup(prog)) ? 'Group: Team Only' : 'General: Team Only';
                scoreSummaryHtml = `
                    <div class="result-score-highlight" style="color:var(--text-2);">${myCand.formattedPoints} pts</div>
                    <div class="fs-11 text-muted"><b>${tagLabel}</b> &bull; Exact: ${escapeHtml(myCand.exactDisplay)}</div>
                `;
                tableScoreDisplay = `<b style="font-size:14px; color:var(--text-2);">${myCand.formattedPoints} pts</b> <span class="badge badge-subtle fs-10 ml-1" style="font-size:10px;">${tagLabel}</span>`;
            }
        } else {
            scoreSummaryHtml = `
                <div class="result-score-highlight" style="color:var(--text-1);">${escapeHtml(myCand.exactDisplay)}</div>
                <div class="fs-11 text-muted">Podium Medal Finish</div>
            `;
            tableScoreDisplay = `<span class="text-muted fs-12">${escapeHtml(myCand.exactDisplay)}</span>`;
        }

        const tableStatusBadge = `<span class="badge status-confirmed">${SVG_ICONS.checkCircle} Published</span>`;

        // 1. Mobile Result Card
        if (cardsContainer) {
            const cardEl = document.createElement('div');
            cardEl.className = `result-card ${medalClass}`;
            cardEl.innerHTML = `
                <div class="result-rank-header">
                    ${rankMedalHtml}
                    <div>
                        ${scoreSummaryHtml}
                    </div>
                </div>

                <div class="fs-15 font-700 text-0 mb-2">${escapeHtml(prog.name || 'Event')}</div>

                <div class="flex between items-c fs-11 text-muted pt-2" style="border-top:1px dashed var(--border);">
                    <span>${SVG_ICONS.stopwatch} Recorded: <b>${escapeHtml(reg.duration_used || '—')}</b></span>
                    <span>${SVG_ICONS.pin} ${escapeHtml(prog.venue || 'Main Stage')}</span>
                </div>
            `;
            cardsContainer.appendChild(cardEl);
        }

        // 2. Desktop Table Row
        if (tbody) {
            tbody.innerHTML += `
                <tr>
                    <td><b>${escapeHtml(prog.name || 'Event')}</b></td>
                    <td><small class="text-muted">${escapeHtml(reg.duration_used || '—')}</small></td>
                    <td>${tableStatusBadge}</td>
                    <td>${tableRankDisplay}</td>
                    <td>${tableScoreDisplay}</td>
                </tr>
            `;
        }
    });
}

// ── Render Digital ID QR Badge ───────────────────────────────────────────────
function renderDigitalIdBadge() {
    const container = document.getElementById('digitalIdQrContainer');
    if (!container || !mMember) return;

    container.innerHTML = '';

    if (typeof QRCode !== 'undefined') {
        try {
            new QRCode(container, {
                text: mMember.chest_number || 'UNKNOWN',
                width: 160,
                height: 160,
                colorDark: '#0f172a',
                colorLight: '#ffffff',
                correctLevel: (typeof QRCode.CorrectLevel !== 'undefined') ? QRCode.CorrectLevel.H : 0
            });
        } catch (e) {
            console.warn("QR code generation error:", e);
            container.innerHTML = `<div class="font-mono fs-28 font-900 text-blue" style="padding:30px;">#${escapeHtml(mMember.chest_number)}</div>`;
        }
    } else {
        container.innerHTML = `<div class="font-mono fs-28 font-900 text-blue" style="padding:30px;">#${escapeHtml(mMember.chest_number)}</div>`;
    }
}

// ── Render Team Standings Leaderboard ────────────────────────────────────────
function renderTeamStandings() {
    const container = document.getElementById('memberTeamStandingsBody');
    if (!container) return;
    container.innerHTML = '';

    const graph = window.mPublishedGraph;

    const updateTag = document.getElementById('teamStandingsUpdatedTag');
    if (updateTag) {
        if (graph && graph.isSuspense) {
            updateTag.innerText = 'Suspense Mode Active';
        } else if (graph && graph.publishedAt) {
            updateTag.innerText = `Released ${new Date(graph.publishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        } else {
            updateTag.innerText = `Updated ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        }
    }

    // 1. Suspense Mode Curtain
    if (graph && graph.isSuspense) {
        container.innerHTML = `
            <div class="card text-center" style="padding: 36px 16px; margin: 12px; background: rgba(245, 158, 11, 0.05); border: 1.5px dashed rgba(245, 158, 11, 0.35); border-radius: 16px;">
                <div style="font-size: 32px; color: var(--amber); margin-bottom: 8px;">🔒</div>
                <div class="fs-15 font-700 text-0">Championship Standings in Suspense</div>
                <div class="fs-12 text-muted mt-1">Official total points have been locked behind the suspense curtain by Central Administration until the next announcement.</div>
            </div>
        `;
        return;
    }

    // 2. Awaiting Official Release
    if (!graph || !Array.isArray(graph.teams) || graph.teams.length === 0) {
        container.innerHTML = `
            <div class="card text-center" style="padding: 32px 16px; margin: 12px; background: var(--surface-1); border: 1px solid var(--border); border-radius: 16px;">
                <div style="font-size: 32px; color: var(--text-3); margin-bottom: 8px;">🛡️</div>
                <div class="fs-15 font-700 text-0">Standings Awaiting Official Release</div>
                <div class="fs-12 text-muted mt-1">Official championship total points will appear once released by Central Administration.</div>
            </div>
        `;
        return;
    }

    const teams = graph.teams.map(t => ({
        ...t,
        total: Number(t.total) || 0
    })).sort((a, b) => b.total - a.total);
    const maxPoints = Math.max(1, teams[0].total);
    const escape = (typeof escapeHtml === 'function') ? escapeHtml : (s => String(s || ''));

    let html = '';

    // ──────────────────────────────────────────────────────────────────────────
    // 1. OLYMPIC PODIUM (TOP 3 TEAMS SHOWCASE)
    // ──────────────────────────────────────────────────────────────────────────
    if (teams.length >= 2) {
        const team1 = teams[0];
        const team2 = teams[1];
        const team3 = teams.length >= 3 ? teams[2] : null;

        const isT1My = mTeam && team1.id === mTeam.id;
        const isT2My = mTeam && team2.id === mTeam.id;
        const isT3My = mTeam && team3 && team3.id === mTeam.id;

        const t1Init = (team1.name || '1').charAt(0).toUpperCase();
        const t2Init = (team2.name || '2').charAt(0).toUpperCase();
        const t3Init = team3 ? (team3.name || '3').charAt(0).toUpperCase() : '';

        html += `
        <div class="podium-card">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:4px; padding:0 4px;">
                <span style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.06em; color:var(--text-2);">Top Podium</span>
                <span style="font-size:10px; font-weight:700; color:var(--amber); background:rgba(245,158,11,0.12); padding:2px 8px; border-radius:10px;">🏆 Championship Leaders</span>
            </div>

            <div class="podium-stage">
                <!-- 2ND PLACE (SILVER) -->
                <div class="podium-col">
                    <div class="podium-avatar-wrap">
                        ${isT2My ? '<span class="podium-you-pill">YOU</span>' : ''}
                        <div class="podium-avatar silver">
                            ${t2Init}
                            <span class="podium-medal">🥈</span>
                        </div>
                    </div>
                    <div class="podium-team-name" title="${escape(team2.name)}">${escape(team2.name)}</div>
                    <div class="podium-score font-mono">${team2.total.toFixed(1)} <small>pts</small></div>
                    <div class="podium-block block-2">
                        <span class="podium-rank-num">2</span>
                    </div>
                </div>

                <!-- 1ST PLACE (GOLD) -->
                <div class="podium-col">
                    <div class="podium-avatar-wrap">
                        <div class="podium-crown">👑</div>
                        ${isT1My ? '<span class="podium-you-pill">YOU</span>' : ''}
                        <div class="podium-avatar gold">
                            ${t1Init}
                            <span class="podium-medal">🥇</span>
                        </div>
                    </div>
                    <div class="podium-team-name" title="${escape(team1.name)}">${escape(team1.name)}</div>
                    <div class="podium-score gold font-mono">${team1.total.toFixed(1)} <small>pts</small></div>
                    <div class="podium-block block-1">
                        <span class="podium-rank-num">1</span>
                    </div>
                </div>

                <!-- 3RD PLACE (BRONZE) -->
                ${team3 ? `
                <div class="podium-col">
                    <div class="podium-avatar-wrap">
                        ${isT3My ? '<span class="podium-you-pill">YOU</span>' : ''}
                        <div class="podium-avatar bronze">
                            ${t3Init}
                            <span class="podium-medal">🥉</span>
                        </div>
                    </div>
                    <div class="podium-team-name" title="${escape(team3.name)}">${escape(team3.name)}</div>
                    <div class="podium-score font-mono">${team3.total.toFixed(1)} <small>pts</small></div>
                    <div class="podium-block block-3">
                        <span class="podium-rank-num">3</span>
                    </div>
                </div>` : ''}
            </div>
        </div>
        `;
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 2. "YOUR TEAM" STATUS HERO CARD
    // ──────────────────────────────────────────────────────────────────────────
    if (mTeam) {
        const myTeamIdx = teams.findIndex(t => t.id === mTeam.id);
        const myTeamStanding = teams[myTeamIdx];

        if (myTeamStanding) {
            const myRank = myTeamIdx + 1;
            const myInit = (myTeamStanding.name || 'T').charAt(0).toUpperCase();
            const gapToLeader = maxPoints - myTeamStanding.total;

            let gapHtml = '';
            if (myRank === 1) {
                gapHtml = '<span class="my-team-gap-pill leader">🏆 Leading Championship</span>';
            } else {
                gapHtml = `<span class="my-team-gap-pill chasing">▼ -${gapToLeader.toFixed(1)} pts to 1st</span>`;
            }

            const gWins = myTeamStanding.wins?.first || 0;
            const sWins = myTeamStanding.wins?.second || 0;
            const bWins = myTeamStanding.wins?.third || 0;
            const totalMedals = gWins + sWins + bWins;

            html += `
            <div class="my-team-standings-card">
                <div class="my-team-card-top">
                    <div style="display:flex; align-items:center; gap:10px;">
                        <div class="my-team-avatar">${myInit}</div>
                        <div>
                            <div class="my-team-sub">Your Team Standing</div>
                            <div class="my-team-name">${escape(myTeamStanding.name)}</div>
                        </div>
                    </div>
                    <div class="my-team-rank-pill">
                        <span class="rank-tag">#${myRank}</span>
                        <span class="rank-total">of ${teams.length} Houses</span>
                    </div>
                </div>

                <div class="my-team-stat-bar">
                    <div class="my-team-score-tally">
                        <span class="my-team-pts font-mono">${myTeamStanding.total.toFixed(1)}</span>
                        <span class="my-team-pts-lbl">PTS</span>
                    </div>
                    <div>
                        ${gapHtml}
                    </div>
                </div>

                <div class="my-team-medals-row">
                    <span class="medal-tally-chip">🥇 ${gWins}</span>
                    <span class="medal-tally-chip">🥈 ${sWins}</span>
                    <span class="medal-tally-chip">🥉 ${bWins}</span>
                    <span style="margin-left:auto; font-size:10.5px; color:var(--text-3);">${totalMedals} Total Podium Medals</span>
                </div>
            </div>
            `;
        }
    }

    // ──────────────────────────────────────────────────────────────────────────
    // 3. ALL TEAMS RANKED CARDS STREAM
    // ──────────────────────────────────────────────────────────────────────────
    html += `
    <div class="standings-list-header">
        <span class="standings-list-title">All Team Standings</span>
        <span class="standings-list-count">${teams.length} Houses Competing</span>
    </div>
    <div class="standings-cards-wrap">
    `;

    teams.forEach((tm, idx) => {
        const isMyTeam = mTeam && tm.id === mTeam.id;
        const rank = idx + 1;
        const pct = Math.max(8, Math.min(100, Math.round((tm.total / maxPoints) * 100)));
        const gap = maxPoints - tm.total;

        let diffText = '';
        let diffClass = '';
        if (idx === 0) {
            diffText = 'Leader';
            diffClass = 'leader';
        } else {
            diffText = `-${gap.toFixed(1)} pts`;
            diffClass = 'behind';
        }

        let rankBadgeContent = `#${rank}`;
        if (rank === 1) rankBadgeContent = '🥇';
        else if (rank === 2) rankBadgeContent = '🥈';
        else if (rank === 3) rankBadgeContent = '🥉';

        html += `
        <div class="team-rank-card ${isMyTeam ? 'is-my-team-card' : ''}">
            <div class="team-rank-card-left">
                <div class="team-rank-badge ${rank <= 3 ? 'rank-' + rank : ''}">
                    ${rankBadgeContent}
                </div>
                <div class="team-rank-info">
                    <div class="team-name-row">
                        <span class="team-rank-name">${escape(tm.name)}</span>
                        ${isMyTeam ? '<span class="team-my-badge">YOUR TEAM</span>' : ''}
                    </div>
                    <div class="team-rank-medals">
                        <span>🥇 ${tm.wins?.first || 0}</span>
                        <span>🥈 ${tm.wins?.second || 0}</span>
                        <span>🥉 ${tm.wins?.third || 0}</span>
                        <span class="team-diff-text ${diffClass}">• ${diffText}</span>
                    </div>
                </div>
            </div>

            <div class="team-rank-card-right">
                <div class="team-rank-points font-mono">${tm.total.toFixed(1)} <small>PTS</small></div>
                <div class="team-progress-track">
                    <div class="team-progress-fill" style="width: ${pct}%;"></div>
                </div>
            </div>
        </div>
        `;
    });

    html += `</div>`;

    container.innerHTML = html;
}

// ── PDF Transcript Generation ────────────────────────────────────────────────
function downloadMyTranscript(action = 'save') {
    try {
        const myRegs = mAllRegistrations.filter(r => r.member_id === mMember.id && r.status !== 'cancelled');
        if (myRegs.length === 0) return showToast("No registered events found to export.", "error");

        if (typeof PdfEngine === 'undefined' || typeof PdfEngine.generateStudentTranscript !== 'function') {
            return showToast("PDF engine not loaded. Please try again.", "error");
        }

        PdfEngine.generateStudentTranscript(mMember, mTeam, myRegs, mPrograms, mScores, mAllMembers, mAllRegistrations, mAllTeams, { action: action });
    } catch (err) {
        console.error("PDF generation error:", err);
        showToast("Error generating transcript PDF.", "error");
    }
}
window.downloadMyTranscript = downloadMyTranscript;
window.printMyTranscript = function() {
    downloadMyTranscript('print');
};

// ==============================================================================
// 🌐 MULTILINGUAL HELPER (MALAYALAM & KANNADA FONT AND LINE-HEIGHT ADAPTER)
// ==============================================================================
function detectScriptLanguage(text) {
    if (!text) return '';
    const str = String(text);
    if (/[\u0D00-\u0D7F]/.test(str)) return 'lang-ml';
    if (/[\u0C80-\u0CFF]/.test(str)) return 'lang-kn';
    return '';
}

// ==============================================================================
// 🔒 ANTI-CHEAT SECURITY ENGINE FOR INSTANT QUIZ ARENA
// ==============================================================================
let mActiveQuiz = null;
let mQuizStartTime = null;
let mQuizTimerInterval = null;
let mQuizRemainingSeconds = 0;
let mQuizSubmitted = false;
let mQuizDisqualified = false;
let mAntiCheatListenersBound = false;

function bindAntiCheatListeners() {
    if (mAntiCheatListenersBound) return;
    mAntiCheatListenersBound = true;

    const triggerDisqualification = (reason) => {
        const modal = document.getElementById('quizArenaModal');
        const isModalOpen = modal && modal.style.display !== 'none';
        if (!mActiveQuiz || !isModalOpen || mQuizSubmitted || mQuizDisqualified) return;
        mQuizDisqualified = true;

        if (mQuizTimerInterval) {
            clearInterval(mQuizTimerInterval);
            mQuizTimerInterval = null;
        }

        // Lock UI immediately
        const lockoutAlert = document.getElementById('quizAntiCheatLockoutAlert');
        const interactiveArea = document.getElementById('quizArenaInteractiveArea');
        const statusBadge = document.getElementById('quizAntiCheatStatusBadge');
        const quizBar = document.getElementById('memberQuizBar');

        if (lockoutAlert) lockoutAlert.style.display = 'block';
        if (interactiveArea) interactiveArea.style.display = 'none';
        if (statusBadge) {
            statusBadge.style.background = '#ef4444';
            statusBadge.style.color = '#ffffff';
            statusBadge.innerHTML = `${SVG_ICONS.alertCircle} Disqualified (Anti-Cheat)`;
        }
        if (quizBar) quizBar.style.display = 'none';

        const timeTakenMs = mQuizStartTime ? Math.max(50, Math.round(performance.now() - mQuizStartTime)) : 0;

        // Auto-report disqualification violation to Admin Desk in real-time
        if (typeof FestDB !== 'undefined' && FestDB.submitQuizResponse) {
            FestDB.submitQuizResponse({
                quiz_id: mActiveQuiz.quiz_id || mActiveQuiz.id,
                chest_number: session.chestNumber || 'UNKNOWN',
                name: session.memberName || 'Student',
                team_id: session.teamId || null,
                team_name: session.teamName || '',
                member_id: session.memberId || session.chestNumber,
                answer: `(Disqualified: ${reason})`,
                time_taken_ms: timeTakenMs,
                disqualified: true,
                disqualify_reason: reason,
                submitted_at: new Date().toISOString()
            }).catch(err => console.warn('Could not submit disqualification report:', err));
        }

        showToast(`⚠️ Anti-Cheat Triggered: ${reason}. You have been disqualified from this round.`, 'error');
    };

    // 1. Visibility change (tab switch, window minimize, lock screen)
    document.addEventListener('visibilitychange', () => {
        const modal = document.getElementById('quizArenaModal');
        const isModalOpen = modal && modal.style.display !== 'none';
        if (document.visibilityState === 'hidden' && isModalOpen && mActiveQuiz && !mQuizSubmitted && !mQuizDisqualified) {
            triggerDisqualification('Window minimized or tab switched');
        }
    });

    // 2. Window blur (app losing focus, opening side apps or devtools)
    window.addEventListener('blur', () => {
        const modal = document.getElementById('quizArenaModal');
        const isModalOpen = modal && modal.style.display !== 'none';
        if (isModalOpen && mActiveQuiz && !mQuizSubmitted && !mQuizDisqualified) {
            triggerDisqualification('Screen lost focus or app minimized');
        }
    });

    // 3. Navigation / Back button attempt
    window.addEventListener('pagehide', () => {
        const modal = document.getElementById('quizArenaModal');
        const isModalOpen = modal && modal.style.display !== 'none';
        if (isModalOpen && mActiveQuiz && !mQuizSubmitted && !mQuizDisqualified) {
            triggerDisqualification('Navigated away or closed page');
        }
    });

    window.addEventListener('popstate', () => {
        const modal = document.getElementById('quizArenaModal');
        const isModalOpen = modal && modal.style.display !== 'none';
        if (isModalOpen && mActiveQuiz && !mQuizSubmitted && !mQuizDisqualified) {
            triggerDisqualification('Back navigation attempted');
        }
    });
}

// ==============================================================================
// ⚡ LIVE QUIZ ARENA CONTROLLER
// ==============================================================================
window.handleIncomingQuizDispatched = function(quizData) {
    if (!quizData) return;
    mActiveQuiz = quizData;
    mQuizSubmitted = false;
    mQuizDisqualified = false;
    mQuizStartTime = performance.now();
    mQuizRemainingSeconds = parseInt(quizData.time_limit || 30, 10);

    // Audio chime
    if (typeof FestDB !== 'undefined' && FestDB.playNotificationChime) {
        FestDB.playNotificationChime('urgent');
    }

    // Hide previous winner banner
    const winnerBanner = document.getElementById('memberQuizWinnerBanner');
    if (winnerBanner) winnerBanner.style.display = 'none';

    // Show Live Quiz Bar
    const quizBar = document.getElementById('memberQuizBar');
    const questionText = document.getElementById('quizBarQuestionText');
    const timerText = document.getElementById('quizBarTimerText');

    if (questionText) {
        const langCls = detectScriptLanguage(quizData.question);
        questionText.className = langCls;
        questionText.innerText = `⚡ ${quizData.question}`;
    }
    if (timerText) timerText.innerText = `${mQuizRemainingSeconds}s`;
    if (quizBar) quizBar.style.display = 'block';

    // Show LIVE indicator on bottom nav Quiz tab
    const qBadge = document.getElementById('tabCountQuiz');
    if (qBadge) {
        qBadge.style.display = 'inline-flex';
        qBadge.classList.remove('hidden');
    }

    // Automatically open the Quiz Arena Modal so student can respond immediately
    openLiveQuizModal();
    startMemberQuizCountdown();
};

window.openLiveQuizModal = function() {
    if (!mActiveQuiz) {
        showToast("No active festival quiz currently in progress.", "info");
        return;
    }

    const modal = document.getElementById('quizArenaModal');
    if (!modal) return;
    modal.style.display = 'flex';

    const questionEl = document.getElementById('quizArenaQuestionText');
    const lockoutAlert = document.getElementById('quizAntiCheatLockoutAlert');
    const interactiveArea = document.getElementById('quizArenaInteractiveArea');
    const feedbackArea = document.getElementById('quizArenaSubmittedFeedback');
    const statusBadge = document.getElementById('quizAntiCheatStatusBadge');
    const timerRing = document.getElementById('quizArenaCountdownRing');

    if (timerRing) {
        timerRing.innerText = Math.max(0, mQuizRemainingSeconds);
        timerRing.classList.remove('danger');
    }

    if (questionEl) {
        const langCls = detectScriptLanguage(mActiveQuiz.question);
        questionEl.className = `quiz-question-heading font-800 fs-16 text-0 text-center mb-3 ${langCls}`;
        questionEl.innerText = mActiveQuiz.question;
        questionEl.setAttribute('dir', 'auto');
    }

    if (mQuizDisqualified) {
        if (lockoutAlert) lockoutAlert.style.display = 'block';
        if (interactiveArea) interactiveArea.style.display = 'none';
        if (feedbackArea) feedbackArea.style.display = 'none';
        if (statusBadge) {
            statusBadge.style.background = '#ef4444';
            statusBadge.style.color = '#ffffff';
            statusBadge.innerHTML = `${SVG_ICONS.alertCircle} Disqualified (Anti-Cheat)`;
        }
        return;
    }

    if (mQuizSubmitted) {
        if (lockoutAlert) lockoutAlert.style.display = 'none';
        if (interactiveArea) interactiveArea.style.display = 'none';
        if (feedbackArea) feedbackArea.style.display = 'block';
        return;
    }

    if (lockoutAlert) lockoutAlert.style.display = 'none';
    if (feedbackArea) feedbackArea.style.display = 'none';
    if (statusBadge) {
        statusBadge.style.background = '';
        statusBadge.style.color = '';
        statusBadge.innerHTML = `${SVG_ICONS.checkCircle} Anti-Cheat Armed`;
    }

    renderQuizInteractiveArea();
};

window.closeLiveQuizModal = function() {
    const modal = document.getElementById('quizArenaModal');
    if (modal) modal.style.display = 'none';
};

function renderQuizInteractiveArea() {
    const container = document.getElementById('quizArenaInteractiveArea');
    if (!container || !mActiveQuiz) return;
    container.style.display = 'block';
    container.innerHTML = '';

    const format = mActiveQuiz.format || 'options';

    if (format === 'options') {
        const options = mActiveQuiz.options || [];
        const wrap = document.createElement('div');
        wrap.className = 'flex-col gap-2';

        options.forEach((opt, idx) => {
            const letter = String.fromCharCode(65 + idx);
            const langCls = detectScriptLanguage(opt);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `quiz-option-choice-btn ${langCls}`;
            btn.innerHTML = `
                <span class="quiz-option-letter" style="background:var(--surface-3); width:28px; height:28px; border-radius:50%; display:inline-flex; align-items:center; justify-content:center; font-weight:800; font-size:12px; flex-shrink:0;">${letter}</span>
                <span style="flex:1;" dir="auto">${escapeHtml(opt)}</span>
            `;
            btn.addEventListener('click', () => handleSelectQuizOption(opt, btn));
            wrap.appendChild(btn);
        });
        container.appendChild(wrap);
    } else {
        const langCls = detectScriptLanguage(mActiveQuiz.question);
        container.innerHTML = `
            <div class="flex-col gap-3">
                <input type="text" id="quizArenaWriteInInput" class="form-control form-control-lg text-center font-700 ${langCls}" placeholder="Type your answer here (English / മലയാളം / ಕನ್ನಡ)..." dir="auto" autocomplete="off" autofocus onkeydown="if(event.key==='Enter')submitMemberQuizAnswer(this.value)">
                <button type="button" class="btn btn-primary btn-lg full-w font-800" onclick="submitMemberQuizAnswer(document.getElementById('quizArenaWriteInInput')?.value)">
                    Submit Answer Now
                </button>
            </div>
        `;
        setTimeout(() => {
            const input = document.getElementById('quizArenaWriteInInput');
            if (input) input.focus();
        }, 120);
    }
}

function startMemberQuizCountdown() {
    if (mQuizTimerInterval) clearInterval(mQuizTimerInterval);

    const timerRing = document.getElementById('quizArenaCountdownRing');
    const timerText = document.getElementById('quizBarTimerText');

    mQuizTimerInterval = setInterval(() => {
        mQuizRemainingSeconds--;

        if (timerRing) {
            timerRing.innerText = Math.max(0, mQuizRemainingSeconds);
            if (mQuizRemainingSeconds <= 5) {
                timerRing.classList.add('danger');
            }
        }
        if (timerText) {
            timerText.innerText = `${Math.max(0, mQuizRemainingSeconds)}s`;
        }

        if (mQuizRemainingSeconds <= 0) {
            clearInterval(mQuizTimerInterval);
            mQuizTimerInterval = null;
            if (!mQuizSubmitted && !mQuizDisqualified) {
                submitMemberQuizAnswer('(Time Expired: No Answer)', true);
            }
        }
    }, 1000);
}

window.handleSelectQuizOption = function(optionText, btnEl) {
    if (btnEl) {
        document.querySelectorAll('.quiz-option-choice-btn').forEach(b => b.classList.remove('selected'));
        btnEl.classList.add('selected');
    }
    submitMemberQuizAnswer(optionText);
};

window.submitMemberQuizAnswer = async function(answerText, isTimeout = false) {
    if (mQuizSubmitted || mQuizDisqualified) return;
    const ans = (answerText || '').trim();
    if (!ans && !isTimeout) {
        showToast("Please enter an answer before submitting.", "error");
        return;
    }

    mQuizSubmitted = true;
    if (mQuizTimerInterval) {
        clearInterval(mQuizTimerInterval);
        mQuizTimerInterval = null;
    }

    const timeTakenMs = mQuizStartTime ? Math.max(50, Math.round(performance.now() - mQuizStartTime)) : 0;
    const timeTakenSec = (timeTakenMs / 1000).toFixed(2);

    const interactiveArea = document.getElementById('quizArenaInteractiveArea');
    const feedbackArea = document.getElementById('quizArenaSubmittedFeedback');
    const submitTimeText = document.getElementById('quizArenaSubmitTimeText');
    const timerText = document.getElementById('quizBarTimerText');

    if (interactiveArea) interactiveArea.style.display = 'none';
    if (feedbackArea) feedbackArea.style.display = 'block';
    if (submitTimeText) {
        submitTimeText.innerText = isTimeout 
            ? 'Time Expired. Answer auto-submitted for evaluation.'
            : `Submitted in ${timeTakenSec}s! Waiting for admin verification...`;
    }
    if (timerText) timerText.innerText = 'Answered';

    try {
        if (typeof FestDB !== 'undefined' && FestDB.submitQuizResponse) {
            await FestDB.submitQuizResponse({
                quiz_id: mActiveQuiz.quiz_id || mActiveQuiz.id,
                chest_number: session.chestNumber || 'UNKNOWN',
                name: session.memberName || 'Student',
                team_id: session.teamId || null,
                team_name: session.teamName || '',
                member_id: session.memberId || session.chestNumber,
                answer: ans || '(No answer)',
                time_taken_ms: timeTakenMs,
                disqualified: false,
                submitted_at: new Date().toISOString()
            });
        }
        showToast(isTimeout ? "Time expired: submission recorded." : `Answer submitted in ${timeTakenSec}s! ⚡`, "success");
    } catch (err) {
        console.warn("Could not submit quiz response:", err);
        mQuizSubmitted = false;
        if (interactiveArea) interactiveArea.style.display = 'block';
        if (feedbackArea) feedbackArea.style.display = 'none';
        showToast("Network error submitting answer. Please tap to try again.", "error");
    }
};

// ==============================================================================
// 🏆 FINALIZED QUIZ & POLL SHOWCASE (CHAMPIONS & RESULTS)
// ==============================================================================
window.renderFinalizedQuizAndPollFeed = async function() {
    const feed = document.getElementById('arenaFinalizedFeed');
    const countBadge = document.getElementById('arenaFeedCount');
    if (!feed) return;

    try {
        if (typeof FestDB === 'undefined' || typeof FestDB.getCommunications !== 'function') return;
        const comms = await FestDB.getCommunications();
        if (!Array.isArray(comms)) return;

        // Collect finalized quiz winners and closed polls with deduplication
        const finalizedItems = [];
        const seenQuizIds = new Set();
        const seenPollIds = new Set();

        // Check comms from newest to oldest for best deduplication
        const reversedComms = [...comms].reverse();
        reversedComms.forEach(c => {
            if (!c) return;
            let data = null;
            try {
                data = typeof c.message === 'string' ? JSON.parse(c.message) : c.message;
            } catch (_) {}

            if (c.type === 'quiz_winner') {
                if (!data) return;
                const qId = String(data?.quiz_id || data?.id || c.reply_to_id || c.id);
                if (seenQuizIds.has(qId)) return;
                seenQuizIds.add(qId);
                finalizedItems.push({
                    type: 'quiz_winner',
                    created_at: c.created_at,
                    data: data
                });
            } else if (c.type === 'poll_closed' || (c.type === 'poll' && data?.status === 'closed')) {
                if (!data) return;
                const pId = String(data?.poll_id || data?.id || c.reply_to_id || c.id);
                if (seenPollIds.has(pId)) return;
                seenPollIds.add(pId);
                finalizedItems.push({
                    type: 'poll',
                    created_at: c.created_at,
                    data: data
                });
            }
        });

        // Sort latest first
        finalizedItems.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

        if (countBadge) countBadge.innerText = `${finalizedItems.length} Rounds`;

        if (finalizedItems.length === 0) {
            feed.innerHTML = `
                <div class="text-center text-muted" style="padding: 28px 16px; background:var(--surface-1); border:1px dashed var(--border); border-radius:14px;">
                    <div style="font-size: 28px; margin-bottom: 8px;">🏆</div>
                    <div class="fs-14 font-700 text-0">No Completed Rounds Yet</div>
                    <div class="fs-12 text-muted mt-1">When the stage coordinator runs an instant quiz or poll, the champion cards and results will be showcased here!</div>
                </div>
            `;
            return;
        }

        let html = '';
        finalizedItems.forEach(item => {
            const timeStr = item.created_at ? new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently';

            if (item.type === 'quiz_winner') {
                const w = item.data.winner || item.data;
                const qText = item.data.question || 'Live Stage Quiz';
                const timeSec = w.time_taken_ms ? (w.time_taken_ms / 1000).toFixed(1) + 's' : '';
                const ans = w.submitted_answer || item.data.correct_answer || '';
                const qLang = detectScriptLanguage(qText);
                const aLang = detectScriptLanguage(ans);

                html += `
                    <div class="arena-winner-item">
                        <div class="flex-between items-c mb-2">
                            <span class="badge" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; font-weight:800; font-size:11px; display:inline-flex; align-items:center; gap:4px;">
                                ${SVG_ICONS.trophy} Quiz Champion
                            </span>
                            <span class="fs-10 text-muted font-mono">${timeStr}</span>
                        </div>
                        <div class="fs-14 font-700 text-0 mb-2 ${qLang}" dir="auto">
                            ${escapeHtml(qText)}
                        </div>
                        <div style="background:rgba(245,158,11,0.06); border:1px solid rgba(245,158,11,0.2); border-radius:10px; padding:10px 12px;">
                            <div class="flex-between items-c flex-wrap gap-1">
                                <div>
                                    <span class="badge badge-blue font-mono font-800 fs-11 mr-1">#${escapeHtml(w.chest_number || '-')}</span>
                                    <b class="fs-13 text-0">${escapeHtml(w.name || w.student_name || 'Student')}</b>
                                    ${w.team_name ? `<span class="text-muted fs-11 ml-1">(${escapeHtml(w.team_name)})</span>` : ''}
                                </div>
                                ${timeSec ? `<span class="badge badge-neutral font-mono fs-11 font-800">⚡ ${timeSec}</span>` : ''}
                            </div>
                            ${ans ? `
                                <div class="fs-12 text-muted mt-2 pt-2" style="border-top: 1px dashed rgba(245,158,11,0.25);">
                                    Winning Answer: <b style="color:var(--text-0);" class="${aLang}">"${escapeHtml(ans)}"</b>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            } else if (item.type === 'poll') {
                const qText = item.data.question || 'Festival Poll';
                const opts = item.data.options || [];
                const votes = item.data.votes || [];
                const totalVotes = votes.length;
                const qLang = detectScriptLanguage(qText);

                let barsHtml = '';
                opts.forEach(opt => {
                    const count = votes.filter(v => v && v.option === opt).length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const optLang = detectScriptLanguage(opt);
                    barsHtml += `
                        <div class="mb-2">
                            <div class="flex-between items-c mb-1 fs-12">
                                <span class="font-600 ${optLang}" dir="auto">${escapeHtml(opt)}</span>
                                <span class="font-mono fs-11 text-muted font-700">${pct}% (${count})</span>
                            </div>
                            <div style="height:6px; background:var(--surface-2); border-radius:3px; overflow:hidden;">
                                <div style="width:${pct}%; height:100%; background:var(--blue); border-radius:3px; transition:width 0.4s ease;"></div>
                            </div>
                        </div>
                    `;
                });

                html += `
                    <div class="arena-poll-item">
                        <div class="flex-between items-c mb-2">
                            <span class="badge" style="background:#e0f2fe; color:#0369a1; border:1px solid #bae6fd; font-weight:800; font-size:11px; display:inline-flex; align-items:center; gap:4px;">
                                📊 Poll Results
                            </span>
                            <span class="badge badge-neutral fs-10 text-muted">Final · ${totalVotes} votes</span>
                        </div>
                        <div class="fs-14 font-700 text-0 mb-3 ${qLang}" dir="auto">
                            ${escapeHtml(qText)}
                        </div>
                        ${barsHtml}
                    </div>
                `;
            }
        });

        feed.innerHTML = html;
    } catch (err) {
        console.warn('Could not render finalized feed:', err);
    }
};

// ==============================================================================
// 🏆 QUIZ WINNER CELEBRATION SHOWCASE
// ==============================================================================
window.handleIncomingQuizWinner = function(winnerPayload) {
    if (!winnerPayload) return;

    if (mQuizTimerInterval) {
        clearInterval(mQuizTimerInterval);
        mQuizTimerInterval = null;
    }
    mActiveQuiz = null;

    // Hide active quiz bar
    const quizBar = document.getElementById('memberQuizBar');
    if (quizBar) quizBar.style.display = 'none';

    // Hide live tab indicator if no active poll
    const qBadge = document.getElementById('tabCountQuiz');
    if (qBadge && !mActivePoll) {
        qBadge.style.display = 'none';
        qBadge.classList.add('hidden');
    }

    // Close arena modal
    closeLiveQuizModal();

    const banner = document.getElementById('memberQuizWinnerBanner');
    const bannerText = document.getElementById('memberQuizWinnerBannerText');

    const w = winnerPayload.winner || winnerPayload;
    const timeSec = w.time_taken_ms ? (w.time_taken_ms / 1000).toFixed(2) + 's' : '';
    const answerStr = w.submitted_answer || winnerPayload.correct_answer || '';
    const langCls = detectScriptLanguage(answerStr);

    if (bannerText) {
        bannerText.className = `font-800 fs-13 ${langCls}`;
        bannerText.innerHTML = `
            <span>#${escapeHtml(w.chest_number || '-')} ${escapeHtml(w.name || w.student_name || 'Student')}</span>
            ${w.team_name ? `<span style="opacity:0.9;">(${escapeHtml(w.team_name)})</span>` : ''}
            ${answerStr ? `&bull; <span style="color:#fef08a;">"${escapeHtml(answerStr)}"</span>` : ''}
            ${timeSec ? `<span class="badge badge-neutral fs-10 ml-1 font-mono">${timeSec}</span>` : ''}
        `;
    }

    if (banner) banner.style.display = 'block';

    // Refresh the finalized feed
    renderFinalizedQuizAndPollFeed();

    const isMe = (session.chestNumber && (w.chest_number || '').toUpperCase() === session.chestNumber.toUpperCase()) ||
                 (session.memberId && w.member_id === session.memberId);
    if (isMe) {
        showToast("🏆 CONGRATULATIONS! You won the Instant Quiz round!", "success");
        if (typeof FestDB !== 'undefined' && FestDB.playNotificationChime) {
            FestDB.playNotificationChime('urgent');
        }
    } else {
        showToast(`🏆 Quiz Champion: #${w.chest_number} ${w.name || 'Student'}!`, "info");
    }
};

window.closeQuizWinnerBanner = function() {
    const banner = document.getElementById('memberQuizWinnerBanner');
    if (banner) banner.style.display = 'none';
};

// ==============================================================================
// 📊 LIVE FESTIVAL POLL CONTROLLER
// ==============================================================================
let mActivePoll = null;

window.handleIncomingPollDispatched = function(pollData) {
    if (!pollData || pollData.status === 'closed') return;
    mActivePoll = pollData;

    // Show LIVE indicator on Quiz tab
    const qBadge = document.getElementById('tabCountQuiz');
    if (qBadge) {
        qBadge.style.display = 'inline-flex';
        qBadge.classList.remove('hidden');
    }

    const card = document.getElementById('memberLivePollCard');
    const title = document.getElementById('memberPollQuestionTitle');
    const badge = document.getElementById('memberPollStatusBadge');

    if (title) {
        const langCls = detectScriptLanguage(pollData.question);
        title.className = `font-800 fs-13 text-0 ${langCls}`;
        title.innerText = pollData.question || 'Live Fest Poll';
        title.setAttribute('dir', 'auto');
    }
    if (badge) {
        badge.className = 'badge badge-teal fs-10 font-700';
        badge.innerText = 'Voting Active';
    }

    renderMemberPollOptions();
    if (card) card.style.display = 'block';

    if (typeof FestDB !== 'undefined' && FestDB.playNotificationChime) {
        FestDB.playNotificationChime('alert');
    }
    showToast("📊 Live Festival Poll is open! Cast your vote in the Quiz tab.", "info");
};

function renderMemberPollOptions() {
    const container = document.getElementById('memberPollOptionsWrap');
    if (!container || !mActivePoll) return;

    const pollId = mActivePoll.poll_id || mActivePoll.id;
    const votedOption = localStorage.getItem('FEST_POLL_VOTED_' + pollId);
    const isClosed = mActivePoll.status === 'closed';
    const options = mActivePoll.options || [];

    const votes = mActivePoll.votes || [];
    const counts = {};
    options.forEach(opt => counts[opt] = 0);
    votes.forEach(v => {
        if (v.option && counts[v.option] !== undefined) counts[v.option]++;
    });
    const totalVotes = votes.length;

    let html = '';

    if (!votedOption && !isClosed) {
        container.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.className = 'flex-col gap-2 mt-2';
        options.forEach(opt => {
            const langCls = detectScriptLanguage(opt);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `poll-option-vote-btn ${langCls}`;
            btn.innerHTML = `
                <span dir="auto">${escapeHtml(opt)}</span>
                <span>&rarr;</span>
            `;
            btn.addEventListener('click', () => submitMemberPollVote(opt));
            wrap.appendChild(btn);
        });
        container.appendChild(wrap);
        return;
    } else {
        html += '<div class="flex-col gap-2 mt-2">';
        options.forEach(opt => {
            const count = counts[opt] || 0;
            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
            const isMyChoice = votedOption === opt;
            const langCls = detectScriptLanguage(opt);

            html += `
                <div class="poll-result-bar-wrap">
                    <div class="flex-between items-c mb-1">
                        <span class="font-700 fs-13 text-0 ${langCls}" dir="auto">
                            ${isMyChoice ? SVG_ICONS.checkCircle : ''}
                            ${escapeHtml(opt)}
                        </span>
                        <span class="fs-12 font-mono font-800 text-blue">${pct}% (${count})</span>
                    </div>
                    <div class="poll-result-bar-bg" style="height:6px; background:var(--surface-2); border-radius:3px; overflow:hidden;">
                        <div class="poll-result-bar-fill" style="width: ${pct}%; height:100%; background:var(--blue); border-radius:3px; transition:width 0.4s ease;"></div>
                    </div>
                </div>
            `;
        });
        html += '</div>';

        if (votedOption) {
            html += `<div class="fs-11 text-muted text-center mt-2">${SVG_ICONS.checkCircle} You voted: <b>${escapeHtml(votedOption)}</b></div>`;
        }
    }

    container.innerHTML = html;
}

let mIsSubmittingPollVote = false;
window.submitMemberPollVote = async function(optionText) {
    if (!mActivePoll || mIsSubmittingPollVote) return;
    const pollId = mActivePoll.poll_id || mActivePoll.id;
    const existingVote = localStorage.getItem('FEST_POLL_VOTED_' + pollId);
    if (existingVote) return;

    mIsSubmittingPollVote = true;
    try {
        if (typeof FestDB !== 'undefined' && FestDB.submitPollVote) {
            await FestDB.submitPollVote({
                poll_id: pollId,
                option: optionText,
                chest_number: session.chestNumber || 'UNKNOWN',
                name: session.memberName || 'Student',
                team_id: session.teamId || null,
                team_name: session.teamName || '',
                member_id: session.memberId || session.chestNumber
            });
        }

        localStorage.setItem('FEST_POLL_VOTED_' + pollId, optionText);

        if (!mActivePoll.votes) mActivePoll.votes = [];
        mActivePoll.votes.push({
            poll_id: pollId,
            option: optionText,
            chest_number: session.chestNumber,
            member_id: session.memberId
        });

        renderMemberPollOptions();
        showToast("Vote recorded! Thank you.", "success");
    } catch (err) {
        console.warn("Could not submit poll vote:", err);
        showToast(err.message || "Could not submit vote. Please try again.", "warning");
        if (err.message && err.message.includes("already submitted")) {
            localStorage.setItem('FEST_POLL_VOTED_' + pollId, optionText);
            renderMemberPollOptions();
        }
    } finally {
        mIsSubmittingPollVote = false;
    }
};

window.handleIncomingPollVote = function(vote) {
    if (!vote || !mActivePoll) return;
    if ((mActivePoll.poll_id || mActivePoll.id) !== vote.poll_id) return;

    if (!mActivePoll.votes) mActivePoll.votes = [];
    const exists = mActivePoll.votes.some(v => 
        (v.member_id && v.member_id === vote.member_id) || 
        (v.chest_number && v.chest_number === vote.chest_number)
    );
    if (!exists) {
        mActivePoll.votes.push(vote);
        renderMemberPollOptions();
    }
};

window.handleIncomingPollClosed = function(summary) {
    mActivePoll = null;
    const card = document.getElementById('memberLivePollCard');
    if (card) card.style.display = 'none';

    const qBadge = document.getElementById('tabCountQuiz');
    if (qBadge && !mActiveQuiz) {
        qBadge.style.display = 'none';
        qBadge.classList.add('hidden');
    }
    if (typeof renderFinalizedQuizAndPollFeed === 'function') {
        renderFinalizedQuizAndPollFeed();
    }
    showToast("📊 Live Poll has closed. Final standings recorded.", "info");
};

// ==============================================================================
// 🔔 MEMBER NOTIFICATION DRAWER & STAGE CALLS (MALAYALAM & KANNADA READY)
// ==============================================================================
let mMemberNotifs = [];

window.toggleMemberNotifDrawer = function(forceState) {
    const drawer = document.getElementById('memberNotifDrawer');
    const backdrop = document.getElementById('memberNotifBackdrop');
    if (!drawer || !backdrop) return;

    const isOpen = drawer.classList.contains('open') || drawer.classList.contains('show');
    const shouldOpen = forceState !== undefined ? forceState : !isOpen;

    if (shouldOpen) {
        drawer.classList.add('open', 'show');
        backdrop.classList.add('open', 'show');
        try {
            localStorage.setItem('FEST_NOTIF_LAST_READ', Date.now().toString());
        } catch (_) {}
        const badge = document.getElementById('memberNotifBadge');
        if (badge) {
            badge.innerText = '0';
            badge.classList.add('hidden');
        }
    } else {
        drawer.classList.remove('open', 'show');
        backdrop.classList.remove('open', 'show');
    }
};

window.loadMemberNotifications = async function() {
    try {
        if (typeof FestDB === 'undefined' || typeof FestDB.getCommunications !== 'function') return;
        const comms = await FestDB.getCommunications();
        if (!Array.isArray(comms)) return;

        const myChest = (session.chestNumber || '').toUpperCase();
        const myId = session.memberId;

        const filtered = comms.filter(c => {
            if (!c) return false;
            // Quizzes, Polls, and Winner announcements belong exclusively to the Quiz Arena tab, NOT the notifications drawer
            if (c.type === 'quiz' || c.type === 'quiz_winner' || c.type === 'quiz_response' ||
                c.type === 'poll' || c.type === 'poll_vote' || c.type === 'poll_closed') {
                return false;
            }
            if (c.title && (c.title.includes('Quiz') || c.title.includes('Poll'))) return false;

            // Members ONLY receive official broadcasts from Central Admin
            if (c.sender_role !== 'admin') return false;
            if (c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_members') return true;

            return false;
        });

        mMemberNotifs = filtered.slice().reverse();

        const badge = document.getElementById('memberNotifBadge');
        if (badge) {
            let lastRead = 0;
            try { lastRead = parseInt(localStorage.getItem('FEST_NOTIF_LAST_READ') || '0', 10); } catch (_) {}
            const unreadCount = mMemberNotifs.filter(n => new Date(n.created_at || 0).getTime() > lastRead).length;
            if (unreadCount > 0) {
                badge.innerText = unreadCount > 9 ? '9+' : unreadCount;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }

        renderMemberNotifications();

        // Show native alert card for the latest unarchived urgent/alert announcement on initial load
        if (!window._initialAlertCheckDone && Array.isArray(mMemberNotifs) && mMemberNotifs.length > 0) {
            window._initialAlertCheckDone = true;
            const unarchived = mMemberNotifs.find(n => !getArchivedAlertIds().has(n.id));
            if (unarchived && (unarchived.priority === 'urgent' || unarchived.priority === 'alert')) {
                setTimeout(() => {
                    showMemberAlertCard(unarchived, false);
                }, 750);
            }
        }
    } catch (err) {
        console.warn('Could not load member notifications:', err);
    }
};

let mActiveAlertComm = null;
let mArchivedAlertIds = null;

function getArchivedAlertIds() {
    if (!mArchivedAlertIds) {
        try {
            mArchivedAlertIds = new Set(JSON.parse(localStorage.getItem('fest_archived_member_alerts') || '[]'));
        } catch (_) {
            mArchivedAlertIds = new Set();
        }
    }
    return mArchivedAlertIds;
}

function saveArchivedAlertId(id) {
    if (!id) return;
    const set = getArchivedAlertIds();
    set.add(id);
    try {
        localStorage.setItem('fest_archived_member_alerts', JSON.stringify([...set].slice(-100)));
    } catch (_) {}
}

let _memberAlertTimerInterval = null;

window.showMemberAlertCard = function(comm, playSound = true) {
    if (!comm || !comm.id) return;

    // Strict Privacy: Members ONLY see official broadcasts sent by Central Admin
    if (comm.sender_role !== 'admin') return;
    if (comm.recipient_type !== 'broadcast_all' && comm.recipient_type !== 'broadcast_members') return;

    // Quizzes and polls are handled separately in the Quiz Arena
    if (comm.type === 'quiz' || comm.type === 'quiz_winner' || comm.type === 'poll' || comm.type === 'poll_closed') return;
    if (comm.title && (comm.title.includes('Quiz') || comm.title.includes('Poll'))) return;

    // Check if member already archived this alert
    if (getArchivedAlertIds().has(comm.id)) return;

    mActiveAlertComm = comm;

    const backdrop = document.getElementById('memberAlertBackdrop');
    const container = document.getElementById('memberAlertCardContainer');
    const card = document.getElementById('memberAlertCard');
    const badgeWrap = document.getElementById('memberAlertBadgeWrap');
    const senderEl = document.getElementById('memberAlertSender');
    const titleEl = document.getElementById('memberAlertTitle');
    const bodyEl = document.getElementById('memberAlertBody');
    const timeEl = document.getElementById('memberAlertTime');

    if (!container || !card) return;

    if (_memberAlertTimerInterval) {
        clearInterval(_memberAlertTimerInterval);
        _memberAlertTimerInterval = null;
    }

    const timerBanner = document.getElementById('memberAlertTimerBanner');
    const timerDigits = document.getElementById('memberAlertTimerDigits');
    const timerFill = document.getElementById('memberAlertTimerFill');

    const timerInfo = FestDB && FestDB.getCommTimerInfo ? FestDB.getCommTimerInfo(comm) : null;
    if (timerInfo && timerInfo.expires_at && timerBanner && timerDigits) {
        timerBanner.style.display = 'block';
        timerBanner.classList.remove('expired');
        const expiresMs = new Date(timerInfo.expires_at).getTime();
        const totalDurationMs = Math.max(1000, ((timerInfo.seconds || (timerInfo.minutes ? timerInfo.minutes * 60 : 0)) || 60) * 1000);

        const updateCountdown = () => {
            const now = Date.now();
            const remainingMs = expiresMs - now;
            if (remainingMs > 0) {
                const totalSec = Math.floor(remainingMs / 1000);
                const mins = Math.floor(totalSec / 60);
                const secs = totalSec % 60;
                timerDigits.innerText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
                const pct = Math.max(0, Math.min(100, (remainingMs / totalDurationMs) * 100));
                if (timerFill) timerFill.style.width = pct + '%';
            } else {
                timerDigits.innerText = '00:00 (Expired)';
                if (timerFill) timerFill.style.width = '0%';
                timerBanner.classList.add('expired');
                if (_memberAlertTimerInterval) {
                    clearInterval(_memberAlertTimerInterval);
                    _memberAlertTimerInterval = null;
                }
            }
        };

        updateCountdown();
        _memberAlertTimerInterval = setInterval(updateCountdown, 1000);
    } else if (timerBanner) {
        timerBanner.style.display = 'none';
    }

    const prio = comm.priority || 'normal';
    card.className = `m-native-alert-card mode-${prio}`;

    // Ensure 100% solid opaque background directly on DOM node
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark' || document.body.classList.contains('dark-theme');
    const solidBg = isDark ? '#182032' : '#ffffff';
    card.style.setProperty('background', solidBg, 'important');
    card.style.setProperty('background-color', solidBg, 'important');
    card.style.setProperty('opacity', '1', 'important');
    card.style.setProperty('backdrop-filter', 'none', 'important');
    card.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
    card.style.transform = '';
    card.style.filter = '';
    card.classList.remove('archiving');

    if (backdrop) {
        backdrop.style.setProperty('backdrop-filter', 'none', 'important');
        backdrop.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
        backdrop.style.setProperty('background', 'rgba(10, 14, 26, 0.65)', 'important');
    }

    if (prio === 'urgent') {
        badgeWrap.innerHTML = `
            <span class="m-alert-badge badge-urgent">
                <span class="pulse-dot red"></span>
                <span>Urgent Alert</span>
            </span>
        `;
        card.style.setProperty('border', '2.5px solid #ef4444', 'important');
    } else if (prio === 'alert') {
        badgeWrap.innerHTML = `
            <span class="m-alert-badge badge-alert">
                <span class="pulse-dot amber"></span>
                <span>Stage Call</span>
            </span>
        `;
        card.style.setProperty('border', '2.5px solid #f59e0b', 'important');
    } else {
        badgeWrap.innerHTML = `
            <span class="m-alert-badge badge-broadcast">
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5L6 9H2v6h4l5 4V5z"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"></path></svg>
                <span>Broadcast</span>
            </span>
        `;
        card.style.setProperty('border', '2.5px solid #3b6ef8', 'important');
    }

    if (senderEl) {
        const bullhornSvg = `<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m3 11 18-5v12L3 14v-3z"></path><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"></path></svg>`;
        senderEl.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;background:${isDark ? '#242f48' : '#f1f5f9'};color:${isDark ? '#cbd5e1' : '#334155'};padding:3px 9px;border-radius:6px;font-weight:800;font-size:11px;border:1px solid ${isDark ? 'rgba(255,255,255,0.1)' : '#e2e8f0'};">${bullhornSvg} ${escapeHtml(comm.sender_name || 'Central Admin')}</span>`;
    }

    const titleLang = detectScriptLanguage(comm.title || '');
    const msgLang = detectScriptLanguage(comm.message || '');
    const cleanMsg = FestDB && FestDB.getCleanMessage ? FestDB.getCleanMessage(comm.message) : String(comm.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();

    if (titleEl) {
        titleEl.className = `m-alert-title font-800 ${titleLang}`;
        titleEl.style.cssText = `font-size: 16.5px !important; font-weight: 800 !important; color: ${isDark ? '#f8fafc' : '#0a0e1a'} !important; line-height: 1.35 !important; margin: 4px 0 2px !important;`;
        titleEl.innerText = comm.title || (prio === 'urgent' ? 'Urgent Alert' : (prio === 'alert' ? 'Stage Notice' : 'Festival Announcement'));
    }

    if (bodyEl) {
        bodyEl.className = `m-alert-body ${msgLang}`;
        bodyEl.style.cssText = `font-size: 14px !important; font-weight: 600 !important; color: ${isDark ? '#e2e8f0' : '#1e293b'} !important; line-height: 1.55 !important;`;
        bodyEl.innerText = cleanMsg;
    }

    if (timeEl) {
        timeEl.innerText = comm.created_at ? new Date(comm.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';
    }

    container.style.display = 'block';
    if (backdrop) {
        backdrop.style.display = 'block';
        setTimeout(() => backdrop.classList.add('show'), 15);
    }

    // Play synthesized chime & device vibration
    if (playSound) {
        if (typeof FestDB !== 'undefined' && FestDB.playNotificationChime) {
            FestDB.playNotificationChime(prio);
        }
        if (navigator.vibrate) {
            if (prio === 'urgent') navigator.vibrate([200, 100, 200]);
            else if (prio === 'alert') navigator.vibrate(150);
        }
    }
};

window.archiveMemberAlertCard = function() {
    if (_memberAlertTimerInterval) {
        clearInterval(_memberAlertTimerInterval);
        _memberAlertTimerInterval = null;
    }

    const card = document.getElementById('memberAlertCard');
    const container = document.getElementById('memberAlertCardContainer');
    const backdrop = document.getElementById('memberAlertBackdrop');
    const btnNotif = document.getElementById('btnMemberNotif');
    const badge = document.getElementById('memberNotifBadge');

    if (!card || !container || container.style.display === 'none' || card.classList.contains('archiving')) return;

    if (mActiveAlertComm && mActiveAlertComm.id) {
        saveArchivedAlertId(mActiveAlertComm.id);
    }

    // Smoothly fade out backdrop
    if (backdrop) {
        backdrop.classList.remove('show');
        setTimeout(() => { backdrop.style.display = 'none'; }, 300);
    }

    // Calculate trajectory toward the notification bell
    let deltaX = 140;
    let deltaY = -120;
    if (btnNotif) {
        const bellRect = btnNotif.getBoundingClientRect();
        const cardRect = card.getBoundingClientRect();
        const bellCenterX = bellRect.left + bellRect.width / 2;
        const bellCenterY = bellRect.top + bellRect.height / 2;
        const cardCenterX = cardRect.left + cardRect.width / 2;
        const cardCenterY = cardRect.top + cardRect.height / 2;
        deltaX = Math.round(bellCenterX - cardCenterX);
        deltaY = Math.round(bellCenterY - cardCenterY);
    }

    // Morph and fly directly into the bell
    card.classList.add('archiving');
    card.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(0.12) rotate(10deg)`;
    card.style.opacity = '0';
    card.style.filter = 'blur(4px)';

    setTimeout(() => {
        container.style.display = 'none';
        card.classList.remove('archiving');
        card.style.transform = '';
        card.style.opacity = '';
        card.style.filter = '';
        mActiveAlertComm = null;

        // Jiggle notification bell
        if (btnNotif) {
            btnNotif.classList.remove('m-bell-ring');
            void btnNotif.offsetWidth; // force reflow
            btnNotif.classList.add('m-bell-ring');
            setTimeout(() => btnNotif.classList.remove('m-bell-ring'), 700);
        }

        // Pop notification badge
        if (badge) {
            badge.classList.remove('hidden', 'm-badge-bounce');
            void badge.offsetWidth;
            badge.classList.add('m-badge-bounce');
        }
    }, 420);
};

function renderMemberNotifications() {
    const container = document.getElementById('memberNotifListContainer');
    if (!container) return;

    if (mMemberNotifs.length === 0) {
        container.innerHTML = `
            <div class="p-6 text-center text-muted fs-12">
                ${SVG_ICONS.info}
                <div>No notifications yet.</div>
                <div class="fs-11 mt-1">Official stage announcements and calls will appear here.</div>
            </div>
        `;
        return;
    }

    let html = '';
    mMemberNotifs.forEach(n => {
        const isUrgent = n.priority === 'urgent';
        const isAlert = n.priority === 'alert';
        const cardCls = isUrgent ? 'urgent' : (isAlert ? 'alert' : 'normal');
        const timeStr = n.created_at ? new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now';

        let prioBadge = '';
        if (isUrgent) prioBadge = `<span class="badge badge-red fs-10 font-700 uppercase"><span class="pulse-dot red mr-1"></span> Urgent</span>`;
        else if (isAlert) prioBadge = `<span class="badge badge-amber fs-10 font-700 uppercase"><span class="pulse-dot amber mr-1"></span> Stage Call</span>`;
        else prioBadge = `<span class="badge badge-blue fs-10 font-700 uppercase">Broadcast</span>`;

        const msgLangCls = detectScriptLanguage(n.message);
        const titleLangCls = detectScriptLanguage(n.title);

        let parsedMsg = n.message;
        if (typeof parsedMsg === 'string' && (parsedMsg.startsWith('{') || parsedMsg.startsWith('['))) {
            try {
                const obj = JSON.parse(parsedMsg);
                if (obj.question) parsedMsg = `Question: ${obj.question}`;
                else if (obj.winner) parsedMsg = `Winner announced: #${obj.winner.chest_number} ${obj.winner.name}!`;
            } catch (_) {}
        }

        html += `
            <div class="notif-item-card ${cardCls}">
                <div class="flex-between items-c mb-1">
                    <span class="fs-10 font-800 text-muted uppercase tracking-wide">${escapeHtml(n.sender_name || 'Admin')}</span>
                    <div class="flex items-c gap-1">
                        ${prioBadge}
                        <span class="fs-10 text-muted">${timeStr}</span>
                    </div>
                </div>
                ${n.title ? `<div class="font-800 fs-13 text-0 mb-1 ${titleLangCls}" dir="auto">${escapeHtml(n.title)}</div>` : ''}
                <div class="fs-12 text-muted ${msgLangCls}" style="line-height:1.6;" dir="auto">${escapeHtml(parsedMsg)}</div>
            </div>
        `;
    });

    container.innerHTML = html;
}

function handleIncomingMemberCommunication(comm) {
    if (!comm) return;

    // Strict End-to-End Privacy: Members ONLY receive Admin broadcasts and Arena events
    if (typeof FestDB !== 'undefined' && typeof FestDB.isMessageForCurrentSession === 'function') {
        if (!FestDB.isMessageForCurrentSession(comm, session)) return;
    } else {
        if (comm.sender_role !== 'admin') return;
        const isBroadcast = comm.recipient_type === 'broadcast_all' || comm.recipient_type === 'broadcast_members';
        const isQuizOrPoll = comm.type === 'quiz' || comm.type === 'quiz_winner' || comm.type === 'poll' || comm.type === 'poll_closed';
        if (!isBroadcast && !isQuizOrPoll) return;
    }

    if (comm.type === 'quiz') {
        try {
            const q = typeof comm.message === 'string' ? JSON.parse(comm.message) : comm.message;
            handleIncomingQuizDispatched(q);
        } catch (_) {}
    } else if (comm.type === 'quiz_winner') {
        try {
            const w = typeof comm.message === 'string' ? JSON.parse(comm.message) : comm.message;
            handleIncomingQuizWinner(w);
        } catch (_) {}
    } else if (comm.type === 'poll') {
        try {
            const p = typeof comm.message === 'string' ? JSON.parse(comm.message) : comm.message;
            handleIncomingPollDispatched(p);
        } catch (_) {}
    } else if (comm.type === 'poll_closed') {
        try {
            const s = typeof comm.message === 'string' ? JSON.parse(comm.message) : comm.message;
            handleIncomingPollClosed(s);
        } catch (_) {}
    } else {
        // Double check: Only Admin broadcasts can ever show as member alert card or notification
        if (comm.sender_role !== 'admin') return;
        if (comm.recipient_type !== 'broadcast_all' && comm.recipient_type !== 'broadcast_members') return;

        loadMemberNotifications();
        showMemberAlertCard(comm, true);
    }
}

// ── Sync Active State on Load ────────────────────────────────────────────────
async function checkActiveQuizOrPollOnLoad() {
    try {
        if (typeof FestDB === 'undefined' || typeof FestDB.getCommunications !== 'function') return;
        const comms = await FestDB.getCommunications();
        if (!Array.isArray(comms) || comms.length === 0) {
            const card = document.getElementById('memberLivePollCard');
            if (card) card.style.display = 'none';
            const quizBar = document.getElementById('memberQuizBar');
            if (quizBar) quizBar.style.display = 'none';
            return;
        }

        // 1. Gather all closed poll IDs and finalized quiz IDs
        const closedPollIds = new Set();
        const finalizedQuizIds = new Set();

        comms.forEach(c => {
            if (!c) return;
            if (c.type === 'poll_closed') {
                try {
                    const s = typeof c.message === 'string' ? JSON.parse(c.message) : c.message;
                    if (s && (s.poll_id || s.id)) closedPollIds.add(String(s.poll_id || s.id));
                    if (c.reply_to_id) closedPollIds.add(String(c.reply_to_id));
                } catch (_) {}
            }
            if (c.type === 'poll') {
                try {
                    const p = typeof c.message === 'string' ? JSON.parse(c.message) : c.message;
                    if (p && p.status === 'closed') {
                        if (p.poll_id || p.id) closedPollIds.add(String(p.poll_id || p.id));
                        if (c.reply_to_id) closedPollIds.add(String(c.reply_to_id));
                    }
                } catch (_) {}
            }
            if (c.type === 'quiz_winner') {
                try {
                    const w = typeof c.message === 'string' ? JSON.parse(c.message) : c.message;
                    if (w && (w.quiz_id || w.id)) finalizedQuizIds.add(String(w.quiz_id || w.id));
                    if (c.reply_to_id) finalizedQuizIds.add(String(c.reply_to_id));
                } catch (_) {}
            }
        });

        let foundActiveQuiz = false;
        let foundActivePoll = false;
        const now = Date.now();
        const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

        // Check recent communications in reverse (newest first)
        const recent = comms.slice(-30).reverse();
        for (const c of recent) {
            if (c.sender_role !== 'admin') continue;

            // Check for active quiz
            if (c.type === 'quiz' && !foundActiveQuiz && !mActiveQuiz) {
                try {
                    const q = typeof c.message === 'string' ? JSON.parse(c.message) : c.message;
                    const qId = String(q?.quiz_id || q?.id || c.reply_to_id || '');
                    const expTime = typeof q?.expires_at === 'number' ? q.expires_at : new Date(q?.expires_at || 0).getTime();
                    if (q && q.expires_at && expTime > now && !isFinalized) {
                        foundActiveQuiz = true;
                        handleIncomingQuizDispatched(q);
                    }
                } catch (_) {}
            }

            // Check for active poll
            if (c.type === 'poll' && !foundActivePoll && !mActivePoll) {
                try {
                    const p = typeof c.message === 'string' ? JSON.parse(c.message) : c.message;
                    const pId = String(p?.poll_id || p?.id || c.reply_to_id || '');
                    const createdAt = new Date(p?.created_at || c.created_at || 0).getTime();
                    const isTooOld = (now - createdAt) > FOUR_HOURS_MS;
                    const isClosed = closedPollIds.has(pId) || p?.status === 'closed' || isTooOld;

                    if (p && p.status === 'active' && !isClosed) {
                        foundActivePoll = true;
                        handleIncomingPollDispatched(p);
                    }
                } catch (_) {}
            }
        }

        // If no active poll found, strictly ensure live poll card is hidden
        if (!foundActivePoll && !mActivePoll) {
            const card = document.getElementById('memberLivePollCard');
            if (card) card.style.display = 'none';
        }

        // If no active quiz found, strictly ensure live quiz bar is hidden
        if (!foundActiveQuiz && !mActiveQuiz) {
            const quizBar = document.getElementById('memberQuizBar');
            if (quizBar) quizBar.style.display = 'none';
        }

        // If neither is active, ensure live indicator badge on Quiz tab is hidden
        if (!foundActiveQuiz && !foundActivePoll && !mActiveQuiz && !mActivePoll) {
            const qBadge = document.getElementById('tabCountQuiz');
            if (qBadge) {
                qBadge.style.display = 'none';
                qBadge.classList.add('hidden');
            }
        }
    } catch (e) {
        console.warn("Error checking active quiz/poll on load:", e);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// PWA INSTALLATION ENGINE — STRICTLY EXCLUSIVE TO LOGGED-IN MEMBERS
// ─────────────────────────────────────────────────────────────────────────────
let gDeferredInstallPrompt = null;

// 1. Intercept beforeinstallprompt — suppress browser prompt for unauthenticated users
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    gDeferredInstallPrompt = e;

    // Only reveal install options if the member is actually logged in
    const s = typeof getMemberSession === 'function' ? getMemberSession() : null;
    if (s && s.role === 'member' && s.memberId) {
        updateMemberInstallUI(true);
    }
});

// 2. Clear prompt and update UI when installation completes
window.addEventListener('appinstalled', () => {
    gDeferredInstallPrompt = null;
    updateMemberInstallUI(false);
    if (typeof showToast === 'function') {
        showToast('Art Alive Member Web App installed successfully!', 'success');
    }
});

// 3. Activate PWA features ONLY for authenticated members
function activateMemberPwa() {
    const s = typeof getMemberSession === 'function' ? getMemberSession() : null;
    if (!s || s.role !== 'member' || !s.memberId) {
        deactivateMemberPwa();
        return;
    }

    // A. Dynamically append manifest link only after member login
    if (!document.querySelector('link[rel="manifest"]')) {
        const manifestLink = document.createElement('link');
        manifestLink.rel = 'manifest';
        manifestLink.href = 'manifest.json';
        document.head.appendChild(manifestLink);
    }

    // B. Register Member Service Worker for offline capability + auto-refresh stale workers
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
        if (!window.__memberSwReloadBound) {
            window.__memberSwReloadBound = true;
            let _memberSwReloading = false;
            navigator.serviceWorker.addEventListener('controllerchange', () => {
                if (_memberSwReloading) return;
                _memberSwReloading = true;
                window.location.reload();
            });
        }
        navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
            if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
        }).catch(() => {});
    }

    // C. Reveal install controls
    updateMemberInstallUI(true);
}

// 4. Deactivate and hide all install controls when logged out
function deactivateMemberPwa() {
    updateMemberInstallUI(false);
}

// 5. Update UI visibility
function updateMemberInstallUI(show) {
    const s = typeof getMemberSession === 'function' ? getMemberSession() : null;
    const isMemberLoggedIn = s && s.role === 'member' && s.memberId;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

    const installBtn = document.getElementById('btnMemberInstallApp');
    const installCard = document.getElementById('memberInstallCard');

    // STRICT CHECK: If NOT logged in or already running as installed standalone app, hide install controls
    if (!show || !isMemberLoggedIn || isStandalone) {
        if (installBtn) installBtn.style.display = 'none';
        if (installCard) installCard.style.display = 'none';
        return;
    }

    // Reveal Install option inside Member Action Sheet
    if (installBtn) installBtn.style.display = 'flex';

    // Reveal Install Card on Dashboard if not dismissed during this session
    const dismissed = sessionStorage.getItem('ARTS_ALIVE_INSTALL_CARD_DISMISSED');
    if (installCard && !dismissed) {
        installCard.style.display = 'block';
    }
}

// 6. User action to install the app
window.handleMemberAppInstall = async function() {
    // Security check: strictly verify member session
    const s = typeof getMemberSession === 'function' ? getMemberSession() : null;
    if (!s || s.role !== 'member' || !s.memberId) {
        if (typeof showToast === 'function') {
            showToast('Only logged in members can install the web app.', 'warning');
        } else {
            alert('Only logged in members can install the web app. Please log in with your Chest Number.');
        }
        return;
    }

    // If already running standalone
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
        if (typeof showToast === 'function') showToast('App is already installed and running!', 'info');
        return;
    }

    // Native browser prompt (Android Chrome, Edge, Chromium)
    if (gDeferredInstallPrompt) {
        gDeferredInstallPrompt.prompt();
        const choice = await gDeferredInstallPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
            if (typeof showToast === 'function') showToast('Art Alive Member App installed!', 'success');
            dismissMemberInstallCard();
        }
        gDeferredInstallPrompt = null;
        return;
    }

    // iOS Safari instructions modal
    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) {
        const modal = document.getElementById('iosInstallModal');
        if (modal) modal.classList.remove('hidden');
        return;
    }

    // Desktop/other browsers manual instruction
    if (typeof showToast === 'function') {
        showToast('Open your browser menu (⋮) and tap "Install ART ALIVE" or "Add to Home Screen".', 'info');
    }
};

window.dismissMemberInstallCard = function() {
    sessionStorage.setItem('ARTS_ALIVE_INSTALL_CARD_DISMISSED', 'true');
    const card = document.getElementById('memberInstallCard');
    if (card) card.style.display = 'none';
};

