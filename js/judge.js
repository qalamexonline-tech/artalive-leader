// ==============================================================================
// FEST MANAGER PRO - UPGRADED JUDGE CONTROLLER
// ==============================================================================

if (typeof escapeHtml !== 'function') {
    window.escapeHtml = function(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    };
}

// Schedule time formatting helpers (standalone - not dependent on admin.js)
if (typeof window.timeToMinutes !== 'function') {
    window.timeToMinutes = function(tStr) {
        if (!tStr) return 0;
        const parts = tStr.split(':');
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

// Theme Toggle Engine (Light / Dark Mode for Judge Portal)
function initJudgeTheme() {
    try {
        const savedTheme = localStorage.getItem('FEST_JUDGE_THEME');
        const theme = savedTheme || 'dark';
        document.documentElement.setAttribute('data-theme', theme);
        updateJudgeThemeIcon(theme);
    } catch (_) {}
}

function updateJudgeThemeIcon(theme) {
    const icon = document.getElementById('judgeThemeIcon');
    const btn = document.getElementById('btnToggleTheme');
    if (icon) {
        if (theme === 'light') {
            icon.className = 'fas fa-moon text-purple';
            if (btn) btn.title = 'Switch to Dark Mode';
        } else {
            icon.className = 'fas fa-sun text-amber';
            if (btn) btn.title = 'Switch to Light Mode';
        }
    }
}

window.toggleJudgeTheme = function() {
    try {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('FEST_JUDGE_THEME', newTheme);
        updateJudgeThemeIcon(newTheme);
        if (typeof showToast === 'function') {
            showToast(`Switched to ${newTheme === 'light' ? 'Light' : 'Dark'} Mode`, 'info');
        }
    } catch (e) {
        console.warn('Theme toggle error:', e);
    }
};

initJudgeTheme();

function getJudgeSession() {
    let s = JSON.parse(sessionStorage.getItem('FEST_SESSION') || '{}');
    if (!s || s.role !== 'judge') {
        try {
            const saved = JSON.parse(localStorage.getItem('FEST_JUDGE_SAVED_SESSION') || '{}');
            if (saved && saved.role === 'judge') {
                sessionStorage.setItem('FEST_SESSION', JSON.stringify(saved));
                s = saved;
            }
        } catch (_) {}
    }
    return s;
}

let session = getJudgeSession();
let judgeKey = session.judgeKey || 'JUDGE01';

function setJudgeKey(k) {
    judgeKey = (k || '').trim().toUpperCase();
    if (typeof window !== 'undefined') window.judgeKey = judgeKey;
}
window.setJudgeKey = setJudgeKey;
window.getJudgeKey = () => judgeKey;

function showJudgeLoginOverlay() {
    const overlay = document.getElementById('judgeLoginOverlay');
    if (overlay) overlay.classList.remove('hidden');
}

function hideJudgeLoginOverlay() {
    const overlay = document.getElementById('judgeLoginOverlay');
    if (overlay) overlay.classList.add('hidden');
}

function showLoginButtonError(btn, errorMsg = 'Invalid Access Code', defaultHtml = null, inputEl = null) {
    if (!btn) return;
    if (btn._errorTimeout) {
        clearTimeout(btn._errorTimeout);
        btn._errorTimeout = null;
    }
    const restoreHtml = defaultHtml || btn._defaultHtml || 'Enter Adjudication Console <i class="fas fa-arrow-right ml-1"></i>';
    btn._defaultHtml = restoreHtml;

    btn.disabled = false;
    btn.classList.remove('silm-btn-error');
    void btn.offsetWidth; // Trigger DOM reflow to replay shake animation
    btn.classList.add('silm-btn-error');
    btn.innerHTML = `<i class="fas fa-times-circle mr-1"></i> ${errorMsg}`;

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

async function handleJudgeDirectLogin(e) {
    e.preventDefault();
    const inputEl = document.getElementById('judgeAccessCodeInput');
    const rawInput = (inputEl?.value || '').trim();
    const rememberMe = document.getElementById('judgeRememberMe')?.checked !== false;
    const btn = document.getElementById('btnJudgeLoginSubmit');
    const defaultBtnHtml = 'Enter Adjudication Console <i class="fas fa-arrow-right ml-1"></i>';

    if (!rawInput) {
        showLoginButtonError(btn, "Enter Evaluator Code", defaultBtnHtml, inputEl);
        return showToast("Please enter an evaluator access code.", "error");
    }

    const codeLower = rawInput.toLowerCase();
    let numStr = codeLower.replace('judge', '').replace(/[^0-9]/g, '');
    let num = parseInt(numStr, 10);
    if (isNaN(num) || num < 1) num = 1;
    const formattedKey = `JUDGE${String(num).padStart(2, '0')}`;

    if (btn) {
        if (btn._errorTimeout) {
            clearTimeout(btn._errorTimeout);
            btn._errorTimeout = null;
        }
        btn.classList.remove('silm-btn-error');
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Entering...';
    }

    try {
        session = {
            role: 'judge',
            judgeKey: formattedKey,
            judgeCode: `judge${String(num).padStart(2, '0')}`,
            authenticatedAt: new Date().toISOString()
        };

        judgeKey = formattedKey;
        sessionStorage.setItem('FEST_SESSION', JSON.stringify(session));
        if (rememberMe) {
            try { localStorage.setItem('FEST_JUDGE_SAVED_SESSION', JSON.stringify(session)); } catch (_) {}
        } else {
            try { localStorage.removeItem('FEST_JUDGE_SAVED_SESSION'); } catch (_) {}
        }

        hideJudgeLoginOverlay();
        showToast(`Welcome ${formattedKey}!`, "success");
        await initJudgeApp();
        if (btn) {
            btn.disabled = false;
            btn.classList.remove('silm-btn-error');
            btn.innerHTML = defaultBtnHtml;
        }
    } catch (err) {
        console.error("Judge Auth Error:", err);
        showLoginButtonError(btn, "Login Error", defaultBtnHtml, inputEl);
        showToast("Error during evaluator login.", "error");
    } finally {
        if (btn && !btn.classList.contains('silm-btn-error')) {
            btn.disabled = false;
            btn.innerHTML = defaultBtnHtml;
        }
    }
}
window.handleJudgeDirectLogin = handleJudgeDirectLogin;

// ------------------------------------------------------------------------------
// STAGE-AWARE MASTER TIMER CONTROLLER
// Rule: The judge with the lowest judge number assigned to the stage/programme
// (e.g. JUDGE01 < JUDGE02 < JUDGE03) has master control of that stage's timer.
// All other judges on that stage operate in synchronized Watcher Mode.
// ------------------------------------------------------------------------------
function getJudgeNumericId(key) {
    if (!key) return 999;
    const match = String(key).match(/\d+/);
    return match ? parseInt(match[0], 10) : 999;
}
window.getJudgeNumericId = getJudgeNumericId;

function formatJudgeDisplayLabel(key) {
    if (!key) return 'JUDGE 01';
    const num = getJudgeNumericId(key);
    return `JUDGE ${String(num).padStart(2, '0')}`;
}
window.formatJudgeDisplayLabel = formatJudgeDisplayLabel;

function getProgramAssignedJudgeKeys(prog) {
    if (!prog) return [];
    const keys = new Set();

    // 1. Check explicit judge_names mapping (e.g. {"JUDGE02":"Hafiz Suhail","JUDGE03":"Hafiz Bilal"})
    if (prog.judge_names && typeof prog.judge_names === 'object') {
        Object.keys(prog.judge_names).forEach(k => {
            const name = (prog.judge_names[k] || '').trim();
            if (name.length > 0) {
                keys.add(k.trim().toUpperCase());
            }
        });
    }

    // 2. Check assigned_judge_keys array
    if (Array.isArray(prog.assigned_judge_keys)) {
        prog.assigned_judge_keys.forEach(k => {
            if (k && String(k).trim().length > 0) {
                keys.add(String(k).trim().toUpperCase());
            }
        });
    }

    // 3. Fallback to judges_count
    if (keys.size === 0) {
        const count = parseInt(prog.judges_count, 10) || 1;
        for (let i = 1; i <= count; i++) {
            keys.add(`JUDGE${String(i).padStart(2, '0')}`);
        }
    }

    return Array.from(keys);
}
window.getProgramAssignedJudgeKeys = getProgramAssignedJudgeKeys;

function getStageTimerMasterJudgeKey(prog = null) {
    const targetProg = prog || (typeof currentProgram !== 'undefined' ? currentProgram : null);

    if (targetProg) {
        // Priority 1: Check judges directly assigned to this specific programme
        const progKeys = getProgramAssignedJudgeKeys(targetProg);
        if (progKeys.length > 0) {
            progKeys.sort((a, b) => getJudgeNumericId(a) - getJudgeNumericId(b));
            return progKeys[0];
        }

        // Priority 2: Check all deployed programmes sharing the exact same stage / venue
        const venueName = (targetProg.venue || '').trim().toLowerCase();
        if (venueName && typeof jPrograms !== 'undefined' && Array.isArray(jPrograms)) {
            const stageKeys = new Set();
            jPrograms.filter(p => p.status === 'deployed' && (p.venue || '').trim().toLowerCase() === venueName)
                .forEach(p => {
                    getProgramAssignedJudgeKeys(p).forEach(k => stageKeys.add(k));
                });
            const sortedStageKeys = Array.from(stageKeys).sort((a, b) => getJudgeNumericId(a) - getJudgeNumericId(b));
            if (sortedStageKeys.length > 0) {
                return sortedStageKeys[0];
            }
        }
    }

    // Priority 3: Check all deployed programmes assigned to this evaluator session
    if (typeof jPrograms !== 'undefined' && Array.isArray(jPrograms) && jPrograms.length > 0) {
        const allAssignedKeys = new Set();
        jPrograms.filter(p => p.status === 'deployed').forEach(p => {
            getProgramAssignedJudgeKeys(p).forEach(k => allAssignedKeys.add(k));
        });
        const sorted = Array.from(allAssignedKeys).sort((a, b) => getJudgeNumericId(a) - getJudgeNumericId(b));
        if (sorted.length > 0) {
            return sorted[0];
        }
    }

    return 'JUDGE01';
}
window.getStageTimerMasterJudgeKey = getStageTimerMasterJudgeKey;

function isTimerMasterJudge(prog = null, key = null) {
    const myKey = (key || (typeof judgeKey !== 'undefined' ? judgeKey : '') || (typeof window !== 'undefined' ? window.judgeKey : '') || '').trim().toUpperCase();
    if (!myKey) return false;

    const masterKey = getStageTimerMasterJudgeKey(prog);
    return myKey === masterKey;
}
window.isTimerMasterJudge = isTimerMasterJudge;

let jPrograms = [];
let jRegistrations = [];
let jMembers = [];
let jScores = [];
let jSubmissions = [];
let jCommunications = [];
let jTeams = [];
let jActiveFrontNotif = null;
let jShownFrontNotifIds = new Set();

function getJudgeSubmission(progId, key = judgeKey) {
    if (!jSubmissions || !progId) return null;
    return jSubmissions.find(s => s.program_id === progId && s.judge_key === key) || null;
}

function isProgramFinalizedForJudge(progId, key = judgeKey) {
    const sub = getJudgeSubmission(progId, key);
    return !!(sub && sub.finalized);
}

function isProgramRequiresLot(prog) {
    if (!prog) return false;
    if (prog.requires_lot !== undefined && prog.requires_lot !== null) {
        return !!prog.requires_lot;
    }
    const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : (prog.type === 'Group' || (parseInt(prog.participants, 10) > 1));
    return !!(prog.is_stage || prog.type === 'Stage' || isGrp);
}
window.isProgramRequiresLot = isProgramRequiresLot;

function getProgramMaxSquads(prog) {
    if (!prog) return 1;
    if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.getProgramMaxSquads === 'function') {
        return RulesEngine.getProgramMaxSquads(prog);
    }
    if (prog.max_squads && parseInt(prog.max_squads, 10) > 1) {
        return parseInt(prog.max_squads, 10);
    }
    const ruleMatch = (prog.special_rules || '').match(/\[squads:(\d+)\]/i);
    if (ruleMatch) return parseInt(ruleMatch[1], 10);
    const descMatch = (prog.description || '').match(/\[squads:(\d+)\]/i);
    if (descMatch) return parseInt(descMatch[1], 10);
    try {
        const map = JSON.parse(localStorage.getItem('FEST_MAX_SQUADS_MAP') || '{}');
        if (map[prog.id]) return parseInt(map[prog.id], 10);
        if (prog.code && map[prog.code]) return parseInt(map[prog.code], 10);
    } catch (_) {}
    return 1;
}
window.getProgramMaxSquads = getProgramMaxSquads;

let blindModeType = localStorage.getItem('FEST_BLIND_JUDGING_TYPE') || 'full';

function getEffectiveBlindMode(prog = null) {
    if (!isBlindMode) return 'off';
    const targetProg = prog || currentProgram;
    const reqLot = targetProg ? isProgramRequiresLot(targetProg) : true;
    const type = (['full', 'chest_only', 'name_only'].includes(blindModeType)) ? blindModeType : 'full';

    if (type === 'full') {
        // Full blind and no lot won't work at a time! Non-lot competitions automatically adapt to chest_only
        if (!reqLot) {
            return 'chest_only';
        }
        return 'full';
    }
    return type;
}
window.getEffectiveBlindMode = getEffectiveBlindMode;

let currentProgram = null;
let timerLoopInterval = null;
let lastDisplayedDigits = null; // Tracks last rendered digits to skip redundant DOM updates
let lastCandidateBannerKey = null; // Caches candidate stage banner to avoid DOM thrashing

// Upgraded State
let currentView = 'dashboard'; // 'dashboard' | 'desk'
let activeJudgeTab = 'events'; // 'events' | 'desk' | 'clock' | 'standings'
let progSectionFilter = 'all'; // 'all' | 'senior' | 'junior' | 'general'
let progTypeFilter = 'all'; // 'all' | 'stage' | 'non-stage'
let progSearchQuery = '';
let isBlindMode = localStorage.getItem('FEST_BLIND_JUDGING') === 'true';
let isAudioMuted = localStorage.getItem('JUDGE_AUDIO_MUTED') === 'true';
let candidateFilter = 'all'; // 'all' | 'pending' | 'scored' | 'onstage' | 'cancelled'
let searchQuery = '';
let candidateViewMode = localStorage.getItem('JUDGE_VIEW_MODE') || 'card'; // 'card' | 'table'
let currentModalRegId = null;
let lastBellPhase = null;

// Web Audio API Sound Synthesizer
let audioCtx = null;
function getAudioContext() {
    if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) audioCtx = new AudioCtx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    return audioCtx;
}

function ringBellSound(type = 'warning') {
    if (isAudioMuted) return;
    try {
        const ctx = getAudioContext();
        if (!ctx) return;

        // Authentic dual-strike bell ring (the crisp final ring sound used for all timer alerts: warning, grace, overdue, manual)
        const strikes = (type === 'grace' || type === 'warning' || type === 'manual' || type === 'overdue')
            ? [0, 0.22]
            : [0, 0.22];

        strikes.forEach(delay => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(784, ctx.currentTime + delay);
            gain.gain.setValueAtTime(0.4, ctx.currentTime + delay);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.8);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(ctx.currentTime + delay);
            osc.stop(ctx.currentTime + delay + 0.8);
        });
    } catch (err) {
        console.warn("Audio bell skipped:", err);
    }
}

// ------------------------------------------------------------------------------
// OFFICIAL JUDGE IDENTITY (Admin Assigned — Immutable by Judges)
// ------------------------------------------------------------------------------
function getOfficialJudgeName(prog = currentProgram) {
    // 1. Current program's admin-assigned evaluator name
    if (prog && prog.judge_names && prog.judge_names[judgeKey]) {
        const name = (prog.judge_names[judgeKey] || '').trim();
        if (name) return name;
    }
    // 2. Any deployed program assigned to this judge
    if (Array.isArray(jPrograms) && jPrograms.length > 0) {
        for (const p of jPrograms) {
            if (p.judge_names && p.judge_names[judgeKey]) {
                const name = (p.judge_names[judgeKey] || '').trim();
                if (name) return name;
            }
        }
    }
    // 3. Fallback to clean formatted judge seat
    return (judgeKey || 'JUDGE').replace(/(JUDGE)(\d+)/i, '$1 $2').toUpperCase();
}
window.getOfficialJudgeName = getOfficialJudgeName;

function syncJudgeIdentityUI(prog = currentProgram) {
    const formattedKey = (judgeKey || 'JUDGE').replace(/(JUDGE)(\d+)/i, '$1 $2').toUpperCase();
    const roleBadgeEl = document.getElementById('judgeRoleBadge');
    if (roleBadgeEl) roleBadgeEl.innerText = formattedKey;

    const officialName = getOfficialJudgeName(prog);
    const officialNameEl = document.getElementById('judgeOfficialName');
    if (officialNameEl) officialNameEl.innerText = officialName;

    const hubJudgeName = document.getElementById('hubWelcomeJudgeName');
    if (hubJudgeName) hubJudgeName.innerText = officialName;

    const deskJudge = document.getElementById('deskJudgeNameDisplay');
    if (deskJudge) deskJudge.innerText = officialName;

    const headerNameEl = document.getElementById('judgeHeaderName');
    if (headerNameEl && (!headerNameEl.innerText || headerNameEl.innerText.includes('FestPro'))) {
        headerNameEl.innerText = 'ART ALIVE';
    }
}
window.syncJudgeIdentityUI = syncJudgeIdentityUI;

let judgeAppInitialized = false;
async function initJudgeApp() {
    syncJudgeIdentityUI();

    // Initialize Blind Mode & Audio UI
    if (typeof TimerEngine !== 'undefined' && typeof TimerEngine.syncServerClock === 'function') {
        TimerEngine.syncServerClock();
    }

    await syncBlindModeFromConfig();
    try {
        if (typeof FestDB !== 'undefined' && FestDB.getScoringMode) {
            await FestDB.getScoringMode();
        }
    } catch (_) {}
    updateAudioMuteUI();
    updateCandidateViewModeUI();
    if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.init === 'function') {
        window.JudgeAnalogTimer.init();
    }

    await loadJudgeData();
    await loadJudgeCommunications();

    // Start precision timer tick loop (250ms for smooth second-boundary accuracy with zero DB queries)
    if (timerLoopInterval) clearInterval(timerLoopInterval);
    timerLoopInterval = setInterval(updateTimerDisplay, 250);

    if (judgeAppInitialized) return;
    judgeAppInitialized = true;

    // Periodic HTTP clock calibration (avoids local device drift during long sessions)
    setInterval(() => {
        if (typeof TimerEngine !== 'undefined' && typeof TimerEngine.syncServerClock === 'function') {
            TimerEngine.syncServerClock();
        }
    }, 60000);

    // Initialize debounced loader for high-frequency realtime events
    const debouncedLoadJudgeData = (typeof FestDB !== 'undefined' && typeof FestDB.createDebouncedAsync === 'function')
        ? FestDB.createDebouncedAsync((refreshDropdown) => loadJudgeData(refreshDropdown), 300, 1000)
        : ((typeof createDebouncedAsync === 'function')
            ? createDebouncedAsync((refreshDropdown) => loadJudgeData(refreshDropdown), 300, 1000)
            : (refreshDropdown) => loadJudgeData(refreshDropdown));
    window.debouncedLoadJudgeData = debouncedLoadJudgeData;

    // Realtime Table Subscriptions (coalesced by debounce engine)
    FestDB.subscribeToChanges('programs', () => debouncedLoadJudgeData(false));
    FestDB.subscribeToChanges('program_registrations', () => debouncedLoadJudgeData(false));
    FestDB.subscribeToChanges('scores', () => debouncedLoadJudgeData(false));
    FestDB.subscribeToChanges('judge_submissions', () => debouncedLoadJudgeData(false));
    FestDB.subscribeToChanges('communications', () => {
        loadJudgeCommunications();
        debouncedLoadJudgeData(false);
    });
    FestDB.subscribeToChanges('fest_config', () => {
        syncBlindModeFromConfig();
        debouncedLoadJudgeData(false);
    });

    // Auto-refresh fallback polling every 25 seconds if active
    const isEditingInlineCrit = () => !!(document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('inline-crit-input'));
    setInterval(() => {
        if (document.visibilityState === 'visible' && !isCriteriaModalOpen() && !isEditingInlineCrit()) {
            if (currentProgram && !isTimerRunning()) {
                loadJudgeData(false);
            }
            debouncedLoadJudgeData(false);
        }
    }, 25000);

    // Auto-reconnect when tab regains focus or internet connection is restored
    let lastVisibilitySync = Date.now();
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && (Date.now() - lastVisibilitySync > 5000)) {
            lastVisibilitySync = Date.now();
            debouncedLoadJudgeData(false);
            loadJudgeCommunications();
        }
    });

    function updateJudgeSyncDot() {
        const dot = document.querySelector('.judge-vip-sync-dot');
        if (!dot) return;
        const status = (typeof FestDB !== 'undefined' && typeof FestDB.getRealtimeStatus === 'function')
            ? FestDB.getRealtimeStatus()
            : ((typeof navigator !== 'undefined' && navigator.onLine) ? 'local' : 'offline');

        if (status === 'live') {
            dot.classList.remove('judge-vip-sync-dot--offline');
            dot.setAttribute('title', 'Live Synced with Festival Central Engine');
        } else {
            dot.classList.add('judge-vip-sync-dot--offline');
            dot.setAttribute('title', status === 'local' ? 'Local Mode: Operating on local store (Supabase server disconnected)' : 'Offline Mode: Scores saved locally and will sync once reconnected');
        }
    }

    updateJudgeSyncDot();

    window.addEventListener('online', updateJudgeSyncDot);
    window.addEventListener('offline', updateJudgeSyncDot);
    window.addEventListener('fest-network-status-changed', updateJudgeSyncDot);

    window.addEventListener('online', () => {
        updateJudgeSyncDot();
        showToast("Connection restored. Syncing with Central Engine...", "success");
        debouncedLoadJudgeData.now ? debouncedLoadJudgeData.now(true) : debouncedLoadJudgeData(true);
        loadJudgeCommunications();
    });

    window.addEventListener('offline', () => {
        updateJudgeSyncDot();
        showToast("Offline mode active: Scores and evaluations will be preserved locally.", "info");
    });

    // Cross-Device Realtime Broadcast Listener (0ms instant UI reactions)
    FestDB.onRealtime?.((msg) => {
        if (!msg) return;

        // Instant Program Lock/Unlock and Stage Active Code reaction
        if (msg.event === 'PROGRAM_UPDATED' || msg.event === 'PROGRAM_LOCK_CHANGED') {
            const progId = msg.data?.id || msg.data?.programId;
            const updates = msg.data?.updates || {};
            const isLocked = updates.locked !== undefined ? updates.locked : msg.data?.locked;
            
            const prog = (jPrograms || []).find(p => p.id === progId);
            if (prog) {
                if (isLocked !== undefined) prog.locked = isLocked;
                if (updates.active_code !== undefined) prog.active_code = updates.active_code;
                if (updates.timer_state !== undefined) prog.timer_state = updates.timer_state;
            }

            if (currentProgram && currentProgram.id === progId) {
                if (isLocked !== undefined) {
                    currentProgram.locked = isLocked;
                    updateJudgeLockStateUI(isLocked);
                }
                if (updates.active_code !== undefined) {
                    currentProgram.active_code = updates.active_code;
                    lastCandidateBannerKey = null;
                }
                if (updates.timer_state !== undefined) {
                    currentProgram.timer_state = updates.timer_state;
                }
                updateTimerDisplay();
                renderScoringTable();
            }
            debouncedLoadJudgeData(false);
        }

        if (msg.event === 'JUDGE_SUBMISSION_UPDATED' || msg.event === 'SCORE_UPDATED') {
            debouncedLoadJudgeData(false);
        }

        if (msg.event === 'SCORING_MODE_CHANGED' && msg.data?.mode) {
            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                RulesEngine.setActiveScoringMode(msg.data.mode);
            }
            if (currentProgram) renderJudgeScoringView();
        }

        if (msg.event === 'FEST_CONFIG_UPDATED' && msg.data) {
            const cfg = msg.data.festConfig || msg.data;
            if (cfg.scoring_mode && typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                RulesEngine.setActiveScoringMode(cfg.scoring_mode);
                if (currentProgram) renderJudgeScoringView();
            }
            if (cfg.blind_judging_mode !== undefined) {
                isBlindMode = !!cfg.blind_judging_mode;
                localStorage.setItem('FEST_BLIND_JUDGING', isBlindMode ? 'true' : 'false');
            }
            if (cfg.blind_judging_type) {
                blindModeType = cfg.blind_judging_type;
                localStorage.setItem('FEST_BLIND_JUDGING_TYPE', blindModeType);
            }
            if (cfg.blind_judging_mode !== undefined || cfg.blind_judging_type) {
                updateBlindModeUI();
                if (currentProgram) renderScoringTable();
                const labels = { 'full': 'Full Blind (Lot Only)', 'chest_only': 'Partial (Chest No Only)', 'name_only': 'Partial (Name Only)' };
                showToast(isBlindMode ? `🔒 Blind Judging Active: ${labels[blindModeType] || 'Enabled'}` : "🔓 Admin disabled Blind Judging Mode", "info");
            }
        }

        if (msg.event === 'REGISTRATION_CANCELLED' || msg.event === 'REGISTRATION_RESTORED' || msg.event === 'REGISTRATION_STATUS_CHANGED' || msg.event === 'REGISTRATION_UPDATED' || msg.event === 'LOTS_UPDATED' || msg.event === 'PROGRAM_LOT_REQUIREMENT_CHANGED') {
            debouncedLoadJudgeData(false);
            if (msg.event === 'PROGRAM_LOT_REQUIREMENT_CHANGED' && msg.data?.programId === currentProgram?.id) {
                if (currentProgram) currentProgram.requires_lot = !!msg.data.requires_lot;
                updateBlindModeUI();
                renderScoringTable();
            }
            if (msg.event === 'REGISTRATION_CANCELLED' || (msg.event === 'REGISTRATION_STATUS_CHANGED' && msg.data?.status === 'cancelled')) {
                const modalEl = document.getElementById('criteriaScoreModal');
                const currentRegId = document.getElementById('modalCurrentRegId')?.value;
                if (modalEl && !modalEl.classList.contains('hidden') && currentRegId === msg.data?.regId) {
                    closeCriteriaModal();
                    showToast(`Candidate ${msg.data?.chestNumber || ''} was cancelled by Admin.`, 'warning');
                }
            }
        }

        // Live Realtime Stage Timer synchronization across all judges on stage
        if (msg.event === 'STAGE_TIMER_UPDATE' && msg.data) {
            handleRealtimeTimerUpdate(msg.data);
        }

        // Synchronized Stage Warning Bell
        if (msg.event === 'STAGE_BELL_TRIGGERED' && msg.data) {
            if (currentProgram && (msg.data.programId === currentProgram.id || (msg.data.venue && currentProgram.venue && msg.data.venue.toLowerCase() === currentProgram.venue.toLowerCase()))) {
                ringBellSound(msg.data.bellType || 'manual');
                if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.triggerBellVisual === 'function') {
                    window.JudgeAnalogTimer.triggerBellVisual();
                }
            }
        }

        if (msg.event === 'NEW_COMMUNICATION' && msg.data) {
            handleIncomingJudgeCommunication(msg.data);
        } else if (msg.event === 'COMMUNICATION_READ' && msg.data) {
            handleJudgeCommunicationReadEvent(msg.data);
        } else if (msg.event === 'COMMUNICATION_DELETED' && msg.data) {
            handleJudgeCommunicationDeletedEvent(msg.data);
        }
    });



    window.addEventListener('fest-blind-judging-changed', (e) => {
        if (e && e.detail) {
            isBlindMode = !!e.detail.isEnabled;
            blindModeType = e.detail.type || 'full';
            localStorage.setItem('FEST_BLIND_JUDGING', isBlindMode ? 'true' : 'false');
            localStorage.setItem('FEST_BLIND_JUDGING_TYPE', blindModeType);
            updateBlindModeUI();
            if (currentProgram) renderScoringTable();
        }
    });

    window.addEventListener('keydown', (e) => {
        const finalizeModal = document.getElementById('judgeFinalizeModal');
        if (finalizeModal && !finalizeModal.classList.contains('hidden')) {
            if (e.key === 'Escape') {
                e.preventDefault();
                resolveFinalizeModal(false);
                return;
            }
            if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey) {
                if (document.activeElement && document.activeElement.classList.contains('eval-finalize-btn-cancel')) {
                    return;
                }
                e.preventDefault();
                resolveFinalizeModal(true);
                return;
            }
        }

        const modal = document.getElementById('criteriaScoreModal');
        if (!modal || modal.classList.contains('hidden')) return;

        if (e.key === 'Escape') {
            closeCriteriaModal();
        } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            handleSaveAndNextCandidate(e);
        }
    });

    // Explicitly activate the default tab on initialization
    switchJudgeTab(activeJudgeTab || 'events');

    // Initialize VIP Screensaver Engine (Login Greeting + 1-min Idle Timeout when timer is off)
    initJudgeScreensaver();
}

window.addEventListener('DOMContentLoaded', async () => {
    initJudgeTheme();
    session = getJudgeSession();
    if (session && session.role === 'judge') {
        judgeKey = session.judgeKey || 'JUDGE01';
        hideJudgeLoginOverlay();
        await initJudgeApp();
    } else {
        showJudgeLoginOverlay();
    }
});

// ==============================================================================
// VIP JUDGE AMBIENT SCREENSAVER & APPRECIATION WELCOME ENGINE
// Triggers on initial load/login and after 1 minute (60s) idle when timer is off
// Dismisses smoothly on tap/click anywhere
// ==============================================================================
let screensaverIdleTimer = null;
let screensaverClockInterval = null;
const SCREENSAVER_IDLE_TIMEOUT_MS = 60000; // 60 seconds (1 minute)

function isStageTimerRunning() {
    if (!currentProgram || !currentProgram.timer_state) return false;
    if (typeof TimerEngine === 'undefined') return false;
    try {
        const st = TimerEngine.calculateState(currentProgram.timer_state, undefined, currentProgram);
        return !!(st && st.running && !st.paused);
    } catch (_) {
        return false;
    }
}
window.isStageTimerRunning = isStageTimerRunning;

function showJudgeScreensaver(reason = 'idle') {
    const overlay = document.getElementById('judgeScreensaverOverlay');
    if (!overlay) return;

    // Guard: Never interrupt an active live performance! Only show if timer is off
    if (isStageTimerRunning()) {
        resetScreensaverIdleTimer();
        return;
    }

    // Update personalized judge name
    const nameEl = document.getElementById('screensaverJudgeName');
    if (nameEl) {
        nameEl.innerText = getOfficialJudgeName(currentProgram);
    }

    // Update event / stage text
    const eventText = document.getElementById('screensaverEventText');
    if (eventText) {
        if (currentProgram && currentProgram.name) {
            eventText.innerHTML = `<i class="fas fa-microphone-lines text-amber mr-1"></i> ${escapeHtml(currentProgram.name)} · ${escapeHtml(currentProgram.venue || 'Main Stage')}`;
        } else {
            eventText.innerHTML = `<i class="fas fa-gavel text-amber mr-1"></i> ART ALIVE Adjudication Suite`;
        }
    }

    // Live clock in screensaver
    updateScreensaverClock();
    if (!screensaverClockInterval) {
        screensaverClockInterval = setInterval(updateScreensaverClock, 1000);
    }

    overlay.classList.remove('hidden');
}
window.showJudgeScreensaver = showJudgeScreensaver;

function hideJudgeScreensaver() {
    const overlay = document.getElementById('judgeScreensaverOverlay');
    if (!overlay) return;
    overlay.classList.add('hidden');
    if (screensaverClockInterval) {
        clearInterval(screensaverClockInterval);
        screensaverClockInterval = null;
    }
    resetScreensaverIdleTimer();
}
window.dismissJudgeScreensaver = hideJudgeScreensaver;
window.hideJudgeScreensaver = hideJudgeScreensaver;

