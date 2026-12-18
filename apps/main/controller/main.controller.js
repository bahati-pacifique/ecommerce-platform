const path = require('path');

const storage = require('../../../src/configs/storage.config');
const { logout } = require('../../../src/services/auth.services');
const { clearAuthentication, acceptsHtml, getCustomerLatestSearches } = require('../../../util/helpers');
const authServices = require('../../../src/services/auth.services');
const { clientHash } = require('../../../util/authTokens');

const { createViewRecord } = require('../../../src/services/view.record.service');

const MainService = require('../service/main.services');

const {
    navLinks,
    heroSlides,
    categores,
    featuredProducts,
    dealProducts,
    brands,
    benefits,
    heroCollages
} = require('../../../src/configs/mockups-data');
const { title } = require('process');

const heroMessages = [
    {
        "title": "Electronics built for the way you live.",
        "subtitle": "From pocket-sized gadgets to high-performance computing, find your pick.",
        "cta": "Explore our marketplace"
    },
    {
        "title": "Next-gen electronics for modern life.",
        "subtitle": "Shop verified sellers across smartphones, laptops, and smart home gear.",
        "cta": "Browse electronics"
    },
    {
        "title": "Smart devices crafted for your daily grind.",
        "subtitle": "Discover essential accessories and flagship hardware in one digital hub.",
        "cta": "Shop the marketplace"
    },
    {
        "title": "Powering every screen and space in your life.",
        "subtitle": "Compare top-rated consumer electronics, audio gear, and workstations.",
        "cta": "Start exploring"
    },
    {
        "title": "Digital gear that moves at your speed.",
        "subtitle": "From everyday chargers to pro-level setups, upgrade with confidence.",
        "cta": "Find your gear"
    },
    {
        "title": "Reliable electronics for work, play, and home.",
        "subtitle": "Explore thousands of authentic devices with transparent specs and deals.",
        "cta": "Explore products"
    },
    {
        "title": "Connected hardware for a smarter lifestyle.",
        "subtitle": "Browse wearables, displays, and smart appliances from trusted brands.",
        "cta": "Shop now"
    },
    {
        "title": "Precision electronics for the way you create.",
        "subtitle": "Find cameras, studio audio, and custom PC gear built for performance.",
        "cta": "Browse all categories"
    },
    {
        "title": "Your digital hub for everyday electronics.",
        "subtitle": "Whether you need a quick replacement or a major tech upgrade, we have it.",
        "cta": "Explore our marketplace"
    },
    {
        "title": "Better electronics for simpler living.",
        "subtitle": "Shop quality-checked devices with fast delivery and buyer protection.",
        "cta": "Discover deals"
    }
]

const isProduction = process.env.NODE_ENV === 'production';

const sslUrlPrefix = isProduction ? 'https://' : 'http://';

const portSuffix = isProduction ? '' : `:${process.env.PORT}`;

const domain = `${sslUrlPrefix}business.${process.env.DOMAIN}${portSuffix}`;
const authDomain = `${sslUrlPrefix}auth.${process.env.DOMAIN}${portSuffix}?r=${domain}/dashboard`;

const protocal = sslUrlPrefix;
const domainName = `${process.env.DOMAIN}${portSuffix}`;

async function renderMarketplacePolicy(req, res) {
    const user = req.user;
    res.render('marketplace-terms', { layout: false, user, protocal, domainName });
}

function renderLaunchPage(req, res) {

    const isProduction = process.env.NODE_ENV === 'production';
    const domain = process.env.DOMAIN;

    const sslUrlPrefix = isProduction ? 'https://' : 'http://';
    const portSuffix = isProduction ? '' : `:${process.env.PORT}`;

    const authDOMAIN = `${sslUrlPrefix}auth.${domain}${portSuffix}`;

    const user = req.user;

    if (req.accepts('html')) {
        return res.render('maintenance-mode', { user, protocal, domain, layout: false })
    }

    if (req.accepts('json')) {
        return res.json({
            message: `COCOCE - We're comming soon`
        });
    }
}

