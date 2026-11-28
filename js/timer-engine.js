// ==============================================================================
// FEST MANAGER PRO - PRECISION STAGE TIMER ENGINE
// Centralized Event Clock Model & Distributed Server Synchronization
// ==============================================================================

const TimerEngine = {
    // In-memory clock offset between server and client local clock (ms)
    // ServerTime = ClientLocalTime + _clockOffset
    _clockOffset: (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('FEST_CLOCK_OFFSET'))
        ? parseInt(sessionStorage.getItem('FEST_CLOCK_OFFSET'), 10) || 0
        : 0,

    // Get current clock offset
    getClockOffset() {
        return this._clockOffset;
    },

    // Set clock offset and persist to session cache
    setClockOffset(offsetMs) {
        this._clockOffset = Math.round(offsetMs || 0);
        try {
            if (typeof sessionStorage !== 'undefined') {
                sessionStorage.setItem('FEST_CLOCK_OFFSET', String(this._clockOffset));
            }
        } catch (_) {}
        return this._clockOffset;
    },

    // Calibrate with authoritative server timestamp (ms) and optional round-trip time
    calibrateWithServerTime(serverMs, roundTripMs = 0) {
        if (!serverMs || isNaN(serverMs)) return this._clockOffset;
        const nowLocal = Date.now();
        const estimatedServerNow = serverMs + Math.round((roundTripMs || 0) / 2);
        const calculatedOffset = estimatedServerNow - nowLocal;

        // Exponential smoothing if offset already calibrated, else immediate assignment
        if (this._clockOffset !== 0) {
            this._clockOffset = Math.round((this._clockOffset * 0.3) + (calculatedOffset * 0.7));
        } else {
            this._clockOffset = calculatedOffset;
        }

        try {
            if (typeof sessionStorage !== 'undefined') {
                sessionStorage.setItem('FEST_CLOCK_OFFSET', String(this._clockOffset));
            }
        } catch (_) {}
        return this._clockOffset;
    },

    // Authoritative synchronized current time (in ms)
    now() {
        return Date.now() + this._clockOffset;
    },

    // Sync server clock via FestDB or HTTP header
    async syncServerClock() {
        if (typeof FestDB !== 'undefined' && typeof FestDB.syncServerClock === 'function') {
            try {
                return await FestDB.syncServerClock();
            } catch (_) {}
        }
        return this._clockOffset;
    },

    // Calculate exact elapsed seconds from authoritative timerState
    getElapsedSeconds(timerState, customNow) {
        if (!timerState) return 0;
        const status = timerState.status || (timerState.paused ? 'paused' : (timerState.running ? 'running' : 'idle'));
        if (status === 'idle') return 0;

        const baseElapsed = timerState.elapsed_before_pause !== undefined
            ? timerState.elapsed_before_pause
            : (timerState.elapsedBeforePause || 0);

        if (status === 'paused') {
            return Math.max(0, baseElapsed);
        }

        if (status === 'finished') {
            return Math.max(0, timerState.final_elapsed !== undefined ? timerState.final_elapsed : baseElapsed);
        }

        // Status is 'running'
        let now = (typeof customNow === 'number') ? customNow : this.now();
        const startedAt = timerState.server_started_at || timerState.startTime || now;

        // Auto self-calibration guard: if client clock is behind server start time, nudge offset
        if (startedAt > now) {
            const lag = startedAt - now;
            this.setClockOffset(this._clockOffset + lag);
            now = this.now();
        }

        const runDelta = Math.max(0, Math.floor((now - startedAt) / 1000));
        return Math.max(0, baseElapsed + runDelta);
    },

    // Calculate exact high-precision elapsed seconds (floating point) from authoritative timerState
    getElapsedExactSeconds(timerState, customNow) {
        if (!timerState) return 0;
        const status = timerState.status || (timerState.paused ? 'paused' : (timerState.running ? 'running' : 'idle'));
        if (status === 'idle') return 0;

        const baseElapsed = timerState.elapsed_before_pause !== undefined
            ? timerState.elapsed_before_pause
            : (timerState.elapsedBeforePause || 0);

        if (status === 'paused') {
            return Math.max(0, baseElapsed);
        }

        if (status === 'finished') {
            return Math.max(0, timerState.final_elapsed !== undefined ? timerState.final_elapsed : baseElapsed);
        }

        // Status is 'running'
        let now = (typeof customNow === 'number') ? customNow : this.now();
        const startedAt = timerState.server_started_at || timerState.startTime || now;

        // Auto self-calibration guard: if client clock is behind server start time, nudge offset
        if (startedAt > now) {
            const lag = startedAt - now;
            this.setClockOffset(this._clockOffset + lag);
            now = this.now();
        }

        const runDelta = Math.max(0, (now - startedAt) / 1000);
        return Math.max(0, baseElapsed + runDelta);
    },

    // Calculate current timer state and visual color classes for standard + grace countdown
    calculateState(timerState, customNow) {
        const stdMin = (timerState && (timerState.std_min || timerState.stdMin)) ? (timerState.std_min || timerState.stdMin) : 5;
        const graceMin = (timerState && (timerState.grace_min !== undefined || timerState.graceMin !== undefined))
            ? (timerState.grace_min !== undefined ? timerState.grace_min : timerState.graceMin)
            : 1;
        const stdSec = stdMin * 60;
        const graceSec = graceMin * 60;
        const totalAllowed = stdSec + graceSec;
        const activeCode = (timerState && (timerState.active_code || timerState.activeCode)) ? (timerState.active_code || timerState.activeCode) : "WAITING";
        const activeRegId = (timerState && (timerState.active_registration_id || timerState.activeRegistrationId)) ? (timerState.active_registration_id || timerState.activeRegistrationId) : null;
        const controllerKey = (timerState && timerState.controller_judge_key) ? timerState.controller_judge_key : 'JUDGE01';

        const status = (timerState && timerState.status)
            ? timerState.status
            : (timerState && timerState.paused ? 'paused' : (timerState && timerState.running ? 'running' : 'idle'));

        if (!timerState || status === 'idle') {
            const m = stdMin.toString().padStart(2, '0');
            return {
                status: 'idle',
                running: false,
                paused: false,
                digits: `${m}:00`,
                colorClass: "timer-green",
                statusLabel: `STAGE READY (${stdMin}+${graceMin} MIN)`,
                activeCode,
                activeRegistrationId: activeRegId,
                controllerJudgeKey: controllerKey,
                remaining: stdSec,
                elapsedSec: 0,
                isOverdue: false,
                percentProgress: 0,
                phase: 'idle',
                totalAllowed
            };
        }

        const isPaused = (status === 'paused');
        const elapsedSec = this.getElapsedSeconds(timerState, customNow);

        let digits = "00:00";
        let colorClass = "timer-green";
        let statusLabel = `STANDARD TIME (${stdMin}m)`;
        let isOverdue = false;
        let remaining = 0;
        let phase = 'standard';

        if (elapsedSec < stdSec) {
            // PHASE 1: Standard Performance Countdown (e.g. 5:00 down to 0:00)
            remaining = stdSec - elapsedSec;
            const m = Math.floor(remaining / 60).toString().padStart(2, '0');
            const s = (remaining % 60).toString().padStart(2, '0');
            digits = `${m}:${s}`;

            if (remaining <= 30) {
                colorClass = "timer-yellow";
                statusLabel = isPaused ? "PAUSED (LAST 30s · 1st BELL)" : "WARNING (LAST 30s · 1st BELL)";
                phase = 'warning';
            } else {
                colorClass = "timer-green";
                statusLabel = isPaused ? `PAUSED (${stdMin}m)` : `STANDARD TIME (${stdMin}m)`;
                phase = 'standard';
            }
        } else if (elapsedSec < totalAllowed) {
            // PHASE 2: Grace Countdown (e.g. 1:00 down to 0:00)
            remaining = totalAllowed - elapsedSec;
            const m = Math.floor(remaining / 60).toString().padStart(2, '0');
            const s = (remaining % 60).toString().padStart(2, '0');
            digits = `${m}:${s}`;
            colorClass = "timer-grace-red";
            statusLabel = isPaused ? `PAUSED (GRACE +${graceMin}m)` : `GRACE TIME (+${graceMin}m · BELL RUNG)`;
            phase = 'grace';
        } else {
            // PHASE 3: Overdue / Time Expired
            isOverdue = true;
            const overSec = elapsedSec - totalAllowed;
            const m = Math.floor(overSec / 60).toString().padStart(2, '0');
            const s = (overSec % 60).toString().padStart(2, '0');
            digits = `-${m}:${s}`;
            colorClass = isPaused ? "timer-red" : "timer-red timer-blink";
            statusLabel = isPaused ? "PAUSED (TIME OVERDUE)" : "TIME OVERDUE (PENALTY)";
            phase = 'overdue';
        }

        const percentProgress = Math.min(100, Math.round((elapsedSec / Math.max(1, totalAllowed)) * 100));

        return {
            status,
            running: (status === 'running'),
            paused: isPaused,
            digits,
            colorClass,
            statusLabel,
            activeCode: (activeCode && activeCode !== 'WAITING') ? activeCode : "LIVE",
            activeRegistrationId: activeRegId,
            controllerJudgeKey: controllerKey,
            remaining,
            elapsedSec,
            isOverdue,
            percentProgress,
            phase,
            totalAllowed
        };
    },

    // Builder: Create clean Running state
    createRunningState(opts = {}) {
        const sNow = (typeof opts.customNow === 'number') ? opts.customNow : (typeof opts.startTime === 'number' ? opts.startTime : this.now());
        const stdMin = opts.stdMin !== undefined ? opts.stdMin : (opts.program ? (opts.program.std_time_minutes || 5) : 5);
        const graceMin = opts.graceMin !== undefined ? opts.graceMin : (opts.program ? (opts.program.grace_time_minutes !== undefined ? opts.program.grace_time_minutes : 1) : 1);
        const activeCode = opts.activeCode || (opts.program ? opts.program.active_code : null);
        const activeRegId = opts.activeRegId || null;
        const controllerKey = (opts.controllerKey || 'JUDGE01').toUpperCase();

        return {
            status: 'running',
            server_started_at: sNow,
            paused_at: null,
            elapsed_before_pause: 0,
            active_registration_id: activeRegId,
            active_code: activeCode,
            std_min: stdMin,
            grace_min: graceMin,
            server_time: sNow,
            controller_judge_key: controllerKey,

            // Backward compatibility aliases
            running: true,
            paused: false,
            startTime: sNow,
            elapsedBeforePause: 0,
            activeCode: activeCode,
            stdMin: stdMin,
            graceMin: graceMin
        };
    },

    // Builder: Create clean Paused state
    createPausedState(prevTimerState, customNow) {
        const sNow = (typeof customNow === 'number') ? customNow : this.now();
        const currentElapsed = this.getElapsedSeconds(prevTimerState, sNow);
        return {
            ...prevTimerState,
            status: 'paused',
            paused_at: sNow,
            elapsed_before_pause: currentElapsed,
            server_time: sNow,

            // Backward compatibility aliases
            running: false,
            paused: true,
            elapsedBeforePause: currentElapsed
        };
    },

    // Builder: Create clean Resumed state
    createResumedState(prevTimerState, customNow) {
        const sNow = (typeof customNow === 'number') ? customNow : this.now();
        const baseElapsed = prevTimerState.elapsed_before_pause !== undefined
            ? prevTimerState.elapsed_before_pause
            : (prevTimerState.elapsedBeforePause || 0);

        return {
            ...prevTimerState,
            status: 'running',
            server_started_at: sNow,
            paused_at: null,
            elapsed_before_pause: baseElapsed,
            server_time: sNow,

            // Backward compatibility aliases
            running: true,
            paused: false,
            startTime: sNow - (baseElapsed * 1000),
            elapsedBeforePause: baseElapsed
        };
    },

    // Builder: Create clean Finished state
    createFinishedState(prevTimerState, customNow) {
        const sNow = (typeof customNow === 'number') ? customNow : this.now();
        const finalElapsed = this.getElapsedSeconds(prevTimerState, sNow);
        return {
            ...prevTimerState,
            status: 'finished',
            paused_at: null,
            elapsed_before_pause: finalElapsed,
            final_elapsed: finalElapsed,
            server_time: sNow,

            // Backward compatibility aliases
            running: false,
            paused: false,
            elapsedBeforePause: finalElapsed
        };
    },

    // Format duration string e.g. "4m 12s"
    formatDuration(seconds) {
        const m = Math.floor((seconds || 0) / 60);
        const s = Math.floor((seconds || 0) % 60);
        return `${m}m ${s}s`;
    }
};

if (typeof window !== 'undefined') {
    window.TimerEngine = TimerEngine;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TimerEngine;
}