function updateScreensaverClock() {
    const clockEl = document.getElementById('screensaverClockText');
    if (clockEl) {
        const d = new Date();
        clockEl.innerText = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
}

function resetScreensaverIdleTimer() {
    if (screensaverIdleTimer) {
        clearTimeout(screensaverIdleTimer);
        screensaverIdleTimer = null;
    }

    screensaverIdleTimer = setTimeout(() => {
        // Only show screensaver if timer is NOT running
        if (!isStageTimerRunning()) {
            showJudgeScreensaver('idle');
        } else {
            // Timer is running, re-check in 15 seconds
            resetScreensaverIdleTimer();
        }
    }, SCREENSAVER_IDLE_TIMEOUT_MS);
}
window.resetScreensaverIdleTimer = resetScreensaverIdleTimer;

function initJudgeScreensaver() {
    // Dismiss and reset timer on any user touch, click, pointer, mouse movement, key, or scroll
    const activityEvents = ['pointerdown', 'touchstart', 'mousemove', 'keydown', 'scroll'];
    activityEvents.forEach(evt => {
        window.addEventListener(evt, () => {
            const overlay = document.getElementById('judgeScreensaverOverlay');
            if (overlay && !overlay.classList.contains('hidden')) {
                hideJudgeScreensaver();
            }
            resetScreensaverIdleTimer();
        }, { passive: true });
    });

    // Initial Welcoming Presentation upon Login / Launch
    setTimeout(() => {
        showJudgeScreensaver('welcome_login');
    }, 250);

    // Start 1-minute idle watcher
    resetScreensaverIdleTimer();
}
window.initJudgeScreensaver = initJudgeScreensaver;

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function logout() {
    sessionStorage.removeItem('FEST_SESSION');
    try { localStorage.removeItem('FEST_JUDGE_SAVED_SESSION'); } catch (_) {}
    if (timerLoopInterval) clearInterval(timerLoopInterval);
    session = {};
    showJudgeLoginOverlay();
    showToast("Signed out of Adjudication Suite.", "info");
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    let icon = '<i class="fas fa-info-circle"></i>';
    if (type === 'success') icon = '<i class="fas fa-check-circle text-success"></i>';
    if (type === 'error') icon = '<i class="fas fa-exclamation-circle text-danger"></i>';
    toast.innerHTML = `${icon} <span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);
    setTimeout(() => toast.remove(), 3500);
}

// ------------------------------------------------------------------------------
// BLIND JUDGING MODE & AUDIO SETTINGS
// ------------------------------------------------------------------------------
async function syncBlindModeFromConfig() {
    try {
        isBlindMode = await FestDB.getBlindJudgingStatus();
        if (FestDB.getBlindJudgingType) {
            blindModeType = await FestDB.getBlindJudgingType();
        } else {
            blindModeType = localStorage.getItem('FEST_BLIND_JUDGING_TYPE') || 'full';
        }
    } catch (e) {
        isBlindMode = localStorage.getItem('FEST_BLIND_JUDGING') === 'true';
        blindModeType = localStorage.getItem('FEST_BLIND_JUDGING_TYPE') || 'full';
    }
    updateBlindModeUI();
    if (currentProgram) {
        renderScoringTable();
    }
}

function renderJudgeTableHeaders() {
    if (typeof document === 'undefined') return;

    const effectiveMode = getEffectiveBlindMode(currentProgram);
    const progReqLot = isProgramRequiresLot(currentProgram);

    // Main Candidate Evaluation Table Header
    const mainThead = document.getElementById('judgeTableHeader');
    if (mainThead) {
        if (effectiveMode === 'full') {
            mainThead.innerHTML = `
                <tr>
                    <th style="width: 80px; text-align: center;" id="judgeMatrixLotHeader">Lot</th>
                    <th style="width: 130px; text-align: center;">Stage</th>
                    <th style="min-width: 320px;">Criteria Marks (Type Below)</th>
                    <th style="width: 130px; text-align: center; white-space: nowrap;" title="Total Score auto-calculated from criteria marks">
                        Total Score <span class="header-auto-tag no-print">AUTO</span>
                    </th>
                    <th style="width: 80px; text-align: center;" class="no-print">Action</th>
                </tr>
            `;
        } else if (effectiveMode === 'chest_only') {
            mainThead.innerHTML = `
                <tr>
                    ${progReqLot ? '<th style="width: 70px; text-align: center;" id="judgeMatrixLotHeader">Lot</th>' : ''}
                    <th style="width: 100px; text-align: center;" class="candidate-chest-col">Chest No</th>
                    <th style="width: 130px; text-align: center;">Stage</th>
                    <th style="min-width: 320px;">Criteria Marks (Type Below)</th>
                    <th style="width: 130px; text-align: center; white-space: nowrap;" title="Total Score auto-calculated from criteria marks">
                        Total Score <span class="header-auto-tag no-print">AUTO</span>
                    </th>
                    <th style="width: 80px; text-align: center;" class="no-print">Action</th>
                </tr>
            `;
        } else if (effectiveMode === 'name_only') {
            mainThead.innerHTML = `
                <tr>
                    ${progReqLot ? '<th style="width: 70px; text-align: center;" id="judgeMatrixLotHeader">Lot</th>' : ''}
                    <th class="candidate-name-col" style="min-width: 160px;">Candidate Name</th>
                    <th style="width: 130px; text-align: center;">Stage</th>
                    <th style="min-width: 320px;">Criteria Marks (Type Below)</th>
                    <th style="width: 130px; text-align: center; white-space: nowrap;" title="Total Score auto-calculated from criteria marks">
                        Total Score <span class="header-auto-tag no-print">AUTO</span>
                    </th>
                    <th style="width: 80px; text-align: center;" class="no-print">Action</th>
                </tr>
            `;
        } else {
            // Disabled / Off (Full visibility)
            mainThead.innerHTML = `
                <tr>
                    ${progReqLot ? '<th style="width: 70px; text-align: center;" id="judgeMatrixLotHeader">Lot</th>' : ''}
                    <th style="width: 90px; text-align: center;" class="candidate-secret-col candidate-chest-col">Chest No</th>
                    <th class="candidate-secret-col candidate-name-col" style="min-width: 140px;">Candidate Name</th>
                    <th style="width: 130px; text-align: center;">Stage</th>
                    <th style="min-width: 320px;">Criteria Marks (Type Below)</th>
                    <th style="width: 130px; text-align: center; white-space: nowrap;" title="Total Score auto-calculated from criteria marks">
                        Total Score <span class="header-auto-tag no-print">AUTO</span>
                    </th>
                    <th style="width: 80px; text-align: center;" class="no-print">Action</th>
                </tr>
            `;
        }
    }

    // Rank Preview Modal Table Header: Zero secret columns in blind mode DOM
    const previewThead = document.getElementById('judgeRankPreviewTableHeader');
    if (previewThead) {
        if (effectiveMode === 'full') {
            previewThead.innerHTML = `
                <tr>
                    <th style="width:70px;">Rank</th>
                    <th style="width:80px;" id="judgeRankPreviewLotHeader">Lot Code</th>
                    <th>Score Breakdown</th>
                    <th style="width:90px; text-align:right;">My Mark</th>
                </tr>
            `;
        } else if (effectiveMode === 'chest_only') {
            previewThead.innerHTML = `
                <tr>
                    <th style="width:70px;">Rank</th>
                    ${progReqLot ? '<th style="width:70px;" id="judgeRankPreviewLotHeader">Lot</th>' : ''}
                    <th style="width:90px; text-align:center;">Chest No</th>
                    <th>Score Breakdown</th>
                    <th style="width:90px; text-align:right;">My Mark</th>
                </tr>
            `;
        } else if (effectiveMode === 'name_only') {
            previewThead.innerHTML = `
                <tr>
                    <th style="width:70px;">Rank</th>
                    ${progReqLot ? '<th style="width:70px;" id="judgeRankPreviewLotHeader">Lot</th>' : ''}
                    <th>Candidate Name</th>
                    <th>Score Breakdown</th>
                    <th style="width:90px; text-align:right;">My Mark</th>
                </tr>
            `;
        } else {
            previewThead.innerHTML = `
                <tr>
                    <th style="width:70px;">Rank</th>
                    ${progReqLot ? '<th style="width:70px;" id="judgeRankPreviewLotHeader">Lot</th>' : ''}
                    <th class="candidate-secret-col">Candidate</th>
                    <th>Score Breakdown</th>
                    <th style="width:90px; text-align:right;">My Mark</th>
                </tr>
            `;
        }
    }
}
window.renderJudgeTableHeaders = renderJudgeTableHeaders;

function updateBlindModeUI() {
    const indicator = document.getElementById('judgeBlindModeIndicator');
    if (indicator) {
        indicator.classList.add('hidden');
        if (indicator.style) indicator.style.display = 'none';
    }

    const effectiveMode = getEffectiveBlindMode(currentProgram);

    if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('is-blind-mode', effectiveMode !== 'off');
        document.body.classList.toggle('is-blind-full', effectiveMode === 'full');
        document.body.classList.toggle('is-blind-chest', effectiveMode === 'chest_only');
        document.body.classList.toggle('is-blind-name', effectiveMode === 'name_only');
    }

    // Synchronize candidate search input placeholder based on effective blind mode
    const searchInput = document.getElementById('candidateSearchInput');
    if (searchInput) {
        if (effectiveMode === 'full') {
            searchInput.placeholder = "Search by Lot Code...";
        } else if (effectiveMode === 'chest_only') {
            searchInput.placeholder = isProgramRequiresLot(currentProgram) ? "Search by Lot or Chest No..." : "Search by Chest No...";
        } else if (effectiveMode === 'name_only') {
            searchInput.placeholder = isProgramRequiresLot(currentProgram) ? "Search by Lot or Name..." : "Search by Candidate Name...";
        } else {
            searchInput.placeholder = isProgramRequiresLot(currentProgram) ? "Search by Lot, Chest, Name..." : "Search by Name or Chest Number...";
        }
    }

    // Notice banner for Non-lot + Full blind fallback
    const noticeBanner = document.getElementById('judgeBlindModeNoticeBanner');
    if (noticeBanner) {
        const isFallback = (isBlindMode && blindModeType === 'full' && currentProgram && !isProgramRequiresLot(currentProgram));
        noticeBanner.classList.toggle('hidden', !isFallback);
    }

    // Dynamically rebuild table headers to ensure secret column <th> elements do NOT exist in the DOM
    renderJudgeTableHeaders();

    // Toggle any remaining static secret elements
    if (typeof document !== 'undefined') {
        const secretCols = document.querySelectorAll('.candidate-secret-col');
        secretCols.forEach(el => {
            if (effectiveMode === 'full') {
                el.classList.add('hidden');
                el.style.display = 'none';
            } else {
                el.classList.remove('hidden');
                el.style.display = '';
            }
        });
    }
}

function toggleAudioMute() {
    isAudioMuted = !isAudioMuted;
    localStorage.setItem('JUDGE_AUDIO_MUTED', isAudioMuted ? 'true' : 'false');
    updateAudioMuteUI();
    showToast(isAudioMuted ? "🔇 Stage Audio Bells Muted" : "🔔 Stage Audio Bells Active", "info");
}

function updateAudioMuteUI() {
    const btn = document.getElementById('btnToggleAudio');
    if (!btn) return;
    if (isAudioMuted) {
        btn.className = 'btn btn-sm btn-ghost btn-audio-toggle';
        btn.innerHTML = '<i class="fas fa-volume-mute"></i> Muted';
    } else {
        btn.className = 'btn btn-sm btn-ghost btn-audio-toggle active';
        btn.innerHTML = '<i class="fas fa-volume-up"></i> Sound';
    }
}

function triggerManualBell() {
    const masterJudgeKey = getStageTimerMasterJudgeKey();
    const masterLabel = formatJudgeDisplayLabel(masterJudgeKey);
    if (!isTimerMasterJudge()) {
        return showToast(`Only the stage timer controller (${masterLabel}) can ring the warning bell.`, "warning");
    }
    ringBellSound('manual');
    if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.triggerBellVisual === 'function') {
        window.JudgeAnalogTimer.triggerBellVisual();
    }
    if (currentProgram && typeof FestDB !== 'undefined' && typeof FestDB.broadcastRealtime === 'function') {
        FestDB.broadcastRealtime('STAGE_BELL_TRIGGERED', {
            programId: currentProgram.id,
            venue: currentProgram.venue,
            bellType: 'manual'
        });
    }
    showToast("🔔 Stage Warning Bell Rung!", "info");
}

function setCandidateViewMode(mode) {
    candidateViewMode = mode;
    localStorage.setItem('JUDGE_VIEW_MODE', mode);
    updateCandidateViewModeUI();
    renderScoringTable();
}

function updateCandidateViewModeUI() {
    const btnTbl = document.getElementById('btnViewTable');
    const btnCrd = document.getElementById('btnViewCard');
    const tblWrap = document.getElementById('judgeTableViewWrapper');
    const crdWrap = document.getElementById('judgeCardViewWrapper');

    const isCard = (candidateViewMode === 'card' || candidateViewMode === 'deck');

    if (btnTbl) {
        btnTbl.classList.toggle('is-active', !isCard);
        btnTbl.classList.toggle('active', !isCard);
    }
    if (btnCrd) {
        btnCrd.classList.toggle('is-active', isCard);
        btnCrd.classList.toggle('active', isCard);
    }

    if (tblWrap && crdWrap) {
        if (isCard) {
            tblWrap.classList.add('hidden');
            crdWrap.classList.remove('hidden');
        } else {
            tblWrap.classList.remove('hidden');
            crdWrap.classList.add('hidden');
        }
    }
}

// ------------------------------------------------------------------------------
// FRONT PAGE PROGRAMME DASHBOARD & VIEW NAVIGATION
// ------------------------------------------------------------------------------
function setProgSectionFilter(sec) {
    progSectionFilter = sec;
    const pills = document.querySelectorAll('#progSectionFilterPills .judge-filter-pill-btn, #progSectionFilterPills .filter-pill');
    pills.forEach(p => {
        const ds = (p.getAttribute('data-sec') || '').toLowerCase();
        const sc = (sec || '').toLowerCase();
        const matches = ds === sc || 
            (ds.includes('prime') && (sc.includes('prime') || sc === 'senior')) ||
            (ds.includes('core') && (sc.includes('core') || sc === 'junior')) ||
            (ds.includes('public') && (sc.includes('public') || sc === 'general'));
        if (matches) {
            p.classList.add('is-active', 'active');
        } else {
            p.classList.remove('is-active', 'active');
        }
    });
    renderProgrammesDashboard();
}

function setProgTypeFilter(typ) {
    progTypeFilter = typ;
    const pills = document.querySelectorAll('#progTypeFilterPills .judge-filter-pill-btn, #progTypeFilterPills .filter-pill');
    pills.forEach(p => {
        const matches = (p.getAttribute('data-typ') || '').toLowerCase() === (typ || '').toLowerCase();
        if (matches) {
            p.classList.add('is-active', 'active');
        } else {
            p.classList.remove('is-active', 'active');
        }
    });
    renderProgrammesDashboard();
}

function handleSearchProg(val) {
    progSearchQuery = (val || '').trim().toLowerCase();
    renderProgrammesDashboard();
}

function renderProgrammesDashboard() {
    const grid = document.getElementById('judgeProgCardGrid');
    if (!grid) return;
    grid.innerHTML = '';

    const filtered = jPrograms.filter(p => {
        // Section filter
        if (progSectionFilter !== 'all') {
            const sec = (p.section || '').toLowerCase();
            const f = (progSectionFilter || '').toLowerCase();
            if (f.includes('prime') || f === 'senior') {
                if (!sec.includes('prime') && sec !== 'senior' && sec !== 'sr') return false;
            } else if (f.includes('core') || f === 'junior') {
                if (!sec.includes('core') && sec !== 'junior' && sec !== 'jr') return false;
            } else if (f.includes('public') || f === 'general') {
                if (!sec.includes('public') && sec !== 'general' && sec !== 'open') return false;
            } else if (!sec.includes(f)) {
                return false;
            }
        }

        // Type filter
        if (progTypeFilter === 'stage') {
            const typ = (p.type || '').toLowerCase();
            if (typ.includes('non') || typ.includes('off') || typ.includes('group')) return false;
        } else if (progTypeFilter === 'non-stage') {
            const typ = (p.type || '').toLowerCase();
            if (!typ.includes('non') && !typ.includes('off')) return false;
            if (typ.includes('group')) return false;
        } else if (progTypeFilter === 'group') {
            const typ = (p.type || '').toLowerCase();
            const cat = (p.category || '').toLowerCase();
            const name = (p.name || '').toLowerCase();
            const isGrp = typ.includes('group') || cat.includes('group') || name.includes('group') || p.is_group === true || p.isGroup === true;
            if (!isGrp && !(typeof RulesEngine !== 'undefined' && RulesEngine.isGroup && RulesEngine.isGroup(p))) return false;
        } else if (progTypeFilter === 'non-quota') {
            const isNonQuota = p.is_free_item === true ||
                               (p.type || '').toLowerCase().includes('general') || (p.type || '').toLowerCase().includes('special') ||
                               (p.section || '').toLowerCase() === 'general' || (p.section || '').toLowerCase() === 'open' ||
                               (typeof RulesEngine !== 'undefined' && ((RulesEngine.isGeneral && RulesEngine.isGeneral(p)) || (RulesEngine.isSpecial && RulesEngine.isSpecial(p))));
            if (!isNonQuota) return false;
        }

        // Search Query
        if (progSearchQuery) {
            const name = (p.name || '').toLowerCase();
            const code = (p.code || '').toLowerCase();
            const venue = (p.venue || '').toLowerCase();
            const cat = (p.category || '').toLowerCase();
            if (!name.includes(progSearchQuery) && !code.includes(progSearchQuery) && !venue.includes(progSearchQuery) && !cat.includes(progSearchQuery)) {
                return false;
            }
        }

        return true;
    });

    // Update Hub Statistics Strip
    let totalAllActiveCand = 0;
    let totalAllScoredCand = 0;
    jPrograms.forEach(p => {
        const cands = getGroupedProgramCandidates(p, true);
        totalAllActiveCand += cands.length;
        const scored = cands.filter(r => !!getCandidateScoreObj(r, p, judgeKey));
        totalAllScoredCand += scored.length;
    });

    const overallPct = totalAllActiveCand > 0 ? Math.round((totalAllScoredCand / totalAllActiveCand) * 100) : 0;
    const statEvents = document.getElementById('hubStatEvents');
    if (statEvents) statEvents.innerText = jPrograms.length;
    const statCand = document.getElementById('hubStatCandidates');
    if (statCand) statCand.innerText = totalAllActiveCand;
    const statComp = document.getElementById('hubStatCompleted');
    if (statComp) statComp.innerText = `${overallPct}%`;
    const hubJudgeName = document.getElementById('hubWelcomeJudgeName');
    if (hubJudgeName) {
        hubJudgeName.innerText = getOfficialJudgeName();
    }

    if (filtered.length === 0) {
        const allLive = (window.gAllDeployedPrograms || []).filter(p => p.status === 'deployed');
        let otherDeployedHtml = '';
        if (allLive.length > 0) {
            otherDeployedHtml = `
                <div style="margin-top: 24px; padding: 18px; background: rgba(245, 158, 11, 0.08); border: 1.5px solid rgba(245, 158, 11, 0.35); border-radius: var(--vip-radius-md, 12px); text-align: left;">
                    <div style="font-weight: 800; font-size: 14px; color: var(--vip-gold, #d97706); margin-bottom: 6px;">
                        <i class="fas fa-broadcast-tower mr-1"></i> Live Programmes Deployed on Stages (${allLive.length})
                    </div>
                    <div style="font-size: 12px; color: var(--text-muted); margin-bottom: 12px;">
                        You are currently logged in as <b>${formatJudgeDisplayLabel(judgeKey)}</b>. If you are evaluating one of these stage events under another seat code, you can switch immediately:
                    </div>
                    <div style="display: flex; flex-direction: column; gap: 8px;">
            `;
            allLive.forEach(lp => {
                const namesObj = lp.judge_names && typeof lp.judge_names === 'object' ? lp.judge_names : {};
                const seatChips = Object.entries(namesObj).map(([sKey, sName]) => {
                    const isCurrent = sKey.toUpperCase() === judgeKey.toUpperCase();
                    return `
                        <button type="button" class="btn btn-xs ${isCurrent ? 'btn-green font-700' : 'btn-outline'}" 
                            onclick="setJudgeKey('${sKey}'); loadJudgeData();" 
                            style="margin: 2px; padding: 4px 8px;" title="Switch terminal to ${sKey}">
                            ${isCurrent ? '✓ Current: ' : 'Switch to '}<b>${sKey}</b> (${escapeHtml(sName || 'Evaluator')})
                        </button>
                    `;
                }).join(' ') || `<span class="badge badge-neutral">${lp.judges_count || 1} seats</span>`;

                otherDeployedHtml += `
                    <div style="padding: 10px 14px; background: var(--surface-2, rgba(0,0,0,0.04)); border: 1px solid var(--border); border-radius: 8px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;">
                        <div>
                            <span class="badge badge-blue fs-11 mr-1">${escapeHtml(lp.code || 'EVENT')}</span>
                            <b class="text-0">${escapeHtml(lp.name)}</b>
                            <span class="text-muted fs-11 ml-2"><i class="fas fa-map-marker-alt"></i> ${escapeHtml(lp.venue || 'Stage')}</span>
                        </div>
                        <div style="display: flex; align-items: center; gap: 4px; flex-wrap: wrap;">
                            ${seatChips}
                            <button type="button" class="btn btn-xs btn-primary ml-1" onclick="openProgrammeDesk('${lp.id}')">
                                <i class="fas fa-door-open mr-1"></i> Open Event
                            </button>
                        </div>
                    </div>
                `;
            });
            otherDeployedHtml += `</div></div>`;
        }

        grid.innerHTML = `
            <div class="judge-hub-empty-card" style="grid-column: 1/-1; text-align: center; padding: 40px 24px; background: var(--surface-1); border: 1.5px dashed var(--border); border-radius: var(--vip-radius-lg);">
                <div style="width: 58px; height: 58px; margin: 0 auto 16px; border-radius: 50%; background: var(--vip-gold-soft); border: 1px solid rgba(245, 158, 11, 0.3); display: flex; align-items: center; justify-content: center; font-size: 24px; color: var(--vip-gold);">
                    <i class="fas fa-layer-group"></i>
                </div>
                <div class="font-800 fs-18 text-0 mb-1">Adjudication Chamber Ready</div>
                <div class="fs-13 text-muted" style="max-width: 440px; margin: 0 auto 16px;">
                    No programmes currently assigned to your chair (<b>${formatJudgeDisplayLabel(judgeKey)}</b>).
                </div>
                <button type="button" class="btn btn-sm btn-primary" onclick="setProgSectionFilter('all'); setProgTypeFilter('all');" style="border-radius: var(--vip-radius-pill);">
                    <i class="fas fa-rotate-left mr-1"></i> Reset Filters
                </button>
                ${otherDeployedHtml}
            </div>
        `;
        return;
    }

    filtered.forEach(prog => {
        // Candidate counts (accurately grouped for group programmes)
        const isGroupProg = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : false;
        const activeCandidates = getGroupedProgramCandidates(prog, true);
        const scoredCandidates = activeCandidates.filter(r => !!getCandidateScoreObj(r, prog, judgeKey));

        const totalActive = activeCandidates.length;
        const totalScored = scoredCandidates.length;
        const pctComplete = totalActive > 0 ? Math.round((totalScored / totalActive) * 100) : 0;
        const isComplete = (totalActive > 0 && totalScored === totalActive);

        // Section badge color
        const sec = prog.section || 'General';
        let secBadgeClass = 'badge-blue';
        if (sec.toLowerCase().includes('core') || sec.toLowerCase().includes('junior')) secBadgeClass = 'badge-teal';
        else if (sec.toLowerCase().includes('prime') || sec.toLowerCase().includes('senior')) secBadgeClass = 'badge-violet';
        else if (sec.toLowerCase().includes('public') || sec.toLowerCase().includes('general')) secBadgeClass = 'badge-amber';

        // Stage vs Non-Stage
        const isNonStage = prog.type && (prog.type.toLowerCase().includes('non') || prog.type.toLowerCase().includes('off'));
        const typeBadge = isNonStage
            ? '<span class="badge badge-neutral fs-11"><i class="fas fa-pencil-alt"></i> Non-Stage</span>'
            : '<span class="badge badge-violet fs-11"><i class="fas fa-microphone"></i> Stage</span>';

        const isJudgeFinalized = isProgramFinalizedForJudge(prog.id, judgeKey);
        const judgeSub = getJudgeSubmission(prog.id, judgeKey);

        // Live / Status badge
        let statusBadge = '';
        if (prog.locked) {
            statusBadge = '<span class="badge badge-red fs-11 font-700"><i class="fas fa-lock"></i> Locked</span>';
        } else if (isJudgeFinalized) {
            statusBadge = '<span class="badge badge-green fs-11 font-700"><i class="fas fa-stamp"></i> Submitted</span>';
        } else if (judgeSub && judgeSub.status === 'unlocked') {
            statusBadge = '<span class="badge badge-amber fs-11 font-700"><i class="fas fa-unlock-alt"></i> Revision</span>';
        } else if (prog.active_code && !isNonStage) {
            statusBadge = `<span class="prog-card__live-pill"><span class="prog-card__live-dot"></span> On Stage: Lot ${prog.active_code}</span>`;
        } else if (isComplete) {
            statusBadge = '<span class="badge badge-blue fs-11 font-700"><i class="fas fa-tasks"></i> Ready to Submit</span>';
        } else {
            statusBadge = `<span class="badge badge-neutral fs-11 text-muted">${totalActive - totalScored} Pending</span>`;
        }

        const isLiveCardClass = (prog.active_code && !isNonStage) ? 'judge-event-card--live' : '';
        const progressFillCompleteClass = isComplete ? 'judge-event-progress-fill--complete' : '';

        const stdMin = prog.std_time_minutes || 5;
        const graceMin = prog.grace_time_minutes !== undefined ? prog.grace_time_minutes : 1;
        const timingText = isNonStage ? `${stdMin} min` : `${stdMin}+${graceMin} min`;

        const sDateStr = prog.schedule_date || '';
        const sTimeStr = prog.schedule_time && typeof window.formatMinutesTo12H === 'function' && typeof window.timeToMinutes === 'function' ? window.formatMinutesTo12H(window.timeToMinutes(prog.schedule_time)) : (prog.schedule_time || '');
        const sFullStr = [sDateStr, sTimeStr].filter(Boolean).join(' • ');

        grid.innerHTML += `
            <div class="judge-event-card ${isLiveCardClass}" onclick="openProgrammeDesk('${prog.id}')">
                <div>
                    <div class="judge-event-card__top">
                        <div class="flex items-c gap-2 flex-wrap">
                            <span class="judge-event-code-badge">${prog.code ? 'LOT ' + escapeHtml(prog.code) : 'EVENT'}</span>
                            <span class="badge ${secBadgeClass} fs-11 font-700">${escapeHtml(sec)}</span>
                            ${typeBadge}
                        </div>
                        <div>${statusBadge}</div>
                    </div>

                    <h3 class="judge-event-title" dir="auto"><bdi dir="auto">${escapeHtml(prog.name)}</bdi></h3>

                    <div class="judge-event-meta-row">
                        <span class="judge-event-meta-chip"><i class="fas fa-map-marker-alt text-amber"></i> ${escapeHtml(prog.venue || 'Main Stage')}</span>
                        ${sFullStr ? `<span class="judge-event-meta-chip" style="color:#0284c7; background:rgba(14,165,233,0.1);"><i class="fas fa-calendar-alt text-blue"></i> ${escapeHtml(sFullStr)}</span>` : ''}
                        <span class="judge-event-meta-chip"><i class="fas fa-stopwatch text-blue"></i> ${timingText}</span>
                        <span class="judge-event-meta-chip"><i class="fas fa-users text-violet"></i> ${totalActive} ${isGroupProg ? (totalActive === 1 ? 'Team' : 'Teams') : (totalActive === 1 ? 'Candidate' : 'Candidates')}</span>
                    </div>
                </div>

                <div>
                    <div class="judge-event-progress-wrap">
                        <div class="judge-event-progress-header">
                            <span class="font-600 text-muted"><i class="fas fa-clipboard-check text-blue mr-1"></i> Scoring Progress</span>
                            <span class="font-700 font-mono ${isComplete ? 'text-green' : 'text-blue'}">${totalScored} / ${totalActive} (${pctComplete}%)</span>
                        </div>
                        <div class="judge-event-progress-bar">
                            <div class="judge-event-progress-fill ${progressFillCompleteClass}" style="width: ${pctComplete}%;"></div>
                        </div>
                    </div>

                    <div class="judge-event-action-bar">
                        <span>Launch Scoring Desk</span>
                        <i class="fas fa-arrow-right"></i>
                    </div>
                </div>
            </div>
        `;
    });
}

// ------------------------------------------------------------------------------
// ------------------------------------------------------------------------------
// STREAMLINED VIEW ROUTING & PROGRAMME SWITCHING
// ------------------------------------------------------------------------------
function switchJudgeTab(tabKey) {
    let norm = (tabKey || 'events').toLowerCase();
    if (norm === 'dashboard') norm = 'events';
    else if (norm === 'clock' || norm === 'timer') norm = 'scoring';
    else if (norm === 'desk' || norm === 'candidates') norm = 'scoring';
    else if (norm === 'chat') norm = 'comms';

    // If attempting to open a programme-specific tab without a selected programme,
    // pick the first deployed assigned programme
    if (['timer', 'scoring', 'standings'].includes(norm)) {
        if (!currentProgram && jPrograms && jPrograms.length > 0) {
            currentProgram = jPrograms[0];
            syncJudgeIdentityUI(currentProgram);
        }
        if (!currentProgram) {
            showToast("No assigned programmes found. Please select an event first.", "info");
            norm = 'events';
        }
    }

    activeJudgeTab = norm;
    window.activeJudgeTab = norm;
    currentView = (norm === 'events' ? 'dashboard' : 'desk');

    // Tab View Containers (Timer & Scoring unified into Evaluation Desk)
    const tabMap = {
        'events': 'judgeView_programmes',
        'scoring': 'judgeView_scoring',
        'guide': 'judgeView_guide',
        'standings': 'judgeView_standings',
        'comms': 'judgeView_comms'
    };

    // Toggle Tab Containers
    Object.keys(tabMap).forEach(k => {
        const el = document.getElementById(tabMap[k]);
        if (el) {
            if (k === norm) {
                el.classList.remove('hidden');
                el.classList.add('is-active');
            } else {
                el.classList.add('hidden');
                el.classList.remove('is-active');
            }
        }
    });

    // Backward-compat dual-view toggles
    const dashView = document.getElementById('judgeDashboardView');
    const deskView = document.getElementById('judgeDeskView');
    if (dashView && norm === 'events') dashView.classList.remove('hidden');
    if (deskView && norm === 'scoring') deskView.classList.remove('hidden');

    // Update Floating Dock Tabs (4 unified tabs)
    document.querySelectorAll('.judge-dock-tab').forEach(tabBtn => {
        const tKey = tabBtn.getAttribute('data-tab');
        if (tKey === norm) {
            tabBtn.classList.add('is-active', 'active');
        } else {
            tabBtn.classList.remove('is-active', 'active');
        }
    });

    // Topbar Crumb & Tabs Bar
    const topbarNav = document.getElementById('topbarDeskNav');
    const topbarProgTitle = document.getElementById('topbarProgTitle');
    const progTabsContainer = document.getElementById('judgeDeskProgTabsContainer');

    if (norm === 'events') {
        if (topbarNav) topbarNav.classList.add('hidden');
        if (progTabsContainer) progTabsContainer.style.display = 'none';
        renderProgrammesDashboard();
    } else {
        if (topbarNav) topbarNav.classList.remove('hidden');
        if (topbarProgTitle && currentProgram) topbarProgTitle.innerText = currentProgram.name;
        renderProgramTabs();

        if (norm === 'timer' || norm === 'scoring') {
            if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.init === 'function') {
                window.JudgeAnalogTimer.init();
            }
            renderJudgeScoringView();
            updateTimerDisplay();

            if (tabKey === 'timer' || tabKey === 'clock') {
                setTimeout(() => {
                    const timerEl = document.getElementById('judgeTimerCardContainer');
                    if (timerEl) timerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
            } else if (tabKey === 'candidates' || tabKey === 'desk') {
                setTimeout(() => {
                    const candEl = document.querySelector('.judge-evaluation-card');
                    if (candEl) candEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 60);
            }
        } else if (norm === 'guide' || norm === 'rulebook') {
            renderEventGuideView();
        } else if (norm === 'standings') {
            renderStandingsTabView();
        } else if (norm === 'comms') {
            renderJudgeChatSpace();
        }
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.switchJudgeTab = switchJudgeTab;
window.getActiveJudgeTab = () => activeJudgeTab;
window.getCurrentProgram = () => currentProgram;
window.setCurrentProgram = (p) => { currentProgram = p; };

function renderProgramTabs() {
    const container = document.getElementById('judgeDeskProgTabsContainer');
    if (!container) return;

    if (!jPrograms || jPrograms.length <= 1) {
        container.innerHTML = '';
        container.style.display = 'none';
        return;
    }

    container.style.display = 'flex';
    let html = `
        <button type="button" class="judge-prog-pill judge-prog-pill--all" onclick="backToDashboard()" title="Back to All Events">
            <i class="fas fa-arrow-left"></i> All Events
        </button>
    `;

    jPrograms.forEach(prog => {
        const isActive = (currentProgram && currentProgram.id === prog.id);
        const isLive = !!prog.active_code;
        const activeCandidates = getGroupedProgramCandidates(prog, true);
        const scoredCandidates = activeCandidates.filter(r => !!getCandidateScoreObj(r, prog, judgeKey));

        const countText = `${scoredCandidates.length}/${activeCandidates.length}`;
        const activeClass = isActive ? 'active' : '';
        const liveDot = isLive ? '<span class="judge-prog-pill__live-dot" title="Candidate on stage"></span>' : '';
        const lockIcon = prog.locked ? '<i class="fas fa-lock text-danger ml-1" style="font-size:10px;"></i>' : '';
        const isProgFinalized = isProgramFinalizedForJudge(prog.id, judgeKey);
        const subIcon = isProgFinalized ? '<i class="fas fa-stamp text-green ml-1" style="font-size:11px;" title="Officially Submitted & Finalized"></i>' : '';

        html += `
            <button type="button" class="judge-prog-pill ${activeClass}" onclick="openProgrammeDesk('${prog.id}')" title="${escapeHtml(prog.name)}">
                ${liveDot}
                <span class="judge-prog-pill__name" dir="auto"><bdi dir="auto">${escapeHtml(prog.name)}</bdi></span>
                ${lockIcon}
                ${subIcon}
                <span class="judge-prog-pill__count">${countText}</span>
            </button>
        `;
    });

    container.innerHTML = html;
}
window.renderProgramTabs = renderProgramTabs;

function openProgrammeDesk(programId) {
    currentProgram = jPrograms.find(p => p.id === programId);
    if (!currentProgram || !isJudgeAssignedToProgram(currentProgram, judgeKey)) {
        currentProgram = null;
        showToast("This programme is not assigned to your evaluator seat.", "warning");
        backToDashboard();
        return;
    }

    // Synchronize official admin-assigned evaluator identity for this programme
    syncJudgeIdentityUI(currentProgram);

    // Update table header title
    const tableHeaderTitle = document.getElementById('tableHeaderProgTitle');
    if (tableHeaderTitle) {
        tableHeaderTitle.innerHTML = `<i class="fas fa-clipboard-check text-blue mr-1"></i> ${escapeHtml(currentProgram.name)}`;
    }

    lastBellPhase = null;
    switchJudgeTab('scoring');
}
window.openProgrammeDesk = openProgrammeDesk;

function backToDashboard() {
    switchJudgeTab('events');
}
window.backToDashboard = backToDashboard;

// ------------------------------------------------------------------------------
// EVENT GUIDE & OFFICIAL RULEBOOK VIEW (EXECUTIVE VIP BRIEFING)
// ------------------------------------------------------------------------------
function toGuideTitleCase(str) {
    if (!str) return '';
    return str.replace(/\b[a-zA-Z]+/g, txt => {
        const lower = txt.toLowerCase();
        if (['and', 'or', 'of', 'in', 'on', 'at', 'to', 'for', 'a', 'an', 'the', 'with', 'by'].includes(lower)) {
            return lower;
        }
        return txt.charAt(0).toUpperCase() + txt.slice(1).toLowerCase();
    }).replace(/^\w/, c => c.toUpperCase());
}

function getGuideCriteriaMeta(name) {
    const n = (name || '').toLowerCase();
    if (n.includes('lang') || n.includes('dict') || n.includes('pronun') || n.includes('tajweed') || n.includes('makharij') || n.includes('gramm') || n.includes('vocab')) {
        return {
            icon: 'fa-language',
            bg: 'rgba(59, 130, 246, 0.12)',
            color: 'var(--blue)',
            barGrad: 'linear-gradient(90deg, #3b82f6, #60a5fa)',
            guideline: 'Linguistic purity, articulation, grammatical accuracy, and vocabulary precision.'
        };
    }
    if (n.includes('present') || n.includes('deliver') || n.includes('stage') || n.includes('express') || n.includes('manner') || n.includes('body')) {
        return {
            icon: 'fa-chalkboard-user',
            bg: 'rgba(99, 102, 241, 0.12)',
            color: '#818cf8',
            barGrad: 'linear-gradient(90deg, #6366f1, #a5b4fc)',
            guideline: 'Stage presence, physical posture, communicative conviction, and audience poise.'
        };
    }
    if (n.includes('topic') || n.includes('cover') || n.includes('content') || n.includes('substance') || n.includes('relevan') || n.includes('research')) {
        return {
            icon: 'fa-book-bookmark',
            bg: 'rgba(245, 158, 11, 0.12)',
            color: 'var(--vip-gold)',
            barGrad: 'linear-gradient(90deg, #f59e0b, #fbbf24)',
            guideline: 'Depth of analytical insight, thematic adherence, factual integrity, and scope.'
        };
    }
    if (n.includes('writ') || n.includes('style') || n.includes('composit') || n.includes('structur') || n.includes('flow')) {
        return {
            icon: 'fa-pen-nib',
            bg: 'rgba(16, 185, 129, 0.12)',
            color: 'var(--vip-emerald)',
            barGrad: 'linear-gradient(90deg, #10b981, #34d399)',
            guideline: 'Structural coherence, rhetorical elegance, academic discipline, and stylistic grace.'
        };
    }
    if (n.includes('question') || n.includes('answer') || n.includes('viva') || n.includes('q&a') || n.includes('interact') || n.includes('precis')) {
        return {
            icon: 'fa-comments',
            bg: 'rgba(20, 184, 166, 0.12)',
            color: '#2dd4bf',
            barGrad: 'linear-gradient(90deg, #14b8a6, #5eead4)',
            guideline: 'Promptness of intellect, factual depth, handling of cross-examination, and clarity.'
        };
    }
    if (n.includes('voice') || n.includes('melod') || n.includes('rhythm') || n.includes('pitch') || n.includes('tune') || n.includes('harm') || n.includes('tala') || n.includes('song')) {
        return {
            icon: 'fa-music',
            bg: 'rgba(168, 85, 247, 0.12)',
            color: '#c084fc',
            barGrad: 'linear-gradient(90deg, #a855f7, #d8b4fe)',
            guideline: 'Tonal quality, pitch precision, breath control, rhythm, and acoustic modulation.'
        };
    }
    if (n.includes('creat') || n.includes('origin') || n.includes('art') || n.includes('act') || n.includes('dram')) {
        return {
            icon: 'fa-palette',
            bg: 'rgba(244, 63, 94, 0.12)',
            color: '#fb7185',
            barGrad: 'linear-gradient(90deg, #f43f5e, #fda4af)',
            guideline: 'Originality of thought, aesthetic ingenuity, innovation, and creative execution.'
        };
    }
    if (n.includes('time') || n.includes('pacing') || n.includes('punctual')) {
        return {
            icon: 'fa-stopwatch',
            bg: 'rgba(245, 158, 11, 0.12)',
            color: 'var(--vip-gold)',
            barGrad: 'linear-gradient(90deg, #f59e0b, #fbbf24)',
            guideline: 'Adherence to allotted timeframe, pacing tempo, and structured time management.'
        };
    }
    return {
        icon: 'fa-award',
        bg: 'rgba(59, 130, 246, 0.12)',
        color: 'var(--blue)',
        barGrad: 'linear-gradient(90deg, #3b82f6, #60a5fa)',
        guideline: 'Evaluated on precision, technical mastery, and adherence to performance standards.'
    };
}

function renderEventGuideView() {
    const emptyState = document.getElementById('guideEmptyState');
    const contentWrap = document.getElementById('guideContentWrapper');
    const titleEl = document.getElementById('guideProgTitle');
    const venueBadge = document.getElementById('guideVenueBadge');
    const codeBadge = document.getElementById('guideCodeBadge');
    const metaEl = document.getElementById('guideProgMeta');

    if (!currentProgram) {
        if (emptyState) emptyState.classList.remove('hidden');
        if (contentWrap) contentWrap.classList.add('hidden');
        if (titleEl) titleEl.innerHTML = `<i class="fas fa-book-open text-blue mr-1"></i> Event Guide &amp; Criteria`;
        if (venueBadge) venueBadge.innerText = 'NO SELECTION';
        if (codeBadge) codeBadge.innerText = 'SELECT EVENT';
        if (metaEl) metaEl.innerText = 'Select a programme from your assigned list to view rubrics';
        return;
    }

    if (emptyState) emptyState.classList.add('hidden');
    if (contentWrap) contentWrap.classList.remove('hidden');

    const progName = currentProgram.name || 'Untitled Programme';
    const progCode = currentProgram.code || 'EVENT';
    const progSec = currentProgram.section || 'General';
    const progVenue = currentProgram.venue || 'Main Stage';

    const limits = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getLimits === 'function')
        ? TimerEngine.getLimits(currentProgram.timer_state, currentProgram)
        : {
            stdMin: (currentProgram.std_time_minutes !== undefined && currentProgram.std_time_minutes !== null && currentProgram.std_time_minutes !== '') ? Number(currentProgram.std_time_minutes) : 5,
            graceMin: (currentProgram.grace_time_minutes !== undefined && currentProgram.grace_time_minutes !== null && currentProgram.grace_time_minutes !== '') ? Number(currentProgram.grace_time_minutes) : 1
        };
    const stdMin = limits.stdMin;
    const graceMin = limits.graceMin;

    if (titleEl) titleEl.innerHTML = `<i class="fas fa-book-open text-blue mr-1"></i> ${escapeHtml(progName)}`;
    if (venueBadge) venueBadge.innerText = (progVenue).toUpperCase();
    if (codeBadge) codeBadge.innerText = progCode;
    if (metaEl) metaEl.innerText = `${progSec} Section · ${progVenue} · Scale: ${getActiveScale()} Pts · Standard: ${stdMin}m (+${graceMin}m grace)`;

    // 1. Topic & Guidelines Parsing
    const topicContainer = document.getElementById('guideTopicBody') || document.getElementById('guideTopicContent');
    const rawTopic = currentProgram.topic || currentProgram.topics || currentProgram.syllabus || currentProgram.prompt || '';
    let rawDesc = currentProgram.description || currentProgram.guidelines || currentProgram.rules || '';
    
    let method = currentProgram.competition_method || currentProgram.competition_format || '';
    let cleanDesc = rawDesc;
    let topicList = [];

    if (cleanDesc.includes('|')) {
        const segments = cleanDesc.split('|').map(s => s.trim());
        const remainingSegments = [];
        for (const seg of segments) {
            if (/^(?:Method|Format|Structure)\s*:\s*/i.test(seg)) {
                if (!method) {
                    method = seg.replace(/^(?:Method|Format|Structure)\s*:\s*/i, '').trim();
                }
            } else if (/^Topics?\s*:\s*/i.test(seg)) {
                if (!rawTopic) {
                    const extracted = seg.replace(/^Topics?\s*:\s*/i, '').trim();
                    if (extracted) {
                        topicList = extracted.split(/[;\n]/).map(t => t.trim()).filter(Boolean);
                    }
                }
            } else {
                remainingSegments.push(seg);
            }
        }
        cleanDesc = remainingSegments.join(' · ').trim();
    } else {
        const methodMatch = cleanDesc.match(/^(?:Method|Format|Competition Format|Structure)\s*:\s*([^|\n]+)/i);
        if (methodMatch) {
            if (!method) method = methodMatch[1].trim();
            cleanDesc = cleanDesc.replace(/^(?:Method|Format|Competition Format|Structure)\s*:\s*[^|\n]+[|\n]?\s*/i, '').trim();
        }
        cleanDesc = cleanDesc.replace(/Topics?\s*:\s*.*$/i, '').trim();
        cleanDesc = cleanDesc.replace(/^[\s|;,-]+|[\s|;,-]+$/g, '').trim();
    }

    if (topicList.length === 0 && rawTopic && typeof rawTopic === 'string') {
        topicList = rawTopic.split(/[;\n]/).map(t => t.trim()).filter(t => t.length > 0);
    }

    // Preserve compatibility with older anchors if queried
    const topicTitleEl = document.getElementById('guideTopicTitle');
    const topicDescEl = document.getElementById('guideTopicDesc');
    if (topicTitleEl) topicTitleEl.innerText = rawTopic ? String(rawTopic).trim() : `${progName} — Competition Syllabus`;
    if (topicDescEl) topicDescEl.innerText = cleanDesc || 'Official syllabus guidelines for this competition.';

    let topicsHtml = '';
    if (method) {
        topicsHtml += `
            <div class="guide-method-banner mb-3">
                <div class="guide-method-pill"><i class="fas fa-layer-group"></i> FORMAT</div>
                <div class="guide-method-text">${escapeHtml(method)}</div>
            </div>
        `;
    }

    if (topicList.length > 1) {
        topicsHtml += `
            <div class="guide-topics-grid ${cleanDesc ? 'mb-3' : ''}">
                ${topicList.map((t, idx) => `
                    <div class="guide-topic-pill-card">
                        <span class="guide-topic-num">${String(idx + 1).padStart(2, '0')}</span>
                        <span class="guide-topic-name">${escapeHtml(t)}</span>
                    </div>
                `).join('')}
            </div>
        `;
    } else if (topicList.length === 1) {
        topicsHtml += `
            <div class="guide-single-topic-card ${cleanDesc ? 'mb-3' : ''}">
                <i class="fas fa-quote-left guide-topic-quote-icon"></i>
                <div class="guide-single-topic-text">${escapeHtml(topicList[0])}</div>
            </div>
        `;
    }

    if (cleanDesc) {
        topicsHtml += `
            <div class="guide-desc-callout">
                <i class="fas fa-circle-info text-blue mr-2"></i>
                <span>${escapeHtml(cleanDesc)}</span>
            </div>
        `;
    } else if (topicList.length === 0 && !method) {
        topicsHtml += `
            <div class="guide-no-topics-note p-3 text-center text-muted fs-13">
                <i class="fas fa-circle-info mr-1 text-blue"></i> Official performance syllabus. Evaluate participant performance based on criteria below.
            </div>
        `;
    }

    if (topicContainer) {
        topicContainer.innerHTML = topicsHtml;
    }

    // 2. Criteria Breakdown
    const criteriaContainer = document.getElementById('guideCriteriaList');
    const totalBadge = document.getElementById('guideCriteriaTotalBadge');
    const criteria = getProgramCriteriaList(currentProgram);

    let sumMax = 0;
    criteria.forEach(c => { sumMax += (c.max || 0); });
    const scale = getActiveScale();
    if (totalBadge) totalBadge.innerText = `Scale: ${scale} Pts (${criteria.length} Criteria)`;

    if (criteriaContainer) {
        criteriaContainer.innerHTML = criteria.map(c => {
            const pct = sumMax > 0 ? Math.round((c.max / sumMax) * 100) : 0;
            const title = toGuideTitleCase(c.name);
            const meta = getGuideCriteriaMeta(c.name);
            return `
                <div class="guide-criterion-item">
                    <div>
                        <div class="guide-criterion-header">
                            <div class="guide-criterion-title-wrap">
                                <div class="guide-criterion-icon-bubble" style="background:${meta.bg}; color:${meta.color};">
                                    <i class="fas ${meta.icon}"></i>
                                </div>
                                <div class="guide-criterion-name" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
                            </div>
                            <div class="guide-criterion-badges">
                                <span class="guide-criterion-max">${c.max} Pts</span>
                                <span class="guide-criterion-pct">${pct}%</span>
                            </div>
                        </div>
                        <div class="guide-criterion-bar-wrap">
                            <div class="guide-criterion-bar" style="width:${pct}%; background:${meta.barGrad};"></div>
                        </div>
                    </div>
                    <div class="guide-criterion-desc">${escapeHtml(meta.guideline)}</div>
                </div>
            `;
        }).join('');
    }

    // 3. Dynamic Rules & Adjudication Specifications
    const rulesContainer = document.getElementById('guideRulesGrid');
    if (rulesContainer) {
        rulesContainer.innerHTML = `
            <!-- Spec 1: Timing -->
            <div class="guide-spec-tile">
                <div class="guide-spec-icon-box bg-amber-soft text-amber">
                    <i class="fas fa-stopwatch"></i>
                </div>
                <div class="guide-spec-content">
                    <div class="guide-spec-label">Time Constraints</div>
                    <div class="guide-spec-val" id="guideRuleTimeText">${stdMin} Min + ${graceMin} Min Grace</div>
                    <div class="guide-spec-sub">Warning bell 30s before grace expiry</div>
                </div>
            </div>

            <!-- Spec 2: Grading Scale -->
            <div class="guide-spec-tile">
                <div class="guide-spec-icon-box bg-blue-soft text-blue">
                    <i class="fas fa-calculator"></i>
                </div>
                <div class="guide-spec-content">
                    <div class="guide-spec-label">Grading Scale</div>
                    <div class="guide-spec-val" id="guideRuleScaleText">${scale}.0 Pts Standardized</div>
                    <div class="guide-spec-sub">Auto-computed across weighted criteria</div>
                </div>
            </div>

            <!-- Spec 3: Blind Adjudication -->
            <div class="guide-spec-tile">
                <div class="guide-spec-icon-box bg-emerald-soft text-emerald">
                    <i class="fas fa-user-secret"></i>
                </div>
                <div class="guide-spec-content">
                    <div class="guide-spec-label">Evaluation Protocol</div>
                    <div class="guide-spec-val">Blind Lot Adjudication</div>
                    <div class="guide-spec-sub">Participant identity confidential</div>
                </div>
            </div>

            <!-- Spec 4: Overdue Deductions -->
            <div class="guide-spec-tile">
                <div class="guide-spec-icon-box bg-coral-soft text-coral">
                    <i class="fas fa-triangle-exclamation"></i>
                </div>
                <div class="guide-spec-content">
                    <div class="guide-spec-label">Overrun Penalty</div>
                    <div class="guide-spec-val">-0.5 Pts / Overrun Min</div>
                    <div class="guide-spec-sub">Recommended penalty post grace</div>
                </div>
            </div>
        `;
    }
}
window.renderEventGuideView = renderEventGuideView;

function renderStandingsTabView() {
    if (!currentProgram) return;

    // Header info
    const titleEl = document.getElementById('standingsProgTitle');
    const metaEl = document.getElementById('standingsProgMeta');
    if (titleEl) titleEl.innerText = currentProgram.name;
    if (metaEl) {
        const sec = currentProgram.section || 'General';
        const vnu = currentProgram.venue || 'Main Stage';
        const cod = currentProgram.code || 'EVENT';
        metaEl.innerText = `${sec} Section · ${vnu} · ${cod}`;
    }

    const isGroupProg = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(currentProgram) : false;
    const evaluable = getGroupedProgramCandidates(currentProgram, true);
    const myScored = [];

    evaluable.forEach(reg => {
        const mem = reg._isGroupLot 
            ? { name: reg._teamName || reg._combinedNames, chest_number: reg._combinedChestNos, team_name: reg._teamName } 
            : (jMembers.find(m => m.id === reg.member_id) || {});
        const scoreObj = getCandidateScoreObj(reg, currentProgram, judgeKey);
        if (scoreObj && scoreObj.score_val !== undefined && scoreObj.score_val !== null && scoreObj.score_val !== '') {
            myScored.push({
                reg,
                mem,
                score_val: parseFloat(scoreObj.score_val),
                criteria_scores: scoreObj.criteria_scores || {},
                duration_used: reg.duration_used || '—'
            });
        }
    });

    // Sort descending by score_val
    myScored.sort((a, b) => b.score_val - a.score_val);

    const podiumStrip = document.getElementById('podiumSummaryStrip');
    const tbody = document.getElementById('judgeStandingsTableBody');
    const tieAlert = document.getElementById('judgeStandingsTieAlert');
    const tieMsg = document.getElementById('judgeStandingsTieMessage');
    const countBadge = document.getElementById('judgeStandingsCountBadge');

    if (countBadge) {
        countBadge.innerText = `${myScored.length} of ${evaluable.length} Evaluated`;
    }

    if (myScored.length === 0) {
        if (podiumStrip) {
            podiumStrip.innerHTML = `
                <div class="card p-6 text-center text-muted" style="grid-column: 1/-1;">
                    <i class="fas fa-trophy mb-2" style="font-size:32px; opacity:0.35;"></i>
                    <div class="font-700 fs-16 text-0 mb-1">No Evaluated Candidates Yet</div>
                    <div class="fs-13">Enter marks on the Evaluation Desk tab to see live standings and podium winners.</div>
                </div>
            `;
        }
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted p-6">No candidates evaluated yet for this programme.</td></tr>`;
        }
        if (tieAlert) tieAlert.classList.add('hidden');
        return;
    }

    // Check for ties
    const scoreCounts = {};
    myScored.forEach(c => {
        const s = c.score_val.toFixed(1);
        scoreCounts[s] = (scoreCounts[s] || 0) + 1;
    });
    const tiedScores = Object.keys(scoreCounts).filter(k => scoreCounts[k] > 1);

    if (tiedScores.length > 0 && tieAlert && tieMsg) {
        tieAlert.classList.remove('hidden');
        tieMsg.innerText = `Tie detected on mark(s): ${tiedScores.join(', ')}. Multiple candidates share the same score.`;
    } else if (tieAlert) {
        tieAlert.classList.add('hidden');
    }

    // Render Podium Summary Cards (Top 3)
    const reqLot = isProgramRequiresLot(currentProgram);
    const effectiveMode = getEffectiveBlindMode(currentProgram);

    function formatPodiumCandidate(scoredItem) {
        if (!scoredItem) return { name: '', subMeta: '' };
        const reg = scoredItem.reg || {};
        const mem = scoredItem.mem || {};
        const isGrp = !!reg._isGroupLot;

        if (effectiveMode === 'full') {
            return {
                name: `Lot ${escapeHtml(reg.lot_code || '-')}`,
                subMeta: `Anonymous Lot Adjudication`
            };
        } else if (effectiveMode === 'chest_only') {
            const chestDisplay = isGrp ? (reg._combinedChestNos || '-') : (mem.chest_number || '-');
            return {
                name: `Chest #${escapeHtml(chestDisplay)}`,
                subMeta: (reqLot && reg.lot_code) ? `Lot <b>${escapeHtml(reg.lot_code)}</b>${isGrp ? ' (Group Team)' : ''}` : `Adjudication`
            };
        } else if (effectiveMode === 'name_only') {
            const nameDisplay = isGrp ? (reg._teamName || reg._combinedNames || 'Group Team') : (mem.name || 'Candidate');
            const sub = isGrp && reg._combinedNames ? escapeHtml(reg._combinedNames) : ((reqLot && reg.lot_code) ? `Lot <b>${escapeHtml(reg.lot_code)}</b>` : 'Adjudication');
            return {
                name: escapeHtml(nameDisplay),
                subMeta: sub
            };
        } else {
            const nameDisplay = isGrp ? (reg._teamName || 'Group Team') : (mem.name || 'Candidate');
            const chestDisplay = isGrp ? (reg._combinedChestNos || '-') : (mem.chest_number || '-');
            const teamSub = isGrp ? (reg._combinedNames ? ` · ${escapeHtml(reg._combinedNames)}` : '') : (mem.team_name ? ` · ${escapeHtml(mem.team_name)}` : '');
            return {
                name: escapeHtml(nameDisplay),
                subMeta: reqLot
                    ? `Lot <b>${escapeHtml(reg.lot_code || '-')}</b> · Chest <b>#${escapeHtml(chestDisplay)}</b>${teamSub}`
                    : `Chest <b>#${escapeHtml(chestDisplay)}</b>${teamSub}`
            };
        }
    }

    if (podiumStrip) {
        const activeScale = getActiveScale();
        let podiumHtml = '';
        const podiumTiers = [
            { rankName: '1st Place · Champion', cls: 'gold', medal: '🥇' },
            { rankName: '2nd Place · Runner Up', cls: 'silver', medal: '🥈' },
            { rankName: '3rd Place', cls: 'bronze', medal: '🥉' }
        ];

        podiumTiers.forEach((tier, idx) => {
            if (myScored.length > idx) {
                const item = myScored[idx];
                const pod = formatPodiumCandidate(item);
                podiumHtml += `
                    <div class="judge-podium-card judge-podium-card--${tier.cls} podium-card">
                        <div class="judge-podium-medal judge-podium-medal--${tier.cls}">${tier.medal}</div>
                        <div class="judge-podium-rank">${tier.rankName}</div>
                        <div class="judge-podium-candidate">${pod.name}</div>
                        <div class="text-xs text-muted mb-2">${pod.subMeta}</div>
                        <div class="judge-podium-score font-mono">${item.score_val.toFixed(1)} <span class="fs-12 text-muted">/${activeScale}</span></div>
                    </div>
                `;
            }
        });

        podiumStrip.innerHTML = podiumHtml;
    }

    // Dynamically update Standings Table Header to match active mode
    const standingsThead = document.getElementById('judgeStandingsTableHeader');
    if (standingsThead) {
        if (effectiveMode === 'full') {
            standingsThead.innerHTML = `
                <tr>
                    <th style="width: 70px; text-align: center;">Rank</th>
                    <th style="width: 80px; text-align: center;" id="judgeStandingsLotHeader">Lot Code</th>
                    <th>Criteria Breakdown</th>
                    <th style="width: 110px; text-align: center;">Stage Duration</th>
                    <th style="width: 120px; text-align: center;">My Total Score</th>
                </tr>
            `;
        } else if (effectiveMode === 'chest_only') {
            standingsThead.innerHTML = `
                <tr>
                    <th style="width: 70px; text-align: center;">Rank</th>
                    ${reqLot ? '<th style="width: 80px; text-align: center;" id="judgeStandingsLotHeader">Lot</th>' : ''}
                    <th style="width: 90px; text-align: center;">Chest No</th>
                    <th>Criteria Breakdown</th>
                    <th style="width: 110px; text-align: center;">Stage Duration</th>
                    <th style="width: 120px; text-align: center;">My Total Score</th>
                </tr>
            `;
        } else if (effectiveMode === 'name_only') {
            standingsThead.innerHTML = `
                <tr>
                    <th style="width: 70px; text-align: center;">Rank</th>
                    ${reqLot ? '<th style="width: 80px; text-align: center;" id="judgeStandingsLotHeader">Lot</th>' : ''}
                    <th style="min-width: 140px;">Candidate Name</th>
                    <th>Criteria Breakdown</th>
                    <th style="width: 110px; text-align: center;">Stage Duration</th>
                    <th style="width: 120px; text-align: center;">My Total Score</th>
                </tr>
            `;
        } else {
            standingsThead.innerHTML = `
                <tr>
                    <th style="width: 70px; text-align: center;">Rank</th>
                    ${reqLot ? '<th style="width: 80px; text-align: center;" id="judgeStandingsLotHeader">Lot</th>' : ''}
                    <th style="width: 90px; text-align: center;" class="candidate-secret-col candidate-chest-col">Chest No</th>
                    <th class="candidate-secret-col candidate-name-col" style="min-width: 140px;">Candidate Name</th>
                    <th>Criteria Breakdown</th>
                    <th style="width: 110px; text-align: center;">Stage Duration</th>
                    <th style="width: 120px; text-align: center;">My Total Score</th>
                </tr>
            `;
        }
    }

    // Render Table Rows
    if (tbody) {
        let currentRank = 1;
        let rowsHtml = '';

        myScored.forEach((item, idx) => {
            if (idx > 0 && item.score_val < myScored[idx - 1].score_val) {
                currentRank = idx + 1;
            }

            let rankBadge = `<span class="badge badge-neutral fs-11">${currentRank}</span>`;
            if (currentRank === 1) rankBadge = '<span class="badge badge-amber font-700">🥇 1st</span>';
            else if (currentRank === 2) rankBadge = '<span class="badge badge-blue font-700">🥈 2nd</span>';
            else if (currentRank === 3) rankBadge = '<span class="badge badge-violet font-700">🥉 3rd</span>';

            const isTied = tiedScores.includes(item.score_val.toFixed(1));
            const rowStyle = isTied ? 'background: rgba(245, 158, 11, 0.08);' : '';

            // Criteria pills
            const critPills = Object.entries(item.criteria_scores)
                .filter(([k]) => k !== '_remarks')
                .map(([k, v]) => `<span class="badge badge-neutral fs-11">${escapeHtml(k)}: <b>${v}</b></span>`)
                .join(' ');

            let identityColsHtml = '';
            const isGrp = !!item.reg._isGroupLot;
            const chestDisplay = isGrp ? (item.reg._combinedChestNos || '-') : (item.mem.chest_number || '-');
            const nameDisplay = isGrp ? (item.reg._teamName || item.reg._combinedNames || 'Group Team') : (item.mem.name || 'Candidate');
            const teamDisplay = isGrp ? (item.reg._combinedNames || '') : (item.mem.team_name || '');

            if (effectiveMode === 'full') {
                identityColsHtml = `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>`;
            } else if (effectiveMode === 'chest_only') {
                const lotCell = reqLot ? `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>` : '';
                const chestCell = `<td style="text-align:center;"><span class="font-mono font-700 fs-12">${escapeHtml(chestDisplay)}</span></td>`;
                identityColsHtml = `${lotCell}${chestCell}`;
            } else if (effectiveMode === 'name_only') {
                const lotCell = reqLot ? `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>` : '';
                const nameCell = `<td><div class="font-600">${escapeHtml(nameDisplay)}</div>${teamDisplay ? `<div class="text-xs text-muted">${escapeHtml(teamDisplay)}</div>` : ''}</td>`;
                identityColsHtml = `${lotCell}${nameCell}`;
            } else {
                const lotCell = reqLot ? `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>` : '';
                const secretCols = `
                    <td style="text-align:center;"><span class="font-mono font-700 fs-12">${escapeHtml(chestDisplay)}</span></td>
                    <td>
                        <div class="font-600">${escapeHtml(nameDisplay)}</div>
                        ${teamDisplay ? `<div class="text-xs text-muted mt-05">${escapeHtml(teamDisplay)}</div>` : ''}
                    </td>
                `;
                identityColsHtml = `${lotCell}${secretCols}`;
            }

            rowsHtml += `
                <tr style="${rowStyle}">
                    <td style="text-align:center;">${rankBadge}</td>
                    ${identityColsHtml}
                    <td><div class="flex gap-1 wrap">${critPills || '<span class="text-muted fs-11">—</span>'}</div></td>
                    <td style="text-align:center;"><span class="badge badge-neutral font-mono fs-11">${item.duration_used || '—'}</span></td>
                    <td style="text-align:center;"><b class="font-mono fs-16 text-blue">${item.score_val.toFixed(1)}</b></td>
                </tr>
            `;
        });

        tbody.innerHTML = rowsHtml;
    }
}
window.renderStandingsTabView = renderStandingsTabView;

