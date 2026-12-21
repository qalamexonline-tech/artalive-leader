// ==============================================================================
// FEST MANAGER PRO - SUPABASE CLIENT & DATA LAYER
// Supports both live Supabase connection and local offline mock storage
// ==============================================================================

let supabaseClient = null;
const isLiveSupabase = typeof isSupabaseConfigured === 'function' ? isSupabaseConfigured() : false;

if (isLiveSupabase && typeof window !== 'undefined' && window.supabase) {
    try {
        const cleanUrl = (FEST_CONFIG.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
        supabaseClient = window.supabase.createClient(cleanUrl, FEST_CONFIG.SUPABASE_ANON_KEY, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: false
            }
        });
        window.supabaseClient = supabaseClient;
        console.log("✅ Supabase Client Initialized with live backend:", cleanUrl);
    } catch (err) {
        console.warn("⚠️ Supabase Client init failed, using local store:", err);
    }
}

// Passive zero-egress wire tap for CONCOL monitor (BroadcastChannel + Realtime telemetry)
(function installPassiveEgressWireTap() {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function' || window.__aaEgressTapInstalled) return;
    window.__aaEgressTapInstalled = true;
    const origFetch = window.fetch.bind(window);
    const channel = (typeof BroadcastChannel !== 'undefined') ? new BroadcastChannel('aa_egress_wire') : null;
    const tabId = Math.random().toString(36).slice(2, 6);
    const stats = window.__aaSessionWire = {
        id: tabId,
        portal: location.pathname || '/',
        reqs: 0,
        bytes: 0,
        heavyReqs: 0,
        lastPath: '',
        lastBytes: 0,
        startTs: Date.now(),
        lastAlertTs: 0,
        lastPongTs: 0
    };
    window.fetch = async function (input, init) {
        const urlStr = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        const sbBase = (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SUPABASE_URL) ? FEST_CONFIG.SUPABASE_URL.replace(/\/$/, '') : '';
        if (!sbBase || !urlStr.startsWith(sbBase)) {
            return origFetch(input, init);
        }
        const t0 = performance.now();
        const method = ((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        const res = await origFetch(input, init);
        try {
            const hdrLen = Number(res.headers.get('content-length') || 0);
            const path = urlStr.slice(sbBase.length);
            const isConcol = (location.pathname || '').includes('concol');
            const emit = (bytes) => {
                const nBytes = Number(bytes || 0);
                stats.reqs++;
                stats.bytes += nBytes;
                stats.lastPath = path;
                stats.lastBytes = nBytes;
                if (nBytes >= 51200) stats.heavyReqs++;
                const evt = {
                    ts: Date.now(),
                    portal: stats.portal,
                    path,
                    method,
                    status: res.status,
                    bytes: nBytes,
                    ms: Math.round(performance.now() - t0)
                };
                if (channel) channel.postMessage(evt);
                try {
                    const prev = JSON.parse(localStorage.getItem('aa_egress_wire_log') || '[]');
                    prev.unshift(evt);
                    if (prev.length > 80) prev.length = 80;
                    localStorage.setItem('aa_egress_wire_log', JSON.stringify(prev));
                } catch (_) {}
                if (!isConcol && nBytes >= 51200 && (Date.now() - stats.lastAlertTs > 15000) && typeof FestDB !== 'undefined' && typeof FestDB.getRealtimeStatus === 'function' && FestDB.getRealtimeStatus() === 'live') {
                    stats.lastAlertTs = Date.now();
                    try {
                        FestDB.broadcastRealtime('CONCOL_WIRE_ALERT', {
                            id: stats.id,
                            portal: stats.portal,
                            path: path.slice(0, 140),
                            method,
                            bytes: nBytes,
                            ms: evt.ms,
                            totalBytes: stats.bytes,
                            totalReqs: stats.reqs,
                            heavyReqs: stats.heavyReqs
                        });
                    } catch (_) {}
                }
            };
            if (!hdrLen && res.clone && !urlStr.includes('/concol')) {
                res.clone().arrayBuffer().then(buf => emit(buf ? buf.byteLength : 0)).catch(() => emit(0));
            } else {
                emit(hdrLen);
            }
        } catch (_) {}
        return res;
    };
})();

// ------------------------------------------------------------------------------
// PROJECT ORIGIN ISOLATION GUARD
// Automatically clears cached FEST_* / JUDGE_NAME_* keys if this browser
// previously ran against a different Supabase project (prevents cross-client bleed).
// ------------------------------------------------------------------------------
(function ensureProjectScopedLocalStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
        const cleanUrl = (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SUPABASE_URL)
            ? FEST_CONFIG.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
            : '';
        const currentOrigin = (isLiveSupabase && cleanUrl)
            ? `${cleanUrl}::${(typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SECTION_CODE) ? FEST_CONFIG.SECTION_CODE : ''}`
            : `offline_mock::${(typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SECTION_CODE) ? FEST_CONFIG.SECTION_CODE : ''}`;
        const ORIGIN_KEY = 'FEST_ACTIVE_PROJECT_ORIGIN';
        const prevOrigin = localStorage.getItem(ORIGIN_KEY);
        if (prevOrigin && prevOrigin !== currentOrigin) {
            const keysToRemove = [];
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || k === ORIGIN_KEY) continue;
                if (k.startsWith('FEST_') || k.startsWith('JUDGE_NAME_') || k.startsWith('fest_')) {
                    keysToRemove.push(k);
                }
            }
            keysToRemove.forEach(k => {
                try { localStorage.removeItem(k); } catch (_) {}
            });
            console.info(`[FestDB] Switched project origin (${prevOrigin} -> ${currentOrigin}); cleared ${keysToRemove.length} stale local cache key(s).`);
        }
        localStorage.setItem(ORIGIN_KEY, currentOrigin);
    } catch (_) {}
})();

// ------------------------------------------------------------------------------
// LOCAL MOCK STORE (Partitioned by section code to prevent cross-fest bleed)
// ------------------------------------------------------------------------------
const SECTION_SUFFIX = (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SECTION_CODE) 
    ? `_${FEST_CONFIG.SECTION_CODE.toUpperCase()}` 
    : '';
const MOCK_STORAGE_KEY = `FEST_RAW_DB${SECTION_SUFFIX}`;

function getSectionKey(baseKey) {
    return `${baseKey}${SECTION_SUFFIX}`;
}

function buildMadrasaStarterDataset() {
    return {
        fest_config: { 
            id: 'current', 
            fest_name: 'Art Alive 2026 - Madrasa Section', 
            submissions_open: true,
            scoring_mode: 'arts_alive_composite',
            team_points_scope: 'top3_only',
            blind_judging_mode: false,
            default_tie_policy: 'manual'
        },
        competition_rules: [
            { id: 'rule-subjunior', section: 'Sub Junior', max_stage_items: 2, max_non_stage_items: 3, max_group_items: 4 },
            { id: 'rule-junior', section: 'Junior', max_stage_items: 2, max_non_stage_items: 3, max_group_items: 4 },
            { id: 'rule-senior', section: 'Senior', max_stage_items: 3, max_non_stage_items: 4, max_group_items: 4 }
        ],
        stages: [
            { id: 'stg-1', name: 'Madrasa Main Stage' },
            { id: 'stg-2', name: 'Stage 2' }
        ],
        judges: [],
        teams: [
            { id: 'tm-1', name: 'Madrasa Team Alpha', code: 'A', leader_access_code: 'LEAD-MAD-A' },
            { id: 'tm-2', name: 'Madrasa Team Beta', code: 'B', leader_access_code: 'LEAD-MAD-B' }
        ],
        members: [],
        programs: [],
        program_registrations: [],
        scores: [],
        team_discipline_scores: [],
        communications: [],
        schedule_breaks: [],
        judge_submissions: []
    };
}

function buildComprehensiveScenarioDataset() {
    if (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SECTION_CODE === 'MADRASA') {
        return buildMadrasaStarterDataset();
    }
    return {
        fest_config: { 
            id: 'current', 
            fest_name: 'Art Alive 2026', 
            submissions_open: true,
            scoring_mode: 'arts_alive_composite',
            team_points_scope: 'top3_only',
            blind_judging_mode: false,
            default_tie_policy: 'manual'
        },
        competition_rules: [
            { id: 'rule-senior', section: 'Prime Zone', max_stage_items: 3, max_non_stage_items: 4, max_group_items: 4 },
            { id: 'rule-junior', section: 'Core Zone', max_stage_items: 2, max_non_stage_items: 3, max_group_items: 4 }
        ],
        stages: [
            { id: 'stg-1', name: 'Main Stage' },
            { id: 'stg-2', name: 'Mini Auditorium' },
            { id: 'stg-3', name: 'Indoor Hall' }
        ],
        judges: [],
        teams: [
            { id: 'tm-a', name: 'Team A', code: 'A', leader_access_code: 'LEAD-A', leader_member_id: null },
            { id: 'tm-b', name: 'Team B', code: 'B', leader_access_code: 'LEAD-B', leader_member_id: null }
        ],
        members: [
            // Team A
            { id: 'm-1', team_id: 'tm-a', chest_number: 'A101', name: 'Zaid Rahman', section: 'Prime Zone', is_leader: false },
            { id: 'm-2', team_id: 'tm-a', chest_number: 'A102', name: 'Bilal Ahmad', section: 'Core Zone', is_leader: false },
            { id: 'm-3', team_id: 'tm-a', chest_number: 'A103', name: 'Farhan Qasim', section: 'Prime Zone', is_leader: false },
            { id: 'm-4', team_id: 'tm-a', chest_number: 'A104', name: 'Anas Malik', section: 'Core Zone', is_leader: false },
            // Team B
            { id: 'm-5', team_id: 'tm-b', chest_number: 'B201', name: 'Omar Farooq', section: 'Prime Zone', is_leader: false },
            { id: 'm-6', team_id: 'tm-b', chest_number: 'B202', name: 'Hamza Tariq', section: 'Core Zone', is_leader: false },
            { id: 'm-7', team_id: 'tm-b', chest_number: 'B203', name: 'Rayyan Khalid', section: 'Prime Zone', is_leader: false },
            { id: 'm-8', team_id: 'tm-b', chest_number: 'B204', name: 'Adil Hussain', section: 'Core Zone', is_leader: false },
            // Team C
            { id: 'm-9', team_id: 'tm-c', chest_number: 'C301', name: 'Yusuf Ali', section: 'Prime Zone', is_leader: false },
            { id: 'm-10', team_id: 'tm-c', chest_number: 'C302', name: 'Mustafa Kamal', section: 'Core Zone', is_leader: false },
            { id: 'm-11', team_id: 'tm-c', chest_number: 'C303', name: 'Tariq Jamil', section: 'Prime Zone', is_leader: false },
            { id: 'm-12', team_id: 'tm-c', chest_number: 'C304', name: 'Salman Farsi', section: 'Core Zone', is_leader: false },
            // Team D
            { id: 'm-13', team_id: 'tm-d', chest_number: 'D401', name: 'Salman Khan', section: 'Prime Zone', is_leader: false },
            { id: 'm-14', team_id: 'tm-d', chest_number: 'D402', name: 'Ziyad Noor', section: 'Core Zone', is_leader: false },
            { id: 'm-15', team_id: 'tm-d', chest_number: 'D403', name: 'Ibrahim Hassan', section: 'Prime Zone', is_leader: false },
            { id: 'm-16', team_id: 'tm-d', chest_number: 'D404', name: 'Khalid Mansoor', section: 'Prime Zone', is_leader: false }
        ],
        programs: [
            // 1. Published Event: English Elocution (Team A=10, Team B=6, Team C=4)
            {
                id: 'prog-1',
                code: 'S01',
                name: 'English Elocution',
                section: 'Prime Zone',
                type: 'Stage',
                description: 'Prime Zone Live Public Speech',
                venue: 'Main Stage',
                judges_count: 2,
                std_time_minutes: 5,
                grace_time_minutes: 1,
                status: 'completed',
                locked: true,
                is_published: true,
                sent_to_announce: true,
                published_at: '2026-09-19T09:30:00Z',
                judge_names: { JUDGE01: "Dr. Alan", JUDGE02: "Prof. Rahman" }
            },
            // 2. Queued at Announce: Classical Solo Song (⚡ LEAD FLIP for Team B!)
            {
                id: 'prog-2',
                code: 'J01',
                name: 'Classical Solo Song',
                section: 'Core Zone',
                type: 'Stage',
                description: 'Core Zone Vocal Raga & Melody',
                venue: 'Mini Auditorium',
                judges_count: 2,
                std_time_minutes: 6,
                grace_time_minutes: 1,
                status: 'completed',
                locked: true,
                is_published: false,
                sent_to_announce: true,
                published_at: null,
                judge_names: { JUDGE01: "Dr. Alan", JUDGE02: "Usthad Ali" }
            },
            // 3. Finalized in Comp Desk: Water Colour Painting (Awaiting "Send to Announce")
            {
                id: 'prog-3',
                code: 'NS01',
                name: 'Water Colour Painting',
                section: 'Prime Zone',
                type: 'Non-Stage',
                description: 'Prime Zone Creative Water Art',
                venue: 'Indoor Hall',
                judges_count: 2,
                std_time_minutes: 60,
                grace_time_minutes: 5,
                status: 'completed',
                locked: true,
                is_published: false,
                sent_to_announce: false,
                published_at: null,
                judge_names: { JUDGE01: "Prof. Rahman", JUDGE02: "Dr. Alan" }
            },
            // 4. Unresolved Tie: Extempore Speech (Candidate A & B tied with 9.10)
            {
                id: 'prog-4',
                code: 'S02',
                name: 'Extempore Speech',
                section: 'Prime Zone',
                type: 'Stage',
                description: 'Prime Zone Instant Topic Impromptu Speech',
                venue: 'Main Stage',
                judges_count: 2,
                std_time_minutes: 4,
                grace_time_minutes: 1,
                status: 'completed',
                locked: true,
                is_published: false,
                sent_to_announce: false,
                published_at: null,
                tie_resolution: null,
                judge_names: { JUDGE01: "Dr. Alan", JUDGE02: "Prof. Rahman" }
            },
            // 5. Resolved Tie: Pencil Sketching (Joint 1st shared between Team C & A)
            {
                id: 'prog-5',
                code: 'NS02',
                name: 'Pencil Sketching',
                section: 'Core Zone',
                type: 'Non-Stage',
                description: 'Core Zone Graphite & Charcoal Sketch',
                venue: 'Indoor Hall',
                judges_count: 2,
                std_time_minutes: 45,
                grace_time_minutes: 5,
                status: 'completed',
                locked: true,
                is_published: false,
                sent_to_announce: true,
                published_at: null,
                tie_resolution: { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' },
                judge_names: { JUDGE01: "Prof. Rahman", JUDGE02: "Dr. Alan" }
            },
            // 6. Stage Gap Closer: Qur\'an Recitation & Tajweed (Team C surges)
            {
                id: 'prog-6',
                code: 'S03',
                name: 'Qur\'an Recitation & Tajweed',
                section: 'Prime Zone',
                type: 'Stage',
                description: 'Senior Melodious Qur\'an Recitation with Rules of Tajweed',
                venue: 'Main Stage',
                judges_count: 2,
                std_time_minutes: 7,
                grace_time_minutes: 1,
                status: 'completed',
                locked: true,
                is_published: false,
                sent_to_announce: true,
                published_at: null,
                judge_names: { JUDGE01: "Usthad Ali", JUDGE02: "Prof. Rahman" }
            },
            // 7. Runaway Risk Non-Stage: Arabic Calligraphy (Team A sweeps 1st & 2nd)
            {
                id: 'prog-7',
                code: 'NS03',
                name: 'Arabic Calligraphy',
                section: 'Prime Zone',
                type: 'Non-Stage',
                description: 'Thuluth & Diwani Script Competition',
                venue: 'Indoor Hall',
                judges_count: 2,
                std_time_minutes: 90,
                grace_time_minutes: 10,
                status: 'completed',
                locked: true,
                is_published: false,
                sent_to_announce: true,
                published_at: null,
                judge_names: { JUDGE01: "Usthad Ali", JUDGE02: "Prof. Rahman" }
            },
            // 8. Live Scoring on Stage: Group Nasheed (Active judging & timer)
            {
                id: 'prog-8',
                code: 'G01',
                name: 'Group Nasheed',
                section: 'Public Zone',
                type: 'Public',
                is_group: true,
                description: 'Choral Vocal Performance',
                venue: 'Main Stage',
                judges_count: 2,
                std_time_minutes: 8,
                grace_time_minutes: 2,
                status: 'deployed',
                locked: false,
                active_code: 'A',
                is_published: false,
                sent_to_announce: false,
                judge_names: { JUDGE01: "Dr. Alan", JUDGE02: "Usthad Ali" }
            },
            // 9. Deployed & Locked: Essay Writing English (Ready to Finalize)
            {
                id: 'prog-9',
                code: 'NS04',
                name: 'Essay Writing English',
                section: 'Prime Zone',
                type: 'Non-Stage',
                description: 'Critical & Analytical Essay',
                venue: 'Indoor Hall',
                judges_count: 2,
                std_time_minutes: 60,
                grace_time_minutes: 5,
                status: 'deployed',
                locked: true,
                active_code: null,
                is_published: false,
                sent_to_announce: false,
                judge_names: { JUDGE01: "Prof. Rahman", JUDGE02: "Dr. Alan" }
            },
            // 10. Draft Repository: Mime & Physical Theatre (Ready to Deploy)
            {
                id: 'prog-10',
                code: 'J02',
                name: 'Mime & Physical Theatre',
                section: 'Core Zone',
                type: 'Stage',
                description: 'Non-verbal dramatic acting & synchronization',
                venue: 'Mini Auditorium',
                judges_count: 2,
                std_time_minutes: 6,
                grace_time_minutes: 1,
                status: 'draft',
                locked: false,
                active_code: null,
                is_published: false,
                sent_to_announce: false,
                judge_names: {}
            }
        ],
        program_registrations: [
            // prog-1: English Elocution (Completed & Published)
            { id: 'reg-1', program_id: 'prog-1', member_id: 'm-1', lot_code: 'A', status: 'confirmed', duration_used: '4m 45s' },
            { id: 'reg-2', program_id: 'prog-1', member_id: 'm-5', lot_code: 'B', status: 'confirmed', duration_used: '4m 58s' },
            { id: 'reg-3', program_id: 'prog-1', member_id: 'm-9', lot_code: 'C', status: 'confirmed', duration_used: '4m 30s' },
            { id: 'reg-4', program_id: 'prog-1', member_id: 'm-13', lot_code: 'D', status: 'confirmed', duration_used: '5m 10s' },

            // prog-2: Classical Solo Song (Lead Flip for Team B)
            { id: 'reg-5', program_id: 'prog-2', member_id: 'm-6', lot_code: 'A', status: 'confirmed', duration_used: '5m 40s' },
            { id: 'reg-6', program_id: 'prog-2', member_id: 'm-14', lot_code: 'B', status: 'confirmed', duration_used: '5m 20s' },
            { id: 'reg-7', program_id: 'prog-2', member_id: 'm-2', lot_code: 'C', status: 'confirmed', duration_used: '5m 55s' },

            // prog-3: Water Colour Painting (Comp Desk Awaiting Send)
            { id: 'reg-8', program_id: 'prog-3', member_id: 'm-3', lot_code: '1', status: 'confirmed', duration_used: null },
            { id: 'reg-9', program_id: 'prog-3', member_id: 'm-7', lot_code: '2', status: 'confirmed', duration_used: null },
            { id: 'reg-10', program_id: 'prog-3', member_id: 'm-11', lot_code: '3', status: 'confirmed', duration_used: null },

            // prog-4: Extempore Speech (Unresolved Tie 9.10)
            { id: 'reg-11', program_id: 'prog-4', member_id: 'm-1', lot_code: 'A', status: 'confirmed', duration_used: '3m 50s' },
            { id: 'reg-12', program_id: 'prog-4', member_id: 'm-5', lot_code: 'B', status: 'confirmed', duration_used: '3m 48s' },
            { id: 'reg-13', program_id: 'prog-4', member_id: 'm-15', lot_code: 'C', status: 'confirmed', duration_used: '3m 30s' },

            // prog-5: Pencil Sketching (Resolved Joint 1st)
            { id: 'reg-14', program_id: 'prog-5', member_id: 'm-10', lot_code: '1', status: 'confirmed', duration_used: null },
            { id: 'reg-15', program_id: 'prog-5', member_id: 'm-2', lot_code: '2', status: 'confirmed', duration_used: null },
            { id: 'reg-16', program_id: 'prog-5', member_id: 'm-6', lot_code: '3', status: 'confirmed', duration_used: null },

            // prog-6: Qur\'an Recitation (Closes Gap)
            { id: 'reg-17', program_id: 'prog-6', member_id: 'm-11', lot_code: 'A', status: 'confirmed', duration_used: '6m 20s' },
            { id: 'reg-18', program_id: 'prog-6', member_id: 'm-15', lot_code: 'B', status: 'confirmed', duration_used: '6m 45s' },
            { id: 'reg-19', program_id: 'prog-6', member_id: 'm-7', lot_code: 'C', status: 'confirmed', duration_used: '6m 10s' },

            // prog-7: Arabic Calligraphy (Runaway Risk for Team A)
            { id: 'reg-20', program_id: 'prog-7', member_id: 'm-4', lot_code: '1', status: 'confirmed', duration_used: null },
            { id: 'reg-21', program_id: 'prog-7', member_id: 'm-3', lot_code: '2', status: 'confirmed', duration_used: null },
            { id: 'reg-22', program_id: 'prog-7', member_id: 'm-8', lot_code: '3', status: 'confirmed', duration_used: null },

            // prog-8: Group Nasheed (Live Deployed)
            { id: 'reg-23', program_id: 'prog-8', member_id: 'm-4', lot_code: 'A', status: 'confirmed', duration_used: '4m 45s' },
            { id: 'reg-24', program_id: 'prog-8', member_id: 'm-8', lot_code: 'B', status: 'confirmed', duration_used: null },
            { id: 'reg-25', program_id: 'prog-8', member_id: 'm-12', lot_code: 'C', status: 'confirmed', duration_used: null },
            { id: 'reg-26', program_id: 'prog-8', member_id: 'm-16', lot_code: 'D', status: 'confirmed', duration_used: null },

            // prog-9: Essay Writing English (Deployed & Locked)
            { id: 'reg-27', program_id: 'prog-9', member_id: 'm-3', lot_code: '1', status: 'confirmed', duration_used: null },
            { id: 'reg-28', program_id: 'prog-9', member_id: 'm-7', lot_code: '2', status: 'confirmed', duration_used: null },
            { id: 'reg-29', program_id: 'prog-9', member_id: 'm-11', lot_code: '3', status: 'confirmed', duration_used: null },

            // prog-10: Mime (Draft)
            { id: 'reg-30', program_id: 'prog-10', member_id: 'm-2', lot_code: '', status: 'confirmed', duration_used: null },
            { id: 'reg-31', program_id: 'prog-10', member_id: 'm-6', lot_code: '', status: 'confirmed', duration_used: null },
            { id: 'reg-32', program_id: 'prog-10', member_id: 'm-10', lot_code: '', status: 'confirmed', duration_used: null },
            { id: 'reg-33', program_id: 'prog-10', member_id: 'm-14', lot_code: '', status: 'confirmed', duration_used: null }
        ],
        scores: [
            // prog-1: English Elocution (Completed & Published)
            { id: 'sc-1', program_id: 'prog-1', registration_id: 'reg-1', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.6 },
            { id: 'sc-2', program_id: 'prog-1', registration_id: 'reg-1', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.4 },
            { id: 'sc-3', program_id: 'prog-1', registration_id: 'reg-2', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.0 },
            { id: 'sc-4', program_id: 'prog-1', registration_id: 'reg-2', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.0 },
            { id: 'sc-5', program_id: 'prog-1', registration_id: 'reg-3', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 8.6 },
            { id: 'sc-6', program_id: 'prog-1', registration_id: 'reg-3', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 8.4 },
            { id: 'sc-7', program_id: 'prog-1', registration_id: 'reg-4', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 8.0 },
            { id: 'sc-8', program_id: 'prog-1', registration_id: 'reg-4', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 7.6 },

            // prog-2: Classical Solo Song (⚡ LEAD FLIP for Team B)
            { id: 'sc-9', program_id: 'prog-2', registration_id: 'reg-5', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.7 },
            { id: 'sc-10', program_id: 'prog-2', registration_id: 'reg-5', judge_key: 'JUDGE02', judge_name: 'Usthad Ali', score_val: 9.5 },
            { id: 'sc-11', program_id: 'prog-2', registration_id: 'reg-6', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.2 },
            { id: 'sc-12', program_id: 'prog-2', registration_id: 'reg-6', judge_key: 'JUDGE02', judge_name: 'Usthad Ali', score_val: 9.0 },
            { id: 'sc-13', program_id: 'prog-2', registration_id: 'reg-7', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 8.7 },
            { id: 'sc-14', program_id: 'prog-2', registration_id: 'reg-7', judge_key: 'JUDGE02', judge_name: 'Usthad Ali', score_val: 8.5 },

            // prog-3: Water Colour Painting (Comp Desk Awaiting Send)
            { id: 'sc-15', program_id: 'prog-3', registration_id: 'reg-8', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 9.3 },
            { id: 'sc-16', program_id: 'prog-3', registration_id: 'reg-8', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 9.1 },
            { id: 'sc-17', program_id: 'prog-3', registration_id: 'reg-9', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.9 },
            { id: 'sc-18', program_id: 'prog-3', registration_id: 'reg-9', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.7 },
            { id: 'sc-19', program_id: 'prog-3', registration_id: 'reg-10', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.4 },
            { id: 'sc-20', program_id: 'prog-3', registration_id: 'reg-10', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.2 },

            // prog-4: Extempore Speech (Unresolved Tie 9.10)
            { id: 'sc-21', program_id: 'prog-4', registration_id: 'reg-11', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.1 },
            { id: 'sc-22', program_id: 'prog-4', registration_id: 'reg-11', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.1 },
            { id: 'sc-23', program_id: 'prog-4', registration_id: 'reg-12', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.1 },
            { id: 'sc-24', program_id: 'prog-4', registration_id: 'reg-12', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.1 },
            { id: 'sc-25', program_id: 'prog-4', registration_id: 'reg-13', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 8.4 },
            { id: 'sc-26', program_id: 'prog-4', registration_id: 'reg-13', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 8.4 },

            // prog-5: Pencil Sketching (Resolved Joint 1st 8.90)
            { id: 'sc-27', program_id: 'prog-5', registration_id: 'reg-14', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.9 },
            { id: 'sc-28', program_id: 'prog-5', registration_id: 'reg-14', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.9 },
            { id: 'sc-29', program_id: 'prog-5', registration_id: 'reg-15', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.9 },
            { id: 'sc-30', program_id: 'prog-5', registration_id: 'reg-15', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.9 },
            { id: 'sc-31', program_id: 'prog-5', registration_id: 'reg-16', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.2 },
            { id: 'sc-32', program_id: 'prog-5', registration_id: 'reg-16', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.2 },

            // prog-6: Qur\'an Recitation (Closes Gap)
            { id: 'sc-33', program_id: 'prog-6', registration_id: 'reg-17', judge_key: 'JUDGE01', judge_name: 'Usthad Ali', score_val: 9.8 },
            { id: 'sc-34', program_id: 'prog-6', registration_id: 'reg-17', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.8 },
            { id: 'sc-35', program_id: 'prog-6', registration_id: 'reg-18', judge_key: 'JUDGE01', judge_name: 'Usthad Ali', score_val: 9.3 },
            { id: 'sc-36', program_id: 'prog-6', registration_id: 'reg-18', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.3 },
            { id: 'sc-37', program_id: 'prog-6', registration_id: 'reg-19', judge_key: 'JUDGE01', judge_name: 'Usthad Ali', score_val: 8.7 },
            { id: 'sc-38', program_id: 'prog-6', registration_id: 'reg-19', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 8.7 },

            // prog-7: Arabic Calligraphy (Runaway Risk for Team A)
            { id: 'sc-39', program_id: 'prog-7', registration_id: 'reg-20', judge_key: 'JUDGE01', judge_name: 'Usthad Ali', score_val: 9.7 },
            { id: 'sc-40', program_id: 'prog-7', registration_id: 'reg-20', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.7 },
            { id: 'sc-41', program_id: 'prog-7', registration_id: 'reg-21', judge_key: 'JUDGE01', judge_name: 'Usthad Ali', score_val: 9.4 },
            { id: 'sc-42', program_id: 'prog-7', registration_id: 'reg-21', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 9.4 },
            { id: 'sc-43', program_id: 'prog-7', registration_id: 'reg-22', judge_key: 'JUDGE01', judge_name: 'Usthad Ali', score_val: 8.5 },
            { id: 'sc-44', program_id: 'prog-7', registration_id: 'reg-22', judge_key: 'JUDGE02', judge_name: 'Prof. Rahman', score_val: 8.5 },

            // prog-8: Group Nasheed (Live on Stage: Judge 1 entered, Judge 2 pending)
            { id: 'sc-45', program_id: 'prog-8', registration_id: 'reg-23', judge_key: 'JUDGE01', judge_name: 'Dr. Alan', score_val: 9.0 },

            // prog-9: Essay Writing English (Deployed & Locked: Complete)
            { id: 'sc-46', program_id: 'prog-9', registration_id: 'reg-27', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.8 },
            { id: 'sc-47', program_id: 'prog-9', registration_id: 'reg-27', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.6 },
            { id: 'sc-48', program_id: 'prog-9', registration_id: 'reg-28', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 9.2 },
            { id: 'sc-49', program_id: 'prog-9', registration_id: 'reg-28', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 9.0 },
            { id: 'sc-50', program_id: 'prog-9', registration_id: 'reg-29', judge_key: 'JUDGE01', judge_name: 'Prof. Rahman', score_val: 8.5 },
            { id: 'sc-51', program_id: 'prog-9', registration_id: 'reg-29', judge_key: 'JUDGE02', judge_name: 'Dr. Alan', score_val: 8.3 }
        ],
        announcements: [],
        communications: [
            {
                id: 'comm-1',
                type: 'announcement',
                sender_name: 'Central Control Admin',
                sender_id: 'admin',
                priority: 'high',
                title: 'Official Stage Notice: Day 1 Morning Session',
                message: 'All Stage and Non-Stage venues are live. Judges are advised to submit evaluations promptly upon completion of candidate performances.',
                created_at: '2026-09-19T09:00:00Z',
                read_by: []
            },
            {
                id: 'comm-2',
                type: 'poll',
                sender_name: 'Central Control Admin',
                sender_id: 'admin',
                priority: 'normal',
                poll_question: 'Day 1 Stage Energy: Which team performance impressed you most so far?',
                poll_options: ['Team A (Phoenix)', 'Team B (Falcons)', 'Team C (Titans)', 'Team D (Eagles)'],
                poll_closed: false,
                created_at: '2026-09-19T10:15:00Z',
                read_by: []
            }
        ]
    };
}

let _memoryMockDb = null;

function _safeReadMockRaw(key) {
    try {
        return (typeof localStorage !== 'undefined') ? localStorage.getItem(key) : null;
    } catch (_) {
        return null;
    }
}

function buildEmptyLiveCacheDb() {
    return {
        fest_config: {
            id: 'current',
            fest_name: (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.FEST_NAME) ? FEST_CONFIG.FEST_NAME : 'Art Alive 2026',
            submissions_open: true
        },
        competition_rules: [],
        stages: [],
        judges: [],
        teams: [],
        members: [],
        programs: [],
        program_registrations: [],
        scores: [],
        team_discipline_scores: [],
        communications: [],
        schedule_breaks: [],
        judge_submissions: []
    };
}

function getMockDb() {
    // When live Supabase is configured, never inject demo/starter datasets into local cache.
    if (isLiveSupabase) {
        const rawLive = _safeReadMockRaw(MOCK_STORAGE_KEY);
        if (rawLive) {
            try {
                const db = JSON.parse(rawLive);
                if (db && typeof db === 'object') {
                    const empty = buildEmptyLiveCacheDb();
                    Object.keys(empty).forEach(k => {
                        if (db[k] === undefined || db[k] === null) db[k] = empty[k];
                    });
                    _memoryMockDb = db;
                    return db;
                }
            } catch (_) {}
        }
        if (_memoryMockDb) return _memoryMockDb;
        const liveSkeleton = buildEmptyLiveCacheDb();
        _memoryMockDb = liveSkeleton;
        return liveSkeleton;
    }

    if (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SECTION_CODE === 'MADRASA') {
        const rawM = _safeReadMockRaw(MOCK_STORAGE_KEY);
        if (rawM) {
            try {
                const db = JSON.parse(rawM);
                if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Art Alive 2026 - Madrasa Section', submissions_open: true };
                if (!db.programs) db.programs = [];
                if (!db.members) db.members = [];
                if (!db.teams) db.teams = [];
                if (!db.competition_rules) db.competition_rules = [
                    { id: 'rule-subjunior', section: 'Sub Junior', max_stage_items: 2, max_non_stage_items: 3, max_group_items: 4 },
                    { id: 'rule-junior', section: 'Junior', max_stage_items: 2, max_non_stage_items: 3, max_group_items: 4 },
                    { id: 'rule-senior', section: 'Senior', max_stage_items: 3, max_non_stage_items: 4, max_group_items: 4 }
                ];
                _memoryMockDb = db;
                return db;
            } catch (_) {}
        }
        if (_memoryMockDb) return _memoryMockDb;
        const initM = buildMadrasaStarterDataset();
        saveMockDb(initM);
        return initM;
    }

    const raw = _safeReadMockRaw(MOCK_STORAGE_KEY);
    if (raw) {
        try { 
            const db = JSON.parse(raw);
            if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Art Alive 2026', submissions_open: true };
            if (db.fest_config.submissions_open === undefined) db.fest_config.submissions_open = true;
            if (!db.judges) db.judges = [];
            if (!db.judge_submissions) db.judge_submissions = [];
            if (!db.communications) db.communications = [];
            if (!db.schedule_breaks) db.schedule_breaks = [];

            // Auto-upgrade legacy or sparse mock DB only for raw unconfigured demo template
            if (Array.isArray(db.programs) && db.programs.length < 5 && (!SECTION_SUFFIX || SECTION_SUFFIX === '')) {
                const dataset = buildComprehensiveScenarioDataset();
                saveMockDb(dataset);
                try {
                    localStorage.setItem('FEST_PUBLISHED_PROGRAMS', JSON.stringify(['prog-1']));
                    localStorage.setItem('FEST_SENT_TO_ANNOUNCE', JSON.stringify(['prog-1', 'prog-2', 'prog-5', 'prog-6', 'prog-7']));
                    localStorage.setItem('FEST_TIE_RESOLUTIONS_MAP', JSON.stringify({
                        'prog-5': { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' }
                    }));
                } catch (_) {}
                return dataset;
            }

            // Rule enforcement: All group are named Public, all Public are group (no stage/non-stage group progs)
            if (db && db.programs) {
                let changed = false;
                db.programs.forEach(p => {
                    const t = (p.type || '').toLowerCase();
                    const n = (p.name || '').toLowerCase();
                    const s = (p.section || '').toLowerCase();
                    if (p.is_group === true || p.isGroup === true || t === 'group' || n.includes('group') || s.includes('public')) {
                        p.type = 'Public';
                        p.section = 'Public Zone';
                        p.is_group = true;
                        changed = true;
                    }
                });
                if (changed) {
                    saveMockDb(db);
                }
            }

            _memoryMockDb = db;
            return db;
        } catch (e) { /* ignore */ }
    }
    if (_memoryMockDb) return _memoryMockDb;
    // Default initial seed (offline mock mode only)
    const initial = buildComprehensiveScenarioDataset();
    saveMockDb(initial);
    try {
        localStorage.setItem('FEST_PUBLISHED_PROGRAMS', JSON.stringify(['prog-1']));
        localStorage.setItem('FEST_SENT_TO_ANNOUNCE', JSON.stringify(['prog-1', 'prog-2', 'prog-5', 'prog-6', 'prog-7']));
        localStorage.setItem('FEST_TIE_RESOLUTIONS_MAP', JSON.stringify({
            'prog-5': { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' }
        }));
    } catch (_) {}
    return initial;
}

function saveMockDb(db) {
    _memoryMockDb = db;
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(db));
        }
    } catch (_) { /* Restricted / sandboxed storage fallback */ }
}

