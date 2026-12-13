const MainModel = require('../model/main.model');
const { updateListingViewCount } = require('../../../src/models/listing.model');

class MainService {
    /**
     * @returns Array of global categories or empty array on error
     */
    static async getCategories() {
        try {
            const categories = await MainModel.getCategories();
            return categories;
        } catch (error) {
            console.log('[getCategories]', error);
            return [];
        }
    }

    static async getLatestHeroProductCatalog() {
        try {
            const heroProducts = await MainModel.getLatestHeroProductCatalog();
            return heroProducts;
        } catch (error) {
            console.log('[getLatestHeroProductCatalog]', error);
            return [];
        }
    }

    static async getProductCategoryImages() {
        try {
            const heroProductsCategories = await MainModel.getProductCategoryImages();
            return heroProductsCategories;
        } catch (error) {
            console.log('[getProductCategoryImages]', error);
            return [];
        }
    }

    static async getLandingListings() {
        try {
            const currentHomeListings = await MainModel.getLandingListings();
            return currentHomeListings;
        } catch (error) {
            console.log('[getLandingListings]', error);
            return [];
        }
    }



    static async getLandingListingsPaginated({ page, limit }) {
        try {
            const currentHomeListings = await MainModel.getLandingListingsPaginated({ page, limit });
            return currentHomeListings;
        } catch (error) {
            console.log('[getLandingListings]', error);
            return [];
        }
    }

    static async getLandingPaginatedBrands({ page, limit }) {
        try {
            const homeBrands = await MainModel.getLandingPaginatedBrands({ page, limit });
            return homeBrands;
        } catch (error) {
            console.log('[getLandingPaginatedBrands]', error);
            return [];
        }
    }

    static async getHomeListingsOnSale({ page, limit }) {
        try {
            const onSaleListings = await MainModel.getPaginatedListingsOnSale({ page, limit });
            return onSaleListings;
        } catch (error) {
            console.log('[getHomeListingsOnSale]', error);
            return [];
        }
    }

    static async getMostListing() {
        try {
            const mostListing = await MainModel.getMostListing();
            return mostListing;
        } catch (error) {
            console.log('[getMostListing]', error);
            return null;
        }
    }

    static async getLandingFamilies() {
        try {
            const families = await MainModel.getLandingFamilies();
            return families;
        } catch (error) {
            console.log('[getLandingFamilies]', error);
            return null;
        }
    }

    /**
     * 
     * @param {*} opts 
     * userId,
     * visitorHash,
     * limit,
     * excludeListingIds,
     * @returns 
     */
    static async getPersonalizedListings(opts) {
        try {
            return await MainModel.getPersonalizedListings(opts)
        } catch (error) {
            console.log('[getPersonalizedListings]', error);
            return [];
        }
    }

    static async getLandingCollageImages() {
        try {
            return await MainModel.getLandingCollageImages();
        } catch (error) {
            console.error('[getLandingCollageImages]', error);
            return [];
        }
    }

    static async getListing(listingId) {
        try {
            const listing = await MainModel.getListingById(listingId);

            if (listing.status === 'active' || listing.status === 'available') {
                updateListingViewCount(1, listing.id);
            }

            console.log('getListing', listing)
            return listing; 
        } catch (error) {
            console.error('[getListing]', error);
            return null;
        }
    }

}

module.exports = MainService;