function toggleFullscreenConsole() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
            console.warn("Fullscreen toggle error:", err);
        });
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen().catch(err => {
                console.warn("Exit fullscreen error:", err);
            });
        }
    }
}
window.toggleFullscreenConsole = toggleFullscreenConsole;

// ------------------------------------------------------------------------------
// JUDGE ASSIGNMENT & VISIBILITY FILTER
// ------------------------------------------------------------------------------
function isJudgeAssignedToProgram(prog, key = judgeKey) {
    if (!prog || prog.status !== 'deployed') return false;

    const normKey = (key || '').trim().toUpperCase();

    // 1. If this judge has already entered any score for this programme, always allow
    if (typeof jScores !== 'undefined' && Array.isArray(jScores) && jScores.some(s => s.program_id === prog.id && s.judge_key === normKey)) {
        return true;
    }

    // 2. Check explicit assigned_judge_keys array
    if (Array.isArray(prog.assigned_judge_keys) && prog.assigned_judge_keys.length > 0) {
        if (prog.assigned_judge_keys.map(k => (k || '').trim().toUpperCase()).includes(normKey)) {
            return true;
        }
    }

    // 3. If explicit judge names are attached to the programme
    if (prog.judge_names && typeof prog.judge_names === 'object') {
        const namedKeys = Object.keys(prog.judge_names).filter(k => (prog.judge_names[k] || '').trim().length > 0);
        if (namedKeys.length > 0) {
            // If this judge key is explicitly named in the assignment list, allow
            if (namedKeys.map(k => k.trim().toUpperCase()).includes(normKey)) return true;
        }
    }

    // Extract numeric index from judgeKey: e.g. "JUDGE01" -> 1, "JUDGE02" -> 2
    const match = normKey.match(/\d+/);
    const jNum = match ? parseInt(match[0], 10) : 1;

    // Number of judges configured for this programme (default 1)
    const count = parseInt(prog.judges_count, 10) || 1;

    // Check whether this judge's seat number is within the deployed judges count
    return jNum >= 1 && jNum <= count;
}
window.isJudgeAssignedToProgram = isJudgeAssignedToProgram;