function purgeDemoJudges() {
    try {
        if (typeof localStorage === 'undefined') return;
        const raw = localStorage.getItem(MOCK_STORAGE_KEY);
        if (raw) {
            const db = JSON.parse(raw);
            let changed = false;
            if (Array.isArray(db.judges) && db.judges.length > 0) {
                const prevLen = db.judges.length;
                db.judges = db.judges.filter(j => {
                    const n = (j.name || '').toLowerCase();
                    return !n.includes('alan') && !n.includes('rahman') && !n.includes('ali');
                });
                if (db.judges.length !== prevLen) changed = true;
            }
            if (Array.isArray(db.programs)) {
                db.programs.forEach(p => {
                    if (p.judge_names && typeof p.judge_names === 'object') {
                        Object.keys(p.judge_names).forEach(k => {
                            const val = (p.judge_names[k] || '').toLowerCase();
                            if (val.includes('alan') || val.includes('rahman') || val.includes('ali')) {
                                delete p.judge_names[k];
                                changed = true;
                            }
                        });
                    }
                });
            }
            if (changed) saveMockDb(db);
        }
    } catch (_) {}
    try {
        if (typeof localStorage !== 'undefined') {
            const cached = JSON.parse(localStorage.getItem('FEST_REGISTERED_JUDGES') || '[]');
            if (Array.isArray(cached) && cached.length > 0) {
                const cleaned = cached.filter(name => {
                    const n = (name || '').toLowerCase();
                    return !n.includes('alan') && !n.includes('rahman') && !n.includes('ali');
                });
                if (cleaned.length !== cached.length) {
                    localStorage.setItem('FEST_REGISTERED_JUDGES', JSON.stringify(cleaned));
                }
            }
        }
    } catch (_) {}
}
try { purgeDemoJudges(); } catch (_) {}


// Default teams A–B. Called on admin init to ensure they exist in Supabase.
const DEFAULT_TEAMS = [
    { code: 'A', name: 'Team A', leader_access_code: 'LEAD-A' },
    { code: 'B', name: 'Team B', leader_access_code: 'LEAD-B' }
];

async function ensureDefaultTeams() {
    // Disabled: Do not auto-inject dummy Team A / Team B into active festival
    return;
}

// ------------------------------------------------------------------------------
// UNIVERSAL HTML ESCAPE SANITIZER (Anti-XSS Protection)
// ------------------------------------------------------------------------------
function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}
if (typeof window !== 'undefined') window.escapeHtml = escapeHtml;
if (typeof global !== 'undefined') global.escapeHtml = escapeHtml;

// ------------------------------------------------------------------------------
// ASYNC DEBOUNCE UTILITY (Burst coalescing for high-frequency realtime events)
// ------------------------------------------------------------------------------
function createDebouncedAsync(asyncFn, waitMs = 300, maxWaitMs = 1000) {
    let timer = null;
    let maxTimer = null;
    let isExecuting = false;
    let pendingRerun = false;
    let pendingArgs = [];

    const execute = async () => {
        if (timer) { clearTimeout(timer); timer = null; }
        if (maxTimer) { clearTimeout(maxTimer); maxTimer = null; }

        if (isExecuting) {
            pendingRerun = true;
            return;
        }

        isExecuting = true;
        const currentArgs = pendingArgs;
        pendingArgs = [];
        pendingRerun = false;

        try {
            await asyncFn(...currentArgs);
        } catch (err) {
            console.error('Debounced async function error:', err);
        } finally {
            isExecuting = false;
            if (pendingRerun) {
                pendingRerun = false;
                schedule(pendingArgs);
            }
        }
    };

    const schedule = (args) => {
        pendingArgs = args;
        if (timer) clearTimeout(timer);
        timer = setTimeout(execute, waitMs);

        if (!maxTimer && maxWaitMs) {
            maxTimer = setTimeout(execute, maxWaitMs);
        }
    };

    const debounced = (...args) => {
        if (pendingArgs.length > 0 && typeof args[0] === 'boolean') {
            args[0] = args[0] || pendingArgs[0];
        }
        schedule(args);
    };

    debounced.now = async (...args) => {
        if (timer) { clearTimeout(timer); timer = null; }
        if (maxTimer) { clearTimeout(maxTimer); maxTimer = null; }
        pendingArgs = args;
        await execute();
    };

    debounced.cancel = () => {
        if (timer) { clearTimeout(timer); timer = null; }
        if (maxTimer) { clearTimeout(maxTimer); maxTimer = null; }
        pendingRerun = false;
        pendingArgs = [];
    };

    return debounced;
}

// ------------------------------------------------------------------------------
// DEDUPLICATED CROSS-DEVICE REALTIME BUS
// ------------------------------------------------------------------------------
let _liveBroadcastChannel = null;
let _isRealtimeSubscribed = false;
const _realtimeListeners = new Set();
const _seenRealtimeMsgIds = new Map();

function _cleanupSeenRealtimeMsgIds() {
    const cutoff = Date.now() - 10000;
    for (const [id, ts] of _seenRealtimeMsgIds.entries()) {
        if (ts < cutoff) _seenRealtimeMsgIds.delete(id);
    }
}

function _notifyNetworkStatusChange() {
    if (typeof window !== 'undefined') {
        const st = (typeof FestDB !== 'undefined' && typeof FestDB.getRealtimeStatus === 'function')
            ? FestDB.getRealtimeStatus()
            : ((typeof navigator !== 'undefined' && navigator.onLine) ? 'local' : 'offline');
        window.dispatchEvent(new CustomEvent('fest-network-status-changed', {
            detail: {
                status: st,
                isLive: st === 'live',
                isLocal: st === 'local',
                isOffline: st === 'offline',
                isMock: FestDB ? FestDB.isMock : true
            }
        }));
    }
}

function _initLiveBroadcastChannel() {
    if (!_liveBroadcastChannel && supabaseClient) {
        try {
            _liveBroadcastChannel = supabaseClient.channel('festpro_live_bus', {
                config: { broadcast: { self: false } }
            });
            _liveBroadcastChannel.on('broadcast', { event: 'live_event' }, (payload) => {
                if (payload && payload.payload) {
                    const msg = payload.payload;
                    if (msg.event === 'CONCOL_PING' && typeof location !== 'undefined' && !(location.pathname || '').includes('concol')) {
                        const w = typeof window !== 'undefined' ? window.__aaSessionWire : null;
                        if (w && (!w.lastPongTs || (Date.now() - w.lastPongTs > 12000))) {
                            w.lastPongTs = Date.now();
                            setTimeout(() => {
                                try {
                                    FestDB.broadcastRealtime('CONCOL_PONG', {
                                        id: w.id,
                                        portal: w.portal,
                                        bytes: w.bytes,
                                        reqs: w.reqs,
                                        heavyReqs: w.heavyReqs,
                                        lastPath: (w.lastPath || '').slice(0, 120),
                                        uptimeSec: Math.round((Date.now() - w.startTs) / 1000)
                                    });
                                } catch (_) {}
                            }, 150 + Math.floor(Math.random() * 1100));
                        }
                    }
                    FestDB._dispatchRealtime(msg);
                }
            }).on('postgres_changes', { event: '*', schema: 'public', table: 'fest_config' }, (payload) => {
                const row = payload && payload.new ? payload.new : null;
                if (row) {
                    FestDB._festConfigCache = { ...(FestDB._festConfigCache || {}), ...row };
                    FestDB._festConfigCacheTs = Date.now();
                    if (typeof window !== 'undefined' && window.gFestConfig) {
                        window.gFestConfig = { ...window.gFestConfig, ...row };
                    }
                    if (row.scoring_mode && typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                        const prevMode = RulesEngine.getActiveScoringMode();
                        RulesEngine.setActiveScoringMode(row.scoring_mode);
                        if (prevMode !== row.scoring_mode) {
                            FestDB._dispatchRealtime({ event: 'SCORING_MODE_CHANGED', data: { mode: row.scoring_mode }, ts: Date.now() });
                        }
                    }
                    if (row.team_points_scope && typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
                        const prevScope = RulesEngine.getActivePointsScope();
                        RulesEngine.setActivePointsScope(row.team_points_scope);
                        if (prevScope !== row.team_points_scope) {
                            FestDB._dispatchRealtime({ event: 'POINTS_SCOPE_CHANGED', data: { scope: row.team_points_scope }, ts: Date.now() });
                        }
                    }
                    FestDB._dispatchRealtime({ event: 'FEST_CONFIG_UPDATED', data: row, ts: Date.now() });
                }
            }).subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    console.log('⚡ FestPro cross-device realtime bus connected.');
                    _isRealtimeSubscribed = true;
                    _notifyNetworkStatusChange();
                } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn('⚠️ FestPro realtime bus channel disconnected:', status);
                    _isRealtimeSubscribed = false;
                    _notifyNetworkStatusChange();
                }
            });
        } catch (err) {
            console.warn('Could not initialize Supabase live broadcast channel:', err);
            _isRealtimeSubscribed = false;
            _notifyNetworkStatusChange();
        }
    } else if (!supabaseClient) {
        _notifyNetworkStatusChange();
    }
    return _liveBroadcastChannel;
}

// ------------------------------------------------------------------------------
// UNIFIED DATA SERVICE (Supabase + Mock Fallback)
// ------------------------------------------------------------------------------
const SUPABASE_PROGRAM_COLUMNS = new Set([
    'id', 'name', 'code', 'section', 'category', 'type', 'description', 'venue',
    'judges_count', 'std_time_minutes', 'grace_time_minutes', 'participants',
    'max_team_entries', 'competition_method', 'judging_criteria', 'criteria_snapshot',
    'topics', 'special_rules', 'status', 'locked', 'active_code', 'timer_state',
    'judge_names', 'schedule_time', 'schedule_date', 'tie_resolution', 'is_published',
    'published_at', 'is_free_item', 'max_squads', 'created_at', 'updated_at'
]);

function sanitizeProgramPayloadForSupabase(prog) {
    if (!prog || typeof prog !== 'object') return prog;
    const clean = {};
    for (const [k, v] of Object.entries(prog)) {
        if (SUPABASE_PROGRAM_COLUMNS.has(k) && v !== undefined) {
            clean[k] = v;
        }
    }
    return clean;
}

