const { acceptsHtml } = require('../../../util/helpers');
const VendorService = require('../../../src/services/vendor.services');
const StoreService = require('../../../src/services/store.services');
const InventoryService = require('../../../src/services/inventory.service');
const ListingService = require('../../../src/services/listing.service');

const qs = require('qs');
const ProductService = require('../../../src/services/product.service');

const { clearAuthentication } = require('../../../util/helpers')

const isProduction = process.env.NODE_ENV === 'production';

const sslUrlPrefix = isProduction ? 'https://' : 'http://';

const portSuffix = isProduction ? '' : `:${process.env.PORT}`;

const domain = `${sslUrlPrefix}business.${process.env.DOMAIN}${portSuffix}`;
const authDomain = `${sslUrlPrefix}auth.${process.env.DOMAIN}${portSuffix}?r=${domain}/dashboard`;

const protocal = sslUrlPrefix;
const domainName = `${process.env.DOMAIN}${portSuffix}`;

//const { mockDashboard } = require('../../../src/mocks/store-dashboard.mock');
//const { stat } = require('fs/promises');

const { getProductVariantsOnly } = require('../../../src/models/product.model');
const { decrypt } = require('../../../util/helpers');

async function updateStoreLastActive(id) {
    try {
        await StoreService.setStoreLastActive(id);
    } catch (error) {
        console.error("setting store active status", error)
    }
}

async function businessHomePage(req, res) {
    const user = req.user || null;

    if (!acceptsHtml(req)) {
        return res.json({
            user,
            message: "Welcome to COCOCE business"
        })
    }

    return res.render('business', { layout: false, message: "Welcome to COCOCE business", user, authDomain, domain, protocal, domainName });
}

async function businessVendorPricing(req, res) {
    const user = req.user || null;

    if (!acceptsHtml(req)) {
        return res.json({
            user,
            message: "Welcome to COCOCE business"
        })
    }

    return res.render('vendor-pricing', { layout: false, user, protocal, domainName });
}

async function renderVendorCreation(req, res) {
    const user = req.user || null;

    if (!acceptsHtml(req)) {
        return res.json({
            ...(user && { user }),
            domain,
            authDomain,
            message: "Join hundreds of happy vendors"
        })
    }

    return res.render('business-registration', { layout: false, message: "Join hundreds of happy vendors", domain, domainName, protocal, authDomain, ...(user && { user }) });
}

async function renderApplicationConfirmation(req, res) {
    const user = req.user || null;

    return res.render('business-application-confirmation', { layout: false, user });
}

function redirectedToDashboard(req, res) {

    const user = req.user;

    const vendorId = user?.vendor?.id;

    if (!vendorId) {
        clearAuthentication(res);
        req.session.message = 'Please login to continue';
        return res.redirect(`${protocal}auth.${domainName}?r=${protocal}business.${domainName}/dashboard`)
    }

    if (acceptsHtml(req)) {
        res.redirect(`/${vendorId.replaceAll('-', '')}/dashboard`)
    }
}

async function renderAttributeRegistryTerms(req, res) {
    const user = req.user;

    res.render('attribute-registry-terms', { layout: false, protocal, domainName, user });
}

async function renderDashboard(req, res) {
    const user = req.user || null;

    const vendorParam = req.params.vendor;

    if (!user || !user.vendor) {
        return res.redirect(`${protocal}/business.${domainName}/`);
    }

    if (String(user.vendor.id).replaceAll('-', '') !== String(vendorParam)) {
        //TODO log activity
        //User attempt to access page without owning or having the vendor id stated
        console.warn(`User attempt to access page without owning or having the vendor id stated from ip Add. ${req.ip}`);
        return res.redirect(`${protocal}/business.${domainName}/`);
    }

    if (!acceptsHtml(req)) {
        return res.json({
            user,
            message: "Join hundreds of happy vendors"
        })
    }

    //Update lastActive
    try {
        await VendorService.updateLastActive(user.vendor.id);
    } catch (error) {
        console.error('updating vendor last active:', error)
    }

    return res.render('business-dashboard',
        {
            layout: false,
            user,
            protocal,
            domainName
        });
}

async function renderApplicationReview(req, res) {

    const identifier = req.params.identifier;

    if (identifier) {
        req.session.applicationIdentifier = identifier;
        return res.redirect('/applications/')
    }

    const applicationIdentifier = req.session.applicationIdentifier || '';
    return res.render('business-application-review', { layout: false, protocal, domainName, applicationIdentifier });
}

async function renderStoreCreation(req, res) {
    const user = req.user;
    const vendorParamId = req.params.vendorId;

    if (!user || !user.vendor) {
        return res.redirect(`${protocal}/business.${domainName}/`);
    }

    if (String(user.vendor.id).replaceAll('-', '') !== String(vendorParamId)) {
        //TODO log activity
        //User attempt to access page without owning or having the vendor id stated

        return res.redirect(`${protocal}/business.${domainName}/`);
    }

    //const vendor = await VendorService.getVendorByUserId(user.userId || user.user_id || user.id, { includeUser: false });
    return res.render('store-creation', { layout: false, user, protocal, domainName });
}

async function renderTerms(req, res) {
    const user = req.user;
    return res.render('store-terms', { layout: false, user, protocal, domainName });
}

async function renderStoreDashboardWelcome(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;
    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }
        res.locals.layout = 'store-center';
        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });
        return res.render('store-partials/welcome', { layout: 'store-center', store: vendorStore, user, protocal, domainName, title: 'dashboard-welcome' });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

async function renderStoreInventory(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;
    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }

        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        return res.render('store-partials/inventory', { layout: 'store-center', store: vendorStore, user, protocal, domainName, title: 'inventory' });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

//============================= INVENTORY OPERATIONS =====================

async function renderInventoryHome(req, res) {
    const user = req.user;
    const { storeId, inventoryId } = req.params;
    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to give you access to the requested page.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'INVENTORY_ACCESS_ERROR',
                protocal,
                domainName
            });
        }
        res.locals.layout = 'inventory-center';
        const inventory = await InventoryService.getInventoryById(inventoryId, vendorStore.id);
        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });
        const welcomeAlert = `<span class="font-bold">Hi, ${user.username}!</span> Please click on 'Quick actions' button for navigations.`;
        return res.render('store-partials/welcome', {
            layout: 'inventory-center',
            store: vendorStore,
            inventory,
            user,
            protocal,
            domainName,
            title: 'Inventory Home',
            titleBadge: 'Inventory Portal',
            welcomeAlert
        });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to give you access to the requested page.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: 'INVENTORY_ACCESS_ERROR',
            protocal,
            domainName
        });

    }
}

// async function renderInventoryOverview(req, res) {
//     const user = req.user;
//     const { storeId, inventoryId } = req.params;
//     const {
//         page = 1,
//         limit = 100,
//         search = '',
//         status = '',
//         sort = 'updated_desc',
//     } = req.query;

//     try {
//         // --- Auth guard ---
//         if (!user) {
//             return res.status(401).render('store-no-access', {
//                 layout: false,
//                 message: 'You must be signed in to view this page.',
//                 details: '',
//                 code: 'UNAUTHENTICATED',
//                 protocal,
//                 domainName,
//             });
//         }

//         const pageNum = Math.max(1, parseInt(page, 10) || 1);
//         const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));

