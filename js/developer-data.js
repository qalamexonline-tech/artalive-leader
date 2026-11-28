/**
 * QALAMX LABS - DEVELOPER DATA & SOFTWARE ECOSYSTEM REGISTRY
 * ==============================================================================
 * This file serves as the centralized source of truth for:
 *   1. Developer contacts (Website, Instagram, Phone/WhatsApp, Gmail, Logo)
 *   2. Other Apps & Software Ecosystem Showcase
 *   3. Reusable UI Modal Injector & Dialog Renderer
 *
 * TO ADD A NEW APP:
 * Simply add a new object to the DEVELOPER_DATA.apps array below!
 * ==============================================================================
 */

(function (root, factory) {
    if (typeof define === 'function' && define.amd) {
        define([], factory);
    } else if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.DEVELOPER_DATA = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {

    const DEVELOPER_DATA = {
        developer: {
            name: "QalamX Labs",
            legalName: "QalamX Labs Digital Technologies",
            tagline: "Digital Innovation & Creative Engineering Studio",
            badge: "Official Engineering Partner",
            description: "Crafting resilient digital ecosystems, festival scoring engines, and high-performance cross-platform software.",
            logo: "qalamxlabs.png",
            contacts: {
                website: {
                    label: "Official Website",
                    value: "www.qalamxlabs.com",
                    url: "https://www.qalamxlabs.com",
                    icon: "fas fa-globe",
                    type: "web"
                },
                instagram: {
                    label: "Instagram",
                    value: "@qalamxlabs",
                    url: "https://www.instagram.com/qalamxlabs?stkn=aXp0YmdxMHJvbnUy",
                    icon: "fab fa-instagram",
                    type: "social"
                },
                phone: {
                    label: "WhatsApp Support",
                    value: "+91 90729 87614",
                    url: "https://wa.me/919072987614",
                    tel: "+919072987614",
                    icon: "fab fa-whatsapp",
                    type: "phone"
                },
                email: {
                    label: "Email Desk",
                    value: "qalamxlabs@gmail.com",
                    url: "mailto:qalamxlabs@gmail.com",
                    icon: "fas fa-envelope",
                    type: "email"
                }
            }
        },

        // =========================================================================
        // OTHER APPS & ECOSYSTEM REGISTRY
        // Add new applications, tools, or services here to showcase them across all apps!
        // =========================================================================
        apps: [
            {
                id: "art-alive-admin",
                name: "Art Alive Admin Console",
                subtitle: "Central Festival Control & Scoring Terminal",
                badge: "Windows x64 & Web",
                badgeColor: "blue",
                description: "Complete festival administrative suite featuring live stage queue control, blind scoring terminals, candidate credentials, and instant PDF publication.",
                icon: "fas fa-shield-halved",
                iconColor: "#2563eb",
                iconBg: "rgba(37, 99, 235, 0.12)",
                webUrl: "admin/index.html",
                downloadUrl: "Art_Alive_2026_Central_Admin.exe",
                downloadLabel: "Download Windows x64",
                status: "active",
                featured: true
            },
            {
                id: "art-alive-leader",
                name: "Art Alive Team Leader Portal",
                subtitle: "Team Roster & Syllabus Nomination Desk",
                badge: "Android APK & Web",
                badgeColor: "emerald",
                description: "Touch-optimized master workbench for team leaders to review syllabus events, nominate candidates, resolve admin revisions, and track team championship points.",
                icon: "fas fa-users-gear",
                iconColor: "#059669",
                iconBg: "rgba(5, 150, 105, 0.12)",
                webUrl: "leader/index.html",
                downloadUrl: "Art_Alive_Leader.apk",
                downloadLabel: "Download Android APK",
                status: "active",
                featured: true
            },
            {
                id: "art-alive-member",
                name: "Art Alive Member & Candidate Portal",
                subtitle: "Personal Schedule & Published Results",
                badge: "Android APK & Web",
                badgeColor: "amber",
                description: "Personal student dashboard displaying registered programmes, stage schedule, chest numbers, venue locations, and official announced certificates.",
                icon: "fas fa-user-graduate",
                iconColor: "#d97706",
                iconBg: "rgba(217, 119, 6, 0.12)",
                webUrl: "member/index.html",
                downloadUrl: "Art_Alive_Member.apk",
                downloadLabel: "Download Android APK",
                status: "active",
                featured: false
            },
            {
                id: "art-alive-display",
                name: "Art Alive Live Stage & Projector Display",
                subtitle: "Real-Time Results & Stage Queue",
                badge: "Live Screen",
                badgeColor: "purple",
                description: "Full-screen projector-optimized live board showing on-stage performances, real-time leaderboard standings, and published winner announcements.",
                icon: "fas fa-tv",
                iconColor: "#7c3aed",
                iconBg: "rgba(124, 58, 237, 0.12)",
                webUrl: "display.html",
                downloadUrl: "",
                downloadLabel: "Launch Stage Screen",
                status: "active",
                featured: false
            }
            /*
            // TEMPLATE TO ADD MORE APPS:
            // ---------------------------------------------------------------------
            ,
            {
                id: "your-app-id",
                name: "App Name",
                subtitle: "App Subtitle / Platform",
                badge: "Android / iOS / Web",
                badgeColor: "teal", // blue, emerald, amber, purple, teal, rose
                description: "A short 1-2 sentence description of what the app does.",
                icon: "fas fa-mobile-screen",
                iconColor: "#0d9488",
                iconBg: "rgba(13, 148, 136, 0.12)",
                webUrl: "https://your-app-url.com",
                downloadUrl: "https://your-download-link.com",
                downloadLabel: "Get App",
                status: "active" // active, coming_soon, beta
            }
            */
        ]
    };

    /**
     * Resolves asset and web paths depending on whether the current page is
     * running in the root folder or a subfolder (e.g. /admin/, /leader/, /member/).
     */
    DEVELOPER_DATA.resolvePath = function(relativePath) {
        if (!relativePath) return '';
        if (relativePath.startsWith('http://') || relativePath.startsWith('https://') || relativePath.startsWith('mailto:') || relativePath.startsWith('tel:')) {
            return relativePath;
        }
        const pathname = (typeof window !== 'undefined' && window.location && window.location.pathname) ? window.location.pathname.replace(/\\/g, '/') : '';
        const isSubfolder = pathname.includes('/admin/') || pathname.includes('/leader/') || pathname.includes('/member/') || pathname.includes('/judge/');
        if (isSubfolder) {
            // Strip leading ./ or ../ if given
            const clean = relativePath.replace(/^(\.\/|\.\.\/)+/, '');
            // For logo located directly inside each app folder
            if (clean === 'qalamxlabs.png') return 'qalamxlabs.png';
            return '../' + clean;
        }
        return relativePath.replace(/^(\.\/|\.\.\/)+/, '');
    };

    /**
     * Detects current app ID based on URL location
     */
    DEVELOPER_DATA.detectCurrentAppId = function() {
        if (typeof window === 'undefined' || !window.location) return '';
        const path = window.location.pathname.replace(/\\/g, '/').toLowerCase();
        if (path.includes('/admin/')) return 'art-alive-admin';
        if (path.includes('/leader/')) return 'art-alive-leader';
        if (path.includes('/member/')) return 'art-alive-member';
        if (path.includes('display.html')) return 'art-alive-display';
        return '';
    };

    /**
     * Generates HTML markup for the Developer Modal
     */
    DEVELOPER_DATA.generateModalHTML = function(options) {
        options = options || {};
        const dev = DEVELOPER_DATA.developer;
        const c = dev.contacts;
        const currentAppId = options.currentAppId || DEVELOPER_DATA.detectCurrentAppId();
        const logoSrc = DEVELOPER_DATA.resolvePath(dev.logo);

        // Build Other Apps Cards HTML
        const appsHTML = DEVELOPER_DATA.apps.map(app => {
            const isCurrent = app.id === currentAppId;
            const appWebUrl = DEVELOPER_DATA.resolvePath(app.webUrl);
            const appDownloadUrl = DEVELOPER_DATA.resolvePath(app.downloadUrl);

            let actionBtns = '';
            if (isCurrent) {
                actionBtns = `<span class="dev-app-badge-current"><i class="fas fa-check-circle mr-1"></i> Current App</span>`;
            } else {
                if (appWebUrl) {
                    actionBtns += `<a href="${appWebUrl}" target="_blank" rel="noopener noreferrer" class="dev-app-btn dev-app-btn-primary"><i class="fas fa-arrow-up-right-from-square mr-1"></i> Open</a>`;
                }
                if (appDownloadUrl) {
                    actionBtns += `<a href="${appDownloadUrl}" download class="dev-app-btn dev-app-btn-outline"><i class="fas fa-download mr-1"></i> ${app.downloadLabel || 'Download'}</a>`;
                }
            }

            const badgeBg = app.badgeColor === 'emerald' ? 'rgba(5, 150, 105, 0.12)' :
                            app.badgeColor === 'amber' ? 'rgba(217, 119, 6, 0.12)' :
                            app.badgeColor === 'purple' ? 'rgba(124, 58, 237, 0.12)' :
                            'rgba(37, 99, 235, 0.12)';
            const badgeColor = app.badgeColor === 'emerald' ? '#059669' :
                               app.badgeColor === 'amber' ? '#b45309' :
                               app.badgeColor === 'purple' ? '#7c3aed' :
                               '#2563eb';

            return `
                <div class="dev-app-card ${isCurrent ? 'dev-app-card--current' : ''}">
                    <div class="dev-app-icon-wrap" style="background:${app.iconBg}; color:${app.iconColor};">
                        <i class="${app.icon}"></i>
                    </div>
                    <div class="dev-app-body">
                        <div class="dev-app-top-row">
                            <span class="dev-app-name">${app.name}</span>
                            <span class="dev-app-badge" style="background:${badgeBg}; color:${badgeColor};">${app.badge}</span>
                        </div>
                        <div class="dev-app-desc">${app.description}</div>
                        <div class="dev-app-actions">
                            ${actionBtns}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        return `
            <div class="dev-modal-hero">
                <div class="dev-modal-logo-wrap">
                    <img src="${logoSrc}" alt="${dev.name}" class="dev-modal-logo">
                </div>
                <div class="dev-modal-headline">
                    <h2 class="dev-modal-title">${dev.name}</h2>
                    <p class="dev-modal-tagline">${dev.tagline}</p>
                    <span class="badge badge-green font-mono fs-11 mt-1"><i class="fas fa-check-circle mr-1"></i> ${dev.badge}</span>
                </div>
            </div>

            <!-- Direct Connect Action Grid -->
            <div class="dev-connect-grid mt-4">
                <a href="${c.website.url}" target="_blank" rel="noopener noreferrer" class="dev-connect-tile dev-connect-tile--web">
                    <div class="dev-tile-icon"><i class="${c.website.icon}"></i></div>
                    <div class="dev-tile-info">
                        <span class="dev-tile-title">${c.website.label}</span>
                        <span class="dev-tile-val">${c.website.value}</span>
                    </div>
                    <i class="fas fa-arrow-up-right-from-square dev-tile-arrow"></i>
                </a>

                <a href="${c.phone.url}" target="_blank" rel="noopener noreferrer" class="dev-connect-tile dev-connect-tile--wa">
                    <div class="dev-tile-icon"><i class="${c.phone.icon}"></i></div>
                    <div class="dev-tile-info">
                        <span class="dev-tile-title">${c.phone.label}</span>
                        <span class="dev-tile-val">${c.phone.value}</span>
                    </div>
                    <i class="fas fa-arrow-up-right-from-square dev-tile-arrow"></i>
                </a>

                <a href="${c.instagram.url}" target="_blank" rel="noopener noreferrer" class="dev-connect-tile dev-connect-tile--ig">
                    <div class="dev-tile-icon"><i class="${c.instagram.icon}"></i></div>
                    <div class="dev-tile-info">
                        <span class="dev-tile-title">${c.instagram.label}</span>
                        <span class="dev-tile-val">${c.instagram.value}</span>
                    </div>
                    <i class="fas fa-arrow-up-right-from-square dev-tile-arrow"></i>
                </a>

                <a href="${c.email.url}" class="dev-connect-tile dev-connect-tile--email">
                    <div class="dev-tile-icon"><i class="${c.email.icon}"></i></div>
                    <div class="dev-tile-info">
                        <span class="dev-tile-title">${c.email.label}</span>
                        <span class="dev-tile-val">${c.email.value}</span>
                    </div>
                    <i class="fas fa-arrow-up-right-from-square dev-tile-arrow"></i>
                </a>
            </div>

            <!-- Other Apps & Ecosystem Showcase Section -->
            <div class="dev-apps-section">
                <div class="dev-apps-header">
                    <div class="dev-apps-title">
                        <i class="fas fa-cubes-stacked"></i>
                        <span>Software Ecosystem &amp; Other Apps</span>
                    </div>
                    <span class="dev-apps-count">${DEVELOPER_DATA.apps.length} Apps</span>
                </div>
                <div class="dev-apps-list">
                    ${appsHTML}
                </div>
            </div>
        `;
    };

    /**
     * Injects or updates developer modal content inside target container
     */
    DEVELOPER_DATA.mount = function(containerId) {
        if (typeof document === 'undefined') return;
        const modal = document.getElementById(containerId || 'developerModal');
        if (!modal) return;

        let card = modal.querySelector('.developer-modal-card');
        if (!card) {
            card = modal.querySelector('.modal-card');
        }
        if (!card) return;

        // Preserve close button if already present
        const closeBtn = card.querySelector('.modal-close-btn');
        const closeBtnHTML = closeBtn 
            ? closeBtn.outerHTML 
            : `<button type="button" class="modal-close-btn" onclick="closeDeveloperModal()">&times;</button>`;

        card.innerHTML = closeBtnHTML + DEVELOPER_DATA.generateModalHTML();
    };

    // Global Modal Open/Close bridges
    if (typeof window !== 'undefined') {
        window.openDeveloperModal = function() {
            const modal = document.getElementById('developerModal');
            if (modal) {
                // Ensure content is freshly mounted
                DEVELOPER_DATA.mount('developerModal');
                modal.classList.remove('hidden');
                modal.style.display = 'flex';
            }
        };

        window.closeDeveloperModal = function() {
            const modal = document.getElementById('developerModal');
            if (modal) {
                modal.classList.add('hidden');
                modal.style.display = 'none';
            }
        };

        // Auto-mount when DOM is ready
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', function() {
                DEVELOPER_DATA.mount('developerModal');
            });
        } else {
            setTimeout(function() {
                DEVELOPER_DATA.mount('developerModal');
            }, 0);
        }
    }

    return DEVELOPER_DATA;
}));
