(function () {
    'use strict';

    const cfg = window.__LISTING__ || {};
    const { storeId, listingId, data: ssrData, message, category, family } = cfg;

    const editorListing = new Quill('#listingDescription', {
        readOnly: true,
        theme: 'snow',
        modules: {
            toolbar: false
        }
    });

    const editorProduct = new Quill('#productDescription', {
        readOnly: true,
        theme: 'snow',
        modules: {
            toolbar: false
        }
    });

    const elLoading = document.getElementById('listingLoading');
    const elContent = document.getElementById('listingContent');
    const elError = document.getElementById('listingError');
    const elErrorMsg = document.getElementById('listingErrorMsg');
    const elErrorHeader = document.getElementById('errorHeader');
    const retryBtn = document.getElementById('listingRetry');
    const qtyEl = document.getElementById('qty');

    let max = 1000;

    function showContent() {
        elLoading.classList.add('hidden');
        elError.classList.add('hidden');
        elContent.classList.remove('hidden');
        elContent.classList.add('opacity-0');
        void elContent.offsetWidth;
        elContent.classList.remove('opacity-0');
        elContent.classList.add('opacity-100');
    }

    function showError(msg, headerMsg = "Couldn't load this listing") {
        elLoading.classList.add('hidden');
        elContent.classList.add('hidden');
        elError.classList.remove('hidden');
        elErrorHeader.innerHTML = headerMsg;
        elErrorMsg.textContent = msg || 'Something went wrong.';
    }

    const CDN = 'https://cdn.cococe.rw/';

    function imageUrl(storageKey) {
        if (!storageKey) return null;
        if (/^https?:\/\//i.test(storageKey)) return storageKey;
        return CDN + storageKey.replace(/^\/+/, '');
    }

    function formatMoney(amount, currencyCode = 'USD') {
        const numericAmount = Number(amount);
        if (amount == null || Number.isNaN(numericAmount)) return '';
        return new Intl.NumberFormat('en-RW', {
            style: 'currency',
            currency: currencyCode,
            currencyDisplay: 'code',
            maximumFractionDigits: 0,
        }).format(numericAmount);
    }

    function stockLabel(inv) {
        if (!inv) return { label: 'Unknown', tone: 'slate' };
        switch (inv.availability_status) {
            case 'in_stock': return { label: 'In stock', tone: 'emerald' };
            case 'low_stock': return { label: `Only ${inv.available_quantity} left`, tone: 'amber' };
            case 'out_of_stock': return { label: 'Out of stock', tone: 'rose' };
            case 'untracked': return { label: 'Untracked', tone: 'slate' };
            default: return { label: 'Unknown', tone: 'slate' };
        }
    }

    function setText(id, text) {
        const el = document.getElementById(id);
        if (el) el.textContent = text ?? '';
    }

    function setHTML(id, html) {
        const el = document.getElementById(id);
        if (el) el.innerHTML = html ?? '';
    }

    function toggle(id, show) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.toggle('hidden', !show);
    }

    function escapeAttr(s) {
        return String(s ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    let endsAtCountdownInterval = null;

    function startPriceCountdown(isOnSale, endsAt, container) {
        if (!container) return;

        if (endsAtCountdownInterval) {
            clearInterval(endsAtCountdownInterval);
            endsAtCountdownInterval = null;
        }

        if (!isOnSale) {
            container.textContent = '';
            container.classList.add('hidden');
            return;
        }

        container.classList.remove('hidden');
        if (!endsAt) return;

        const endTime = new Date(endsAt).getTime();
        if (Number.isNaN(endTime)) {
            container.textContent = 'Invalid date';
            return;
        }

        const updateCountdown = () => {
            const remaining = endTime - Date.now();
            if (remaining <= 0) {
                container.textContent = 'Price period ended';
                container.classList.add('hidden');
                if (endsAtCountdownInterval) {
                    clearInterval(endsAtCountdownInterval);
                    endsAtCountdownInterval = null;
                }
                return;
            }
            const days = Math.floor(remaining / (1000 * 60 * 60 * 24));
            const hours = Math.floor((remaining / (1000 * 60 * 60)) % 24);
            const minutes = Math.floor((remaining / (1000 * 60)) % 60);
            const seconds = Math.floor((remaining / 1000) % 60);
            const pad = v => String(v).padStart(2, '0');
            container.textContent = days > 0
                ? `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s remaining`
                : `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s remaining`;
        };

        updateCountdown();
        if (endTime > Date.now()) {
            endsAtCountdownInterval = setInterval(updateCountdown, 1000);
        }
    }

    function specRow(label, value) {
        return `
        <div class="flex justify-between gap-3 py-2">
          <dt class="text-slate-500">${escapeAttr(label)}</dt>
          <dd class="text-right font-medium text-slate-900">${escapeAttr(String(value))}</dd>
        </div>`;
    }

    function applyStockTone(stock) {
        const badge = document.getElementById('stockBadge');
        const dot = document.getElementById('stockDot');
        if (!badge || !dot) return;

        const tones = {
            emerald: { bg: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-600' },
            amber: { bg: 'bg-amber-50 text-amber-700', dot: 'bg-amber-600' },
            rose: { bg: 'bg-rose-50 text-rose-700', dot: 'bg-rose-600' },
            slate: { bg: 'bg-slate-100 text-slate-600', dot: 'bg-slate-400' },
        };

        badge.className = 'mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold';
        Object.values(tones).forEach(t => {
            badge.classList.remove(...t.bg.split(' '));
            dot.classList.remove(t.dot);
        });

        const t = tones[stock.tone] || tones.slate;
        badge.classList.add(...t.bg.split(' '));
        dot.classList.add(t.dot);
    }

    function highlightThumb(thumbsEl, activeIdx) {
        thumbsEl.querySelectorAll('[data-thumb]').forEach(t => {
            if (t.dataset.thumb === 'video') return;
            const isActive = Number(t.dataset.thumb) === activeIdx;
            t.classList.toggle('border-brand', isActive);
            t.classList.toggle('border-transparent', !isActive);
        });
    }

    // ---- Purchasability (status + quantity) ----
    let currentVariant = null;

    function getVariantPurchasability(v) {
        if (!v) return { purchasable: false, reason: 'No variant selected' };
        if (v.status && v.status !== 'active') {
            return { purchasable: false, reason: 'This variant is not available' };
        }
        if (Number(v.availableQuantity) <= 0) {
            return { purchasable: false, reason: 'Out of stock' };
        }
        if (v.stock?.tone === 'rose') {
            return { purchasable: false, reason: 'Out of stock' };
        }
        return { purchasable: true, reason: null };
    }

    function isPurchasable(v) {
        return getVariantPurchasability(v).purchasable;
    }

    // Keep alias for any old calls
    function isOOS(v) {
        return !isPurchasable(v);
    }

    function updateActionButtons(v) {
        const { purchasable, reason } = getVariantPurchasability(v);

        ['addToCartBtn', 'buyNowBtn'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.disabled = !purchasable;
            el.title = purchasable ? '' : (reason || 'Unavailable');
        });

        const wishlistBtn = document.getElementById('wishlistBtn');
        if (wishlistBtn) wishlistBtn.disabled = !v;

        if (qtyEl) {
            max = Math.min(99, Math.max(1, Number(v?.availableQuantity) || 1));
            qtyEl.max = String(max);
            if (Number(qtyEl.value) > max) qtyEl.value = String(max);
        }

        const noteEl = document.getElementById('purchaseNote');

        if (noteEl) {
            if (!purchasable && reason) {
                noteEl.textContent = reason;
                noteEl.classList.remove('hidden');
            } else {
                noteEl.textContent = '';
                noteEl.classList.add('hidden');
            }
        }

        updateWishlistLabel(v);
    }

    function isWishlisted(variantId) {
        if (!variantId) return false;
        try {
            const raw = localStorage.getItem('wishlist') || '[]';
            const list = JSON.parse(raw);
            return Array.isArray(list) && list.includes(variantId);
        } catch {
            return false;
        }
    }

    function updateWishlistLabel(v) {
        const label = document.getElementById('wishlistLabel');
        if (!label) return;
        label.textContent = v && isWishlisted(v.id) ? 'In wishlist' : 'Add to wishlist';
    }

    function onVariantChange(variant, gallery, mainImg, thumbsEl) {
        currentVariant = variant;

        setText('priceMain', variant.currentPriceLabel);
        if (variant.isOnSale && variant.salePriceLabel) {
            toggle('priceOriginal', true);
            toggle('saleBadge', true);
            setText('priceOriginal', variant.priceLabel);
        } else {
            toggle('priceOriginal', false);
            toggle('saleBadge', false);
        }

        applyStockTone(variant.stock);
        setText('stockText', variant.stock.label);

        if (variant.imageUrl) {
            const idx = gallery.findIndex(g => g.url === variant.imageUrl);
            if (idx >= 0) {
                mainImg.src = gallery[idx].url;
                highlightThumb(thumbsEl, idx);
            }
        }

        startPriceCountdown(variant.isOnSale, variant.saleEndsAt, document.getElementById('counter'));
        updateActionButtons(variant);
    }

    let relatedLoaded = false;
    let relatedObserver = null;

    function showRelatedSkeleton() {
        document.getElementById('relatedSkeleton')?.classList.remove('hidden');
    }

    function hideRelatedSkeleton() {
        document.getElementById('relatedSkeleton')?.classList.add('hidden');
    }

    async function loadRelatedListings(listingId, family, category) {
        const root = document.getElementById('relatedListings');
        if (!root) return;

        if (relatedLoaded) return;
        relatedLoaded = true;
        root.dataset.state = 'loading';
        showRelatedSkeleton();

        // Nothing to compare against — short-circuit
        if (!listingId) {
            hideRelatedSkeleton();
            document.getElementById('relatedEmpty')?.classList.remove('hidden');
            root.dataset.state = 'empty';
            return;
        }

        try {
            const base = `${window.__APP__?.protocal || 'https://'}api.${window.__APP__?.domainName || 'cococe.rw'}`;
            const res = await axios.get(`${base}/listings/${listingId}/similar`, {
                params: { family: family || '', category: category || '' },
                withCredentials: true,
            });

            const raw = res.data;

            if (Array.isArray(raw) && raw.length <= 0) {
                root.classList.add('hidden')
            }

            const items =
                Array.isArray(raw) ? raw :
                    Array.isArray(raw?.data) ? raw.data :
                        Array.isArray(raw?.result) ? raw.result : [];

            const filtered = items.filter(x => x.listing_id !== listingId);

            renderRelatedCards(filtered);
            root.dataset.state = filtered.length ? 'ready' : 'empty';
        } catch (err) {
            console.error('[related] fetch failed:', err);
            hideRelatedSkeleton();
            document.getElementById('relatedEmpty')?.classList.remove('hidden');
            root.dataset.state = 'error';
        }
    }

    function initRelatedObserver(id, family, category) {
        const root = document.getElementById('relatedListings');
        if (!root) return;

        // Fallback for very old browsers — just load immediately
        if (!('IntersectionObserver' in window)) {
            loadRelatedListings(id, family, category);
            return;
        }

        // If the section is already in view on first paint (e.g. tall screens,
        // or user navigated via anchor), load right away.
        const preCheck = root.getBoundingClientRect();
        if (preCheck.top < window.innerHeight && preCheck.bottom > 0) {
            loadRelatedListings(id, family, category);
            return;
        }

        relatedObserver = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (entry.isIntersecting) {
                    loadRelatedListings(id, family, category);
                    relatedObserver?.disconnect();
                    relatedObserver = null;
                    break;
                }
            }
        }, {
            // Start loading slightly before the section fully enters view —
            // gives the request a head start so the skeleton isn't visible long.
            rootMargin: '200px 0px',
            threshold: 0.01,
        });

        relatedObserver.observe(root);
    }

    function hydrate(data) {
        if (!data) return;
        const currencyCode = data.base_currency?.code || 'USD';

        const variants = (data.variants || []).map(v => ({
            id: v.id,
            sku: v.sku,
            status: v.status || null,
            availableQuantity: Number(v.inventory?.available_quantity ?? 0),
            price: Number(v.regular_price),
            priceLabel: formatMoney(v.regular_price, currencyCode),
            salePrice: v.sale_price != null ? Number(v.sale_price) : null,
            salePriceLabel: v.sale_price != null ? formatMoney(v.sale_price, currencyCode) : null,
            isOnSale: !!v.is_on_sale,
            currentPrice: Number(v.current_price ?? v.regular_price),
            currentPriceLabel: formatMoney(v.current_price ?? v.regular_price, currencyCode),
            imageUrl: imageUrl(v.image_url),
            attributes: Array.isArray(v.attributes) ? v.attributes : [],
            inventory: v.inventory || null,
            stock: stockLabel(v.inventory),
            saleStartAt: v.promotion_starts_at,
            saleEndsAt: v.promotion_ends_at,
        }));

        const variantImages = variants
            .filter(v => v.imageUrl)
            .map(v => ({ url: v.imageUrl, source: 'variant', variantId: v.id }));

        const productImages = (data.product_media || [])
            .filter(m => m.media_type === 'image' && m.storage_key)
            .map(m => ({ url: imageUrl(m.storage_key), source: 'product' }));

        const seen = new Set();
        const gallery = [...variantImages, ...productImages].filter(img => {
            if (seen.has(img.url)) return false;
            seen.add(img.url);
            return true;
        });

        const videoKey = data.listing_video_storage_key || null;
        const videoUrl = videoKey ? imageUrl(videoKey) : null;

        setText('listingTitle', data.title);

        if (data.product_title && data.product_title !== data.title) {
            toggle('listingProductTitle', true);
            setText('listingProductTitle', data.product_title);
        }

        const bcCat = document.getElementById('breadcrumbCategory');
        if (bcCat) {
            bcCat.textContent = data.category || 'Products';
            bcCat.href = `/category/${(data.category || '').toLowerCase()}`;
        }
        const bcBrand = document.getElementById('breadcrumbBrand');
        if (bcBrand) {
            bcBrand.textContent = data.brand || 'Brand';
            bcBrand.href = `/brand/${(data.brand || '').toLowerCase()}`;
        }
        setText('breadcrumbTitle', data.title);

        const brandLogo = document.getElementById('brandLogo');
        if (brandLogo && data.brand_logo_url) {
            brandLogo.src = imageUrl(data.brand_logo_url);
            brandLogo.alt = data.brand || '';
            brandLogo.classList.remove('hidden');
        }
        setText('brandName', data.brand || 'Generic');
        if (data.family) {
            toggle('brandSep', true);
            toggle('familyName', true);
            setText('familyName', data.family);
        }

        const mainImg = document.getElementById('galleryMainImg');
        const thumbsEl = document.getElementById('galleryThumbs');
        thumbsEl.innerHTML = '';

        if (gallery.length) {
            mainImg.src = gallery[0].url;
            mainImg.alt = data.title;
        }

        if (videoUrl) {
            const videoThumb = document.createElement('button');
            videoThumb.type = 'button';
            videoThumb.dataset.thumb = 'video';
            videoThumb.className =
                'relative flex h-16 w-16 shrink-0 snap-start items-center justify-center rounded-lg border-2 border-slate-200 bg-slate-900 text-white transition hover:border-brand sm:h-20 sm:w-20';
            videoThumb.innerHTML = `
          <svg class="h-6 w-6" fill="currentColor" viewBox="0 0 20 20">
            <path d="M6.3 4.2A1 1 0 0 0 5 5.1v9.8a1 1 0 0 0 1.3.9l9.4-4.9a1 1 0 0 0 0-1.8L6.3 4.2Z"/>
          </svg>
          <span class="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[8px] font-bold">HD</span>
        `;
            thumbsEl.appendChild(videoThumb);
        }

        gallery.forEach((img, i) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.dataset.thumb = String(i);
            btn.dataset.variantId = img.variantId || '';
            btn.className =
                `relative h-16 w-16 shrink-0 snap-start overflow-hidden rounded-lg border-2 bg-slate-100 transition sm:h-20 sm:w-20 ` +
                (i === 0 ? 'border-brand' : 'border-transparent hover:border-slate-300');
            btn.innerHTML = `<img src="${img.url}" alt="" class="h-full w-full object-cover" loading="lazy">`;
            thumbsEl.appendChild(btn);
        });

        if (videoUrl) {
            isVideoAvailable(videoUrl).then((ok) => {
                if (!ok) {
                    console.warn('[listing] video unavailable, hiding UI:', videoUrl);
                    hideVideoUi();
                    return;
                }

                const videoEl = document.getElementById('listingVideo');
                const videoSrc = document.getElementById('listingVideoSource');
                const videoBadge = document.getElementById('videoOpenBadge');

                if (!videoEl || !videoSrc) return;
                videoSrc.src = videoUrl;
                if (gallery[0]?.url) videoEl.poster = gallery[0].url;
                videoEl.load();
                videoBadge?.classList.remove('hidden');

                videoEl.addEventListener('error', () => {
                    console.warn('[listing] video failed after probe:', videoUrl);
                    hideVideoUi();
                }, { once: true });
            });
        } else {
            hideVideoUi();
        }

        function hideVideoUi() {
            document.getElementById('videoOpenBadge')?.classList.add('hidden');
            document.getElementById('galleryThumbs')
                ?.querySelector('[data-thumb="video"]')?.remove();
            const videoEl = document.getElementById('listingVideo');
            if (videoEl) {
                videoEl.pause?.();
                videoEl.removeAttribute('src');
                videoEl.querySelectorAll('source').forEach(s => s.removeAttribute('src'));
                videoEl.load?.();
            }
        }

        const firstPurchasableIdx = variants.findIndex(v => isPurchasable(v));
        const defaultIdx = firstPurchasableIdx >= 0 ? firstPurchasableIdx : 0;
        const defaultVariant = variants[defaultIdx] || null;
        const counter = document.getElementById('counter');

        if (defaultVariant) {
            currentVariant = defaultVariant;
            setText('priceMain', defaultVariant.currentPriceLabel);
            if (defaultVariant.isOnSale && defaultVariant.salePriceLabel) {
                toggle('priceOriginal', true);
                toggle('saleBadge', true);
                setText('priceOriginal', defaultVariant.priceLabel);
            } else {
                toggle('priceOriginal', false);
                toggle('saleBadge', false);
            }
            applyStockTone(defaultVariant.stock);
            setText('stockText', defaultVariant.stock.label);
            startPriceCountdown(defaultVariant.isOnSale, defaultVariant.saleEndsAt, counter);
        } else {
            setText('priceMain', '—');
            setText('stockText', 'Not available');
            toggle('priceOriginal', false);
            toggle('saleBadge', false);
            counter?.classList.add('hidden');
            if (counter) counter.textContent = '';
        }

        if (variants.length) {
            toggle('variantSection', true);
            setText('variantCount', `${variants.length} option${variants.length === 1 ? '' : 's'}`);

            const list = document.getElementById('variantList');
            list.innerHTML = '';

            variants.forEach((v, idx) => {
                const { purchasable, reason } = getVariantPurchasability(v);
                const checked = idx === defaultIdx ? 'checked' : '';
                const disabled = !purchasable ? 'disabled' : '';

                const label = document.createElement('label');
                label.className =
                    'group relative w-[170px] shrink-0 snap-start cursor-pointer sm:w-auto' +
                    (!purchasable ? ' opacity-60 cursor-not-allowed' : '');
                label.title = purchasable ? '' : (reason || 'Unavailable');
                label.innerHTML = `
            <input type="radio" name="variant" value="${v.id}"
                   data-variant-radio data-variant-index="${idx}"
                   class="peer sr-only" ${checked} ${disabled}>
            <span class="flex items-center gap-2 rounded-lg border-2 border-slate-200 bg-white p-2 transition
                         peer-checked:border-brand peer-checked:bg-brand-ultralight
                         peer-disabled:cursor-not-allowed peer-disabled:opacity-70
                         hover:border-slate-300">
              ${v.imageUrl
                        ? `<img src="${v.imageUrl}" alt="" class="h-10 w-10 shrink-0 rounded object-cover" loading="lazy">`
                        : `<div class="h-10 w-10 shrink-0 rounded bg-slate-100"></div>`}
              <span class="min-w-0 flex-1">
                <span class="block truncate text-xs font-semibold text-slate-900">
                  ${escapeAttr(v.attributes.map(a => a.value).join(' / ') || v.sku)}
                </span>
                <span class="block truncate text-[11px] text-slate-500">${escapeAttr(v.currentPriceLabel)}</span>
              </span>
              ${!purchasable
                        ? `<span class="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">N/A</span>`
                        : ''}
            </span>`;
                list.appendChild(label);

                label.querySelector('input').addEventListener('change', (e) => {
                    if (!e.target.checked) return;
                    onVariantChange(v, gallery, mainImg, thumbsEl);
                });
            });
        } else {
            toggle('variantSection', false);
        }

        //setHTML('listingDescription', data.description || '');
        const dsc = editorListing.clipboard.convert({ html: data.description });

        if (dsc) {
            editorListing.setContents(dsc, 'api');
        } else {
            editorListing.setContents('<em class="text-ink-400">No description</em>');
        }

        const p_dsc = editorProduct.clipboard.convert({ html: data.product_description });
        if (p_dsc) {
            toggle('productDescriptionWrap', true);
            editorProduct.setContents(p_dsc, 'api');
        } else {
            editorProduct.setContents('<em class="text-ink-400">No description</em>');
            toggle('productDescriptionWrap', false);
        }

        // if (data.product_description) {
        //     toggle('productDescriptionWrap', true);
        //     setHTML('productDescription', data.product_description);
        // } else {
        //     toggle('productDescriptionWrap', false);
        // }

        if (productImages.length) {
            toggle('productGallerySection', true);
            const grid = document.getElementById('productGalleryGrid');
            grid.innerHTML = '';
            productImages.forEach(img => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.dataset.thumbOpen = img.url;
                btn.className = 'group overflow-hidden rounded-lg bg-slate-100';
                btn.innerHTML = `
            <img src="${img.url}" alt=""
                 class="aspect-square w-full object-contain transition duration-200 group-hover:scale-105"
                 loading="lazy">`;
                btn.addEventListener('click', () => {
                    const idx = gallery.findIndex(g => g.url === img.url);
                    if (idx >= 0) {
                        mainImg.src = gallery[idx].url;
                        highlightThumb(thumbsEl, idx);
                        document.querySelector('[data-component="listing-gallery"]')
                            ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                });
                grid.appendChild(btn);
            });
        } else {
            toggle('productGallerySection', false);
        }

        const specs = document.getElementById('specsList');
        const attrMap = new Map();
        for (const v of variants) {
            for (const a of v.attributes) {
                if (!attrMap.has(a.name)) attrMap.set(a.name, new Set());
                attrMap.get(a.name).add(a.value);
            }
        }

        let specsHtml = '';
        if (data.brand) specsHtml += specRow('Brand', data.brand);
        if (data.family) specsHtml += specRow('Model', data.family);
        if (data.category) specsHtml += specRow('Category', data.category);
        attrMap.forEach((values, name) => {
            specsHtml += specRow(name, Array.from(values).join(' / '));
        });
        specs.innerHTML = specsHtml;

        const vendorName = data.vendor_name || 'COCOCE Vendor';
        setText('vendorName', vendorName);
        document.getElementById('storeVisitLink').href =
            `${window.__APP__?.protocal || ''}${window.__APP__?.domainName || ''}/store/${data.store_id}`;

        const socialEl = document.getElementById('storeSocialNetwork');
        if (socialEl) {
            const social =
                data.store_meta?.instagram ||
                data.store_meta?.tiktok ||
                data.store_meta?.facebook ||
                data.store_meta?.twitter ||
                null;
            if (social) {
                socialEl.href = social;
                socialEl.textContent = 'Store social network';
                socialEl.classList.remove('hidden');
            } else {
                socialEl.removeAttribute('href');
                socialEl.textContent = '';
                socialEl.classList.add('hidden');
            }
        }

        setHTML('vendorStatus', `<span class="flex items-center gap-1"><i data-lucide="circle-check-big" class="w-4 h-4 text-brand"></i>${data.vendor_verification} vendor</span>`);
        setText('storeRating', data.store_rating);
        setText('vendorInitial', vendorName.charAt(0).toUpperCase());

        updateJsonLd(data, variants, gallery, currencyCode);

        initGalleryInteractions(gallery, mainImg, thumbsEl);
        initLightbox(gallery, mainImg);

        updateActionButtons(currentVariant);
    }

    function renderRelatedCards(items) {
        const gridEl = document.getElementById('relatedGrid');
        const skeletonEl = document.getElementById('relatedSkeleton');
        const emptyEl = document.getElementById('relatedEmpty');
        if (!gridEl || !skeletonEl || !emptyEl) return;

        if (!Array.isArray(items) || items.length === 0) {
            skeletonEl.classList.add('hidden');
            gridEl.classList.add('hidden');
            emptyEl.classList.remove('hidden');
            return;
        }

        const currency = items[0].currency_code || ssrData?.base_currency?.code || 'RWF';

        gridEl.innerHTML = items.map(item => {
            const price = formatMoney(item.current_price, currency);
            const original = item.is_on_sale ? formatMoney(item.regular_price, currency) : null;
            const saleBadge = item.is_on_sale
                ? `<span class="rounded-full bg-brand px-1.5 py-0.5 text-[9px] font-bold text-white">-${Math.round(Number(item.discount_percentage) || 0)}%</span>`
                : '';
            const img = imageUrl(item.image_url);
            const title = escapeAttr(item.listing_title || item.product_title || 'Listing');

            return `
                <a href="/l/${encodeURIComponent(item.listing_id)}?t=${item.listing_title}"
                    class="group flex flex-col overflow-hidden rounded-2xl bg-white p-3 shadow-sm transition hover:shadow-md"
                    title="${title}">
                    <div class="aspect-square w-full overflow-hidden rounded-xl bg-slate-100">
                    ${img ? `<img src="${img}" alt="${title}" loading="lazy"
                                    class="h-full w-full object-contain transition duration-200 group-hover:scale-105">`
                    : `<div class="h-full w-full"></div>`}
                    </div>
                    <div class="mt-2.5 line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-slate-900">${title}</div>
                    <div class="mt-1 flex items-baseline flex-wrap gap-1.5">
                    <span class="text-sm font-extrabold text-slate-950">${price}</span>
                    ${original ? `<span class="text-[11px] text-slate-400 line-through">${original}</span>` : ''}
                    ${saleBadge}
                    </div>
                    ${item.product_title ? `<p class="mt-1 truncate text-[11px] text-slate-500">${escapeAttr(item.product_title)}</p>` : ''}
                </a>`;
        }).join('');

        skeletonEl.classList.add('hidden');
        emptyEl.classList.add('hidden');
        gridEl.classList.remove('hidden');
        gridEl.classList.add('opacity-0');
        void gridEl.offsetWidth;
        gridEl.classList.remove('opacity-0');
        gridEl.classList.add('opacity-100');
    }

    function initGalleryInteractions(gallery, mainImg, thumbsEl) {
        const mainWrap = document.getElementById('galleryMain');
        const videoModal = document.getElementById('videoModal');
        if (!mainWrap) return;

        const isTouch = window.matchMedia('(hover: none)').matches;
        if (!isTouch) {
            mainWrap.addEventListener('mouseenter', () => {
                mainImg.style.transformOrigin = 'center center';
                mainImg.style.transform = 'scale(2)';
            });
            mainWrap.addEventListener('mousemove', (e) => {
                const rect = mainWrap.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                mainImg.style.transformOrigin = `${x}% ${y}%`;
            });
            mainWrap.addEventListener('mouseleave', () => {
                mainImg.style.transform = '';
                mainImg.style.transformOrigin = 'center center';
            });
        }

        thumbsEl.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-thumb]');
            if (!btn) return;
            if (btn.dataset.thumb === 'video') { openVideo(); return; }
            const idx = Number(btn.dataset.thumb);
            const url = gallery[idx]?.url;
            if (!url) return;
            mainImg.src = url;
            highlightThumb(thumbsEl, idx);
        });

        function openVideo() {
            videoModal?.classList.remove('hidden');
            videoModal?.classList.add('flex');
            document.body.style.overflow = 'hidden';
        }

        function closeVideo() {
            videoModal?.classList.add('hidden');
            videoModal?.classList.remove('flex');
            document.body.style.overflow = '';
            const v = document.getElementById('listingVideo');
            if (v) { v.pause(); v.currentTime = 0; }
        }

        document.querySelectorAll('[data-open-video]').forEach(b =>
            b.addEventListener('click', openVideo));
        document.querySelectorAll('[data-close-video]').forEach(b =>
            b.addEventListener('click', closeVideo));
        videoModal?.addEventListener('click', (e) => {
            if (e.target === videoModal) closeVideo();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !videoModal?.classList.contains('hidden')) closeVideo();
        });

        const qty = document.getElementById('qty');
        document.querySelectorAll('[data-qty]').forEach(b => {
            b.addEventListener('click', () => {
                if (!qty) return;
                const cur = Number(qty.value) || 1;
                const max = Number(qty.max) || 99;
                const next = b.dataset.qty === '+' ? cur + 1 : cur - 1;
                qty.value = String(Math.min(max, Math.max(1, next)));
            });
        });
    }

    function initLightbox(gallery, mainImg) {
        const lightbox = document.getElementById('imageLightbox');
        const strip = document.getElementById('lightboxStrip');
        const counter = document.getElementById('lightboxCounter');
        const closeBtn = document.getElementById('lightboxClose');
        const prevBtn = document.getElementById('lightboxPrev');
        const nextBtn = document.getElementById('lightboxNext');
        const mainWrap = document.getElementById('galleryMain');

        if (!lightbox || !strip || !mainWrap) return;

        let currentIndex = 0;

        function buildSlides() {
            strip.innerHTML = gallery.map(img => `
          <div class="flex h-full w-full shrink-0 snap-center items-center justify-center p-4">
            <img src="${img.url}" alt="" class="max-h-full max-w-full object-contain" loading="lazy">
          </div>`).join('');
        }

        function updateCounter() {
            if (counter) counter.textContent = `${currentIndex + 1} / ${gallery.length}`;
        }

        function open(index) {
            if (!gallery.length) return;
            currentIndex = Math.max(0, Math.min(gallery.length - 1, index));
            buildSlides();
            requestAnimationFrame(() => {
                strip.scrollLeft = currentIndex * strip.clientWidth;
                updateCounter();
            });
            lightbox.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
            setTimeout(() => closeBtn?.focus(), 50);
        }

        function close() {
            lightbox.classList.add('hidden');
            document.body.style.overflow = '';
        }

        function goTo(idx) {
            currentIndex = Math.max(0, Math.min(gallery.length - 1, idx));
            strip.scrollTo({ left: currentIndex * strip.clientWidth, behavior: 'smooth' });
            updateCounter();
        }

        mainWrap.addEventListener('click', (e) => {
            if (e.target.closest('[data-open-video]')) return;
            const idx = gallery.findIndex(g => g.url === mainImg.src);
            open(idx >= 0 ? idx : 0);
        });

        mainWrap.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const idx = gallery.findIndex(g => g.url === mainImg.src);
                open(idx >= 0 ? idx : 0);
            }
        });

        closeBtn?.addEventListener('click', close);
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) close();
        });

        document.addEventListener('keydown', (e) => {
            if (lightbox.classList.contains('hidden')) return;
            if (e.key === 'Escape') close();
            if (e.key === 'ArrowRight') goTo(currentIndex + 1);
            if (e.key === 'ArrowLeft') goTo(currentIndex - 1);
        });

        prevBtn?.addEventListener('click', () => goTo(currentIndex - 1));
        nextBtn?.addEventListener('click', () => goTo(currentIndex + 1));

        strip.addEventListener('scroll', () => {
            if (!strip.clientWidth) return;
            const i = Math.round(strip.scrollLeft / strip.clientWidth);
            if (i !== currentIndex && i >= 0 && i < gallery.length) {
                currentIndex = i;
                updateCounter();
            }
        });
    }

    function updateJsonLd(data, variants, gallery, currencyCode) {
        const el = document.getElementById('listingJsonLd');
        if (!el) return;

        const schema = {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: data.title,
            description: (data.description || '').slice(0, 500),
            image: gallery.slice(0, 5).map(g => g.url),
            brand: { '@type': 'Brand', name: data.brand || 'COCOCE' },
            sku: variants[0]?.sku || '',
        };

        if (variants.length === 1) {
            schema.offers = {
                '@type': 'Offer',
                priceCurrency: currencyCode,
                price: String(variants[0].currentPrice),
                availability:
                    variants[0].stock.tone === 'rose' ? 'https://schema.org/OutOfStock'
                        : variants[0].stock.tone === 'amber' ? 'https://schema.org/LimitedAvailability'
                            : 'https://schema.org/InStock',
            };
        } else if (variants.length > 1) {
            const prices = variants.map(v => v.currentPrice);
            schema.offers = {
                '@type': 'AggregateOffer',
                priceCurrency: currencyCode,
                lowPrice: String(Math.min(...prices)),
                highPrice: String(Math.max(...prices)),
                offerCount: variants.length,
            };
        }

        el.textContent = JSON.stringify(schema);
    }

    // ---------- Cart / wishlist ----------
    function currentQty() {
        const el = document.getElementById('qty');
        const n = Number(el?.value);
        const safe = Number.isFinite(n) && n > 0 ? Math.floor(n) : 1;
        const max = Math.min(99, Math.max(1, Number(currentVariant?.availableQuantity) || 1));
        return Math.min(safe, max);
    }

    function addToCart() {
        if (!currentVariant) return Promise.reject(new Error('No variant selected'));
        if (!isPurchasable(currentVariant)) {
            return Promise.reject(new Error(getVariantPurchasability(currentVariant).reason || 'Unavailable'));
        }
        return axios.post('/cart/items', {
            listing_id: listingId,
            variant_id: currentVariant.id,
            quantity: currentQty(),
        }, { withCredentials: true });
    }

    document.getElementById('addToCartBtn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        const original = btn.textContent;
        btn.textContent = 'Adding…';
        try {
            await addToCart();
            Notification?.showNotification?.({ type: 'success', message: 'Added to cart' });
            document.dispatchEvent(new CustomEvent('cart:updated'));
        } catch (err) {
            console.error('[cart]', err);
            Notification?.showNotification?.({
                type: 'error',
                message: err.response?.data?.message || err.message || 'Could not add to cart',
            });
        } finally {
            btn.textContent = original;
            btn.disabled = !isPurchasable(currentVariant);
        }
    });

    document.getElementById('buyNowBtn')?.addEventListener('click', async (e) => {
        if (!isPurchasable(currentVariant)) return;
        const btn = e.currentTarget;
        btn.disabled = true;
        const original = btn.textContent;
        btn.textContent = 'Redirecting…';
        try {
            await addToCart();
            location.href = '/checkout';
        } catch (err) {
            console.error('[buy-now]', err);
            Notification?.showNotification?.({
                type: 'error',
                message: err.response?.data?.message || err.message || 'Could not start checkout',
            });
            btn.textContent = original;
            btn.disabled = !isPurchasable(currentVariant);
        }
    });

    document.getElementById('wishlistBtn')?.addEventListener('click', () => {
        if (!currentVariant) return;
        try {
            const raw = localStorage.getItem('wishlist') || '[]';
            let list = JSON.parse(raw);
            if (!Array.isArray(list)) list = [];
            const i = list.indexOf(currentVariant.id);
            if (i >= 0) list.splice(i, 1);
            else list.push(currentVariant.id);
            localStorage.setItem('wishlist', JSON.stringify(list));
            updateWishlistLabel(currentVariant);
        } catch (err) {
            console.error('[wishlist]', err);
        }
    });

    retryBtn?.addEventListener('click', () => location.reload());

    try {
        if (!ssrData) {
            showError(message || 'Sorry, this item is not found', '<strong class="text-gray-700">Not Found!</strong>');
        } else {
            hydrate(ssrData);
            showContent();
            lucide?.createIcons();
            initRelatedObserver(ssrData.id, ssrData.f_id, ssrData.c_id);
        }
    } catch (err) {
        console.error('[listing-show] hydrate failed:', err);
        showError(err.message || 'Could not render this listing.');
    }

    if (ssrData.view_count && Number(ssrData.view_count) > 1) {
        document.getElementById('viewNote').classList.remove('hidden');
        document.getElementById('viewNote').innerHTML = `<i data-lucide="eye" class="w-4 h-4"></i>${ssrData.view_count}+</i>`;
        lucide?.createIcons();
    } else {
        document.getElementById('viewNote').classList.add('hidden');
        document.getElementById('viewNote').innerHTML = ``;
    }

    document.getElementById('shareBtn')?.addEventListener('click', async () => {
        const shareUrl = window.location.href;
        const shareTitle = ssrData?.title || document.title;

        if (navigator.share) {
            try {
                await navigator.share({ title: shareTitle, url: shareUrl });
                return; // user completed or dismissed the sheet — no toast needed
            } catch (err) {
                // AbortError = user cancelled, just bail silently
                if (err?.name === 'AbortError') return;
                // otherwise fall through to clipboard copy
            }
        }

        // Fallback: clipboard
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareUrl);
            } else {
                // legacy fallback (older Safari / non-HTTPS)
                const ta = document.createElement('textarea');
                ta.value = shareUrl;
                ta.setAttribute('readonly', '');
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            window.Toast?.success('Link copied to clipboard');
        } catch (err) {
            console.error('[share] copy failed', err);
            window.Toast?.error('Could not copy link');
        }
    });

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-accordion-group] .accordion-btn');
        if (!btn) return;

        const panel = btn.nextElementSibling;
        const icon = btn.querySelector('.accordion-icon');
        const isExpanded = btn.getAttribute('aria-expanded') === 'true';

        btn.setAttribute('aria-expanded', !isExpanded);
        panel.classList.toggle('hidden');
        icon.classList.toggle('rotate-180');
    });

    qtyEl.addEventListener('keyup', (e) => {
        if (Number(qtyEl.value) > max) qtyEl.value = max;
    });

    async function getSimilarListings(id, family = '', category = '') {
        try {
            const response = await axios.get(`${__APP__.protocal}api.${__APP__.domainName}/listings/${id}/similar`,
                {
                    params: {
                        family,
                        category
                    },
                    withCredentials: true
                }
            );
            console.log(response.data);
        } catch (error) {
            console.error(error);

        }
    }

    async function isVideoAvailable(url) {
        if (!url) return false;
        try {
            // HEAD avoids downloading the file body — server just returns status + headers.
            const res = await fetch(url, {
                method: 'HEAD',
                mode: 'cors',
                credentials: 'omit',
                cache: 'no-store',
            });
            // Some CDNs reject HEAD — treat 2xx as ok
            return res.ok || res.status === 206;
        } catch (err) {
            // Network error, CORS failure, timeout → treat as unavailable
            console.warn('[video] HEAD probe failed:', err);
            return false;
        }
    }

    window.lucide?.createIcons();

})();