//         const vendorId = user.vendor?.id ?? null;
//         if (vendorId === null) {
//             return res.status(403).render('store-no-access', {
//                 layout: false,
//                 message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
//                 details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
//                 code: 'STORE_NOT_FOUND',
//                 protocal,
//                 domainName,
//             });
//         }

//         const vendorStore = await StoreService.getVendorStore(storeId, vendorId);

//         if (!vendorStore) {
//             return res.status(404).render('store-no-access', {
//                 layout: false,
//                 message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
//                 details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
//                 code: 'STORE_NOT_FOUND',
//                 protocal,
//                 domainName,
//             });
//         }

//         const inventory = await InventoryService.getInventoryById(inventoryId, vendorStore.id);
//         if (!inventory) {
//             return res.status(404).render('store-no-access', {
//                 layout: false,
//                 message: 'Inventory not found.',
//                 details: `<p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">This inventory may have been deleted, or it does not belong to this store.</p>`,
//                 code: 'INVENTORY_NOT_FOUND',
//                 protocal,
//                 domainName,
//             });
//         }

//         updateStoreLastActive(vendorStore.id).catch((err) => {
//             console.error('[inventory/index] updateStoreLastActive failed:', err);
//         });

//         let data = await InventoryService.getInventoryDetail(vendorStore.id, inventoryId, {
//             page: pageNum,
//             limit: limitNum,
//             search,
//             status,
//             sort,
//         });

//         // --- Out-of-range page: re-fetch clamped to the last valid page ---
//         const totalPages = data?.pagination?.totalPages ?? 0;
//         const isEmpty = Array.isArray(data?.items) ? data.items.length === 0 : true;

//         if (isEmpty && pageNum > totalPages) {
//             const targetPage = Math.min(totalPages, 1); // nearest valid page (1 if none)

//             data = await InventoryService.getInventoryDetail(vendorStore.id, inventoryId, {
//                 page: targetPage,
//                 limit: limitNum,
//                 search,
//                 status,
//                 sort,
//             });
//         }


//         if (acceptsHtml(req)) {
//             return res.render('partials/inventory/show', {
//                 layout: 'inventory-center',
//                 store: vendorStore,
//                 inventory,
//                 user,
//                 protocal,
//                 domainName,
//                 title: 'Inventory Overview',
//                 data,
//             });
//         }

//         return res.json(data);

//     } catch (err) {
//         console.error('[inventory/index] failed:', {
//             error: err,
//             storeId,
//             inventoryId,
//             userId: user?.id,
//         });

//         return res.status(500).render('partials/inventory/inventory-overview', {
//             layout: 'inventory-center',
//             protocal,
//             domainName,
//             title: 'Inventory Overview',
//             ...InventoryService.emptyInventoryOverview(),
//         });
//     }
// }

async function renderInventoryOverview(req, res) {
    const user = req.user;
    const { storeId, inventoryId } = req.params;
    const {
        page = 1,
        limit = 100,
        search = '',
        status = '',
        sort = 'updated_desc',
    } = req.query;

    const wantsHtml = acceptsHtml(req);

    try {

        if (!user) {
            if (!wantsHtml) {
                return res.status(401).json({ error: 'UNAUTHENTICATED', message: 'You must be signed in.' });
            }
            return res.status(401).render('store-no-access', {
                layout: false,
                message: 'You must be signed in to view this page.',
                details: '',
                code: 'UNAUTHENTICATED',
                protocal,
                domainName,
            });
        }

        const pageNum = Math.max(1, parseInt(page, 10) || 1);
        const limitNum = Math.min(500, Math.max(1, parseInt(limit, 10) || 100));

        const vendorId = user.vendor?.id ?? null;
        if (vendorId === null) {
            if (!wantsHtml) {
                return res.status(403).json({ error: 'STORE_NOT_FOUND', message: 'No vendor associated with this account.' });
            }
            return res.status(403).render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName,
            });
        }

        const vendorStore = await StoreService.getVendorStore(storeId, vendorId);
        if (!vendorStore) {
            if (!wantsHtml) {
                return res.status(404).json({ error: 'STORE_NOT_FOUND', message: 'Store not found or not accessible.' });
            }
            return res.status(404).render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName,
            });
        }

        const inventory = await InventoryService.getInventoryById(inventoryId, vendorStore.id);
        if (!inventory) {
            if (!wantsHtml) {
                return res.status(404).json({ error: 'INVENTORY_NOT_FOUND', message: 'Inventory not found for this store.' });
            }
            return res.status(404).render('store-no-access', {
                layout: false,
                message: 'Inventory not found.',
                details: `<p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">This inventory may have been deleted, or it does not belong to this store.</p>`,
                code: 'INVENTORY_NOT_FOUND',
                protocal,
                domainName,
            });
        }

        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        let data = await InventoryService.getInventoryDetail(vendorStore.id, inventoryId, {
            page: pageNum,
            limit: limitNum,
            search,
            status,
            sort,
        });

        const totalPages = data?.pagination?.totalPages ?? 0;
        const isEmpty = Array.isArray(data?.items) ? data.items.length === 0 : true;
        const wasClamped = isEmpty && pageNum > totalPages;

        if (wasClamped) {
            const targetPage = Math.max(1, totalPages);
            data = await InventoryService.getInventoryDetail(vendorStore.id, inventoryId, {
                page: targetPage,
                limit: limitNum,
                search,
                status,
                sort,
            });
        }

        if (!wantsHtml) {
            return res.json({
                store: {
                    id: vendorStore.id,
                    name: vendorStore.name,
                },
                inventory,
                data,
                meta: {
                    requestedPage: pageNum,
                    returnedPage: data?.pagination?.page ?? pageNum,
                    ...(wasClamped && {
                        clamped: true,
                        note: `Requested page ${pageNum} exceeds total pages (${totalPages}); returned page ${Math.max(1, totalPages)}.`,
                    }),
                },
            });
        }

        return res.render('partials/inventory/show', {
            layout: 'inventory-center',
            store: vendorStore,
            inventory,
            user,
            protocal,
            domainName,
            title: 'Inventory Overview',
            data,
            wasClamped,
        });

    } catch (err) {
        console.error('[inventory/index] failed:', {
            error: err,
            storeId,
            inventoryId,
            userId: user?.id,
            wantsHtml,
        });

        if (!wantsHtml) {
            return res.status(500).json({
                error: 'INTERNAL_ERROR',
                message: 'Failed to load inventory overview.',
            });
        }

        return res.status(500).render('partials/inventory/inventory-overview', {
            layout: 'inventory-center',
            protocal,
            domainName,
            title: 'Inventory Overview',
            ...InventoryService.emptyInventoryOverview(),
        });
    }
}

async function renderInventoryUnit(req, res) {
    const user = req.user;
    const { storeId, inventoryId } = req.params;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const status = req.query.status || '';
    const sort = req.query.sort || 'recent';
    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }

        res.locals.layout = 'inventory-center';

        const inventory = await InventoryService.getInventoryById(inventoryId, vendorStore.id);

        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        const result = await InventoryService.listUnitsByInventory(inventory.id, {
            page,
            limit,
            status,
            sort,
        });

        const storeInventories = await InventoryService.getInventoriesByStoreId(vendorStore.id, { limit: 10 });

        return res.render('partials/inventory/units', {
            layout: 'inventory-center',
            store: vendorStore,
            inventory,
            user,
            protocal,
            domainName,
            store_inventories: storeInventories.rows,
            title: 'Inventory Unit',
            data: result
        });
    } catch (err) {
        console.error('Error rending [inventory unit] failed:', err);

        res.render('partials/inventory/inventory-overview', {
            layout: 'inventory-center',
            protocal,
            domainName,
            title: 'Inventory Overview',
            ...InventoryService.emptyInventoryOverview(),
        });
    }
}

