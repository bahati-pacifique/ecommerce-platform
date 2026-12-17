const ApiModel = require('../models/api.model');

class ApiService {
    static async getListingInSameCategoryOrderedByFamily(targetCategory, targetFamily, excludeListingId) {
        try {
            const listings = await ApiModel.getListingInSameCategoryOrderedByFamily(targetCategory, targetFamily, excludeListingId);
            return listings;
        } catch (error) {
            console.error('[getListingInSameCategoryOrderedByFamily]', error);
            return [];
        }
    }

    static async getListingsPaginated({ page, limit, excludeListingId }) {
        try {
            const listings = await ApiModel.getListingsPaginated({ page, limit, excludeListingId });
            return listings;
        } catch (error) {
            console.log('[getListingsPaginated]', error);
            return [];
        }
    }

    /**
     * Retrieves personalized product listings for a logged-in user or anonymous visitor.
     * Falls back to an empty array if the database query fails.
     *
     * @param {Object} [opts={}] - Filtering and pagination options.
     * @param {string|number|null} [opts.userId=null] - Authenticated user ID.
     * @param {string|null} [opts.visitorHash=null] - Anonymous visitor identifier hash.
     * @param {number} [opts.limit=10] - Maximum number of listings to return.
     * @param {Array<string|number>} [opts.excludeListingIds=[]] - Listing IDs to exclude from results.
     * @returns {Promise<Array<Object>>} Resolves to an array of listing records, or an empty array on error.
     */
    static async getPersonalizedListings(opts = {}) {
        try {
            return await ApiModel.getPersonalizedListings(opts);
        } catch (error) {
            console.error('[getPersonalizedListings]', error);
            return [];
        }
    }

}

module.exports = ApiService;