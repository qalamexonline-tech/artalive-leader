// ==============================================================================
// FEST MANAGER PRO - COMPETITION RULES ENGINE (ART ALIVE Protocol)
// Enforces official participation structure:
// Senior: 3 Stage + 4 Non-Stage + 4 Group
// Junior: 2 Stage + 3 Non-Stage + 4 Group
// PLUS: General & Special programmes are outside individual limits.
// ==============================================================================

const RulesEngine = {
    // 0. Section Normalizers & Classifiers (Art Alive: Junior, Senior, General)
    normalizeSection(sec) {
        if (!sec) return 'General';
        const raw = String(sec).trim();
        const s = raw.toLowerCase();
        if (s.includes('sub-junior') || s.includes('sub junior')) return 'Sub Junior';
        if (s.includes('prime') || s === 'senior' || s === 'sr') {
            return 'Senior';
        }
        if (s.includes('core') || s === 'junior' || s === 'jr') {
            return 'Junior';
        }
        if (s.includes('public') || s.includes('general') || s === 'gen' || s === 'open') return 'General';
        return raw;
    },

    isCore(sec) {
        const s = String(sec || '').trim().toLowerCase();
        return (s.includes('core') || s.includes('junior')) && !s.includes('sub-junior') && !s.includes('sub junior');
    },

    isPrime(sec) {
        const s = String(sec || '').trim().toLowerCase();
        return s.includes('prime') || s.includes('senior');
    },

    isPublic(sec) {
        const s = String(sec || '').trim().toLowerCase();
        return s.includes('public') || s.includes('general');
    },

    isOpenSection(sec) {
        const s = String(sec || '').trim().toLowerCase();
        return s.includes('general') || s.includes('public') || s === 'open' || s === 'common' || s === 'all';
    },

    getProgramMaxSquads(prog) {
        if (!prog) return 1;
        // Squads strictly only apply to Group events. Solo events (participants === 1) never have squads!
        const isGroup = this.isGroup ? this.isGroup(prog) : (prog.is_group || (prog.participants && parseInt(prog.participants, 10) > 1));
        if (!isGroup) return 1;
        if (typeof prog.max_squads === 'number' && prog.max_squads >= 1) return prog.max_squads;
        if (typeof prog.max_squads === 'string' && !isNaN(parseInt(prog.max_squads, 10))) {
            const parsed = parseInt(prog.max_squads, 10);
            if (parsed >= 1) return parsed;
        }
        if (prog.special_rules && typeof prog.special_rules === 'string') {
            const m = prog.special_rules.match(/\[squads:(\d+)\]/i);
            if (m && m[1]) {
                const parsed = parseInt(m[1], 10);
                if (parsed >= 1) return parsed;
            }
        }
        if (prog.description && typeof prog.description === 'string') {
            const mDesc = prog.description.match(/\[squads:(\d+)\]/i);
            if (mDesc && mDesc[1]) {
                const parsed = parseInt(mDesc[1], 10);
                if (parsed >= 1) return parsed;
            }
        }
        try {
            if (typeof localStorage !== 'undefined') {
                const raw = localStorage.getItem('FEST_MAX_SQUADS_MAP');
                if (raw) {
                    const map = JSON.parse(raw);
                    if (map && map[prog.id]) return parseInt(map[prog.id], 10) || 1;
                    if (map && prog.code && map[prog.code]) return parseInt(map[prog.code], 10) || 1;
                }
            }
        } catch (e) {}
        return 1;
    },

    // 1. Program Category Classifiers
    isGroup(prog) {
        if (!prog) return false;

        // 1. Explicit format overrides (Primary Data-Driven Policy)
        if (prog.format === 'group') return true;
        if (prog.format === 'individual' || prog.format === 'solo') return false;

        // 2. Explicit boolean flags
        if (prog.is_group === true || prog.isGroup === true) return true;
        if (prog.is_group === false || prog.isGroup === false) return false;

        // 3. Configuration policy: Team Only points + Non-Quota => Collaborative Group
        if (prog.points_attribution === 'team_only' && (prog.quota_type === 'non_quota' || prog.is_free_item === true)) return true;

        // 4. Individual Stage/Non-Stage quota explicitly marked => Solo
        if (prog.quota_type === 'stage_quota' || prog.quota_type === 'non_stage_quota') return false;

        // 5. Participant count logic: 3 or more participants is universally a Group
        const parts = parseInt(prog.participants || prog.max_team_entries || '1', 10);
        if (parts >= 3) return true;

        // Dedicated Solo Speech/Elocution check: solo speech events are never groups
        const nameLower = (prog.name || '').trim().toLowerCase();
        const isSpeechOrElocution = nameLower.includes('speech') || nameLower.includes('elocution') || nameLower.includes('prasangam') || nameLower.includes('prabhashanam') || nameLower.includes('debate');
        if (isSpeechOrElocution && parts <= 1) return false;

        // 6. Dedicated Group / Public type/section/name indicators
        const codeUpper = (prog.code || '').trim().toUpperCase();
        const typ = (prog.type || '').trim().toLowerCase();
        const sec = (prog.section || '').trim().toLowerCase();
        const cat = (prog.category || '').trim().toLowerCase();
        const name = (prog.name || '').trim().toLowerCase();
        if (codeUpper.startsWith('PB') || typ === 'public' || sec.includes('public')) return true;
        if (typ.includes('group') || cat.includes('group') || cat.includes('public') || name.includes('group')) return true;

        // 7. Core Zone (C), Prime Zone (P), Junior (J), Senior (S) events are solo/individual events unless PB
        if (codeUpper.startsWith('C') || codeUpper.startsWith('J') || codeUpper.startsWith('S') || (codeUpper.startsWith('P') && !codeUpper.startsWith('PB'))) return false;

        // 8. Legacy fallback for existing festival 2-member collaborative pairs (G02 removed: Bilingual Speech is solo stage)
        if (['G23', 'G17', 'G09', 'J12', 'J08', 'J07', 'S11'].includes(codeUpper)) return true;

        return false;
    },

    isGeneral(prog) {
        if (!prog) return false;
        const sec = (prog.section || '').trim().toLowerCase();
        const typ = (prog.type || '').trim().toLowerCase();
        const codeUpper = (prog.code || '').trim().toUpperCase();
        // Sub-apps and custom sections like junior/senior/core/prime/high zone/mid zone/low zone are not general
        if (sec.includes('junior') || sec.includes('senior') || sec.includes('core') || sec.includes('prime') || sec.includes('zone')) return false;
        if (codeUpper.startsWith('J') || codeUpper.startsWith('S') || codeUpper.startsWith('C') || (codeUpper.startsWith('P') && !codeUpper.startsWith('PB'))) return false;
        return sec === 'general' || sec === 'public' || sec === 'public zone' || typ === 'public' || (codeUpper.startsWith('G') && sec !== 'senior' && sec !== 'junior');
    },

    isSpecial(prog) {
        if (!prog) return false;
        const typ = (prog.type || '').trim().toLowerCase();
        const desc = (prog.description || '').trim().toLowerCase();
        const name = (prog.name || '').trim().toLowerCase();
        return typ === 'special' || desc.includes('special') || name.includes('special');
    },

    // Check if a programme's points contribute to Individual Championship (Kalaprathibha/Student Champion)
    // Per official festival rules:
    // - Group programmes belong to Team Championship only (NOT individual).
    // - Solo Stage & Non-Stage items (Junior, Senior, General) count for the student.
    isIndividualEligible(prog) {
        if (!prog) return false;
        if (this.isGroup(prog)) return false;
        if (this.isSpecial(prog)) return false;
        if (prog.points_attribution === 'team_only' || prog.points_attribution === 'none') return false;
        if (prog.points_attribution === 'both') return true;
        if (prog.is_free_item === true) return false;
        const typ = (prog.type || '').trim().toLowerCase();
        if (typ === 'public' || typ === 'special') return false;
        // Solo General, Junior, and Senior quota events count for individual championship
        return true;
    },

    // Solo Non-Stage only (no group non-stage)
    isNonStage(prog) {
        if (!prog) return false;
        if (this.isGroup(prog) || this.isSpecial(prog)) return false;
        if (prog.quota_type === 'non_stage_quota') return true;
        if (prog.quota_type === 'stage_quota') return false;
        const typ = (prog.type || '').trim().toLowerCase();
        return typ.includes('non') || typ.includes('off') || typ.includes('written') || typ.includes('exam') || typ.includes('art');
    },

    // Solo Stage only (no group stage)
    isStage(prog) {
        if (!prog) return false;
        if (this.isGroup(prog) || this.isSpecial(prog) || this.isNonStage(prog)) return false;
        if (prog.quota_type === 'stage_quota') return true;
        if (prog.quota_type === 'non_stage_quota') return false;
        const typ = (prog.type || '').trim().toLowerCase();
        const name = (prog.name || '').trim().toLowerCase();
        if (name.includes('speech') || name.includes('elocution') || name.includes('debate') || name.includes('prasangam') || name.includes('prabhashanam')) return true;
        return typ.includes('stage') || typ === '' || typ === 'solo' || typ === 'individual';
    },

    // Check if an event qualifies as exempt from individual quotas (Special, or is_free_item)
    isExempt(typeStr = '', descStr = '', program = null) {
        if (program && program.is_free_item === true) return true;
        if (program && program.quota_type === 'non_quota') return true;
        const combined = `${typeStr || ''} ${descStr || ''}`.toLowerCase();
        return combined.includes('special');
    },

    // Check if event section matches member section
    checkSectionCompatibility(memberSection, program) {
        if (!program) return { compatible: false, reason: "Invalid Programme" };

        const mSec = (memberSection || '').trim().toLowerCase();
        const pSec = (program.section || '').trim().toLowerCase();

        // If programme is open to all sections (General, Public, Open, Common, or Group)
        if (!pSec || this.isOpenSection(pSec) || this.isGroup(program) || (program.type || '').toLowerCase() === 'public') {
            return { compatible: true };
        }

        if (pSec.includes('sub-junior') || pSec.includes('sub junior')) {
            if (!mSec.includes('sub-junior') && !mSec.includes('sub junior')) {
                return { compatible: false, reason: `Section Mismatch: Programme is Sub-Junior, but student is ${this.normalizeSection(memberSection)}` };
            }
            return { compatible: true };
        }

        if (this.isCore(pSec)) {
            if (mSec.includes('sub-junior') || mSec.includes('sub junior') || !this.isCore(mSec)) {
                return { compatible: false, reason: `Section Mismatch: Programme is Core Zone, but student is ${this.normalizeSection(memberSection)}` };
            }
            return { compatible: true };
        }

        if (this.isPrime(pSec)) {
            if (!this.isPrime(mSec)) {
                return { compatible: false, reason: `Section Mismatch: Programme is Prime Zone, but student is ${this.normalizeSection(memberSection)}` };
            }
            return { compatible: true };
        }

        if (mSec !== pSec) {
            return { compatible: false, reason: `Section Mismatch: Programme is ${this.normalizeSection(program.section)}, but student is ${this.normalizeSection(memberSection)}` };
        }

        return { compatible: true };
    },

    // Calculate current participation counts for a member
    calculateParticipationCounts(memberId, allRegistrations, allPrograms, ignoreProgramId = null) {
        let stageCount = 0;
        let nonStageCount = 0;
        let groupCount = 0;
        let generalCount = 0;
        let generalStageCount = 0;   // tracks solo General Stage events (Bonus mode)
        let generalNonStageCount = 0; // tracks solo General Non-Stage events (Bonus mode)
        let specialCount = 0;

        const strMemberId = String(memberId);
        const strIgnoreProgId = ignoreProgramId ? String(ignoreProgramId) : null;

        const memberRegs = (allRegistrations || []).filter(r => {
            if (String(r.member_id) !== strMemberId || r.status === 'cancelled') return false;
            // If checking eligibility for a programme undergoing revision, exclude this revision row from count
            if (strIgnoreProgId && String(r.program_id) === strIgnoreProgId && r.status === 'revision_requested') return false;
            return true;
        });

        // CRITICAL DE-DUPLICATION: A student can never participate in the same programme twice!
        // De-duplicate by program_id so draft state or DB duplicate records never inflate the quota.
        const countedProgIds = new Set();

        memberRegs.forEach(reg => {
            const regProgId = String(reg.program_id);
            if (countedProgIds.has(regProgId)) return;
            countedProgIds.add(regProgId);

            const prog = (allPrograms || []).find(p => String(p.id) === regProgId);
            if (prog) {
                const progNameLower = (prog.name || '').toLowerCase();
                const isSpeech = progNameLower.includes('speech') || progNameLower.includes('elocution') || progNameLower.includes('debate') || progNameLower.includes('prasangam') || progNameLower.includes('prabhashanam');
                const isSoloSpeech = isSpeech && !RulesEngine.isGroup(prog);

                // Free / non-quota programmes are exempt from Stage and Non-Stage quota (unless it is a solo speech event without explicit is_free_item)
                if ((prog.quota_type === 'non_quota' || prog.is_free_item === true) && !isSoloSpeech) {
                    if (RulesEngine.isGroup(prog)) {
                        groupCount++;
                    }
                    return;
                }

                // Bonus mode: track General section solo quota separately
                const isGenProg = RulesEngine.isGeneral(prog) && !RulesEngine.isGroup(prog);
                const generalMode = (typeof window !== 'undefined' && window.gGeneralMode) ? window.gGeneralMode : (typeof localStorage !== 'undefined' ? (localStorage.getItem('FEST_GENERAL_MODE') || 'integrated') : 'integrated');

                if (prog.quota_type === 'stage_quota') {
                    if (isGenProg && generalMode === 'bonus') {
                        generalStageCount++;
                    } else {
                        stageCount++;
                    }
                    return;
                }
                if (prog.quota_type === 'non_stage_quota') {
                    if (isGenProg && generalMode === 'bonus') {
                        generalNonStageCount++;
                    } else {
                        nonStageCount++;
                    }
                    return;
                }

                if (RulesEngine.isSpecial(prog)) {
                    specialCount++;
                } else if (RulesEngine.isGroup(prog)) {
                    groupCount++;
                } else if (RulesEngine.isNonStage(prog)) {
                    nonStageCount++;
                } else if (RulesEngine.isStage(prog)) {
                    stageCount++;
                }
                if (RulesEngine.isGeneral(prog)) {
                    generalCount++;
                }
            }
        });

        return {
            stage: stageCount,
            nonStage: nonStageCount,
            group: groupCount,
            stageCount,
            nonStageCount,
            groupCount,
            generalCount,
            generalStageCount,
            generalNonStageCount,
            specialCount,
            totalCounted: stageCount + nonStageCount + groupCount,
            totalAll: countedProgIds.size
        };
    },

    // Find all team members who have 0 event registrations (ART ALIVE Rule: min 1 event per member)
    getUnenrolledMembers(teamMembers, allRegistrations) {
        if (!teamMembers || !allRegistrations) return [];
        return teamMembers.filter(m => {
            const hasReg = allRegistrations.some(r => String(r.member_id) === String(m.id) && r.status !== 'cancelled');
            return !hasReg;
        });
    },

    // Validate if member is eligible to register for a program
    validateEligibility(member, newProgram, allRegistrations, allPrograms, rulesList, currentTeamMembers = [], selectedMemberIds = new Set()) {
        if (!member) return { allowed: false, reason: "Invalid Member" };
        if (!newProgram) return { allowed: false, reason: "Invalid Program" };

        const strMemId = String(member.id);
        const strNewProgId = String(newProgram.id);

        // 1. Check duplicate registration (exclude revision_requested for this event so leader can resubmit)
        const alreadyRegistered = (allRegistrations || []).some(
            r => String(r.member_id) === strMemId && 
                 String(r.program_id) === strNewProgId && 
                 r.status !== 'cancelled' && 
                 r.status !== 'revision_requested'
        );
        if (alreadyRegistered) {
            return { allowed: false, reason: "Student is already registered for this event." };
        }

        // 2. Check section compatibility
        const sectionCheck = RulesEngine.checkSectionCompatibility(member.section, newProgram);
        if (!sectionCheck.compatible) {
            return { allowed: false, reason: sectionCheck.reason };
        }

        // 3. Check Team Participant Limit for this Event (Art Alive Protocol, multi-squad aware)
        const maxPerTeam = parseInt(newProgram.max_team_entries || newProgram.group_members_limit || 1, 10);
        const maxSquads = this.getProgramMaxSquads ? this.getProgramMaxSquads(newProgram) : 1;
        const maxTeamTotal = maxPerTeam * maxSquads;
        if (member.team_id && allRegistrations) {
            const teamMemberIds = new Set((currentTeamMembers || []).map(m => String(m.id)));
            const existingTeamRegs = (allRegistrations || []).filter(r => 
                String(r.program_id) === strNewProgId && 
                r.status !== 'cancelled' && 
                r.status !== 'revision_requested' && 
                teamMemberIds.has(String(r.member_id))
            );

            let currentlySelectedCount = 0;
            const selSet = (selectedMemberIds && typeof selectedMemberIds.forEach === 'function')
                ? selectedMemberIds
                : new Set(Array.isArray(selectedMemberIds) ? selectedMemberIds : []);
            selSet.forEach(id => {
                const strId = String(id);
                if (strId !== strMemId && teamMemberIds.has(strId)) {
                    currentlySelectedCount++;
                }
            });

            if (maxSquads > 1 && currentlySelectedCount >= maxPerTeam) {
                return {
                    allowed: false,
                    reason: `Squad limit reached: Max ${maxPerTeam} participant${maxPerTeam > 1 ? 's' : ''} allowed per squad.`
                };
            }

            // De-duplicate unique existing team participants
            const uniqueExistingTeamMemberIds = new Set(existingTeamRegs.map(r => String(r.member_id)));
            const totalTeamEntries = uniqueExistingTeamMemberIds.size + currentlySelectedCount;
            if (totalTeamEntries >= maxTeamTotal) {
                return {
                    allowed: false,
                    reason: `Team limit reached: Max ${maxTeamTotal} participant${maxTeamTotal > 1 ? 's' : ''} allowed per team for this event.`
                };
            }
        }

        // 4. Resolve dynamic rule limits for member's section
        const memberSec = (member.section || member.category || 'General').trim().toLowerCase();
        const isCore = this.isCore(memberSec);
        const defaultLimits = {
            max_stage_items: isCore ? 2 : 3,
            max_non_stage_items: isCore ? 3 : 4,
            max_group_items: 4
        };

        // First find rule by exact or contains match with member's section name
        const safeRules = Array.isArray(rulesList) ? rulesList : (typeof rulesList === 'object' && rulesList !== null ? Object.values(rulesList) : []);

        let matchingRule = safeRules.find(r => {
            const s = (r.section || '').trim().toLowerCase();
            return s === memberSec || s.includes(memberSec) || memberSec.includes(s);
        });
        if (!matchingRule) {
            matchingRule = safeRules.find(r => {
                const s = (r.section || '').toLowerCase();
                return isCore ? (s.includes('core') || s.includes('junior')) : (s.includes('prime') || s.includes('senior'));
            }) || defaultLimits;
        }
        const limits = {
            max_stage_items: matchingRule.max_stage_items !== undefined ? matchingRule.max_stage_items : defaultLimits.max_stage_items,
            max_non_stage_items: matchingRule.max_non_stage_items !== undefined ? matchingRule.max_non_stage_items : defaultLimits.max_non_stage_items,
            max_group_items: matchingRule.max_group_items !== undefined ? matchingRule.max_group_items : defaultLimits.max_group_items
        };

        const counts = RulesEngine.calculateParticipationCounts(member.id, allRegistrations, allPrograms, newProgram?.id);

        // 4a. General Section — Bonus Quota Mode: enforce separate General limits
        const generalMode = (typeof window !== 'undefined' && window.gGeneralMode) ? window.gGeneralMode : (typeof localStorage !== 'undefined' ? (localStorage.getItem('FEST_GENERAL_MODE') || 'integrated') : 'integrated');
        if (generalMode === 'bonus' && RulesEngine.isGeneral(newProgram) && !RulesEngine.isGroup(newProgram) && !RulesEngine.isSpecial(newProgram)) {
            // Find General rule from rulesList
            const genRule = safeRules.find(r => (r.section || '').toLowerCase() === 'general');
            const genStageLimit = genRule ? (genRule.max_stage_items !== undefined ? genRule.max_stage_items : 2) : 2;
            const genNonStageLimit = genRule ? (genRule.max_non_stage_items !== undefined ? genRule.max_non_stage_items : 3) : 3;
            const isGenStage = newProgram.quota_type === 'stage_quota' || (!newProgram.quota_type && RulesEngine.isStage(newProgram));
            const isGenNonStage = newProgram.quota_type === 'non_stage_quota' || (!newProgram.quota_type && RulesEngine.isNonStage(newProgram));
            if (isGenStage && counts.generalStageCount >= genStageLimit) {
                return {
                    allowed: false,
                    reason: `General Bonus Quota: Stage limit reached! Already in ${counts.generalStageCount} of ${genStageLimit} allowed General Stage items.`,
                    counts, limits
                };
            }
            if (isGenNonStage && counts.generalNonStageCount >= genNonStageLimit) {
                return {
                    allowed: false,
                    reason: `General Bonus Quota: Non-Stage limit reached! Already in ${counts.generalNonStageCount} of ${genNonStageLimit} allowed General Non-Stage items.`,
                    counts, limits
                };
            }
            return { allowed: true, isGeneralBonus: true, counts, limits };
        }

        // 4b. Group Programmes: Capped at student's max_group_items (Group items do NOT touch Stage/Non-Stage quota!)
        if (RulesEngine.isGroup(newProgram)) {
            if (counts.groupCount >= limits.max_group_items) {
                return {
                    allowed: false,
                    reason: `${this.normalizeSection(member.section)} Group Limit Reached! Already in ${counts.groupCount} of ${limits.max_group_items} allowed group items.`,
                    counts,
                    limits
                };
            }
            return {
                allowed: true,
                isGroup: true,
                counts,
                limits
            };
        }

        // 4c. Non-quota or is_free_item programmes bypass individual Stage / Non-Stage quota limits (unless it is a solo speech item without explicit is_free_item)
        const newProgName = (newProgram.name || '').toLowerCase();
        const isSoloSpeechItem = (newProgName.includes('speech') || newProgName.includes('elocution') || newProgName.includes('debate') || newProgName.includes('prasangam') || newProgName.includes('prabhashanam')) && !RulesEngine.isGroup(newProgram);
        if ((newProgram.is_free_item === true || newProgram.quota_type === 'non_quota') && (!isSoloSpeechItem || newProgram.is_free_item === true)) {
            return {
                allowed: true,
                isFreeItem: true,
                exempt: true,
                reason: "Free / Non-Quota Item — exempt from individual participation limits",
                counts,
                limits
            };
        }

        // 5. Special Programmes: Non-countable for individual participation limits
        if (RulesEngine.isSpecial(newProgram)) {
            return {
                allowed: true,
                isSpecial: true,
                exempt: true,
                reason: "Special Programme - Non-countable for individual limits (Team points only)",
                counts,
                limits
            };
        }

        // 8. Non-Stage Programmes: Capped at Max 4 for Senior and Max 3 for Junior (or custom quota)
        const isNonStageQuota = newProgram.quota_type === 'non_stage_quota' || (!newProgram.quota_type && RulesEngine.isNonStage(newProgram));
        if (isNonStageQuota) {
            if (counts.nonStageCount >= limits.max_non_stage_items) {
                return {
                    allowed: false,
                    reason: `${member.section} Non-Stage Limit Reached! Already in ${counts.nonStageCount} of ${limits.max_non_stage_items} allowed non-stage items.`,
                    counts,
                    limits
                };
            }
            return {
                allowed: true,
                isNonStage: true,
                counts,
                limits
            };
        }

        // 9. Stage Programmes: Capped at Max 3 for Senior and Max 2 for Junior (or custom quota)
        const isStageQuota = newProgram.quota_type === 'stage_quota' || (!newProgram.quota_type && RulesEngine.isStage(newProgram));
        if (isStageQuota) {
            if (counts.stageCount >= limits.max_stage_items) {
                return {
                    allowed: false,
                    reason: `${member.section} Stage Limit Reached! Already in ${counts.stageCount} of ${limits.max_stage_items} allowed stage items.`,
                    counts,
                    limits
                };
            }
            return {
                allowed: true,
                isStage: true,
                counts,
                limits
            };
        }

        return {
            allowed: true,
            counts,
            limits
        };
    },

    // --------------------------------------------------------------------------
    // 10. CRITERIA PARSING & 5-MODE CONFIGURABLE SCORING ENGINE
    // Normalizes judge evaluations across criteria and supports 5 admin modes
    // while ALWAYS recording and displaying the candidate's exact performance mark.
    // --------------------------------------------------------------------------
    SCORING_MODES: {
        scale_10_clean: {
            id: 'scale_10_clean',
            name: '10-Point Scale (Smart Decimals)',
            badge: 'Recommended',
            icon: 'fa-sliders-h',
            accent: 'blue',
            desc: 'Drops .0 on whole numbers (9.0 → 9), preserves clean decimals (8.3). Exact score out of 10 awarded.',
            example: '1st: 9 pts · 2nd: 8.3 pts · 3rd: 7.5 pts'
        },
        place_10_7_5: {
            id: 'place_10_7_5',
            name: 'Standard Placement Points (10 - 7 - 5)',
            badge: 'Stage Standard',
            icon: 'fa-trophy',
            accent: 'amber',
            desc: 'Fixed whole points: 1st (10), 2nd (7), 3rd (5). Exact candidate performance mark is always recorded & displayed.',
            example: '1st: 10 pts · 2nd: 7 pts · 3rd: 5 pts'
        },
        place_5_3_1: {
            id: 'place_5_3_1',
            name: 'Classic Placement Points (5 - 3 - 1)',
            badge: 'Traditional',
            icon: 'fa-medal',
            accent: 'teal',
            desc: 'Fixed whole points: 1st (5), 2nd (3), 3rd (1). Exact candidate performance mark is always recorded & displayed.',
            example: '1st: 5 pts · 2nd: 3 pts · 3rd: 1 pt'
        },
        scale_10_rounded: {
            id: 'scale_10_rounded',
            name: 'Whole Numbers (Nearest Integer)',
            badge: 'Whole Numbers',
            icon: 'fa-hashtag',
            accent: 'indigo',
            desc: 'Rounds to nearest whole integer with Smart Anti-Collision so higher ranks always earn strictly more points unless tied.',
            example: '1st: 9 pts · 2nd: 8 pts · 3rd: 7 pts'
        },
        scale_100: {
            id: 'scale_100',
            name: '100-Point Full Percentage Scale',
            badge: 'Raw Percentage',
            icon: 'fa-percent',
            accent: 'emerald',
            desc: 'Full 100-point direct percentage average across judges without trailing .0.',
            example: '1st: 90 pts · 2nd: 83.5 pts · 3rd: 75 pts'
        },
        scale_10_cumulative: {
            id: 'scale_10_cumulative',
            name: 'Cumulative Judges Sum (Total Marks)',
            badge: 'Judges Sum',
            icon: 'fa-calculator',
            accent: 'cyan',
            desc: 'Judges score out of 10. The final score is the direct cumulative sum of all judges marks (e.g. 6 + 5 = 11 pts).',
            example: '1st: 18 pts (9+9) · 2nd: 15 pts (8+7) · 3rd: 13 pts (7+6)'
        },
        grade_a_b_c: {
            id: 'grade_a_b_c',
            name: 'Festival Letter Grade Points (A=5, B=3, C=1)',
            badge: 'Grade Mode',
            icon: 'fa-certificate',
            accent: 'orange',
            desc: 'Points awarded by earned Letter Grade: A (≥80% → 5 pts), B (≥60% → 3 pts), C (≥50% → 1 pt).',
            example: 'A Grade: 5 pts · B Grade: 3 pts · C Grade: 1 pt'
        },
        arts_alive_composite: {
            id: 'arts_alive_composite',
            name: 'Art Alive Composite (Grade Marks + Position Marks)',
            badge: 'Art Alive Official',
            icon: 'fa-layer-group',
            accent: 'violet',
            desc: '100-point grading system combining member-count Grade Marks (1, 2, 3, 4–5 members & Digital Magazine) with Position Marks (+5 / +3 / +1).',
            example: '1st + A+ (Solo): 11 pts · 2nd + A (Solo): 8 pts · 1st + A+ (4–5): 23 pts · 1st + A+ (Dig. Mag): 30 pts'
        }
    },

    COMPOSITE_CONFIG_STORAGE_KEY: 'FEST_COMPOSITE_SCORING_CONFIG_V1',

    DEFAULT_COMPOSITE_CONFIG: {
        thresholds: { 'A+': 90, 'A': 80, 'B': 65, 'C': 50 },
        gradeTable: {
            '1':                { 'A+': 6,  'A': 5,  'B': 3,  'C': 1 },
            '2':                { 'A+': 7,  'A': 6,  'B': 4,  'C': 2 },
            '3':                { 'A+': 10, 'A': 9,  'B': 6,  'C': 3 },
            '4_5':              { 'A+': 18, 'A': 15, 'B': 10, 'C': 5 },
            'digital_magazine': { 'A+': 25, 'A': 20, 'B': 12, 'C': 6 }
        },
        positionPoints: { 1: 5, 2: 3, 3: 1 }
    },

    COMPOSITE_GRADE_TABLE: {
        '1':                { 'A+': 6,  'A': 5,  'B': 3,  'C': 1 },
        '2':                { 'A+': 7,  'A': 6,  'B': 4,  'C': 2 },
        '3':                { 'A+': 10, 'A': 9,  'B': 6,  'C': 3 },
        '4_5':              { 'A+': 18, 'A': 15, 'B': 10, 'C': 5 },
        'digital_magazine': { 'A+': 25, 'A': 20, 'B': 12, 'C': 6 }
    },

    COMPOSITE_POSITION_POINTS: {
        1: 5,
        2: 3,
        3: 1
    },

    _cachedCompositeConfig: null,

    _toNonNegPts(val, fallback) {
        if (val === '' || val === null || val === undefined) return fallback;
        const n = parseFloat(val);
        if (isNaN(n) || n < 0) return fallback;
        return Math.round(n * 100) / 100;
    },

    normalizeCompositeConfig(raw) {
        const def = this.DEFAULT_COMPOSITE_CONFIG;
        const src = (raw && typeof raw === 'object') ? raw : {};
        const tSrc = (src.thresholds && typeof src.thresholds === 'object') ? src.thresholds : {};
        const gSrc = (src.gradeTable && typeof src.gradeTable === 'object') ? src.gradeTable : {};
        const pSrc = (src.positionPoints && typeof src.positionPoints === 'object') ? src.positionPoints : {};

        const clampPct = (v, fb) => {
            if (v === '' || v === null || v === undefined) return fb;
            const n = parseFloat(v);
            if (isNaN(n)) return fb;
            return Math.max(0, Math.min(100, Math.round(n * 100) / 100));
        };

        let ap = clampPct(tSrc['A+'], def.thresholds['A+']);
        let a  = clampPct(tSrc['A'],  def.thresholds['A']);
        let b  = clampPct(tSrc['B'],  def.thresholds['B']);
        let c  = clampPct(tSrc['C'],  def.thresholds['C']);
        // Keep descending order safe if malformed data arrives
        if (a > ap) a = ap;
        if (b > a) b = a;
        if (c > b) c = b;

        const tiers = ['1', '2', '3', '4_5', 'digital_magazine'];
        const grades = ['A+', 'A', 'B', 'C'];
        const gradeTable = {};
        tiers.forEach(tier => {
            const rowSrc = (gSrc[tier] && typeof gSrc[tier] === 'object') ? gSrc[tier] : {};
            const rowDef = def.gradeTable[tier];
            gradeTable[tier] = {};
            grades.forEach(gr => {
                gradeTable[tier][gr] = this._toNonNegPts(rowSrc[gr], rowDef[gr]);
            });
        });

        const positionPoints = {
            1: this._toNonNegPts(pSrc[1] ?? pSrc['1'], def.positionPoints[1]),
            2: this._toNonNegPts(pSrc[2] ?? pSrc['2'], def.positionPoints[2]),
            3: this._toNonNegPts(pSrc[3] ?? pSrc['3'], def.positionPoints[3])
        };

        return {
            thresholds: { 'A+': ap, 'A': a, 'B': b, 'C': c },
            gradeTable,
            positionPoints
        };
    },

    syncCompositeRefs(cfg) {
        const tiers = ['1', '2', '3', '4_5', 'digital_magazine'];
        const grades = ['A+', 'A', 'B', 'C'];
        tiers.forEach(tier => {
            if (!this.COMPOSITE_GRADE_TABLE[tier]) this.COMPOSITE_GRADE_TABLE[tier] = {};
            grades.forEach(gr => {
                this.COMPOSITE_GRADE_TABLE[tier][gr] = cfg.gradeTable[tier][gr];
            });
        });
        this.COMPOSITE_POSITION_POINTS[1] = cfg.positionPoints[1];
        this.COMPOSITE_POSITION_POINTS[2] = cfg.positionPoints[2];
        this.COMPOSITE_POSITION_POINTS[3] = cfg.positionPoints[3];

        if (this.SCORING_MODES && this.SCORING_MODES.arts_alive_composite) {
            const p = cfg.positionPoints;
            const g = cfg.gradeTable;
            const fmt = this.formatPointNumber ? (v) => this.formatPointNumber(v) : (v) => String(v);
            this.SCORING_MODES.arts_alive_composite.desc =
                `100-point grading system combining member-count Grade Marks (1, 2, 3, 4–5 members & Digital Magazine) with Position Marks (+${fmt(p[1])} / +${fmt(p[2])} / +${fmt(p[3])}).`;
            this.SCORING_MODES.arts_alive_composite.example =
                `1st + A+ (Solo): ${fmt(p[1] + g['1']['A+'])} pts · 2nd + A (Solo): ${fmt(p[2] + g['1']['A'])} pts · 1st + A+ (4–5): ${fmt(p[1] + g['4_5']['A+'])} pts · 1st + A+ (Dig. Mag): ${fmt(p[1] + g['digital_magazine']['A+'])} pts`;
        }
    },

    getCompositeConfig() {
        if (typeof window !== 'undefined' && window.gCompositeScoringConfig && typeof window.gCompositeScoringConfig === 'object') {
            const norm = this.normalizeCompositeConfig(window.gCompositeScoringConfig);
            this._cachedCompositeConfig = norm;
            this.syncCompositeRefs(norm);
            return norm;
        }
        if (this._cachedCompositeConfig) {
            return this._cachedCompositeConfig;
        }
        if (typeof localStorage !== 'undefined') {
            try {
                const raw = localStorage.getItem(this.COMPOSITE_CONFIG_STORAGE_KEY);
                if (raw) {
                    const norm = this.normalizeCompositeConfig(JSON.parse(raw));
                    this._cachedCompositeConfig = norm;
                    this.syncCompositeRefs(norm);
                    return norm;
                }
            } catch (_) {}
        }
        const defNorm = this.normalizeCompositeConfig(this.DEFAULT_COMPOSITE_CONFIG);
        this.syncCompositeRefs(defNorm);
        return defNorm;
    },

    setCompositeConfig(rawCfg) {
        const norm = this.normalizeCompositeConfig(rawCfg);
        this._cachedCompositeConfig = norm;
        this.syncCompositeRefs(norm);
        if (typeof window !== 'undefined') {
            window.gCompositeScoringConfig = norm;
        }
        if (typeof localStorage !== 'undefined') {
            try {
                localStorage.setItem(this.COMPOSITE_CONFIG_STORAGE_KEY, JSON.stringify(norm));
            } catch (_) {}
        }
        return norm;
    },

    previewCompositeChampionships(draftCfg, programs, registrations, members, teams, scores, disciplineScores, explicitPointsScope = null) {
        const prevCached = this._cachedCompositeConfig;
        const prevWin = (typeof window !== 'undefined') ? window.gCompositeScoringConfig : undefined;
        const prevHadWin = (typeof window !== 'undefined') && Object.prototype.hasOwnProperty.call(window, 'gCompositeScoringConfig');
        try {
            const norm = this.normalizeCompositeConfig(draftCfg);
            this._cachedCompositeConfig = norm;
            if (typeof window !== 'undefined') window.gCompositeScoringConfig = norm;
            return this.calculateChampionships(programs, registrations, members, teams, scores, disciplineScores, 'arts_alive_composite', explicitPointsScope);
        } finally {
            this._cachedCompositeConfig = prevCached;
            if (typeof window !== 'undefined') {
                if (prevHadWin) window.gCompositeScoringConfig = prevWin;
                else delete window.gCompositeScoringConfig;
            }
            const restoreCfg = prevCached || this.DEFAULT_COMPOSITE_CONFIG;
            this.syncCompositeRefs(this.normalizeCompositeConfig(restoreCfg));
        }
    },

    // --------------------------------------------------------------------------
    // 10B. CHAMPIONSHIP POINT ACCUMULATION SCOPES
    // Governs whether team championship points are awarded to Podium (Top 3) only,
    // or to All Graded / Qualified candidates (A, B, C grades count to team).
    // --------------------------------------------------------------------------
    POINTS_SCOPES: {
        top3_only: {
            id: 'top3_only',
            name: 'Podium Positions Only (Top 3 Count)',
            badge: 'Standard',
            desc: 'Only candidates who finish in the top 3 (Rank 1, 2, or 3) award championship points to their teams. Rank 4 and below receive 0 team points.',
            shortDesc: 'Only Rank 1, 2, 3 earn team points'
        },
        all_graded: {
            id: 'all_graded',
            name: 'All Graded Participants Count (A+, A, B, C Grades)',
            badge: 'Inclusive / Arts Standard',
            desc: 'Every participant who earns a letter grade or qualifying score contributes grade/points to their team regardless of rank (position bonus still applies to Top 3).',
            shortDesc: 'All candidates with grades/points earn team points'
        }
    },

    _cachedPointsScope: null,

    getActivePointsScope() {
        // 1. Authoritative: Live database configuration from server (window.gFestConfig)
        if (typeof window !== 'undefined' && window.gFestConfig && window.gFestConfig.team_points_scope && this.POINTS_SCOPES[window.gFestConfig.team_points_scope]) {
            this._cachedPointsScope = window.gFestConfig.team_points_scope;
            try { localStorage.setItem('FEST_POINTS_SCOPE', window.gFestConfig.team_points_scope); } catch (_) {}
            return window.gFestConfig.team_points_scope;
        }
        // 2. In-memory runtime cache
        if (this._cachedPointsScope && this.POINTS_SCOPES[this._cachedPointsScope]) {
            return this._cachedPointsScope;
        }
        // 3. Local device cache
        if (typeof localStorage !== 'undefined') {
            const saved = localStorage.getItem('FEST_POINTS_SCOPE');
            if (saved && this.POINTS_SCOPES[saved]) {
                this._cachedPointsScope = saved;
                return saved;
            }
        }
        // 4. Authoritative festival official default: Top 3 Podium
        return 'top3_only';
    },

    setActivePointsScope(scope) {
        if (this.POINTS_SCOPES && this.POINTS_SCOPES[scope]) {
            this._cachedPointsScope = scope;
            if (typeof localStorage !== 'undefined') {
                try { localStorage.setItem('FEST_POINTS_SCOPE', scope); } catch (e) {}
            }
            return true;
        }
        return false;
    },

    // Clean number formatter: removes annoying .0 (e.g. 9.0 -> "9", but 8.3 stays "8.3", 8.35 stays "8.35")
    formatPointNumber(val) {
        const num = parseFloat(val);
        if (isNaN(num)) return '0';
        if (Math.abs(num - Math.round(num)) < 0.0001) {
            return Math.round(num).toString();
        }
        const rounded2 = Math.round(num * 100) / 100;
        return rounded2.toString();
    },

    _cachedScoringMode: null,

    getActiveScoringMode() {
        // 1. Authoritative: Live database configuration from server (window.gFestConfig)
        if (typeof window !== 'undefined' && window.gFestConfig && window.gFestConfig.scoring_mode && this.SCORING_MODES[window.gFestConfig.scoring_mode]) {
            this._cachedScoringMode = window.gFestConfig.scoring_mode;
            try { localStorage.setItem('FEST_SCORING_MODE', window.gFestConfig.scoring_mode); } catch (_) {}
            return window.gFestConfig.scoring_mode;
        }
        // 2. In-memory runtime cache
        if (this._cachedScoringMode && this.SCORING_MODES[this._cachedScoringMode]) {
            return this._cachedScoringMode;
        }
        // 3. Local device cache
        if (typeof localStorage !== 'undefined') {
            const saved = localStorage.getItem('FEST_SCORING_MODE');
            if (saved && this.SCORING_MODES[saved]) {
                this._cachedScoringMode = saved;
                return saved;
            }
        }
        // 4. Authoritative festival official default: Art Alive Composite
        return 'arts_alive_composite';
    },

    setActiveScoringMode(mode) {
        if (this.SCORING_MODES && this.SCORING_MODES[mode]) {
            this._cachedScoringMode = mode;
            if (typeof localStorage !== 'undefined') {
                try { localStorage.setItem('FEST_SCORING_MODE', mode); } catch (e) {}
            }
            return true;
        }
        return false;
    },

    getScoringScale(explicitMode = null) {
        const mode = explicitMode || this.getActiveScoringMode();
        return (mode === 'scale_100' || mode === 'arts_alive_composite') ? 100 : 10;
    },

    isDigitalMagazine(program) {
        if (!program) return false;
        const text = `${program.name || ''} ${program.code || ''} ${program.category || ''} ${program.competition_method || ''} ${program.description || ''} ${program.special_rules || ''}`.toLowerCase();
        return text.includes('digital magazine') ||
               text.includes('digital_magazine') ||
               text.includes('digital-magazine') ||
               text.includes('ഡിജിറ്റൽ മാഗസിൻ') ||
               (text.includes('digital') && text.includes('magazine')) ||
               (text.includes('ഡിജിറ്റൽ') && text.includes('മാഗസിൻ'));
    },

    getCompositeGradeTier(program, cand = null) {
        if (this.isDigitalMagazine(program)) {
            return 'digital_magazine';
        }
        const rawParts = String((program && (program.participants || program.max_team_entries || program.group_members_limit)) || '1').trim();
        const nums = rawParts.match(/\d+/g);
        const progMax = (nums && nums.length > 0) ? Math.max(...nums.map(n => parseInt(n, 10))) : 1;
        const siblingCount = (cand && cand.reg && Array.isArray(cand.reg._siblingRegs))
            ? cand.reg._siblingRegs.filter(sr => sr && sr.status !== 'cancelled').length
            : 0;
        const memberCount = Math.max(progMax, siblingCount, 1);

        if (memberCount >= 4) return '4_5';
        if (memberCount === 3) return '3';
        if (memberCount === 2) return '2';
        return '1';
    },

    getCompositeGradePoints(program, cand, percentage) {
        const cfg = this.getCompositeConfig();
        const tier = this.getCompositeGradeTier(program, cand);
        const gradeObj = this.computeGrade(percentage, 'arts_alive_composite');
        const tierTable = (cfg.gradeTable && cfg.gradeTable[tier]) || cfg.gradeTable['1'];
        const rawPts = (gradeObj && gradeObj.letter && Object.prototype.hasOwnProperty.call(tierTable, gradeObj.letter))
            ? tierTable[gradeObj.letter]
            : 0;
        const gradePoints = (rawPts !== undefined && rawPts !== null && !isNaN(rawPts)) ? Number(rawPts) : 0;
        return {
            tier,
            gradeLetter: gradeObj ? gradeObj.letter : '-',
            gradePoints
        };
    },

    normalizeCriteriaForScale(criteria, activeScale = 100) {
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
    },

    parseJudgingCriteria(programOrCriteria, explicitScale = null) {
        if (!programOrCriteria) return [];

        const mode = this.getActiveScoringMode();
        const activeScale = explicitScale || this.getScoringScale(mode);

        // 1. If passed an array directly (e.g. criteria snapshot)
        if (Array.isArray(programOrCriteria)) {
            const raw = programOrCriteria.map(c => ({
                name: (c.name || '').trim(),
                max: parseFloat(c.max) || 10
            }));
            return this.normalizeCriteriaForScale(raw, activeScale);
        }

        // 2. If passed a program object with an existing criteria_snapshot or array judging_criteria
        if (typeof programOrCriteria === 'object' && programOrCriteria !== null) {
            if (Array.isArray(programOrCriteria.criteria_snapshot) && programOrCriteria.criteria_snapshot.length > 0) {
                const raw = programOrCriteria.criteria_snapshot.map(c => ({
                    name: (c.name || '').trim(),
                    max: parseFloat(c.max) || 10
                }));
                return this.normalizeCriteriaForScale(raw, activeScale);
            }
            if (Array.isArray(programOrCriteria.judging_criteria)) {
                const raw = programOrCriteria.judging_criteria.map(c => ({
                    name: (c.name || '').trim(),
                    max: parseFloat(c.max) || 10
                }));
                return this.normalizeCriteriaForScale(raw, activeScale);
            }
            programOrCriteria = programOrCriteria.judging_criteria || '';
        }

        // 3. If string is JSON formatted array (e.g. serialized criteria_snapshot)
        if (typeof programOrCriteria === 'string') {
            const trimmed = programOrCriteria.trim();
            if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
                try {
                    const parsedJson = JSON.parse(trimmed);
                    if (Array.isArray(parsedJson) && parsedJson.length > 0 && parsedJson[0].name) {
                        const raw = parsedJson.map(c => ({
                            name: (c.name || '').trim(),
                            max: parseFloat(c.max) || 10
                        }));
                        return this.normalizeCriteriaForScale(raw, activeScale);
                    }
                } catch (e) {}
            }
            programOrCriteria = trimmed;
        }

        if (typeof programOrCriteria !== 'string' || !programOrCriteria.trim()) return [{ name: 'Performance', max: activeScale }];

        const parts = programOrCriteria.split(/[,;\u060C\u061B\n]+/).map(s => s.trim()).filter(Boolean);
        const criteria = [];
        let totalExplicit = 0;
        let hasExplicitNumber = false;

        parts.forEach(part => {
            const match = part.match(/^(.+?)(?:[\(:=\-]\s*(\d+(?:\.\d+)?)\s*\)?|\s+(\d+(?:\.\d+)?))$/);
            if (match) {
                const name = match[1].trim();
                const max = parseFloat(match[2] || match[3] || 10);
                if (name) {
                    criteria.push({ name, max });
                    totalExplicit += max;
                    hasExplicitNumber = true;
                }
            } else {
                criteria.push({ name: part.replace(/[\(\)]/g, '').trim(), max: 10 });
            }
        });

        return this.normalizeCriteriaForScale(criteria, activeScale);
    },

    createCriteriaSnapshot(programOrCriteria, explicitScale = null) {
        return this.parseJudgingCriteria(programOrCriteria, explicitScale);
    },

    getProgramCriteriaMax(program, scores = []) {
        const mode = this.getActiveScoringMode();
        const defaultScale = this.getScoringScale(mode);

        if (program) {
            if (Array.isArray(program.criteria_snapshot) && program.criteria_snapshot.length > 0) {
                const sumMax = program.criteria_snapshot.reduce((sum, c) => sum + (parseFloat(c.max) || 0), 0);
                if (sumMax > 0) return sumMax;
            }
            if (program.judging_criteria) {
                const parsed = this.parseJudgingCriteria(program, defaultScale);
                const sumMax = parsed.reduce((sum, c) => sum + c.max, 0);
                if (sumMax > 0) return sumMax;
            }
        }
        // Fallback check based on recorded score values:
        // If judges entered marks <= 10, evaluations were scored out of 10.
        // If judges entered marks > 10, evaluations were scored out of 100.
        if (scores && scores.length > 0) {
            const anyOver10 = scores.some(s => parseFloat(s.score_val || 0) > 10);
            return anyOver10 ? 100 : 10;
        }
        return defaultScale;
    },

    getAssignedJudgeKeys(program, allScores = []) {
        if (!program) return null;
        const keys = new Set();

        if (Array.isArray(program.assigned_judge_keys) && program.assigned_judge_keys.length > 0) {
            program.assigned_judge_keys.forEach(k => {
                if (k && typeof k === 'string') keys.add(k.trim().toUpperCase());
            });
        } else if (program.judge_names && typeof program.judge_names === 'object' && Object.keys(program.judge_names).length > 0) {
            Object.keys(program.judge_names).forEach(k => {
                if (k && (program.judge_names[k] || '').trim()) keys.add(k.trim().toUpperCase());
            });
        } else {
            const rawCount = parseInt(program.judges_count, 10);
            const count = Math.max(1, isNaN(rawCount) ? 1 : rawCount);
            for (let i = 1; i <= count; i++) {
                keys.add(`JUDGE${i.toString().padStart(2, '0')}`);
            }
        }

        // Also include any judge who actually submitted an evaluation for this programme
        if (allScores && Array.isArray(allScores)) {
            allScores.filter(s => s.program_id === program.id && s.score_val !== null && s.score_val !== undefined && s.score_val !== '').forEach(s => {
                if (s.judge_key) keys.add(s.judge_key.trim().toUpperCase());
            });
        }
        return keys;
    },

    // Convert candidate evaluations from multiple judges & criteria to a standardized score
    // Always preserves candidate's exact performance score out of 10 and out of 100
    computeCandidateScore(program, regId, allScores = [], explicitMode = null) {
        const mode = explicitMode || this.getActiveScoringMode();
        const defaultScale = this.getScoringScale(mode);
        const assignedKeys = this.getAssignedJudgeKeys(program, allScores);
        const regIds = Array.isArray(regId) ? regId.map(String) : [String(regId)];
        
        // Deduplicate scores by judge_key so sibling registrations in a group lot do not double-count
        const pScores = [];
        const seenJudges = new Set();
        (allScores || []).forEach(s => {
            if (!s || !regIds.includes(String(s.registration_id))) return;
            if (s.score_val === null || s.score_val === undefined || s.score_val === '') return;
            if (assignedKeys && s.judge_key && !assignedKeys.has(s.judge_key)) return;
            const jKey = s.judge_key || `s_${s.id || Math.random()}`;
            if (!seenJudges.has(jKey)) {
                seenJudges.add(jKey);
                pScores.push(s);
            }
        });

        if (pScores.length === 0) {
            return {
                count: 0,
                rawSum: 0,
                rawAvg: 0,
                exactScore10: 0,
                exactScore100: 0,
                score10: 0,
                formatted10: '0',
                formattedExact: '0',
                critMax: defaultScale,
                scores: []
            };
        }

        const critMax = this.getProgramCriteriaMax(program, pScores);
        let sumRaw = 0;
        let sumJudge10 = 0;

        pScores.forEach(s => {
            let rawJudgeScore = 0;
            let scaled10 = 0;

            // 1. If detailed criteria scores are present, compute the true raw sum from criteria
            if (s.criteria_scores && typeof s.criteria_scores === 'object' && Object.keys(s.criteria_scores).length > 0) {
                const critVals = Object.values(s.criteria_scores).map(v => parseFloat(v) || 0);
                rawJudgeScore = critVals.reduce((a, b) => a + b, 0);
                if (critMax > 0) {
                    scaled10 = (rawJudgeScore / critMax) * 10;
                } else {
                    scaled10 = rawJudgeScore;
                }
            } else {
                // 2. Score stored as single score_val
                const raw = parseFloat(s.score_val || 0);
                rawJudgeScore = raw;
                // If raw is already <= 10 while critMax > 10, it was already normalized by judge terminal
                if (raw <= 10 && critMax > 10) {
                    scaled10 = raw;
                } else if (critMax > 0 && critMax !== 10 && raw > 10) {
                    scaled10 = (raw / critMax) * 10;
                } else if (raw > 10 && raw <= 100) {
                    scaled10 = raw / 10;
                } else {
                    scaled10 = raw;
                }
            }

            const clamped10 = Math.min(10, Math.max(0, scaled10));
            sumRaw += rawJudgeScore;
            sumJudge10 += clamped10;
        });

        const rawAvg = sumRaw / pScores.length;
        const avg10 = sumJudge10 / pScores.length;
        const exactScore10 = Math.round(avg10 * 100) / 100;
        const exactScore100 = Math.round(avg10 * 10 * 10) / 10;
        const cumulativeSum10 = Math.round(sumJudge10 * 100) / 100;

        let formattedExact = this.formatPointNumber(exactScore10);
        if (mode === 'scale_100' || mode === 'arts_alive_composite') {
            formattedExact = this.formatPointNumber(exactScore100);
        } else if (mode === 'scale_10_cumulative') {
            formattedExact = this.formatPointNumber(cumulativeSum10);
        }

        return {
            count: pScores.length,
            rawSum: Math.round(sumRaw * 10) / 10,
            rawAvg: Math.round(rawAvg * 10) / 10,
            exactScore10,
            exactScore100,
            cumulativeSum10,
            score10: exactScore10,
            formatted10: this.formatPointNumber(exactScore10),
            formattedExact,
            critMax,
            scores: pScores
        };
    },

    // --------------------------------------------------------------------------
    // Programme Tie Detection & Analysis
    // --------------------------------------------------------------------------
    detectProgramTies(program, allRegistrations = [], allScores = [], explicitMode = null, allMembers = []) {
        if (!program) return { hasTie: false, ties: [], isResolved: true, resolution: null };

        const membersList = (allMembers && allMembers.length > 0) ? allMembers : ((typeof window !== 'undefined' && window.gMembers) ? window.gMembers : []);
        const mode = explicitMode || this.getActiveScoringMode();
        let regs = (allRegistrations || []).filter(r => r.program_id === program.id && r.status === 'confirmed');
        
        // If Group Programme, de-duplicate / group registrations by team_id and squad_code so squads of the same team are evaluated as distinct entries
        const isGroupProg = this.isGroup(program);
        if (isGroupProg) {
            const squadsMap = (() => {
                try { return typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem('FEST_SQUADS_MAP') || '{}') : {}; } catch (e) { return {}; }
            })();
            const teamMap = new Map();
            const maxSquads = this.getProgramMaxSquads ? this.getProgramMaxSquads(program) : (program?.max_squads || 1);
            regs.forEach(r => {
                const mem = membersList.find(m => String(m.id) === String(r.member_id)) || {};
                const squadCode = String(r.squad_code || r._squadCode || squadsMap[r.id] || squadsMap[`${r.program_id}_${r.member_id}`] || '1');
                const cleanLot = (r.lot_code && r.lot_code.trim()) ? r.lot_code.trim().toUpperCase() : '';
                let groupKey = '';
                if (mem.team_id) {
                    groupKey = (maxSquads > 1 && cleanLot)
                        ? `team_${String(mem.team_id)}__lot_${cleanLot}`
                        : `team_${String(mem.team_id)}__sq_${squadCode}`;
                } else if (cleanLot) {
                    groupKey = `lot_${cleanLot}`;
                } else {
                    groupKey = `solo_${r.id}`;
                }
                if (!teamMap.has(groupKey)) teamMap.set(groupKey, []);
                teamMap.get(groupKey).push(r);
            });

            const groupRegs = [];
            teamMap.forEach((teamRegs) => {
                const repReg = teamRegs.find(sr => sr.status === 'confirmed') || teamRegs[0];
                const firstReg = { ...repReg };
                firstReg._siblingRegs = teamRegs;
                groupRegs.push(firstReg);
            });
            regs = groupRegs;
        }

        if (regs.length < 2) {
            return { hasTie: false, ties: [], isResolved: true, resolution: null };
        }

        const candidates = regs.map(reg => {
            const targetRegIds = reg._siblingRegs && reg._siblingRegs.length > 0 ? reg._siblingRegs.map(sr => sr.id) : [reg.id];
            const calc = this.computeCandidateScore(program, targetRegIds, allScores);
            return {
                reg,
                ...calc
            };
        }).filter(c => (mode === 'scale_10_cumulative' ? c.cumulativeSum10 > 0 : c.exactScore10 > 0));

        if (candidates.length < 2) {
            return { hasTie: false, ties: [], isResolved: true, resolution: null };
        }

        // Sort descending by mode score
        candidates.sort((a, b) => {
            if (mode === 'scale_10_cumulative') {
                if (b.cumulativeSum10 !== a.cumulativeSum10) return b.cumulativeSum10 - a.cumulativeSum10;
                return b.rawAvg - a.rawAvg;
            }
            if (b.exactScore10 !== a.exactScore10) return b.exactScore10 - a.exactScore10;
            return b.rawAvg - a.rawAvg;
        });

        // Group by score
        const scoreGroups = [];
        candidates.forEach(cand => {
            const scoreKey = mode === 'scale_10_cumulative' ? cand.cumulativeSum10 : cand.exactScore10;
            let group = scoreGroups.find(g => Math.abs(g.score - scoreKey) < 0.001);
            if (!group) {
                group = { score: scoreKey, candidates: [] };
                scoreGroups.push(group);
            }
            group.candidates.push(cand);
        });

        const ties = [];
        let runningRank = 1;
        scoreGroups.forEach(grp => {
            const startRank = runningRank;
            const endRank = runningRank + grp.candidates.length - 1;
            if (grp.candidates.length > 1) {
                // Check if this tie impacts podium / points (startRank <= 3)
                if (startRank <= 3) {
                    let type = 'first';
                    if (startRank === 2) type = 'second';
                    else if (startRank >= 3 || (startRank <= 3 && endRank > 3)) type = 'third';

                    ties.push({
                        type,
                        startRank,
                        endRank,
                        score: grp.score,
                        candidates: grp.candidates,
                        candidateCount: grp.candidates.length
                    });
                }
            }
            runningRank += grp.candidates.length;
        });

        const resolution = program.tie_resolution || null;
        const hasTie = ties.length > 0;

        // 3rd place ties are automatically considered Joint 3rd (per ART ALIVE rule)
        // Only 1st and 2nd place ties require explicit admin resolution if not already resolved
        const hasUnresolved1stOr2nd = ties.some(t => (t.type === 'first' || t.type === 'second'));
        const isResolved = !hasUnresolved1stOr2nd || !!(resolution && (resolution.resolved === true || resolution.status === 'resolved'));

        return {
            hasTie,
            ties,
            isResolved,
            hasUnresolved1stOr2nd,
            resolution,
            tiedType: ties[0] ? ties[0].type : null
        };
    },

    // Rank candidates in a programme using selected scoring mode and points scope
    // Supports 'top3_only' (Podium only) and 'all_graded' (All qualified grades count to team)
    // ALWAYS preserves candidate's exact performance score for transparent verification.
    rankProgramCandidates(program, allRegistrations = [], allMembers = [], allScores = [], allTeams = [], explicitMode = null, explicitPointsScope = null) {
        if (!program) return { ranked: [], scored: [], top3: [], scoringMode: 'scale_100', pointsScope: 'all_graded' };

        const mode = explicitMode || this.getActiveScoringMode();
        const scope = explicitPointsScope || this.getActivePointsScope();
        const membersList = (allMembers && allMembers.length > 0) ? allMembers : ((typeof window !== 'undefined' && window.gMembers) ? window.gMembers : []);
        const teamsList = (allTeams && allTeams.length > 0) ? allTeams : ((typeof window !== 'undefined' && window.gTeams) ? window.gTeams : []);
        let regs = (allRegistrations || []).filter(r => r.program_id === program.id && (r.status === 'confirmed' || r.status === 'cancelled'));
        
        const isGroupProg = this.isGroup(program);
        if (isGroupProg) {
            const squadsMap = (() => {
                try { return typeof localStorage !== 'undefined' ? JSON.parse(localStorage.getItem('FEST_SQUADS_MAP') || '{}') : {}; } catch (e) { return {}; }
            })();
            const teamMap = new Map();
            const maxSquads = this.getProgramMaxSquads ? this.getProgramMaxSquads(program) : (program?.max_squads || 1);
            regs.forEach(r => {
                const mem = membersList.find(m => String(m.id) === String(r.member_id)) || {};
                const squadCode = String(r.squad_code || r._squadCode || squadsMap[r.id] || squadsMap[`${r.program_id}_${r.member_id}`] || '1');
                const cleanLot = (r.lot_code && r.lot_code.trim()) ? r.lot_code.trim().toUpperCase() : '';
                let groupKey = '';
                if (mem.team_id) {
                    groupKey = (maxSquads > 1 && cleanLot)
                        ? `team_${String(mem.team_id)}__lot_${cleanLot}`
                        : `team_${String(mem.team_id)}__sq_${squadCode}`;
                } else if (cleanLot) {
                    groupKey = `lot_${cleanLot}`;
                } else {
                    groupKey = `solo_${r.id}`;
                }
                if (!teamMap.has(groupKey)) teamMap.set(groupKey, []);
                teamMap.get(groupKey).push(r);
            });

            const groupRegs = [];
            teamMap.forEach((teamRegs) => {
                const repReg = teamRegs.find(sr => sr.status === 'confirmed') || teamRegs[0];
                const firstReg = { ...repReg };
                const siblingMems = teamRegs.map(sr => membersList.find(m => String(m.id) === String(sr.member_id)) || {});
                const firstMem = siblingMems[0] || {};
                const firstTeam = teamsList.find(t => String(t.id) === String(firstMem.team_id)) || {};
                const squadCode = String(firstReg.squad_code || firstReg._squadCode || squadsMap[firstReg.id] || squadsMap[`${firstReg.program_id}_${firstReg.member_id}`] || '1');

                firstReg.squad_code = squadCode;
                firstReg._squadCode = squadCode;
                firstReg._isGroupLot = true;
                firstReg._siblingRegs = teamRegs;
                firstReg._siblingMems = siblingMems;
                firstReg._combinedChestNos = siblingMems.map(m => m.chest_number).filter(Boolean).join(', ');
                firstReg._combinedNames = siblingMems.map(m => m.name).filter(Boolean).join(', ');

                const maxSquads = this.getProgramMaxSquads ? this.getProgramMaxSquads(program) : (program.max_squads || 1);
                const baseTeamName = firstTeam.name || 'Group Team';
                if (maxSquads > 1 || squadCode !== '1') {
                    firstReg._teamName = `${baseTeamName} (Squad ${squadCode})`;
                } else {
                    firstReg._teamName = baseTeamName;
                }
                firstReg.status = teamRegs.every(sr => sr.status === 'cancelled') ? 'cancelled' : 'confirmed';
                groupRegs.push(firstReg);
            });
            regs = groupRegs;
        }

        const candidates = regs.map(reg => {
            const isAbsent = reg.status === 'cancelled' || (reg._siblingRegs && reg._siblingRegs.every(sr => sr.status === 'cancelled'));
            const targetRegIds = reg._siblingRegs && reg._siblingRegs.length > 0 ? reg._siblingRegs.map(sr => sr.id) : [reg.id];
            const calc = isAbsent
                ? { scores: [], rawSum: 0, rawAvg: 0, exactScore10: 0, exactScore100: 0, cumulativeSum10: 0, formattedExact: '-' }
                : this.computeCandidateScore(program, targetRegIds, allScores, mode);
            const teamId = reg._isGroupLot && reg._siblingMems && reg._siblingMems[0] ? reg._siblingMems[0].team_id : (((allMembers || []).find(m => m.id === reg.member_id) || {}).team_id);
            const durationUsed = reg.duration_used || (reg._siblingRegs && reg._siblingRegs.find(sr => sr.duration_used)?.duration_used) || null;
            if (durationUsed && !reg.duration_used) reg.duration_used = durationUsed;
            const mem = reg._isGroupLot ? {
                id: reg.member_id || (reg._siblingMems && reg._siblingMems[0] ? reg._siblingMems[0].id : null),
                name: reg._combinedNames,
                chest_number: reg._combinedChestNos,
                team_id: teamId,
                section: program.section || 'General',
                _siblingMems: reg._siblingMems
            } : ((allMembers || []).find(m => m.id === reg.member_id) || {});
            const tm = (allTeams || []).find(t => t.id === teamId) || {};
            return {
                reg,
                mem,
                tm,
                ...calc,
                isAbsent
            };
        });

        // Determine if program tie resolution is actively set in program metadata
        const resolution = program.tie_resolution || null;
        const isResolutionActive = resolution && (resolution.status === 'resolved' || resolution.resolved === true || resolution.mode === 'manual' || resolution.mode === 'joint');
        const resRanks = resolution ? (resolution.ranks || resolution.resolvedRanks || null) : null;

        candidates.sort((a, b) => {
            // Absent candidates always sorted to the bottom
            if (a.isAbsent && !b.isAbsent) return 1;
            if (!a.isAbsent && b.isAbsent) return -1;
            if (a.isAbsent && b.isAbsent) return 0;

            const aHasScores = (a.count > 0 && a.scores && a.scores.length > 0);
            const bHasScores = (b.count > 0 && b.scores && b.scores.length > 0);
            if (aHasScores && !bHasScores) return -1;
            if (!aHasScores && bHasScores) return 1;
            if (!aHasScores && !bHasScores) return 0;

            // In Cumulative Sum Mode, sort strictly by cumulative sum
            if (mode === 'scale_10_cumulative') {
                if (b.cumulativeSum10 !== a.cumulativeSum10) return b.cumulativeSum10 - a.cumulativeSum10;
                return b.rawAvg - a.rawAvg;
            }

            // Sort strictly by exact performance score descending, then by raw average
            if (b.exactScore10 !== a.exactScore10) return b.exactScore10 - a.exactScore10;
            if (Math.abs(b.rawAvg - a.rawAvg) > 0.0001) return b.rawAvg - a.rawAvg;

            // If true score tie and explicit resolution ranks are assigned, order by assigned rank
            if (isResolutionActive && resRanks) {
                const getResRank = (candObj) => {
                    if (resRanks[candObj.reg.id] !== undefined) return resRanks[candObj.reg.id];
                    if (candObj.reg._siblingRegs) {
                        for (const sr of candObj.reg._siblingRegs) {
                            if (resRanks[sr.id] !== undefined) return resRanks[sr.id];
                        }
                    }
                    return 999;
                };
                const rankA = getResRank(a);
                const rankB = getResRank(b);
                if (rankA !== rankB) return rankA - rankB;
            }
            return 0;
        });

        // Assign ranks and championship points based on the selected mode
        let currentRank = 0;
        let prevScore = null;
        let prevAssignedRank = 0;
        let prevAwardedPoints = null;
        let prevExactScore = null;
        let prevRank = null;

        candidates.forEach((cand, idx) => {
            if (cand.isAbsent) {
                cand.rank = '-';
                cand.championshipPoints = 0;
                cand.formattedPoints = '-';
                cand.pointsLabel = 'Absent';
                cand.exactDisplay = '-';
                cand.exactPercentage = '-';
                cand.statusLabel = 'Absent';
                return;
            }

            const hasScoresRecorded = (cand.count > 0 && cand.scores && cand.scores.length > 0);
            if (!hasScoresRecorded) {
                cand.isUnscored = true;
                cand.rank = '-';
                cand.championshipPoints = 0;
                cand.formattedPoints = '0';
                cand.pointsLabel = '0 pts';
                cand.exactDisplay = '—';
                cand.exactPercentage = '—';
                cand.statusLabel = 'Participated';
                return;
            }

            currentRank++;
            const scoreVal = mode === 'scale_10_cumulative' ? cand.cumulativeSum10 : cand.exactScore10;

            // Determine candidate rank:
            let assignedResRank = undefined;
            if (isResolutionActive) {
                const checkIds = [cand.reg.id];
                if (cand.reg._siblingRegs) cand.reg._siblingRegs.forEach(sr => checkIds.push(sr.id));
                if (resRanks) {
                    for (const cid of checkIds) {
                        if (resRanks[cid] !== undefined) { assignedResRank = resRanks[cid]; break; }
                    }
                }
                if (assignedResRank === undefined && resolution.jointRanks) {
                    for (const cid of checkIds) {
                        if (resolution.jointRanks[cid] !== undefined) { assignedResRank = resolution.jointRanks[cid]; break; }
                    }
                }
            }

            if (assignedResRank !== undefined) {
                cand.rank = assignedResRank;
            } else if (isResolutionActive && resolution.mode === 'joint') {
                if (prevScore !== null && Math.abs(scoreVal - prevScore) < 0.001) {
                    cand.rank = prevAssignedRank;
                } else {
                    cand.rank = currentRank;
                }
            } else {
                // Standard ranking with universal tie detection:
                if (idx === 0) {
                    cand.rank = 1;
                } else if (prevScore !== null && Math.abs(scoreVal - prevScore) < 0.001) {
                    // Tied with previous candidate!
                    cand.rank = prevAssignedRank;
                    cand.isTied = true;
                    if (prevAssignedRank === 3) {
                        cand.isJoint3rd = true;
                    }
                } else {
                    cand.rank = currentRank;
                }
            }

            prevScore = scoreVal;
            prevAssignedRank = cand.rank;

            let awardedPoints = 0;
            const isTop3 = typeof cand.rank === 'number' && cand.rank <= 3;
            const hasScore = (cand.exactScore10 > 0 || cand.cumulativeSum10 > 0);

            if (hasScore) {
                if (isTop3) {
                    switch (mode) {
                        case 'scale_10_cumulative':
                            awardedPoints = cand.cumulativeSum10;
                            break;
                        case 'place_10_7_5':
                            awardedPoints = (cand.rank === 1) ? 10 : (cand.rank === 2 ? 7 : 5);
                            break;
                        case 'place_5_3_1':
                            awardedPoints = (cand.rank === 1) ? 5 : (cand.rank === 2 ? 3 : 1);
                            break;
                        case 'scale_10_rounded': {
                            let rawRounded = Math.round(cand.exactScore10);
                            if (prevExactScore !== null && prevAwardedPoints !== null) {
                                const isTrueScoreTie = Math.abs(cand.exactScore10 - prevExactScore) < 0.001;
                                if (isTrueScoreTie) {
                                    // True tie in performance marks:
                                    // Both candidates earned the exact same mark, so both keep identical championship points!
                                    rawRounded = prevAwardedPoints;
                                } else {
                                    // Strictly lower raw mark than previous candidate:
                                    // Smart Anti-Collision: lower rank CANNOT equal or exceed higher rank points
                                    if (rawRounded >= prevAwardedPoints) {
                                        rawRounded = Math.max(0, prevAwardedPoints - 1);
                                    }
                                }
                            }
                            awardedPoints = rawRounded;
                            break;
                        }
                        case 'scale_100':
                            awardedPoints = cand.exactScore100;
                            break;
                        case 'grade_a_b_c': {
                            const pct = (cand.exactScore10 / 10) * 100;
                            if (pct >= 80) awardedPoints = 5;       // A+ or A Grade
                            else if (pct >= 60) awardedPoints = 3;  // B+ or B Grade
                            else if (pct >= 50) awardedPoints = 1;  // C+ or C Grade
                            else awardedPoints = 0;
                            break;
                        }
                        case 'arts_alive_composite': {
                            const pct = cand.exactScore100 !== undefined ? cand.exactScore100 : Math.round((cand.exactScore10 / 10) * 1000) / 10;
                            const posMap = this.getCompositeConfig().positionPoints || {};
                            const posPts = (posMap[cand.rank] !== undefined && posMap[cand.rank] !== null) ? Number(posMap[cand.rank]) : 0;
                            const { tier, gradeLetter, gradePoints } = this.getCompositeGradePoints(program, cand, pct);
                            cand.positionPoints = posPts;
                            cand.gradePoints = gradePoints;
                            cand.compositeTier = tier;
                            cand.gradeLetter = gradeLetter;
                            awardedPoints = posPts + gradePoints;
                            break;
                        }
                        case 'scale_10_clean':
                        default:
                            awardedPoints = cand.exactScore10;
                            break;
                    }
                } else if (scope === 'all_graded') {
                    // Under 'all_graded' scope, all candidates earning a grade or qualifying mark contribute to team points
                    if (mode === 'grade_a_b_c') {
                        const pct = (cand.exactScore10 / 10) * 100;
                        if (pct >= 80) awardedPoints = 5;       // A+ or A Grade
                        else if (pct >= 60) awardedPoints = 3;  // B+ or B Grade
                        else if (pct >= 50) awardedPoints = 1;  // C+ or C Grade
                        else awardedPoints = 0;
                    } else if (mode === 'arts_alive_composite') {
                        const pct = cand.exactScore100 !== undefined ? cand.exactScore100 : Math.round((cand.exactScore10 / 10) * 1000) / 10;
                        const { tier, gradeLetter, gradePoints } = this.getCompositeGradePoints(program, cand, pct);
                        cand.positionPoints = 0;
                        cand.gradePoints = gradePoints;
                        cand.compositeTier = tier;
                        cand.gradeLetter = gradeLetter;
                        awardedPoints = gradePoints;
                    } else if (mode === 'place_10_7_5' || mode === 'place_5_3_1') {
                        // Placement mode points strictly apply to podium ranks only
                        awardedPoints = 0;
                    } else {
                        if (mode === 'scale_10_cumulative') awardedPoints = cand.cumulativeSum10;
                        else if (mode === 'scale_100') awardedPoints = cand.exactScore100;
                        else if (mode === 'scale_10_rounded') {
                            let rawRounded = Math.round(cand.exactScore10);
                            if (prevExactScore !== null && prevAwardedPoints !== null) {
                                const isTrueScoreTie = Math.abs(cand.exactScore10 - prevExactScore) < 0.001;
                                if (isTrueScoreTie) {
                                    rawRounded = prevAwardedPoints;
                                } else {
                                    if (rawRounded >= prevAwardedPoints) {
                                        rawRounded = Math.max(0, prevAwardedPoints - 1);
                                    }
                                }
                            }
                            awardedPoints = rawRounded;
                        }
                        else awardedPoints = cand.exactScore10;
                    }
                } else {
                    awardedPoints = 0;
                }
            } else {
                awardedPoints = 0;
            }

            cand.championshipPoints = awardedPoints;
            if (mode === 'scale_10_rounded' && (isTop3 || scope === 'all_graded')) {
                prevAwardedPoints = awardedPoints;
                prevExactScore = cand.exactScore10;
                prevRank = cand.rank;
            }
            cand.formattedPoints = this.formatPointNumber(awardedPoints);
            cand.pointsLabel = `${cand.formattedPoints} pts`;
            if (mode === 'scale_10_cumulative') {
                cand.exactDisplay = `${cand.formattedExact} (Sum)`;
                cand.exactPercentage = `${Math.round((cand.exactScore10 / 10) * 100)}%`;
            } else if (mode === 'scale_100') {
                cand.exactDisplay = `${cand.formattedExact} / 100`;
                cand.exactPercentage = `${Math.round(cand.exactScore100)}%`;
            } else if (mode === 'grade_a_b_c') {
                const pct = Math.round((cand.exactScore10 / 10) * 100);
                const gr = this.computeGrade(pct, mode).letter;
                cand.exactDisplay = `${cand.formattedExact} / 10 (${gr} Grade)`;
                cand.exactPercentage = `${pct}%`;
            } else if (mode === 'arts_alive_composite') {
                const pct = cand.exactScore100 !== undefined ? cand.exactScore100 : Math.round((cand.exactScore10 / 10) * 1000) / 10;
                const gr = cand.gradeLetter || this.computeGrade(pct, mode).letter;
                cand.exactDisplay = gr !== '-' ? `${cand.formattedExact} / 100 (${gr})` : `${cand.formattedExact} / 100`;
                cand.exactPercentage = `${this.formatPointNumber(pct)}%`;
            } else {
                cand.exactDisplay = `${cand.formattedExact} / 10`;
                cand.exactPercentage = `${Math.round((cand.exactScore10 / 10) * 100)}%`;
            }
        });

        const scored = candidates.filter(c => !c.isAbsent && !c.isUnscored && (c.exactScore10 > 0 || c.cumulativeSum10 > 0));
        // Top 3 includes all candidates who achieved Rank <= 3 (accommodating joint 3rd place winners)
        const top3 = scored.filter(c => typeof c.rank === 'number' && c.rank <= 3);

        return {
            ranked: candidates,
            scored,
            top3: top3.length > 0 ? top3 : scored.slice(0, 3),
            scoringMode: mode,
            pointsScope: scope
        };
    },

    // Compute official festival letter grade from percentage score
    computeGrade(percentage, explicitMode = null) {
        const mode = explicitMode || this.getActiveScoringMode();
        if (mode === 'arts_alive_composite') {
            const thr = (this.getCompositeConfig && this.getCompositeConfig().thresholds) || { 'A+': 90, 'A': 80, 'B': 65, 'C': 50 };
            if (percentage >= thr['A+']) return { letter: 'A+', label: 'Outstanding', css: 'grade-pill--aplus' };
            if (percentage >= thr['A']) return { letter: 'A', label: 'Excellent', css: 'grade-pill--a' };
            if (percentage >= thr['B']) return { letter: 'B', label: 'Good', css: 'grade-pill--b' };
            if (percentage >= thr['C']) return { letter: 'C', label: 'Fair', css: 'grade-pill--c' };
            return { letter: '-', label: 'Participation', css: 'grade-pill--none' };
        }
        if (percentage >= 90) return { letter: 'A+', label: 'Outstanding', css: 'grade-pill--aplus' };
        if (percentage >= 80) return { letter: 'A', label: 'Excellent', css: 'grade-pill--a' };
        if (percentage >= 70) return { letter: 'B+', label: 'Very Good', css: 'grade-pill--bplus' };
        if (percentage >= 60) return { letter: 'B', label: 'Good', css: 'grade-pill--b' };
        if (percentage >= 50) return { letter: 'C', label: 'Fair', css: 'grade-pill--c' };
        return { letter: '-', label: 'Participation', css: 'grade-pill--none' };
    },

    // Calculate Consolidated Team & Individual Championship Standings
    // Honors active points scope: 'top3_only' (Podium only) or 'all_graded' (All graded participants count)
    // Strictly counts from COMPLETED and PUBLISHED events.
    calculateChampionships(programs = [], registrations = [], members = [], teams = [], scores = [], disciplineScores = [], explicitMode = null, explicitPointsScope = null) {
        const mode = explicitMode || this.getActiveScoringMode();
        const scope = explicitPointsScope || this.getActivePointsScope();
        const teamMap = {};
        (teams || []).forEach(tm => {
            teamMap[tm.id] = {
                id: tm.id,
                name: tm.name,
                code: tm.code,
                eventPoints: 0,
                disciplinePoints: 0,
                total: 0,
                formattedTotal: '0',
                wins: { first: 0, second: 0, third: 0 },
                breakdown: {
                    stage: 0,
                    nonStage: 0,
                    group: 0,
                    prime: 0,
                    core: 0,
                    public: 0,
                    senior: 0,
                    junior: 0,
                    general: 0,
                    bySection: {}
                }
            };
        });

        const studentMap = {};

        // Only count from COMPLETED and PUBLISHED events
        const publishedProgs = (programs || []).filter(p => p.status === 'completed' && p.is_published);
        const publishedCount = publishedProgs.length;

        publishedProgs.forEach(prog => {
            const result = this.rankProgramCandidates(prog, registrations, members, scores, teams, mode, scope);
            
            // In 'all_graded' mode, all candidates who earned points contribute to team championship.
            // In 'top3_only' mode, strictly Top 3 (1st, 2nd, 3rd) contribute to team championship.
            const candidatesToCount = (scope === 'all_graded') ? result.scored : result.top3;

            candidatesToCount.forEach((cand) => {
                const pts = cand.championshipPoints;
                if (pts <= 0) return;

                // Team Championship points (all event categories count)
                const teamId = (cand.tm && cand.tm.id) || (cand.mem && cand.mem.team_id);
                if (teamId && teamMap[teamId]) {
                    const tm = teamMap[teamId];
                    tm.eventPoints += pts;
                    if (cand.rank === 1) tm.wins.first++;
                    else if (cand.rank === 2) tm.wins.second++;
                    else if (cand.rank === 3) tm.wins.third++;

                    // Accumulate Category (Stage/Non-Stage/Group) and Section (Senior/Junior/General) breakdown
                    const pType = (prog.type || '').trim().toLowerCase();
                    const pSec = (prog.section || '').trim().toLowerCase();
                    const pCat = (prog.category || '').trim().toLowerCase();

                    // Stage vs Non-Stage vs Group
                    if (this.isGroup(prog) || pType.includes('group') || pCat.includes('group')) {
                        tm.breakdown.group += pts;
                    } else if (pType.includes('non') || pType.includes('off')) {
                        tm.breakdown.nonStage += pts;
                    } else {
                        tm.breakdown.stage += pts;
                    }

                    // Dynamic section bucket (preserves exact section name)
                    const rawSecName = String(prog.section || '').trim() || 'General';
                    if (!tm.breakdown.bySection) tm.breakdown.bySection = {};
                    tm.breakdown.bySection[rawSecName] = (tm.breakdown.bySection[rawSecName] || 0) + pts;

                    // Legacy buckets kept for backwards compatibility with older published snapshots
                    if (this.isCore(pSec)) {
                        tm.breakdown.core += pts;
                        tm.breakdown.junior += pts;
                    } else if (this.isPrime(pSec)) {
                        tm.breakdown.prime += pts;
                        tm.breakdown.senior += pts;
                    } else {
                        tm.breakdown.public += pts;
                        tm.breakdown.general += pts;
                    }
                }

                // Individual Championship points (strictly Solo Senior/Junior items only)
                // Group, General, Open, and Special items award points to Team only!
                if (cand.mem && cand.mem.id && this.isIndividualEligible(prog)) {
                    if (!studentMap[cand.mem.id]) {
                        studentMap[cand.mem.id] = {
                            mem: cand.mem,
                            teamName: cand.tm.name || 'Independent',
                            teamCode: cand.tm.code || '',
                            total: 0,
                            formattedTotal: '0',
                            stagePoints: 0,
                            formattedStagePoints: '0',
                            nonStagePoints: 0,
                            formattedNonStagePoints: '0',
                            wins: { first: 0, second: 0, third: 0 },
                            stageWins: { first: 0, second: 0, third: 0 },
                            nonStageWins: { first: 0, second: 0, third: 0 }
                        };
                    }
                    const sd = studentMap[cand.mem.id];
                    sd.total += pts;
                    if (cand.rank === 1) sd.wins.first++;
                    else if (cand.rank === 2) sd.wins.second++;
                    else if (cand.rank === 3) sd.wins.third++;

                    const progTypeOrCat = (prog.type || prog.category || '').trim().toLowerCase();
                    const isNonStageItem = progTypeOrCat.includes('non') || progTypeOrCat.includes('off');
                    if (isNonStageItem) {
                        sd.nonStagePoints += pts;
                        if (cand.rank === 1) sd.nonStageWins.first++;
                        else if (cand.rank === 2) sd.nonStageWins.second++;
                        else if (cand.rank === 3) sd.nonStageWins.third++;
                    } else {
                        sd.stagePoints += pts;
                        if (cand.rank === 1) sd.stageWins.first++;
                        else if (cand.rank === 2) sd.stageWins.second++;
                        else if (cand.rank === 3) sd.stageWins.third++;
                    }
                }
            });
        });

        // Add Discipline & Jamaath Mark Adjustments (Bug #16: exclude reversed entries)
        (Array.isArray(disciplineScores) ? disciplineScores : []).filter(adj => adj && !adj.is_reversed).forEach(adj => {
            if (teamMap[adj.team_id]) {
                teamMap[adj.team_id].disciplinePoints += parseFloat(adj.points || 0);
            }
        });

        // Round & compute totals with clean formatting
        Object.values(teamMap).forEach(td => {
            td.eventPoints = Math.round(td.eventPoints * 10) / 10;
            td.disciplinePoints = Math.round(td.disciplinePoints * 10) / 10;
            td.total = Math.round((td.eventPoints + td.disciplinePoints) * 10) / 10;
            td.formattedTotal = this.formatPointNumber(td.total);
            td.formattedEventPoints = this.formatPointNumber(td.eventPoints);

            if (td.breakdown) {
                td.breakdown.stage = Math.round(td.breakdown.stage * 10) / 10;
                td.breakdown.nonStage = Math.round(td.breakdown.nonStage * 10) / 10;
                td.breakdown.group = Math.round(td.breakdown.group * 10) / 10;
                td.breakdown.prime = Math.round(td.breakdown.prime * 10) / 10;
                td.breakdown.core = Math.round(td.breakdown.core * 10) / 10;
                td.breakdown.public = Math.round(td.breakdown.public * 10) / 10;
                td.breakdown.senior = td.breakdown.prime;
                td.breakdown.junior = td.breakdown.core;
                td.breakdown.general = td.breakdown.public;
                if (td.breakdown.bySection && typeof td.breakdown.bySection === 'object') {
                    Object.keys(td.breakdown.bySection).forEach(k => {
                        td.breakdown.bySection[k] = Math.round(td.breakdown.bySection[k] * 10) / 10;
                    });
                }
            }
        });

        Object.values(studentMap).forEach(sd => {
            sd.total = Math.round(sd.total * 10) / 10;
            sd.formattedTotal = this.formatPointNumber(sd.total);
            sd.stagePoints = Math.round(sd.stagePoints * 10) / 10;
            sd.formattedStagePoints = this.formatPointNumber(sd.stagePoints);
            sd.nonStagePoints = Math.round(sd.nonStagePoints * 10) / 10;
            sd.formattedNonStagePoints = this.formatPointNumber(sd.nonStagePoints);
        });

        const sortedTeams = Object.values(teamMap).sort((a, b) => b.total - a.total);
        sortedTeams.forEach((t, i) => {
            if (i > 0 && Math.abs(sortedTeams[i - 1].total - t.total) < 0.001) {
                t.rank = sortedTeams[i - 1].rank;
            } else {
                t.rank = i + 1;
            }
        });
        const sortedStudents = Object.values(studentMap).sort((a, b) => b.total - a.total);
        sortedStudents.forEach((s, i) => {
            if (i > 0 && Math.abs(sortedStudents[i - 1].total - s.total) < 0.001) {
                s.rank = sortedStudents[i - 1].rank;
            } else {
                s.rank = i + 1;
            }
        });

        const pickTopSpecialist = (list, ptsField, winsField) => {
            const eligible = (list || []).filter(s => (s[ptsField] || 0) > 0);
            if (eligible.length === 0) return null;
            return eligible.slice().sort((a, b) => {
                if ((b[ptsField] || 0) !== (a[ptsField] || 0)) return (b[ptsField] || 0) - (a[ptsField] || 0);
                const bw = b[winsField]?.first || 0;
                const aw = a[winsField]?.first || 0;
                if (bw !== aw) return bw - aw;
                if ((b.total || 0) !== (a.total || 0)) return (b.total || 0) - (a.total || 0);
                return (b.wins?.first || 0) - (a.wins?.first || 0);
            })[0];
        };

        const starOfFest = pickTopSpecialist(sortedStudents, 'stagePoints', 'stageWins');
        const penOfFest = pickTopSpecialist(sortedStudents, 'nonStagePoints', 'nonStageWins');

        return {
            teams: sortedTeams,
            students: sortedStudents,
            starOfFest,
            penOfFest,
            publishedCount,
            scoringMode: mode,
            pointsScope: scope
        };
    }
};

if (typeof window !== 'undefined') {
    window.RulesEngine = RulesEngine;
}
if (typeof module !== 'undefined' && module.exports) {
    module.exports = RulesEngine;
}