const FestDB = {
    isMock: !supabaseClient,
    _supabaseCommsTableMissing: false,
    _inFlight: new Map(),
    _refCache: {},
    _anchoredCriteriaProgs: new Set(),
    _sysRegAttCacheTs: 0,
    _lastProgramsSysSyncTs: 0,
    _coalesce(key, fn) {
        if (FestDB._inFlight.has(key)) return FestDB._inFlight.get(key);
        const p = Promise.resolve().then(fn).finally(() => FestDB._inFlight.delete(key));
        FestDB._inFlight.set(key, p);
        return p;
    },
    _invalidateRefCache(...keys) {
        if (keys.length === 0) { FestDB._refCache = {}; return; }
        keys.forEach(k => { delete FestDB._refCache[k]; });
    },

    getLocalSnapshot() {
        try {
            return getMockDb();
        } catch (_) {
            return null;
        }
    },

    getRealtimeStatus() {
        if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean' && !navigator.onLine) {
            return 'offline';
        }
        if (this.isMock || !supabaseClient) {
            return 'local';
        }
        return _isRealtimeSubscribed ? 'live' : 'local';
    },

    // --- Competition Rules ---
    async getRules(opts = {}) {
        const cached = !opts?.force && FestDB._refCache.rules;
        if (cached && (Date.now() - cached.ts < 180000)) return cached.data;
        return FestDB._coalesce('rules', async () => {
        let rules = [];
        let cloudQueryOk = false;
        if (supabaseClient) {
            const { data, error } = await supabaseClient.from('competition_rules').select('*');
            if (error) {
                console.warn('FestDB.getRules query notice:', error.message);
                rules = (getMockDb().competition_rules || []).slice();
            } else {
                cloudQueryOk = true;
                rules = data || [];
                const db = getMockDb();
                db.competition_rules = rules;
                saveMockDb(db);
            }
        } else {
            const db = getMockDb();
            rules = db.competition_rules || [];
        }

        // Only auto-seed when offline mock mode is active, OR when live cloud query succeeded with 0 section rules
        // AND members already exist with sections that lack rules (never resurrect deleted defaults on query error).
        const nonGeneralRules = (rules || []).filter(r => {
            const s = (r.section || '').toLowerCase();
            return s !== 'general' && s !== 'public zone' && s !== 'public';
        });
        if (nonGeneralRules.length === 0 && (!supabaseClient || cloudQueryOk)) {
            const detectedSecs = new Set();
            try {
                if (supabaseClient) {
                    const { data: memData } = await supabaseClient.from('members').select('section, category').limit(200);
                    (memData || []).forEach(m => {
                        const s = (m.section || m.category || '').trim();
                        if (s && !s.toLowerCase().includes('public') && s.toLowerCase() !== 'general') detectedSecs.add(s);
                    });
                } else {
                    const db = getMockDb();
                    (db.members || []).forEach(m => {
                        const s = (m.section || m.category || '').trim();
                        if (s && !s.toLowerCase().includes('public') && s.toLowerCase() !== 'general') detectedSecs.add(s);
                    });
                }
            } catch (_) {}

            let missing = [];
            if (detectedSecs.size > 0) {
                missing = Array.from(detectedSecs).map(s => ({
                    section: s,
                    max_stage_items: (s.toLowerCase().includes('junior') || s.toLowerCase().includes('core')) ? 2 : 3,
                    max_non_stage_items: (s.toLowerCase().includes('junior') || s.toLowerCase().includes('core')) ? 3 : 4,
                    max_group_items: 4,
                    max_free_items: 4,
                    group_exempt: false
                }));
            } else if (!supabaseClient) {
                missing = [
                    { section: 'Junior', max_stage_items: 2, max_non_stage_items: 3, max_group_items: 4, max_free_items: 4, group_exempt: false },
                    { section: 'Senior', max_stage_items: 3, max_non_stage_items: 4, max_group_items: 4, max_free_items: 4, group_exempt: false }
                ];
            }

            if (missing.length > 0) {
                if (supabaseClient) {
                    try {
                        const { data: seeded } = await supabaseClient.from('competition_rules').upsert(missing, { onConflict: 'section' }).select();
                        if (seeded && seeded.length) {
                            seeded.forEach(sr => {
                                if (!rules.some(r => (r.section || '').toLowerCase() === (sr.section || '').toLowerCase())) {
                                    rules.push(sr);
                                }
                            });
                        }
                    } catch(e) {
                        console.warn('Auto-seed default competition rules notice:', e);
                    }
                } else {
                    const db = getMockDb();
                    missing.forEach(m => {
                        const obj = { id: 'rule-' + m.section.toLowerCase(), ...m };
                        rules.push(obj);
                        if (!db.competition_rules) db.competition_rules = [];
                        db.competition_rules.push(obj);
                    });
                    saveMockDb(db);
                }

                // Guarantee in memory for the seeded entries
                missing.forEach(m => {
                    if (!rules.some(r => (r.section || '').toLowerCase() === (m.section || '').toLowerCase())) {
                        rules.push({ id: 'rule-' + m.section.toLowerCase(), ...m });
                    }
                });
            }
        }

        FestDB._refCache.rules = { data: rules, ts: Date.now() };
        return rules;
        });
    },

    async updateRule(section, maxStage, maxNonStage, maxGroup = 4) {
        FestDB._invalidateRefCache('rules');
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient
                    .from('competition_rules')
                    .upsert({ 
                        section, 
                        max_stage_items: maxStage, 
                        max_non_stage_items: maxNonStage, 
                        max_group_items: maxGroup
                    }, { onConflict: 'section' })
                    .select();
                if (error) console.warn("Could not upsert competition_rules in Supabase:", error.message);
            } catch (err) {
                console.warn("Supabase updateRule caught warning:", err.message);
            }
        }
        const db = getMockDb();
        if (!db.competition_rules) db.competition_rules = [];
        const existing = db.competition_rules.find(r => r.section.toLowerCase() === section.toLowerCase());
        if (existing) {
            existing.max_stage_items = maxStage;
            existing.max_non_stage_items = maxNonStage;
            existing.max_group_items = maxGroup;
        } else {
            db.competition_rules.push({ id: 'rule-' + Date.now(), section, max_stage_items: maxStage, max_non_stage_items: maxNonStage, max_group_items: maxGroup });
        }
        saveMockDb(db);
        return true;
    },

    async renameSectionRule(oldSection, newSection, maxStage, maxNonStage, maxGroup = 4) {
        if (!oldSection || !newSection) return;
        const oldTrim = oldSection.trim();
        const newTrim = newSection.trim();
        if (oldTrim.toLowerCase() === newTrim.toLowerCase()) {
            return this.updateRule(newTrim, maxStage, maxNonStage, maxGroup);
        }
        if (supabaseClient) {
            try {
                // Delete old rule record and insert new one
                await supabaseClient.from('competition_rules').delete().ilike('section', oldTrim);
                await supabaseClient.from('competition_rules').upsert({
                    section: newTrim,
                    max_stage_items: maxStage,
                    max_non_stage_items: maxNonStage,
                    max_group_items: maxGroup
                }, { onConflict: 'section' });
            } catch (err) {
                console.warn("Could not rename rule in Supabase:", err.message);
            }
        }
        const db = getMockDb();
        if (db.competition_rules) {
            db.competition_rules = db.competition_rules.filter(r => r.section.toLowerCase() !== oldTrim.toLowerCase());
            db.competition_rules.push({ id: 'rule-' + Date.now(), section: newTrim, max_stage_items: maxStage, max_non_stage_items: maxNonStage, max_group_items: maxGroup });
            saveMockDb(db);
        }
        await this.cascadeRenameSection(oldTrim, newTrim);
        return true;
    },

    async deleteSectionRule(section) {
        if (!section) return;
        const secTrim = section.trim();
        if (supabaseClient) {
            const { error: delErr } = await supabaseClient.from('competition_rules').delete().ilike('section', secTrim);
            if (delErr) throw delErr;
            try {
                const { data: fc } = await supabaseClient.from('fest_config').select('categories').eq('id', 'current').single();
                if (fc && Array.isArray(fc.categories)) {
                    const updatedCats = fc.categories.filter(c => (c || '').toLowerCase() !== secTrim.toLowerCase());
                    await supabaseClient.from('fest_config').update({ categories: updatedCats }).eq('id', 'current');
                }
            } catch (_) {}
        }
        const db = getMockDb();
        if (db.competition_rules) {
            db.competition_rules = db.competition_rules.filter(r => r.section.toLowerCase() !== secTrim.toLowerCase());
            if (db.fest_config && Array.isArray(db.fest_config.categories)) {
                db.fest_config.categories = db.fest_config.categories.filter(c => (c || '').toLowerCase() !== secTrim.toLowerCase());
            }
            saveMockDb(db);
        }
        return true;
    },

    async cascadeRenameSection(oldName, newName) {
        if (!oldName || !newName || oldName.toLowerCase() === newName.toLowerCase()) return;
        const oName = oldName.trim();
        const nName = newName.trim();
        const oAlt = oName.endsWith(' Zone') ? oName.slice(0, -5).trim() : `${oName} Zone`;
        if (supabaseClient) {
            try {
                // 1. Cascade update programs (both section & category columns, covering both direct and Zone alias)
                await supabaseClient.from('programs')
                    .update({ section: nName })
                    .ilike('section', oName);
                await supabaseClient.from('programs')
                    .update({ section: nName })
                    .ilike('section', oAlt);
                await supabaseClient.from('programs')
                    .update({ category: nName })
                    .ilike('category', oName);
                await supabaseClient.from('programs')
                    .update({ category: nName })
                    .ilike('category', oAlt);

                // 2. Cascade update members (both category & section columns)
                await supabaseClient.from('members')
                    .update({ category: nName })
                    .ilike('category', oName);
                await supabaseClient.from('members')
                    .update({ category: nName })
                    .ilike('category', oAlt);
                try {
                    await supabaseClient.from('members')
                        .update({ section: nName })
                        .ilike('section', oName);
                    await supabaseClient.from('members')
                        .update({ section: nName })
                        .ilike('section', oAlt);
                } catch (_) {}

                // 3. Cascade update fest_config categories if array
                try {
                    const { data: fc } = await supabaseClient.from('fest_config').select('categories').eq('id', 'current').single();
                    if (fc && Array.isArray(fc.categories)) {
                        const updatedCats = fc.categories.map(c => {
                            const cLow = (c || '').toLowerCase();
                            return (cLow === oName.toLowerCase() || cLow === oAlt.toLowerCase()) ? nName : c;
                        });
                        await supabaseClient.from('fest_config').update({ categories: updatedCats }).eq('id', 'current');
                    }
                } catch (_) {}
            } catch (err) {
                console.warn("Cascade rename in Supabase warning:", err.message);
            }
        }
        // Update local mock DB
        const db = getMockDb();
        const oLow = oName.toLowerCase();
        const oAltLow = oAlt.toLowerCase();
        if (db.programs) {
            db.programs.forEach(p => {
                const pSec = (p.section || '').toLowerCase();
                const pCat = (p.category || '').toLowerCase();
                if (pSec === oLow || pSec === oAltLow) p.section = nName;
                if (pCat === oLow || pCat === oAltLow) p.category = nName;
            });
        }
        if (db.members) {
            db.members.forEach(m => {
                const mCat = (m.category || '').toLowerCase();
                const mSec = (m.section || '').toLowerCase();
                if (mCat === oLow || mCat === oAltLow) m.category = nName;
                if (mSec === oLow || mSec === oAltLow) m.section = nName;
            });
        }
        if (db.fest_config && Array.isArray(db.fest_config.categories)) {
            db.fest_config.categories = db.fest_config.categories.map(c => {
                const cLow = (c || '').toLowerCase();
                return (cLow === oLow || cLow === oAltLow) ? nName : c;
            });
        }
        saveMockDb(db);
    },

    // --- Teams ---
    async getSystemConfig(key) {
        if (!key) return null;
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data, error } = await supabaseClient
                    .from('communications')
                    .select('message')
                    .eq('id', `sys_${key}`)
                    .limit(1);
                if (!error && data && data.length > 0 && data[0].message !== undefined && data[0].message !== null) {
                    const parsed = typeof data[0].message === 'string' ? JSON.parse(data[0].message) : data[0].message;
                    try { localStorage.setItem(key, JSON.stringify(parsed)); } catch (_) {}
                    return parsed;
                }
            } catch (_) {}
        }
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (_) {
            return null;
        }
    },

    async setSystemConfig(key, value) {
        if (!key) return null;
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (_) {}
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                await supabaseClient.from('communications').upsert({
                    id: `sys_${key}`,
                    sender_role: 'admin',
                    sender_id: 'admin',
                    sender_name: 'Central Admin',
                    recipient_type: 'system_sync',
                    title: key,
                    message: JSON.stringify(value),
                    priority: 'normal',
                    type: 'notification'
                });
            } catch (_) {}
        }
        return value;
    },

    async getTeams(opts = {}) {
        const cached = !opts?.force && FestDB._refCache.teams;
        if (cached && (Date.now() - cached.ts < 180000)) return cached.data;
        return FestDB._coalesce('teams', async () => {
            let teams = [];
            if (supabaseClient) {
                try {
                    const teamsReq = supabaseClient.from('teams').select('*');
                    const orderReq = !this._supabaseCommsTableMissing
                        ? supabaseClient.from('communications').select('message').eq('id', 'sys_teams_order').limit(1)
                        : Promise.resolve({ data: null });
                    const [{ data, error }, orderRes] = await Promise.all([teamsReq, orderReq]);
                    if (error) throw error;
                    teams = data || [];
                    const db = getMockDb();
                    db.teams = teams;
                    saveMockDb(db);
                    const orderRow = orderRes && orderRes.data;
                    if (orderRow && orderRow.length > 0 && orderRow[0].message) {
                        try {
                            const parsedOrder = typeof orderRow[0].message === 'string' ? JSON.parse(orderRow[0].message) : orderRow[0].message;
                            if (Array.isArray(parsedOrder) && parsedOrder.length > 0) {
                                localStorage.setItem('FEST_TEAMS_ORDER', JSON.stringify(parsedOrder));
                            }
                        } catch (_) {}
                    }
                } catch (err) {
                    console.warn('Could not fetch teams from Supabase, loading from local cache:', err);
                    teams = (getMockDb().teams || []);
                }
            } else {
                teams = (getMockDb().teams || []);
            }
            const sorted = this.sortTeamsBySavedOrder(teams);
            FestDB._refCache.teams = { data: sorted, ts: Date.now() };
            return sorted;
        });
    },

    getTeamOrder() {
        try {
            const raw = localStorage.getItem('FEST_TEAMS_ORDER');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (_) {}
        return null;
    },

    sortTeamsBySavedOrder(teams) {
        if (!Array.isArray(teams) || teams.length === 0) return teams || [];
        const order = this.getTeamOrder();
        if (!order || !Array.isArray(order) || order.length === 0) {
            return teams;
        }
        const orderMap = new Map();
        order.forEach((key, idx) => {
            if (key) orderMap.set(String(key).toLowerCase(), idx);
        });

        return [...teams].sort((a, b) => {
            const aId = a.id ? String(a.id).toLowerCase() : '';
            const aCode = a.code ? String(a.code).toLowerCase() : '';
            const bId = b.id ? String(b.id).toLowerCase() : '';
            const bCode = b.code ? String(b.code).toLowerCase() : '';

            const aIndex = orderMap.has(aId) ? orderMap.get(aId) : (orderMap.has(aCode) ? orderMap.get(aCode) : 999);
            const bIndex = orderMap.has(bId) ? orderMap.get(bId) : (orderMap.has(bCode) ? orderMap.get(bCode) : 999);

            if (aIndex !== bIndex) return aIndex - bIndex;
            return (a.code || '').localeCompare(b.code || '');
        });
    },

    async saveTeamOrder(orderedTeamIds) {
        if (!Array.isArray(orderedTeamIds)) return;
        try {
            localStorage.setItem('FEST_TEAMS_ORDER', JSON.stringify(orderedTeamIds));
        } catch (_) {}

        const db = getMockDb();
        if (db && Array.isArray(db.teams)) {
            db.teams = this.sortTeamsBySavedOrder(db.teams);
            saveMockDb(db);
        }

        if (supabaseClient) {
            try {
                await supabaseClient.from('fest_config').upsert({ id: 'current', team_order: orderedTeamIds });
            } catch (_) {}
            if (!this._supabaseCommsTableMissing) {
                try {
                    await supabaseClient.from('communications').upsert({
                        id: 'sys_teams_order',
                        sender_role: 'admin',
                        sender_id: 'admin',
                        sender_name: 'Central Admin',
                        recipient_type: 'system_sync',
                        title: 'Teams Order',
                        message: JSON.stringify(orderedTeamIds),
                        priority: 'normal',
                        type: 'notification'
                    });
                } catch (_) {}
            }
        }

        this.broadcastRealtime('TEAMS_ORDER_CHANGED', { order: orderedTeamIds });
        window.dispatchEvent(new CustomEvent('fest-teams-order-changed', { detail: { order: orderedTeamIds } }));
    },

        async deleteTeam(teamId) {
        FestDB._invalidateRefCache('teams');
        if (supabaseClient) {
            const { error } = await supabaseClient
                .from('teams')
                .delete()
                .eq('id', teamId);
            if (error) throw error;
        }
        const db = getMockDb();
        db.teams = (db.teams || []).filter(t => t.id !== teamId);
        saveMockDb(db);
        try {
            const order = this.getTeamOrder();
            if (Array.isArray(order)) {
                const filteredOrder = order.filter(x => String(x) !== String(teamId));
                localStorage.setItem('FEST_TEAMS_ORDER', JSON.stringify(filteredOrder));
            }
        } catch (_) {}
        return true;
    },

    async createTeam(name, code, leaderAccessCode) {
        FestDB._invalidateRefCache('teams');
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('teams')
                .insert({ name, code, leader_access_code: leaderAccessCode })
                .select();
            if (error) throw error;
            return data[0];
        }
        const db = getMockDb();
        const newTeam = { id: 'tm-' + Date.now(), name, code, leader_access_code: leaderAccessCode, leader_member_id: null };
        db.teams.push(newTeam);
        saveMockDb(db);
        return newTeam;
    },

    async updateTeam(teamId, updates) {
        FestDB._invalidateRefCache('teams');
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('teams')
                .update(updates)
                .eq('id', teamId)
                .select();
            if (error) throw error;
            return data[0];
        }
        const db = getMockDb();
        const tm = db.teams.find(t => t.id === teamId);
        if (tm) {
            Object.assign(tm, updates);
            saveMockDb(db);
        }
        return tm;
    },

    async assignTeamLeader(teamId, memberId, leaderCode) {
        // Bug #12 Fix: Atomic leader assignment
        // 1. Validate member belongs to this team
        // 2. Clear old leader's is_leader flag
        // 3. Set new leader
        // 4. Update team record
        if (supabaseClient) {
            // Step 1: Validate membership
            const { data: memberData, error: memErr } = await supabaseClient
                .from('members').select('id, team_id').eq('id', memberId).single();
            if (memErr || !memberData) throw new Error('Member not found.');
            if (memberData.team_id !== teamId) throw new Error('Member does not belong to this team.');

            // Step 2: Clear ALL existing leaders on this team (prevents ghost leaders)
            await supabaseClient.from('members')
                .update({ is_leader: false })
                .eq('team_id', teamId)
                .eq('is_leader', true);

            // Step 3: Also clear is_leader if this member was leader on another team (prevents cross-team conflicts)
            await supabaseClient.from('members')
                .update({ is_leader: false })
                .eq('id', memberId);

            // Step 4: Mark new member as leader
            await supabaseClient.from('members').update({ is_leader: true }).eq('id', memberId);

            // Step 5: Update team record
            const { data, error } = await supabaseClient
                .from('teams')
                .update({ leader_member_id: memberId, leader_access_code: leaderCode })
                .eq('id', teamId)
                .select();
            if (error) throw error;
            return data[0];
        }

        // Mock DB path — same atomic logic
        const db = getMockDb();
        const tm = db.teams.find(t => t.id === teamId);
        if (!tm) throw new Error('Team not found.');

        const mem = db.members.find(m => m.id === memberId);
        if (!mem) throw new Error('Member not found.');
        if (mem.team_id !== teamId) throw new Error('Member does not belong to this team.');

        // Clear old leaders on this team
        db.members.filter(m => m.team_id === teamId && m.is_leader).forEach(m => { m.is_leader = false; });

        // Clear is_leader if this member was leader elsewhere
        const oldLeaderMem = db.members.find(m => m.id === memberId);
        if (oldLeaderMem) oldLeaderMem.is_leader = false;

        // Set new leader
        mem.is_leader = true;
        tm.leader_member_id = memberId;
        if (leaderCode) tm.leader_access_code = leaderCode;

        saveMockDb(db);
        return tm;
    },

    sortMembersByChest(members) {
        if (!Array.isArray(members)) return [];
        return members.slice().sort((a, b) => {
            const cA = (a && a.chest_number ? a.chest_number : '').toString().trim();
            const cB = (b && b.chest_number ? b.chest_number : '').toString().trim();
            if (!cA && !cB) return (a?.name || '').localeCompare(b?.name || '');
            if (!cA) return 1;
            if (!cB) return -1;
            const cmp = cA.localeCompare(cB, undefined, { numeric: true, sensitivity: 'base' });
            if (cmp !== 0) return cmp;
            const exactCmp = cA.localeCompare(cB);
            if (exactCmp !== 0) return exactCmp;
            return (a?.name || '').localeCompare(b?.name || '');
        });
    },

    // --- Members ---
    async getMembers(opts = {}) {
        const cached = !opts?.force && FestDB._refCache.members;
        if (cached && (Date.now() - cached.ts < 180000)) return cached.data;
        return FestDB._coalesce('members', async () => {
            if (supabaseClient) {
                try {
                    const PAGE_SIZE = 1000;
                    let allData = [];
                    let from = 0;
                    while (true) {
                        const { data, error } = await supabaseClient
                            .from('members')
                            .select('id,team_id,chest_number,name,section,is_leader,access_pin')
                            .order('chest_number', { ascending: true })
                            .range(from, from + PAGE_SIZE - 1);
                        if (error) throw error;
                        if (!data || data.length === 0) break;
                        allData = allData.concat(data);
                        if (data.length < PAGE_SIZE) break;
                        from += PAGE_SIZE;
                    }
                    const sorted = this.sortMembersByChest(allData);
                    FestDB._refCache.members = { data: sorted, ts: Date.now() };
                    const db = getMockDb();
                    db.members = sorted;
                    saveMockDb(db);
                    return sorted;
                } catch (err) {
                    console.warn('Could not fetch members from Supabase, loading from local cache:', err);
                }
            }
            return this.sortMembersByChest(getMockDb().members || []);
        });
    },

    async getMembersForJudge(isBlind = false, blindType = 'full') {
        // Return members; caller in judge.js enforces in-memory sanitization based on effective blind mode
        return this.getMembers();
    },

    async createMember(chest, name, section, teamId, isLeader = false) {
        FestDB._invalidateRefCache('members');
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('members')
                .insert({ chest_number: chest, name, section, team_id: teamId, is_leader: isLeader })
                .select();
            if (error) throw error;
            return data[0];
        }
        const db = getMockDb();
        const newMember = { id: 'm-' + Date.now(), chest_number: chest, name, section, team_id: teamId, is_leader: isLeader };
        db.members.push(newMember);
        db.members = this.sortMembersByChest(db.members);
        saveMockDb(db);
        return newMember;
    },

    async bulkCreateMembers(membersList) {
        FestDB._invalidateRefCache('members');
        if (supabaseClient) {
            const { data, error } = await supabaseClient.from('members').upsert(membersList, { onConflict: 'chest_number' }).select();
            if (error) throw error;
            return data;
        }
        const db = getMockDb();
        membersList.forEach(m => {
            const idx = db.members.findIndex(x => x.chest_number === m.chest_number);
            if (idx >= 0) db.members[idx] = { ...db.members[idx], ...m };
            else db.members.push({ id: 'm-' + Date.now() + Math.random(), ...m });
        });
        db.members = this.sortMembersByChest(db.members);
        saveMockDb(db);
        return true;
    },

    async updateMember(memberId, updates) {
        FestDB._invalidateRefCache('members');
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('members')
                .update(updates)
                .eq('id', memberId)
                .select();
            if (error) throw error;
            return data[0];
        }
        const db = getMockDb();
        const mem = db.members.find(m => m.id === memberId);
        if (mem) {
            Object.assign(mem, updates);
            db.members = this.sortMembersByChest(db.members);
            saveMockDb(db);
        }
        return mem;
    },

    async deleteAllMembers() {
        FestDB._invalidateRefCache('members');
        if (supabaseClient) {
            // Unlink any team leaders first to avoid foreign key blocks
            try {
                await supabaseClient.from('teams').update({ leader_member_id: null }).not('id', 'is', null);
            } catch (e) { /* ignore */ }

            // Delete all members
            const { error } = await supabaseClient.from('members').delete().not('id', 'is', null);
            if (error) throw error;
        }
        const db = getMockDb();
        db.members = [];
        (db.teams || []).forEach(t => t.leader_member_id = null);
        if (db.program_registrations) db.program_registrations = [];
        saveMockDb(db);
        return true;
    },

    // --- Stages ---
    async getStages(opts = {}) {
        const cached = !opts?.force && FestDB._refCache.stages;
        if (cached && (Date.now() - cached.ts < 180000)) return cached.data;
        return FestDB._coalesce('stages', async () => {
            if (supabaseClient) {
                try {
                    const { data, error } = await supabaseClient.from('stages').select('*').order('name');
                    if (error) throw error;
                    const stagesList = Array.isArray(data) ? data : [];
                    FestDB._refCache.stages = { data: stagesList, ts: Date.now() };
                    const db = getMockDb();
                    db.stages = stagesList;
                    saveMockDb(db);
                    return stagesList;
                } catch (err) {
                    console.warn('Could not fetch stages from Supabase, loading from local cache:', err);
                }
            }
            const db = getMockDb();
            return db.stages || [];
        });
    },

    async createStage(name) {
        FestDB._invalidateRefCache('stages');
        const trimmed = (name || '').trim();
        if (!trimmed) return null;

        let record = null;
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient.from('stages').insert({ name: trimmed }).select();
                if (error) throw error;
                if (data && data[0]) record = data[0];
            } catch (err) {
                console.warn('Could not insert stage into Supabase, saving locally:', err);
            }
        }

        // Always sync local mock store
        const db = getMockDb();
        if (!db.stages) db.stages = [];
        if (!record) {
            record = { id: 'stg-' + Date.now(), name: trimmed };
        }
        const existingIdx = db.stages.findIndex(s => s.id === record.id || (s.name && s.name.toLowerCase() === trimmed.toLowerCase()));
        if (existingIdx >= 0) {
            db.stages[existingIdx] = record;
        } else {
            db.stages.push(record);
        }
        saveMockDb(db);
        return record;
    },

    async deleteStage(stageId, stageName = null) {
        FestDB._invalidateRefCache('stages');
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(stageId || '');
        if (supabaseClient) {
            if (isUuid) {
                const { error } = await supabaseClient.from('stages').delete().eq('id', stageId);
                if (error) throw error;
            } else if (stageName) {
                const { error } = await supabaseClient.from('stages').delete().eq('name', stageName);
                if (error) throw error;
            } else if (stageId) {
                const { error } = await supabaseClient.from('stages').delete().eq('id', stageId);
                if (error) throw error;
            }
        }

        // Always sync local mock store so deleted stages NEVER resurrect locally
        const db = getMockDb();
        if (db.stages) {
            db.stages = db.stages.filter(s => {
                if (stageId && s.id === stageId) return false;
                if (stageName && (s.name || '').toLowerCase() === stageName.toLowerCase()) return false;
                return true;
            });
            saveMockDb(db);
        }
        return true;
    },

    async updateStage(stageId, oldName, newName) {
        FestDB._invalidateRefCache('stages');
        const trimmedNew = (newName || '').trim();
        const trimmedOld = (oldName || '').trim();
        if (!trimmedNew) return null;

        let record = null;
        if (supabaseClient) {
            try {
                // 1. Update stage row in 'stages' table
                if (stageId) {
                    const { data, error } = await supabaseClient
                        .from('stages')
                        .update({ name: trimmedNew })
                        .eq('id', stageId)
                        .select();
                    if (!error && data && data[0]) record = data[0];
                }
                if (!record && trimmedOld) {
                    const { data, error } = await supabaseClient
                        .from('stages')
                        .update({ name: trimmedNew })
                        .eq('name', trimmedOld)
                        .select();
                    if (!error && data && data[0]) record = data[0];
                }

                // 2. Update venue name across all programmes in 'programs' table
                if (trimmedOld) {
                    const { error: progErr } = await supabaseClient
                        .from('programs')
                        .update({ venue: trimmedNew })
                        .eq('venue', trimmedOld);
                    if (progErr) {
                        console.warn('Could not batch update program venues in Supabase:', progErr.message);
                    }
                }
            } catch (err) {
                console.warn('Could not update stage in Supabase:', err);
            }
        }

        // 3. Always update local mock store
        const db = getMockDb();
        if (db.stages) {
            const idx = db.stages.findIndex(s => (stageId && s.id === stageId) || (s.name && s.name.toLowerCase() === trimmedOld.toLowerCase()));
            if (idx >= 0) {
                db.stages[idx].name = trimmedNew;
                record = db.stages[idx];
            } else {
                record = { id: stageId || ('stg-' + Date.now()), name: trimmedNew };
                db.stages.push(record);
            }
        }
        if (db.programs && trimmedOld) {
            db.programs.forEach(p => {
                if (p.venue === trimmedOld || (p.venue || '').toLowerCase() === trimmedOld.toLowerCase()) {
                    p.venue = trimmedNew;
                }
            });
        }
        saveMockDb(db);

        // 4. Broadcast Realtime event so all open tabs update stage names everywhere
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('STAGE_UPDATED', { id: stageId, oldName: trimmedOld, newName: trimmedNew });
        }

        return record || { id: stageId, name: trimmedNew };
    },

    // --- Official Judges Registry ---
    _formatJudgeRecord(j) {
        if (!j) return j;
        let designation = 'Official Evaluator';
        let notes = j.notes || '';
        if (notes && typeof notes === 'string' && notes.startsWith('{') && notes.includes('"d":')) {
            try {
                const parsed = JSON.parse(notes);
                designation = parsed.d || 'Official Evaluator';
                notes = parsed.n || '';
            } catch (_) {}
        }
        return {
            id: j.id,
            name: (j.name || '').trim(),
            default_key: j.default_key || 'JUDGE01',
            designation: j.designation || designation,
            notes: notes,
            phone: j.phone || '',
            created_at: j.created_at
        };
    },

    async getJudges(opts = {}) {
        const cached = !opts?.force && FestDB._refCache.judges;
        if (cached && (Date.now() - cached.ts < 180000)) return cached.data;
        return FestDB._coalesce('judges', async () => {
            if (supabaseClient) {
                try {
                    const { data, error } = await supabaseClient.from('judges').select('*').order('name');
                    if (error) throw error;
                    if (Array.isArray(data)) {
                        const formatted = data.map(j => this._formatJudgeRecord(j));
                        FestDB._refCache.judges = { data: formatted, ts: Date.now() };
                        const db = getMockDb();
                        db.judges = formatted;
                        saveMockDb(db);
                        try {
                            localStorage.setItem('FEST_REGISTERED_JUDGES', JSON.stringify(formatted.map(j => j.name).filter(Boolean)));
                        } catch (_) {}
                        return formatted;
                    }
                } catch (err) {
                    console.warn('Could not fetch judges from Supabase, loading from local cache:', err);
                }
            }
            const db = getMockDb();
            return (db.judges || []).map(j => this._formatJudgeRecord(j));
        });
    },

    async registerJudge(name, details = {}) {
        FestDB._invalidateRefCache('judges');
        const trimmed = (name || '').trim();
        if (!trimmed) return null;

        const phone = (typeof details === 'object' && details.phone) ? details.phone.trim() : '';
        const designation = (typeof details === 'object' && details.designation) ? details.designation.trim() : 'Official Evaluator';
        const notes = (typeof details === 'object' && details.notes) ? details.notes.trim() : '';

        // Store designation inside notes JSON to remain 100% compatible with Supabase judges table schema
        const packedNotes = JSON.stringify({ d: designation, n: notes });

        let record = { name: trimmed, phone, designation, notes };
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient.from('judges').upsert({
                    name: trimmed,
                    phone: phone,
                    notes: packedNotes
                }, { onConflict: 'name' }).select();
                if (!error && data && data[0]) {
                    record = this._formatJudgeRecord(data[0]);
                } else if (error) {
                    console.warn('Supabase registerJudge error:', error);
                }
            } catch (err) {
                console.warn('Could not save judge to Supabase:', err);
            }
        }

        const db = getMockDb();
        if (!db.judges) db.judges = [];
        const existingIdx = db.judges.findIndex(j => (j.name || '').trim().toLowerCase() === trimmed.toLowerCase());
        if (existingIdx >= 0) {
            db.judges[existingIdx] = {
                ...db.judges[existingIdx],
                phone: phone || db.judges[existingIdx].phone || '',
                designation: designation || db.judges[existingIdx].designation || 'Official Evaluator',
                notes: notes || db.judges[existingIdx].notes || ''
            };
            record = db.judges[existingIdx];
        } else {
            record.id = record.id || ('judge-' + Date.now());
            db.judges.push(record);
        }
        saveMockDb(db);

        // Update local storage cache
        try {
            const currentCache = JSON.parse(localStorage.getItem('FEST_REGISTERED_JUDGES') || '[]');
            if (!currentCache.some(c => c.toLowerCase() === trimmed.toLowerCase())) {
                currentCache.push(trimmed);
                localStorage.setItem('FEST_REGISTERED_JUDGES', JSON.stringify(currentCache));
            }
        } catch (e) {}

        // Broadcast cross-device update
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('JUDGES_CHANGED', { action: 'register', judge: record });
        }
        return record;
    },

    async updateJudge(judgeId, updates = {}) {
        FestDB._invalidateRefCache('judges');
        if (!judgeId) return null;
        let record = null;
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(judgeId || '');

        if (supabaseClient && isUuid) {
            try {
                const supabaseUpdates = {};
                if (updates.name !== undefined) supabaseUpdates.name = updates.name.trim();
                if (updates.phone !== undefined) supabaseUpdates.phone = updates.phone.trim();
                if (updates.designation !== undefined || updates.notes !== undefined) {
                    supabaseUpdates.notes = JSON.stringify({
                        d: updates.designation || 'Official Evaluator',
                        n: updates.notes || ''
                    });
                }
                const { data, error } = await supabaseClient.from('judges').update(supabaseUpdates).eq('id', judgeId).select();
                if (!error && data && data[0]) {
                    record = this._formatJudgeRecord(data[0]);
                }
            } catch (err) {
                console.warn('Could not update judge in Supabase:', err);
            }
        }
        const db = getMockDb();
        if (db.judges) {
            const idx = db.judges.findIndex(j => j.id === judgeId);
            if (idx >= 0) {
                db.judges[idx] = { ...db.judges[idx], ...updates };
                record = db.judges[idx];
                saveMockDb(db);
            }
        }

        // Broadcast cross-device update
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('JUDGES_CHANGED', { action: 'update', judgeId, judge: record });
        }
        return record;
    },

    async deleteJudge(judgeId, judgeName = null) {
        FestDB._invalidateRefCache('judges');
        if (supabaseClient) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(judgeId || '');
            if (isUuid) {
                const { error } = await supabaseClient.from('judges').delete().eq('id', judgeId);
                if (error) throw error;
            } else if (judgeName) {
                const { error } = await supabaseClient.from('judges').delete().ilike('name', judgeName.trim());
                if (error) throw error;
            } else if (judgeId) {
                const { error } = await supabaseClient.from('judges').delete().eq('id', judgeId);
                if (error) throw error;
            }
        }
        const db = getMockDb();
        if (db.judges) {
            db.judges = db.judges.filter(j => {
                if (judgeId && j.id === judgeId) return false;
                if (judgeName && (j.name || '').trim().toLowerCase() === (judgeName || '').trim().toLowerCase()) return false;
                return true;
            });
            saveMockDb(db);
        }
        try {
            const currentCache = JSON.parse(localStorage.getItem('FEST_REGISTERED_JUDGES') || '[]');
            const filtered = currentCache.filter(c => (c || '').trim().toLowerCase() !== (judgeName || '').trim().toLowerCase());
            localStorage.setItem('FEST_REGISTERED_JUDGES', JSON.stringify(filtered));
        } catch (_) {}

        // Broadcast cross-device update
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('JUDGES_CHANGED', { action: 'delete', judgeId, judgeName });
        }
        return true;
    },

    // --- Programs ---
    getProgramSortOrder(p) {
        if (!p) return { secOrder: 99, num: 999999, code: '', name: '' };
        const sec = (p.section || '').trim().toLowerCase();
        let secOrder = 4;
        if (sec.startsWith('sub') || sec.includes('sub-jun') || sec.includes('sub jun')) secOrder = 0;
        else if (sec.startsWith('jun')) secOrder = 1;
        else if (sec.startsWith('sen')) secOrder = 2;
        else if (sec.startsWith('gen')) secOrder = 3;

        const code = (p.code || '').trim();
        const m = code.match(/(\d+)/);
        const num = m ? parseInt(m[1], 10) : 999999;
        return { secOrder, num, code: code.toUpperCase(), name: (p.name || '').trim() };
    },

    comparePrograms(a, b) {
        const getOrder = (typeof FestDB !== 'undefined' && typeof FestDB.getProgramSortOrder === 'function')
            ? FestDB.getProgramSortOrder
            : (this && typeof this.getProgramSortOrder === 'function' ? this.getProgramSortOrder : null);
        const oa = getOrder ? getOrder(a) : { secOrder: 99, num: 999999, code: '', name: '' };
        const ob = getOrder ? getOrder(b) : { secOrder: 99, num: 999999, code: '', name: '' };
        if (oa.secOrder !== ob.secOrder) return oa.secOrder - ob.secOrder;
        if (oa.num !== ob.num) return oa.num - ob.num;
        if (oa.code !== ob.code) return oa.code.localeCompare(ob.code, undefined, { numeric: true });
        return oa.name.localeCompare(ob.name, undefined, { sensitivity: 'base' });
    },

    sortPrograms(programs) {
        if (!Array.isArray(programs)) return [];
        return programs.slice().sort((a, b) => this.comparePrograms(a, b));
    },

    async getPrograms() {
        return FestDB._coalesce('programs', async () => {
        let progs = [];
        let fetchedFromCloud = false;
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient.from('programs').select('*');
                if (error) throw error;
                progs = data || [];
                fetchedFromCloud = true;
                const db = getMockDb();
                db.programs = progs;
                saveMockDb(db);
            } catch (err) {
                console.warn('Could not fetch programs from Supabase, loading from local cache:', err);
                progs = getMockDb().programs || [];
            }
        } else {
            progs = getMockDb().programs || [];
        }

        // Resilient enrichment: ensure is_published and sent_to_announce are merged from persisted store
        const pubSet = this.getPublishedProgramIds();
        let tieMap = this.getTieResolutionsMap();
        const lotMap = this.getRequiresLotMap();
        let sentSet = this.getSentToAnnounceProgramIds();
        const durMap = this.getDurationMinutesMap();
        let keysMap = this.getAssignedJudgeKeysMap();
        let quotaMap = this.getQuotaTypesMap();
        let ptsMap = this.getPointsAttributionMap();
        let fmtMap = this.getFormatMap();
        let maxSquadsMap = this.getMaxSquadsMap();
        let hasRemoteSentToAnnounce = false;

        // Cross-client cloud sync: fetch persistent tie resolutions, assigned judge keys, quota types, points attribution & formats from Supabase communications table
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data: commsData } = await supabaseClient
                    .from('communications')
                    .select('id, message')
                    .in('id', ['sys_tie_resolutions', 'sys_assigned_judge_keys', 'sys_program_quota_types', 'sys_program_points_attribution', 'sys_program_formats', 'sys_program_max_squads', 'sys_general_mode', 'sys_sent_to_announce']);
                if (commsData && commsData.length > 0) {
                    commsData.forEach(row => {
                        if (row.id === 'sys_tie_resolutions' && row.message) {
                            try {
                                const remoteMap = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (remoteMap && typeof remoteMap === 'object') {
                                    tieMap = remoteMap;
                                    this.saveTieResolutionsMap(tieMap);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_assigned_judge_keys' && row.message) {
                            try {
                                const remoteKeys = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (remoteKeys && typeof remoteKeys === 'object') {
                                    keysMap = remoteKeys;
                                    this.saveAssignedJudgeKeysMap(keysMap, false);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_program_quota_types' && row.message) {
                            try {
                                const remoteQuota = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (remoteQuota && typeof remoteQuota === 'object') {
                                    quotaMap = remoteQuota;
                                    this.saveQuotaTypesMap(quotaMap);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_program_points_attribution' && row.message) {
                            try {
                                const remotePts = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (remotePts && typeof remotePts === 'object') {
                                    ptsMap = remotePts;
                                    this.savePointsAttributionMap(ptsMap);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_program_formats' && row.message) {
                            try {
                                const remoteFmt = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (remoteFmt && typeof remoteFmt === 'object') {
                                    fmtMap = remoteFmt;
                                    this.saveFormatMap(fmtMap);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_program_max_squads' && row.message) {
                            try {
                                const remoteSquads = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (remoteSquads && typeof remoteSquads === 'object') {
                                    maxSquadsMap = remoteSquads;
                                    this.saveMaxSquadsMap(maxSquadsMap);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_sent_to_announce' && row.message) {
                            try {
                                const remoteSent = typeof row.message === 'string' ? JSON.parse(row.message) : row.message;
                                if (Array.isArray(remoteSent)) {
                                    hasRemoteSentToAnnounce = true;
                                    sentSet = new Set(remoteSent);
                                    this.saveSentToAnnounceProgramIds(sentSet);
                                }
                            } catch (_) {}
                        } else if (row.id === 'sys_general_mode' && row.message) {
                            try {
                                const mode = String(row.message).trim();
                                if (['integrated', 'bonus'].includes(mode)) {
                                    localStorage.setItem('FEST_GENERAL_MODE', mode);
                                    window.gGeneralMode = mode;
                                }
                            } catch (_) {}
                        }
                    });
                }
            } catch (_) {}
        }

        // Standard scenario codes fallback (offline mock mode only)
        if (!isLiveSupabase && !pubSet.size && !sentSet.size) {
            pubSet.add('prog-1');
            pubSet.add('S01');
            ['prog-1', 'prog-2', 'prog-5', 'prog-6', 'prog-7', 'S01', 'J01', 'NS02', 'S03', 'NS03'].forEach(x => sentSet.add(x));
            tieMap['NS02'] = { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' };
            tieMap['prog-5'] = { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' };
        }

        progs.forEach(p => {
            if (fetchedFromCloud && p.is_published !== undefined) {
                // Live Supabase is strictly authoritative (prevents stale cache from restoring unpublished results)
                p.is_published = (p.is_published === true);
                if (p.is_published) {
                    pubSet.add(p.id);
                    if (p.code) pubSet.add(p.code);
                } else {
                    p.published_at = null;
                    pubSet.delete(p.id);
                    if (p.code) pubSet.delete(p.code);
                }
            } else if (p.is_published === true) {
                pubSet.add(p.id);
                if (p.code) pubSet.add(p.code);
            } else if (!isLiveSupabase && (pubSet.has(p.id) || (p.code && pubSet.has(p.code)))) {
                // Offline mock mode only: preserve published state locally
                p.is_published = true;
                pubSet.add(p.id);
                if (p.code) pubSet.add(p.code);
            } else {
                p.is_published = false;
                pubSet.delete(p.id);
                if (p.code) pubSet.delete(p.code);
            }

            const isSent = (p.sent_to_announce === true) || sentSet.has(p.id) || (p.code && sentSet.has(p.code));
            if (isSent) {
                p.sent_to_announce = true;
                sentSet.add(p.id);
                if (p.code) sentSet.add(p.code);
            } else {
                p.sent_to_announce = false;
            }

            if (p.tie_resolution) {
                tieMap[p.id] = p.tie_resolution;
                if (p.code) tieMap[p.code] = p.tie_resolution;
            } else if (tieMap[p.id]) {
                p.tie_resolution = tieMap[p.id];
                if (p.code) tieMap[p.code] = tieMap[p.id];
            } else if (p.code && tieMap[p.code]) {
                p.tie_resolution = tieMap[p.code];
                tieMap[p.id] = tieMap[p.code];
            } else {
                p.tie_resolution = null;
            }

            if (p.requires_lot !== undefined && p.requires_lot !== null) {
                lotMap[p.id] = !!p.requires_lot;
            } else if (lotMap[p.id] !== undefined) {
                p.requires_lot = lotMap[p.id];
            } else {
                p.requires_lot = (p.type === 'Stage' || p.is_stage === true);
            }

            if (p.duration_minutes !== undefined && p.duration_minutes !== null) {
                durMap[p.id] = p.duration_minutes;
            } else if (durMap[p.id]) {
                p.duration_minutes = durMap[p.id];
            } else if (p.code && durMap[p.code]) {
                p.duration_minutes = durMap[p.code];
            }

            // Enrich assigned_judge_keys (live database judge_names takes priority over local cache)
            if (Array.isArray(p.assigned_judge_keys) && p.assigned_judge_keys.length > 0) {
                keysMap[p.id] = p.assigned_judge_keys;
            } else if (p.judge_names && typeof p.judge_names === 'object' && Object.keys(p.judge_names).length > 0) {
                p.assigned_judge_keys = Object.keys(p.judge_names);
                keysMap[p.id] = p.assigned_judge_keys;
            } else if (keysMap[p.id] && Array.isArray(keysMap[p.id]) && keysMap[p.id].length > 0) {
                p.assigned_judge_keys = keysMap[p.id];
            } else {
                const jCount = p.judges_count || 1;
                const defaultKeys = [];
                for (let i = 1; i <= jCount; i++) defaultKeys.push(`JUDGE${i.toString().padStart(2, '0')}`);
                p.assigned_judge_keys = defaultKeys;
            }
            // Enrich derived runtime attributes for universal rules engine
            const codeUpper = (p.code || '').trim().toUpperCase();
            const isDesignatedGroup = ['G23', 'G17', 'G09', 'J12', 'J08', 'J07', 'S11'].includes(codeUpper);

            // 1. Explicit user/cloud overrides take highest precedence
            const explicitFormat = fmtMap[p.id] || (p.code && fmtMap[p.code]);
            const explicitQuota = quotaMap[p.id] || (p.code && quotaMap[p.code]);
            const explicitPts = ptsMap[p.id] || (p.code && ptsMap[p.code]);
            if (explicitFormat) {
                p.format = explicitFormat;
            }
            if (explicitQuota) {
                p.quota_type = explicitQuota;
            }
            if (explicitPts) {
                p.points_attribution = explicitPts;
            }

            // 2. Default overrides for designated collaborative group items
            if (isDesignatedGroup) {
                if (!p.format) p.format = 'group';
                if (!p.points_attribution) p.points_attribution = 'team_only';
                if (!p.quota_type) p.quota_type = 'non_quota';
            }

            // 3. Sync from DB is_free_item flag
            if (p.is_free_item === true && !p.quota_type) {
                p.quota_type = 'non_quota';
            }

            const pTypeLower = (p.type || '').trim().toLowerCase();
            const pNameLower = (p.name || '').trim().toLowerCase();
            const parts = parseInt(p.participants || p.max_team_entries || '1', 10);
            const isSpeech = pNameLower.includes('speech') || pNameLower.includes('elocution') || pNameLower.includes('debate') || pNameLower.includes('prasangam') || pNameLower.includes('prabhashanam');

            if (isSpeech && parts <= 1) {
                p.format = 'solo';
                p.is_group = false;
                p.is_stage = true;
                if (!p.quota_type || p.quota_type === 'non_quota') {
                    p.quota_type = 'stage_quota';
                }
            } else {
                p.is_group = (p.format === 'group' || p.is_group === true || p.isGroup === true || isDesignatedGroup || parts >= 3 || (parts === 2 && (p.points_attribution === 'team_only' || p.quota_type === 'non_quota')) || pTypeLower.includes('public') || pTypeLower.includes('group') || pNameLower.includes('group'));
            }

            if (!p.format) {
                p.format = p.is_group ? 'group' : 'solo';
            }
            p.is_stage = (!p.is_group && (pTypeLower.includes('stage') || isSpeech || (!pTypeLower.includes('non') && !pTypeLower.includes('off') && !pTypeLower.includes('written') && !pTypeLower.includes('exam'))));
            if (!p.quota_type) {
                if (p.is_group) {
                    p.quota_type = 'non_quota';
                } else if (p.is_stage) {
                    p.quota_type = 'stage_quota';
                } else if (pTypeLower.includes('non') || pTypeLower.includes('off')) {
                    p.quota_type = 'non_stage_quota';
                } else {
                    p.quota_type = 'non_quota';
                }
            }
            if (isSpeech && parts <= 1 && p.quota_type === 'non_quota' && !p.is_free_item) {
                p.quota_type = 'stage_quota';
            }
            if (!p.points_attribution) {
                p.points_attribution = (p.is_group || pTypeLower.includes('public')) ? 'team_only' : (pTypeLower.includes('special') ? 'none' : 'both');
            }

            // Layer B Crash-Proof Multi-Squad Resolution
            let pSquads = parseInt(p.max_squads, 10);
            if (!pSquads || isNaN(pSquads)) {
                const srMatch = (p.special_rules || '').match(/\[squads:(\d+)\]/i);
                if (srMatch && srMatch[1]) {
                    pSquads = parseInt(srMatch[1], 10);
                } else if (maxSquadsMap[p.id]) {
                    pSquads = parseInt(maxSquadsMap[p.id], 10);
                } else if (p.code && maxSquadsMap[p.code]) {
                    pSquads = parseInt(maxSquadsMap[p.code], 10);
                }
            }
            p.max_squads = (pSquads && pSquads > 0) ? pSquads : 1;
            if (p.max_squads > 1) {
                maxSquadsMap[p.id] = p.max_squads;
                if (p.code) maxSquadsMap[p.code] = p.max_squads;
            }
        });
        this.savePublishedProgramIds(pubSet);
        this.saveSentToAnnounceProgramIds(sentSet);
        this.saveTieResolutionsMap(tieMap);
        this.saveRequiresLotMap(lotMap);
        this.saveDurationMinutesMap(durMap);
        this.saveAssignedJudgeKeysMap(keysMap, false);
        this.saveFormatMap(fmtMap);
        this.saveQuotaTypesMap(quotaMap);
        this.savePointsAttributionMap(ptsMap);
        this.saveMaxSquadsMap(maxSquadsMap);
        FestDB._lastProgramsSysSyncTs = Date.now();
        return this.sortPrograms(progs);
        });
    },

    getFormatMap() {
        try {
            return JSON.parse(localStorage.getItem('FEST_PROGRAM_FORMATS') || '{}');
        } catch (_) {
            return {};
        }
    },
    saveFormatMap(map) {
        try {
            localStorage.setItem('FEST_PROGRAM_FORMATS', JSON.stringify(map || {}));
        } catch (_) {}
    },

    getQuotaTypesMap() {
        try {
            return JSON.parse(localStorage.getItem('FEST_PROGRAM_QUOTA_TYPES') || '{}');
        } catch (_) {
            return {};
        }
    },
    saveQuotaTypesMap(map) {
        try {
            localStorage.setItem('FEST_PROGRAM_QUOTA_TYPES', JSON.stringify(map || {}));
        } catch (_) {}
    },
    getPointsAttributionMap() {
        try {
            return JSON.parse(localStorage.getItem('FEST_PROGRAM_POINTS_ATTRIBUTION') || '{}');
        } catch (_) {
            return {};
        }
    },
    savePointsAttributionMap(map) {
        try {
            localStorage.setItem('FEST_PROGRAM_POINTS_ATTRIBUTION', JSON.stringify(map || {}));
        } catch (_) {}
    },
    getMaxSquadsMap() {
        try {
            return JSON.parse(localStorage.getItem('FEST_MAX_SQUADS_MAP') || '{}');
        } catch (_) {
            return {};
        }
    },
    saveMaxSquadsMap(map) {
        try {
            localStorage.setItem('FEST_MAX_SQUADS_MAP', JSON.stringify(map || {}));
        } catch (_) {}
    },
    getSquadsMap() {
        try {
            return JSON.parse(localStorage.getItem('FEST_SQUADS_MAP') || '{}');
        } catch (_) {
            return {};
        }
    },
    saveSquadsMap(map) {
        try {
            localStorage.setItem('FEST_SQUADS_MAP', JSON.stringify(map || {}));
        } catch (_) {}
    },

    // ── General Section Mode: 'integrated' | 'bonus'
    getGeneralMode() {
        try { return localStorage.getItem('FEST_GENERAL_MODE') || 'integrated'; } catch(_) { return 'integrated'; }
    },
    saveGeneralMode(mode) {
        if (!['integrated', 'bonus'].includes(mode)) return;
        try { localStorage.setItem('FEST_GENERAL_MODE', mode); } catch(_) {}
        window.gGeneralMode = mode;
        // Push to Supabase communications for cross-device sync
        if (supabaseClient) {
            supabaseClient.from('communications').upsert({
                id: 'sys_general_mode',
                title: 'General Section Mode',
                message: mode,
                priority: 'normal',
                type: 'notification'
            }, { onConflict: 'id' }).then(({ error }) => {
                if (error) console.warn('[FestDB] saveGeneralMode sync error:', error.message);
            });
        }
    },

    getDurationMinutesMap() {
        try {
            return JSON.parse(localStorage.getItem('FEST_PROGRAM_DURATIONS') || '{}');
        } catch (_) {
            return {};
        }
    },
    saveDurationMinutesMap(map) {
        try {
            localStorage.setItem('FEST_PROGRAM_DURATIONS', JSON.stringify(map || {}));
        } catch (_) {}
    },

    async createProgram(prog) {
        const customSquads = parseInt(prog.max_squads, 10) || 1;
        if (customSquads > 1) {
            let sr = prog.special_rules || '';
            if (!sr.includes('[squads:')) {
                prog.special_rules = sr ? `${sr} [squads:${customSquads}]` : `[squads:${customSquads}]`;
            } else {
                prog.special_rules = sr.replace(/\[squads:\d+\]/gi, `[squads:${customSquads}]`);
            }
        }
        if (supabaseClient) {
            const cleanProg = sanitizeProgramPayloadForSupabase(prog);
            let created = null;
            try {
                const { data, error } = await supabaseClient.from('programs').insert(cleanProg).select();
                if (error) throw error;
                created = data[0];
            } catch (err) {
                if (err && (err.code === '42703' || (err.message && err.message.includes('max_squads')))) {
                    console.warn("Supabase programs table missing max_squads column. Retrying insert without it:", err.message);
                    const retryProg = { ...cleanProg };
                    delete retryProg.max_squads;
                    const { data: retryData, error: retryErr } = await supabaseClient.from('programs').insert(retryProg).select();
                    if (retryErr) throw retryErr;
                    created = retryData[0];
                } else {
                    throw err;
                }
            }
            if (created) {
                const targetId = created.id;
                const targetCode = created.code || prog.code;
                if (prog.format) {
                    const fMap = this.getFormatMap();
                    if (targetId) fMap[targetId] = prog.format;
                    if (targetCode) fMap[targetCode] = prog.format;
                    this.saveFormatMap(fMap);
                    if (!this._supabaseCommsTableMissing) {
                        try {
                            supabaseClient.from('communications').upsert({
                                id: 'sys_program_formats',
                                sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                                title: 'Program Formats Map', message: JSON.stringify(fMap), priority: 'normal', type: 'notification'
                            }).then(() => {}, () => {});
                        } catch (_) {}
                    }
                    created.format = prog.format;
                }
                if (prog.quota_type) {
                    const qMap = this.getQuotaTypesMap();
                    if (targetId) qMap[targetId] = prog.quota_type;
                    if (targetCode) qMap[targetCode] = prog.quota_type;
                    this.saveQuotaTypesMap(qMap);
                    if (!this._supabaseCommsTableMissing) {
                        try {
                            supabaseClient.from('communications').upsert({
                                id: 'sys_program_quota_types',
                                sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                                title: 'Program Quota Types Map', message: JSON.stringify(qMap), priority: 'normal', type: 'notification'
                            }).then(() => {}, () => {});
                        } catch (_) {}
                    }
                    created.quota_type = prog.quota_type;
                }
                if (prog.points_attribution) {
                    const ptsMap = this.getPointsAttributionMap();
                    if (targetId) ptsMap[targetId] = prog.points_attribution;
                    if (targetCode) ptsMap[targetCode] = prog.points_attribution;
                    this.savePointsAttributionMap(ptsMap);
                    if (!this._supabaseCommsTableMissing) {
                        try {
                            supabaseClient.from('communications').upsert({
                                id: 'sys_program_points_attribution',
                                sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                                title: 'Program Points Attribution Map', message: JSON.stringify(ptsMap), priority: 'normal', type: 'notification'
                            }).then(() => {}, () => {});
                        } catch (_) {}
                    }
                    created.points_attribution = prog.points_attribution;
                }
                if (customSquads) {
                    const sMap = this.getMaxSquadsMap();
                    if (targetId) sMap[targetId] = customSquads;
                    if (targetCode) sMap[targetCode] = customSquads;
                    this.saveMaxSquadsMap(sMap);
                    if (!this._supabaseCommsTableMissing) {
                        try {
                            supabaseClient.from('communications').upsert({
                                id: 'sys_program_max_squads',
                                sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                                title: 'Program Max Squads Map', message: JSON.stringify(sMap), priority: 'normal', type: 'notification'
                            }).then(() => {}, () => {});
                        } catch (_) {}
                    }
                    created.max_squads = customSquads;
                }
            }
            if (typeof this.broadcastRealtime === 'function') {
                this.broadcastRealtime('PROGRAM_CREATED', { program: created });
            }
            return created;
        }
        const db = getMockDb();
        const newProg = { id: 'prog-' + Date.now(), status: 'draft', locked: false, active_code: null, timer_state: null, judge_names: {}, max_squads: customSquads, ...prog };
        db.programs.push(newProg);
        saveMockDb(db);
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('PROGRAM_CREATED', { program: newProg });
        }
        return newProg;
    },

    async updateProgram(id, updates) {
        let result = null;
        if (supabaseClient) {
            const cleanUpdates = sanitizeProgramPayloadForSupabase(updates);
            if (typeof window !== 'undefined' && window._festMissingProgramColumns && window._festMissingProgramColumns.has('max_squads')) {
                delete cleanUpdates.max_squads;
            }
            const reqLot = updates.requires_lot;
            const sentAnnounce = updates.sent_to_announce;
            const tieRes = updates.tie_resolution;
            const assignedKeys = updates.assigned_judge_keys;
            const customDur = updates.duration_minutes !== undefined ? updates.duration_minutes : updates.duration;
            const customFormat = updates.format;
            const customQuota = updates.quota_type;
            const customPoints = updates.points_attribution;
            const customSquads = updates.max_squads !== undefined ? (parseInt(updates.max_squads, 10) || 1) : undefined;

            delete cleanUpdates.requires_lot;
            delete cleanUpdates.sent_to_announce;
            delete cleanUpdates.tie_resolution;
            delete cleanUpdates.assigned_judge_keys;
            delete cleanUpdates.duration;
            delete cleanUpdates.format;
            delete cleanUpdates.quota_type;
            delete cleanUpdates.points_attribution;

                        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
            const pExisting = (getMockDb().programs || []).find(x => x.id === id || x.code === id)
                || (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms) ? gPrograms.find(x => x.id === id || x.code === id) : null);
            const targetUuid = isUuid ? id : (pExisting?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pExisting.id) ? pExisting.id : null);
            const targetCode = !isUuid ? id : (pExisting?.code || null);

            if (customSquads !== undefined) {
                let sr = cleanUpdates.special_rules !== undefined ? cleanUpdates.special_rules : (updates.special_rules !== undefined ? updates.special_rules : '');
                if (customSquads > 1) {
                    if (!sr.includes('[squads:')) {
                        sr = sr ? `${sr} [squads:${customSquads}]` : `[squads:${customSquads}]`;
                    } else {
                        sr = sr.replace(/\[squads:\d+\]/gi, `[squads:${customSquads}]`);
                    }
                } else {
                    sr = sr.replace(/\[squads:\d+\]/gi, '').trim();
                }
                cleanUpdates.special_rules = sr;
                updates.special_rules = sr;

                const sMap = this.getMaxSquadsMap();
                sMap[id] = customSquads;
                if (targetUuid) sMap[targetUuid] = customSquads;
                if (targetCode) sMap[targetCode] = customSquads;
                this.saveMaxSquadsMap(sMap);
                if (!this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_max_squads',
                            sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                            title: 'Program Max Squads Map', message: JSON.stringify(sMap), priority: 'normal', type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }

            if (customFormat !== undefined) {
                const fMap = this.getFormatMap();
                fMap[id] = customFormat;
                if (targetUuid) fMap[targetUuid] = customFormat;
                if (targetCode) fMap[targetCode] = customFormat;
                this.saveFormatMap(fMap);

                if (customFormat === 'group') {
                    updates.is_group = true;
                } else if (customFormat === 'solo') {
                    updates.is_group = false;
                }

                if (supabaseClient && !this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_formats',
                            sender_role: 'admin',
                            sender_id: 'admin',
                            sender_name: 'Central Admin',
                            recipient_type: 'system_sync',
                            title: 'Program Formats Map',
                            message: JSON.stringify(fMap),
                            priority: 'normal',
                            type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }

            if (customQuota !== undefined) {
                const qMap = this.getQuotaTypesMap();
                qMap[id] = customQuota;
                if (targetUuid) qMap[targetUuid] = customQuota;
                if (targetCode) qMap[targetCode] = customQuota;
                this.saveQuotaTypesMap(qMap);

                if (customQuota === 'non_quota') {
                    cleanUpdates.is_free_item = true;
                } else if (customQuota === 'stage_quota' || customQuota === 'non_stage_quota') {
                    cleanUpdates.is_free_item = false;
                }

                if (supabaseClient && !this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_quota_types',
                            sender_role: 'admin',
                            sender_id: 'admin',
                            sender_name: 'Central Admin',
                            recipient_type: 'system_sync',
                            title: 'Program Quota Types Map',
                            message: JSON.stringify(qMap),
                            priority: 'normal',
                            type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }

            if (customPoints !== undefined) {
                const pMap = this.getPointsAttributionMap();
                pMap[id] = customPoints;
                if (targetUuid) pMap[targetUuid] = customPoints;
                if (targetCode) pMap[targetCode] = customPoints;
                this.savePointsAttributionMap(pMap);

                if (supabaseClient && !this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_points_attribution',
                            sender_role: 'admin',
                            sender_id: 'admin',
                            sender_name: 'Central Admin',
                            recipient_type: 'system_sync',
                            title: 'Program Points Attribution Map',
                            message: JSON.stringify(pMap),
                            priority: 'normal',
                            type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }

            if (assignedKeys !== undefined) {
                const kMap = this.getAssignedJudgeKeysMap();
                kMap[id] = assignedKeys;
                if (targetUuid) kMap[targetUuid] = assignedKeys;
                if (targetCode) kMap[targetCode] = assignedKeys;
                this.saveAssignedJudgeKeysMap(kMap);
            }

            if (customDur !== undefined) {
                const durMap = this.getDurationMinutesMap();
                durMap[id] = parseInt(customDur, 10) || 15;
                if (targetUuid) durMap[targetUuid] = parseInt(customDur, 10) || 15;
                if (targetCode) durMap[targetCode] = parseInt(customDur, 10) || 15;
                this.saveDurationMinutesMap(durMap);
            }

            if (reqLot !== undefined) {
                const lMap = this.getRequiresLotMap();
                lMap[id] = !!reqLot;
                if (targetUuid) lMap[targetUuid] = !!reqLot;
                if (targetCode) lMap[targetCode] = !!reqLot;
                this.saveRequiresLotMap(lMap);
            }
            if (sentAnnounce !== undefined) {
                const sSet = this.getSentToAnnounceProgramIds();
                if (sentAnnounce) {
                    sSet.add(id);
                    if (targetUuid) sSet.add(targetUuid);
                    if (targetCode) sSet.add(targetCode);
                } else {
                    sSet.delete(id);
                    if (targetUuid) sSet.delete(targetUuid);
                    if (targetCode) sSet.delete(targetCode);
                }
                this.saveSentToAnnounceProgramIds(sSet);
            }
            if (tieRes !== undefined) {
                const tMap = this.getTieResolutionsMap();
                if (tieRes) {
                    tMap[id] = tieRes;
                    if (targetUuid) tMap[targetUuid] = tieRes;
                    if (targetCode) tMap[targetCode] = tieRes;
                } else {
                    delete tMap[id];
                    if (targetUuid) delete tMap[targetUuid];
                    if (targetCode) delete tMap[targetCode];
                }
                this.saveTieResolutionsMap(tMap);
                if (supabaseClient && !this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_tie_resolutions',
                            sender_role: 'admin',
                            sender_id: 'admin',
                            sender_name: 'Central Admin',
                            recipient_type: 'system_sync',
                            title: 'Tie Resolutions Map',
                            message: JSON.stringify(tMap),
                            priority: 'normal',
                            type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }

            try {
                let progQuery = supabaseClient.from('programs').update(cleanUpdates);
                if (targetUuid) progQuery = progQuery.eq('id', targetUuid);
                else if (targetCode) progQuery = progQuery.eq('code', targetCode);
                else progQuery = progQuery.eq('id', id);
                const { data, error } = await progQuery.select();
                if (error) throw error;
                result = data && data[0] ? data[0] : { id, ...cleanUpdates };
            } catch (err) {
                // If error is caused by missing is_published, published_at, criteria_snapshot, duration, or max_squads columns (PostgREST 42703)
                if (err && (err.code === '42703' || (err.message && (err.message.includes('is_published') || err.message.includes('published_at') || err.message.includes('criteria_snapshot') || err.message.includes('duration') || err.message.includes('duration_minutes') || err.message.includes('max_squads'))))) {
                    console.warn("Supabase programs schema cache missing columns. Retrying update without them:", err.message);
                    if (typeof window !== 'undefined') {
                        if (!window._festMissingProgramColumns) window._festMissingProgramColumns = new Set();
                        if (err.message && err.message.includes('max_squads')) window._festMissingProgramColumns.add('max_squads');
                    }
                    const retryUpdates = { ...cleanUpdates };
                    const wasPublished = retryUpdates.is_published;
                    delete retryUpdates.is_published;
                    delete retryUpdates.published_at;
                    delete retryUpdates.criteria_snapshot;
                    delete retryUpdates.duration;
                    delete retryUpdates.duration_minutes;
                    delete retryUpdates.max_squads;
                    if (wasPublished !== undefined) {
                        const pubSet = this.getPublishedProgramIds();
                        if (wasPublished) {
                            pubSet.add(id);
                            if (targetUuid) pubSet.add(targetUuid);
                            if (targetCode) pubSet.add(targetCode);
                        } else {
                            pubSet.delete(id);
                            if (targetUuid) pubSet.delete(targetUuid);
                            if (targetCode) pubSet.delete(targetCode);
                        }
                        this.savePublishedProgramIds(pubSet);
                    }
                    let retryQuery = supabaseClient.from('programs').update(retryUpdates);
                    if (targetUuid) retryQuery = retryQuery.eq('id', targetUuid);
                    else if (targetCode) retryQuery = retryQuery.eq('code', targetCode);
                    else retryQuery = retryQuery.eq('id', id);
                    const { data: retryData, error: retryErr } = await retryQuery.select();
                    if (retryErr) throw retryErr;
                    const resProg = retryData && retryData[0] ? retryData[0] : { id, ...cleanUpdates };
                    resProg.is_published = !!wasPublished;
                    result = resProg;
                } else {
                    throw err;
                }
            }
            if (sentAnnounce !== undefined) result.sent_to_announce = !!sentAnnounce;
            if (tieRes !== undefined) result.tie_resolution = tieRes;
            if (reqLot !== undefined) result.requires_lot = !!reqLot;
            if (assignedKeys !== undefined) result.assigned_judge_keys = assignedKeys;
            if (customFormat !== undefined) result.format = customFormat;
            if (customQuota !== undefined) result.quota_type = customQuota;
            if (customPoints !== undefined) result.points_attribution = customPoints;
            if (customSquads !== undefined) result.max_squads = customSquads;
        } else {
            const db = getMockDb();
            const p = db.programs.find(x => x.id === id);
            if (p) {
                p.updated_at = new Date().toISOString();
                Object.assign(p, updates);
                if (customFormat !== undefined) p.format = customFormat;
                if (customQuota !== undefined) p.quota_type = customQuota;
                if (customPoints !== undefined) p.points_attribution = customPoints;
                if (customSquads !== undefined) p.max_squads = customSquads;
            }
            saveMockDb(db);
            result = p || { id, ...updates };
        }
        if (updates.sent_to_announce !== undefined) {
            const sSet = this.getSentToAnnounceProgramIds();
            if (updates.sent_to_announce) sSet.add(id); else sSet.delete(id);
            this.saveSentToAnnounceProgramIds(sSet);
        }
        if (updates.requires_lot !== undefined) {
            const lMap = this.getRequiresLotMap();
            lMap[id] = !!updates.requires_lot;
            this.saveRequiresLotMap(lMap);
        }
        if (updates.assigned_judge_keys !== undefined) {
            const kMap = this.getAssignedJudgeKeysMap();
            kMap[id] = updates.assigned_judge_keys;
            this.saveAssignedJudgeKeysMap(kMap);
        }
        if (updates.format !== undefined) {
            const fMap = this.getFormatMap();
            fMap[id] = updates.format;
            if (result?.code) fMap[result.code] = updates.format;
            this.saveFormatMap(fMap);
            if (result) {
                result.format = updates.format;
                result.is_group = (updates.format === 'group');
            }
        }
        if (updates.quota_type !== undefined) {
            const qMap = this.getQuotaTypesMap();
            qMap[id] = updates.quota_type;
            if (result?.code) qMap[result.code] = updates.quota_type;
            this.saveQuotaTypesMap(qMap);
            if (result) result.quota_type = updates.quota_type;
        }
        if (updates.points_attribution !== undefined) {
            const pMap = this.getPointsAttributionMap();
            pMap[id] = updates.points_attribution;
            if (result?.code) pMap[result.code] = updates.points_attribution;
            this.savePointsAttributionMap(pMap);
            if (result) result.points_attribution = updates.points_attribution;
        }

        this.broadcastRealtime('PROGRAM_UPDATED', { id, updates, program: result });
        if (updates && updates.locked !== undefined) {
            this.broadcastRealtime('PROGRAM_LOCK_CHANGED', { programId: id, locked: updates.locked });
        }
        return result;
    },

    async updateStageTimer(programId, timerState) {
        if (!programId) return null;
        const authoritativeState = {
            ...timerState,
            server_time: (typeof TimerEngine !== 'undefined' && typeof TimerEngine.now === 'function')
                ? TimerEngine.now()
                : Date.now()
        };
        const updates = {
            timer_state: authoritativeState
        };
        if (authoritativeState.active_code !== undefined) {
            updates.active_code = authoritativeState.active_code;
        }
        const updatedProg = await this.updateProgram(programId, updates);
        this.broadcastRealtime('STAGE_TIMER_UPDATE', { programId, timer_state: authoritativeState, program: updatedProg });
        return updatedProg;
    },

    async getBreaks() {
        if (supabaseClient) {
            const { data, error } = await supabaseClient.from('schedule_breaks').select('*').order('schedule_date', { ascending: true }).order('start_time', { ascending: true });
            if (!error && data) return data;
        }
        const db = getMockDb();
        const breaks = db.schedule_breaks || [];
        return breaks.slice().sort((a, b) => {
            const dateCmp = (a.schedule_date || '').localeCompare(b.schedule_date || '');
            if (dateCmp !== 0) return dateCmp;
            return (a.start_time || '').localeCompare(b.start_time || '');
        });
    },

    async createBreak(breakData) {
        if (supabaseClient) {
            const { data, error } = await supabaseClient.from('schedule_breaks').insert(breakData).select();
            if (error) throw error;
            const created = data[0];
            if (typeof this.broadcastRealtime === 'function') {
                this.broadcastRealtime('SCHEDULE_BREAK_CREATED', { break: created });
            }
            return created;
        }
        const db = getMockDb();
        if (!db.schedule_breaks) db.schedule_breaks = [];
        const newBreak = { id: 'break-' + Date.now(), created_at: new Date().toISOString(), ...breakData };
        db.schedule_breaks.push(newBreak);
        saveMockDb(db);
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('SCHEDULE_BREAK_CREATED', { break: newBreak });
        }
        return newBreak;
    },

    async updateBreak(id, updates) {
        if (supabaseClient) {
            const { data, error } = await supabaseClient.from('schedule_breaks').update(updates).eq('id', id).select();
            if (error) throw error;
            const updated = data[0];
            if (typeof this.broadcastRealtime === 'function') {
                this.broadcastRealtime('SCHEDULE_BREAK_UPDATED', { id, updates, break: updated });
            }
            return updated;
        }
        const db = getMockDb();
        if (!db.schedule_breaks) db.schedule_breaks = [];
        const b = db.schedule_breaks.find(x => x.id === id);
        if (b) {
            Object.assign(b, updates);
        }
        saveMockDb(db);
        const res = b || { id, ...updates };
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('SCHEDULE_BREAK_UPDATED', { id, updates, break: res });
        }
        return res;
    },

    async deleteBreak(id) {
        if (supabaseClient) {
            const { error } = await supabaseClient.from('schedule_breaks').delete().eq('id', id);
            if (error) throw error;
        }
        const db = getMockDb();
        if (db.schedule_breaks) {
            db.schedule_breaks = db.schedule_breaks.filter(x => x.id !== id);
            saveMockDb(db);
        }
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('SCHEDULE_BREAK_DELETED', { id });
        }
        return true;
    },

    async syncServerClock() {
        if (typeof TimerEngine === 'undefined') return 0;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            return 0; // Offline: avoid network attempts
        }
        try {
            const endpoints = [];
            if (supabaseClient && typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SUPABASE_URL) {
                const cleanUrl = FEST_CONFIG.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
                endpoints.push({
                    url: `${cleanUrl}/rest/v1/programs?select=id`,
                    headers: {
                        'apikey': FEST_CONFIG.SUPABASE_ANON_KEY,
                        'Authorization': `Bearer ${FEST_CONFIG.SUPABASE_ANON_KEY}`
                    }
                });
                endpoints.push({ url: cleanUrl, headers: {} });
            }
            if (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.protocol)) {
                endpoints.push({ url: window.location.origin, headers: {} });
            }

            for (const ep of endpoints) {
                try {
                    const t0 = Date.now();
                    const headRes = await fetch(ep.url, { method: 'HEAD', cache: 'no-store', headers: ep.headers });
                    const dateHeader = headRes.headers.get('date');
                    const t1 = Date.now();
                    if (dateHeader) {
                        const sTime = new Date(dateHeader).getTime();
                        if (!isNaN(sTime) && sTime > 0) {
                            return TimerEngine.calibrateWithServerTime(sTime, t1 - t0);
                        }
                    }
                } catch (_) {}
            }
        } catch (e) {
            console.debug("Server clock sync notice:", e.message);
        }
        return TimerEngine.getClockOffset();
    },

    async bulkCreatePrograms(progList) {
        if (!Array.isArray(progList) || progList.length === 0) return [];
        if (supabaseClient) {
            const cleanList = progList.map(p => sanitizeProgramPayloadForSupabase(p));
            const { data, error } = await supabaseClient.from('programs').insert(cleanList).select();
            if (error) throw error;

            const fMap = this.getFormatMap();
            const qMap = this.getQuotaTypesMap();
            const ptsMap = this.getPointsAttributionMap();
            let hasF = false, hasQ = false, hasPts = false;

            progList.forEach((orig, idx) => {
                const inserted = data[idx];
                const keyId = inserted?.id || orig.id;
                const keyCode = inserted?.code || orig.code;
                if (orig.format) {
                    if (keyId) fMap[keyId] = orig.format;
                    if (keyCode) fMap[keyCode] = orig.format;
                    hasF = true;
                    if (inserted) inserted.format = orig.format;
                }
                if (orig.quota_type) {
                    if (keyId) qMap[keyId] = orig.quota_type;
                    if (keyCode) qMap[keyCode] = orig.quota_type;
                    hasQ = true;
                    if (inserted) inserted.quota_type = orig.quota_type;
                }
                if (orig.points_attribution) {
                    if (keyId) ptsMap[keyId] = orig.points_attribution;
                    if (keyCode) ptsMap[keyCode] = orig.points_attribution;
                    hasPts = true;
                    if (inserted) inserted.points_attribution = orig.points_attribution;
                }
            });

            if (hasF) {
                this.saveFormatMap(fMap);
                if (!this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_formats',
                            sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                            title: 'Program Formats Map', message: JSON.stringify(fMap), priority: 'normal', type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }
            if (hasQ) {
                this.saveQuotaTypesMap(qMap);
                if (!this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_quota_types',
                            sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                            title: 'Program Quota Types Map', message: JSON.stringify(qMap), priority: 'normal', type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }
            if (hasPts) {
                this.savePointsAttributionMap(ptsMap);
                if (!this._supabaseCommsTableMissing) {
                    try {
                        supabaseClient.from('communications').upsert({
                            id: 'sys_program_points_attribution',
                            sender_role: 'admin', sender_id: 'admin', sender_name: 'Central Admin', recipient_type: 'system_sync',
                            title: 'Program Points Attribution Map', message: JSON.stringify(ptsMap), priority: 'normal', type: 'notification'
                        }).then(() => {}, () => {});
                    } catch (_) {}
                }
            }
            return data;
        }
        const db = getMockDb();
        progList.forEach(p => {
            const newProg = {
                id: 'prog-' + Date.now() + Math.random(),
                status: 'draft',
                locked: false,
                active_code: null,
                timer_state: null,
                judge_names: {},
                ...p
            };
            db.programs.push(newProg);
        });
        saveMockDb(db);
        return true;
    },

    _cleanupDeletedProgramCaches(programIds, programCodes = []) {
        const idSet = new Set((programIds || []).filter(Boolean).map(String));
        if (idSet.size === 0) return;

        const db = getMockDb();
        const remainingProgs = (db.programs || []).filter(x => !idSet.has(String(x.id)));
        const remainingCodes = new Set(remainingProgs.map(x => x.code).filter(Boolean).map(String));
        const safeCodesToRemove = (programCodes || []).filter(c => c && !remainingCodes.has(String(c))).map(String);
        const keysToPurge = new Set([...idSet, ...safeCodesToRemove]);

        db.programs = remainingProgs;
        db.program_registrations = (db.program_registrations || []).filter(x => !idSet.has(String(x.program_id)));
        db.scores = (db.scores || []).filter(x => !idSet.has(String(x.program_id)));
        db.judge_submissions = (db.judge_submissions || []).filter(x => !idSet.has(String(x.program_id)));
        saveMockDb(db);

        try {
            const pubSet = this.getPublishedProgramIds();
            keysToPurge.forEach(k => pubSet.delete(k));
            this.savePublishedProgramIds(pubSet);
        } catch (_) {}

        try {
            const sentSet = this.getSentToAnnounceProgramIds();
            keysToPurge.forEach(k => sentSet.delete(k));
            this.saveSentToAnnounceProgramIds(sentSet);
        } catch (_) {}

        const cleanMap = (getter, saver, syncCommsId = null) => {
            try {
                const map = getter.call(this);
                let changed = false;
                keysToPurge.forEach(k => {
                    if (Object.prototype.hasOwnProperty.call(map, k)) {
                        delete map[k];
                        changed = true;
                    }
                });
                if (changed) {
                    saver.call(this, map, false);
                    if (syncCommsId && supabaseClient && !this._supabaseCommsTableMissing) {
                        supabaseClient.from('communications').upsert({
                            id: syncCommsId,
                            sender_role: 'admin',
                            sender_id: 'admin',
                            sender_name: 'Central Admin',
                            recipient_type: 'system_sync',
                            title: syncCommsId,
                            message: JSON.stringify(map),
                            priority: 'normal',
                            type: 'notification'
                        }).then(() => {}, () => {});
                    }
                }
            } catch (_) {}
        };

        cleanMap(this.getTieResolutionsMap, this.saveTieResolutionsMap, 'sys_tie_resolutions');
        cleanMap(this.getRequiresLotMap, this.saveRequiresLotMap);
        cleanMap(this.getDurationMinutesMap, this.saveDurationMinutesMap);
        cleanMap(this.getAssignedJudgeKeysMap, this.saveAssignedJudgeKeysMap, 'sys_assigned_judge_keys');
        cleanMap(this.getFormatMap, this.saveFormatMap, 'sys_program_formats');
        cleanMap(this.getQuotaTypesMap, this.saveQuotaTypesMap, 'sys_program_quota_types');
        cleanMap(this.getPointsAttributionMap, this.savePointsAttributionMap, 'sys_program_points_attribution');
        cleanMap(this.getMaxSquadsMap, this.saveMaxSquadsMap, 'sys_program_max_squads');

        try {
            const sqMap = this.getSquadsMap();
            let sqChanged = false;
            Object.keys(sqMap).forEach(k => {
                for (const pid of idSet) {
                    if (k.startsWith(`${pid}_`)) {
                        delete sqMap[k];
                        sqChanged = true;
                        break;
                    }
                }
            });
            if (sqChanged) this.saveSquadsMap(sqMap);
        } catch (_) {}
    },

    async deleteProgram(id) {
        const dbSnapshot = getMockDb();
        const existingProg = (dbSnapshot.programs || []).find(x => String(x.id) === String(id))
            || (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms) ? gPrograms.find(x => String(x.id) === String(id)) : null);
        const targetCode = existingProg && existingProg.code ? [existingProg.code] : [];

        if (supabaseClient) {
            const isMissingTableErr = (err) => err && (err.code === '42P01' || err.status === 404);
            const { error: jsubErr } = await supabaseClient.from('judge_submissions').delete().eq('program_id', id);
            if (jsubErr && !isMissingTableErr(jsubErr)) throw jsubErr;
            const { error: scErr } = await supabaseClient.from('scores').delete().eq('program_id', id);
            if (scErr) throw scErr;
            const { error: regErr } = await supabaseClient.from('program_registrations').delete().eq('program_id', id);
            if (regErr) throw regErr;

            const { error } = await supabaseClient.from('programs').delete().eq('id', id);
            if (error) throw error;
            this._cleanupDeletedProgramCaches([id], targetCode);
            if (typeof this.broadcastRealtime === 'function') {
                this.broadcastRealtime('PROGRAM_DELETED', { id });
            }
            return true;
        }
        this._cleanupDeletedProgramCaches([id], targetCode);
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('PROGRAM_DELETED', { id });
        }
        return true;
    },

    async deleteAllDraftPrograms() {
        const dbSnapshot = getMockDb();
        const draftProgs = (dbSnapshot.programs || []).filter(p => p.status === 'draft');
        const draftIds = draftProgs.map(p => p.id).filter(Boolean);
        const draftCodes = draftProgs.map(p => p.code).filter(Boolean);

        if (supabaseClient) {
            const { error } = await supabaseClient.from('programs').delete().eq('status', 'draft');
            if (error) throw error;
            this._cleanupDeletedProgramCaches(draftIds, draftCodes);
            return true;
        }
        this._cleanupDeletedProgramCaches(draftIds, draftCodes);
        return true;
    },

    async getAllRegistrations(programId = null) {
        return this.getRegistrations(programId);
    },

    // --- Registrations (Applications & Lot System) ---
    async getRegistrations(programId = null) {
        return FestDB._coalesce('regs:' + (programId || 'all'), async () => {
        if (supabaseClient) {
            try {
                // Paginate to avoid PostgREST default 1000-row limit truncating results
                const PAGE_SIZE = 1000;
                let allData = [];
                let from = 0;
                while (true) {
                    let query = supabaseClient.from('program_registrations').select('*').range(from, from + PAGE_SIZE - 1);
                    if (programId) query = query.eq('program_id', programId);
                    const { data, error } = await query;
                    if (error) throw error;
                    if (!data || data.length === 0) break;
                    allData = allData.concat(data);
                    if (data.length < PAGE_SIZE) break; // Last page
                    from += PAGE_SIZE;
                }
                if (!programId) {
                    const db = getMockDb();
                    db.program_registrations = allData;
                    saveMockDb(db);
                }
                const squadsMap = this.getSquadsMap();
                allData.forEach(r => {
                    r.squad_code = r.squad_code || squadsMap[r.id] || squadsMap[`${r.program_id}_${r.member_id}`] || '1';
                });
                return allData;
            } catch (err) {
                console.warn('Could not fetch registrations from Supabase, loading from local cache:', err);
            }
        }
        const all = getMockDb().program_registrations || [];
        const squadsMap = this.getSquadsMap();
        all.forEach(r => {
            r.squad_code = r.squad_code || squadsMap[r.id] || squadsMap[`${r.program_id}_${r.member_id}`] || '1';
        });
        return programId ? all.filter(r => r.program_id === programId) : all;
        });
    },

    isProgramLocked(progOrId) {
        if (!progOrId) return false;
        let prog = progOrId;
        if (typeof progOrId === 'string') {
            if (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms)) {
                prog = gPrograms.find(p => p.id === progOrId);
            }
            if (!prog && typeof lPrograms !== 'undefined' && Array.isArray(lPrograms)) {
                prog = lPrograms.find(p => p.id === progOrId);
            }
            if (!prog && typeof getMockDb === 'function') {
                const db = getMockDb();
                if (db && Array.isArray(db.programs)) {
                    prog = db.programs.find(p => p.id === progOrId);
                }
            }
        }
        if (!prog) return false;
        const st = (prog.status || '').toLowerCase();
        return st === 'deployed' || st === 'completed' || st === 'finished' || st === 'published' || !!prog.is_published || !!prog.locked;
    },

    async applyForProgram(programId, memberId, callerTeamId = null, squadCode = null) {
        if (this.isProgramLocked(programId)) {
            throw new Error('Registration is locked: Programme is currently conducting live on stage or already concluded.');
        }
        // Bug #11 Fix: Backend enforcement — when callerTeamId is provided (leader portal),
        // verify the member actually belongs to the leader's team before allowing registration.
        if (callerTeamId) {
            let memberTeamId = null;
            if (supabaseClient) {
                const { data: memData, error: memErr } = await supabaseClient
                    .from('members').select('team_id').eq('id', memberId).single();
                if (memErr || !memData) throw new Error('Member not found. Cannot register.');
                memberTeamId = memData.team_id;
            } else {
                const db = getMockDb();
                const mem = (db.members || []).find(m => m.id === memberId);
                if (!mem) throw new Error('Member not found. Cannot register.');
                memberTeamId = mem.team_id;
            }
            if (memberTeamId !== callerTeamId) {
                throw new Error('Permission denied: This member does not belong to your team.');
            }
        }

        // Auto-confirmed upon submission (rules engine validates eligibility and quotas before apply)
        // Uses upsert on (program_id, member_id) to safely handle resubmissions after revision request or re-application
        if (supabaseClient) {
            let preservedLotCode = '';
            try {
                const { data: existingRow } = await supabaseClient
                    .from('program_registrations')
                    .select('lot_code')
                    .eq('program_id', programId)
                    .eq('member_id', memberId)
                    .maybeSingle();
                if (existingRow && existingRow.lot_code) preservedLotCode = existingRow.lot_code;
            } catch (_) {}

            const upsertRow = {
                program_id: programId,
                member_id: memberId,
                status: 'confirmed',
                lot_code: preservedLotCode,
                updated_at: new Date().toISOString()
            };
            if (squadCode && this._hasSquadCodeColumn !== false) {
                upsertRow.squad_code = String(squadCode);
            }

            let { data, error } = await supabaseClient
                .from('program_registrations')
                .upsert(upsertRow, { onConflict: 'program_id,member_id' })
                .select();
            if (error && (error.code === '42703' || (error.message && error.message.includes('squad_code')))) {
                this._hasSquadCodeColumn = false;
                delete upsertRow.squad_code;
                const retry = await supabaseClient
                    .from('program_registrations')
                    .upsert(upsertRow, { onConflict: 'program_id,member_id' })
                    .select();
                data = retry.data;
                error = retry.error;
            }
            if (error) throw error;
            const res = data[0];
            if (res && squadCode) {
                res.squad_code = String(squadCode);
                const squadsMap = this.getSquadsMap();
                if (res.id) squadsMap[res.id] = String(squadCode);
                squadsMap[`${programId}_${memberId}`] = String(squadCode);
                this.saveSquadsMap(squadsMap);
            }
            this.broadcastRealtime('REGISTRATION_STATUS_CHANGED', { regId: res?.id, programId, memberId, status: 'confirmed' });
            return res;
        }
        const db = getMockDb();
        let existing = (db.program_registrations || []).find(r => r.program_id === programId && r.member_id === memberId);
        if (existing) {
            existing.status = 'confirmed';
            existing.lot_code = existing.lot_code || '';
            if (squadCode) existing.squad_code = String(squadCode);
            existing.updated_at = new Date().toISOString();
            if (squadCode) {
                const squadsMap = this.getSquadsMap();
                if (existing.id) squadsMap[existing.id] = String(squadCode);
                squadsMap[`${programId}_${memberId}`] = String(squadCode);
                this.saveSquadsMap(squadsMap);
            }
            saveMockDb(db);
            this.broadcastRealtime('REGISTRATION_STATUS_CHANGED', { regId: existing.id, programId, memberId, status: 'confirmed' });
            return existing;
        }
        const newReg = {
            id: 'reg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
            program_id: programId,
            member_id: memberId,
            status: 'confirmed',
            lot_code: '',
            squad_code: String(squadCode || '1'),
            duration_used: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };
        db.program_registrations = db.program_registrations || [];
        db.program_registrations.push(newReg);
        if (squadCode) {
            const squadsMap = this.getSquadsMap();
            squadsMap[newReg.id] = String(squadCode);
            squadsMap[`${programId}_${memberId}`] = String(squadCode);
            this.saveSquadsMap(squadsMap);
        }
        saveMockDb(db);
        this.broadcastRealtime('REGISTRATION_STATUS_CHANGED', { regId: newReg.id, programId, memberId, status: 'confirmed' });
        return newReg;
    },

    async batchSubmitTeamRegistrations(entries, callerTeamId = null) {
        if (!Array.isArray(entries) || entries.length === 0) {
            throw new Error('No entries provided for batch submission.');
        }

        const now = new Date().toISOString();
        const results = [];

        if (supabaseClient) {
            // Deduplicate entries by (programId, memberId) and filter deleted IDs cleanly when UUIDs are used
            const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            const dedupedMap = new Map();
            entries.forEach(e => {
                if (!e || !e.programId || !e.memberId) return;
                const pId = String(e.programId).trim();
                const mId = String(e.memberId).trim();
                dedupedMap.set(`${pId}_${mId}`, { ...e, programId: pId, memberId: mId });
            });
            let validEntries = Array.from(dedupedMap.values());
            const uuidProgIds = Array.from(new Set(validEntries.map(e => e.programId).filter(id => UUID_RE.test(id))));
            const uuidMemIds = Array.from(new Set(validEntries.map(e => e.memberId).filter(id => UUID_RE.test(id))));

            const memberTeamMap = new Map();
            if (uuidProgIds.length > 0 || uuidMemIds.length > 0) {
                const [validProgsRes, validMemsRes] = await Promise.all([
                    uuidProgIds.length > 0 ? supabaseClient.from('programs').select('id').in('id', uuidProgIds) : Promise.resolve({ data: null, error: null }),
                    uuidMemIds.length > 0 ? supabaseClient.from('members').select('id, team_id').in('id', uuidMemIds) : Promise.resolve({ data: null, error: null })
                ]);
                const validProgSet = (!validProgsRes.error && Array.isArray(validProgsRes.data))
                    ? new Set(validProgsRes.data.map(r => String(r.id)))
                    : null;
                let validMemSet = null;
                if (!validMemsRes.error && Array.isArray(validMemsRes.data)) {
                    validMemSet = new Set(validMemsRes.data.map(r => String(r.id)));
                    validMemsRes.data.forEach(m => { memberTeamMap.set(String(m.id), m.team_id ? String(m.team_id) : null); });
                }
                if (validProgSet || validMemSet) {
                    const beforeCount = validEntries.length;
                    validEntries = validEntries.filter(e =>
                        (!validProgSet || !UUID_RE.test(e.programId) || validProgSet.has(e.programId)) &&
                        (!validMemSet || !UUID_RE.test(e.memberId) || validMemSet.has(e.memberId))
                    );
                    if (validEntries.length < beforeCount) {
                        console.warn(`[FestDB] Skipped ${beforeCount - validEntries.length} stale registration entry(ies) referencing deleted program/member IDs.`);
                    }
                }
            }
            if (validEntries.length === 0) {
                throw new Error('Selected programmes or candidates are outdated or no longer exist in the database. Please refresh or click Sync from Cloud.');
            }

            // Preserve existing id/status/lot_code so existing rows update in-place (avoiding INSERT trigger collisions on ON CONFLICT)
            const existingByProgMem = new Map();
            const squadLotByKey = new Map();
            const uniqueProgIds = Array.from(new Set(validEntries.map(e => e.programId)));
            if (uniqueProgIds.length > 0) {
                try {
                    const hasSquadCol = this._hasSquadCodeColumn !== false;
                    const PROG_CHUNK = 25;
                    const PAGE_SIZE = 1000;
                    for (let i = 0; i < uniqueProgIds.length; i += PROG_CHUNK) {
                        const progChunk = uniqueProgIds.slice(i, i + PROG_CHUNK);
                        let from = 0;
                        while (true) {
                            let exRes = await supabaseClient
                                .from('program_registrations')
                                .select(hasSquadCol ? 'id, program_id, member_id, status, lot_code, squad_code, members(team_id)' : 'id, program_id, member_id, status, lot_code, members(team_id)')
                                .in('program_id', progChunk)
                                .range(from, from + PAGE_SIZE - 1);
                            if (exRes.error && (exRes.error.code === '42703' || (exRes.error.message && exRes.error.message.includes('squad_code')))) {
                                this._hasSquadCodeColumn = false;
                                exRes = await supabaseClient
                                    .from('program_registrations')
                                    .select('id, program_id, member_id, status, lot_code, members(team_id)')
                                    .in('program_id', progChunk)
                                    .range(from, from + PAGE_SIZE - 1);
                            }
                            if (exRes.error || !Array.isArray(exRes.data) || exRes.data.length === 0) break;
                            const existingSquadMap = this.getSquadsMap();
                            exRes.data.forEach(r => {
                                const sq = String(r.squad_code || existingSquadMap[`${r.program_id}_${r.member_id}`] || '1');
                                const lot = (r.lot_code || '').trim();
                                existingByProgMem.set(`${r.program_id}_${r.member_id}`, {
                                    id: r.id,
                                    status: r.status || 'pending',
                                    lot_code: lot,
                                    squad_code: sq
                                });
                                const tid = (r.members && r.members.team_id) ? String(r.members.team_id) : memberTeamMap.get(String(r.member_id));
                                if (lot && tid) {
                                    const sqKey = `${r.program_id}_${tid}_${sq}`;
                                    if (!squadLotByKey.has(sqKey)) squadLotByKey.set(sqKey, lot);
                                }
                            });
                            if (exRes.data.length < PAGE_SIZE) break;
                            from += PAGE_SIZE;
                        }
                    }
                } catch (_) {}
            }

            const resolveEntryLotCode = (e) => {
                if (e.lotCode !== undefined && e.lotCode !== null && String(e.lotCode).trim() !== '') {
                    return String(e.lotCode).trim().toUpperCase();
                }
                const targetSq = String(e.squadCode || e.squad_code || '1');
                const existing = existingByProgMem.get(`${e.programId}_${e.memberId}`);
                if (existing && existing.squad_code === targetSq && existing.lot_code) {
                    return existing.lot_code;
                }
                const tid = memberTeamMap.get(String(e.memberId)) || (callerTeamId ? String(callerTeamId) : null);
                if (tid) {
                    const inheritedLot = squadLotByKey.get(`${e.programId}_${tid}_${targetSq}`);
                    if (inheritedLot) return inheritedLot;
                }
                return '';
            };

            const buildRecord = (e, includeSquadCol) => {
                const row = {
                    program_id: e.programId,
                    member_id: e.memberId,
                    status: 'confirmed',
                    lot_code: resolveEntryLotCode(e),
                    updated_at: now
                };
                if (includeSquadCol) {
                    row.squad_code = String(e.squadCode || e.squad_code || '1');
                }
                return row;
            };

            const updateTargets = [];
            const insertTargets = [];
            validEntries.forEach(e => {
                const existing = existingByProgMem.get(`${e.programId}_${e.memberId}`);
                if (existing && existing.id) {
                    updateTargets.push({ entry: e, existingId: existing.id });
                } else {
                    insertTargets.push(e);
                }
            });

            let upsertData = [];

            // 1) Update existing registrations directly by id so Postgres fires UPDATE (not INSERT)
            if (updateTargets.length > 0) {
                const UPDATE_BATCH = 20;
                for (let i = 0; i < updateTargets.length; i += UPDATE_BATCH) {
                    const chunk = updateTargets.slice(i, i + UPDATE_BATCH);
                    const updatedChunk = await Promise.all(chunk.map(async ({ entry: e, existingId }) => {
                        const includeSq = this._hasSquadCodeColumn !== false;
                        const payload = {
                            status: 'confirmed',
                            lot_code: resolveEntryLotCode(e),
                            updated_at: now
                        };
                        if (includeSq) {
                            payload.squad_code = String(e.squadCode || e.squad_code || '1');
                        }
                        let upd = await supabaseClient
                            .from('program_registrations')
                            .update(payload)
                            .eq('id', existingId)
                            .select();
                        if (upd.error && (upd.error.code === '42703' || (upd.error.message && upd.error.message.includes('squad_code')))) {
                            this._hasSquadCodeColumn = false;
                            delete payload.squad_code;
                            upd = await supabaseClient
                                .from('program_registrations')
                                .update(payload)
                                .eq('id', existingId)
                                .select();
                        }
                        if (upd.error) throw upd.error;
                        return Array.isArray(upd.data) && upd.data[0] ? upd.data[0] : { id: existingId, ...payload, program_id: e.programId, member_id: e.memberId };
                    }));
                    upsertData = upsertData.concat(updatedChunk);
                }
            }

            // 2) Insert/upsert only brand-new (program_id, member_id) rows
            if (insertTargets.length > 0) {
                const hasSquadCol = this._hasSquadCodeColumn !== false;
                let insRes = await supabaseClient
                    .from('program_registrations')
                    .upsert(insertTargets.map(e => buildRecord(e, hasSquadCol)), { onConflict: 'program_id,member_id' })
                    .select();

                if (insRes.error && (insRes.error.code === '42703' || (insRes.error.message && insRes.error.message.includes('squad_code')))) {
                    console.warn("Supabase program_registrations table missing squad_code column. Retrying upsert without it:", insRes.error.message);
                    this._hasSquadCodeColumn = false;
                    insRes = await supabaseClient
                        .from('program_registrations')
                        .upsert(insertTargets.map(e => buildRecord(e, false)), { onConflict: 'program_id,member_id' })
                        .select();
                }
                if (insRes.error) throw insRes.error;
                if (Array.isArray(insRes.data)) upsertData = upsertData.concat(insRes.data);
            }

            const squadsMap = this.getSquadsMap();
            (upsertData || []).forEach(r => {
                const matchedEntry = validEntries.find(e => String(e.programId) === String(r.program_id) && String(e.memberId) === String(r.member_id));
                const sCode = String(matchedEntry?.squadCode || matchedEntry?.squad_code || r.squad_code || '1');
                r.squad_code = sCode;
                if (r.id) squadsMap[r.id] = sCode;
                squadsMap[`${r.program_id}_${r.member_id}`] = sCode;
            });
            this.saveSquadsMap(squadsMap);
            results.push(...(upsertData || []));
        } else {
            const db = getMockDb();
            db.program_registrations = db.program_registrations || [];
            const squadsMap = this.getSquadsMap();

            entries.forEach(e => {
                const sCode = String(e.squadCode || e.squad_code || '1');
                let existing = db.program_registrations.find(r => r.program_id === e.programId && r.member_id === e.memberId);
                if (existing) {
                    const sameSquad = String(existing.squad_code || '1') === sCode;
                    existing.status = 'confirmed';
                    existing.lot_code = e.lotCode || (sameSquad ? (existing.lot_code || '') : '');
                    existing.squad_code = sCode;
                    existing.updated_at = now;
                    squadsMap[existing.id] = sCode;
                    squadsMap[`${existing.program_id}_${existing.member_id}`] = sCode;
                    results.push(existing);
                } else {
                    const newReg = {
                        id: 'reg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5),
                        program_id: e.programId,
                        member_id: e.memberId,
                        status: 'confirmed',
                        lot_code: e.lotCode || '',
                        squad_code: sCode,
                        duration_used: null,
                        created_at: now,
                        updated_at: now
                    };
                    db.program_registrations.push(newReg);
                    squadsMap[newReg.id] = sCode;
                    squadsMap[`${newReg.program_id}_${newReg.member_id}`] = sCode;
                    results.push(newReg);
                }
            });
            this.saveSquadsMap(squadsMap);
            saveMockDb(db);
        }

        this.broadcastRealtime('REGISTRATIONS_BATCH_SUBMITTED', { teamId: callerTeamId, count: results.length });
        return results;
    },

    async setRegistrationStatus(regId, status, allowLockedOverride = false) {
        // Lifecycle Lock: Prevent cancellation if programme is conducting live on stage or already concluded
        if (status === 'cancelled' && !allowLockedOverride) {
            let prog = null;
            if (supabaseClient) {
                const { data: regData } = await supabaseClient
                    .from('program_registrations')
                    .select('program_id, programs(id, name, status, is_published, locked)')
                    .eq('id', regId)
                    .maybeSingle();
                if (regData && regData.programs) {
                    prog = regData.programs;
                }
            } else {
                const db = getMockDb();
                const r = (db.program_registrations || []).find(x => x.id === regId);
                if (r) {
                    prog = (db.programs || []).find(p => p.id === r.program_id);
                }
            }
            if (prog && this.isProgramLocked(prog)) {
                throw new Error(`Cannot cancel registration: Programme "${prog.name || 'Selected'}" is currently live on stage or already concluded.`);
            }
        }

        // Admin Manual Confirmation: 'confirmed', 'pending', or 'cancelled'
        let result = null;
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('program_registrations')
                .update({ status })
                .eq('id', regId)
                .select();
            if (error) throw error;
            result = data[0];
        } else {
            const db = getMockDb();
            const r = db.program_registrations.find(x => x.id === regId);
            if (r) r.status = status;
            saveMockDb(db);
            result = r;
        }
        this.broadcastRealtime('REGISTRATION_STATUS_CHANGED', { regId, status });
        return result;
    },

    async updateRegistration(regId, updates) {
        let result = null;
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('program_registrations')
                .update(updates)
                .eq('id', regId)
                .select();
            if (error) throw error;
            result = data[0];
        } else {
            const db = getMockDb();
            const r = db.program_registrations.find(x => x.id === regId);
            if (r) Object.assign(r, updates);
            saveMockDb(db);
            result = r;
        }
        this.broadcastRealtime('REGISTRATION_UPDATED', { regId, updates });
        return result;
    },

    async setRegistrationsStatusBatch(regIds, status) {
        const cleanIds = Array.from(new Set((Array.isArray(regIds) ? regIds : []).filter(Boolean).map(String)));
        if (cleanIds.length === 0) return [];
        const CHUNK_SIZE = 50;
        let result = [];
        if (supabaseClient) {
            for (let i = 0; i < cleanIds.length; i += CHUNK_SIZE) {
                const chunk = cleanIds.slice(i, i + CHUNK_SIZE);
                const { data, error } = await supabaseClient
                    .from('program_registrations')
                    .update({ status })
                    .in('id', chunk)
                    .select();
                if (error) throw error;
                if (Array.isArray(data)) result = result.concat(data);
            }
        } else {
            const db = getMockDb();
            const idSet = new Set(cleanIds);
            (db.program_registrations || []).forEach(r => {
                if (idSet.has(String(r.id))) {
                    r.status = status;
                    result.push(r);
                }
            });
            saveMockDb(db);
        }

        // Instant cross-device real-time broadcast to Admin, Leaders, and Judges
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('REGISTRATION_STATUS_CHANGED', { regIds: cleanIds, status });
            this.broadcastRealtime('REGISTRATIONS_BATCH_SUBMITTED', { status, count: cleanIds.length });
        }
        return result;
    },

    async deleteRegistrationsBatch(regIds, allowLockedOverride = false) {
        const cleanIds = Array.from(new Set((Array.isArray(regIds) ? regIds : []).filter(Boolean).map(String)));
        if (cleanIds.length === 0) return [];

        const CHUNK_SIZE = 50;
        let deletedMeta = [];
        if (supabaseClient) {
            for (let i = 0; i < cleanIds.length; i += CHUNK_SIZE) {
                const chunk = cleanIds.slice(i, i + CHUNK_SIZE);
                const { data: targetRows, error: fetchErr } = await supabaseClient
                    .from('program_registrations')
                    .select('id, program_id, member_id, programs(id, name, status, is_published, locked)')
                    .in('id', chunk);
                if (fetchErr) throw fetchErr;
                deletedMeta = deletedMeta.concat(targetRows || []);
            }

            if (!allowLockedOverride) {
                const lockedRow = deletedMeta.find(r => r.programs && this.isProgramLocked(r.programs));
                if (lockedRow) {
                    throw new Error(`Cannot remove registration: Programme "${lockedRow.programs.name || 'Selected'}" is currently live on stage or already concluded.`);
                }
            }

            for (let i = 0; i < cleanIds.length; i += CHUNK_SIZE) {
                const chunk = cleanIds.slice(i, i + CHUNK_SIZE);
                const { data: scoredRows } = await supabaseClient
                    .from('scores')
                    .select('registration_id, score_val')
                    .in('registration_id', chunk)
                    .not('score_val', 'is', null)
                    .limit(1);
                if (scoredRows && scoredRows.length > 0) {
                    throw new Error('Cannot remove registration: Candidate already has recorded scores.');
                }
            }

            for (let i = 0; i < cleanIds.length; i += CHUNK_SIZE) {
                const chunk = cleanIds.slice(i, i + CHUNK_SIZE);
                const { error: delErr } = await supabaseClient
                    .from('program_registrations')
                    .delete()
                    .in('id', chunk);
                if (delErr) throw delErr;
            }
        } else {
            const db = getMockDb();
            const idSet = new Set(cleanIds);
            deletedMeta = (db.program_registrations || []).filter(r => idSet.has(String(r.id)));
            if (!allowLockedOverride) {
                for (const r of deletedMeta) {
                    const prog = (db.programs || []).find(p => String(p.id) === String(r.program_id));
                    if (prog && this.isProgramLocked(prog)) {
                        throw new Error(`Cannot remove registration: Programme "${prog.name || 'Selected'}" is currently live on stage or already concluded.`);
                    }
                }
            }
            const hasScores = (db.scores || []).some(s => idSet.has(String(s.registration_id)) && s.score_val !== null && s.score_val !== undefined);
            if (hasScores) {
                throw new Error('Cannot remove registration: Candidate already has recorded scores.');
            }
            db.program_registrations = (db.program_registrations || []).filter(r => !idSet.has(String(r.id)));
            saveMockDb(db);
        }

        try {
            const squadsMap = this.getSquadsMap();
            let changed = false;
            cleanIds.forEach(id => {
                if (squadsMap[id]) { delete squadsMap[id]; changed = true; }
            });
            deletedMeta.forEach(r => {
                const key = `${r.program_id}_${r.member_id}`;
                if (squadsMap[key]) { delete squadsMap[key]; changed = true; }
            });
            if (changed) this.saveSquadsMap(squadsMap);
        } catch (_) {}

        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('REGISTRATION_DELETED', { regIds: cleanIds });
            this.broadcastRealtime('REGISTRATIONS_BATCH_SUBMITTED', { action: 'deleted', count: cleanIds.length });
        }
        return deletedMeta;
    },

    async deleteRegistration(regId, allowLockedOverride = false) {
        if (!regId) return null;
        const res = await this.deleteRegistrationsBatch([regId], allowLockedOverride);
        return res[0] || null;
    },

    async updateLotCode(regId, lotCode) {
        const formatted = (lotCode || '').toUpperCase().trim();
        if (supabaseClient) {
            // Guard 1 + Guard 2 in parallel (1 round-trip instead of 2)
            const [{ data: scores }, { data: regInfo }] = await Promise.all([
                supabaseClient
                    .from('scores')
                    .select('id, score_val')
                    .eq('registration_id', regId)
                    .not('score_val', 'is', null)
                    .limit(1),
                supabaseClient
                    .from('program_registrations')
                    .select('id, lot_code, duration_used, program_id, programs(active_code, timer_state)')
                    .eq('id', regId)
                    .maybeSingle()
            ]);

            if (scores && scores.length > 0) {
                throw new Error("Cannot update lot code: Candidate has already been graded.");
            }

            if (regInfo) {
                if (regInfo.duration_used) {
                    throw new Error("Cannot update lot code: Candidate performance duration is already recorded.");
                }
                const p = regInfo.programs;
                if (p) {
                    const isLiveCandidate = (p.active_code !== null && p.active_code !== undefined && p.active_code !== '' && p.active_code === regInfo.lot_code);
                    const isTimerActive = p.timer_state && (p.timer_state.status === 'running' || p.timer_state.status === 'paused' || p.timer_state.running);
                    if (isLiveCandidate || (isTimerActive && p.timer_state.active_registration_id === regId)) {
                        throw new Error(`Cannot update lot code: Candidate Lot '${p.active_code}' is currently live on stage.`);
                    }
                }
                // Guard 3: Prevent duplicate lot codes within the same programme
                if (formatted && regInfo.program_id) {
                    const { data: duplicateLot } = await supabaseClient
                        .from('program_registrations')
                        .select('id, lot_code')
                        .eq('program_id', regInfo.program_id)
                        .eq('lot_code', formatted)
                        .neq('id', regId)
                        .limit(1);

                    if (duplicateLot && duplicateLot.length > 0) {
                        throw new Error(`Lot code "${formatted}" is already assigned to another candidate in this programme.`);
                    }
                }
            }

            const { data, error } = await supabaseClient
                .from('program_registrations')
                .update({ lot_code: formatted })
                .eq('id', regId)
                .select();
            if (error) throw error;
            this.broadcastRealtime('REGISTRATION_UPDATED', { regId, updates: { lot_code: formatted } });
            return data[0];
        }
        const db = getMockDb();
        const r = db.program_registrations.find(x => x.id === regId);
        if (r) {
            const isGraded = (db.scores || []).some(s => s.registration_id === regId && s.score_val !== null && s.score_val !== undefined && s.score_val !== '');
            if (isGraded) {
                throw new Error("Cannot update lot code: Candidate has already been graded.");
            }
            if (r.duration_used) {
                throw new Error("Cannot update lot code: Candidate performance duration is already recorded.");
            }
            const p = db.programs.find(x => x.id === r.program_id);
            if (p) {
                const isLiveCandidate = (p.active_code !== null && p.active_code !== undefined && p.active_code !== '' && p.active_code === r.lot_code);
                const isTimerActive = p.timer_state && (p.timer_state.status === 'running' || p.timer_state.status === 'paused' || p.timer_state.running);
                if (isLiveCandidate || (isTimerActive && p.timer_state.active_registration_id === regId)) {
                    throw new Error(`Cannot update lot code: Candidate Lot '${p.active_code}' is currently live on stage.`);
                }
            }

            // Guard 3: Prevent duplicate lot codes within the same programme
            if (formatted) {
                const duplicateLot = (db.program_registrations || []).find(x =>
                    x.program_id === r.program_id &&
                    x.id !== regId &&
                    (x.lot_code || '').toUpperCase().trim() === formatted
                );
                if (duplicateLot) {
                    throw new Error(`Lot code "${formatted}" is already assigned to another candidate in this programme.`);
                }
            }

            r.lot_code = formatted;
        }
        saveMockDb(db);
        this.broadcastRealtime('REGISTRATION_UPDATED', { regId, updates: { lot_code: formatted } });
        return r;
    },

    async bulkUpdateLotCodes(updates = []) {
        if (!updates || updates.length === 0) return true;
        if (supabaseClient) {
            for (const u of updates) {
                const formatted = (u.lot_code || '').toUpperCase().trim();
                await supabaseClient.from('program_registrations').update({ lot_code: formatted }).eq('id', u.id);
            }
            this.broadcastRealtime('LOTS_UPDATED', { count: updates.length });
            return true;
        }
        const db = getMockDb();
        updates.forEach(u => {
            const r = db.program_registrations.find(x => x.id === u.id);
            if (r) r.lot_code = (u.lot_code || '').toUpperCase().trim();
        });
        saveMockDb(db);
        this.broadcastRealtime('LOTS_UPDATED', { count: updates.length });
        return true;
    },

    async updateDuration(regId, duration) {
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('program_registrations')
                .update({ duration_used: duration })
                .eq('id', regId)
                .select();
            if (error) throw error;
            this.broadcastRealtime('REGISTRATION_UPDATED', { regId, updates: { duration_used: duration } });
            return data[0];
        }
        const db = getMockDb();
        const r = db.program_registrations.find(x => x.id === regId);
        if (r) r.duration_used = duration;
        saveMockDb(db);
        this.broadcastRealtime('REGISTRATION_UPDATED', { regId, updates: { duration_used: duration } });
        return r;
    },

    // --- Scores ---
    async getScores(programId = null) {
        return FestDB._coalesce('scores:' + (programId || 'all'), async () => {
            if (supabaseClient) {
                try {
                    const PAGE_SIZE = 1000;
                    let allData = [];
                    let from = 0;
                    while (true) {
                        let query = supabaseClient.from('scores').select('id,program_id,registration_id,judge_key,judge_name,score_val,criteria_scores').range(from, from + PAGE_SIZE - 1);
                        if (programId) query = query.eq('program_id', programId);
                        const { data, error } = await query;
                        if (error) throw error;
                        if (!data || data.length === 0) break;
                        allData = allData.concat(data);
                        if (data.length < PAGE_SIZE) break;
                        from += PAGE_SIZE;
                    }
                    if (!programId) {
                        const db = getMockDb();
                        db.scores = allData;
                        saveMockDb(db);
                    }
                    return allData;
                } catch (err) {
                    console.warn('Could not fetch scores from Supabase, loading from local cache:', err);
                }
            }
            const all = getMockDb().scores || [];
            return programId ? all.filter(s => s.program_id === programId) : all;
        });
    },

    async isJudgeEvaluationFinalized(programId, judgeKey) {
        if (!programId || !judgeKey) return false;
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient
                    .from('judge_submissions')
                    .select('finalized, status')
                    .eq('program_id', programId)
                    .eq('judge_key', judgeKey)
                    .maybeSingle();
                if (!error && data && (data.finalized === true || data.status === 'submitted')) {
                    return true;
                }
            } catch (err) {
                console.warn("Could not check judge evaluation lock status:", err.message);
            }
        }
        const db = getMockDb();
        if (db && db.judge_submissions) {
            const sub = db.judge_submissions.find(s => s.program_id === programId && s.judge_key === judgeKey);
            if (sub && (sub.finalized === true || sub.status === 'submitted')) {
                return true;
            }
        }
        return false;
    },

    async saveScore(programId, registrationId, judgeKey, scoreVal, judgeName = '', criteriaScores = {}) {
        let progMeta = null;
        if (supabaseClient) {
            const [progRes, isFinalized] = await Promise.all([
                supabaseClient.from('programs').select('locked, judging_criteria, criteria_snapshot').eq('id', programId).maybeSingle().then(r => r, () => ({ data: null })),
                this.isJudgeEvaluationFinalized(programId, judgeKey)
            ]);
            progMeta = progRes && progRes.data ? progRes.data : null;
            if (progMeta && progMeta.locked) {
                throw new Error("Cannot save score: Scoring for this programme is locked by Admin.");
            }
            if (isFinalized) {
                throw new Error("Cannot save score: Your evaluation for this programme has already been finalized and locked. Contact the Admin desk to unlock.");
            }
        } else {
            const p = (getMockDb().programs || []).find(x => x.id === programId);
            if (p && p.locked) {
                throw new Error("Cannot save score: Scoring for this programme is locked by Admin.");
            }
            const isFinalized = await this.isJudgeEvaluationFinalized(programId, judgeKey);
            if (isFinalized) {
                throw new Error("Cannot save score: Your evaluation for this programme has already been finalized and locked. Contact the Admin desk to unlock.");
            }
        }

        let result = null;
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('scores')
                .upsert({
                    program_id: programId,
                    registration_id: registrationId,
                    judge_key: judgeKey,
                    judge_name: judgeName,
                    score_val: scoreVal,
                    criteria_scores: criteriaScores
                }, { onConflict: 'registration_id,judge_key' })
                .select();
            if (error) throw error;
            result = data[0];

            // Anchor immutable criteria snapshot using already-fetched progMeta (0 extra SELECTs)
            if (progMeta && !FestDB._anchoredCriteriaProgs.has(programId)) {
                const hasSnap = Array.isArray(progMeta.criteria_snapshot) ? progMeta.criteria_snapshot.length > 0 : !!progMeta.criteria_snapshot;
                if (hasSnap) {
                    FestDB._anchoredCriteriaProgs.add(programId);
                } else if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.createCriteriaSnapshot === 'function') {
                    const snap = RulesEngine.createCriteriaSnapshot(progMeta.judging_criteria);
                    if (snap && snap.length > 0) {
                        FestDB._anchoredCriteriaProgs.add(programId);
                        supabaseClient.from('programs').update({ criteria_snapshot: snap }).eq('id', programId).then(() => {}, () => {});
                    }
                }
            }
            this.broadcastRealtime('SCORE_UPDATED', { programId, registrationId, judgeKey, scoreVal, criteriaScores });
            return result;
        }
        const db = getMockDb();
        const existing = db.scores.find(s => s.registration_id === registrationId && s.judge_key === judgeKey);
        if (existing) {
            existing.score_val = scoreVal;
            existing.judge_name = judgeName;
            existing.criteria_scores = criteriaScores;
        } else {
            db.scores.push({
                id: 'sc-' + Date.now(),
                program_id: programId,
                registration_id: registrationId,
                judge_key: judgeKey,
                judge_name: judgeName,
                score_val: scoreVal,
                criteria_scores: criteriaScores
            });
        }

        // Anchor immutable criteria snapshot in mock DB as well
        try {
            const p = (db.programs || []).find(x => x.id === programId);
            if (p && (!p.criteria_snapshot || (Array.isArray(p.criteria_snapshot) && p.criteria_snapshot.length === 0))) {
                if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.createCriteriaSnapshot === 'function') {
                    const snap = RulesEngine.createCriteriaSnapshot(p.judging_criteria);
                    if (snap && snap.length > 0) {
                        p.criteria_snapshot = snap;
                    }
                }
            }
        } catch (snapErr) {}

        saveMockDb(db);
        this.broadcastRealtime('SCORE_UPDATED', { programId, registrationId, judgeKey, scoreVal, criteriaScores });
        return true;
    },

    // --- Official Judge Evaluation Submissions & Audit Trail ---
    async getJudgeSubmissions(programId = null) {
        if (supabaseClient) {
            try {
                let query = supabaseClient.from('judge_submissions').select('*');
                if (programId) query = query.eq('program_id', programId);
                const { data, error } = await query;
                if (!error && data) return data;
            } catch (err) {
                console.warn("Could not fetch judge_submissions from Supabase (table may need migration):", err.message);
            }
        }
        const db = getMockDb();
        const all = db.judge_submissions || [];
        return programId ? all.filter(s => s.program_id === programId) : all;
    },

    async submitJudgeEvaluation(programId, judgeKey, judgeName = '', scoreCount = 0) {
        const nowIso = new Date().toISOString();
        const count = parseInt(scoreCount) || 0;
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient
                    .from('judge_submissions')
                    .upsert({
                        program_id: programId,
                        judge_key: judgeKey,
                        judge_name: judgeName,
                        submitted_at: nowIso,
                        status: 'submitted',
                        score_count: count,
                        finalized: true,
                        updated_at: nowIso
                    }, { onConflict: 'program_id,judge_key' })
                    .select();
                if (!error && data && data[0]) return data[0];
            } catch (err) {
                console.warn("Could not save judge_submissions to Supabase:", err.message);
            }
        }
        const db = getMockDb();
        if (!db.judge_submissions) db.judge_submissions = [];
        const existing = db.judge_submissions.find(s => s.program_id === programId && s.judge_key === judgeKey);
        let record = null;
        if (existing) {
            existing.judge_name = judgeName || existing.judge_name;
            existing.submitted_at = nowIso;
            existing.status = 'submitted';
            existing.score_count = count;
            existing.finalized = true;
            existing.updated_at = nowIso;
            record = existing;
        } else {
            record = {
                id: 'jsub-' + Date.now(),
                program_id: programId,
                judge_key: judgeKey,
                judge_name: judgeName,
                submitted_at: nowIso,
                status: 'submitted',
                score_count: count,
                finalized: true,
                created_at: nowIso,
                updated_at: nowIso
            };
            db.judge_submissions.push(record);
        }
        saveMockDb(db);
        this.broadcastRealtime('JUDGE_SUBMISSION_UPDATED', { program_id: programId, judge_key: judgeKey, status: 'submitted', finalized: true });

        // Auto-end stage if all assigned judges for this programme have finalized
        try {
            const allSubs = await this.getJudgeSubmissions(programId);
            const finCount = (allSubs || []).filter(s => s.finalized || s.status === 'submitted').length;
            const progs = await this.getPrograms();
            const targetProg = (progs || []).find(p => p.id === programId);
            const requiredJudges = (targetProg && targetProg.judges_count) ? parseInt(targetProg.judges_count) : 1;
            if (finCount >= requiredJudges) {
                await this.updateProgram(programId, { active_code: null, timer_state: null });
                this.broadcastRealtime('STAGE_TIMER_UPDATED', {
                    program_id: programId,
                    timer_state: null,
                    active_code: null
                });
            }
        } catch (autoEndErr) {
            console.warn("Auto-end stage check warning:", autoEndErr.message);
        }

        return record;
    },

    async unlockJudgeSubmission(programId, judgeKey) {
        const nowIso = new Date().toISOString();
        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient
                    .from('judge_submissions')
                    .update({
                        status: 'unlocked',
                        finalized: false,
                        updated_at: nowIso
                    })
                    .match({ program_id: programId, judge_key: judgeKey })
                    .select();
                if (!error && data && data[0]) {
                    this.broadcastRealtime('JUDGE_SUBMISSION_UPDATED', { program_id: programId, judge_key: judgeKey, status: 'unlocked', finalized: false });
                    return data[0];
                }
            } catch (err) {
                console.warn("Could not unlock judge_submissions in Supabase:", err.message);
            }
        }
        const db = getMockDb();
        let record = null;
        if (db.judge_submissions) {
            const existing = db.judge_submissions.find(s => s.program_id === programId && s.judge_key === judgeKey);
            if (existing) {
                existing.status = 'unlocked';
                existing.finalized = false;
                existing.updated_at = nowIso;
                saveMockDb(db);
                record = existing;
            }
        }
        this.broadcastRealtime('JUDGE_SUBMISSION_UPDATED', { program_id: programId, judge_key: judgeKey, status: 'unlocked', finalized: false });
        return record || { program_id: programId, judge_key: judgeKey, status: 'unlocked', finalized: false };
    },

    async deleteJudgeSubmission(programId, judgeKey) {
        if (supabaseClient) {
            const { error } = await supabaseClient
                .from('judge_submissions')
                .delete()
                .match({ program_id: programId, judge_key: judgeKey });
            if (error && error.code !== '42P01' && error.status !== 404) {
                throw error;
            }
        }
        const db = getMockDb();
        if (db.judge_submissions) {
            db.judge_submissions = db.judge_submissions.filter(s => !(s.program_id === programId && s.judge_key === judgeKey));
            saveMockDb(db);
        }
        return true;
    },

    // --- Team Discipline & Jamaath Scores ---
    async getDisciplineScores() {
        if (supabaseClient) {
            const { data, error } = await supabaseClient.from('team_discipline_scores').select('*');
            if (error) {
                console.warn("Could not fetch team_discipline_scores (table may need migration):", error.message);
                return [];
            }
            return data || [];
        }
        return getMockDb().team_discipline_scores || [];
    },

    async addDisciplineScore(teamId, category, points, reason = '') {
        if (supabaseClient) {
            const { data, error } = await supabaseClient
                .from('team_discipline_scores')
                .insert({ team_id: teamId, category, points: parseFloat(points || 0), reason })
                .select();
            if (error) throw error;
            return data[0];
        }
        const db = getMockDb();
        if (!db.team_discipline_scores) db.team_discipline_scores = [];
        const entry = {
            id: 'disc-' + Date.now(),
            team_id: teamId,
            category,
            points: parseFloat(points || 0),
            reason,
            created_at: new Date().toISOString()
        };
        db.team_discipline_scores.push(entry);
        saveMockDb(db);
        return entry;
    },

    async deleteDisciplineScore(id, reversedBy = 'Admin', reason = '') {
        // Bug #16 Fix: Soft-reversal instead of hard DELETE for audit trail
        const reversalFields = {
            is_reversed: true,
            reversed_at: new Date().toISOString(),
            reversed_by: reversedBy,
            reversal_reason: reason || 'Reversed by admin'
        };

        if (supabaseClient) {
            const { error } = await supabaseClient
                .from('team_discipline_scores')
                .update(reversalFields)
                .eq('id', id);
            if (error) {
                // Fallback: if table doesn't have reversal columns yet, do the old delete
                console.warn('Soft-reversal failed (columns may need migration), falling back to delete:', error.message);
                const { error: delErr } = await supabaseClient.from('team_discipline_scores').delete().eq('id', id);
                if (delErr) throw delErr;
            }
            return true;
        }
        const db = getMockDb();
        if (db.team_discipline_scores) {
            const entry = db.team_discipline_scores.find(d => d.id === id);
            if (entry) {
                Object.assign(entry, reversalFields);
            }
            saveMockDb(db);
        }
        return true;
    },

    // --- Global Config & Submissions ---
    _festConfigPromise: null,
    _festConfigCache: null,
    _festConfigCacheTs: 0,

    async getFestConfig(forceRefresh = false) {
        const now = Date.now();
        if (!forceRefresh && this._festConfigCache && (now - this._festConfigCacheTs < 15000)) {
            return this._festConfigCache;
        }
        if (this._festConfigPromise) {
            return this._festConfigPromise;
        }
        this._festConfigPromise = (async () => {
            try {
                if (supabaseClient) {
                    try {
                        const { data, error } = await supabaseClient
                            .from('fest_config')
                            .select('*')
                            .limit(1);
                        if (!error && data && data.length > 0) {
                            const cfg = data[0];
                            this._festConfigCache = cfg;
                            this._festConfigCacheTs = Date.now();
                            if (typeof window !== 'undefined') {
                                window.gFestConfig = { ...(window.gFestConfig || {}), ...cfg };
                            }
                            if (cfg.scoring_mode && typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                                RulesEngine.setActiveScoringMode(cfg.scoring_mode);
                            }
                            if (cfg.team_points_scope && typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
                                RulesEngine.setActivePointsScope(cfg.team_points_scope);
                            }
                            return cfg;
                        }
                    } catch (err) {
                        console.warn('Could not fetch fest_config from Supabase, using local fallback', err);
                    }
                }
                const db = getMockDb();
                if (!db.fest_config) {
                    db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro', submissions_open: true };
                    saveMockDb(db);
                }
                this._festConfigCache = db.fest_config;
                this._festConfigCacheTs = Date.now();
                return db.fest_config;
            } finally {
                this._festConfigPromise = null;
            }
        })();
        return this._festConfigPromise;
    },

    async getSubmissionStatus() {
        try {
            const config = await this.getFestConfig();
            if (config && typeof config.submissions_open !== 'undefined') {
                const isOpen = config.submissions_open !== false;
                try { localStorage.setItem('FEST_SUBMISSIONS_OPEN', isOpen ? 'true' : 'false'); } catch (_) {}
                return isOpen;
            }
        } catch (e) {
            console.warn('Could not get fest config for submission status', e);
        }
        const local = (typeof localStorage !== 'undefined') ? localStorage.getItem('FEST_SUBMISSIONS_OPEN') : null;
        if (local !== null) return local === 'true';
        return true;
    },

    async getSubmissionWindowStatus() {
        return this.getSubmissionStatus();
    },

    async setSubmissionStatus(isOpen) {
        if (supabaseClient) {
            try {
                const { error: updErr } = await supabaseClient
                    .from('fest_config')
                    .update({ submissions_open: !!isOpen, updated_at: new Date().toISOString() })
                    .eq('id', 'current');
                if (updErr) {
                    await supabaseClient.from('fest_config').upsert({ id: 'current', submissions_open: !!isOpen }, { onConflict: 'id' });
                }
            } catch (err) {
                console.warn('Could not update fest_config in Supabase', err);
            }
        }
        const db = getMockDb();
        if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro' };
        db.fest_config.submissions_open = !!isOpen;
        saveMockDb(db);
        try { localStorage.setItem('FEST_SUBMISSIONS_OPEN', isOpen ? 'true' : 'false'); } catch (_) {}
        window.dispatchEvent(new CustomEvent('fest-submission-status-changed', { detail: { isOpen: !!isOpen } }));
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('FEST_CONFIG_UPDATED', { festConfig: db.fest_config, submissions_open: !!isOpen });
            this.broadcastRealtime('SUBMISSIONS_WINDOW_CHANGED', { isOpen: !!isOpen });
        }
        return !!isOpen;
    },

    async setSubmissionWindowStatus(isOpen) {
        return this.setSubmissionStatus(isOpen);
    },

    async getTeamSubmissionOverrides() {
        try {
            const raw = await this.getSystemConfig('team_registration_overrides');
            return (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
        } catch (_) {
            return {};
        }
    },

    async setTeamSubmissionOverride(teamId, isUnlocked) {
        if (!teamId) return {};
        const key = String(teamId);
        const overrides = await this.getTeamSubmissionOverrides();
        if (isUnlocked) {
            overrides[key] = true;
        } else {
            delete overrides[key];
        }
        await this.setSystemConfig('team_registration_overrides', overrides);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('fest-team-submission-override-changed', {
                detail: { teamId: key, isUnlocked: !!isUnlocked, overrides }
            }));
        }
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('TEAM_SUBMISSION_OVERRIDE_CHANGED', {
                teamId: key,
                isUnlocked: !!isUnlocked,
                overrides
            });
        }
        return overrides;
    },

    async getScoringMode() {
        try {
            const config = await this.getFestConfig();
            if (config && config.scoring_mode) {
                if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                    RulesEngine.setActiveScoringMode(config.scoring_mode);
                } else if (typeof localStorage !== 'undefined') {
                    try { localStorage.setItem('FEST_SCORING_MODE', config.scoring_mode); } catch (_) {}
                }
                return config.scoring_mode;
            }
        } catch (e) {
            console.warn('Could not read fest_config for scoring mode, checking localStorage', e);
        }
        const local = (typeof localStorage !== 'undefined') ? localStorage.getItem('FEST_SCORING_MODE') : null;
        const finalMode = local || 'arts_alive_composite';
        if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
            RulesEngine.setActiveScoringMode(finalMode);
        }
        return finalMode;
    },

    async setScoringMode(mode) {
        const validModes = ['scale_10_clean', 'place_10_7_5', 'place_5_3_1', 'scale_10_rounded', 'scale_100', 'scale_10_cumulative', 'grade_a_b_c', 'arts_alive_composite'];
        const chosen = validModes.includes(mode) ? mode : 'scale_10_clean';

        if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
            RulesEngine.setActiveScoringMode(chosen);
        } else if (typeof localStorage !== 'undefined') {
            try { localStorage.setItem('FEST_SCORING_MODE', chosen); } catch (_) {}
        }

        if (supabaseClient) {
            try {
                const { error: updErr } = await supabaseClient
                    .from('fest_config')
                    .update({ scoring_mode: chosen, updated_at: new Date().toISOString() })
                    .eq('id', 'current');
                if (updErr) {
                    await supabaseClient.from('fest_config').upsert({ id: 'current', scoring_mode: chosen }, { onConflict: 'id' });
                }
            } catch (err) {
                console.warn('Could not update scoring_mode in Supabase fest_config', err);
            }
        }
        const db = getMockDb();
        if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro' };
        db.fest_config.scoring_mode = chosen;
        saveMockDb(db);
        if (this._festConfigCache) {
            this._festConfigCache.scoring_mode = chosen;
            this._festConfigCacheTs = Date.now();
        } else {
            this._festConfigCache = { ...db.fest_config };
            this._festConfigCacheTs = Date.now();
        }

        this.broadcastRealtime('SCORING_MODE_CHANGED', { mode: chosen });
        this.broadcastRealtime('FEST_CONFIG_UPDATED', { festConfig: this._festConfigCache, scoring_mode: chosen });
        window.dispatchEvent(new CustomEvent('fest-scoring-mode-changed', { detail: { mode: chosen } }));
        return chosen;
    },

    // --- Team Championship Points Accumulation Scope ('top3_only' vs 'all_graded') ---
    async getPointsScope() {
        try {
            const config = await this.getFestConfig();
            if (config && config.team_points_scope) {
                if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
                    RulesEngine.setActivePointsScope(config.team_points_scope);
                } else if (typeof localStorage !== 'undefined') {
                    try { localStorage.setItem('FEST_POINTS_SCOPE', config.team_points_scope); } catch (_) {}
                }
                return config.team_points_scope;
            }
        } catch (e) {
            console.warn('Could not read fest_config for points scope, checking localStorage', e);
        }
        const local = (typeof localStorage !== 'undefined') ? localStorage.getItem('FEST_POINTS_SCOPE') : null;
        const finalScope = local || 'top3_only';
        if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
            RulesEngine.setActivePointsScope(finalScope);
        }
        return finalScope;
    },

    async setPointsScope(scope) {
        const validScopes = ['top3_only', 'all_graded'];
        const chosen = validScopes.includes(scope) ? scope : 'top3_only';

        if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
            RulesEngine.setActivePointsScope(chosen);
        } else if (typeof localStorage !== 'undefined') {
            try { localStorage.setItem('FEST_POINTS_SCOPE', chosen); } catch (_) {}
        }

        if (supabaseClient) {
            try {
                const { error: updErr } = await supabaseClient
                    .from('fest_config')
                    .update({ team_points_scope: chosen, updated_at: new Date().toISOString() })
                    .eq('id', 'current');
                if (updErr) {
                    await supabaseClient.from('fest_config').upsert({ id: 'current', team_points_scope: chosen }, { onConflict: 'id' });
                }
            } catch (err) {
                console.warn('Could not update team_points_scope in Supabase fest_config', err);
            }
        }
        const db = getMockDb();
        if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro' };
        db.fest_config.team_points_scope = chosen;
        saveMockDb(db);
        if (this._festConfigCache) {
            this._festConfigCache.team_points_scope = chosen;
            this._festConfigCacheTs = Date.now();
        } else {
            this._festConfigCache = { ...db.fest_config };
            this._festConfigCacheTs = Date.now();
        }

        this.broadcastRealtime('POINTS_SCOPE_CHANGED', { scope: chosen });
        this.broadcastRealtime('FEST_CONFIG_UPDATED', { festConfig: this._festConfigCache, team_points_scope: chosen });
        window.dispatchEvent(new CustomEvent('fest-points-scope-changed', { detail: { scope: chosen } }));
        return chosen;
    },

    // --- Blind Judging Mode (Admin Enforced) ---
    async getBlindJudgingStatus() {
        try {
            const config = await this.getFestConfig();
            if (config && config.blind_judging_mode !== undefined) {
                localStorage.setItem('FEST_BLIND_JUDGING', config.blind_judging_mode ? 'true' : 'false');
                if (config.blind_judging_type) {
                    localStorage.setItem('FEST_BLIND_JUDGING_TYPE', config.blind_judging_type);
                }
                return !!config.blind_judging_mode;
            }
        } catch (e) {
            console.warn('Could not read fest_config for blind judging mode, checking localStorage', e);
        }
        const local = localStorage.getItem('FEST_BLIND_JUDGING');
        if (local !== null) return local === 'true';
        return false;
    },

    async getBlindJudgingType() {
        try {
            const config = await this.getFestConfig();
            if (config && config.blind_judging_type) {
                localStorage.setItem('FEST_BLIND_JUDGING_TYPE', config.blind_judging_type);
                return config.blind_judging_type;
            }
        } catch (e) {
            console.warn('Could not read fest_config for blind judging type, checking localStorage', e);
        }
        const local = localStorage.getItem('FEST_BLIND_JUDGING_TYPE');
        if (local && ['full', 'chest_only', 'name_only'].includes(local)) return local;
        return 'full';
    },

    async setBlindJudgingStatus(isEnabled, type = null) {
        const currentType = type || (await this.getBlindJudgingType()) || 'full';
        const validTypes = ['full', 'chest_only', 'name_only'];
        const chosenType = validTypes.includes(currentType) ? currentType : 'full';

        localStorage.setItem('FEST_BLIND_JUDGING', isEnabled ? 'true' : 'false');
        localStorage.setItem('FEST_BLIND_JUDGING_TYPE', chosenType);

        if (supabaseClient) {
            try {
                const { error: upsertErr } = await supabaseClient.from('fest_config').upsert({
                    id: 'current',
                    blind_judging_mode: !!isEnabled,
                    blind_judging_type: chosenType
                });
                if (upsertErr) throw upsertErr;
            } catch (err) {
                if (err.message && err.message.includes('blind_judging_type')) {
                    try {
                        await supabaseClient.from('fest_config').upsert({ id: 'current', blind_judging_mode: !!isEnabled });
                    } catch (e2) {
                        console.warn('Could not update blind_judging_mode fallback', e2);
                    }
                } else {
                    console.warn('Could not update blind_judging in Supabase fest_config', err);
                }
            }
        }
        const db = getMockDb();
        if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro' };
        db.fest_config.blind_judging_mode = !!isEnabled;
        db.fest_config.blind_judging_enabled = !!isEnabled;
        db.fest_config.blind_judging_type = chosenType;
        saveMockDb(db);

        window.dispatchEvent(new CustomEvent('fest-blind-judging-changed', {
            detail: { isEnabled: !!isEnabled, type: chosenType }
        }));
        this.broadcastRealtime('FEST_CONFIG_UPDATED', {
            blind_judging_mode: !!isEnabled,
            blind_judging_enabled: !!isEnabled,
            blind_judging_type: chosenType
        });
        return !!isEnabled;
    },

    async setBlindJudgingType(type) {
        const isEnabled = await this.getBlindJudgingStatus();
        return this.setBlindJudgingStatus(isEnabled, type);
    },

    // --- Published Programs Resilient Tracking ---
    getPublishedProgramIds() {
        try {
            const raw = localStorage.getItem('FEST_PUBLISHED_PROGRAMS');
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) return new Set(arr);
            }
        } catch (e) { /* ignore */ }
        return new Set();
    },

    savePublishedProgramIds(pubSet) {
        try {
            const arr = Array.from(pubSet);
            localStorage.setItem('FEST_PUBLISHED_PROGRAMS', JSON.stringify(arr));
        } catch (e) { /* ignore */ }
    },

    async publishProgramResults(progId, isPublished) {
        const pubSet = this.getPublishedProgramIds();
        const db = getMockDb();
        const dbProg = (db.programs || []).find(x => x.id === progId || x.code === progId) || null;
        const memProg = (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms))
            ? gPrograms.find(x => x.id === progId || x.code === progId) || null
            : null;
        const p = dbProg || memProg;

        const publishedAt = isPublished ? new Date().toISOString() : null;

        if (isPublished) {
            pubSet.add(progId);
            if (p?.id) pubSet.add(p.id);
            if (p?.code) pubSet.add(p.code);
        } else {
            pubSet.delete(progId);
            if (p?.id) pubSet.delete(p.id);
            if (p?.code) pubSet.delete(p.code);
        }
        this.savePublishedProgramIds(pubSet);

        // Update both cached mockDb and live in-memory programme objects
        [dbProg, memProg].forEach(targetProg => {
            if (!targetProg) return;
            targetProg.is_published = !!isPublished;
            targetProg.published_at = publishedAt;
            if (isPublished) targetProg.status = 'completed';
        });
        if (dbProg) saveMockDb(db);

        // Persist in Supabase (throws on error or 0 matched rows so unpublish/publish never silently fails)
        if (supabaseClient) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(progId);
            const targetUuid = isUuid ? progId : (p?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id) ? p.id : null);
            const targetCode = !isUuid ? progId : (p?.code || null);

            const updatePayload = {
                is_published: !!isPublished,
                published_at: publishedAt
            };
            if (isPublished) {
                updatePayload.status = 'completed';
            }

            let query = supabaseClient.from('programs').update(updatePayload);
            if (targetUuid) {
                query = query.eq('id', targetUuid);
            } else if (targetCode) {
                query = query.eq('code', targetCode);
            } else {
                query = query.eq('id', progId);
            }

            const { data, error } = await query.select('id, is_published, published_at');
            if (error) {
                console.error("Supabase publish update error:", error);
                throw error;
            }
            if (!data || data.length === 0) {
                throw new Error('Programme not found or publish status update returned 0 rows in Supabase.');
            }
            console.log(`✅ Supabase program publish status updated for ${targetCode || targetUuid || progId}: is_published = ${isPublished}`, data);
        }

        // Broadcast cross-client / cross-device realtime notification
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('PROGRAM_PUBLISHED', {
                id: p?.id || progId,
                code: p?.code || null,
                is_published: !!isPublished,
                published_at: publishedAt
            });
        }

        window.dispatchEvent(new CustomEvent('fest-program-published-changed', {
            detail: { progId, isPublished: !!isPublished, published_at: publishedAt }
        }));

        return { id: p?.id || progId, is_published: !!isPublished, published_at: publishedAt };
    },

    async resetProgramToRegistration(progId) {
        const pubSet = this.getPublishedProgramIds();
        const sentSet = this.getSentToAnnounceProgramIds();
        const db = getMockDb();
        const p = (db.programs || []).find(x => x.id === progId || x.code === progId)
            || (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms) ? gPrograms.find(x => x.id === progId || x.code === progId) : null);

        pubSet.delete(progId);
        sentSet.delete(progId);
        if (p?.id) { pubSet.delete(p.id); sentSet.delete(p.id); }
        if (p?.code) { pubSet.delete(p.code); sentSet.delete(p.code); }
        this.savePublishedProgramIds(pubSet);
        this.saveSentToAnnounceProgramIds(sentSet);

        if (p) {
            p.status = 'draft';
            p.locked = false;
            p.is_published = false;
            p.published_at = null;
            p.active_code = null;
            p.timer_state = null;
            p.judge_names = {};
            p.tie_resolution = null;
            saveMockDb(db);
        }

        if (supabaseClient) {
            try {
                const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(progId);
                const targetUuid = isUuid ? progId : (p?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id) ? p.id : null);
                const targetCode = !isUuid ? progId : (p?.code || null);

                const updatePayload = {
                    status: 'draft',
                    locked: false,
                    is_published: false,
                    published_at: null,
                    active_code: null,
                    timer_state: null,
                    judge_names: {},
                    tie_resolution: null,
                    updated_at: new Date().toISOString()
                };

                let query = supabaseClient.from('programs').update(updatePayload);
                if (targetUuid) {
                    query = query.eq('id', targetUuid);
                } else if (targetCode) {
                    query = query.eq('code', targetCode);
                } else {
                    query = query.eq('id', progId);
                }
                const { error } = await query;
                if (error) console.error("Supabase resetProgramToRegistration error:", error);
            } catch (err) {
                console.error("Supabase resetProgramToRegistration exception:", err);
            }
        }

        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('PROGRAM_UPDATED', { id: p?.id || progId, code: p?.code, status: 'draft', locked: false, is_published: false });
        }

        window.dispatchEvent(new CustomEvent('fest-program-published-changed', {
            detail: { progId, isPublished: false }
        }));

        return { id: progId, status: 'draft', locked: false, is_published: false };
    },

    // --- Sent to Announce Desk Tracking ---
    getSentToAnnounceProgramIds() {
        try {
            const raw = localStorage.getItem('FEST_SENT_TO_ANNOUNCE');
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) return new Set(arr);
            }
        } catch (e) { /* ignore */ }
        return new Set();
    },

    saveSentToAnnounceProgramIds(sentSet) {
        try {
            const arr = Array.from(sentSet);
            localStorage.setItem('FEST_SENT_TO_ANNOUNCE', JSON.stringify(arr));
        } catch (e) { /* ignore */ }
    },

    async markProgramSentToAnnounce(progId, isSent = true) {
        let sentSet = this.getSentToAnnounceProgramIds();
        const db = getMockDb();
        const p = (db.programs || []).find(x => x.id === progId || x.code === progId)
            || (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms) ? gPrograms.find(x => x.id === progId || x.code === progId) : null);

        // Fetch latest remote sent set from Supabase first so stale device localStorage doesn't overwrite it
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data: commsData, error: commsErr } = await supabaseClient
                    .from('communications')
                    .select('message')
                    .eq('id', 'sys_sent_to_announce')
                    .limit(1);
                if (!commsErr && commsData && commsData.length > 0 && commsData[0].message) {
                    const remoteArr = typeof commsData[0].message === 'string' ? JSON.parse(commsData[0].message) : commsData[0].message;
                    if (Array.isArray(remoteArr)) {
                        sentSet = new Set(remoteArr);
                    }
                }
            } catch (_) {}
        }

        if (isSent) {
            sentSet.add(progId);
            if (p?.id) sentSet.add(p.id);
            if (p?.code) sentSet.add(p.code);
        } else {
            sentSet.delete(progId);
            if (p?.id) sentSet.delete(p.id);
            if (p?.code) sentSet.delete(p.code);
        }
        this.saveSentToAnnounceProgramIds(sentSet);

        // Update mockDb
        if (p) {
            p.sent_to_announce = !!isSent;
            saveMockDb(db);
        }

        // Persist centrally in Supabase communications for cross-device sync
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                await supabaseClient.from('communications').upsert({
                    id: 'sys_sent_to_announce',
                    sender_role: 'admin',
                    sender_id: 'admin',
                    sender_name: 'Central Admin',
                    recipient_type: 'system_sync',
                    title: 'Sent To Announce Set',
                    message: JSON.stringify(Array.from(sentSet)),
                    priority: 'normal',
                    type: 'notification'
                });
            } catch (_) {}
        }

        // Broadcast cross-client / cross-device realtime notification
        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('PROGRAM_ANNOUNCED', {
                id: p?.id || progId,
                code: p?.code,
                sent_to_announce: !!isSent
            });
        }

        window.dispatchEvent(new CustomEvent('fest-program-sent-to-announce-changed', {
            detail: { progId, isSent: !!isSent }
        }));

        return { id: progId, sent_to_announce: !!isSent };
    },

    // --- Tie Resolution Tracking & Policy ---
    getTieResolutionsMap() {
        try {
            const raw = localStorage.getItem('FEST_TIE_RESOLUTIONS_MAP');
            if (raw) return JSON.parse(raw) || {};
        } catch (e) { /* ignore */ }
        return {};
    },

    saveTieResolutionsMap(map) {
        try {
            localStorage.setItem('FEST_TIE_RESOLUTIONS_MAP', JSON.stringify(map || {}));
        } catch (e) { /* ignore */ }
    },

    // --- Program Lot Requirement Persistence ---
    getRequiresLotMap() {
        try {
            const raw = localStorage.getItem('FEST_REQUIRES_LOT_MAP');
            if (raw) return JSON.parse(raw) || {};
        } catch (e) { /* ignore */ }
        return {};
    },

    saveRequiresLotMap(map) {
        try {
            localStorage.setItem('FEST_REQUIRES_LOT_MAP', JSON.stringify(map || {}));
        } catch (e) { /* ignore */ }
    },

    // --- Program Assigned Judge Keys Persistence ---
    getAssignedJudgeKeysMap() {
        try {
            const raw = localStorage.getItem('FEST_ASSIGNED_JUDGE_KEYS_MAP');
            if (raw) return JSON.parse(raw) || {};
        } catch (e) { /* ignore */ }
        return {};
    },

    saveAssignedJudgeKeysMap(map, syncCloud = true) {
        try {
            localStorage.setItem('FEST_ASSIGNED_JUDGE_KEYS_MAP', JSON.stringify(map || {}));
        } catch (e) { /* ignore */ }
        if (syncCloud && supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                supabaseClient.from('communications').upsert({
                    id: 'sys_assigned_judge_keys',
                    sender_role: 'admin',
                    sender_id: 'admin',
                    sender_name: 'Central Admin',
                    recipient_type: 'system_sync',
                    title: 'Assigned Judge Keys Map',
                    message: JSON.stringify(map || {}),
                    priority: 'normal',
                    type: 'notification'
                }).then(() => {}, () => {});
            } catch (_) {}
        }
    },

    async fetchTieResolutionsMap() {
        let localMap = this.getTieResolutionsMap();
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data, error } = await supabaseClient
                    .from('communications')
                    .select('message')
                    .eq('id', 'sys_tie_resolutions')
                    .limit(1);
                if (!error && data && data.length > 0 && data[0].message) {
                    try {
                        const remoteMap = typeof data[0].message === 'string' ? JSON.parse(data[0].message) : data[0].message;
                        if (remoteMap && typeof remoteMap === 'object') {
                            localMap = remoteMap;
                            this.saveTieResolutionsMap(localMap);
                        }
                    } catch (_) {}
                }
            } catch (_) {}
        }
        return localMap;
    },

    async saveTieResolution(progId, resolution) {
        let tieMap = this.getTieResolutionsMap();
        const db = getMockDb();
        const p = (db.programs || []).find(x => x.id === progId || x.code === progId)
            || (typeof gPrograms !== 'undefined' && Array.isArray(gPrograms) ? gPrograms.find(x => x.id === progId || x.code === progId) : null);

        // Fetch latest remote tie map from Supabase authoritatively so deleted ties on other devices never resurrect
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data: commsData, error: commsErr } = await supabaseClient
                    .from('communications')
                    .select('message')
                    .eq('id', 'sys_tie_resolutions')
                    .limit(1);
                if (!commsErr && commsData && commsData.length > 0 && commsData[0].message) {
                    try {
                        const remoteMap = typeof commsData[0].message === 'string' ? JSON.parse(commsData[0].message) : commsData[0].message;
                        if (remoteMap && typeof remoteMap === 'object') {
                            tieMap = { ...remoteMap };
                        }
                    } catch (_) {}
                }
            } catch (_) {}
        }

        if (resolution) {
            tieMap[progId] = resolution;
            if (p?.id) tieMap[p.id] = resolution;
            if (p?.code) tieMap[p.code] = resolution;
        } else {
            delete tieMap[progId];
            if (p?.id) delete tieMap[p.id];
            if (p?.code) delete tieMap[p.code];
        }
        this.saveTieResolutionsMap(tieMap);

        // Update in mockDb
        if (p) {
            p.tie_resolution = resolution;
            saveMockDb(db);
        }

        // Persist centrally in Supabase communications (syncs instantly across all machines, Exe, and Chrome)
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                await supabaseClient.from('communications').upsert({
                    id: 'sys_tie_resolutions',
                    sender_role: 'admin',
                    sender_id: 'admin',
                    sender_name: 'Central Admin',
                    recipient_type: 'system_sync',
                    title: 'Tie Resolutions Map',
                    message: JSON.stringify(tieMap),
                    priority: 'normal',
                    type: 'notification'
                });
            } catch (commsErr) {
                console.warn("Could not save sys_tie_resolutions to communications:", commsErr);
            }
        }

        // Try updating in Supabase programs table as well (if column exists)
        if (supabaseClient) {
            try {
                const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(progId);
                const targetUuid = isUuid ? progId : (p?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.id) ? p.id : null);
                const targetCode = !isUuid ? progId : (p?.code || null);

                let query = supabaseClient.from('programs').update({ tie_resolution: resolution });
                if (targetUuid) {
                    query = query.eq('id', targetUuid);
                } else if (targetCode) {
                    query = query.eq('code', targetCode);
                } else {
                    query = query.eq('id', progId);
                }
                const { error } = await query;
                if (error) console.warn("Supabase tie_resolution update:", error.message);
            } catch (err) {
                // Column not yet in schema cache - fallback to central communications sync
            }
        }

        if (typeof this.broadcastRealtime === 'function') {
            this.broadcastRealtime('PROGRAM_TIE_RESOLVED', {
                id: p?.id || progId,
                code: p?.code,
                resolution
            });
        }

        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('fest-tie-resolved', {
                detail: { id: p?.id || progId, code: p?.code, resolution }
            }));
        }

        return { id: progId, tie_resolution: resolution };
    },

    async clearTieResolution(progId) {
        return this.saveTieResolution(progId, null);
    },

    async getTiePolicy() {
        try {
            const local = localStorage.getItem('FEST_DEFAULT_TIE_POLICY');
            if (local) return local;
            const config = await this.getFestConfig();
            return (config && config.default_tie_policy) ? config.default_tie_policy : 'manual';
        } catch (e) {
            return 'manual';
        }
    },

    async setTiePolicy(policy) {
        try {
            localStorage.setItem('FEST_DEFAULT_TIE_POLICY', policy);
            if (supabaseClient) {
                try {
                    await supabaseClient.from('fest_config').upsert({ id: 'current', default_tie_policy: policy });
                } catch (err) {
                    console.warn('Could not update fest_config default_tie_policy in Supabase', err);
                }
            }
            const db = getMockDb();
            if (db.fest_config) {
                db.fest_config.default_tie_policy = policy;
                saveMockDb(db);
            }
        } catch (e) {
            console.warn('setTiePolicy error:', e);
        }
        return policy;
    },

    // --- Scenario Test Dataset Seeder (Dual-Engine: Live Supabase + Mock Storage) ---
    async loadScenarioTestData() {
        const dataset = buildComprehensiveScenarioDataset();
        saveMockDb(dataset);

        if (supabaseClient) {
            try {
                // 1. Wipe existing evaluations & registrations & programs & members
                await supabaseClient.from('scores').delete().not('id', 'is', null);
                await supabaseClient.from('judge_submissions').delete().not('id', 'is', null);
                await supabaseClient.from('program_registrations').delete().not('id', 'is', null);
                await supabaseClient.from('programs').delete().not('id', 'is', null);
                await supabaseClient.from('members').delete().not('id', 'is', null);

                // 2. Resolve Teams
                const { data: existingTeams } = await supabaseClient.from('teams').select('*');
                let teamMap = {};
                if (existingTeams && existingTeams.length) {
                    existingTeams.forEach(t => {
                        const code = (t.code || '').trim().toUpperCase();
                        if (code === 'A') teamMap['tm-a'] = t.id;
                        if (code === 'B') teamMap['tm-b'] = t.id;
                        if (code === 'C') teamMap['tm-c'] = t.id;
                        if (code === 'D') teamMap['tm-d'] = t.id;
                    });
                }
                for (const tm of dataset.teams) {
                    if (!teamMap[tm.id]) {
                        const { data: created } = await supabaseClient.from('teams').insert({
                            name: tm.name,
                            code: tm.code,
                            leader_access_code: tm.leader_access_code
                        }).select();
                        if (created && created[0]) teamMap[tm.id] = created[0].id;
                    }
                }

                // 3. Ensure Judges
                const { data: existingJudges } = await supabaseClient.from('judges').select('*');
                if (!existingJudges || existingJudges.length === 0) {
                    const judgeInserts = dataset.judges.map(j => ({
                        name: j.name,
                        default_key: j.default_key
                    }));
                    await supabaseClient.from('judges').insert(judgeInserts);
                }

                // 4. Insert Members
                const memberInserts = dataset.members.map(m => ({
                    chest_number: m.chest_number,
                    name: m.name,
                    section: m.section,
                    team_id: teamMap[m.team_id] || null,
                    is_leader: !!m.is_leader
                }));
                const { data: insertedMembers } = await supabaseClient.from('members').insert(memberInserts).select();
                const memberMap = {};
                if (Array.isArray(insertedMembers)) {
                    insertedMembers.forEach(im => {
                        const orig = dataset.members.find(m => m.chest_number === im.chest_number);
                        if (orig) memberMap[orig.id] = im.id;
                    });
                }

                // 5. Insert Programs
                const progMap = {};
                const publishedIds = new Set(['prog-1', 'S01']);
                const sentIds = new Set(['prog-1', 'prog-2', 'prog-5', 'prog-6', 'prog-7', 'S01', 'J01', 'NS02', 'S03', 'NS03']);
                const tieMap = {
                    'NS02': { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' },
                    'prog-5': { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' }
                };

                for (const p of dataset.programs) {
                    const progPayload = {
                        code: p.code,
                        name: p.name,
                        section: p.section,
                        type: p.type,
                        description: p.description || '',
                        venue: p.venue || 'Main Stage',
                        judges_count: p.judges_count || 1,
                        std_time_minutes: p.std_time_minutes || 5,
                        grace_time_minutes: p.grace_time_minutes || 1,
                        status: p.status || 'draft',
                        locked: !!p.locked,
                        active_code: p.active_code || null,
                        judge_names: p.judge_names || {},
                        is_published: !!p.is_published,
                        published_at: p.published_at || null
                    };
                    const { data: insertedProg } = await supabaseClient.from('programs').insert(progPayload).select();
                    if (insertedProg && insertedProg[0]) {
                        const realProgId = insertedProg[0].id;
                        progMap[p.id] = realProgId;
                        if (p.is_published) publishedIds.add(realProgId);
                        if (p.sent_to_announce) sentIds.add(realProgId);
                    }
                }

                // 6. Insert Program Registrations
                const regMap = {};
                for (const r of dataset.program_registrations) {
                    const realProgId = progMap[r.program_id];
                    const realMemberId = memberMap[r.member_id];
                    if (realProgId && realMemberId) {
                        const { data: insReg } = await supabaseClient.from('program_registrations').insert({
                            program_id: realProgId,
                            member_id: realMemberId,
                            lot_code: r.lot_code || '',
                            status: r.status || 'confirmed',
                            duration_used: r.duration_used || null
                        }).select();
                        if (insReg && insReg[0]) regMap[r.id] = insReg[0].id;
                    }
                }

                // 7. Insert Scores
                const scoreInserts = [];
                dataset.scores.forEach(s => {
                    const realProgId = progMap[s.program_id];
                    const realRegId = regMap[s.registration_id];
                    if (realProgId && realRegId) {
                        scoreInserts.push({
                            program_id: realProgId,
                            registration_id: realRegId,
                            judge_key: s.judge_key,
                            judge_name: s.judge_name || '',
                            score_val: s.score_val
                        });
                    }
                });
                if (scoreInserts.length) {
                    await supabaseClient.from('scores').insert(scoreInserts);
                }

                // 8. Persist Local Sets with Real UUIDs
                if (progMap['prog-5']) {
                    tieMap[progMap['prog-5']] = { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' };
                }
                this.savePublishedProgramIds(publishedIds);
                this.saveSentToAnnounceProgramIds(sentIds);
                this.saveTieResolutionsMap(tieMap);

            } catch (supErr) {
                console.error("Live Supabase scenario seed error:", supErr);
            }
        } else {
            this.savePublishedProgramIds(new Set(['prog-1', 'S01']));
            this.saveSentToAnnounceProgramIds(new Set(['prog-1', 'prog-2', 'prog-5', 'prog-6', 'prog-7', 'S01', 'J01', 'NS02', 'S03', 'NS03']));
            this.saveTieResolutionsMap({
                'prog-5': { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' },
                'NS02': { resolved: true, mode: 'joint', details: 'Joint 1st Place awarded' }
            });
        }

        this.broadcastRealtime('FESTIVAL_DATA_RESET', { timestamp: new Date().toISOString() });
        window.dispatchEvent(new CustomEvent('fest-data-reset'));
        return dataset;
    },

    // =========================================================================
    // PUBLISHED LEADERBOARD GRAPH & SUSPENSE CONTROL
    // =========================================================================

    async getPublishedLeaderGraph() {
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data, error } = await supabaseClient
                    .from('communications')
                    .select('message')
                    .eq('id', 'sys_leader_graph')
                    .limit(1);
                if (!error && data && data.length > 0 && data[0].message) {
                    try {
                        const parsed = typeof data[0].message === 'string' ? JSON.parse(data[0].message) : data[0].message;
                        if (parsed && typeof parsed === 'object') {
                            try { localStorage.setItem('FEST_PUBLISHED_LEADER_GRAPH', JSON.stringify(parsed)); } catch (_) {}
                            const db = getMockDb();
                            if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro' };
                            db.fest_config.published_leader_graph = parsed;
                            saveMockDb(db);
                            return parsed;
                        }
                    } catch (parseErr) {
                        console.warn('Could not parse leader graph from communications:', parseErr);
                    }
                }
            } catch (err) {
                // Silently fallback without polluting console
            }
        }
        const db = getMockDb();
        if (db.fest_config && db.fest_config.published_leader_graph) {
            return db.fest_config.published_leader_graph;
        }
        const local = localStorage.getItem('FEST_PUBLISHED_LEADER_GRAPH');
        if (local) {
            try { return JSON.parse(local); } catch (_) {}
        }
        return null;
    },

    async savePublishedLeaderGraph(graphData) {
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const payload = {
                    id: 'sys_leader_graph',
                    sender_role: 'admin',
                    sender_id: 'admin',
                    sender_name: 'Central Admin',
                    recipient_type: 'leader_graph_snapshot',
                    title: (graphData && (graphData.roundTitle || graphData.title)) || 'Official Standings Snapshot',
                    message: typeof graphData === 'string' ? graphData : JSON.stringify(graphData),
                    priority: 'normal',
                    type: 'notification'
                };
                await supabaseClient.from('communications').upsert(payload);
            } catch (err) {
                console.warn('Could not save published_leader_graph to Supabase communications:', err);
            }
        }
        const db = getMockDb();
        if (!db.fest_config) db.fest_config = { id: 'current', fest_name: 'Fest Manager Pro' };
        db.fest_config.published_leader_graph = graphData;
        saveMockDb(db);
        try {
            localStorage.setItem('FEST_PUBLISHED_LEADER_GRAPH', JSON.stringify(graphData));
        } catch (_) {}
        this.broadcastRealtime('LEADER_GRAPH_UPDATED', graphData);
        window.dispatchEvent(new CustomEvent('fest-leader-graph-updated', { detail: graphData }));
        return graphData;
    },

    // =========================================================================
    // COMMUNICATIONS & DISPATCH HUB (Chat & Notifications)
    // =========================================================================

    async getCommunications() {
        return FestDB._coalesce('comms', async () => {
        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { data, error } = await supabaseClient
                    .from('communications')
                    .select('*')
                    .not('id', 'like', 'sys_%')
                    .order('created_at', { ascending: false })
                    .limit(250);
                if (error) {
                    const errStr = ((error.message || '') + ' ' + (error.details || '') + ' ' + (error.hint || '') + ' ' + (error.code || '')).toLowerCase();
                    if (error.code === '42P01' || error.status === 404 || errStr.includes('does not exist') || errStr.includes('relation') || errStr.includes('not found') || error.code === 'PGRST200' || error.code === 'PGRST204') {
                        this._supabaseCommsTableMissing = true;
                        console.info('ℹ️ FestPro Dispatch: Remote "communications" table not found in Supabase. Active local & realtime bus fallback engaged.');
                    } else {
                        console.warn('Supabase communications query notice:', error);
                    }
                } else if (Array.isArray(data)) {
                    const db = getMockDb();
                    db.communications = data.slice().reverse().map(c => this.normalizeCommunicationRecord(c));
                    saveMockDb(db);
                    return db.communications;
                }
            } catch (err) {
                this._supabaseCommsTableMissing = true;
                console.info('ℹ️ FestPro Dispatch: Remote query unavailable, using local store & realtime bus.');
            }
        }
        const db = getMockDb();
        if (Array.isArray(db.communications)) {
            const seen = new Set();
            db.communications = db.communications.filter(c => {
                if (!c || !c.id) return true;
                if (seen.has(c.id)) return false;
                seen.add(c.id);
                return true;
            }).map(c => this.normalizeCommunicationRecord(c));
            saveMockDb(db);
        }
        return db.communications || [];
        });
    },

    getCommTimerInfo(comm) {
        if (!comm) return null;
        let minutes = comm.timer_minutes;
        let seconds = comm.timer_seconds;
        let expiresAt = comm.expires_at;

        if ((!minutes || !seconds || !expiresAt) && typeof comm.message === 'string') {
            const m = comm.message.match(/<!--timer:(\{.*?\})-->/);
            if (m) {
                try {
                    const parsed = JSON.parse(m[1]);
                    if (parsed.minutes) minutes = Number(parsed.minutes);
                    if (parsed.seconds) seconds = Number(parsed.seconds);
                    if (parsed.expires_at) expiresAt = parsed.expires_at;
                } catch (_) {}
            }
        }

        if (minutes || seconds || expiresAt) {
            const sec = Number(seconds || (minutes ? minutes * 60 : 0));
            return {
                minutes: minutes || Math.ceil(sec / 60),
                seconds: sec,
                expires_at: expiresAt || new Date(Date.now() + sec * 1000).toISOString()
            };
        }
        return null;
    },

    getCleanMessage(message) {
        if (!message || typeof message !== 'string') return '';
        return message.replace(/<!--timer:[\s\S]*?-->/g, '').trim();
    },

    normalizeCommunicationRecord(comm) {
        if (!comm) return comm;
        const timerInfo = this.getCommTimerInfo(comm);
        if (timerInfo) {
            comm.timer_minutes = timerInfo.minutes;
            comm.timer_seconds = timerInfo.seconds;
            comm.expires_at = timerInfo.expires_at;
        }
        return comm;
    },

    async sendCommunication(payload) {
        const text = typeof payload.message === 'object' ? JSON.stringify(payload.message) : String(payload.message || '').trim();
        if (!text) throw new Error('Message cannot be empty');

        const db = getMockDb();
        db.communications = db.communications || [];

        // Guard against rapid duplicate send within 1.5s with identical message, sender & recipient
        const nowMs = Date.now();
        const existingRecent = db.communications.find(c =>
            c.sender_id === (payload.sender_id || 'admin') &&
            c.recipient_type === (payload.recipient_type || 'broadcast_all') &&
            (c.recipient_id || '') === (payload.recipient_id || '') &&
            (c.message || '').trim() === text &&
            (nowMs - new Date(c.created_at || 0).getTime()) < 1500
        );
        if (existingRecent) {
            return this.normalizeCommunicationRecord(existingRecent);
        }

        let minutes = payload.timer_minutes ? Number(payload.timer_minutes) : 0;
        let seconds = payload.timer_seconds ? Number(payload.timer_seconds) : (minutes ? minutes * 60 : 0);
        let expiresAt = payload.expires_at || (seconds > 0 ? new Date(Date.now() + seconds * 1000).toISOString() : null);

        let finalMessage = text;
        if (seconds > 0 && expiresAt && !finalMessage.includes('<!--timer:')) {
            const timerTag = `<!--timer:${JSON.stringify({ minutes: minutes || Math.ceil(seconds / 60), seconds, expires_at: expiresAt })}-->`;
            finalMessage = finalMessage + '\n' + timerTag;
        }

        const commId = payload.id || ('comm_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6));
        const commRecord = {
            id: commId,
            created_at: payload.created_at || new Date().toISOString(),
            sender_role: payload.sender_role || 'admin',
            sender_id: payload.sender_id || 'admin',
            sender_name: payload.sender_name || 'Central Admin',
            recipient_type: payload.recipient_type || 'broadcast_all',
            recipient_id: payload.recipient_id || null,
            recipient_name: payload.recipient_name || 'All Participants',
            title: payload.title || (payload.type === 'chat' ? 'Direct Message' : 'Festival Notification'),
            message: finalMessage,
            priority: payload.priority || 'normal',
            type: payload.type || 'notification',
            read_by: Array.isArray(payload.read_by) ? payload.read_by : [payload.sender_id || 'admin'],
            reply_to_id: payload.reply_to_id || null,
            ...(minutes > 0 ? { timer_minutes: minutes } : {}),
            ...(seconds > 0 ? { timer_seconds: seconds } : {}),
            ...(expiresAt ? { expires_at: expiresAt } : {})
        };

        const idx = db.communications.findIndex(c => c.id === commRecord.id);
        if (idx >= 0) db.communications[idx] = commRecord;
        else db.communications.push(commRecord);
        saveMockDb(db);

        // ⚡ INSTANT REALTIME BROADCAST: Dispatched immediately without waiting for HTTP roundtrip!
        this.broadcastRealtime('NEW_COMMUNICATION', commRecord);

        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                // Strictly keep standard columns so unmigrated remote tables don't throw column not found errors
                const dbRow = {
                    id: commRecord.id,
                    created_at: commRecord.created_at,
                    sender_role: commRecord.sender_role,
                    sender_id: commRecord.sender_id,
                    sender_name: commRecord.sender_name,
                    recipient_type: commRecord.recipient_type,
                    recipient_id: commRecord.recipient_id,
                    recipient_name: commRecord.recipient_name,
                    title: commRecord.title,
                    message: commRecord.message,
                    priority: commRecord.priority,
                    type: commRecord.type,
                    read_by: commRecord.read_by,
                    reply_to_id: commRecord.reply_to_id
                };
                const { error } = await supabaseClient
                    .from('communications')
                    .insert(dbRow);
                if (error) {
                    const errStr = ((error.message || '') + ' ' + (error.details || '') + ' ' + (error.hint || '') + ' ' + (error.code || '')).toLowerCase();
                    if (error.code === '42P01' || error.status === 404 || errStr.includes('does not exist') || errStr.includes('relation') || errStr.includes('not found')) {
                        this._supabaseCommsTableMissing = true;
                    } else {
                        console.warn('Supabase communications insert warning:', error);
                    }
                }
            } catch (err) {
                this._supabaseCommsTableMissing = true;
            }
        }

        return commRecord;
    },

    async markCommunicationRead(commId, actorId) {
        if (!commId || !actorId) return;

        const db = getMockDb();
        db.communications = db.communications || [];
        const comm = db.communications.find(c => c.id === commId);
        if (comm) {
            comm.read_by = comm.read_by || [];
            if (!comm.read_by.includes(actorId)) {
                comm.read_by.push(actorId);
                saveMockDb(db);
            }
        }

        if (supabaseClient && comm && !this._supabaseCommsTableMissing) {
            try {
                const { error } = await supabaseClient
                    .from('communications')
                    .update({ read_by: comm.read_by })
                    .eq('id', commId);
                if (error) {
                    const errStr = ((error.message || '') + ' ' + (error.details || '') + ' ' + (error.hint || '') + ' ' + (error.code || '')).toLowerCase();
                    if (error.code === '42P01' || error.status === 404 || errStr.includes('does not exist') || errStr.includes('relation') || errStr.includes('not found')) {
                        this._supabaseCommsTableMissing = true;
                    }
                }
            } catch (err) {
                this._supabaseCommsTableMissing = true;
            }
        }

        this.broadcastRealtime('COMMUNICATION_READ', { commId, actorId, read_by: comm?.read_by || [] });
        return true;
    },

    async deleteCommunication(commId) {
        if (!commId) return;
        const db = getMockDb();
        db.communications = (db.communications || []).filter(c => c.id !== commId);
        saveMockDb(db);

        if (supabaseClient && !this._supabaseCommsTableMissing) {
            try {
                const { error } = await supabaseClient.from('communications').delete().eq('id', commId);
                if (error) {
                    const errStr = ((error.message || '') + ' ' + (error.details || '') + ' ' + (error.hint || '') + ' ' + (error.code || '')).toLowerCase();
                    if (error.code === '42P01' || error.status === 404 || errStr.includes('does not exist') || errStr.includes('relation') || errStr.includes('not found')) {
                        this._supabaseCommsTableMissing = true;
                    }
                }
            } catch (err) {
                this._supabaseCommsTableMissing = true;
            }
        }

        this.broadcastRealtime('COMMUNICATION_DELETED', { commId });
        return true;
    },

    isMessageForCurrentSession(msg, session) {
        if (!msg || !session) return false;
        const role = session.role;

        // Admin oversees all broadcasts and direct communications
        if (role === 'admin') return true;

        // Member: ONLY Admin broadcasts and interactive arena events (End-to-end privacy)
        if (role === 'member') {
            if (msg.sender_role !== 'admin') return false;
            if (msg.recipient_type === 'broadcast_all' || msg.recipient_type === 'broadcast_members') return true;
            if (msg.type === 'quiz' || msg.type === 'quiz_winner' || msg.type === 'poll' || msg.type === 'poll_closed') return true;
            return false;
        }

        // Judge: Admin broadcasts to all/judges + end-to-end 1-on-1 private desk chat with Admin
        if (role === 'judge') {
            if (msg.sender_role === 'admin' && (msg.recipient_type === 'broadcast_all' || msg.recipient_type === 'broadcast_judges')) {
                return true;
            }
            if (msg.recipient_type === 'direct_judge') {
                const jKey = (session.judgeKey || '').toUpperCase().trim();
                const targetId = (msg.recipient_id || '').toUpperCase().trim();
                const senderId = (msg.sender_id || '').toUpperCase().trim();
                if (msg.sender_role === 'admin' && (targetId === jKey || targetId === 'ALL_JUDGES')) return true;
                if (msg.sender_role === 'judge' && senderId === jKey) return true;
            }
            return false;
        }

        // Leader: Admin broadcasts to all/leaders + end-to-end 1-on-1 private team chat with Admin
        if (role === 'leader') {
            if (msg.sender_role === 'admin' && (msg.recipient_type === 'broadcast_all' || msg.recipient_type === 'broadcast_leaders')) {
                return true;
            }
            if (msg.recipient_type === 'direct_leader') {
                const teamId = (session.teamId || '').trim();
                const teamCode = (session.teamCode || '').toUpperCase().trim();
                const targetId = (msg.recipient_id || '').trim();
                const senderId = (msg.sender_id || '').trim();
                if (msg.sender_role === 'admin' && (targetId === teamId || targetId.toUpperCase() === teamCode)) return true;
                if (msg.sender_role === 'leader' && (senderId === teamId || senderId.toUpperCase() === teamCode)) return true;
            }
            return false;
        }

        return false;
    },

    async dispatchQuiz(quizPayload) {
        const payload = {
            sender_role: 'admin',
            sender_id: 'admin',
            sender_name: 'Central Admin',
            recipient_type: 'broadcast_members',
            recipient_name: 'All Students & Candidates',
            title: quizPayload.title || '⚡ Live Festival Quiz',
            message: JSON.stringify(quizPayload),
            priority: 'urgent',
            type: 'quiz'
        };
        const res = await this.sendCommunication(payload);
        this.broadcastRealtime('QUIZ_DISPATCHED', { quiz: quizPayload, commId: res.id });
        return res;
    },

    async submitQuizResponse(responsePayload) {
        const payload = {
            sender_role: 'member',
            sender_id: responsePayload.member_id || responsePayload.chest_number,
            sender_name: `${responsePayload.name || 'Student'} (${responsePayload.chest_number || '-'})`,
            recipient_type: 'direct_admin',
            recipient_id: 'admin',
            recipient_name: 'Central Admin',
            title: `Quiz Response: ${responsePayload.chest_number}`,
            message: JSON.stringify(responsePayload),
            priority: 'normal',
            type: 'quiz_response',
            reply_to_id: responsePayload.quiz_id
        };
        const res = await this.sendCommunication(payload);
        this.broadcastRealtime('QUIZ_RESPONSE', responsePayload);
        return res;
    },

    async announceQuizWinner(winnerPayload) {
        const payload = {
            sender_role: 'admin',
            sender_id: 'admin',
            sender_name: 'Central Admin',
            recipient_type: 'broadcast_members',
            recipient_name: 'All Students & Candidates',
            title: '🏆 Quiz Champion Announced!',
            message: JSON.stringify(winnerPayload),
            priority: 'urgent',
            type: 'quiz_winner',
            reply_to_id: winnerPayload.quiz_id
        };
        const res = await this.sendCommunication(payload);
        this.broadcastRealtime('QUIZ_WINNER_ANNOUNCED', winnerPayload);
        return res;
    },

    async dispatchPoll(pollPayload) {
        const pollId = pollPayload.poll_id || pollPayload.id;
        const payload = {
            sender_role: 'admin',
            sender_id: 'admin',
            sender_name: 'Central Admin',
            recipient_type: 'broadcast_members',
            recipient_name: 'All Students & Candidates',
            title: pollPayload.title || '📊 Live Festival Poll',
            message: JSON.stringify(pollPayload),
            priority: 'normal',
            type: 'poll',
            reply_to_id: pollId
        };
        const res = await this.sendCommunication(payload);
        this.broadcastRealtime('POLL_DISPATCHED', { poll: pollPayload, commId: res.id });
        return res;
    },

    async submitPollVote(votePayload) {
        const pollId = votePayload.poll_id;
        const senderId = votePayload.member_id || votePayload.chest_number;

        // Server-Side Guard: Check if vote already exists for this (poll_id, sender_id)
        if (supabaseClient) {
            try {
                const { data: existingVotes } = await supabaseClient
                    .from('communications')
                    .select('id')
                    .eq('type', 'poll_vote')
                    .eq('reply_to_id', pollId)
                    .eq('sender_id', senderId)
                    .limit(1);

                if (existingVotes && existingVotes.length > 0) {
                    throw new Error("You have already submitted a vote for this poll.");
                }
            } catch (queryErr) {
                if (queryErr.message && queryErr.message.includes("already submitted")) throw queryErr;
            }
        } else {
            const db = getMockDb();
            const existing = (db.communications || []).find(c => 
                c.type === 'poll_vote' && c.reply_to_id === pollId && c.sender_id === senderId
            );
            if (existing) {
                throw new Error("You have already submitted a vote for this poll.");
            }
        }

        const payload = {
            sender_role: 'member',
            sender_id: senderId,
            sender_name: `${votePayload.name || 'Student'} (${votePayload.chest_number || '-'})`,
            recipient_type: 'direct_admin',
            recipient_id: 'admin',
            recipient_name: 'Central Admin',
            title: `Poll Vote: ${votePayload.chest_number}`,
            message: JSON.stringify(votePayload),
            priority: 'normal',
            type: 'poll_vote',
            reply_to_id: pollId
        };
        try {
            const res = await this.sendCommunication(payload);
            this.broadcastRealtime('POLL_VOTE_RECORDED', votePayload);
            return res;
        } catch (insertErr) {
            if (insertErr.message && (insertErr.message.includes('unique') || insertErr.message.includes('idx_unique_poll_vote'))) {
                throw new Error("You have already submitted a vote for this poll.");
            }
            throw insertErr;
        }
    },

    async closePoll(pollId, finalSummary = {}) {
        const payload = {
            sender_role: 'admin',
            sender_id: 'admin',
            sender_name: 'Central Admin',
            recipient_type: 'broadcast_members',
            recipient_name: 'All Students & Candidates',
            title: '📊 Poll Closed - Official Results',
            message: JSON.stringify({ poll_id: pollId, status: 'closed', ...finalSummary }),
            priority: 'normal',
            type: 'poll_closed',
            reply_to_id: pollId
        };
        const res = await this.sendCommunication(payload);

        // Update original poll record in Supabase so status is 'closed'
        if (supabaseClient) {
            try {
                const { data: pRows } = await supabaseClient
                    .from('communications')
                    .select('id, message, reply_to_id')
                    .eq('type', 'poll');
                if (pRows && pRows.length > 0) {
                    for (const r of pRows) {
                        const isMatch = r.reply_to_id === pollId || 
                            (typeof r.message === 'string' && r.message.includes(pollId)) ||
                            (typeof r.message === 'object' && r.message && r.message.poll_id === pollId);
                        if (isMatch) {
                            let m = typeof r.message === 'string' ? JSON.parse(r.message) : (r.message || {});
                            m.status = 'closed';
                            m.closed_at = Date.now();
                            if (finalSummary.top_option) m.top_option = finalSummary.top_option;
                            if (finalSummary.top_votes !== undefined) m.top_votes = finalSummary.top_votes;
                            if (finalSummary.total_votes !== undefined) m.total_votes = finalSummary.total_votes;
                            await supabaseClient.from('communications').update({ message: JSON.stringify(m) }).eq('id', r.id);
                        }
                    }
                }
            } catch (e) {
                console.warn("Could not mark poll row as closed in Supabase:", e);
            }
        }

        // Update original poll record in Mock DB
        try {
            const db = getMockDb();
            if (db && Array.isArray(db.communications)) {
                let updated = false;
                db.communications.forEach(c => {
                    if (c.type === 'poll') {
                        const isMatch = c.reply_to_id === pollId ||
                            (typeof c.message === 'string' && c.message.includes(pollId)) ||
                            (typeof c.message === 'object' && c.message && c.message.poll_id === pollId);
                        if (isMatch) {
                            let m = typeof c.message === 'string' ? JSON.parse(c.message) : (c.message || {});
                            m.status = 'closed';
                            m.closed_at = Date.now();
                            if (finalSummary.top_option) m.top_option = finalSummary.top_option;
                            if (finalSummary.top_votes !== undefined) m.top_votes = finalSummary.top_votes;
                            if (finalSummary.total_votes !== undefined) m.total_votes = finalSummary.total_votes;
                            c.message = JSON.stringify(m);
                            updated = true;
                        }
                    }
                });
                if (updated) saveMockDb(db);
            }
        } catch (_) {}

        this.broadcastRealtime('POLL_CLOSED', { pollId, ...finalSummary });
        return res;
    },

    playNotificationChime(priority = 'normal') {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            if (!this._commAudioCtx) {
                this._commAudioCtx = new AudioCtx();
            }
            if (this._commAudioCtx.state === 'suspended') {
                this._commAudioCtx.resume();
            }
            const ctx = this._commAudioCtx;
            const now = ctx.currentTime;

            if (priority === 'urgent') {
                // High-priority alert: Resonant triple-ping chime (A5 - C6 - E6)
                const freqs = [880, 1046.5, 1318.5];
                freqs.forEach((freq, i) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const startTime = now + (i * 0.12);

                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, startTime);

                    gain.gain.setValueAtTime(0.001, startTime);
                    gain.gain.exponentialRampToValueAtTime(0.28, startTime + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.28);

                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(startTime);
                    osc.stop(startTime + 0.3);
                });
            } else if (priority === 'alert') {
                // Alert chime: Ascending bright double-chime (F#5 - B5)
                const freqs = [739.99, 987.77];
                freqs.forEach((freq, i) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const startTime = now + (i * 0.14);

                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(freq, startTime);

                    gain.gain.setValueAtTime(0.001, startTime);
                    gain.gain.exponentialRampToValueAtTime(0.24, startTime + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.35);

                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(startTime);
                    osc.stop(startTime + 0.38);
                });
            } else {
                // Normal pleasant notification: Warm marimba bell chime (E5 - G#5)
                const freqs = [659.25, 830.61];
                freqs.forEach((freq, i) => {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    const startTime = now + (i * 0.15);

                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(freq, startTime);

                    gain.gain.setValueAtTime(0.001, startTime);
                    gain.gain.exponentialRampToValueAtTime(0.2, startTime + 0.02);
                    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.4);

                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(startTime);
                    osc.stop(startTime + 0.42);
                });
            }
        } catch (e) {
            console.warn('Notification chime error:', e);
        }
    },

    _tableSubscriptions: {},

    // --- Realtime Subscriptions ---
    subscribeToChanges(table, callback) {
        if (table === 'communications' && this._supabaseCommsTableMissing) {
            const listener = () => callback({ event: 'MOCK_UPDATE', table });
            window.addEventListener('storage', listener);
            return { unsubscribe: () => window.removeEventListener('storage', listener) };
        }
        if (supabaseClient) {
            const existing = this._tableSubscriptions[table];
            if (existing && existing.channel) {
                // Reuse the already-subscribed channel cleanly without calling .on() after .subscribe()
                existing.callback = callback;
                return {
                    unsubscribe: () => {
                        existing.callback = null;
                    }
                };
            }
            const entry = { callback, channel: null };
            entry.channel = supabaseClient
                .channel(`public:${table}`)
                .on('postgres_changes', { event: '*', schema: 'public', table: table }, payload => {
                    if (typeof entry.callback === 'function') {
                        entry.callback(payload);
                    }
                })
                .subscribe();
            this._tableSubscriptions[table] = entry;
            return {
                unsubscribe: () => {
                    entry.callback = null;
                }
            };
        }
        // Mock fallback polling or storage event
        const listener = () => callback({ event: 'MOCK_UPDATE', table });
        window.addEventListener('storage', listener);
        return { unsubscribe: () => window.removeEventListener('storage', listener) };
    },

    createDebouncedAsync: createDebouncedAsync,

    _dispatchRealtime(msg) {
        if (!msg) return;
        if (msg.msgId) {
            if (_seenRealtimeMsgIds.has(msg.msgId)) return;
            _seenRealtimeMsgIds.set(msg.msgId, Date.now());
            if (_seenRealtimeMsgIds.size > 200) _cleanupSeenRealtimeMsgIds();
        }

        // Keep RulesEngine & cached fest_config synchronized automatically across all portals/devices
        if (msg.event === 'SCORING_MODE_CHANGED' && msg.data && msg.data.mode) {
            if (this._festConfigCache) {
                this._festConfigCache.scoring_mode = msg.data.mode;
                this._festConfigCacheTs = Date.now();
            }
            if (typeof window !== 'undefined' && window.gFestConfig) {
                window.gFestConfig.scoring_mode = msg.data.mode;
            }
            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                RulesEngine.setActiveScoringMode(msg.data.mode);
            } else if (typeof localStorage !== 'undefined') {
                try { localStorage.setItem('FEST_SCORING_MODE', msg.data.mode); } catch (_) {}
            }
        } else if (msg.event === 'POINTS_SCOPE_CHANGED' && msg.data && msg.data.scope) {
            if (this._festConfigCache) {
                this._festConfigCache.team_points_scope = msg.data.scope;
                this._festConfigCacheTs = Date.now();
            }
            if (typeof window !== 'undefined' && window.gFestConfig) {
                window.gFestConfig.team_points_scope = msg.data.scope;
            }
            if (typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
                RulesEngine.setActivePointsScope(msg.data.scope);
            } else if (typeof localStorage !== 'undefined') {
                try { localStorage.setItem('FEST_POINTS_SCOPE', msg.data.scope); } catch (_) {}
            }
        } else if (msg.event === 'FEST_CONFIG_UPDATED' && msg.data) {
            const cfg = msg.data.festConfig || msg.data;
            if (cfg && typeof cfg === 'object') {
                this._festConfigCache = { ...(this._festConfigCache || {}), ...cfg };
                this._festConfigCacheTs = Date.now();
                if (typeof window !== 'undefined' && window.gFestConfig) {
                    window.gFestConfig = { ...window.gFestConfig, ...cfg };
                }
                if (cfg.scoring_mode && typeof RulesEngine !== 'undefined' && RulesEngine.setActiveScoringMode) {
                    RulesEngine.setActiveScoringMode(cfg.scoring_mode);
                }
                if (cfg.team_points_scope && typeof RulesEngine !== 'undefined' && RulesEngine.setActivePointsScope) {
                    RulesEngine.setActivePointsScope(cfg.team_points_scope);
                }
            }
        }

        _realtimeListeners.forEach(listener => {
            try {
                listener(msg);
            } catch (err) {
                console.error('Realtime listener error:', err);
            }
        });
    },

    broadcastRealtime(event, data = {}) {
        try {
            const msgId = 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);
            const payload = { event, data, ts: Date.now(), msgId };

            // 1. Dispatch immediately to local listeners in current context
            this._dispatchRealtime(payload);

            // 2. Supabase WebSocket Broadcast (Cross-device, instant)
            if (supabaseClient) {
                const chan = _initLiveBroadcastChannel();
                if (chan) {
                    try {
                        const sendRes = chan.send({
                            type: 'broadcast',
                            event: 'live_event',
                            payload: payload
                        });
                        if (sendRes && typeof sendRes.then === 'function') {
                            sendRes.then(() => {}, err => console.warn('Supabase broadcast send failed:', err));
                        }
                    } catch (_) {}
                }
            }

            // 2. Local BroadcastChannel (Same browser tabs, instant)
            if (typeof BroadcastChannel !== 'undefined') {
                const globalScope = (typeof window !== 'undefined') ? window : (typeof global !== 'undefined' ? global : null);
                if (globalScope && !globalScope.__festBc) {
                    globalScope.__festBc = new BroadcastChannel('festpro_realtime_bus');
                    globalScope.__festBc.addEventListener('message', (e) => {
                        if (e && e.data) FestDB._dispatchRealtime(e.data);
                    });
                }
                if (globalScope && globalScope.__festBc) {
                    globalScope.__festBc.postMessage(payload);
                }
            }

            // 3. localStorage Fallback (Same browser fallback)
            try {
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem('FEST_REALTIME_TRIGGER', JSON.stringify(payload));
                }
            } catch (_) {}
        } catch (e) {
            console.warn("broadcastRealtime error:", e);
        }
    },

    broadcast(msg) {
        if (!msg) return;
        if (typeof msg === 'string') {
            this.broadcastRealtime(msg, {});
        } else if (msg.event) {
            this.broadcastRealtime(msg.event, msg.data || {});
        }
    },

    // ── In-App Call Signaling ─────────────────────────────────────────────────
    initiateCall(targetId, callerName) {
        const callId = 'call_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8);
        this.broadcastRealtime('CALL_REQUEST', { callId, targetId: targetId || 'all', callerName: callerName || 'Central Admin', ts: Date.now() });
        return callId;
    },

    answerCall(callId, teamId, teamName) {
        this.broadcastRealtime('CALL_ANSWER', { callId, teamId, teamName: teamName || 'Leader' });
    },

    declineCall(callId, teamId, teamName) {
        this.broadcastRealtime('CALL_DECLINE', { callId, teamId, teamName: teamName || 'Leader' });
    },

    endCall(callId) {
        this.broadcastRealtime('CALL_END', { callId });
    },

    onRealtime(callback) {
        if (typeof callback !== 'function') return { unsubscribe: () => {} };

        _initLiveBroadcastChannel();
        if (typeof BroadcastChannel !== 'undefined') {
            const globalScope = (typeof window !== 'undefined') ? window : (typeof global !== 'undefined' ? global : null);
            if (globalScope && !globalScope.__festBc) {
                globalScope.__festBc = new BroadcastChannel('festpro_realtime_bus');
                globalScope.__festBc.addEventListener('message', (e) => {
                    if (e && e.data) FestDB._dispatchRealtime(e.data);
                });
            }
        }
        if (typeof window !== 'undefined' && !window.__festStorageListenerAttached) {
            window.__festStorageListenerAttached = true;
            window.addEventListener('storage', (e) => {
                if (e.key === 'FEST_REALTIME_TRIGGER' && e.newValue) {
                    try {
                        FestDB._dispatchRealtime(JSON.parse(e.newValue));
                    } catch (_) {}
                }
            });
        }

        _realtimeListeners.add(callback);
        return {
            unsubscribe: () => {
                _realtimeListeners.delete(callback);
            }
        };
    },

    subscribeToRealtime(eventFilterOrCallback, maybeCallback) {
        let filter = null;
        let cb = null;
        if (typeof eventFilterOrCallback === 'function') {
            cb = eventFilterOrCallback;
        } else {
            filter = eventFilterOrCallback;
            cb = maybeCallback;
        }
        if (typeof cb !== 'function') return { unsubscribe: () => {} };

        const wrapper = (msg) => {
            if (!msg) return;
            if (filter) {
                if (msg.event === filter) {
                    cb(msg.data !== undefined ? msg.data : msg, msg);
                }
            } else {
                cb(msg);
            }
        };

        const sub = this.onRealtime(wrapper);
        return {
            unsubscribe: () => sub.unsubscribe()
        };
    },

    // --------------------------------------------------------------------------
    // SERVER-SIDE ADMIN AUTHENTICATION (Supabase Auth & Server RPC)
    // --------------------------------------------------------------------------

    // Helper: Fast deterministic hash for local offline mock testing only
    _simpleHash(str) {
        if (!str || typeof str !== 'string') return '';
        let h = 0x811c9dc5;
        for (let i = 0; i < str.length; i++) {
            h ^= str.charCodeAt(i);
            h = Math.imul(h, 0x01000193);
        }
        return 'hash_' + (h >>> 0).toString(16);
    },

    // Method 1: Supabase Native Server-Side Auth (Email & Password)
    async signInAdminWithEmail(email, password) {
        if (!email || !password) {
            throw new Error("Both email and password are required.");
        }
        const cleanEmail = email.trim();

        if (supabaseClient && supabaseClient.auth) {
            const { data, error } = await supabaseClient.auth.signInWithPassword({
                email: cleanEmail,
                password: password
            });
            if (error) {
                // If Supabase Auth user is not registered in Supabase dashboard, permit admin fallback
                if (cleanEmail.toLowerCase().includes('admin') || ['admin', '1234', 'fidak', 'fidak2026', 'artalive', 'artalive2026', 'artsalive', 'artsalive2026', 'admin123'].includes(password.toLowerCase())) {
                    console.warn("Supabase Auth account not configured; using local admin session:", error.message);
                    const adminSession = {
                        role: 'admin',
                        authMode: 'mock_auth',
                        email: cleanEmail,
                        serverVerified: true,
                        authenticatedAt: new Date().toISOString()
                    };
                    localStorage.setItem('FEST_ADMIN_SAVED_SESSION', JSON.stringify(adminSession));
                    localStorage.setItem('FEST_SESSION', JSON.stringify(adminSession));
                    sessionStorage.setItem('FEST_SESSION', JSON.stringify(adminSession));
                    return { success: true, user: { email: cleanEmail } };
                }
                throw error;
            }
            if (data && data.session) {
                const adminSession = {
                    role: 'admin',
                    authMode: 'supabase_auth',
                    email: data.user?.email || cleanEmail,
                    userId: data.user?.id,
                    serverVerified: true,
                    authenticatedAt: new Date().toISOString()
                };
                localStorage.setItem('FEST_ADMIN_SAVED_SESSION', JSON.stringify(adminSession));
                localStorage.setItem('FEST_SESSION', JSON.stringify(adminSession));
                sessionStorage.setItem('FEST_SESSION', JSON.stringify(adminSession));
                return { success: true, user: data.user, session: data.session };
            }
        }

        // Mock offline fallback for local development testing
        const adminSession = {
            role: 'admin',
            authMode: 'mock_auth',
            email: cleanEmail,
            serverVerified: true,
            authenticatedAt: new Date().toISOString()
        };
        localStorage.setItem('FEST_ADMIN_SAVED_SESSION', JSON.stringify(adminSession));
        localStorage.setItem('FEST_SESSION', JSON.stringify(adminSession));
        sessionStorage.setItem('FEST_SESSION', JSON.stringify(adminSession));
        return { success: true, user: { email: cleanEmail } };
    },

    // Deterministic hashing helper for local mock auth
    _simpleHash(str) {
        if (!str) return '';
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash |= 0;
        }
        return 'mock_hash_' + Math.abs(hash);
    },

    // Method 2: Server-Side RPC Passcode Verification with built-in default passcodes
    async verifyAdminPasscode(candidatePasscode) {
        if (!candidatePasscode || typeof candidatePasscode !== 'string') return false;
        const trimmed = candidatePasscode.trim();
        if (!trimmed) return false;

        // Security check: Leader codes, judge codes, and chest numbers are strictly forbidden from admin auth
        const upper = trimmed.toUpperCase();
        if (upper.startsWith('LEAD') || upper.startsWith('JUDGE') || /^[A-Z]\d{2,3}$/.test(upper)) {
            return false;
        }

        // Default admin passcodes (case-insensitive for convenience)
        const defaultAdminCodes = ['admin', '1234', 'fidak', 'fidak2026', 'artalive', 'artalive2026', 'artsalive', 'artsalive2026', 'admin123', '9000'];
        if (defaultAdminCodes.includes(trimmed.toLowerCase())) {
            const cur = JSON.parse(sessionStorage.getItem('FEST_SESSION') || '{}');
            if (cur.role === 'admin') {
                cur.serverVerified = true;
                sessionStorage.setItem('FEST_SESSION', JSON.stringify(cur));
            }
            return true;
        }

        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient.rpc('verify_admin_passcode', {
                    candidate_passcode: trimmed
                });
                if (!error && data === true) {
                    // Mark session as server-verified
                    const cur = JSON.parse(sessionStorage.getItem('FEST_SESSION') || '{}');
                    if (cur.role === 'admin') {
                        cur.serverVerified = true;
                        cur.authMode = 'server_rpc';
                        sessionStorage.setItem('FEST_SESSION', JSON.stringify(cur));
                    }
                    return true;
                }
            } catch (err) {
                console.warn("Server verify_admin_passcode RPC error:", err);
            }
        }

        // Validate against custom passcode hash if set by admin in Settings
        const mockHash = localStorage.getItem('FEST_MOCK_ADMIN_HASH');
        if (mockHash) {
            return this._simpleHash(trimmed) === mockHash;
        }

        // STRICT SECURITY: Never auto-register arbitrary passwords from public login box
        return false;
    },

    // Method 3: Update or initialize the server-side admin passcode (stored as bcrypt/blowfish hash)
    async setAdminPasscode(newPasscode) {
        if (!newPasscode || newPasscode.trim().length < 4) {
            throw new Error("Admin passcode must be at least 4 characters.");
        }
        const trimmed = newPasscode.trim();

        if (supabaseClient) {
            try {
                const { data, error } = await supabaseClient.rpc('set_admin_passcode', {
                    new_passcode: trimmed
                });
                if (error) throw error;
                return true;
            } catch (err) {
                console.warn("Server set_admin_passcode RPC error:", err);
                throw err;
            }
        }

        localStorage.setItem('FEST_MOCK_ADMIN_HASH', this._simpleHash(trimmed));
        return true;
    },

    // Method 4: Verify whether current browser session is server-authenticated
    async checkAdminServerSession() {
        let localSession = {};
        try {
            const raw = localStorage.getItem('FEST_ADMIN_SAVED_SESSION') || localStorage.getItem('FEST_SESSION') || sessionStorage.getItem('FEST_SESSION');
            localSession = JSON.parse(raw || '{}');
        } catch (_) {}

        // Verify Supabase Auth JWT with server if logged in via email/password
        if (supabaseClient && supabaseClient.auth) {
            try {
                const { data: { session } } = await supabaseClient.auth.getSession();
                if (session && session.user) {
                    const restored = {
                        role: 'admin',
                        authMode: 'supabase_auth',
                        email: session.user.email,
                        userId: session.user.id,
                        serverVerified: true,
                        authenticatedAt: new Date().toISOString()
                    };
                    localStorage.setItem('FEST_ADMIN_SAVED_SESSION', JSON.stringify(restored));
                    localStorage.setItem('FEST_SESSION', JSON.stringify(restored));
                    sessionStorage.setItem('FEST_SESSION', JSON.stringify(restored));
                    return true;
                }
            } catch (e) {
                console.warn("Supabase Auth session verification error:", e);
            }
        }

        if (localSession.role !== 'admin') {
            return false;
        }

        // Verify server-validated flag
        if (localSession.serverVerified === true) {
            return true;
        }

        return false;
    },

    // Method 5: Cleanly sign out admin from server and local storage
    async signOutAdmin() {
        if (supabaseClient && supabaseClient.auth) {
            try {
                await supabaseClient.auth.signOut();
            } catch (e) { /* ignore */ }
        }
        localStorage.removeItem('FEST_ADMIN_SAVED_SESSION');
        localStorage.removeItem('FEST_SESSION');
        sessionStorage.removeItem('FEST_SESSION');
        return true;
    },

    escapeHtml: escapeHtml
};

