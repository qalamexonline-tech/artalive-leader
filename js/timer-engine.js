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

    // Sync server clock via FestDB or HTTP Date header
    async syncServerClock() {
        if (typeof FestDB !== 'undefined' && typeof FestDB.syncServerClock === 'function') {
            try {
                return await FestDB.syncServerClock();
            } catch (_) {}
        }
        if (typeof fetch === 'function' && typeof navigator !== 'undefined' && navigator.onLine) {
            try {
                const targetUrl = (typeof FEST_CONFIG !== 'undefined' && FEST_CONFIG.SUPABASE_URL)
                    ? FEST_CONFIG.SUPABASE_URL.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '')
                    : ((typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.protocol)) ? window.location.origin : '');
                if (targetUrl) {
                    const t0 = Date.now();
                    const res = await fetch(targetUrl, { method: 'HEAD', cache: 'no-store' });
                    const dateHeader = res.headers.get('date');
                    const t1 = Date.now();
                    if (dateHeader) {
                        const sTime = new Date(dateHeader).getTime();
                        if (!isNaN(sTime) && sTime > 0) {
                            return this.calibrateWithServerTime(sTime, t1 - t0);
                        }
                    }
                }
            } catch (_) {}
        }
        return this._clockOffset;
    },

    // Strict numeric parser: preserves valid 0 values while rejecting null/empty/NaN/negatives
    parseNum(val, fallback) {
        if (val === null || val === undefined || val === '') return fallback;
        const n = Number(val);
        return (Number.isFinite(n) && n >= 0) ? n : fallback;
    },

    // Resolve authoritative standard and grace limits (respects 0 values cleanly)
    getLimits(timerState = null, program = null) {
        const parseNum = (val, fallback) => this.parseNum(val, fallback);

        let stdMin = 5;
        if (timerState && timerState.std_min !== undefined && timerState.std_min !== null && timerState.std_min !== '') {
            stdMin = parseNum(timerState.std_min, 5);
        } else if (timerState && timerState.stdMin !== undefined && timerState.stdMin !== null && timerState.stdMin !== '') {
            stdMin = parseNum(timerState.stdMin, 5);
        } else if (program && program.std_time_minutes !== undefined && program.std_time_minutes !== null && program.std_time_minutes !== '') {
            stdMin = parseNum(program.std_time_minutes, 5);
        }

        let graceMin = 1;
        if (timerState && timerState.grace_min !== undefined && timerState.grace_min !== null && timerState.grace_min !== '') {
            graceMin = parseNum(timerState.grace_min, 1);
        } else if (timerState && timerState.graceMin !== undefined && timerState.graceMin !== null && timerState.graceMin !== '') {
            graceMin = parseNum(timerState.graceMin, 1);
        } else if (program && program.grace_time_minutes !== undefined && program.grace_time_minutes !== null && program.grace_time_minutes !== '') {
            graceMin = parseNum(program.grace_time_minutes, 1);
        }

        const stdSec = Math.round(stdMin * 60);
        const graceSec = Math.round(graceMin * 60);
        const totalAllowed = stdSec + graceSec;

        return { stdMin, graceMin, stdSec, graceSec, totalAllowed };
    },

    // Format non-negative seconds as MM:SS
    formatClock(totalSeconds) {
        const safeSec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
        const m = Math.floor(safeSec / 60).toString().padStart(2, '0');
        const s = (safeSec % 60).toString().padStart(2, '0');
        return `${m}:${s}`;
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

    // Calculate current timer state and visual color classes for unified standard + grace countdown
    calculateState(timerState, customNow, program = null) {
        const { stdMin, graceMin, stdSec, graceSec, totalAllowed } = this.getLimits(timerState, program);
        const activeCode = (timerState && (timerState.active_code || timerState.activeCode)) ? (timerState.active_code || timerState.activeCode) : "WAITING";
        const activeRegId = (timerState && (timerState.active_registration_id || timerState.activeRegistrationId)) ? (timerState.active_registration_id || timerState.activeRegistrationId) : null;
        const controllerKey = (timerState && timerState.controller_judge_key) ? timerState.controller_judge_key : 'JUDGE01';

        const status = (timerState && timerState.status)
            ? timerState.status
            : (timerState && timerState.paused ? 'paused' : (timerState && timerState.running ? 'running' : 'idle'));

        if (!timerState || status === 'idle') {
            return {
                status: 'idle',
                running: false,
                paused: false,
                digits: this.formatClock(totalAllowed),
                colorClass: "timer-green",
                statusLabel: `STAGE READY (${stdMin}+${graceMin} MIN)`,
                activeCode,
                activeRegistrationId: activeRegId,
                controllerJudgeKey: controllerKey,
                remaining: totalAllowed,
                elapsedSec: 0,
                isOverdue: false,
                percentProgress: 0,
                phase: 'idle',
                totalAllowed,
                stdMin,
                graceMin,
                stdSec,
                graceSec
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

        if (elapsedSec < totalAllowed) {
            // Unified continuous countdown across stdSec + graceSec
            remaining = totalAllowed - elapsedSec;
            digits = this.formatClock(remaining);

            if (stdSec > 0 && elapsedSec < stdSec) {
                const stdRemaining = stdSec - elapsedSec;
                if (stdRemaining <= 30) {
                    colorClass = "timer-yellow";
                    statusLabel = isPaused ? "PAUSED (LAST 30s · 1st BELL)" : "WARNING (LAST 30s · 1st BELL)";
                    phase = 'warning';
                } else {
                    colorClass = "timer-green";
                    statusLabel = isPaused ? `PAUSED (${stdMin}m)` : `STANDARD TIME (${stdMin}m)`;
                    phase = 'standard';
                }
            } else if (graceSec > 0) {
                colorClass = "timer-grace-red";
                statusLabel = isPaused ? `PAUSED (GRACE +${graceMin}m)` : `GRACE TIME (+${graceMin}m · BELL RUNG)`;
                phase = 'grace';
            }
        } else {
            // Overdue / Time Expired
            isOverdue = true;
            const overSec = elapsedSec - totalAllowed;
            digits = `-${this.formatClock(overSec)}`;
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
            totalAllowed,
            stdMin,
            graceMin,
            stdSec,
            graceSec
        };
    },

    // Builder: Create clean Running state
    createRunningState(opts = {}) {
        const sNow = (typeof opts.customNow === 'number') ? opts.customNow : (typeof opts.startTime === 'number' ? opts.startTime : this.now());
        const baseLimits = this.getLimits(null, opts.program);
        const stdMin = opts.stdMin !== undefined ? this.parseNum(opts.stdMin, baseLimits.stdMin) : baseLimits.stdMin;
        const graceMin = opts.graceMin !== undefined ? this.parseNum(opts.graceMin, baseLimits.graceMin) : baseLimits.graceMin;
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