async function getInventoryItem(req, res) {
    const user = req.user;
    const { storeId, itemId } = req.params;

    try {
        await validateVendorStore(storeId, user?.vendor?.id, res);

        const result = await InventoryService.getInventoryItemById(itemId);

        return res.status(result ? 200 : 404).json({
            ...result,
            ...(!result && { message: 'Item not found, please check item id/serial number/barcode' }),
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: 'Unable to get unit — Internal error'
        });
    }
}

async function adjustItemQuantity(req, res) {
    const user = req.user;
    const { inventoryId, storeId, itemId } = req.params;

    try {
        await validateVendorStore(storeId, user?.vendor?.id, res);

        const delta = Number.parseInt(req.body?.delta, 10);

        if (!Number.isFinite(delta) || delta === 0) {
            return res.status(400).json({ success: false, message: 'Invalid quantity delta.' });
        }

        const result = await InventoryService.adjustQuantity(itemId, delta, inventoryId, user.id || null);

        return res.status(result ? 200 : 404).json({
            ...result,
            ...(!result && { message: 'Item not found, please check item id/serial number/barcode' }),
        });

    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: 'Unable to adjust inventory quantity — Internal error'
        })
    }
}

async function reserveBulkItem(req, res) {
    const user = req.user;
    const { inventoryId, storeId, itemId } = req.params;

    try {
        await validateVendorStore(storeId, user?.vendor?.id, res);

        const quantity = Number.parseInt(req.body.quantity, 10);

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid reserve quantity.'
            });
        }

        const result = await InventoryService.reserveBulkItem(itemId, quantity, { inventoryId });

        if (!result) {
            return res.status(409).json({
                success: false,
                message: 'Failed — Not enough stock available.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Item reserved successfully.',
            data: result
        });

    } catch (error) {
        console.error('reserveBulkItem error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to reserve item — Internal error'
        });
    }
}

async function releaseBulkItem(req, res) {
    const user = req.user;
    const { inventoryId, storeId, itemId } = req.params;

    try {
        await validateVendorStore(storeId, user?.vendor?.id, res);

        const quantity = Number.parseInt(req.body.quantity, 10);

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid reserve quantity.'
            });
        }

        const result = await InventoryService.releaseBulkItem(itemId, quantity, { inventoryId });

        if (!result) {
            return res.status(409).json({
                success: false,
                message: 'Failed — Not enough stock available.'
            });
        }

        return res.status(200).json({
            success: true,
            message: 'Item reserved successfully.',
            data: result
        });

    } catch (error) {
        console.error('reserveBulkItem error:', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to reserve item — Internal error'
        });
    }
}

async function patchUnit(req, res) {
    try {
        const { unitId, storeId } = req.params;
        const { status, condition } = req.body;
        const user = req.user;

        const vendorStore = await validateVendorStore(storeId, user.vendor.id);

        const result = await InventoryService.patchUnit(
            unitId,
            status,
            condition,
            vendorStore.id
        );

        return res.json(result);

    } catch (error) {
        console.error('patchUnit error:', error);

        if (error.message === 'Item Unit not found') {
            return res.status(404).json({ message: error.message });
        }

        if (
            error.message.includes('Invalid item') ||
            error.message.includes('No valid fields') ||
            error.message.includes("Sold unit can't change status")
        ) {
            return res.status(400).json({ message: error.message });
        }

        return res.status(500).json({
            message: 'Unable to patch item unit — Internal error'
        });
    }
}

async function getItemUnit(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;
    const unitId = req.params.unitId;

    try {
        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: `Vendor/Store verification failed`
            });
        }

        const result = await InventoryService.getUnitById(unitId);

        return res.status(result ? 200 : 404).json({
            ...result,
            ...(!result && { message: 'Unit not found, please check unit id/serial number/barcode' }),
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: 'Unable to get unit — Internal error'
        })
    }
}

// router.get('/items/unit/verify', async (req, res) => {

// });

async function verifyItemUnit(req, res) {
    try {
        const { t } = req.query;

        if (!t) {
            return res.status(400).render('partials/unit-review', {
                layout: 'main-layout',
                error: 'Missing verification tag. Please scan the QR code again.'
            });
        }

        let payload;
        try {
            const decryptedString = decrypt(t);
            payload = JSON.parse(decryptedString);
        } catch (e) {
            console.log(e);
            return res.status(400).render('partials/unit-review', {
                layout: 'main-layout',
                error: 'Invalid or tampered tag. This product cannot be verified.'
            });
        }

        const { unitId, storeId } = payload;

        if (!unitId || !storeId) {
            return res.status(400).render('partials/unit-review', {
                layout: 'main-layout',
                error: 'Malformed verification data.'
            });
        }

        // Fetch the public unit details
        // Note: Use the storeId guard to prevent cross-store leaks!
        const unit = await InventoryService.getUnitPublicDetails(unitId, { storeId });

        if (!unit) {
            return res.status(404).render('partials/unit-review', {
                layout: 'main-layout',
                error: 'Unit not found. It may have been removed or the tag is no longer active.'
            });
        }

        // Calculate Warranty Status for the UI
        const now = new Date();
        const isWarrantyActive = unit.unit_warrant_end && new Date(unit.unit_warrant_end) > now;

        return res.render('partials/unit-review', {
            layout: 'main-layout',
            unit,
            isWarrantyActive
        });

    } catch (err) {
        console.error('Verification Error:', err);
        return res.status(500).render('partials/unit-review', {
            layout: 'main-layout',
            error: 'A system error occurred while verifying this tag. Please try again later.'
        });
    }
}

async function createInventoryItem(req, res) {

    const { storeId, inventoryId } = req.params;
    const user = req.user;

    try {
        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Failed — Unable to add inventory item'
            })
        }

        const {
            listing_variant_id, tracking_mode, quantity = 0, reserved = 0,
            batch_number = null, mfg_at = null, expires_at = null,
            status = 'in_stock'
        } = req.body;



        const result = await InventoryService.insertItem(storeId, {
            inventoryId, listing_variant_id, tracking_mode, quantity, reserved,
            batch_number, mfg_at, expires_at,
            status,
        });

        return res.status(201).json({ success: true, result })
    } catch (error) {
        console.error('[addInventoryItem]', error);

        return res.status(500).json({
            success: false,
            message: 'Unable to insert item — Internal Error'
        });
    }

}