// ------------------------------------------------------------------------------
// DATA LOADING & PROGRAMME SELECTION
// ------------------------------------------------------------------------------
async function loadJudgeData(refreshDropdown = true) {
    try {
        let progs = [], regs = [], members = [], scores = [], submissions = [], teams = [];
        try {
            const memberFetchPromise = (FestDB.getMembersForJudge ? FestDB.getMembersForJudge(isBlindMode, blindModeType) : FestDB.getMembers());
            const teamsFetchPromise = (FestDB.getTeams ? FestDB.getTeams() : Promise.resolve([]));
            const modeFetchPromise = (FestDB.getScoringMode ? FestDB.getScoringMode() : Promise.resolve(null));
            [progs, regs, members, scores, submissions, teams] = await Promise.all([
                FestDB.getPrograms(),
                FestDB.getRegistrations(),
                memberFetchPromise,
                FestDB.getScores(),
                FestDB.getJudgeSubmissions(),
                teamsFetchPromise,
                modeFetchPromise
            ]);
        } catch (fetchErr) {
            console.warn("Supabase fetch failed or offline, falling back to local store:", fetchErr);
            const db = (typeof getMockDb === 'function') ? getMockDb() : {};
            progs = db.programs || [];
            regs = db.program_registrations || [];
            members = db.members || [];
            scores = db.scores || [];
            submissions = db.judge_submissions || [];
            teams = db.teams || [];
        }

        jTeams = teams || [];

        window.gAllDeployedPrograms = (progs || []).filter(p => p.status === 'deployed');

        // Only include programmes that are deployed AND assigned to this judge
        jPrograms = (progs || []).filter(p => p.status === 'deployed' && isJudgeAssignedToProgram(p, judgeKey));

        // Flexible Blind Judging Isolation: Purge forbidden candidate identity fields from browser memory
        if (!isBlindMode) {
            jMembers = (members || []).map(m => {
                const tm = (jTeams || []).find(t => String(t.id) === String(m.team_id));
                return {
                    ...m,
                    team_name: tm ? tm.name : (m.team_name || '')
                };
            });
            jRegistrations = regs || [];
        } else if (blindModeType === 'chest_only') {
            // Retain ONLY chest_number and team_id (for group matching); purge student name and team_name
            jMembers = (members || []).map(m => ({
                id: m.id,
                chest_number: m.chest_number,
                team_id: m.team_id,
                name: null,
                team_name: null
            }));
            jRegistrations = regs || [];
        } else if (blindModeType === 'name_only') {
            // Retain ONLY candidate name & team; purge chest_number
            jMembers = (members || []).map(m => {
                const tm = (jTeams || []).find(t => String(t.id) === String(m.team_id));
                return {
                    id: m.id,
                    name: m.name,
                    team_id: m.team_id,
                    chest_number: null,
                    team_name: tm ? tm.name : (m.team_name || '')
                };
            });
            jRegistrations = regs || [];
        } else {
            // Full Blind: Retain chest_number and team_id for group matching; purge names and team_name completely
            jMembers = (members || []).map(m => ({
                id: m.id,
                chest_number: m.chest_number,
                team_id: m.team_id,
                name: null,
                team_name: null
            }));
            jRegistrations = regs || [];
        }

        jScores = scores || [];
        jSubmissions = submissions || [];

        if (refreshDropdown) {
            updateJudgeProgDropdown();
        }

        // Always render dashboard cards
        renderProgrammesDashboard();

        // If currently in a programme-specific tab, refresh current programme data
        if (currentProgram) {
            const fresh = jPrograms.find(p => p.id === currentProgram.id);
            if (fresh) {
                const prevLocked = !!currentProgram.locked;
                const newLocked = !!fresh.locked;
                const lockStateChanged = (prevLocked !== newLocked);
                currentProgram = fresh;

                if (lockStateChanged) {
                    updateJudgeLockStateUI(newLocked);
                }

                // If user is actively typing in an input field, do not rebuild table to preserve focus
                const isTyping = document.activeElement && (
                    document.activeElement.classList.contains('inline-crit-input') || 
                    document.activeElement.tagName === 'INPUT' || 
                    document.activeElement.tagName === 'TEXTAREA'
                );

                if (!isTyping) {
                    if (activeJudgeTab === 'desk') {
                        renderJudgeScoringView();
                        renderProgramTabs();
                    } else if (activeJudgeTab === 'clock') {
                        syncClockTabMeta();
                        updateTimerDisplay();
                    } else if (activeJudgeTab === 'standings') {
                        renderStandingsTabView();
                    }
                }
            } else {
                // Programme is no longer deployed or is not assigned to this judge!
                currentProgram = null;
                backToDashboard();
            }
        }

    } catch (err) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            console.debug("Device offline: Using local data");
        } else {
            console.error("Judge data load error:", err);
        }
    }
}

function updateJudgeLockStateUI(isLocked) {
    const lockBanner = document.getElementById('judgeLockBanner');
    if (lockBanner) {
        if (isLocked) {
            lockBanner.classList.remove('hidden');
        } else {
            lockBanner.classList.add('hidden');
        }
    }

    document.querySelectorAll('.inline-crit-input').forEach(inp => {
        inp.disabled = !!isLocked;
        if (isLocked) {
            inp.setAttribute('title', 'Scoring locked by Admin');
        } else {
            inp.removeAttribute('title');
        }
    });

    const lockBannerText = isLocked ? "Scoring LOCKED by Admin" : "Scoring UNLOCKED by Admin";
    showToast(isLocked ? "⚠️ " + lockBannerText : "🔓 " + lockBannerText, isLocked ? "warning" : "success");
}

function updateJudgeProgDropdown() {
    // Intentionally removed: Programme navigation is handled exclusively by top pill tabs
}

function handleJudgeProgChange() {
    // Intentionally removed
}

function handleSaveJudgeName() {
    // Official judge identities are assigned by Admin and cannot be modified by judges
    console.debug("Official judge identity is controlled by Fest Administration.");
}

function normalizeCriteriaForScale(criteria, activeScale = 100) {
    if (!criteria || criteria.length === 0) {
        return [{ name: 'Performance', max: activeScale }];
    }
    const currentSum = criteria.reduce((sum, c) => sum + (parseFloat(c.max) || 0), 0);
    if (Math.abs(currentSum - activeScale) < 0.01) {
        return criteria;
    }

    if (activeScale === 100) {
        if (criteria.length === 1) {
            return [{ name: criteria[0].name, max: 100 }];
        }
        const count = criteria.length;
        if (count === 2) {
            return criteria.map(c => ({ name: c.name, max: 50 }));
        } else if (count === 4) {
            return criteria.map(c => ({ name: c.name, max: 25 }));
        } else if (count === 5) {
            return criteria.map(c => ({ name: c.name, max: 20 }));
        } else {
            const base = Math.floor(100 / count);
            const remainder = 100 - (base * count);
            return criteria.map((c, idx) => ({
                name: c.name,
                max: idx < remainder ? base + 1 : base
            }));
        }
    } else if (activeScale === 10) {
        if (criteria.length === 1) {
            return [{ name: criteria[0].name, max: 10 }];
        }
        if (currentSum > 10) {
            return criteria.map(c => ({
                name: c.name,
                max: Math.round(((c.max || 10) / currentSum) * 10 * 10) / 10
            }));
        }
    }
    return criteria;
}

function parseJudgingCriteria(criteriaStr) {
    const activeScale = getActiveScale();
    if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.parseJudgingCriteria === 'function') {
        return RulesEngine.parseJudgingCriteria(criteriaStr, activeScale);
    }
    if (!criteriaStr || !criteriaStr.trim()) {
        return [{ name: 'Performance', max: activeScale }];
    }
    const parts = criteriaStr.split(/[,;\u060C\u061B\n]+/).map(s => s.trim()).filter(Boolean);
    const criteria = [];
    parts.forEach(part => {
        const match = part.match(/^(.+?)(?:[\(:=\-]\s*(\d+(?:\.\d+)?)\s*\)?|\s+(\d+(?:\.\d+)?))$/);
        if (match) {
            const name = match[1].trim();
            const max = parseFloat(match[2] || match[3] || 10);
            if (name) criteria.push({ name, max });
        } else {
            criteria.push({ name: part.replace(/[\(\)]/g, '').trim(), max: 10 });
        }
    });
    return normalizeCriteriaForScale(criteria, activeScale);
}

function getActiveScale() {
    if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.getScoringScale === 'function') {
        return RulesEngine.getScoringScale();
    }
    const mode = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.getActiveScoringMode === 'function')
        ? RulesEngine.getActiveScoringMode()
        : localStorage.getItem('FEST_SCORING_MODE');
    return (mode === 'scale_100' || mode === 'arts_alive_composite') ? 100 : 10;
}

function resolveJudgeGradeBadge(pct, includeDesc = false) {
    const clsMap = {
        'A+': 'eval-grade--aplus',
        'A': 'eval-grade--a',
        'B+': 'eval-grade--bplus',
        'B': 'eval-grade--b',
        'C+': 'eval-grade--cplus',
        'C': 'eval-grade--c'
    };
    if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.computeGrade === 'function') {
        const g = RulesEngine.computeGrade(pct);
        if (!g || g.letter === '-') {
            return {
                text: includeDesc ? (pct > 0 ? 'Grade: Needs Improvement' : 'Grade: —') : 'Needs Work',
                cls: 'eval-grade--none'
            };
        }
        return {
            text: includeDesc ? `Grade: ${g.letter} (${g.label})` : `Grade ${g.letter}`,
            cls: clsMap[g.letter] || 'eval-grade--none'
        };
    }
    if (pct >= 90) return { text: includeDesc ? 'Grade: A+ (Outstanding)' : 'Grade A+', cls: 'eval-grade--aplus' };
    if (pct >= 80) return { text: includeDesc ? 'Grade: A (Excellent)' : 'Grade A', cls: 'eval-grade--a' };
    if (pct >= 65) return { text: includeDesc ? 'Grade: B (Good)' : 'Grade B', cls: 'eval-grade--b' };
    if (pct >= 50) return { text: includeDesc ? 'Grade: C (Fair)' : 'Grade C', cls: 'eval-grade--c' };
    return { text: includeDesc ? 'Grade: —' : 'Needs Work', cls: 'eval-grade--none' };
}

function getProgramCriteriaList(prog) {
    const activeScale = getActiveScale();
    if (!prog) return [{ name: 'Performance', max: activeScale }];
    if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.parseJudgingCriteria === 'function') {
        return RulesEngine.parseJudgingCriteria(prog, activeScale);
    }
    if (Array.isArray(prog.criteria_snapshot) && prog.criteria_snapshot.length > 0) {
        const raw = prog.criteria_snapshot.map(c => ({
            name: (c.name || '').trim(),
            max: parseFloat(c.max) || 10
        }));
        return normalizeCriteriaForScale(raw, activeScale);
    }
    const parsed = parseJudgingCriteria(prog);
    if (parsed && parsed.length > 0) {
        return parsed;
    }
    return [{ name: 'Performance', max: activeScale }];
}

// ------------------------------------------------------------------------------
// SCORING VIEW RENDERER
// ------------------------------------------------------------------------------
function renderJudgeScoringView() {
    if (!currentProgram) return;
    if (!isJudgeAssignedToProgram(currentProgram, judgeKey)) {
        currentProgram = null;
        backToDashboard();
        return;
    }

    const isJudgeFinalized = isProgramFinalizedForJudge(currentProgram.id, judgeKey);
    const isProgramLocked = !!currentProgram.locked;
    const judgeSub = getJudgeSubmission(currentProgram.id, judgeKey);

    // Admin Lock Banner
    const lockBanner = document.getElementById('judgeLockBanner');
    if (lockBanner) {
        if (isProgramLocked) {
            lockBanner.classList.remove('hidden');
        } else {
            lockBanner.classList.add('hidden');
        }
    }

    // Judge Finalized Banner
    const finalizedBanner = document.getElementById('judgeSubmissionFinalizedBanner');
    const timeBadge = document.getElementById('judgeSubmissionTimeBadge');
    if (finalizedBanner) {
        if (isJudgeFinalized) {
            finalizedBanner.classList.remove('hidden');
            if (timeBadge && judgeSub && judgeSub.submitted_at) {
                const subDate = new Date(judgeSub.submitted_at);
                timeBadge.innerHTML = `<i class="fas fa-clock"></i> ${subDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${subDate.toLocaleDateString()})`;
            }
        } else {
            finalizedBanner.classList.add('hidden');
        }
    }

    // Revision Mode Banner
    const revisionBanner = document.getElementById('judgeRevisionBanner');
    if (revisionBanner) {
        if (!isJudgeFinalized && judgeSub && judgeSub.status === 'unlocked') {
            revisionBanner.classList.remove('hidden');
        } else {
            revisionBanner.classList.add('hidden');
        }
    }

    // Send / Finalize Button & Desk Status Hint
    const sendBtn = document.getElementById('btnSendEvaluation');
    const statusHint = document.getElementById('judgeDeskStatusHint');

    if (sendBtn) {
        if (isJudgeFinalized) {
            sendBtn.disabled = true;
            sendBtn.className = 'btn btn-secondary font-700 px-4 py-2 flex items-c gap-2';
            sendBtn.innerHTML = '<i class="fas fa-stamp"></i> Submitted & Finalized';
            sendBtn.title = 'Evaluation officially finalized & committed to records';
        } else if (judgeSub && judgeSub.status === 'unlocked') {
            sendBtn.disabled = false;
            sendBtn.className = 'btn btn-success font-700 px-4 py-2 flex items-c gap-2 shadow-sm';
            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Re-Submit Evaluation';
            sendBtn.title = 'Re-submit adjusted marks & finalize';
        } else {
            sendBtn.disabled = false;
            sendBtn.className = 'btn btn-success font-700 px-4 py-2 flex items-c gap-2 shadow-sm';
            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Send Evaluation';
            sendBtn.title = 'Submit & Finalize Marks';
        }
    }

    if (statusHint) {
        if (isJudgeFinalized) {
            statusHint.innerHTML = '<span class="text-green font-600"><i class="fas fa-shield-alt"></i> Evaluation officially finalized & locked.</span>';
        } else if (judgeSub && judgeSub.status === 'unlocked') {
            statusHint.innerHTML = '<span class="text-amber font-600"><i class="fas fa-unlock-alt"></i> Reopened for revision. Click <strong>Re-Submit Evaluation</strong> when finished.</span>';
        } else {
            statusHint.innerHTML = 'Marks are saved in real time. Click <strong>Send Evaluation</strong> when done.';
        }
    }

    // Programme Meta Tags
    const tagsContainer = document.getElementById('judgeProgMetaPills');
    if (tagsContainer) {
        const sec = currentProgram.section || 'General';
        const typ = currentProgram.type || 'Stage';
        const vnu = currentProgram.venue || 'Main Stage';
        const scl = getActiveScale();
        tagsContainer.innerHTML = `
            <span class="badge badge-blue fs-11">${sec} Section</span>
            <span class="badge badge-neutral fs-11">${typ}</span>
            <span class="badge badge-neutral fs-11"><i class="fas fa-map-marker-alt"></i> ${vnu}</span>
            <span class="badge badge-violet fs-11">Scoring Scale: /${scl}</span>
        `;
    }

    // Non-Stage vs Stage visibility
    const isNonStage = currentProgram.type && (currentProgram.type.toLowerCase().includes('non') || currentProgram.type.toLowerCase().includes('off'));
    const reqLot = isProgramRequiresLot(currentProgram);

    const matrixLotTh = document.getElementById('judgeMatrixLotHeader');
    if (matrixLotTh) matrixLotTh.textContent = reqLot ? 'Lot' : 'Lot (N/A)';

    const searchInput = document.getElementById('candidateSearchInput');
    if (searchInput) {
        searchInput.placeholder = isBlindMode 
            ? (reqLot ? "Search by Lot Code..." : "Search by Chest Number...")
            : (reqLot ? "Search by Lot, Name, Chest..." : "Search by Name or Chest Number...");
    }

    const timerCard = document.getElementById('judgeTimerCardContainer');
    if (timerCard) {
        if (isNonStage) {
            timerCard.style.display = 'none';
        } else {
            timerCard.style.display = 'flex';
        }
    }

    // Venue & Limit Info
    const venueBadge = document.getElementById('judgeVenueBadge');
    if (venueBadge) {
        const stageName = (currentProgram.venue || 'Main Stage').toUpperCase();
        venueBadge.innerHTML = `<i class="fas fa-map-marker-alt text-amber mr-1"></i> ${escapeHtml(stageName)}`;
    }
    const typeBadge = document.getElementById('judgeProgTypeBadge');
    if (typeBadge) typeBadge.innerText = `${(currentProgram.type || 'Stage').toUpperCase()} EVENT`;

    const stdMin = currentProgram.std_time_minutes || 5;
    const graceMin = currentProgram.grace_time_minutes !== undefined ? currentProgram.grace_time_minutes : 1;
    const stdEl = document.getElementById('lblStdTime');
    if (stdEl) stdEl.innerText = stdMin;
    const graceEl = document.getElementById('lblGraceTime');
    if (graceEl) graceEl.innerText = graceMin;
    const modeBadge = document.getElementById('lblTimerMode');
    if (modeBadge) modeBadge.innerText = `${stdMin}+${graceMin} MIN`;

    // Render Criteria Info Banner
    const criteriaBanner = document.getElementById('judgeCriteriaBanner');
    const criteriaText = document.getElementById('judgeCriteriaListText');
    const parsedCriteria = getProgramCriteriaList(currentProgram);

    if (criteriaBanner && criteriaText) {
        if (parsedCriteria.length > 0) {
            criteriaBanner.classList.remove('hidden');
            const totalMax = parsedCriteria.reduce((sum, c) => sum + c.max, 0);
            criteriaText.innerHTML = parsedCriteria.map(c => `<span class="badge badge-violet" dir="auto" style="margin-right:4px;"><bdi dir="auto">${escapeHtml(c.name)}</bdi> (Max ${c.max})</span>`).join(' ') + 
                `<span class="badge badge-neutral" style="margin-left:6px;">Total Max: <b>${totalMax}</b></span>`;
        } else if (currentProgram.judging_criteria) {
            criteriaBanner.classList.remove('hidden');
            criteriaText.innerHTML = `<bdi dir="auto">${escapeHtml(currentProgram.judging_criteria)}</bdi>`;
        } else {
            criteriaBanner.classList.add('hidden');
        }
    }

    updateTimerDisplay();
    renderScoringTable();
}

// ------------------------------------------------------------------------------
// CANDIDATE FILTERING & SEARCH
// ------------------------------------------------------------------------------
function setCandidateFilter(filter) {
    candidateFilter = filter;
    const pills = document.querySelectorAll('#candidateFilterPills .filter-pill, #candidateFilterPills button');
    pills.forEach(p => {
        const df = (p.getAttribute('data-filter') || '').toLowerCase();
        const oc = (p.getAttribute('onclick') || '').toLowerCase();
        const matches = df === filter || oc.includes(`'${filter}'`) || oc.includes(`"${filter}"`);
        if (matches) {
            p.classList.add('active', 'is-active');
        } else {
            p.classList.remove('active', 'is-active');
        }
    });
    renderScoringTable();
}

function handleSearchCandidate(query) {
    searchQuery = (query || '').trim().toLowerCase();
    renderScoringTable();
}

function getCandidateScoreObj(candOrReg, prog = currentProgram, key = judgeKey) {
    if (!candOrReg) return null;
    const siblingRegs = (candOrReg._siblingRegs && candOrReg._siblingRegs.length > 0)
        ? candOrReg._siblingRegs
        : null;
    if (siblingRegs) {
        for (const sr of siblingRegs) {
            const hit = jScores.find(s => s.registration_id === sr.id && s.judge_key === key);
            if (hit && hit.score_val !== undefined && hit.score_val !== null && hit.score_val !== '') {
                return hit;
            }
        }
        return null;
    }
    const id = typeof candOrReg === 'string' ? candOrReg : candOrReg.id;
    const hit = jScores.find(s => s.registration_id === id && s.judge_key === key);
    return (hit && hit.score_val !== undefined && hit.score_val !== null && hit.score_val !== '') ? hit : null;
}

function getCandidateEvaluationStatus(regOrId) {
    if (typeof regOrId === 'string') {
        const grouped = currentProgram ? getGroupedProgramCandidates(currentProgram, false) : [];
        const found = grouped.find(c => c.id === regOrId || (c._siblingRegs && c._siblingRegs.some(sr => sr.id === regOrId)));
        if (found) return !!getCandidateScoreObj(found, currentProgram, judgeKey);
    }
    return !!getCandidateScoreObj(regOrId, currentProgram, judgeKey);
}

/**
 * Resolve the grouped candidate object and exact squad sibling registrations
 * for a registration ID so multi-squad entries never leak marks across sibling squads.
 */
function resolveJudgeCandidateAndSiblings(prog, regId) {
    if (!prog || !regId) return null;
    const isGroupProg = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : false;
    const groupedList = getGroupedProgramCandidates(prog, false);
    const groupedCand = groupedList.find(c => c.id === regId || (c._siblingRegs && c._siblingRegs.some(sr => sr.id === regId)));
    const rawReg = jRegistrations.find(r => r.id === regId);
    const targetReg = groupedCand || rawReg;
    if (!targetReg) return null;

    let targetRegs = [targetReg];
    if (isGroupProg && groupedCand && groupedCand._siblingRegs && groupedCand._siblingRegs.length > 0) {
        targetRegs = groupedCand._siblingRegs;
    } else if (isGroupProg && targetReg.lot_code && targetReg.lot_code.trim()) {
        const lotNorm = targetReg.lot_code.trim().toUpperCase();
        const siblings = jRegistrations.filter(r => r.program_id === prog.id && (r.lot_code || '').trim().toUpperCase() === lotNorm);
        if (siblings.length > 0) targetRegs = siblings;
    } else if (isGroupProg) {
        const maxSquads = getProgramMaxSquads(prog);
        const squadsMap = (() => {
            try { return JSON.parse(localStorage.getItem('FEST_SQUADS_MAP') || '{}'); } catch (e) { return {}; }
        })();
        const mem = (jMembers || []).find(m => String(m.id) === String(targetReg.member_id));
        if (mem && mem.team_id) {
            const targetSq = String(targetReg.squad_code || targetReg._squadCode || squadsMap[targetReg.id] || squadsMap[`${targetReg.program_id}_${targetReg.member_id}`] || '1');
            const teamMemIds = new Set(jMembers.filter(m => String(m.team_id) === String(mem.team_id)).map(m => String(m.id)));
            const siblings = jRegistrations.filter(r => {
                if (r.program_id !== prog.id || !teamMemIds.has(String(r.member_id))) return false;
                if (maxSquads <= 1) return true;
                const rSq = String(r.squad_code || r._squadCode || squadsMap[r.id] || squadsMap[`${r.program_id}_${r.member_id}`] || '1');
                return rSq === targetSq;
            });
            if (siblings.length > 0) targetRegs = siblings;
        }
    }

    const candMem = jMembers.find(m => m.id === targetReg.member_id);
    const isGrp = isGroupProg || !!targetReg._isGroupLot;
    return { targetReg, targetRegs, isGrp, candMem };
}

function formatJudgeSavedCandidateLabel(prog, targetReg, candMem, isGrp) {
    const effectiveMode = getEffectiveBlindMode(prog);
    const progReqLot = isProgramRequiresLot(prog);
    if (effectiveMode === 'full') {
        return `Lot ${targetReg.lot_code || '—'}`;
    }
    if (effectiveMode === 'chest_only') {
        const chestDisplay = isGrp ? (targetReg._combinedChestNos || (candMem ? candMem.chest_number : '—')) : (candMem ? candMem.chest_number : '—');
        return progReqLot && targetReg.lot_code
            ? `Lot ${targetReg.lot_code} (Chest #${chestDisplay || '—'})`
            : `Chest #${chestDisplay || '—'}`;
    }
    const nameDisplay = isGrp
        ? (targetReg._teamName || 'Group Team')
        : (candMem && candMem.name ? candMem.name : `Lot ${targetReg.lot_code || '—'}`);
    if (effectiveMode === 'name_only') {
        return nameDisplay;
    }
    return progReqLot && targetReg.lot_code
        ? `Lot ${targetReg.lot_code} (${nameDisplay})`
        : (isGrp ? nameDisplay : (candMem && candMem.chest_number ? `Chest #${candMem.chest_number} (${nameDisplay})` : nameDisplay));
}

function getGroupedProgramCandidates(prog = currentProgram, filterConfirmedOnly = true) {
    if (!prog) return [];
    const isGroupProg = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : false;
    const squadsMap = (() => {
        try { return JSON.parse(localStorage.getItem('FEST_SQUADS_MAP') || '{}'); } catch (e) { return {}; }
    })();

    let baseRegs = jRegistrations.filter(r => {
        if (r.program_id !== prog.id) return false;
        if (filterConfirmedOnly) return r.status === 'confirmed';
        return r.status === 'confirmed' || r.status === 'cancelled';
    });

    if (!isGroupProg) {
        return baseRegs.sort((a, b) => {
            const aCanc = (a.status === 'cancelled');
            const bCanc = (b.status === 'cancelled');
            if (aCanc && !bCanc) return 1;
            if (!aCanc && bCanc) return -1;
            return (a.lot_code || 'ZZZ').localeCompare(b.lot_code || 'ZZZ');
        });
    }

    // Consolidated grouping for Group Programmes (1 entry per Team / Squad / Lot)
    const teamMap = new Map();
    baseRegs.forEach(r => {
        const mem = (jMembers || []).find(m => String(m.id) === String(r.member_id)) || {};
        const squadCode = String(r.squad_code || r._squadCode || squadsMap[r.id] || squadsMap[`${r.program_id}_${r.member_id}`] || '1');
        let groupKey = '';
        if (r.lot_code && r.lot_code.trim()) {
            groupKey = `lot_${r.lot_code.trim().toUpperCase()}`;
        } else if (mem.team_id) {
            groupKey = `team_${String(mem.team_id)}__sq_${squadCode}`;
        } else {
            groupKey = `solo_${r.id}`;
        }

        if (!teamMap.has(groupKey)) teamMap.set(groupKey, []);
        teamMap.get(groupKey).push(r);
    });

    const grouped = [];
    teamMap.forEach((teamRegs) => {
        const repReg = teamRegs.find(r => r.status === 'confirmed') || teamRegs[0];
        const grpItem = { ...repReg };

        const siblingMems = teamRegs.map(r => (jMembers || []).find(m => String(m.id) === String(r.member_id)) || {});
        const firstMem = siblingMems[0] || {};
        const teamObj = (jTeams || []).find(t => String(t.id) === String(firstMem.team_id)) || {};
        const squadCode = String(repReg.squad_code || repReg._squadCode || squadsMap[repReg.id] || squadsMap[`${repReg.program_id}_${repReg.member_id}`] || '1');

        grpItem.squad_code = squadCode;
        grpItem._squadCode = squadCode;
        grpItem._isGroupLot = true;
        grpItem._siblingRegs = teamRegs;
        grpItem._siblingMems = siblingMems;
        grpItem._combinedChestNos = siblingMems.map(m => m.chest_number).filter(Boolean).join(', ');
        grpItem._combinedNames = siblingMems.map(m => m.name).filter(Boolean).join(', ');

        const maxSquads = getProgramMaxSquads(prog);
        const baseTeamName = teamObj.name || firstMem.team_name || 'Group Team';
        if (maxSquads > 1 || squadCode !== '1') {
            grpItem._teamName = `${baseTeamName} (Squad ${squadCode})`;
        } else {
            grpItem._teamName = baseTeamName;
        }

        const allCancelled = teamRegs.every(r => r.status === 'cancelled');
        grpItem.status = allCancelled ? 'cancelled' : 'confirmed';

        grouped.push(grpItem);
    });

    return grouped.sort((a, b) => {
        const aCanc = (a.status === 'cancelled');
        const bCanc = (b.status === 'cancelled');
        if (aCanc && !bCanc) return 1;
        if (!aCanc && bCanc) return -1;
        return (a.lot_code || 'ZZZ').localeCompare(b.lot_code || 'ZZZ');
    });
}
window.getGroupedProgramCandidates = getGroupedProgramCandidates;

function getEvaluableCandidates() {
    if (!currentProgram) return [];
    return getGroupedProgramCandidates(currentProgram, true);
}

// ------------------------------------------------------------------------------
// CANDIDATE LIST RENDERING (TABLE & CARD VIEWS)
// ------------------------------------------------------------------------------
function updateEvaluationProgressCounters() {
    if (!currentProgram) return;

    const isGroupProg = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(currentProgram) : false;
    const allCandidates = getGroupedProgramCandidates(currentProgram, false);
    const activeCandidates = allCandidates.filter(r => r.status === 'confirmed');
    const cancelledCandidates = allCandidates.filter(r => r.status === 'cancelled');

    // Count statistics
    let scoredCount = 0;
    let onStageCount = 0;

    const isProgFinalizedOrDone = !!(isProgramFinalizedForJudge(currentProgram.id, judgeKey) || currentProgram.status === 'completed' || currentProgram.status === 'finished' || currentProgram.status === 'published' || currentProgram.locked);

    activeCandidates.forEach(r => {
        if (getCandidateEvaluationStatus(r)) scoredCount++;
        if (!isProgFinalizedOrDone && currentProgram.active_code && currentProgram.active_code === r.lot_code) onStageCount++;
    });

    const pendingCount = activeCandidates.length - scoredCount;

    // Update filter badge counts
    const fAll = document.getElementById('countFilterAll');
    const fPend = document.getElementById('countFilterPending');
    const fScrd = document.getElementById('countFilterScored');
    const fStage = document.getElementById('countFilterOnStage');
    const fCanc = document.getElementById('countFilterCancelled');

    if (fAll) fAll.innerText = allCandidates.length;
    if (fPend) fPend.innerText = pendingCount;
    if (fScrd) fScrd.innerText = scoredCount;
    if (fStage) fStage.innerText = onStageCount;
    if (fCanc) fCanc.innerText = cancelledCandidates.length;

    // Progress Bar
    const progressFill = document.getElementById('evalProgressFill');
    const progressText = document.getElementById('evalProgressText');
    const percent = activeCandidates.length > 0 ? Math.round((scoredCount / activeCandidates.length) * 100) : 0;
    const labelTerm = isGroupProg ? (activeCandidates.length === 1 ? 'Team' : 'Teams') : (activeCandidates.length === 1 ? 'Candidate' : 'Candidates');

    if (progressFill) progressFill.style.width = `${percent}%`;
    if (progressText) progressText.innerText = `Evaluation: ${scoredCount} / ${activeCandidates.length} ${labelTerm} Completed (${percent}%)`;

    const countBadge = document.getElementById('candidateCountBadge');
    if (countBadge) {
        countBadge.innerText = `${scoredCount}/${activeCandidates.length} ${labelTerm} Evaluated`;
    }
}

