// ==============================================================================

// FEST MANAGER PRO - TEAM LEADER CONTROLLER (ART ALIVE 2026 Edition)

// ==============================================================================



function getLeaderSession() {

    let s = JSON.parse(sessionStorage.getItem('FEST_SESSION') || '{}');

    if (!s || s.role !== 'leader') {

        try {

            const saved = JSON.parse(localStorage.getItem('FEST_LEADER_SAVED_SESSION') || '{}');

            if (saved && saved.role === 'leader') {

                sessionStorage.setItem('FEST_SESSION', JSON.stringify(saved));

                s = saved;

            }

        } catch (_) {}

    }

    return s;

}



let session = getLeaderSession();
if (session && session.teamId) {
    window.gTeamId = session.teamId;
    if (typeof AndroidBridge !== 'undefined' && AndroidBridge.setTeamId) {
        AndroidBridge.setTeamId(session.teamId);
    }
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



function showLeaderLoginOverlay() {

    const overlay = document.getElementById('leaderLoginOverlay');

    const intro = document.getElementById('leaderIntroOverlay');

    if (overlay) overlay.classList.remove('hidden');

    if (intro) intro.classList.add('dismissed');

}



function hideLeaderLoginOverlay() {

    const overlay = document.getElementById('leaderLoginOverlay');

    if (overlay) overlay.classList.add('hidden');

}



function showLoginButtonError(btn, errorMsg = 'Invalid Access Code', defaultHtml = null, inputEl = null) {

    if (!btn) return;

    if (btn._errorTimeout) {

        clearTimeout(btn._errorTimeout);

        btn._errorTimeout = null;

    }

    const restoreHtml = defaultHtml || btn._defaultHtml || 'Sign In to Leader Portal <i class="fas fa-arrow-right ml-1"></i>';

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



async function handleLeaderDirectLogin(e) {

    e.preventDefault();

    const inputEl = document.getElementById('leaderAccessCodeInput');

    const rawInput = (inputEl?.value || '').trim();

    const rememberMe = document.getElementById('leaderRememberMe')?.checked !== false;

    const btn = document.getElementById('btnLeaderLoginSubmit');

    const defaultBtnHtml = 'Sign In to Leader Portal <i class="fas fa-arrow-right ml-1"></i>';



    if (!rawInput) {

        showLoginButtonError(btn, "Please Enter Access Code", defaultBtnHtml, inputEl);

        return showToast("Please enter your Team Leader access code.", "error");

    }



    const codeUpper = rawInput.toUpperCase();



    if (btn) {

        if (btn._errorTimeout) {

            clearTimeout(btn._errorTimeout);

            btn._errorTimeout = null;

        }

        btn.classList.remove('silm-btn-error');

        btn.disabled = true;

        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Verifying...';

    }



    try {

        const teams = await FestDB.getTeams();

        const matchedTeam = teams.find(t => (t.leader_access_code || '').toUpperCase() === codeUpper);



        if (matchedTeam) {

            let leaderName = 'Team Leader';

            try {

                const members = await FestDB.getMembers();

                const leaderMember = members.find(m => m.id === matchedTeam.leader_member_id);

                if (leaderMember) leaderName = leaderMember.name;

            } catch (_) {}



            session = {

                role: 'leader',

                teamId: matchedTeam.id,

                teamName: matchedTeam.name,

                teamCode: matchedTeam.code,

                leaderName: leaderName,

                leaderMemberId: matchedTeam.leader_member_id

            };



            sessionStorage.setItem('FEST_SESSION', JSON.stringify(session));

            if (rememberMe) {

                try { localStorage.setItem('FEST_LEADER_SAVED_SESSION', JSON.stringify(session)); } catch (_) {}

            } else {

                try { localStorage.removeItem('FEST_LEADER_SAVED_SESSION'); } catch (_) {}

            }



            hideLeaderLoginOverlay();

            showToast(`Welcome Leader (${matchedTeam.name})!`, "success");

            leaderAppInitialized = false;

            await initLeaderApp();

            if (btn) {

                btn.disabled = false;

                btn.classList.remove('silm-btn-error');

                btn.innerHTML = defaultBtnHtml;

            }

        } else {

            showLoginButtonError(btn, "Invalid Access Code", defaultBtnHtml, inputEl);

            showToast("Invalid team leader access code. Please verify credentials.", "error");

        }

    } catch (err) {

        console.error("Leader Auth Error:", err);

        showLoginButtonError(btn, "Connection Error", defaultBtnHtml, inputEl);

        showToast("Error verifying credentials. Check connection.", "error");

    } finally {

        if (btn && !btn.classList.contains('silm-btn-error')) {

            btn.disabled = false;

            btn.innerHTML = defaultBtnHtml;

        }

    }

}

window.handleLeaderDirectLogin = handleLeaderDirectLogin;
window.handleLeaderLogin = handleLeaderDirectLogin;



// ── Auto-Adaptive Theme Manager (Syncs with Android System Dark/Light Mode) ──

function getSystemTheme() {
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}

function initLeaderTheme() {
    const saved = localStorage.getItem('FEST_THEME');
    let effectiveTheme;
    if (saved === 'dark' || saved === 'light') {
        effectiveTheme = saved;
    } else {
        effectiveTheme = getSystemTheme();
    }
    document.documentElement.setAttribute('data-theme', effectiveTheme);
    updateLeaderThemeIcon(effectiveTheme, !saved || saved === 'auto');

    // Live Dynamic System Theme Listener: instantly reacts when phone toggles dark mode
    if (window.matchMedia) {
        try {
            const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
            mediaQuery.addEventListener('change', (e) => {
                const currentPref = localStorage.getItem('FEST_THEME');
                if (!currentPref || currentPref === 'auto') {
                    const newTheme = e.matches ? 'dark' : 'light';
                    document.documentElement.setAttribute('data-theme', newTheme);
                    updateLeaderThemeIcon(newTheme, true);
                }
            });
        } catch(err) {}
    }
}

function toggleLeaderTheme() {
    const currentPref = localStorage.getItem('FEST_THEME') || 'auto';
    const currentActual = document.documentElement.getAttribute('data-theme') || getSystemTheme();
    
    // Cycle: Auto (System) -> Dark -> Light -> Auto
    let nextPref;
    let nextActual;
    let label;

    if (currentPref === 'auto') {
        nextPref = currentActual === 'dark' ? 'light' : 'dark';
        nextActual = nextPref;
        label = `Theme locked to ${nextActual} mode`;
    } else if (currentPref === 'dark') {
        nextPref = 'light';
        nextActual = 'light';
        label = `Theme locked to light mode`;
    } else {
        nextPref = 'auto';
        nextActual = getSystemTheme();
        label = `Auto-Adaptive theme enabled (following Android system)`;
    }

    localStorage.setItem('FEST_THEME', nextPref);
    document.documentElement.setAttribute('data-theme', nextActual);
    updateLeaderThemeIcon(nextActual, nextPref === 'auto');
    showToast(label, 'info');
}

function updateLeaderThemeIcon(theme, isAuto) {
    const icon = document.getElementById('leaderThemeIcon');
    const btn = document.getElementById('leaderThemeBtn');
    if (icon) {
        if (isAuto) {
            icon.className = theme === 'dark' ? 'fas fa-circle-half-stroke text-violet' : 'fas fa-circle-half-stroke text-slate';
        } else {
            icon.className = theme === 'dark' ? 'fas fa-sun text-amber' : 'fas fa-moon';
        }
    }
    if (btn) {
        btn.title = isAuto ? 'Theme: Auto-Adaptive (Following system)' : `Theme: Locked to ${theme} mode (Click to change)`;
    }
    const logo = document.getElementById('topbarBrandLogo');
    if (logo) {
        logo.src = theme === 'dark' ? 'art_alive_brand_white.png?v=20261128_crisp' : 'art_alive_brand.png?v=20261128_crisp';
    }
    const introLogo = document.getElementById('introLogoImg');
    if (introLogo) {
        introLogo.src = theme === 'dark' ? 'art_alive_brand_white.png?v=20261128_intro_1' : 'art_alive_brand.png?v=20261128_intro_1';
    }
}

window.toggleLeaderTheme = toggleLeaderTheme;

initLeaderTheme();

// Automatically hide topbar points pill whenever suspense mode is active (never display "Suspense" pill in header)
function checkTopbarSuspense() {
    const badge = document.getElementById('topbarPointsBadge');
    const pts = document.getElementById('tabBarTeamPoints');
    if (badge && pts) {
        const txt = (pts.innerText || pts.textContent || '').trim().toLowerCase();
        if (txt === 'suspense' || txt === '' || txt.includes('suspense')) {
            badge.classList.add('is-hidden');
            badge.setAttribute('data-suspense', 'true');
            badge.style.setProperty('display', 'none', 'important');
        } else {
            badge.classList.remove('is-hidden');
            badge.removeAttribute('data-suspense');
            badge.style.removeProperty('display');
        }
    }
}
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            checkTopbarSuspense();
            const pts = document.getElementById('tabBarTeamPoints');
            if (pts && typeof MutationObserver !== 'undefined') {
                new MutationObserver(checkTopbarSuspense).observe(pts, { childList: true, characterData: true, subtree: true });
            }
        });
    } else {
        checkTopbarSuspense();
        const pts = document.getElementById('tabBarTeamPoints');
        if (pts && typeof MutationObserver !== 'undefined') {
            new MutationObserver(checkTopbarSuspense).observe(pts, { childList: true, characterData: true, subtree: true });
        }
    }
    setTimeout(checkTopbarSuspense, 300);
    setTimeout(checkTopbarSuspense, 1000);
    setTimeout(checkTopbarSuspense, 2500);
}



function updateLeaderConnectionIndicator() {

    const dot = document.getElementById('leaderConnDot');

    const wrap = document.getElementById('leaderConnWrap');

    const isLive = (typeof isSupabaseConfigured === 'function') ? isSupabaseConfigured() : false;

    if (dot) {

        dot.className = isLive ? 'conn-dot live' : 'conn-dot mock';

    }

    if (wrap) {

        wrap.title = isLive ? 'Supabase Live Realtime Active' : 'Local Mock Mode Active';

    }

}

window.updateLeaderConnectionIndicator = updateLeaderConnectionIndicator;



let _leaderRefreshTimer = null;

function debouncedLeaderRefresh(fullReload = false, delayMs = 250) {

    if (_leaderRefreshTimer) clearTimeout(_leaderRefreshTimer);

    _leaderRefreshTimer = setTimeout(() => {

        loadLeaderData(fullReload);

    }, delayMs);

}

window.debouncedLeaderRefresh = debouncedLeaderRefresh;



let lRules = [];

let lTeam = null;

let lTeamMembers = [];

let lPrograms = [];

let lAllRegistrations = [];

let lScores = [];

let lCommunications = [];

let lActiveFrontNotif = null;

let lShownFrontNotifIds = new Set();



let selectedMemberIds = new Set();

let currentProgram = null;

let currentAppStatusFilter = 'all';

let currentActiveTab = 'dashboard';



// Draft Registration & Quota Tracking State

let lDraftRegistrations = {}; // { [programId]: [memberId1, memberId2, ...] }

let lDraftUserModified = false; // Safety flag: true only when user explicitly changed the draft

let lDraftModifiedProgIds = new Set(); // Exact programme IDs explicitly modified in this local draft

let lDraftLastSaved = null;

let lDraftSubmitted = false;

window.currentActiveSquad = '1';

function markDraftProgramModified(progId) {
    if (!progId) return;
    lDraftUserModified = true;
    lDraftSubmitted = false;
    lDraftModifiedProgIds.add(String(progId));
}

function getProgramMaxSquads(prog) {
    if (!prog) return 1;
    // Squads strictly only apply to Group events. Solo events (participants === 1) never have squads!
    const isGroup = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.isGroup === 'function') 
        ? RulesEngine.isGroup(prog) 
        : (prog.is_group || (prog.participants && parseInt(prog.participants, 10) > 1));
    if (!isGroup) return 1;
    if (prog.max_squads && parseInt(prog.max_squads, 10) > 0) {
        return parseInt(prog.max_squads, 10);
    }
    const sr = prog.special_rules || '';
    const match = sr.match(/\[squads:(\d+)\]/i);
    if (match && match[1]) {
        return parseInt(match[1], 10) || 1;
    }
    if (typeof FestDB !== 'undefined' && typeof FestDB.getMaxSquadsMap === 'function') {
        const map = FestDB.getMaxSquadsMap();
        if (map[prog.id]) return parseInt(map[prog.id], 10) || 1;
        if (prog.code && map[prog.code]) return parseInt(map[prog.code], 10) || 1;
    }
    if (typeof localStorage !== 'undefined') {
        try {
            const map = JSON.parse(localStorage.getItem('FEST_MAX_SQUADS_MAP') || '{}');
            if (map[prog.id]) return parseInt(map[prog.id], 10) || 1;
            if (prog.code && map[prog.code]) return parseInt(map[prog.code], 10) || 1;
        } catch (_) {}
    }
    return 1;
}

function hasExplicitDraftForSquad(progId, squadCode = '1') {
    const key = String(progId);
    if (!lDraftRegistrations || !Object.prototype.hasOwnProperty.call(lDraftRegistrations, key)) {
        return false;
    }
    const raw = lDraftRegistrations[key];
    if (Array.isArray(raw)) {
        return String(squadCode) === '1';
    }
    if (typeof raw === 'object' && raw !== null) {
        return Object.prototype.hasOwnProperty.call(raw, String(squadCode));
    }
    return false;
}

function getDraftMembersForSquad(progId, squadCode = '1') {
    const raw = lDraftRegistrations[progId];
    if (!raw) return [];
    if (Array.isArray(raw)) {
        return String(squadCode) === '1' ? raw : [];
    }
    if (typeof raw === 'object' && raw !== null) {
        return Array.isArray(raw[String(squadCode)]) ? raw[String(squadCode)] : [];
    }
    return [];
}

function getAllDraftMembersForProg(progId) {
    const raw = lDraftRegistrations[progId];
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'object' && raw !== null) {
        const all = [];
        Object.values(raw).forEach(arr => {
            if (Array.isArray(arr)) all.push(...arr);
        });
        return Array.from(new Set(all));
    }
    return [];
}

function setDraftMembersForSquad(progId, squadCode = '1', memberIds = []) {
    const prog = (lPrograms || []).find(p => String(p.id) === String(progId));
    const maxSquads = getProgramMaxSquads(prog);
    const cleanIds = Array.from(new Set(memberIds.map(String)));
    
    if (maxSquads <= 1) {
        lDraftRegistrations[progId] = cleanIds;
    } else {
        let currentObj = lDraftRegistrations[progId];
        if (Array.isArray(currentObj)) {
            currentObj = { "1": currentObj };
        } else if (!currentObj || typeof currentObj !== 'object') {
            currentObj = {};
        }
        currentObj[String(squadCode)] = cleanIds;
        lDraftRegistrations[progId] = currentObj;
    }
}

if (typeof escapeHtml !== 'function') {

    window.escapeHtml = function(str) {

        if (str === null || str === undefined) return '';

        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');

    };

}



// Programme Lifecycle Registration Auto-Lock:

// Any event that is live conducting ('deployed'), completed, finished, or published

// is permanently locked against modifications or cancellations by team leaders.

function isProgramRegistrationLocked(progOrId) {

    if (typeof FestDB !== 'undefined' && typeof FestDB.isProgramLocked === 'function') {

        return FestDB.isProgramLocked(progOrId);

    }

    if (!progOrId) return false;

    let prog = progOrId;

    if (typeof progOrId === 'string') {

        const pool = (typeof lPrograms !== 'undefined' && Array.isArray(lPrograms)) ? lPrograms :

                     (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms)) ? gPrograms : [];

        prog = pool.find(p => p.id === progOrId);

    }

    if (!prog) return false;

    const st = (prog.status || '').toLowerCase();

    return st === 'deployed' || st === 'completed' || st === 'finished' || st === 'published' || !!prog.is_published || !!prog.locked;

}

window.isProgramRegistrationLocked = isProgramRegistrationLocked;



function syncLockedProgramsToDraft() {

    if (!Array.isArray(lAllRegistrations) || !Array.isArray(lTeamMembers) || lTeamMembers.length === 0) return;

    const myTeamMemberIds = new Set(lTeamMembers.map(m => String(m.id)));

    const lockedPrograms = (lPrograms || []).filter(p => isProgramRegistrationLocked(p));

    lockedPrograms.forEach(prog => {
        const strProgId = String(prog.id);
        const teamRegs = lAllRegistrations.filter(r => 
            String(r.program_id) === strProgId && 
            r.status !== 'cancelled' &&
            myTeamMemberIds.has(String(r.member_id))
        );
        const maxSquads = getProgramMaxSquads(prog);
        if (maxSquads > 1) {
            const squadObj = {};
            teamRegs.forEach(r => {
                const sCode = String(r.squad_code || r._squadCode || '1');
                const mId = String(r.member_id);
                if (!squadObj[sCode]) squadObj[sCode] = [];
                if (!squadObj[sCode].includes(mId)) squadObj[sCode].push(mId);
            });
            lDraftRegistrations[strProgId] = Object.keys(squadObj).length > 0 ? squadObj : { "1": [] };
        } else {
            lDraftRegistrations[strProgId] = Array.from(new Set(teamRegs.map(r => String(r.member_id))));
        }
    });

}



// ==============================================================================

// BATCH DRAFT STATE ENGINE & QUOTA MODEL

// ==============================================================================



function getDraftStorageKey() {

    return `FEST_LEADER_DRAFT_${session.teamId || 'anon'}`;

}



function loadTeamDraft(forceFromDb = false) {

    const myTeamMemberIds = new Set((lTeamMembers || []).map(m => String(m.id)));

    const myTeamRegs = (Array.isArray(lAllRegistrations) ? lAllRegistrations : []).filter(r => 

        r.status !== 'cancelled' &&

        myTeamMemberIds.has(String(r.member_id))

    );

    const buildCloudDraftMap = () => {
        const cloudMap = {};
        myTeamRegs.forEach(r => {
            const pId = String(r.program_id);
            const mId = String(r.member_id);
            const prog = (lPrograms || []).find(p => String(p.id) === pId);
            const maxSquads = getProgramMaxSquads(prog);
            const sCode = String(r.squad_code || r._squadCode || '1');
            if (maxSquads > 1) {
                if (!cloudMap[pId] || typeof cloudMap[pId] !== 'object' || Array.isArray(cloudMap[pId])) {
                    cloudMap[pId] = {};
                }
                if (!cloudMap[pId][sCode]) cloudMap[pId][sCode] = [];
                if (!cloudMap[pId][sCode].includes(mId)) cloudMap[pId][sCode].push(mId);
            } else {
                if (!cloudMap[pId]) cloudMap[pId] = [];
                if (!cloudMap[pId].includes(mId)) cloudMap[pId].push(mId);
            }
        });
        return cloudMap;
    };

    if (!forceFromDb) {

        try {

            const raw = localStorage.getItem(getDraftStorageKey());

            if (raw) {

                const parsed = JSON.parse(raw);

                if (parsed && typeof parsed === 'object') {

                    const entries = parsed.entries || {};
                    const hasExplicitModIds = Array.isArray(parsed.modifiedProgIds);
                    const savedModSet = new Set(hasExplicitModIds ? parsed.modifiedProgIds.map(String) : []);

                    let localCount = 0;
                    Object.values(entries).forEach(val => {
                        if (Array.isArray(val)) localCount += val.length;
                        else if (typeof val === 'object' && val !== null) {
                            Object.values(val).forEach(arr => {
                                if (Array.isArray(arr)) localCount += arr.length;
                            });
                        }
                    });

                    // Cross-device sync check:
                    // 1. If the stored draft has no unsaved edits (!userModified or already isSubmitted),
                    //    always sync authoritatively from the central database so deletions/edits on other devices appear cleanly.
                    // 2. For unsaved drafts with explicit modifiedProgIds, merge cloud programmes that were NOT edited locally
                    //    so another device submitting Junior/Senior never gets wiped by this device's partial draft.
                    // 3. For legacy drafts without modifiedProgIds, if cloud has newer updates, prefer authoritative cloud data.
                    const latestCloudTs = myTeamRegs.reduce((maxTs, r) => {
                        const t = new Date(r.updated_at || r.created_at || 0).getTime();
                        return (!isNaN(t) && t > maxTs) ? t : maxTs;
                    }, 0);
                    const draftSavedTs = Number(parsed.lastSaved) || 0;
                    const hasNewerCloudChanges = latestCloudTs > 0 && draftSavedTs > 0 && latestCloudTs > (draftSavedTs + 2000);
                    const hasNoUnsavedEdits = !parsed.userModified || !!parsed.isSubmitted || (hasExplicitModIds && savedModSet.size === 0);

                    if (hasNoUnsavedEdits || (!hasExplicitModIds && hasNewerCloudChanges) || (!parsed.userModified && myTeamRegs.length > 0 && localCount < myTeamRegs.length)) {
                        console.log(`[SYNC] Syncing leader draft from authoritative cloud database (cloud=${myTeamRegs.length}, local=${localCount}, unsaved=${!!parsed.userModified}, newerCloud=${hasNewerCloudChanges}).`);
                    } else {
                        // Start from authoritative cloud registrations, then overlay only explicitly modified local programmes
                        lDraftRegistrations = buildCloudDraftMap();
                        const nextModifiedSet = new Set();
                        let draftPurged = false;
                        const validMemSet = (lTeamMembers && lTeamMembers.length > 0) ? new Set(lTeamMembers.map(m => String(m.id))) : null;

                        Object.entries(entries).forEach(([pid, val]) => {
                            const strPid = String(pid);
                            if (lPrograms && lPrograms.length > 0 && !(lPrograms || []).some(p => String(p.id) === strPid)) {
                                draftPurged = true;
                                return;
                            }
                            if (hasExplicitModIds && !savedModSet.has(strPid)) {
                                // Untouched locally: keep authoritative cloud data
                                return;
                            }

                            if (Array.isArray(val)) {
                                const beforeLen = val.length;
                                let filteredIds = val.map(String);
                                if (validMemSet) {
                                    filteredIds = filteredIds.filter(mid => validMemSet.has(mid));
                                    if (filteredIds.length !== beforeLen) draftPurged = true;
                                }
                                // Legacy drafts without modifiedProgIds must never use empty [] to wipe cloud entries
                                if (!hasExplicitModIds && filteredIds.length === 0 && (lDraftRegistrations[strPid] || []).length > 0) {
                                    return;
                                }
                                if (filteredIds.length > 0 || (hasExplicitModIds && savedModSet.has(strPid))) {
                                    lDraftRegistrations[strPid] = Array.from(new Set(filteredIds));
                                    if (hasExplicitModIds) {
                                        nextModifiedSet.add(strPid);
                                    } else {
                                        const cloudArr = Array.isArray(lDraftRegistrations[strPid]) ? lDraftRegistrations[strPid] : [];
                                        if (cloudArr.length === 0) nextModifiedSet.add(strPid);
                                    }
                                }
                            } else if (typeof val === 'object' && val !== null) {
                                const squadObj = {};
                                let nonEmptyCount = 0;
                                Object.entries(val).forEach(([sCode, sIds]) => {
                                    if (!Array.isArray(sIds)) return;
                                    const beforeLen = sIds.length;
                                    let filteredIds = sIds.map(String);
                                    if (validMemSet) {
                                        filteredIds = filteredIds.filter(mid => validMemSet.has(mid));
                                        if (filteredIds.length !== beforeLen) draftPurged = true;
                                    }
                                    if (filteredIds.length > 0 || beforeLen === 0) {
                                        squadObj[String(sCode)] = Array.from(new Set(filteredIds));
                                        if (filteredIds.length > 0) nonEmptyCount++;
                                    }
                                });
                                if (!hasExplicitModIds && nonEmptyCount === 0 && lDraftRegistrations[strPid]) {
                                    return;
                                }
                                if (nonEmptyCount > 0 || (hasExplicitModIds && savedModSet.has(strPid))) {
                                    lDraftRegistrations[strPid] = squadObj;
                                    if (hasExplicitModIds) nextModifiedSet.add(strPid);
                                }
                            }
                        });

                        lDraftModifiedProgIds = nextModifiedSet;
                        if (draftPurged) {
                            saveTeamDraft();
                        }

                        lDraftLastSaved = parsed.lastSaved || null;
                        lDraftSubmitted = !!parsed.isSubmitted;
                        lDraftUserModified = lDraftModifiedProgIds.size > 0;

                        syncLockedProgramsToDraft();
                        updateDraftSaveTimeIndicator();
                        return;
                    }
                }
            }
        } catch (e) {
            console.warn('Failed to parse leader draft from localStorage:', e);
        }
    }

    // Default initialization or Cloud Sync: populate from DB registrations for this team
    lDraftRegistrations = buildCloudDraftMap();
    lDraftUserModified = false;
    lDraftModifiedProgIds = new Set();

    syncLockedProgramsToDraft();

    lDraftLastSaved = Date.now();

    lDraftSubmitted = false;

    saveTeamDraft();

    updateDraftSaveTimeIndicator();

}



window.syncDraftFromCloud = function() {

    loadTeamDraft(true);

    updateLiveDraftMetrics();

    updateProgramDropdown();

    if (currentProgram) handleProgramSelect(currentProgram);

    renderApplicationsHistory();

    renderTeamRosterAndVerification();

    showToast("Successfully synchronized roster with central festival database!", "success");

};



function saveTeamDraft() {

    try {

        lDraftLastSaved = Date.now();

        const payload = {

            teamId: session.teamId,

            lastSaved: lDraftLastSaved,

            isSubmitted: lDraftSubmitted,

            userModified: lDraftUserModified,

            modifiedProgIds: Array.from(lDraftModifiedProgIds || []),

            entries: lDraftRegistrations

        };

        localStorage.setItem(getDraftStorageKey(), JSON.stringify(payload));

        updateDraftSaveTimeIndicator();

        updateLiveDraftMetrics();

    } catch (e) {

        console.warn('Failed to save leader draft to localStorage:', e);

    }

}



function updateDraftSaveTimeIndicator() {

    const elDeskIndicator = document.getElementById('deskAutoSaveIndicator');

    const elDraftIndicator = document.getElementById('draftAutoSaveStatus');

    const timeStr = lDraftLastSaved ? new Date(lDraftLastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';

    const label = timeStr ? `Saved at ${timeStr}` : 'Auto-Saved';



    if (elDeskIndicator) {
        elDeskIndicator.title = timeStr ? `Draft auto-saved at ${timeStr}` : 'Saved';
        elDeskIndicator.innerHTML = `<i class="fas fa-check-circle"></i> Saved`;
    }

    if (elDraftIndicator) {
        elDraftIndicator.title = timeStr ? `Saved at ${timeStr}` : 'Saved';
        elDraftIndicator.innerHTML = `<i class="fas fa-check-circle"></i> Saved`;
    }

}



async function handleDiscardDraft() {

    const proceed = await showLeaderConfirm({

        type: 'danger',

        title: 'Discard Draft Selections?',

        message: 'Are you sure you want to discard your unsaved draft selections and reset back to database records?',

        note: 'All current unsaved candidate nominations in this draft will be removed.',

        confirmText: 'Discard Draft',

        cancelText: 'Keep My Draft'

    });

    if (!proceed) return;



    try {

        localStorage.removeItem(getDraftStorageKey());

    } catch (e) {}

    loadTeamDraft();

    if (currentProgram) {

        window.handleProgramSelect(currentProgram);

    }

    updateLiveDraftMetrics();

    updateProgramDropdown();

    if (document.getElementById('fullRosterReviewModal') && !document.getElementById('fullRosterReviewModal').classList.contains('hidden')) {

        renderFullRosterAudit();

    }

    showToast("Draft selections reset.", "info");

}

window.handleDiscardDraft = handleDiscardDraft;



function getEffectiveRegistrations(excludeProgId = null) {

    const myTeamMemberIds = new Set((lTeamMembers || []).map(m => String(m.id)));

    const strExcludeProgId = excludeProgId ? String(excludeProgId) : null;



    // Registrations from other teams (unchanged)

    const otherRegs = (lAllRegistrations || []).filter(r => 

        !myTeamMemberIds.has(String(r.member_id)) && r.status !== 'cancelled'

    );



    // Registrations synthesized from lDraftRegistrations for this team

    const teamDraftRegs = [];

    Object.entries(lDraftRegistrations).forEach(([progId, memIds]) => {

        const strProgId = String(progId);

        // Only synthesize draft entries for programs that actually exist in the database
        if (lPrograms && lPrograms.length > 0 && !(lPrograms || []).some(p => String(p.id) === strProgId)) {
            return;
        }

        if (strExcludeProgId && strProgId === strExcludeProgId) {

            return; // Skip this programme when evaluating candidate eligibility for it

        }

        const squadEntries = [];
        if (Array.isArray(memIds)) {
            const uniqueMemIds = Array.from(new Set(memIds.map(String)));
            uniqueMemIds.forEach(memId => squadEntries.push({ memId, squadCode: '1' }));
        } else if (typeof memIds === 'object' && memIds !== null) {
            Object.entries(memIds).forEach(([sCode, sMemIds]) => {
                if (Array.isArray(sMemIds)) {
                    const uniqueMemIds = Array.from(new Set(sMemIds.map(String)));
                    uniqueMemIds.forEach(memId => squadEntries.push({ memId, squadCode: String(sCode) }));
                }
            });
        }

        squadEntries.forEach(({ memId, squadCode }) => {
            const existing = (lAllRegistrations || []).find(r => 
                String(r.program_id) === strProgId && String(r.member_id) === memId
            );
            teamDraftRegs.push({
                id: existing ? existing.id : `draft_${strProgId}_${memId}_${squadCode}`,
                program_id: strProgId,
                member_id: memId,
                squad_code: squadCode,
                team_id: session.teamId,
                status: existing ? existing.status : 'pending',
                created_at: existing ? existing.created_at : new Date().toISOString()
            });
        });

    });



    return [...otherRegs, ...teamDraftRegs];

}



function updateLiveDraftMetrics() {

    if (!lTeamMembers || lTeamMembers.length === 0) return;



    // Total programmes in syllabus

    const totalProgs = (lPrograms || []).length;



    // Drafted programmes (where this team has selected participants)
    const draftedProgIds = Object.keys(lDraftRegistrations).filter(pid => {
        const mems = getAllDraftMembersForProg(pid);
        return mems.length > 0 && (lPrograms || []).some(p => String(p.id) === String(pid));
    });

    const draftedProgsCount = draftedProgIds.length;
    const draftPercent = totalProgs > 0 ? Math.round((draftedProgsCount / totalProgs) * 100) : 0;

    let totalEntriesCount = 0;
    draftedProgIds.forEach(pid => {
        totalEntriesCount += getAllDraftMembersForProg(pid).length;
    });



    // Update Progress Bar & Counters

    const elDraftCount = document.getElementById('barDraftProgsCount');

    const elTotalCount = document.getElementById('barTotalProgsCount');

    const elPercent = document.getElementById('barDraftPercent');

    if (elDraftCount) elDraftCount.innerText = draftedProgsCount;

    if (elTotalCount) elTotalCount.innerText = totalProgs;

    if (elPercent) elPercent.innerText = `${draftPercent}%`;

    const elProgressBar = document.getElementById('draftProgressBar');

    if (elProgressBar) elProgressBar.style.width = `${draftPercent}%`;



    // Unassigned Members (0 events in draft)

    const effectiveRegs = getEffectiveRegistrations();

    const unenrolled = (typeof RulesEngine !== 'undefined') ? RulesEngine.getUnenrolledMembers(lTeamMembers, effectiveRegs) : [];



    const barUnassignedBadge = document.getElementById('barUnassignedBadge');

    const barUnassignedCount = document.getElementById('barUnassignedCount');

    if (barUnassignedCount) barUnassignedCount.innerText = unenrolled.length;

    if (barUnassignedBadge) {

        if (unenrolled.length === 0) {

            barUnassignedBadge.className = 'badge badge-green fs-12 font-700 cursor-pointer';

            barUnassignedBadge.innerHTML = '<i class="fas fa-check-circle mr-1"></i> 0 Unassigned (All Enrolled)';

        } else {

            barUnassignedBadge.className = 'badge badge-amber fs-12 font-700 cursor-pointer';

            barUnassignedBadge.innerHTML = `<i class="fas fa-user-clock mr-1"></i> <span id="barUnassignedCount">${unenrolled.length}</span> Unassigned`;

        }

    }



    // Remaining Category Quota Balances

    const jrRule = (lRules || []).find(r => (r.section || '').toLowerCase().match(/core|junior/));

    const srRule = (lRules || []).find(r => (r.section || '').toLowerCase().match(/prime|senior/));



    const jrMembers = lTeamMembers.filter(m => (m.section || '').toLowerCase().match(/core|junior/));

    const srMembers = lTeamMembers.filter(m => (m.section || '').toLowerCase().match(/prime|senior/));



    const jrMaxStage = jrRule?.max_stage_items ?? 2;

    const jrMaxNonStage = jrRule?.max_non_stage_items ?? 3;

    const srMaxStage = srRule?.max_stage_items ?? 3;

    const srMaxNonStage = srRule?.max_non_stage_items ?? 4;



    const jrStageCap = jrMembers.length * jrMaxStage;

    const jrNonStageCap = jrMembers.length * jrMaxNonStage;

    const srStageCap = srMembers.length * srMaxStage;

    const srNonStageCap = srMembers.length * srMaxNonStage;



    let usedJrStage = 0;

    let usedJrNonStage = 0;

    let usedSrStage = 0;

    let usedSrNonStage = 0;



    if (typeof RulesEngine !== 'undefined') {

        jrMembers.forEach(m => {

            const counts = RulesEngine.calculateParticipationCounts(m.id, effectiveRegs, lPrograms);

            usedJrStage += counts.stageCount;

            usedJrNonStage += counts.nonStageCount;

        });



        srMembers.forEach(m => {

            const counts = RulesEngine.calculateParticipationCounts(m.id, effectiveRegs, lPrograms);

            usedSrStage += counts.stageCount;

            usedSrNonStage += counts.nonStageCount;

        });

    }



    const balJs = Math.max(0, jrStageCap - usedJrStage);

    const balJns = Math.max(0, jrNonStageCap - usedJrNonStage);

    const balSs = Math.max(0, srStageCap - usedSrStage);

    const balSns = Math.max(0, srNonStageCap - usedSrNonStage);



    const elBalJs = document.getElementById('draftBalJs');

    const elBalJns = document.getElementById('draftBalJns');

    const elBalSs = document.getElementById('draftBalSs');

    const elBalSns = document.getElementById('draftBalSns');

    if (elBalJs) elBalJs.innerText = `${balJs}`;

    if (elBalJns) elBalJns.innerText = `${balJns}`;

    if (elBalSs) elBalSs.innerText = `${balSs}`;

    if (elBalSns) elBalSns.innerText = `${balSns}`;



    // Total Entries Counter on Buttons

    const elBarTotalEntries = document.getElementById('barDraftTotalEntries');

    const elDeskDraftCount = document.getElementById('deskDraftCountBadge');

    if (elBarTotalEntries) elBarTotalEntries.innerText = totalEntriesCount;

    if (elDeskDraftCount) elDeskDraftCount.innerText = totalEntriesCount;

}

window.updateLiveDraftMetrics = updateLiveDraftMetrics;



window.filterUnassignedMembers = function() {

    if (!currentProgram && (lPrograms || []).length > 0) {

        window.handleProgramSelect(lPrograms[0]);

    }

    if (typeof window.setCandidateFilter === 'function') {

        window.setCandidateFilter('unenrolled');

    }

    if (window.innerWidth <= 767 && typeof switchRegStudioMobileView === 'function') {

        switchRegStudioMobileView('desk');

    }

    const memberSec = document.getElementById('member-section');

    if (memberSec) {

        memberSec.scrollIntoView({ behavior: 'smooth' });

    }

};



/* ==========================================================================

   UNIVERSAL LEADER CONFIRMATION & ALERT DIALOG ENGINE (Promise-Based)

   Replaces native browser alert() and confirm() with themed modal cards

   ========================================================================== */

let _leaderDialogResolve = null;



window.showLeaderConfirm = function({

    title = 'Confirm Action',

    message = 'Are you sure you want to proceed?',

    note = '',

    chips = [],

    confirmText = 'Confirm Action',

    cancelText = 'Cancel',

    type = 'warning',

    confirmBtnClass = ''

} = {}) {

    return new Promise((resolve) => {

        _leaderDialogResolve = resolve;



        const modal = document.getElementById('leaderConfirmModal');

        const iconWrap = document.getElementById('leaderConfirmIcon');

        const titleEl = document.getElementById('leaderConfirmTitle');

        const msgEl = document.getElementById('leaderConfirmMessage');

        const chipsEl = document.getElementById('leaderConfirmChips');

        const noteEl = document.getElementById('leaderConfirmNote');

        const noteTextEl = document.getElementById('leaderConfirmNoteText');

        const okBtn = document.getElementById('leaderConfirmOkBtn');

        const cancelBtn = document.getElementById('leaderConfirmCancelBtn');



        if (!modal) {

            resolve(window.confirm ? window.confirm(message) : true);

            return;

        }



        if (titleEl) titleEl.textContent = title;

        if (msgEl) msgEl.textContent = message;



        if (iconWrap) {

            iconWrap.className = 'leader-dialog-icon leader-dialog-icon--' + type;

            if (type === 'danger') {

                iconWrap.innerHTML = '<i class="fas fa-trash-alt"></i>';

            } else if (type === 'warning') {

                iconWrap.innerHTML = '<i class="fas fa-exclamation-triangle"></i>';

            } else if (type === 'success') {

                iconWrap.innerHTML = '<i class="fas fa-check-circle"></i>';

            } else {

                iconWrap.innerHTML = '<i class="fas fa-info-circle"></i>';

            }

        }



        if (okBtn) {

            let baseBtnClass = 'leader-dialog-btn ';

            if (type === 'danger') baseBtnClass += 'leader-dialog-btn--danger';

            else if (type === 'warning') baseBtnClass += 'leader-dialog-btn--warning';

            else if (type === 'success') baseBtnClass += 'leader-dialog-btn--success';

            else baseBtnClass += 'leader-dialog-btn--primary';



            if (confirmBtnClass) baseBtnClass = 'leader-dialog-btn ' + confirmBtnClass;

            okBtn.className = baseBtnClass;

            okBtn.textContent = confirmText;

        }



        if (cancelBtn) {

            cancelBtn.textContent = cancelText;

            cancelBtn.style.display = 'inline-flex';

        }



        // Render Chips (e.g. unassigned members list)

        if (chipsEl) {

            if (Array.isArray(chips) && chips.length > 0) {

                chipsEl.innerHTML = chips.map(c => {

                    if (typeof c === 'string') {

                        return `<span class="leader-dialog-chip">${escapeHtml(c)}</span>`;

                    }

                    return `

                        <div class="leader-dialog-chip">

                            <span class="leader-dialog-chip-chest">${escapeHtml(c.chest || '—')}</span>

                            <span class="leader-dialog-chip-name"><bdi dir="auto">${escapeHtml(c.name || '')}</bdi></span>

                            ${c.section ? `<span class="leader-dialog-chip-sec">${escapeHtml(c.section)}</span>` : ''}

                        </div>

                    `;

                }).join('');

                chipsEl.classList.remove('hidden');

            } else {

                chipsEl.innerHTML = '';

                chipsEl.classList.add('hidden');

            }

        }



        // Render Note

        if (noteEl && noteTextEl) {

            if (note) {

                noteTextEl.textContent = note;

                noteEl.classList.remove('hidden');

            } else {

                noteEl.classList.add('hidden');

            }

        }



        modal.classList.remove('hidden');

        if (okBtn) okBtn.focus();

    });

};



window.showLeaderAlert = function({

    title = 'Notice',

    message = '',

    note = '',

    buttonText = 'Understood',

    type = 'info'

} = {}) {

    return new Promise((resolve) => {

        window.showLeaderConfirm({

            title,

            message,

            note,

            confirmText: buttonText,

            type

        }).then(resolve);



        const cancelBtn = document.getElementById('leaderConfirmCancelBtn');

        if (cancelBtn) cancelBtn.style.display = 'none';

    });

};



// Safe override for window.alert to completely prevent default Chrome alert dialogs

window.alert = function(msg) {

    if (typeof showToast === 'function') {

        showToast(String(msg), 'info');

    } else {

        console.warn("Alert:", msg);

    }

};



window._leaderDialogConfirm = function() {

    const modal = document.getElementById('leaderConfirmModal');

    if (modal) modal.classList.add('hidden');

    if (_leaderDialogResolve) {

        const res = _leaderDialogResolve;

        _leaderDialogResolve = null;

        res(true);

    }

};



window._leaderDialogCancel = function() {

    const modal = document.getElementById('leaderConfirmModal');

    if (modal) modal.classList.add('hidden');

    if (_leaderDialogResolve) {

        const res = _leaderDialogResolve;

        _leaderDialogResolve = null;

        res(false);

    }

};



// Keyboard escape to dismiss dialog

document.addEventListener('keydown', (e) => {

    const modal = document.getElementById('leaderConfirmModal');

    if (modal && !modal.classList.contains('hidden')) {

        if (e.key === 'Escape') {

            e.preventDefault();

            window._leaderDialogCancel();

        }

    }

});



/* ==========================================================================

   MASTER ROSTER AUDIT & REGISTRATION DESK MODAL CONTROLLER

   ========================================================================== */

window.openFullRosterReviewModal = function() {

    const modal = document.getElementById('fullRosterReviewModal');

    if (!modal) return;

    renderFullRosterAudit();

    modal.classList.remove('hidden');

};



window.closeFullRosterReviewModal = function() {

    const modal = document.getElementById('fullRosterReviewModal');

    if (modal) modal.classList.add('hidden');

};



window.jumpToProgramFromAudit = function(progId) {

    window.closeFullRosterReviewModal();

    const prog = (lPrograms || []).find(p => p.id === progId);

    if (prog) {

        window.handleSelectProgramById(prog.id);

        const desk = document.getElementById('regStudioDesk') || document.getElementById('progDeskWorkspace');

        if (desk) desk.scrollIntoView({ behavior: 'smooth' });

    }

};



window.jumpToCandidateAssign = function(memberId, section) {

    window.closeFullRosterReviewModal();

    const sec = (section || '').toLowerCase();

    

    // Find an unfilled program for this student's section first

    const vacantMatch = (lPrograms || []).find(p => {

        const pSec = (p.section || '').toLowerCase();

        const drafted = lDraftRegistrations[p.id] || [];

        return (pSec === sec || pSec.includes(sec) || sec.includes(pSec) || pSec === 'general') && drafted.length === 0;

    });



    const anyMatch = vacantMatch || (lPrograms || []).find(p => {

        const pSec = (p.section || '').toLowerCase();

        return pSec === sec || pSec.includes(sec) || sec.includes(pSec) || pSec === 'general';

    });



    if (anyMatch) {

        window.handleSelectProgramById(anyMatch.id);

    }

    const desk = document.getElementById('regStudioDesk') || document.getElementById('progDeskWorkspace');

    if (desk) desk.scrollIntoView({ behavior: 'smooth' });

};



function renderFullRosterAudit() {

    const effectiveRegs = getEffectiveRegistrations();

    const totalProgs = (lPrograms || []).length;



    const draftedProgIds = Object.keys(lDraftRegistrations).filter(pid => {
        const mems = getAllDraftMembersForProg(pid);
        return mems.length > 0 && (lPrograms || []).some(p => String(p.id) === String(pid));
    });

    const draftedProgsCount = draftedProgIds.length;
    const progPercent = totalProgs > 0 ? Math.round((draftedProgsCount / totalProgs) * 100) : 0;

    let totalEntriesCount = 0;
    draftedProgIds.forEach(pid => {
        totalEntriesCount += getAllDraftMembersForProg(pid).length;
    });



    const unenrolled = (typeof RulesEngine !== 'undefined') ? RulesEngine.getUnenrolledMembers(lTeamMembers, effectiveRegs) : [];



    // Quota utilization calculation

    const jrRule = (lRules || []).find(r => (r.section || '').toLowerCase().match(/core|junior/));

    const srRule = (lRules || []).find(r => (r.section || '').toLowerCase().match(/prime|senior/));

    const jrMembers = lTeamMembers.filter(m => (m.section || '').toLowerCase().match(/core|junior/));

    const srMembers = lTeamMembers.filter(m => (m.section || '').toLowerCase().match(/prime|senior/));



    const jrMaxStage = jrRule?.max_stage_items ?? 2;

    const jrMaxNonStage = jrRule?.max_non_stage_items ?? 3;

    const srMaxStage = srRule?.max_stage_items ?? 3;

    const srMaxNonStage = srRule?.max_non_stage_items ?? 4;



    const totalCap = (jrMembers.length * jrMaxStage) + (jrMembers.length * jrMaxNonStage) +

                     (srMembers.length * srMaxStage) + (srMembers.length * srMaxNonStage);



    let usedTotal = 0;

    if (typeof RulesEngine !== 'undefined') {

        lTeamMembers.forEach(m => {

            const counts = RulesEngine.calculateParticipationCounts(m.id, effectiveRegs, lPrograms);

            usedTotal += (counts.stageCount + counts.nonStageCount);

        });

    }

    const quotaPercent = totalCap > 0 ? Math.min(100, Math.round((usedTotal / totalCap) * 100)) : 0;

    const remainingSlots = Math.max(0, totalCap - usedTotal);



    // Vacant programs (handles both single-array and multi-squad draft objects)
    const vacantPrograms = (lPrograms || []).filter(p => getAllDraftMembersForProg(p.id).length === 0);



    // Header Status Pill

    const elStatusText = document.getElementById('auditModalStatusText');

    if (elStatusText) {

        if (unenrolled.length === 0 && vacantPrograms.length === 0) {

            elStatusText.innerText = '✓ AUDIT PASSED · 100% COMPLIANT';

        } else if (unenrolled.length > 0) {

            elStatusText.innerText = 'ATTENTION · UNASSIGNED MEMBERS';

        } else {

            elStatusText.innerText = 'LIVE AUDIT DESK';

        }

    }



    // Update 4 Executive Health KPI Cards

    const elKpiProgs = document.getElementById('auditKpiProgs');

    const elKpiProgsSub = document.getElementById('auditKpiProgsSub');

    const elKpiProgsFill = document.getElementById('auditKpiProgsFill');

    if (elKpiProgs) elKpiProgs.innerText = `${draftedProgsCount} / ${totalProgs}`;

    if (elKpiProgsSub) elKpiProgsSub.innerText = `${progPercent}% Syllabus filled`;

    if (elKpiProgsFill) elKpiProgsFill.style.width = `${progPercent}%`;



    const elKpiCandidates = document.getElementById('auditKpiCandidates');

    if (elKpiCandidates) elKpiCandidates.innerText = totalEntriesCount;



    const elKpiUnassigned = document.getElementById('auditKpiUnassigned');

    const elKpiUnassignedSub = document.getElementById('auditKpiUnassignedSub');

    const elKpiUnassignedFill = document.getElementById('auditKpiUnassignedFill');

    const elKpiUnassignedIcon = document.getElementById('auditKpiUnassignedIcon');

    if (elKpiUnassigned) {

        elKpiUnassigned.innerText = unenrolled.length;

        elKpiUnassigned.className = unenrolled.length === 0 ? 'audit-stat-val text-green' : 'audit-stat-val text-amber';

    }

    if (elKpiUnassignedSub) {

        elKpiUnassignedSub.innerText = unenrolled.length === 0 ? '✓ All members enrolled!' : `${unenrolled.length} member(s) with 0 events`;

    }

    if (elKpiUnassignedFill) {

        elKpiUnassignedFill.style.width = unenrolled.length > 0 ? '100%' : '0%';

        elKpiUnassignedFill.style.background = unenrolled.length > 0 ? '#d97706' : '#10b981';

    }

    if (elKpiUnassignedIcon) {

        if (unenrolled.length === 0) {

            elKpiUnassignedIcon.style.background = 'rgba(16, 185, 129, 0.12)';

            elKpiUnassignedIcon.style.color = '#10b981';

            elKpiUnassignedIcon.innerHTML = '<i class="fas fa-check-circle"></i>';

        } else {

            elKpiUnassignedIcon.style.background = 'rgba(245, 158, 11, 0.12)';

            elKpiUnassignedIcon.style.color = '#d97706';

            elKpiUnassignedIcon.innerHTML = '<i class="fas fa-user-clock"></i>';

        }

    }



    const elKpiQuotaScore = document.getElementById('auditKpiQuotaScore');

    const elKpiQuotaSub = document.getElementById('auditKpiQuotaSub');

    const elKpiQuotaFill = document.getElementById('auditKpiQuotaFill');

    if (elKpiQuotaScore) elKpiQuotaScore.innerText = `${quotaPercent}%`;

    if (elKpiQuotaSub) elKpiQuotaSub.innerText = remainingSlots === 0 ? 'Maximum quota filled' : `${remainingSlots} slot(s) balance`;

    if (elKpiQuotaFill) elKpiQuotaFill.style.width = `${quotaPercent}%`;



    // Dynamic Audit Notice Alerts Container

    const alertsContainer = document.getElementById('auditAlertsContainer');

    if (alertsContainer) {

        let alertsHtml = '';



        if (unenrolled.length > 0) {

            alertsHtml += `

                <div class="audit-alert-card audit-alert-card--attention">

                    <div class="audit-alert-card-header">

                        <div class="audit-alert-icon-wrap">

                            <i class="fas fa-user-clock"></i>

                        </div>

                        <div class="audit-alert-header-text">

                            <div class="audit-alert-title-row">

                                <h4 class="audit-alert-title">Attention: ${unenrolled.length} Team Member(s) Have 0 Registered Events</h4>

                                <span class="badge badge-amber fs-10 font-700" style="text-transform: uppercase;">Protocol Advisory</span>

                            </div>

                            <p class="audit-alert-desc">

                                Art Alive Festival guidelines require every student in your roster to participate in at least one competition:

                            </p>

                        </div>

                    </div>

                    <div class="audit-alert-chips-grid">

                        ${unenrolled.map(m => `

                            <div class="audit-student-chip">

                                <div class="audit-student-avatar"><i class="fas fa-user"></i></div>

                                <div class="audit-student-info">

                                    <span class="audit-student-name"><bdi dir="auto">${escapeHtml(m.name)}</bdi></span>

                                    <div class="audit-student-meta">

                                        <span class="audit-student-chest">${escapeHtml(m.chest_number || '—')}</span>

                                        <span class="audit-student-sec">${escapeHtml(m.section || 'General')}</span>

                                    </div>

                                </div>

                                <button type="button" class="audit-chip-action-btn" onclick="jumpToCandidateAssign('${m.id}', '${m.section}')" title="Assign a competition for this student">

                                    <i class="fas fa-plus mr-1"></i> Assign

                                </button>

                            </div>

                        `).join('')}

                    </div>

                    <div class="audit-alert-footer-note">

                        <i class="fas fa-info-circle text-amber" style="margin-top: 1px;"></i>

                        <span>If these students are team reserves, you may proceed with submission. Otherwise, click <b>Assign</b> to enroll them in competitions.</span>

                    </div>

                </div>

            `;

        }



        if (vacantPrograms.length > 0) {

            alertsHtml += `

                <div class="audit-alert-card audit-alert-card--vacant">

                    <div class="audit-alert-card-header">

                        <div class="audit-alert-icon-wrap audit-alert-icon-wrap--vacant">

                            <i class="fas fa-layer-group"></i>

                        </div>

                        <div class="audit-alert-header-text">

                            <div class="audit-alert-title-row">

                                <h4 class="audit-alert-title">${vacantPrograms.length} Programme(s) Still Vacant / Left Without Entries</h4>

                                <span class="badge badge-neutral fs-10 font-mono">${vacantPrograms.length} Events Available</span>

                            </div>

                            <p class="audit-alert-desc">

                                You have available capacity in these syllabus competitions. Tap any competition to select candidates:

                            </p>

                        </div>

                    </div>

                    <div class="audit-vacant-grid">

                        ${vacantPrograms.map(p => `

                            <button type="button" class="audit-vacant-item-btn" onclick="jumpToProgramFromAudit('${p.id}')">

                                <span class="audit-vacant-code">${escapeHtml(p.code || '—')}</span>

                                <span class="audit-vacant-name"><bdi dir="auto">${escapeHtml(p.name)}</bdi></span>

                                <span class="audit-vacant-badge">${escapeHtml(p.section || 'General')}</span>

                                <i class="fas fa-arrow-right audit-vacant-arrow"></i>

                            </button>

                        `).join('')}

                    </div>

                </div>

            `;

        }



        if (vacantPrograms.length === 0 && unenrolled.length === 0) {

            alertsHtml += `

                <div class="audit-alert-card audit-alert-card--success">

                    <div class="audit-alert-card-header">

                        <div class="audit-alert-icon-wrap audit-alert-icon-wrap--success">

                            <i class="fas fa-check-circle"></i>

                        </div>

                        <div class="audit-alert-header-text">

                            <div class="audit-alert-title-row">

                                <h4 class="audit-alert-title">100% Team Compliance &amp; Complete Syllabus Coverage!</h4>

                                <span class="badge badge-green fs-10 font-700">Audit Passed</span>

                            </div>

                            <p class="audit-alert-desc">

                                Every syllabus programme has nominated candidates, all students are enrolled, and slot quotas are compliant. Your roster is fully primed for official sign-off.

                            </p>

                        </div>

                    </div>

                </div>

            `;

        }



        alertsContainer.innerHTML = alertsHtml;

    }



    // Badge on lineup header

    const elBadge = document.getElementById('auditRosterEntriesBadge');

    if (elBadge) elBadge.innerText = `${totalEntriesCount} Nominations`;



    // Render Table Rows

    const tbody = document.getElementById('auditLineupTableBody');

    if (tbody) {

        tbody.innerHTML = (lPrograms || []).map(p => {

            const maxSquads = getProgramMaxSquads(p);
            const draftedIds = getAllDraftMembersForProg(p.id);

            const draftedMembers = draftedIds.map(id => lTeamMembers.find(m => String(m.id) === String(id))).filter(Boolean);

            const isVacant = draftedMembers.length === 0;
            const maxPerSquad = parseInt(p.max_team_entries || p.group_members_limit || 1, 10) || 1;
            const totalMax = maxPerSquad * maxSquads;
            const isExceeded = draftedMembers.length > totalMax;
            const exceededPill = isExceeded
                ? `<span class="badge badge-red fs-10 font-700 ml-1" style="background: rgba(239, 68, 68, 0.14); color: #dc2626; border: 1px solid rgba(239, 68, 68, 0.35); padding: 2px 7px;"><i class="fas fa-exclamation-triangle mr-1"></i>Exceeded (${draftedMembers.length}/${totalMax})</span>`
                : '';



            let candHtml = '';

            if (isVacant) {

                candHtml = `

                    <span class="badge badge-neutral fs-11" style="display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px; border: 1px dashed var(--border); color: var(--text-3);">

                        <i class="fas fa-circle-exclamation text-amber"></i> No Candidate Nominated

                    </span>

                `;

            } else if (maxSquads > 1 && lDraftRegistrations[p.id] && typeof lDraftRegistrations[p.id] === 'object' && !Array.isArray(lDraftRegistrations[p.id])) {
                const squads = Object.keys(lDraftRegistrations[p.id]).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
                candHtml = squads.map(sq => {
                    const sqMems = (lDraftRegistrations[p.id][sq] || []).map(id => lTeamMembers.find(m => String(m.id) === String(id))).filter(Boolean);
                    if (sqMems.length === 0) return '';
                    const chips = sqMems.map(m => `
                        <span class="badge badge-blue fs-11 font-600 mr-1 mb-1" style="display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 6px;">
                            <i class="fas fa-user-circle" style="opacity: 0.65;"></i>
                            <bdi dir="auto">${escapeHtml(m.name)}</bdi>
                            <span class="font-mono" style="opacity: 0.8; font-size: 10px;">(${escapeHtml(m.chest_number)})</span>
                        </span>
                    `).join('');
                    return `<div class="mb-1"><span class="badge badge-purple fs-10 font-700 mr-1" style="background: rgba(124, 58, 237, 0.14); color: #7c3aed;">Sq ${escapeHtml(sq)}</span>${chips}</div>`;
                }).join('') || draftedMembers.map(m => `
                    <span class="badge badge-blue fs-11 font-600 mr-1 mb-1" style="display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 6px;">
                        <i class="fas fa-user-circle" style="opacity: 0.65;"></i>
                        <bdi dir="auto">${escapeHtml(m.name)}</bdi>
                        <span class="font-mono" style="opacity: 0.8; font-size: 10px;">(${escapeHtml(m.chest_number)})</span>
                    </span>
                `).join('');
            } else {

                candHtml = draftedMembers.map(m => `

                    <span class="badge badge-blue fs-11 font-600 mr-1 mb-1" style="display: inline-flex; align-items: center; gap: 5px; padding: 4px 8px; border-radius: 6px;">

                        <i class="fas fa-user-circle" style="opacity: 0.65;"></i>

                        <bdi dir="auto">${escapeHtml(m.name)}</bdi>

                        <span class="font-mono" style="opacity: 0.8; font-size: 10px;">(${escapeHtml(m.chest_number)})</span>

                    </span>

                `).join('');

            }



            return `

                <tr style="${isExceeded ? 'background: rgba(239, 68, 68, 0.07);' : (isVacant ? 'background: rgba(245, 158, 11, 0.025);' : '')}">

                    <td><code class="font-mono font-700 text-blue">${escapeHtml(p.code || '—')}</code></td>

                    <td><b><bdi dir="auto">${escapeHtml(p.name)}</bdi></b> ${exceededPill}</td>

                    <td><span class="badge badge-neutral fs-11">${escapeHtml(p.section || 'General')} · ${escapeHtml(p.type || 'Stage')}</span></td>

                    <td class="fs-12 text-muted">${escapeHtml(p.venue || 'Main Stage')}</td>

                    <td>${candHtml}</td>

                    <td style="text-align: center;">

                        ${isProgramRegistrationLocked(p)

                            ? `<span class="badge badge-neutral fs-11 font-600" style="padding: 4px 8px; border: 1px solid var(--border); color: var(--text-3);" title="Programme is live on stage or concluded. Nominations are locked.">

                                <i class="fas fa-lock mr-1"></i>Locked

                               </span>`

                            : isVacant 

                                ? `<button type="button" class="btn btn-xs btn-primary font-700" onclick="jumpToProgramFromAudit('${p.id}')" title="Nominate candidates for this event" style="white-space: nowrap;">

                                    <i class="fas fa-plus mr-1"></i>Nominate

                                   </button>`

                                : `<button type="button" class="btn btn-xs btn-outline font-600" onclick="jumpToProgramFromAudit('${p.id}')" title="Edit nominated candidates for this event" style="white-space: nowrap;">

                                    <i class="fas fa-pencil-alt mr-1"></i>Edit

                                   </button>`

                        }

                    </td>

                </tr>

            `;

        }).join('');

    }



    // Update Confirm Button

    const btnSubmit = document.getElementById('btnConfirmBatchSubmit');

    if (btnSubmit) {

        btnSubmit.disabled = (totalEntriesCount === 0);

        btnSubmit.innerHTML = `<i class="fas fa-paper-plane mr-2"></i> Confirm &amp; Submit Whole Roster (${totalEntriesCount})`;

    }

}



async function confirmBatchSubmission() {

    const entries = [];
    let purged = false;
    let limitErrorMsg = null;

    Object.entries(lDraftRegistrations).forEach(([progId, memIds]) => {
        if (limitErrorMsg) return;

        const prog = (lPrograms || []).find(p => String(p.id) === String(progId));

        // Auto-purge deleted programme IDs from local storage so they never trigger 23503 foreign key violation
        if (!prog) {
            delete lDraftRegistrations[progId];
            lDraftModifiedProgIds.delete(String(progId));
            purged = true;
            return;
        }

        // Exclude locked programs from batch re-submission so their existing database records (with lots, scores, etc.) remain untouched!
        if (isProgramRegistrationLocked(prog)) {

            return;

        }

        const strProgId = String(prog.id);
        const isProgModified = lDraftModifiedProgIds.has(strProgId);
        const maxEntries = parseInt(prog.max_team_entries || prog.group_members_limit || 1, 10) || 1;
        const maxSquads = getProgramMaxSquads(prog);

        if (Array.isArray(memIds)) {
            const validMemIds = [];
            memIds.forEach(memId => {
                // Verify candidate exists in team roster so deleted candidates don't trigger member foreign key violation
                const mem = (lTeamMembers || []).find(m => String(m.id) === String(memId));
                if (!mem) {
                    purged = true;
                    return;
                }
                if (!validMemIds.some(id => String(id) === String(mem.id))) {
                    validMemIds.push(mem.id);
                }
            });
            if (isProgModified && validMemIds.length > maxEntries) {
                limitErrorMsg = `Too many candidates selected for [${prog.code || ''}] ${prog.name}: maximum ${maxEntries} allowed.`;
                return;
            }
            validMemIds.forEach(mId => {
                entries.push({ programId: prog.id, memberId: mId, squadCode: '1' });
            });
            lDraftRegistrations[progId] = validMemIds;
        } else if (typeof memIds === 'object' && memIds !== null) {
            const validSquadObj = {};
            Object.entries(memIds).forEach(([sCode, sMemIds]) => {
                if (!Array.isArray(sMemIds) || limitErrorMsg) return;
                const validIds = [];
                sMemIds.forEach(memId => {
                    const mem = (lTeamMembers || []).find(m => String(m.id) === String(memId));
                    if (!mem) {
                        purged = true;
                        return;
                    }
                    if (!validIds.some(id => String(id) === String(mem.id))) {
                        validIds.push(mem.id);
                    }
                });
                if (isProgModified && validIds.length > maxEntries) {
                    limitErrorMsg = `Too many candidates in Squad ${sCode} for [${prog.code || ''}] ${prog.name}: maximum ${maxEntries} per squad.`;
                    return;
                }
                if (validIds.length > 0) {
                    validSquadObj[String(sCode)] = validIds;
                    validIds.forEach(mId => {
                        entries.push({ programId: prog.id, memberId: mId, squadCode: String(sCode) });
                    });
                }
            });
            if (isProgModified && Object.keys(validSquadObj).length > maxSquads) {
                limitErrorMsg = `Too many squads selected for [${prog.code || ''}] ${prog.name}: maximum ${maxSquads} squad(s) allowed.`;
                return;
            }
            lDraftRegistrations[progId] = validSquadObj;
        }

    });

    if (limitErrorMsg) {
        showToast(limitErrorMsg, "warning");
        return;
    }

    if (purged) {
        saveTeamDraft();
        updateLiveDraftMetrics();
    }

    const hasAnyDrafts = Object.values(lDraftRegistrations).some(val => {
        if (Array.isArray(val)) return val.length > 0;
        if (typeof val === 'object' && val !== null) {
            return Object.values(val).some(arr => Array.isArray(arr) && arr.length > 0);
        }
        return false;
    });

    if (!hasAnyDrafts && entries.length === 0 && lDraftModifiedProgIds.size === 0) {

        showToast("Cannot submit: No candidates selected in draft.", "error");

        return;

    }



    if (entries.length === 0 && lDraftModifiedProgIds.size === 0) {

        showToast("All assigned programmes are currently conducting or concluded. No open draft changes to submit.", "info");

        window.closeFullRosterReviewModal();

        return;

    }



    const unenrolled = (typeof RulesEngine !== 'undefined') ? RulesEngine.getUnenrolledMembers(lTeamMembers, getEffectiveRegistrations()) : [];

    if (unenrolled.length > 0) {

        const proceed = await showLeaderConfirm({

            type: 'warning',

            title: 'Submit Team Roster with Unassigned Members?',

            message: `${unenrolled.length} team member(s) currently have 0 registered events. Central Admin protocol recommends every student participate in at least one competition.`,

            chips: unenrolled.map(m => ({

                name: m.name,

                chest: m.chest_number,

                section: m.section

            })),

            note: 'These members will remain registered in your team roster as non-competing / reserve attendees.',

            confirmText: 'Confirm Submission Anyway',

            cancelText: 'Back to Review'

        });

        if (!proceed) return;

    } else {

        const proceed = await showLeaderConfirm({

            type: 'success',

            title: 'Confirm Official Team Submission',

            message: `You are about to officially submit candidate nomination(s) for ${session.teamName || 'your team'} to Central Admin.`,

            note: 'Once submitted, nominations are registered in the central festival database and locked for audit.',

            confirmText: 'Confirm & Submit Roster',

            cancelText: 'Cancel'

        });

        if (!proceed) return;

    }



    const btn = document.getElementById('btnConfirmBatchSubmit');

    if (btn) {

        btn.disabled = true;

        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i> Submitting Whole Roster...';

    }



    try {

        // Fetch fresh cloud registrations before diffing so another device's recent submission is never overwritten or missed
        let freshAllRegs = lAllRegistrations || [];
        if (typeof FestDB.getAllRegistrations === 'function') {
            try {
                const fetchedRegs = await FestDB.getAllRegistrations();
                if (Array.isArray(fetchedRegs)) {
                    freshAllRegs = fetchedRegs;
                }
            } catch (fetchErr) {
                console.warn('[SAFETY] Fresh registration fetch failed, using cached registrations:', fetchErr);
            }
        }

        const freshTeamRegs = freshAllRegs.filter(r =>
            r.status !== 'cancelled' &&
            lTeamMembers.some(m => String(m.id) === String(r.member_id))
        );

        // Remove deselected old registrations (delete cleanly instead of marking 'cancelled';
        // ONLY for programmes explicitly edited in this session, NEVER for locked or untouched programmes).
        if (lDraftUserModified && lDraftModifiedProgIds.size > 0) {

            const deselectedOldRegs = freshTeamRegs.filter(r => {

                const strProgId = String(r.program_id);

                if (!lDraftModifiedProgIds.has(strProgId)) {

                    return false;

                }

                const prog = (lPrograms || []).find(p => String(p.id) === strProgId);

                if (isProgramRegistrationLocked(prog)) {

                    // NEVER remove registrations for live conducting or concluded programmes!

                    return false;

                }

                return !entries.some(e =>
                    String(e.programId) === strProgId &&
                    String(e.memberId) === String(r.member_id) &&
                    String(e.squadCode || '1') === String(r.squad_code || '1')
                );

            });

            if (deselectedOldRegs.length > 0) {
                const remIds = deselectedOldRegs.map(r => r.id).filter(Boolean);
                if (typeof FestDB.deleteRegistrationsBatch === 'function') {
                    await FestDB.deleteRegistrationsBatch(remIds);
                } else if (typeof FestDB.deleteRegistration === 'function') {
                    for (const remId of remIds) {
                        await FestDB.deleteRegistration(remId);
                    }
                }
            }

        } else {

            console.log('[SAFETY] Skipping deselection cleanup — no per-programme local edits recorded.');

        }

        // Only submit programmes that were explicitly edited locally OR have no active cloud entries yet,
        // so stale untouched programmes from one device never overwrite another device's recent changes.
        const freshTeamProgIds = new Set(freshTeamRegs.map(r => String(r.program_id)));
        const entriesToSubmit = entries.filter(e => {
            const strProgId = String(e.programId);
            return lDraftModifiedProgIds.has(strProgId) || !freshTeamProgIds.has(strProgId);
        });

        if (entriesToSubmit.length > 0) {

            await FestDB.batchSubmitTeamRegistrations(entriesToSubmit, session.teamId);

        }

        // Also confirm any remaining untouched pending / revision_requested rows for this team in one click
        const submittedKeys = new Set(entriesToSubmit.map(e => `${String(e.programId)}_${String(e.memberId)}`));
        const deletedIdsSet = new Set(
            (lDraftUserModified && lDraftModifiedProgIds.size > 0)
                ? freshTeamRegs
                    .filter(r => {
                        const strProgId = String(r.program_id);
                        if (!lDraftModifiedProgIds.has(strProgId)) return false;
                        const prog = (lPrograms || []).find(p => String(p.id) === strProgId);
                        if (isProgramRegistrationLocked(prog)) return false;
                        return !entries.some(e =>
                            String(e.programId) === strProgId &&
                            String(e.memberId) === String(r.member_id) &&
                            String(e.squadCode || '1') === String(r.squad_code || '1')
                        );
                    })
                    .map(r => String(r.id))
                : []
        );
        const remainingUnconfirmedIds = freshTeamRegs
            .filter(r => (r.status === 'revision_requested' || r.status === 'pending')
                && !deletedIdsSet.has(String(r.id))
                && !submittedKeys.has(`${String(r.program_id)}_${String(r.member_id)}`))
            .map(r => r.id)
            .filter(Boolean);
        if (remainingUnconfirmedIds.length > 0 && typeof FestDB.setRegistrationsStatusBatch === 'function') {
            await FestDB.setRegistrationsStatusBatch(remainingUnconfirmedIds, 'confirmed');
        }



        lDraftSubmitted = true;

        lDraftUserModified = false;

        lDraftModifiedProgIds.clear();

        saveTeamDraft();



        window.closeFullRosterReviewModal();

        showToast(`Master Roster Submitted! Candidate application(s) registered with Central Admin.`, 'success');

        await loadLeaderData(false);

    } catch (err) {

        console.error("Batch submission error:", err);

        const errMsg = err?.message || 'Unknown submission error';
        showToast("Error submitting master roster: " + errMsg, 'error');
        if (typeof window.showLeaderAlert === 'function') {
            window.showLeaderAlert({
                type: 'danger',
                title: 'Submission Blocked',
                message: errMsg,
                buttonText: 'OK'
            });
        }

    } finally {

        if (btn) {

            btn.disabled = false;

            btn.innerHTML = '<i class="fas fa-paper-plane mr-2"></i> Confirm &amp; Submit Whole Roster';

        }

    }

}

window.confirmBatchSubmission = confirmBatchSubmission;

window.renderFullRosterAudit = renderFullRosterAudit;

window.loadTeamDraft = loadTeamDraft;

window.saveTeamDraft = saveTeamDraft;

window.getEffectiveRegistrations = getEffectiveRegistrations;

window.getDraftRegistrations = () => lDraftRegistrations;



// Multilingual & Bidirectional Script Formatter (Arabic, Urdu, Malayalam, Kannada, English)

function renderMultilingualList(rawText) {

    if (!rawText) return '';

    const items = (rawText + '').split(/[,;\u060C\u061B\n]+/).map(s => s.trim()).filter(Boolean);

    if (items.length <= 1) {

        return `<bdi dir="auto" class="bdi-content">${escapeHtml(rawText)}</bdi>`;

    }

    return items.map(item => `<bdi dir="auto" class="bdi-item">${escapeHtml(item)}</bdi>`).join('<span class="bdi-sep"> &bull; </span>');

}



// ==============================================================================

// ART ALIVE 2026 • ANIMATED LEADER PORTAL INTRO / SPLASH SEQUENCE (2.5s LIGHT THEME)

// ==============================================================================



let _leaderIntroDismissed = false;

let _leaderIntroTimer = null;

let _leaderIntroStartTime = 0;

const LEADER_INTRO_DURATION_MS = 2500; // Display for 2.5s (within 2-3 sec window)



function initLeaderIntro() {

    const overlay = document.getElementById('leaderIntroOverlay');

    if (!overlay) return;



    // Reset state on every page load or refresh

    _leaderIntroDismissed = false;

    _leaderIntroStartTime = Date.now();

    overlay.classList.remove('dismissing', 'hidden');

    const introLogo = document.getElementById('introLogoImg');
    if (introLogo) {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark' || document.body.classList.contains('dark-mode');
        introLogo.src = isDark ? 'art_alive_brand_white.png?v=20261128_intro_1' : 'art_alive_brand.png?v=20261128_intro_1';
    }



    const progressBar = document.getElementById('introProgressBar');

    const statusText = document.getElementById('introStatusText');

    const teamWelcome = document.getElementById('introTeamWelcome');



    if (teamWelcome) {

        if (typeof session !== 'undefined' && session && session.teamName) {

            teamWelcome.innerHTML = `Welcome, <b>${escapeHtml(session.teamName)}</b>`;

        } else {

            teamWelcome.innerText = 'Welcome, Team Leader';

        }

    }



    // Step 1: Initial progress animation (0ms)

    if (progressBar) progressBar.style.width = '20%';

    if (statusText) statusText.innerText = 'Authenticating Leader Desk…';



    // Step 2: 550ms (~22% through sequence)

    setTimeout(() => {

        if (_leaderIntroDismissed) return;

        if (progressBar) progressBar.style.width = '48%';

        if (statusText) statusText.innerText = 'Synchronizing Festival Syllabus & Roster…';

    }, 550);



    // Step 3: 1300ms (~52% through sequence)

    setTimeout(() => {

        if (_leaderIntroDismissed) return;

        if (progressBar) progressBar.style.width = '75%';

        if (statusText) statusText.innerText = 'Validating Category Registrations…';

    }, 1300);



    // Step 4: 1950ms (~78% through sequence)

    setTimeout(() => {

        if (_leaderIntroDismissed) return;

        if (progressBar) progressBar.style.width = '94%';

        if (statusText) statusText.innerText = 'Connecting Live Telemetry…';

    }, 1950);



    // Step 5: Auto-dismiss at 2.5 seconds

    if (_leaderIntroTimer) clearTimeout(_leaderIntroTimer);

    _leaderIntroTimer = setTimeout(() => {

        _finishDismissLeaderIntro();

    }, LEADER_INTRO_DURATION_MS);

}



function _finishDismissLeaderIntro() {

    if (_leaderIntroDismissed) return;

    _leaderIntroDismissed = true;



    if (_leaderIntroTimer) {

        clearTimeout(_leaderIntroTimer);

        _leaderIntroTimer = null;

    }



    const overlay = document.getElementById('leaderIntroOverlay');

    const progressBar = document.getElementById('introProgressBar');

    const statusText = document.getElementById('introStatusText');



    if (progressBar) progressBar.style.width = '100%';

    if (statusText) statusText.innerText = 'Ready!';



    if (overlay) {

        overlay.classList.add('dismissing');

        setTimeout(() => {

            overlay.classList.add('hidden');

        }, 550);

    }

}



window.dismissLeaderIntro = function(e, force = false) {

    if (e && typeof e.stopPropagation === 'function') {

        e.stopPropagation();

    }

    // If user clicked or tapped to skip, force immediate dismissal

    if (force || (e && e.type === 'click')) {

        _finishDismissLeaderIntro();

        return;

    }



    // Programmatic dismiss (e.g., called after loadLeaderData):

    // Ensure the intro remains visible for the full 2 to 3 seconds duration

    if (_leaderIntroDismissed) return;

    const elapsed = Date.now() - _leaderIntroStartTime;

    if (elapsed < LEADER_INTRO_DURATION_MS) {

        // Wait for the remaining duration before finishing

        return;

    }

    _finishDismissLeaderIntro();

};



// ==============================================================================

// INSTANT DATA CACHING & OFFLINE-FIRST HYDRATION (Stale-While-Revalidate)

// ==============================================================================

function getLeaderCacheKey() {

    return (session && session.teamId) ? `FEST_LEADER_CACHE_${session.teamId}` : 'FEST_LEADER_CACHE_DEFAULT';

}



function saveLeaderCache(data) {

    if (!session || !session.teamId) return;

    try {

        const payload = {

            timestamp: Date.now(),

            teamId: session.teamId,

            rules: data.rules || lRules,

            team: data.team || lTeam,

            teamMembers: data.teamMembers || lTeamMembers,

            programs: data.programs || lPrograms,

            allRegistrations: data.allRegistrations || lAllRegistrations,

            scores: data.scores || lScores,

            submissionsOpen: window.lSubmissionsOpen !== false,

            allMembers: data.allMembers || window.lAllMembers || [],

            allTeams: data.allTeams || window.lAllTeams || []

        };

        localStorage.setItem(getLeaderCacheKey(), JSON.stringify(payload));

    } catch (e) {

        console.warn('saveLeaderCache notice:', e);

    }

}



function hydrateLeaderCache() {

    if (!session || !session.teamId) return false;

    try {

        const raw = localStorage.getItem(getLeaderCacheKey());

        if (!raw) return false;

        const cache = JSON.parse(raw);

        if (!cache || cache.teamId !== session.teamId || !Array.isArray(cache.programs) || cache.programs.length === 0) {

            return false;

        }



        // Invalidate stale cache older than 12 hours so cross-device updates aren't masked by ancient local snapshots
        if (!cache.timestamp || (Date.now() - Number(cache.timestamp) > 12 * 60 * 60 * 1000)) {
            console.info('Purging expired leader cache (> 12h old)...');
            try { localStorage.removeItem(getLeaderCacheKey()); } catch (_) {}
            return false;
        }



        lRules = cache.rules || [];

        lTeam = cache.team || { name: session.teamName, id: session.teamId };

        lTeamMembers = cache.teamMembers || [];

        lPrograms = cache.programs || [];

        lAllRegistrations = cache.allRegistrations || [];

        lScores = cache.scores || [];

        window.lTeamMembers = lTeamMembers;

        window.lPrograms = lPrograms;

        window.lAllRegistrations = lAllRegistrations;

        window.lScores = lScores;

        window.lGlobalSubmissionsOpen = cache.globalSubmissionsOpen !== false;
        window.lTeamOverrideOpen = !!cache.teamOverrideOpen;
        window.lSubmissionsOpen = (cache.submissionsOpen !== false) || window.lTeamOverrideOpen;

        window.lAllMembers = cache.allMembers || [];

        window.lAllTeams = cache.allTeams || [];



        // Instant local draft and metrics sync

        loadTeamDraft();

        updateLiveDraftMetrics();

        updateSubmissionStateUI();



        // Immediate tab badges

        const myTeamRegs = lAllRegistrations.filter(r => r.status !== 'cancelled' && lTeamMembers.some(m => m.id === r.member_id));

        const tabBadgeApps = document.getElementById('tabBadgeApplications');

        if (tabBadgeApps) tabBadgeApps.innerText = myTeamRegs.length;



        return true;

    } catch (e) {

        console.warn('hydrateLeaderCache notice:', e);

        return false;

    }

}



let leaderAppInitialized = false;

async function initLeaderApp() {

    // Header Info

    const hTeam = document.getElementById('leaderHeaderTeamName');

    if (hTeam) hTeam.innerText = session.teamName || 'Team Leader Desk';

    const hLeader = document.getElementById('leaderHeaderLeaderName');

    if (hLeader) hLeader.innerText = session.leaderName || 'Leader';

    const tTitle = document.getElementById('leaderTeamTitle');

    if (tTitle) tTitle.innerText = `${session.teamName || 'Team'} Portal`;

    if (typeof syncMobileMoreUI === 'function') syncMobileMoreUI();



    // Initialize native push notification & connection state

    initPushNotifications();

    updateLeaderConnectionIndicator();



    // 1. Instant Cache Hydration (<1ms)

    const hasCache = hydrateLeaderCache();



    // Check if a specific tab was stored or in URL hash

    const hashTab = (window.location.hash || '').replace('#', '').trim();

    let storedTab = null;

    try { storedTab = sessionStorage.getItem('FEST_LEADER_TAB'); } catch (_) {}

    const initialTab = (hashTab && ['dashboard', 'registration', 'applications', 'roster', 'schedule', 'notices', 'graph', 'results'].includes(hashTab))

        ? hashTab

        : ((storedTab && ['dashboard', 'registration', 'applications', 'roster', 'schedule', 'notices', 'graph', 'results'].includes(storedTab))

            ? storedTab

            : 'dashboard');



    switchLeaderTab(initialTab, false);



    // If cache was successfully hydrated, dismiss intro immediately so user can work with 0 lag

    if (hasCache) {

        dismissLeaderIntro(null, true);

    }



    // 2. Fetch fresh data in parallel in background

    Promise.all([

        loadLeaderData(false),

        loadLeaderCommunications()

    ]).finally(() => {

        dismissLeaderIntro(null, true);

    });



    if (leaderAppInitialized) return;

    leaderAppInitialized = true;



    // ── Real-Time Database Subscriptions (LOW-EGRESS: points & published results only) ──

    // Registrations, members, teams, and judge_submissions are fixed during live stage programmes
    // (still loaded once on initial open and via manual Refresh button).
    const _refreshLeaderLotUiInPlace = (touchedProgId) => {
        if (window._leaderUI && typeof window._leaderUI.setProgramsCache === 'function') {
            window._leaderUI.setProgramsCache(lPrograms);
        }
        if (currentProgram && (!touchedProgId || String(currentProgram.id) === String(touchedProgId))) {
            const freshProg = (lPrograms || []).find(p => String(p.id) === String(currentProgram.id)) || currentProgram;
            const activeTag = document.activeElement && document.activeElement.tagName;
            if (activeTag !== 'INPUT' && activeTag !== 'TEXTAREA' && activeTag !== 'SELECT') {
                handleProgramSelect(freshProg, { preserveSquad: true, preserveScroll: true });
            }
        }
        if (typeof currentActiveTab !== 'undefined') {
            if (currentActiveTab === 'applications') renderApplicationsHistory();
            else if (currentActiveTab === 'schedule') renderLeaderScheduleView();
            else if (currentActiveTab === 'roster') renderTeamRosterAndVerification();
        }
    };

    FestDB.subscribeToChanges('programs', (payload) => {
        const rec = payload && (payload.new || payload.record);
        const old = payload && payload.old;
        const localP = rec && Array.isArray(lPrograms) ? lPrograms.find(x => String(x.id) === String(rec.id)) : null;
        if (localP && rec) {
            const pubSame = (rec.is_published === undefined || !!rec.is_published === !!localP.is_published);
            const statusSame = (rec.status === undefined || rec.status === localP.status);
            Object.assign(localP, rec);
            if (pubSame && statusSame) {
                _refreshLeaderLotUiInPlace(rec.id);
                return; // Ignore timer/active_code/scratch_lot/reporting_status/requires_lot ticks (0 B)
            }
        } else if (rec && old && rec.is_published === old.is_published && rec.status === old.status) {
            return;
        }
        debouncedLeaderRefresh(false, 2500);
    });

    FestDB.subscribeToChanges('scores', (payload) => {
        const rec = payload && (payload.new || payload.old || payload.record);
        if (rec && rec.program_id && Array.isArray(lPrograms) && lPrograms.length > 0) {
            const p = lPrograms.find(x => String(x.id) === String(rec.program_id));
            if (p && !p.is_published) return; // Ignore live judging scores until published
        }
        debouncedLeaderRefresh(false, 3500);
    });

    FestDB.subscribeToChanges('team_discipline_scores', () => debouncedLeaderRefresh(false, 2500));

    FestDB.subscribeToChanges('communications', (payload) => {
        const recId = payload && (payload.new?.id || payload.id);
        if (recId === 'sys_team_registration_overrides') {
            debouncedLeaderRefresh(false, 3000);
            return;
        }
        if (recId && String(recId).startsWith('sys_')) return;
        loadLeaderCommunications();
    });

    FestDB.subscribeToChanges('fest_config', () => {
        debouncedLeaderRefresh(false, 3000);
        renderLeaderPerformanceGraph(false);
    });



    // ── Real-Time Event Bus Handler ───────────────────────────────────────────

    let _lastSubmissionEventTs = 0;

    FestDB.onRealtime?.((msg) => {

        if (!msg) return;

        if (msg.event === 'NEW_COMMUNICATION' && msg.data) {

            handleIncomingLeaderCommunication(msg.data);

        } else if (msg.event === 'COMMUNICATION_READ' && msg.data) {

            handleLeaderCommunicationReadEvent(msg.data);

        } else if (msg.event === 'COMMUNICATION_DELETED' && msg.data) {

            handleLeaderCommunicationDeletedEvent(msg.data);

        } else if (msg.event === 'LEADER_GRAPH_UPDATED') {

            handleLeaderGraphUpdatedRealtime(msg.data);

        } else if (msg.event === 'PROGRAM_UPDATED' || msg.event === 'PROGRAM_LOCK_CHANGED') {

            const d = msg.data || {};
            const progId = d.id || d.programId;
            const updates = d.updates || {};
            const localP = progId && Array.isArray(lPrograms) ? lPrograms.find(p => String(p.id) === String(progId)) : null;
            if (localP) {
                const prevPub = !!localP.is_published;
                const prevStatus = localP.status;
                Object.assign(localP, updates);
                if (msg.event === 'PROGRAM_LOCK_CHANGED' && d.locked !== undefined) localP.locked = !!d.locked;
                const pubChanged = updates.is_published !== undefined && !!updates.is_published !== prevPub;
                const statusChanged = updates.status !== undefined && updates.status !== prevStatus;
                if (!pubChanged && !statusChanged) {
                    _refreshLeaderLotUiInPlace(progId);
                    return;
                }
            }
            debouncedLeaderRefresh(false);

        } else if (msg.event === 'SCRATCH_LOTS_UPDATED' || msg.event === 'PROGRAM_LOT_REQUIREMENT_CHANGED' || msg.event === 'PROGRAM_REPORTING_UPDATED') {

            const d = msg.data || {};
            const progId = d.programId;
            const localP = progId && Array.isArray(lPrograms) ? lPrograms.find(p => String(p.id) === String(progId)) : null;
            if (localP) {
                if (msg.event === 'SCRATCH_LOTS_UPDATED' && d.scratch_lot !== undefined) localP.scratch_lot = d.scratch_lot;
                if (msg.event === 'PROGRAM_LOT_REQUIREMENT_CHANGED') localP.requires_lot = !!d.requires_lot;
                if (msg.event === 'PROGRAM_REPORTING_UPDATED') {
                    if (d.reporting_status !== undefined) localP.reporting_status = d.reporting_status;
                    if (d.reporting_locked !== undefined) localP.reporting_locked = d.reporting_locked;
                    if (d.reported_by !== undefined) localP.reported_by = d.reported_by;
                }
                _refreshLeaderLotUiInPlace(progId);
            }

        } else if (msg.event === 'LOTS_UPDATED' || msg.event === 'LOTS_AUTO_ASSIGNED') {

            const d = msg.data || {};
            const updates = Array.isArray(d.updates) ? d.updates : null;
            if (updates && updates.length > 0) {
                updates.forEach(u => {
                    const localReg = (lAllRegistrations || []).find(r => String(r.id) === String(u.id));
                    if (localReg) localReg.lot_code = u.lot_code || '';
                });
                _refreshLeaderLotUiInPlace(d.programId);
            } else if (msg.event !== 'LOTS_AUTO_ASSIGNED') {
                debouncedLeaderRefresh(false);
            }

        } else if (msg.event === 'ATTENDANCE_UPDATED' || msg.event === 'REGISTRATION_UPDATED' || msg.event === 'REGISTRATION_STATUS_CHANGED') {

            const d = msg.data || {};
            if (msg.event === 'REGISTRATION_UPDATED' && d.regId && d.updates) {
                const localReg = (lAllRegistrations || []).find(r => String(r.id) === String(d.regId));
                if (localReg) {
                    Object.assign(localReg, d.updates);
                    _refreshLeaderLotUiInPlace(localReg.program_id || d.programId);
                    return;
                }
            }
            const ids = Array.isArray(d.regIds) ? d.regIds : (d.regId ? [d.regId] : []);
            if (ids.length > 0) {
                let allFound = true;
                let touchedPid = d.programId || null;
                ids.forEach(id => {
                    const localReg = (lAllRegistrations || []).find(r => String(r.id) === String(id));
                    if (!localReg) { allFound = false; return; }
                    if (d.attendance_status !== undefined) localReg.attendance_status = d.attendance_status;
                    if (d.status !== undefined) localReg.status = d.status;
                    if (d.reported_by !== undefined) localReg.reported_by = d.reported_by;
                    if (!touchedPid) touchedPid = localReg.program_id;
                });
                if (allFound) {
                    _refreshLeaderLotUiInPlace(touchedPid);
                    return;
                }
            }
            debouncedLeaderRefresh(false);

        } else if (msg.event === 'REGISTRATION_CANCELLED' || msg.event === 'REGISTRATION_RESTORED' || msg.event === 'REGISTRATION_DELETED' || msg.event === 'REGISTRATIONS_BATCH_SUBMITTED') {

            debouncedLeaderRefresh(false);

        } else if (msg.event === 'SCORE_UPDATED' || msg.event === 'JUDGE_SUBMISSION_UPDATED' || msg.event === 'PROGRAM_TIE_RESOLVED') {

            debouncedLeaderRefresh(false);

        } else if (msg.event === 'FEST_CONFIG_UPDATED' || msg.event === 'SUBMISSIONS_WINDOW_CHANGED' || msg.event === 'TEAM_SUBMISSION_OVERRIDE_CHANGED') {

            if (msg.event === 'SUBMISSIONS_WINDOW_CHANGED' && typeof msg.data?.isOpen !== 'undefined') {

                _lastSubmissionEventTs = Date.now();

                window.lGlobalSubmissionsOpen = !!msg.data.isOpen;
                window.lSubmissionsOpen = !!(window.lGlobalSubmissionsOpen || window.lTeamOverrideOpen);

                updateSubmissionStateUI();

                if (currentProgram) {

                    handleProgramSelect(currentProgram, { preserveSquad: true, preserveScroll: true });

                }

            } else if (msg.event === 'FEST_CONFIG_UPDATED' && msg.data?.festConfig && typeof msg.data.festConfig.submissions_open !== 'undefined') {

                window.lGlobalSubmissionsOpen = msg.data.festConfig.submissions_open !== false;
                window.lSubmissionsOpen = !!(window.lGlobalSubmissionsOpen || window.lTeamOverrideOpen);

                updateSubmissionStateUI();

                if (currentProgram) {

                    handleProgramSelect(currentProgram, { preserveSquad: true, preserveScroll: true });

                }

            } else if (msg.event === 'TEAM_SUBMISSION_OVERRIDE_CHANGED' && msg.data) {

                const overrides = msg.data.overrides || {};
                const unlockedForMe = !!(session.teamId && overrides[String(session.teamId)]);
                if (msg.data.teamId && String(msg.data.teamId) === String(session.teamId)) {
                    showToast(
                        unlockedForMe
                            ? 'Registration unlocked for your team by Central Admin!'
                            : 'Registration re-frozen by Central Admin.',
                        unlockedForMe ? 'success' : 'warning'
                    );
                }
                window.lTeamOverrideOpen = unlockedForMe;
                window.lSubmissionsOpen = !!((window.lGlobalSubmissionsOpen !== false) || window.lTeamOverrideOpen);
                updateSubmissionStateUI();
                updateProgramDropdown();
                if (currentProgram) {
                    handleProgramSelect(currentProgram, { preserveSquad: true, preserveScroll: true });
                }

            }

            debouncedLeaderRefresh(false);

            renderLeaderPerformanceGraph(false);

        } else if (msg.event === 'SCORING_MODE_CHANGED' && msg.data?.mode) {

            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {

                RulesEngine.setActiveScoringMode(msg.data.mode);

            }

            debouncedLeaderRefresh(false);

        } else if (msg.event === 'COMPOSITE_SCORING_CONFIG_UPDATED' && msg.data) {

            if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.setCompositeConfig === 'function') {

                RulesEngine.setCompositeConfig(msg.data);

            }

            debouncedLeaderRefresh(false);

        } else if (msg.event === 'RULES_UPDATED' || msg.event === 'SECTION_RENAMED') {

            if (typeof FestDB !== 'undefined' && typeof FestDB._invalidateRefCache === 'function') {

                FestDB._invalidateRefCache('rules', 'programs', 'members');

            }

            debouncedLeaderRefresh(false);

        } else if (msg.event === 'POINTS_SCOPE_CHANGED' && msg.data?.scope) {

            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {

                RulesEngine.setActivePointsScope(msg.data.scope);

            }

            debouncedLeaderRefresh(false);

        } else if (msg.event === 'CALL_REQUEST' && msg.data) {

            showIncomingCallOverlay(msg.data);

        } else if (msg.event === 'CALL_END' && msg.data) {

            dismissCallOverlay(msg.data.callId);

        }

    });



    window.addEventListener('fest-submission-status-changed', (e) => {

        const now = Date.now();

        if (now - _lastSubmissionEventTs < 500) return; // Skip if realtime already handled

        _lastSubmissionEventTs = now;

        if (e && e.detail && typeof e.detail.isOpen !== 'undefined') {

            window.lGlobalSubmissionsOpen = !!e.detail.isOpen;

            window.lSubmissionsOpen = !!(window.lGlobalSubmissionsOpen || window.lTeamOverrideOpen);

            updateSubmissionStateUI();

            if (currentProgram) {

                handleProgramSelect(currentProgram, { preserveSquad: true, preserveScroll: true });

            }

        }

        debouncedLeaderRefresh(false);

    });



    window.addEventListener('fest-leader-graph-updated', (e) => {

        if (e && e.detail) {

            handleLeaderGraphUpdatedRealtime(e.detail);

        }

    });



    window.addEventListener('fest-scoring-mode-changed', (e) => {

        if (e && e.detail?.mode) {

            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {

                RulesEngine.setActiveScoringMode(e.detail.mode);

            }

            debouncedLeaderRefresh(false);

        }

    });



    window.addEventListener('fest-points-scope-changed', (e) => {

        if (e && e.detail?.scope) {

            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {

                RulesEngine.setActivePointsScope(e.detail.scope);

            }

            debouncedLeaderRefresh(false);

        }

    });



    // Tab visibility and reconnection sync

    let lastLeaderVisibilitySync = Date.now();

    document.addEventListener('visibilitychange', () => {

        if (document.visibilityState === 'visible' && (Date.now() - lastLeaderVisibilitySync > 60000)) {

            lastLeaderVisibilitySync = Date.now();

            updateLeaderConnectionIndicator();

            loadLeaderData(false);

            loadLeaderCommunications();

        }

    });



    window.addEventListener('online', () => {

        updateLeaderConnectionIndicator();

        loadLeaderData(true);

        loadLeaderCommunications();

    });

    window.addEventListener('offline', () => {

        updateLeaderConnectionIndicator();

    });

    window.addEventListener('fest-program-published-changed', () => {

        debouncedLeaderRefresh(false);

    });

}



window.addEventListener('DOMContentLoaded', async () => {

    session = getLeaderSession();

    if (session && session.role === 'leader' && session.teamId) {

        hideLeaderLoginOverlay();

        initLeaderIntro();

        await initLeaderApp();

    } else {

        showLeaderLoginOverlay();

    }

});



function logout() {

    const cacheKey = getLeaderCacheKey();

    sessionStorage.removeItem('FEST_SESSION');

    try { localStorage.removeItem('FEST_LEADER_SAVED_SESSION'); } catch (_) {}

    try { if (cacheKey) localStorage.removeItem(cacheKey); } catch (_) {}

    session = {};
    leaderAppInitialized = false;
    currentProgram = null;
    window.currentActiveSquad = '1';
    if (selectedMemberIds && typeof selectedMemberIds.clear === 'function') {
        selectedMemberIds.clear();
    }
    lDraftRegistrations = {};
    lDraftUserModified = false;
    lDraftModifiedProgIds = new Set();
    lDraftSubmitted = false;
    lTeamMembers = [];
    lPrograms = [];
    lAllRegistrations = [];
    lRules = [];
    lScores = [];

    showLeaderLoginOverlay();

    showToast("Signed out of Team Leader desk.", "info");

}

window.logout = logout;



function showToast(message, type = 'info') {

    const container = document.getElementById('toastContainer') || document.getElementById('toast-container');

    if (!container) return;

    const toast = document.createElement('div');

    toast.className = `toast toast-${type}`;

    let icon = '<i class="fas fa-info-circle text-blue"></i>';

    if (type === 'success') icon = '<i class="fas fa-check-circle text-green"></i>';

    if (type === 'error' || type === 'warning') icon = '<i class="fas fa-exclamation-circle text-red"></i>';

    toast.innerHTML = `<span class="toast__icon mr-1">${icon}</span> <span>${escapeHtml(message)}</span>`;

    container.appendChild(toast);

    setTimeout(() => {

        toast.classList.add('dismissing');

        setTimeout(() => toast.remove(), 200);

    }, 3500);

}



// ==============================================================================

// TAB NAVIGATION SYSTEM

// ==============================================================================



window.switchLeaderTab = function(tabId, updateHistory = true) {

    if (tabId === 'roster') tabId = 'applications';

    if (!['dashboard', 'registration', 'applications', 'roster', 'schedule', 'notices', 'graph', 'results'].includes(tabId)) return;

    currentActiveTab = tabId;

    try { sessionStorage.setItem('FEST_LEADER_TAB', tabId); } catch (_) {}

    if (updateHistory) {

        try { history.replaceState(null, '', `#${tabId}`); } catch (_) {}

    }



    // Update tab buttons and accessibility states

    document.querySelectorAll('.leader-tab-btn').forEach(btn => {

        if (btn.id === 'mobileMoreTabBtn') return;

        const isActive = btn.dataset.tab === tabId;

        if (isActive) {

            btn.classList.add('active');

            btn.setAttribute('aria-selected', 'true');

            btn.setAttribute('tabindex', '0');

            // Auto scroll active tab into view if container is overflowing on tablet/mobile

            if (window.innerWidth >= 768) {

                btn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });

            }

        } else {

            btn.classList.remove('active');

            btn.setAttribute('aria-selected', 'false');

            btn.setAttribute('tabindex', '-1');

        }

    });

    const moreBtn = document.getElementById('mobileMoreTabBtn');

    const isSecondaryTab = ['results', 'notices', 'graph'].includes(tabId);

    if (moreBtn) {

        moreBtn.classList.toggle('active', isSecondaryTab);

    }

    document.querySelectorAll('.mobile-sheet-item[data-sheet-tab]').forEach(item => {

        item.classList.toggle('active', item.dataset.sheetTab === tabId);

    });

    if (typeof syncMobileMoreUI === 'function') syncMobileMoreUI();



    // Update tab panes and lock viewport scrolling for registration studio

    document.querySelectorAll('.leader-tab-pane').forEach(pane => {

        if (pane.id === `pane-${tabId}`) {

            pane.classList.add('active');

        } else {

            pane.classList.remove('active');

        }

    });



    if (tabId === 'registration') {

        document.body.classList.add('reg-studio-active');

        document.documentElement.classList.add('reg-studio-active');

    } else {

        document.body.classList.remove('reg-studio-active');

        document.documentElement.classList.remove('reg-studio-active');

    }



    // Lazy load or refresh tab contents

    if (tabId === 'applications') {

        renderApplicationsHistory();

    } else if (tabId === 'schedule') {

        renderLeaderScheduleView();

    } else if (tabId === 'roster') {

        renderTeamRosterAndVerification();

    } else if (tabId === 'notices') {

        renderEmbeddedNoticesDesk();

        // Clear unread notices badge when opening notices tab

        const unreadNotifBadge = document.getElementById('tabBadgeNotices');

        if (unreadNotifBadge) unreadNotifBadge.style.display = 'none';

    } else if (tabId === 'graph') {

        const graphBadge = document.getElementById('tabBadgeGraph');

        if (graphBadge) graphBadge.style.display = 'none';

        renderLeaderPerformanceGraph(true);

    } else if (tabId === 'dashboard') {

        renderLeaderPerformanceGraph(false);

    } else if (tabId === 'results') {

        renderLeaderResultsPage();

    } else if (tabId === 'registration') {

        if (window._leaderUI && typeof window._leaderUI.setProgramsCache === 'function') {

            window._leaderUI.setProgramsCache(lPrograms);

        } else {

            updateProgramDropdown();

        }

        if (currentProgram) {

            const freshProg = (lPrograms || []).find(p => String(p.id) === String(currentProgram.id)) || currentProgram;
            handleProgramSelect(freshProg, { preserveSquad: true, preserveScroll: true });

        }

    }



    window.scrollTo({ top: 0, behavior: 'smooth' });

};



// Keyboard ArrowLeft / ArrowRight support for accessible tab navigation

document.addEventListener('keydown', (e) => {

    if (!e.target || !e.target.classList || !e.target.classList.contains('leader-tab-btn')) return;

    const tabBtns = Array.from(document.querySelectorAll('.leader-tab-btn'));

    const idx = tabBtns.indexOf(e.target);

    if (idx === -1) return;

    

    let nextIdx = -1;

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {

        nextIdx = (idx + 1) % tabBtns.length;

    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {

        nextIdx = (idx - 1 + tabBtns.length) % tabBtns.length;

    }

    if (nextIdx !== -1) {

        e.preventDefault();

        const targetBtn = tabBtns[nextIdx];

        targetBtn.focus();

        window.switchLeaderTab(targetBtn.dataset.tab);

    }

});



// ==============================================================================

// NATIVE BROWSER WEB PUSH NOTIFICATIONS API

// ==============================================================================



function initPushNotifications() {

    updatePushUiState();

}



function updatePushUiState() {

    const pill = document.getElementById('topbarPushPill');

    const pillIcon = document.getElementById('topbarPushIcon');

    const pillText = document.getElementById('topbarPushText');

    const badge = document.getElementById('pushPermissionBadge');

    const btnEnable = document.getElementById('btnEnablePush');



    if (!('Notification' in window)) {

        if (pill) {

            pill.className = 'push-status-pill push-status-pill--blocked';

            if (pillIcon) pillIcon.innerHTML = '<i class="fas fa-bell-slash"></i>';

            if (pillText) pillText.innerText = 'Push: Unsupported';

        }

        if (badge) {

            badge.innerText = 'Not Supported';

            badge.className = 'badge badge-neutral';

        }

        if (btnEnable) btnEnable.disabled = true;

        return;

    }



    const permission = Notification.permission;



    if (permission === 'granted') {

        if (pill) {

            pill.className = 'push-status-pill push-status-pill--active';

            if (pillIcon) pillIcon.innerHTML = '<i class="fas fa-bell"></i>';

            if (pillText) pillText.innerText = 'Push: Active';

        }

        if (badge) {

            badge.innerText = 'Active (Granted)';

            badge.className = 'badge badge-green';

        }

        if (btnEnable) {

            btnEnable.innerHTML = '<i class="fas fa-check-circle mr-1"></i> Notifications Active';

            btnEnable.className = 'btn btn-outline btn-sm text-green';

            btnEnable.disabled = false;

        }

    } else if (permission === 'denied') {

        if (pill) {

            pill.className = 'push-status-pill push-status-pill--blocked';

            if (pillIcon) pillIcon.innerHTML = '<i class="fas fa-bell-slash"></i>';

            if (pillText) pillText.innerText = 'Push: Blocked';

        }

        if (badge) {

            badge.innerText = 'Blocked in Browser';

            badge.className = 'badge badge-red';

        }

        if (btnEnable) {

            btnEnable.innerHTML = '<i class="fas fa-lock mr-1"></i> Permission Blocked';

            btnEnable.className = 'btn btn-secondary btn-sm';

            btnEnable.disabled = true;

        }

    } else {

        // default / prompt

        if (pill) {

            pill.className = 'push-status-pill push-status-pill--prompt';

            if (pillIcon) pillIcon.innerHTML = '<i class="fas fa-bell"></i>';

            if (pillText) pillText.innerText = 'Push: Enable';

        }

        if (badge) {

            badge.innerText = 'Not Enabled';

            badge.className = 'badge badge-amber';

        }

        if (btnEnable) {

            btnEnable.innerHTML = '<i class="fas fa-bell mr-1"></i> Enable Push Notifications';

            btnEnable.className = 'btn btn-primary btn-sm';

            btnEnable.disabled = false;

        }

    }

}



window.handleTopbarPushClick = function() {

    if (!('Notification' in window)) {

        showToast('Browser notifications are not supported on this device.', 'warning');

        return;

    }

    if (Notification.permission === 'default') {

        requestPushPermission();

    } else {

        switchLeaderTab('notices');

    }

};



window.requestPushPermission = async function() {

    if (!('Notification' in window)) {

        showToast('Web notifications are not supported by your browser.', 'error');

        return;

    }



    try {

        const permission = await Notification.requestPermission();

        updatePushUiState();



        if (permission === 'granted') {

            showToast('Push notifications enabled! You will receive live alerts.', 'success');

            triggerNativePush('FestPro Push Notifications Activated', {

                body: 'You will receive instant alerts for announcements, schedule changes, and messages from Admin.',

                tag: 'fest-push-welcome'

            });

        } else if (permission === 'denied') {

            showToast('Notifications were blocked. Please enable them in your browser settings.', 'warning');

        }

    } catch (err) {

        console.error('Push permission request error:', err);

    }

};



window.testNativePushNotification = function() {

    if (FestDB && FestDB.playNotificationChime) {

        FestDB.playNotificationChime('normal');

    }



    if (!('Notification' in window)) {

        showToast('Notification chime played. Native push is not supported in this browser.', 'info');

        return;

    }



    if (Notification.permission === 'granted') {

        triggerNativePush('FestPro Test Notification', {

            body: 'Central Admin audio chime and native desktop/mobile push alert verified successfully!',

            tag: 'test-push-' + Date.now()

        });

        showToast('Test notification dispatched!', 'success');

    } else if (Notification.permission === 'default') {

        requestPushPermission();

    } else {

        showToast('Push permission is blocked in browser settings.', 'error');

    }

};



function triggerNativePush(title, options = {}) {

    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    try {

        const notif = new Notification(title, {

            body: options.body || '',

            icon: 'header_design.png',

            badge: 'header_design.png',

            tag: options.tag || 'fest-alert',

            vibrate: [200, 100, 200]

        });

        notif.onclick = () => {

            window.focus();

            if (options.tab) {

                switchLeaderTab(options.tab);

            }

            notif.close();

        };

    } catch (e) {

        console.warn('Native push notification error:', e);

    }

}



// ==============================================================================

// CORE DATA LOADER & DASHBOARD KPI ENGINE

// ==============================================================================



async function loadLeaderData(fullReload = true) {

    try {

        const [rules, teams, members, progs, regs, scores, submissionsOpen, scoringMode, pointsScope, teamOverrides] = await Promise.all([

            FestDB.getRules(),

            FestDB.getTeams(),

            FestDB.getMembers(),

            FestDB.getPrograms(),

            FestDB.getRegistrations(),

            FestDB.getScores(),

            FestDB.getSubmissionStatus(),

            FestDB.getScoringMode(),

            FestDB.getPointsScope ? FestDB.getPointsScope() : Promise.resolve('top3_only'),

            FestDB.getTeamSubmissionOverrides ? FestDB.getTeamSubmissionOverrides() : Promise.resolve({}),

            FestDB.getSystemConfig ? FestDB.getSystemConfig('composite_scoring_config').then(cfg => {
                if (cfg && typeof RulesEngine !== 'undefined' && typeof RulesEngine.setCompositeConfig === 'function') {
                    RulesEngine.setCompositeConfig(cfg);
                }
            }).catch(() => {}) : Promise.resolve(null)

        ]);



        if (scoringMode && typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {

            RulesEngine.setActiveScoringMode(scoringMode);

        }

        if (pointsScope && typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {

            RulesEngine.setActivePointsScope(pointsScope);

        }



        lRules = rules;

        lTeam = teams.find(t => t.id === session.teamId) || { name: session.teamName, id: session.teamId };

        lTeamMembers = members.filter(m => m.team_id === session.teamId);

        lPrograms = progs;

        lAllRegistrations = regs;

        lScores = scores;

        window.lTeamMembers = lTeamMembers;

        window.lPrograms = progs;

        window.lAllRegistrations = regs;

        window.lScores = scores;

        window.lGlobalSubmissionsOpen = submissionsOpen !== false;

        window.lTeamOverrideOpen = !!(teamOverrides && session.teamId && teamOverrides[String(session.teamId)]);

        window.lSubmissionsOpen = window.lGlobalSubmissionsOpen || window.lTeamOverrideOpen;

        window.lAllMembers = members || [];

        window.lAllTeams = teams || [];



        // Save fresh snapshot to cache for instant future reloads

        saveLeaderCache({

            rules,

            team: lTeam,

            teamMembers: lTeamMembers,

            programs: lPrograms,

            allRegistrations: lAllRegistrations,

            scores: lScores,

            submissionsOpen: window.lSubmissionsOpen,

            globalSubmissionsOpen: window.lGlobalSubmissionsOpen,

            teamOverrideOpen: window.lTeamOverrideOpen,

            allMembers: members,

            allTeams: teams

        });



        // Initialize or synchronize team draft state

        loadTeamDraft();

        updateLiveDraftMetrics();



        // Update Dynamic UI based on submission status (handles lock banner, tab labels, etc.)

        updateSubmissionStateUI();



        // Team Championship Score (Follows Admin-released snapshot & suspense control)

        try {

            if (typeof FestDB !== 'undefined' && FestDB.getPublishedLeaderGraph) {

                _lastLeaderGraphSnapshot = await FestDB.getPublishedLeaderGraph();

            }

        } catch (_) {}



        const statPts = document.getElementById('statTeamTotalPoints');

        const tabBarPts = document.getElementById('tabBarTeamPoints');
        const topbarBadge = document.getElementById('topbarPointsBadge');

        if (_lastLeaderGraphSnapshot && _lastLeaderGraphSnapshot.isSuspense) {
            if (statPts) statPts.innerText = 'Suspense';
            if (tabBarPts) tabBarPts.innerText = 'Suspense';
            if (topbarBadge) topbarBadge.style.display = 'none';
        } else if (_lastLeaderGraphSnapshot && Array.isArray(_lastLeaderGraphSnapshot.teams)) {
            const snapTeam = _lastLeaderGraphSnapshot.teams.find(t => t.id === session.teamId || (t.code && (session.teamCode || '').toUpperCase() === t.code.toUpperCase()));
            const snapPts = snapTeam ? (snapTeam.formattedTotal || snapTeam.total || '0') : '0';
            if (statPts) statPts.innerText = `${snapPts} pts`;
            if (tabBarPts) tabBarPts.innerText = `${snapPts} pts`;
            if (topbarBadge) topbarBadge.style.display = '';

        } else {

            // Live calculation fallback instead of static 0.0 pts

            let fallbackPts = '0.0';

            if (typeof RulesEngine !== 'undefined' && RulesEngine.calculateChampionships) {

                try {

                    const st = RulesEngine.calculateChampionships(lPrograms, lAllRegistrations, members, teams, lScores);

                    const tList = Array.isArray(st.teams) ? st.teams : Object.values(st.teams || {});

                    const mt = tList.find(t => String(t.id) === String(session.teamId) || (t.code && String(session.teamCode || '').toUpperCase() === String(t.code).toUpperCase()));

                    if (mt) fallbackPts = mt.formattedTotal || String(mt.total || '0');

                } catch(_) {}

            }

            if (statPts) statPts.innerText = `${fallbackPts} pts`;

            if (tabBarPts) tabBarPts.innerText = `${fallbackPts} pts`;

        }



        // Calculate Team Registrations & Status Counts

        const myTeamRegs = lAllRegistrations.filter(r => lTeamMembers.some(m => m.id === r.member_id));

        const confirmedCount = myTeamRegs.filter(r => r.status === 'confirmed').length;

        const pendingCount = myTeamRegs.filter(r => r.status === 'pending').length;

        const revisionCount = myTeamRegs.filter(r => r.status === 'revision_requested').length;



        // Update 4-Card Dashboard KPI Grid

        const kpiMembers = document.getElementById('kpiTeamMembers');

        const kpiMembersSub = document.getElementById('kpiTeamMembersSub');

        if (kpiMembers) kpiMembers.innerText = lTeamMembers.length;

        if (kpiMembersSub) {

            const jrCount = lTeamMembers.filter(m => (m.section || '').toLowerCase().match(/core|junior/)).length;

            const srCount = lTeamMembers.filter(m => (m.section || '').toLowerCase().match(/prime|senior/)).length;

            kpiMembersSub.innerText = `${jrCount} Junior · ${srCount} Senior`;

        }



        const kpiTotalApps = document.getElementById('kpiTotalApps');

        const kpiTotalAppsSub = document.getElementById('kpiTotalAppsSub');

        if (kpiTotalApps) kpiTotalApps.innerText = myTeamRegs.length;

        if (kpiTotalAppsSub) {

            const uniqueProgs = new Set(myTeamRegs.map(r => r.program_id)).size;

            kpiTotalAppsSub.innerText = `${uniqueProgs} distinct programme(s)`;

        }



        const kpiApproved = document.getElementById('kpiApprovedApps');

        const kpiPending = document.getElementById('kpiPendingApps');

        if (kpiApproved) kpiApproved.innerText = confirmedCount;

        if (kpiPending) kpiPending.innerText = pendingCount;



        const kpiRevision = document.getElementById('kpiRevisionApps');

        const kpiRevisionSub = document.getElementById('kpiRevisionSub');

        const kpiRevisionCard = document.getElementById('kpiRevisionCard');

        if (kpiRevision) kpiRevision.innerText = revisionCount;

        if (kpiRevisionSub) {

            if (revisionCount > 0) {

                kpiRevisionSub.innerHTML = `<strong class="text-red">${revisionCount} entry requires change!</strong> Click to edit.`;

                if (kpiRevisionCard) kpiRevisionCard.style.borderColor = 'var(--amber)';

            } else {

                kpiRevisionSub.innerText = 'All entries compliant';

                if (kpiRevisionCard) kpiRevisionCard.style.borderColor = '';

            }

        }



        // Tab badge counters

        const tabBadgeApps = document.getElementById('tabBadgeApplications');

        if (tabBadgeApps) tabBadgeApps.innerText = myTeamRegs.length;





        // Quota Rules Summary Bar

        renderQuotaSummaryPills();



        // ART ALIVE Protocol Rule: Minimum participation audit (only displayed when submissions are open)

        const isSubOpen = window.lSubmissionsOpen !== false;

        const effectiveRegs = getEffectiveRegistrations();

        const unenrolled = (typeof RulesEngine !== 'undefined') ? RulesEngine.getUnenrolledMembers(lTeamMembers, effectiveRegs) : [];

        const rosterAlert = document.getElementById('leaderRosterAlert');

        const unenrolledText = document.getElementById('leaderUnenrolledText');

        const rosterTabAlert = document.getElementById('tabBadgeRosterAlert');

        const btnToggleNames = document.getElementById('btnToggleUnenrolledNames');

        const btnToggleLabel = document.getElementById('btnToggleUnenrolledLabel');

        const collapseList = document.getElementById('leaderUnenrolledListCollapse');



        if (rosterAlert && unenrolledText) {

            if (isSubOpen && unenrolled.length > 0) {

                rosterAlert.classList.remove('hidden');

                if (rosterTabAlert) rosterTabAlert.style.display = 'inline-flex';

                const names = unenrolled.map(m => `${escapeHtml(m.name)} (${escapeHtml(m.chest_number)})`).join(', ');

                unenrolledText.innerHTML = `<strong>${unenrolled.length} member(s)</strong> have not been enrolled yet. Every student needs at least 1 event.`;

                if (collapseList) {

                    collapseList.innerHTML = `<em>${names}</em>`;

                }

                if (btnToggleNames) {

                    btnToggleNames.classList.remove('hidden');

                }

                if (btnToggleLabel) {

                    btnToggleLabel.innerText = `View List (${unenrolled.length})`;

                }

            } else {

                rosterAlert.classList.add('hidden');

                if (rosterTabAlert) rosterTabAlert.style.display = 'none';

                if (btnToggleNames) btnToggleNames.classList.add('hidden');

                if (collapseList) collapseList.classList.add('hidden');

            }

        }



        // Update Program Selector

        if (window._leaderUI && typeof window._leaderUI.setProgramsCache === 'function') {

            window._leaderUI.setProgramsCache(lPrograms);

        } else {

            updateProgramDropdown();

        }



        if (currentProgram) {

            const freshProg = (lPrograms || []).find(p => String(p.id) === String(currentProgram.id)) || currentProgram;
            handleProgramSelect(freshProg, { preserveSquad: true, preserveScroll: true });

        }



        // Refresh dynamic tabs - prioritize active tab for immediate responsive feel

        if (currentActiveTab === 'applications') {

            renderApplicationsHistory();

        } else if (currentActiveTab === 'schedule') {

            renderLeaderScheduleView();

        } else if (currentActiveTab === 'roster') {

            renderTeamRosterAndVerification();

        } else if (currentActiveTab === 'notices') {

            renderDashboardRecentNotices();

        } else if (currentActiveTab === 'graph') {

            renderLeaderPerformanceGraph(false);

        } else if (currentActiveTab === 'results') {

            renderLeaderResultsPage();

        }



        // Defer secondary tabs to prevent blocking active workspace

        setTimeout(() => {

            if (currentActiveTab !== 'applications') renderApplicationsHistory();

            if (currentActiveTab !== 'schedule') renderLeaderScheduleView();

            if (currentActiveTab !== 'roster') renderTeamRosterAndVerification();

            if (currentActiveTab !== 'notices') renderDashboardRecentNotices();

            if (currentActiveTab !== 'graph') renderLeaderPerformanceGraph(false);

            if (currentActiveTab !== 'results') renderLeaderResultsPage();

            checkForNewResultBroadcasts();

        }, 120);



    } catch (err) {

        console.error("Leader data load error:", err);

        showToast("Error loading team data", "error");

    }

}

window.loadLeaderData = loadLeaderData;



function updateSubmissionStateUI() {

    const isSubOpen = window.lSubmissionsOpen !== false;

    const revProgIds = new Set(
        (lAllRegistrations || [])
            .filter(r => {
                if (r.status !== 'revision_requested') return false;
                if (!(lTeamMembers || []).some(m => String(m.id) === String(r.member_id))) return false;
                const prog = (lPrograms || []).find(p => String(p.id) === String(r.program_id));
                return !isProgramRegistrationLocked(prog);
            })
            .map(r => String(r.program_id))
    );
    const hasRevisions = revProgIds.size > 0;



    // Live Draft Status Bar in Tab 2 (only when general submissions are open)

    const draftStatusBar = document.getElementById('leaderDraftStatusBar');

    if (draftStatusBar) {

        if (isSubOpen) {

            draftStatusBar.classList.remove('hidden');

        } else {

            draftStatusBar.classList.add('hidden');

        }

    }

    // Batch Revision Bar in Tab 2 (only when frozen + revision programmes exist)
    const revBatchBar = document.getElementById('leaderRevisionBatchBar');
    if (revBatchBar) {
        if (!isSubOpen && hasRevisions) {
            revBatchBar.classList.remove('hidden');
            const cntEl1 = document.getElementById('revBatchProgCount');
            const cntEl2 = document.getElementById('revBatchBtnCount');
            if (cntEl1) cntEl1.innerText = revProgIds.size;
            if (cntEl2) cntEl2.innerText = revProgIds.size;
        } else {
            revBatchBar.classList.add('hidden');
        }
    }



    // Tab 2 navigation button

    const tabIcon = document.getElementById('tabNavProgIcon');

    const tabLabel = document.getElementById('tabNavProgLabel');

    if (tabIcon) {

        tabIcon.className = isSubOpen ? 'fas fa-trophy' : 'fas fa-users-viewfinder';

    }

    if (tabLabel) {

        tabLabel.innerHTML = isSubOpen 

            ? '<span class="hide-tablet">Programme </span><span class="tab-label-desktop">Registration</span><span class="tab-label-mobile">Register</span>'

            : '<span class="hide-tablet">Programme </span><span class="tab-label-desktop">Participants</span><span class="tab-label-mobile">Lineup</span>';

    }



    // Tab 3 navigation button

    const appTabIcon = document.getElementById('tabNavAppIcon');

    const appTabLabel = document.getElementById('tabNavAppLabel');

    if (appTabIcon) {

        appTabIcon.className = 'fas fa-user-graduate';

    }

    if (appTabLabel) {

        appTabLabel.innerHTML = '<span class="hide-tablet">Student </span><span class="tab-label-desktop">Competitions</span><span class="tab-label-mobile">Students</span>';

    }



    // Dashboard Quota Strip & Banners

    const quotaStrip = document.getElementById('dashboardQuotaPillsBar');

    if (quotaStrip) {

        if (isSubOpen) quotaStrip.classList.remove('hidden');

        else quotaStrip.classList.add('hidden');

    }



    const lockBanner = document.getElementById('leaderSubmissionLockBanner');

    if (lockBanner) {

        if (isSubOpen) lockBanner.classList.add('hidden');

        else lockBanner.classList.remove('hidden');

    }



    // ART ALIVE Roster Participation Notice & Tab Badge (hide completely when submissions are off)

    const rosterAlert = document.getElementById('leaderRosterAlert');

    const rosterTabAlert = document.getElementById('tabBadgeRosterAlert');

    const btnRosterAssign = document.getElementById('btnLeaderRosterAssign');

    if (!isSubOpen) {

        if (rosterAlert) rosterAlert.classList.add('hidden');

        if (rosterTabAlert) rosterTabAlert.style.display = 'none';

        if (btnRosterAssign) btnRosterAssign.classList.add('hidden');

    } else {

        if (btnRosterAssign) btnRosterAssign.classList.remove('hidden');

    }



    // Dashboard Action Button

    const btnDashNewApp = document.getElementById('btnDashboardNewApp');

    const btnDashNewAppIcon = document.getElementById('btnDashboardNewAppIcon');

    const btnDashNewAppText = document.getElementById('btnDashboardNewAppText');

    if (btnDashNewAppIcon) {

        btnDashNewAppIcon.className = isSubOpen ? 'fas fa-plus mr-1' : 'fas fa-calendar-check mr-1';

    }

    if (btnDashNewAppText) {
        btnDashNewAppText.innerText = isSubOpen ? 'Apply' : 'Schedule';
    }

    // Dashboard Quick Action Tile 1
    const dashTile1Icon = document.getElementById('dashTile1Icon');
    const dashTile1Title = document.getElementById('dashTile1Title');
    const dashTile1Desc = document.getElementById('dashTile1Desc');
    if (dashTile1Icon) {
        dashTile1Icon.innerHTML = isSubOpen 
            ? '<i class="fas fa-layer-group"></i>'
            : '<i class="fas fa-users-viewfinder"></i>';
    }
    if (dashTile1Title) {
        dashTile1Title.innerText = isSubOpen ? 'Register Programmes' : 'Lineup & Rosters';
    }

    if (dashTile1Desc) {

        dashTile1Desc.innerText = isSubOpen

            ? 'Browse festival syllabus, review eligibility rules & submit candidates.'

            : 'Review confirmed candidate lists, lot numbers, stage venues & schedules.';

    }



    // Tab 2: Programme Desk Page Header

    const eyeEl = document.getElementById('progDeskEyebrow');

    const titleEl = document.getElementById('progDeskTitle');

    const subEl = document.getElementById('progDeskSub');



    if (eyeEl) {

        eyeEl.innerHTML = isSubOpen 

            ? '<i class="fas fa-trophy"></i> Programme Desk'

            : '<i class="fas fa-users-viewfinder"></i> Programme Participants Desk';

    }

    if (titleEl) {

        titleEl.innerText = isSubOpen ? 'Apply for Programmes' : 'Programme Participants & Roster';

    }

    if (subEl) {

        subEl.innerText = isSubOpen

            ? 'Select a programme from the syllabus, review its regulations, and enroll eligible team members.'

            : 'View confirmed participants, allocated lot codes, chest numbers, and staging line-up for every programme.';

    }



    // Tab 2: Hide registration-only status filters when closed

    const progStatusFilters = document.getElementById('prog-status-filters');

    if (progStatusFilters) {

        if (isSubOpen) {

            progStatusFilters.classList.remove('hidden');

        } else {

            progStatusFilters.classList.add('hidden');

            currentProgStatusFilter = 'all';

        }

    }



    // Tab 2: Update mobile tab desk switcher label

    const mobileTabDesk = document.getElementById('regMobileTabDesk');

    if (mobileTabDesk) {

        mobileTabDesk.innerHTML = isSubOpen

            ? '<i class="fas fa-user-edit"></i> <span>Candidate Desk</span>'

            : '<i class="fas fa-list-check"></i> <span>Confirmed Lineup</span>';

    }



    // Tab 3: Schedule & Lineup Header

    const appEye = document.getElementById('appHeaderEyebrow');

    const appTitle = document.getElementById('appHeaderTitle');

    const appSub = document.getElementById('appHeaderSub');



    if (appEye) {

        appEye.innerHTML = '<i class="fas fa-user-graduate text-blue"></i> Student Performance &amp; Team Points';

    }

    if (appTitle) {
        appTitle.innerText = 'Students & Points';
    }

    if (appSub) {

        appSub.innerText = 'Review each student\'s points given to the team. Tap any student to open full details of their competitions, schedule, and positions.';

    }

}



window.handleDashboardActionClick = function() {

    if (window.lSubmissionsOpen !== false) {

        switchLeaderTab('registration');

    } else {

        switchLeaderTab('applications');

    }

};



function renderQuotaSummaryPills() {

    const jrRule = lRules.find(r => (r.section || '').toLowerCase().match(/core|junior/));

    const srRule = lRules.find(r => (r.section || '').toLowerCase().match(/prime|senior/));



    const elJs = document.getElementById('quota-val-js');

    if (elJs) elJs.innerText = `Max ${jrRule?.max_stage_items ?? 2}`;



    const elJns = document.getElementById('quota-val-jns');

    if (elJns) elJns.innerText = `Max ${jrRule?.max_non_stage_items ?? 3}`;



    const elSs = document.getElementById('quota-val-ss');

    if (elSs) elSs.innerText = `Max ${srRule?.max_stage_items ?? 3}`;



    const elSns = document.getElementById('quota-val-sns');

    if (elSns) elSns.innerText = `Max ${srRule?.max_non_stage_items ?? 4}`;



    const elGrp = document.getElementById('quota-val-grp');

    if (elGrp) elGrp.innerText = `Max ${srRule?.max_group_items ?? 4}`;



    const elFree = document.getElementById('quota-val-free');

    if (elFree) elFree.innerText = `Exempt`;

}



let currentProgStatusFilter = 'all';

let currentProgSectionFilter = 'all';

let currentProgTypeFilter = 'all';



function matchesProgSection(p, secKey) {
    if (!p || !secKey || secKey === 'all') return true;
    const key = secKey.trim().toLowerCase();
    const sec = (p.section || '').trim().toLowerCase();
    const code = (p.code || '').trim();
    if (key.includes('public') || key === 'general' || key === 'open' || key === 'non-quota') {
        return sec.includes('public') || sec === 'general' || sec === 'open' || p.is_free_item === true || code.startsWith('PB') || code.startsWith('G') || (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup && RulesEngine.isGroup(p));
    }
    if (key.includes('core') || key.includes('junior')) {
        return (sec.includes('core') || sec.includes('junior') || code.startsWith('J') || code.startsWith('C')) && !sec.includes('public') && !sec.includes('general') && !code.startsWith('PB') && !code.startsWith('G');
    }
    if (key.includes('prime') || key.includes('senior')) {
        return (sec.includes('prime') || sec.includes('senior') || code.startsWith('S') || (code.startsWith('P') && !code.startsWith('PB'))) && !sec.includes('public') && !sec.includes('general') && !code.startsWith('G');
    }
    return sec === key || sec.includes(key);
}



function matchesProgType(p, typeKey) {
    if (!p || !typeKey || typeKey === 'all') return true;
    const key = typeKey.toLowerCase();
    const typ = (p.type || '').trim().toLowerCase();
    const cat = (p.category || '').trim().toLowerCase();
    const sec = (p.section || '').trim().toLowerCase();
    const name = (p.name || '').trim().toLowerCase();

    const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(p) :
                  (typ === 'public' || sec.includes('public') || sec === 'general' || typ.includes('group') || cat.includes('group') || name.includes('group') || p.is_group === true || p.isGroup === true);

    if (key === 'public' || key === 'group') {
        return isGrp;
    } else if (key === 'non-quota' || key === 'nonquota' || key === 'free') {
        return isGrp || p.is_free_item === true || typ.includes('special');
    } else if (key === 'stage') {
        if (isGrp) return false;
        return (typ === 'stage' || typ.includes('stage')) && !typ.includes('non') && !typ.includes('off') && !typ.includes('group');
    } else if (key === 'non-stage' || key === 'nonstage') {
        if (isGrp) return false;
        return (typ === 'non-stage' || typ.includes('non') || typ.includes('off')) && !typ.includes('group');
    }
    return typ === key || cat === key;
}



function renderExceededSlotBadge(count, max, labelPrefix = '', compact = false) {
    const pad = compact ? '2px 7px' : '5px 12px';
    const fs = compact ? 'fs-10' : 'fs-12';
    const txt = compact ? `Exceeded (${count}/${max})` : `${labelPrefix}Limit Exceeded (${count}/${max})`;
    return `<span class="badge badge-red ${fs} font-700" style="padding: ${pad}; background: rgba(239, 68, 68, 0.14); color: #dc2626; border: 1px solid rgba(239, 68, 68, 0.35); font-variant-numeric: tabular-nums;"><i class="fas fa-exclamation-triangle mr-1"></i>${txt}</span>`;
}

function getProgramTeamStatus(prog) {

    if (!prog) return { status: 'vacant', existingCount: 0, maxEntries: 1, hasRevision: false, isExceeded: false };

    const maxEntries = prog.max_team_entries || prog.group_members_limit || 1;
    const maxSquads = getProgramMaxSquads(prog);
    const totalMax = maxEntries * maxSquads;

    const isSubOpen = window.lSubmissionsOpen !== false;



    // Real-time team count: live candidate desk state has highest priority in draft mode

    let teamCount = 0;

    const strProgId = String(prog.id);

    if (isSubOpen) {

        if (currentProgram && String(currentProgram.id) === strProgId && typeof selectedMemberIds !== 'undefined') {

            let otherSquadsCount = 0;
            if (maxSquads > 1 && typeof lDraftRegistrations !== 'undefined' && lDraftRegistrations[strProgId] && typeof lDraftRegistrations[strProgId] === 'object' && !Array.isArray(lDraftRegistrations[strProgId])) {
                Object.entries(lDraftRegistrations[strProgId]).forEach(([sq, arr]) => {
                    if (String(sq) !== String(window.currentActiveSquad || '1') && Array.isArray(arr)) {
                        otherSquadsCount += arr.length;
                    }
                });
            }
            teamCount = selectedMemberIds.size + otherSquadsCount;

        } else if (typeof lDraftRegistrations !== 'undefined' && lDraftRegistrations && (strProgId in lDraftRegistrations)) {

            teamCount = getAllDraftMembersForProg(strProgId).length;

        } else {

            teamCount = 0;

        }

    } else {

        const teamRegs = (lAllRegistrations || []).filter(r => 

            String(r.program_id) === strProgId &&

            r.status !== 'cancelled' &&

            (lTeamMembers.some(m => String(m.id) === String(r.member_id)) || String(r.team_id) === String(session.teamId))

        );

        teamCount = (new Set(teamRegs.map(r => String(r.member_id)))).size;

    }



    const rawHasRevision = (lAllRegistrations || []).some(r => 

        String(r.program_id) === strProgId &&

        r.status === 'revision_requested' &&

        lTeamMembers.some(m => String(m.id) === String(r.member_id))

    );

    const hasRevision = (!isSubOpen) && rawHasRevision;



    const isFull = teamCount >= totalMax;

    const isExceeded = teamCount > totalMax;

    let status = 'vacant';

    if (hasRevision) status = 'revision';

    else if (isFull) status = 'full';

    else if (teamCount > 0) status = 'partial';

    return { status, existingCount: teamCount, maxEntries: totalMax, perSquadMax: maxEntries, maxSquads, hasRevision, isFull, isExceeded, isPartial: (teamCount > 0 && !isFull) };

}



let regStudioSearchQuery = '';

window.handleRegStudioSearch = function(val) {

    regStudioSearchQuery = (val || '').trim().toLowerCase();

    updateProgramDropdown();

};



window.switchRegStudioMobileView = function(view) {

    const container = document.getElementById('registrationStudioContainer');

    const tabProgs = document.getElementById('regMobileTabProgs');

    const tabDesk = document.getElementById('regMobileTabDesk');



    if (view === 'desk') {

        if (container) {

            container.classList.remove('show-progs');

            container.classList.add('show-desk');

        }

        if (tabDesk) tabDesk.classList.add('active');

        if (tabProgs) tabProgs.classList.remove('active');

    } else {

        if (container) {

            container.classList.remove('show-desk');

            container.classList.add('show-progs');

        }

        if (tabProgs) tabProgs.classList.add('active');

        if (tabDesk) tabDesk.classList.remove('active');

    }

};



window.resetRegStudioFilters = function() {

    currentProgStatusFilter = 'all';

    currentProgSectionFilter = 'all';

    currentProgTypeFilter = 'all';

    regStudioSearchQuery = '';

    const searchInp = document.getElementById('regStudioProgSearch');

    if (searchInp) searchInp.value = '';

    document.querySelectorAll('#prog-status-filters button, #prog-status-filters .chip').forEach(c => {

        if (c.dataset.status === 'all') c.classList.add('selected');

        else c.classList.remove('selected');

    });

    const secSelect = document.getElementById('regStudioSectionFilter');

    if (secSelect) secSelect.value = 'all';

    const typeSelect = document.getElementById('regStudioTypeFilter');

    if (typeSelect) typeSelect.value = 'all';

    updateFilterSelectStyles();

    updateProgramDropdown();

};



function getFilteredPrograms() {

    return (lPrograms || []).filter(p => {

        const teamInfo = getProgramTeamStatus(p);

        if (currentProgStatusFilter === 'vacant' && teamInfo.status !== 'vacant' && teamInfo.status !== 'partial') return false;

        if (currentProgStatusFilter === 'full' && teamInfo.status !== 'full') return false;

        if (currentProgStatusFilter === 'revision' && teamInfo.status !== 'revision') return false;



        // Section filter (Junior, Senior, General)

        if (currentProgSectionFilter && currentProgSectionFilter !== 'all') {

            if (!matchesProgSection(p, currentProgSectionFilter)) return false;

        }



        // Type filter (Stage, Non-Stage, Group, Non-Quota)

        if (currentProgTypeFilter && currentProgTypeFilter !== 'all') {

            if (!matchesProgType(p, currentProgTypeFilter)) return false;

        }



        if (regStudioSearchQuery) {

            const haystack = [

                p.code || '',

                p.name || '',

                p.section || '',

                p.type || '',

                p.venue || ''

            ].join(' ').toLowerCase();

            if (!haystack.includes(regStudioSearchQuery)) return false;

        }



        return true;

    });

}



window.setProgStatusFilter = function(status) {

    currentProgStatusFilter = status;

    document.querySelectorAll('#prog-status-filters button, #prog-status-filters .chip').forEach(c => {

        if (c.dataset.status === status) c.classList.add('selected');

        else c.classList.remove('selected');

    });

    updateProgramDropdown();

};



window.handleRegSectionChange = function(section) {

    currentProgSectionFilter = section || 'all';

    updateFilterSelectStyles();

    updateProgramDropdown();

};



window.handleRegTypeChange = function(type) {

    currentProgTypeFilter = type || 'all';

    updateFilterSelectStyles();

    updateProgramDropdown();

};



function updateFilterSelectStyles() {

    const secSel = document.getElementById('regStudioSectionFilter');

    const typSel = document.getElementById('regStudioTypeFilter');

    if (secSel) {

        const isAct = (secSel.value && secSel.value !== 'all');

        secSel.classList.toggle('filter-active', isAct);

        const wrap = secSel.nextElementSibling;

        if (wrap && wrap.classList.contains('custom-select-wrap')) {

            wrap.classList.toggle('filter-active', isAct);

        }

    }

    if (typSel) {

        const isAct = (typSel.value && typSel.value !== 'all');

        typSel.classList.toggle('filter-active', isAct);

        const wrap = typSel.nextElementSibling;

        if (wrap && wrap.classList.contains('custom-select-wrap')) {

            wrap.classList.toggle('filter-active', isAct);

        }

    }

}



window.setSectionFilter = function(el, section) {

    currentProgSectionFilter = section || 'all';

    const secSelect = document.getElementById('regStudioSectionFilter');

    if (secSelect) secSelect.value = section || 'all';

    updateFilterSelectStyles();

    updateProgramDropdown();

};



window.handleSelectProgramById = function(progId) {

    const prog = (lPrograms || []).find(p => p.id === progId);

    if (prog) {

        switchLeaderTab('registration');

        window.handleProgramSelect(prog, { preserveScroll: true });

        if (window.innerWidth <= 960) {

            if (typeof switchRegStudioMobileView === 'function') {

                switchRegStudioMobileView('desk');

            }

            window.scrollTo({ top: 0, behavior: 'smooth' });

        } else {

            const detailsDiv = document.getElementById('selected-program-info') || document.getElementById('selectedProgDetails');

            if (detailsDiv) detailsDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

        }

    }

};



window.handleProgramChange = function() {

    const sel = document.getElementById('leaderProgSelect');

    if (!sel || !sel.value) {

        window.handleProgramSelect(null);

        return;

    }

    const prog = (lPrograms || []).find(p => p.id === sel.value);

    window.handleProgramSelect(prog);

};



function scrollProgCardIntoNav(card) {
    if (!card) return;
    const navList = document.getElementById('regStudioProgList');
    if (navList && navList.contains(card) && navList.scrollHeight > navList.clientHeight) {
        const listTop = navList.scrollTop;
        const listBottom = listTop + navList.clientHeight;
        const cardTop = card.offsetTop;
        const cardBottom = cardTop + card.offsetHeight;
        if (cardTop < listTop) {
            navList.scrollTo({ top: Math.max(0, cardTop - 8), behavior: 'smooth' });
        } else if (cardBottom > listBottom) {
            navList.scrollTo({ top: cardBottom - navList.clientHeight + 8, behavior: 'smooth' });
        }
    }
}

window.navigateProgram = function(direction) {

    const filtered = getFilteredPrograms();

    if (filtered.length === 0) return;

    let idx = filtered.findIndex(p => p.id === currentProgram?.id);

    if (idx === -1) {

        idx = (direction > 0) ? 0 : filtered.length - 1;

    } else {

        idx = (idx + direction + filtered.length) % filtered.length;

    }

    const nextProg = filtered[idx];

    if (nextProg) {

        window.handleProgramSelect(nextProg, { preserveScroll: true });

        const card = document.getElementById(`regNavCard_${nextProg.id}`);

        scrollProgCardIntoNav(card);

    }

};



window.openProgDirectoryModal = function() {

    const modal = document.getElementById('progDirectoryModal');

    if (modal) {

        renderProgDirectoryTable();

        modal.classList.remove('hidden');

    }

};



window.closeProgDirectoryModal = function() {

    const modal = document.getElementById('progDirectoryModal');

    if (modal) modal.classList.add('hidden');

};



window.renderProgDirectoryTable = function() {

    const tbody = document.getElementById('progDirectoryTableBody');

    const countEl = document.getElementById('dirModalCount');

    const searchVal = (document.getElementById('dirModalSearch')?.value || '').toLowerCase().trim();

    if (!tbody) return;



    let list = lPrograms || [];

    if (searchVal) {

        list = list.filter(p => 

            (p.name || '').toLowerCase().includes(searchVal) ||

            (p.code || '').toLowerCase().includes(searchVal) ||

            (p.section || '').toLowerCase().includes(searchVal) ||

            (p.type || '').toLowerCase().includes(searchVal)

        );

    }



    if (countEl) countEl.innerText = `Showing ${list.length} of ${(lPrograms || []).length} programmes`;



    if (list.length === 0) {

        tbody.innerHTML = '<tr><td colspan="6" class="text-c text-muted p-4">No programmes match your filter.</td></tr>';

        return;

    }



    tbody.innerHTML = list.map(p => {

        const teamInfo = getProgramTeamStatus(p);

        let statusBadge = '<span class="badge badge-green fs-11">Open (0/' + teamInfo.maxEntries + ')</span>';

        if (teamInfo.status === 'revision') statusBadge = '<span class="badge badge-amber fs-11">Revision Needed</span>';

        else if (teamInfo.isExceeded) statusBadge = renderExceededSlotBadge(teamInfo.existingCount, teamInfo.maxEntries, '', true);

        else if (teamInfo.status === 'full') statusBadge = '<span class="badge badge-blue fs-11">Completed (' + teamInfo.existingCount + '/' + teamInfo.maxEntries + ')</span>';



        const quotaLabel = teamInfo.maxSquads > 1
            ? `Max ${teamInfo.perSquadMax} &times; ${teamInfo.maxSquads} squads`
            : `Max ${teamInfo.maxEntries}/team`;

        return `

            <tr>

                <td><code>${escapeHtml(p.code || '—')}</code></td>

                <td><b><bdi dir="auto">${escapeHtml(p.name)}</bdi></b></td>

                <td><span class="badge badge-neutral">${escapeHtml(p.section || 'General')} · ${escapeHtml(p.type || 'Stage')}</span></td>

                <td>${quotaLabel}</td>

                <td>${statusBadge}</td>

                <td>

                    <button type="button" class="btn btn-xs btn-primary" onclick="closeProgDirectoryModal(); handleSelectProgramById('${p.id}');">

                        Select

                    </button>

                </td>

            </tr>

        `;

    }).join('');

};



function updateProgramDropdown() {

    let cntAll = (lPrograms || []).length;

    let cntVacant = 0;

    let cntFull = 0;

    let cntRevision = 0;



    const vacantPrograms = [];



    (lPrograms || []).forEach(p => {

        const teamInfo = getProgramTeamStatus(p);

        if (teamInfo.status === 'revision') {

            cntRevision++;

        } else if (teamInfo.status === 'full') {

            cntFull++;

        } else {

            cntVacant++;

            vacantPrograms.push(p);

        }

    });



    const elAll = document.getElementById('count-progs-all');

    const elVac = document.getElementById('count-progs-vacant');

    const elFul = document.getElementById('count-progs-full');

    const elRev = document.getElementById('count-progs-revision');

    if (elAll) elAll.innerText = cntAll;

    if (elVac) elVac.innerText = cntVacant;

    if (elFul) elFul.innerText = cntFull;

    if (elRev) elRev.innerText = cntRevision;

    if (currentProgStatusFilter === 'revision' && cntRevision === 0) {
        currentProgStatusFilter = 'all';
        document.querySelectorAll('#prog-status-filters button, #prog-status-filters .chip').forEach(c => {
            c.classList.toggle('selected', c.dataset.status === 'all');
        });
    }



    // Update Dropdown Option Counts (Like Admin Pages)
    const secSel = document.getElementById('regStudioSectionFilter');
    if (secSel) {
        const curSec = secSel.value;
        const countJr = (lPrograms || []).filter(p => matchesProgSection(p, 'Junior')).length;
        const countSr = (lPrograms || []).filter(p => matchesProgSection(p, 'Senior')).length;
        const countGen = (lPrograms || []).filter(p => matchesProgSection(p, 'General')).length;

        const optAll = secSel.querySelector('option[value="all"]');
        const optJr = secSel.querySelector('option[value="Junior"]') || secSel.querySelector('option[value="Core Zone"]');
        const optSr = secSel.querySelector('option[value="Senior"]') || secSel.querySelector('option[value="Prime Zone"]');
        const optGen = secSel.querySelector('option[value="General"]') || secSel.querySelector('option[value="Public Zone"]');

        if (optAll) optAll.textContent = `All Sections (${cntAll})`;
        if (optJr) optJr.textContent = `Junior (${countJr})`;
        if (optSr) optSr.textContent = `Senior (${countSr})`;
        if (optGen) optGen.textContent = `General (${countGen})`;

        secSel.value = curSec;
        if (typeof CustomSelect !== 'undefined' && typeof CustomSelect.sync === 'function') {
            CustomSelect.sync(secSel);
        }
    }

    const typSel = document.getElementById('regStudioTypeFilter');
    if (typSel) {
        const curTyp = typSel.value;
        const countStage = (lPrograms || []).filter(p => matchesProgType(p, 'Stage')).length;
        const countNonStage = (lPrograms || []).filter(p => matchesProgType(p, 'Non-Stage')).length;
        const countGroup = (lPrograms || []).filter(p => matchesProgType(p, 'Group')).length;
        const countNonQuota = (lPrograms || []).filter(p => matchesProgType(p, 'Non-Quota')).length;

        const optAll = typSel.querySelector('option[value="all"]');
        const optStg = typSel.querySelector('option[value="Stage"]');
        const optNon = typSel.querySelector('option[value="Non-Stage"]');
        const optGrp = typSel.querySelector('option[value="Group"]') || typSel.querySelector('option[value="Public"]');
        const optNq = typSel.querySelector('option[value="Non-Quota"]');

        if (optAll) optAll.textContent = `All Types (${cntAll})`;
        if (optStg) optStg.textContent = `Stage (${countStage})`;
        if (optNon) optNon.textContent = `Non-Stage (${countNonStage})`;
        if (optGrp) optGrp.textContent = `Group (${countGroup})`;
        if (optNq) {
            if (countNonQuota === 0) {
                optNq.style.display = 'none';
            } else {
                optNq.style.display = '';
                optNq.textContent = `Non-Quota (${countNonQuota})`;
            }
        }

        typSel.value = curTyp;
        if (typeof CustomSelect !== 'undefined' && typeof CustomSelect.sync === 'function') {
            CustomSelect.sync(typSel);
        }
    }

    updateFilterSelectStyles();



    const isSubOpen = window.lSubmissionsOpen !== false;

    const filtered = getFilteredPrograms();



    const mobileCountEl = document.getElementById('regMobileProgsCount');

    if (mobileCountEl) mobileCountEl.innerText = filtered.length;



    // Render Master Syllabus Programme Cards in Registration Studio Left Pane

    const progListEl = document.getElementById('regStudioProgList');

    if (progListEl) {

        const prevProgScrollTop = progListEl.scrollTop;

        if (filtered.length === 0) {

            if (!lPrograms || lPrograms.length === 0) {

                progListEl.innerHTML = `

                    <div class="card p-4 text-center text-muted m-2" style="background: var(--surface-2); border-radius: var(--r-md); border: 1px dashed var(--border);">

                        <div style="font-size: 24px; color: var(--blue); margin-bottom: 8px;"><i class="fas fa-circle-notch fa-spin"></i></div>

                        <div class="font-700 fs-13 text-0 mb-1">Loading Syllabus...</div>

                        <div class="fs-11 text-muted">Syncing festival events and candidate data</div>

                    </div>

                `;

            } else {

                progListEl.innerHTML = `

                    <div class="card p-4 text-center text-muted m-2" style="background: var(--surface-2); border-radius: var(--r-md); border: 1px dashed var(--border);">

                        <div style="font-size: 24px; color: var(--text-3); margin-bottom: 6px;"><i class="fas fa-search"></i></div>

                        <div class="font-700 fs-13 text-0 mb-1">No matching programmes</div>

                        <div class="fs-11 text-muted mb-3">Try adjusting your search or filters</div>

                        <button type="button" class="btn btn-xs btn-outline" onclick="resetRegStudioFilters()">

                            <i class="fas fa-redo-alt mr-1"></i> Clear Filters

                        </button>

                    </div>

                `;

            }

        } else {

            progListEl.innerHTML = filtered.map(p => {

                const teamInfo = getProgramTeamStatus(p);

                const isSel = currentProgram && currentProgram.id === p.id;

                let statusBadge = '';

                const isProgLocked = isProgramRegistrationLocked(p);



                if (isProgLocked) {

                    const isLive = (p.status || '').toLowerCase() === 'deployed';

                    if (isLive) {

                        statusBadge = `<span class="badge badge-purple fs-10 font-700" style="padding: 2px 7px; background: rgba(147, 51, 234, 0.15); color: #7e22ce; border: 1px solid rgba(147, 51, 234, 0.3); font-variant-numeric: tabular-nums;"><i class="fas fa-lock mr-1"></i>Live Stage</span>`;

                    } else {

                        statusBadge = `<span class="badge badge-neutral fs-10 font-700" style="padding: 2px 7px; background: #f3f4f6; color: #4b5563; border: 1px solid #d1d5db; font-variant-numeric: tabular-nums;"><i class="fas fa-lock mr-1"></i>Concluded</span>`;

                    }

                } else if (!isSubOpen) {

                    if (teamInfo.hasRevision) {

                        statusBadge = '<span class="badge badge-amber fs-10 font-700" style="padding: 2px 7px;"><i class="fas fa-edit mr-1"></i> Revision</span>';

                    } else if (teamInfo.isExceeded) {

                        statusBadge = renderExceededSlotBadge(teamInfo.existingCount, teamInfo.maxEntries, '', true);

                    } else if (teamInfo.isFull) {

                        statusBadge = `<span class="badge badge-green fs-10 font-700" style="padding: 2px 7px; background: rgba(16, 185, 129, 0.15); color: #059669; border: 1px solid rgba(16, 185, 129, 0.3);"><i class="fas fa-check mr-1"></i> Full (${teamInfo.existingCount}/${teamInfo.maxEntries})</span>`;

                    } else if (teamInfo.existingCount > 0) {

                        statusBadge = `<span class="badge badge-amber fs-10 font-700" style="padding: 2px 7px; background: #fef3c7; color: #b45309; border: 1px solid #fde68a;"><i class="fas fa-clock mr-1"></i> Partial (${teamInfo.existingCount}/${teamInfo.maxEntries})</span>`;

                    } else {

                        statusBadge = `<span class="badge badge-neutral fs-10 text-muted" style="padding: 2px 7px; border: 1px solid var(--border);"><i class="fas fa-minus mr-1"></i> None</span>`;

                    }

                } else {

                    if (teamInfo.status === 'revision') {

                        statusBadge = '<span class="badge badge-amber fs-10 font-700" style="padding: 2px 7px; background: #fef3c7; color: #b45309; border: 1px solid #fde68a;"><i class="fas fa-edit mr-1"></i> Revision</span>';

                    } else if (teamInfo.isExceeded) {

                        statusBadge = renderExceededSlotBadge(teamInfo.existingCount, teamInfo.maxEntries, '', true);

                    } else if (teamInfo.status === 'full') {

                        statusBadge = `<span class="badge badge-green fs-10 font-700" style="padding: 2px 7px; background: rgba(16, 185, 129, 0.15); color: #059669; border: 1px solid rgba(16, 185, 129, 0.3); font-variant-numeric: tabular-nums;"><i class="fas fa-check mr-1"></i>Full (${teamInfo.existingCount}/${teamInfo.maxEntries})</span>`;

                    } else if (teamInfo.status === 'partial') {

                        statusBadge = `<span class="badge badge-amber fs-10 font-700" style="padding: 2px 7px; background: #fef3c7; color: #b45309; border: 1px solid #fde68a; font-variant-numeric: tabular-nums;"><i class="fas fa-clock mr-1"></i>Partial (${teamInfo.existingCount}/${teamInfo.maxEntries})</span>`;

                    } else {

                        statusBadge = `<span class="badge badge-neutral fs-10 text-muted" style="padding: 2px 7px; border: 1px solid var(--border); font-variant-numeric: tabular-nums;"><i class="fas fa-plus mr-1"></i>Open (0/${teamInfo.maxEntries})</span>`;

                    }

                }



                return `

                    <div class="reg-nav-card ${isSel ? 'active' : ''}" id="regNavCard_${p.id}" onclick="handleSelectProgramById('${p.id}')">

                        <div class="flex between items-c gap-2">

                            <div class="flex items-c gap-2 min-w-0" style="overflow: hidden;">

                                <span class="reg-code-badge">${escapeHtml(p.code || '—')}</span>

                                <span class="reg-card-title truncate" title="${escapeHtml(p.name)}"><bdi dir="auto">${escapeHtml(p.name)}</bdi></span>

                            </div>

                            <div class="flex-shrink-0">

                                ${statusBadge}

                            </div>

                        </div>

                        <div class="reg-nav-card-meta">

                            <span>${escapeHtml(p.section || 'General')}</span>

                            <span class="reg-meta-sep">&bull;</span>

                            <span>${escapeHtml(p.type || 'Stage')}</span>

                            ${p.std_time_minutes ? `<span class="reg-meta-sep">&bull;</span><span>${escapeHtml(p.std_time_minutes)}m</span>` : ''}

                        </div>

                    </div>

                `;

            }).join('');

        }

        if (prevProgScrollTop > 0) {
            progListEl.scrollTop = Math.min(prevProgScrollTop, Math.max(0, progListEl.scrollHeight - progListEl.clientHeight));
        }

    }



    // Synchronize hidden legacy select for backwards compatibility

    const sel = document.getElementById('leaderProgSelect');

    if (sel) {

        const defaultLabel = isSubOpen 

            ? `-- Choose Programme (${filtered.length} matching) --`

            : `-- View Participants (${filtered.length} matching) --`;



        sel.innerHTML = `<option value="">${defaultLabel}</option>`;



        filtered.forEach(p => {

            const isSel = currentProgram && currentProgram.id === p.id;

            const codePrefix = p.code ? `[${escapeHtml(p.code)}] ` : '';

            const rawOptionText = `${codePrefix}${p.name} (${p.section} · ${p.type})`;



            const opt = document.createElement('option');

            opt.value = p.id;

            opt.text = rawOptionText;

            if (isSel) opt.selected = true;

            sel.appendChild(opt);

        });



        if (currentProgram && filtered.some(p => p.id === currentProgram.id)) {

            sel.value = currentProgram.id;

        }

    }



    // Auto-select initial program if none selected

    if (!currentProgram && (lPrograms || []).length > 0) {

        const toSelect = vacantPrograms[0] || filtered[0] || (lPrograms || [])[0];

        if (toSelect) {

            window.handleProgramSelect(toSelect);

        }

    } else if (currentProgram && !regStudioSearchQuery && !filtered.some(p => p.id === currentProgram.id) && filtered.length > 0) {

        window.handleProgramSelect(filtered[0]);

    } else if (currentProgram) {

        document.querySelectorAll('.reg-nav-card').forEach(c => c.classList.remove('active'));

        const activeCard = document.getElementById(`regNavCard_${currentProgram.id}`);

        if (activeCard) activeCard.classList.add('active');

    }

}

window.updateProgramDropdown = updateProgramDropdown;



// Global handler called when selecting a program

window.handleProgramSelect = function(prog, options = {}) {

    const workspace = document.getElementById('progDeskWorkspace');

    const emptyHub = document.getElementById('progDeskEmptyHub');

    const prevProgId = currentProgram ? String(currentProgram.id) : null;
    const isSameProg = !!(prog && prevProgId && prevProgId === String(prog.id));
    const prevSquad = String(window.currentActiveSquad || '1');

    if (!isSameProg) {
        window._isEditingRevision = false;
    }

    if (!prog) {

        currentProgram = null;
        window.currentActiveSquad = '1';

        selectedMemberIds.clear();

        if (workspace) workspace.classList.add('hidden');

        if (emptyHub) emptyHub.classList.remove('hidden');

        const sel = document.getElementById('leaderProgSelect');

        if (sel) sel.value = '';

        return;

    }



    currentProgram = prog;

    selectedMemberIds.clear();

    if (!options.preserveSquad || !isSameProg) {
        currentCandidateFilter = 'matched';
    }

    candidateSearchQuery = '';

    const searchInput = document.getElementById('candidateSearchInput');

    if (searchInput) searchInput.value = '';



    if (workspace) workspace.classList.remove('hidden');

    if (emptyHub) emptyHub.classList.add('hidden');



    // Highlight active card in Syllabus Navigator and scroll into view if needed

    document.querySelectorAll('.reg-nav-card').forEach(c => c.classList.remove('active'));

    const activeCard = document.getElementById(`regNavCard_${prog.id}`);

    if (activeCard) {

        activeCard.classList.add('active');

        if (!isSameProg && !options.preserveScroll) {
            scrollProgCardIntoNav(activeCard);
        }

    }



    const sel = document.getElementById('leaderProgSelect');

    if (sel && sel.value !== currentProgram.id) {

        sel.value = currentProgram.id;

    }



    if (options.preserveSquad && isSameProg) {
        window.currentActiveSquad = prevSquad;
    } else {
        window.currentActiveSquad = '1';
    }
    const maxSquads = getProgramMaxSquads(currentProgram);

    // Load drafted candidate IDs for this programme (or auto-select revision requests)
    if (isProgramRegistrationLocked(currentProgram)) {
        // For locked programs, nominations are permanently fixed from confirmed database registrations
        const lockedRegs = (lAllRegistrations || []).filter(r =>
            String(r.program_id) === String(currentProgram.id) &&
            r.status !== 'cancelled' &&
            lTeamMembers.some(m => String(m.id) === String(r.member_id))
        );
        selectedMemberIds.clear();
        if (maxSquads > 1) {
            const bySquad = {};
            lockedRegs.forEach(r => {
                const sq = String(r.squad_code || '1');
                if (!bySquad[sq]) bySquad[sq] = [];
                bySquad[sq].push(String(r.member_id));
            });
            for (let sqNum = 1; sqNum <= maxSquads; sqNum++) {
                setDraftMembersForSquad(currentProgram.id, String(sqNum), bySquad[String(sqNum)] || []);
            }
            (bySquad[window.currentActiveSquad] || []).forEach(id => selectedMemberIds.add(String(id)));
        } else {
            lockedRegs.forEach(r => selectedMemberIds.add(String(r.member_id)));
            setDraftMembersForSquad(currentProgram.id, window.currentActiveSquad, Array.from(selectedMemberIds));
        }
    } else {
        const hasExplicitDraft = hasExplicitDraftForSquad(currentProgram.id, window.currentActiveSquad);
        const draftedMemIds = getDraftMembersForSquad(currentProgram.id, window.currentActiveSquad);
        selectedMemberIds.clear();
        if (hasExplicitDraft) {
            draftedMemIds.forEach(id => selectedMemberIds.add(String(id)));
        } else {
            // Auto-select existing team candidates for revision programmes on first visit (keep both revision_requested and already-confirmed teammates)
            const allProgTeamRegs = (lAllRegistrations || []).filter(r =>
                String(r.program_id) === String(currentProgram.id) &&
                r.status !== 'cancelled' &&
                lTeamMembers.some(m => String(m.id) === String(r.member_id))
            );
            const hasAnyRev = allProgTeamRegs.some(r => r.status === 'revision_requested');
            if (hasAnyRev) {
                if (maxSquads > 1) {
                    for (let sqNum = 1; sqNum <= maxSquads; sqNum++) {
                        const sqStr = String(sqNum);
                        if (!hasExplicitDraftForSquad(currentProgram.id, sqStr)) {
                            const sqIds = allProgTeamRegs
                                .filter(r => String(r.squad_code || '1') === sqStr)
                                .map(r => String(r.member_id));
                            if (sqIds.length > 0 || sqStr === String(window.currentActiveSquad)) {
                                setDraftMembersForSquad(currentProgram.id, sqStr, sqIds);
                            }
                        }
                    }
                    getDraftMembersForSquad(currentProgram.id, window.currentActiveSquad).forEach(id => selectedMemberIds.add(String(id)));
                } else {
                    allProgTeamRegs.forEach(r => selectedMemberIds.add(String(r.member_id)));
                    if (selectedMemberIds.size > 0) {
                        setDraftMembersForSquad(currentProgram.id, window.currentActiveSquad, Array.from(selectedMemberIds));
                    }
                }
                if (allProgTeamRegs.length > 0) {
                    saveTeamDraft();
                }
            }
        }
    }



    updateSubmitBtnBadge();



    // Render Full-Width Regulations & Details Banner

    const detailsDiv = document.getElementById('selected-program-info') || document.getElementById('selectedProgDetails');

    const isGen = RulesEngine.isGeneral(currentProgram);

    const isSpec = RulesEngine.isSpecial(currentProgram);

    const isGrp = RulesEngine.isGroup(currentProgram);

    const maxEntries = currentProgram.max_team_entries || currentProgram.group_members_limit || 1;

    const teamEntryCount = selectedMemberIds.size;



    let typeBadge = `<span class="badge ${currentProgram.type === 'Stage' ? 'badge-blue' : 'badge-amber'}" style="height: 22px; line-height: 20px; font-size: 11px; font-weight: 600; padding: 0 8px; border-radius: 5px; border: 1px solid rgba(0,0,0,0.08); display: inline-flex; align-items: center;">${escapeHtml(currentProgram.type || 'Stage')}</span>`;

    let quotaNote = '';
    const isQuotaFree = currentProgram.quota_type === 'non_quota' || currentProgram.is_free_item === true;
    if (isGrp) {
        quotaNote = `<span class="badge badge-blue" style="height: 22px; line-height: 20px; font-size: 11px; font-weight: 600; padding: 0 8px; border-radius: 5px; border: 1px solid rgba(59,130,246,0.3); display: inline-flex; align-items: center;"><i class="fas fa-users mr-1"></i> Group (Max ${maxEntries})</span>`;
    } else if (isQuotaFree) {
        quotaNote = '<span class="badge badge-teal" style="height: 22px; line-height: 20px; font-size: 11px; font-weight: 600; padding: 0 8px; border-radius: 5px; border: 1px solid rgba(20,184,166,0.3); display: inline-flex; align-items: center;"><i class="fas fa-feather-alt mr-1"></i> Quota Free</span>';
    } else if (isSpec) {
        quotaNote = '<span class="badge badge-violet" style="height: 22px; line-height: 20px; font-size: 11px; font-weight: 600; padding: 0 8px; border-radius: 5px; border: 1px solid rgba(139,92,246,0.3); display: inline-flex; align-items: center;"><i class="fas fa-star mr-1"></i> Special</span>';
    }



    const isProgLocked = isProgramRegistrationLocked(currentProgram);

    const isLive = (currentProgram.status || '').toLowerCase() === 'deployed';

    const isTeamFull = teamEntryCount >= maxEntries;

    const isSubOpen = window.lSubmissionsOpen !== false;

    const hasRevisionRequested = (!isSubOpen) && (lAllRegistrations || []).some(r => 

        String(r.program_id) === String(currentProgram.id) &&

        r.status === 'revision_requested' &&

        lTeamMembers.some(m => String(m.id) === String(r.member_id))

    );



    let slotPill = '';

    if (isProgLocked) {

        if (isLive) {

            slotPill = `<span class="badge badge-purple fs-12 font-700" style="background: rgba(147, 51, 234, 0.15); color: #7e22ce; border: 1px solid rgba(147, 51, 234, 0.3); padding: 5px 12px;"><i class="fas fa-lock mr-1"></i> Locked · Live on Stage</span>`;

        } else {

            slotPill = `<span class="badge badge-neutral fs-12 font-700" style="background: #f3f4f6; color: #4b5563; border: 1px solid #d1d5db; padding: 5px 12px;"><i class="fas fa-lock mr-1"></i> Locked · Concluded</span>`;

        }

    } else if (!isSubOpen) {

        const myTeamProgRegs = (lAllRegistrations || []).filter(r => 

            r.program_id === currentProgram.id && 

            r.status !== 'cancelled' &&

            (lTeamMembers.some(m => m.id === r.member_id) || r.team_id === session.teamId)

        );

        if (hasRevisionRequested) {

            slotPill = `<span class="badge badge-amber fs-12" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding: 6px 12px;"><i class="fas fa-edit mr-1"></i> Revision Requested</span>`;

        } else if (myTeamProgRegs.length > 0) {

            slotPill = `<span class="badge badge-blue fs-12" style="padding: 6px 12px;"><i class="fas fa-check-circle mr-1"></i> ${myTeamProgRegs.length} Team Candidate${myTeamProgRegs.length === 1 ? '' : 's'} Confirmed</span>`;

        } else {

            slotPill = `<span class="badge badge-neutral fs-12 text-muted" style="padding: 6px 12px;"><i class="fas fa-info-circle mr-1"></i> No Team Entries</span>`;

        }

    } else {

        if (hasRevisionRequested) {

            slotPill = `<span class="badge badge-amber fs-12 font-700" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding: 5px 12px;"><i class="fas fa-edit mr-1"></i> Revision Requested</span>`;

        } else if (teamEntryCount > maxEntries) {

            slotPill = renderExceededSlotBadge(teamEntryCount, maxEntries, '', false);

        } else if (isTeamFull) {

            slotPill = `<span class="badge badge-green fs-12 font-700" style="background: rgba(16, 185, 129, 0.15); color: #059669; border: 1px solid rgba(16, 185, 129, 0.3); padding: 5px 12px; font-variant-numeric: tabular-nums;"><i class="fas fa-check-circle mr-1"></i> Quota Complete (${teamEntryCount}/${maxEntries})</span>`;

        } else if (teamEntryCount > 0) {

            slotPill = `<span class="badge badge-amber fs-12 font-700" style="background: #fef3c7; color: #b45309; border: 1px solid #fde68a; padding: 5px 12px; font-variant-numeric: tabular-nums;"><i class="fas fa-clock mr-1"></i> Incomplete (${teamEntryCount}/${maxEntries})</span>`;

        } else {

            slotPill = `<span class="badge badge-neutral fs-12 text-muted" style="padding: 5px 12px; border: 1px solid var(--border); font-variant-numeric: tabular-nums;"><i class="fas fa-plus mr-1"></i> Open (0/${maxEntries})</span>`;

        }

    }



    let subAlert = '';

    if (!isSubOpen) {

        if (hasRevisionRequested) {

            if (window._isEditingRevision) {

                subAlert = `

                    <div class="revision-edit-banner">

                        <div class="revision-edit-content">

                            <div class="revision-edit-icon">

                                <i class="fas fa-user-edit"></i>

                            </div>

                            <div style="flex: 1; min-width: 0;">

                                <div class="revision-edit-title">

                                    <span>Revision Editing Mode</span>

                                    <span class="revision-edit-badge">Active</span>

                                </div>

                                <div class="revision-edit-desc">

                                    Select candidate(s) below. Tap <strong>Submit Revision to Admin</strong> when finished.

                                </div>

                            </div>

                        </div>

                        <div class="revision-edit-actions">

                            <button type="button" class="btn-cancel-revision" onclick="toggleSubmissionRevisionEditor(false)">

                                <i class="fas fa-arrow-left mr-1"></i> View Lineup

                            </button>

                            <button type="button" id="btnMainRevisionSubmit" class="btn-submit-revision" onclick="submitProgramRevision()">

                                <i class="fas fa-paper-plane mr-1"></i> Submit to Admin

                            </button>

                        </div>

                    </div>

                `;

            } else {

                subAlert = `

                    <div class="revision-alert-banner">

                        <div class="revision-alert-content">

                            <div class="revision-alert-icon">

                                <i class="fas fa-edit"></i>

                            </div>

                            <div style="flex: 1; min-width: 0;">

                                <div class="revision-alert-title">

                                    <span>Admin Revision Requested</span>

                                    <span class="revision-alert-badge">Action Needed</span>

                                </div>

                                <div class="revision-alert-desc">

                                    The administrator has unlocked this programme for your team to adjust or replace candidates.

                                </div>

                            </div>

                        </div>

                        <button type="button" class="btn-open-revision" onclick="toggleSubmissionRevisionEditor(true)">

                            <i class="fas fa-pencil-alt mr-1"></i> Open Revision Editor

                        </button>

                    </div>

                `;

            }

        }

    }



    const hasGuidance = !!(currentProgram.competition_method || currentProgram.topics || currentProgram.special_rules);
    let guidanceBtn = '';
    let guidanceDrawerHtml = '';
    if (hasGuidance) {
        guidanceBtn = `
            <button type="button" id="btnToggleProgGuidance" class="btn btn-xs" onclick="toggleProgGuidanceDrawer()" style="height: 22px; line-height: 20px; font-size: 11px; font-weight: 600; padding: 0 8px; border-radius: 5px; border: 1px solid #d97706; background: #fffbeb; color: #b45309; display: inline-flex; align-items: center; gap: 4px; cursor: pointer;">
                <i class="fas fa-bullseye"></i> <span>Method &amp; Rules</span> <i id="iconToggleProgGuidance" class="fas fa-chevron-down" style="font-size: 9px;"></i>
            </button>
        `;
        guidanceDrawerHtml = `
            <div id="progGuidanceBox" style="display: none; margin-top: 8px; padding: 8px 12px; border-radius: 8px; background: #fffdf5; border: 1px dashed #f59e0b;">
                ${currentProgram.competition_method ? `<div class="method-tag" dir="auto" style="font-size: 11px; line-height: 1.4;"><i class="fas fa-bullseye text-amber mr-1"></i> <b>Method:</b> <bdi dir="auto">${escapeHtml(currentProgram.competition_method)}</bdi></div>` : ''}
                ${currentProgram.topics ? `<div class="fs-11 text-muted mt-1 multilingual-text" style="font-size: 11px; line-height: 1.4;"><i class="fas fa-lightbulb text-amber mr-1"></i> <b>Topics:</b> ${renderMultilingualList(currentProgram.topics)}</div>` : ''}
                ${currentProgram.special_rules ? `<div class="fs-11 text-muted mt-1 multilingual-text" style="font-size: 11px; line-height: 1.4;"><i class="fas fa-exclamation-triangle text-amber mr-1"></i> <b>Special Rules:</b> ${renderMultilingualList(currentProgram.special_rules.replace(/\[squads:\d+\]/gi, '').trim())}</div>` : ''}
            </div>
        `;
    }

    const progHeaderContent = `
        <div class="selected-prog-header-wrapper" style="padding: 10px 14px; border-bottom: 1px solid var(--border); background: var(--surface-1);">
            <div style="display: flex; justify-content: space-between; align-items: center; min-height: 28px; gap: 8px;">
                <div style="display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1;">
                    <button type="button" class="btn btn-xs btn-outline hide-desktop flex-shrink-0" onclick="switchRegStudioMobileView('progs')" title="Back to Syllabus list" style="padding: 3px 8px; font-size: 11px; font-weight: 700; border-radius: 6px; display: inline-flex; align-items: center; gap: 4px; height: 24px;">
                        <i class="fas fa-arrow-left"></i> Syllabus
                    </button>
                    ${currentProgram.code ? `<span class="reg-code-badge flex-shrink-0" style="font-size: 11px; font-weight: 800; padding: 2px 7px; border-radius: 6px; line-height: 18px; height: 22px; display: inline-flex; align-items: center;">${escapeHtml(currentProgram.code)}</span>` : ''}
                    <h2 class="font-800 text-0 m-0 selected-prog-title" style="letter-spacing: -0.01em; font-size: 15px; line-height: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: inline-block;"><bdi dir="auto">${escapeHtml(currentProgram.name)}</bdi></h2>
                </div>
                <div class="flex items-c gap-1 flex-shrink-0" id="selectedProgramSlotPillContainer">
                    ${slotPill}
                </div>
            </div>

            <div class="flex items-c gap-1-5 wrap selected-prog-meta-strip" style="margin-top: 6px; min-height: 22px;">
                <span class="badge badge-neutral" style="height: 22px; line-height: 20px; font-size: 11px; font-weight: 700; padding: 0 8px; border: 1px solid var(--border); border-radius: 5px; display: inline-flex; align-items: center;">${escapeHtml((typeof RulesEngine !== 'undefined' && RulesEngine.normalizeSection) ? RulesEngine.normalizeSection(currentProgram.section) : (currentProgram.section || 'General').replace(/Core Zone|Core/gi, 'Junior').replace(/Prime Zone|Prime/gi, 'Senior').replace(/Public Zone|Public/gi, 'General'))}</span>
                ${typeBadge}
                ${quotaNote ? quotaNote : ''}
                <span class="selected-prog-meta-item" style="height: 22px; line-height: 20px; font-size: 11px; padding: 0 8px; border: 1px solid var(--border); border-radius: 5px; display: inline-flex; align-items: center; background: var(--bg-hover, rgba(0,0,0,0.02));"><i class="fas fa-map-marker-alt text-red mr-1"></i> ${escapeHtml(currentProgram.venue || 'Main Stage')}</span>
                ${currentProgram.std_time_minutes ? `<span class="selected-prog-meta-item" style="height: 22px; line-height: 20px; font-size: 11px; padding: 0 8px; border: 1px solid var(--border); border-radius: 5px; display: inline-flex; align-items: center; background: var(--bg-hover, rgba(0,0,0,0.02));"><i class="fas fa-clock mr-1 text-muted"></i> ${escapeHtml(currentProgram.std_time_minutes)}m</span>` : ''}
                ${guidanceBtn}
            </div>

            ${guidanceDrawerHtml}
            ${subAlert}
            ${renderSquadSwitcherHtml(currentProgram)}
        </div>
    `;



    if (detailsDiv) {

        detailsDiv.innerHTML = progHeaderContent;

    }

    const rosterDetailsDiv = document.getElementById('roster-program-info');

    if (rosterDetailsDiv) {

        rosterDetailsDiv.innerHTML = progHeaderContent;

    }



    const subtext = document.getElementById('candidateSelectionSubtext');

    if (subtext) {

        subtext.innerHTML = `Event Team Quota: <strong>Max ${maxEntries} participant(s)</strong> &bull; Nominated: <strong>${selectedMemberIds.size}/${maxEntries}</strong> &bull; Auto-saved to draft`;

    }



    // Toggle Workspace Views: Candidate Desk vs Participants Roster

    const memberSection = document.getElementById('member-section');

    const rosterCard = document.getElementById('prog-participants-roster-card');

    const btnBackToRoster = document.getElementById('btnBackToParticipantsRoster');

    const btnSubmitRev = document.getElementById('btnSubmitProgramRevision');

    const btnFooterSubmitRev = document.getElementById('btnFooterSubmitRevision');



    // Ensure any legacy duplicate buttons remain strictly hidden

    if (btnBackToRoster) btnBackToRoster.classList.add('hidden');

    if (btnSubmitRev) btnSubmitRev.classList.add('hidden');

    if (btnFooterSubmitRev) btnFooterSubmitRev.classList.add('hidden');



    if (!isSubOpen || isProgLocked) {

        if (window._isEditingRevision && hasRevisionRequested && !isProgLocked) {

            if (memberSection) memberSection.classList.remove('hidden');

            if (rosterCard) rosterCard.classList.add('hidden');

            renderMemberCards();

        } else {

            window._isEditingRevision = false;

            if (memberSection) memberSection.classList.add('hidden');

            if (rosterCard) rosterCard.classList.remove('hidden');

            renderProgramParticipantsRoster(currentProgram);

        }

    } else {

        if (memberSection) memberSection.classList.remove('hidden');

        if (rosterCard) rosterCard.classList.add('hidden');

        renderMemberCards();

    }

};

function renderSquadSwitcherHtml(prog) {
    if (!prog) return '';
    const maxSquads = getProgramMaxSquads(prog);
    if (maxSquads <= 1) return '';

    const rawDraft = lDraftRegistrations[prog.id];
    let squadMap = {};
    if (rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)) {
        squadMap = rawDraft;
    } else if (Array.isArray(rawDraft)) {
        squadMap = { "1": rawDraft };
    }

    const existingSquadKeys = Object.keys(squadMap);
    const squadSet = new Set(['1', ...existingSquadKeys]);
    if (window.currentActiveSquad) squadSet.add(String(window.currentActiveSquad));
    const sortedSquads = Array.from(squadSet).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));

    const maxEntries = prog.max_team_entries || prog.participants || 1;

    const isFreezeLocked = (window.lSubmissionsOpen === false) && !window._isEditingRevision;

    let tabsHtml = sortedSquads.map(sqCode => {
        const isActive = String(window.currentActiveSquad) === String(sqCode);
        const count = (squadMap[sqCode] || []).length;
        const isExceeded = count > maxEntries;
        const isFull = count >= maxEntries;
        const removeBtn = (sortedSquads.length > 1 && parseInt(sqCode, 10) > 1 && !isProgramRegistrationLocked(prog) && !isFreezeLocked) 
            ? `<span onclick="handleRemoveSquad('${prog.id}', '${sqCode}'); event.stopPropagation();" title="Remove Squad ${sqCode}" style="margin-left:5px; cursor:pointer; font-size:13px; line-height:1; opacity:0.8;">&times;</span>` 
            : '';
        return `
            <button type="button" class="squad-tab-btn ${isActive ? 'active' : ''}" onclick="handleSwitchSquad('${sqCode}')" style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:6px; font-size:11.5px; font-weight:700; cursor:pointer; border:1px solid ${isExceeded ? '#dc2626' : (isActive ? 'var(--brand-primary, #3b82f6)' : 'var(--border, #cbd5e1)')}; background:${isActive ? (isExceeded ? '#dc2626' : 'var(--brand-primary, #3b82f6)') : 'var(--surface-2, #fff)'}; color:${isActive ? '#fff' : (isExceeded ? '#dc2626' : 'var(--text-1, #334155)')};">
                <i class="fas fa-users" style="font-size:10px;"></i>
                <span>Squad ${sqCode}</span>
                <span class="badge ${isActive ? 'badge-white' : (isExceeded ? 'badge-red' : (isFull ? 'badge-green' : 'badge-neutral'))}" style="padding:1px 6px; font-size:10px; border-radius:10px; ${isActive ? 'background:rgba(255,255,255,0.25); color:#fff;' : (isExceeded ? 'background:rgba(239,68,68,0.14); color:#dc2626;' : '')}">${count}/${maxEntries}</span>
                ${removeBtn}
            </button>
        `;
    }).join('');

    const canAddSquad = sortedSquads.length < maxSquads && !isProgramRegistrationLocked(prog) && !isFreezeLocked;
    const addSquadBtn = canAddSquad ? `
        <button type="button" class="btn btn-xs btn-outline font-700" onclick="handleAddSquad('${prog.id}')" style="display:inline-flex; align-items:center; gap:4px; padding:4px 10px; border-radius:6px; font-size:11.5px; height:26px; border:1px dashed var(--brand-primary, #3b82f6); color:var(--brand-primary, #3b82f6); background:rgba(59,130,246,0.05); cursor:pointer;">
            <i class="fas fa-plus"></i> Add Squad (${sortedSquads.length + 1}/${maxSquads})
        </button>
    ` : '';

    return `
        <div class="squad-switcher-strip" style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border, #e2e8f0); display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span class="fs-11 font-700 text-muted" style="text-transform:uppercase; letter-spacing:0.04em;"><i class="fas fa-layer-group text-blue mr-1"></i> Squads Allowed: ${maxSquads} &bull;</span>
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                ${tabsHtml}
                ${addSquadBtn}
            </div>
        </div>
    `;
}

window.renderSquadSwitcherHtml = renderSquadSwitcherHtml;

window.handleSwitchSquad = function(squadCode) {
    if (!currentProgram) return;
    setDraftMembersForSquad(currentProgram.id, window.currentActiveSquad, Array.from(selectedMemberIds));
    saveTeamDraft();
    window.currentActiveSquad = String(squadCode);
    selectedMemberIds.clear();
    const members = getDraftMembersForSquad(currentProgram.id, window.currentActiveSquad);
    members.forEach(id => selectedMemberIds.add(String(id)));
    window.handleProgramSelect(currentProgram, { preserveSquad: true, preserveScroll: true });
};

window.handleAddSquad = function(progId) {
    const prog = (lPrograms || []).find(p => String(p.id) === String(progId));
    if (!prog) return;
    if (isProgramRegistrationLocked(prog) || (window.lSubmissionsOpen === false && !window._isEditingRevision)) {
        showToast("Submissions are frozen. Open Revision Editor if unlocked for revision.", "warning");
        return;
    }
    const maxSquads = getProgramMaxSquads(prog);
    const rawDraft = lDraftRegistrations[prog.id];
    let squadMap = (rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)) ? rawDraft : { "1": (Array.isArray(rawDraft) ? rawDraft : []) };
    
    let nextSquad = 1;
    while (squadMap[String(nextSquad)] && squadMap[String(nextSquad)].length > 0) {
        nextSquad++;
    }
    if (nextSquad > maxSquads) {
        showToast(`Maximum squads (${maxSquads}) reached for this event.`, "warning");
        return;
    }
    if (!squadMap[String(nextSquad)]) squadMap[String(nextSquad)] = [];
    lDraftRegistrations[prog.id] = squadMap;
    markDraftProgramModified(prog.id);
    saveTeamDraft();
    window.handleSwitchSquad(String(nextSquad));
    showToast(`Squad ${nextSquad} unlocked! Select candidates for this squad.`, "info");
};

window.handleRemoveSquad = function(progId, squadCode) {
    if (String(squadCode) === '1') {
        showToast("Squad 1 cannot be removed.", "warning");
        return;
    }
    const prog = (lPrograms || []).find(p => String(p.id) === String(progId));
    if (isProgramRegistrationLocked(prog) || (window.lSubmissionsOpen === false && !window._isEditingRevision)) {
        showToast("Submissions are frozen. Open Revision Editor if unlocked for revision.", "warning");
        return;
    }
    const rawDraft = lDraftRegistrations[progId];
    if (rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)) {
        delete rawDraft[String(squadCode)];
        lDraftRegistrations[progId] = rawDraft;
        markDraftProgramModified(progId);
        saveTeamDraft();
        window.handleSwitchSquad('1');
        showToast(`Squad ${squadCode} removed.`, "info");
    }
};

window.toggleSubmissionRevisionEditor = function(showEdit) {

    window._isEditingRevision = !!showEdit;

    if (currentProgram) {

        window.handleProgramSelect(currentProgram, { preserveSquad: true, preserveScroll: true });

    }

};



// Direct Single-Program Revision Submission

window.submitProgramRevision = async function(programId) {

    if (!programId && currentProgram) programId = currentProgram.id;

    if (!programId) return;



    const prog = (lPrograms || []).find(p => String(p.id) === String(programId));

    if (!prog) return;



    if (isProgramRegistrationLocked(prog)) {

        showToast("Cannot submit: This programme is live on stage or already concluded.", "error");

        return;

    }



    const maxEntries = prog.max_team_entries || prog.group_members_limit || 1;
    const maxSquads = getProgramMaxSquads(prog);

    if (currentProgram && String(currentProgram.id) === String(programId)) {
        setDraftMembersForSquad(programId, window.currentActiveSquad || '1', Array.from(selectedMemberIds));
    }
    const revEntries = [];
    const desiredSquadByMember = new Map();

    if (maxSquads > 1 && lDraftRegistrations[String(programId)] && typeof lDraftRegistrations[String(programId)] === 'object' && !Array.isArray(lDraftRegistrations[String(programId)])) {
        const activeSquads = Object.entries(lDraftRegistrations[String(programId)])
            .filter(([, sqIds]) => Array.isArray(sqIds) && sqIds.length > 0);
        if (activeSquads.length > maxSquads) {
            showToast(`Too many squads selected. Maximum allowed is ${maxSquads} squad(s).`, "warning");
            return;
        }
        for (const [sq, sqIds] of activeSquads) {
            const cleanSq = Array.from(new Set(sqIds.map(String)));
            if (cleanSq.length > maxEntries) {
                showToast(`Too many candidates in Squad ${sq}. Maximum allowed is ${maxEntries}.`, "warning");
                return;
            }
            cleanSq.forEach(memId => {
                if (!desiredSquadByMember.has(memId)) {
                    desiredSquadByMember.set(memId, String(sq));
                    revEntries.push({ programId: prog.id, memberId: memId, squadCode: String(sq) });
                }
            });
        }
    } else {
        const rawFallback = (currentProgram && String(currentProgram.id) === String(programId))
            ? Array.from(selectedMemberIds)
            : getAllDraftMembersForProg(programId);
        const selectedIds = Array.from(new Set(rawFallback.map(String)));
        if (selectedIds.length > maxEntries) {
            showToast(`Too many candidates selected. Maximum allowed is ${maxEntries}.`, "warning");
            return;
        }
        selectedIds.forEach(memId => {
            desiredSquadByMember.set(memId, '1');
            revEntries.push({ programId: prog.id, memberId: memId, squadCode: '1' });
        });
    }

    if (revEntries.length === 0) {
        showToast("Please select at least one candidate for this event.", "warning");
        return;
    }



    const mainBtn = document.getElementById('btnMainRevisionSubmit');

    if (mainBtn) { 

        mainBtn.disabled = true; 

        mainBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Submitting...'; 

        mainBtn.style.opacity = '0.75';

    }

    const btn1 = document.getElementById('btnSubmitProgramRevision');

    const btn2 = document.getElementById('btnFooterSubmitRevision');

    if (btn1) { btn1.disabled = true; btn1.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Submitting...'; }

    if (btn2) { btn2.disabled = true; btn2.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Submitting...'; }



    try {

        // 1. Fetch fresh registrations so edits on another device are still seen and cleanly cancelled
        let sourceRegs = lAllRegistrations || [];
        if (typeof FestDB.getAllRegistrations === 'function') {
            try {
                const fetchedRegs = await FestDB.getAllRegistrations();
                if (Array.isArray(fetchedRegs)) sourceRegs = fetchedRegs;
            } catch (fetchErr) {
                console.warn('[SAFETY] Fresh revision fetch fallback to cache:', fetchErr);
            }
        }

        // Remove previous team registrations for this event that were deselected (never mark 'cancelled' from leader)

        const oldTeamProgRegs = sourceRegs.filter(r =>

            String(r.program_id) === String(programId) &&

            r.status !== 'cancelled' &&

            lTeamMembers.some(m => String(m.id) === String(r.member_id))

        );

        // Remove deselected rows AND any rows whose squad changed (prevents DB squad-limit trigger collision when swapping squads)
        const deselectedOldRegs = oldTeamProgRegs.filter(oldReg => {
            const mId = String(oldReg.member_id);
            if (!desiredSquadByMember.has(mId)) return true;
            const oldSq = String(oldReg.squad_code || '1');
            const targetSq = String(desiredSquadByMember.get(mId) || '1');
            return oldSq !== targetSq;
        });
        if (deselectedOldRegs.length > 0) {
            const remIds = deselectedOldRegs.map(r => r.id).filter(Boolean);
            if (typeof FestDB.deleteRegistrationsBatch === 'function') {
                await FestDB.deleteRegistrationsBatch(remIds);
            } else if (typeof FestDB.deleteRegistration === 'function') {
                for (const remId of remIds) {
                    await FestDB.deleteRegistration(remId);
                }
            }
        }



        // 2. Submit all revised candidates preserving squad_code

        if (typeof FestDB.batchSubmitTeamRegistrations === 'function') {
            await FestDB.batchSubmitTeamRegistrations(revEntries, session.teamId);
        } else {
            for (const ent of revEntries) {
                await FestDB.applyForProgram(programId, ent.memberId, session.teamId, ent.squadCode);
            }
        }



        // 3. Preserve any unsaved local drafts on OTHER programmes while marking this revision programme synced
        const strSubmittedProgId = String(programId);
        let savedOtherDrafts = null;
        if (lDraftRegistrations && lDraftUserModified && lDraftModifiedProgIds.size > 0) {
            const otherModifiedPids = Array.from(lDraftModifiedProgIds).filter(pid => String(pid) !== strSubmittedProgId);
            if (otherModifiedPids.length > 0) {
                savedOtherDrafts = {};
                otherModifiedPids.forEach(pid => {
                    if (Object.prototype.hasOwnProperty.call(lDraftRegistrations, pid)) {
                        savedOtherDrafts[pid] = JSON.parse(JSON.stringify(lDraftRegistrations[pid]));
                    }
                });
                if (Object.keys(savedOtherDrafts).length === 0) savedOtherDrafts = null;
            }
        }

        if (lDraftRegistrations) {
            lDraftModifiedProgIds.delete(strSubmittedProgId);
            lDraftUserModified = !!savedOtherDrafts && lDraftModifiedProgIds.size > 0;
            lDraftSubmitted = !savedOtherDrafts;
            saveTeamDraft();
        }



        if (typeof FestDB.broadcastRealtime === 'function') {

            FestDB.broadcastRealtime('REGISTRATIONS_BATCH_SUBMITTED', { teamId: session.teamId, programId });

        }



        showToast(`Revision submitted successfully for "${prog.name}"!`, "success");



        // 4. Return to Lineup View

        window._isEditingRevision = false;

        await loadLeaderData(false);

        if (savedOtherDrafts) {
            Object.entries(savedOtherDrafts).forEach(([pid, val]) => {
                lDraftRegistrations[pid] = val;
                lDraftModifiedProgIds.add(String(pid));
            });
            lDraftUserModified = lDraftModifiedProgIds.size > 0;
            lDraftSubmitted = false;
            saveTeamDraft();
            updateProgramDropdown();
        }

    } catch (err) {

        console.error("Revision submission error:", err);

        const errMsg = err?.message || 'Unknown revision error';
        showToast("Error submitting revision: " + errMsg, "error");
        if (typeof window.showLeaderAlert === 'function') {
            window.showLeaderAlert({
                type: 'danger',
                title: 'Revision Submission Blocked',
                message: errMsg,
                buttonText: 'OK'
            });
        }

    } finally {

        if (mainBtn) { 

            mainBtn.disabled = false; 

            mainBtn.innerHTML = '<i class="fas fa-paper-plane mr-1"></i> Submit Revision to Admin'; 

            mainBtn.style.opacity = '1';

        }

        if (btn1) { btn1.disabled = false; btn1.innerHTML = '<i class="fas fa-paper-plane mr-1"></i> Submit Revision'; }

        if (btn2) { btn2.disabled = false; btn2.innerHTML = '<i class="fas fa-paper-plane mr-1"></i> Submit Revision'; }

    }

};

window.submitAllRevisionsBatch = async function() {
    if (!session || !session.teamId) return;

    if (currentProgram && window._isEditingRevision && typeof selectedMemberIds !== 'undefined') {
        setDraftMembersForSquad(currentProgram.id, window.currentActiveSquad || '1', Array.from(selectedMemberIds));
    }

    const myTeamMemSet = new Set((lTeamMembers || []).map(m => String(m.id)));
    const revProgIds = Array.from(new Set(
        (lAllRegistrations || [])
            .filter(r => r.status === 'revision_requested' && myTeamMemSet.has(String(r.member_id)))
            .map(r => String(r.program_id))
            .filter(pid => {
                const prog = (lPrograms || []).find(p => String(p.id) === pid);
                return prog && !isProgramRegistrationLocked(prog);
            })
    ));

    if (revProgIds.length === 0) {
        showToast('No open revision programmes left to submit.', 'info');
        return;
    }

    const proceed = await showLeaderConfirm({
        type: 'warning',
        title: `Submit All ${revProgIds.length} Revision Programme(s)?`,
        message: `This will confirm and submit all ${revProgIds.length} revision-requested programme(s) for ${session.teamName || 'your team'} together in one step.`,
        confirmText: `Submit All (${revProgIds.length})`,
        cancelText: 'Cancel'
    });
    if (!proceed) return;

    const btn = document.getElementById('btnSubmitAllRevisions');
    const origHtml = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Submitting...';
    }

    try {
        let freshAllRegs = lAllRegistrations || [];
        if (typeof FestDB.getAllRegistrations === 'function') {
            try {
                const fetched = await FestDB.getAllRegistrations();
                if (Array.isArray(fetched)) freshAllRegs = fetched;
            } catch (_) {}
        }

        const revProgSet = new Set(revProgIds);
        const freshTeamRevRegs = freshAllRegs.filter(r =>
            r.status !== 'cancelled' &&
            revProgSet.has(String(r.program_id)) &&
            myTeamMemSet.has(String(r.member_id))
        );

        const entriesToUpsert = [];
        const idsToDelete = [];
        const regIdsToConfirmOnly = [];

        for (const pid of revProgIds) {
            const prog = (lPrograms || []).find(p => String(p.id) === pid);
            if (!prog) continue;
            const maxEntries = parseInt(prog.max_team_entries || prog.group_members_limit || 1, 10) || 1;
            const maxSquads = getProgramMaxSquads(prog);
            const isModified = lDraftModifiedProgIds && lDraftModifiedProgIds.has(pid);

            if (isModified) {
                const rawDraft = lDraftRegistrations ? lDraftRegistrations[pid] : null;
                const desiredPairs = [];
                if (maxSquads > 1 && rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)) {
                    const squads = Object.entries(rawDraft).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
                    if (squads.length > maxSquads) {
                        showToast(`Too many squads in [${prog.code || ''}] ${prog.name}: max ${maxSquads}.`, 'warning');
                        return;
                    }
                    for (const [sq, arr] of squads) {
                        const uniq = Array.from(new Set(arr.map(String))).filter(mid => myTeamMemSet.has(mid));
                        if (uniq.length > maxEntries) {
                            showToast(`Too many candidates in [${prog.code || ''}] ${prog.name} Squad ${sq}: max ${maxEntries}.`, 'warning');
                            return;
                        }
                        uniq.forEach(mid => desiredPairs.push({ programId: prog.id, memberId: mid, squadCode: String(sq) }));
                    }
                } else {
                    const arr = Array.isArray(rawDraft) ? rawDraft : getAllDraftMembersForProg(pid);
                    const uniq = Array.from(new Set(arr.map(String))).filter(mid => myTeamMemSet.has(mid));
                    if (uniq.length > maxEntries) {
                        showToast(`Too many candidates in [${prog.code || ''}] ${prog.name}: max ${maxEntries}.`, 'warning');
                        return;
                    }
                    uniq.forEach(mid => desiredPairs.push({ programId: prog.id, memberId: mid, squadCode: '1' }));
                }

                if (desiredPairs.length === 0) {
                    showToast(`Please keep at least 1 candidate in [${prog.code || ''}] ${prog.name}.`, 'warning');
                    return;
                }

                const desiredSquadByMem = new Map(desiredPairs.map(e => [String(e.memberId), String(e.squadCode || '1')]));
                freshTeamRevRegs
                    .filter(r => {
                        if (String(r.program_id) !== pid) return false;
                        const mId = String(r.member_id);
                        if (!desiredSquadByMem.has(mId)) return true;
                        return String(r.squad_code || '1') !== desiredSquadByMem.get(mId);
                    })
                    .forEach(r => { if (r.id) idsToDelete.push(r.id); });
                entriesToUpsert.push(...desiredPairs);
            } else {
                freshTeamRevRegs
                    .filter(r => String(r.program_id) === pid && r.status === 'revision_requested')
                    .forEach(r => { if (r.id) regIdsToConfirmOnly.push(r.id); });
            }
        }

        if (idsToDelete.length > 0 && typeof FestDB.deleteRegistrationsBatch === 'function') {
            await FestDB.deleteRegistrationsBatch(idsToDelete);
        }
        if (entriesToUpsert.length > 0 && typeof FestDB.batchSubmitTeamRegistrations === 'function') {
            await FestDB.batchSubmitTeamRegistrations(entriesToUpsert, session.teamId);
        }
        if (regIdsToConfirmOnly.length > 0 && typeof FestDB.setRegistrationsStatusBatch === 'function') {
            await FestDB.setRegistrationsStatusBatch(regIdsToConfirmOnly, 'confirmed');
        }

        revProgIds.forEach(pid => { if (lDraftModifiedProgIds) lDraftModifiedProgIds.delete(pid); });
        lDraftUserModified = !!(lDraftModifiedProgIds && lDraftModifiedProgIds.size > 0);
        lDraftSubmitted = !lDraftUserModified;
        saveTeamDraft();

        if (typeof FestDB.broadcastRealtime === 'function') {
            FestDB.broadcastRealtime('REGISTRATIONS_BATCH_SUBMITTED', { teamId: session.teamId, count: revProgIds.length });
        }

        window._isEditingRevision = false;
        showToast(`Submitted all ${revProgIds.length} revision programme(s) to Admin!`, 'success');
        await loadLeaderData(false);
    } catch (err) {
        console.error('Batch revision submission error:', err);
        const errMsg = err?.message || 'Unknown batch revision error';
        showToast('Error submitting revisions: ' + errMsg, 'error');
        if (typeof window.showLeaderAlert === 'function') {
            window.showLeaderAlert({
                type: 'danger',
                title: 'Batch Revision Blocked',
                message: errMsg,
                buttonText: 'OK'
            });
        }
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = origHtml || '<i class="fas fa-paper-plane mr-1"></i> Submit All Revisions';
        }
    }
};



let progRosterSearchQuery = '';



// Backward compatibility stub

window.setProgRosterScope = function() {};



window.handleProgramRosterSearch = function(query) {

    progRosterSearchQuery = (query || '').toLowerCase().trim();

    if (currentProgram) {

        renderProgramParticipantsRoster(currentProgram);

    }

};



function renderProgramParticipantsRoster(prog) {

    if (!prog) return;

    const tbody = document.getElementById('progParticipantsTableBody');

    if (!tbody) return;



    // Strictly filter to logged-in leader's team registrations

    const myTeamProgRegs = (lAllRegistrations || []).filter(r => 

        r.program_id === prog.id && 

        r.status !== 'cancelled' &&

        (lTeamMembers.some(m => m.id === r.member_id) || r.team_id === session.teamId)

    );



    // Update Header count badge

    const partBadge = document.getElementById('rosterParticipantsCountBadge');

    if (partBadge) {

        partBadge.innerText = `${myTeamProgRegs.length} Team Candidate${myTeamProgRegs.length === 1 ? '' : 's'}`;

    }



    let displayRegs = [...myTeamProgRegs];



    // Filter by live search

    if (progRosterSearchQuery) {

        displayRegs = displayRegs.filter(r => {

            const m = lTeamMembers.find(mem => mem.id === r.member_id) || {};

            return (

                (m.name || '').toLowerCase().includes(progRosterSearchQuery) ||

                (m.chest_number || '').toLowerCase().includes(progRosterSearchQuery) ||

                (r.lot_code || '').toLowerCase().includes(progRosterSearchQuery)

            );

        });

    }



    const mobileList = document.getElementById('progParticipantsMobileList');



    if (displayRegs.length === 0) {

        if (myTeamProgRegs.length === 0) {

            tbody.innerHTML = `

                <tr>

                    <td colspan="7" class="text-c text-muted" style="padding: var(--s-8);">

                        <div style="font-size: 28px; color: var(--text-3); margin-bottom: 6px;"><i class="fas fa-user-slash"></i></div>

                        <div class="font-700 fs-14 text-0">No Team Candidates Enrolled</div>

                        <div class="fs-12 text-muted">Your team has not enrolled any participants in this programme.</div>

                    </td>

                </tr>

            `;

            if (mobileList) {

                mobileList.innerHTML = `

                    <div class="text-c text-muted p-4">

                        <div style="font-size: 24px; color: var(--text-3); margin-bottom: 6px;"><i class="fas fa-user-slash"></i></div>

                        <div class="font-700 fs-13 text-0">No Team Candidates Enrolled</div>

                        <div class="fs-11 text-muted mt-1">Your team has not enrolled any participants in this programme.</div>

                    </div>

                `;

            }

        } else {

            tbody.innerHTML = `

                <tr>

                    <td colspan="7" class="text-c text-muted" style="padding: var(--s-8);">

                        <div style="font-size: 28px; color: var(--text-3); margin-bottom: 6px;"><i class="fas fa-search"></i></div>

                        <div class="font-700 fs-14 text-0">No Matching Candidates</div>

                        <div class="fs-12 text-muted">No team candidates matched "<b>${escapeHtml(progRosterSearchQuery)}</b>". Try clearing your search.</div>

                    </td>

                </tr>

            `;

            if (mobileList) {

                mobileList.innerHTML = `

                    <div class="text-c text-muted p-4">

                        <div style="font-size: 24px; color: var(--text-3); margin-bottom: 6px;"><i class="fas fa-search"></i></div>

                        <div class="font-700 fs-13 text-0">No Matching Candidates</div>

                        <div class="fs-11 text-muted mt-1">No candidate matched "<b>${escapeHtml(progRosterSearchQuery)}</b>". Try clearing your search.</div>

                    </div>

                `;

            }

        }

        return;

    }



    // Sort: First by lot_code (numeric or alpha), then chest_number

    displayRegs.sort((a, b) => {

        const lotA = a.lot_code || '';

        const lotB = b.lot_code || '';

        if (lotA && !lotB) return -1;

        if (!lotA && lotB) return 1;

        if (lotA && lotB) {

            const numA = parseInt(lotA, 10);

            const numB = parseInt(lotB, 10);

            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;

            return lotA.localeCompare(lotB);

        }

        const memA = lTeamMembers.find(m => m.id === a.member_id) || {};

        const memB = lTeamMembers.find(m => m.id === b.member_id) || {};

        return (memA.chest_number || '').localeCompare(memB.chest_number || '');

    });



    const maxSquadsRoster = getProgramMaxSquads(prog);

    tbody.innerHTML = displayRegs.map(reg => {

        const mem = lTeamMembers.find(m => m.id === reg.member_id) || {};



        let statusBadge = '<span class="badge badge-neutral fs-11">Pending</span>';

        if (reg.status === 'confirmed') {

            statusBadge = '<span class="badge badge-green fs-11"><i class="fas fa-check mr-1"></i> Confirmed</span>';

        } else if (reg.status === 'revision_requested') {

            statusBadge = '<span class="badge badge-amber fs-11" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a;"><i class="fas fa-edit mr-1"></i> Revision</span>';

        }



        const venueText = prog.venue || prog.stage || 'Main Stage';

        const sTimeFormatted = prog.schedule_time && typeof window.formatMinutesTo12H === 'function' && typeof window.timeToMinutes === 'function' ? window.formatMinutesTo12H(window.timeToMinutes(prog.schedule_time)) : prog.schedule_time;

        const scheduleTime = [prog.schedule_date, sTimeFormatted].filter(Boolean).join(' ') || (prog.std_time_minutes ? `${prog.std_time_minutes}m duration` : 'TBD');



        const lotDisplay = reg.lot_code 

            ? `<span class="badge badge-blue font-mono font-700 fs-13">${escapeHtml(reg.lot_code)}</span>`

            : `<span class="text-muted font-mono fs-12">&mdash;</span>`;

        const squadChip = maxSquadsRoster > 1
            ? ` <span class="badge badge-purple fs-10 font-700" style="background: rgba(124, 58, 237, 0.14); color: #7c3aed; padding: 2px 6px; border-radius: 5px;">Sq ${escapeHtml(String(reg.squad_code || reg._squadCode || '1'))}</span>`
            : '';

        return `

            <tr>

                <td>${lotDisplay}</td>

                <td><span class="font-mono font-700 text-blue fs-13">${escapeHtml(mem.chest_number || '—')}</span></td>

                <td>

                    <div class="font-700 text-0 fs-13">${escapeHtml(mem.name || 'Candidate')}${squadChip}</div>

                </td>

                <td><span class="badge badge-neutral fs-11">${escapeHtml(mem.section || prog.section || '—')}</span></td>

                <td><span class="text-1 fs-12"><i class="fas fa-map-marker-alt text-red mr-1"></i> ${escapeHtml(venueText)}</span></td>

                <td><span class="text-muted fs-12"><i class="fas fa-clock mr-1"></i> ${escapeHtml(scheduleTime)}</span></td>

                <td>${statusBadge}</td>

            </tr>

        `;

    }).join('');



    // Populate Mobile Cards List

    if (mobileList) {

        mobileList.innerHTML = displayRegs.map(reg => {

            const mem = lTeamMembers.find(m => m.id === reg.member_id) || {};



            let statusBadge = '<span class="badge badge-neutral fs-10 font-700">Pending</span>';

            if (reg.status === 'confirmed') {

                statusBadge = '<span class="badge badge-green fs-10 font-700"><i class="fas fa-check mr-1"></i> Confirmed</span>';

            } else if (reg.status === 'revision_requested') {

                statusBadge = '<span class="badge badge-amber fs-10 font-700" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a;"><i class="fas fa-edit mr-1"></i> Revision</span>';

            }



            const venueText = prog.venue || prog.stage || 'Main Stage';

            const scheduleTime = prog.schedule_time || (prog.std_time_minutes ? `${prog.std_time_minutes}m duration` : 'TBD');



            const lotBadge = reg.lot_code 

                ? `<span class="badge badge-blue font-mono font-700 fs-11" style="background: rgba(59, 110, 248, 0.12); color: var(--blue); padding: 3px 8px; border-radius: 6px;">LOT ${escapeHtml(reg.lot_code)}</span>`

                : `<span class="badge badge-neutral font-mono fs-11 text-muted" style="padding: 3px 8px; border-radius: 6px;">LOT &mdash;</span>`;

            const mobSquadChip = maxSquadsRoster > 1
                ? `<span class="badge badge-purple fs-10 font-700" style="background: rgba(124, 58, 237, 0.14); color: #7c3aed; padding: 2px 6px; border-radius: 5px;">Squad ${escapeHtml(String(reg.squad_code || reg._squadCode || '1'))}</span>`
                : '';

            return `

                <div class="roster-mobile-cand-card">

                    <div class="flex between items-c gap-2 mb-1-5">

                        <div class="flex items-c gap-2 min-w-0">

                            ${lotBadge}

                            ${mobSquadChip}

                            <span class="font-mono font-800 text-blue fs-13">#${escapeHtml(mem.chest_number || '—')}</span>

                        </div>

                        <div class="flex-shrink-0">

                            ${statusBadge}

                        </div>

                    </div>

                    <div class="roster-mobile-cand-name">

                        <bdi dir="auto">${escapeHtml(mem.name || 'Candidate')}</bdi>

                    </div>

                    <div class="roster-mobile-cand-meta">

                        <span class="badge badge-neutral fs-10 font-700">${escapeHtml(mem.section || prog.section || '—')}</span>

                        <span><i class="fas fa-map-marker-alt text-red mr-1"></i> ${escapeHtml(venueText)}</span>

                        <span>&bull;</span>

                        <span><i class="fas fa-clock mr-1"></i> ${escapeHtml(scheduleTime)}</span>

                    </div>

                </div>

            `;

        }).join('');

    }

}

window.renderProgramParticipantsRoster = renderProgramParticipantsRoster;



window.printOrExportProgramRoster = function() {

    if (!currentProgram) {

        showToast('Please select a programme first', 'info');

        return;

    }

    const myTeamProgRegs = (lAllRegistrations || []).filter(r => 

        r.program_id === currentProgram.id && 

        r.status !== 'cancelled' &&

        (lTeamMembers.some(m => m.id === r.member_id) || r.team_id === session.teamId)

    );



    const w = window.open('', '_blank');

    if (!w) {

        showToast('Please allow popups to print participant roster', 'warning');

        return;

    }



    const rowsHtml = myTeamProgRegs.map(r => {

        const mem = lTeamMembers.find(m => m.id === r.member_id) || {};

        return `

            <tr>

                <td style="padding: 6px 10px; border: 1px solid #ddd; font-family: monospace; font-weight: bold;">${escapeHtml(r.lot_code || '—')}</td>

                <td style="padding: 6px 10px; border: 1px solid #ddd; font-family: monospace;">${escapeHtml(mem.chest_number || '—')}</td>

                <td style="padding: 6px 10px; border: 1px solid #ddd; font-weight: 600;">${escapeHtml(mem.name || 'Unknown')}</td>

                <td style="padding: 6px 10px; border: 1px solid #ddd;">${escapeHtml(mem.section || currentProgram.section || '')}</td>

                <td style="padding: 6px 10px; border: 1px solid #ddd;">${escapeHtml(r.status || 'confirmed')}</td>

            </tr>

        `;

    }).join('');



    w.document.write(`

        <!DOCTYPE html>

        <html>

        <head>

            <title>Team Lineup - ${escapeHtml(currentProgram.name)}</title>

            <style>

                body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 24px; color: #111; }

                h1 { margin: 0 0 4px 0; font-size: 20px; }

                .sub { color: #555; font-size: 13px; margin-bottom: 16px; }

                table { width: 100%; border-collapse: collapse; font-size: 13px; }

                th { background: #f3f4f6; text-align: left; padding: 8px 10px; border: 1px solid #ddd; }

                @media print { button { display: none; } }

            </style>

        </head>

        <body>

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">

                <div>

                    <h1>${escapeHtml(currentProgram.name)} (${escapeHtml(currentProgram.code || '—')})</h1>

                    <div class="sub">Team: ${escapeHtml(session.teamName || 'My Team')} &bull; Section: ${escapeHtml(currentProgram.section || '')} &bull; Type: ${escapeHtml(currentProgram.type || '')} &bull; Team Candidates: ${myTeamProgRegs.length}</div>

                </div>

                <button onclick="window.print()" style="padding: 8px 16px; font-weight: bold; cursor: pointer;">Print Lineup</button>

            </div>

            <table>

                <thead>

                    <tr>

                        <th>Lot No</th>

                        <th>Chest No</th>

                        <th>Participant Name</th>

                        <th>Section</th>

                        <th>Status</th>

                    </tr>

                </thead>

                <tbody>

                    ${rowsHtml || '<tr><td colspan="5" style="padding: 12px; text-align: center;">No team candidates registered</td></tr>'}

                </tbody>

            </table>

        </body>

        </html>

    `);

    w.document.close();

};



window.handleHubKpiClick = function(cardNum) {

    if (window.lSubmissionsOpen !== false) {

        if (cardNum === 1) setProgStatusFilter('vacant');

        else if (cardNum === 2) setProgStatusFilter('full');

        else if (cardNum === 3) setProgStatusFilter('revision');

    } else {

        if (cardNum === 3) {

            switchLeaderTab('applications');

        } else {

            setProgStatusFilter('all');

        }

    }

};



let currentCandidateFilter = 'matched'; // 'matched' | 'unenrolled' | 'all'

let candidateSearchQuery = '';



window.setCandidateFilter = function(filterType) {

    currentCandidateFilter = filterType;

    updateCandidateFilterChips();

    renderMemberCards();

};



window.handleCandidateSearch = function(query) {

    candidateSearchQuery = (query || '').toLowerCase().trim();

    renderMemberCards();

};



function updateCandidateFilterChips() {

    const chips = document.querySelectorAll('#candidateFilterChips .chip');

    chips.forEach(c => {

        if (c.dataset.candFilter === currentCandidateFilter) {

            c.classList.add('selected');

        } else {

            c.classList.remove('selected');

        }

    });



    const progSec = (currentProgram?.section || '').trim().toLowerCase();
    const isJuniorProg = (progSec.includes('core') || progSec.includes('junior') || (currentProgram?.code && (currentProgram.code.startsWith('C') || currentProgram.code.startsWith('J')))) && !progSec.includes('sub-junior') && !progSec.includes('sub junior');
    const isSeniorProg = (progSec.includes('prime') || progSec.includes('senior') || (currentProgram?.code && (currentProgram.code.startsWith('P') || currentProgram.code.startsWith('S')) && !currentProgram.code.startsWith('PB')));
    const isPublicProg = progSec.includes('public') || progSec.includes('general') || (currentProgram?.code && currentProgram.code.startsWith('PB')) || (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup && RulesEngine.isGroup(currentProgram));
    const isSubJuniorProg = progSec.includes('sub-junior') || progSec.includes('sub junior');

    // Section-matched members for this program:
    const targetSectionMembers = (lTeamMembers || []).filter(mem => {
        if (isPublicProg) return true; // Public events open to all sections
        const mSec = (mem.section || '').trim().toLowerCase();
        if (isSubJuniorProg) return mSec.includes('sub-junior') || mSec.includes('sub junior');
        if (isJuniorProg) return (mSec.includes('core') || mSec.includes('junior')) && !mSec.includes('sub-junior') && !mSec.includes('sub junior');
        if (isSeniorProg) return mSec.includes('prime') || mSec.includes('senior');
        return true; // General/Public Zone open to all sections
    });

    const matchedTextEl = document.getElementById('candFilterMatchedText');
    if (matchedTextEl) {
        if (isJuniorProg) {
            matchedTextEl.innerText = `Junior (${targetSectionMembers.length})`;
        } else if (isSeniorProg) {
            matchedTextEl.innerText = `Senior (${targetSectionMembers.length})`;
        } else if (isPublicProg) {
            matchedTextEl.innerText = `General (${targetSectionMembers.length})`;
        } else if (isSubJuniorProg) {
            matchedTextEl.innerText = `Sub-Junior (${targetSectionMembers.length})`;
        } else {
            matchedTextEl.innerText = `Eligible (${targetSectionMembers.length})`;
        }
    }



    const allCountEl = document.getElementById('candAllCount');

    if (allCountEl) allCountEl.innerText = targetSectionMembers.length;



    const unenrolledCountEl = document.getElementById('candUnenrolledCount');

    if (unenrolledCountEl) {

        const unenrolled = RulesEngine.getUnenrolledMembers(targetSectionMembers, lAllRegistrations);

        unenrolledCountEl.innerText = unenrolled.length;

    }

}



function renderMemberCards() {

    const grid = document.getElementById('member-grid');

    if (!grid || !currentProgram) return;

    grid.innerHTML = '';



    updateCandidateFilterChips();



    if (!lTeamMembers || lTeamMembers.length === 0) {

        grid.innerHTML = '<div class="text-muted fs-13 p-4 text-center" style="grid-column: 1/-1;">No members assigned to your team yet by Central Admin.</div>';

        return;

    }



    const progSec = (currentProgram.section || '').trim().toLowerCase();
    const isJuniorProg = (progSec.includes('core') || progSec.includes('junior') || (currentProgram.code && (currentProgram.code.startsWith('C') || currentProgram.code.startsWith('J')))) && !progSec.includes('sub-junior') && !progSec.includes('sub junior');
    const isSeniorProg = (progSec.includes('prime') || progSec.includes('senior') || (currentProgram.code && (currentProgram.code.startsWith('P') || currentProgram.code.startsWith('S')) && !currentProgram.code.startsWith('PB')));
    const isPublicProg = progSec.includes('public') || progSec.includes('general') || (currentProgram.code && currentProgram.code.startsWith('PB')) || (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup && RulesEngine.isGroup(currentProgram));
    const isSubJuniorProg = progSec.includes('sub-junior') || progSec.includes('sub junior');
    const isGen = RulesEngine.isGeneral(currentProgram);
    const isSpec = RulesEngine.isSpecial(currentProgram);

    // Filter members to strictly match the programme's section:
    // Core/Junior programme -> Core/Junior Zone students ONLY!
    // Prime/Senior programme -> Prime/Senior Zone students ONLY!
    // Sub-Junior programme -> Sub-Junior students ONLY!
    // Public/General programme -> All students
    // Other custom sections (e.g. High Zone, Mid Zone, Low Zone) -> Strict normalized match ONLY!
    const targetSectionMembers = lTeamMembers.filter(mem => {
        if (isPublicProg) return true;
        const mSec = (mem.section || '').trim().toLowerCase();
        if (isSubJuniorProg) return mSec.includes('sub-junior') || mSec.includes('sub junior');
        if (isJuniorProg) return (mSec.includes('core') || mSec.includes('junior')) && !mSec.includes('sub-junior') && !mSec.includes('sub junior');
        if (isSeniorProg) return (mSec.includes('prime') || mSec.includes('senior'));
        return mSec === progSec;
    });

    if (targetSectionMembers.length === 0) {
        if (!lTeamMembers || lTeamMembers.length === 0) {
            grid.innerHTML = `
                <div class="candidate-empty-notice" style="grid-column: 1/-1; padding: 28px 16px; text-align: center;">
                    <i class="fas fa-spinner fa-spin fs-28 text-blue mb-2"></i>
                    <div class="font-700 fs-14 text-0">Loading Candidate Roster...</div>
                    <div class="fs-12 text-muted mt-1">Fetching eligible participants for your team...</div>
                </div>
            `;
            return;
        }

        const targetSecName = isJuniorProg ? 'Junior' : (isSeniorProg ? 'Senior' : (isPublicProg ? 'General' : (isSubJuniorProg ? 'Sub-Junior' : (currentProgram.section || 'Eligible'))));
        const teamSections = Array.from(new Set(lTeamMembers.map(m => m.section || 'General'))).join(' & ');
        grid.innerHTML = `
            <div class="candidate-empty-notice" style="grid-column: 1/-1; padding: 28px 16px; text-align: center;">
                <i class="fas fa-user-slash fs-28 text-muted mb-2"></i>
                <div class="font-700 fs-14 text-0">No ${escapeHtml(targetSecName)} Students in Team Roster</div>
                <div class="fs-12 text-muted mt-1" style="max-width: 440px; margin: 0 auto;">
                    This event is strictly for <strong>${escapeHtml(targetSecName)}</strong> students, but your assigned team roster only contains <strong>${escapeHtml(teamSections)}</strong> members.
                </div>
            </div>
        `;
        return;
    }



    // Compute validation and counts for each section member using draft registrations from OTHER programmes

    const otherProgramEffectiveRegs = getEffectiveRegistrations(currentProgram.id);



    const computedMembers = targetSectionMembers.map(mem => {

        const memIdStr = String(mem.id);

        const validation = RulesEngine.validateEligibility(

            mem,

            currentProgram,

            otherProgramEffectiveRegs,

            lPrograms,

            lRules,

            lTeamMembers,

            selectedMemberIds

        );

        const counts = RulesEngine.calculateParticipationCounts(memIdStr, otherProgramEffectiveRegs, lPrograms);

        const isSelected = selectedMemberIds.has(memIdStr);

        const isEligible = validation.allowed;



        const currentProgIsStage = RulesEngine.isStage(currentProgram);

        const currentProgIsNonStage = RulesEngine.isNonStage(currentProgram);

        const displayStageCount = counts.stageCount + (isSelected && currentProgIsStage ? 1 : 0);

        const displayNonStageCount = counts.nonStageCount + (isSelected && currentProgIsNonStage ? 1 : 0);

        const totalParticipation = counts.totalAll + (isSelected ? 1 : 0);

        const isUnenrolled = (totalParticipation === 0);



        const isRevisionTarget = (lAllRegistrations || []).some(r => 

            String(r.program_id) === String(currentProgram.id) &&

            String(r.member_id) === memIdStr &&

            r.status === 'revision_requested'

        );



        const isMemJunior = (mem.section || '').toLowerCase().match(/core|junior/);

        const maxStage = validation?.limits?.max_stage_items ?? (isMemJunior ? 2 : 3);

        const maxNonStage = validation?.limits?.max_non_stage_items ?? (isMemJunior ? 3 : 4);



        return {

            mem,

            validation,

            counts,

            displayStageCount,

            displayNonStageCount,

            isSelected,

            isEligible,

            isUnenrolled,

            isRevisionTarget,

            isSectionMatched: true,

            isJunior: isMemJunior,

            maxStage,

            maxNonStage

        };

    });



    // Filter by search query and unenrolled tab

    let filtered = computedMembers;



    if (currentCandidateFilter === 'unenrolled') {

        filtered = filtered.filter(item => item.isUnenrolled);

    }



    if (candidateSearchQuery) {

        filtered = filtered.filter(item => {

            const name = (item.mem.name || '').toLowerCase();

            const chest = (item.mem.chest_number || '').toLowerCase();

            return name.includes(candidateSearchQuery) || chest.includes(candidateSearchQuery);

        });

    }



    // Handle Empty States

    if (filtered.length === 0) {

        if (candidateSearchQuery) {

            grid.innerHTML = `

                <div class="candidate-empty-notice" style="grid-column: 1/-1; padding: 24px 16px; text-align: center;">

                    <i class="fas fa-search fs-24 text-muted mb-2"></i>

                    <div class="font-700 fs-14 text-0">No Students Found</div>

                    <div class="fs-12 text-muted mt-1">No candidate matches &ldquo;${escapeHtml(candidateSearchQuery)}&rdquo;.</div>

                    <button type="button" class="btn btn-ghost btn-xs mt-2" onclick="document.getElementById('candidateSearchInput').value=''; handleCandidateSearch('');">

                        Clear Search

                    </button>

                </div>

            `;

            return;

        } else if (currentCandidateFilter === 'unenrolled') {

            const targetSecName = isJuniorProg ? 'Junior' : (isSeniorProg ? 'Senior' : (isPublicProg ? 'General' : (isSubJuniorProg ? 'Sub-Junior' : '')));

            grid.innerHTML = `

                <div class="candidate-empty-notice" style="grid-column: 1/-1; padding: 24px 16px; text-align: center;">

                    <i class="fas fa-check-circle text-green fs-24 mb-2"></i>

                    <div class="font-700 fs-14 text-0">All ${targetSecName ? escapeHtml(targetSecName) + ' ' : ''}Members Enrolled!</div>

                    <div class="fs-12 text-muted mt-1">Every ${targetSecName ? escapeHtml(targetSecName) + ' ' : ''}student in your team is enrolled in at least one competition.</div>

                    <button type="button" class="btn btn-outline btn-xs mt-2" onclick="setCandidateFilter('matched')">

                        View All ${targetSecName ? escapeHtml(targetSecName) : 'Eligible'} Candidates

                    </button>

                </div>

            `;

            return;

        } else {

            grid.innerHTML = '<div class="text-muted fs-13 p-4 text-center" style="grid-column: 1/-1;">No candidates available to display.</div>';

            return;

        }

    }



    // Check if team quota limit is currently filled

    const maxEntries = (currentProgram && (currentProgram.max_team_entries || currentProgram.group_members_limit)) ? (currentProgram.max_team_entries || currentProgram.group_members_limit) : 1;

    const isTeamLimitReached = selectedMemberIds.size >= maxEntries;



    // Render Compact, Space-Efficient Candidate Cards

    filtered.forEach(item => {

        const { mem, validation, counts, displayStageCount, displayNonStageCount, isSelected, isEligible, isUnenrolled, isRevisionTarget, isSectionMatched, isJunior, maxStage, maxNonStage } = item;

        const isProgLocked = isProgramRegistrationLocked(currentProgram);

        const isLive = (currentProgram.status || '').toLowerCase() === 'deployed';

        const isLimitLocked = !isProgLocked && isTeamLimitReached && !isSelected && (maxEntries > 1);

        const isSoloSwap = !isProgLocked && isTeamLimitReached && !isSelected && (maxEntries === 1);

        // Check if candidate is drafted in another sibling squad of the same event
        let otherSquad = null;
        if (getProgramMaxSquads(currentProgram) > 1) {
            const rawDraft = lDraftRegistrations[currentProgram.id];
            if (rawDraft && typeof rawDraft === 'object' && !Array.isArray(rawDraft)) {
                for (const [sCode, mIds] of Object.entries(rawDraft)) {
                    if (String(sCode) !== String(window.currentActiveSquad) && Array.isArray(mIds)) {
                        if (mIds.some(id => String(id) === String(mem.id))) {
                            otherSquad = sCode;
                            break;
                        }
                    }
                }
            }
        }

        let statusBadge = '';

        if (otherSquad !== null) {

            statusBadge = `<span class="badge badge-purple fs-11 font-700" style="background:#f3e8ff; color:#7e22ce; border:1px solid #d8b4fe; padding: 2px 7px;"><i class="fas fa-users mr-1"></i>In Squad ${otherSquad}</span>`;

        } else if (isProgLocked) {

            if (isSelected) {

                statusBadge = `<span class="badge ${isLive ? 'badge-purple' : 'badge-neutral'} fs-11 font-700" style="padding: 2px 7px;"><i class="fas fa-lock mr-1"></i>Locked</span>`;

            } else {

                statusBadge = `<span class="badge badge-neutral fs-11 text-muted" style="border: 1px solid var(--border); padding: 2px 7px;"><i class="fas fa-lock mr-1"></i>Locked</span>`;

            }

        } else if (isRevisionTarget) {

            statusBadge = '<span class="badge badge-amber fs-11 font-700" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding: 2px 7px;"><i class="fas fa-edit mr-1"></i>Revision</span>';

        } else if (validation.reason && validation.reason.includes("already registered")) {

            statusBadge = '<span class="badge badge-green fs-11 font-700" style="padding: 2px 7px;"><i class="fas fa-check mr-1"></i>Applied</span>';

        } else if (isSelected) {

            statusBadge = '<span class="badge badge-blue fs-11 font-700" style="padding: 2px 7px;"><i class="fas fa-check mr-1"></i>Selected</span>';

        } else if (isSoloSwap) {

            statusBadge = '';

        } else if (isLimitLocked) {

            statusBadge = '<span class="badge badge-neutral fs-11 text-muted" style="border: 1px solid var(--border); padding: 2px 7px;"><i class="fas fa-lock mr-1"></i>Full</span>';

        } else if (!isEligible && !isSelected) {

            const rLower = (validation.reason || '').toLowerCase();

            if (rLower.includes('section mismatch')) {

                statusBadge = `<span class="badge badge-amber fs-11 font-700" style="padding: 2px 7px;" title="${escapeHtml(validation.reason || '')}"><i class="fas fa-user-slash mr-1"></i>Wrong Sec</span>`;

            } else if (rLower.includes('limit') || rLower.includes('quota') || rLower.includes('exceeded')) {

                statusBadge = `<span class="badge badge-red fs-11 font-700" style="padding: 2px 7px;" title="${escapeHtml(validation.reason || '')}"><i class="fas fa-ban mr-1"></i>Limit</span>`;

            } else {

                statusBadge = `<span class="badge badge-red fs-11 font-700" style="padding: 2px 7px;" title="${escapeHtml(validation.reason || '')}"><i class="fas fa-times mr-1"></i>Ineligible</span>`;

            }

        } else {

            statusBadge = '';

        }



        const isInOtherSquad = (otherSquad !== null);

        const card = document.createElement('div');

        card.className = `cand-ticket-card ${isSelected ? 'is-selected' : ''} ${!isEligible && !isSelected && !isProgLocked ? 'is-ineligible' : ''} ${isLimitLocked ? 'is-limit-locked' : ''} ${isSoloSwap ? 'is-solo-swap' : ''} ${isProgLocked ? 'is-prog-locked' : ''} ${isInOtherSquad ? 'is-in-other-squad' : ''}`;

        card.setAttribute('role', 'button');

        card.setAttribute('tabindex', (isProgLocked || isInOtherSquad) ? '-1' : (((isEligible && !isLimitLocked) || isSelected) ? '0' : '-1'));

        card.setAttribute('aria-pressed', isSelected ? 'true' : 'false');

        if (isLimitLocked || isProgLocked || isInOtherSquad) {

            card.setAttribute('aria-disabled', 'true');

        }

        card.setAttribute('aria-label', `${mem.name}, Chest ${mem.chest_number}, ${mem.section}${isProgLocked ? ' (Registration Locked)' : (isLimitLocked ? ' (Limit reached)' : (isInOtherSquad ? ` (In Squad ${otherSquad})` : ''))}`);

        if (isProgLocked) {

            card.setAttribute('title', isLive ? 'This competition is currently conducting live on stage. Nominations are locked.' : 'This competition has concluded. Nominations are locked.');

        } else if (isInOtherSquad) {

            card.setAttribute('title', `This candidate is already drafted in Squad ${otherSquad} for this event.`);

        }



        if (isInOtherSquad) {

            card.onclick = () => showToast(`Cannot select ${mem.name}: Already drafted in Squad ${otherSquad}`, "warning");

        } else {

            card.onclick = () => toggleCardSelection(mem.id);

        }

        card.onkeydown = (e) => {

            if (e.key === 'Enter' || e.key === ' ') {

                e.preventDefault();

                if (isInOtherSquad) {
                    showToast(`Cannot select ${mem.name}: Already drafted in Squad ${otherSquad}`, "warning");
                    return;
                }

                toggleCardSelection(mem.id);

            }

        };



        const isSectionMismatch = (validation.reason || '').toLowerCase().includes('section mismatch');

        let reasonLineHtml = '';

        if (isInOtherSquad) {
            reasonLineHtml = `
                <div class="cand-ineligible-line line--amber" title="Already drafted in Squad ${otherSquad}">
                    <i class="fas fa-users mr-1"></i>
                    Already drafted in Squad ${otherSquad}
                </div>
            `;
        } else if (!isEligible && !isSelected && !isLimitLocked && !isProgLocked && validation.reason) {

            reasonLineHtml = `

                <div class="cand-ineligible-line ${isSectionMismatch ? 'line--amber' : ''}" title="${escapeHtml(validation.reason)}">

                    <i class="fas ${isSectionMismatch ? 'fa-user-slash' : 'fa-exclamation-circle'} mr-1"></i>

                    ${escapeHtml(validation.reason)}

                </div>

            `;

        }



        const isStageFull = displayStageCount >= maxStage;

        const isNonStageFull = displayNonStageCount >= maxNonStage;



        card.innerHTML = `

            <div class="flex between items-c gap-2" style="min-width: 0;">

                <div class="flex items-c gap-2 min-w-0" style="overflow: hidden;">

                    <span class="cand-chest-badge">${escapeHtml(mem.chest_number)}</span>

                    <span class="cand-name truncate" title="${escapeHtml(mem.name)}"><bdi dir="auto">${escapeHtml(mem.name)}</bdi></span>

                </div>

                ${statusBadge ? `<div class="cand-ticket-status-slot flex-shrink-0">${statusBadge}</div>` : ''}

            </div>

            <div class="cand-stats-row">

                <span class="cand-stats-item" title="Stage items (${displayStageCount} of max ${maxStage})">Stg <b class="cand-stats-val ${isStageFull ? 'text-amber font-700' : ''}">${displayStageCount}/${maxStage}</b></span>

                <span class="cand-sep">&bull;</span>

                <span class="cand-stats-item" title="Non-Stage items (${displayNonStageCount} of max ${maxNonStage})">Non <b class="cand-stats-val ${isNonStageFull ? 'text-amber font-700' : ''}">${displayNonStageCount}/${maxNonStage}</b></span>

                ${counts.groupCount > 0 ? `<span class="cand-sep">&bull;</span><span class="cand-stats-item" title="Group items (${counts.groupCount} of max ${validation?.limits?.max_group_items || 4})">Grp <b class="cand-stats-val">${counts.groupCount}/${validation?.limits?.max_group_items || 4}</b></span>` : ''}

            </div>

            ${reasonLineHtml}

        `;



        grid.appendChild(card);

    });

}



function toggleCardSelection(rawMemberId) {

    if (isProgramRegistrationLocked(currentProgram)) {

        const isLive = (currentProgram.status || '').toLowerCase() === 'deployed';

        const msg = isLive 

            ? "Cannot modify candidates: Programme is currently conducting live on stage." 

            : "Cannot modify candidates: Programme has concluded / published.";

        showToast(msg, "warning");

        return;

    }



    const memberId = String(rawMemberId);



    const hasRevisionRequested = (lAllRegistrations || []).some(r => 

        String(r.program_id) === String(currentProgram?.id) &&

        r.status === 'revision_requested' &&

        lTeamMembers.some(m => String(m.id) === String(r.member_id))

    );



    if (window.lSubmissionsOpen === false && !hasRevisionRequested) {

        showToast("Submissions are currently frozen by administration.", "warning");

        return;

    }



    const maxEntries = (currentProgram && (currentProgram.max_team_entries || currentProgram.group_members_limit)) 

        ? (currentProgram.max_team_entries || currentProgram.group_members_limit) 

        : 1;



    // Normalize existing selectedMemberIds to clean strings

    const strSelectedIds = new Set(Array.from(selectedMemberIds).map(String));



    if (strSelectedIds.has(memberId)) {
        strSelectedIds.delete(memberId);
    } else {
        // Enforce candidate eligibility and give immediate, actionable toast feedback
        const mem = (lTeamMembers || []).find(m => String(m.id) === memberId);
        if (mem && currentProgram) {
            // Check cross-squad collision
            const progMaxSquads = getProgramMaxSquads(currentProgram);
            if (progMaxSquads > 1) {
                const activeSq = String(window.currentActiveSquad || '1');
                const progDraftObj = lDraftRegistrations[String(currentProgram.id)];
                if (progDraftObj && typeof progDraftObj === 'object' && !Array.isArray(progDraftObj)) {
                    for (const [sqCode, memberArr] of Object.entries(progDraftObj)) {
                        if (String(sqCode) !== activeSq && Array.isArray(memberArr) && memberArr.map(String).includes(memberId)) {
                            showToast(`Cannot select ${mem.name || 'Candidate'}: Already drafted in Squad ${sqCode}.`, "warning");
                            return;
                        }
                    }
                }
            }

            const otherProgramEffectiveRegs = getEffectiveRegistrations(currentProgram.id);
            const val = RulesEngine.validateEligibility(
                mem,
                currentProgram,
                otherProgramEffectiveRegs,
                lPrograms,
                lRules,
                lTeamMembers,
                strSelectedIds
            );
            if (!val.allowed) {
                showToast(val.reason || "Student is not eligible for this competition.", "warning");
                return;
            }
        }

        if (maxEntries === 1) {
            strSelectedIds.clear();
            strSelectedIds.add(memberId);
        } else if (strSelectedIds.size >= maxEntries) {
            showToast(`Team limit reached: Maximum ${maxEntries} participant(s) allowed per team for this programme.`, 'warning');
            return;
        } else {
            strSelectedIds.add(memberId);
        }
    }

    selectedMemberIds.clear();
    strSelectedIds.forEach(id => selectedMemberIds.add(id));

    // Immediately synchronize to persistent draft
    markDraftProgramModified(currentProgram.id); // Track exact programme modified in this session
    const progMaxSquads = getProgramMaxSquads(currentProgram);
    if (progMaxSquads > 1) {
        setDraftMembersForSquad(currentProgram.id, window.currentActiveSquad || '1', Array.from(selectedMemberIds));
        document.querySelectorAll('.squad-switcher-strip').forEach(strip => {
            const freshStrip = renderSquadSwitcherHtml(currentProgram);
            if (freshStrip) strip.outerHTML = freshStrip;
        });
    } else {
        if (selectedMemberIds.size > 0) {
            lDraftRegistrations[currentProgram.id] = Array.from(selectedMemberIds);
        } else {
            lDraftRegistrations[currentProgram.id] = [];
        }
    }
    saveTeamDraft();

    updateSubmitBtnBadge();
    updateDeskHeaderSlotPill();
    renderMemberCards();
    updateProgramDropdown();
    updateLiveDraftMetrics();
}

function updateDeskHeaderSlotPill() {
    const container = document.getElementById('selectedProgramSlotPillContainer');
    if (!container || !currentProgram) return;

    const isProgLocked = isProgramRegistrationLocked(currentProgram);
    const isLive = (currentProgram.status || '').toLowerCase() === 'deployed';

    if (isProgLocked) {
        if (isLive) {
            container.innerHTML = `<span class="badge badge-purple fs-12 font-700" style="background: rgba(147, 51, 234, 0.15); color: #7e22ce; border: 1px solid rgba(147, 51, 234, 0.3); padding: 5px 12px;"><i class="fas fa-lock mr-1"></i> Locked · Live on Stage</span>`;
        } else {
            container.innerHTML = `<span class="badge badge-neutral fs-12 font-700" style="background: #f3f4f6; color: #4b5563; border: 1px solid #d1d5db; padding: 5px 12px;"><i class="fas fa-lock mr-1"></i> Locked · Concluded</span>`;
        }
        return;
    }

    const maxEntries = currentProgram.max_team_entries || currentProgram.group_members_limit || 1;
    const count = selectedMemberIds.size;
    const isSubOpen = window.lSubmissionsOpen !== false;
    const hasRevisionRequested = (!isSubOpen) && (lAllRegistrations || []).some(r => 
        String(r.program_id) === String(currentProgram.id) &&
        r.status === 'revision_requested' &&
        lTeamMembers.some(m => String(m.id) === String(r.member_id))
    );

    if (!isSubOpen) return;

    const progMaxSquads = getProgramMaxSquads(currentProgram);
    const squadPrefix = progMaxSquads > 1 ? `Squad ${window.currentActiveSquad || '1'}: ` : '';

    if (hasRevisionRequested) {
        container.innerHTML = `<span class="badge badge-amber fs-12 font-700" style="background:#fffbeb; color:#b45309; border:1px solid #fde68a; padding: 5px 12px;"><i class="fas fa-edit mr-1"></i> Revision Requested</span>`;
    } else if (count > maxEntries) {
        container.innerHTML = renderExceededSlotBadge(count, maxEntries, squadPrefix, false);
    } else if (count >= maxEntries) {
        container.innerHTML = `<span class="badge badge-green fs-12 font-700" style="background: rgba(16, 185, 129, 0.15); color: #059669; border: 1px solid rgba(16, 185, 129, 0.3); padding: 5px 12px; font-variant-numeric: tabular-nums;"><i class="fas fa-check-circle mr-1"></i> ${squadPrefix}Quota Complete (${count}/${maxEntries})</span>`;
    } else if (count > 0) {
        container.innerHTML = `<span class="badge badge-amber fs-12 font-700" style="background: #fef3c7; color: #b45309; border: 1px solid #fde68a; padding: 5px 12px; font-variant-numeric: tabular-nums;"><i class="fas fa-clock mr-1"></i> ${squadPrefix}Incomplete (${count}/${maxEntries})</span>`;
    } else {
        container.innerHTML = `<span class="badge badge-neutral fs-12 text-muted" style="padding: 5px 12px; border: 1px solid var(--border); font-variant-numeric: tabular-nums;"><i class="fas fa-plus mr-1"></i> ${squadPrefix}Open (0/${maxEntries})</span>`;
    }
}

function updateSubmitBtnBadge() {
    const badge = document.getElementById('selectedCountBadge');
    const count = selectedMemberIds.size;
    let max = 1;
    if (currentProgram) {
        max = currentProgram.max_team_entries || currentProgram.group_members_limit || 1;
    }
    const progMaxSquads = currentProgram ? getProgramMaxSquads(currentProgram) : 1;
    const squadPrefix = progMaxSquads > 1 ? `Sq ${window.currentActiveSquad || '1'}: ` : '';

    if (badge) {
        badge.innerText = count > max ? `${squadPrefix}${count}/${max} exceeded` : `${squadPrefix}${count}/${max} selected`;

        if (count > max) {

            badge.className = 'badge badge-red fs-12 font-mono font-700';

            if (badge.style) {

                badge.style.background = 'rgba(239, 68, 68, 0.14)';

                badge.style.color = '#dc2626';

                badge.style.border = '1px solid rgba(239, 68, 68, 0.35)';

            }

        } else if (count >= max) {

            badge.className = 'badge badge-green fs-12 font-mono font-700';

            if (badge.style) {

                badge.style.background = 'rgba(16, 185, 129, 0.15)';

                badge.style.color = '#059669';

                badge.style.border = '1px solid rgba(16, 185, 129, 0.3)';

            }

        } else if (count > 0) {

            badge.className = 'badge badge-amber fs-12 font-mono font-700';

            if (badge.style) {

                badge.style.background = '#fef3c7';

                badge.style.color = '#b45309';

                badge.style.border = '1px solid #fde68a';

            }

        } else {

            badge.className = 'badge badge-neutral fs-12 font-mono font-700';

            if (badge.style) {

                badge.style.background = '';

                badge.style.color = '';

                badge.style.border = '';

            }

        }

    }



    // Update count in desk submit button

    const deskBadge = document.getElementById('deskDraftCountBadge');

    let totalEntriesCount = 0;

    if (lDraftRegistrations) {

        Object.entries(lDraftRegistrations).forEach(([pid]) => {

            if ((lPrograms || []).some(p => String(p.id) === String(pid))) {
                totalEntriesCount += getAllDraftMembersForProg(pid).length;
            }

        });

    }

    if (deskBadge) deskBadge.innerText = totalEntriesCount;



    const summary = document.getElementById('quota-summary');

    if (summary) {

        if (window.lSubmissionsOpen === false && !window._isEditingRevision) {

            summary.innerHTML = '<span class="text-danger fs-12 font-600" style="white-space: normal; line-height: 1.3;"><i class="fas fa-lock mr-1"></i> Candidate submissions are currently frozen by administration.</span>';

        } else if (count === 0) {

            summary.innerHTML = '<span class="text-muted fs-12 text-truncate" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: inline-block; max-width: 100%;"><i class="fas fa-info-circle mr-1"></i> Tap candidate to draft.</span>';

        } else if (count > max) {

            summary.innerHTML = `<span class="badge badge-red fs-11 font-700" style="background: rgba(239, 68, 68, 0.14); color: #dc2626; border: 1px solid rgba(239, 68, 68, 0.35); white-space: nowrap;"><i class="fas fa-exclamation-triangle mr-1"></i> Limit exceeded (${count}/${max})</span>`;

        } else if (count >= max) {

            summary.innerHTML = `<span class="badge badge-green fs-11 font-700" style="background: rgba(16, 185, 129, 0.15); color: #059669; border: 1px solid rgba(16, 185, 129, 0.3); white-space: nowrap;"><i class="fas fa-check-circle mr-1"></i> Quota complete (${count}/${max})</span>`;

        } else {

            summary.innerHTML = `<span class="badge badge-amber fs-11 font-700" style="background: #fef3c7; color: #b45309; border: 1px solid #fde68a; white-space: nowrap;"><i class="fas fa-clock mr-1"></i> Incomplete: ${count} of ${max} selected (need ${max - count} more)</span>`;

        }

    }



    updateDraftSaveTimeIndicator();

}



async function submitSelectedApplications() {

    openFullRosterReviewModal();

}

window.submitSelectedApplications = submitSelectedApplications;

window.toggleCardSelection = toggleCardSelection;



// ==============================================================================

// MY REGISTRATIONS TABLE & STATUS FILTERS

// ==============================================================================



window.filterApplicationsTable = function(status) {

    currentAppStatusFilter = status;

    document.querySelectorAll('#app-status-filters .chip').forEach(c => {

        if (c.dataset.status === status) {

            c.classList.add('selected');

        } else {

            c.classList.remove('selected');

        }

    });

    renderApplicationsHistory();

};



window.handleRevisionKpiClick = function() {

    const regsList = window.lAllRegistrations || (typeof lAllRegistrations !== 'undefined' ? lAllRegistrations : []);

    const membersList = window.lTeamMembers || (typeof lTeamMembers !== 'undefined' ? lTeamMembers : []);

    const hasRevision = regsList.some(r => r.status === 'revision_requested' && membersList.some(m => m.id === r.member_id));

    if (hasRevision) {

        switchLeaderTab('registration');

        if (typeof setProgStatusFilter === 'function') {

            setProgStatusFilter('revision');

        }

    } else {

        switchLeaderTab('applications');

        if (typeof setMemberCompFilter === 'function') {

            setMemberCompFilter('all');

        }

    }

};



// ==============================================================================

// TAB 3: STUDENT COMPETITIONS & PERFORMANCE INSPECTOR

// ==============================================================================



window.selectedCompMemberId = null;

window.currentMemberCompFilter = 'all';

window._cachedStudentCompStats = {};



function renderStudentCompetitionsView() {

    const listEl = document.getElementById('memberCompList');

    if (!listEl) return;



    const membersList = window.lTeamMembers || (typeof lTeamMembers !== 'undefined' ? lTeamMembers : []);

    const progsList = window.lPrograms || (typeof lPrograms !== 'undefined' ? lPrograms : []);

    const cloudRegsList = window.lAllRegistrations || (typeof lAllRegistrations !== 'undefined' ? lAllRegistrations : []);

    const regsList = (typeof getEffectiveRegistrations === 'function') ? getEffectiveRegistrations() : cloudRegsList;

    const scoresList = window.lScores || (typeof lScores !== 'undefined' ? lScores : []);



    if (!membersList || membersList.length === 0) {

        listEl.innerHTML = '<div class="text-center text-muted p-5 fs-13"><i class="fas fa-users-slash mb-2 fs-22 text-muted"></i><br>No team members assigned yet.</div>';

        return;

    }



    // Rank cache to prevent redundant evaluations across candidates

    const rankCache = {};

    const getProgRankings = (prog) => {

        if (!prog || !prog.id) return { ranked: [] };

        if (!rankCache[prog.id]) {

            rankCache[prog.id] = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.rankProgramCandidates === 'function')

                ? RulesEngine.rankProgramCandidates(prog, regsList, window.lAllMembers || [], scoresList, window.lAllTeams || [])

                : { ranked: [] };

        }

        return rankCache[prog.id];

    };



    // Precalculate stats for each member

    const memberStats = {};

    membersList.forEach(mem => {

        const myRegs = regsList.filter(r => r.member_id === mem.id);

        const podiumWins = { first: 0, second: 0, third: 0 };

        let individualPoints = 0;

        let groupPoints = 0;

        let absentCount = 0;

        let draftCount = 0;



        myRegs.forEach(reg => {

            const prog = progsList.find(p => p.id === reg.program_id) || {};

            const isAbsent = (reg.status === 'cancelled');

            if (String(reg.id || '').startsWith('draft_')) {

                draftCount++;

            }



            if (isAbsent) {

                absentCount++;

            } else if (prog.is_published && (prog.status === 'completed' || prog.status === 'finished')) {

                const res = getProgRankings(prog);

                // Correctly match either direct solo registration or group team sibling registration

                const cand = res.ranked.find(c => c.reg && (c.reg.id === reg.id || (c.reg._siblingRegs && c.reg._siblingRegs.some(sr => String(sr.id) === String(reg.id)))));

                if (cand) {

                    if (cand.isAbsent) {

                        absentCount++;

                    } else {

                        const pts = typeof cand.championshipPoints === 'number'

                            ? cand.championshipPoints

                            : (cand.rank === 1 ? 10 : (cand.rank === 2 ? 7 : (cand.rank === 3 ? 5 : 0)));

                        if (cand.rank === 1) podiumWins.first++;

                        else if (cand.rank === 2) podiumWins.second++;

                        else if (cand.rank === 3) podiumWins.third++;



                        // Distinction matching Admin: Group/General events contribute to Team Championship only (combined for team).

                        // Strictly Individual Solo events contribute to individual student total.

                        const isIndivEligible = (typeof RulesEngine !== 'undefined' && RulesEngine.isIndividualEligible)

                            ? RulesEngine.isIndividualEligible(prog)

                            : (!RulesEngine.isGroup(prog) && !RulesEngine.isGeneral(prog) && !RulesEngine.isSpecial(prog));



                        if (isIndivEligible) {

                            individualPoints += pts;

                        } else {

                            groupPoints += pts;

                        }

                    }

                }

            }

        });



        // totalPoints strictly reflects individual points (solo items) as in Admin.

        // groupPoints and teamContribution track group contributions combined for team.

        memberStats[mem.id] = { 

            myRegs, 

            podiumWins, 

            totalPoints: individualPoints, 

            individualPoints, 

            groupPoints, 

            teamContribution: individualPoints + groupPoints,

            absentCount,

            draftCount

        };

    });



    window._cachedStudentCompStats = memberStats;



    // Update filter counts

    const countAll = membersList.length;

    const countJunior = membersList.filter(m => (m.section || '').toLowerCase().match(/core|junior/)).length;

    const countSenior = membersList.filter(m => (m.section || '').toLowerCase().match(/prime|senior/)).length;

    const countPoints = membersList.filter(m => {

        const s = memberStats[m.id];

        return s && s.totalPoints > 0;

    }).length;

    const countPodium = membersList.filter(m => {

        const s = memberStats[m.id];

        return s && (s.podiumWins.first > 0 || s.podiumWins.second > 0 || s.podiumWins.third > 0);

    }).length;

    const countRevision = membersList.filter(m => {

        return regsList.some(r => r.member_id === m.id && r.status === 'revision_requested');

    }).length;



    const elAll = document.getElementById('memberCountAll');

    const elJr = document.getElementById('memberCountJunior');

    const elSr = document.getElementById('memberCountSenior');

    const elPts = document.getElementById('memberCountPoints');

    const elPod = document.getElementById('memberCountPodium');

    const elRev = document.getElementById('memberCountRevision');

    const chipRev = document.getElementById('memberChipRevision');

    if (elAll) elAll.innerText = countAll;

    if (elJr) elJr.innerText = countJunior;

    if (elSr) elSr.innerText = countSenior;

    if (elPts) elPts.innerText = countPoints;

    if (elPod) elPod.innerText = countPodium;

    if (elRev) elRev.innerText = countRevision;

    if (chipRev) chipRev.style.display = countRevision > 0 ? '' : 'none';



    // Calculate un-enrolled members and update Verification Banner

    const unenrolled = typeof RulesEngine !== 'undefined' && typeof RulesEngine.getUnenrolledMembers === 'function'

        ? RulesEngine.getUnenrolledMembers(membersList, regsList)

        : membersList.filter(m => !regsList.some(r => r.member_id === m.id && r.status !== 'cancelled'));

    const compliantCount = membersList.length - unenrolled.length;

    const compliancePercent = membersList.length > 0 ? Math.round((compliantCount / membersList.length) * 100) : 0;



    // Dynamic Unenrolled chip and count

    const chipUnenrolled = document.getElementById('memberChipUnenrolled');

    const elUnenrolledCount = document.getElementById('memberCountUnenrolled');

    if (elUnenrolledCount) elUnenrolledCount.innerText = unenrolled.length;

    if (chipUnenrolled) {

        chipUnenrolled.style.display = unenrolled.length > 0 ? '' : 'none';

    }

    if (window.currentMemberCompFilter === 'unenrolled' && unenrolled.length === 0) {

        window.currentMemberCompFilter = 'all';

    }

    if (window.currentMemberCompFilter === 'revision' && countRevision === 0) {

        window.currentMemberCompFilter = 'all';

    }



    // Dynamically hide section filter chips if team has 0 members in that section (e.g. Senior-only or Junior-only teams)
    if (typeof document.querySelector === 'function') {
        const chipJr = document.querySelector('#memberCompFilterChips [data-filter="core"], #memberCompFilterChips [data-filter="junior"]');
        const chipSr = document.querySelector('#memberCompFilterChips [data-filter="prime"], #memberCompFilterChips [data-filter="senior"]');

        const jrMember = membersList.find(m => (m.section || '').toLowerCase().match(/core|junior/));
        const srMember = membersList.find(m => (m.section || '').toLowerCase().match(/prime|senior/));
        const jrLabel = 'Junior';
        const srLabel = 'Senior';

        if (chipJr) {
            chipJr.style.display = countJunior > 0 ? '' : 'none';
            const span = chipJr.querySelector('span');
            if (span) span.innerHTML = `${escapeHtml(jrLabel)} (<span id="memberCountJunior">${countJunior}</span>)`;
        }
        if (chipSr) {
            chipSr.style.display = countSenior > 0 ? '' : 'none';
            const span = chipSr.querySelector('span');
            if (span) span.innerHTML = `${escapeHtml(srLabel)} (<span id="memberCountSenior">${countSenior}</span>)`;
        }
    }



    if (window.currentMemberCompFilter === 'junior' && countJunior === 0) {

        window.currentMemberCompFilter = 'all';

    }

    if (window.currentMemberCompFilter === 'senior' && countSenior === 0) {

        window.currentMemberCompFilter = 'all';

    }

    if (typeof document.querySelectorAll === 'function') {

        document.querySelectorAll('#memberCompFilterChips .chip').forEach(btn => {

            if (btn && btn.classList && typeof btn.classList.toggle === 'function') {

                btn.classList.toggle('selected', btn.dataset && btn.dataset.filter === (window.currentMemberCompFilter || 'all'));

            }

        });

    }



    // Filter members list

    const searchQuery = (document.getElementById('memberCompSearch')?.value || '').trim().toLowerCase();

    const filter = window.currentMemberCompFilter || 'all';



    const filtered = membersList.filter(mem => {

        const s = memberStats[mem.id] || { myRegs: [], podiumWins: { first: 0, second: 0, third: 0 }, totalPoints: 0 };

        const sec = (mem.section || '').toLowerCase();



        if ((filter === 'junior' || filter === 'core') && !sec.includes('core') && !sec.includes('junior')) return false;

        if ((filter === 'senior' || filter === 'prime') && !sec.includes('prime') && !sec.includes('senior')) return false;

        if (filter === 'points' && !(s.totalPoints > 0)) return false;

        if (filter === 'podium' && !(s.podiumWins.first > 0 || s.podiumWins.second > 0 || s.podiumWins.third > 0)) return false;

        if (filter === 'unenrolled' && !(s.myRegs.length === 0)) return false;

        if (filter === 'revision') {

            const hasRev = regsList.some(r => r.member_id === mem.id && r.status === 'revision_requested');

            if (!hasRev) return false;

        }



        if (searchQuery) {

            const nameMatch = (mem.name || '').toLowerCase().includes(searchQuery);

            const chestMatch = (mem.chest_number || '').toLowerCase().includes(searchQuery);

            if (!nameMatch && !chestMatch) return false;

        }



        return true;

    });



    // Persist current filtered order so Student Detail modal Prev/Next steps cleanly through visible participants
    window._studentDetailNavIds = filtered.map(m => String(m.id));

    // Render Student Directory Cards List

    listEl.innerHTML = '';

    if (filtered.length === 0) {

        listEl.innerHTML = '<div class="text-center text-muted p-5 fs-13"><i class="fas fa-search mb-2 fs-20 text-muted"></i><br>No matching students found.</div>';

        return;

    }



    filtered.forEach(mem => {

        const stats = memberStats[mem.id] || { myRegs: [], podiumWins: { first: 0, second: 0, third: 0 }, totalPoints: 0, absentCount: 0 };



        let badgesHtml = '';

        if (stats.podiumWins.first > 0) {

            badgesHtml += `<span class="podium-pill podium-pill--gold" style="font-size:10.5px; padding:1px 6px;"><i class="fas fa-trophy mr-1 text-amber"></i>${stats.podiumWins.first}</span>`;

        }

        if (stats.podiumWins.second > 0) {

            badgesHtml += `<span class="podium-pill podium-pill--silver" style="font-size:10.5px; padding:1px 6px;"><i class="fas fa-medal mr-1 text-secondary"></i>${stats.podiumWins.second}</span>`;

        }

        if (stats.podiumWins.third > 0) {

            badgesHtml += `<span class="podium-pill podium-pill--bronze" style="font-size:10.5px; padding:1px 6px;"><i class="fas fa-award mr-1 text-orange"></i>${stats.podiumWins.third}</span>`;

        }

        if (stats.absentCount > 0) {

            badgesHtml += `<span class="badge badge-red font-700 fs-10" style="padding:1px 6px;"><i class="fas fa-user-slash mr-1"></i>${stats.absentCount}</span>`;

        }

        if (stats.draftCount > 0) {

            badgesHtml += `<span class="badge badge-amber font-700 fs-10" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:1px 6px;" title="Saved locally in draft — not submitted to cloud yet"><i class="fas fa-pencil-alt mr-1"></i>${stats.draftCount} In Draft</span>`;

        }



        const ptsFormatted = typeof RulesEngine !== 'undefined' && typeof RulesEngine.formatPointNumber === 'function'

            ? RulesEngine.formatPointNumber(stats.totalPoints)

            : stats.totalPoints;



        listEl.innerHTML += `
            <div class="student-list-item" onclick="openStudentDetailCard('${mem.id}')" role="button" tabindex="0">
                <div class="student-card-main">
                    <div class="student-card-title-row">
                        <span class="cand-chest-badge" style="flex-shrink:0;">${escapeHtml(mem.chest_number || '-')}</span>
                        <span class="student-name-text">${escapeHtml(mem.name || 'Student')}</span>
                        ${mem.is_leader ? '<i class="fas fa-crown fs-11 flex-shrink-0" title="Team Leader" style="color:#0d9488;"></i>' : ''}
                    </div>
                    <div class="student-card-meta-row">
                        <span class="badge badge-neutral fs-10">${escapeHtml((typeof RulesEngine !== 'undefined' && RulesEngine.normalizeSection) ? RulesEngine.normalizeSection(mem.section) : (mem.section || 'General').replace(/Core Zone|Core/gi, 'Junior').replace(/Prime Zone|Prime/gi, 'Senior').replace(/Public Zone|Public/gi, 'General'))}</span>
                        ${mem.is_leader ? '<span class="badge badge-teal fs-10 font-700 flex-shrink-0" style="padding:1px 5px;"><i class="fas fa-crown mr-1"></i>Leader</span>' : ''}
                        <span class="student-meta-dot">&bull;</span>
                        <span class="fs-11 ${stats.myRegs.length === 0 ? 'text-amber font-700' : 'text-muted'}">${stats.myRegs.length} Event${stats.myRegs.length === 1 ? '' : 's'}</span>
                        ${badgesHtml}
                    </div>
                </div>
                <div class="student-card-side">
                    <div class="student-points-box">
                        <div class="student-points-value ${stats.totalPoints > 0 ? 'has-points' : 'no-points'}">
                            ${stats.totalPoints > 0 ? '+' : ''}${ptsFormatted} pts
                        </div>
                        ${stats.groupPoints > 0 ? `<div style="font-size: 10px; font-weight: 700; color: #0d9488;" title="${stats.groupPoints} group points">+${stats.groupPoints} Grp</div>` : ''}
                    </div>
                    <div class="student-card-arrow">
                        <i class="fas fa-chevron-right fs-11 text-muted"></i>
                    </div>
                </div>
            </div>
        `;

    });

}



// Student Full Details Modal Inspector

window.openStudentDetailCard = function(memberId) {

    const membersList = window.lTeamMembers || (typeof lTeamMembers !== 'undefined' ? lTeamMembers : []);

    const progsList = window.lPrograms || (typeof lPrograms !== 'undefined' ? lPrograms : []);

    const cloudRegsList = window.lAllRegistrations || (typeof lAllRegistrations !== 'undefined' ? lAllRegistrations : []);

    const regsList = (typeof getEffectiveRegistrations === 'function') ? getEffectiveRegistrations() : cloudRegsList;

    const scoresList = window.lScores || (typeof lScores !== 'undefined' ? lScores : []);



    const mem = membersList.find(m => m.id === memberId);

    if (!mem) return;



    window.selectedCompMemberId = memberId;



    // Retrieve or calculate stats

    let stats = (window._cachedStudentCompStats && window._cachedStudentCompStats[memberId]) || null;

    if (!stats) {

        renderStudentCompetitionsView();

        stats = (window._cachedStudentCompStats && window._cachedStudentCompStats[memberId]) || { myRegs: [], podiumWins: { first: 0, second: 0, third: 0 }, totalPoints: 0, absentCount: 0 };

    }



    // Populate header info

    const elChest = document.getElementById('modalStudentChest');

    const elName = document.getElementById('modalStudentName');

    const elLeader = document.getElementById('modalStudentLeaderBadge');

    const elSection = document.getElementById('modalStudentSection');

    const elEventsCount = document.getElementById('modalStudentEventsCount');

    const elPointsTotal = document.getElementById('modalStudentPointsTotal');

    const elPillsStrip = document.getElementById('modalStudentPillsStrip');

    const eventsContainer = document.getElementById('modalStudentEventsContainer');



    if (elChest) elChest.innerText = mem.chest_number || '-';

    if (elName) elName.innerText = mem.name || 'Student';

    if (elLeader) {

        elLeader.innerHTML = mem.is_leader ? '<span class="badge badge-teal fs-11 font-700 ml-1"><i class="fas fa-crown mr-1"></i>Team Leader</span>' : '';

    }

    if (elSection) {
        const secNorm = (typeof RulesEngine !== 'undefined' && RulesEngine.normalizeSection) 
            ? RulesEngine.normalizeSection(mem.section) 
            : (mem.section || 'General').replace(/Core Zone|Core/gi, 'Junior').replace(/Prime Zone|Prime/gi, 'Senior').replace(/Public Zone|Public/gi, 'General');
        elSection.innerText = secNorm;
    }

    if (elEventsCount) {
        if (stats.myRegs.length === 0) {
            elEventsCount.className = 'badge badge-neutral fs-11 font-600 text-amber';
            elEventsCount.innerHTML = `<i class="fas fa-exclamation-triangle mr-1"></i>Unenrolled (0 Events)`;
        } else if (stats.draftCount > 0) {
            elEventsCount.className = 'badge badge-blue fs-11 font-700';
            elEventsCount.innerHTML = `<i class="fas fa-calendar-check mr-1 text-blue"></i>${stats.myRegs.length} ${stats.myRegs.length === 1 ? 'Event' : 'Events'} <span style="color:#b45309; margin-left:4px;">(${stats.draftCount} Draft)</span>`;
        } else {
            elEventsCount.className = 'badge badge-blue fs-11 font-700';
            elEventsCount.innerHTML = `<i class="fas fa-calendar-check mr-1 text-blue"></i>${stats.myRegs.length} ${stats.myRegs.length === 1 ? 'Event' : 'Events'}`;
        }
    }



    // Populate quota usage breakdown

    const counts = typeof RulesEngine !== 'undefined' && typeof RulesEngine.calculateParticipationCounts === 'function'

        ? RulesEngine.calculateParticipationCounts(mem.id, regsList, progsList)

        : { stageCount: 0, nonStageCount: 0, groupCount: 0 };

    const elQStage = document.getElementById('modalQuotaStage');

    const elQNonStage = document.getElementById('modalQuotaNonStage');

    const elQGroup = document.getElementById('modalQuotaGroup');

    if (elQStage) elQStage.innerText = counts.stageCount;

    if (elQNonStage) elQNonStage.innerText = counts.nonStageCount;

    if (elQGroup) elQGroup.innerText = counts.groupCount;



    const ptsFormatted = typeof RulesEngine !== 'undefined' && typeof RulesEngine.formatPointNumber === 'function'

        ? RulesEngine.formatPointNumber(stats.totalPoints)

        : stats.totalPoints;



    if (elPointsTotal) {

        elPointsTotal.innerText = `${stats.totalPoints > 0 ? '+' : ''}${ptsFormatted} pts`;

        if (stats.groupPoints > 0) {

            elPointsTotal.innerHTML += `<div class="fs-11 font-700 mt-1" style="font-size: 11px; color: #0d9488;" title="Points contributed in Group events awarded to Team Championship only (Combined as Admin)"><i class="fas fa-users mr-1"></i>+${stats.groupPoints} Group Team Pts</div>`;

        }

    }



    if (elPillsStrip) {

        let pillsHtml = '';

        if (stats.podiumWins.first > 0) {

            pillsHtml += `<span class="podium-pill podium-pill--gold" style="font-size:11px; padding:3px 8px;"><i class="fas fa-trophy mr-1 text-amber"></i> ${stats.podiumWins.first} First</span>`;

        }

        if (stats.podiumWins.second > 0) {

            pillsHtml += `<span class="podium-pill podium-pill--silver" style="font-size:11px; padding:3px 8px;"><i class="fas fa-medal mr-1 text-secondary"></i> ${stats.podiumWins.second} Second</span>`;

        }

        if (stats.podiumWins.third > 0) {

            pillsHtml += `<span class="podium-pill podium-pill--bronze" style="font-size:11px; padding:3px 8px;"><i class="fas fa-award mr-1 text-orange"></i> ${stats.podiumWins.third} Third</span>`;

        }

        if (stats.absentCount > 0) {

            pillsHtml += `<span class="badge badge-red font-700 fs-11" style="padding:3px 8px;"><i class="fas fa-user-slash mr-1"></i> ${stats.absentCount} Absent</span>`;

        }

        if (!pillsHtml) {

            pillsHtml = '<span class="text-muted fs-12">No podiums yet</span>';

        }

        elPillsStrip.innerHTML = pillsHtml;

    }



    // Populate competitions list

    if (eventsContainer) {

        eventsContainer.innerHTML = '';

        if (stats.myRegs.length === 0) {

            eventsContainer.innerHTML = `

                <div class="card p-4 text-center text-muted" style="border: 1px dashed var(--border); background: var(--surface-1); border-radius: var(--r-md);">

                    <div style="font-size: 28px; color: var(--text-3); margin-bottom: 6px;"><i class="fas fa-user-clock"></i></div>

                    <div class="font-700 fs-14 text-0">No Competitions Registered</div>

                    <p class="fs-12 text-muted mt-1" style="max-width: 380px; margin: 4px auto;">

                        This student has not been entered into any competitions for this festival.

                    </p>

                </div>

            `;

        } else {

            const rankCache = {};

            const getProgRankings = (prog) => {

                if (!prog || !prog.id) return { ranked: [] };

                if (!rankCache[prog.id]) {

                    rankCache[prog.id] = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.rankProgramCandidates === 'function')

                        ? RulesEngine.rankProgramCandidates(prog, regsList, window.lAllMembers || [], scoresList, window.lAllTeams || [])

                        : { ranked: [] };

                }

                return rankCache[prog.id];

            };



            stats.myRegs.forEach(reg => {

                const prog = progsList.find(p => p.id === reg.program_id) || {};

                const isLocalDraft = String(reg.id || '').startsWith('draft_');

                const isAbsent = (reg.status === 'cancelled');

                const isCompleted = (prog.status === 'completed' || prog.status === 'finished');

                const isPublished = !!(isCompleted && prog.is_published);

                const isLive = (prog.status === 'deployed');

                const isNotStarted = (!prog.status || prog.status === 'draft' || prog.status === 'pending' || prog.status === 'scheduled');



                let cand = null;

                if (isPublished) {

                    const res = getProgRankings(prog);

                    cand = res.ranked.find(c => c.reg && (c.reg.id === reg.id || (c.reg._siblingRegs && c.reg._siblingRegs.some(sr => String(sr.id) === String(reg.id)))));

                }



                // Header Status Pill

                let statusBadgeHtml = '';

                if (isLocalDraft) {

                    statusBadgeHtml = '<span class="badge badge-amber font-700" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:3px 8px; font-size:11px;"><i class="fas fa-pencil-alt mr-1"></i> In Draft (Local)</span>';

                } else if (isAbsent || (cand && cand.isAbsent)) {

                    statusBadgeHtml = '<span class="badge badge-red font-700" style="background:#fee2e2; color:#b91c1c; border:1px solid #fca5a5; padding:3px 8px; font-size:11px;"><i class="fas fa-user-slash mr-1"></i> ABSENT</span>';

                } else if (isPublished) {

                    statusBadgeHtml = '<span class="badge badge-blue font-700" style="padding:3px 8px; font-size:11px;"><i class="fas fa-flag-checkered mr-1"></i> Results Announced</span>';

                } else if (isCompleted) {

                    statusBadgeHtml = '<span class="badge badge-amber font-700" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:3px 8px; font-size:11px;"><i class="fas fa-hourglass-half mr-1"></i> Under Audit</span>';

                } else if (isLive) {

                    statusBadgeHtml = '<span class="badge badge-green font-700" style="background:#dcfce7; color:#15803d; border:1px solid #86efac; padding:3px 8px; font-size:11px;"><i class="fas fa-broadcast-tower mr-1"></i> Live on Stage</span>';

                } else {

                    statusBadgeHtml = '<span class="badge badge-neutral text-muted font-600" style="padding:3px 8px; font-size:11px;"><i class="fas fa-clock mr-1"></i> Not Started</span>';

                }



                // Results bar

                let resultsBarHtml = '';

                if (isLocalDraft) {

                    statusBadgeHtml = '<span class="badge badge-amber font-700" style="background:#fef3c7; color:#b45309; border:1px solid #fde68a; padding:3px 8px; font-size:11px;"><i class="fas fa-pencil-alt mr-1"></i> In Draft (Local)</span>';

                } else if (isAbsent || (cand && cand.isAbsent)) {

                    resultsBarHtml = `

                        <div class="comp-card-results-bar">

                            <span class="text-red font-600 fs-12"><i class="fas fa-exclamation-circle mr-1"></i> Candidate marked absent for this event.</span>

                            <span class="badge badge-red font-700 fs-11" style="padding: 2px 7px;">0 pts</span>

                        </div>

                    `;

                } else if (isPublished && cand) {

                    const awardPts = typeof cand.championshipPoints === 'number'

                        ? cand.championshipPoints

                        : (cand.rank === 1 ? 10 : (cand.rank === 2 ? 7 : (cand.rank === 3 ? 5 : 0)));



                    const isIndivEligible = (typeof RulesEngine !== 'undefined' && RulesEngine.isIndividualEligible)

                        ? RulesEngine.isIndividualEligible(prog)

                        : (!RulesEngine.isGroup(prog) && !RulesEngine.isGeneral(prog) && !RulesEngine.isSpecial(prog));

                    const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup)

                        ? RulesEngine.isGroup(prog)

                        : (prog.type || '').toLowerCase().includes('group');

                    const tagLabel = isGrp ? 'Group: Team Only' : 'General: Team Only';



                    const ptsBadgeHtml = isIndivEligible

                        ? `<span class="badge badge-amber font-700 fs-12" style="background:#fef3c7; color:#92400e; border:1px solid #f59e0b; padding: 3px 8px;">+${awardPts} Points</span>`

                        : `<span class="badge font-700 fs-12" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; padding: 3px 8px;" title="${awardPts} pts awarded to Team Championship only (Combined as Admin)">+${awardPts} pts <span class="badge badge-subtle fs-10 ml-1" style="font-size:10px; font-weight:600; color:var(--text-muted);">${tagLabel}</span></span>`;



                    if (cand.rank === 1) {

                        resultsBarHtml = `

                            <div class="comp-card-results-bar">

                                <span class="podium-pill podium-pill--gold" style="font-size: 12px; padding: 4px 10px;">

                                    <i class="fas fa-trophy mr-1 text-amber"></i> 1st Position (Champion)

                                </span>

                                <div class="flex items-c gap-2">

                                    <span class="text-muted fs-12">Score: <b>${escapeHtml(cand.exactDisplay || (cand.formattedExact ? cand.formattedExact + '/10' : '-'))}</b></span>

                                    ${ptsBadgeHtml}

                                </div>

                            </div>

                        `;

                    } else if (cand.rank === 2) {

                        resultsBarHtml = `

                            <div class="comp-card-results-bar">

                                <span class="podium-pill podium-pill--silver" style="font-size: 12px; padding: 4px 10px;">

                                    <i class="fas fa-medal mr-1 text-secondary"></i> 2nd Position (Runner Up)

                                </span>

                                <div class="flex items-c gap-2">

                                    <span class="text-muted fs-12">Score: <b>${escapeHtml(cand.exactDisplay || (cand.formattedExact ? cand.formattedExact + '/10' : '-'))}</b></span>

                                    ${ptsBadgeHtml}

                                </div>

                            </div>

                        `;

                    } else if (cand.rank === 3) {

                        resultsBarHtml = `

                            <div class="comp-card-results-bar">

                                <span class="podium-pill podium-pill--bronze" style="font-size: 12px; padding: 4px 10px;">

                                    <i class="fas fa-award mr-1 text-orange"></i> 3rd Position

                                </span>

                                <div class="flex items-c gap-2">

                                    <span class="text-muted fs-12">Score: <b>${escapeHtml(cand.exactDisplay || (cand.formattedExact ? cand.formattedExact + '/10' : '-'))}</b></span>

                                    ${ptsBadgeHtml}

                                </div>

                            </div>

                        `;

                    } else if (cand.rank > 3) {

                        resultsBarHtml = `

                            <div class="comp-card-results-bar">

                                <span class="badge badge-neutral font-700 fs-11">

                                    Rank #${cand.rank} ${cand.grade ? '&bull; Grade ' + cand.grade : ''}

                                </span>

                                <div class="flex items-c gap-2">

                                    <span class="text-muted fs-12">Score: <b>${escapeHtml(cand.exactDisplay || (cand.formattedExact ? cand.formattedExact + '/10' : '-'))}</b></span>

                                    ${awardPts > 0 ? ptsBadgeHtml : '<span class="text-muted fs-12">0 pts</span>'}

                                </div>

                            </div>

                        `;

                    } else {

                        resultsBarHtml = `

                            <div class="comp-card-results-bar">

                                <span class="text-muted fs-12"><i class="fas fa-check-circle mr-1 text-blue"></i> Results announced.</span>

                                <span class="badge badge-blue fs-11">Published</span>

                            </div>

                        `;

                    }

                } else if (isCompleted) {

                    resultsBarHtml = `

                        <div class="comp-card-results-bar">

                            <span class="text-amber font-600 fs-12"><i class="fas fa-hourglass-half mr-1"></i> Staging complete; scores under admin audit.</span>

                            <span class="badge badge-amber fs-11">Under Audit</span>

                        </div>

                    `;

                } else if (isLive) {

                    resultsBarHtml = `

                        <div class="comp-card-results-bar">

                            <span class="text-green font-600 fs-12"><i class="fas fa-broadcast-tower mr-1"></i> Competition currently live on stage.</span>

                            <span class="badge badge-green fs-11">Live Now</span>

                        </div>

                    `;

                } else {

                    resultsBarHtml = `

                        <div class="comp-card-results-bar">

                            <span class="text-muted fs-12"><i class="fas fa-clock mr-1"></i> Competition scheduled / Not started yet.</span>

                            <span class="badge badge-neutral text-muted fs-11">Not Started</span>

                        </div>

                    `;

                }



                const venueText = prog.venue || prog.stage || 'Main Stage';

                const sTimeFormattedCard = prog.schedule_time && typeof window.formatMinutesTo12H === 'function' && typeof window.timeToMinutes === 'function' ? window.formatMinutesTo12H(window.timeToMinutes(prog.schedule_time)) : prog.schedule_time;

                const scheduleTime = [prog.schedule_date, sTimeFormattedCard].filter(Boolean).join(' ') || (prog.std_time_minutes ? `${prog.std_time_minutes}m duration` : 'Scheduled');



                eventsContainer.innerHTML += `

                    <div class="comp-card-item">

                        <div class="comp-card-header">

                            <div class="comp-card-title">

                                <span class="badge badge-blue font-700 fs-11" style="padding: 2px 7px;">[ ${escapeHtml(prog.code || '—')} ]</span>

                                <span><bdi dir="auto">${escapeHtml(prog.name || 'Competition Event')}</bdi></span>

                            </div>

                            ${statusBadgeHtml}

                        </div>



                        <div class="comp-card-meta">

                            <span class="badge badge-neutral fs-11">${escapeHtml(prog.type || 'Stage')} &bull; ${escapeHtml(prog.section || mem.section || 'General')}</span>

                            <span class="comp-card-meta-item"><i class="fas fa-map-marker-alt text-red"></i> ${escapeHtml(venueText)}</span>

                            <span class="comp-card-meta-item"><i class="fas fa-clock text-blue"></i> ${escapeHtml(scheduleTime)}</span>

                            <span class="comp-card-meta-item font-700 text-blue">Lot: <b>${escapeHtml(reg.lot_code || '—')}</b></span>

                            ${getProgramMaxSquads(prog) > 1 ? `<span class="badge badge-purple fs-10 font-700" style="background: rgba(124, 58, 237, 0.14); color: #7c3aed; padding: 2px 6px;">Squad ${escapeHtml(String(reg.squad_code || reg._squadCode || '1'))}</span>` : ''}

                        </div>



                        ${resultsBarHtml}

                    </div>

                `;

            });

        }

    }



    // Open Modal & update Prev/Next participant navigation
    const modal = document.getElementById('studentDetailModal');
    const bodyEl = document.getElementById('studentModalBody');
    if (bodyEl) bodyEl.scrollTop = 0;

    const navIds = (Array.isArray(window._studentDetailNavIds) && window._studentDetailNavIds.includes(String(memberId)))
        ? window._studentDetailNavIds
        : (membersList || []).map(m => String(m.id));
    window._activeStudentDetailNavList = navIds;
    const navIdx = navIds.indexOf(String(memberId));
    const navTotal = navIds.length;

    const prevBtn = document.getElementById('btnModalPrevStudent');
    const nextBtn = document.getElementById('btnModalNextStudent');
    const counterEl = document.getElementById('modalStudentNavCounter');
    if (prevBtn) prevBtn.disabled = (navTotal <= 1 || navIdx <= 0);
    if (nextBtn) nextBtn.disabled = (navTotal <= 1 || navIdx < 0 || navIdx >= navTotal - 1);
    if (counterEl) {
        counterEl.innerText = navTotal > 0 && navIdx >= 0 ? `${navIdx + 1} / ${navTotal}` : `1 / 1`;
    }

    if (modal) {
        modal.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }
};

window.navigateStudentDetailModal = function(delta) {
    const membersList = window.lTeamMembers || (typeof lTeamMembers !== 'undefined' ? lTeamMembers : []);
    const navIds = (Array.isArray(window._activeStudentDetailNavList) && window._activeStudentDetailNavList.length > 0)
        ? window._activeStudentDetailNavList
        : (Array.isArray(window._studentDetailNavIds) && window._studentDetailNavIds.length > 0
            ? window._studentDetailNavIds
            : (membersList || []).map(m => String(m.id)));
    if (navIds.length === 0) return;

    const curId = String(window.selectedCompMemberId || '');
    const curIdx = navIds.indexOf(curId);
    const nextIdx = (curIdx === -1 ? 0 : curIdx) + (Number(delta) || 0);
    if (nextIdx < 0 || nextIdx >= navIds.length) return;
    window.openStudentDetailCard(navIds[nextIdx]);
};



window.closeStudentDetailModal = function() {

    const modal = document.getElementById('studentDetailModal');

    if (modal) {

        modal.classList.add('hidden');

        document.body.style.overflow = '';

    }

};



window.exportStudentTranscriptFromModal = function(action = 'save') {

    const memId = window.selectedCompMemberId;

    if (!memId) {

        showToast('No student selected.', 'warning');

        return;

    }

    const mem = (window.lTeamMembers || lTeamMembers || []).find(m => m.id === memId);

    if (!mem) {

        showToast('Student profile not found.', 'warning');

        return;

    }

    const team = (window.lAllTeams || []).find(t => t.id === session.teamId) || { id: session.teamId, name: session.teamName || 'Team' };



    if (typeof PdfEngine !== 'undefined' && typeof PdfEngine.generateMemberRecordPdf === 'function') {

        PdfEngine.generateMemberRecordPdf(

            mem,

            team,

            window.lAllRegistrations || lAllRegistrations || [],

            window.lPrograms || lPrograms || [],

            window.lAllMembers || lTeamMembers || [],

            window.lScores || lScores || [],

            window.lAllTeams || [team],

            { action: action }

        );

        if (action === 'print') {

            showToast(`Opening performance record print preview for ${mem.name}`, 'info');

        } else {

            showToast(`Exported performance record for ${mem.name}`, 'success');

        }

    } else {

        showToast('PDF Engine is not ready. Please try again or refresh.', 'error');

    }

};

window.printStudentTranscriptFromModal = function() {

    window.exportStudentTranscriptFromModal('print');

};



window.handleStudentModalBackdrop = function(event) {

    if (event && event.target && event.target.id === 'studentDetailModal') {

        closeStudentDetailModal();

    }

};



// Bind Escape & ArrowLeft / ArrowRight keys once
if (!window._studentModalEscBound) {
    window._studentModalEscBound = true;
    document.addEventListener('keydown', function(e) {
        const modal = document.getElementById('studentDetailModal');
        if (!modal || modal.classList.contains('hidden')) return;
        if (e.key === 'Escape') {
            closeStudentDetailModal();
            return;
        }
        const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            if (typeof window.navigateStudentDetailModal === 'function') window.navigateStudentDetailModal(1);
        } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (typeof window.navigateStudentDetailModal === 'function') window.navigateStudentDetailModal(-1);
        }
    });
}



window.renderStudentCompetitionsView = renderStudentCompetitionsView;

window.renderApplicationsHistory = renderStudentCompetitionsView; // backward-compatibility alias

window.selectStudentInCompetitionsView = window.openStudentDetailCard; // backward-compatibility alias



window.setMemberCompFilter = function(filterType) {

    window.currentMemberCompFilter = filterType;

    document.querySelectorAll('#memberCompFilterChips .chip').forEach(btn => {

        btn.classList.toggle('selected', btn.dataset.filter === filterType);

    });

    renderStudentCompetitionsView();

};



window.filterMemberCompDirectory = function() {

    renderStudentCompetitionsView();

};







// ==============================================================================

// TEAM ROSTER & FINAL VERIFICATION DESK

// ==============================================================================



function renderTeamRosterAndVerification() {

    const tbody = document.getElementById('teamRosterTableBody');

    const badgeCount = document.getElementById('rosterMembersCount');



    if (badgeCount) badgeCount.innerText = `${lTeamMembers.length} Members`;



    const unenrolled = (typeof RulesEngine !== 'undefined' && RulesEngine.getUnenrolledMembers)

        ? RulesEngine.getUnenrolledMembers(lTeamMembers, lAllRegistrations)

        : [];

    const compliantCount = lTeamMembers.length - unenrolled.length;

    const compliancePercent = lTeamMembers.length > 0 ? Math.round((compliantCount / lTeamMembers.length) * 100) : 0;



    // Update Verification Banner

    const titleEl = document.getElementById('verificationStatusTitle');

    const subEl = document.getElementById('verificationStatusSubtitle');

    const badgeStamp = document.getElementById('verificationTimestampBadge');

    const btnSignOff = document.getElementById('btnSignOffRoster');



    const storedVerification = localStorage.getItem('FEST_ROSTER_VERIFIED_' + session.teamId);



    if (storedVerification) {

        try {

            const data = JSON.parse(storedVerification);

            const dateStr = new Date(data.verifiedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

            if (titleEl) titleEl.innerText = 'Team Roster Confirmed & Verified';

            if (subEl) subEl.innerHTML = `<span class="text-green font-600"><i class="fas fa-check-circle"></i> Certified by ${escapeHtml(data.leaderName || 'Leader')} on ${dateStr}.</span>`;

            if (badgeStamp) {

                badgeStamp.classList.remove('hidden');

                badgeStamp.innerHTML = `<span class="badge badge-green p-2 font-700"><i class="fas fa-check-double mr-1"></i> Verified on ${dateStr}</span>`;

            }

            if (btnSignOff) {
                btnSignOff.className = 'btn btn-outline btn-sm font-700';
                btnSignOff.innerHTML = '<i class="fas fa-redo mr-1"></i> Re-verify';
            }
        } catch (e) {}
    } else {
        if (titleEl) titleEl.innerText = `Roster Audit (${compliancePercent}%)`;
        if (subEl) {
            if (lTeamMembers.length === 0) {
                subEl.innerHTML = `<span class="text-muted"><i class="fas fa-info-circle mr-1"></i> No members assigned.</span>`;
            } else if (unenrolled.length > 0) {
                subEl.innerHTML = `<span class="text-amber"><i class="fas fa-exclamation-triangle mr-1"></i> ${unenrolled.length} unassigned member(s)</span>`;
            } else {
                subEl.innerHTML = `<span class="text-green"><i class="fas fa-check mr-1"></i> All ${lTeamMembers.length} enrolled. Ready to verify!</span>`;
            }
        }

        if (badgeStamp) badgeStamp.classList.add('hidden');
        if (btnSignOff) {
            btnSignOff.className = 'btn btn-primary btn-sm font-700';
            btnSignOff.innerHTML = '<i class="fas fa-check-circle mr-1"></i> Verify Roster';
        }
    }



    if (!tbody) return;



    if (lTeamMembers.length === 0) {

        tbody.innerHTML = '<tr><td colspan="7" class="text-c text-muted p-4">No members assigned to this team by Central Admin yet.</td></tr>';

        return;

    }



    tbody.innerHTML = '';



    // Render Member Rows

    lTeamMembers.forEach(mem => {

        const counts = RulesEngine.calculateParticipationCounts(mem.id, lAllRegistrations, lPrograms);

        const myRegs = lAllRegistrations.filter(r => r.member_id === mem.id && r.status !== 'cancelled');

        const isCompliant = myRegs.length > 0;



        let progsHtml = '';

        if (myRegs.length === 0) {

            progsHtml = '<span class="text-muted fs-11">None enrolled</span>';

        } else {

            progsHtml = myRegs.map(r => {

                const p = lPrograms.find(pr => pr.id === r.program_id) || {};

                const isConfirmed = r.status === 'confirmed';

                return `<span class="badge ${isConfirmed ? 'badge-blue' : 'badge-amber'} fs-10" style="margin: 2px;">${escapeHtml(p.name || 'Event')} ${r.lot_code ? `(${escapeHtml(r.lot_code)})` : ''}</span>`;

            }).join(' ');

        }



        tbody.innerHTML += `

            <tr>

                <td><span class="font-mono font-700 text-blue fs-14">${escapeHtml(mem.chest_number)}</span></td>

                <td><b>${escapeHtml(mem.name)}</b></td>

                <td><span class="badge badge-neutral">${escapeHtml(mem.section || 'General')}</span></td>

                <td>${mem.is_leader ? '<span class="badge badge-teal">Team Leader</span>' : '<span class="text-muted fs-12">Member</span>'}</td>

                <td style="max-width: 280px;"><div class="flex wrap gap-1">${progsHtml}</div></td>

                <td>

                    <span class="fs-12 font-mono">

                        Stage: <b>${counts.stageCount}</b> · Non-Stage: <b>${counts.nonStageCount}</b> · Group: <b>${counts.groupCount}</b>

                    </span>

                </td>

                <td>

                    ${isCompliant 

                        ? `<span class="badge badge-green"><i class="fas fa-check-circle"></i> Compliant (${myRegs.length})</span>`

                        : `<span class="badge badge-amber"><i class="fas fa-exclamation-circle"></i> Unenrolled (0)</span>`}

                </td>

            </tr>

        `;

    });

}



window.handleSignOffRoster = async function() {

    const unenrolled = RulesEngine.getUnenrolledMembers(lTeamMembers, lAllRegistrations);

    if (unenrolled.length > 0) {

        const proceed = await showLeaderConfirm({

            type: 'warning',

            title: 'Sign Off With Unenrolled Members?',

            message: `Attention: ${unenrolled.length} team member(s) have 0 registered events. Central Admin protocol recommends every student participate in at least one event.`,

            chips: unenrolled.map(m => ({

                name: m.name,

                chest: m.chest_number,

                section: m.section

            })),

            note: 'Do you still wish to officially certify and sign off your team roster?',

            confirmText: 'Sign Off Anyway',

            cancelText: 'Cancel'

        });

        if (!proceed) return;

    } else {

        const proceed = await showLeaderConfirm({

            type: 'success',

            title: 'Official Team Roster Certification',

            message: `Confirm and certify that all candidate submissions for ${session.teamName || 'your team'} are verified and final?`,

            note: 'Once signed off, your team roster will be stamped as officially certified by team leadership.',

            confirmText: 'Certify & Sign Off',

            cancelText: 'Cancel'

        });

        if (!proceed) return;

    }



    const payload = {

        verifiedAt: new Date().toISOString(),

        leaderName: session.leaderName || 'Team Leader',

        teamId: session.teamId,

        teamName: session.teamName

    };



    localStorage.setItem('FEST_ROSTER_VERIFIED_' + session.teamId, JSON.stringify(payload));

    showToast('Team roster successfully signed-off and certified!', 'success');

    renderTeamRosterAndVerification();

    renderStudentCompetitionsView();

};



// ==============================================================================

// OFFICIAL TEAM REGISTRATION SLIP EXPORT (PDF & PRINT)

// ==============================================================================



window.exportTeamRegistrationSlip = function(action = 'save') {

    const myTeamRegs = (lAllRegistrations || []).filter(r =>
        r.status !== 'cancelled' &&
        lTeamMembers.some(m => String(m.id) === String(r.member_id))
    );

    if (myTeamRegs.length === 0) {

        showToast('No active registrations submitted yet to export.', 'warning');

        return;

    }

    if (lDraftUserModified && typeof lDraftModifiedProgIds !== 'undefined' && lDraftModifiedProgIds.size > 0) {
        showToast('Exporting officially saved registrations (submit draft changes to include newer edits).', 'info');
    }

    const teamName = session.teamName || 'Team';

    const leaderName = session.leaderName || 'Leader';

    if (typeof PdfEngine !== 'undefined' && typeof PdfEngine.generateTeamRegistrationSlip === 'function') {
        const ok = PdfEngine.generateTeamRegistrationSlip({
            teamName,
            leaderName,
            registrations: myTeamRegs,
            programs: lPrograms || [],
            members: lTeamMembers || [],
            getProgramMaxSquads: (typeof getProgramMaxSquads === 'function') ? getProgramMaxSquads : null,
            action
        });
        if (ok) return;
    }

    // Group active registrations by programme for HTML print fallback

    const progMap = new Map();

    myTeamRegs.forEach(reg => {

        const prog = lPrograms.find(p => String(p.id) === String(reg.program_id)) || {

            id: reg.program_id,

            code: '',

            name: 'Event'

        };

        const mem = lTeamMembers.find(m => String(m.id) === String(reg.member_id)) || {

            id: reg.member_id,

            name: 'Participant',

            chest_number: '—'

        };

        const key = prog.id || prog.name || 'unknown';

        if (!progMap.has(key)) {

            progMap.set(key, { prog, members: [] });

        }

        const grp = progMap.get(key);

        if (!grp.members.some(m => String(m.id) === String(mem.id))) {

            grp.members.push(mem);

        }

    });

    const progList = Array.from(progMap.values()).sort((a, b) => {

        const idxA = lPrograms.findIndex(p => String(p.id) === String(a.prog.id));

        const idxB = lPrograms.findIndex(p => String(p.id) === String(b.prog.id));

        if (idxA !== -1 && idxB !== -1) return idxA - idxB;

        if (a.prog.code && b.prog.code) {

            return String(a.prog.code).localeCompare(String(b.prog.code), undefined, { numeric: true });

        }

        return (a.prog.name || '').localeCompare(b.prog.name || '');

    });

    const dateStr = new Date().toLocaleString();

    // Clean HTML Fallback

    const esc = str => String(str || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

    const printWin = window.open('', '_blank');

    if (printWin) {

        const rowsHtml = progList.map((item, i) => {
            const p = item.prog;
            const memLines = item.members.map(m => `${esc(m.chest_number || '—')} — ${esc(m.name || 'Candidate')}`).join('<br>');
            return `<tr><td style="text-align:center;font-weight:700;">${i + 1}</td><td style="text-align:center;font-family:monospace;font-weight:700;">${esc(p.code || '—')}</td><td><strong>${esc(p.name || 'Event')}</strong><div style="font-size:11px;color:#64748b;">${esc(p.section || '')} · ${esc(p.type || 'Stage')}</div></td><td>${memLines}</td></tr>`;
        }).join('');

        printWin.document.write(`

            <!DOCTYPE html>

            <html>

            <head>

                <title>Team Registration Slip - ${esc(teamName)}</title>

                <style>

                    @page { size: A4 portrait; margin: 14mm; }

                    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 10px; }

                    .header { border-bottom: 2px solid #EE2524; padding-bottom: 8px; margin-bottom: 14px; }

                    .title-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }

                    .brand-logo { height: 28px; width: auto; }

                    .title { font-size: 15px; font-weight: 800; color: #EE2524; margin-top: 4px; }

                    .team-badge { font-weight: 800; font-size: 14px; color: #240e14; background: #fdf2f2; border: 1px solid #e5b8b8; padding: 4px 12px; border-radius: 6px; }

                    .sub { font-size: 11px; color: #64748b; margin-top: 4px; }

                    table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 40px; }

                    th { background: #4a0e1b; color: #fff; text-align: left; padding: 6px 8px; }

                    td { border: 1px solid #e2d6ce; padding: 6px 8px; vertical-align: top; }

                    tr:nth-child(even) td { background: #fcfaf7; }

                    .footer { border-top: 1px solid #e2e8f0; padding-top: 8px; font-size: 11px; color: #64748b; }

                </style>

            </head>

            <body>

                <div class="header">

                    <div class="title-row">

                        <div>
                            <img src="art_alive_brand.png" alt="Art Alive 2026" class="brand-logo" onerror="this.style.display='none'">
                            <div class="title">OFFICIAL TEAM REGISTRATION SLIP</div>
                        </div>

                        <div class="team-badge">${esc(teamName)}</div>

                    </div>

                    <div class="sub">Leader: ${esc(leaderName)} &nbsp;|&nbsp; Programmes: ${progList.length} &nbsp;|&nbsp; Entries: ${myTeamRegs.length} &nbsp;|&nbsp; Exported: ${esc(dateStr)}</div>

                </div>

                <table>
                    <thead><tr><th style="width:32px;text-align:center;">#</th><th style="width:52px;text-align:center;">Code</th><th>Programme</th><th>Registered Candidate(s)</th></tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>

                <div class="footer">

                    <div>Team Leader Signature: ___________________________ &nbsp;&nbsp;&nbsp;&nbsp; Admin Verification: ___________________________</div>

                </div>

            </body>

            </html>

        `);

        printWin.document.close();

        printWin.focus();

        setTimeout(() => { printWin.print(); }, 250);

    } else {

        window.print();

    }

};



// ==============================================================================

// OFFICIAL TEAM PERFORMANCE BREAKDOWN REPORT (PDF)

// ==============================================================================



window.exportTeamBreakdownReport = function(action = 'save') {

    const team = (window.lAllTeams || []).find(t => t.id === session.teamId) || { id: session.teamId, name: session.teamName || 'Team' };



    if (typeof PdfEngine !== 'undefined' && typeof PdfEngine.generateTeamBreakdownPdf === 'function') {

        const disciplineScores = (typeof lTeamDisciplineScores !== 'undefined' ? lTeamDisciplineScores : (window.lTeamDisciplineScores || []));

        PdfEngine.generateTeamBreakdownPdf(

            team,

            window.lPrograms || lPrograms || [],

            window.lAllRegistrations || lAllRegistrations || [],

            window.lAllMembers || lTeamMembers || [],

            window.lScores || lScores || [],

            window.lAllTeams || [team],

            disciplineScores,

            { action: action }

        );

        if (action === 'print') {

            showToast(`Opening performance breakdown print preview for ${team.name}`, 'info');

        } else {

            showToast(`Exported performance breakdown report for ${team.name}`, 'success');

        }

    } else {

        showToast('PDF Engine is not ready. Please try again or refresh.', 'error');

    }

};

window.printTeamBreakdownReport = function() {

    window.exportTeamBreakdownReport('print');

};



// ==============================================================================

// EMBEDDED NOTICES DESK & DIRECT LIVE CHAT

// ==============================================================================



function renderDashboardRecentNotices() {

    const box = document.getElementById('dashboardRecentNotices');

    if (!box) return;



    const broadcasts = (lCommunications || []).filter(c => 

        c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_leaders'

    ).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));



    if (broadcasts.length === 0) {

        box.innerHTML = `

            <div style="text-align: center; padding: 28px 16px; color: var(--text-2);">

                <div style="width: 42px; height: 42px; border-radius: 50%; background: var(--blue-soft); color: var(--blue); display: flex; align-items: center; justify-content: center; margin: 0 auto 10px auto; font-size: 16px;">

                    <i class="fas fa-check-circle"></i>

                </div>

                <div class="font-700 fs-13 text-0 mb-1">No Active Broadcasts</div>

                <div class="fs-12 text-muted">All stage calls, schedule updates and instructions will appear here.</div>

            </div>

        `;

        return;

    }



    let html = '<div class="flex flex-col gap-2">';

    broadcasts.slice(0, 3).forEach(c => {

        const isUrgent = c.priority === 'urgent';

        const isAlert = c.priority === 'alert';

        const timeStr = c.created_at ? new Date(c.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recent';

        const prioModifier = isUrgent ? 'dash-notice-card--urgent' : (isAlert ? 'dash-notice-card--alert' : 'dash-notice-card--normal');

        const badgeModifier = isUrgent ? 'dash-notice-badge--urgent' : (isAlert ? 'dash-notice-badge--alert' : 'dash-notice-badge--normal');

        const badgeText = isUrgent ? '🚨 URGENT' : (isAlert ? '⚠️ STAGE ALERT' : '📢 NOTICE');

        const iconClass = isUrgent ? 'fa-triangle-exclamation' : (isAlert ? 'fa-clock-rotate-left' : 'fa-bullhorn');

        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)

            ? FestDB.getCleanMessage(c.message)

            : String(c.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();



        html += `

            <div class="dash-notice-card ${prioModifier}" onclick="showLeaderFrontNotificationById('${c.id}')" role="button" tabindex="0">

                <div class="dash-notice-icon-box">

                    <i class="fas ${iconClass}"></i>

                </div>

                <div class="dash-notice-content">

                    <div class="dash-notice-meta-top">

                        <span class="dash-notice-badge ${badgeModifier}">${badgeText}</span>

                        <span class="dash-notice-time"><i class="far fa-clock"></i> ${timeStr}</span>

                    </div>

                    <div class="dash-notice-title">${escapeHtml(c.title || 'Official Announcement')}</div>

                    <div class="dash-notice-msg">${escapeHtml(cleanMsg)}</div>

                    <div class="dash-notice-footer">

                        <span class="dash-notice-sender"><i class="fas fa-shield-halved text-blue"></i> ${escapeHtml(c.sender_name || 'Central Admin')}</span>

                        <button type="button" class="dash-notice-read-btn" onclick="event.stopPropagation(); showLeaderFrontNotificationById('${c.id}')">

                            Read Notice <i class="fas fa-arrow-right"></i>

                        </button>

                    </div>

                </div>

            </div>

        `;

    });

    html += '</div>';

    box.innerHTML = html;

}



window.showLeaderFrontNotificationById = function(commId) {

    const comm = (lCommunications || []).find(c => c.id === commId);

    if (comm) showLeaderFrontNotification(comm);

};



function renderEmbeddedNoticesDesk() {

    renderEmbeddedBroadcasts();

    renderEmbeddedChatSpace();

}



window.lBroadcastPriorityFilter = 'all';



window.setLeaderBroadcastFilter = function(filter) {

    window.lBroadcastPriorityFilter = filter;

    ['all', 'urgent', 'alert', 'normal'].forEach(f => {

        const chip = document.getElementById('chip-bcast-' + f);

        if (chip) {

            if (f === filter) {

                chip.classList.add('active');

            } else {

                chip.classList.remove('active');

            }

        }

    });

    renderEmbeddedBroadcasts();

};



window.markAllLeaderBroadcastsRead = async function() {

    const myId = session.teamId || session.teamCode || 'leader';

    const myCode = session.teamCode || '';

    const broadcasts = (lCommunications || []).filter(c => 

        (c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_leaders') &&

        !(c.read_by || []).includes(myId) &&

        !(c.read_by || []).includes(myCode)

    );

    if (broadcasts.length === 0) {

        showToast('All announcements are already marked as read', 'info');

        return;

    }

    for (const comm of broadcasts) {

        comm.read_by = comm.read_by || [];

        if (!comm.read_by.includes(myId)) comm.read_by.push(myId);

        FestDB.markCommunicationRead(comm.id, myId).catch(() => {});

    }

    updateLeaderNotifBadge();

    renderEmbeddedBroadcasts();

    renderLeaderArchiveList();

    showToast(`Marked ${broadcasts.length} announcement(s) as read`, 'success');

};



function renderEmbeddedBroadcasts() {

    const listEl = document.getElementById('embeddedBroadcastList');

    const badge = document.getElementById('broadcastTotalBadge');

    if (!listEl) return;



    const myId = session.teamId || '';

    const myCode = session.teamCode || '';

    const activeFilter = window.lBroadcastPriorityFilter || 'all';



    let broadcasts = (lCommunications || []).filter(c => 

        c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_leaders'

    );



    // Apply priority filter

    if (activeFilter === 'urgent') {

        broadcasts = broadcasts.filter(c => c.priority === 'urgent');

    } else if (activeFilter === 'alert') {

        broadcasts = broadcasts.filter(c => c.priority === 'alert');

    } else if (activeFilter === 'normal') {

        broadcasts = broadcasts.filter(c => !c.priority || c.priority === 'normal');

    }



    // Sort by priority rank (urgent pinned first), then newest first

    const getPrioScore = (p) => p === 'urgent' ? 3 : (p === 'alert' ? 2 : 1);

    broadcasts.sort((a, b) => {

        const scoreDiff = getPrioScore(b.priority) - getPrioScore(a.priority);

        if (scoreDiff !== 0) return scoreDiff;

        return new Date(b.created_at || 0) - new Date(a.created_at || 0);

    });



    if (badge) badge.innerText = broadcasts.length;



    if (broadcasts.length === 0) {

        listEl.innerHTML = `

            <div style="text-align: center; padding: 60px 16px; color: var(--text-2);">

                <div style="width: 52px; height: 52px; border-radius: 50%; background: var(--blue-soft); color: var(--blue); display: flex; align-items: center; justify-content: center; margin: 0 auto 12px auto; font-size: 20px;">

                    <i class="fas fa-bullhorn"></i>

                </div>

                <div class="font-700 fs-14 text-0 mb-1">No Broadcast Announcements</div>

                <div class="fs-12 text-muted" style="max-width: 320px; margin: 0 auto;">Official stage calls, delays, emergency announcements and jury instructions will appear here in real-time.</div>

            </div>

        `;

        return;

    }



    let html = '';

    broadcasts.forEach(c => {

        const isUrgent = c.priority === 'urgent';

        const isAlert = c.priority === 'alert';

        const isRead = (c.read_by || []).includes(myId) || (c.read_by || []).includes(myCode);



        const cardModifier = isUrgent ? 'bcast-feed-card--urgent' : (isAlert ? 'bcast-feed-card--alert' : 'bcast-feed-card--normal');

        const pillModifier = isUrgent ? 'bcast-feed-pill--urgent' : (isAlert ? 'bcast-feed-pill--alert' : 'bcast-feed-pill--normal');

        const pillLabel = isUrgent ? 'Urgent Alert' : (isAlert ? 'Attention / Delay' : 'Official Notice');

        const timeStr = c.created_at ? new Date(c.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent';

        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)

            ? FestDB.getCleanMessage(c.message)

            : String(c.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();

        const timerInfo = (typeof FestDB !== 'undefined' && FestDB.getCommTimerInfo) ? FestDB.getCommTimerInfo(c) : null;

        const timerBadge = (timerInfo && timerInfo.minutes > 0)

            ? `<span class="badge badge-amber fs-10" style="padding: 2px 8px; border-radius: 99px; font-weight: 700; display: inline-flex; align-items: center; gap: 4px;"><i class="fas fa-stopwatch"></i> ${timerInfo.minutes}m Timer</span>`

            : '';



        html += `

            <div class="bcast-feed-card ${cardModifier} ${!isRead ? 'bcast-feed-card--unread' : ''}" onclick="showLeaderFrontNotificationById('${c.id}')" role="button" tabindex="0">

                <div class="bcast-feed-header">

                    <div class="flex items-c gap-2 flex-wrap">

                        <span class="bcast-feed-pill ${pillModifier}">

                            <span class="pulse-dot"></span>

                            ${pillLabel}

                        </span>

                        ${timerBadge}

                        ${!isRead ? '<span class="badge badge-red fs-10" style="padding: 2px 7px; font-weight: 800; border-radius: 99px; letter-spacing: 0.5px;">NEW</span>' : ''}

                    </div>

                    <span class="bcast-feed-time"><i class="far fa-clock"></i> ${timeStr}</span>

                </div>

                <div class="bcast-feed-title">${escapeHtml(c.title || 'Festival Announcement')}</div>

                <div class="bcast-feed-message">${escapeHtml(cleanMsg)}</div>

                <div class="bcast-feed-footer">

                    <span class="bcast-feed-sender"><i class="fas fa-shield-halved text-blue"></i> From: <b>${escapeHtml(c.sender_name || 'Central Admin')}</b></span>

                    <button type="button" class="bcast-feed-action" onclick="event.stopPropagation(); showLeaderFrontNotificationById('${c.id}')">

                        View Details <i class="fas fa-arrow-right"></i>

                    </button>

                </div>

            </div>

        `;

    });

    listEl.innerHTML = html;

}



function renderEmbeddedChatSpace() {

    const container = document.getElementById('embeddedChatThreadBody');

    if (!container) return;



    const myId = session.teamId;

    const myCode = session.teamCode;



    const chatMsgs = (lCommunications || []).filter(c => 

        (c.recipient_type === 'direct_leader' && (c.recipient_id === myId || c.recipient_id === myCode)) ||

        (c.sender_role === 'leader' && c.sender_id === myId)

    ).sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));



    if (chatMsgs.length === 0) {

        container.innerHTML = `

            <div style="text-align: center; padding: 70px 16px; color: var(--text-2);">

                <div style="width: 52px; height: 52px; border-radius: 50%; background: var(--blue-soft); color: var(--blue); display: flex; align-items: center; justify-content: center; margin: 0 auto 12px auto; font-size: 20px;">

                    <i class="fas fa-comments"></i>

                </div>

                <div class="font-700 fs-14 text-0 mb-1">Live Control Desk Hotline</div>

                <div class="fs-12 text-muted" style="max-width: 320px; margin: 0 auto;">Need stage assistance or schedule clarification? Send a direct message to Central Admin below.</div>

            </div>

        `;

        return;

    }



    let html = '<div class="chat-desk-thread">';

    chatMsgs.forEach(m => {

        const isMe = m.sender_role === 'leader';

        const timeStr = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Now';

        const senderLabel = isMe ? 'You' : escapeHtml(m.sender_name || 'Central Admin');

        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)

            ? FestDB.getCleanMessage(m.message)

            : String(m.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();



        html += `

            <div class="chat-bubble-row ${isMe ? 'chat-bubble-row--self' : 'chat-bubble-row--desk'}">

                <div class="chat-bubble-avatar">

                    <i class="fas ${isMe ? 'fa-user' : 'fa-shield-halved'}"></i>

                </div>

                <div class="chat-bubble-main">

                    <div class="chat-bubble">

                        ${escapeHtml(cleanMsg)}

                    </div>

                    <div class="chat-bubble-meta">

                        <span>${senderLabel}</span>

                        <span>&bull;</span>

                        <span>${timeStr}</span>

                        ${isMe ? '<i class="fas fa-check-double text-blue ml-1" title="Delivered"></i>' : ''}

                    </div>

                </div>

            </div>

        `;

    });

    html += '</div>';



    container.innerHTML = html;

    container.scrollTop = container.scrollHeight;

}



window.fillChatPrompt = function(promptText) {

    const input = document.getElementById('embeddedChatInput');

    if (input) {

        input.value = promptText;

        input.focus();

    }

};



window.sendEmbeddedChatMessage = async function() {

    const input = document.getElementById('embeddedChatInput');

    const sendBtn = document.getElementById('btnEmbeddedChatSend');

    const text = (input ? input.value : '').trim();

    if (!text) return;



    if (sendBtn) {

        sendBtn.disabled = true;

        sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    }



    try {

        const teamName = session.teamName || ('Team ' + (session.teamCode || ''));

        const leaderName = session.leaderName ? `${teamName} (${session.leaderName})` : `${teamName} Leader`;

        const newMsg = await FestDB.sendCommunication({

            sender_role: 'leader',

            sender_id: session.teamId || 'tm-a',

            sender_name: leaderName,

            recipient_type: 'direct_leader',

            recipient_id: session.teamId || 'tm-a',

            recipient_name: 'Central Admin',

            title: `Message from ${teamName}`,

            message: text,

            priority: 'normal',

            type: 'chat'

        });



        lCommunications.push(newMsg);

        if (input) input.value = '';

        renderEmbeddedChatSpace();

        renderLeaderChatSpace();

    } catch (err) {

        showToast('Error sending message: ' + err.message, 'error');

    } finally {

        if (sendBtn) {

            sendBtn.disabled = false;

            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';

        }

    }

};



// ==============================================================================

// COMMUNICATIONS, MODALS & NOTIFICATION POPUP HANDLERS

// ==============================================================================



async function loadLeaderCommunications() {

    try {

        if (typeof FestDB === 'undefined' || typeof FestDB.getCommunications !== 'function') return;

        const all = await FestDB.getCommunications();

        lCommunications = (all || []).filter(c => FestDB.isMessageForCurrentSession(c, session));

        updateLeaderNotifBadge();

        renderLeaderArchiveList();

        renderLeaderChatSpace();

        renderEmbeddedNoticesDesk();

        renderDashboardRecentNotices();



        // Check if there is an unread admin notification that hasn't been shown yet

        const unreadAdminMsgs = lCommunications.filter(c => 

            c.sender_role === 'admin' && 

            !(c.read_by || []).includes(session.teamId) &&

            !(c.read_by || []).includes(session.teamCode) &&

            !lShownFrontNotifIds.has(c.id)

        );

        if (unreadAdminMsgs.length > 0) {

            const latest = unreadAdminMsgs[unreadAdminMsgs.length - 1];

            showLeaderFrontNotification(latest);

        }

    } catch (err) {

        console.warn('Could not load leader communications:', err);

    }

}

window.loadLeaderCommunications = loadLeaderCommunications;



function handleIncomingLeaderCommunication(comm) {

    if (!FestDB.isMessageForCurrentSession(comm, session)) return;



    // Detect if this message was sent by the leader themselves

    const isSentByMe = comm.sender_role === 'leader' || 

                       (comm.sender_id && (comm.sender_id === session.teamId || comm.sender_id === session.teamCode));



    const existingIdx = (lCommunications || []).findIndex(c => c.id === comm.id);

    if (existingIdx >= 0) {

        lCommunications[existingIdx] = comm;

    } else {

        lCommunications.push(comm);

    }



    updateLeaderNotifBadge();

    renderLeaderArchiveList();

    renderEmbeddedNoticesDesk();

    renderDashboardRecentNotices();



    // Trigger audio chime ONLY if NOT sent by myself!

    if (!isSentByMe && FestDB.playNotificationChime) {

        FestDB.playNotificationChime(comm.priority || 'normal');

    }



    // Trigger native desktop/mobile push alert ONLY if from Admin and NOT sent by myself!

    if (!isSentByMe && comm.sender_role === 'admin') {

        const isBroadcast = comm.recipient_type && comm.recipient_type.startsWith('broadcast');

        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)

            ? FestDB.getCleanMessage(comm.message)

            : String(comm.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();

        triggerNativePush(comm.title || (isBroadcast ? 'Festival Announcement' : 'Message from Central Admin'), {

            body: cleanMsg,

            tag: 'comm-' + comm.id,

            tab: 'notices'

        });

    }



    // Check if chat drawer is currently open

    const chatDrawer = document.getElementById('leaderChatDrawer');

    const isChatOpen = chatDrawer && !chatDrawer.classList.contains('hidden');



    if (comm.recipient_type === 'direct_leader') {

        if (isChatOpen) {

            renderLeaderChatSpace();

            if (comm.sender_role === 'admin') {

                const myActorId = session.teamId || session.teamCode || 'leader';

                FestDB.markCommunicationRead(comm.id, myActorId).catch(() => {});

            }

            return;

        }

    }



    // Show front pop-up card

    if (comm.sender_role === 'admin') {

        showLeaderFrontNotification(comm);

    }

}



function handleLeaderCommunicationReadEvent(data) {

    if (!data || !data.commId) return;

    const found = (lCommunications || []).find(c => c.id === data.commId);

    if (found) {

        found.read_by = data.read_by || [];

        updateLeaderNotifBadge();

        renderLeaderArchiveList();

        renderLeaderChatSpace();

        renderEmbeddedNoticesDesk();

    }

}



async function handleLeaderCommunicationDeletedEvent(data) {

    if (!data || !data.commId) return;

    lCommunications = (lCommunications || []).filter(c => c.id !== data.commId);

    if (lActiveFrontNotif && lActiveFrontNotif.id === data.commId) {

        await dismissLeaderFrontNotification();

    }

    updateLeaderNotifBadge();

    renderLeaderArchiveList();

    renderLeaderChatSpace();

    renderEmbeddedNoticesDesk();

    renderDashboardRecentNotices();

}



let _leaderFrontTimerInterval = null;



function showLeaderFrontNotification(comm) {

    if (!comm) return;

    lActiveFrontNotif = comm;

    lShownFrontNotifIds.add(comm.id);



    const backdrop = document.getElementById('leaderFrontNotifBackdrop');

    const header = document.getElementById('leaderFrontNotifHeader');

    const prioLabel = document.getElementById('leaderFrontNotifPrioLabel');

    const icon = document.getElementById('leaderFrontNotifIcon');

    const titleEl = document.getElementById('leaderFrontNotifTitle');

    const msgEl = document.getElementById('leaderFrontNotifMessage');

    const senderEl = document.getElementById('leaderFrontNotifSender');

    const timeEl = document.getElementById('leaderFrontNotifTime');

    const replyBox = document.getElementById('leaderFrontReplyBox');

    const replyInput = document.getElementById('leaderFrontReplyInput');

    const primaryBtn = document.getElementById('leaderFrontPrimaryBtn');

    const openChatBtn = document.getElementById('leaderFrontOpenChatBtn');



    if (!backdrop) return;



    if (_leaderFrontTimerInterval) {

        clearInterval(_leaderFrontTimerInterval);

        _leaderFrontTimerInterval = null;

    }



    const timerBanner = document.getElementById('leaderFrontTimerBanner');

    const timerDigits = document.getElementById('leaderFrontTimerDigits');

    const timerFill = document.getElementById('leaderFrontTimerFill');

    const timerSubtext = document.getElementById('leaderFrontTimerSubtext');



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

                if (_leaderFrontTimerInterval) {

                    clearInterval(_leaderFrontTimerInterval);

                    _leaderFrontTimerInterval = null;

                }

            }

        };



        updateCountdown();

        _leaderFrontTimerInterval = setInterval(updateCountdown, 1000);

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



window.dismissLeaderFrontNotification = async function() {

    if (_leaderFrontTimerInterval) {

        clearInterval(_leaderFrontTimerInterval);

        _leaderFrontTimerInterval = null;

    }



    const backdrop = document.getElementById('leaderFrontNotifBackdrop');

    if (backdrop) backdrop.classList.add('hidden');



    if (lActiveFrontNotif) {

        const commId = lActiveFrontNotif.id;

        const myActorId = session.teamId || session.teamCode || 'leader';

        try {

            await FestDB.markCommunicationRead(commId, myActorId);

            const found = (lCommunications || []).find(c => c.id === commId);

            if (found) {

                found.read_by = found.read_by || [];

                if (!found.read_by.includes(myActorId)) found.read_by.push(myActorId);

            }

        } catch (e) {

            console.warn('Could not mark communication read:', e);

        }

        lActiveFrontNotif = null;

        updateLeaderNotifBadge();

        renderLeaderArchiveList();

        renderLeaderChatSpace();

        renderEmbeddedNoticesDesk();

    }

};



window.sendLeaderFrontReply = async function() {

    const input = document.getElementById('leaderFrontReplyInput');

    const replyBtn = document.getElementById('leaderFrontReplyBtn');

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

        const teamName = session.teamName || ('Team ' + (session.teamCode || ''));

        const leaderName = session.leaderName ? `${teamName} (${session.leaderName})` : `${teamName} Leader`;

        const newMsg = await FestDB.sendCommunication({

            sender_role: 'leader',

            sender_id: session.teamId || 'tm-a',

            sender_name: leaderName,

            recipient_type: 'direct_leader',

            recipient_id: session.teamId || 'tm-a',

            recipient_name: 'Central Admin',

            title: `Reply from ${teamName}`,

            message: text,

            priority: 'normal',

            type: 'chat',

            reply_to_id: lActiveFrontNotif ? lActiveFrontNotif.id : null

        });



        lCommunications.push(newMsg);

        showToast('Reply dispatched to Central Admin!', 'success');

        if (input) input.value = '';

        await dismissLeaderFrontNotification();

        renderLeaderChatSpace();

        renderEmbeddedChatSpace();

    } catch (err) {

        showToast('Error sending reply: ' + err.message, 'error');

    } finally {

        if (replyBtn) {

            replyBtn.disabled = false;

            replyBtn.innerHTML = '<i class="fas fa-paper-plane"></i> Reply';

        }

    }

};



window.openLeaderChatSpaceFromNotif = function() {

    dismissLeaderFrontNotification();

    openLeaderChatSpace();

};



function updateLeaderNotifBadge() {

    const notifBadge = document.getElementById('leaderNotifBadge');

    const chatBadge = document.getElementById('leaderChatBadge');

    const tabBadge = document.getElementById('tabBadgeNotices');

    const myId = session.teamId;

    const myCode = session.teamCode;



    // 1. Unread broadcasts

    const unreadBroadcasts = (lCommunications || []).filter(c => 

        (c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_leaders') && 

        !(c.read_by || []).includes(myId) &&

        !(c.read_by || []).includes(myCode)

    ).length;



    if (notifBadge) {

        if (unreadBroadcasts > 0) {

            notifBadge.innerText = unreadBroadcasts > 9 ? '9+' : unreadBroadcasts;

            notifBadge.style.display = 'inline-block';

        } else {

            notifBadge.style.display = 'none';

        }

    }



    // 2. Unread direct chats

    const unreadChats = (lCommunications || []).filter(c => 

        c.recipient_type === 'direct_leader' && 

        (c.recipient_id === myId || c.recipient_id === myCode) &&

        c.sender_role === 'admin' &&

        !(c.read_by || []).includes(myId) &&

        !(c.read_by || []).includes(myCode)

    ).length;



    if (chatBadge) {

        if (unreadChats > 0) {

            chatBadge.innerText = unreadChats > 9 ? '9+' : unreadChats;

            chatBadge.style.display = 'inline-block';

        } else {

            chatBadge.style.display = 'none';

        }

    }



    // 3. Tab bar notices badge

    const totalUnread = unreadBroadcasts + unreadChats;

    if (tabBadge) {

        if (totalUnread > 0) {

            tabBadge.innerText = totalUnread > 9 ? '9+' : totalUnread;

            tabBadge.style.display = 'inline-flex';

        } else {

            tabBadge.style.display = 'none';

        }

    }

    if (typeof syncMobileMoreUI === 'function') syncMobileMoreUI();

}



function renderLeaderArchiveList() {

    const listEl = document.getElementById('leaderNotifDrawerList');

    if (!listEl) return;



    const myId = session.teamId;

    const myCode = session.teamCode;



    const broadcasts = (lCommunications || []).filter(c => 

        c.recipient_type === 'broadcast_all' || c.recipient_type === 'broadcast_leaders'

    ).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));



    if (broadcasts.length === 0) {

        listEl.innerHTML = `

            <div style="text-align: center; padding: 40px 16px; color: var(--text-muted);">

                <i class="fas fa-bullhorn text-dim fs-24 mb-2"></i>

                <div class="font-700 fs-13 text-0">No Broadcast Announcements</div>

                <div class="fs-11">Official festival alerts and announcements will be archived here.</div>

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

        const isRead = (c.read_by || []).includes(myId) || (c.read_by || []).includes(myCode);

        const cleanMsg = (typeof FestDB !== 'undefined' && FestDB.getCleanMessage)

            ? FestDB.getCleanMessage(c.message)

            : String(c.message || '').replace(/<!--timer:[\s\S]*?-->/g, '').trim();



        html += `

            <div class="notif-drawer-item ${prioClass}" onclick="handleLeaderDrawerItemClick('${c.id}')">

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



window.openLeaderCommsDrawer = function() {

    const drawer = document.getElementById('leaderNotifArchiveDrawer');

    if (drawer) {

        renderLeaderArchiveList();

        drawer.classList.remove('hidden');

    }

};



window.closeLeaderCommsDrawer = function() {

    const drawer = document.getElementById('leaderNotifArchiveDrawer');

    if (drawer) drawer.classList.add('hidden');

};



window.handleLeaderDrawerItemClick = function(commId) {

    const comm = (lCommunications || []).find(c => c.id === commId);

    if (!comm) return;

    closeLeaderCommsDrawer();

    showLeaderFrontNotification(comm);

};



// ------------------------------------------------------------------------------

// DEDICATED LIVE CHAT SPACE (1-on-1 Quick Drawer)

// ------------------------------------------------------------------------------

function renderLeaderChatSpace() {

    const container = document.getElementById('leaderChatThreadBody');

    if (!container) return;



    const myId = session.teamId;

    const myCode = session.teamCode;



    const chatMsgs = (lCommunications || []).filter(c => 

        (c.recipient_type === 'direct_leader' && (c.recipient_id === myId || c.recipient_id === myCode)) ||

        (c.sender_role === 'leader' && c.sender_id === myId)

    ).sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));



    const seenMsgIds = new Set();

    const uniqueChatMsgs = [];

    chatMsgs.forEach(m => {

        if (!m) return;

        if (m.id && seenMsgIds.has(m.id)) return;

        if (m.id) seenMsgIds.add(m.id);

        uniqueChatMsgs.push(m);

    });



    if (uniqueChatMsgs.length === 0) {

        container.innerHTML = `

            <div class="chat-drawer-empty">

                <i class="fas fa-comments"></i>

                <div class="font-700 fs-14 text-0 mb-1">Team Chat Desk</div>

                <div class="fs-12">Start a private live conversation with Central Admin. Messages update in real-time.</div>

            </div>

        `;

        return;

    }



    let html = '';

    uniqueChatMsgs.forEach(m => {

        const isMe = m.sender_role === 'leader';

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



    container.innerHTML = html;

    container.scrollTop = container.scrollHeight;

}



window.openLeaderChatSpace = async function() {

    const drawer = document.getElementById('leaderChatDrawer');

    if (!drawer) return;



    renderLeaderChatSpace();

    drawer.classList.remove('hidden');



    setTimeout(() => {

        const input = document.getElementById('leaderChatInput');

        if (input) input.focus();

    }, 150);



    const myId = session.teamId;

    const myCode = session.teamCode;

    const unreadChats = (lCommunications || []).filter(c => 

        c.recipient_type === 'direct_leader' && 

        (c.recipient_id === myId || c.recipient_id === myCode) && 

        c.sender_role === 'admin' && 

        !(c.read_by || []).includes(myId) &&

        !(c.read_by || []).includes(myCode)

    );



    for (const c of unreadChats) {

        c.read_by = c.read_by || [];

        if (!c.read_by.includes(myId)) c.read_by.push(myId);

        FestDB.markCommunicationRead(c.id, myId).catch(() => {});

    }



    updateLeaderNotifBadge();

};



window.closeLeaderChatSpace = function() {

    const drawer = document.getElementById('leaderChatDrawer');

    if (drawer) drawer.classList.add('hidden');

};



let _isSendingLeaderMsg = false;

window.handleLeaderChatInputKeyDown = function(e) {

    if (e.key === 'Enter' && !e.shiftKey) {

        e.preventDefault();

        e.stopPropagation();

        if (_isSendingLeaderMsg) return;

        sendLeaderChatMessage();

    }

};



window.sendLeaderChatMessage = async function() {

    if (_isSendingLeaderMsg) return;

    const input = document.getElementById('leaderChatInput');

    const sendBtn = document.getElementById('leaderChatSendBtn');

    const text = (input ? input.value : '').trim();

    if (!text) return;



    _isSendingLeaderMsg = true;

    if (sendBtn) {

        sendBtn.disabled = true;

        sendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';

    }



    try {

        const teamName = session.teamName || ('Team ' + (session.teamCode || ''));

        const leaderName = session.leaderName ? `${teamName} (${session.leaderName})` : `${teamName} Leader`;

        const newMsg = await FestDB.sendCommunication({

            sender_role: 'leader',

            sender_id: session.teamId || 'tm-a',

            sender_name: leaderName,

            recipient_type: 'direct_leader',

            recipient_id: session.teamId || 'tm-a',

            recipient_name: 'Central Admin',

            title: `Message from ${teamName}`,

            message: text,

            priority: 'normal',

            type: 'chat'

        });



        lCommunications.push(newMsg);

        if (input) input.value = '';

        renderLeaderChatSpace();

        renderEmbeddedChatSpace();

    } catch (err) {

        showToast('Error sending chat message: ' + err.message, 'error');

    } finally {

        _isSendingLeaderMsg = false;

        if (sendBtn) {

            sendBtn.disabled = false;

            sendBtn.innerHTML = '<i class="fas fa-paper-plane"></i>';

        }

    }

};



// ==============================================================================

// 4-TEAM CHAMPIONSHIP RACE & PERFORMANCE GRAPH ENGINE

// ==============================================================================



const ARENA_TEAM_COLORS = {

    'A': '#38bdf8', // Cyber Sky Blue

    'B': '#34d399', // Emerald Neon

    'C': '#c084fc', // Royal Violet

    'D': '#fbbf24'  // Radiant Amber Gold

};



let _lastLeaderGraphSnapshot = null;



function handleLeaderGraphUpdatedRealtime(data) {

    _lastLeaderGraphSnapshot = data;

    const title = (data && data.title) ? data.title : 'Championship Standings';



    if (data && data.isSuspense) {

        showToast(`Central Admin activated Suspense Mode for ${title}`, 'warning');

    } else {

        showToast(`Central Admin updated and published ${title}!`, 'success');

    }



    // Flash LIVE badge on Tab Navigation

    const tabBadge = document.getElementById('tabBadgeGraph');

    if (tabBadge) {

        if (currentActiveTab !== 'graph') {

            tabBadge.style.display = 'inline-flex';

            tabBadge.classList.add('pulse');

        } else {

            tabBadge.style.display = 'none';

        }

    }



    // Update topbar & KPI points

    const statPts = document.getElementById('statTeamTotalPoints');
    const tabBarPts = document.getElementById('tabBarTeamPoints');
    const topbarBadge = document.getElementById('topbarPointsBadge');

    if (data && data.isSuspense) {
        if (statPts) statPts.innerText = 'Suspense';
        if (tabBarPts) tabBarPts.innerText = 'Suspense';
        if (topbarBadge) topbarBadge.style.display = 'none';
    } else if (data && Array.isArray(data.teams)) {
        const snapTeam = data.teams.find(t => t.id === session?.teamId || (t.code && (session?.teamCode || '').toUpperCase() === t.code.toUpperCase()));
        const snapPts = snapTeam ? (snapTeam.formattedTotal || snapTeam.total || '0') : '0';
        if (statPts) statPts.innerText = `${snapPts} pts`;
        if (tabBarPts) tabBarPts.innerText = `${snapPts} pts`;
        if (topbarBadge) topbarBadge.style.display = '';
    }

    if (typeof renderLeaderResultsPage === 'function') {

        renderLeaderResultsPage();

    }

    if (typeof syncMobileMoreUI === 'function') syncMobileMoreUI();



    // If currently on graph tab, play reveal animation immediately

    if (currentActiveTab === 'graph') {

        renderLeaderPerformanceGraph(true);

    } else {

        renderLeaderPerformanceGraph(false);

    }

}



async function renderLeaderPerformanceGraph(animate = false) {

    const suspenseScreen = document.getElementById('arenaSuspenseScreen');

    const activeGraph = document.getElementById('arenaActiveGraph');

    const headerLiveStatus = document.getElementById('arenaHeaderLiveStatus');

    const roundPill = document.getElementById('arenaRoundPill');

    const releaseSubtitle = document.getElementById('arenaReleaseSubtitle');

    const lastPublishedTime = document.getElementById('arenaLastPublishedTimestamp');

    const eventsTallyText = document.getElementById('arenaEventsTallyText');



    let graphData = null;

    try {

        graphData = await FestDB.getPublishedLeaderGraph();

        _lastLeaderGraphSnapshot = graphData;

    } catch (err) {

        console.warn('Could not load published leader graph:', err);

        graphData = _lastLeaderGraphSnapshot;

    }



    const sessionTeamId = session ? (session.teamId || 'tm-a') : 'tm-a';



    // Normalize team data objects

    function normalizeTeam(t) {

        const total = t.total !== undefined ? Number(t.total) : (t.totalPoints !== undefined ? Number(t.totalPoints) : 0);

        const gold = t.goldCount !== undefined ? t.goldCount : (t.wins ? (t.wins.first || 0) : (t.firstCount || 0));

        const silver = t.silverCount !== undefined ? t.silverCount : (t.wins ? (t.wins.second || 0) : (t.secondCount || 0));

        const bronze = t.bronzeCount !== undefined ? t.bronzeCount : (t.wins ? (t.wins.third || 0) : (t.thirdCount || 0));

        return {

            ...t,

            totalPoints: total,

            total: total,

            goldCount: gold,

            silverCount: silver,

            bronzeCount: bronze,

            eventPoints: t.eventPoints !== undefined ? t.eventPoints : total,

            disciplinePoints: t.disciplinePoints || 0

        };

    }



    // Update Dashboard Teaser Card regardless of which tab is active

    updateDashboardArenaTeaser(graphData, sessionTeamId);



    // If no graph has ever been published or Admin has enabled Suspense Mode:

    if (!graphData || graphData.isSuspense === true) {

        if (suspenseScreen) suspenseScreen.classList.remove('hidden');

        if (activeGraph) activeGraph.classList.add('hidden');



        if (headerLiveStatus) {

            headerLiveStatus.innerText = graphData ? 'CHAMPIONSHIP RACE IN SUSPENSE' : 'WAITING FOR ADMIN RELEASE';

        }

        if (roundPill) {

            const titleText = graphData ? (graphData.roundTitle || graphData.title || 'SUSPENSE MODE') : 'STANDINGS LOCKED';

            roundPill.innerText = titleText.toUpperCase();

            roundPill.style.background = 'rgba(245, 158, 11, 0.18)';

            roundPill.style.color = '#fbbf24';

        }

        if (releaseSubtitle) {

            releaseSubtitle.innerHTML = 'Official standings are currently held in suspense by Central Admin &bull; Stay tuned for release';

        }

        return;

    }



    // ACTIVE STATE: Standings are released and visible

    if (suspenseScreen) suspenseScreen.classList.add('hidden');

    if (activeGraph) activeGraph.classList.remove('hidden');



    const rawTeams = Array.isArray(graphData.teams) ? graphData.teams : [];

    const normalizedTeams = rawTeams.map(normalizeTeam);

    const sortedTeams = [...normalizedTeams].sort((a, b) => (a.rank || 99) - (b.rank || 99));

    const leaderTeam = sortedTeams[0] || null;



    const roundTitle = graphData.roundTitle || graphData.title || `ROUND ${graphData.round || 1}`;

    const publishedTime = graphData.publishedAt || graphData.updatedAt;

    const eventsCount = graphData.publishedProgramsCount !== undefined ? graphData.publishedProgramsCount : (graphData.eventsCount || 0);



    if (headerLiveStatus) {

        headerLiveStatus.innerText = 'OFFICIAL FESTIVAL STANDINGS';

    }

    if (roundPill) {

        roundPill.innerText = roundTitle.toUpperCase();

        roundPill.style.background = 'rgba(59, 130, 246, 0.18)';

        roundPill.style.color = '#38bdf8';

    }

    if (releaseSubtitle) {

        releaseSubtitle.innerHTML = `Official standings based on <b>${eventsCount}</b> published event(s) &bull; Released by Central Admin`;

    }

    if (lastPublishedTime) {

        const timeStr = publishedTime ? new Date(publishedTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live';

        lastPublishedTime.innerText = `Released at ${timeStr}`;

    }

    if (eventsTallyText) {

        eventsTallyText.innerText = `4 Teams competing across ${eventsCount} published events`;

    }



    // 1. Render Leader Banner

    renderArenaLeaderBanner(leaderTeam, sortedTeams, graphData, sessionTeamId);



    // 2. Render 4-Team Animated Race Tracks

    renderArenaRaceTracks(sortedTeams, animate, sessionTeamId);



    // 3. Render Multi-Round Trajectory Chart

    renderArenaTrajectorySvg(graphData.history || [], sortedTeams);



    // 4. Render Breakdown Table

    renderArenaBreakdownTable(sortedTeams, sessionTeamId);

}



function renderArenaLeaderBanner(leader, teams, graphData, sessionTeamId) {

    const banner = document.getElementById('arenaLeaderBanner');

    if (!banner) return;



    if (!leader) {

        banner.innerHTML = `

            <div class="arena-leader-info">

                <div class="arena-leader-label"><i class="fas fa-flag mr-1"></i> Standings Pending</div>

                <div class="arena-leader-name">Awaiting Official Results</div>

            </div>`;

        return;

    }



    const myTeam = teams.find(t => t.id === sessionTeamId || ((t.code || '').toUpperCase() === (session.teamCode || '').toUpperCase()));

    const myPts = myTeam ? (Number(myTeam.totalPoints) || 0) : 0;

    const leaderPts = Number(leader.totalPoints) || 0;

    const isMyTeamLeader = (leader.id === sessionTeamId || ((leader.code || '').toUpperCase() === (session.teamCode || '').toUpperCase()));

    const gap = leaderPts - myPts;



    let leadBadgeHtml = '';

    if (isMyTeamLeader) {

        leadBadgeHtml = `<div class="badge badge-green font-800 fs-12 px-3 py-1" style="box-shadow: 0 0 12px rgba(16,185,129,0.3);"><i class="fas fa-crown mr-1"></i> YOUR TEAM IS IN 1ST PLACE! 🌟</div>`;

    } else {

        const gapText = gap > 0 ? `${gap.toFixed(1)} pts behind 1st place` : 'Tied for 1st place';

        leadBadgeHtml = `<div class="fs-12 text-muted">Your Team: <b class="text-0">${myPts.toFixed(1)} pts</b> <span class="text-amber">(${gapText})</span></div>`;

    }



    const leaderPtsDisplay = (typeof RulesEngine !== 'undefined') ? RulesEngine.formatPointNumber(leaderPts) : leaderPts.toFixed(1);



    banner.innerHTML = `

        <div class="arena-leader-info">

            <div class="arena-leader-label">

                <i class="fas fa-trophy mr-1"></i> CURRENT FESTIVAL PACESETTER &bull; ${escapeHtml((graphData.title || 'ROUND 1').toUpperCase())}

            </div>

            <div class="arena-leader-name">${escapeHtml(leader.name || 'Team ' + leader.code)}</div>

            ${leadBadgeHtml}

        </div>

        <div class="arena-leader-score">

            <span class="arena-leader-pts">${leaderPtsDisplay}</span>

            <span class="fs-14 font-800 text-amber" style="letter-spacing: 0.5px;">PTS</span>

        </div>

    `;

}



function renderArenaRaceTracks(teams, animate, sessionTeamId) {

    const container = document.getElementById('arenaRaceTracksContainer');

    if (!container) return;



    if (!teams || teams.length === 0) {

        container.innerHTML = `<div class="text-center text-muted p-4 fs-13">No team standings published yet.</div>`;

        return;

    }



    const sorted = [...teams].sort((a, b) => (a.rank || 99) - (b.rank || 99));

    const maxScore = Math.max(...sorted.map(t => Number(t.totalPoints) || 0), 10);



    let html = '';

    sorted.forEach((team) => {

        const code = (team.code || 'A').toUpperCase();

        const codeClass = code.toLowerCase();

        const pts = Number(team.totalPoints) || 0;

        const ptsFormatted = (typeof RulesEngine !== 'undefined') ? RulesEngine.formatPointNumber(pts) : pts.toFixed(1);

        const isMyTeam = (team.id === sessionTeamId || code === (session.teamCode || '').toUpperCase());

        const pct = Math.min(100, Math.max(6, Math.round((pts / (maxScore * 1.06)) * 100)));



        let rankBadgeClass = 'race-rank-4';

        if (team.rank === 1) rankBadgeClass = 'race-rank-1';

        else if (team.rank === 2) rankBadgeClass = 'race-rank-2';

        else if (team.rank === 3) rankBadgeClass = 'race-rank-3';



        html += `

        <div class="race-track-item ${isMyTeam ? 'race-track-my-team' : ''}" style="${isMyTeam ? 'background: rgba(59, 130, 246, 0.05); border: 1.5px solid rgba(59, 130, 246, 0.35); border-radius: 14px; padding: 12px 14px;' : 'padding: 6px 0;'}">

            <div class="race-track-header">

                <div class="race-track-team">

                    <span class="race-rank-pill ${rankBadgeClass}">${team.rank === 1 ? '1' : team.rank === 2 ? '2' : team.rank === 3 ? '3' : '4'}</span>

                    <div>

                        <span class="race-team-title">${escapeHtml(team.name || 'Team ' + code)}</span>

                        ${isMyTeam ? '<span class="badge badge-blue ml-2 fs-10 font-800" style="padding: 2px 8px; vertical-align: middle;">YOUR TEAM</span>' : ''}

                    </div>

                </div>

                <div class="race-track-score-wrap">

                    <span class="race-track-score arena-odometer" data-target="${pts}">${animate ? '0.0' : ptsFormatted}</span>

                    <span class="fs-12 font-700 text-muted">pts</span>

                </div>

            </div>

            <div class="race-bar-track">

                <div class="race-bar-fill theme-team-${codeClass}" data-width="${pct}%" style="width: ${animate ? '0%' : pct + '%'};">

                    <div class="race-bar-sparkle"></div>

                </div>

            </div>

            <div class="flex between items-c fs-11 text-muted mt-1 px-1">

                <span>

                    🥇 <b class="text-0">${team.goldCount || 0}</b> &bull; 

                    🥈 <b class="text-0">${team.silverCount || 0}</b> &bull; 

                    🥉 <b class="text-0">${team.bronzeCount || 0}</b>

                </span>

                <span>

                    Events: <b>${team.eventPoints !== undefined ? team.eventPoints : pts}</b>

                    ${team.disciplinePoints ? ` | Disc: <b style="color: ${team.disciplinePoints < 0 ? '#ef4444' : '#10b981'};">${team.disciplinePoints > 0 ? '+' : ''}${team.disciplinePoints}</b>` : ''}

                </span>

            </div>

        </div>`;

    });



    container.innerHTML = html;



    if (animate) {

        container.querySelectorAll('.arena-odometer').forEach(el => {

            const target = parseFloat(el.dataset.target) || 0;

            animateOdometer(el, 0, target, 1300);

        });

        setTimeout(() => {

            container.querySelectorAll('.race-bar-fill').forEach(bar => {

                bar.style.width = bar.dataset.width || '0%';

            });

        }, 60);

    }

}



function animateOdometer(el, startVal, targetVal, duration = 1200) {

    const startTime = performance.now();

    function step(currentTime) {

        const elapsed = currentTime - startTime;

        const progress = Math.min(elapsed / duration, 1);

        // Exponential ease-out

        const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);

        const currentVal = startVal + (targetVal - startVal) * ease;

        el.innerText = currentVal.toFixed(1);

        if (progress < 1) {

            requestAnimationFrame(step);

        } else {

            el.innerText = (typeof RulesEngine !== 'undefined') ? RulesEngine.formatPointNumber(targetVal) : targetVal.toFixed(1);

        }

    }

    requestAnimationFrame(step);

}



function renderArenaTrajectorySvg(history, teams) {

    const wrapper = document.getElementById('arenaSvgChartWrapper');

    const legend = document.getElementById('arenaChartLegend');

    if (!wrapper) return;



    if (legend) {

        legend.innerHTML = `

            <span class="fs-12 font-700 mr-2" style="color: #38bdf8;"><i class="fas fa-circle fs-10 mr-1"></i> Team A</span>

            <span class="fs-12 font-700 mr-2" style="color: #34d399;"><i class="fas fa-circle fs-10 mr-1"></i> Team B</span>

            <span class="fs-12 font-700 mr-2" style="color: #c084fc;"><i class="fas fa-circle fs-10 mr-1"></i> Team C</span>

            <span class="fs-12 font-700" style="color: #fbbf24;"><i class="fas fa-circle fs-10 mr-1"></i> Team D</span>

        `;

    }



    // CASE 1: Multi-round history exists (2+ rounds published)

    if (Array.isArray(history) && history.length >= 2) {

        const svgW = 760;

        const svgH = 260;

        const padLeft = 60;

        const padRight = 65;

        const padTop = 30;

        const padBottom = 45;

        const plotW = svgW - padLeft - padRight;

        const plotH = svgH - padTop - padBottom;



        let maxScore = 10;

        history.forEach(h => {

            if (h.scores) {

                Object.values(h.scores).forEach(s => {

                    const num = Number(s) || 0;

                    if (num > maxScore) maxScore = num;

                });

            }

        });

        const step = maxScore > 200 ? 50 : (maxScore > 80 ? 25 : 10);

        const yMax = Math.ceil((maxScore * 1.05) / step) * step || 100;



        // Horizontal Grid Lines

        const gridRows = 4;

        let gridSvg = '';

        for (let i = 0; i <= gridRows; i++) {

            const val = Math.round((yMax / gridRows) * i);

            const y = padTop + plotH - (i / gridRows) * plotH;

            gridSvg += `

                <line x1="${padLeft}" y1="${y}" x2="${svgW - padRight}" y2="${y}" stroke="rgba(255,255,255,0.07)" stroke-dasharray="4,4" />

                <text x="${padLeft - 10}" y="${y + 4}" text-anchor="end" fill="#94a3b8" font-size="10" font-family="monospace">${val}</text>

            `;

        }



        // X Axis Rounds

        const numRounds = history.length;

        const roundCoords = [];

        let xLabelsSvg = '';

        history.forEach((h, idx) => {

            const x = padLeft + (idx / (numRounds - 1)) * plotW;

            roundCoords.push(x);

            const rTitle = h.title || `R${h.round || (idx + 1)}`;

            const rTime = h.publishedAt ? new Date(h.publishedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

            xLabelsSvg += `

                <line x1="${x}" y1="${padTop}" x2="${x}" y2="${padTop + plotH}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="2,2" />

                <text x="${x}" y="${padTop + plotH + 18}" text-anchor="middle" fill="#cbd5e1" font-weight="700" font-size="11">${escapeHtml(rTitle)}</text>

                ${rTime ? `<text x="${x}" y="${padTop + plotH + 32}" text-anchor="middle" fill="#64748b" font-size="9.5">${rTime}</text>` : ''}

            `;

        });



        // Team Trajectories

        const TEAM_CODES = ['A', 'B', 'C', 'D'];

        let pathsSvg = '';

        TEAM_CODES.forEach(code => {

            const color = ARENA_TEAM_COLORS[code] || '#38bdf8';

            const points = [];

            history.forEach((h, idx) => {

                const x = roundCoords[idx];

                const s = Number(h.scores ? h.scores[code] : 0) || 0;

                const y = padTop + plotH - (s / yMax) * plotH;

                points.push({ x, y, score: s, title: h.title || `Round ${idx + 1}` });

            });



            if (points.length < 2) return;



            let d = `M ${points[0].x},${points[0].y}`;

            for (let p = 1; p < points.length; p++) {

                d += ` L ${points[p].x},${points[p].y}`;

            }



            // Glow underlayer

            pathsSvg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="7" opacity="0.22" stroke-linecap="round" stroke-linejoin="round" />`;

            // Main sharp line

            pathsSvg += `<path d="${d}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />`;



            // Point circles & Last badge

            points.forEach((pt, idx) => {

                const isLast = (idx === points.length - 1);

                pathsSvg += `

                    <circle cx="${pt.x}" cy="${pt.y}" r="${isLast ? 6 : 4.5}" fill="${color}" stroke="#0f172a" stroke-width="2.5">

                        <title>Team ${code}: ${pt.score} pts (${pt.title})</title>

                    </circle>

                `;

                if (isLast) {

                    pathsSvg += `<text x="${pt.x + 8}" y="${pt.y + 4}" font-size="11" font-weight="800" fill="${color}">T-${code} (${pt.score})</text>`;

                }

            });

        });



        wrapper.innerHTML = `

            <svg class="arena-svg-chart" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet">

                ${gridSvg}

                ${xLabelsSvg}

                ${pathsSvg}

            </svg>

        `;

        return;

    }



    // CASE 2: Single-round baseline or initial snapshot

    const svgW = 760;

    const svgH = 220;

    const maxScore = Math.max(...teams.map(t => Number(t.totalPoints) || 0), 10);

    const colWidth = 120;

    const spacing = 45;

    const startX = (svgW - (4 * colWidth + 3 * spacing)) / 2;



    let colsSvg = '';

    ['A', 'B', 'C', 'D'].forEach((code, idx) => {

        const team = teams.find(t => (t.code || '').toUpperCase() === code) || { totalPoints: 0, rank: 4 };

        const color = ARENA_TEAM_COLORS[code];

        const pts = Number(team.totalPoints) || 0;

        const x = startX + idx * (colWidth + spacing);

        const barH = Math.max(12, Math.round((pts / (maxScore * 1.1)) * 110));

        const y = 160 - barH;



        colsSvg += `

            <g>

                <rect x="${x}" y="35" width="${colWidth}" height="135" rx="10" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.06)" />

                <rect x="${x + 12}" y="${y}" width="${colWidth - 24}" height="${barH}" rx="6" fill="${color}" opacity="0.85">

                    <animate attributeName="height" from="0" to="${barH}" dur="1s" fill="freeze" />

                    <animate attributeName="y" from="160" to="${y}" dur="1s" fill="freeze" />

                </rect>

                <text x="${x + colWidth / 2}" y="${y - 8}" text-anchor="middle" fill="${color}" font-weight="900" font-size="13" font-family="monospace">${pts.toFixed(1)}</text>

                <text x="${x + colWidth / 2}" y="190" text-anchor="middle" fill="#fff" font-weight="800" font-size="12">Team ${code}</text>

                <text x="${x + colWidth / 2}" y="206" text-anchor="middle" fill="#94a3b8" font-size="10">Rank #${team.rank || (idx + 1)}</text>

            </g>

        `;

    });



    wrapper.innerHTML = `

        <svg class="arena-svg-chart" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="xMidYMid meet">

            <text x="${svgW / 2}" y="22" text-anchor="middle" fill="#94a3b8" font-size="11" font-weight="600">Round 1 Baseline Standing &bull; Subsequent published rounds will trace progression trajectories</text>

            ${colsSvg}

        </svg>

    `;

}



function renderArenaBreakdownTable(teams, sessionTeamId) {

    const tbody = document.getElementById('arenaBreakdownTableBody');

    if (!tbody) return;



    if (!teams || teams.length === 0) {

        tbody.innerHTML = `<tr><td colspan="8" class="text-center text-muted p-3">No standings data available</td></tr>`;

        return;

    }



    const sorted = [...teams].sort((a, b) => (a.rank || 99) - (b.rank || 99));

    let html = '';

    sorted.forEach(t => {

        const code = (t.code || 'A').toUpperCase();

        const isMyTeam = (t.id === sessionTeamId || code === (session.teamCode || '').toUpperCase());

        const pts = Number(t.totalPoints) || 0;

        const ptsFormatted = (typeof RulesEngine !== 'undefined') ? RulesEngine.formatPointNumber(pts) : pts.toFixed(1);

        const disc = Number(t.disciplinePoints) || 0;

        const discFormatted = disc > 0 ? `+${disc}` : `${disc}`;



        let rankBadge = `${t.rank || 4}th`;

        if (t.rank === 1) rankBadge = '<span class="badge badge-amber font-800 fs-11">🥇 1st</span>';

        else if (t.rank === 2) rankBadge = '<span class="badge badge-outline font-800 fs-11">🥈 2nd</span>';

        else if (t.rank === 3) rankBadge = '<span class="badge badge-outline font-800 fs-11">🥉 3rd</span>';



        html += `

        <tr style="${isMyTeam ? 'background: rgba(59, 130, 246, 0.08); font-weight: 700;' : ''}">

            <td style="text-align: center;">${rankBadge}</td>

            <td>

                <span class="font-800">${escapeHtml(t.name || 'Team ' + code)}</span>

                ${isMyTeam ? '<span class="badge badge-blue ml-2 fs-10">You</span>' : ''}

            </td>

            <td style="text-align: center; color: #fbbf24; font-weight: 700;">${t.goldCount || 0}</td>

            <td style="text-align: center; color: #94a3b8; font-weight: 700;">${t.silverCount || 0}</td>

            <td style="text-align: center; color: #d97706; font-weight: 700;">${t.bronzeCount || 0}</td>

            <td style="text-align: right; font-family: var(--font-mono);">${t.eventPoints !== undefined ? t.eventPoints : pts}</td>

            <td style="text-align: right; font-family: var(--font-mono); color: ${disc < 0 ? '#ef4444' : '#10b981'};">${discFormatted}</td>

            <td style="text-align: right; font-family: var(--font-mono); font-weight: 900; font-size: 14px; color: var(--text-0);">${ptsFormatted}</td>

        </tr>`;

    });



    tbody.innerHTML = html;

}



function updateDashboardArenaTeaser(graphData, sessionTeamId) {

    const card = document.getElementById('dashLeaderGraphCard');

    const headerTitle = document.getElementById('dashGraphHeaderTitle');

    const statusBadge = document.getElementById('dashGraphStatusBadge');

    const statusText = document.getElementById('dashGraphStatusText');

    const subText = document.getElementById('dashGraphSubText');

    const timeVal = document.getElementById('dashGraphLastUpdatedTime');

    const roundInfo = document.getElementById('dashGraphRoundInfo');

    const bodyEl = document.getElementById('dashGraphBody');

    const footerNote = document.getElementById('dashGraphFooterNote');



    // Also support legacy teaser elements if present

    const legacySub = document.getElementById('dashArenaTeaserSub');

    const legacyMiniBars = document.getElementById('dashArenaMiniBars');



    if (!card && !bodyEl) return;



    // Helper: Format friendly timestamp

    function formatUpdateTime(isoDate) {

        if (!isoDate) return 'Just now';

        try {

            const d = new Date(isoDate);

            if (isNaN(d.getTime())) return 'Just now';

            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        } catch (e) {

            return 'Just now';

        }

    }



    // STATE 1: No graph published yet

    if (!graphData) {

        if (statusBadge) {

            statusBadge.className = 'dash-standings-badge awaiting-mode';

        }

        if (statusText) statusText.innerText = 'Awaiting';

        if (roundInfo) roundInfo.innerText = 'No published rounds yet';

        if (timeVal) timeVal.innerText = 'Pending Admin Release';

        if (footerNote) footerNote.innerText = 'Standings will appear once initial scores are released.';



        if (bodyEl) {

            bodyEl.innerHTML = `

                <div class="standings-empty-state">

                    <div class="standings-empty-icon awaiting">

                        <i class="fas fa-flag-checkered"></i>

                    </div>

                    <div class="standings-empty-title">Awaiting Round 1 Results</div>

                    <div class="standings-empty-desc">

                        Official championship standings will appear here automatically once broadcast by Central Admin.

                    </div>

                </div>

            `;

        }



        if (legacySub) legacySub.innerHTML = 'Standings awaiting release by Central Admin';

        if (legacyMiniBars) {

            legacyMiniBars.innerHTML = `

                <div class="arena-mini-bar theme-team-a" style="height: 12px; opacity: 0.3;"></div>

                <div class="arena-mini-bar theme-team-b" style="height: 12px; opacity: 0.3;"></div>

                <div class="arena-mini-bar theme-team-c" style="height: 12px; opacity: 0.3;"></div>

                <div class="arena-mini-bar theme-team-d" style="height: 12px; opacity: 0.3;"></div>

            `;

        }

        return;

    }



    const pubTimeStr = formatUpdateTime(graphData.publishedAt || graphData.updatedAt);

    const roundTitle = graphData.roundTitle || graphData.title || `Round ${graphData.round || 1}`;

    const eventsCount = graphData.publishedProgramsCount !== undefined ? graphData.publishedProgramsCount : (graphData.eventsCount || 0);



    // STATE 2: Suspense Mode Active

    if (graphData.isSuspense === true) {

        if (statusBadge) {

            statusBadge.className = 'dash-standings-badge suspense-mode';

        }

        if (statusText) statusText.innerText = 'Suspense';

        if (roundInfo) {
            const cleanRound = roundTitle.replace(/standings/i, '').replace(/-\s*\d{1,2}:\d{2}\s*(?:am|pm)?/i, '').trim();
            roundInfo.innerText = cleanRound || roundTitle;
        }

        if (timeVal) {
            timeVal.innerText = 'Standings Locked';
            const sepEl = timeVal.previousElementSibling;
            if (sepEl && sepEl.classList.contains('dash-standings-sub-sep')) sepEl.style.display = '';
        }

        if (footerNote) footerNote.innerText = 'Standings currently locked behind the suspense curtain by Central Admin.';

        if (bodyEl) {
            bodyEl.innerHTML = `
                <div class="standings-empty-state">
                    <div class="standings-empty-icon">
                        <i class="fas fa-lock"></i>
                    </div>
                    <div class="standings-empty-title">Championship in Suspense</div>
                    <div class="standings-empty-desc">
                        Official standings locked while stage marks are compiled by Central Admin.
                    </div>
                    <button type="button" class="btn btn-outline btn-xs mt-2" onclick="switchLeaderTab('graph')" style="font-weight: 700;">
                        <i class="fas fa-eye mr-1"></i> Open Race Arena
                    </button>
                </div>
            `;
        }

        if (legacySub) legacySub.innerHTML = 'Official standings locked behind suspense curtain';

        return;

    }



    // STATE 3: Released Standings (Render Clean, Responsive HTML Standings List)

    if (statusBadge) {

        statusBadge.className = 'dash-standings-badge';

    }

    if (statusText) statusText.innerText = 'Live';

    if (roundInfo) roundInfo.innerText = `${roundTitle} • ${eventsCount} Events Published`;

    if (timeVal) timeVal.innerText = pubTimeStr;



    const rawTeams = Array.isArray(graphData.teams) ? graphData.teams : [];

    const teams = rawTeams.map(t => {

        const total = t.total !== undefined ? Number(t.total) : (t.totalPoints !== undefined ? Number(t.totalPoints) : 0);

        return {

            ...t,

            totalPoints: total,

            total: total,

            eventPoints: t.eventPoints !== undefined ? t.eventPoints : total

        };

    });



    const sortedTeams = [...teams].sort((a, b) => (a.rank || 99) - (b.rank || 99));

    const leader = sortedTeams[0] || null;

    const leaderPts = leader ? Number(leader.totalPoints || 0) : 0;

    const maxScore = Math.max(...sortedTeams.map(t => Number(t.totalPoints) || 0), 1);



    if (bodyEl) {

        const colorPalette = ['bar-team-blue', 'bar-team-green', 'bar-team-purple', 'bar-team-orange'];

        let rowsHtml = sortedTeams.slice(0, 4).map((tm, idx) => {

            const code = (tm.code || ['A','B','C','D'][idx] || 'A').toUpperCase();

            const rank = tm.rank || (idx + 1);

            const pts = Number(tm.totalPoints) || 0;

            const ptsFormatted = (typeof RulesEngine !== 'undefined') ? RulesEngine.formatPointNumber(pts) : pts.toFixed(1);

            const percent = Math.min(100, Math.max(7, Math.round((pts / maxScore) * 100)));



            const isMyTeam = (tm.id === sessionTeamId || code === (session ? (session.teamCode || '').toUpperCase() : ''));

            const gap = rank === 1 ? 'Pacesetter' : `-${(leaderPts - pts).toFixed(1)} pts`;



            // Clean display name

            let cleanName = tm.name || `Team ${code}`;

            if (!cleanName.toLowerCase().startsWith('team') && cleanName.length < 24) {

                cleanName = `Team ${code} (${cleanName})`;

            }



            // Assign color

            let barColor = isMyTeam ? 'bar-my-team' : (rank === 1 ? 'bar-rank-1' : colorPalette[idx % colorPalette.length]);



            return `

                <div class="standings-row ${isMyTeam ? 'is-my-team' : ''}" onclick="switchLeaderTab('graph')" title="View detailed round-by-round trajectory in Arena">

                    <!-- Left: Rank + Team Identity -->

                    <div class="standings-col-team">

                        <div class="standings-rank-badge rank-${rank}">

                            ${rank === 1 ? '<i class="fas fa-crown" style="font-size: 10px;"></i>' : rank}

                        </div>

                        <div class="standings-team-meta">

                            <div class="standings-team-name-wrap">

                                <span class="standings-team-name">${escapeHtml(cleanName)}</span>

                                ${isMyTeam ? '<span class="standings-my-team-pill">YOUR TEAM</span>' : ''}

                            </div>

                            <span class="standings-gap-text">${gap}</span>

                        </div>

                    </div>



                    <!-- Center: Proportional Progress Bar -->

                    <div class="standings-col-bar">

                        <div class="standings-bar-track">

                            <div class="standings-bar-fill ${barColor}" style="width: ${percent}%;"></div>

                        </div>

                    </div>



                    <!-- Right: Points Score -->

                    <div class="standings-col-score">

                        <span class="standings-pts-num">${ptsFormatted}</span>

                        <span class="standings-pts-label">PTS</span>

                    </div>

                </div>

            `;

        }).join('');



        bodyEl.innerHTML = `

            <div class="dash-standings-list">

                ${rowsHtml}

            </div>

        `;

    }



    if (legacySub && leader) {

        legacySub.innerHTML = `Pacesetter: <b>${escapeHtml(leader.name)}</b> (${leaderPts.toFixed(1)} pts) &bull; ${escapeHtml(roundTitle)}`;

    }

    if (legacyMiniBars) {

        const maxPts = Math.max(...teams.map(t => Number(t.totalPoints) || 0), 10);

        const sortedByCode = ['A', 'B', 'C', 'D'].map(c => teams.find(t => (t.code || '').toUpperCase() === c) || { totalPoints: 0, code: c });

        legacyMiniBars.innerHTML = sortedByCode.map(t => {

            const h = Math.max(6, Math.min(30, Math.round(((Number(t.totalPoints) || 0) / maxPts) * 28)));

            return `<div class="arena-mini-bar theme-team-${t.code.toLowerCase()}" style="height: ${h}px;" title="Team ${t.code}: ${t.totalPoints || 0} pts"></div>`;

        }).join('');

    }

}





window.replayGraphRevealAnimation = function() {

    renderLeaderPerformanceGraph(true);

};

window.renderLeaderPerformanceGraph = renderLeaderPerformanceGraph;

window.handleLeaderGraphUpdatedRealtime = handleLeaderGraphUpdatedRealtime;



// ==============================================================================

// FESTIVAL RESULTS & OFFICIAL SCOREBOARD (LEADER PORTAL)

// ==============================================================================



let currentResultsFilter = 'all';



function renderLeaderResultsPage() {

    if (!lPrograms || !Array.isArray(lPrograms)) return;



    // 1. Calculate championship standings for points breakdown (Adheres to Admin released snapshot & suspense)

    let totalTeamPoints = '0';

    let rankSubtitle = 'Championship standing';



    if (_lastLeaderGraphSnapshot && _lastLeaderGraphSnapshot.isSuspense) {

        totalTeamPoints = 'Suspense';

        rankSubtitle = 'Standings in Suspense';

    } else if (_lastLeaderGraphSnapshot && Array.isArray(_lastLeaderGraphSnapshot.teams)) {

        const snapTeam = _lastLeaderGraphSnapshot.teams.find(t => t.id === session.teamId || (t.code && (session.teamCode || '').toUpperCase() === t.code.toUpperCase()));

        if (snapTeam) {

            totalTeamPoints = snapTeam.formattedTotal || String(snapTeam.total || '0');

            rankSubtitle = snapTeam.rank ? `Championship Rank #${snapTeam.rank}` : 'Official Standings';

        }

    } else {

        totalTeamPoints = '0.0';

        rankSubtitle = 'Awaiting official release';

    }



    // 2. Published programs list

    const published = lPrograms.filter(p => (p.status === 'completed' || p.status === 'finished') && (p.is_published === true || p.is_published === 1));



    // Update Results Tab Badge

    const tabBadge = document.getElementById('tabBadgeResults');

    if (tabBadge) {

        if (published.length > 0) {

            tabBadge.innerText = published.length;

            tabBadge.style.display = 'inline-flex';

        } else {

            tabBadge.style.display = 'none';

        }

    }

    if (typeof syncMobileMoreUI === 'function') syncMobileMoreUI();



    // 3. Compute current official championship breakdown for this team (Combined as Admin)

    let myTeamStanding = null;

    if (typeof RulesEngine !== 'undefined' && RulesEngine.calculateChampionships) {

        const effectiveMembers = (window.lAllMembers && window.lAllMembers.length > 0) ? window.lAllMembers : (lTeamMembers || []);

        const effectiveTeams = (window.lAllTeams && window.lAllTeams.length > 0) ? window.lAllTeams : (lTeam ? [lTeam] : []);

        const standings = RulesEngine.calculateChampionships(

            lPrograms || [],

            lAllRegistrations || [],

            effectiveMembers,

            effectiveTeams,

            lScores || []

        );

        if (standings && standings.teams) {

            const teamList = Array.isArray(standings.teams) ? standings.teams : Object.values(standings.teams);

            myTeamStanding = teamList.find(t => 

                String(t.id) === String(session.teamId) || 

                (t.code && String(session.teamCode || '').toUpperCase() === String(t.code).toUpperCase())

            );

        }

    }



    // Fallback: If snapshot points were 0.0 or not yet fetched, sync with live calculated score

    if (!totalTeamPoints || totalTeamPoints === '0' || totalTeamPoints === '0.0') {

        if (myTeamStanding) {

            totalTeamPoints = myTeamStanding.formattedTotal || String(myTeamStanding.total || '0');

            rankSubtitle = myTeamStanding.rank ? `Championship Rank #${myTeamStanding.rank}` : 'Official Standings';

        }

    }



    // Synchronize top navigation bar points pill

    const tabBarPts = document.getElementById('tabBarTeamPoints');
    const statPts = document.getElementById('statTeamTotalPoints');
    const topbarBadge = document.getElementById('topbarPointsBadge');

    if (totalTeamPoints === 'Suspense') {
        if (tabBarPts) tabBarPts.innerText = 'Suspense';
        if (statPts) statPts.innerText = 'Suspense';
        if (topbarBadge) topbarBadge.style.display = 'none';
    } else {
        if (tabBarPts && totalTeamPoints !== '0.0') tabBarPts.innerText = `${totalTeamPoints} pts`;
        if (statPts && totalTeamPoints !== '0.0') statPts.innerText = `${totalTeamPoints} pts`;
        if (topbarBadge) topbarBadge.style.display = '';
    }



    // Stage vs Non-Stage vs Group published events

    const groupProgs = published.filter(p => (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(p) : (p.type || '').toLowerCase().includes('group'));

    const stageProgs = published.filter(p => {

        if ((typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(p) : (p.type || '').toLowerCase().includes('group')) return false;

        const t = (p.type || '').toLowerCase();

        return !t.includes('non') && !t.includes('off');

    });

    const nonStageProgs = published.filter(p => {

        if ((typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(p) : (p.type || '').toLowerCase().includes('group')) return false;

        const t = (p.type || '').toLowerCase();

        return t.includes('non') || t.includes('off');

    });



    const kpiTotal = document.getElementById('resKpiTotalPts');

    const kpiRankSub = document.getElementById('resKpiRankSub');

    if (kpiTotal) kpiTotal.innerText = totalTeamPoints === 'Suspense' ? 'Suspense' : `${totalTeamPoints} pts`;

    if (kpiRankSub) kpiRankSub.innerText = rankSubtitle;



    const kpiStage = document.getElementById('resKpiStagePts');

    const kpiStageSub = document.getElementById('resKpiStageCountSub');

    const stagePts = (myTeamStanding && myTeamStanding.breakdown) ? (typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(myTeamStanding.breakdown.stage) : myTeamStanding.breakdown.stage) : '0';

    if (kpiStage) kpiStage.innerText = `${stagePts} pts`;

    if (kpiStageSub) kpiStageSub.innerText = `${stageProgs.length} Stage Event(s) Published`;



    const kpiNonStage = document.getElementById('resKpiNonStagePts');

    const kpiNonStageSub = document.getElementById('resKpiNonStageCountSub');

    const nonStagePts = (myTeamStanding && myTeamStanding.breakdown) ? (typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(myTeamStanding.breakdown.nonStage) : myTeamStanding.breakdown.nonStage) : '0';

    if (kpiNonStage) kpiNonStage.innerText = `${nonStagePts} pts`;

    if (kpiNonStageSub) kpiNonStageSub.innerText = `${nonStageProgs.length} Off-Stage Event(s) Published`;



    const kpiGroup = document.getElementById('resKpiGroupPts');

    const kpiGroupSub = document.getElementById('resKpiGroupCountSub');

    const groupPts = (myTeamStanding && myTeamStanding.breakdown) ? (typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(myTeamStanding.breakdown.group) : myTeamStanding.breakdown.group) : '0';

    if (kpiGroup) kpiGroup.innerText = `${groupPts} pts`;

    if (kpiGroupSub) kpiGroupSub.innerText = `${groupProgs.length} Group Event(s) Published`;



    // Medals / Podiums

    const kpiMedalTotal = document.getElementById('resKpiMedalTotal');

    const kpiMedalSub = document.getElementById('resKpiMedalSub');

    const gold = myTeamStanding?.wins?.first || 0;

    const silver = myTeamStanding?.wins?.second || 0;

    const bronze = myTeamStanding?.wins?.third || 0;

    if (kpiMedalTotal) kpiMedalTotal.innerText = `${gold + silver + bronze}`;

    if (kpiMedalSub) kpiMedalSub.innerText = `${gold} Gold · ${silver} Silver · ${bronze} Bronze`;



    // 4. Render competition cards catalog

    filterPublishedResults();

}

window.renderLeaderResultsPage = renderLeaderResultsPage;



function setResultsSectionFilter(filter) {

    currentResultsFilter = filter || 'all';

    document.querySelectorAll('#resultsFilterChips .results-chip').forEach(btn => {

        if (btn.dataset.filter === currentResultsFilter) {

            btn.classList.add('active');

        } else {

            btn.classList.remove('active');

        }

    });

    filterPublishedResults();

}

window.setResultsSectionFilter = setResultsSectionFilter;



function filterPublishedResults() {

    const listEl = document.getElementById('resultsCardsList');

    const emptyEl = document.getElementById('resultsEmptyState');

    const badgeEl = document.getElementById('resultsCountBadge');

    if (!listEl) return;



    const published = (lPrograms || []).filter(p => (p.status === 'completed' || p.status === 'finished') && (p.is_published === true || p.is_published === 1));



    const searchInput = document.getElementById('resultsSearchInput');

    const q = (searchInput ? searchInput.value : '').trim().toLowerCase();



    const filtered = published.filter(prog => {

        // Section / Type filter

        if (currentResultsFilter === 'junior' || currentResultsFilter === 'core') {
            if (!(prog.section || '').toLowerCase().match(/core|junior/) && !(prog.code && (prog.code.startsWith('J') || prog.code.startsWith('C')))) return false;
        } else if (currentResultsFilter === 'senior' || currentResultsFilter === 'prime') {
            if (!(prog.section || '').toLowerCase().match(/prime|senior/) && !(prog.code && (prog.code.startsWith('S') || (prog.code.startsWith('P') && !prog.code.startsWith('PB'))))) return false;
        } else if (currentResultsFilter === 'general' || currentResultsFilter === 'public') {
            if (!(prog.section || '').toLowerCase().match(/public|general/) && !(prog.code && (prog.code.startsWith('G') || prog.code.startsWith('PB')))) return false;
        } else if (currentResultsFilter === 'group') {

            const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : (prog.type || '').toLowerCase().includes('group');

            if (!isGrp) return false;

        } else if (currentResultsFilter === 'stage') {

            const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : (prog.type || '').toLowerCase().includes('group');

            if (isGrp) return false;

            const t = (prog.type || '').toLowerCase();

            if (t.includes('non') || t.includes('off')) return false;

        } else if (currentResultsFilter === 'non-stage') {

            const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : (prog.type || '').toLowerCase().includes('group');

            if (isGrp) return false;

            const t = (prog.type || '').toLowerCase();

            if (!t.includes('non') && !t.includes('off')) return false;

        }



        // Search text filter

        if (q) {

            const matchName = (prog.name || '').toLowerCase().includes(q);

            const matchCode = (prog.code || '').toLowerCase().includes(q);

            const matchSection = (prog.section || '').toLowerCase().includes(q);

            if (!matchName && !matchCode && !matchSection) return false;

        }



        return true;

    });



    if (badgeEl) {

        badgeEl.innerText = `${filtered.length} Published`;

    }



    if (filtered.length === 0) {

        listEl.innerHTML = '';

        listEl.style.display = 'none';

        if (emptyEl) emptyEl.classList.remove('hidden');

        return;

    }



    if (emptyEl) emptyEl.classList.add('hidden');

    listEl.style.display = 'grid';



    const cardsHtml = filtered.map(prog => {

        const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : (prog.type || '').toLowerCase().includes('group');

        const isOffStage = (prog.type || '').toLowerCase().includes('non') || (prog.type || '').toLowerCase().includes('off');

        const stageLabel = isGrp ? 'Group Event' : (isOffStage ? 'Off-Stage' : 'Stage');

        const sectionLabel = prog.section || 'General';



        // Rank candidates for this program

        const rankData = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.rankProgramCandidates === 'function')

            ? RulesEngine.rankProgramCandidates(prog, lAllRegistrations, window.lAllMembers || lTeamMembers || [], lScores, window.lAllTeams || [])

            : { ranked: [], top3: [] };



        // Check if current team won any podium or points (properly matches group entries by teamId)

        const myWinners = (rankData.ranked || []).filter(c => {

            const candTeamId = (c.tm && c.tm.id) || (c.mem && c.mem.team_id);

            return String(candTeamId) === String(session.teamId) && c.championshipPoints > 0;

        });

        const myBestRank = myWinners.length > 0 ? Math.min(...myWinners.map(c => typeof c.rank === 'number' ? c.rank : 99)) : null;

        const myTeamPoints = myWinners.reduce((acc, c) => acc + (c.championshipPoints || 0), 0);

        const hasMyWinner = myBestRank !== null && myBestRank <= 3;



        // Top 3 preview rows

        const top3 = (rankData.top3 || rankData.ranked.filter(c => typeof c.rank === 'number' && c.rank <= 3)).slice(0, 3);

        let previewHtml = '';

        if (top3.length > 0) {

            previewHtml = top3.map(c => {

                const rankPill = c.rank === 1 ? '🥇 1st' : (c.rank === 2 ? '🥈 2nd' : '🥉 3rd');

                const ptsLabel = c.championshipPoints > 0 ? `+${typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(c.championshipPoints) : c.championshipPoints} pts` : (c.exactDisplay || '');

                const isMine = String((c.tm && c.tm.id) || (c.mem && c.mem.team_id)) === String(session.teamId);

                const candNameDisplay = isGrp ? (c.tm?.name || c.reg?._teamName || c.mem?.name || 'Group Team') : (c.mem?.name || 'Candidate');

                return `

                    <div class="results-catalog-card__winner-row" style="${isMine ? 'font-weight: 700; color: var(--amber);' : ''}">

                        <span class="flex items-c gap-1 truncate">

                            <span class="fs-11 font-700">${rankPill}</span>

                            <span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:${escapeHtml(c.tm?.color || '#3b82f6')}; flex-shrink:0;"></span>

                            <span class="truncate">${escapeHtml(candNameDisplay)}${isMine ? ' ⭐' : ''}</span>

                        </span>

                        <span class="font-mono fs-11 text-muted ml-2">${ptsLabel}</span>

                    </div>

                `;

            }).join('');

        } else {

            previewHtml = `<div class="fs-11 text-muted fst-italic">Results certified and published</div>`;

        }



        let myTeamBadge = '';

        if (hasMyWinner) {

            const ordinal = myBestRank === 1 ? '1st Place' : (myBestRank === 2 ? '2nd Place' : '3rd Place');

            const winnerName = isGrp ? (prog.name ? `${prog.name} (Team Combined)` : 'Group Team') : (myWinners[0]?.mem?.name || 'Your Team');

            myTeamBadge = `

                <div class="results-catalog-card__my-team-pill">

                    <i class="fas fa-trophy"></i>

                    <span>${ordinal} (${escapeHtml(winnerName)}) · +${typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(myTeamPoints) : myTeamPoints} pts ${isGrp ? '<span class="badge badge-subtle fs-10 ml-1" style="font-size:9.5px; opacity:0.9;">Group (Team Combined)</span>' : ''}</span>

                </div>

            `;

        }



        return `

            <div class="results-catalog-card ${hasMyWinner ? 'has-my-team-winner' : ''}" onclick="openProgramResultsModal('${escapeHtml(prog.id)}')">

                <div>

                    <div class="results-catalog-card__top">

                        <span class="badge badge-neutral font-mono font-700">${escapeHtml(prog.code || 'PRG')}</span>

                        <div class="flex items-c gap-1">

                            <span class="badge badge-blue fs-10">${escapeHtml(sectionLabel)}</span>

                            <span class="badge badge-purple fs-10">${escapeHtml(stageLabel)}</span>

                        </div>

                    </div>

                    <h3 class="results-catalog-card__title">${escapeHtml(prog.name || 'Untitled Competition')}</h3>

                    ${myTeamBadge}

                    <div class="results-catalog-card__winners-preview">

                        ${previewHtml}

                    </div>

                </div>

                <div class="results-catalog-card__action">

                    <span><i class="fas fa-list-ol mr-1"></i> Tap to see results</span>

                    <i class="fas fa-arrow-right"></i>

                </div>

            </div>

        `;

    }).join('');



    listEl.innerHTML = cardsHtml;

}

window.filterPublishedResults = filterPublishedResults;



function openProgramResultsModal(progId) {

    const prog = (lPrograms || []).find(p => p.id === progId);

    if (!prog) return;



    const modal = document.getElementById('competitionResultModal');

    if (!modal) return;



    // Set header details

    const codeEl = document.getElementById('resModalProgCode');

    const nameEl = document.getElementById('resModalProgName');

    const catEl = document.getElementById('resModalProgCategory');

    const stageEl = document.getElementById('resModalProgStage');

    const countEl = document.getElementById('resModalCandidatesCount');



    if (codeEl) codeEl.innerText = prog.code || 'PRG';

    if (nameEl) nameEl.innerText = prog.name || 'Untitled Competition';

    if (catEl) catEl.innerText = prog.section || 'General';

    if (stageEl) {

        const isOffStage = (prog.type || '').toLowerCase().includes('non') || (prog.type || '').toLowerCase().includes('off');

        stageEl.innerText = isOffStage ? 'Off-Stage' : 'Stage Event';

    }



    // Rank candidates

    const rankData = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.rankProgramCandidates === 'function')

        ? RulesEngine.rankProgramCandidates(prog, lAllRegistrations, window.lAllMembers || lTeamMembers || [], lScores, window.lAllTeams || [])

        : { ranked: [], top3: [] };



    if (countEl) {

        countEl.innerText = `${rankData.ranked.length} Candidate(s)`;

    }



    // Render Podium (1st, 2nd, 3rd)

    const isGrp = (typeof RulesEngine !== 'undefined' && RulesEngine.isGroup) ? RulesEngine.isGroup(prog) : (prog.type || '').toLowerCase().includes('group');

    const podiumEl = document.getElementById('resModalPodium');

    if (podiumEl) {

        const top3 = (rankData.top3 || rankData.ranked.filter(c => typeof c.rank === 'number' && c.rank <= 3)).slice(0, 3);

        if (top3.length > 0) {

            podiumEl.innerHTML = top3.map(c => {

                const rankNum = c.rank;

                const isMine = String((c.tm && c.tm.id) || (c.mem && c.mem.team_id)) === String(session.teamId);

                const medalLabel = rankNum === 1 ? '1st Place Winner' : (rankNum === 2 ? '2nd Place Winner' : '3rd Place Winner');

                const candidateName = isGrp ? (c.tm?.name || c.reg?._teamName || c.mem?.name || 'Group Team') : (c.mem?.name || 'Nominee');

                const chestInfo = isGrp ? (c.reg?._combinedChestNos ? `Chests: ${c.reg._combinedChestNos}` : 'Group Event') : `Chest #${c.mem?.chest_number || '-'}`;

                const subDetails = isGrp && c.reg?._combinedNames ? `<div class="fs-11 text-muted truncate mt-0-5" style="max-width: 260px;" title="${escapeHtml(c.reg._combinedNames)}"><i class="fas fa-users mr-1"></i>${escapeHtml(c.reg._combinedNames)}</div>` : '';

                return `

                    <div class="res-podium-card res-podium-card--${rankNum} ${isMine ? 'has-my-team-winner' : ''}">

                        <div class="res-podium-badge res-podium-badge--${rankNum}">

                            ${rankNum === 1 ? '🥇' : (rankNum === 2 ? '🥈' : '🥉')}

                        </div>

                        <div style="flex: 1; min-width: 0;">

                            <div class="fs-10 font-700 text-uppercase" style="letter-spacing: 0.5px; opacity: 0.85;">${medalLabel}</div>

                            <div class="fs-14 font-800 text-0 truncate mt-0 mb-0 flex items-c gap-1">

                                <span>${escapeHtml(candidateName)}</span>

                                ${isMine ? '<span class="badge badge-amber fs-10">Your Team</span>' : ''}

                            </div>

                            ${subDetails}

                            <div class="fs-11 text-muted truncate flex items-c gap-1 mt-1">

                                <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${escapeHtml(c.tm?.color || '#3b82f6')};"></span>

                                <span>${escapeHtml(c.tm?.name || 'Team')}</span>

                                <span>· ${escapeHtml(chestInfo)}</span>

                            </div>

                            <div class="fs-12 font-700 text-blue font-mono mt-1">

                                ${c.championshipPoints > 0 ? `+${typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(c.championshipPoints) : c.championshipPoints} pts ${isGrp ? '<span class="badge badge-subtle fs-10 ml-1" style="font-size:10px;">Team</span>' : ''}` : ''} 

                                <span class="fs-11 text-muted">(${c.exactDisplay || 'Score: -'})</span>

                            </div>

                        </div>

                    </div>

                `;

            }).join('');

            podiumEl.style.display = 'grid';

        } else {

            podiumEl.innerHTML = '';

            podiumEl.style.display = 'none';

        }

    }



    // Render Full Table Body

    const tbody = document.getElementById('resModalTableBody');

    if (tbody) {

        if (rankData.ranked.length === 0) {

            tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">No participating candidates registered for this event.</td></tr>`;

        } else {

            tbody.innerHTML = rankData.ranked.map(c => {

                const isMine = String((c.tm && c.tm.id) || (c.mem && c.mem.team_id)) === String(session.teamId);

                const isAbsent = c.isAbsent;

                let rankBadge = '-';

                if (c.rank === 1) rankBadge = '<span class="badge badge-amber font-700">🥇 1st</span>';

                else if (c.rank === 2) rankBadge = '<span class="badge badge-neutral font-700">🥈 2nd</span>';

                else if (c.rank === 3) rankBadge = '<span class="badge badge-neutral font-700">🥉 3rd</span>';

                else if (isAbsent) rankBadge = '<span class="badge badge-danger">Absent</span>';

                else if (c.isUnscored || c.rank === '-') rankBadge = '<span class="badge badge-neutral text-muted" style="font-size: 10.5px; font-weight: 600;">Participated</span>';

                else rankBadge = `<span class="badge badge-neutral font-mono">#${c.rank}</span>`;



                const ptsAwarded = c.championshipPoints > 0

                    ? `<span class="font-700 text-green font-mono">+${typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(c.championshipPoints) : c.championshipPoints}${isGrp ? ' <small class="text-muted fs-10">(Team)</small>' : ''}</span>`

                    : '<span class="text-muted font-mono">0</span>';



                const chestDisplay = isGrp ? (c.reg?._combinedChestNos || '-') : (c.mem?.chest_number || '-');

                const candidateDisplay = isGrp

                    ? `<div class="font-700 text-0">${escapeHtml(c.tm?.name || c.reg?._teamName || 'Group Team')}${isMine ? '<span class="badge badge-blue fs-10 ml-1">You</span>' : ''}</div>${c.reg?._combinedNames ? `<div class="fs-11 text-muted mt-0-5">${escapeHtml(c.reg._combinedNames)}</div>` : ''}`

                    : `<div class="flex items-c gap-1"><span class="text-0">${escapeHtml(c.mem?.name || 'Candidate')}</span>${isMine ? '<span class="badge badge-blue fs-10">You</span>' : ''}</div>`;



                return `

                    <tr style="${isMine ? 'background: rgba(59, 130, 246, 0.05); font-weight: 600;' : ''}">

                        <td style="text-align: center;">${rankBadge}</td>

                        <td class="font-mono fs-12">${escapeHtml(chestDisplay)}</td>

                        <td>${candidateDisplay}</td>

                        <td>

                            <div class="flex items-c gap-1 fs-12">

                                <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${escapeHtml(c.tm?.color || '#3b82f6')};"></span>

                                <span>${escapeHtml(c.tm?.name || 'Independent')}</span>

                            </div>

                        </td>

                        <td style="text-align: right;" class="font-mono fs-12 text-muted">${c.exactDisplay || '-'}</td>

                        <td style="text-align: right;">${ptsAwarded}</td>

                    </tr>

                `;

            }).join('');

        }

    }



    modal.classList.remove('hidden');

}

window.openProgramResultsModal = openProgramResultsModal;



function closeProgramResultsModal() {

    const modal = document.getElementById('competitionResultModal');

    if (modal) modal.classList.add('hidden');

}

window.closeProgramResultsModal = closeProgramResultsModal;



// ==============================================================================

// REAL-TIME RESULT BROADCAST CARD (POPUP OVERLAY)

// ==============================================================================



function checkForNewResultBroadcasts() {

    if (window.location.search && window.location.search.includes('nobroadcast=true')) return;

    if (!lPrograms || !lPrograms.length) return;

    const published = lPrograms.filter(p => (p.status === 'completed' || p.status === 'finished') && (p.is_published === true || p.is_published === 1));

    if (!published.length) return;



    let seen = [];

    try {

        seen = JSON.parse(localStorage.getItem('FEST_SEEN_RESULT_BROADCASTS') || '[]');

    } catch(e) { seen = []; }



    const seenSet = new Set((Array.isArray(seen) ? seen : []).map(id => String(id)));
    const unseen = published.filter(p => !seenSet.has(String(p.id)));

    if (unseen.length > 0) {

        showResultBroadcast(unseen[0], unseen.length);

    }

}

window.checkForNewResultBroadcasts = checkForNewResultBroadcasts;



function showResultBroadcast(prog, unseenCount = 1) {

    if (!prog) return;

    const overlay = document.getElementById('resultBroadcastOverlay');

    if (!overlay) return;



    overlay.dataset.activeProgId = prog.id;

    const queueHint = document.getElementById('bcQueueHint');
    const closeOneBtn = document.getElementById('bcCloseOneBtn');
    const closeAllBtn = document.getElementById('bcCloseAllBtn');
    const closeAllLabel = document.getElementById('bcCloseAllLabel');
    if (queueHint) {
        queueHint.innerText = unseenCount > 1
            ? `${unseenCount} new results • Tap to view next or Close All`
            : 'Tap anywhere to close • Saved in Results tab';
    }
    if (closeOneBtn) {
        closeOneBtn.innerText = unseenCount > 1 ? `Next (${unseenCount - 1} left)` : 'Close';
    }
    if (closeAllBtn) {
        if (unseenCount > 1) {
            closeAllBtn.classList.remove('hidden');
            closeAllBtn.style.display = 'inline-flex';
            if (closeAllLabel) closeAllLabel.innerText = `Close All (${unseenCount})`;
        } else {
            closeAllBtn.classList.add('hidden');
            closeAllBtn.style.display = 'none';
        }
    }



    const titleEl = document.getElementById('bcProgTitle');

    const codeEl = document.getElementById('bcProgCode');

    const sectionEl = document.getElementById('bcProgSection');

    const typeEl = document.getElementById('bcProgType');



    if (titleEl) titleEl.innerText = prog.name || 'Official Result';

    if (codeEl) codeEl.innerText = prog.code || 'PRG';

    if (sectionEl) sectionEl.innerText = prog.section || 'General';

    if (typeEl) {

        const isOffStage = (prog.type || '').toLowerCase().includes('non') || (prog.type || '').toLowerCase().includes('off');

        typeEl.innerText = isOffStage ? 'Off-Stage' : 'Stage';

    }



    // Rank candidates

    const rankData = (typeof RulesEngine !== 'undefined' && typeof RulesEngine.rankProgramCandidates === 'function')

        ? RulesEngine.rankProgramCandidates(prog, lAllRegistrations, window.lAllMembers || lTeamMembers || [], lScores, window.lAllTeams || [])

        : { ranked: [], top3: [] };



    // Check if user's team scored

    const myWinners = (rankData.ranked || []).filter(c => c.mem && c.mem.team_id === session.teamId && c.championshipPoints > 0);

    const myPts = myWinners.reduce((sum, c) => sum + (c.championshipPoints || 0), 0);

    const teamBanner = document.getElementById('bcTeamBanner');

    const teamBannerText = document.getElementById('bcTeamBannerText');



    if (teamBanner && teamBannerText) {

        if (myPts > 0) {

            teamBanner.classList.remove('hidden');

            teamBannerText.innerText = `Congratulations! Your team scored +${typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(myPts) : myPts} points in this competition!`;

        } else {

            teamBanner.classList.add('hidden');

        }

    }



    // Render top 3 winners

    const winnersList = document.getElementById('bcWinnersList');

    if (winnersList) {

        const top3 = (rankData.top3 || rankData.ranked.filter(c => typeof c.rank === 'number' && c.rank <= 3)).slice(0, 3);

        if (top3.length > 0) {

            winnersList.innerHTML = top3.map(c => {

                const rankNum = c.rank;

                const isMine = c.mem && c.mem.team_id === session.teamId;

                const rankBadge = rankNum === 1 ? '🥇 1st' : (rankNum === 2 ? '🥈 2nd' : '🥉 3rd');

                const ptsText = c.championshipPoints > 0 ? `+${typeof RulesEngine !== 'undefined' ? RulesEngine.formatPointNumber(c.championshipPoints) : c.championshipPoints} pts` : (c.exactDisplay || '');

                return `

                    <div class="result-broadcast-winner-item ${isMine ? 'is-my-team' : ''}">

                        <div class="flex items-c gap-2 min-w-0">

                            <span class="fs-13 font-700">${rankBadge}</span>

                            <div class="min-w-0">

                                <div class="font-700 fs-13 text-0 truncate flex items-c gap-1">

                                    <span>${escapeHtml(c.mem?.name || 'Nominee')}</span>

                                    ${isMine ? '<span class="badge badge-amber fs-10">Your Team</span>' : ''}

                                </div>

                                <div class="fs-11 text-muted truncate flex items-c gap-1">

                                    <span style="display:inline-block; width:7px; height:7px; border-radius:50%; background:${escapeHtml(c.tm?.color || '#3b82f6')};"></span>

                                    <span>${escapeHtml(c.tm?.name || 'Team')}</span>

                                    <span>· #${escapeHtml(c.mem?.chest_number || '-')}</span>

                                </div>

                            </div>

                        </div>

                        <div class="font-mono font-700 fs-12 text-blue text-right flex-shrink-0">

                            ${ptsText}

                        </div>

                    </div>

                `;

            }).join('');

        } else {

            winnersList.innerHTML = `<div class="text-center py-2 text-muted fs-12">Official certified standings released.</div>`;

        }

    }



    overlay.classList.remove('hidden');

}

window.showResultBroadcast = showResultBroadcast;



window.dismissResultBroadcast = function(event) {

    if (event && event.stopPropagation) {

        event.stopPropagation();

    }

    const overlay = document.getElementById('resultBroadcastOverlay');

    if (!overlay) return;



    const progId = overlay.dataset.activeProgId;

    if (progId) {

        try {

            let seen = JSON.parse(localStorage.getItem('FEST_SEEN_RESULT_BROADCASTS') || '[]');

            if (!seen.includes(progId)) {

                seen.push(progId);

                localStorage.setItem('FEST_SEEN_RESULT_BROADCASTS', JSON.stringify(seen));

            }

        } catch(e) {}

    }



    overlay.classList.add('hidden');

    delete overlay.dataset.activeProgId;



    // Check if next unseen broadcast exists in queue

    setTimeout(() => {

        checkForNewResultBroadcasts();

    }, 400);

};

window.dismissAllResultBroadcasts = function(event) {
    if (event && event.stopPropagation) {
        event.stopPropagation();
    }
    const overlay = document.getElementById('resultBroadcastOverlay');
    try {
        const published = (lPrograms || []).filter(p => (p.status === 'completed' || p.status === 'finished') && (p.is_published === true || p.is_published === 1));
        let seen = [];
        try {
            seen = JSON.parse(localStorage.getItem('FEST_SEEN_RESULT_BROADCASTS') || '[]');
            if (!Array.isArray(seen)) seen = [];
        } catch (_) { seen = []; }
        const seenSet = new Set(seen.map(id => String(id)));
        published.forEach(p => { if (p && p.id !== undefined && p.id !== null) seenSet.add(String(p.id)); });
        if (overlay && overlay.dataset.activeProgId) seenSet.add(String(overlay.dataset.activeProgId));
        localStorage.setItem('FEST_SEEN_RESULT_BROADCASTS', JSON.stringify(Array.from(seenSet)));
    } catch (_) {}
    if (overlay) {
        overlay.classList.add('hidden');
        delete overlay.dataset.activeProgId;
    }
    if (typeof showToast === 'function') {
        showToast('All result alerts dismissed. View anytime in Results tab.', 'info');
    }
};



// ==============================================================================

// QALAMX LABS DEVELOPER MODAL CONTROLLER

// ==============================================================================

window.openDeveloperModal = function() {

    const modal = document.getElementById('developerModal');

    if (modal) modal.classList.remove('hidden');

};



window.closeDeveloperModal = function() {

    const modal = document.getElementById('developerModal');

    if (modal) modal.classList.add('hidden');

};



// Developer Console shortcut: Ctrl + Shift + D

window.addEventListener('keydown', (e) => {

    if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {

        e.preventDefault();

        window.openDeveloperModal();

    }

});



// ==============================================================================

// ██   INCOMING CALL OVERLAY

// ==============================================================================

window._activeCallData = null;

window._callRingAudioCtx = null;

window._callRingOscillator = null;

window._callRingGain = null;

window._callDismissTimer = null;



function _startCallRingtone() {

    try {

        if (window._callRingAudioCtx) _stopCallRingtone();

        const ctx = new (window.AudioContext || window.webkitAudioContext)();

        const gain = ctx.createGain();

        gain.gain.value = 0.8;

        gain.connect(ctx.destination);

        const osc = ctx.createOscillator();

        osc.type = 'sine';

        osc.frequency.value = 440;

        // Ring pattern: alternate between two tones

        const now = ctx.currentTime;

        for (let i = 0; i < 30; i++) {

            const t = now + i * 1.0;

            osc.frequency.setValueAtTime(440, t);

            osc.frequency.setValueAtTime(523, t + 0.5);

            gain.gain.setValueAtTime(0.8, t);

            gain.gain.setValueAtTime(0, t + 0.8);

            gain.gain.setValueAtTime(0, t + 0.85);

            gain.gain.setValueAtTime(0.8, t + 1.0);

        }

        osc.connect(gain);

        osc.start();

        window._callRingAudioCtx = ctx;

        window._callRingOscillator = osc;

        window._callRingGain = gain;

    } catch(e) { console.warn('Call ringtone error:', e); }

}



function _stopCallRingtone() {

    try {

        if (window._callRingOscillator) { window._callRingOscillator.stop(); window._callRingOscillator = null; }

        if (window._callRingAudioCtx) { window._callRingAudioCtx.close(); window._callRingAudioCtx = null; }

        window._callRingGain = null;

    } catch(e) {}

}



window.showIncomingCallOverlay = function(data) {

    if (!data || !data.callId) return;

    // Check target — skip if targeted to specific team that's not ours

    if (data.targetId && data.targetId !== 'all') {

        const myTeamId = window.gTeamId || window.currentTeamId || '';

        if (myTeamId && data.targetId !== myTeamId) return;

    }

    window._activeCallData = data;

    const overlay = document.getElementById('incomingCallOverlay');

    if (!overlay) return;

    const nameEl = document.getElementById('callOverlayCallerName');

    if (nameEl) nameEl.textContent = data.callerName || 'Central Admin';

    const statusEl = document.getElementById('callOverlayStatus');

    if (statusEl) statusEl.textContent = 'is calling you...';



    // Restore action row and buttons

    const actionsRow = document.getElementById('callActionsRow');

    if (actionsRow) actionsRow.style.display = 'flex';

    const decBtn = document.getElementById('btnDeclineCall');

    const accBtn = document.getElementById('btnAcceptCall');

    if (decBtn) decBtn.style.display = '';

    if (accBtn) accBtn.style.display = '';



    overlay.style.display = 'flex';

    _startCallRingtone();

    // Vibrate if available

    if (navigator.vibrate) navigator.vibrate([500, 300, 500, 300, 500, 300, 500, 300, 500, 300, 500, 300, 500, 300, 500]);

    // Auto-dismiss after 30s

    if (window._callDismissTimer) clearTimeout(window._callDismissTimer);

    window._callDismissTimer = setTimeout(() => {

        if (window._activeCallData && window._activeCallData.callId === data.callId) {

            dismissCallOverlay(data.callId);

        }

    }, 30000);

};



window.dismissCallOverlay = function(callId) {

    if (window._activeCallData && callId && window._activeCallData.callId !== callId) return;

    window._activeCallData = null;

    _stopCallRingtone();

    if (navigator.vibrate) navigator.vibrate(0);

    if (typeof AndroidBridge !== 'undefined' && AndroidBridge.dismissCall) {
        AndroidBridge.dismissCall(callId || '');
    }

    if (window._callDismissTimer) { clearTimeout(window._callDismissTimer); window._callDismissTimer = null; }

    const overlay = document.getElementById('incomingCallOverlay');

    if (overlay) overlay.style.display = 'none';

    const actionsRow = document.getElementById('callActionsRow');

    if (actionsRow) actionsRow.style.display = 'flex';

};



window.acceptIncomingCall = function() {

    if (!window._activeCallData) return;

    const data = window._activeCallData;

    const teamId = window.gTeamId || window.currentTeamId || '';

    const teamName = window.gTeamName || window.currentTeamName || 'Leader';

    FestDB.answerCall(data.callId, teamId, teamName);

    _stopCallRingtone();

    if (navigator.vibrate) navigator.vibrate(0);

    if (typeof AndroidBridge !== 'undefined' && AndroidBridge.dismissCall) {
        AndroidBridge.dismissCall(data.callId);
    }

    // Show accepted state

    const statusEl = document.getElementById('callOverlayStatus');

    if (statusEl) statusEl.textContent = '✅ Call accepted • Admin is connecting';

    // Hide buttons

    const actionsRow = document.getElementById('callActionsRow');

    if (actionsRow) actionsRow.style.display = 'none';

    // Auto-dismiss after 3s

    setTimeout(() => dismissCallOverlay(data.callId), 3000);

};



window.declineIncomingCall = function() {

    if (!window._activeCallData) return;

    const data = window._activeCallData;

    const teamId = window.gTeamId || window.currentTeamId || '';

    const teamName = window.gTeamName || window.currentTeamName || 'Leader';

    FestDB.declineCall(data.callId, teamId, teamName);

    if (typeof AndroidBridge !== 'undefined' && AndroidBridge.dismissCall) {
        AndroidBridge.dismissCall(data.callId);
    }

    dismissCallOverlay(data.callId);

};



// ==============================================================================

// FESTIVAL MASTER SCHEDULE & TIMETABLE (LEADER PORTAL)

// ==============================================================================



let gLeaderSchedSearchQuery = '';

let gLeaderSchedSectionFilter = 'all';

let gLeaderSchedVenueFilter = 'all';

let gLeaderSchedDateFilter = 'all';

let gLeaderSchedMyTeamOnly = false;

let gLeaderSchedTypeFilter = 'all'; // 'all', 'scheduled', 'unscheduled'



window.handleLeaderSchedSearch = function(val) {

    gLeaderSchedSearchQuery = (val || '').toLowerCase().trim();

    renderLeaderScheduleView();

};



window.handleLeaderSchedSectionChange = function(val) {

    gLeaderSchedSectionFilter = val || 'all';

    renderLeaderScheduleView();

};



window.handleLeaderSchedVenueChange = function(val) {

    gLeaderSchedVenueFilter = val || 'all';

    renderLeaderScheduleView();

};



window.handleLeaderSchedDateChange = function(val) {

    gLeaderSchedDateFilter = val || 'all';

    renderLeaderScheduleView();

};



window.toggleLeaderSchedMyTeamOnly = function(forceVal) {

    if (typeof forceVal === 'boolean') {

        gLeaderSchedMyTeamOnly = forceVal;

    } else {

        gLeaderSchedMyTeamOnly = !gLeaderSchedMyTeamOnly;

    }

    const btn = document.getElementById('btnLeaderSchedMyTeamOnly');

    if (btn) {

        if (gLeaderSchedMyTeamOnly) {

            btn.classList.add('selected');

        } else {

            btn.classList.remove('selected');

        }

    }

    renderLeaderScheduleView();

};



window.setLeaderSchedFilterType = function(type) {

    gLeaderSchedTypeFilter = type || 'all';

    renderLeaderScheduleView();

};



window.handleLeaderPrintSchedulePdf = function(action = 'save') {

    try {

        if (typeof PdfEngine === 'undefined') {

            showToast("PDF Engine loading, please try again in a moment.", "warning");

            return;

        }

        const secFilter = gLeaderSchedSectionFilter !== 'all' ? gLeaderSchedSectionFilter : 'All';

        const venueFilter = gLeaderSchedVenueFilter !== 'all' ? gLeaderSchedVenueFilter : null;



        PdfEngine.generateSchedulePdf({

            programs: lPrograms || [],

            breaks: (typeof gBreaks !== 'undefined') ? gBreaks : [],

            registrations: lAllRegistrations || [],

            filterType: secFilter,

            filterVenue: venueFilter,

            action: action

        });

    } catch (e) {

        console.error("PDF generation failed:", e);

        showToast("Failed to generate schedule PDF: " + e.message, "error");

    }

};

window.printLeaderSchedulePdf = function() {

    window.handleLeaderPrintSchedulePdf('print');

};



function formatSchedDateNice(dateStr) {

    if (!dateStr) return 'Unscheduled / Date TBD';

    try {

        const d = new Date(dateStr);

        if (isNaN(d.getTime())) return dateStr;

        return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

    } catch (_) {

        return dateStr;

    }

}



function renderLeaderScheduleView() {

    const container = document.getElementById('leaderTimetableContent');

    if (!container) return;



    const allProgs = Array.isArray(lPrograms) ? lPrograms : [];



    // Populate dropdown options dynamically if needed

    const venueSelect = document.getElementById('leaderSchedVenueSelect');

    if (venueSelect) {

        const venues = Array.from(new Set(allProgs.map(p => p.venue || p.stage).filter(Boolean))).sort();

        const curV = venueSelect.value || 'all';

        let vHtml = `<option value="all">All Venues / Stages</option>`;

        venues.forEach(v => {

            vHtml += `<option value="${escapeHtml(v)}"${curV === v ? ' selected' : ''}>${escapeHtml(v)}</option>`;

        });

        venueSelect.innerHTML = vHtml;

    }



    const dateSelect = document.getElementById('leaderSchedDateSelect');

    if (dateSelect) {

        const dates = Array.from(new Set(allProgs.map(p => p.schedule_date).filter(Boolean))).sort();

        const curD = dateSelect.value || 'all';

        let dHtml = `<option value="all">All Dates / Days</option>`;

        dates.forEach(d => {

            const niceD = formatSchedDateNice(d);

            dHtml += `<option value="${escapeHtml(d)}"${curD === d ? ' selected' : ''}>${escapeHtml(niceD)}</option>`;

        });

        dateSelect.innerHTML = dHtml;

    }



    // Set of member IDs for logged-in leader's team

    const myTeamMemberIds = new Set((lTeamMembers || []).map(m => String(m.id)));



    // Helper to get team registrations for a program

    const getProgTeamRegs = (progId) => {

        return (lAllRegistrations || []).filter(r => 

            String(r.program_id) === String(progId) && 

            r.status !== 'cancelled' &&

            (myTeamMemberIds.has(String(r.member_id)) || r.team_id === session.teamId)

        );

    };



    // Calculate KPI metrics across all programs

    let totalScheduledCount = 0;

    let totalUnscheduledCount = 0;

    let totalMyTeamEventsCount = 0;



    allProgs.forEach(p => {

        const isSched = !!(p.schedule_date || p.schedule_time);

        if (isSched) totalScheduledCount++;

        else totalUnscheduledCount++;



        const teamRegs = getProgTeamRegs(p.id);

        if (teamRegs.length > 0) totalMyTeamEventsCount++;

    });



    const elTotal = document.getElementById('schedKpiTotal');

    const elSched = document.getElementById('schedKpiScheduled');

    const elUnsched = document.getElementById('schedKpiUnscheduled');

    const elMyTeam = document.getElementById('schedKpiMyTeam');



    if (elTotal) elTotal.innerText = allProgs.length;

    if (elSched) elSched.innerText = totalScheduledCount;

    if (elUnsched) elUnsched.innerText = totalUnscheduledCount;

    if (elMyTeam) elMyTeam.innerText = totalMyTeamEventsCount;



    // Filter programs

    let filteredProgs = allProgs.filter(p => {

        const pSec = (p.section || p.category || '').toLowerCase();

        const pVenue = (p.venue || p.stage || '').toLowerCase();

        const pDate = p.schedule_date || '';

        const isSched = !!(p.schedule_date || p.schedule_time);

        const teamRegs = getProgTeamRegs(p.id);



        // Section filter
        if (gLeaderSchedSectionFilter !== 'all') {
            if (!matchesProgSection(p, gLeaderSchedSectionFilter)) return false;
        }



        // Venue filter

        if (gLeaderSchedVenueFilter !== 'all') {

            if (pVenue !== gLeaderSchedVenueFilter.toLowerCase()) return false;

        }



        // Date filter

        if (gLeaderSchedDateFilter !== 'all') {

            if (pDate !== gLeaderSchedDateFilter) return false;

        }



        // My Team Only filter

        if (gLeaderSchedMyTeamOnly && teamRegs.length === 0) return false;



        // Type filter (all, scheduled, unscheduled)

        if (gLeaderSchedTypeFilter === 'scheduled' && !isSched) return false;

        if (gLeaderSchedTypeFilter === 'unscheduled' && isSched) return false;



        // Search query

        if (gLeaderSchedSearchQuery) {

            const q = gLeaderSchedSearchQuery;

            const match = (

                (p.code || '').toLowerCase().includes(q) ||

                (p.name || '').toLowerCase().includes(q) ||

                (p.venue || p.stage || '').toLowerCase().includes(q) ||

                (p.section || p.category || '').toLowerCase().includes(q) ||

                (p.type || '').toLowerCase().includes(q) ||

                (p.schedule_date || '').toLowerCase().includes(q) ||

                (p.schedule_time || '').toLowerCase().includes(q)

            );

            if (!match) return false;

        }



        return true;

    });



    if (filteredProgs.length === 0) {

        container.innerHTML = `

            <div class="text-center py-6" style="padding: 40px 20px;">

                <div style="font-size: 40px; color: var(--text-3); margin-bottom: 12px;">

                    <i class="fas fa-calendar-times"></i>

                </div>

                <h4 class="font-700 fs-15 text-0 mb-1">No Schedule Entries Found</h4>

                <p class="fs-13 text-muted max-w-sm mx-auto">No events matched your current search or filter criteria. Try clearing search filters or toggling off "My Team Events Only".</p>

                <button type="button" class="btn btn-outline btn-sm mt-3" onclick="gLeaderSchedSearchQuery=''; gLeaderSchedSectionFilter='all'; gLeaderSchedVenueFilter='all'; gLeaderSchedDateFilter='all'; gLeaderSchedMyTeamOnly=false; gLeaderSchedTypeFilter='all'; renderLeaderScheduleView();">

                    <i class="fas fa-undo mr-1"></i> Reset Filters

                </button>

            </div>

        `;

        return;

    }



    // Group by Date

    const groupsByDate = {};

    filteredProgs.forEach(p => {

        const dKey = p.schedule_date || 'UNSCHEDULED';

        if (!groupsByDate[dKey]) groupsByDate[dKey] = [];

        groupsByDate[dKey].push(p);

    });



    // Sort Dates: Chronological first, UNSCHEDULED last

    const sortedDateKeys = Object.keys(groupsByDate).sort((a, b) => {

        if (a === 'UNSCHEDULED') return 1;

        if (b === 'UNSCHEDULED') return -1;

        return a.localeCompare(b);

    });



    let html = '';

    sortedDateKeys.forEach(dKey => {

        const progsInDate = groupsByDate[dKey];



        // Sort programs within date by start time (minutes), then venue

        progsInDate.sort((a, b) => {

            const timeA = typeof window.timeToMinutes === 'function' ? window.timeToMinutes(a.schedule_time) : 0;

            const timeB = typeof window.timeToMinutes === 'function' ? window.timeToMinutes(b.schedule_time) : 0;

            if (timeA !== timeB) return timeA - timeB;

            const vA = a.venue || a.stage || '';

            const vB = b.venue || b.stage || '';

            return vA.localeCompare(vB);

        });



        const niceDateLabel = dKey === 'UNSCHEDULED' ? 'Unscheduled (TBD)' : formatSchedDateNice(dKey);

        const dateIcon = dKey === 'UNSCHEDULED' ? '<i class="fas fa-calendar-minus text-amber"></i>' : '<i class="far fa-calendar-alt text-blue"></i>';



        html += `

            <div class="sched-date-group mb-4">

                <div class="sched-date-group-header">

                    <div class="sched-date-group-title">

                        ${dateIcon}

                        <span>${escapeHtml(niceDateLabel)}</span>

                    </div>

                    <span class="sched-date-count-badge">${progsInDate.length} Event${progsInDate.length === 1 ? '' : 's'}</span>

                </div>



                <div class="sched-timeline-grid flex flex-col gap-3">

        `;



        progsInDate.forEach(p => {

            const teamRegs = getProgTeamRegs(p.id);

            const hasMyTeam = teamRegs.length > 0;



            // Compute Start and End Time

            const startMins = typeof window.timeToMinutes === 'function' ? window.timeToMinutes(p.schedule_time) : 0;

            const durMins = p.duration || p.std_time_minutes || 30;

            const endMins = startMins + durMins;



            const formattedStart = p.schedule_time && typeof window.formatMinutesTo12H === 'function' ? window.formatMinutesTo12H(startMins) : (p.schedule_time || 'TBD');

            const formattedEnd = p.schedule_time && typeof window.formatMinutesTo12H === 'function' ? window.formatMinutesTo12H(endMins) : '';

            const timeRangeStr = formattedEnd ? `${formattedStart} &ndash; ${formattedEnd}` : formattedStart;



            // Status Badge

            const st = (p.status || '').toLowerCase();

            let statusBadgeHtml = '';

            if (st === 'deployed') {

                statusBadgeHtml = `

                    <span class="sched-status-pill sched-status-pill--live">

                        <span class="pulse-dot" style="width: 6px; height: 6px; border-radius: 50%; background: #10b981; display: inline-block;"></span>

                        LIVE ON STAGE

                    </span>

                `;

            } else if (st === 'completed' || st === 'finished' || st === 'published' || p.is_published) {

                statusBadgeHtml = `

                    <span class="sched-status-pill sched-status-pill--concluded">

                        <i class="fas fa-check-double text-green"></i> Concluded

                    </span>

                `;

            } else if (p.schedule_date || p.schedule_time) {

                statusBadgeHtml = `

                    <span class="sched-status-pill sched-status-pill--scheduled">

                        <i class="far fa-clock"></i> Scheduled

                    </span>

                `;

            } else {

                statusBadgeHtml = `

                    <span class="sched-status-pill sched-status-pill--tbd">

                        <i class="fas fa-hourglass-start"></i> TBD

                    </span>

                `;

            }



            // Team Candidates Callout

            let teamCalloutHtml = '';

            if (hasMyTeam) {

                const membersBadges = teamRegs.map(r => {

                    const m = lTeamMembers.find(mem => String(mem.id) === String(r.member_id)) || {};

                    const lotPill = r.lot_code ? `<span class="sched-lot-badge">Lot: ${escapeHtml(r.lot_code)}</span>` : '';

                    return `

                        <div class="sched-candidate-chip">

                            <i class="fas fa-user-circle text-blue"></i>

                            <bdi dir="auto"><b>${escapeHtml(m.name || 'Candidate')}</b></bdi>

                            <span class="sched-chest-badge">#${escapeHtml(m.chest_number || '—')}</span>

                            ${lotPill}

                        </div>

                    `;

                }).join('');



                teamCalloutHtml = `

                    <div class="sched-team-callout-card">

                        <div class="sched-team-callout-header">

                            <div class="flex items-c gap-2">

                                <i class="fas fa-users-cog"></i>

                                <span>My Team Candidates Competing (${teamRegs.length})</span>

                            </div>

                        </div>

                        <div class="sched-team-callout-members">

                            ${membersBadges}

                        </div>

                    </div>

                `;

            }



            // Card Classes

            let cardClasses = 'sched-card';

            if (hasMyTeam) cardClasses += ' is-my-team-card';

            if (st === 'deployed') cardClasses += ' is-live-card';

            if (!p.schedule_date && !p.schedule_time) cardClasses += ' is-unscheduled-card';



            html += `

                <div class="${cardClasses}">

                    <div class="sched-card-top">

                        <div class="sched-badges-group">

                            <span class="sched-code-badge">

                                ${escapeHtml(p.code || '—')}

                            </span>

                            <span class="sched-sec-badge">

                                ${escapeHtml(p.section || p.category || 'General')}

                            </span>

                            <span class="sched-type-badge">

                                ${escapeHtml(p.type || 'Stage')}

                            </span>

                            ${hasMyTeam ? '<span class="sched-my-team-star-pill"><i class="fas fa-star"></i> My Team Event</span>' : ''}

                        </div>



                        <div>

                            ${statusBadgeHtml}

                        </div>

                    </div>



                    <h4 class="sched-card-title">

                        <bdi dir="auto">${escapeHtml(p.name || 'Untitled Event')}</bdi>

                    </h4>



                    <div class="sched-meta-row">

                        <span class="sched-meta-chip" title="Stage / Venue Location">

                            <i class="fas fa-map-marker-alt text-red"></i>

                            <span>${escapeHtml(p.venue || p.stage || 'Main Stage')}</span>

                        </span>

                        <span class="sched-meta-chip" title="Scheduled Time Range">

                            <i class="far fa-clock text-blue"></i>

                            <span>${timeRangeStr}</span>

                        </span>

                        <span class="sched-meta-chip" title="Allocated Event Duration">

                            <i class="fas fa-hourglass-half text-amber"></i>

                            <span>${durMins} mins</span>

                        </span>

                    </div>



                    ${teamCalloutHtml}

                </div>

            `;

        });



        html += `

                </div>

            </div>

        `;

    });



    container.innerHTML = html;

}

window.renderLeaderScheduleView = renderLeaderScheduleView;

// ==============================================================================
// MOBILE UX CONTROLLERS (4+1 More Sheet, Collapsible Alerts, Sub-Tabs)
// ==============================================================================

window.syncMobileMoreUI = function() {
    const teamNameEl = document.getElementById('mobileSheetTeamName');
    const leaderNameEl = document.getElementById('mobileSheetLeaderName');
    const ptsValEl = document.getElementById('mobileSheetPointsVal');
    const srcPts = document.getElementById('tabBarTeamPoints');

    if (teamNameEl && typeof session !== 'undefined') {
        teamNameEl.innerText = session?.teamName ? `${session.teamName} Portal` : 'Team Portal';
    }
    if (leaderNameEl && typeof session !== 'undefined') {
        leaderNameEl.innerText = session?.leaderName ? `Leader: ${session.leaderName}` : 'Team Leader';
    }
    if (ptsValEl && srcPts) {
        ptsValEl.innerText = srcPts.innerText || '0.0 pts';
    }

    const resBadge = document.getElementById('tabBadgeResults');
    const notifBadge = document.getElementById('tabBadgeNotices');
    const graphBadge = document.getElementById('tabBadgeGraph');
    const chatBadge = document.getElementById('leaderChatBadge');

    const sheetRes = document.getElementById('mobileSheetResultsBadge');
    const sheetNotif = document.getElementById('mobileSheetNoticesBadge');
    const sheetGraph = document.getElementById('mobileSheetGraphBadge');
    const chatSubBadge = document.getElementById('noticesMobileChatBadge');
    const moreBadge = document.getElementById('mobileMoreBadge');

    const resVisible = resBadge && resBadge.style.display !== 'none' && Number(resBadge.innerText || 0) > 0;
    const notifVisible = notifBadge && notifBadge.style.display !== 'none' && (notifBadge.innerText || '0') !== '0';
    const graphVisible = graphBadge && graphBadge.style.display !== 'none';
    const chatVisible = chatBadge && chatBadge.style.display !== 'none' && (chatBadge.innerText || '0') !== '0';

    if (sheetRes) {
        sheetRes.style.display = resVisible ? 'inline-flex' : 'none';
        if (resVisible) sheetRes.innerText = resBadge.innerText;
    }
    if (sheetNotif) {
        sheetNotif.style.display = notifVisible ? 'inline-flex' : 'none';
        if (notifVisible) sheetNotif.innerText = notifBadge.innerText;
    }
    if (sheetGraph) {
        sheetGraph.style.display = graphVisible ? 'inline-flex' : 'none';
    }
    if (chatSubBadge) {
        chatSubBadge.style.display = chatVisible ? 'inline-flex' : 'none';
        if (chatVisible) chatSubBadge.innerText = chatBadge.innerText;
    }

    if (moreBadge) {
        if (notifVisible) {
            moreBadge.innerText = notifBadge.innerText;
            moreBadge.style.display = 'inline-flex';
            moreBadge.classList.add('tab-badge--danger');
        } else if (graphVisible) {
            moreBadge.innerText = 'LIVE';
            moreBadge.style.display = 'inline-flex';
            moreBadge.classList.remove('tab-badge--danger');
            moreBadge.style.background = 'var(--amber)';
            moreBadge.style.color = '#000';
        } else if (resVisible) {
            moreBadge.innerText = resBadge.innerText;
            moreBadge.style.display = 'inline-flex';
            moreBadge.classList.remove('tab-badge--danger');
            moreBadge.style.background = 'var(--amber)';
            moreBadge.style.color = '#000';
        } else {
            moreBadge.style.display = 'none';
        }
    }
};

window.toggleMobileMoreSheet = function() {
    const backdrop = document.getElementById('mobileMoreSheetBackdrop');
    const btn = document.getElementById('mobileMoreTabBtn');
    if (!backdrop) return;
    const isHidden = backdrop.classList.contains('hidden');
    if (isHidden) {
        syncMobileMoreUI();
        backdrop.classList.remove('hidden');
        if (btn) btn.setAttribute('aria-expanded', 'true');
    } else {
        closeMobileMoreSheet();
    }
};

window.closeMobileMoreSheet = function() {
    const backdrop = document.getElementById('mobileMoreSheetBackdrop');
    const btn = document.getElementById('mobileMoreTabBtn');
    if (backdrop) backdrop.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
};

window.toggleRosterAlertNames = function() {
    const box = document.getElementById('leaderUnenrolledListCollapse');
    const icon = document.getElementById('iconToggleUnenrolledNames');
    const label = document.getElementById('btnToggleUnenrolledLabel');
    if (!box) return;
    const willOpen = box.classList.contains('hidden');
    box.classList.toggle('hidden', !willOpen);
    if (icon) {
        icon.className = willOpen ? 'fas fa-chevron-up ml-1' : 'fas fa-chevron-down ml-1';
    }
    if (label) {
        const countMatch = (label.innerText || '').match(/\(\d+\)/);
        const suffix = countMatch ? ` ${countMatch[0]}` : '';
        label.innerText = willOpen ? `Hide List${suffix}` : `View List${suffix}`;
    }
};

window.jumpToAssignUnenrolled = function() {
    switchLeaderTab('registration');
    if (window.innerWidth <= 767 && typeof switchRegStudioMobileView === 'function') {
        switchRegStudioMobileView('progs');
    }
};

window.toggleMobileStudioQuotas = function() {
    const wrap = document.getElementById('regStudioQuotasWrap');
    const icon = document.getElementById('iconToggleMobileQuotas');
    if (!wrap) return;
    const isOpen = wrap.classList.toggle('is-open');
    if (icon) {
        icon.className = isOpen ? 'fas fa-chevron-up' : 'fas fa-chevron-down';
    }
};

window.toggleProgGuidanceDrawer = function() {
    const box = document.getElementById('progGuidanceBox');
    const icon = document.getElementById('iconToggleProgGuidance');
    if (!box) return;
    const isHidden = box.style.display === 'none' || !box.style.display;
    box.style.display = isHidden ? 'block' : 'none';
    if (icon) {
        icon.className = isHidden ? 'fas fa-chevron-up' : 'fas fa-chevron-down';
    }
};

window.toggleRegGuidance = function(btn) {
    if (document.getElementById('progGuidanceBox')) {
        window.toggleProgGuidanceDrawer();
        return;
    }
    if (!btn) return;
    const collapse = btn.nextElementSibling;
    if (!collapse) return;
    const isOpen = collapse.classList.toggle('is-open');
    const icons = btn.querySelectorAll('i');
    const arrow = icons[icons.length - 1];
    if (arrow) {
        arrow.className = isOpen ? 'fas fa-chevron-up' : 'fas fa-chevron-down';
    }
};

window.switchNoticesMobileView = function(view) {
    const grid = document.getElementById('noticesDeskGrid');
    const btnBcasts = document.getElementById('noticesMobileTabBcasts');
    const btnChat = document.getElementById('noticesMobileTabChat');
    if (!grid) return;

    if (view === 'chat') {
        grid.classList.remove('show-bcasts');
        grid.classList.add('show-chat');
        if (btnChat) btnChat.classList.add('active');
        if (btnBcasts) btnBcasts.classList.remove('active');
        if (typeof renderEmbeddedChatSpace === 'function') renderEmbeddedChatSpace();
    } else {
        grid.classList.remove('show-chat');
        grid.classList.add('show-bcasts');
        if (btnBcasts) btnBcasts.classList.add('active');
        if (btnChat) btnChat.classList.remove('active');
    }
};

// Also ensure openLeaderChatSpace switches mobile Notices sub-tab to chat if inside notices pane
(function() {
    if (typeof window.syncMobileMoreUI === 'function') {
        document.addEventListener('DOMContentLoaded', () => {
            setTimeout(syncMobileMoreUI, 200);
        });
    }
})();

// ── Leader Help & Instructions Modal System ─────────────────────────
const LEADER_HELP_TOPICS = {
    dashboard: {
        icon: '<i class="fas fa-crown text-amber"></i>',
        title: 'Team Command Desk',
        tag: 'Dashboard Guide',
        content: `
            <p>Welcome to your <strong>Team Command Desk</strong>. Here is how to navigate your festival portal:</p>
            <ul>
                <li><strong>KPI Metric Cards:</strong> Instantly check your assigned team strength, total event applications, confirmed entries, and items needing quota adjustment.</li>
                <li><strong>Championship Standings:</strong> Follow your team's live scoreboard trajectory and arena position across each round.</li>
                <li><strong>Official Slips &amp; Reports:</strong> Use the export buttons at the top to download or print your official team entry slips and performance breakdown PDF.</li>
                <li><strong>Quick Navigation:</strong> Jump directly to programme registration, roster verification, or master schedule calls.</li>
            </ul>
        `
    },
    registration: {
        icon: '<i class="fas fa-trophy text-blue"></i>',
        title: 'Programme Registration Studio',
        tag: 'Registration Instructions',
        content: `
            <div class="help-highlight-box">
                <i class="fas fa-info-circle text-blue mr-1"></i>
                <strong>Participation Rule:</strong> Every registered student must participate in at least one competition before roster submission.
            </div>
            <p><strong>Candidate Enrollment Steps:</strong></p>
            <ul>
                <li><strong>1. Browse Syllabus:</strong> Select any competition from the syllabus list by category (Junior / Senior) and type (Stage / Non-Stage).</li>
                <li><strong>2. Check Quotas:</strong> Ensure students do not exceed their individual quota limits:
                    <br>&bull; <em>Junior:</em> Max 2 Stage, 3 Non-Stage
                    <br>&bull; <em>Senior:</em> Max 3 Stage, 4 Non-Stage
                </li>
                <li><strong>3. Assign Candidates:</strong> Tap any eligible member to enroll. Nominations auto-save immediately to your local drafts.</li>
                <li><strong>4. Final Submission:</strong> When your roster is complete and compliant, click <strong>"Review &amp; Submit Whole Roster"</strong> to submit all entries to Central Administration.</li>
            </ul>
        `
    },
    students: {
        icon: '<i class="fas fa-user-graduate text-blue"></i>',
        title: 'Student Roster & Team Points',
        tag: 'Roster Guide & Instructions',
        content: `
            <div class="help-highlight-box">
                <i class="fas fa-hand-pointer text-blue mr-1"></i>
                <strong>Interactive Feature:</strong> Tap any student card to open full details of their registered competitions, stage venues, lot codes, and timetable call times.
            </div>
            <ul>
                <li><strong>Points Contribution:</strong> Review verified points earned by each candidate from completed and published events.</li>
                <li><strong>Filtering:</strong> Use the category filter buttons to quickly isolate Junior, Senior, or high-scoring students.</li>
                <li><strong>Roster Verification Audit:</strong> Review the compliance banner at the top. Once all students are enrolled, click <strong>"Sign-off &amp; Verify Roster"</strong> to certify your team's compliance.</li>
            </ul>
        `
    },
    schedule: {
        icon: '<i class="fas fa-calendar-alt text-blue"></i>',
        title: 'Programme Schedule & Timetable',
        tag: 'Schedule Instructions',
        content: `
            <p>Keep track of all live event calls and staging times for your team:</p>
            <ul>
                <li><strong>Master Timetable:</strong> View scheduled call times, assigned stages, venues, and stage coordinators.</li>
                <li><strong>Filter &amp; Search:</strong> Filter between Stage and Non-Stage programmes, or search by chest number or student name.</li>
                <li><strong>Lot Codes:</strong> Note the allocated lot numbers so students are prepared before their call time.</li>
                <li><strong>Export Schedule:</strong> Click <strong>"Export Schedule PDF"</strong> or <strong>"Direct Print"</strong> for offline distribution in your team camp.</li>
            </ul>
        `
    },
    results: {
        icon: '<i class="fas fa-award text-amber"></i>',
        title: 'Official Standings & Scoreboard',
        tag: 'Results Guide',
        content: `
            <p>Official competition outcomes and verified scoring:</p>
            <ul>
                <li><strong>Certified Marks:</strong> Only results verified and officially released by Central Administration are published here.</li>
                <li><strong>Points Breakdown:</strong> Track total points won, divided by Stage, Non-Stage, and Group events.</li>
                <li><strong>Podiums:</strong> Celebrate students earning 1st, 2nd, and 3rd place distinctions.</li>
                <li><strong>Certificate Details:</strong> Tap on any completed event to view individual lot scores and merit grade achievements.</li>
            </ul>
        `
    },
    notices: {
        icon: '<i class="fas fa-broadcast-tower text-blue"></i>',
        title: 'Communications & Live Desk',
        tag: 'Communications Guide',
        content: `
            <p>Direct communication hub between your team and Central Administration:</p>
            <ul>
                <li><strong>Official Broadcasts:</strong> Urgent notifications, circulars, venue changes, and festival announcements.</li>
                <li><strong>Live Admin Desk:</strong> Send real-time messages directly to festival desk officials for urgent clarifications or assistance.</li>
                <li><strong>Browser Push Notifications:</strong> Tap <strong>"Enable Push Alerts"</strong> to receive audible chimes and desktop alerts whenever Central Admin posts an alert or replies to your desk.</li>
            </ul>
        `
    }
};

window.openLeaderHelpModal = function(topicKey) {
    const topic = LEADER_HELP_TOPICS[topicKey] || LEADER_HELP_TOPICS.dashboard;
    const backdrop = document.getElementById('leaderHelpModalBackdrop');
    const iconEl = document.getElementById('leaderHelpModalIcon');
    const titleEl = document.getElementById('leaderHelpModalTitle');
    const tagEl = document.getElementById('leaderHelpModalTag');
    const bodyEl = document.getElementById('leaderHelpModalBody');

    if (iconEl) iconEl.innerHTML = topic.icon;
    if (titleEl) titleEl.innerText = topic.title;
    if (tagEl) tagEl.innerText = topic.tag;
    if (bodyEl) bodyEl.innerHTML = topic.content;

    if (backdrop) {
        backdrop.classList.remove('hidden');
        document.body.style.overflow = 'hidden';
    }
};

window.closeLeaderHelpModal = function() {
    const backdrop = document.getElementById('leaderHelpModalBackdrop');
    if (backdrop) {
        backdrop.classList.add('hidden');
        document.body.style.overflow = '';
    }
};

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (typeof window.closeLeaderHelpModal === 'function') window.closeLeaderHelpModal();
        if (typeof window.closeMobileMoreSheet === 'function') window.closeMobileMoreSheet();
    }
});