async function insertInventoryUnit(req, res) {
    const { storeId, inventoryId } = req.params;
    const user = req.user;
    try {
        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Failed — Vendor/Store verification failed'
            });
        }

        if (!req.body.serial_number && !req.body.imei && !req.body.mac_address && !req.body.barcode) {
            return res.status(400).json({
                message: `Unit's Serial Number, IMEI, MAC Address, or Barcode is required`
            })
        }

        const result = await InventoryService.insertItemUnity(vendorStore.id, inventoryId, {
            inventoryItemId: req.body.inventory_item_id,
            serialNumber: req.body.serial_number,
            barcode: req.body.barcode,
            imei: req.body.imei,
            macAddress: req.body.mac_address,
            status: req.body.status,
            condition: req.body.condition,
            receivedAt: req.body.received_at,
            soldAt: req.body.sold_at,
            meta: req.body.meta,
        }, user)


        return res.status(201).json(result);

    } catch (error) {
        console.error('[insertInventoryItemUnit]', error);

        let message = 'Unable to insert unit — Internal Error';

        if (error.code === '23505') message = `Failed — Item unit with provided serial number/imei/mac address/barcode already exists`
        return res.status(500).json({
            success: false,
            message,
        });
    }
}

async function searchUnit(req, res) {
    const user = req.user;
    const { storeId, inventoryId } = req.params;
    try {
        const { q, status } = req.query;
        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Failed — Unable to retieve store'
            })
        }

        const result = await InventoryService.searchUnit(storeId, q, {
            inventoryId,
            status,
            limit: 100,
        });

        return res.json({
            result
        });
    } catch (err) {
        console.error('[searching unit]: ', err);
        return res.status(404).json({
            message: 'Failed — Internal error'
        })
    }
}

async function searchListingByStore(req, res) {
    const storeId = req.params.storeId;
    try {
        const { query, limit } = req.query;
        const result = await ListingService.searchListingByStore(storeId, query, { limit });
        return res.json(result);
    } catch (error) {
        console.error('searchListingByStore()', error);
        return res.status(500).json({
            message: `Failed — Internal Error`
        })
    }
}

// async function renderInventoryIndex(req, res) {
//     const user = req.user;
//     const storeId = req.params.storeId;
//     try {

//         const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);


//         if (!vendorStore) {
//             return res.render('store-no-access', {
//                 layout: false,
//                 message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
//                 details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
//                 code: 'STORE_NOT_FOUND',
//                 protocal,
//                 domainName
//             });
//         }
//         const data = await InventoryService.getInventoryOverview(vendorStore.id);

//         res.locals.layout = 'store-center';
//         res.render('pages/inventory/index', {
//             layout: 'store-center',
//             title: 'Inventory',
//             locations: data.locations,
//             totals: data.totals,
//         });
//     } catch (err) {
//         console.error('[inventory/index] failed:', err);

//         // Even the error state is a service concern — but we still render *something*
//         res.render('pages/inventory/index', {
//             title: 'Inventory',
//             ...InventoryService.emptyInventoryOverview(),
//         });
//     }
// }

async function renderStoreDashboard(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;

    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }

        const data = await StoreService.getDashboard({ storeId: vendorStore.id, period: '7d' });

        res.locals.layout = 'store-center';
        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        return res.render('store-partials/dashboard', { layout: 'store-center', dashboard: data, store: vendorStore, user, protocal, domainName, title: 'home' });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

async function renderStoreListing(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;

    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }

        //Update store last active
        res.locals.layout = 'store-center';
        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });
        return res.render('store-partials/listings', { layout: 'store-center', store: vendorStore, user, protocal, domainName, title: 'listings' });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

async function renderListingPage(req, res) {
    const user = req.user;
    const { storeId, listingId } = req.params;

    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }

        //Update store last active

        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        return res.render('store-partials/listing', { listingId, layout: 'focused', store: vendorStore, user, protocal, domainName, title: 'listings' });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

async function renderListingPricing(req, res) {
    const user = req.user;
    const { storeId, listingId, variantId } = req.params;

    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }

        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        return res.render('store-partials/listing-prices', {
            layout: 'focused',
            variantId,
            listingId,
            store: vendorStore,
            user, protocal,
            domainName,
            title: 'Listing Prices'
        });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

async function getListingVariantPrices(req, res) {
    try {
        const { storeId, variantId } = req.params;
        const user = req.user;
        const { page, limit } = req.query;

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Store validation failed'
            })
        }

        const result = await ListingService.getListingVariantPrices(variantId, { page, limit });

        return res.json(result);

    } catch (error) {
        console.error('[getListingVariantPrices]', error);
        return res.status(500).json({ message: `Unable to get prices — Internal error` })
    }
}

async function createVariantPrice(req, res) {
    try {
        const { storeId, variantId } = req.params;
        const user = req.user;

        const { currency_id, price, sale_price, starts_at, ends_at, status } = req.body;

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Store validation failed'
            })
        }

        const result = await ListingService.insertVariantPrice({
            listing_variant_id: variantId,
            currency_id,
            price,
            sale_price,
            starts_at,
            ends_at,
            status
        });

        return res.json(result);

    } catch (error) {
        let message = 'Unable to get prices — Internal error';
        if (!error.code) message = error.message;
        console.error('[createVariantPrice]', error);
        return res.status(500).json({ message })
    }
}

async function createVariantInitialPrice(req, res) {
    const { storeId, variantId } = req.params;
    const user = req.user;
    try {
        const { price } = req.body;
        await validateVendorStore(storeId, user.vendor?.id || null, res);
        const result = await ListingService.createInitialPrice(variantId, price);
        return res.json(result);
    } catch (error) {
        console.error('[makeVariantInitialPrice]', error);
        let message = 'Unable to create initial price — Internal Error';
        if (!error.code) message = error.message;
        return res.status(500).json({
            message,
        });
    }
}

async function createVariantSalePrice(req, res) {
    const { storeId, variantId } = req.params;
    const user = req.user;
    try {
        await validateVendorStore(storeId, user.vendor?.id || null, res);
        const result = await ListingService.createPromotionalPrice({
            listing_variant_id: variantId,
            currency_id: req.body.currency_id,
            sale_price: req.body.sale_price,
            starts_at: req.body.starts_at,
            ends_at: req.body.ends_at
        });

        return res.json(result);
    } catch (error) {
        console.error('[createVariantSalePrice]', error);
        return res.status(500).json({
            message: 'Unable to make price — Internal Error'
        });
    }
}

async function toggleVariantPriceStatus(req, res) {
    const { storeId, priceId } = req.params;
    const user = req.user;
    try {
        await validateVendorStore(storeId, user.vendor?.id || null, res);

        const result = await ListingService.toggleVariantPriceStatus(priceId);

        return res.json(result);
    } catch (error) {
        console.error('[toggleVariantPriceStatus]', error);
        return res.status(500).json({
            message: 'Unable to patch price — Internal Error'
        });
    }
}

async function removeVariantPrice(req, res) {
    const { storeId, priceId } = req.params;
    const user = req.user;
    try {
        await validateVendorStore(storeId, user.vendor?.id || null, res);

        const result = await ListingService.deleteVariantPrice(priceId);

        return res.json(result);
    } catch (error) {
        console.error('[removeVariantPrice]', error);
        return res.status(500).json({
            message: 'Unable to remove price — Internal Error'
        });
    }
}

async function alterVariantPricePeriod(req, res) {
    const { storeId, priceId } = req.params;
    const user = req.user;
    try {
        await validateVendorStore(storeId, user.vendor?.id || null, res);

        const result = await ListingService.changeVariantPricePeriod(priceId, req.body);

        return res.json(result);
    } catch (error) {
        console.error('[removeVariantPrice]', error);
        return res.status(500).json({
            message: 'Unable to remove price — Internal Error'
        });
    }
}