function renderScoringTable() {
    const tbody = document.getElementById('judgeScoreTableBody');
    const cardGrid = document.getElementById('judgeCardViewWrapper');
    if (!tbody || !currentProgram) return;

    // Ensure table headers match current blind mode (zero secret headers in blind mode DOM)
    renderJudgeTableHeaders();

    tbody.innerHTML = '';
    if (cardGrid) cardGrid.innerHTML = '';

    const allCandidates = getGroupedProgramCandidates(currentProgram, false);

    // Update filter badge counts and progress bar
    updateEvaluationProgressCounters();

    // Apply Filter & Search
    const isProgDoneForTable = !!(isProgramFinalizedForJudge(currentProgram.id, judgeKey) || currentProgram.status === 'completed' || currentProgram.status === 'finished' || currentProgram.status === 'published' || currentProgram.locked);
    const filteredCandidates = allCandidates.filter(reg => {
        const isCancelled = (reg.status === 'cancelled');
        const isScored = getCandidateEvaluationStatus(reg);
        const isOnStage = (!isProgDoneForTable && !isCancelled && currentProgram.active_code && currentProgram.active_code === reg.lot_code);

        // Filter tab match
        if (candidateFilter === 'pending' && (isCancelled || isScored)) return false;
        if (candidateFilter === 'scored' && (isCancelled || !isScored)) return false;
        if (candidateFilter === 'onstage' && !isOnStage) return false;
        if (candidateFilter === 'cancelled' && !isCancelled) return false;

        // Search query match: strictly respect effective blind mode
        const effectiveMode = getEffectiveBlindMode(currentProgram);
        const progReqLot = isProgramRequiresLot(currentProgram);

        if (searchQuery) {
            const mem = jMembers.find(m => m.id === reg.member_id) || {};
            const lot = (reg.lot_code || '').toLowerCase();
            const chest = (reg._isGroupLot ? (reg._combinedChestNos || '') : (mem.chest_number || '')).toLowerCase();
            const name = (reg._isGroupLot ? `${reg._teamName || ''} ${reg._combinedNames || ''}` : (mem.name || '')).toLowerCase();
            const regId = (reg.id || '').toLowerCase();

            if (effectiveMode === 'full') {
                if (!lot.includes(searchQuery) && !regId.includes(searchQuery)) return false;
            } else if (effectiveMode === 'chest_only') {
                const matchLot = progReqLot && lot.includes(searchQuery);
                const matchChest = chest.includes(searchQuery);
                if (!matchLot && !matchChest && !regId.includes(searchQuery)) return false;
            } else if (effectiveMode === 'name_only') {
                const matchLot = progReqLot && lot.includes(searchQuery);
                const matchName = name.includes(searchQuery);
                if (!matchLot && !matchName && !regId.includes(searchQuery)) return false;
            } else {
                if (!lot.includes(searchQuery) && !chest.includes(searchQuery) && !name.includes(searchQuery) && !regId.includes(searchQuery)) {
                    return false;
                }
            }
        }
        return true;
    });

    if (filteredCandidates.length === 0) {
        const colSpan = isBlindMode ? 5 : 7;
        const emptyMsg = `<tr><td colspan="${colSpan}" class="text-center text-muted" style="padding:28px;"><i class="fas fa-search mb-2" style="font-size:24px; display:block; opacity:0.4;"></i>No candidates matching current filter.</td></tr>`;
        tbody.innerHTML = emptyMsg;
        if (cardGrid) cardGrid.innerHTML = `<div class="text-center text-muted p-8" style="grid-column: 1/-1;"><i class="fas fa-search mb-2" style="font-size:24px; display:block; opacity:0.4;"></i>No candidates matching current filter.</div>`;
        return;
    }

    const candidatesToRender = filteredCandidates;

    candidatesToRender.forEach(reg => {
        const mem = jMembers.find(m => m.id === reg.member_id) || {};
        const isCancelled = (reg.status === 'cancelled');
        const myScoreObj = getCandidateScoreObj(reg, currentProgram, judgeKey);
        const myScore = (myScoreObj && myScoreObj.score_val !== undefined && myScoreObj.score_val !== null) ? myScoreObj.score_val : '';
        const cScores = (myScoreObj && myScoreObj.criteria_scores) || {};
        const remarks = cScores._remarks || '';

        const isOnStage = (!isCancelled && currentProgram.active_code && currentProgram.active_code === reg.lot_code);
        const activeRowClass = isOnStage ? 'active-candidate-row' : (isCancelled ? 'participant-cancelled' : '');

        const isJudgeFinalized = isProgramFinalizedForJudge(currentProgram ? currentProgram.id : null, judgeKey);
        const isProgLocked = !!(currentProgram && currentProgram.locked);
        const isEvaluationLocked = isJudgeFinalized || isProgLocked;

        // Stage Display & Action
        let stageDisplayHtml = '';
        if (isCancelled) {
            stageDisplayHtml = '<span class="badge badge-neutral text-muted fs-11"><i class="fas fa-user-slash"></i> Absent</span>';
        } else if (isOnStage) {
            stageDisplayHtml = '<span class="badge" style="background:#dcfce7; color:#15803d; font-weight:700;"><i class="fas fa-microphone"></i> ON STAGE</span>';
        } else if (reg.duration_used) {
            stageDisplayHtml = `<span class="stage-duration-pill stage-duration-pill--done" title="Stage performance completed: ${escapeHtml(reg.duration_used)}"><i class="fas fa-check-circle"></i> ${escapeHtml(reg.duration_used)}</span>`;
        } else if (isEvaluationLocked) {
            stageDisplayHtml = '<span class="badge badge-neutral text-muted fs-11 font-600">—</span>';
        } else if (!isTimerMasterJudge()) {
            const masterLabel = formatJudgeDisplayLabel(getStageTimerMasterJudgeKey());
            stageDisplayHtml = `<span class="badge badge-neutral text-muted fs-11" title="Stage call controlled by ${escapeHtml(masterLabel)}">Ready</span>`;
        } else {
            stageDisplayHtml = `<button class="btn btn-sm btn-outline btn-stage-call" onclick="handleSetActiveForStage('${reg.lot_code}')" title="Call candidate to stage"><i class="fas fa-microphone"></i> Stage</button>`;
        }

        // Criteria Inputs HTML (Direct typing for all criteria)
        const criteriaInputsHtml = buildCriteriaInputsHtml(reg.id, cScores, isCancelled);

        // Computed Non-Editable Total Score
        const totalScoreHtml = buildComputedTotalScoreHtml(reg.id, myScore, isCancelled);

        const actionCell = buildActionButtonHtml(reg.id, (myScore !== '' && myScore !== null && myScore !== undefined), isCancelled);

        const effectiveMode = getEffectiveBlindMode(currentProgram);
        const progReqLot = isProgramRequiresLot(currentProgram);

        // Identity columns based on effectiveMode
        let identityColsHtml = '';
        let chestDisplayHtml = '';
        if (reg._isGroupLot && reg._siblingMems && reg._siblingMems.length > 0) {
            const chips = reg._siblingMems
                .map(m => m.chest_number ? `<span class="badge badge-neutral font-mono font-700 fs-11" style="padding:2px 6px; background:#f1f5f9; border:1px solid #cbd5e1; color:#334155; border-radius:4px;">#${escapeHtml(m.chest_number)}</span>` : '')
                .filter(Boolean)
                .join(' ');
            chestDisplayHtml = `<div class="flex items-c justify-c gap-1 flex-wrap">${chips || '—'}</div>`;
        } else {
            chestDisplayHtml = `<b>${escapeHtml(mem.chest_number || '-')}</b>`;
        }

        if (effectiveMode === 'full') {
            identityColsHtml = ''; // Zero candidate identity columns in DOM
        } else if (effectiveMode === 'chest_only') {
            identityColsHtml = `<td style="text-align:center;" class="candidate-chest-col">${chestDisplayHtml}</td>`;
        } else if (effectiveMode === 'name_only') {
            const nameDisplay = reg._isGroupLot ? (reg._teamName || 'Group Team') : (mem.name || 'Candidate');
            const teamDisplay = reg._isGroupLot ? (reg._combinedNames || '') : (mem.team_name || '');
            identityColsHtml = `
                <td class="candidate-name-col">
                    <div class="font-600 ${isCancelled ? 'text-muted' : ''}" style="${isCancelled ? 'text-decoration: line-through;' : ''}">${escapeHtml(nameDisplay)}</div>
                    ${teamDisplay ? `<div class="text-xs text-muted mt-05">${escapeHtml(teamDisplay)}</div>` : ''}
                    ${isCancelled ? '<span class="badge badge-red fs-10 font-700 mt-1" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171;"><i class="fas fa-ban"></i> CANCELLED</span>' : ''}
                </td>
            `;
        } else {
            const nameDisplay = reg._isGroupLot ? (reg._teamName || 'Group Team') : (mem.name || 'Candidate');
            const teamDisplay = reg._isGroupLot ? (reg._combinedNames || '') : (mem.team_name || '');
            identityColsHtml = `
                <td style="text-align:center;" class="candidate-secret-col candidate-chest-col">${chestDisplayHtml}</td>
                <td class="candidate-secret-col candidate-name-col">
                    <div class="font-600 ${isCancelled ? 'text-muted' : ''}" style="${isCancelled ? 'text-decoration: line-through;' : ''}">${escapeHtml(nameDisplay)}</div>
                    ${teamDisplay ? `<div class="text-xs text-muted mt-05">${escapeHtml(teamDisplay)}</div>` : ''}
                    ${isCancelled ? '<span class="badge badge-red fs-10 font-700 mt-1" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171;"><i class="fas fa-ban"></i> CANCELLED</span>' : ''}
                </td>
            `;
        }

        // 1. RENDER TABLE ROW
        const hasPerformed = !!reg.duration_used;
        const lotBadgeCls = isCancelled ? 'lot-badge--cancelled' : (isOnStage ? 'lot-badge--onstage' : (hasPerformed ? 'lot-badge--completed' : ''));
        const lotCellHtml = progReqLot ? `
            <td style="text-align:center;">
                <span class="lot-badge font-mono ${lotBadgeCls}">${escapeHtml(reg.lot_code || '-')}</span>
                ${effectiveMode !== 'off' && isCancelled ? '<span class="badge badge-red fs-10 font-700 block mt-1" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171;"><i class="fas fa-ban"></i> CANCELLED</span>' : ''}
            </td>
        ` : '';

        tbody.innerHTML += `
            <tr class="${activeRowClass}">
                ${lotCellHtml}
                ${identityColsHtml}
                <td style="text-align:center;">
                    <div class="flex items-c justify-c gap-2 flex-wrap">
                        ${stageDisplayHtml}
                    </div>
                </td>
                <td>${criteriaInputsHtml}</td>
                <td style="text-align:center;">${totalScoreHtml}</td>
                <td style="text-align:center;" class="no-print">${actionCell}</td>
            </tr>
        `;

        // 2. RENDER VIP EXECUTIVE TOUCH SCORECARD (for tablet/mobile)
        if (cardGrid) {
            const cardActiveCls = isOnStage ? 'candidate-scorecard--onstage' : (isCancelled ? 'candidate-scorecard--cancelled' : '');
            const activeScale = getActiveScale();
            const criteriaList = getProgramCriteriaList(currentProgram);

            // Calculate Grade and Score formatting for card dial
            let dialScoreText = '—';
            let dialGradeText = 'Grade: —';
            let dialGradeCls = 'eval-grade--none';
            let hasScore = (myScore !== '' && myScore !== null && myScore !== undefined);

            if (hasScore && !isCancelled) {
                const sNum = typeof myScore === 'number' ? myScore : parseFloat(myScore);
                dialScoreText = sNum.toFixed(1);
                const pct = (sNum / activeScale) * 100;
                const gBadge = resolveJudgeGradeBadge(pct, false);
                dialGradeText = gBadge.text;
                dialGradeCls = gBadge.cls;
            }

            // Criteria Stepper rows
            let steppersHtml = '';
            if (isCancelled) {
                steppersHtml = `<div class="text-center text-muted fs-12 p-3"><i class="fas fa-ban text-danger mr-1"></i> Candidate absent / cancelled.</div>`;
            } else {
                steppersHtml = criteriaList.map(c => {
                    const val = (cScores[c.name] !== undefined && cScores[c.name] !== null) ? cScores[c.name] : '';
                    if (isEvaluationLocked) {
                        return `
                            <div class="criteria-stepper-row">
                                <span class="criteria-stepper-label" title="${escapeHtml(c.name)}">${escapeHtml(c.name)}</span>
                                <div class="font-mono font-700 fs-13 text-muted">
                                    <span>${val !== '' ? val : '—'}</span>
                                    <span class="fs-10 opacity-75">/${c.max}</span>
                                </div>
                            </div>
                        `;
                    }
                    const stepVal = c.step || 1;
                    return `
                        <div class="criteria-stepper-row">
                            <span class="criteria-stepper-label" title="${escapeHtml(c.name)} (Max: ${c.max})">${escapeHtml(c.name)}</span>
                            <div class="criteria-stepper-controls">
                                <button type="button" class="stepper-btn" onclick="handleCriteriaStep('${reg.id}', '${escapeHtml(c.name)}', -1)" title="Step down (−1)">−</button>
                                <input 
                                    type="number" 
                                    class="stepper-input inline-crit-input" 
                                    data-reg-id="${reg.id}" 
                                    data-crit="${escapeHtml(c.name)}" 
                                    min="0" 
                                    max="${c.max}" 
                                    step="${stepVal}" 
                                    value="${val}" 
                                    placeholder="0"
                                    onchange="handleCriteriaDirectInput('${reg.id}', '${escapeHtml(c.name)}', this.value)"
                                    onclick="this.select()"
                                >
                                <button type="button" class="stepper-btn" onclick="handleCriteriaStep('${reg.id}', '${escapeHtml(c.name)}', 1)" title="Step up (+1)">+</button>
                                <span class="stepper-max">/${c.max}</span>
                            </div>
                        </div>
                    `;
                }).join('');
            }

            let cardHeadIdentityHtml = '';
            const isGrp = !!reg._isGroupLot;
            const chestText = isGrp ? (reg._combinedChestNos ? `Chests: #${reg._combinedChestNos}` : '') : (mem.chest_number ? `Chest: #${mem.chest_number}` : '');
            const nameText = isGrp ? (reg._teamName || 'Group Team') : (mem.name || 'Candidate');
            const subMembersText = (isGrp && reg._combinedNames) ? `<div class="candidate-scorecard__subtext text-muted fs-11" style="max-width:240px; word-break:break-word;">${escapeHtml(reg._combinedNames)}</div>` : '';
            const grpTag = isGrp ? `<span class="badge badge-neutral fs-10 font-700 ml-1" style="padding:2px 6px; background:#f1f5f9; border:1px solid #cbd5e1; color:#475569; border-radius:4px;"><i class="fas fa-users fs-10 mr-1"></i>GROUP</span>` : '';

            if (effectiveMode === 'full') {
                cardHeadIdentityHtml = `
                    <div class="flex items-c gap-1 flex-wrap">
                        <span class="candidate-scorecard__lot-badge font-mono">
                            <i class="fas fa-ticket-alt fs-11"></i> ${reg.lot_code ? `LOT ${escapeHtml(reg.lot_code)}` : 'LOT —'}
                        </span>
                        ${grpTag}
                    </div>
                `;
            } else if (effectiveMode === 'chest_only') {
                if (progReqLot) {
                    cardHeadIdentityHtml = `
                        <div class="flex items-c gap-1 flex-wrap">
                            <span class="candidate-scorecard__lot-badge font-mono">
                                <i class="fas fa-ticket-alt fs-11"></i> ${reg.lot_code ? `LOT ${escapeHtml(reg.lot_code)}` : 'LOT —'}
                            </span>
                            ${grpTag}
                        </div>
                        ${chestText ? `<div class="candidate-scorecard__subtext"><b>${escapeHtml(chestText)}</b></div>` : ''}
                    `;
                } else {
                    cardHeadIdentityHtml = `
                        <div class="flex items-c gap-1 flex-wrap">
                            <span class="candidate-scorecard__lot-badge font-mono" style="background: rgba(59, 130, 246, 0.12); color: #60a5fa; border-color: rgba(59, 130, 246, 0.25);">
                                <i class="fas fa-id-badge fs-11"></i> ${escapeHtml(chestText || 'CHEST —')}
                            </span>
                            ${grpTag}
                        </div>
                    `;
                }
            } else if (effectiveMode === 'name_only') {
                if (progReqLot) {
                    cardHeadIdentityHtml = `
                        <div class="flex items-c gap-1 flex-wrap">
                            <span class="candidate-scorecard__lot-badge font-mono">
                                <i class="fas fa-ticket-alt fs-11"></i> ${reg.lot_code ? `LOT ${escapeHtml(reg.lot_code)}` : 'LOT —'}
                            </span>
                            ${grpTag}
                        </div>
                        <div class="candidate-scorecard__name">${escapeHtml(nameText)}</div>
                        ${subMembersText}
                    `;
                } else {
                    cardHeadIdentityHtml = `
                        <div class="flex items-c gap-1 flex-wrap">
                            <span class="candidate-scorecard__lot-badge font-mono" style="background: rgba(20, 184, 166, 0.12); color: #2dd4bf; border-color: rgba(20, 184, 166, 0.25);">
                                <i class="fas fa-${isGrp ? 'users' : 'user'} fs-11"></i> ${isGrp ? 'TEAM' : 'CANDIDATE'}
                            </span>
                            ${grpTag}
                        </div>
                        <div class="candidate-scorecard__name">${escapeHtml(nameText)}</div>
                        ${subMembersText}
                    `;
                }
            } else {
                if (progReqLot) {
                    cardHeadIdentityHtml = `
                        <div class="flex items-c gap-1 flex-wrap">
                            <span class="candidate-scorecard__lot-badge font-mono">
                                <i class="fas fa-ticket-alt fs-11"></i> ${reg.lot_code ? `LOT ${escapeHtml(reg.lot_code)}` : 'LOT —'}
                            </span>
                            ${grpTag}
                        </div>
                        <div class="candidate-scorecard__name">${escapeHtml(nameText)}</div>
                        ${chestText ? `<div class="candidate-scorecard__subtext"><b>${escapeHtml(chestText)}</b></div>` : ''}
                        ${subMembersText || (mem.team_name ? `<div class="candidate-scorecard__subtext">${escapeHtml(mem.team_name)}</div>` : '')}
                    `;
                } else {
                    cardHeadIdentityHtml = `
                        <div class="flex items-c gap-1 flex-wrap">
                            <span class="candidate-scorecard__lot-badge font-mono" style="background: rgba(59, 130, 246, 0.12); color: #60a5fa; border-color: rgba(59, 130, 246, 0.25);">
                                <i class="fas fa-id-badge fs-11"></i> ${escapeHtml(chestText || 'CHEST —')}
                            </span>
                            ${grpTag}
                        </div>
                        <div class="candidate-scorecard__name">${escapeHtml(nameText)}</div>
                        ${subMembersText || (mem.team_name ? `<div class="candidate-scorecard__subtext">${escapeHtml(mem.team_name)}</div>` : '')}
                    `;
                }
            }

            cardGrid.innerHTML += `
                <div class="candidate-scorecard candidate-card ${cardActiveCls}" data-reg-id="${reg.id}">
                    <div class="candidate-scorecard__head">
                        <div>
                            ${cardHeadIdentityHtml}
                            ${isCancelled ? '<span class="badge badge-red fs-10 font-700 mt-1 block" style="width:fit-content;"><i class="fas fa-ban"></i> CANCELLED</span>' : ''}
                            ${isOnStage ? '<span class="badge badge-green fs-10 font-700 mt-1 block" style="width:fit-content;"><i class="fas fa-microphone"></i> ON STAGE</span>' : ''}
                        </div>
                        <div class="candidate-scorecard__score-dial">
                            <div class="candidate-scorecard__score-val font-mono ${hasScore ? 'has-score' : ''}" data-reg-id="${reg.id}">${dialScoreText}</div>
                            <div class="fs-10 text-muted font-mono">/${activeScale}</div>
                            <div class="candidate-scorecard__grade-pill ${dialGradeCls}">${dialGradeText}</div>
                        </div>
                    </div>

                    <div class="candidate-scorecard__criteria-list">
                        ${steppersHtml}
                    </div>

                    <div class="candidate-scorecard__footer">
                        <div>${stageDisplayHtml}</div>
                        <div>
                            <button type="button" class="candidate-scorecard__detail-btn" onclick="openCriteriaModal('${reg.id}')" title="Detailed criteria &amp; judge feedback notes">
                                <i class="fas fa-edit"></i> <span>Notes &amp; Details</span>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }
    });
}

// ------------------------------------------------------------------------------
// INLINE CRITERIA-WISE SCORING HELPERS & ACTIONS
// ------------------------------------------------------------------------------
function buildCriteriaInputsHtml(regId, criteriaScores, isCancelled) {
    if (isCancelled) {
        return '<span class="badge badge-red fs-11 font-600" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171;"><i class="fas fa-ban"></i> CANCELLED / ABSENT</span>';
    }

    const criteriaList = getProgramCriteriaList(currentProgram);
    const cScores = criteriaScores || {};
    const isJudgeFinalized = isProgramFinalizedForJudge(currentProgram ? currentProgram.id : null, judgeKey);
    const isLocked = (currentProgram && currentProgram.locked) || isJudgeFinalized;
    const lockTitle = isJudgeFinalized ? 'Evaluation finalized & locked' : 'Scoring locked by Admin';

    const inputsHtml = criteriaList.map(c => {
        const val = (cScores[c.name] !== undefined && cScores[c.name] !== null) ? cScores[c.name] : '';
        if (isLocked) {
            return `
                <div class="inline-crit-box is-locked" title="${escapeHtml(c.name)} (Max: ${c.max})">
                    <span class="inline-crit-label">${escapeHtml(c.name)}</span>
                    <div class="inline-crit-locked-wrap">
                        <span class="inline-crit-val-locked font-mono font-700">${val !== '' ? val : '—'}</span>
                        <span class="inline-crit-max">/${c.max}</span>
                    </div>
                </div>
            `;
        }
        return `
            <div class="inline-crit-box" title="${escapeHtml(c.name)} (Max: ${c.max})">
                <span class="inline-crit-label">${escapeHtml(c.name)}</span>
                <div class="inline-crit-input-wrap">
                    <input 
                        type="number" 
                        class="inline-crit-input" 
                        data-reg-id="${regId}" 
                        data-crit-name="${escapeHtml(c.name)}" 
                        data-crit-max="${c.max}"
                        min="0" 
                        max="${c.max}" 
                        step="any"
                        placeholder="—"
                        value="${val}" 
                        oninput="handleCriteriaInputLive('${regId}', this)"
                        onchange="handleSaveCandidateCriteria('${regId}', this)"
                        onkeydown="handleCriteriaKeydown(event, this, '${regId}')"
                        onclick="this.select()"
                    >
                    <span class="inline-crit-max">/${c.max}</span>
                </div>
            </div>
        `;
    }).join('');

    const remarks = cScores._remarks || '';
    const noteBadge = remarks 
        ? `<span class="badge badge-neutral fs-11 text-muted ml-1" title="${escapeHtml(remarks)}"><i class="fas fa-comment-alt"></i> Note</span>` 
        : '';

    return `<div class="inline-crit-group">${inputsHtml}${noteBadge}</div>`;
}

function buildComputedTotalScoreHtml(regId, scoreVal, isCancelled) {
    if (isCancelled) {
        return '<span class="badge badge-red fs-11 font-700" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171;"><i class="fas fa-ban"></i> CANCELLED</span>';
    }
    const activeScale = getActiveScale();
    const hasScore = (scoreVal !== '' && scoreVal !== null && scoreVal !== undefined);
    const displayVal = hasScore ? (typeof scoreVal === 'number' ? scoreVal.toFixed(1) : scoreVal) : '—';
    const emptyClass = hasScore ? '' : 'is-empty';

    return `
        <div class="computed-score-wrap" data-reg-id="${regId}" title="Total Score auto-calculated from criteria">
            <span class="computed-score-val ${emptyClass}" data-reg-id="${regId}">${displayVal}</span>
            <span class="computed-score-scale">/${activeScale}</span>
        </div>
    `;
}

function buildActionButtonHtml(regId, isScored, isCancelled) {
    if (isCancelled) {
        return '<button class="btn btn-sm btn-outline text-muted" disabled style="opacity:0.4; cursor:not-allowed; pointer-events:none;"><i class="fas fa-ban"></i> Absent</button>';
    }
    const isJudgeFinalized = isProgramFinalizedForJudge(currentProgram ? currentProgram.id : null, judgeKey);
    const isLocked = (currentProgram && currentProgram.locked) || isJudgeFinalized;
    if (isLocked) {
        return `<button class="btn btn-sm btn-ghost text-muted" 
                    onclick="openCriteriaModal('${regId}')" 
                    title="View candidate evaluation & remarks">
                <i class="fas fa-eye text-blue"></i> View
            </button>`;
    }
    return `<button class="btn btn-sm btn-ghost text-muted" 
                onclick="openCriteriaModal('${regId}')" 
                title="Detailed criteria view & remarks/notes">
            <i class="fas fa-edit"></i> Notes
        </button>`;
}

let _critAutoSaveTimers = {};

function handleCriteriaInputLive(regId, activeInput) {
    if (!currentProgram) return;
    const activeScale = getActiveScale();

    // 1. If activeInput is given, immediately sync its value to all matching sibling inputs in DOM
    if (activeInput) {
        const critName = activeInput.getAttribute('data-crit-name');
        if (critName) {
            const siblings = document.querySelectorAll(`.inline-crit-input[data-reg-id="${regId}"][data-crit-name="${critName}"]`);
            siblings.forEach(sib => {
                if (sib !== activeInput && sib.value !== activeInput.value) {
                    sib.value = activeInput.value;
                }
            });
        }
    }

    // 2. Iterate through canonical criteria for current programme
    const criteriaList = getProgramCriteriaList(currentProgram);
    let sum = 0;
    let totalMax = 0;
    let hasAnyValue = false;

    criteriaList.forEach(c => {
        const cName = c.name;
        const cMax = parseFloat(c.max || 10);
        totalMax += cMax;

        const matchingInputs = Array.from(document.querySelectorAll(`.inline-crit-input[data-reg-id="${regId}"][data-crit-name="${cName}"]`));
        let valStr = '';

        if (activeInput && activeInput.getAttribute('data-crit-name') === cName) {
            valStr = String(activeInput.value !== undefined && activeInput.value !== null ? activeInput.value : '').trim();
        } else {
            for (const inp of matchingInputs) {
                const v = String(inp.value !== undefined && inp.value !== null ? inp.value : '').trim();
                if (v !== '') {
                    valStr = v;
                    break;
                }
            }
        }

        if (valStr !== '') {
            hasAnyValue = true;
            let val = parseFloat(valStr);
            if (isNaN(val) || val < 0) val = 0;
            if (val > cMax) {
                val = cMax;
                matchingInputs.forEach(inp => { inp.value = cMax; });
            }
            sum += val;
        }
    });

    const totalEls = document.querySelectorAll(`.computed-score-val[data-reg-id="${regId}"]`);
    const cardDialVals = document.querySelectorAll(`.candidate-scorecard__score-val[data-reg-id="${regId}"]`);
    const cardDialGrades = document.querySelectorAll(`.candidate-scorecard[data-reg-id="${regId}"] .candidate-scorecard__grade-pill`);

    if (!hasAnyValue) {
        totalEls.forEach(el => {
            el.innerText = '—';
            el.classList.add('is-empty');
        });
        cardDialVals.forEach(el => {
            el.innerText = '—';
            el.classList.remove('has-score');
        });
        cardDialGrades.forEach(el => {
            el.className = 'candidate-scorecard__grade-pill eval-grade--none';
            el.innerText = 'Grade: —';
        });
        return;
    }

    const normalized = (totalMax > 0 && totalMax !== activeScale) ? (sum / totalMax) * activeScale : sum;
    const finalScore = Math.round(normalized * 10) / 10;
    const pct = (finalScore / activeScale) * 100;
    const gBadge = resolveJudgeGradeBadge(pct, false);
    const gradeText = gBadge.text;
    const gradeCls = gBadge.cls;

    totalEls.forEach(el => {
        el.innerText = finalScore.toFixed(1);
        el.classList.remove('is-empty');
    });
    cardDialVals.forEach(el => {
        el.innerText = finalScore.toFixed(1);
        el.classList.add('has-score');
    });
    cardDialGrades.forEach(el => {
        el.className = `candidate-scorecard__grade-pill ${gradeCls}`;
        el.innerText = gradeText;
    });

    // 3. Debounced Auto-Save on typing (400ms): guarantees real-time persistence
    if (_critAutoSaveTimers[regId]) {
        clearTimeout(_critAutoSaveTimers[regId]);
    }
    _critAutoSaveTimers[regId] = setTimeout(() => {
        handleSaveCandidateCriteria(regId, activeInput, true);
    }, 400);
}
window.handleCriteriaInputLive = handleCriteriaInputLive;

function handleCriteriaStep(regId, critName, delta) {
    if (!currentProgram) return;
    if (currentProgram.locked || isProgramFinalizedForJudge(currentProgram.id, judgeKey)) {
        showToast("Scoring is locked / officially finalized!", "error");
        return;
    }
    const targetReg = jRegistrations.find(r => r.id === regId);
    if (targetReg && targetReg.status === 'cancelled') {
        showToast("Candidate is marked absent/cancelled.", "error");
        return;
    }

    const allInputs = Array.from(document.querySelectorAll(`input.inline-crit-input[data-reg-id="${regId}"][data-crit-name="${critName}"]`));
    if (!allInputs || allInputs.length === 0) return;

    const firstInput = allInputs[0];
    const maxVal = parseFloat(firstInput.getAttribute('data-crit-max') || 10);
    let currVal = parseFloat(firstInput.value);
    if (isNaN(currVal)) currVal = 0;

    let nextVal = Math.max(0, Math.min(maxVal, Math.round((currVal + delta) * 10) / 10));
    allInputs.forEach(inp => {
        inp.value = nextVal;
    });

    handleCriteriaInputLive(regId, firstInput);
    handleSaveCandidateCriteria(regId, firstInput, false);
}
window.handleCriteriaStep = handleCriteriaStep;

async function handleSaveCandidateCriteria(regId, activeInputEl, isSilent = false) {
    if (!currentProgram) return;
    if (!isJudgeAssignedToProgram(currentProgram, judgeKey)) {
        if (!isSilent) showToast("You are not assigned to evaluate this programme.", "warning");
        return;
    }
    if (currentProgram.locked || isProgramFinalizedForJudge(currentProgram.id, judgeKey)) {
        if (!isSilent) showToast("Scoring is locked / officially finalized!", "error");
        return;
    }

    const resolved = resolveJudgeCandidateAndSiblings(currentProgram, regId);
    if (!resolved) return;
    const { targetReg, targetRegs, isGrp, candMem } = resolved;
    if (targetReg.status === 'cancelled') {
        if (!isSilent) showToast("Candidate is marked absent/cancelled.", "error");
        return;
    }

    const activeScale = getActiveScale();
    const criteriaList = getProgramCriteriaList(currentProgram);
    const criteriaScores = {};
    const existingScoreObj = getCandidateScoreObj(targetReg, currentProgram, judgeKey);
    if (existingScoreObj && existingScoreObj.criteria_scores && existingScoreObj.criteria_scores._remarks) {
        criteriaScores._remarks = existingScoreObj.criteria_scores._remarks;
    }

    let sum = 0;
    let totalMax = 0;
    let hasAnyValue = false;

    criteriaList.forEach(c => {
        const cName = c.name;
        const cMax = parseFloat(c.max || 10);
        totalMax += cMax;

        const matchingInputs = Array.from(document.querySelectorAll(`.inline-crit-input[data-reg-id="${regId}"][data-crit-name="${cName}"]`));
        let valStr = '';

        if (activeInputEl && activeInputEl.getAttribute('data-crit-name') === cName) {
            valStr = String(activeInputEl.value !== undefined && activeInputEl.value !== null ? activeInputEl.value : '').trim();
        } else {
            for (const inp of matchingInputs) {
                const v = String(inp.value !== undefined && inp.value !== null ? inp.value : '').trim();
                if (v !== '') {
                    valStr = v;
                    break;
                }
            }
        }

        if (valStr !== '') {
            hasAnyValue = true;
            let val = parseFloat(valStr);
            if (isNaN(val) || val < 0) val = 0;
            if (val > cMax) val = cMax;
            val = Math.round(val * 10) / 10;
            matchingInputs.forEach(inp => {
                if (inp.value !== String(val)) inp.value = val;
            });
            criteriaScores[cName] = val;
            sum += val;
        }
    });

    if (!hasAnyValue) {
        return;
    }

    const normalized = (totalMax > 0 && totalMax !== activeScale) ? (sum / totalMax) * activeScale : sum;
    const finalScore = Math.round(normalized * 10) / 10;

    // Check if score changed from what is already saved
    const currentScoreVal = existingScoreObj ? existingScoreObj.score_val : null;
    const currentCriteriaStr = (existingScoreObj && existingScoreObj.criteria_scores) ? JSON.stringify(existingScoreObj.criteria_scores) : '';
    const newCriteriaStr = JSON.stringify(criteriaScores);

    if (currentScoreVal === finalScore && currentCriteriaStr === newCriteriaStr) {
        return; // No change needed
    }

    const judgeName = getOfficialJudgeName();

    try {
        for (const rItem of targetRegs) {
            await FestDB.saveScore(currentProgram.id, rItem.id, judgeKey, finalScore, judgeName, criteriaScores);

            // Update local jScores
            const existingIdx = jScores.findIndex(s => s.registration_id === rItem.id && s.judge_key === judgeKey);
            const updatedScoreObj = {
                program_id: currentProgram.id,
                registration_id: rItem.id,
                judge_key: judgeKey,
                judge_name: judgeName,
                score_val: finalScore,
                criteria_scores: criteriaScores,
                updated_at: new Date().toISOString()
            };
            if (existingIdx >= 0) {
                jScores[existingIdx] = updatedScoreObj;
            } else {
                jScores.push(updatedScoreObj);
            }
        }

        // Flash visual success animation on all inputs of this candidate
        const inputs = document.querySelectorAll(`.inline-crit-input[data-reg-id="${regId}"]`);
        inputs.forEach(inp => {
            inp.classList.remove('inline-score-saved');
            void inp.offsetWidth;
            inp.classList.add('inline-score-saved');
            setTimeout(() => inp.classList.remove('inline-score-saved'), 1000);
        });

        // Flash total score wrap
        const totalWraps = document.querySelectorAll(`.computed-score-wrap[data-reg-id="${regId}"]`);
        totalWraps.forEach(w => {
            w.classList.remove('inline-score-saved');
            void w.offsetWidth;
            w.classList.add('inline-score-saved');
            setTimeout(() => w.classList.remove('inline-score-saved'), 1000);
        });

        // Update progress counters and progress bar
        updateEvaluationProgressCounters();

        if (!isSilent) {
            const candIdText = formatJudgeSavedCandidateLabel(currentProgram, targetReg, candMem, isGrp);
            showToast(`Saved ${candIdText}! Total: ${finalScore}/${activeScale}`, 'success');
        }
    } catch (err) {
        console.error("Save criteria inline error:", err);
        if (!isSilent) {
            showToast("Error saving score: " + err.message, "error");
        }
    }
}
window.handleSaveCandidateCriteria = handleSaveCandidateCriteria;

function handleCriteriaKeydown(e, inputEl, regId) {
    if (e.key === 'Enter') {
        e.preventDefault();
        // Save score immediately
        handleSaveCandidateCriteria(regId, inputEl);

        // Find all visible criteria inputs in the table body
        const allInputs = Array.from(document.querySelectorAll('#judgeScoreTableBody .inline-crit-input:not([disabled])'));
        const currIdx = allInputs.indexOf(inputEl);
        if (currIdx >= 0 && currIdx < allInputs.length - 1) {
            const nextInp = allInputs[currIdx + 1];
            nextInp.focus();
            nextInp.select();
        } else {
            inputEl.blur();
        }
    } else if (e.key === 'ArrowDown') {
        // Jump down to the same criterion in the next candidate row
        e.preventDefault();
        const cName = inputEl.getAttribute('data-crit-name');
        const currentRow = inputEl.closest('tr');
        if (currentRow) {
            const nextRow = currentRow.nextElementSibling;
            if (nextRow) {
                const targetInp = nextRow.querySelector(`.inline-crit-input[data-crit-name="${cName}"]:not([disabled])`);
                if (targetInp) {
                    targetInp.focus();
                    targetInp.select();
                }
            }
        }
    } else if (e.key === 'ArrowUp') {
        // Jump up to the same criterion in the previous candidate row
        e.preventDefault();
        const cName = inputEl.getAttribute('data-crit-name');
        const currentRow = inputEl.closest('tr');
        if (currentRow) {
            const prevRow = currentRow.previousElementSibling;
            if (prevRow) {
                const targetInp = prevRow.querySelector(`.inline-crit-input[data-crit-name="${cName}"]:not([disabled])`);
                if (targetInp) {
                    targetInp.focus();
                    targetInp.select();
                }
            }
        }
    }
}
window.handleCriteriaKeydown = handleCriteriaKeydown;

// ------------------------------------------------------------------------------
// CONTINUOUS FAST EVALUATION MODAL & STEPPERS
// ------------------------------------------------------------------------------
window.openCriteriaModal = function(regId) {
    if (!currentProgram) return;
    if (!isJudgeAssignedToProgram(currentProgram, judgeKey)) {
        return showToast("You are not assigned to evaluate this programme.", "warning");
    }
    if (currentProgram.locked || isProgramFinalizedForJudge(currentProgram.id, judgeKey)) {
        return showToast("Scoring is currently locked or officially finalized.", "error");
    }

    const evaluable = getEvaluableCandidates();
    let reg = evaluable.find(r => r.id === regId);
    if (!reg) {
        reg = evaluable.find(r => r._siblingRegs && r._siblingRegs.some(s => s.id === regId)) || jRegistrations.find(r => r.id === regId);
    }
    if (!reg) return;

    if (reg.status === 'cancelled') {
        return showToast("Candidate is marked Absent/Cancelled by Admin.", "error");
    }

    currentModalRegId = reg.id;
    const mem = jMembers.find(m => m.id === reg.member_id) || {};
    const myScoreObj = getCandidateScoreObj(reg, currentProgram, judgeKey);
    const existingCriteria = (myScoreObj && myScoreObj.criteria_scores) || {};
    const existingRemarks = existingCriteria._remarks || '';

    // Update Modal Counter & Prev/Next Buttons
    const currIdx = evaluable.findIndex(r => r.id === reg.id);
    const prevBtn = document.getElementById('btnModalPrev');
    const nextBtn = document.getElementById('btnModalNext');
    const counterBadge = document.getElementById('modalCandidateCounter');

    if (prevBtn) prevBtn.disabled = (currIdx <= 0);
    if (nextBtn) nextBtn.disabled = (currIdx >= evaluable.length - 1 || currIdx === -1);
    if (counterBadge) {
        counterBadge.innerText = currIdx >= 0
            ? `${currIdx + 1} of ${evaluable.length}`
            : `Lot ${reg.lot_code || '—'}`;
    }

    document.getElementById('modalCurrentRegId').value = reg.id;

    // Set Program Subtitle if present
    const progNameEl = document.getElementById('evalModalProgName');
    if (progNameEl && currentProgram) {
        progNameEl.innerText = `${currentProgram.code ? '[' + currentProgram.code + '] ' : ''}${currentProgram.name || 'Official Scoring Sheet'}`;
    }

    // Candidate Spotlight: Badge and name based on effective blind mode
    const candidateSubtext = document.getElementById('modalCandidateSubtext');
    if (candidateSubtext) {
        const progReqLot = isProgramRequiresLot(currentProgram);
        const effectiveMode = getEffectiveBlindMode(currentProgram);
        const isGrp = !!reg._isGroupLot;
        const grpBadge = isGrp ? '<span class="badge badge-neutral fs-11 font-700 ml-1" style="padding:2px 8px; border-radius:4px;"><i class="fas fa-users fs-10 mr-1"></i>GROUP TEAM</span>' : '';

        const chestDisplay = isGrp ? (reg._combinedChestNos || '—') : (mem.chest_number || '—');
        const nameDisplay = isGrp ? (reg._teamName || 'Group Team') : (mem.name || 'Candidate');
        const memberListHtml = (isGrp && reg._combinedNames) ? `<div class="text-xs text-muted mt-1" style="max-width:320px; word-break:break-word;">Members: ${escapeHtml(reg._combinedNames)}</div>` : '';

        const lotHtml = progReqLot 
            ? `<span class="eval-lot-badge">LOT ${escapeHtml(reg.lot_code || '—')}</span>`
            : `<span class="eval-lot-badge" style="background:rgba(59, 130, 246, 0.12); color:#2563eb; border:1px solid rgba(59, 130, 246, 0.25);"><i class="fas fa-id-badge mr-1"></i>CHEST #${escapeHtml(chestDisplay)}</span>`;

        if (effectiveMode === 'full') {
            candidateSubtext.innerHTML = `${lotHtml} ${grpBadge}`;
        } else if (effectiveMode === 'chest_only') {
            const chestHtml = (progReqLot && chestDisplay && chestDisplay !== '—') ? `<span class="eval-chest-pill ml-1">Chest #${escapeHtml(chestDisplay)}</span>` : '';
            candidateSubtext.innerHTML = `${lotHtml} ${chestHtml} ${grpBadge}`;
        } else if (effectiveMode === 'name_only') {
            const nameHtml = `<span class="eval-candidate-name ml-1">${escapeHtml(nameDisplay)}</span>`;
            candidateSubtext.innerHTML = `${lotHtml} ${nameHtml} ${grpBadge} ${memberListHtml}`;
        } else {
            const chestHtml = (progReqLot && chestDisplay && chestDisplay !== '—') ? `<span class="eval-chest-pill ml-1">Chest #${escapeHtml(chestDisplay)}</span>` : '';
            const nameHtml = `<span class="eval-candidate-name ml-1">${escapeHtml(nameDisplay)}</span>`;
            candidateSubtext.innerHTML = `${lotHtml} ${nameHtml} ${chestHtml} ${grpBadge} ${memberListHtml}`;
        }
    }

    // Remarks field
    const remarksField = document.getElementById('modalCandidateRemarks');
    if (remarksField) remarksField.value = existingRemarks;

    // Render Criteria inputs with modern cards and touch steppers
    const container = document.getElementById('criteriaInputsContainer');
    container.innerHTML = '';

    const activeScale = getActiveScale();
    const parsed = getProgramCriteriaList(currentProgram);
    let totalMax = 0;

    if (parsed.length > 0) {
        parsed.forEach(c => {
            const critMax = c.max || (activeScale === 100 ? 100 : 10);
            totalMax += critMax;
            const currentVal = existingCriteria[c.name] !== undefined ? existingCriteria[c.name] : '';
            const stepVal = critMax > 20 ? 1 : 0.5;

            container.innerHTML += `
                <div class="eval-criterion-card">
                    <div class="eval-criterion-header">
                        <label class="eval-criterion-title" dir="auto"><bdi dir="auto">${escapeHtml(c.name)}</bdi></label>
                        <span class="eval-criterion-max">Max: <b>${critMax}</b></span>
                    </div>
                    <div class="eval-criterion-body">
                        <div class="eval-input-wrapper">
                            <input 
                                type="number" 
                                step="${stepVal}" 
                                min="0" 
                                max="${critMax}" 
                                class="eval-score-input criteria-mark-input" 
                                data-crit-name="${escapeHtml(c.name)}" 
                                data-crit-max="${critMax}" 
                                placeholder="0 - ${critMax}"
                                value="${currentVal}" 
                                oninput="calcModalLiveTotal()" 
                                required
                            >
                        </div>
                        <div class="eval-stepper-group">
                            <button type="button" class="eval-step-btn" onclick="stepCriteriaInput('${escapeHtml(c.name)}', -1)">-1</button>
                            <button type="button" class="eval-step-btn" onclick="stepCriteriaInput('${escapeHtml(c.name)}', 0.5)">+0.5</button>
                            <button type="button" class="eval-step-btn" onclick="stepCriteriaInput('${escapeHtml(c.name)}', 1)">+1</button>
                            <button type="button" class="eval-step-btn eval-step-btn--max" onclick="setCriteriaInputMax('${escapeHtml(c.name)}', ${critMax})">Max</button>
                        </div>
                    </div>
                </div>
            `;
        });
    } else {
        // Fallback standard criteria
        totalMax = activeScale;
        const currentVal = (myScoreObj && myScoreObj.score_val !== undefined) ? myScoreObj.score_val : '';
        const stepVal = activeScale === 100 ? 1 : 0.5;
        container.innerHTML = `
            <div class="eval-criterion-card">
                <div class="eval-criterion-header">
                    <label class="eval-criterion-title">Performance Score</label>
                    <span class="eval-criterion-max">Max: <b>${activeScale}</b></span>
                </div>
                <div class="eval-criterion-body">
                    <div class="eval-input-wrapper">
                        <input 
                            type="number" 
                            step="${stepVal}" 
                            min="0" 
                            max="${activeScale}" 
                            class="eval-score-input criteria-mark-input" 
                            data-crit-name="Performance" 
                            data-crit-max="${activeScale}" 
                            placeholder="0 - ${activeScale}"
                            value="${currentVal}" 
                            oninput="calcModalLiveTotal()" 
                            required
                        >
                    </div>
                    <div class="eval-stepper-group">
                        <button type="button" class="eval-step-btn" onclick="stepCriteriaInput('Performance', -1)">-1</button>
                        <button type="button" class="eval-step-btn" onclick="stepCriteriaInput('Performance', 0.5)">+0.5</button>
                        <button type="button" class="eval-step-btn" onclick="stepCriteriaInput('Performance', 1)">+1</button>
                        <button type="button" class="eval-step-btn eval-step-btn--max" onclick="setCriteriaInputMax('Performance', ${activeScale})">Max</button>
                    </div>
                </div>
            </div>
        `;
    }

    const liveMaxEl = document.getElementById('modalLiveMax');
    if (liveMaxEl) {
        if (totalMax > 0 && totalMax !== activeScale) {
            liveMaxEl.innerHTML = `/ ${activeScale} <small class="text-muted fs-11">(Raw: / ${totalMax})</small>`;
        } else {
            liveMaxEl.innerText = `/ ${activeScale}`;
        }
    }
    calcModalLiveTotal();

    document.getElementById('criteriaScoreModal').classList.remove('hidden');
    setTimeout(() => {
        const firstInput = container.querySelector('input');
        if (firstInput) {
            firstInput.focus();
            firstInput.select();
        }
    }, 100);
};

window.closeCriteriaModal = function() {
    document.getElementById('criteriaScoreModal').classList.add('hidden');
    currentModalRegId = null;
};

function stepCriteriaInput(critName, delta) {
    const inp = document.querySelector(`.criteria-mark-input[data-crit-name="${critName}"]`);
    if (!inp) return;
    const max = parseFloat(inp.getAttribute('data-crit-max') || getActiveScale());
    let current = parseFloat(inp.value);
    if (isNaN(current)) current = 0;
    let nextVal = Math.round((current + delta) * 10) / 10;
    if (nextVal < 0) nextVal = 0;
    if (nextVal > max) nextVal = max;
    inp.value = nextVal;
    calcModalLiveTotal();
}

function setCriteriaInputMax(critName, maxVal) {
    const inp = document.querySelector(`.criteria-mark-input[data-crit-name="${critName}"]`);
    if (!inp) return;
    inp.value = maxVal;
    calcModalLiveTotal();
}

window.calcModalLiveTotal = function() {
    const activeScale = getActiveScale();
    const inputs = document.querySelectorAll('.criteria-mark-input');
    let sum = 0;
    let totalMax = 0;
    inputs.forEach(inp => {
        const max = parseFloat(inp.getAttribute('data-crit-max') || activeScale);
        totalMax += max;
        let v = parseFloat(inp.value);
        if (isNaN(v) || v < 0) v = 0;
        if (v > max) {
            v = max;
            inp.value = max;
        }
        sum += v;
    });

    const normalized = (totalMax > 0 && totalMax !== activeScale) ? (sum / totalMax) * activeScale : sum;
    const finalScore = Math.round(normalized * 10) / 10;

    const liveTotalEl = document.getElementById('modalLiveTotal');
    const liveMaxEl = document.getElementById('modalLiveMax');
    const gradeEl = document.getElementById('modalGradeIndicator');

    if (liveTotalEl) liveTotalEl.innerText = finalScore.toFixed(1);
    if (liveMaxEl) {
        if (totalMax > 0 && totalMax !== activeScale) {
            liveMaxEl.innerHTML = `/ ${activeScale} <small class="text-muted fs-11">(Raw: ${sum.toFixed(1)} / ${totalMax})</small>`;
        } else {
            liveMaxEl.innerText = `/ ${activeScale}`;
        }
    }

    // Grade indicator calculation with vibrant styling
    if (gradeEl) {
        const pct = activeScale > 0 ? (finalScore / activeScale) * 100 : 0;
        const gBadge = resolveJudgeGradeBadge(pct, true);
        gradeEl.className = `eval-grade-pill ${gBadge.cls}`;
        gradeEl.innerText = gBadge.text;
    }
};

window.handleSaveCriteriaScore = async function(e, advanceNext = false) {
    if (e) e.preventDefault();
    if (!currentProgram) return;
    if (currentProgram.locked) {
        showToast("Scoring is locked by Committee!", "error");
        closeCriteriaModal();
        return;
    }

    const regId = document.getElementById('modalCurrentRegId').value;
    if (!regId) return;

    const resolved = resolveJudgeCandidateAndSiblings(currentProgram, regId);
    if (!resolved) return;
    const { targetReg, targetRegs, isGrp, candMem } = resolved;
    if (targetReg.status === 'cancelled') {
        closeCriteriaModal();
        return showToast("Cannot save score: Candidate has been cancelled by Admin.", "error");
    }

    const activeScale = getActiveScale();
    const inputs = document.querySelectorAll('.criteria-mark-input');
    const criteriaScores = {};
    let sum = 0;
    let totalMax = 0;

    inputs.forEach(inp => {
        const name = inp.getAttribute('data-crit-name');
        const max = parseFloat(inp.getAttribute('data-crit-max') || activeScale);
        totalMax += max;
        let val = parseFloat(inp.value);
        if (isNaN(val) || val < 0) val = 0;
        if (val > max) val = max;
        criteriaScores[name] = val;
        sum += val;
    });

    // Save remarks
    const remarks = (document.getElementById('modalCandidateRemarks')?.value || '').trim();
    if (remarks) {
        criteriaScores._remarks = remarks;
    }

    const normalized = (totalMax > 0 && totalMax !== activeScale) ? (sum / totalMax) * activeScale : sum;
    const total = Math.round(normalized * 10) / 10;

    const judgeName = getOfficialJudgeName();
    const saveBtn = document.getElementById('btnSaveCriteriaScore');
    const nextBtn = document.getElementById('btnSaveAndNextScore');
    if (saveBtn) saveBtn.disabled = true;
    if (nextBtn) nextBtn.disabled = true;

    try {
        for (const rItem of targetRegs) {
            await FestDB.saveScore(currentProgram.id, rItem.id, judgeKey, total, judgeName, criteriaScores);
        }
        const candIdText = formatJudgeSavedCandidateLabel(currentProgram, targetReg, candMem, isGrp);
        showToast(`Saved ${candIdText}! Score: ${total}/${activeScale}`, 'success');
        
        // Refresh local cache silently
        const scores = await FestDB.getScores();
        jScores = scores;

        if (advanceNext) {
            navigateCandidateModal(1);
        } else {
            closeCriteriaModal();
            renderJudgeScoringView();
        }
    } catch (err) {
        console.error("Save score error:", err);
        showToast("Error saving score: " + err.message, "error");
    } finally {
        if (saveBtn) saveBtn.disabled = false;
        if (nextBtn) nextBtn.disabled = false;
    }
};

window.handleSaveAndNextCandidate = function(e) {
    handleSaveCriteriaScore(e, true);
};

window.navigateCandidateModal = function(direction) {
    const evaluable = getEvaluableCandidates();
    if (evaluable.length === 0) return;

    const currIdx = evaluable.findIndex(r => r.id === currentModalRegId);
    const targetIdx = currIdx + direction;

    if (targetIdx >= 0 && targetIdx < evaluable.length) {
        openCriteriaModal(evaluable[targetIdx].id);
    } else {
        closeCriteriaModal();
        renderJudgeScoringView();
        showToast("You have reached the end of the candidate list!", "info");
    }
};

async function handleSetActiveForStage(lotCode) {
    const masterJudgeKey = getStageTimerMasterJudgeKey();
    const masterLabel = formatJudgeDisplayLabel(masterJudgeKey);
    if (!isTimerMasterJudge()) {
        return showToast(`Only the stage timer controller (${masterLabel}) can call candidates to the stage.`, "warning");
    }
    if (!lotCode || lotCode === '-') return showToast("No Lot Code assigned to this candidate", "error");
    if (!currentProgram) return;

    const targetReg = jRegistrations.find(r => r.program_id === currentProgram.id && r.lot_code === lotCode);
    if (targetReg && targetReg.status === 'cancelled') {
        return showToast("Cannot select a cancelled candidate for stage.", "error");
    }

    await FestDB.updateProgram(currentProgram.id, { active_code: lotCode });
    currentProgram.active_code = lotCode;
    lastCandidateBannerKey = null; // Force immediate banner update
    showToast(`Candidate Lot ${lotCode} called to stage!`, 'success');
    updateTimerDisplay();
    renderScoringTable();
}

// ==============================================================================
// FEST MANAGER PRO - JUDGE ANALOG CHRONOMETER & TELEMETRY CONTROLLER
// High-Precision 60fps RequestAnimationFrame Sweeping Hands & Dynamic Lighting
// ==============================================================================
const JudgeAnalogTimer = {
    rafId: null,
    circumference: 515.221, // 2 * Math.PI * 82
    currentViewMode: 'dual',

    init() {
        try {
            this.currentViewMode = localStorage.getItem('JUDGE_TIMER_VIEW') || 'dual';
        } catch (_) {
            this.currentViewMode = 'dual';
        }
        this.applyViewMode(this.currentViewMode);
    },

    setViewMode(mode) {
        if (!['dual', 'digital', 'analog'].includes(mode)) mode = 'dual';
        this.currentViewMode = mode;
        try {
            localStorage.setItem('JUDGE_TIMER_VIEW', mode);
        } catch (_) {}
        this.applyViewMode(mode);
    },

    applyViewMode(mode) {
        const container = document.getElementById('judgeTimerCardContainer');
        if (container) {
            container.classList.remove('view-mode-dual', 'view-mode-digital', 'view-mode-analog');
            container.classList.add(`view-mode-${mode}`);
        }
        const btnDual = document.getElementById('btnTimerViewDual');
        const btnDigital = document.getElementById('btnTimerViewDigital');
        const btnAnalog = document.getElementById('btnTimerViewAnalog');
        if (btnDual) btnDual.classList.toggle('is-active', mode === 'dual');
        if (btnDigital) btnDigital.classList.toggle('is-active', mode === 'digital');
        if (btnAnalog) btnAnalog.classList.toggle('is-active', mode === 'analog');
    },

    startAnimation() {
        if (this.rafId) return;
        const tick = () => {
            if (!currentProgram || !currentProgram.timer_state) {
                this.stopAnimation();
                return;
            }
            const status = currentProgram.timer_state.status || 
                (currentProgram.timer_state.paused ? 'paused' : (currentProgram.timer_state.running ? 'running' : 'idle'));
            if (status !== 'running') {
                this.stopAnimation();
                return;
            }
            this.renderFrame();
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    },

    stopAnimation() {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    },

    renderFrame() {
        if (!currentProgram || !currentProgram.timer_state) return;
        const timerState = currentProgram.timer_state;
        const elapsedExact = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getElapsedExactSeconds === 'function')
            ? TimerEngine.getElapsedExactSeconds(timerState)
            : (typeof TimerEngine !== 'undefined' ? TimerEngine.getElapsedSeconds(timerState) : 0);

        const secHand = document.getElementById('judgeAnalogSecondHand');
        const minHand = document.getElementById('judgeAnalogMinuteHand');
        const progressArc = document.getElementById('judgeAnalogProgressArc');

        if (secHand) {
            secHand.classList.remove('flyback');
            const secDeg = (elapsedExact % 60) * 6;
            secHand.style.transform = `rotate(${secDeg.toFixed(2)}deg)`;
        }

        if (minHand) {
            minHand.classList.remove('flyback');
            const minDeg = ((elapsedExact / 60) % 60) * 6;
            minHand.style.transform = `rotate(${minDeg.toFixed(2)}deg)`;
        }

        if (progressArc) {
            const limits = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getLimits === 'function')
                ? TimerEngine.getLimits(timerState, currentProgram)
                : { totalAllowed: 360 };
            const progressFraction = Math.min(1, Math.max(0, elapsedExact / Math.max(1, limits.totalAllowed)));
            const dashOffset = (this.circumference * (1 - progressFraction)).toFixed(2);
            progressArc.style.strokeDashoffset = dashOffset;
        }
    },

    resetToStandby() {
        this.stopAnimation();
        const secHand = document.getElementById('judgeAnalogSecondHand');
        const minHand = document.getElementById('judgeAnalogMinuteHand');
        const progressArc = document.getElementById('judgeAnalogProgressArc');
        const stageWrap = document.getElementById('judgeAnalogStageWrap');
        const dialPhase = document.getElementById('analogDialPhaseText');
        const elapsedEl = document.getElementById('judgeTimerElapsedVal');
        const remainingEl = document.getElementById('judgeTimerRemainingVal');

        if (secHand) {
            secHand.classList.add('flyback');
            secHand.style.transform = 'rotate(0deg)';
        }
        if (minHand) {
            minHand.classList.add('flyback');
            minHand.style.transform = 'rotate(0deg)';
        }
        if (progressArc) {
            progressArc.style.strokeDashoffset = this.circumference;
        }
        if (stageWrap) {
            stageWrap.className = 'judge-analog-stage';
        }
        if (dialPhase) {
            dialPhase.textContent = 'STANDBY';
        }
        if (elapsedEl) {
            elapsedEl.textContent = '00:00';
        }
        if (remainingEl && currentProgram) {
            const limits = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getLimits === 'function')
                ? TimerEngine.getLimits(null, currentProgram)
                : { totalAllowed: 360 };
            remainingEl.textContent = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.formatClock === 'function')
                ? TimerEngine.formatClock(limits.totalAllowed)
                : '05:00';
        }
    },

    updateState(timerCalc) {
        if (!timerCalc) return;
        const stageWrap = document.getElementById('judgeAnalogStageWrap');
        const dialPhase = document.getElementById('analogDialPhaseText');
        const arcStop1 = document.getElementById('analogArcStop1');
        const arcStop2 = document.getElementById('analogArcStop2');
        const bossJewel = document.getElementById('analogBossJewel');

        // Telemetry values
        const elapsedEl = document.getElementById('judgeTimerElapsedVal');
        const remainingEl = document.getElementById('judgeTimerRemainingVal');
        const limitEl = document.getElementById('judgeTimerLimitVal');
        const phaseBadge = document.getElementById('judgeTimerPhaseBadge');
        const phaseText = document.getElementById('judgeTimerPhaseText');

        const limits = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getLimits === 'function')
            ? TimerEngine.getLimits(currentProgram ? currentProgram.timer_state : null, currentProgram)
            : { stdMin: 5, graceMin: 1 };
        const stdMin = timerCalc.stdMin !== undefined ? timerCalc.stdMin : limits.stdMin;
        const graceMin = timerCalc.graceMin !== undefined ? timerCalc.graceMin : limits.graceMin;

        if (limitEl) {
            limitEl.textContent = `${stdMin}m + ${graceMin}m`;
        }

        if (elapsedEl) {
            const eM = Math.floor(timerCalc.elapsedSec / 60).toString().padStart(2, '0');
            const eS = (timerCalc.elapsedSec % 60).toString().padStart(2, '0');
            elapsedEl.textContent = `${eM}:${eS}`;
        }

        if (remainingEl) {
            remainingEl.textContent = timerCalc.digits;
        }

        // Phase colors & dynamic theme mappings
        let phaseClass = 'phase-idle';
        let stageWrapPhase = '';
        let phaseLabel = 'STAGE READY';
        let gradColor1 = '#10b981';
        let gradColor2 = '#059669';

        if (timerCalc.paused) {
            phaseClass = 'phase-paused';
            stageWrapPhase = 'analog-stage--paused';
            phaseLabel = 'TIMER PAUSED';
            gradColor1 = '#38bdf8';
            gradColor2 = '#0284c7';
        } else if (timerCalc.phase === 'overdue') {
            phaseClass = 'phase-overdue';
            stageWrapPhase = 'analog-stage--overdue';
            phaseLabel = 'TIME OVERDUE (PENALTY)';
            gradColor1 = '#ef4444';
            gradColor2 = '#dc2626';
        } else if (timerCalc.phase === 'grace') {
            phaseClass = 'phase-grace';
            stageWrapPhase = 'analog-stage--grace';
            phaseLabel = `GRACE TIME (+${graceMin}m)`;
            gradColor1 = '#f43f5e';
            gradColor2 = '#e11d48';
        } else if (timerCalc.phase === 'warning') {
            phaseClass = 'phase-warning';
            stageWrapPhase = 'analog-stage--warning';
            phaseLabel = 'WARNING BELL (LAST 30s)';
            gradColor1 = '#f59e0b';
            gradColor2 = '#d97706';
        } else if (timerCalc.running) {
            phaseClass = 'phase-standard';
            stageWrapPhase = 'analog-stage--standard';
            phaseLabel = `STANDARD TIME (${stdMin}m)`;
            gradColor1 = '#10b981';
            gradColor2 = '#059669';
        }

        if (phaseBadge) {
            phaseBadge.className = `stage-phase-capsule ${phaseClass}`;
        }
        if (phaseText) {
            phaseText.textContent = phaseLabel;
        }
        if (stageWrap) {
            stageWrap.className = `judge-analog-stage ${stageWrapPhase}`;
        }
        if (dialPhase) {
            dialPhase.textContent = (timerCalc.running || timerCalc.paused) ? (timerCalc.paused ? 'PAUSED' : (timerCalc.phase || 'LIVE').toUpperCase()) : 'STANDBY';
        }
        if (arcStop1) arcStop1.setAttribute('stop-color', gradColor1);
        if (arcStop2) arcStop2.setAttribute('stop-color', gradColor2);
        if (bossJewel) bossJewel.style.fill = gradColor1;

        // Manage RequestAnimationFrame loop
        if (timerCalc.running && !timerCalc.paused) {
            this.startAnimation();
        } else {
            this.stopAnimation();
            this.renderFrame();
        }
    },

    triggerBellVisual() {
        const bellBtn = document.getElementById('btnJudgeTimerBell');
        if (bellBtn) {
            bellBtn.classList.remove('is-ringing');
            void bellBtn.offsetWidth; // Force reflow to replay keyframe
            bellBtn.classList.add('is-ringing');
            setTimeout(() => {
                if (bellBtn) bellBtn.classList.remove('is-ringing');
            }, 700);
        }
    }
};