async function renderMain(req, res) {
    const user = req.user;

    // Parse and cap query parameters to prevent abuse
    const parsePositiveInt = (val, fallback, max = 100) => {
        const parsed = parseInt(val, 10);
        if (Number.isNaN(parsed) || parsed < 1) return fallback;
        return Math.min(parsed, max);
    };

    const listingPage = parsePositiveInt(req.query.listingPage, 1, 1000);
    const listingLimit = parsePositiveInt(req.query.listingLimit, 100, 100);
    const brandsPage = parsePositiveInt(req.query.brandsPage, 1, 1000);
    const brandsLimit = parsePositiveInt(req.query.brandsLimit, 21, 50);
    const onSalePage = parsePositiveInt(req.query.onSalePage, 1, 1000);
    const onSaleLimit = parsePositiveInt(req.query.onSaleLimit, 35, 50);

    try {
        const uHash = clientHash(req, res);

        // Run all independent data fetches in parallel
        const [
            categories,
            heroProducts,
            productCategoriesImages,
            homeListings,
            homeBrands,
            homeListingsOnSale,
            mostListing,
            families,
            personalizedListings,
            collageImages,
        ] = await Promise.all([
            MainService.getCategories(),
            MainService.getLatestHeroProductCatalog(),
            MainService.getProductCategoryImages(),
            MainService.getLandingListingsPaginated({ page: listingPage, limit: listingLimit }),
            MainService.getLandingPaginatedBrands({ page: brandsPage, limit: brandsLimit }),
            MainService.getHomeListingsOnSale({ page: onSalePage, limit: onSaleLimit }),
            MainService.getMostListing(),
            MainService.getLandingFamilies(),
            MainService.getPersonalizedListings({ userId: req.user?.userId, visitorHash: uHash }),
            MainService.getLandingCollageImages(),
        ]);

        return res.status(200).render('partials/main/home', {
            layout: 'main',
            title: 'COCOCE — Technology for the Way You Live, Number 1 Digital Market in Rwanda',
            description: 'Shop laptops, computers, gaming products, accessories and more at COCOCE.',
            heroCollages,
            heroMessages,
            cartCount: 0,
            categories,
            families,
            productCategoriesImages,
            recommendationSubtitle: 'Based on your recent interests',
            recommendations: personalizedListings,
            collageImages,
            heroProducts,
            homeListings,
            homeListingsOnSale,
            mostListing,
            dealProducts,
            homeBrands,
            benefits,
            pageScripts: ['/scripts/main/hero.js', '/scripts/main/products.js', '/scripts/main/deals.js'],
            protocal,
            domainName,
            user,
        });
    } catch (error) {
        console.error('[renderMain]', error);

        return res.status(500).render('partials/main/home', {
            layout: 'main',
            title: 'COCOCE — Digital Market in Rwanda',
            description: 'Shop laptops, computers, gaming products, accessories and more at COCOCE.',
            heroMessages: [],
            cartCount: 0,
            categories: [],
            families: [],
            productCategoriesImages: [],
            recommendationSubtitle: '',
            recommendations: [],
            collageImages: [],
            heroProducts: [],
            homeListings: [],
            homeListingsOnSale: [],
            mostListing: [],
            dealProducts: [],
            homeBrands: [],
            benefits: [],
            pageScripts: [],
            protocal,
            domainName,
        });
    }
}

const { buildListingHeadPayload } = require('../../../util/listingHead');
const { generateOgCard, fetchMediaBuffer } = require('../../../util/ogImage');