async function renderStoreOrders(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;

    try {
        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It seems like:</h1>
                        <p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">
                            <br>● This store does not belong to you, <br>
                            ● This store has been disabled or does not exist. <br><br>
                            <i>Please contact our support team for clarification</i>
                        </p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName,
            });
        }

        return res.render('store-partials/orders', {
            layout: 'store-center',
            title: 'Orders',
            store: vendorStore,
            user,
            protocal,
            domainName,
        });
    } catch (error) {
        console.error(error);

        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It seems like:</h1>
        <p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">
          <br>● This store does not belong to you, <br>
          ● This store has been disabled or does not exist. <br><br>
          <i>Please contact our support team for clarification</i>
        </p>`,
            code: (error.message || 'UNKNOWN_ERROR').toUpperCase(),
            protocal,
            domainName
        });
    }
}

async function renderStoreProducts(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;

    try {
        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It seems like:</h1>
                            <p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">
                                <br>● This store does not belong to you, <br>
                                ● This store has been disabled or does not exist. <br><br>
                                <i>Please contact our support team for clarification</i>
                            </p>
                `,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName,
            });
        }

        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });

        return res.render('store-partials/products', {
            layout: 'store-center',
            pageScript: '/scripts/pages/store-products.js',
            title: 'Products',
            store: vendorStore,
            user,
            protocal,
            domainName
        });
    } catch (error) {
        console.error(error);

        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It seems like:</h1>
        <p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">
          <br>● This store does not belong to you, <br>
          ● This store has been disabled or does not exist. <br><br>
          <i>Please contact our support team for clarification</i>
        </p>`,
            code: (error.message || 'UNKNOWN_ERROR').toUpperCase(),
            protocal,
            domainName
        });
    }
}

async function getStoreListingProductAnalytics(req, res) {
    try {
        const storeId = req.params.storeId;
        const { page, limit, search, status, sortBy, sortOrder = 'DESC' } = req.query;

        const result = await StoreService.getProductListingAnalytics({
            storeId,
            page,
            limit,
            search,
            status,
            sortBy,
            sortOrder,
        });

        return res.json(result)
    } catch (error) {
        console.error('getStoreListingProductAnalytics():', error);
        return res.status(500).json({ message: 'Internal Error — Unable to get listing analytic' });
    }
}

async function getInventoriesByStoreId(req, res) {
    try {
        const storeId = req.params.storeId;
        const { lowStockThreshold = 10, search, status, stock, page, limit } = req.query;

        const user = req.user;

        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Store verification failed'
            })
        }

        const result = await StoreService.getInventoriesByStoreId({
            storeId,
            search,
            status,
            stock,
            page,
            limit,
            lowStockThreshold
        });

        return res.json(result);
    } catch (error) {
        console.error('getInventoriesByStoreId()', error);
        return res.status(500).json({ message: 'Internal Error — Unable to get listing analytic' });
    }
}

async function getListingsByInventoryId(req, res) {
    try {

        /**
         * storeId,
        inventoryId,
        page = 1,
        limit = 20,
        search = "",
        status,
        sortBy = "listing_title",
        sortOrder = "ASC",
         */
        const { storeId, inventoryId } = req.params;
        const { search, status, sortBy = 'listing_title', sortOrder = 'ASC', page, limit } = req.query;

        const user = req.user;

        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Store verification failed'
            })
        }

        const result = await StoreService.getListingsByInventoryId({
            storeId, inventoryId, search, status, sortBy, sortOrder, page, limit
        });

        return res.json(result);
    } catch (error) {
        console.error('getListingsByInventoryId', error);
        return res.status(500).json({ message: 'Internal Error — Unable to get listing analytic' });
    }
}

async function renderStoreFollowers(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;

    try {
        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It seems like:</h1>
                            <p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">
                                <br>● This store does not belong to you, <br>
                                ● This store has been disabled or does not exist. <br><br>
                                <i>Please contact our support team for clarification</i>
                            </p>
                `,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName,
            });
        }

        return res.render('store-partials/followers', {
            layout: 'store-center',
            title: 'Followers',
            store: vendorStore,
            user,
            protocal,
            domainName,
        });
    } catch (error) {
        console.error(error);

        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It seems like:</h1>
        <p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed">
          <br>● This store does not belong to you, <br>
          ● This store has been disabled or does not exist. <br><br>
          <i>Please contact our support team for clarification</i>
        </p>`,
            code: (error.message || 'UNKNOWN_ERROR').toUpperCase(),
            protocal,
            domainName
        });
    }
}

async function renderInvontoryForm(req, res) {
    const vendorId = req.params.vendor;

    const user = req.user;

    if (user.vendor?.id.replaceAll('-', '') !== vendorId) {
        //Invalid session and id
        return res.redirect('/');
    }

    const { stores } = await StoreService.getPaginatedStoresByVendorId(user.vendor.id);

    return res.render('inventory-form', { layout: false, user, protocal, domainName, stores });
}

async function renderMessages(req, res) {
    //const vendorId = req.params.vendor;

    const user = req.user;

    const conversations = [];
    return res.render('messaging', { layout: false, user, conversations });
}

async function renderNotifications(req, res) {
    //const vendorId = req.params.vendor;
    const user = req.user;

    const conversations = [];
    return res.render('notification-center', { layout: false, user, conversations });
}

async function transferUnit(req, res) {
    const { storeId, unitId, inventoryId } = req.params;
    const user = req.user;
    try {
        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Vendor/Store verification failed'
            });
        }

        const result = await StoreService.transferUnit(unitId, inventoryId);

        return res.status(201).json(result);
    } catch (error) {
        console.error(error);
        let message = 'Failed — Internal Error';
        if (!error.code) message = error.message;
        return res.status(500).json({
            message
        });
    }
}

async function renderNotifications(req, res) {
    //const vendorId = req.params.vendor;
    const user = req.user;

    const conversations = [];
    return res.render('notification-center', { layout: false, user, conversations });
}

async function transferBulkQuantity(req, res) {
    const { storeId, quantity } = req.params;
    const user = req.user;
    try {
        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Vendor/Store verification failed'
            });
        }

        const { sourceItemId,
            destinationInventoryId,
            quantity,
            notes } = req.body;

        console.log(notes)
        const result = await StoreService.transferBulkQuantity(sourceItemId, destinationInventoryId, quantity, user.userId || user.id || user.user_id);

        return res.status(201).json(result);
    } catch (error) {
        console.error(error);
        let message = 'Failed — Internal Error';
        if (!error.code) message = error.message;
        return res.status(500).json({
            message
        });
    }
}

async function getVendorOrderDashboard(req, res) {
    try {
        const vendorId = req.user.vendor.id;

        const { period } = req.query;

        if (!vendorId) return res.status(401).json({ message: 'Not authenticated' });

        const result = await VendorService.getOrderVendorDashboardData(vendorId, period);

        return res.json(result);
    } catch (error) {
        console.error('getVendorOrderDashboard():', error);
        res.status(500).json({ message: !error.code ? error.message : 'Failed — Internal Server Error' });
    }
}

async function getAnalyticVendorDashboardData(req, res) {
    try {
        const vendorId = req.user.vendor?.id || null;

        if (!vendorId) return res.status(403).json({
            message: 'Failed — It seems like you are not authenticated'
        })

        const { period } = req.query;

        if (!vendorId) return res.status(401).json({ message: 'Not authenticated' });

        const result = await VendorService.getAnalyticVendorDashboardData(vendorId, period);

        return res.json(result);
    } catch (error) {
        console.error('getVendorOrderDashboard():', error);
        res.status(500).json({ message: !error.code ? error.message : 'Failed — Internal Server Error' });
    }
}

async function getVendorOverviewData(req, res) {
    try {
        const vendorId = req.user.vendor?.id || null;

        if (!vendorId) return res.status(403).json({
            message: 'Failed — It seems like you are not authenticated'
        })

        const { period, lowStockThreshold } = req.query;

        if (!vendorId) return res.status(401).json({ message: 'Not authenticated' });

        const result = await VendorService.getVendorOverviewData(vendorId, period, lowStockThreshold);

        return res.json(result);
    } catch (error) {
        console.error('getVendorOrderDashboard():', error);
        return res.status(500).json({ message: !error.code ? error.message : 'Failed — Internal Server Error' });
    }
}

async function renderProductCataloging(req, res) {
    const user = req.user;
    return res.render('product-cataloging', { layout: false, user, protocal, domainName });
}

async function renderProductAddVariant(req, res) {
    const user = req.user;
    return res.render('add-product-variant', { layout: false, user, protocal, domainName });
}

async function renderProductCatalog(req, res) {
    const user = req.user;
    return res.render('product-catalog', { layout: false, user, protocal, domainName, type: 'vendor' });
}

async function renderListingcataloging(req, res) {
    const user = req.user;
    const storeId = req.params.storeId;

    try {

        const vendorStore = await StoreService.getVendorStore(storeId, user.vendor?.id || null);

        if (!vendorStore) {
            return res.render('store-no-access', {
                layout: false,
                message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
                details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
                code: 'STORE_NOT_FOUND',
                protocal,
                domainName
            });
        }
        res.locals.layout = 'focused';
        updateStoreLastActive(vendorStore.id).catch((err) => {
            console.error('[inventory/index] updateStoreLastActive failed:', err);
        });
        return res.render('partials/listing/new', { layout: 'focused', store: vendorStore, user, protocal, domainName, title: 'New Listing' });
    } catch (error) {
        console.error(error);
        return res.render('store-no-access', {
            layout: false,
            message: `<span class="text-black/70">Oops!</span> <span class="text-brand">${user.username}</span>, we're unable to get you authenticated to this Store.`,
            details: `<h1 class="text-left text-ink-700 text-lg">It's seems like:</h1><p class="text-sm sm:text-base text-left text-ink-500 leading-relaxed"><br>● This store does not belongs to you, <br>● This store have been disabled or does not exist. <br><br><i>Please contact our support team for clarification</i></p>`,
            code: error.message.toUpperCase(),
            protocal,
            domainName
        });

    }
}