window.JudgeAnalogTimer = JudgeAnalogTimer;
window.setJudgeTimerViewMode = function(mode) {
    JudgeAnalogTimer.setViewMode(mode);
};

function syncClockTabMeta() {
    updateTimerDisplay();
}
window.syncClockTabMeta = syncClockTabMeta;

function handleRealtimeTimerUpdate(data) {
    if (!data) return;
    const progId = data.programId || data.program?.id;
    const timerState = data.timer_state || data.timerState;
    if (!progId) return;

    // 1. Update in jPrograms
    const prog = (jPrograms || []).find(p => p.id === progId);
    if (prog) {
        prog.timer_state = timerState;
        if (timerState && timerState.active_code !== undefined) {
            prog.active_code = timerState.active_code;
        }
    }

    // 2. If this is currentProgram, update immediately
    if (currentProgram && currentProgram.id === progId) {
        currentProgram.timer_state = timerState;
        if (timerState && timerState.active_code !== undefined) {
            currentProgram.active_code = timerState.active_code;
        }
        lastCandidateBannerKey = null; // Invalidate cache so UI refreshes immediately
        updateTimerDisplay();
        renderScoringTable(); // Refresh active candidate highlight row
    }
}
window.handleRealtimeTimerUpdate = handleRealtimeTimerUpdate;