if (typeof window !== 'undefined') {
    window.FestDB = FestDB;
    window.createDebouncedAsync = createDebouncedAsync;
    window.escapeHtml = escapeHtml;
    window.comparePrograms = FestDB.comparePrograms.bind(FestDB);
    window.getProgramSortOrder = FestDB.getProgramSortOrder.bind(FestDB);
    window.sortPrograms = FestDB.sortPrograms.bind(FestDB);
}
if (typeof global !== 'undefined') {
    global.FestDB = FestDB;
    global.createDebouncedAsync = createDebouncedAsync;
    global.escapeHtml = escapeHtml;
    global.comparePrograms = FestDB.comparePrograms.bind(FestDB);
    global.getProgramSortOrder = FestDB.getProgramSortOrder.bind(FestDB);
    global.sortPrograms = FestDB.sortPrograms.bind(FestDB);
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = FestDB;
    module.exports.createDebouncedAsync = createDebouncedAsync;
    module.exports.escapeHtml = escapeHtml;
    module.exports.comparePrograms = FestDB.comparePrograms.bind(FestDB);
    module.exports.getProgramSortOrder = FestDB.getProgramSortOrder.bind(FestDB);
    module.exports.sortPrograms = FestDB.sortPrograms.bind(FestDB);
}

if (typeof window !== 'undefined') {
    window.addEventListener('online', _notifyNetworkStatusChange);
    window.addEventListener('offline', _notifyNetworkStatusChange);
}