async function renderMarketplacePolicy(req, res) {
    const user = req.user;
    res.render('marketplace-terms', { layout: false, user, protocal, domainName });
}

async function renderCatalogPolicy(req, res) {
    const user = req.user;
    res.render('catalog-policy', { layout: false, user, protocal, domainName });
}

async function renderCatalogTerms(req, res) {
    const user = req.user;
    res.render('catalog-terms', { layout: false, user, protocal, domainName });
}

async function insertProductCatalog(req, res) {

    try {

        const body = qs.parse(
            Object.assign({}, req.body)
        );

        const product = body.product || {};

        const variants = Array.isArray(body.variants)
            ? body.variants
            : [];

        const mediaMeta = Array.isArray(body.media)
            ? body.media
            : [];

        const filesByIndex = {};

        for (const [fieldName, file] of Object.entries(
            req.files || {}
        )) {

            const match = fieldName.match(
                /^media\[(\d+)\]\[file\]$/
            );

            if (!match) continue;

            filesByIndex[
                Number(match[1])
            ] = file;
        }


        // --------------------------------------------------
        // BUILD MEDIA
        // --------------------------------------------------

        const media = mediaMeta.map((meta, index) => ({
            file: filesByIndex[index] || null,

            position: Number(
                meta?.position ?? index
            ),

            is_primary:
                meta?.is_primary === 'true' ||
                meta?.is_primary === true
        }));


        // --------------------------------------------------
        // VALIDATION
        // --------------------------------------------------

        const errors = [];


        // --------------------------------------------------
        // PRODUCT
        // --------------------------------------------------

        if (!product.title?.trim()) {

            errors.push(
                'product.title is required'
            );
        }


        if (!product.slug?.trim()) {

            errors.push(
                'product.slug is required'
            );
        }


        if (!product.family_id) {

            errors.push(
                'product.family_id is required'
            );
        }


        // --------------------------------------------------
        // VARIANTS
        // --------------------------------------------------

        if (!variants.length) {

            errors.push(
                'At least one variant is required'
            );
        }


        for (let i = 0; i < variants.length; i++) {

            const variant = variants[i];


            if (!variant.sku?.trim()) {

                errors.push(
                    `variants[${i}].sku is required`
                );
            }


            const attributes =
                Array.isArray(variant.attributes)
                    ? variant.attributes
                    : [];


            if (!attributes.length) {

                errors.push(
                    `variants[${i}].attributes must have at least one entry`
                );
            }
        }


        // --------------------------------------------------
        // MEDIA
        // --------------------------------------------------

        if (!media.length) {

            errors.push(
                'At least one image is required'
            );
        }


        if (media.length > 10) {

            errors.push(
                'A maximum of 10 images is allowed'
            );
        }


        for (let i = 0; i < media.length; i++) {

            const item = media[i];


            if (!item.file) {

                errors.push(
                    `media[${i}].file is missing`
                );

                continue;
            }


            if (
                !/^image\/(jpeg|png|webp)$/.test(
                    item.file.mimetype
                )
            ) {

                errors.push(
                    `media[${i}] has unsupported type ${item.file.mimetype}`
                );
            }
        }


        // --------------------------------------------------
        // PRIMARY IMAGE
        // --------------------------------------------------

        const primaryCount = media.filter(
            item => item.is_primary
        ).length;


        if (primaryCount > 1) {

            errors.push(
                'Only one product image can be primary'
            );
        }


        // --------------------------------------------------
        // VALIDATION RESPONSE
        // --------------------------------------------------

        if (errors.length) {

            return res.status(422).json({
                message: 'Validation failed',
                errors
            });
        }


        // --------------------------------------------------
        // CREATE PRODUCT CATALOG
        // --------------------------------------------------

        const result =
            await ProductService.createProductCatalog({

                product,

                variants,

                media,

                requestedBy:
                    req.user?.userId || req.user?.user_id || req.user?.id
            });


        // --------------------------------------------------
        // RESPONSE
        // --------------------------------------------------

        return res.status(201).json({

            message:
                'Product catalog submitted successfully',

            data: result
        });


    } catch (error) {

        console.error(
            '[insertProductCatalog]',
            error
        );


        return res.status(500).json({

            message:
                error.message ||
                'Internal server error'
        });
    }
}