// ------------------------------------------------------------------------------
// STAGE TIMER CONTROLS (START, PAUSE, RESUME, STOP, BELLS)
// Focused on Stage: Master control belongs to the lowest judge number on this stage.
// ------------------------------------------------------------------------------
function updateTimerDisplay() {
    if (!currentProgram) return;

    // Construct valid timerState (fallback to program duration if timer_state is null or idle)
    const baseLimits = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getLimits === 'function')
        ? TimerEngine.getLimits(currentProgram.timer_state, currentProgram)
        : { stdMin: 5, graceMin: 1 };
    const timerState = currentProgram.timer_state || {
        status: 'idle',
        running: false,
        paused: false,
        std_min: baseLimits.stdMin,
        grace_min: baseLimits.graceMin,
        active_code: currentProgram.active_code || null
    };

    const timerCalc = TimerEngine.calculateState(timerState, undefined, currentProgram);

    const activeCandidates = (typeof jRegistrations !== 'undefined' && jRegistrations && currentProgram)
        ? jRegistrations.filter(r => r.program_id === currentProgram.id && r.status === 'confirmed')
        : [];
    const allHavePerformed = (activeCandidates.length > 0 && activeCandidates.every(r => !!r.duration_used));
    const isJudgeFinalized = isProgramFinalizedForJudge(currentProgram ? currentProgram.id : null, judgeKey);

    // Elements - Docked Stage Bar
    const candidateTitle = document.getElementById('judgeActiveCandidateText');
    const clockEl = document.getElementById('judgeTimerClock');
    const startBtn = document.getElementById('btnJudgeTimerStart');
    const pauseBtn = document.getElementById('btnJudgeTimerPause');
    const stopBtn = document.getElementById('btnJudgeTimerStop');
    const progressFill = document.getElementById('judgeStageProgressFill');

    // Elements - Dedicated Stage Clock Console
    const candidateTitleBig = document.getElementById('clockTabActiveCandidate');
    const clockElBig = document.getElementById('judgeTimerClockBig');
    const startBtnBig = document.getElementById('btnJudgeTimerStartBig');
    const pauseBtnBig = document.getElementById('btnJudgeTimerPauseBig');
    const stopBtnBig = document.getElementById('btnJudgeTimerStopBig');
    const progressFillBig = document.getElementById('judgeStageProgressFillBig');

    // 1. Stage Venue & Program Limit Header
    const venueBadge = document.getElementById('judgeVenueBadge');
    if (venueBadge) {
        const stageName = (currentProgram.venue || 'Main Stage').toUpperCase();
        venueBadge.innerHTML = `<i class="fas fa-map-marker-alt text-amber mr-1"></i> ${escapeHtml(stageName)}`;
    }

    const stdMin = timerCalc.stdMin !== undefined ? timerCalc.stdMin : baseLimits.stdMin;
    const graceMin = timerCalc.graceMin !== undefined ? timerCalc.graceMin : baseLimits.graceMin;
    const modeBadge = document.getElementById('lblTimerMode');
    if (modeBadge) {
        modeBadge.innerText = `${stdMin}+${graceMin} MIN`;
    }

    const isProgDone = !!(currentProgram.status === 'completed' || currentProgram.status === 'finished' || currentProgram.status === 'published' || currentProgram.locked);
    const hasLiveCandidate = !isProgDone && !isJudgeFinalized && !!currentProgram.active_code;

    // 2. Candidate On-Stage Banner (Cached with bannerKey to avoid DOM thrashing)
    const bannerKey = `${hasLiveCandidate ? currentProgram.active_code : ''}|${timerCalc.phase}|${timerCalc.paused}|${timerCalc.running}|${isJudgeFinalized}|${allHavePerformed}|${isProgDone}`;
    if (bannerKey !== lastCandidateBannerKey) {
        lastCandidateBannerKey = bannerKey;

        if (hasLiveCandidate) {
            const activeReg = (typeof jRegistrations !== 'undefined' && jRegistrations)
                ? jRegistrations.find(r => r.program_id === currentProgram.id && r.lot_code === currentProgram.active_code)
                : null;
            const activeMem = (activeReg && typeof jMembers !== 'undefined' && jMembers)
                ? (jMembers.find(m => m.id === activeReg.member_id) || {})
                : null;

            // Determine phase badge & chip styling
            let badgeClass = 'ac-badge--live';
            let pulseDotClass = 'ac-pulse-dot--live';
            let statusBadgeText = 'ON STAGE';
            let phaseChipClass = 'ac-phase-chip--std';
            let phaseIcon = 'fa-play';
            let phaseLabel = 'Standard Time';

            if (timerCalc.paused) {
                badgeClass = 'ac-badge--paused';
                pulseDotClass = 'ac-pulse-dot--paused';
                statusBadgeText = 'PAUSED';
                phaseChipClass = 'ac-phase-chip--paused';
                phaseIcon = 'fa-pause';
                phaseLabel = 'Timer Paused';
            } else if (timerCalc.phase === 'grace') {
                badgeClass = 'ac-badge--grace';
                pulseDotClass = 'ac-pulse-dot--grace';
                statusBadgeText = 'GRACE TIME';
                phaseChipClass = 'ac-phase-chip--grace';
                phaseIcon = 'fa-hourglass-half';
                phaseLabel = `+${graceMin}m Grace`;
            } else if (timerCalc.phase === 'overdue') {
                badgeClass = 'ac-badge--overdue';
                pulseDotClass = 'ac-pulse-dot--overdue';
                statusBadgeText = 'OVERDUE';
                phaseChipClass = 'ac-phase-chip--overdue';
                phaseIcon = 'fa-exclamation-triangle';
                phaseLabel = 'Time Overdue';
            } else if (timerCalc.phase === 'warning') {
                badgeClass = 'ac-badge--warning';
                pulseDotClass = 'ac-pulse-dot--warning';
                statusBadgeText = 'LAST 30S';
                phaseChipClass = 'ac-phase-chip--warning';
                phaseIcon = 'fa-bell';
                phaseLabel = 'Warning Bell';
            } else if (!timerCalc.running) {
                badgeClass = 'ac-badge--ready';
                pulseDotClass = 'ac-pulse-dot--ready';
                statusBadgeText = 'CALLED';
                phaseChipClass = 'ac-phase-chip--std';
                phaseIcon = 'fa-microphone';
                phaseLabel = 'Stage Ready';
            }

            let candidateDisplayName = '';
            if (!isBlindMode) {
                const isGroup = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.isGroup === 'function')
                    ? RulesEngine.isGroup(currentProgram)
                    : (currentProgram.type && currentProgram.type.toLowerCase().includes('group'));
                if (isGroup && activeReg) {
                    const tid = (activeMem && activeMem.team_id) || activeReg.team_id;
                    const team = (typeof jTeams !== 'undefined' && jTeams && tid) ? jTeams.find(t => String(t.id) === String(tid)) : null;
                    const maxSq = typeof getProgramMaxSquads === 'function' ? getProgramMaxSquads(currentProgram) : 1;
                    const sCode = activeReg.squad_code || activeReg._squadCode || '1';
                    const sqSuffix = (maxSq > 1 && sCode) ? ` (Squad ${sCode})` : '';
                    candidateDisplayName = team ? `${team.name}${sqSuffix}` : (activeMem ? activeMem.name : '');
                } else if (activeMem && activeMem.name) {
                    candidateDisplayName = activeMem.name;
                }
            }

            const candidateNameHtml = candidateDisplayName
                ? `<span class="ac-name-chip" title="${escapeHtml(candidateDisplayName)}">${escapeHtml(candidateDisplayName)}</span>`
                : '';

            const bannerHtml = `
                <div class="ac-badge-pill ${badgeClass}">
                    <span class="ac-pulse-dot ${pulseDotClass}"></span>
                    <span class="ac-badge-text">${statusBadgeText}</span>
                </div>
                <div class="ac-lot-chip">
                    <span class="ac-lot-tag">LOT</span>
                    <span class="ac-lot-val font-mono">${escapeHtml(currentProgram.active_code)}</span>
                </div>
                ${candidateNameHtml}
                <div class="ac-phase-chip ${phaseChipClass}">
                    <i class="fas ${phaseIcon} mr-1"></i>
                    <span>${phaseLabel}</span>
                </div>
            `;

            if (candidateTitle) {
                candidateTitle.innerHTML = bannerHtml;
                candidateTitle.className = `active-candidate-banner on-stage phase-${timerCalc.phase || 'standard'}`;
            }
            if (candidateTitleBig) {
                candidateTitleBig.innerHTML = bannerHtml;
                candidateTitleBig.className = `active-candidate-banner on-stage phase-${timerCalc.phase || 'standard'}`;
            }
        } else {
            if (isJudgeFinalized || isProgDone) {
                const finalizedHtml = `
                    <div class="ac-badge-pill ac-badge--locked">
                        <i class="fas fa-flag-checkered mr-1"></i>
                        <span class="ac-badge-text">STAGE CONCLUDED</span>
                    </div>
                    <span class="ac-idle-text text-teal font-600">Evaluation finalized · No candidates on stage</span>
                `;
                if (candidateTitle) {
                    candidateTitle.innerHTML = finalizedHtml;
                    candidateTitle.className = 'active-candidate-banner is-finalized';
                }
                if (candidateTitleBig) {
                    candidateTitleBig.innerHTML = finalizedHtml;
                    candidateTitleBig.className = 'active-candidate-banner is-finalized';
                }
            } else if (allHavePerformed) {
                const completedHtml = `
                    <div class="ac-badge-pill ac-badge--done">
                        <i class="fas fa-flag-checkered mr-1"></i>
                        <span class="ac-badge-text">STAGE COMPLETED</span>
                    </div>
                    <span class="ac-idle-text text-teal font-600">All ${activeCandidates.length} Candidates Performed</span>
                `;
                if (candidateTitle) {
                    candidateTitle.innerHTML = completedHtml;
                    candidateTitle.className = 'active-candidate-banner is-completed';
                }
                if (candidateTitleBig) {
                    candidateTitleBig.innerHTML = completedHtml;
                    candidateTitleBig.className = 'active-candidate-banner is-completed';
                }
            } else {
                const idleHtml = `
                    <div class="ac-badge-pill ac-badge--idle">
                        <i class="fas fa-microphone-slash mr-1"></i>
                        <span class="ac-badge-text">STAGE READY</span>
                    </div>
                    <span class="ac-idle-text text-muted">Ready for Candidate</span>
                `;
                if (candidateTitle) {
                    candidateTitle.innerHTML = idleHtml;
                    candidateTitle.className = 'active-candidate-banner is-idle';
                }
                if (candidateTitleBig) {
                    candidateTitleBig.innerHTML = idleHtml;
                    candidateTitleBig.className = 'active-candidate-banner is-idle';
                }
            }
        }
    }

    // 3. Digital Clock Digits & Dynamic Styling
    let clockDigits = timerCalc.digits;
    let clockClass = timerCalc.colorClass;
    if (!currentProgram.active_code && !timerCalc.running) {
        if (isJudgeFinalized || allHavePerformed) {
            clockDigits = '00:00';
            clockClass = 'timer-dim';
        }
    }

    if (clockEl) {
        clockEl.innerText = clockDigits;
        clockEl.className = `timer-digits-dock ${clockClass}`;
    }
    if (clockElBig) {
        clockElBig.innerText = clockDigits;
        clockElBig.className = `judge-clock-big-digits ${clockClass}`;
    }

    // Toggle ambient container classes for Grace Time and Overdue
    const timerCardContainer = document.getElementById('judgeTimerCardContainer');
    if (timerCardContainer) {
        timerCardContainer.classList.toggle('phase-grace-active', timerCalc.running && timerCalc.phase === 'grace');
        timerCardContainer.classList.toggle('phase-overdue-active', timerCalc.running && timerCalc.phase === 'overdue');
    }

    // 4. Progress Bars
    const fillClass = 'stage-progress-fill ' + 
        (timerCalc.phase === 'overdue' ? 'fill-overdue' : (timerCalc.phase === 'grace' ? 'fill-grace' : (timerCalc.phase === 'warning' ? 'fill-warning' : '')));

    if (progressFill) {
        progressFill.style.width = `${timerCalc.percentProgress}%`;
        progressFill.className = fillClass;
    }
    if (progressFillBig) {
        progressFillBig.style.width = `${timerCalc.percentProgress}%`;
        progressFillBig.className = fillClass;
    }

    // 5. Synchronize Luxury Analog Chronometer & Telemetry Center
    if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.updateState === 'function') {
        window.JudgeAnalogTimer.updateState(timerCalc);
    }

    // 6. Audio Bell on automatic phase transition
    if (timerCalc.running && !timerCalc.paused) {
        if (timerCalc.phase === 'warning' && lastBellPhase !== 'warning') {
            ringBellSound('warning');
            if (window.JudgeAnalogTimer) window.JudgeAnalogTimer.triggerBellVisual();
            lastBellPhase = 'warning';
        } else if (timerCalc.phase === 'grace' && lastBellPhase !== 'grace') {
            ringBellSound('grace');
            if (window.JudgeAnalogTimer) window.JudgeAnalogTimer.triggerBellVisual();
            lastBellPhase = 'grace';
        } else if (timerCalc.phase === 'overdue' && lastBellPhase !== 'overdue') {
            ringBellSound('overdue');
            if (window.JudgeAnalogTimer) window.JudgeAnalogTimer.triggerBellVisual();
            lastBellPhase = 'overdue';
        } else if (timerCalc.phase === 'standard') {
            lastBellPhase = 'standard';
        }
    } else if (!timerCalc.running) {
        lastBellPhase = null;
    }

    // 7. Update Controls States (Master Controller vs Synchronized Watcher Mode)
    const isMaster = isTimerMasterJudge();
    const masterJudgeKey = getStageTimerMasterJudgeKey();
    const masterJudgeLabel = formatJudgeDisplayLabel(masterJudgeKey);
    const stageName = currentProgram ? (currentProgram.venue || 'Main Stage') : 'Stage';
    const actionsWrap = document.querySelector('.timer-console-actions');
    const hintsWrap = document.querySelector('.timer-console-hints');

    if (!isMaster) {
        // Watcher Mode: Hide primary controls and show dynamic Watcher Mode badge
        if (startBtn) { startBtn.disabled = true; startBtn.style.display = 'none'; }
        if (startBtnBig) { startBtnBig.disabled = true; startBtnBig.style.display = 'none'; }
        if (pauseBtn) { pauseBtn.disabled = true; pauseBtn.style.display = 'none'; }
        if (pauseBtnBig) { pauseBtnBig.disabled = true; pauseBtnBig.style.display = 'none'; }
        if (stopBtn) { stopBtn.disabled = true; stopBtn.style.display = 'none'; }
        if (stopBtnBig) { stopBtnBig.disabled = true; stopBtnBig.style.display = 'none'; }

        let watcherBadge = document.getElementById('judgeTimerWatcherBadge');
        if (!watcherBadge && actionsWrap) {
            watcherBadge = document.createElement('div');
            watcherBadge.id = 'judgeTimerWatcherBadge';
            watcherBadge.className = 'judge-watcher-badge font-600 fs-12 flex items-c gap-2';
            actionsWrap.prepend(watcherBadge);
        }
        if (watcherBadge) {
            watcherBadge.innerHTML = `<span class="badge" style="background:rgba(37,99,235,0.1); color:var(--blue); border:1px solid rgba(37,99,235,0.25); font-weight:700;"><i class="fas fa-eye"></i> Watcher Mode</span> <span class="text-muted">Stage timing controlled by <strong>${escapeHtml(masterJudgeLabel)}</strong> (${escapeHtml(stageName)})</span>`;
        }
        if (hintsWrap) {
            hintsWrap.innerHTML = `<span><i class="fas fa-sync text-blue"></i> Synchronized in real time with <strong>${escapeHtml(masterJudgeLabel)}</strong> (Stage: ${escapeHtml(stageName)})</span>`;
        }
    } else {
        // Controller Mode: Lowest numbered judge on this stage
        let watcherBadge = document.getElementById('judgeTimerWatcherBadge');
        if (watcherBadge) watcherBadge.remove();

        if (startBtn) startBtn.style.display = '';
        if (startBtnBig) startBtnBig.style.display = '';
        if (pauseBtn) pauseBtn.style.display = '';
        if (pauseBtnBig) pauseBtnBig.style.display = '';
        if (stopBtn) stopBtn.style.display = '';
        if (stopBtnBig) stopBtnBig.style.display = '';

        const isTimerActive = timerCalc.running || timerCalc.paused;

        if (isTimerActive) {
            if (startBtn) startBtn.disabled = true;
            if (startBtnBig) startBtnBig.disabled = true;

            if (stopBtn) stopBtn.disabled = false;
            if (stopBtnBig) stopBtnBig.disabled = false;

            if (pauseBtn) pauseBtn.disabled = false;
            if (pauseBtnBig) pauseBtnBig.disabled = false;

            if (timerCalc.paused) {
                if (pauseBtn) {
                    pauseBtn.innerHTML = '<i class="fas fa-play"></i> Resume';
                    pauseBtn.className = 'btn btn-timer-action btn-success';
                    pauseBtn.title = 'Resume Stage Timer';
                }
                if (pauseBtnBig) {
                    pauseBtnBig.innerHTML = '<i class="fas fa-play"></i> Resume';
                    pauseBtnBig.className = 'btn btn-lg btn-success';
                    pauseBtnBig.title = 'Resume Stage Timer';
                }
            } else {
                if (pauseBtn) {
                    pauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
                    pauseBtn.className = 'btn btn-timer-action btn-warning';
                    pauseBtn.title = 'Pause Stage Timer';
                }
                if (pauseBtnBig) {
                    pauseBtnBig.innerHTML = '<i class="fas fa-pause"></i> Pause';
                    pauseBtnBig.className = 'btn btn-lg btn-warning';
                    pauseBtnBig.title = 'Pause Stage Timer';
                }
            }
        } else {
            const canStart = !!currentProgram.active_code;
            if (startBtn) startBtn.disabled = !canStart;
            if (startBtnBig) startBtnBig.disabled = !canStart;

            if (pauseBtn) {
                pauseBtn.disabled = true;
                pauseBtn.innerHTML = '<i class="fas fa-pause"></i> Pause';
                pauseBtn.className = 'btn btn-timer-action btn-secondary';
                pauseBtn.title = 'Pause / Resume Timer';
            }
            if (pauseBtnBig) {
                pauseBtnBig.disabled = true;
                pauseBtnBig.innerHTML = '<i class="fas fa-pause"></i> Pause';
                pauseBtnBig.className = 'btn btn-lg btn-secondary';
                pauseBtnBig.title = 'Pause / Resume Timer';
            }

            if (stopBtn) stopBtn.disabled = true;
            if (stopBtnBig) stopBtnBig.disabled = true;
        }

        if (hintsWrap) {
            if (isJudgeFinalized) {
                hintsWrap.innerHTML = `<span class="text-teal font-600"><i class="fas fa-check-double text-teal"></i> Official marks finalized & submitted to festival records</span>`;
            } else if (allHavePerformed) {
                hintsWrap.innerHTML = `<span class="text-teal font-600"><i class="fas fa-check-circle text-teal"></i> All stage performances completed. Review marks and submit when ready.</span>`;
            } else if (timerCalc.paused) {
                hintsWrap.innerHTML = `<span><i class="fas fa-pause-circle text-amber"></i> Stage timer paused · Click <strong>Resume</strong> to continue timing</span>`;
            } else if (timerCalc.running) {
                hintsWrap.innerHTML = `<span><i class="fas fa-broadcast-tower text-green"></i> Live stage timer running · Synchronized across all screens</span>`;
            } else if (currentProgram.active_code) {
                hintsWrap.innerHTML = `<span><i class="fas fa-microphone text-blue"></i> Candidate on stage. Click <strong>Start Timer</strong> to begin.</span>`;
            } else {
                hintsWrap.innerHTML = `<span><i class="fas fa-info-circle text-blue"></i> Click <strong>Call to Stage</strong> on any row below to cue candidate</span>`;
            }
        }
    }

    // 8. Warning Bell Control
    const bellBtn = document.getElementById('btnJudgeTimerBell');
    if (bellBtn) {
        if (isJudgeFinalized) {
            bellBtn.disabled = true;
            bellBtn.title = 'Evaluation finalized';
        } else {
            bellBtn.disabled = false;
            bellBtn.title = isMaster ? 'Ring Stage Warning Bell' : `Ring Warning Bell (Controlled by ${masterJudgeLabel})`;
        }
    }
}

async function startStageTimer() {
    const masterJudgeKey = getStageTimerMasterJudgeKey();
    const masterLabel = formatJudgeDisplayLabel(masterJudgeKey);
    if (!isTimerMasterJudge()) {
        return showToast(`Only the stage timer controller (${masterLabel}) can start the stage timer.`, "warning");
    }
    if (!currentProgram || !currentProgram.active_code) {
        return showToast("Select a candidate for stage first!", "error");
    }

    const activeReg = (typeof jRegistrations !== 'undefined' && jRegistrations)
        ? jRegistrations.find(r => r.program_id === currentProgram.id && r.lot_code === currentProgram.active_code)
        : null;

    const startLimits = (typeof TimerEngine !== 'undefined' && typeof TimerEngine.getLimits === 'function')
        ? TimerEngine.getLimits(null, currentProgram)
        : { stdMin: 5, graceMin: 1 };
    const timerData = TimerEngine.createRunningState({
        program: currentProgram,
        activeRegId: activeReg ? activeReg.id : null,
        activeCode: currentProgram.active_code,
        stdMin: startLimits.stdMin,
        graceMin: startLimits.graceMin,
        controllerKey: judgeKey
    });

    lastBellPhase = 'standard';
    lastCandidateBannerKey = null; // Force immediate display update
    await FestDB.updateStageTimer(currentProgram.id, timerData);
    currentProgram.timer_state = timerData;
    showToast("Stage Timer Started!", "success");
    updateTimerDisplay();
}

async function handlePauseResumeTimer() {
    const masterJudgeKey = getStageTimerMasterJudgeKey();
    const masterLabel = formatJudgeDisplayLabel(masterJudgeKey);
    if (!isTimerMasterJudge()) {
        return showToast(`Only the stage timer controller (${masterLabel}) can pause or resume the stage timer.`, "warning");
    }
    const ts = currentProgram && currentProgram.timer_state;
    const isTimerActive = ts && (ts.running || ts.paused || ts.status === 'running' || ts.status === 'paused');
    if (!isTimerActive) return;

    const timerState = currentProgram.timer_state;
    const isPaused = (timerState.status === 'paused' || timerState.paused);
    let updated;

    if (isPaused) {
        updated = TimerEngine.createResumedState(timerState);
        showToast("Stage Timer Resumed", "info");
    } else {
        updated = TimerEngine.createPausedState(timerState);
        showToast("Stage Timer Paused", "info");
    }

    lastCandidateBannerKey = null; // Force immediate display update
    await FestDB.updateStageTimer(currentProgram.id, updated);
    currentProgram.timer_state = updated;
    updateTimerDisplay();
}

async function stopStageTimer() {
    const masterJudgeKey = getStageTimerMasterJudgeKey();
    const masterLabel = formatJudgeDisplayLabel(masterJudgeKey);
    if (!isTimerMasterJudge()) {
        return showToast(`Only the stage timer controller (${masterLabel}) can stop the stage timer.`, "warning");
    }
    if (!currentProgram || !currentProgram.timer_state || (!currentProgram.timer_state.running && currentProgram.timer_state.status !== 'running' && currentProgram.timer_state.status !== 'paused' && !currentProgram.timer_state.paused)) return;

    const timerState = currentProgram.timer_state;
    const updated = TimerEngine.createFinishedState(timerState);
    const elapsedSec = updated.final_elapsed || 0;
    const formattedDuration = TimerEngine.formatDuration(elapsedSec);

    // Save duration to all candidates with this active registration or lot code (supports solo & group items)
    const matchingRegs = (typeof jRegistrations !== 'undefined' && jRegistrations)
        ? jRegistrations.filter(r => r.program_id === currentProgram.id && (
            (timerState.active_registration_id && r.id === timerState.active_registration_id) ||
            (currentProgram.active_code && r.lot_code === currentProgram.active_code)
        ))
        : [];

    for (const r of matchingRegs) {
        await FestDB.updateDuration(r.id, formattedDuration);
        r.duration_used = formattedDuration;
    }

    // Stop timer in DB and clear active_code
    await FestDB.updateStageTimer(currentProgram.id, { ...updated, active_code: null });
    currentProgram.timer_state = updated;
    currentProgram.active_code = null;
    lastBellPhase = null;
    lastCandidateBannerKey = null; // Force immediate display update
    if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.resetToStandby === 'function') {
        window.JudgeAnalogTimer.resetToStandby();
    }
    updateTimerDisplay();
    renderScoringTable();

    showToast(`Timer stopped! Performance duration: ${formattedDuration}`, "success");
    await loadJudgeData(false);
}

window.updateTimerDisplay = updateTimerDisplay;
window.startStageTimer = startStageTimer;
window.handlePauseResumeTimer = handlePauseResumeTimer;
window.stopStageTimer = stopStageTimer;
window.triggerManualBell = triggerManualBell;
window.handleSetActiveForStage = handleSetActiveForStage;