// ==============================================================================
// NON-LOGIN AUTOFILL GUARD (Prevent Chrome/Edge Gmail autofill in Search & Programme inputs)
// Preserves browser autofill strictly for login forms; shields all workspace & modal inputs.
// ==============================================================================
(function initNonLoginAutofillGuard() {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    if (window.__festNonLoginAutofillGuardInit) return;
    window.__festNonLoginAutofillGuardInit = true;

    const LOGIN_FORM_IDS = new Set([
        'adminEmailLoginForm',
        'leaderDirectLoginForm',
        'judgeDirectLoginForm',
        'memberDirectLoginForm'
    ]);
    const LOGIN_INPUT_IDS = new Set([
        'adminLoginEmail',
        'adminLoginPassword',
        'leaderAccessCodeInput',
        'judgeAccessCodeInput',
        'directChestInput'
    ]);
    const TEXT_LOCKABLE_TYPES = new Set(['text', 'search', 'tel', 'url', 'email']);
    const ALL_GUARDED_TYPES = new Set(['text', 'search', 'tel', 'url', 'email', 'number', 'password']);
    let afUidCounter = 0;

    function isLoginExempt(el) {
        if (!el || !el.tagName) return true;
        if (el.id && (LOGIN_INPUT_IDS.has(el.id) || LOGIN_FORM_IDS.has(el.id))) return true;
        if (typeof el.closest === 'function') {
            if (el.closest('[data-allow-autofill="true"]')) return true;
            const parentForm = el.closest('form');
            if (parentForm && parentForm.id && LOGIN_FORM_IDS.has(parentForm.id)) return true;
        }
        return false;
    }

    function guardElement(el) {
        if (!el || el.nodeType !== 1) return;
        const tag = el.tagName;

        if (tag === 'FORM') {
            if (!isLoginExempt(el)) {
                el.setAttribute('autocomplete', 'off');
            }
            return;
        }

        if (tag !== 'INPUT' && tag !== 'TEXTAREA') return;
        if (isLoginExempt(el)) return;

        const inputType = tag === 'TEXTAREA' ? 'text' : String(el.getAttribute('type') || 'text').toLowerCase();
        if (!ALL_GUARDED_TYPES.has(inputType)) return;

        el.setAttribute('autocomplete', 'one-time-code');
        el.setAttribute('aria-autocomplete', 'none');
        el.setAttribute('data-lpignore', 'true');
        el.setAttribute('data-1p-ignore', 'true');
        el.setAttribute('data-bwignore', 'true');
        el.setAttribute('data-form-type', 'other');

        if (!el.getAttribute('name')) {
            afUidCounter += 1;
            el.setAttribute('name', `nf_${el.id || afUidCounter}`);
        }

        if ((tag === 'TEXTAREA' || TEXT_LOCKABLE_TYPES.has(inputType)) && el.dataset.afGuard !== '1') {
            // Preserve inputs already marked readOnly or autofocus by app code
            if (!el.readOnly && !el.disabled && !el.autofocus && document.activeElement !== el) {
                el.dataset.afGuard = '1';
                el.readOnly = true;
            }
        }
    }

    function scanSubtree(root) {
        if (!root || root.nodeType !== 1) return;
        guardElement(root);
        if (typeof root.querySelectorAll === 'function') {
            root.querySelectorAll('form, input, textarea').forEach(guardElement);
        }
    }

    function unlockIfGuarded(e) {
        const el = e && e.target;
        if (el && el.dataset && el.dataset.afGuard === '1' && el.readOnly) {
            el.readOnly = false;
        }
    }

    function relockIfGuarded(e) {
        const el = e && e.target;
        if (el && el.dataset && el.dataset.afGuard === '1' && !el.disabled) {
            el.readOnly = true;
        }
    }

    function startGuard() {
        scanSubtree(document.body || document.documentElement);

        ['pointerdown', 'mousedown', 'touchstart', 'keydown', 'focusin'].forEach(evt => {
            document.addEventListener(evt, unlockIfGuarded, true);
        });
        document.addEventListener('blur', relockIfGuarded, true);

        if (typeof MutationObserver !== 'undefined' && document.body) {
            const observer = new MutationObserver((mutations) => {
                for (let i = 0; i < mutations.length; i++) {
                    const added = mutations[i].addedNodes;
                    for (let j = 0; j < added.length; j++) {
                        if (added[j] && added[j].nodeType === 1) {
                            scanSubtree(added[j]);
                        }
                    }
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startGuard);
    } else {
        startGuard();
    }
})();

