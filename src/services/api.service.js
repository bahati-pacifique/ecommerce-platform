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
}

module.exports = ApiService;