// ------------------------------------------------------------------------------
// "MY RANK PREVIEW" SUMMARY MODAL
// ------------------------------------------------------------------------------
function openRankPreviewModal() {
    if (!currentProgram) return;

    const evaluable = getEvaluableCandidates();
    const myScored = [];

    evaluable.forEach(reg => {
        const mem = jMembers.find(m => m.id === reg.member_id) || {};
        const scoreObj = getCandidateScoreObj(reg, currentProgram, judgeKey);
        if (scoreObj && scoreObj.score_val !== undefined && scoreObj.score_val !== null && scoreObj.score_val !== '') {
            myScored.push({
                reg,
                mem,
                score_val: parseFloat(scoreObj.score_val),
                criteria_scores: scoreObj.criteria_scores || {}
            });
        }
    });

    // Sort descending by score_val
    myScored.sort((a, b) => b.score_val - a.score_val);

    const reqLot = isProgramRequiresLot(currentProgram);
    const effectiveMode = getEffectiveBlindMode(currentProgram);

    // Ensure preview table headers match current program & effective mode
    renderJudgeTableHeaders();

    const tbody = document.getElementById('judgeRankPreviewTableBody');
    const tieAlert = document.getElementById('judgeRankTieAlert');
    const tieMsg = document.getElementById('judgeRankTieMessage');
    const statsEl = document.getElementById('judgeRankSummaryStats');
    if (!tbody) return;

    tbody.innerHTML = '';

    updateBlindModeUI();

    const colSpan = (effectiveMode === 'full') ? 4 : (reqLot ? 5 : 4);

    if (myScored.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${colSpan}" class="text-center text-muted p-4">No candidates evaluated yet. Complete scoring to preview ranks.</td></tr>`;
        if (tieAlert) tieAlert.classList.add('hidden');
        if (statsEl) statsEl.innerText = '';
        document.getElementById('judgeRankPreviewModal').classList.remove('hidden');
        return;
    }

    // Check for ties
    const scoreCounts = {};
    myScored.forEach(c => {
        scoreCounts[c.score_val] = (scoreCounts[c.score_val] || 0) + 1;
    });
    const tiedScores = Object.keys(scoreCounts).filter(k => scoreCounts[k] > 1);

    if (tiedScores.length > 0 && tieAlert && tieMsg) {
        tieAlert.classList.remove('hidden');
        tieMsg.innerText = `Tie detected on mark ${tiedScores.join(', ')}. Multiple candidates share the same score.`;
    } else if (tieAlert) {
        tieAlert.classList.add('hidden');
    }

    // Render ranks with badges
    let currentRank = 1;
    myScored.forEach((item, idx) => {
        if (idx > 0 && item.score_val < myScored[idx - 1].score_val) {
            currentRank = idx + 1;
        }

        let rankBadge = `<span class="badge badge-neutral fs-11">${currentRank}</span>`;
        if (currentRank === 1) rankBadge = '<span class="badge badge-amber font-700">🥇 1st</span>';
        else if (currentRank === 2) rankBadge = '<span class="badge badge-blue font-700">🥈 2nd</span>';
        else if (currentRank === 3) rankBadge = '<span class="badge badge-violet font-700">🥉 3rd</span>';

        const isTied = tiedScores.includes(item.score_val.toString());
        const rowStyle = isTied ? 'background: rgba(245, 158, 11, 0.08);' : '';

        // Criteria pills
        const critPills = Object.entries(item.criteria_scores)
            .filter(([k]) => k !== '_remarks')
            .map(([k, v]) => `<span class="badge badge-neutral fs-11">${escapeHtml(k)}: ${v}</span>`)
            .join(' ');

        let identityColsHtml = '';
        const isGrp = !!item.reg._isGroupLot;
        const chestDisplay = isGrp ? (item.reg._combinedChestNos || '-') : (item.mem.chest_number || '-');
        const nameDisplay = isGrp ? (item.reg._teamName || item.reg._combinedNames || 'Group Team') : (item.mem.name || 'Candidate');
        const teamDisplay = isGrp ? (item.reg._combinedNames || '') : (item.mem.team_name || '');

        if (effectiveMode === 'full') {
            identityColsHtml = `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>`;
        } else if (effectiveMode === 'chest_only') {
            const lotCell = reqLot ? `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>` : '';
            const chestCell = `<td style="text-align:center;"><span class="font-mono font-700 fs-12">${escapeHtml(chestDisplay)}</span></td>`;
            identityColsHtml = `${lotCell}${chestCell}`;
        } else if (effectiveMode === 'name_only') {
            const lotCell = reqLot ? `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>` : '';
            const nameCell = `<td><div class="font-600">${escapeHtml(nameDisplay)}</div>${teamDisplay ? `<div class="text-xs text-muted mt-05">${escapeHtml(teamDisplay)}</div>` : ''}</td>`;
            identityColsHtml = `${lotCell}${nameCell}`;
        } else {
            const lotCell = reqLot ? `<td style="text-align:center;"><span class="lot-badge font-mono font-700">${escapeHtml(item.reg.lot_code || '-')}</span></td>` : '';
            const candCell = `
                <td class="candidate-secret-col">
                    <div class="font-600">${escapeHtml(nameDisplay)}</div>
                    ${chestDisplay && chestDisplay !== '-' ? `<div class="text-xs text-muted mt-05">Chest: #${escapeHtml(chestDisplay)}${teamDisplay ? ' · ' + escapeHtml(teamDisplay) : ''}</div>` : (teamDisplay ? `<div class="text-xs text-muted mt-05">${escapeHtml(teamDisplay)}</div>` : '')}
                </td>
            `;
            identityColsHtml = `${lotCell}${candCell}`;
        }

        tbody.innerHTML += `
            <tr style="${rowStyle}">
                <td style="text-align:center;">${rankBadge}</td>
                ${identityColsHtml}
                <td><div class="flex gap-1 wrap">${critPills}</div></td>
                <td style="text-align:right;"><b class="font-mono fs-16 text-blue">${item.score_val.toFixed(1)}</b></td>
            </tr>
        `;
    });

    // Summary statistics
    if (statsEl) {
        const scoresArr = myScored.map(s => s.score_val);
        const maxScore = Math.max(...scoresArr).toFixed(1);
        const minScore = Math.min(...scoresArr).toFixed(1);
        const avgScore = (scoresArr.reduce((a, b) => a + b, 0) / scoresArr.length).toFixed(1);
        statsEl.innerText = `Evaluated: ${myScored.length} | Highest: ${maxScore} | Lowest: ${minScore} | Average: ${avgScore}`;
    }

    document.getElementById('judgeRankPreviewModal').classList.remove('hidden');
}

function closeRankPreviewModal() {
    document.getElementById('judgeRankPreviewModal').classList.add('hidden');
}



// ------------------------------------------------------------------------------
// CALL ADMIN ASSISTANCE BELL & SEND EVALUATION APPRECIATION
// ------------------------------------------------------------------------------
let thankYouTimer = null;

function triggerCallAdmin() {
    const judgeName = getOfficialJudgeName();
    const progName = currentProgram ? currentProgram.name : 'All Events / Judging Desk';
    const venue = currentProgram ? (currentProgram.venue || 'Main Stage') : 'Judging Desk';

    const payload = {
        judgeKey: judgeKey || 'JUDGE 01',
        judgeName: judgeName,
        programName: progName,
        venue: venue,
        timestamp: Date.now()
    };

    // Broadcast across tabs and network
    if (typeof FestDB !== 'undefined' && typeof FestDB.broadcastRealtime === 'function') {
        FestDB.broadcastRealtime('JUDGE_CALL_ADMIN', payload);
    }

    // Visual & audio feedback for judge
    const btn = document.getElementById('btnCallAdmin');
    if (btn) {
        btn.classList.add('calling');
        const oldHtml = btn.innerHTML;
        btn.innerHTML = `<i class="fas fa-bell fa-shake text-danger"></i> Alerting Admin...`;
        btn.disabled = true;
        setTimeout(() => {
            btn.classList.remove('calling');
            btn.innerHTML = `<i class="fas fa-check text-green"></i> Admin Alerted!`;
            setTimeout(() => {
                btn.innerHTML = oldHtml;
                btn.disabled = false;
            }, 3000);
        }, 800);
    }

    // Play local soft tone confirmation
    try {
        const ctx = getAudioContext();
        if (ctx && !isAudioMuted) {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(660, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.2);
            gain.gain.setValueAtTime(0.2, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.35);
        }
    } catch (_) {}

    showToast(`Urgent alert sent to Fest Admin for ${judgeName} (${progName})!`, 'info');
}
window.triggerCallAdmin = triggerCallAdmin;

function playAppreciationChime() {
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6 arpeggio
        notes.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            const startTime = ctx.currentTime + (idx * 0.11);
            osc.frequency.setValueAtTime(freq, startTime);
            gain.gain.setValueAtTime(0.001, startTime);
            gain.gain.linearRampToValueAtTime(0.25, startTime + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.5);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(startTime);
            osc.stop(startTime + 0.55);
        });
    } catch (_) {}
}

let _finalizeModalResolver = null;

function promptFinalizeEvaluation({ progName, totalScored, totalActive, isGroup = false }) {
    return new Promise((resolve) => {
        _finalizeModalResolver = resolve;
        const modal = document.getElementById('judgeFinalizeModal');
        const candWord = isGroup ? (totalActive === 1 ? 'team' : 'teams') : (totalActive === 1 ? 'candidate' : 'candidates');
        if (!modal) {
            // Fallback to browser confirm if modal DOM is missing
            const fallbackMsg = totalScored < totalActive
                ? `Notice: You have evaluated ${totalScored} of ${totalActive} ${candWord} for "${progName}". Unscored ${candWord} will be recorded as "Participated" (Unranked) without championship points.\n\nDo you wish to submit and officially finalize your evaluation now?`
                : `You have evaluated all ${totalActive} ${candWord} for "${progName}".\n\nDo you wish to submit and officially finalize your evaluation now?`;
            resolve(confirm(fallbackMsg));
            return;
        }

        const isIncomplete = totalScored < totalActive;
        const progNameEl = document.getElementById('finalizeModalProgName');
        const iconWrapEl = document.getElementById('finalizeModalIconWrap');
        const titleEl = document.getElementById('finalizeModalTitle');
        const countTextEl = document.getElementById('finalizeModalCountText');
        const pctEl = document.getElementById('finalizeModalPct');
        const progressBar = document.getElementById('finalizeModalProgressBar');
        const noticeWrapEl = document.getElementById('finalizeModalNoticeWrap');
        const noticeTextEl = document.getElementById('finalizeModalNoticeText');
        const submitBtn = document.getElementById('btnFinalizeSubmitConfirm');

        if (progNameEl) progNameEl.textContent = progName;

        const pct = totalActive > 0 ? Math.min(100, Math.round((totalScored / totalActive) * 100)) : 100;

        if (countTextEl) {
            countTextEl.innerHTML = `<strong>${totalScored}</strong> of <strong>${totalActive}</strong> ${candWord} evaluated`;
        }
        if (pctEl) {
            pctEl.textContent = `${pct}%`;
        }
        if (progressBar) {
            progressBar.style.width = `${pct}%`;
            progressBar.className = `eval-finalize-progress-bar ${isIncomplete ? 'is-warning' : 'is-complete'}`;
        }

        if (isIncomplete) {
            const unscoredCount = totalActive - totalScored;
            const unscoredWord = isGroup ? (unscoredCount === 1 ? 'team' : 'teams') : (unscoredCount === 1 ? 'candidate' : 'candidates');

            if (iconWrapEl) {
                iconWrapEl.className = 'eval-finalize-icon-circle is-warning';
                iconWrapEl.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';
            }
            if (titleEl) titleEl.textContent = 'Incomplete Evaluation';
            if (noticeWrapEl) noticeWrapEl.className = 'eval-finalize-notice is-warning';
            if (noticeTextEl) {
                noticeTextEl.innerHTML = `Unscored ${unscoredWord} (${unscoredCount}) will be recorded as <strong>"Participated" (Unranked)</strong> without championship points.`;
            }
            if (submitBtn) {
                submitBtn.className = 'eval-finalize-btn-confirm is-warning';
                submitBtn.innerHTML = '<i class="fas fa-check-double"></i> Submit & Finalize Anyway';
            }
        } else {
            if (iconWrapEl) {
                iconWrapEl.className = 'eval-finalize-icon-circle is-complete';
                iconWrapEl.innerHTML = '<i class="fas fa-clipboard-check"></i>';
            }
            if (titleEl) titleEl.textContent = 'Submit Final Evaluation';
            if (noticeWrapEl) noticeWrapEl.className = 'eval-finalize-notice is-complete';
            if (noticeTextEl) {
                noticeTextEl.innerHTML = isGroup
                    ? `All team scores are complete. Once submitted, your markings will be securely locked and synced with central administration.`
                    : `All candidate scores are complete. Once submitted, your markings will be securely locked and synced with central administration.`;
            }
            if (submitBtn) {
                submitBtn.className = 'eval-finalize-btn-confirm is-complete';
                submitBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Yes, Finalize & Submit';
            }
        }

        modal.classList.remove('hidden');
    });
}

function resolveFinalizeModal(proceed) {
    const modal = document.getElementById('judgeFinalizeModal');
    if (modal) modal.classList.add('hidden');
    if (typeof _finalizeModalResolver === 'function') {
        const res = _finalizeModalResolver;
        _finalizeModalResolver = null;
        res(!!proceed);
    }
}
window.resolveFinalizeModal = resolveFinalizeModal;
window.promptFinalizeEvaluation = promptFinalizeEvaluation;

async function handleSendEvaluation() {
    if (!currentProgram) {
        showToast("Select a programme first to finalize evaluation.", "error");
        return;
    }

    if (isProgramFinalizedForJudge(currentProgram.id, judgeKey)) {
        showToast("Evaluation is already finalized and submitted.", "info");
        return;
    }

    // 1. Flush any pending criteria inputs in the DOM to ensure latest typed marks are persisted before submission
    const activeCandidates = getGroupedProgramCandidates(currentProgram, true);
    for (const reg of activeCandidates) {
        await handleSaveCandidateCriteria(reg.id, null, true);
    }

    const judgeName = getOfficialJudgeName();
    const progName = currentProgram.name || 'Programme';
    const isGroupProg = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(currentProgram) : false;

    // 2. Count evaluated candidates
    const scoredCandidates = activeCandidates.filter(r => getCandidateEvaluationStatus(r));
    const totalActive = activeCandidates.length;
    const totalScored = scoredCandidates.length;

    if (totalScored === 0 && totalActive > 0) {
        showToast("No candidate marks have been recorded! Please enter criteria marks before finalizing.", "error");
        return;
    }

    const proceed = await promptFinalizeEvaluation({ progName, totalScored, totalActive, isGroup: isGroupProg });
    if (!proceed) return;

    // Call FestDB to persist official submission
    try {
        await FestDB.submitJudgeEvaluation(currentProgram.id, judgeKey, judgeName, totalScored);
        // Auto-end stage on this judge station: clear any active performer & reset clock
        if (currentProgram.active_code || (currentProgram.timer_state && (currentProgram.timer_state.running || currentProgram.timer_state.status === 'running'))) {
            currentProgram.active_code = null;
            currentProgram.timer_state = null;
            lastCandidateBannerKey = null;
            if (window.JudgeAnalogTimer && typeof window.JudgeAnalogTimer.resetToStandby === 'function') {
                window.JudgeAnalogTimer.resetToStandby();
            }
        }
    } catch (err) {
        console.error("Error finalizing judge submission:", err);
        showToast("Error submitting evaluation: " + err.message, "error");
        return;
    }

    // Refresh judge data so local state, desk, and banners reflect finalized status
    await loadJudgeData(false);

    // Populate Thank You modal
    const thankJudge = document.getElementById('thankYouJudgeName');
    const thankProg = document.getElementById('thankYouProgramName');
    const modal = document.getElementById('judgeThankYouModal');
    const progressBar = document.getElementById('thankYouProgressBar');

    if (thankJudge) thankJudge.innerText = judgeName;
    if (thankProg) thankProg.innerText = progName;

    if (modal) modal.classList.remove('hidden');

    // Trigger smooth auto-return progress bar
    if (progressBar) {
        progressBar.style.transition = 'none';
        progressBar.style.width = '0%';
        setTimeout(() => {
            progressBar.style.transition = 'width 2.2s cubic-bezier(0.4, 0, 0.2, 1)';
            progressBar.style.width = '100%';
        }, 40);
    }

    // Play appreciation chime
    if (!isAudioMuted) {
        playAppreciationChime();
    }

    // Clear any existing timer
    if (thankYouTimer) clearTimeout(thankYouTimer);

    // Automatically transition to dashboard after 2.2s without requiring any click
    thankYouTimer = setTimeout(() => {
        closeThankYouModalAndReturn();
    }, 2200);

    showToast(`Evaluation officially finalized! Thank you, ${judgeName}.`, 'success');
}
window.handleSendEvaluation = handleSendEvaluation;

async function handleReopenEvaluationByJudge() {
    if (!currentProgram) return;
    try {
        await FestDB.reopenJudgeSubmission(currentProgram.id, judgeKey);
        await loadJudgeData(false);
        showToast("🔓 Evaluation unlocked for revision! You can now adjust criteria marks.", "success");
    } catch (err) {
        showToast("Error reopening evaluation: " + err.message, "error");
    }
}
window.handleReopenEvaluationByJudge = handleReopenEvaluationByJudge;

function closeThankYouModalAndReturn() {
    if (thankYouTimer) {
        clearTimeout(thankYouTimer);
        thankYouTimer = null;
    }
    const modal = document.getElementById('judgeThankYouModal');
    if (modal) modal.classList.add('hidden');
    backToDashboard();
}
window.closeThankYouModalAndReturn = closeThankYouModalAndReturn;

// ==============================================================================
// JUDGE COMMUNICATIONS & DISPATCH CENTER (Chat Space, Broadcast Archive & Chimes)
// ==============================================================================

async function loadJudgeCommunications() {
    try {
        if (typeof FestDB === 'undefined' || typeof FestDB.getCommunications !== 'function') return;
        const all = await FestDB.getCommunications();
        jCommunications = (all || []).filter(c => FestDB.isMessageForCurrentSession(c, session));
        updateJudgeNotifBadge();
        renderJudgeArchiveList();
        renderJudgeChatSpace();

        // If there is an unread admin message that hasn't been shown yet in this session, show the latest one
        const unreadAdminMsgs = jCommunications.filter(c => 
            c.sender_role === 'admin' && 
            !(c.read_by || []).includes(judgeKey) &&
            !jShownFrontNotifIds.has(c.id)
        );
        if (unreadAdminMsgs.length > 0) {
            const latest = unreadAdminMsgs[unreadAdminMsgs.length - 1];
            showJudgeFrontNotification(latest);
        }
    } catch (err) {
        console.warn('Could not load judge communications:', err);
    }
}
window.loadJudgeCommunications = loadJudgeCommunications;

function handleIncomingJudgeCommunication(comm) {
    if (!FestDB.isMessageForCurrentSession(comm, session)) return;

    const existingIdx = (jCommunications || []).findIndex(c => c.id === comm.id);
    if (existingIdx >= 0) {
        jCommunications[existingIdx] = comm;
    } else {
        jCommunications.push(comm);
    }

    updateJudgeNotifBadge();
    renderJudgeArchiveList();

    // Check if chat drawer is open
    const chatDrawer = document.getElementById('judgeChatDrawer');
    const isChatOpen = chatDrawer && !chatDrawer.classList.contains('hidden');

    if (comm.recipient_type === 'direct_judge') {
        if (isChatOpen) {
            renderJudgeChatSpace();
            if (comm.sender_role === 'admin') {
                FestDB.markCommunicationRead(comm.id, judgeKey).catch(() => {});
                if (FestDB.playNotificationChime && !isAudioMuted) {
                    FestDB.playNotificationChime(comm.priority || 'normal');
                }
            }
            return;
        }
    }

    // If sent by admin, chime and pop up front-of-app card
    if (comm.sender_role === 'admin') {
        if (FestDB.playNotificationChime && !isAudioMuted) {
            FestDB.playNotificationChime(comm.priority || 'normal');
        }
        showJudgeFrontNotification(comm);
    }
}

function handleCommunicationReadEvent(data) {
    if (!data || !data.commId) return;
    const found = (jCommunications || []).find(c => c.id === data.commId);
    if (found) {
        found.read_by = data.read_by || [];
        updateJudgeNotifBadge();
        renderJudgeArchiveList();
        renderJudgeChatSpace();
    }
}

function handleCommunicationDeletedEvent(data) {
    if (!data || !data.commId) return;
    jCommunications = (jCommunications || []).filter(c => c.id !== data.commId);
    if (jActiveFrontNotif && jActiveFrontNotif.id === data.commId) {
        dismissJudgeFrontNotification();
    }
    updateJudgeNotifBadge();
    renderJudgeArchiveList();
    renderJudgeChatSpace();
}

let _judgeFrontTimerInterval = null;

function showJudgeFrontNotification(comm) {
    if (!comm) return;
    jActiveFrontNotif = comm;
    jShownFrontNotifIds.add(comm.id);

    const backdrop = document.getElementById('judgeFrontNotifBackdrop');
    const header = document.getElementById('judgeFrontNotifHeader');
    const prioLabel = document.getElementById('judgeFrontNotifPrioLabel');
    const icon = document.getElementById('judgeFrontNotifIcon');
    const titleEl = document.getElementById('judgeFrontNotifTitle');
    const msgEl = document.getElementById('judgeFrontNotifMessage');
    const senderEl = document.getElementById('judgeFrontNotifSender');
    const timeEl = document.getElementById('judgeFrontNotifTime');
    const replyBox = document.getElementById('judgeFrontReplyBox');
    const replyInput = document.getElementById('judgeFrontReplyInput');
    const primaryBtn = document.getElementById('judgeFrontPrimaryBtn');
    const openChatBtn = document.getElementById('judgeFrontOpenChatBtn');

    if (!backdrop) return;

    if (_judgeFrontTimerInterval) {
        clearInterval(_judgeFrontTimerInterval);
        _judgeFrontTimerInterval = null;
    }

    const timerBanner = document.getElementById('judgeFrontTimerBanner');
    const timerDigits = document.getElementById('judgeFrontTimerDigits');
    const timerFill = document.getElementById('judgeFrontTimerFill');
    const timerSubtext = document.getElementById('judgeFrontTimerSubtext');

    const timerInfo = FestDB && FestDB.getCommTimerInfo ? FestDB.getCommTimerInfo(comm) : null;
    if (timerInfo && timerInfo.expires_at && timerBanner && timerDigits) {
        timerBanner.classList.remove('hidden', 'front-notif-timer-banner--expired');
        const expiresMs = new Date(timerInfo.expires_at).getTime();
        const totalDurationMs = Math.max(1000, (timerInfo.seconds || (timerInfo.minutes * 60)) * 1000);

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
                if (timerSubtext) timerSubtext.innerText = 'Active countdown';
            } else {
                timerDigits.innerText = '00:00';
                if (timerFill) timerFill.style.width = '0%';
                if (timerSubtext) timerSubtext.innerText = '⏰ Time Expired / Session Due';
                timerBanner.classList.add('front-notif-timer-banner--expired');
                if (_judgeFrontTimerInterval) {
                    clearInterval(_judgeFrontTimerInterval);
                    _judgeFrontTimerInterval = null;
                }
            }
        };

        updateCountdown();
        _judgeFrontTimerInterval = setInterval(updateCountdown, 1000);
    } else if (timerBanner) {
        timerBanner.classList.add('hidden');
    }

    const isBroadcast = comm.recipient_type && comm.recipient_type.startsWith('broadcast');

    if (header) {
        header.className = 'front-notif-header';
        if (comm.priority === 'urgent') {
            header.classList.add('front-notif-header--urgent');
            if (prioLabel) prioLabel.innerText = isBroadcast ? 'URGENT BROADCAST ALERT' : 'URGENT DESK MESSAGE';
            if (icon) icon.className = 'fas fa-bolt';
        } else if (comm.priority === 'alert') {
            header.classList.add('front-notif-header--alert');
            if (prioLabel) prioLabel.innerText = isBroadcast ? 'STAGE ALERT' : 'DESK NOTICE';
            if (icon) icon.className = 'fas fa-exclamation-triangle';
        } else {
            header.classList.add('front-notif-header--normal');
            if (prioLabel) prioLabel.innerText = isBroadcast ? 'FESTIVAL BROADCAST' : 'DIRECT DESK MESSAGE';
            if (icon) icon.className = isBroadcast ? 'fas fa-bullhorn' : 'fas fa-comments';
        }
    }

    const cleanMsg = FestDB && FestDB.getCleanMessage ? FestDB.getCleanMessage(comm.message) : String(comm.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();
    if (titleEl) titleEl.innerText = comm.title || (isBroadcast ? 'Festival Announcement' : 'Message from Admin');
    if (msgEl) msgEl.innerText = cleanMsg;
    if (senderEl) senderEl.innerText = comm.sender_name || 'Central Admin';
    if (timeEl) timeEl.innerText = comm.created_at ? new Date(comm.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';
    if (replyInput) replyInput.value = '';

    if (isBroadcast) {
        if (replyBox) replyBox.style.display = 'none';
        if (openChatBtn) openChatBtn.style.display = 'none';
        if (primaryBtn) {
            primaryBtn.innerHTML = '<i class="fas fa-check-circle"></i> Acknowledge &amp; Archive';
            primaryBtn.style.display = '';
        }
    } else {
        if (replyBox) replyBox.style.display = 'flex';
        if (openChatBtn) openChatBtn.style.display = 'inline-flex';
        if (primaryBtn) {
            primaryBtn.innerHTML = '<i class="fas fa-check"></i> Close';
            primaryBtn.style.display = '';
        }
    }

    backdrop.classList.remove('hidden');
}

window.dismissJudgeFrontNotification = async function() {
    if (_judgeFrontTimerInterval) {
        clearInterval(_judgeFrontTimerInterval);
        _judgeFrontTimerInterval = null;
    }

    const backdrop = document.getElementById('judgeFrontNotifBackdrop');
    if (backdrop) backdrop.classList.add('hidden');

    if (jActiveFrontNotif) {
        const commId = jActiveFrontNotif.id;
        try {
            await FestDB.markCommunicationRead(commId, judgeKey);
            const found = (jCommunications || []).find(c => c.id === commId);
            if (found) {
                found.read_by = found.read_by || [];
                if (!found.read_by.includes(judgeKey)) found.read_by.push(judgeKey);
            }
        } catch (e) {
            console.warn('Could not mark communication read:', e);
        }
        jActiveFrontNotif = null;
        updateJudgeNotifBadge();
        renderJudgeArchiveList();
        renderJudgeChatSpace();
    }
};

window.sendJudgeFrontReply = async function() {
    const input = document.getElementById('judgeFrontReplyInput');
    const replyBtn = document.getElementById('judgeFrontReplyBtn');
    const text = (input ? input.value : '').trim();
    if (!text) {
        showToast('Please type a reply message.', 'error');
        return;
    }

    if (replyBtn) {
        replyBtn.disabled = true;
        replyBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    try {
        const officialName = document.getElementById('judgeOfficialName')?.innerText || session.judgeName || `Chair ${judgeKey}`;
        const newMsg = await FestDB.sendCommunication({
            sender_role: 'judge',
            sender_id: judgeKey,
            sender_name: officialName,
            recipient_type: 'direct_judge',
            recipient_id: judgeKey,
            recipient_name: 'Central Admin',
            title: `Reply from ${officialName}`,
            message: text,
            priority: 'normal',
            type: 'chat',
            reply_to_id: jActiveFrontNotif ? jActiveFrontNotif.id : null
        });

        const existingIdx = (jCommunications || []).findIndex(c => c.id === newMsg.id);
        if (existingIdx >= 0) {
            jCommunications[existingIdx] = newMsg;
        } else {
            jCommunications.push(newMsg);
        }

        showToast('Reply dispatched to Central Admin!', 'success');
        if (input) input.value = '';
        await dismissJudgeFrontNotification();
        renderJudgeChatSpace();
    } catch (err) {
        showToast('Error sending reply: ' + err.message, 'error');
    } finally {
        if (replyBtn) {
            replyBtn.disabled = false;
            replyBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Reply';
        }
    }
};

window.openJudgeChatSpaceFromNotif = function() {
    dismissJudgeFrontNotification();
    openJudgeChatSpace();
};

function updateJudgeNotifBadge() {
    const notifBadge = document.getElementById('judgeNotifBadge');
    const chatBadge = document.getElementById('judgeChatBadge');

    // 1. Unread broadcasts
    const unreadBroadcasts = (jCommunications || []).filter(c => 
        (c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_judges') &&
        !(c.read_by || []).includes(judgeKey)
    ).length;

    if (notifBadge) {
        if (unreadBroadcasts > 0) {
            notifBadge.innerText = unreadBroadcasts > 9 ? '9+' : unreadBroadcasts;
            notifBadge.style.display = 'inline-block';
        } else {
            notifBadge.style.display = 'none';
        }
    }

    // 2. Unread direct chats from admin
    const unreadChats = (jCommunications || []).filter(c => 
        c.recipient_type === 'direct_judge' &&
        c.recipient_id === judgeKey &&
        c.sender_role === 'admin' &&
        !(c.read_by || []).includes(judgeKey)
    ).length;

    if (chatBadge) {
        if (unreadChats > 0) {
            chatBadge.innerText = unreadChats > 9 ? '9+' : unreadChats;
            chatBadge.style.display = 'inline-block';
        } else {
            chatBadge.style.display = 'none';
        }
    }

    const dockChatBadge = document.getElementById('judgeDockChatBadge');
    if (dockChatBadge) {
        if (unreadChats > 0) {
            dockChatBadge.innerText = unreadChats > 9 ? '9+' : unreadChats;
            dockChatBadge.style.display = 'inline-block';
        } else {
            dockChatBadge.style.display = 'none';
        }
    }
}

// ------------------------------------------------------------------------------
// ONLY BROADCAST ANNOUNCEMENTS ARE ARCHIVED HERE
// ------------------------------------------------------------------------------
function renderJudgeArchiveList() {
    const listEl = document.getElementById('judgeNotifDrawerList');
    if (!listEl) return;

    // Filter strictly broadcasts
    const broadcasts = (jCommunications || []).filter(c => 
        c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_judges'
    ).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

    if (broadcasts.length === 0) {
        listEl.innerHTML = `
            <div style="text-align: center; padding: 40px 16px; color: var(--text-muted);">
                <i class="fas fa-bullhorn text-dim fs-24 mb-2"></i>
                <div class="font-700 fs-13 text-0">No Broadcast Announcements</div>
                <div class="fs-11">Official festival alerts and stage notices will be archived here.</div>
            </div>
        `;
        return;
    }

    let html = '';
    broadcasts.forEach(c => {
        const isUrgent = c.priority === 'urgent';
        const isAlert = c.priority === 'alert';
        const prioClass = isUrgent ? 'notif-drawer-item--urgent' : (isAlert ? 'notif-drawer-item--alert' : '');
        const timeStr = c.created_at ? new Date(c.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent';
        const isRead = (c.read_by || []).includes(judgeKey);
        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)
            ? FestDB.getCleanMessage(c.message)
            : String(c.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();

        html += `
            <div class="notif-drawer-item ${prioClass}" onclick="handleDrawerItemClick('${c.id}')">
                <div class="notif-drawer-item-title flex-between">
                    <span>${escapeHtml(c.title || 'Broadcast Announcement')}</span>
                    ${!isRead ? '<span class="badge badge-red fs-10" style="padding: 1px 6px;">NEW</span>' : ''}
                </div>
                <div class="notif-drawer-item-msg">${escapeHtml(cleanMsg)}</div>
                <div class="notif-drawer-item-meta">
                    <span>${escapeHtml(c.sender_name || 'Central Admin')}</span>
                    <span>${timeStr}</span>
                </div>
            </div>
        `;
    });

    listEl.innerHTML = html;
}

window.openJudgeCommsDrawer = function() {
    const drawer = document.getElementById('judgeNotifArchiveDrawer');
    if (drawer) {
        renderJudgeArchiveList();
        drawer.classList.remove('hidden');
    }
};

window.closeJudgeCommsDrawer = function() {
    const drawer = document.getElementById('judgeNotifArchiveDrawer');
    if (drawer) drawer.classList.add('hidden');
};

window.handleDrawerItemClick = function(commId) {
    const comm = (jCommunications || []).find(c => c.id === commId);
    if (!comm) return;
    closeJudgeCommsDrawer();
    showJudgeFrontNotification(comm);
};

// ------------------------------------------------------------------------------
// DEDICATED LIVE CHAT SPACE (1-on-1 with Central Admin)
// ------------------------------------------------------------------------------
function renderJudgeChatSpace() {
    const container = document.getElementById('judgeChatThreadBody');
    const containerIntegrated = document.getElementById('judgeChatThreadBodyIntegrated');
    if (!container && !containerIntegrated) return;

    // Filter direct chats between this judge and admin
    const chatMsgs = (jCommunications || []).filter(c => 
        (c.recipient_type === 'direct_judge' && c.recipient_id === judgeKey) ||
        (c.sender_role === 'judge' && c.sender_id === judgeKey)
    ).sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));

    // Deduplicate chatMsgs by message ID AND rapid duplicates
    const seenMsgIds = new Set();
    const uniqueChatMsgs = [];
    chatMsgs.forEach(m => {
        if (!m) return;
        if (m.id && seenMsgIds.has(m.id)) return;
        const isRapidDuplicate = uniqueChatMsgs.some(prev => 
            prev.sender_id === m.sender_id &&
            prev.message === m.message &&
            Math.abs(new Date(prev.created_at || 0).getTime() - new Date(m.created_at || 0).getTime()) < 2000
        );
        if (isRapidDuplicate) return;

        if (m.id) seenMsgIds.add(m.id);
        uniqueChatMsgs.push(m);
    });

    if (uniqueChatMsgs.length === 0) {
        const emptyHtml = `
            <div class="chat-drawer-empty" style="text-align: center; padding: 40px 16px; color: var(--text-muted);">
                <i class="fas fa-comments fs-24 mb-2 text-blue"></i>
                <div class="font-700 fs-14 text-0 mb-1">Direct Chat Desk</div>
                <div class="fs-12">Start a private live conversation with Central Admin. Messages update in real-time.</div>
            </div>
        `;
        if (container) container.innerHTML = emptyHtml;
        if (containerIntegrated) containerIntegrated.innerHTML = emptyHtml;
        return;
    }

    let html = '';
    uniqueChatMsgs.forEach(m => {
        const isMe = m.sender_role === 'judge';
        const rowCls = isMe ? 'comms-msg-row--self' : 'comms-msg-row--desk';
        const bubbleCls = isMe ? 'comms-msg-bubble--self' : 'comms-msg-bubble--desk';
        const prioCls = m.priority === 'urgent' ? 'comms-msg-bubble--urgent' : (m.priority === 'alert' ? 'comms-msg-bubble--alert' : '');
        const timeStr = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now';
        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)
            ? FestDB.getCleanMessage(m.message)
            : String(m.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();

        html += `
            <div class="comms-msg-row ${rowCls}">
                <div class="comms-msg-bubble ${bubbleCls} ${prioCls}">
                    ${m.title && m.title !== 'Direct Message' && !m.title.startsWith('Reply') && !m.title.startsWith('Message') && !m.title.startsWith('Urgent') && !m.title.startsWith('Stage Call') && !m.title.startsWith('Official') ? `<div class="font-800 fs-12 mb-1">${escapeHtml(m.title)}</div>` : ''}
                    <div>${escapeHtml(cleanMsg)}</div>
                </div>
                <div class="comms-msg-meta ${isMe ? 'comms-msg-meta--admin' : ''}">
                    <span>${isMe ? 'You' : escapeHtml(m.sender_name || 'Admin')}</span>
                    <span>·</span>
                    <span>${timeStr}</span>
                    ${isMe ? `<span>·</span><i class="fas fa-check-double text-blue fs-10" title="Sent"></i>` : ''}
                </div>
            </div>
        `;
    });

    if (container) {
        container.innerHTML = html;
        container.scrollTop = container.scrollHeight;
    }
    if (containerIntegrated) {
        containerIntegrated.innerHTML = html;
        containerIntegrated.scrollTop = containerIntegrated.scrollHeight;
    }
}

function handleJudgeChatInputKeyDownIntegrated(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendJudgeChatMessageIntegrated();
    }
}
window.handleJudgeChatInputKeyDownIntegrated = handleJudgeChatInputKeyDownIntegrated;

async function sendJudgeChatMessageIntegrated() {
    const input = document.getElementById('judgeChatInputIntegrated');
    if (!input) return;
    const text = (input.value || '').trim();
    if (!text) return;

    const drawerInput = document.getElementById('judgeChatInput');
    if (drawerInput) drawerInput.value = text;
    input.value = '';
    await sendJudgeChatMessage();
}
window.sendJudgeChatMessageIntegrated = sendJudgeChatMessageIntegrated;

window.openJudgeChatSpace = async function() {
    const drawer = document.getElementById('judgeChatDrawer');
    if (!drawer) return;

    renderJudgeChatSpace();
    drawer.classList.remove('hidden');

    setTimeout(() => {
        const input = document.getElementById('judgeChatInput');
        if (input) input.focus();
    }, 150);

    // Mark unread direct chats as read
    const unreadChats = (jCommunications || []).filter(c => 
        c.recipient_type === 'direct_judge' && 
        c.recipient_id === judgeKey && 
        c.sender_role === 'admin' && 
        !(c.read_by || []).includes(judgeKey)
    );

    for (const c of unreadChats) {
        c.read_by = c.read_by || [];
        if (!c.read_by.includes(judgeKey)) c.read_by.push(judgeKey);
        FestDB.markCommunicationRead(c.id, judgeKey).catch(() => {});
    }

    updateJudgeNotifBadge();
};

window.closeJudgeChatSpace = function() {
    const drawer = document.getElementById('judgeChatDrawer');
    if (drawer) drawer.classList.add('hidden');
};

let _isSendingJudgeMsg = false;
window.handleJudgeChatInputKeyDown = function(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        if (_isSendingJudgeMsg) return;
        sendJudgeChatMessage();
    }
};

window.sendJudgeChatMessage = async function() {
    if (_isSendingJudgeMsg) return;
    const input = document.getElementById('judgeChatInput');
    const sendBtn = document.getElementById('judgeChatSendBtn');
    const text = (input ? input.value : '').trim();
    if (!text) return;

    _isSendingJudgeMsg = true;
    if (sendBtn) {
        sendBtn.disabled = true;
        sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
    }

    try {
        const officialName = document.getElementById('judgeOfficialName')?.innerText || session.judgeName || `Chair ${judgeKey}`;
        const newMsg = await FestDB.sendCommunication({
            sender_role: 'judge',
            sender_id: judgeKey,
            sender_name: officialName,
            recipient_type: 'direct_judge',
            recipient_id: judgeKey,
            recipient_name: 'Central Admin',
            title: `Message from ${officialName}`,
            message: text,
            priority: 'normal',
            type: 'chat'
        });

        const existingIdx = (jCommunications || []).findIndex(c => c.id === newMsg.id);
        if (existingIdx >= 0) {
            jCommunications[existingIdx] = newMsg;
        } else {
            jCommunications.push(newMsg);
        }

        if (input) input.value = '';
        renderJudgeChatSpace();
    } catch (err) {
        showToast('Error sending chat message: ' + err.message, 'error');
    } finally {
        _isSendingJudgeMsg = false;
        if (sendBtn) {
            sendBtn.disabled = false;
            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';
        }
    }
};
