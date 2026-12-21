// ==============================================================================
// ART ALIVE 2026 - FESTIVAL CONFIGURATION
// ==============================================================================

const FEST_CONFIG = {
    // 1. Supabase Project Credentials (Enter your new project details here when ready)
    SUPABASE_URL: "https://inzcfkngvclpmdpcurtg.supabase.co",
    SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImluemNma25ndmNscG1kcGN1cnRnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MjgxMTIsImV4cCI6MjExMTEwNDExMn0.rPFSKnBhwiadTimHkvVH6NXhObW_2rEqXgSjtGVuPjQ",

    // 2. Festival Branding Details
    SECTION_NAME: "Art Alive",
    SECTION_CODE: "ART_ALIVE",
    FEST_NAME: "Art Alive 2026",
    FEST_SHORT_CODE: "ART ALIVE",
    FEST_YEAR: 2026,

    // Default Public Identifiers for Offline Mode
    DEFAULT_JUDGE_CODES: ["judge01", "judge02", "judge03", "judge04", "judge05", "judge06", "judge07", "judge08", "judge09", "judge10", "judge11", "judge12"]
};

// Check if Supabase credentials are configured
function isSupabaseConfigured() {
    return !!(FEST_CONFIG.SUPABASE_URL && 
           !FEST_CONFIG.SUPABASE_URL.includes("YOUR_SUPABASE_PROJECT_ID") &&
           FEST_CONFIG.SUPABASE_ANON_KEY && 
           !FEST_CONFIG.SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY"));
}

if (typeof window !== 'undefined') window.FEST_CONFIG = FEST_CONFIG;
if (typeof global !== 'undefined') global.FEST_CONFIG = FEST_CONFIG;
if (typeof module !== 'undefined' && module.exports) {
    module.exports = FEST_CONFIG;
    module.exports.isSupabaseConfigured = isSupabaseConfigured;
}
