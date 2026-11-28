// ==============================================================================
// FEST MANAGER PRO - CUSTOM FLOATING SELECT COMPONENT
// Beautiful · Animated · Zero-Config Dropdown Cards
// ==============================================================================

const CustomSelect = {
    instances: new WeakMap(),
    _prototypeHooked: false,

    init() {
        if (!this._prototypeHooked && typeof HTMLSelectElement !== 'undefined') {
            this._prototypeHooked = true;
            const originalValDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
            if (originalValDesc && originalValDesc.set) {
                Object.defineProperty(HTMLSelectElement.prototype, 'value', {
                    set: function(val) {
                        originalValDesc.set.call(this, val);
                        const inst = CustomSelect.instances.get(this);
                        if (inst) {
                            const opt = Array.from(this.options).find(o => o.value === val);
                            inst.updateSelected(val, opt ? opt.text : val, opt ? opt.dataset.html : null);
                        }
                    },
                    get: function() {
                        return originalValDesc.get.call(this);
                    }
                });
            }
        }

        document.querySelectorAll('select:not([data-custom-ignore])').forEach(sel => {
            this.enhance(sel);
        });

        // Watch for dynamically added select elements
        const bodyObserver = new MutationObserver(mutations => {
            for (const m of mutations) {
                m.addedNodes.forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        if (node.tagName === 'SELECT' && !node.hasAttribute('data-custom-ignore')) {
                            CustomSelect.enhance(node);
                        } else if (node.querySelectorAll) {
                            node.querySelectorAll('select:not([data-custom-ignore])').forEach(sel => {
                                CustomSelect.enhance(sel);
                            });
                        }
                    }
                });
            }
        });

        bodyObserver.observe(document.body, { childList: true, subtree: true });

        // Global click listener to close open dropdowns
        document.addEventListener('click', (e) => {
            document.querySelectorAll('.custom-select-wrap.is-open').forEach(wrap => {
                const inst = wrap._customSelectInstance;
                const popover = inst ? inst.popover : null;
                if (!wrap.contains(e.target) && (!popover || !popover.contains(e.target))) {
                    CustomSelect.close(wrap);
                }
            });
        });

        // Global Escape key to close
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.custom-select-wrap.is-open').forEach(wrap => {
                    CustomSelect.close(wrap);
                });
            }
        });

        // Auto-reposition on window scroll or resize
        window.addEventListener('scroll', (e) => {
            document.querySelectorAll('.custom-select-wrap.is-open').forEach(wrap => {
                const inst = wrap._customSelectInstance;
                if (!inst) return;
                if (inst.popover && inst.popover.contains(e.target)) return;

                const r = inst.trigger.getBoundingClientRect();
                if (r.bottom < 0 || r.top > window.innerHeight) {
                    CustomSelect.close(wrap);
                } else {
                    CustomSelect.positionPopover(wrap, inst);
                }
            });
        }, true);

        window.addEventListener('resize', () => {
            document.querySelectorAll('.custom-select-wrap.is-open').forEach(wrap => {
                const inst = wrap._customSelectInstance;
                if (inst) CustomSelect.positionPopover(wrap, inst);
            });
        });
    },

    enhance(selectEl) {
        if (!selectEl || this.instances.has(selectEl)) {
            const instance = this.instances.get(selectEl);
            if (instance) instance.sync();
            return;
        }

        // 1. Capture any existing inline style constraints BEFORE modifying native select
        const initialWidth = (selectEl.style.width && selectEl.style.width !== '1px') ? selectEl.style.width : '';
        const initialMinWidth = selectEl.style.minWidth || '';
        const initialMaxWidth = selectEl.style.maxWidth || '';
        const initialFlex = selectEl.style.flex || '';

        // Hide native select accessibly without causing browser "not focusable" form validation errors
        selectEl.style.position = 'absolute';
        selectEl.style.opacity = '0';
        selectEl.style.width = '1px';
        selectEl.style.height = '1px';
        selectEl.style.margin = '-1px';
        selectEl.style.padding = '0';
        selectEl.style.border = '0';
        selectEl.style.pointerEvents = 'none';
        selectEl.style.clip = 'rect(0, 0, 0, 0)';
        selectEl.style.clipPath = 'inset(50%)';
        selectEl.style.overflow = 'hidden';
        selectEl.setAttribute('tabindex', '-1');
        selectEl.setAttribute('aria-hidden', 'true');

        // Create wrapper
        const wrap = document.createElement('div');
        wrap.className = 'custom-select-wrap';
        if (selectEl.id) wrap.dataset.for = selectEl.id;
        if (selectEl.parentElement && selectEl.parentElement.classList.contains('select-wrap')) {
            selectEl.parentElement.classList.add('has-custom-select');
        }

        // Size variations
        const isSmall = selectEl.classList.contains('form-input-sm') || selectEl.classList.contains('input-sm') || selectEl.classList.contains('btn-sm');
        if (isSmall) {
            wrap.classList.add('custom-select-wrap--sm');
        }

        if (initialMaxWidth) wrap.style.maxWidth = initialMaxWidth;
        if (initialMinWidth) wrap.style.minWidth = initialMinWidth;
        if (initialWidth) wrap.style.width = initialWidth;
        if (initialFlex) wrap.style.flex = initialFlex;

        // Create Trigger button
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'custom-select-trigger' + (isSmall ? ' custom-select-trigger--sm' : '');
        trigger.setAttribute('aria-haspopup', 'listbox');
        trigger.setAttribute('aria-expanded', 'false');

        const label = document.createElement('span');
        label.className = 'custom-select-label';

        const arrow = document.createElement('span');
        arrow.className = 'custom-select-arrow';
        arrow.innerHTML = '<i class="fas fa-chevron-down"></i>';

        trigger.appendChild(label);
        trigger.appendChild(arrow);
        wrap.appendChild(trigger);

        // Create Popover Card
        const popover = document.createElement('div');
        popover.className = 'custom-select-popover hidden';
        if (selectEl.closest && selectEl.closest('.reg-dual-filter-row')) {
            popover.classList.add('custom-select-popover--compact');
        }

        const list = document.createElement('div');
        list.className = 'custom-select-list';
        list.setAttribute('role', 'listbox');
        popover.appendChild(list);
        wrap.appendChild(popover);

        // Insert wrapper right after select
        selectEl.parentNode.insertBefore(wrap, selectEl.nextSibling);

        const instance = {
            selectEl,
            wrap,
            trigger,
            label,
            arrow,
            popover,
            list,

            sync() {
                list.innerHTML = '';
                const options = Array.from(selectEl.options);

                if (options.length === 0) {
                    list.innerHTML = '<div class="custom-select-empty">No options available</div>';
                    label.innerText = '-- None --';
                    label.classList.add('is-placeholder');
                    return;
                }

                let selectedOpt = options.find(o => o.value === selectEl.value);
                if (!selectedOpt) {
                    selectedOpt = options.find(o => o.selected) || options[0];
                }

                options.forEach((opt, idx) => {
                    const isPlaceholder = opt.value === '' && (opt.text.startsWith('--') || idx === 0);

                    if (isPlaceholder) {
                        const header = document.createElement('div');
                        header.className = 'custom-select-header';
                        header.innerText = opt.text.replace(/^--\s*|\s*--$/g, '');
                        list.appendChild(header);
                        return;
                    }

                    const item = document.createElement('div');
                    item.className = 'custom-select-option';
                    item.dataset.value = opt.value;

                    const textSpan = document.createElement('span');
                    textSpan.className = 'custom-select-option-text';
                    if (opt.dataset && opt.dataset.html) {
                        textSpan.innerHTML = opt.dataset.html;
                    } else {
                        textSpan.innerText = opt.text;
                    }

                    const checkSpan = document.createElement('span');
                    checkSpan.className = 'custom-select-check';
                    checkSpan.innerHTML = '<i class="fas fa-check"></i>';

                    item.appendChild(textSpan);
                    item.appendChild(checkSpan);

                    if (opt.value === selectEl.value) {
                        item.classList.add('is-selected');
                    }

                    item.addEventListener('click', (e) => {
                        e.stopPropagation();
                        selectEl.value = opt.value;
                        instance.updateSelected(opt.value, opt.text, opt.dataset ? opt.dataset.html : null);
                        CustomSelect.close(wrap);

                        // Dispatch native events
                        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
                        if (typeof selectEl.onchange === 'function') {
                            selectEl.onchange(new Event('change'));
                        }
                    });

                    list.appendChild(item);
                });

                instance.updateLabel(
                    selectedOpt ? selectedOpt.text : '', 
                    selectedOpt ? selectedOpt.value === '' : true,
                    selectedOpt && selectedOpt.dataset ? selectedOpt.dataset.html : null
                );
            },

            updateLabel(text, isPlaceholder, htmlContent) {
                if (htmlContent) {
                    label.innerHTML = htmlContent;
                } else {
                    label.innerText = text || '-- Select --';
                }
                if (isPlaceholder || !text || text.startsWith('--')) {
                    label.classList.add('is-placeholder');
                } else {
                    label.classList.remove('is-placeholder');
                }
            },

            updateSelected(value, text, htmlContent) {
                list.querySelectorAll('.custom-select-option').forEach(item => {
                    if (item.dataset.value === value) {
                        item.classList.add('is-selected');
                    } else {
                        item.classList.remove('is-selected');
                    }
                });
                if (!htmlContent) {
                    const opt = Array.from(selectEl.options).find(o => o.value === value);
                    if (opt && opt.dataset && opt.dataset.html) htmlContent = opt.dataset.html;
                }
                instance.updateLabel(text, value === '', htmlContent);
            }
        };

        wrap._customSelectInstance = instance;
        selectEl._customSelectInstance = instance;
        this.instances.set(selectEl, instance);

        // Initial render
        instance.sync();

        // Toggle dropdown on click
        trigger.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (selectEl.disabled) return;

            const isOpen = wrap.classList.contains('is-open');
            document.querySelectorAll('.custom-select-wrap.is-open').forEach(w => {
                if (w !== wrap) CustomSelect.close(w);
            });

            if (isOpen) {
                CustomSelect.close(wrap);
            } else {
                CustomSelect.open(wrap, instance);
            }
        });

        // Watch for mutations on the native <select>
        const observer = new MutationObserver(() => {
            instance.sync();
            if (wrap.classList.contains('is-open')) {
                CustomSelect.positionPopover(wrap, instance);
            }
        });
        observer.observe(selectEl, { childList: true, attributes: true, subtree: true });

        // Hover sync in case value changed without triggering setter
        trigger.addEventListener('mouseenter', () => {
            const curOpt = Array.from(selectEl.options).find(o => o.value === selectEl.value);
            if (curOpt && label.innerText !== curOpt.text) {
                instance.updateSelected(curOpt.value, curOpt.text);
            }
        });
    },

    open(wrap, instance) {
        wrap.classList.add('is-open');
        instance.trigger.setAttribute('aria-expanded', 'true');

        // Move popover to document.body so it NEVER clips under cards, modals, or overflow:hidden
        document.body.appendChild(instance.popover);
        instance.popover.classList.remove('hidden');

        this.positionPopover(wrap, instance);

        const selectedEl = instance.list.querySelector('.custom-select-option.is-selected');
        if (selectedEl) {
            selectedEl.scrollIntoView({ block: 'nearest' });
        }
    },

    positionPopover(wrap, instance) {
        if (!wrap.classList.contains('is-open')) return;
        const trigger = instance.trigger;
        const popover = instance.popover;
        const list = instance.list;
        const triggerRect = trigger.getBoundingClientRect();

        const filterRow = wrap.closest('.reg-dual-filter-row');
        const isCompact = filterRow !== null;
        if (isCompact) {
            popover.classList.add('custom-select-popover--compact');
        }

        // Parent container constraint (e.g. syllabus sidebar or mobile container)
        const navEl = wrap.closest('.reg-studio-nav') || wrap.closest('.card') || wrap.closest('aside') || null;
        const navRect = navEl ? navEl.getBoundingClientRect() : null;
        const boundaryRight = navRect && navRect.right > 0 ? Math.min(window.innerWidth - 8, navRect.right - 4) : (window.innerWidth - 8);
        const boundaryLeft = navRect && navRect.left >= 0 ? Math.max(8, navRect.left + 4) : 8;
        const maxAllowedW = Math.max(120, boundaryRight - boundaryLeft);

        // Desired width: match trigger width or content, clamped within container boundaries
        let popWidth = Math.max(triggerRect.width, isCompact ? 140 : 180);
        if (popWidth > maxAllowedW) {
            popWidth = maxAllowedW;
        }

        // Determine horizontal alignment:
        // If trigger is in the right half of the container or screen, align right edge of popover with trigger's right edge
        const triggerMid = triggerRect.left + triggerRect.width / 2;
        const containerMid = navRect ? (navRect.left + navRect.width / 2) : (window.innerWidth / 2);
        const alignRight = triggerMid > containerMid || (filterRow && wrap.closest('.select-wrap') === filterRow.children[1]);

        let left;
        if (alignRight) {
            left = triggerRect.right - popWidth;
        } else {
            left = triggerRect.left;
        }

        // Strict boundary enforcement: NEVER bleed past boundaryRight or boundaryLeft
        if (left + popWidth > boundaryRight) {
            left = boundaryRight - popWidth;
        }
        if (left < boundaryLeft) {
            left = boundaryLeft;
            if (left + popWidth > boundaryRight) {
                popWidth = boundaryRight - left;
            }
        }

        popover.style.position = 'fixed';
        popover.style.zIndex = '9999999';
        popover.style.minWidth = '0px';
        popover.style.maxWidth = `${Math.min(window.innerWidth - 16, Math.round(maxAllowedW))}px`;
        popover.style.width = `${Math.min(window.innerWidth - 16, Math.round(popWidth))}px`;
        if (alignRight) {
            const rightOffset = Math.max(8, window.innerWidth - Math.min(window.innerWidth - 8, triggerRect.right));
            popover.style.right = `${rightOffset}px`;
            popover.style.left = 'auto';
        } else {
            popover.style.left = `${Math.max(8, Math.round(left))}px`;
            popover.style.right = 'auto';
        }
        popover.style.bottom = 'auto';
        popover.style.boxSizing = 'border-box';

        // Available vertical space
        const spaceBelow = window.innerHeight - triggerRect.bottom - 12;
        const spaceAbove = triggerRect.top - 12;

        // Reset list maxHeight to measure natural height
        list.style.maxHeight = '240px';
        const popHeight = popover.offsetHeight || 260;

        // Prefer downward if space permits, otherwise flip upward
        if (spaceBelow < popHeight && spaceAbove > spaceBelow) {
            const maxListH = Math.min(240, Math.max(90, spaceAbove - 40));
            list.style.maxHeight = `${maxListH}px`;
            const finalPopH = popover.offsetHeight;
            popover.style.bottom = 'auto';
            popover.style.top = `${Math.max(8, triggerRect.top - finalPopH - 6)}px`;
            popover.classList.add('popover-up');
        } else {
            const maxListH = Math.min(240, Math.max(90, spaceBelow - 40));
            list.style.maxHeight = `${maxListH}px`;
            popover.style.bottom = 'auto';
            popover.style.top = `${triggerRect.bottom + 6}px`;
            popover.classList.remove('popover-up');
        }
    },

    close(wrap) {
        wrap.classList.remove('is-open');
        const instance = wrap._customSelectInstance;
        const popover = instance ? instance.popover : wrap.querySelector('.custom-select-popover') || document.body.querySelector(`.custom-select-popover[data-for="${wrap.dataset.for}"]`);
        if (popover) {
            popover.classList.add('hidden');
            // Put popover back inside wrap when closed
            if (popover.parentNode === document.body) {
                wrap.appendChild(popover);
            }
        }
        const trigger = wrap.querySelector('.custom-select-trigger');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
    },

    sync(target) {
        const el = typeof target === 'string' ? document.getElementById(target) : target;
        if (el && this.instances.has(el)) {
            this.instances.get(el).sync();
        }
    },

    syncAll() {
        document.querySelectorAll('select').forEach(sel => {
            this.sync(sel);
        });
    }
};

// Auto-initialize
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => CustomSelect.init());
} else {
    CustomSelect.init();
}