async function insertNewList(req, res) {
    try {
        const payload = req.body;
        const store_id = req.params.storeId;
        const files = req.files || {};

        let {
            product_id,
            title,
            description,
            condition,
            status,
            variants,
            meta
        } = payload;

        // Parse variants safely.
        if (typeof variants === 'string') {
            try {
                variants = JSON.parse(variants);
            } catch {
                return res.status(422).json({
                    success: false,
                    message: 'Variants must contain valid JSON'
                });
            }
        }

        if (!Array.isArray(variants) || variants.length === 0) {
            return res.status(422).json({
                success: false,
                message: 'At least one variant is required'
            });
        }

        // Parse listing options (meta).
        if (typeof meta === 'string') {
            try {
                meta = JSON.parse(meta);
            } catch {
                return res.status(422).json({
                    success: false,
                    message: 'Meta must contain valid JSON'
                });
            }
        }

        if (
            meta != null &&
            (typeof meta !== 'object' || Array.isArray(meta))
        ) {
            return res.status(422).json({
                success: false,
                message: 'Meta must be a JSON object'
            });
        }

        const listingPayload = {
            product_id,
            store_id,
            title: title?.trim(),
            description,
            options: meta || {},
            status: status || 'active',
            condition: condition || 'new'
        };

        const listingVideo = files.video || null;

        // Map images[index][] to the appropriate variant.
        const imagesByIndex = {};

        for (const [fieldName, uploaded] of Object.entries(files)) {
            const match = fieldName.match(/^images\[(\d+)\]\[\]$/);

            if (!match) continue;

            const index = Number(match[1]);
            const images = Array.isArray(uploaded)
                ? uploaded
                : [uploaded];

            imagesByIndex[index] ??= [];
            imagesByIndex[index].push(...images);
        }

        const errors = [];

        if (!product_id) errors.push('product_id is required');
        if (!store_id) errors.push('storeId is required');
        if (!listingPayload.title) errors.push('title is required');

        variants.forEach((variant, index) => {
            if (!variant.catalog_variant_id) {
                errors.push(
                    `variants[${index}].catalog_variant_id is required`
                );
            }

            if (!variant.sku?.trim()) {
                errors.push(`variants[${index}].sku is required`);
            }

            if (
                variant.price === undefined ||
                variant.price === null ||
                variant.price === '' ||
                !Number.isFinite(Number(variant.price)) ||
                Number(variant.price) < 0
            ) {
                errors.push(
                    `variants[${index}].price must be non-negative`
                );
            }

            //We choosed to let system pick base currency
            // if (!variant.currency_id) {
            //     errors.push(
            //         `variants[${index}].currency_id is required`
            //     );
            // }
        });

        if (listingVideo && listingVideo.mimetype !== 'video/mp4') {
            errors.push('The listing video must be an MP4 file');
        }

        for (const [index, images] of Object.entries(imagesByIndex)) {
            if (Number(index) >= variants.length) {
                errors.push(`Images reference invalid variant index ${index}`);
            }

            for (const image of images) {
                if (![
                    'image/jpeg',
                    'image/png',
                    'image/webp'
                ].includes(image.mimetype)) {
                    errors.push(
                        `Unsupported image type: ${image.mimetype}`
                    );
                }
            }
        }

        if (errors.length) {
            return res.status(422).json({
                success: false,
                message: 'Validation failed',
                errors
            });
        }

        const result = await ListingService.createListing({
            listing: listingPayload,
            variants,
            imagesByIndex,
            video: listingVideo,
            vendorId: req.user?.vendor?.id
        });

        return res.status(201).json({
            success: true,
            message: 'Listing created successfully',
            data: result,
            result
        });
    } catch (error) {
        console.error('[insertNewList]:', error);

        let message = 'Unable to create listing — Internal Error';

        if (error.code === '23505') {
            message = `A List for this product already exists in your store, please consider add variant instead`
        }

        return res.status(500).json({
            success: false,
            message
        });
    }
}


