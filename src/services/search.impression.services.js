const crypto = require('crypto');
const SearchImpressionModel = require('../models/search.impression.model');

const ALLOWED_SOURCES = new Set([
    'search',
    'category',
    'recommendation',
    'autocomplete',
    'other',
]);

class SearchImpressionService {
    /**
     * Records impressions for a search execution.
     */
    static async recordImpressions({
        searchId = crypto.randomUUID(),
        userId = null,
        visitorHash = null,
        searchQuery = null,
        source = 'search',
        offset = 0,
        items = [],
    }) {
        if (!Array.isArray(items) || items.length === 0) {
            return { searchId, impressions: [] };
        }

        const normalizedUserId = userId || null;
        const normalizedVisitorHash =
            typeof visitorHash === 'string' && visitorHash.trim().length > 0
                ? visitorHash.trim()
                : null;

        if (!normalizedUserId && !normalizedVisitorHash) {
            return { searchId, impressions: [] };
        }

        const safeSource = ALLOWED_SOURCES.has(source) ? source : 'other';
        const normalizedQuery =
            typeof searchQuery === 'string' && searchQuery.trim().length > 0
                ? searchQuery.trim()
                : null;

        const validRows = [];

        items.forEach((item, index) => {
            const productId = item.productId ?? item.product_id ?? null;
            const listingId = item.listingId ?? item.listing_id ?? null;
            const storeId = item.storeId ?? item.store_id ?? null;

            if (!productId && !listingId && !storeId) {
                return;
            }

            validRows.push({
                searchId,
                userId: normalizedUserId,
                visitorHash: normalizedVisitorHash,
                productId,
                listingId,
                storeId,
                searchQuery: normalizedQuery,
                position: item.position ?? offset + index + 1,
                source: safeSource,
            });
        });

        if (validRows.length === 0) {
            return { searchId, impressions: [] };
        }

        const impressions = await SearchImpressionModel.bulkInsert(validRows);

        return {
            searchId,
            impressions,
        };
    }

    /**
     * Records a click on a previously logged impression.
     */
    static async recordClick({ impressionId, searchId, productId, listingId, storeId }) {
        if (!impressionId && !searchId) {
            throw new Error('Either impressionId or searchId is required to record a click.');
        }

        if (!impressionId && !productId && !listingId && !storeId) {
            throw new Error('Target entity ID is required when tracking click by searchId.');
        }

        return SearchImpressionModel.markClicked({
            impressionId: impressionId ?? null,
            searchId: searchId ?? null,
            productId: productId ?? null,
            listingId: listingId ?? null,
            storeId: storeId ?? null,
        });
    }
}

module.exports = SearchImpressionService;