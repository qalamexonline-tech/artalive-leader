// ==============================================================================
// FEST MANAGER PRO - PORTAL AUTH & ROUTER
// ==============================================================================

window.addEventListener('DOMContentLoaded', () => {
    // Check connection state
    const indicator = document.getElementById('connectionIndicator');
    const connDot = document.getElementById('conn-dot');
    const connLabel = document.getElementById('conn-label');

    const live = isSupabaseConfigured();
    if (indicator) {
        if (live) {
            indicator.innerHTML = '<span style="color:#16a34a;"><i class="fas fa-check-circle"></i> Connected to Supabase</span>';
        } else {
            indicator.innerHTML = '<span style="color:#d97706;"><i class="fas fa-info-circle"></i> Ready (Local Mock Mode Active)</span>';
        }
    }
    if (connDot) {
        connDot.className = live ? 'conn-dot live' : 'conn-dot mock';
    }
    if (connLabel) {
        connLabel.innerText = live ? 'Supabase Live' : 'Local Mock Mode';
    }

    // Clean up any stale or rogue admin mock hash that may have been mistakenly auto-created
    if (live) {
        try { localStorage.removeItem('FEST_MOCK_ADMIN_HASH'); } catch (e) {}
    }
});

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer') || document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    if (type === 'error') icon = '⚠️';
    const safeMsg = (typeof escapeHtml === 'function') ? escapeHtml(message) : (message || '');
    toast.innerHTML = `<span class="toast__icon">${icon}</span> <span>${safeMsg}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.classList.add('dismissing');
        setTimeout(() => toast.remove(), 200);
    }, 3500);
}

function switchLoginMode(mode) {
    const codeForm = document.getElementById('login-form');
    const adminForm = document.getElementById('admin-login-form');
    const tabCode = document.getElementById('tabCodeLogin');
    const tabAdmin = document.getElementById('tabAdminLogin');

    if (mode === 'admin') {
        if (codeForm) codeForm.classList.add('hidden');
        if (adminForm) adminForm.classList.remove('hidden');
        if (tabCode) {
            tabCode.classList.remove('active');
            tabCode.setAttribute('aria-selected', 'false');
        }
        if (tabAdmin) {
            tabAdmin.classList.add('active');
            tabAdmin.setAttribute('aria-selected', 'true');
        }
        const emailInput = document.getElementById('adminEmail');
        if (emailInput) emailInput.focus();
    } else {
        if (codeForm) codeForm.classList.remove('hidden');
        if (adminForm) adminForm.classList.add('hidden');
        if (tabCode) {
            tabCode.classList.add('active');
            tabCode.setAttribute('aria-selected', 'true');
        }
        if (tabAdmin) {
            tabAdmin.classList.remove('active');
            tabAdmin.setAttribute('aria-selected', 'false');
        }
        const codeInput = document.getElementById('portalCode');
        if (codeInput) codeInput.focus();
    }
}
window.switchLoginMode = switchLoginMode;

function showLoginButtonError(btn, errorMsg = 'Invalid Access Code', defaultHtml = null, inputEl = null) {
    if (!btn) return;
    if (btn._errorTimeout) {
        clearTimeout(btn._errorTimeout);
        btn._errorTimeout = null;
    }
    const restoreHtml = defaultHtml || btn._defaultHtml || 'Continue <i class="fas fa-arrow-right ml-1"></i>';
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

async function handleAdminEmailLogin(e) {
    e.preventDefault();
    const emailInput = document.getElementById('adminEmail');
    const passInput = document.getElementById('adminPassword');
    const email = (emailInput?.value || '').trim();
    const password = passInput?.value || '';
    const btn = document.getElementById('admin-login-btn');
    const defaultBtnHtml = 'Sign In as Admin <i class="fas fa-arrow-right ml-1"></i>';

    if (!email || !password) {
        showLoginButtonError(btn, "Enter Email & Password", defaultBtnHtml, !email ? emailInput : passInput);
        return showToast("Please enter both admin email and password.", "error");
    }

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
        await FestDB.signInAdminWithEmail(email, password);
        showToast("Admin Authenticated! Redirecting...", "success");
        setTimeout(() => window.location.href = 'admin/', 400);
    } catch (err) {
        console.error("Admin Auth Error:", err);
        showLoginButtonError(btn, "Invalid Credentials", defaultBtnHtml, passInput);
        showToast(err.message || "Invalid admin credentials.", "error");
    } finally {
        if (btn && !btn.classList.contains('silm-btn-error')) {
            btn.disabled = false;
            btn.innerHTML = defaultBtnHtml;
        }
    }
}
window.handleAdminEmailLogin = handleAdminEmailLogin;

async function handlePortalLogin(e) {
    e.preventDefault();
    const inputEl = document.getElementById('portalCode');
    const rawInput = (inputEl?.value || '').trim();
    const submitBtn = document.getElementById('login-btn');
    const defaultBtnHtml = 'Continue <i class="fas fa-arrow-right ml-1"></i>';

    if (!rawInput) {
        showLoginButtonError(submitBtn, "Please Enter Code", defaultBtnHtml, inputEl);
        return showToast("Please enter an access code.", "error");
    }

    const codeUpper = rawInput.toUpperCase();
    const codeLower = rawInput.toLowerCase();

    if (submitBtn) {
        if (submitBtn._errorTimeout) {
            clearTimeout(submitBtn._errorTimeout);
            submitBtn._errorTimeout = null;
        }
        submitBtn.classList.remove('silm-btn-error');
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-1"></i> Verifying...';
    }

    // 1. Check Judge Access Code
    if (codeLower.startsWith('judge')) {
        let num = codeLower.replace('judge', '').padStart(2, '0');
        const judgeKey = `JUDGE${num}`;
        sessionStorage.setItem('FEST_SESSION', JSON.stringify({ role: 'judge', judgeKey, judgeCode: codeLower }));
        showToast(`Welcome ${judgeKey}! Redirecting...`, "success");
        setTimeout(() => window.location.href = 'judge/', 400);
        return;
    }

    try {
        // 2. Explicit Team Leader Code Check (starts with 'LEAD')
        if (codeUpper.startsWith('LEAD')) {
            const teams = await FestDB.getTeams();
            const matchedTeam = teams.find(t => (t.leader_access_code || '').toUpperCase() === codeUpper);
            if (matchedTeam) {
                const members = await FestDB.getMembers();
                const leaderMember = members.find(m => m.id === matchedTeam.leader_member_id);
                sessionStorage.setItem('FEST_SESSION', JSON.stringify({
                    role: 'leader',
                    teamId: matchedTeam.id,
                    teamName: matchedTeam.name,
                    teamCode: matchedTeam.code,
                    leaderName: leaderMember ? leaderMember.name : 'Team Leader',
                    leaderMemberId: matchedTeam.leader_member_id
                }));
                showToast(`Welcome Leader (${matchedTeam.name})! Redirecting...`, "success");
                setTimeout(() => window.location.href = 'leader/', 400);
                return;
            } else {
                // Strictly reject invalid/deleted leader codes - NEVER fall through to admin auth
                showLoginButtonError(submitBtn, "Invalid Leader Code", defaultBtnHtml, inputEl);
                showToast("Invalid or deleted leader access code. Please check your credentials.", "error");
                return;
            }
        }

        // 3. Check Member Chest Number from Database
        const members = await FestDB.getMembers();
        const matchedMember = members.find(m => (m.chest_number || '').toUpperCase() === codeUpper);
        if (matchedMember) {
            const teams = await FestDB.getTeams();
            const memberTeam = teams.find(t => t.id === matchedMember.team_id);
            sessionStorage.setItem('FEST_SESSION', JSON.stringify({
                role: 'member',
                memberId: matchedMember.id,
                chestNumber: matchedMember.chest_number,
                memberName: matchedMember.name,
                section: matchedMember.section,
                teamName: memberTeam ? memberTeam.name : 'Independent',
                teamId: matchedMember.team_id
            }));
            showToast(`Welcome ${matchedMember.name}! Redirecting...`, "success");
            setTimeout(() => window.location.href = 'member/', 400);
            return;
        }

        // Check if format looks like a chest number (e.g. A01, S02, J10)
        if (/^[A-Za-z]\d{2,3}$/.test(rawInput)) {
            showLoginButtonError(submitBtn, "Chest No Not Found", defaultBtnHtml, inputEl);
            showToast("Student chest number not found in festival roster.", "error");
            return;
        }

        // 4. Check Server-Side Admin Passcode (Only for authentic admin credentials)
        const isAdmin = await FestDB.verifyAdminPasscode(rawInput);
        if (isAdmin) {
            sessionStorage.setItem('FEST_SESSION', JSON.stringify({
                role: 'admin',
                authMode: 'server_rpc',
                serverVerified: true,
                authenticatedAt: new Date().toISOString()
            }));
            showToast("Admin Authenticated! Redirecting...", "success");
            setTimeout(() => window.location.href = 'admin/', 400);
            return;
        }

        showLoginButtonError(submitBtn, "Invalid Access Code", defaultBtnHtml, inputEl);
        showToast("Invalid access code or credentials. Please try again.", "error");
    } catch (err) {
        console.error("Login verification error:", err);
        showLoginButtonError(submitBtn, "Connection Error", defaultBtnHtml, inputEl);
        showToast("Error verifying credentials. Check connection.", "error");
    } finally {
        if (submitBtn && !submitBtn.classList.contains('silm-btn-error')) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = defaultBtnHtml;
        }
    }
}