async function renderListingPage(req, res) {
    const viewDefaults = {
        layout: 'main',
        cartCount: 0,
        protocal,
        domainName,
    };

    const baseUrl = `${protocal}${domainName}`;
    const mediaBaseUrl = process.env.MEDIA_BASE_URL || baseUrl;

    try {
        const { listingId } = req.params;

        const [listing, categories] = await Promise.all([
            MainService.getListing(listingId),
            MainService.getCategories(),
        ]);

        const isAvailable = ['active', 'available'].includes(listing?.status);

        /* ---- 404 / unavailable ---- */
        if (!listing || !isAvailable) {
            const head = buildListingHeadPayload(null, {
                baseUrl,
                mediaBaseUrl,
                canonicalPath: `/l/${listingId}`,
            });

            return res.status(404).render('partials/main/listing', {
                ...viewDefaults,
                ...head,
                title: 'Listing Unavailable',
                listing: null,
                category: listing?.category,
                family: listing?.family,
                message: 'This item is currently not available',
                categories,
            });
        }

        /* ---- Generate OG card (optional; degrades gracefully) ---- */
        let ogImageOverride;
        const primaryMedia = listing.product_media?.[0];
        if (primaryMedia?.storage_key) {
            try {
                const sourceBuffer = await fetchMediaBuffer(
                    primaryMedia.storage_key,
                    mediaBaseUrl
                );
                const card = await generateOgCard({
                    sourceBuffer,
                    sourceKey: primaryMedia.storage_key,
                    bgColor: '#0f172a',
                    format: 'jpg',
                });
                ogImageOverride = `${baseUrl}${card.url}`;
            } catch (err) {
                console.error('[og-card] generation failed, falling back:', err.message);
            }
        }

        /* ---- Head payload ---- */
        const head = buildListingHeadPayload(listing, {
            baseUrl,
            mediaBaseUrl,
            canonicalPath: `/l/${listing.id || listing.product_id}`,
            ogImageOverride,
            // Add locales only for languages you actually serve:
            locales: [{ code: 'en-RW', lang: 'en' }],
            hreflangMode: 'query',
            // Wire these only if those routes exist:
            // categoryUrl: (c) => `${baseUrl}/categories/${encodeURIComponent(c.toLowerCase())}`,
            // familyUrl: (f) => `${baseUrl}/families/${encodeURIComponent(f.toLowerCase().replace(/\s+/g, '-'))}`,
        });

        /* ---- View record (fire-and-forget) ---- */
        try {
            const user = req.user;
            const userId = user?.userId || user?.id || user?.user_id;
            const uHash = clientHash(req, res);
            createViewRecord({
                listing_id: listing.id,
                ...(user ? { user_id: userId } : { visitor_hash: uHash }),
                status: 'found',
            });
        } catch (error) {
            console.error('Error saving view record', error);
        }

        /* ---- 200 ---- */
        return res.status(200).render('partials/main/listing', {
            ...viewDefaults,
            ...head,
            title: listing.title,
            listing,
            message: '',
            categories,
        });
    } catch (error) {
        console.error('[renderListingPage]', error);

        const head = buildListingHeadPayload(null, {
            baseUrl,
            mediaBaseUrl,
            canonicalPath: req.originalUrl,
        });

        return res.status(500).render('partials/main/listing', {
            ...viewDefaults,
            ...head,
            title: 'Error',
            listing: null,
            message: 'Something went wrong while loading this listing.',
            categories: [],
        });
    }
}

function renderCookieTerms(req, res) {
    res.render('cookie-terms', { layout: false, protocal, domainName });
}

function renderFaqs(req, res) {
    const user = req.user ?? null;

    return res.render('faqs', { layout: false, user, protocal, domainName });
}

const uploadProductImage = async (req, res) => {

    const image = req.files.file;

    const fileName =
        `${Date.now()}-${image.name}`;

    const destination =
        path.join(
            storage.images,
            'products',
            fileName
        );

    await image.mv(destination);

    return res.json({
        success: true,
        imagePath: `products/${fileName}`
    });
};



const signout = async (req, res) => {
    try {
        const userAccount = req.user.userAccount;
        await authServices.logout(userAccount);
        clearAuthentication(res);
        if (acceptsHtml(req)) {
            res.redirect('/')
        }
        else {
            res.json({
                success: true,
                authenticated: false
            })
        }
    } catch (error) {
        console.error(error);
        clearAuthentication(res);
        if (acceptsHtml(req)) {
            req.session.message = 'Something went wrong';
            res.redirect('/')
        } else {
            res.status(500).json({
                success: false,
                message: 'Something Went Wrong'
            })
        }
    }
}

module.exports = {
    renderLaunchPage,
    renderMarketplacePolicy,
    renderCookieTerms,
    renderMain,
    renderListingPage,
    renderFaqs,
    uploadProductImage,
    signout
}