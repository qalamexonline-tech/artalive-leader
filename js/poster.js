/**
 * ==============================================================================
 * ART ALIVE 2026 — QALAMX CANVAS (POSTER & RESULTS DESK)
 * High-Precision Canvas Generator & Graded Programme Publishing Engine
 * Reference Style: Result Number + 123 List (Only Text over Background Template)
 * ==============================================================================
 */

(function () {
    'use strict';

    // ── Application State ───────────────────────────────────────────────────────
    const PosterState = {
        programs: [],
        registrations: [],
        members: [],
        scores: [],
        teams: [],
        selectedProgramId: null,
        currentFilter: 'finalized', // 'finalized' | 'graded' | 'all'
        posterFilter: 'all',        // 'all' | 'pending' | 'created'
        searchQuery: '',
        batchExportScope: 'finalized', // 'finalized' | 'pending'
        batchTemplateMode: 'active',   // 'active' | 'random' | 'cycle'

        // Template State & Multi-Template Gallery (User Uploaded Posters Only)
        templateImage: null, // HTMLImageElement
        templateName: 'ART ALIVE Royal Burgundy & Gold',
        templateType: 'preset', // 'preset' | 'custom'
        presetId: 'maroon_gold',
        customTemplates: [], // User-uploaded custom templates: [{ id, name, src, image, w, h, font, png, styling, thumb }]
        activeCustomTemplateId: null,

        // Typography Font Selection, Device PC Fonts & Uploaded Custom Fonts
        selectedFont: 'default', // 'default' | 'Cinzel' | 'Amiri' | 'Bebas Neue' | 'Playfair Display' | 'Outfit' | custom font family
        customFonts: [],         // [{ id, name, family, dataUrl }]
        deviceFonts: [],         // String[] list of installed PC fonts scanned via Local Font Access API

        // PNG Graphic / Logo Overlay (Watermark, Crest, Badge)
        customPng: {
            image: null,           // HTMLImageElement
            dataUrl: null,         // Data URL string
            name: '',              // file name
            visible: true,         // boolean
            position: 'top_right', // 'top_right' | 'top_left' | 'top_center' | 'bottom_right' | 'bottom_left' | 'bottom_center'
            size: 140,             // px
            opacity: 1.0,          // 0.1 - 1.0
            offsetX: 0,
            offsetY: 0
        },

        // Result Number & Editable Headers
        resultNumber: '051',
        showResultNumber: true,
        customCategory: '',
        customTitle: '',

        // Winners List
        winners: [], // [{ rank, name, chest, team, teamColor, score, points, grade }]

        // Layout & Transform Controls
        layout: 'result_split', // 'result_split' (Reference Style) | 'vertical_list' | 'podium'
        offsetY: 0,             // Global vertical pixel offset (-400 to +400)
        offsetX: 0,             // Global horizontal pixel offset (-300 to +300)
        resultNumOffsetX: 0,    // Independent X offset for Result Number
        resultNumOffsetY: 0,    // Independent Y offset for Result Number
        winnersOffsetX: 0,      // Independent X offset for Winners & Programme header
        winnersOffsetY: 0,      // Independent Y offset for Winners & Programme header
        selectedElement: 'result_number', // Active Photoshop layer: 'result_number' | 'winners_block' | 'png_overlay' | null
        elementBounds: {
            result_number: null,
            winners_block: null,
            png_overlay: null
        },
        scale: 100,             // Overall Scale percentage (60 to 140)
        columnGap: 48,          // Gap between Result Number and Winners List

        // Typography Sizes
        titleFontSize: 38,      // Competition Title Font Size (20 to 58)
        resultNumberFontSize: 68,// Result Number Size (40 to 100)
        nameFontSize: 26,       // Person Name Font Size (16 to 40)
        teamFontSize: 13,       // Team Name Font Size in Small (10 to 20)
        categoryFontSize: 16,   // Category / Section Font Size (12 to 24)
        itemSpacing: 26,        // Vertical spacing between 1, 2, 3 items

        // Aesthetics
        badgeStyle: 'circle_white', // 'circle_white' (Reference) | 'circle_gold' | 'circle_outline'
        cardStyle: 'transparent',   // 'transparent' (Clean text only) | 'glass_dark' | 'glass_light' | 'gold_border'
        textColorMode: 'white',     // 'white' | 'dark' | 'gold'
        showTextShadow: true,       // Crisp text drop shadow for any background
        bgDimOpacity: 0.0,          // Background dim overlay (0 to 0.8)

        // Visibility Toggles
        showFestivalHeader: false, // Off by default so custom template graphics aren't covered
        showFestivalLogo: false,
        showProgrammeHeader: true, // Competition Name & Section
        showTeamNames: true,       // Team name in small font
        showChestNumbers: false,   // Off by default for clean look
        showScores: false,         // Off by default
        showGrades: false,         // Off by default
        showMedals: true,          // Circled numbers
        showPhotos: false,         // No photo!

        // Canvas Dimensions
        width: 1080,
        height: 1350, // Standard 4:5 Portrait poster
        aspectRatio: '4:5',
        zoom: 1.0,
        viewportZoom: 1.0,
        isZoomFit: true,

        // Drag tracking on canvas
        isDragging: false,
        dragStartY: 0,
        dragStartX: 0,
        initialOffsetY: 0,
        initialOffsetX: 0,

        // Brand Assets Cache
        brandLogoImg: null
    };

    // ── DOM Element Cache ──────────────────────────────────────────────────────
    let canvas, ctx;
    let templateFileInput;
    let templateDropzone;
    let programSelect;
    let programSearchInput;
    let winnersContainer;
    let inputResultNumber;
    let inputCategoryText;
    let inputCompetitionTitle;
    let rangeOffsetY, valOffsetY;
    let rangeOffsetX, valOffsetX;
    let rangeScale, valScale;
    let rangeTitleFontSize, valTitleFontSize;
    let rangeResultNumSize, valResultNumSize;
    let rangeNameFontSize, valNameFontSize;
    let rangeTeamFontSize, valTeamFontSize;
    let rangeColumnGap, valColumnGap;
    let rangeSpacing, valSpacing;
    let rangeBgDim, valBgDim;
    let selFontFamily;
    let fontFileInput;
    let pngOverlayFileInput;
    let rangePngSize, valPngSize;
    let rangePngOpacity, valPngOpacity;
    let chkShowPngOverlay;
    let selPngPosition;

    // ── Initialization ────────────────────────────────────────────────────────
    window.addEventListener('DOMContentLoaded', async () => {
        try {
            initElements();
            initBrandAssets();
            initEventListeners();
            loadTemplatesFromStorage();
            updateFontFamilyDropdown();
            await autoDetectSystemFonts();
            updatePngOverlayUI();
            renderTemplatesRail();
            await loadFestData();
            if (typeof FestDB !== 'undefined' && typeof FestDB.onRealtime === 'function') {
                FestDB.onRealtime((msg) => {
                    if (!msg) return;
                    if (msg.event === 'SCORING_MODE_CHANGED' || msg.event === 'POINTS_SCOPE_CHANGED' || msg.event === 'FEST_CONFIG_UPDATED') {
                        if (PosterState.selectedProgram) {
                            calculateTop3Winners(PosterState.selectedProgram);
                            renderWinnersSummaryList();
                            renderCanvas();
                        }
                    } else if (msg.event === 'SCORES_UPDATED' || msg.event === 'PROGRAM_UPDATED' || msg.event === 'RESULTS_PUBLISHED') {
                        loadFestData().then(() => {
                            if (PosterState.selectedProgramId) {
                                const updated = PosterState.programs.find(p => p.id === PosterState.selectedProgramId);
                                if (updated) selectProgram(updated);
                            }
                        });
                    }
                });
            }
            updateCreatedPostersUI();
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('template') === 'sample') {
                useSampleTemplate();
            }
            renderCanvas();
            applyCanvasZoom();
        } catch (err) {
            console.error('Initialization error in Poster Studio:', err);
            showToast('Studio initialization warning: ' + err.message, 'error');
        }
    });

    function initElements() {
        canvas = document.getElementById('posterCanvas');
        if (canvas) ctx = canvas.getContext('2d');

        templateFileInput = document.getElementById('templateFileInput');
        templateDropzone = document.getElementById('templateDropzone');
        programSelect = document.getElementById('programSelect');
        programSearchInput = document.getElementById('programSearchInput');
        winnersContainer = document.getElementById('winnersContainer');

        inputResultNumber = document.getElementById('inputResultNumber');
        inputCategoryText = document.getElementById('inputCategoryText');
        inputCompetitionTitle = document.getElementById('inputCompetitionTitle');

        rangeOffsetY = document.getElementById('rangeOffsetY');
        valOffsetY = document.getElementById('valOffsetY');
        rangeOffsetX = document.getElementById('rangeOffsetX');
        valOffsetX = document.getElementById('valOffsetX');
        rangeScale = document.getElementById('rangeScale');
        valScale = document.getElementById('valScale');
        rangeTitleFontSize = document.getElementById('rangeTitleFontSize');
        valTitleFontSize = document.getElementById('valTitleFontSize');
        rangeResultNumSize = document.getElementById('rangeResultNumSize');
        valResultNumSize = document.getElementById('valResultNumSize');
        rangeNameFontSize = document.getElementById('rangeNameFontSize');
        valNameFontSize = document.getElementById('valNameFontSize');
        rangeTeamFontSize = document.getElementById('rangeTeamFontSize');
        valTeamFontSize = document.getElementById('valTeamFontSize');
        rangeColumnGap = document.getElementById('rangeColumnGap');
        valColumnGap = document.getElementById('valColumnGap');
        rangeSpacing = document.getElementById('rangeSpacing');
        valSpacing = document.getElementById('valSpacing');
        rangeBgDim = document.getElementById('rangeBgDim');
        valBgDim = document.getElementById('valBgDim');

        selFontFamily = document.getElementById('selFontFamily');
        fontFileInput = document.getElementById('fontFileInput');
        pngOverlayFileInput = document.getElementById('pngOverlayFileInput');
        rangePngSize = document.getElementById('rangePngSize');
        valPngSize = document.getElementById('valPngSize');
        rangePngOpacity = document.getElementById('rangePngOpacity');
        valPngOpacity = document.getElementById('valPngOpacity');
        chkShowPngOverlay = document.getElementById('chkShowPngOverlay');
        selPngPosition = document.getElementById('selPngPosition');
    }

    function initBrandAssets() {
        const logo = new Image();
        if (typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http')) {
            logo.crossOrigin = 'anonymous';
        }
        logo.onload = () => {
            PosterState.brandLogoImg = logo;
            renderCanvas();
        };
        logo.src = 'art_alive_brand.png';
    }

    // ── Data Layer: Load Programmes, Registrations, Scores, Members ────────────
    async function loadFestData() {
        updateNetworkStatusBadge();

        try {
            if (typeof FestDB !== 'undefined') {
                const [progs, regs, mems, scs, tms] = await Promise.all([
                    FestDB.getPrograms().catch(() => []),
                    FestDB.getRegistrations().catch(() => []),
                    FestDB.getMembers().catch(() => []),
                    FestDB.getScores().catch(() => []),
                    FestDB.getTeams().catch(() => []),
                    FestDB.getScoringMode ? FestDB.getScoringMode().catch(() => null) : Promise.resolve(null),
                    FestDB.getPointsScope ? FestDB.getPointsScope().catch(() => null) : Promise.resolve(null)
                ]);

                PosterState.programs = progs || [];
                PosterState.registrations = regs || [];
                PosterState.members = mems || [];
                PosterState.scores = scs || [];
                PosterState.teams = tms || [];
            }
        } catch (err) {
            console.warn('FestDB load fallback:', err);
        }

        populateProgramSelector();
    }

    function updateNetworkStatusBadge() {
        const badge = document.getElementById('networkStatusBadge');
        if (!badge) return;

        let status = 'local';
        if (typeof FestDB !== 'undefined' && typeof FestDB.getRealtimeStatus === 'function') {
            status = FestDB.getRealtimeStatus();
        }

        if (status === 'live') {
            badge.className = 'poster-nav__status-badge';
            badge.style.background = 'rgba(22, 163, 74, 0.1)';
            badge.style.color = '#16a34a';
            badge.style.borderColor = 'rgba(22, 163, 74, 0.2)';
            badge.innerHTML = '<span class="poster-nav__status-dot" style="background:#16a34a;"></span> Live Supabase';
        } else {
            badge.className = 'poster-nav__status-badge';
            badge.style.background = 'rgba(217, 119, 6, 0.1)';
            badge.style.color = '#d97706';
            badge.style.borderColor = 'rgba(217, 119, 6, 0.2)';
            badge.innerHTML = '<span class="poster-nav__status-dot" style="background:#d97706;"></span> Offline / Mock Mode';
        }
    }

    // ── Created Poster History Engine ─────────────────────────────────────────
    const CREATED_POSTERS_STORAGE_KEY = 'arts_alive_poster_created_history';

    function getCreatedPostersHistory() {
        try {
            const raw = localStorage.getItem(CREATED_POSTERS_STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch (e) {
            console.warn('Failed to parse poster created history:', e);
            return {};
        }
    }

    function isPosterCreated(progId) {
        if (!progId) return false;
        const history = getCreatedPostersHistory();
        return Boolean(history[progId]);
    }

    function getPosterCreatedRecord(progId) {
        if (!progId) return null;
        const history = getCreatedPostersHistory();
        return history[progId] || null;
    }

    function markProgramPosterCreated(progId, details = {}) {
        if (!progId) return;
        try {
            const history = getCreatedPostersHistory();
            const prog = PosterState.programs.find(p => p.id === progId) || PosterState.selectedProgram;
            history[progId] = {
                programId: progId,
                programCode: prog ? (prog.code || '') : '',
                programName: prog ? (prog.name || '') : '',
                resultNumber: PosterState.resultNumber || '001',
                format: details.format || 'png',
                templateName: details.templateName || PosterState.templateName || 'Default',
                timestamp: Date.now(),
                count: (history[progId]?.count || 0) + 1
            };
            localStorage.setItem(CREATED_POSTERS_STORAGE_KEY, JSON.stringify(history));
            updateCreatedPostersUI();
        } catch (err) {
            console.error('Error saving created poster history:', err);
        }
    }

    function unmarkProgramPosterCreated(progId) {
        if (!progId) return;
        try {
            const history = getCreatedPostersHistory();
            delete history[progId];
            localStorage.setItem(CREATED_POSTERS_STORAGE_KEY, JSON.stringify(history));
            updateCreatedPostersUI();
            showToast('Reset creation status for this programme.', 'info');
        } catch (err) {
            console.error('Error removing poster created record:', err);
        }
    }

    function clearAllCreatedPostersHistory() {
        try {
            localStorage.removeItem(CREATED_POSTERS_STORAGE_KEY);
            updateCreatedPostersUI();
            populateProgramSelector();
            showToast('Cleared all poster creation tracking history.', 'info');
        } catch (err) {
            console.error('Error clearing history:', err);
        }
    }

    function updateCreatedPostersUI() {
        const allFinalized = PosterState.programs.filter(isProgramFinalized);
        const totalFinalized = allFinalized.length;
        const createdCount = allFinalized.filter(p => isPosterCreated(p.id)).length;
        const pendingCount = Math.max(0, totalFinalized - createdCount);
        const percent = totalFinalized > 0 ? Math.round((createdCount / totalFinalized) * 100) : 0;

        // 1. Tracker Card
        const trackerStatusText = document.getElementById('trackerStatusText');
        if (trackerStatusText) trackerStatusText.textContent = `${createdCount} of ${totalFinalized} Created`;

        const trackerPercentText = document.getElementById('trackerPercentText');
        if (trackerPercentText) trackerPercentText.textContent = `${percent}%`;

        const trackerProgressBar = document.getElementById('trackerProgressBar');
        if (trackerProgressBar) trackerProgressBar.style.width = `${percent}%`;

        const trackerCreatedBadge = document.getElementById('trackerCreatedBadge');
        if (trackerCreatedBadge) trackerCreatedBadge.textContent = createdCount;

        const trackerPendingBadge = document.getElementById('trackerPendingBadge');
        if (trackerPendingBadge) trackerPendingBadge.textContent = pendingCount;

        // 2. Filter Tab Badges
        const filterCreatedBadge = document.getElementById('filterCreatedCount');
        if (filterCreatedBadge) filterCreatedBadge.textContent = PosterState.programs.filter(p => isPosterCreated(p.id)).length;

        const filterPendingBadge = document.getElementById('filterPendingCount');
        if (filterPendingBadge) filterPendingBadge.textContent = pendingCount;

        // 3. Batch Export Desk Counts
        const batchTotalBadge = document.getElementById('batchTotalCountBadge');
        if (batchTotalBadge) {
            const scope = PosterState.batchExportScope || 'finalized';
            batchTotalBadge.textContent = scope === 'pending' ? `${pendingCount} Pending` : `${totalFinalized} Ready`;
        }

        const scopeFinalizedCount = document.getElementById('scopeFinalizedCount');
        if (scopeFinalizedCount) scopeFinalizedCount.textContent = totalFinalized;

        const scopePendingCount = document.getElementById('scopePendingCount');
        if (scopePendingCount) scopePendingCount.textContent = pendingCount;

        // 4. Batch Download Button Label
        const btnBatchText = document.getElementById('btnBatchDownloadText');
        if (btnBatchText) {
            const scope = PosterState.batchExportScope || 'finalized';
            const count = scope === 'pending' ? pendingCount : totalFinalized;
            const mode = PosterState.batchTemplateMode || 'active';
            const modeStr = mode === 'random' ? ' (Random Templates)' : (mode === 'cycle' ? ' (Rotated Templates)' : '');
            btnBatchText.textContent = `Batch Download ${count} Posters (ZIP)${modeStr}`;
        }

        // 5. Template Count Info & Notice
        const tplCount = (PosterState.customTemplates || []).length;
        const batchTplInfo = document.getElementById('batchTemplateCountInfo');
        if (batchTplInfo) {
            batchTplInfo.textContent = `${tplCount} template${tplCount === 1 ? '' : 's'} in gallery`;
        }

        const batchTplNotice = document.getElementById('batchTemplateNotice');
        if (batchTplNotice) {
            const mode = PosterState.batchTemplateMode || 'active';
            if (mode === 'active') {
                batchTplNotice.className = 'fs-10 text-muted mt-1 flex items-c gap-1_5';
                batchTplNotice.innerHTML = `<i class="fas fa-info-circle text-blue"></i> <span>All posters will use: <strong>${escapeHtml(PosterState.templateName || 'Active Template')}</strong></span>`;
            } else if (tplCount >= 2) {
                batchTplNotice.className = 'fs-10 text-green font-600 mt-1 flex items-c gap-1_5';
                batchTplNotice.innerHTML = `<i class="fas fa-check-circle text-green"></i> <span>${tplCount} templates ready. Each poster gets a ${mode === 'random' ? 'randomly shuffled' : 'round-robin cycled'} template!</span>`;
            } else {
                batchTplNotice.className = 'fs-10 text-amber font-600 mt-1 flex items-c gap-1_5';
                batchTplNotice.innerHTML = `<i class="fas fa-exclamation-triangle text-amber"></i> <span>Only ${tplCount} template in gallery. Add 2 or more templates in Templates to enable multi-design export.</span>`;
            }
        }

        // 6. Selected Program Card Status
        if (PosterState.selectedProgram) {
            renderProgramSelectedCard(PosterState.selectedProgram);
        }
        updateCustomProgramDropdownLabel();
    }

    // ── Programme Selector & Filtering ─────────────────────────────────────────
    function isProgramFinalized(p) {
        if (!p) return false;
        if (p.status === 'completed' || p.is_published === true || p.locked === true) return true;
        const hasScores = (PosterState.scores || []).some(s => s.program_id === p.id);
        return hasScores;
    }

    function isProgramGraded(p) {
        if (!p) return false;
        return (PosterState.scores || []).some(s => s.program_id === p.id);
    }

    function getFilteredPrograms() {
        let list = [...PosterState.programs];

        // Tier 1: Event stage filter
        if (PosterState.currentFilter === 'finalized') {
            list = list.filter(p => isProgramFinalized(p));
        } else if (PosterState.currentFilter === 'graded') {
            list = list.filter(p => isProgramGraded(p));
        } else if (PosterState.currentFilter === 'created') {
            list = list.filter(p => isPosterCreated(p.id));
        } else if (PosterState.currentFilter === 'pending') {
            list = list.filter(p => isProgramFinalized(p) && !isPosterCreated(p.id));
        }
        // 'all' passes through all events

        // Tier 2: Poster creation sub-filter
        const pFilter = PosterState.posterFilter || 'all';
        if (pFilter === 'pending') {
            list = list.filter(p => isProgramFinalized(p) && !isPosterCreated(p.id));
        } else if (pFilter === 'created') {
            list = list.filter(p => isPosterCreated(p.id));
        }

        if (PosterState.searchQuery.trim()) {
            const q = PosterState.searchQuery.toLowerCase().trim();
            list = list.filter(p => {
                const code = (p.code || '').toLowerCase();
                const name = (p.name || '').toLowerCase();
                const sec = (p.section || '').toLowerCase();
                const cat = (p.category || '').toLowerCase();
                return code.includes(q) || name.includes(q) || sec.includes(q) || cat.includes(q);
            });
        }

        list.sort((a, b) => (a.code || '').localeCompare(b.code || ''));
        return list;
    }

    function setPosterFilter(filter) {
        PosterState.posterFilter = filter || 'all';
        document.querySelectorAll('.poster-filter-chip').forEach(chip => {
            chip.classList.toggle('active', (chip.getAttribute('data-poster-filter') || 'all') === PosterState.posterFilter);
        });
        populateProgramSelector();
    }

    function populateProgramSelector() {
        if (!programSelect) return;

        const filtered = getFilteredPrograms();
        const countFinalized = PosterState.programs.filter(isProgramFinalized).length;

        const countBadge = document.getElementById('finalizedCountBadge');
        if (countBadge) {
            countBadge.textContent = `${countFinalized} Ready`;
        }

        updateCreatedPostersUI();

        programSelect.innerHTML = '';

        if (filtered.length === 0) {
            const opt = document.createElement('option');
            opt.value = '';
            opt.textContent = '— No matching programmes found —';
            programSelect.appendChild(opt);
            clearSelectedProgram();
            renderCustomProgramDropdown(filtered);
            return;
        }

        filtered.forEach(p => {
            const opt = document.createElement('option');
            opt.value = p.id;
            const codeStr = p.code ? `[${p.code}] ` : '';
            const statusTag = p.is_published ? ' • (Published)' : (p.status === 'completed' ? ' • (Completed)' : '');
            opt.textContent = `${codeStr}${p.name} (${p.section || 'General'})${statusTag}`;
            programSelect.appendChild(opt);
        });

        const urlParams = new URLSearchParams(window.location.search);
        const paramProg = urlParams.get('prog') || urlParams.get('program') || urlParams.get('id');
        const matchByParam = paramProg ? (filtered.find(p => p.id === paramProg || (p.code && p.code.toLowerCase() === paramProg.toLowerCase())) || PosterState.programs.find(p => p.id === paramProg || (p.code && p.code.toLowerCase() === paramProg.toLowerCase()))) : null;

        if (matchByParam) {
            programSelect.value = matchByParam.id;
            selectProgram(matchByParam.id);
        } else if (PosterState.selectedProgramId && filtered.some(p => p.id === PosterState.selectedProgramId)) {
            programSelect.value = PosterState.selectedProgramId;
            selectProgram(PosterState.selectedProgramId);
        } else {
            programSelect.value = filtered[0].id;
            selectProgram(filtered[0].id);
        }

        renderCustomProgramDropdown(filtered);
    }

    function renderCustomProgramDropdown(filteredList) {
        const menu = document.getElementById('programDropdownMenu');
        if (!menu) return;

        const list = filteredList || getFilteredPrograms();
        menu.innerHTML = '';

        if (!list || list.length === 0) {
            menu.innerHTML = '<div class="software-select__option text-muted" style="cursor:default; justify-content:center;">No matching programmes found</div>';
            updateCustomProgramDropdownLabel();
            return;
        }

        list.forEach(p => {
            const isSelected = (p.id === PosterState.selectedProgramId);
            const item = document.createElement('div');
            item.className = `software-select__option ${isSelected ? 'is-selected' : ''}`;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
            item.setAttribute('data-id', p.id);

            const codeStr = p.code || 'EVT';
            const statusBadge = p.is_published
                ? '<span class="software-select__option-badge badge-green">Published</span>'
                : (p.status === 'completed' ? '<span class="software-select__option-badge badge-amber">Completed</span>' : '');

            const isCreated = isPosterCreated(p.id);
            const createdBadge = isCreated
                ? '<span class="software-select__option-badge badge-green font-700" title="Poster already exported"><i class="fas fa-check mr-1"></i>Created</span>'
                : (isProgramFinalized(p) ? '<span class="software-select__option-badge badge-subtle text-muted" style="opacity:0.75;"><i class="fas fa-clock mr-1"></i>Pending</span>' : '');

            item.innerHTML = `
                <div class="flex items-c gap-2 truncate" style="flex:1;">
                    <span class="badge badge-subtle font-mono fs-10" style="padding:1px 5px;">${escapeHtml(codeStr)}</span>
                    <span class="font-600 truncate" style="color:${isSelected ? '#fde047' : '#ffffff'};">${escapeHtml(p.name)}</span>
                </div>
                <div class="flex items-c gap-1 flex-shrink-0">
                    <span class="software-select__option-badge text-muted fs-10">${escapeHtml(p.section || 'General')}</span>
                    ${statusBadge}
                    ${createdBadge}
                </div>
            `;

            item.addEventListener('click', (e) => {
                e.stopPropagation();
                if (programSelect) programSelect.value = p.id;
                selectProgram(p.id);
                closeAllCustomDropdowns();
            });

            menu.appendChild(item);
        });

        updateCustomProgramDropdownLabel();
    }

    function updateCustomProgramDropdownLabel() {
        const triggerLabel = document.getElementById('programDropdownCurrentText');
        if (!triggerLabel) return;

        if (PosterState.selectedProgram) {
            const p = PosterState.selectedProgram;
            const codeStr = p.code || 'EVT';
            const isCreated = isPosterCreated(p.id);
            triggerLabel.innerHTML = `
                <span class="badge badge-subtle font-mono fs-10 mr-1" style="padding:1px 5px;">${escapeHtml(codeStr)}</span>
                <span class="font-600 truncate">${escapeHtml(p.name)}</span>
                <span class="text-muted fs-11 ml-1">(${escapeHtml(p.section || 'General')})</span>
                ${isCreated ? '<span class="badge badge-green font-700 fs-9 ml-1" style="padding:1px 5px;"><i class="fas fa-check"></i> Created</span>' : ''}
            `;
        } else {
            triggerLabel.textContent = 'Choose a programme...';
        }

        // Keep toolbar status badge in sync
        const statusBadge = document.getElementById('toolbarPosterStatusBadge');
        if (statusBadge) {
            if (PosterState.selectedProgram) {
                const isCreated = isPosterCreated(PosterState.selectedProgram.id);
                statusBadge.style.display = 'inline-flex';
                if (isCreated) {
                    statusBadge.className = 'poster-status-pill is-created';
                    statusBadge.innerHTML = '<i class="fas fa-check-circle text-green mr-1"></i> <span>Poster Created</span>';
                } else {
                    statusBadge.className = 'poster-status-pill is-pending';
                    statusBadge.innerHTML = '<i class="fas fa-clock text-amber mr-1"></i> <span>Poster Pending</span>';
                }
            } else {
                statusBadge.style.display = 'none';
            }
        }

        // Keep options in menu visually highlighted
        document.querySelectorAll('#programDropdownMenu .software-select__option').forEach(el => {
            const isMatch = el.getAttribute('data-id') === PosterState.selectedProgramId;
            el.classList.toggle('is-selected', isMatch);
            el.setAttribute('aria-selected', isMatch ? 'true' : 'false');
        });
    }

    function selectProgram(progId) {
        if (!progId) {
            clearSelectedProgram();
            return;
        }

        const prog = PosterState.programs.find(p => p.id === progId);
        if (!prog) return;

        PosterState.selectedProgramId = progId;
        PosterState.selectedProgram = prog;

        // Auto-derive result number from code or index
        autoDeriveResultNumber(prog);

        // Auto-set Category and Title inputs
        const defaultCategory = prog.section ? `${prog.section.toUpperCase()} SECTION` : 'CATEGORY A';
        PosterState.customCategory = defaultCategory;
        PosterState.customTitle = prog.name || 'Competition Title';

        if (inputCategoryText) inputCategoryText.value = PosterState.customCategory;
        if (inputCompetitionTitle) inputCompetitionTitle.value = PosterState.customTitle;

        // Update Summary Card & Custom Dropdown Label
        renderProgramSelectedCard(prog);
        updateCustomProgramDropdownLabel();

        // Calculate Winners via RulesEngine
        calculateTop3Winners(prog);

        // Render Winners List on left panel
        renderWinnersSummaryList();

        // Redraw poster
        renderCanvas();
    }

    function autoDeriveResultNumber(prog) {
        if (!prog) return;
        let numStr = '051';
        if (prog.code) {
            const digits = prog.code.replace(/\D/g, '');
            if (digits) {
                numStr = digits.padStart(3, '0');
            } else {
                numStr = '001';
            }
        }
        PosterState.resultNumber = numStr;
        if (inputResultNumber) inputResultNumber.value = numStr;
        const valIndicator = document.getElementById('valResultNumber');
        if (valIndicator) valIndicator.textContent = numStr;
    }

    function clearSelectedProgram() {
        PosterState.selectedProgramId = null;
        PosterState.selectedProgram = null;
        PosterState.winners = [];
        const card = document.getElementById('programSelectedCard');
        if (card) card.style.display = 'none';
        if (winnersContainer) {
            winnersContainer.innerHTML = '<div style="font-size:12px; color:var(--text-3); text-align:center; padding:16px;">Select a programme above to calculate winners</div>';
        }
        renderCanvas();
    }

    function renderProgramSelectedCard(prog) {
        const card = document.getElementById('programSelectedCard');
        if (!card) return;

        card.style.display = 'block';
        const codeEl = document.getElementById('progCardCode');
        const titleEl = document.getElementById('progCardTitle');
        const metaEl = document.getElementById('progCardMeta');
        const statusEl = document.getElementById('progCardExportStatus');

        if (codeEl) codeEl.textContent = prog.code || 'EVT';
        if (titleEl) titleEl.textContent = prog.name || 'Untitled Programme';
        if (metaEl) {
            metaEl.innerHTML = `
                <span><i class="fas fa-layer-group mr-1"></i> ${escapeHtml(prog.section || 'General')}</span>
                <span>&bull;</span>
                <span><i class="fas fa-theater-masks mr-1"></i> ${escapeHtml(prog.type || 'Stage')}</span>
                <span>&bull;</span>
                <span><i class="fas fa-hashtag mr-1"></i> Result: <strong>${escapeHtml(PosterState.resultNumber)}</strong></span>
            `;
        }

        if (statusEl) {
            const isCreated = isPosterCreated(prog.id);
            const record = getPosterCreatedRecord(prog.id);
            if (isCreated && record) {
                const timeStr = new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                statusEl.innerHTML = `
                    <div class="prog-created-banner is-created">
                        <i class="fas fa-check-circle"></i>
                        <span>Poster Created &bull; ${timeStr}</span>
                    </div>
                `;
            } else {
                statusEl.innerHTML = `
                    <div class="prog-created-banner is-pending">
                        <i class="fas fa-clock"></i>
                        <span>Pending</span>
                    </div>
                `;
            }
        }
    }

    // ── Winner Calculation via RulesEngine ─────────────────────────────────────
    function calculateTop3Winners(prog) {
        PosterState.winners = [];
        if (!prog) return;

        let rankRes = { top3: [], ranked: [] };

        if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.rankProgramCandidates === 'function') {
            rankRes = RulesEngine.rankProgramCandidates(
                prog,
                PosterState.registrations,
                PosterState.members,
                PosterState.scores,
                PosterState.teams
            );
        }

        const top3List = (rankRes.top3 && rankRes.top3.length > 0)
            ? rankRes.top3
            : (rankRes.scored && rankRes.scored.length > 0 ? rankRes.scored.slice(0, 3) : []);

        PosterState.winners = top3List.map((cand, idx) => {
            const rankNum = (typeof cand.rank === 'number') ? cand.rank : (idx + 1);
            const memName = (cand.mem && cand.mem.name) ? cand.mem.name : 'Candidate';
            const chestNo = (cand.mem && cand.mem.chest_number) ? cand.mem.chest_number : '-';
            const teamName = (cand.reg && cand.reg._teamName) ? cand.reg._teamName : ((cand.tm && cand.tm.name) ? cand.tm.name : 'Team');
            const teamCode = (cand.tm && cand.tm.code) ? cand.tm.code : '';

            let gradeLetter = 'A';
            if (typeof RulesEngine !== 'undefined' && typeof RulesEngine.computeGrade === 'function') {
                const score10 = parseFloat(cand.exactScore10) || 0;
                const pct = (score10 / 10) * 100;
                gradeLetter = RulesEngine.computeGrade(pct).letter;
            }

            return {
                id: cand.reg ? cand.reg.id : `win_${idx}`,
                rank: rankNum,
                name: memName,
                chest: chestNo,
                team: teamName,
                teamCode: teamCode,
                teamColor: getTeamAccentColor(teamName, teamCode),
                score: cand.exactDisplay || (cand.formattedExact ? `${cand.formattedExact}/10` : '-'),
                points: cand.formattedPoints || '0',
                grade: gradeLetter
            };
        });
    }

    function getTeamAccentColor(teamName, teamCode) {
        const str = ((teamName || '') + (teamCode || '')).toLowerCase();
        if (str.includes('emerald') || str.includes('green') || str.includes('falcons')) return '#10b981';
        if (str.includes('ruby') || str.includes('red') || str.includes('phoenix')) return '#ef4444';
        if (str.includes('sapphire') || str.includes('blue') || str.includes('titans')) return '#3b82f6';
        if (str.includes('amber') || str.includes('yellow') || str.includes('gold') || str.includes('eagles')) return '#f59e0b';
        return '#EE2524';
    }

    function renderWinnersSummaryList() {
        if (!winnersContainer) return;
        winnersContainer.innerHTML = '';

        if (!PosterState.winners || PosterState.winners.length === 0) {
            winnersContainer.innerHTML = `
                <div style="font-size:12px; color:var(--text-2); text-align:center; padding:16px; background:var(--surface-0); border-radius:8px;">
                    <i class="fas fa-exclamation-circle text-amber mr-1"></i> No evaluated candidates found for this programme yet.
                    <div style="margin-top:10px;">
                        <button type="button" class="btn btn-xs btn-outline" onclick="window.PosterStudio.loadSampleWinners()" style="color:var(--blue, #EE2524); border-color:var(--blue, #EE2524); font-weight:700;">
                            <i class="fas fa-user-plus mr-1"></i> Preview with Sample Winners
                        </button>
                    </div>
                </div>
            `;
            return;
        }

        PosterState.winners.forEach((win, idx) => {
            const row = document.createElement('div');
            row.className = `winner-summary-row winner-summary-row--${Math.min(win.rank, 3)}`;

            const rankClass = win.rank === 1 ? 'winner-rank-badge--1' : (win.rank === 2 ? 'winner-rank-badge--2' : 'winner-rank-badge--3');

            row.innerHTML = `
                <div class="winner-rank-badge ${rankClass}" title="Rank ${win.rank}">
                    ${win.rank}
                </div>
                <div class="winner-info-col">
                    <div class="winner-cand-name" title="${escapeHtml(win.name)}">${escapeHtml(win.name)}</div>
                    <div class="winner-cand-team-small">
                        <span style="font-weight:700;"><i class="fas fa-users fs-10 mr-1 opacity-70"></i>${escapeHtml(win.team)}</span>
                        ${win.chest && win.chest !== '-' ? `<span>&bull;</span> <span>#${escapeHtml(win.chest)}</span>` : ''}
                    </div>
                </div>
                <div class="winner-score-badge">
                    ${escapeHtml(win.score)}
                    <span style="font-size:9px; opacity:0.8; margin-left:2px;">[${win.grade}]</span>
                </div>
                <button type="button" class="btn btn-sm btn-ghost" onclick="window.PosterStudio.openEditWinnerModal(${idx})" title="Edit name or team" style="padding:4px 6px; font-size:11px; margin-left:4px;">
                    <i class="fas fa-edit"></i>
                </button>
            `;

            winnersContainer.appendChild(row);
        });
    }

    // ── Multi-Template Gallery & Unified Design Bundles ──────────────────────
    function fileToDataUrl(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    function handleTemplateFiles(files) {
        if (!files || files.length === 0) return;

        const validFiles = Array.from(files).filter(f => f.type && f.type.startsWith('image/'));
        if (validFiles.length === 0) {
            showToast('Please upload valid image files (PNG, JPG, WEBP).', 'error');
            return;
        }

        if (!PosterState.customTemplates) PosterState.customTemplates = [];

        let loadedCount = 0;
        let lastCreatedId = null;

        validFiles.forEach((file) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                const img = new Image();
                img.onload = () => {
                    const id = 'custom_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);
                    const newTpl = {
                        id: id,
                        name: file.name,
                        src: e.target.result,
                        image: img,
                        thumb: e.target.result,
                        w: img.naturalWidth,
                        h: img.naturalHeight,
                        bgType: 'custom',
                        presetId: null,
                        font: {
                            family: PosterState.selectedFont || 'default',
                            name: PosterState.selectedFont || 'Default',
                            isCustom: false,
                            dataUrl: null
                        },
                        png: (PosterState.customPng && PosterState.customPng.image && PosterState.customPng.dataUrl) ? {
                            hasPng: true,
                            name: PosterState.customPng.name || 'overlay.png',
                            dataUrl: PosterState.customPng.dataUrl,
                            position: PosterState.customPng.position || 'top_right',
                            size: PosterState.customPng.size || 140,
                            opacity: PosterState.customPng.opacity ?? 1.0,
                            visible: PosterState.customPng.visible !== false,
                            offsetX: PosterState.customPng.offsetX || 0,
                            offsetY: PosterState.customPng.offsetY || 0
                        } : null,
                        styling: getStylingSnapshot(),
                        createdAt: Date.now()
                    };

                    PosterState.customTemplates.unshift(newTpl);
                    lastCreatedId = id;
                    loadedCount++;

                    if (loadedCount === validFiles.length) {
                        persistTemplatesToStorage();
                        selectTemplateById(lastCreatedId);
                        showToast(`Added ${validFiles.length} template(s) to gallery!`, 'success');
                    }
                };
                img.src = e.target.result;
            };
            reader.readAsDataURL(file);
        });
    }

    function handleTemplateFile(file) {
        if (file) handleTemplateFiles([file]);
    }

    // ── Typography Font Selection & Custom Font Upload ─────────────────────────
    async function handleFontFileInput(files) {
        if (!files || files.length === 0) return;
        const file = files[0];
        const validExts = ['.ttf', '.otf', '.woff', '.woff2'];
        const ext = '.' + file.name.split('.').pop().toLowerCase();
        if (!validExts.includes(ext)) {
            showToast('Please upload a valid font file (.ttf, .otf, .woff, .woff2)', 'error');
            return;
        }

        const baseName = file.name.replace(/\.[^/.]+$/, '').trim();
        const safeFamily = 'Custom_' + baseName.replace(/[^a-zA-Z0-9_]/g, '_') + '_' + Date.now().toString(36);

        try {
            const buffer = await file.arrayBuffer();
            const fontFace = new FontFace(safeFamily, buffer);
            const loadedFace = await fontFace.load();
            document.fonts.add(loadedFace);

            const dataUrl = await fileToDataUrl(file);

            const fontEntry = {
                id: 'font_' + Date.now(),
                name: baseName,
                family: safeFamily,
                dataUrl: dataUrl
            };

            if (!PosterState.customFonts) PosterState.customFonts = [];
            PosterState.customFonts.push(fontEntry);
            PosterState.selectedFont = safeFamily;

            updateFontFamilyDropdown();
            renderCanvas();
            showToast(`Custom font "${baseName}" loaded & applied!`, 'success');
        } catch (err) {
            console.error('Error loading custom font:', err);
            showToast('Could not load font: ' + err.message, 'error');
        }
    }

    const BUILTIN_FONTS = [
        {
            category: 'Display & Titles',
            fonts: [
                { name: 'Cinzel (Default)', family: 'Cinzel', css: "'Cinzel', serif" },
                { name: 'Playfair Display', family: 'Playfair Display', css: "'Playfair Display', serif" },
                { name: 'Cormorant Garamond', family: 'Cormorant Garamond', css: "'Cormorant Garamond', serif" }
            ]
        },
        {
            category: 'Modern Sans-Serif',
            fonts: [
                { name: 'Montserrat', family: 'Montserrat', css: "'Montserrat', sans-serif" },
                { name: 'Plus Jakarta Sans', family: 'Plus Jakarta Sans', css: "'Plus Jakarta Sans', sans-serif" },
                { name: 'Outfit', family: 'Outfit', css: "'Outfit', sans-serif" },
                { name: 'Poppins', family: 'Poppins', css: "'Poppins', sans-serif" },
                { name: 'Inter', family: 'Inter', css: "'Inter', sans-serif" }
            ]
        },
        {
            category: 'Islamic & Calligraphic',
            fonts: [
                { name: 'Amiri', family: 'Amiri', css: "'Amiri', serif" },
                { name: 'Scheherazade New', family: 'Scheherazade New', css: "'Scheherazade New', serif" },
                { name: 'Reem Kufi', family: 'Reem Kufi', css: "'Reem Kufi', sans-serif" }
            ]
        },
        {
            category: 'Bold & Athletic',
            fonts: [
                { name: 'Bebas Neue', family: 'Bebas Neue', css: "'Bebas Neue', sans-serif" },
                { name: 'Oswald', family: 'Oswald', css: "'Oswald', sans-serif" },
                { name: 'Anton', family: 'Anton', css: "'Anton', sans-serif" }
            ]
        }
    ];

    function updateFontFamilyDropdown() {
        const select = document.getElementById('selFontFamily');
        const optgroup = document.getElementById('optgroupCustomFonts');
        const badge = document.getElementById('customFontStatusBadge');
        const fontNameSpan = document.getElementById('customFontName');

        if (optgroup) {
            optgroup.innerHTML = '';
            const customFonts = PosterState.customFonts || [];
            if (customFonts.length > 0) {
                optgroup.style.display = '';
                customFonts.forEach(f => {
                    const opt = document.createElement('option');
                    opt.value = f.family;
                    opt.textContent = `★ ${f.name} (Uploaded)`;
                    optgroup.appendChild(opt);
                });
            } else {
                optgroup.style.display = 'none';
            }
        }

        if (select) {
            select.value = PosterState.selectedFont || 'default';
        }

        if (badge && fontNameSpan) {
            const isCustom = (PosterState.customFonts || []).find(f => f.family === PosterState.selectedFont);
            if (isCustom) {
                badge.style.display = 'inline-flex';
                fontNameSpan.textContent = isCustom.name;
            } else if (PosterState.selectedFont && PosterState.selectedFont !== 'default') {
                badge.style.display = 'inline-flex';
                fontNameSpan.textContent = PosterState.selectedFont;
            } else {
                badge.style.display = 'none';
            }
        }

        renderCustomFontDropdown();
    }

    function renderCustomFontDropdown() {
        const menu = document.getElementById('fontDropdownMenu');
        const triggerLabel = document.getElementById('fontDropdownCurrentText');
        if (!menu) return;

        menu.innerHTML = '';
        const currentFamily = PosterState.selectedFont || 'default';
        let currentDisplayName = 'Cinzel (Default)';
        let currentCssFamily = "'Cinzel', serif";

        // 1. Custom Uploaded Fonts Group
        const customFonts = PosterState.customFonts || [];
        if (customFonts.length > 0) {
            const grpLabel = document.createElement('div');
            grpLabel.className = 'software-select__group-label';
            grpLabel.innerHTML = `<span><i class="fas fa-star text-amber mr-1"></i> Custom Fonts</span> <span>(${customFonts.length})</span>`;
            menu.appendChild(grpLabel);

            customFonts.forEach(f => {
                const isSelected = (currentFamily === f.family);
                if (isSelected) {
                    currentDisplayName = f.name;
                    currentCssFamily = `"${f.family}", sans-serif`;
                }

                const item = document.createElement('div');
                item.className = `software-select__option ${isSelected ? 'is-selected' : ''}`;
                item.setAttribute('role', 'option');
                item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                item.innerHTML = `
                    <span style="font-family: '${f.family}', sans-serif; font-size:13.5px; color:${isSelected ? '#fde047' : '#ffffff'};">${escapeHtml(f.name)}</span>
                    <span class="software-select__option-badge badge-green">Uploaded</span>
                `;
                item.addEventListener('click', (e) => {
                    e.stopPropagation();
                    PosterState.selectedFont = f.family;
                    const select = document.getElementById('selFontFamily');
                    if (select) select.value = f.family;
                    updateFontFamilyDropdown();
                    closeAllCustomDropdowns();
                    renderCanvas();
                });
                menu.appendChild(item);
            });
        }

        // 2. Predefined Fonts
        BUILTIN_FONTS.forEach(grp => {
            const grpLabel = document.createElement('div');
            grpLabel.className = 'software-select__group-label';
            grpLabel.textContent = grp.category;
            menu.appendChild(grpLabel);

            grp.fonts.forEach(f => {
                const isSelected = (currentFamily === f.family || (currentFamily === 'default' && f.family === 'Cinzel'));
                if (isSelected) {
                    currentDisplayName = f.name;
                    currentCssFamily = f.css;
                }

                const item = document.createElement('div');
                item.className = `software-select__option ${isSelected ? 'is-selected' : ''}`;
                item.setAttribute('role', 'option');
                item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                item.innerHTML = `
                    <span style="font-family: ${f.css}; font-size:13.5px; color:${isSelected ? '#fde047' : '#ffffff'};">${escapeHtml(f.name)}</span>
                    ${isSelected ? '<i class="fas fa-check text-amber fs-11"></i>' : ''}
                `;
                item.addEventListener('click', (e) => {
                    e.stopPropagation();
                    PosterState.selectedFont = f.family;
                    const select = document.getElementById('selFontFamily');
                    if (select) select.value = f.family;
                    updateFontFamilyDropdown();
                    closeAllCustomDropdowns();
                    renderCanvas();
                });
                menu.appendChild(item);
            });
        });

        // 3. Scanned Installed PC / Device Fonts (if any)
        const deviceFonts = PosterState.deviceFonts || [];
        if (deviceFonts.length > 0) {
            const grpLabel = document.createElement('div');
            grpLabel.className = 'software-select__group-label';
            grpLabel.innerHTML = `<span><i class="fas fa-desktop text-blue mr-1"></i> Installed PC Fonts</span> <span>(${deviceFonts.length})</span>`;
            menu.appendChild(grpLabel);

            deviceFonts.forEach(family => {
                const isSelected = (currentFamily === family);
                if (isSelected) {
                    currentDisplayName = family;
                    currentCssFamily = `"${family}", sans-serif`;
                }

                const item = document.createElement('div');
                item.className = `software-select__option ${isSelected ? 'is-selected' : ''}`;
                item.setAttribute('role', 'option');
                item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
                item.innerHTML = `
                    <span style="font-family: '${family}', sans-serif; font-size:13px; color:${isSelected ? '#fde047' : '#ffffff'};">${escapeHtml(family)}</span>
                    <span class="software-select__option-badge badge-subtle">PC</span>
                `;
                item.addEventListener('click', (e) => {
                    e.stopPropagation();
                    PosterState.selectedFont = family;
                    const select = document.getElementById('selFontFamily');
                    if (select) select.value = family;
                    updateFontFamilyDropdown();
                    closeAllCustomDropdowns();
                    renderCanvas();
                });
                menu.appendChild(item);
            });
        }

        // Update trigger label and apply font style
        if (triggerLabel) {
            triggerLabel.textContent = currentDisplayName;
            triggerLabel.style.fontFamily = currentCssFamily;
        }
    }

    // ── Instant System Font Probing & Auto-Detection ───────────────────────────
    function probeInstalledFonts() {
        const testFonts = [
            'Segoe UI', 'Arial', 'Calibri', 'Cambria', 'Georgia', 'Tahoma', 'Verdana',
            'Trebuchet MS', 'Impact', 'Times New Roman', 'Courier New', 'Century Gothic',
            'Franklin Gothic Medium', 'Palatino Linotype', 'Candara', 'Constantia',
            'Corbel', 'Consolas', 'Bahnschrift', 'Gabriola', 'Segoe Script', 'Segoe Print',
            'Nirmala UI', 'Comic Sans MS'
        ];

        const testStr = 'mmmmmmmmmmlli';
        const testSize = '72px';
        const offCanvas = document.createElement('canvas');
        const octx = offCanvas.getContext('2d');
        if (!octx) return [];

        octx.font = `${testSize} monospace`;
        const monoBaseline = octx.measureText(testStr).width;
        octx.font = `${testSize} sans-serif`;
        const sansBaseline = octx.measureText(testStr).width;
        octx.font = `${testSize} serif`;
        const serifBaseline = octx.measureText(testStr).width;

        const detected = [];
        testFonts.forEach(font => {
            octx.font = `${testSize} "${font}", monospace`;
            const testMono = octx.measureText(testStr).width;

            octx.font = `${testSize} "${font}", sans-serif`;
            const testSans = octx.measureText(testStr).width;

            octx.font = `${testSize} "${font}", serif`;
            const testSerif = octx.measureText(testStr).width;

            if (testMono !== monoBaseline || testSans !== sansBaseline || testSerif !== serifBaseline) {
                detected.push(font);
            }
        });

        return detected;
    }

    async function autoDetectSystemFonts() {
        // 1. Try reading previously scanned fonts from localStorage
        try {
            const cached = localStorage.getItem('arts_alive_cached_device_fonts');
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    PosterState.deviceFonts = parsed;
                    renderCustomFontDropdown();
                }
            }
        } catch (e) {
            console.warn('Could not read cached fonts:', e);
        }

        // 2. If no fonts loaded yet, probe common Windows system fonts instantly with 0 prompts
        if (!PosterState.deviceFonts || PosterState.deviceFonts.length === 0) {
            const probed = probeInstalledFonts();
            if (probed && probed.length > 0) {
                PosterState.deviceFonts = probed;
                renderCustomFontDropdown();
            }
        }

        // 3. If browser already has granted local font access permission, silently refresh
        if (typeof navigator !== 'undefined' && navigator.permissions && 'queryLocalFonts' in window) {
            try {
                const status = await navigator.permissions.query({ name: 'local-fonts' });
                if (status && status.state === 'granted') {
                    scanDeviceFonts(true);
                }
            } catch (ignore) {}
        }
    }

    async function scanDeviceFonts(silent = false) {
        if (!('queryLocalFonts' in window)) {
            if (!silent) {
                showToast('Direct PC font scanning is supported in Chrome or Edge. You can also upload any font file with "Upload Font" (.ttf, .otf, .woff)!', 'info');
            }
            return;
        }

        try {
            if (!silent) showToast('Scanning PC fonts...', 'info');
            const fonts = await window.queryLocalFonts();
            if (!fonts || fonts.length === 0) {
                if (!silent) showToast('No fonts returned from system or permission was not granted.', 'info');
                return;
            }

            const uniqueFamilies = Array.from(new Set(fonts.map(f => f.family).filter(Boolean))).sort((a, b) => a.localeCompare(b));
            PosterState.deviceFonts = uniqueFamilies;

            try {
                localStorage.setItem('arts_alive_cached_device_fonts', JSON.stringify(uniqueFamilies));
            } catch (e) {
                console.warn('Could not cache device fonts to storage:', e);
            }

            renderCustomFontDropdown();
            if (!silent) {
                showToast(`Loaded ${uniqueFamilies.length} installed PC fonts into dropdown!`, 'success');
            }
        } catch (err) {
            if (err.name === 'NotAllowedError') {
                if (!silent) showToast('Font access permission was cancelled or denied.', 'info');
            } else {
                console.warn('Device font access error:', err);
                if (!silent) showToast('Could not load PC fonts: ' + err.message, 'error');
            }
        }
    }

    async function ensureFontRegistered(fontBundle) {
        if (!fontBundle || !fontBundle.family || !fontBundle.dataUrl) return;
        let alreadyLoaded = false;
        document.fonts.forEach(f => {
            if (f.family === fontBundle.family || f.family === `"${fontBundle.family}"`) {
                alreadyLoaded = true;
            }
        });
        if (alreadyLoaded) return;

        try {
            const res = await fetch(fontBundle.dataUrl);
            const buf = await res.arrayBuffer();
            const face = new FontFace(fontBundle.family, buf);
            const loaded = await face.load();
            document.fonts.add(loaded);

            if (!PosterState.customFonts) PosterState.customFonts = [];
            if (!PosterState.customFonts.some(f => f.family === fontBundle.family)) {
                PosterState.customFonts.push(fontBundle);
            }
        } catch (err) {
            console.warn('Failed to register font bundle:', err);
        }
    }

    // Dynamic Canvas Font Helpers
    function getCanvasFont(weight, size, fallback = 'sans-serif') {
        const chosen = PosterState.selectedFont;
        if (chosen && chosen !== 'default') {
            return `${weight} ${size}px "${chosen}", "Plus Jakarta Sans", ${fallback}`;
        }
        return `${weight} ${size}px "Plus Jakarta Sans", "Inter", ${fallback}`;
    }

    function getResultNumberFont(size) {
        const chosen = PosterState.selectedFont;
        if (chosen && chosen !== 'default') {
            return `900 ${size}px "${chosen}", "JetBrains Mono", monospace`;
        }
        return `900 ${size}px "JetBrains Mono", "Plus Jakarta Sans", monospace`;
    }

    // ── Transparent PNG Graphic / Logo Overlay ─────────────────────────────────
    function handlePngOverlayFile(file) {
        if (!file) return;
        if (!file.type || !file.type.startsWith('image/')) {
            showToast('Please upload a valid image file (transparent PNG recommended).', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                PosterState.customPng = {
                    image: img,
                    dataUrl: e.target.result,
                    name: file.name,
                    visible: true,
                    position: PosterState.customPng?.position || 'top_right',
                    size: PosterState.customPng?.size || 140,
                    opacity: PosterState.customPng?.opacity ?? 1.0,
                    offsetX: 0,
                    offsetY: 0
                };
                updatePngOverlayUI();
                renderCanvas();
                showToast(`PNG Graphic "${file.name}" added to poster!`, 'success');
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    function removePngOverlay() {
        PosterState.customPng = {
            image: null,
            dataUrl: null,
            name: '',
            visible: false,
            position: 'top_right',
            size: 140,
            opacity: 1.0,
            offsetX: 0,
            offsetY: 0
        };
        const fileInput = document.getElementById('pngOverlayFileInput');
        if (fileInput) fileInput.value = '';
        updatePngOverlayUI();
        renderCanvas();
        showToast('PNG Graphic removed from poster', 'info');
    }

    function updatePngOverlayUI() {
        const activeBox = document.getElementById('pngOverlayActiveBox');
        const dropzone = document.getElementById('pngOverlayDropzone');
        const controls = document.getElementById('pngOverlayControls');
        const thumb = document.getElementById('pngOverlayThumb');
        const nameEl = document.getElementById('pngOverlayFileName');
        const metaEl = document.getElementById('pngOverlayDimensions');
        const rangeSize = document.getElementById('rangePngSize');
        const valSize = document.getElementById('valPngSize');
        const rangeOpacity = document.getElementById('rangePngOpacity');
        const valOpacity = document.getElementById('valPngOpacity');
        const chkShow = document.getElementById('chkShowPngOverlay');
        const selPos = document.getElementById('selPngPosition');

        const hasPng = Boolean(PosterState.customPng && PosterState.customPng.image);

        if (activeBox) activeBox.style.display = hasPng ? 'flex' : 'none';
        if (dropzone) dropzone.style.display = hasPng ? 'none' : 'flex';
        if (controls) controls.style.display = hasPng ? 'block' : 'none';

        if (hasPng) {
            const png = PosterState.customPng;
            if (thumb) thumb.src = png.dataUrl || (png.image ? png.image.src : '');
            if (nameEl) nameEl.textContent = png.name || 'overlay.png';
            if (metaEl && png.image) {
                metaEl.textContent = `${png.image.naturalWidth} × ${png.image.naturalHeight} px • Transparent PNG`;
            }
            if (rangeSize) rangeSize.value = png.size || 140;
            if (valSize) valSize.textContent = `${png.size || 140}px`;
            const opVal = Math.round((png.opacity ?? 1.0) * 100);
            if (rangeOpacity) rangeOpacity.value = opVal;
            if (valOpacity) valOpacity.textContent = `${opVal}%`;
            if (chkShow) chkShow.checked = png.visible !== false;
            if (selPos) selPos.value = png.position || 'top_right';

            document.querySelectorAll('#pngPositionChips .png-pos-chip').forEach(chip => {
                chip.classList.toggle('active', chip.getAttribute('data-pos') === (png.position || 'top_right'));
            });
        }
    }

    function drawCustomPngOverlay() {
        if (!PosterState.customPng || !PosterState.customPng.image || !PosterState.customPng.visible) return;
        const img = PosterState.customPng.image;
        if (!img.complete || img.naturalWidth === 0) return;

        const canvasW = canvas.width;
        const canvasH = canvas.height;
        const scale = PosterState.scale / 100;
        const targetW = PosterState.customPng.size * scale;
        const aspect = img.naturalHeight / img.naturalWidth;
        const targetH = targetW * aspect;

        const padding = 54 * scale;
        let x = 0;
        let y = 0;

        const pos = PosterState.customPng.position || 'top_right';
        switch (pos) {
            case 'top_left':
                x = padding;
                y = padding;
                break;
            case 'top_center':
                x = (canvasW - targetW) / 2;
                y = padding;
                break;
            case 'top_right':
                x = canvasW - targetW - padding;
                y = padding;
                break;
            case 'bottom_left':
                x = padding;
                y = canvasH - targetH - padding;
                break;
            case 'bottom_center':
                x = (canvasW - targetW) / 2;
                y = canvasH - targetH - padding;
                break;
            case 'bottom_right':
                x = canvasW - targetW - padding;
                y = canvasH - targetH - padding;
                break;
            default:
                x = canvasW - targetW - padding;
                y = padding;
        }

        x += (PosterState.customPng.offsetX || 0) * scale;
        y += (PosterState.customPng.offsetY || 0) * scale;

        PosterState.elementBounds.png_overlay = {
            x: x,
            y: y,
            w: targetW,
            h: targetH
        };

        ctx.save();
        ctx.globalAlpha = Math.max(0.05, Math.min(1.0, PosterState.customPng.opacity ?? 1.0));
        ctx.drawImage(img, x, y, targetW, targetH);
        ctx.restore();
    }

    // ── Unified Template Bundle: Save, Apply & Storage ─────────────────────────
    function getStylingSnapshot() {
        return {
            layout: PosterState.layout,
            offsetY: PosterState.offsetY,
            offsetX: PosterState.offsetX,
            resultNumOffsetX: PosterState.resultNumOffsetX || 0,
            resultNumOffsetY: PosterState.resultNumOffsetY || 0,
            winnersOffsetX: PosterState.winnersOffsetX || 0,
            winnersOffsetY: PosterState.winnersOffsetY || 0,
            scale: PosterState.scale,
            columnGap: PosterState.columnGap,
            itemSpacing: PosterState.itemSpacing,
            titleFontSize: PosterState.titleFontSize,
            resultNumberFontSize: PosterState.resultNumberFontSize,
            nameFontSize: PosterState.nameFontSize,
            teamFontSize: PosterState.teamFontSize,
            categoryFontSize: PosterState.categoryFontSize,
            badgeStyle: PosterState.badgeStyle,
            cardStyle: PosterState.cardStyle,
            textColorMode: PosterState.textColorMode,
            showTextShadow: PosterState.showTextShadow,
            bgDimOpacity: PosterState.bgDimOpacity,
            showFestivalHeader: PosterState.showFestivalHeader,
            showProgrammeHeader: PosterState.showProgrammeHeader,
            showTeamNames: PosterState.showTeamNames,
            showChestNumbers: PosterState.showChestNumbers,
            showScores: PosterState.showScores,
            showGrades: PosterState.showGrades,
            showMedals: PosterState.showMedals,
            showResultNumber: PosterState.showResultNumber
        };
    }

    function generateCanvasThumbnail() {
        try {
            if (!canvas) return null;
            const offCanvas = document.createElement('canvas');
            const thumbW = 240;
            const thumbH = Math.round(thumbW * (canvas.height / canvas.width));
            offCanvas.width = thumbW;
            offCanvas.height = thumbH;
            const octx = offCanvas.getContext('2d');
            octx.drawImage(canvas, 0, 0, thumbW, thumbH);
            return offCanvas.toDataURL('image/jpeg', 0.85);
        } catch (err) {
            console.warn('Could not generate canvas thumbnail:', err);
            return null;
        }
    }

    function openSaveTemplateModal() {
        const modal = document.getElementById('saveTemplateModal');
        const input = document.getElementById('inputTemplateName');
        const pillsList = document.getElementById('saveTemplatePillsList');

        const defaultName = PosterState.selectedProgram
            ? `${PosterState.selectedProgram.name || 'Programme'} Design`
            : `ART ALIVE Design ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

        if (input) {
            input.value = defaultName;
        }

        if (pillsList) {
            pillsList.innerHTML = '';

            // Background pill
            const bgName = PosterState.templateType === 'custom'
                ? (PosterState.templateName || 'Custom Background')
                : (PosterState.presetId === 'maroon_gold' ? 'Royal Burgundy' : 'Studio Background');
            const bgPill = document.createElement('span');
            bgPill.className = 'bundle-pill bundle-pill--bg';
            bgPill.innerHTML = `<i class="fas fa-image"></i> ${escapeHtml(bgName)}`;
            pillsList.appendChild(bgPill);

            // Font pill
            let fontName = PosterState.selectedFont || 'Cinzel (Default)';
            const activeCustomFont = (PosterState.customFonts || []).find(f => f.family === PosterState.selectedFont);
            if (activeCustomFont) fontName = `${activeCustomFont.name} (Uploaded)`;
            const fontPill = document.createElement('span');
            fontPill.className = 'bundle-pill bundle-pill--font';
            fontPill.innerHTML = `<i class="fas fa-font"></i> Font: ${escapeHtml(fontName)}`;
            pillsList.appendChild(fontPill);

            // PNG Graphic pill
            if (PosterState.customPng && PosterState.customPng.image && PosterState.customPng.dataUrl) {
                const pngPill = document.createElement('span');
                pngPill.className = 'bundle-pill bundle-pill--png';
                pngPill.innerHTML = `<i class="fas fa-stamp"></i> PNG: ${escapeHtml(PosterState.customPng.name || 'Overlay')}`;
                pillsList.appendChild(pngPill);
            }

            // Layout & style pill
            const stylePill = document.createElement('span');
            stylePill.className = 'bundle-pill bundle-pill--style';
            const layoutName = (PosterState.layout || 'result_split').replace(/_/g, ' ');
            stylePill.innerHTML = `<i class="fas fa-sliders-h"></i> ${escapeHtml(layoutName.toUpperCase())}`;
            pillsList.appendChild(stylePill);
        }

        if (modal) {
            modal.style.display = 'flex';
            setTimeout(() => {
                if (input) {
                    input.focus();
                    input.select();
                }
            }, 60);
        }
    }

    function closeSaveTemplateModal() {
        const modal = document.getElementById('saveTemplateModal');
        if (modal) modal.style.display = 'none';
    }

    function confirmSaveTemplate() {
        const input = document.getElementById('inputTemplateName');
        const defaultName = PosterState.selectedProgram
            ? `${PosterState.selectedProgram.name || 'Programme'} Design`
            : `ART ALIVE Design ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
        const nameVal = input ? input.value.trim() : '';
        const tplName = (nameVal || defaultName);

        // Identify active font bundle
        let fontBundle = {
            family: PosterState.selectedFont || 'default',
            name: PosterState.selectedFont || 'Default',
            isCustom: false,
            dataUrl: null
        };
        const activeCustomFont = (PosterState.customFonts || []).find(f => f.family === PosterState.selectedFont);
        if (activeCustomFont) {
            fontBundle = {
                family: activeCustomFont.family,
                name: activeCustomFont.name,
                isCustom: true,
                dataUrl: activeCustomFont.dataUrl
            };
        }

        // Identify active PNG overlay bundle
        const hasPng = Boolean(PosterState.customPng && PosterState.customPng.image && PosterState.customPng.dataUrl);
        const pngBundle = hasPng ? {
            hasPng: true,
            name: PosterState.customPng.name || 'overlay.png',
            dataUrl: PosterState.customPng.dataUrl,
            position: PosterState.customPng.position || 'top_right',
            size: PosterState.customPng.size || 140,
            opacity: PosterState.customPng.opacity ?? 1.0,
            visible: PosterState.customPng.visible !== false,
            offsetX: PosterState.customPng.offsetX || 0,
            offsetY: PosterState.customPng.offsetY || 0
        } : null;

        let bgSrc = null;
        if (PosterState.templateType === 'custom' && PosterState.templateImage) {
            bgSrc = PosterState.templateImage.src;
        }

        const thumb = generateCanvasThumbnail();
        const tplId = 'bundle_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5);

        const bundle = {
            id: tplId,
            name: tplName,
            thumb: thumb || bgSrc,
            src: bgSrc,
            w: PosterState.width,
            h: PosterState.height,
            bgType: PosterState.templateType,
            presetId: PosterState.presetId,
            font: fontBundle,
            png: pngBundle,
            styling: getStylingSnapshot(),
            createdAt: Date.now()
        };

        if (!PosterState.customTemplates) PosterState.customTemplates = [];
        PosterState.customTemplates.unshift(bundle);
        PosterState.activeCustomTemplateId = tplId;

        persistTemplatesToStorage();
        closeSaveTemplateModal();
        renderTemplatesRail();
        showToast(`Saved template "${tplName}" to Gallery!`, 'success');
    }

    function saveCurrentAsTemplate() {
        openSaveTemplateModal();
    }

    async function applyTemplateBundle(tpl, silent = false) {
        if (!tpl) return;
        PosterState.activeCustomTemplateId = tpl.id;

        // 1. Restore Custom Font
        if (tpl.font) {
            if (tpl.font.isCustom && tpl.font.dataUrl) {
                await ensureFontRegistered(tpl.font);
            }
            PosterState.selectedFont = tpl.font.family || 'default';
            updateFontFamilyDropdown();
        }

        // 2. Restore PNG Graphic Overlay
        let pngPromise = Promise.resolve();
        if (tpl.png && tpl.png.hasPng && tpl.png.dataUrl) {
            pngPromise = new Promise((resolve) => {
                const pImg = new Image();
                pImg.onload = () => {
                    PosterState.customPng = {
                        image: pImg,
                        dataUrl: tpl.png.dataUrl,
                        name: tpl.png.name || 'overlay.png',
                        position: tpl.png.position || 'top_right',
                        size: tpl.png.size || 140,
                        opacity: tpl.png.opacity ?? 1.0,
                        visible: tpl.png.visible !== false,
                        offsetX: tpl.png.offsetX || 0,
                        offsetY: tpl.png.offsetY || 0
                    };
                    updatePngOverlayUI();
                    resolve();
                };
                pImg.onerror = () => resolve();
                pImg.src = tpl.png.dataUrl;
            });
        } else {
            removePngOverlay();
        }

        // 3. Restore Styling Parameters
        if (tpl.styling) {
            const s = tpl.styling;
            if (s.layout) PosterState.layout = s.layout;
            if (s.offsetY !== undefined) PosterState.offsetY = s.offsetY;
            if (s.offsetX !== undefined) PosterState.offsetX = s.offsetX;
            PosterState.resultNumOffsetX = s.resultNumOffsetX || 0;
            PosterState.resultNumOffsetY = s.resultNumOffsetY || 0;
            PosterState.winnersOffsetX = s.winnersOffsetX || 0;
            PosterState.winnersOffsetY = s.winnersOffsetY || 0;
            if (s.scale !== undefined) PosterState.scale = s.scale;
            if (s.columnGap !== undefined) PosterState.columnGap = s.columnGap;
            if (s.itemSpacing !== undefined) PosterState.itemSpacing = s.itemSpacing;
            if (s.titleFontSize !== undefined) PosterState.titleFontSize = s.titleFontSize;
            if (s.resultNumberFontSize !== undefined) PosterState.resultNumberFontSize = s.resultNumberFontSize;
            if (s.nameFontSize !== undefined) PosterState.nameFontSize = s.nameFontSize;
            if (s.teamFontSize !== undefined) PosterState.teamFontSize = s.teamFontSize;
            if (s.categoryFontSize !== undefined) PosterState.categoryFontSize = s.categoryFontSize;
            if (s.badgeStyle) PosterState.badgeStyle = s.badgeStyle;
            if (s.cardStyle) PosterState.cardStyle = s.cardStyle;
            if (s.textColorMode) PosterState.textColorMode = s.textColorMode;
            if (s.showTextShadow !== undefined) PosterState.showTextShadow = s.showTextShadow;
            if (s.bgDimOpacity !== undefined) PosterState.bgDimOpacity = s.bgDimOpacity;
            if (s.showFestivalHeader !== undefined) PosterState.showFestivalHeader = s.showFestivalHeader;
            if (s.showProgrammeHeader !== undefined) PosterState.showProgrammeHeader = s.showProgrammeHeader;
            if (s.showTeamNames !== undefined) PosterState.showTeamNames = s.showTeamNames;
            if (s.showChestNumbers !== undefined) PosterState.showChestNumbers = s.showChestNumbers;
            if (s.showScores !== undefined) PosterState.showScores = s.showScores;
            if (s.showGrades !== undefined) PosterState.showGrades = s.showGrades;
            if (s.showMedals !== undefined) PosterState.showMedals = s.showMedals;
            if (s.showResultNumber !== undefined) PosterState.showResultNumber = s.showResultNumber;

            syncStylingUI();
        }

        // 4. Restore Background Template
        let bgPromise = Promise.resolve();
        if (tpl.bgType === 'preset' && tpl.presetId) {
            selectPresetTemplate(tpl.presetId);
        } else if (tpl.src) {
            bgPromise = new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    PosterState.templateImage = img;
                    PosterState.templateName = tpl.name;
                    PosterState.templateType = 'custom';
                    PosterState.presetId = null;
                    PosterState.width = tpl.w || Math.max(1080, img.naturalWidth);
                    PosterState.height = tpl.h || Math.round(PosterState.width * (img.naturalHeight / img.naturalWidth));
                    updateTemplateUIPreview(tpl.name, PosterState.width, PosterState.height, tpl.src);
                    resolve();
                };
                img.onerror = () => resolve();
                img.src = tpl.src;
            });
        }

        await Promise.all([pngPromise, bgPromise]);
        renderTemplatesRail();
        renderCanvas();

        if (!silent) {
            showToast(`Applied template "${tpl.name}"!`, 'success');
        }
    }

    function syncStylingUI() {
        document.querySelectorAll('.layout-choice-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-layout') === PosterState.layout);
        });

        const selText = document.getElementById('selTextColor');
        if (selText) selText.value = PosterState.textColorMode;
        document.querySelectorAll('#textColorSwatches .color-swatch-chip').forEach(s => {
            s.classList.toggle('active', s.getAttribute('data-value') === PosterState.textColorMode);
        });

        const selBadge = document.getElementById('selBadgeStyle');
        if (selBadge) selBadge.value = PosterState.badgeStyle;
        document.querySelectorAll('#badgeStyleChips .style-choice-chip').forEach(c => {
            c.classList.toggle('active', c.getAttribute('data-value') === PosterState.badgeStyle);
        });

        const selCard = document.getElementById('selCardStyle');
        if (selCard) selCard.value = PosterState.cardStyle;
        document.querySelectorAll('#cardStyleChips .style-choice-chip').forEach(c => {
            c.classList.toggle('active', c.getAttribute('data-value') === PosterState.cardStyle);
        });

        if (rangeOffsetY && valOffsetY) { rangeOffsetY.value = PosterState.offsetY; valOffsetY.textContent = `${PosterState.offsetY}px`; }
        if (rangeOffsetX && valOffsetX) { rangeOffsetX.value = PosterState.offsetX; valOffsetX.textContent = `${PosterState.offsetX}px`; }
        if (rangeScale && valScale) { rangeScale.value = PosterState.scale; valScale.textContent = `${PosterState.scale}%`; }
        if (rangeColumnGap && valColumnGap) { rangeColumnGap.value = PosterState.columnGap; valColumnGap.textContent = `${PosterState.columnGap}px`; }
        if (rangeSpacing && valSpacing) { rangeSpacing.value = PosterState.itemSpacing; valSpacing.textContent = `${PosterState.itemSpacing}px`; }
        if (rangeTitleFontSize && valTitleFontSize) { rangeTitleFontSize.value = PosterState.titleFontSize; valTitleFontSize.textContent = `${PosterState.titleFontSize}px`; }
        if (rangeResultNumSize && valResultNumSize) { rangeResultNumSize.value = PosterState.resultNumberFontSize; valResultNumSize.textContent = `${PosterState.resultNumberFontSize}px`; }
        if (rangeNameFontSize && valNameFontSize) { rangeNameFontSize.value = PosterState.nameFontSize; valNameFontSize.textContent = `${PosterState.nameFontSize}px`; }
        if (rangeTeamFontSize && valTeamFontSize) { rangeTeamFontSize.value = PosterState.teamFontSize; valTeamFontSize.textContent = `${PosterState.teamFontSize}px`; }
        if (rangeBgDim && valBgDim) { rangeBgDim.value = PosterState.bgDimOpacity; valBgDim.textContent = `${Math.round(PosterState.bgDimOpacity * 100)}%`; }

        const chkRes = document.getElementById('chkShowResultNum'); if (chkRes) chkRes.checked = PosterState.showResultNumber;
        const chkProg = document.getElementById('chkProgrammeHeader'); if (chkProg) chkProg.checked = PosterState.showProgrammeHeader;
        const chkTeam = document.getElementById('chkTeamNames'); if (chkTeam) chkTeam.checked = PosterState.showTeamNames;
        const chkMed = document.getElementById('chkMedals'); if (chkMed) chkMed.checked = PosterState.showMedals;
        const chkSha = document.getElementById('chkTextShadow'); if (chkSha) chkSha.checked = PosterState.showTextShadow;
        const chkChest = document.getElementById('chkChestNumbers'); if (chkChest) chkChest.checked = PosterState.showChestNumbers;
        const chkScores = document.getElementById('chkScores'); if (chkScores) chkScores.checked = PosterState.showScores;
        const chkGrades = document.getElementById('chkGrades'); if (chkGrades) chkGrades.checked = PosterState.showGrades;
        const chkFest = document.getElementById('chkFestivalHeader'); if (chkFest) chkFest.checked = PosterState.showFestivalHeader;
    }

    async function selectTemplateById(tplId) {
        const tpl = (PosterState.customTemplates || []).find(t => t.id === tplId);
        if (!tpl) return;
        await applyTemplateBundle(tpl);
    }

    function deleteCustomTemplate(tplId) {
        if (!PosterState.customTemplates) return;
        const idx = PosterState.customTemplates.findIndex(t => t.id === tplId);
        if (idx === -1) return;

        const removed = PosterState.customTemplates.splice(idx, 1)[0];
        persistTemplatesToStorage();

        if (PosterState.activeCustomTemplateId === tplId) {
            if (PosterState.customTemplates.length > 0) {
                selectTemplateById(PosterState.customTemplates[0].id);
            } else {
                clearTemplate();
            }
        } else {
            renderTemplatesRail();
        }
        showToast(`Removed "${removed.name}" from gallery`, 'info');
    }

    function persistTemplatesToStorage() {
        try {
            const customTemplates = PosterState.customTemplates || [];
            const toSave = customTemplates.slice(0, 15).map(t => ({
                id: t.id,
                name: t.name,
                thumb: t.thumb,
                src: t.src,
                w: t.w,
                h: t.h,
                bgType: t.bgType,
                presetId: t.presetId,
                font: t.font,
                png: t.png,
                styling: t.styling,
                createdAt: t.createdAt
            }));
            localStorage.setItem('arts_alive_poster_saved_templates', JSON.stringify(toSave));
        } catch (err) {
            console.warn('LocalStorage save error:', err);
        }
    }

    function loadTemplatesFromStorage() {
        try {
            const raw = localStorage.getItem('arts_alive_poster_saved_templates');
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                PosterState.customTemplates = parsed;
                parsed.forEach(t => {
                    if (t.font && t.font.isCustom && t.font.dataUrl) {
                        ensureFontRegistered(t.font);
                    }
                });
            }
        } catch (err) {
            console.warn('LocalStorage load error:', err);
        }
    }

    function renderTemplatesRail() {
        const listEl = document.getElementById('templatesRailList');
        const countEl = document.getElementById('railTemplateCount');
        const toolbarCountEl = document.getElementById('toolbarTemplateCount');

        const customTemplates = PosterState.customTemplates || [];
        const count = customTemplates.length;

        if (countEl) countEl.textContent = count;
        if (toolbarCountEl) toolbarCountEl.textContent = count;

        if (!listEl) return;
        listEl.innerHTML = '';

        if (customTemplates.length === 0) {
            listEl.innerHTML = `
                <div class="templates-rail__empty-card" onclick="document.getElementById('railTemplateFileInput').click()" title="Click to browse or drop images here">
                    <i class="fas fa-cloud-upload-alt text-amber" style="font-size: 26px; margin-bottom: 8px;"></i>
                    <div style="font-weight: 800; font-size: 12px; color: #ffffff; margin-bottom: 4px;">Click to Add Templates</div>
                    <div style="font-size: 11px; color: rgba(255,255,255,0.5); line-height: 1.4;">
                        Select background images or save your customized design
                    </div>
                </div>
            `;
            return;
        }

        const secTitle = document.createElement('div');
        secTitle.className = 'templates-rail__section-title';
        secTitle.innerHTML = `<span>Saved Templates</span> <span class="badge badge-amber font-mono fs-9">${count}</span>`;
        listEl.appendChild(secTitle);

        customTemplates.forEach(tpl => {
            const card = document.createElement('div');
            const isActive = (tpl.id === PosterState.activeCustomTemplateId);
            card.className = `template-rail-card ${isActive ? 'active' : ''}`;
            card.onclick = () => selectTemplateById(tpl.id);

            const thumbSrc = tpl.thumb || tpl.src || '';
            const fontName = tpl.font ? (tpl.font.name || tpl.font.family || '') : '';
            const hasPng = Boolean(tpl.png && tpl.png.hasPng);
            const isFullBundle = Boolean(tpl.font || tpl.png || tpl.styling);

            let tagsHtml = '';
            if (isFullBundle) {
                tagsHtml += `<span class="rail-tag rail-tag--bundle"><i class="fas fa-layer-group"></i> Design</span>`;
            }
            if (fontName && fontName !== 'default' && fontName !== 'Default') {
                tagsHtml += `<span class="rail-tag rail-tag--font" title="Font: ${escapeHtml(fontName)}"><i class="fas fa-font"></i> ${escapeHtml(fontName.length > 9 ? fontName.slice(0, 9) + '…' : fontName)}</span>`;
            }
            if (hasPng) {
                tagsHtml += `<span class="rail-tag rail-tag--png" title="PNG Overlay Graphic"><i class="fas fa-stamp"></i> PNG</span>`;
            }

            card.innerHTML = `
                <div class="template-rail-card__thumb-wrap">
                    ${thumbSrc ? `<img src="${thumbSrc}" alt="${escapeHtml(tpl.name)}" class="template-rail-card__thumb">` : `<div style="color:var(--amber); font-size:24px;"><i class="fas fa-image"></i></div>`}
                    <span class="template-rail-card__badge-active"><i class="fas fa-check mr-1"></i>Active</span>
                    <button type="button" class="template-rail-card__delete" title="Remove from gallery" onclick="event.stopPropagation(); window.PosterStudio.deleteCustomTemplate('${tpl.id}')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="template-rail-card__info">
                    <div class="template-rail-card__name" title="${escapeHtml(tpl.name)}">${escapeHtml(tpl.name)}</div>
                    <div class="template-rail-card__meta">
                        <span>${tpl.w || 1080} × ${tpl.h || 1350} px</span>
                        <span class="badge badge-amber font-mono fs-9">${tpl.bgType === 'preset' ? 'Preset' : 'Custom'}</span>
                    </div>
                    ${tagsHtml ? `<div class="template-rail-card__tags">${tagsHtml}</div>` : ''}
                </div>
            `;
            listEl.appendChild(card);
        });
    }

    function toggleTemplatesRail() {
        const main = document.querySelector('.poster-studio-main');
        if (!main) return;
        main.classList.toggle('templates-rail-closed');
        const isClosed = main.classList.contains('templates-rail-closed');
        const btn = document.getElementById('btnToggleTemplatesRail');
        if (btn) btn.classList.toggle('active', !isClosed);
    }

    function useSampleTemplate() {
        const img = new Image();
        img.onload = () => {
            PosterState.templateImage = img;
            PosterState.templateName = 'Reference Poster Template';
            PosterState.templateType = 'custom';
            PosterState.activeCustomTemplateId = null;
            PosterState.width = img.naturalWidth;
            PosterState.height = img.naturalHeight;

            updateTemplateUIPreview('Reference Poster Template', img.naturalWidth, img.naturalHeight, img.src);
            renderTemplatesRail();
            renderCanvas();
            showToast('Loaded Reference Poster Template!', 'success');
        };
        img.src = 'sample_template.jpg';
    }

    function updateTemplateUIPreview(name, w, h, src) {
        const activeContainer = document.getElementById('templateActivePreview');
        const dropzonePrompt = document.getElementById('templateDropzonePrompt');
        const thumb = document.getElementById('templatePreviewThumb');
        const nameEl = document.getElementById('templatePreviewName');
        const metaEl = document.getElementById('templatePreviewMeta');

        if (activeContainer) activeContainer.style.display = 'flex';
        if (dropzonePrompt) dropzonePrompt.style.display = 'none';
        if (thumb) thumb.src = src;
        if (nameEl) nameEl.textContent = name;
        if (metaEl) metaEl.textContent = `${w} × ${h} px • Custom`;

        document.querySelectorAll('.preset-chip').forEach(c => c.classList.remove('active'));
    }

    function clearTemplate() {
        PosterState.templateImage = null;
        PosterState.templateName = 'ART ALIVE Royal Burgundy & Gold';
        PosterState.templateType = 'preset';
        PosterState.presetId = 'maroon_gold';
        PosterState.activeCustomTemplateId = null;
        PosterState.width = 1080;
        PosterState.height = 1350;

        const activeContainer = document.getElementById('templateActivePreview');
        const dropzonePrompt = document.getElementById('templateDropzonePrompt');
        if (activeContainer) activeContainer.style.display = 'none';
        if (dropzonePrompt) dropzonePrompt.style.display = 'block';
        if (templateFileInput) templateFileInput.value = '';

        selectPresetTemplate('maroon_gold');
        renderTemplatesRail();
        showToast('Template cleared. Switched to Default Royal Theme.', 'info');
    }

    function selectPresetTemplate(presetId) {
        PosterState.templateImage = null;
        PosterState.templateType = 'preset';
        PosterState.presetId = presetId;
        PosterState.activeCustomTemplateId = null;
        PosterState.width = 1080;
        PosterState.height = 1350;

        const presetNames = {
            maroon_gold: 'Royal Burgundy & Gold',
            terracotta: 'Sunset Terracotta & Amber',
            emerald_slate: 'Midnight Emerald Royale',
            ivory_classic: 'Parchment & Crimson Ivory'
        };
        PosterState.templateName = presetNames[presetId] || 'Festival Preset';

        if (presetId === 'ivory_classic') {
            PosterState.textColorMode = 'dark';
            const selText = document.getElementById('selTextColor');
            if (selText) selText.value = 'dark';
            document.querySelectorAll('#textColorSwatches .color-swatch-chip').forEach(s => {
                s.classList.toggle('active', s.getAttribute('data-value') === 'dark');
            });
        } else if (PosterState.textColorMode === 'dark') {
            PosterState.textColorMode = 'white';
            const selText = document.getElementById('selTextColor');
            if (selText) selText.value = 'white';
            document.querySelectorAll('#textColorSwatches .color-swatch-chip').forEach(s => {
                s.classList.toggle('active', s.getAttribute('data-value') === 'white');
            });
        }

        document.querySelectorAll('.preset-chip').forEach(c => {
            c.classList.toggle('active', c.getAttribute('data-preset') === presetId);
        });

        const activeContainer = document.getElementById('templateActivePreview');
        const dropzonePrompt = document.getElementById('templateDropzonePrompt');
        if (activeContainer) activeContainer.style.display = 'none';
        if (dropzonePrompt) dropzonePrompt.style.display = 'block';

        renderTemplatesRail();
        renderCanvas();
    }

    // ── High-DPI Canvas Rendering Engine ───────────────────────────────────────
    function renderCanvas() {
        if (!canvas || !ctx) return;

        canvas.width = PosterState.width;
        canvas.height = PosterState.height;

        const dimPill = document.getElementById('canvasDimensionBadge');
        if (dimPill) {
            dimPill.textContent = `${PosterState.width} × ${PosterState.height} px`;
        }

        // Layer 1: Background Template (Custom Uploaded or Preset)
        drawBackground();

        // Layer 1.5: Transparent PNG Graphic / Logo Overlay (if loaded)
        drawCustomPngOverlay();

        // Layer 2: Festival Header (Optional)
        let currentY = 70;
        if (PosterState.showFestivalHeader) {
            currentY = drawFestivalHeader(currentY);
        }

        // Layer 3: Main Winners Content Area
        if (PosterState.winners && PosterState.winners.length > 0) {
            drawWinnersSection(currentY);
        } else {
            drawEmptyStatePlaceholder(currentY);
        }

        // Layer 4: Update Photoshop Transform Bounding Box & Handles
        updateTransformOverlay();
    }

    // ── Canvas Layer 1: Background Drawing ─────────────────────────────────────
    function drawBackground() {
        const w = canvas.width;
        const h = canvas.height;

        if (PosterState.templateType === 'custom' && PosterState.templateImage) {
            ctx.drawImage(PosterState.templateImage, 0, 0, w, h);
        } else {
            drawPresetBackground(PosterState.presetId, w, h);
        }

        if (PosterState.bgDimOpacity > 0) {
            ctx.fillStyle = `rgba(0, 0, 0, ${PosterState.bgDimOpacity})`;
            ctx.fillRect(0, 0, w, h);
        }
    }

    function drawPresetBackground(presetId, w, h) {
        ctx.save();
        if (presetId === 'terracotta') {
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, '#2e0f05');
            grad.addColorStop(0.4, '#5c1d06');
            grad.addColorStop(0.8, '#832808');
            grad.addColorStop(1, '#220802');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
            ctx.lineWidth = 3;
            ctx.strokeRect(36, 36, w - 72, h - 72);

        } else if (presetId === 'emerald_slate') {
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, '#021e17');
            grad.addColorStop(0.5, '#064e3b');
            grad.addColorStop(1, '#021812');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            ctx.strokeStyle = 'rgba(16, 185, 129, 0.4)';
            ctx.lineWidth = 3;
            ctx.strokeRect(36, 36, w - 72, h - 72);

        } else if (presetId === 'ivory_classic') {
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, '#faf8f5');
            grad.addColorStop(0.5, '#f4ece2');
            grad.addColorStop(1, '#ebe0d1');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            ctx.strokeStyle = '#EE2524';
            ctx.lineWidth = 4;
            ctx.strokeRect(36, 36, w - 72, h - 72);

        } else {
            // Default: maroon_gold
            const grad = ctx.createLinearGradient(0, 0, 0, h);
            grad.addColorStop(0, '#1c0310');
            grad.addColorStop(0.35, '#3b0620');
            grad.addColorStop(0.7, '#4e0a2b');
            grad.addColorStop(1, '#1a020f');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            const rad = ctx.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, w * 0.7);
            rad.addColorStop(0, 'rgba(250, 204, 21, 0.12)');
            rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = rad;
            ctx.fillRect(0, 0, w, h);

            ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
            ctx.lineWidth = 3;
            ctx.strokeRect(36, 36, w - 72, h - 72);
        }
        ctx.restore();
    }

    // ── Safe Canvas Letter Spacing & Card Helpers ──────────────────────────────
    function setLetterSpacing(c, val) {
        if (c && 'letterSpacing' in c) {
            try { c.letterSpacing = val; } catch (e) {}
        }
    }

    function drawWinnerRowCard(c, x, y, w, h, style, rank) {
        c.save();
        if (style === 'glass_dark') {
            c.fillStyle = 'rgba(20, 8, 12, 0.55)';
            roundRect(c, x, y, w, h, 8);
            c.fill();
            c.strokeStyle = 'rgba(255, 255, 255, 0.12)';
            c.lineWidth = 1;
            roundRect(c, x, y, w, h, 8);
            c.stroke();
        } else if (style === 'glass_light') {
            c.fillStyle = 'rgba(255, 255, 255, 0.14)';
            roundRect(c, x, y, w, h, 8);
            c.fill();
            c.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            c.lineWidth = 1;
            roundRect(c, x, y, w, h, 8);
            c.stroke();
        } else if (style === 'gold_border') {
            c.fillStyle = 'rgba(15, 6, 9, 0.65)';
            roundRect(c, x, y, w, h, 8);
            c.fill();
            c.strokeStyle = rank === 1 ? '#f59e0b' : (rank === 2 ? '#94a3b8' : '#d97706');
            c.lineWidth = 1.5;
            roundRect(c, x, y, w, h, 8);
            c.stroke();
        } else if (style === 'solid_dark') {
            c.fillStyle = '#1c0910';
            roundRect(c, x, y, w, h, 8);
            c.fill();
        }
        c.restore();
    }

    // ── Canvas Layer 2: Festival Header (Optional) ─────────────────────────────
    function drawFestivalHeader(startY) {
        const w = canvas.width;
        let y = startY;

        if (PosterState.showFestivalLogo && PosterState.brandLogoImg) {
            const logoH = 64;
            const logoW = (PosterState.brandLogoImg.naturalWidth / PosterState.brandLogoImg.naturalHeight) * logoH;
            ctx.drawImage(PosterState.brandLogoImg, (w - logoW) / 2, y, logoW, logoH);
            y += logoH + 14;
        }

        ctx.save();
        ctx.textAlign = 'center';
        ctx.fillStyle = getThemeTextColor();
        ctx.font = getCanvasFont('800', 22);
        setLetterSpacing(ctx, '4px');
        ctx.fillText('ART ALIVE 2026', w / 2, y);
        y += 18;

        ctx.font = getCanvasFont('600', 11);
        ctx.fillStyle = (PosterState.textColorMode === 'dark') ? 'rgba(36, 14, 20, 0.7)' : 'rgba(255, 255, 255, 0.7)';
        setLetterSpacing(ctx, '2px');
        ctx.fillText('SENSE > SENSATION • ARTS & CULTURAL FESTIVAL', w / 2, y);
        y += 20;

        ctx.restore();
        return y + 24;
    }

    // ── Canvas Layer 3: Winners & Result Number Section ────────────────────────
    function drawWinnersSection(currentY) {
        const w = canvas.width;
        const h = canvas.height;
        const winners = PosterState.winners;

        const scaleFactor = (PosterState.scale / 100);
        const yOffset = PosterState.offsetY;
        const xOffset = PosterState.offsetX;

        ctx.save();
        ctx.translate(xOffset, yOffset);

        // Calculate vertical anchor
        const baseY = (h * 0.38) + (currentY > 70 ? (currentY - 70) : 0);

        if (PosterState.layout === 'result_split') {
            // Reference Style: Result Number on Left + Category, Title & 123 List on Right
            drawResultSplitLayout(winners, baseY, w, scaleFactor);
        } else if (PosterState.layout === 'vertical_list' || PosterState.layout === 'vertical') {
            // Centered Vertical List with Result Number
            drawVerticalListLayout(winners, baseY, w, scaleFactor);
        } else {
            // Podium Style
            drawPodiumLayout(winners, baseY, w, scaleFactor);
        }

        ctx.restore();
    }

    // ── 1. Result + List Layout (Reference Poster Style!) ──────────────────────
    function drawResultSplitLayout(winners, startY, canvasW, scale) {
        const prog = PosterState.selectedProgram;
        const resultNum = PosterState.resultNumber || '051';
        const categoryText = (PosterState.customCategory || (prog ? (prog.section ? `${prog.section.toUpperCase()} SECTION` : 'CATEGORY A') : 'CATEGORY A')).toUpperCase();
        const titleText = (PosterState.customTitle || (prog ? (prog.name || 'Competition Title') : 'Competition Title'));

        const textColor = getThemeTextColor();
        const hasResultNum = PosterState.showResultNumber;
        const winnersScale = (PosterState.scale || 100) / 100;

        // Base layout anchor (reference layout dimensions)
        const nominalLeftW = 150;
        const nominalGap = PosterState.columnGap || 36;
        const nominalRightW = 560;
        const nominalTotalW = nominalLeftW + nominalGap + nominalRightW;
        const baseStartX = (canvasW - nominalTotalW) / 2;

        const baseLeftX = baseStartX;
        const baseRightX = baseStartX + nominalLeftW + nominalGap;

        // 100% Independent layer positions
        const leftX = baseLeftX + (PosterState.resultNumOffsetX || 0);
        const rightX = baseRightX + (PosterState.winnersOffsetX || 0);
        const winTopY = startY + (PosterState.winnersOffsetY || 0);
        const resTopY = startY + (PosterState.resultNumOffsetY || 0);

        let curY = winTopY;
        const headerTopY = curY;
        const rightColW = Math.min(620 * winnersScale, canvasW - 120);

        // ── Step A: Category & Competition Name (Above the winners list) ──
        if (PosterState.showProgrammeHeader) {
            ctx.save();
            ctx.textAlign = 'left';

            // Category / Section
            const catSize = Math.round(PosterState.categoryFontSize * winnersScale);
            ctx.font = getCanvasFont('700', catSize);
            ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.95)' : textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 8;
            }
            setLetterSpacing(ctx, '1.5px');
            ctx.fillText(categoryText, rightX, curY);
            curY += catSize + (8 * winnersScale);

            // Competition Title
            const titleSize = Math.round(PosterState.titleFontSize * winnersScale);
            ctx.font = getCanvasFont('900', titleSize);
            ctx.fillStyle = textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
                ctx.shadowBlur = 12;
            }
            setLetterSpacing(ctx, '0px');

            wrapCanvasText(ctx, titleText, rightX, curY + (titleSize * 0.82), rightColW, titleSize + 6);
            const lines = getWrappedLines(ctx, titleText, rightColW);
            curY += (lines.length * (titleSize + 6)) + (18 * winnersScale);

            ctx.restore();
        }

        const listStartY = curY;

        // ── Step B: Left Column (Result Number - Independent Drag & Resize) ──
        if (hasResultNum) {
            ctx.save();
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';

            // Result Number has its own font size independent of winnersScale
            const numSize = PosterState.resultNumberFontSize || 68;
            const labelSize = Math.max(14, Math.round(numSize * 0.32));
            const gapBetween = Math.max(4, Math.round(numSize * 0.08));

            // "Result" Label
            ctx.font = getCanvasFont('600', labelSize);
            ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.95)' : textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 8;
            }
            ctx.fillText('Result', leftX, resTopY);

            // Huge Result Number e.g. "051"
            const numberY = resTopY + labelSize + gapBetween;
            ctx.font = getResultNumberFont(numSize);
            ctx.fillStyle = textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
                ctx.shadowBlur = 14;
            }
            setLetterSpacing(ctx, '-2px');
            ctx.fillText(resultNum, leftX, numberY);

            const numW = ctx.measureText(resultNum).width;
            ctx.font = getCanvasFont('600', labelSize);
            const labelW = ctx.measureText('Result').width;
            const blockW = Math.max(numW, labelW, 80);
            const blockH = labelSize + gapBetween + numSize;

            PosterState.elementBounds.result_number = {
                x: leftX - 10 + PosterState.offsetX,
                y: resTopY - 6 + PosterState.offsetY,
                w: blockW + 20,
                h: blockH + 14
            };

            ctx.restore();
        } else {
            PosterState.elementBounds.result_number = null;
        }

        // ── Step C: Right Column (1, 2, 3 List - Independent Drag & Resize) ──
        let winnerRowY = listStartY + (4 * winnersScale);
        const itemSpacing = PosterState.itemSpacing * winnersScale;
        const badgeR = 17 * winnersScale;

        winners.slice(0, 3).forEach((win, idx) => {
            const rank = win.rank || (idx + 1);

            ctx.save();

            // Row Card Background (Optional style)
            if (PosterState.cardStyle !== 'transparent') {
                const nameSize = Math.round(PosterState.nameFontSize * winnersScale);
                const teamSize = Math.round(PosterState.teamFontSize * winnersScale);
                const cardH = nameSize + teamSize + (14 * winnersScale);
                drawWinnerRowCard(ctx, rightX - (8 * winnersScale), winnerRowY - (4 * winnersScale), rightColW + (16 * winnersScale), cardH, PosterState.cardStyle, rank);
            }

            // Circled Badge ① ② ③ (Optional toggle)
            let textStartX = rightX;
            if (PosterState.showMedals) {
                const badgeCenterX = rightX + badgeR;
                const badgeCenterY = winnerRowY + (14 * winnersScale);
                drawCircledNumberBadge(badgeCenterX, badgeCenterY, badgeR, rank);
                textStartX = badgeCenterX + badgeR + (14 * winnersScale);
            }

            const nameSize = Math.round(PosterState.nameFontSize * winnersScale);
            const teamSize = Math.round(PosterState.teamFontSize * winnersScale);

            // Winner Name (Bold, Clear)
            ctx.textAlign = 'left';
            ctx.font = getCanvasFont('800', nameSize);
            ctx.fillStyle = textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 8;
            }
            ctx.fillText(win.name, textStartX, winnerRowY + nameSize);

            // Subtitle Line: Team Name, Chest Number, Score, Grade
            let metaDisplay = '';
            if (PosterState.showTeamNames && win.team) {
                metaDisplay = win.team.toUpperCase() + (PosterState.showChestNumbers && win.chest && win.chest !== '-' ? `  [#${win.chest}]` : '');
            } else if (PosterState.showChestNumbers && win.chest && win.chest !== '-') {
                metaDisplay = `Chest #${win.chest}`;
            }

            if (PosterState.showScores && win.score && win.score !== '-') {
                metaDisplay += (metaDisplay ? '  •  ' : '') + `Score: ${win.score}`;
            }
            if (PosterState.showGrades && win.grade && win.grade !== '-') {
                metaDisplay += (metaDisplay ? '  ' : '') + `[Grade ${win.grade}]`;
            }

            if (metaDisplay) {
                ctx.font = getCanvasFont('700', teamSize);
                ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.88)' : (win.teamColor || '#fbbf24');
                if (PosterState.showTextShadow) {
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
                    ctx.shadowBlur = 5;
                }
                setLetterSpacing(ctx, '0.5px');
                ctx.fillText(metaDisplay, textStartX, winnerRowY + nameSize + teamSize + (4 * winnersScale));
            }

            ctx.restore();

            winnerRowY += nameSize + teamSize + itemSpacing;
        });

        // Bounding box for Winners & Programme Header block
        PosterState.elementBounds.winners_block = {
            x: rightX - (10 * winnersScale) + PosterState.offsetX,
            y: headerTopY - (6 * winnersScale) + PosterState.offsetY,
            w: rightColW + (20 * winnersScale),
            h: Math.max(120 * winnersScale, (winnerRowY - headerTopY) + (10 * winnersScale))
        };
    }

    // ── 2. Centered Vertical List Layout ───────────────────────────────────────
    function drawVerticalListLayout(winners, startY, canvasW, scale) {
        const prog = PosterState.selectedProgram;
        const resultNum = PosterState.resultNumber || '051';
        const categoryText = (PosterState.customCategory || (prog ? (prog.section ? `${prog.section.toUpperCase()} SECTION` : 'CATEGORY A') : 'CATEGORY A')).toUpperCase();
        const titleText = (PosterState.customTitle || (prog ? (prog.name || 'Competition Title') : 'Competition Title'));
        const textColor = getThemeTextColor();

        let y = startY;

        // Centered Header
        if (PosterState.showProgrammeHeader) {
            ctx.save();
            ctx.textAlign = 'center';

            // Result Number Pill at Top
            if (PosterState.showResultNumber) {
                const resPillText = `RESULT: ${resultNum}`;
                const pillFontSize = Math.round(14 * scale);
                ctx.font = getResultNumberFont(pillFontSize);
                const textW = ctx.measureText(resPillText).width + (24 * scale);
                const pillH = 28 * scale;
                ctx.fillStyle = (PosterState.textColorMode === 'dark') ? 'rgba(36, 14, 20, 0.08)' : 'rgba(255, 255, 255, 0.15)';
                roundRect(ctx, (canvasW - textW) / 2, y, textW, pillH, 6);
                ctx.fill();
                ctx.strokeStyle = (PosterState.textColorMode === 'dark') ? 'rgba(36, 14, 20, 0.2)' : 'rgba(255, 255, 255, 0.25)';
                ctx.lineWidth = 1;
                roundRect(ctx, (canvasW - textW) / 2, y, textW, pillH, 6);
                ctx.stroke();

                ctx.fillStyle = textColor;
                ctx.textBaseline = 'middle';
                ctx.fillText(resPillText, canvasW / 2, y + (pillH / 2));
                ctx.textBaseline = 'alphabetic';
                y += pillH + (12 * scale);
            }

            // Category
            const catSize = Math.round(PosterState.categoryFontSize * scale);
            ctx.font = getCanvasFont('700', catSize);
            ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.9)' : textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 8;
            }
            setLetterSpacing(ctx, '1.5px');
            ctx.fillText(categoryText, canvasW / 2, y);
            y += catSize + (8 * scale);

            // Title
            const titleSize = Math.round(PosterState.titleFontSize * scale);
            ctx.font = getCanvasFont('900', titleSize);
            ctx.fillStyle = textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
                ctx.shadowBlur = 12;
            }
            setLetterSpacing(ctx, '0px');
            wrapCanvasText(ctx, titleText, canvasW / 2, y + (titleSize * 0.8), canvasW - 200, titleSize + 6);
            const lines = getWrappedLines(ctx, titleText, canvasW - 200);
            y += (lines.length * (titleSize + 6)) + (20 * scale);

            ctx.restore();
        }

        // Winners List
        const listW = 560 * scale;
        const startX = (canvasW - listW) / 2;
        const itemSpacing = PosterState.itemSpacing * scale;
        const badgeR = 17 * scale;

        winners.slice(0, 3).forEach((win, idx) => {
            const rank = win.rank || (idx + 1);

            ctx.save();

            // Row Card Background (Optional style)
            if (PosterState.cardStyle !== 'transparent') {
                const nameSize = Math.round(PosterState.nameFontSize * scale);
                const teamSize = Math.round(PosterState.teamFontSize * scale);
                const cardH = nameSize + teamSize + (14 * scale);
                drawWinnerRowCard(ctx, startX - (8 * scale), y - (4 * scale), listW + (16 * scale), cardH, PosterState.cardStyle, rank);
            }

            let textStartX = startX;
            if (PosterState.showMedals) {
                const badgeCenterX = startX + badgeR;
                const badgeCenterY = y + (14 * scale);
                drawCircledNumberBadge(badgeCenterX, badgeCenterY, badgeR, rank);
                textStartX = badgeCenterX + badgeR + (14 * scale);
            }

            const nameSize = Math.round(PosterState.nameFontSize * scale);
            const teamSize = Math.round(PosterState.teamFontSize * scale);

            ctx.textAlign = 'left';
            ctx.font = getCanvasFont('800', nameSize);
            ctx.fillStyle = textColor;
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 8;
            }
            ctx.fillText(win.name, textStartX, y + nameSize);

            let metaDisplay = '';
            if (PosterState.showTeamNames && win.team) {
                metaDisplay = win.team.toUpperCase() + (PosterState.showChestNumbers && win.chest && win.chest !== '-' ? `  [#${win.chest}]` : '');
            } else if (PosterState.showChestNumbers && win.chest && win.chest !== '-') {
                metaDisplay = `Chest #${win.chest}`;
            }

            if (PosterState.showScores && win.score && win.score !== '-') {
                metaDisplay += (metaDisplay ? '  •  ' : '') + `Score: ${win.score}`;
            }
            if (PosterState.showGrades && win.grade && win.grade !== '-') {
                metaDisplay += (metaDisplay ? '  ' : '') + `[Grade ${win.grade}]`;
            }

            if (metaDisplay) {
                ctx.font = getCanvasFont('700', teamSize);
                ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.88)' : (win.teamColor || '#fbbf24');
                if (PosterState.showTextShadow) {
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
                    ctx.shadowBlur = 5;
                }
                setLetterSpacing(ctx, '0.5px');
                ctx.fillText(metaDisplay, textStartX, y + nameSize + teamSize + (4 * scale));
            }

            ctx.restore();
            y += nameSize + teamSize + itemSpacing;
        });
    }

    // ── 3. Podium Layout ───────────────────────────────────────────────────────
    function drawPodiumLayout(winners, startY, canvasW, scale) {
        const prog = PosterState.selectedProgram;
        const titleText = (PosterState.customTitle || (prog ? (prog.name || 'Competition Title') : 'Competition Title'));
        const resultNum = PosterState.resultNumber || '051';
        let y = startY;

        // Title at Top
        if (PosterState.showProgrammeHeader) {
            ctx.save();
            ctx.textAlign = 'center';
            if (PosterState.showResultNumber) {
                ctx.font = getResultNumberFont(Math.round(14 * scale));
                ctx.fillStyle = (PosterState.textColorMode === 'dark') ? '#b45309' : '#fbbf24';
                ctx.fillText(`RESULT NO: ${resultNum}`, canvasW / 2, y);
                y += 24 * scale;
            }

            const categoryText = (PosterState.customCategory || (prog ? (prog.section ? `${prog.section.toUpperCase()} SECTION` : 'CATEGORY A') : 'CATEGORY A')).toUpperCase();
            const catSize = Math.round(PosterState.categoryFontSize * scale);
            ctx.font = getCanvasFont('700', catSize);
            ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.9)' : getThemeTextColor();
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 8;
            }
            setLetterSpacing(ctx, '1.5px');
            ctx.fillText(categoryText, canvasW / 2, y);
            y += catSize + (8 * scale);

            const titleSize = Math.round(PosterState.titleFontSize * scale);
            ctx.font = getCanvasFont('900', titleSize);
            ctx.fillStyle = getThemeTextColor();
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
                ctx.shadowBlur = 12;
            }
            setLetterSpacing(ctx, '0px');
            wrapCanvasText(ctx, titleText, canvasW / 2, y + (titleSize * 0.8), canvasW - 200, titleSize + 6);
            const lines = getWrappedLines(ctx, titleText, canvasW - 200);
            y += (lines.length * (titleSize + 6)) + (20 * scale);
            ctx.restore();
        }

        const count = winners.length;
        const spacing = PosterState.columnGap * scale * 0.5;
        const cardW = 280 * scale;
        const cardH = 210 * scale;
        const firstCardW = 310 * scale;
        const firstCardH = 240 * scale;
        const baseY = y + (10 * scale);

        if (count === 1) {
            const w1 = winners[0];
            const leftX = (canvasW - firstCardW) / 2;
            drawSinglePodiumCard(w1, leftX, baseY, firstCardW, firstCardH, w1.rank || 1, scale, true);
        } else if (count === 2) {
            const w1 = winners[0];
            const w2 = winners[1];
            const totalWidth = firstCardW + cardW + spacing;
            const leftX = (canvasW - totalWidth) / 2;
            drawSinglePodiumCard(w1, leftX, baseY - (12 * scale), firstCardW, firstCardH, w1.rank || 1, scale, true);
            drawSinglePodiumCard(w2, leftX + firstCardW + spacing, baseY + (16 * scale), cardW, cardH, w2.rank || 2, scale, false);
        } else {
            const w1 = winners[0];
            const w2 = winners[1];
            const w3 = winners[2];
            const totalWidth = (cardW * 2) + firstCardW + (spacing * 2);
            const leftX = (canvasW - totalWidth) / 2;

            if (w2) drawSinglePodiumCard(w2, leftX, baseY + (20 * scale), cardW, cardH, w2.rank || 2, scale, false);
            if (w1) drawSinglePodiumCard(w1, leftX + cardW + spacing, baseY - (16 * scale), firstCardW, firstCardH, w1.rank || 1, scale, true);
            if (w3) drawSinglePodiumCard(w3, leftX + cardW + firstCardW + (spacing * 2), baseY + (32 * scale), cardW, cardH, w3.rank || 3, scale, false);
        }
    }

    function drawSinglePodiumCard(win, x, y, w, h, rank, scale, isChampion = false) {
        ctx.save();

        if (PosterState.cardStyle !== 'transparent') {
            ctx.fillStyle = isChampion ? 'rgba(32, 10, 18, 0.85)' : 'rgba(20, 8, 12, 0.75)';
            roundRect(ctx, x, y, w, h, 14);
            ctx.fill();
            ctx.strokeStyle = rank === 1 ? '#f59e0b' : (rank === 2 ? '#94a3b8' : '#d97706');
            ctx.lineWidth = 2;
            roundRect(ctx, x, y, w, h, 14);
            ctx.stroke();
        }

        const centerX = x + (w / 2);
        let contentY = y + (16 * scale);

        if (PosterState.showMedals) {
            const badgeR = (isChampion ? 19 : 16) * scale;
            drawCircledNumberBadge(centerX, contentY + badgeR, badgeR, rank);
            contentY += (badgeR * 2) + (12 * scale);
        }

        const nameSize = Math.round(PosterState.nameFontSize * scale * (isChampion ? 1.08 : 1.0));
        ctx.textAlign = 'center';
        ctx.font = getCanvasFont('800', nameSize);
        ctx.fillStyle = getThemeTextColor();
        if (PosterState.showTextShadow) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
            ctx.shadowBlur = 8;
        }
        wrapCanvasText(ctx, win.name, centerX, contentY + (nameSize * 0.85), w - (20 * scale), nameSize + 4);

        const nameLines = getWrappedLines(ctx, win.name, w - (20 * scale));
        contentY += (nameLines.length * (nameSize + 4)) + (6 * scale);

        let metaDisplay = '';
        if (PosterState.showTeamNames && win.team) {
            metaDisplay = win.team.toUpperCase() + (PosterState.showChestNumbers && win.chest && win.chest !== '-' ? `  [#${win.chest}]` : '');
        } else if (PosterState.showChestNumbers && win.chest && win.chest !== '-') {
            metaDisplay = `Chest #${win.chest}`;
        }
        if (PosterState.showScores && win.score && win.score !== '-') {
            metaDisplay += (metaDisplay ? '  •  ' : '') + `${win.score}`;
        }
        if (PosterState.showGrades && win.grade && win.grade !== '-') {
            metaDisplay += (metaDisplay ? '  ' : '') + `[${win.grade}]`;
        }

        if (metaDisplay) {
            const teamSize = Math.round(PosterState.teamFontSize * scale);
            ctx.font = getCanvasFont('700', teamSize);
            ctx.fillStyle = (PosterState.textColorMode === 'white') ? 'rgba(255, 255, 255, 0.88)' : (win.teamColor || '#fbbf24');
            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
                ctx.shadowBlur = 5;
            }
            setLetterSpacing(ctx, '0.5px');
            ctx.fillText(metaDisplay, centerX, contentY + (teamSize * 0.85));
        }

        ctx.restore();
    }

    // ── Circled Number Badge (① ② ③) ──────────────────────────────────────────
    function drawCircledNumberBadge(cx, cy, r, rank) {
        ctx.save();
        if (PosterState.badgeStyle === 'circle_white') {
            // Solid White Circle with Vibrant Red Number (Matches user reference poster!)
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();

            if (PosterState.showTextShadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
                ctx.shadowBlur = 4;
            }

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = getCanvasFont('900', Math.round(r * 1.2));
            ctx.fillStyle = '#F5761F'; // Vibrant fest red / terracotta
            ctx.fillText(rank, cx, cy);

        } else if (PosterState.badgeStyle === 'circle_gold') {
            const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
            grad.addColorStop(0, '#fef08a');
            grad.addColorStop(1, '#ca8a04');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = getCanvasFont('900', Math.round(r * 1.2));
            ctx.fillStyle = '#422006';
            ctx.fillText(rank, cx, cy);

        } else {
            // Clean Outline Circle (theme aware!)
            const strokeColor = (PosterState.textColorMode === 'dark') ? '#240e14' : '#ffffff';
            ctx.strokeStyle = strokeColor;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = getCanvasFont('900', Math.round(r * 1.2));
            ctx.fillStyle = strokeColor;
            ctx.fillText(rank, cx, cy);
        }
        ctx.restore();
    }

    function drawEmptyStatePlaceholder(startY) {
        const w = canvas.width;
        ctx.save();
        ctx.textAlign = 'center';
        ctx.font = '700 16px "Inter", sans-serif';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillText('Select a completed or graded programme from the left panel', w / 2, startY + 80);
        ctx.restore();
    }

    // ── Canvas Helper Utilities ────────────────────────────────────────────────
    function roundRect(ctx, x, y, width, height, radius) {
        ctx.beginPath();
        ctx.moveTo(x + radius, y);
        ctx.lineTo(x + width - radius, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
        ctx.lineTo(x + width, y + height - radius);
        ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
        ctx.lineTo(x + radius, y + height);
        ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
        ctx.lineTo(x, y + radius);
        ctx.quadraticCurveTo(x, y, x + radius, y);
        ctx.closePath();
    }

    function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
        const lines = getWrappedLines(ctx, text, maxWidth);
        for (let i = 0; i < lines.length; i++) {
            ctx.fillText(lines[i], x, y + (i * lineHeight));
        }
    }

    function getWrappedLines(ctx, text, maxWidth) {
        if (!text || typeof text !== 'string') return [];
        const words = text.split(' ').filter(Boolean);
        if (words.length === 0) return [];
        const lines = [];
        let currentLine = words[0];

        for (let i = 1; i < words.length; i++) {
            const word = words[i];
            const width = ctx.measureText(currentLine + ' ' + word).width;
            if (width < maxWidth) {
                currentLine += ' ' + word;
            } else {
                lines.push(currentLine);
                currentLine = word;
            }
        }
        lines.push(currentLine);
        return lines;
    }

    function getThemeTextColor() {
        if (PosterState.textColorMode === 'dark') return '#240e14';
        if (PosterState.textColorMode === 'gold') return '#facc15';
        return '#ffffff';
    }

    // ── Export & Download Functions ────────────────────────────────────────────
    function downloadPosterPNG() {
        if (!canvas) return;
        const prog = PosterState.selectedProgram;
        const code = prog ? (prog.code || 'EVT') : 'PROG';
        const name = prog ? (prog.name || 'Top3').replace(/[/\\?%*:|"<>]/g, '_').trim() : 'Top3';
        const filename = `Art_Alive_Result_${PosterState.resultNumber}_${code}_${name}.png`;

        try {
            canvas.toBlob((blob) => {
                if (!blob) {
                    showToast('Failed to generate PNG blob.', 'error');
                    return;
                }
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);

                if (prog && prog.id) {
                    markProgramPosterCreated(prog.id, { format: 'png', templateName: PosterState.templateName });
                }
                showToast(`Downloaded: ${filename} (Tracked in History)`, 'success');
            }, 'image/png');
        } catch (err) {
            console.error('PNG export error:', err);
            showToast('Export error: ' + err.message, 'error');
        }
    }

    function downloadPosterJPEG() {
        if (!canvas) return;
        const prog = PosterState.selectedProgram;
        const code = prog ? (prog.code || 'EVT') : 'PROG';
        const name = prog ? (prog.name || 'Top3').replace(/[/\\?%*:|"<>]/g, '_').trim() : 'Top3';
        const filename = `Art_Alive_Result_${PosterState.resultNumber}_${code}_${name}.jpg`;

        try {
            canvas.toBlob((blob) => {
                if (!blob) {
                    showToast('Failed to generate JPEG blob.', 'error');
                    return;
                }
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filename;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(url);

                if (prog && prog.id) {
                    markProgramPosterCreated(prog.id, { format: 'jpg', templateName: PosterState.templateName });
                }
                showToast(`Downloaded: ${filename} (Tracked in History)`, 'success');
            }, 'image/jpeg', 0.95);
        } catch (err) {
            console.error('JPEG export error:', err);
            showToast('Export error: ' + err.message, 'error');
        }
    }

    async function downloadPosterPDF(action = 'save') {
        if (!canvas) return;
        if (typeof window.jspdf === 'undefined') {
            showToast('PDF Engine is loading. Please try again in a moment.', 'error');
            return;
        }

        try {
            const { jsPDF } = window.jspdf;
            const orientation = canvas.width > canvas.height ? 'landscape' : 'portrait';
            const pdf = new jsPDF({
                orientation: orientation,
                unit: 'px',
                format: [canvas.width, canvas.height]
            });

            const imgData = canvas.toDataURL('image/jpeg', 0.95);
            pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);

            const prog = PosterState.selectedProgram;
            const code = prog ? (prog.code || 'EVT') : 'PROG';
            const name = prog ? (prog.name || 'Top3').replace(/[/\\?%*:|"<>]/g, '_').trim() : 'Top3';
            const filename = `Art_Alive_Result_${PosterState.resultNumber}_${code}_${name}.pdf`;

            if (typeof PdfEngine !== 'undefined' && PdfEngine.outputDoc) {
                PdfEngine.outputDoc(pdf, filename, { action: action });
            } else if (action === 'print') {
                pdf.autoPrint();
                window.open(pdf.output('bloburl'), '_blank');
            } else {
                pdf.save(filename);
                showToast(`PDF exported: ${filename} (Tracked in History)`, 'success');
            }

            if (prog && prog.id) {
                markProgramPosterCreated(prog.id, { format: 'pdf', templateName: PosterState.templateName });
            }
        } catch (err) {
            console.error('PDF generation error:', err);
            showToast('PDF export error: ' + err.message, 'error');
        }
    }

    async function copyPosterToClipboard() {
        if (!canvas) return;
        const prog = PosterState.selectedProgram;
        try {
            canvas.toBlob(async (blob) => {
                if (!blob) {
                    showToast('Failed to create image for clipboard.', 'error');
                    return;
                }
                try {
                    await navigator.clipboard.write([
                        new ClipboardItem({ 'image/png': blob })
                    ]);
                    if (prog && prog.id) {
                        markProgramPosterCreated(prog.id, { format: 'clipboard', templateName: PosterState.templateName });
                    }
                    showToast('Poster copied to clipboard! (Tracked in History)', 'success');
                } catch (writeErr) {
                    console.warn('Clipboard write error:', writeErr);
                    showToast('Direct clipboard copy not permitted in this browser. Please download PNG.', 'info');
                }
            }, 'image/png');
        } catch (err) {
            console.warn('Clipboard copy error:', err);
            showToast('Clipboard export error: ' + err.message, 'error');
        }
    }

    // ── Batch Export Controls ──────────────────────────────────────────────────
    function setBatchScope(scope) {
        PosterState.batchExportScope = scope;
        document.querySelectorAll('#batchScopeControl .segmented-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-scope') === scope);
        });
        updateCreatedPostersUI();
    }

    function setBatchTemplateMode(mode) {
        PosterState.batchTemplateMode = mode;
        const radio = document.querySelector(`input[name="batchTemplateMode"][value="${mode}"]`);
        if (radio) radio.checked = true;
        document.querySelectorAll('#batchTemplateModeGroup .sleek-segmented__btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-mode') === mode);
        });
        updateCreatedPostersUI();
    }

    function exportPendingPostersQuick() {
        setBatchScope('pending');
        downloadBatchPostersZIP();
    }

    function confirmClearCreatedHistory() {
        if (confirm('Are you sure you want to reset the Created Posters tracking history? This will mark all programmes as pending.')) {
            clearAllCreatedPostersHistory();
        }
    }

    function unmarkCurrentPosterCreated() {
        if (PosterState.selectedProgramId) {
            unmarkProgramPosterCreated(PosterState.selectedProgramId);
        }
    }

    async function downloadBatchPostersZIP() {
        if (typeof JSZip === 'undefined') {
            showToast('ZIP engine not loaded.', 'error');
            return;
        }

        const scope = PosterState.batchExportScope || 'finalized';
        let targetProgs = [];
        if (scope === 'pending') {
            targetProgs = PosterState.programs.filter(p => isProgramFinalized(p) && !isPosterCreated(p.id));
        } else {
            targetProgs = PosterState.programs.filter(isProgramFinalized);
        }

        if (targetProgs.length === 0) {
            showToast(scope === 'pending' ? 'All finalized programmes already have posters created!' : 'No finalized programmes available to export.', 'info');
            return;
        }

        const templateMode = PosterState.batchTemplateMode || 'active';
        const availableTemplates = PosterState.customTemplates || [];

        if ((templateMode === 'random' || templateMode === 'cycle') && availableTemplates.length < 2) {
            showToast(`Gallery has only ${availableTemplates.length} template. Add more templates in the Templates drawer for full random variation.`, 'info');
        }

        showToast(`Preparing ${targetProgs.length} Top 3 posters for ZIP export...`, 'info');

        const zip = new JSZip();

        // Preserve current user session state
        const originalSelectedId = PosterState.selectedProgramId;
        const originalCustomTitle = PosterState.customTitle;
        const originalCustomCategory = PosterState.customCategory;
        const originalResultNumber = PosterState.resultNumber;
        const originalActiveTemplateId = PosterState.activeCustomTemplateId;

        try {
            for (let i = 0; i < targetProgs.length; i++) {
                const prog = targetProgs[i];

                // Multi-template assignment: Random or Cycle
                let appliedTpl = null;
                if (availableTemplates.length > 0 && templateMode !== 'active') {
                    if (templateMode === 'random') {
                        const randIdx = Math.floor(Math.random() * availableTemplates.length);
                        appliedTpl = availableTemplates[randIdx];
                    } else if (templateMode === 'cycle') {
                        appliedTpl = availableTemplates[i % availableTemplates.length];
                    }
                    if (appliedTpl) {
                        await applyTemplateBundle(appliedTpl, true);
                    }
                }

                PosterState.selectedProgramId = prog.id;
                PosterState.selectedProgram = prog;
                PosterState.customCategory = prog.section ? `${prog.section.toUpperCase()} SECTION` : 'CATEGORY A';
                PosterState.customTitle = prog.name || 'Competition Title';
                autoDeriveResultNumber(prog);
                calculateTop3Winners(prog);
                renderCanvas();

                const dataUrl = canvas.toDataURL('image/png');
                const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');

                const safeCode = prog.code || `P${i + 1}`;
                const safeName = (prog.name || 'Event').replace(/[/\\?%*:|"<>]/g, '_').trim();
                const tplTag = appliedTpl ? `_${appliedTpl.name.replace(/[/\\?%*:|"<>]/g, '_').trim()}` : '';
                zip.file(`Result_${PosterState.resultNumber}_${safeCode}_${safeName}${tplTag}.png`, base64Data, { base64: true });

                // Mark programme as created in history
                markProgramPosterCreated(prog.id, {
                    format: 'zip',
                    templateName: appliedTpl ? appliedTpl.name : (PosterState.templateName || 'Default')
                });
            }

            // Restore original template bundle
            if (originalActiveTemplateId && availableTemplates.some(t => t.id === originalActiveTemplateId)) {
                const origTpl = availableTemplates.find(t => t.id === originalActiveTemplateId);
                if (origTpl) await applyTemplateBundle(origTpl, true);
            }

            // Restore original program session
            if (originalSelectedId) {
                selectProgram(originalSelectedId);
                PosterState.customTitle = originalCustomTitle;
                PosterState.customCategory = originalCustomCategory;
                PosterState.resultNumber = originalResultNumber;
                if (inputCompetitionTitle) inputCompetitionTitle.value = originalCustomTitle;
                if (inputCategoryText) inputCategoryText.value = originalCustomCategory;
                if (inputResultNumber) inputResultNumber.value = originalResultNumber;
                renderCanvas();
            }

            const content = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            a.href = url;
            const modeSuffix = templateMode === 'random' ? '_RandomTemplates' : (templateMode === 'cycle' ? '_RotatedTemplates' : '');
            a.download = `Art_Alive_All_Results${modeSuffix}_${new Date().toISOString().slice(0, 10)}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            showToast(`Exported all ${targetProgs.length} posters in ZIP file!`, 'success');
            updateCreatedPostersUI();

        } catch (err) {
            console.error('Batch ZIP export error:', err);
            showToast('Batch export error: ' + err.message, 'error');
        }
    }

    async function downloadAllFinalizedPostersZIP() {
        return downloadBatchPostersZIP();
    }

    // ── Quick Navigation: Prev / Next Event ────────────────────────────────────
    function navigateProgram(dir) {
        const filtered = getFilteredPrograms();
        if (filtered.length === 0) return;

        let currentIndex = filtered.findIndex(p => p.id === PosterState.selectedProgramId);
        if (currentIndex === -1) currentIndex = 0;

        let newIndex = currentIndex + dir;
        if (newIndex < 0) newIndex = filtered.length - 1;
        if (newIndex >= filtered.length) newIndex = 0;

        const nextProg = filtered[newIndex];
        if (nextProg) {
            if (programSelect) programSelect.value = nextProg.id;
            selectProgram(nextProg.id);
        }
    }

    // ── Candidate Edit Modal ───────────────────────────────────────────────────
    let currentEditWinnerIndex = null;

    function openEditWinnerModal(idx) {
        const win = PosterState.winners[idx];
        if (!win) return;

        currentEditWinnerIndex = idx;
        const modal = document.getElementById('winnerEditModal');
        if (!modal) return;

        document.getElementById('editWinRank').textContent = `Rank ${win.rank}`;
        document.getElementById('editWinName').value = win.name || '';
        document.getElementById('editWinChest').value = (win.chest && win.chest !== '-') ? win.chest : '';
        document.getElementById('editWinTeam').value = win.team || '';
        document.getElementById('editWinScore').value = (win.score && win.score !== '-') ? win.score : '';
        document.getElementById('editWinGrade').value = (win.grade && win.grade !== '-') ? win.grade : '';

        modal.style.display = 'flex';
    }

    function saveEditWinnerModal() {
        if (currentEditWinnerIndex === null) return;
        const win = PosterState.winners[currentEditWinnerIndex];
        if (!win) return;

        win.name = document.getElementById('editWinName').value.trim() || win.name;
        win.chest = document.getElementById('editWinChest').value.trim();
        win.team = document.getElementById('editWinTeam').value.trim() || win.team;
        win.teamColor = getTeamAccentColor(win.team, win.teamCode || '');
        win.score = document.getElementById('editWinScore').value.trim();
        win.grade = document.getElementById('editWinGrade').value.trim();

        closeEditWinnerModal();
        renderWinnersSummaryList();
        renderCanvas();
        showToast('Winner details updated on poster.', 'success');
    }

    function closeEditWinnerModal() {
        const modal = document.getElementById('winnerEditModal');
        if (modal) modal.style.display = 'none';
        currentEditWinnerIndex = null;
    }

    // ── Photoshop-Style Interactive Layer Transform & Resize Engine ────────────
    function updateTransformOverlay() {
        const boxEl = document.getElementById('photoshopTransformBox');
        const titleEl = document.getElementById('transformLayerTitle');
        const btnResult = document.getElementById('btnSelectLayerResult');
        const btnWinners = document.getElementById('btnSelectLayerWinners');
        if (!boxEl || !canvas) return;

        const sel = PosterState.selectedElement;

        if (btnResult) btnResult.classList.toggle('active', sel === 'result_number');
        if (btnWinners) btnWinners.classList.toggle('active', sel === 'winners_block');

        if (!sel || !PosterState.elementBounds || !PosterState.elementBounds[sel]) {
            boxEl.style.display = 'none';
            return;
        }

        const b = PosterState.elementBounds[sel];
        const canvasW = canvas.width;
        const canvasH = canvas.height;

        const leftPct = (b.x / canvasW) * 100;
        const topPct = (b.y / canvasH) * 100;
        const widthPct = (b.w / canvasW) * 100;
        const heightPct = (b.h / canvasH) * 100;

        boxEl.style.left = `${leftPct}%`;
        boxEl.style.top = `${topPct}%`;
        boxEl.style.width = `${widthPct}%`;
        boxEl.style.height = `${heightPct}%`;
        boxEl.style.display = 'block';

        if (titleEl) {
            const labels = {
                result_number: 'Result Number',
                winners_block: 'Winners & Programme',
                png_overlay: 'PNG Graphic'
            };
            titleEl.textContent = labels[sel] || 'Layer';
        }
    }

    function selectLayer(layerName) {
        PosterState.selectedElement = layerName;
        updateTransformOverlay();
    }

    function setupPhotoshopTransformListeners() {
        if (!canvas) return;
        const boxEl = document.getElementById('photoshopTransformBox');
        const hoverBox = document.getElementById('photoshopHoverBox');

        function getCanvasScaleRatio() {
            const rect = canvas.getBoundingClientRect();
            return {
                scaleX: rect.width > 0 ? (canvas.width / rect.width) : 1,
                scaleY: rect.height > 0 ? (canvas.height / rect.height) : 1
            };
        }

        function isPointInBounds(px, py, box) {
            if (!box) return false;
            return px >= box.x && px <= (box.x + box.w) && py >= box.y && py <= (box.y + box.h);
        }

        // 1. Moving layer via transform box
        let isMovingLayer = false;
        let moveStartX = 0, moveStartY = 0;
        let initialLayerOffsetX = 0, initialLayerOffsetY = 0;

        if (boxEl) {
            boxEl.addEventListener('mousedown', (e) => {
                if (e.target.classList.contains('ps-handle')) return; // Handle takes precedence
                e.preventDefault();
                e.stopPropagation();

                isMovingLayer = true;
                boxEl.classList.add('is-dragging');
                moveStartX = e.clientX;
                moveStartY = e.clientY;

                const sel = PosterState.selectedElement;
                if (sel === 'result_number') {
                    initialLayerOffsetX = PosterState.resultNumOffsetX || 0;
                    initialLayerOffsetY = PosterState.resultNumOffsetY || 0;
                } else if (sel === 'winners_block') {
                    initialLayerOffsetX = PosterState.winnersOffsetX || 0;
                    initialLayerOffsetY = PosterState.winnersOffsetY || 0;
                } else if (sel === 'png_overlay' && PosterState.customPng) {
                    initialLayerOffsetX = PosterState.customPng.offsetX || 0;
                    initialLayerOffsetY = PosterState.customPng.offsetY || 0;
                }
            });
        }

        // 2. Resizing layer via 8 Photoshop Handles
        let isResizing = false;
        let currentHandle = null;
        let resizeStartX = 0, resizeStartY = 0;
        let initialFontSize = 0;
        let initialScale = 0;
        let initialPngSize = 0;

        document.querySelectorAll('.ps-handle').forEach(handle => {
            handle.addEventListener('mousedown', (e) => {
                e.preventDefault();
                e.stopPropagation();

                isResizing = true;
                isMovingLayer = false;
                currentHandle = handle.getAttribute('data-handle');
                resizeStartX = e.clientX;
                resizeStartY = e.clientY;

                const sel = PosterState.selectedElement;
                if (sel === 'result_number') {
                    initialFontSize = PosterState.resultNumberFontSize || 68;
                    initialLayerOffsetX = PosterState.resultNumOffsetX || 0;
                    initialLayerOffsetY = PosterState.resultNumOffsetY || 0;
                } else if (sel === 'winners_block') {
                    initialScale = PosterState.scale || 100;
                    initialLayerOffsetX = PosterState.winnersOffsetX || 0;
                    initialLayerOffsetY = PosterState.winnersOffsetY || 0;
                } else if (sel === 'png_overlay' && PosterState.customPng) {
                    initialPngSize = PosterState.customPng.size || 140;
                    initialLayerOffsetX = PosterState.customPng.offsetX || 0;
                    initialLayerOffsetY = PosterState.customPng.offsetY || 0;
                }
            });
        });

        // 3. Canvas Hit-Testing (Clicking element selects it immediately)
        canvas.addEventListener('mousedown', (e) => {
            const rect = canvas.getBoundingClientRect();
            const canvasX = (e.clientX - rect.left) * (canvas.width / rect.width);
            const canvasY = (e.clientY - rect.top) * (canvas.height / rect.height);

            let hitLayer = null;
            const bounds = PosterState.elementBounds;

            if (bounds.png_overlay && isPointInBounds(canvasX, canvasY, bounds.png_overlay)) {
                hitLayer = 'png_overlay';
            } else if (bounds.result_number && isPointInBounds(canvasX, canvasY, bounds.result_number)) {
                hitLayer = 'result_number';
            } else if (bounds.winners_block && isPointInBounds(canvasX, canvasY, bounds.winners_block)) {
                hitLayer = 'winners_block';
            }

            if (hitLayer) {
                PosterState.selectedElement = hitLayer;
                updateTransformOverlay();

                // Start dragging this layer immediately
                isMovingLayer = true;
                if (boxEl) boxEl.classList.add('is-dragging');
                moveStartX = e.clientX;
                moveStartY = e.clientY;

                if (hitLayer === 'result_number') {
                    initialLayerOffsetX = PosterState.resultNumOffsetX || 0;
                    initialLayerOffsetY = PosterState.resultNumOffsetY || 0;
                } else if (hitLayer === 'winners_block') {
                    initialLayerOffsetX = PosterState.winnersOffsetX || 0;
                    initialLayerOffsetY = PosterState.winnersOffsetY || 0;
                } else if (hitLayer === 'png_overlay' && PosterState.customPng) {
                    initialLayerOffsetX = PosterState.customPng.offsetX || 0;
                    initialLayerOffsetY = PosterState.customPng.offsetY || 0;
                }
            } else {
                // Clicked empty background: global canvas drag
                PosterState.isDragging = true;
                PosterState.dragStartX = e.clientX;
                PosterState.dragStartY = e.clientY;
                PosterState.initialOffsetY = PosterState.offsetY;
                PosterState.initialOffsetX = PosterState.offsetX;
            }
        });

        // 4. Hover highlight over elements
        canvas.addEventListener('mousemove', (e) => {
            if (isMovingLayer || isResizing || PosterState.isDragging) return;
            const rect = canvas.getBoundingClientRect();
            const canvasX = (e.clientX - rect.left) * (canvas.width / rect.width);
            const canvasY = (e.clientY - rect.top) * (canvas.height / rect.height);

            let hoverLayer = null;
            const bounds = PosterState.elementBounds;
            if (bounds.png_overlay && isPointInBounds(canvasX, canvasY, bounds.png_overlay)) {
                hoverLayer = 'png_overlay';
            } else if (bounds.result_number && isPointInBounds(canvasX, canvasY, bounds.result_number)) {
                hoverLayer = 'result_number';
            } else if (bounds.winners_block && isPointInBounds(canvasX, canvasY, bounds.winners_block)) {
                hoverLayer = 'winners_block';
            }

            if (hoverBox) {
                if (hoverLayer && hoverLayer !== PosterState.selectedElement && bounds[hoverLayer]) {
                    const b = bounds[hoverLayer];
                    hoverBox.style.left = `${(b.x / canvas.width) * 100}%`;
                    hoverBox.style.top = `${(b.y / canvas.height) * 100}%`;
                    hoverBox.style.width = `${(b.w / canvas.width) * 100}%`;
                    hoverBox.style.height = `${(b.h / canvas.height) * 100}%`;
                    hoverBox.style.display = 'block';
                } else {
                    hoverBox.style.display = 'none';
                }
            }
        });

        canvas.addEventListener('mouseleave', () => {
            if (hoverBox) hoverBox.style.display = 'none';
        });

        // 5. Global mousemove for moving, resizing, or panning
        window.addEventListener('mousemove', (e) => {
            const ratio = getCanvasScaleRatio();

            // A. Move Layer
            if (isMovingLayer) {
                const deltaX = Math.round((e.clientX - moveStartX) * ratio.scaleX);
                const deltaY = Math.round((e.clientY - moveStartY) * ratio.scaleY);

                const sel = PosterState.selectedElement;
                if (sel === 'result_number') {
                    PosterState.resultNumOffsetX = initialLayerOffsetX + deltaX;
                    PosterState.resultNumOffsetY = initialLayerOffsetY + deltaY;
                } else if (sel === 'winners_block') {
                    PosterState.winnersOffsetX = initialLayerOffsetX + deltaX;
                    PosterState.winnersOffsetY = initialLayerOffsetY + deltaY;
                } else if (sel === 'png_overlay' && PosterState.customPng) {
                    PosterState.customPng.offsetX = initialLayerOffsetX + deltaX;
                    PosterState.customPng.offsetY = initialLayerOffsetY + deltaY;
                }

                renderCanvas();
                return;
            }

            // B. Resize Layer with Photoshop Handles
            if (isResizing && currentHandle) {
                const deltaX = (e.clientX - resizeStartX) * ratio.scaleX;
                const deltaY = (e.clientY - resizeStartY) * ratio.scaleY;

                // Handle directional expansion factor
                let factor = 0;
                if (currentHandle === 'se') {
                    factor = (deltaX + deltaY) / 2;
                } else if (currentHandle === 'nw') {
                    factor = (-deltaX - deltaY) / 2;
                } else if (currentHandle === 'ne') {
                    factor = (deltaX - deltaY) / 2;
                } else if (currentHandle === 'sw') {
                    factor = (-deltaX + deltaY) / 2;
                } else if (currentHandle === 'e') {
                    factor = deltaX;
                } else if (currentHandle === 'w') {
                    factor = -deltaX;
                } else if (currentHandle === 's') {
                    factor = deltaY;
                } else if (currentHandle === 'n') {
                    factor = -deltaY;
                }

                const sel = PosterState.selectedElement;
                if (sel === 'result_number') {
                    // Result Number scales independently: adjust font size
                    const sizeDelta = Math.round(factor * 0.35);
                    const newSize = Math.max(30, Math.min(160, initialFontSize + sizeDelta));
                    PosterState.resultNumberFontSize = newSize;

                    if (rangeResultNumSize) rangeResultNumSize.value = Math.min(110, Math.max(36, newSize));
                    if (valResultNumSize) valResultNumSize.textContent = `${newSize}px`;

                    // If dragging top or left handles, anchor opposite edge (Photoshop behavior)
                    if (currentHandle.includes('n')) {
                        PosterState.resultNumOffsetY = initialLayerOffsetY - (newSize - initialFontSize);
                    }
                    if (currentHandle.includes('w')) {
                        PosterState.resultNumOffsetX = initialLayerOffsetX - Math.round((newSize - initialFontSize) * 1.1);
                    }
                } else if (sel === 'winners_block') {
                    // Winners block scales independently: adjust scale percentage
                    const scaleDelta = Math.round(factor * 0.25);
                    const newScale = Math.max(40, Math.min(180, initialScale + scaleDelta));
                    PosterState.scale = newScale;

                    if (rangeScale) rangeScale.value = Math.min(150, Math.max(50, newScale));
                    if (valScale) valScale.textContent = `${newScale}%`;

                    // If dragging top or left handles, anchor opposite edge
                    if (currentHandle.includes('n')) {
                        PosterState.winnersOffsetY = initialLayerOffsetY - Math.round(scaleDelta * 1.2);
                    }
                    if (currentHandle.includes('w')) {
                        PosterState.winnersOffsetX = initialLayerOffsetX - Math.round(scaleDelta * 1.8);
                    }
                } else if (sel === 'png_overlay' && PosterState.customPng) {
                    const sizeDelta = Math.round(factor * 0.5);
                    const newSize = Math.max(40, Math.min(500, initialPngSize + sizeDelta));
                    PosterState.customPng.size = newSize;

                    if (rangePngSize) rangePngSize.value = newSize;
                    if (valPngSize) valPngSize.textContent = `${newSize}px`;

                    if (currentHandle.includes('n')) {
                        PosterState.customPng.offsetY = initialLayerOffsetY - Math.round(sizeDelta / 2);
                    }
                    if (currentHandle.includes('w')) {
                        PosterState.customPng.offsetX = initialLayerOffsetX - Math.round(sizeDelta / 2);
                    }
                }

                renderCanvas();
                return;
            }

            // C. Global Canvas Panning (empty background dragged)
            if (PosterState.isDragging) {
                const deltaX = Math.round((e.clientX - PosterState.dragStartX) * ratio.scaleX);
                const deltaY = Math.round((e.clientY - PosterState.dragStartY) * ratio.scaleY);

                PosterState.offsetY = PosterState.initialOffsetY + deltaY;
                PosterState.offsetX = PosterState.initialOffsetX + deltaX;

                if (rangeOffsetY) rangeOffsetY.value = PosterState.offsetY;
                if (valOffsetY) valOffsetY.textContent = `${PosterState.offsetY}px`;
                if (rangeOffsetX) rangeOffsetX.value = PosterState.offsetX;
                if (valOffsetX) valOffsetX.textContent = `${PosterState.offsetX}px`;

                renderCanvas();
            }
        });

        // 6. Global mouseup
        window.addEventListener('mouseup', () => {
            if (isMovingLayer) {
                isMovingLayer = false;
                if (boxEl) boxEl.classList.remove('is-dragging');
            }
            if (isResizing) {
                isResizing = false;
                currentHandle = null;
            }
            PosterState.isDragging = false;
        });

        // 7. Keyboard Arrow Nudging
        window.addEventListener('keydown', (e) => {
            if (['input', 'textarea', 'select'].includes(document.activeElement?.tagName?.toLowerCase())) return;
            const sel = PosterState.selectedElement;
            if (!sel) return;

            const step = e.shiftKey ? 5 : 1;
            let moved = false;

            if (e.key === 'ArrowUp') {
                if (sel === 'result_number') PosterState.resultNumOffsetY = (PosterState.resultNumOffsetY || 0) - step;
                else if (sel === 'winners_block') PosterState.winnersOffsetY = (PosterState.winnersOffsetY || 0) - step;
                else if (sel === 'png_overlay' && PosterState.customPng) PosterState.customPng.offsetY = (PosterState.customPng.offsetY || 0) - step;
                moved = true;
            } else if (e.key === 'ArrowDown') {
                if (sel === 'result_number') PosterState.resultNumOffsetY = (PosterState.resultNumOffsetY || 0) + step;
                else if (sel === 'winners_block') PosterState.winnersOffsetY = (PosterState.winnersOffsetY || 0) + step;
                else if (sel === 'png_overlay' && PosterState.customPng) PosterState.customPng.offsetY = (PosterState.customPng.offsetY || 0) + step;
                moved = true;
            } else if (e.key === 'ArrowLeft') {
                if (sel === 'result_number') PosterState.resultNumOffsetX = (PosterState.resultNumOffsetX || 0) - step;
                else if (sel === 'winners_block') PosterState.winnersOffsetX = (PosterState.winnersOffsetX || 0) - step;
                else if (sel === 'png_overlay' && PosterState.customPng) PosterState.customPng.offsetX = (PosterState.customPng.offsetX || 0) - step;
                moved = true;
            } else if (e.key === 'ArrowRight') {
                if (sel === 'result_number') PosterState.resultNumOffsetX = (PosterState.resultNumOffsetX || 0) + step;
                else if (sel === 'winners_block') PosterState.winnersOffsetX = (PosterState.winnersOffsetX || 0) + step;
                else if (sel === 'png_overlay' && PosterState.customPng) PosterState.customPng.offsetX = (PosterState.customPng.offsetX || 0) + step;
                moved = true;
            }

            if (moved) {
                e.preventDefault();
                renderCanvas();
            }
        });
    }

    // ── Canvas Viewport Zoom & Scaling Engine ──────────────────────────────────
    const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.85, 1.0, 1.15, 1.25, 1.5, 1.75, 2.0, 2.5, 3.0];

    function applyCanvasZoom() {
        const stageWrapper = document.getElementById('canvasStageWrapper');
        const viewportInner = document.getElementById('canvasViewportInner');
        const zoomTextEl = document.getElementById('canvasZoomLevelText');
        const btnFit = document.getElementById('btnZoomFit');
        const btn100 = document.getElementById('btnZoom100');
        if (!stageWrapper || !canvas) return;

        if (PosterState.isZoomFit) {
            stageWrapper.style.transform = 'scale(1)';
            if (viewportInner) {
                viewportInner.style.minWidth = '100%';
                viewportInner.style.minHeight = '100%';
            }
            if (zoomTextEl) zoomTextEl.textContent = 'Fit';
            if (btnFit) btnFit.classList.add('active');
            if (btn100) btn100.classList.remove('active');
        } else {
            const z = PosterState.viewportZoom || 1.0;
            stageWrapper.style.transform = `scale(${z})`;

            if (viewportInner) {
                const baseW = canvas.offsetWidth || 500;
                const baseH = canvas.offsetHeight || 625;
                if (z > 1.0) {
                    viewportInner.style.minWidth = `${Math.round(baseW * z) + 60}px`;
                    viewportInner.style.minHeight = `${Math.round(baseH * z) + 60}px`;
                } else {
                    viewportInner.style.minWidth = '100%';
                    viewportInner.style.minHeight = '100%';
                }
            }

            const pct = Math.round(z * 100);
            if (zoomTextEl) zoomTextEl.textContent = `${pct}%`;
            if (btnFit) btnFit.classList.remove('active');
            if (btn100) btn100.classList.toggle('active', Math.abs(z - 1.0) < 0.01);
        }

        updateTransformOverlay();
    }

    function zoomIn() {
        PosterState.isZoomFit = false;
        const current = PosterState.viewportZoom || 1.0;
        let next = ZOOM_STEPS.find(lvl => lvl > current + 0.02);
        if (!next) next = ZOOM_STEPS[ZOOM_STEPS.length - 1];
        PosterState.viewportZoom = next;
        applyCanvasZoom();
    }

    function zoomOut() {
        PosterState.isZoomFit = false;
        const current = PosterState.viewportZoom || 1.0;
        let prev = null;
        for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
            if (ZOOM_STEPS[i] < current - 0.02) {
                prev = ZOOM_STEPS[i];
                break;
            }
        }
        if (!prev) prev = ZOOM_STEPS[0];
        PosterState.viewportZoom = prev;
        applyCanvasZoom();
    }

    function zoomFit() {
        PosterState.isZoomFit = true;
        PosterState.viewportZoom = 1.0;
        applyCanvasZoom();
    }

    function zoom100() {
        PosterState.isZoomFit = false;
        PosterState.viewportZoom = 1.0;
        applyCanvasZoom();
    }

    function setCanvasZoom(val) {
        if (val === 'fit') {
            zoomFit();
        } else {
            PosterState.isZoomFit = false;
            PosterState.viewportZoom = Math.max(0.25, Math.min(3.0, parseFloat(val) || 1.0));
            applyCanvasZoom();
        }
    }

    function setupZoomEventListeners() {
        const btnIn = document.getElementById('btnZoomIn');
        const btnOut = document.getElementById('btnZoomOut');
        const btnFit = document.getElementById('btnZoomFit');
        const btn100 = document.getElementById('btnZoom100');
        const zoomText = document.getElementById('canvasZoomLevelText');
        const viewportEl = document.getElementById('canvasViewport');

        if (btnIn) btnIn.addEventListener('click', () => zoomIn());
        if (btnOut) btnOut.addEventListener('click', () => zoomOut());
        if (btnFit) btnFit.addEventListener('click', () => zoomFit());
        if (btn100) btn100.addEventListener('click', () => zoom100());
        if (zoomText) zoomText.addEventListener('click', () => zoomFit());

        // Mouse Wheel Zoom with Ctrl
        if (viewportEl) {
            viewportEl.addEventListener('wheel', (e) => {
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    if (e.deltaY < 0) {
                        zoomIn();
                    } else if (e.deltaY > 0) {
                        zoomOut();
                    }
                }
            }, { passive: false });
        }

        // Global Keyboard Shortcuts for Zooming
        window.addEventListener('keydown', (e) => {
            const activeEl = document.activeElement;
            const tag = (activeEl?.tagName || '').toLowerCase();
            const isEditing = tag === 'input' || tag === 'textarea' || activeEl?.isContentEditable;
            if (isEditing) return;

            if (e.ctrlKey || e.metaKey) {
                if (e.key === '=' || e.key === '+' || e.code === 'NumpadAdd' || e.code === 'Equal') {
                    e.preventDefault();
                    zoomIn();
                } else if (e.key === '-' || e.key === '_' || e.code === 'NumpadSubtract' || e.code === 'Minus') {
                    e.preventDefault();
                    zoomOut();
                } else if (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0') {
                    e.preventDefault();
                    zoomFit();
                } else if (e.key === '1' || e.code === 'Digit1' || e.code === 'Numpad1') {
                    e.preventDefault();
                    zoom100();
                }
            }
        });

        // Window resize keeps fit responsive
        window.addEventListener('resize', () => {
            if (PosterState.isZoomFit) {
                applyCanvasZoom();
            }
        });
    }

    // ── UI Event Listeners ─────────────────────────────────────────────────────
    function initEventListeners() {
        // Template Uploads (Left dropzone & file input)
        if (templateDropzone && templateFileInput) {
            templateDropzone.addEventListener('click', () => templateFileInput.click());

            templateFileInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files.length > 0) {
                    handleTemplateFiles(e.target.files);
                }
            });

            templateDropzone.addEventListener('dragover', (e) => {
                e.preventDefault();
                templateDropzone.classList.add('dragover');
            });

            templateDropzone.addEventListener('dragleave', () => {
                templateDropzone.classList.remove('dragover');
            });

            templateDropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                templateDropzone.classList.remove('dragover');
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleTemplateFiles(e.dataTransfer.files);
                }
            });
        }

        // Right Templates Rail: File Picker & Drag-and-Drop
        const railFileInput = document.getElementById('railTemplateFileInput');
        if (railFileInput) {
            railFileInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files.length > 0) {
                    handleTemplateFiles(e.target.files);
                }
            });
        }

        const posterRail = document.getElementById('posterTemplatesRail');
        if (posterRail) {
            posterRail.addEventListener('dragover', (e) => e.preventDefault());
            posterRail.addEventListener('drop', (e) => {
                e.preventDefault();
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    handleTemplateFiles(e.dataTransfer.files);
                }
            });
        }

        document.querySelectorAll('.preset-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const presetId = chip.getAttribute('data-preset');
                if (presetId) selectPresetTemplate(presetId);
            });
        });

        if (programSelect) {
            programSelect.addEventListener('change', (e) => {
                selectProgram(e.target.value);
            });
        }

        // Result Number Input
        if (inputResultNumber) {
            inputResultNumber.addEventListener('input', (e) => {
                PosterState.resultNumber = e.target.value.trim();
                const valIndicator = document.getElementById('valResultNumber');
                if (valIndicator) valIndicator.textContent = PosterState.resultNumber;
                renderCanvas();
            });
        }

        // Category Text Input
        if (inputCategoryText) {
            inputCategoryText.addEventListener('input', (e) => {
                PosterState.customCategory = e.target.value;
                renderCanvas();
            });
        }

        // Competition Title Input
        if (inputCompetitionTitle) {
            inputCompetitionTitle.addEventListener('input', (e) => {
                PosterState.customTitle = e.target.value;
                renderCanvas();
            });
        }

        document.querySelectorAll('.program-filter-tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.program-filter-tab').forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                PosterState.currentFilter = tab.getAttribute('data-filter') || 'finalized';
                populateProgramSelector();
            });
        });

        document.querySelectorAll('.poster-filter-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                const filter = chip.getAttribute('data-poster-filter') || 'all';
                setPosterFilter(filter);
            });
        });

        if (programSearchInput) {
            programSearchInput.addEventListener('input', (e) => {
                PosterState.searchQuery = e.target.value;
                populateProgramSelector();
            });

            const clearBtn = document.getElementById('clearSearchBtn');
            if (clearBtn) {
                clearBtn.addEventListener('click', () => {
                    programSearchInput.value = '';
                    PosterState.searchQuery = '';
                    populateProgramSelector();
                });
            }
        }

        // Layout Pills
        document.querySelectorAll('.layout-choice-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.layout-choice-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                PosterState.layout = btn.getAttribute('data-layout') || 'result_split';
                renderCanvas();
            });
        });

        // Sliders
        if (rangeOffsetY) {
            rangeOffsetY.addEventListener('input', (e) => {
                PosterState.offsetY = parseInt(e.target.value, 10);
                if (valOffsetY) valOffsetY.textContent = `${PosterState.offsetY}px`;
                renderCanvas();
            });
        }

        if (rangeOffsetX) {
            rangeOffsetX.addEventListener('input', (e) => {
                PosterState.offsetX = parseInt(e.target.value, 10);
                if (valOffsetX) valOffsetX.textContent = `${PosterState.offsetX}px`;
                renderCanvas();
            });
        }

        if (rangeScale) {
            rangeScale.addEventListener('input', (e) => {
                PosterState.scale = parseInt(e.target.value, 10);
                if (valScale) valScale.textContent = `${PosterState.scale}%`;
                renderCanvas();
            });
        }

        if (rangeTitleFontSize) {
            rangeTitleFontSize.addEventListener('input', (e) => {
                PosterState.titleFontSize = parseInt(e.target.value, 10);
                if (valTitleFontSize) valTitleFontSize.textContent = `${PosterState.titleFontSize}px`;
                renderCanvas();
            });
        }

        if (rangeResultNumSize) {
            rangeResultNumSize.addEventListener('input', (e) => {
                PosterState.resultNumberFontSize = parseInt(e.target.value, 10);
                if (valResultNumSize) valResultNumSize.textContent = `${PosterState.resultNumberFontSize}px`;
                renderCanvas();
            });
        }

        if (rangeNameFontSize) {
            rangeNameFontSize.addEventListener('input', (e) => {
                PosterState.nameFontSize = parseInt(e.target.value, 10);
                if (valNameFontSize) valNameFontSize.textContent = `${PosterState.nameFontSize}px`;
                renderCanvas();
            });
        }

        if (rangeTeamFontSize) {
            rangeTeamFontSize.addEventListener('input', (e) => {
                PosterState.teamFontSize = parseInt(e.target.value, 10);
                if (valTeamFontSize) valTeamFontSize.textContent = `${PosterState.teamFontSize}px`;
                renderCanvas();
            });
        }

        if (rangeColumnGap) {
            rangeColumnGap.addEventListener('input', (e) => {
                PosterState.columnGap = parseInt(e.target.value, 10);
                if (valColumnGap) valColumnGap.textContent = `${PosterState.columnGap}px`;
                renderCanvas();
            });
        }

        if (rangeSpacing) {
            rangeSpacing.addEventListener('input', (e) => {
                PosterState.itemSpacing = parseInt(e.target.value, 10);
                if (valSpacing) valSpacing.textContent = `${PosterState.itemSpacing}px`;
                renderCanvas();
            });
        }

        if (rangeBgDim) {
            rangeBgDim.addEventListener('input', (e) => {
                PosterState.bgDimOpacity = parseFloat(e.target.value);
                if (valBgDim) valBgDim.textContent = `${Math.round(PosterState.bgDimOpacity * 100)}%`;
                renderCanvas();
            });
        }

        // Toggles
        const bindToggle = (id, prop) => {
            const el = document.getElementById(id);
            if (el) {
                el.addEventListener('change', (e) => {
                    PosterState[prop] = e.target.checked;
                    renderCanvas();
                });
            }
        };

        bindToggle('chkShowResultNum', 'showResultNumber');
        bindToggle('chkProgrammeHeader', 'showProgrammeHeader');
        bindToggle('chkTeamNames', 'showTeamNames');
        bindToggle('chkMedals', 'showMedals');
        bindToggle('chkTextShadow', 'showTextShadow');
        bindToggle('chkScores', 'showScores');
        bindToggle('chkGrades', 'showGrades');
        bindToggle('chkChestNumbers', 'showChestNumbers');
        bindToggle('chkFestivalHeader', 'showFestivalHeader');

        // Badge Style Chips & Selector
        const badgeChips = document.querySelectorAll('#badgeStyleChips .style-choice-chip');
        const selBadgeStyle = document.getElementById('selBadgeStyle');
        badgeChips.forEach(chip => {
            chip.addEventListener('click', () => {
                badgeChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const val = chip.getAttribute('data-value') || 'circle_white';
                PosterState.badgeStyle = val;
                if (selBadgeStyle) selBadgeStyle.value = val;
                renderCanvas();
            });
        });
        if (selBadgeStyle) {
            selBadgeStyle.addEventListener('change', (e) => {
                PosterState.badgeStyle = e.target.value;
                badgeChips.forEach(c => {
                    c.classList.toggle('active', c.getAttribute('data-value') === e.target.value);
                });
                renderCanvas();
            });
        }

        // Card Style Chips & Selector
        const cardChips = document.querySelectorAll('#cardStyleChips .style-choice-chip');
        const selCardStyle = document.getElementById('selCardStyle');
        cardChips.forEach(chip => {
            chip.addEventListener('click', () => {
                cardChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const val = chip.getAttribute('data-value') || 'transparent';
                PosterState.cardStyle = val;
                if (selCardStyle) selCardStyle.value = val;
                renderCanvas();
            });
        });
        if (selCardStyle) {
            selCardStyle.addEventListener('change', (e) => {
                PosterState.cardStyle = e.target.value;
                cardChips.forEach(c => {
                    c.classList.toggle('active', c.getAttribute('data-value') === e.target.value);
                });
                renderCanvas();
            });
        }

        // Text Color Swatches & Selector
        const colorSwatches = document.querySelectorAll('#textColorSwatches .color-swatch-chip');
        const selTextColor = document.getElementById('selTextColor');
        colorSwatches.forEach(swatch => {
            swatch.addEventListener('click', () => {
                colorSwatches.forEach(s => s.classList.remove('active'));
                swatch.classList.add('active');
                const val = swatch.getAttribute('data-value') || 'white';
                PosterState.textColorMode = val;
                if (selTextColor) selTextColor.value = val;
                renderCanvas();
            });
        });
        if (selTextColor) {
            selTextColor.addEventListener('change', (e) => {
                PosterState.textColorMode = e.target.value;
                colorSwatches.forEach(s => {
                    s.classList.toggle('active', s.getAttribute('data-value') === e.target.value);
                });
                renderCanvas();
            });
        }

        // Font Family Selector
        if (selFontFamily) {
            selFontFamily.addEventListener('change', (e) => {
                PosterState.selectedFont = e.target.value;
                updateFontFamilyDropdown();
                renderCanvas();
            });
        }

        // Custom Font File Input
        if (fontFileInput) {
            fontFileInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files.length > 0) {
                    handleFontFileInput(e.target.files);
                }
            });
        }

        // PNG Graphic / Logo Overlay File Input
        if (pngOverlayFileInput) {
            pngOverlayFileInput.addEventListener('change', (e) => {
                if (e.target.files && e.target.files.length > 0) {
                    handlePngOverlayFile(e.target.files[0]);
                }
            });
        }

        // PNG Size Range Slider
        if (rangePngSize) {
            rangePngSize.addEventListener('input', (e) => {
                const val = parseInt(e.target.value, 10);
                if (PosterState.customPng) PosterState.customPng.size = val;
                if (valPngSize) valPngSize.textContent = `${val}px`;
                renderCanvas();
            });
        }

        // PNG Opacity Range Slider
        if (rangePngOpacity) {
            rangePngOpacity.addEventListener('input', (e) => {
                const val = parseInt(e.target.value, 10);
                if (PosterState.customPng) PosterState.customPng.opacity = val / 100;
                if (valPngOpacity) valPngOpacity.textContent = `${val}%`;
                renderCanvas();
            });
        }

        // PNG Visibility Toggle
        if (chkShowPngOverlay) {
            chkShowPngOverlay.addEventListener('change', (e) => {
                if (PosterState.customPng) PosterState.customPng.visible = e.target.checked;
                renderCanvas();
            });
        }

        // PNG Position Chips & Dropdown
        const pngPosChips = document.querySelectorAll('#pngPositionChips .png-pos-chip');
        pngPosChips.forEach(chip => {
            chip.addEventListener('click', () => {
                pngPosChips.forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                const pos = chip.getAttribute('data-pos') || 'top_right';
                if (PosterState.customPng) PosterState.customPng.position = pos;
                if (selPngPosition) selPngPosition.value = pos;
                renderCanvas();
            });
        });
        if (selPngPosition) {
            selPngPosition.addEventListener('change', (e) => {
                if (PosterState.customPng) PosterState.customPng.position = e.target.value;
                pngPosChips.forEach(c => c.classList.toggle('active', c.getAttribute('data-pos') === e.target.value));
                renderCanvas();
            });
        }

        // Save Design as Template Button
        const btnSave = document.getElementById('btnSaveTemplate');
        if (btnSave) {
            btnSave.addEventListener('click', () => {
                saveCurrentAsTemplate();
            });
        }

        // Modal Dismiss Listeners - Winner Edit Modal
        const editModal = document.getElementById('winnerEditModal');
        if (editModal) {
            editModal.addEventListener('click', (e) => {
                if (e.target === editModal) closeEditWinnerModal();
            });
        }

        // Modal Dismiss Listeners - Save Template Modal
        const saveModal = document.getElementById('saveTemplateModal');
        if (saveModal) {
            saveModal.addEventListener('click', (e) => {
                if (e.target === saveModal) closeSaveTemplateModal();
            });
        }
        const inputTpl = document.getElementById('inputTemplateName');
        if (inputTpl) {
            inputTpl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    confirmSaveTemplate();
                }
            });
        }

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (editModal && editModal.style.display !== 'none') {
                    closeEditWinnerModal();
                }
                if (saveModal && saveModal.style.display !== 'none') {
                    closeSaveTemplateModal();
                }
            }
        });

        setupCustomDropdownControllers();
        setupPhotoshopTransformListeners();
        setupSidebarTabListeners();
        setupZoomEventListeners();
    }

    // ── Tabbed Sidebar Navigation Controller ──────────────────────────────────
    function switchSidebarTab(tabName) {
        if (!tabName) return;
        document.querySelectorAll('.sidebar-tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.getAttribute('data-tab') === tabName);
        });
        document.querySelectorAll('.sidebar-tab-pane').forEach(pane => {
            const paneId = `pane${tabName.charAt(0).toUpperCase() + tabName.slice(1)}`;
            pane.classList.toggle('active', pane.id === paneId);
        });
    }

    function setupSidebarTabListeners() {
        document.querySelectorAll('.sidebar-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tab = btn.getAttribute('data-tab');
                switchSidebarTab(tab);
            });
        });
    }

    // ── Software-Style Custom Select Controllers ───────────────────────────────
    function closeAllCustomDropdowns() {
        document.querySelectorAll('.software-select.is-open').forEach(el => {
            el.classList.remove('is-open');
            const trigger = el.querySelector('.software-select__trigger');
            if (trigger) trigger.setAttribute('aria-expanded', 'false');
        });
    }

    function setupCustomDropdownControllers() {
        const setupDropdown = (dropdownId, triggerId) => {
            const dropdown = document.getElementById(dropdownId);
            const trigger = document.getElementById(triggerId);
            if (!dropdown || !trigger) return;

            trigger.addEventListener('click', (e) => {
                e.stopPropagation();
                const isOpen = dropdown.classList.contains('is-open');
                closeAllCustomDropdowns();
                if (!isOpen) {
                    dropdown.classList.add('is-open');
                    trigger.setAttribute('aria-expanded', 'true');
                }
            });
        };

        setupDropdown('customProgramDropdown', 'programDropdownTrigger');
        setupDropdown('customFontDropdown', 'fontDropdownTrigger');

        document.addEventListener('click', (e) => {
            if (!e.target.closest('.software-select')) {
                closeAllCustomDropdowns();
            }
        });

        window.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeAllCustomDropdowns();
            }
        });
    }

    // ── Toast Utility ──────────────────────────────────────────────────────────
    function showToast(msg, type = 'info') {
        let toast = document.getElementById('posterToast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'posterToast';
            toast.className = 'poster-toast';
            document.body.appendChild(toast);
        }

        toast.className = `poster-toast ${type} show`;
        const icon = type === 'success' ? 'fa-check-circle text-green' : (type === 'error' ? 'fa-exclamation-triangle text-red' : 'fa-info-circle text-blue');
        toast.innerHTML = `<i class="fas ${icon}"></i> <span>${escapeHtml(msg)}</span>`;

        setTimeout(() => {
            toast.classList.remove('show');
        }, 3200);
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function loadSampleWinners() {
        PosterState.winners = [
            {
                id: 'sample_1',
                rank: 1,
                name: 'Muhammad Nihal',
                chest: 'S04',
                team: 'Emerald Falcons',
                teamCode: 'EF',
                teamColor: '#10b981',
                score: '9.8 / 10',
                points: '10',
                grade: 'A+'
            },
            {
                id: 'sample_2',
                rank: 2,
                name: 'Ahmad Rayyan',
                chest: 'S12',
                team: 'Ruby Phoenix',
                teamCode: 'RP',
                teamColor: '#ef4444',
                score: '9.4 / 10',
                points: '7',
                grade: 'A'
            },
            {
                id: 'sample_3',
                rank: 3,
                name: 'Zayan Farooq',
                chest: 'S09',
                team: 'Sapphire Titans',
                teamCode: 'ST',
                teamColor: '#3b82f6',
                score: '9.0 / 10',
                points: '5',
                grade: 'A'
            }
        ];
        renderWinnersSummaryList();
        renderCanvas();
        showToast('Sample Top 3 winners loaded for preview.', 'info');
    }

    // ── Global Public API ──────────────────────────────────────────────────────
    window.PosterStudio = {
        state: PosterState,
        clearTemplate,
        useSampleTemplate,
        loadSampleWinners,
        selectPresetTemplate,
        selectTemplateById,
        deleteCustomTemplate,
        toggleTemplatesRail,
        handleTemplateFiles,
        renderTemplatesRail,
        saveCurrentAsTemplate,
        openSaveTemplateModal,
        closeSaveTemplateModal,
        confirmSaveTemplate,
        applyTemplateBundle,
        handleFontFileInput,
        scanDeviceFonts,
        autoDetectSystemFonts,
        handlePngOverlayFile,
        removePngOverlay,
        autoResultNumber: () => {
            if (PosterState.selectedProgram) {
                autoDeriveResultNumber(PosterState.selectedProgram);
                renderCanvas();
                showToast(`Auto Result Number: ${PosterState.resultNumber}`, 'info');
            }
        },
        downloadPosterPNG,
        downloadPosterJPEG,
        downloadPosterPDF,
        printPosterPDF: () => downloadPosterPDF('print'),
        copyPosterToClipboard,
        downloadBatchPostersZIP,
        downloadAllFinalizedPostersZIP,
        setBatchScope,
        setBatchTemplateMode,
        setPosterFilter,
        exportPendingPostersQuick,
        confirmClearCreatedHistory,
        unmarkCurrentPosterCreated,
        clearAllCreatedPostersHistory,
        isPosterCreated,
        getPosterCreatedRecord,
        updateCreatedPostersUI,
        navigateProgram,
        openEditWinnerModal,
        saveEditWinnerModal,
        closeEditWinnerModal,
        selectLayer,
        switchSidebarTab,
        zoomIn,
        zoomOut,
        zoomFit,
        zoom100,
        setCanvasZoom,
        applyCanvasZoom,
        resetPosition: () => {
            PosterState.offsetY = 0;
            PosterState.offsetX = 0;
            PosterState.resultNumOffsetX = 0;
            PosterState.resultNumOffsetY = 0;
            PosterState.winnersOffsetX = 0;
            PosterState.winnersOffsetY = 0;
            PosterState.scale = 100;
            if (rangeOffsetY) rangeOffsetY.value = 0;
            if (valOffsetY) valOffsetY.textContent = '0px';
            if (rangeOffsetX) rangeOffsetX.value = 0;
            if (valOffsetX) valOffsetX.textContent = '0px';
            if (rangeScale) rangeScale.value = 100;
            if (valScale) valScale.textContent = '100%';
            zoomFit();
            renderCanvas();
        }
    };

})();