async function getPaginatedProductsCatalog(req, res) {
    try {
        const { page = 1, limit } = req.query;
        const offset = (page - 1) * limit;
        const result = await ProductService.getPaginatedProductsCatalog({ limit, offset });

        return res.json(result);

    } catch (error) {
        console.error(`getPaginatedProductsCatalog()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }

}

async function deepSearchProductsCatalog(req, res) {
    try {
        const searchKey = req.query.key;
        const status = req.query.status;
        const limit = req.query.limit;
        const offset = req.query.offset
        const result = await ProductService.deepSearchProductsCatalog({ searchKey, limit, offset, status });

        return res.json(result);
    } catch (error) {
        console.error(`deepSearchProductsCatalog()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function searchProductByImage(req, res) {
    try {

        const file = req.files?.image;

        if (!file || Array.isArray(file)) {
            return res.status(400).json({
                success: false,
                message: 'Please upload an image using the image field'
            });
        }

        const requestedLimit = Number(req.body?.limit ?? 100);

        if (
            !Number.isInteger(requestedLimit) ||
            requestedLimit < 1
        ) {
            return res.status(400).json({
                success: false,
                message: 'Limit must be a positive integer'
            });
        }

        const limit = Math.min(requestedLimit, 100);

        const result =
            await ProductService.searchProductByImage({
                file,
                limit
            });

        return res.status(200).json({
            success: true,
            message: 'Image search completed successfully',
            ...result
        });

    } catch (error) {
        console.error(
            '[searchProductByImage]',
            error
        );

        if (
            error.message === 'Product search image is required' ||
            error.message === 'Only JPEG, PNG, and WebP images are supported'
        ) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Failed to search products by image'
        });
    }
}

async function getProductById(req, res) {
    try {
        const id = req.params.id;
        const result = await ProductService.getProductById(id);
        return res.json(result);
    } catch (error) {
        console.error(`getProductById()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function deleteProduct(req, res) {
    try {
        const id = req.params.id;
        const result = await ProductService.deleteProduct(id);
        return res.json(result);
    } catch (error) {
        console.error(`deleteProduct()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function deleteProductVariant(req, res) {
    try {
        const variantId = req.params.variantId;
        const result = await ProductService.deleteProductVariant(variantId);
        return res.json(result);
    } catch (error) {
        console.error(`deleteProductVariant()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function deleteVariantAttributeValue(req, res) {
    try {
        const { variantId, attributeValueId } = req.query;
        const result = await ProductService.deleteVariantAttributeValue(variantId, attributeValueId);
        return res.json(result);
    } catch (error) {
        console.error(`deleteProductVariant()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function deleteVariantAttributes(req, res) {
    try {
        const variantId = req.params.variantId;
        const result = await ProductService.deleteVariantAttributes(variantId);
        return res.json(result);
    } catch (error) {
        console.error(`deleteVariantAttributes()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function getProductVariants(req, res) {
    try {
        const productId = req.params.productId;
        const result = await ProductService.getProductVariants(productId);
        return res.json(result);
    } catch (error) {
        console.error(`getProductVariants()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function getProductVariantOnly(req, res) {
    try {
        const productId = req.params.productId;
        const result = await ProductService.getProductVariantOnly(productId);
        return res.json(result);
    } catch (error) {
        console.error(`getProductVariantOnly()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function getVariantAttributeValues(req, res) {
    try {
        const variantId = req.params.productId;
        const result = await ProductService.getVariantAttributeValues(variantId);
        return res.json(result);
    } catch (error) {
        console.error(`getVariantAttributeValues()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function deleteProductVariant(req, res) {
    try {
        const variantId = req.params.productId;
        const result = await ProductService.deleteProductVariant(variantId);
        return res.json(result);
    } catch (error) {
        console.error(`deleteProductVariant()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function updateProduct(req, res) {
    try {
        const productId = req.params.productId;
        const data = req.body.data;
        const result = await ProductService.updateProduct(productId, data);
        return res.json(result);
    } catch (error) {
        console.error(`updateProduct()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function updateProductStatus(req, res) {
    try {
        const productId = req.params.productId;
        const { status } = req.body;
        const userId = req.user.userId || req.user.user_id || req.user.id;
        const result = await ProductService.updateProductStatus(productId, status, userId);
        return res.json(result);
    } catch (error) {
        console.error(`updateProductStatus()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function updateProductVariant(req, res) {
    try {
        const variantId = req.params.variantId;
        const data = req.body.data;
        const result = await ProductService.updateProductVariant(variantId, data);
        return res.json(result);
    } catch (error) {
        console.error(`updateProductVariant()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function insertVariantAttributeValue(req, res) {
    try {
        const { variantId, attributeValueId } = req.body;
        const result = await ProductService.insertVariantAttributeValue(
            { variant_id: variantId, attribute_value_id: attributeValueId }
        );

        return res.json(result);
    } catch (error) {
        console.error(`insertVariantAttributeValue()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function activateProduct(req, res) {
    try {
        const productId = req.params.productId;
        const userId = req.user.userId || req.user.user_id || req.user.id;
        const result = await ProductService.updateProductStatus(productId, 'active', userId);

        if (!result) {
            return res.status(404).json({ success: false, message: 'Failed — Please check product id' })
        }
        return res.json(result);
    } catch (error) {
        console.error(`insertVariantAttributeValue()`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
        });
    }
}

async function getStoreDashboardAnalytics(req, res) {
    try {
        const storeId = req.params.storeId;
        const { period } = req.query;
        const result = await StoreService.getStoreDashboardAnalytics(storeId, period);
        return res.json(result)
    } catch (error) {
        console.error('getStoreDashboardAnalytics()', error);
        return res.status(500).json({ message: 'Unable to get Dashboard data — Internal Error' })
    }
}

async function getStoreListings(req, res) {

    const storeId = req.params.storeId;
    const user = req.user;

    try {

        const {
            search,
            page = 1,
            limit = 20,
            status = 'active',
            sort = 'recent' } = req.query;


        const vendorStore = await StoreService.getVendorStore(
            storeId,
            user.vendor?.id || null
        );

        if (!vendorStore) {
            return res.status(401).json({
                message: 'Vendor/Store verification failed'
            });
        }

        const result = await ListingService.getStoreListings(vendorStore.id, { search, page, limit, status, sort });

        return res.json(result);
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            message: `Unable to get listings — Internal Error`
        })
    }
}

async function getListing(req, res) {
    try {
        const { storeId, listingId } = req.params;
        const user = req.user;

        const vendorStore = await StoreService.getVendorStore(storeId, user?.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: `Can not get listing — Store Verfication failed`
            });
        }

        const result = await ListingService.getStoreListing(storeId, listingId);

        if (!result) {
            return res.status(404).json({
                message: 'Listing not found'
            });
        }

        return res.status(200).json({
            data: result
        });

    } catch (error) {
        console.error('[getListing]', error);
        return res.status(500).json({ message: 'Unable to get listing — Internal Error' })
    }
}

async function patchListing(req, res) {
    try {
        const { listingId, storeId } = req.params;
        const { status } = req.body;

        const user = req.user;

        const vendorStore = await StoreService.getVendorStore(storeId, user?.vendor?.id || null);

        if (!vendorStore) {
            return res.status(401).json({
                message: `Unable to settle listing — Store Verfication failed`
            });
        }

        const result = await ListingService.patchListingOnStoreLevel(listingId, vendorStore.id, status);

        return result ? res.status(201).json(result) : res.status(404).json({ message: 'Unable to settle listing — Please check listing id' });
    } catch (error) {
        console.error('patchListing', error);
        return res.status(500).json({ message: error.message || `Unable to settle listing — Internal error` })
    }
}

async function getStoreDashboard(req, res) {
    try {
        const { storeId } = req.params;
        const { period = "7d", from, to } = req.query;

        if (!storeId) {
            return res.status(400).json({
                success: false,
                message: "Store ID is required.",
            });
        }

        const dashboard = await StoreService.getDashboard({
            storeId,
            period,
            from,
            to,
        });

        return res.status(200).json({
            success: true,
            data: dashboard,
        });
    } catch (error) {
        if (
            error.message.startsWith("Invalid period") ||
            error.message.includes("required for a custom period") ||
            error.message.includes("Invalid from or to date") ||
            error.message.includes("from must be before") ||
            error.message.includes("to cannot be in the future")
        ) {
            return res.status(400).json({
                success: false,
                message: error.message,
            });
        }

        console.error(
            "Failed to load store dashboard:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to load store dashboard.",
        });
    }
}


async function validateVendorStore(storeId, vendorId, res) {
    const vendorStore = await StoreService.getVendorStore(storeId, vendorId);

    if (!vendorStore) {
        return res.status(401).json({
            message: 'Store validation failed'
        })
    }
    return vendorStore;
}

module.exports = {
    businessHomePage,
    renderVendorCreation,
    renderDashboard,
    businessVendorPricing,
    renderApplicationConfirmation,
    renderApplicationReview,
    renderStoreCreation,
    renderTerms,
    renderAttributeRegistryTerms,
    redirectedToDashboard,

    renderStoreDashboard,
    renderStoreOrders,
    renderStoreDashboardWelcome,
    renderStoreInventory,

    renderStoreListing,
    renderListingPage,
    renderListingPricing,

    renderStoreProducts,
    renderStoreFollowers,
    renderMessages,
    renderNotifications,

    renderInventoryHome,
    renderInventoryOverview,

    renderInventoryUnit,

    getInventoryItem,

    searchUnit,
    getItemUnit,
    insertInventoryUnit,

    searchListingByStore,
    getStoreListings,
    getListing,
    patchListing,

    createVariantInitialPrice,
    createVariantSalePrice,
    createVariantPrice,
    getListingVariantPrices,
    toggleVariantPriceStatus,
    alterVariantPricePeriod,
    removeVariantPrice,

    adjustItemQuantity,
    reserveBulkItem,
    releaseBulkItem,

    createInventoryItem,
    transferUnit,
    transferBulkQuantity,
    patchUnit,

    getStoreDashboardAnalytics,
    getStoreDashboard,
    getStoreListingProductAnalytics,
    getInventoriesByStoreId,
    getListingsByInventoryId,

    renderInvontoryForm,
    getVendorOrderDashboard,
    getAnalyticVendorDashboardData,
    getVendorOverviewData,

    renderProductCataloging,
    renderProductAddVariant,
    renderProductCatalog,

    renderListingcataloging,

    renderMarketplacePolicy,
    renderCatalogPolicy,
    renderCatalogTerms,

    insertProductCatalog,
    getPaginatedProductsCatalog,
    deepSearchProductsCatalog,
    searchProductByImage,
    getProductById,
    activateProduct,

    insertNewList,

    getProductVariantsOnly,
    getProductVariants,

    verifyItemUnit,
}