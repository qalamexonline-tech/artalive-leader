// ==============================================================================
// FEST MANAGER PRO - PUBLIC DISPLAY CONTROLLER
// ==============================================================================

let activeStageName = "Main Stage";
let activeProgram = null;

// Parse optional stage from query string: ?stage=Mini+Auditorium
const params = new URLSearchParams(window.location.search);
if (params.get('stage')) {
    activeStageName = params.get('stage');
}

window.addEventListener('DOMContentLoaded', async () => {
    const stageEl = document.getElementById('publicStageName') || document.getElementById('display-program-name');
    if (stageEl) stageEl.innerText = activeStageName.toUpperCase();
    
    if (typeof TimerEngine !== 'undefined' && typeof TimerEngine.syncServerClock === 'function') {
        TimerEngine.syncServerClock();
    }

    await fetchActiveStageData();

    // Start render loop
    requestAnimationFrame(renderClockLoop);

    // Refresh every 3 seconds or on Realtime change
    setInterval(fetchActiveStageData, 3000);
    FestDB.subscribeToChanges('programs', fetchActiveStageData);
    if (typeof FestDB !== 'undefined' && typeof FestDB.subscribeToRealtime === 'function') {
        FestDB.subscribeToRealtime('STAGE_TIMER_UPDATE', (payload) => {
            if (payload && activeProgram && payload.programId === activeProgram.id) {
                activeProgram.timer_state = payload.timer_state;
                if (payload.timer_state && payload.timer_state.active_code !== undefined) {
                    activeProgram.active_code = payload.timer_state.active_code;
                }
            }
        });
    }
});

async function fetchActiveStageData() {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
        const progs = await FestDB.getPrograms();
        const matching = progs.filter(p => 
            p.status === 'deployed' && 
            (p.venue || '').toLowerCase() === activeStageName.toLowerCase()
        );

        // Pick program that currently has an active timer (running or paused) or active code
        const runningProg = matching.find(p => p.timer_state && (
            p.timer_state.running ||
            p.timer_state.status === 'running' ||
            p.timer_state.status === 'paused'
        ));
        activeProgram = runningProg || (matching.length > 0 ? matching[0] : null);

        // Calibrate clock if server_time is distributed in active program state
        if (activeProgram && activeProgram.timer_state && activeProgram.timer_state.server_time && typeof TimerEngine !== 'undefined') {
            TimerEngine.calibrateWithServerTime(activeProgram.timer_state.server_time);
        }

        // Update program title if active
        const progTitleEl = document.getElementById('display-program-name');
        if (progTitleEl && activeProgram) {
            progTitleEl.setAttribute('dir', 'auto');
            const safeName = (typeof escapeHtml === 'function') ? escapeHtml(activeProgram.name) : (activeProgram.name || '');
            progTitleEl.innerHTML = `<bdi dir="auto">${safeName}</bdi>`;
        }
    } catch (err) {
        console.error("Display poll error:", err);
    }
}

function renderClockLoop() {
    const lotEl = document.getElementById('display-code') || document.getElementById('publicLotCode');
    const clockEl = document.getElementById('display-timer') || document.getElementById('publicClock');
    const statusEl = document.getElementById('display-phase-label') || document.getElementById('publicStatusText');

    if (!activeProgram || !activeProgram.timer_state) {
        if (lotEl) {
            if (activeProgram && activeProgram.active_code && activeProgram.status === 'deployed' && !activeProgram.locked) {
                lotEl.innerText = `CANDIDATE ${activeProgram.active_code}`;
                lotEl.classList.remove('hidden');
            } else {
                lotEl.innerText = "READY";
                lotEl.classList.add('hidden');
            }
        }
        if (clockEl) {
            clockEl.innerText = "00:00";
            clockEl.className = "display-timer display-timer--idle font-mono";
        }
        if (statusEl) {
            statusEl.innerText = "WAITING";
            statusEl.className = "display-phase-label";
        }
    } else {
        const state = TimerEngine.calculateState(activeProgram.timer_state);
        if (lotEl) {
            if (state.activeCode && state.activeCode !== "WAITING") {
                lotEl.innerText = `CANDIDATE ${state.activeCode}`;
                lotEl.classList.remove('hidden');
            } else {
                lotEl.classList.add('hidden');
            }
        }
        if (clockEl) {
            clockEl.innerText = state.digits;
            let timerClass = 'display-timer font-mono';
            if (state.colorClass.includes('timer-green')) timerClass += ' display-timer--green';
            else if (state.colorClass.includes('timer-yellow')) timerClass += ' display-timer--amber';
            else if (state.colorClass.includes('timer-red')) timerClass += ' display-timer--red';
            clockEl.className = timerClass;
        }
        if (statusEl) {
            statusEl.innerText = state.statusLabel;
            let phaseClass = 'display-phase-label';
            if (state.colorClass.includes('timer-green')) phaseClass += ' display-phase-label--green';
            else if (state.colorClass.includes('timer-yellow')) phaseClass += ' display-phase-label--amber';
            else if (state.colorClass.includes('timer-red')) phaseClass += ' display-phase-label--red';
            statusEl.className = phaseClass;
        }
    }

    requestAnimationFrame(renderClockLoop);
}
