const ViewRecordModel = require('../models/view.record.model');

class ViewRecordService {

    /**
     * Record a product or listing view.
     */
    static async createViewRecord({
        product_id = null,
        listing_id = null,
        user_id = null,
        visitor_hash = null,
        status = 'found',
        note = null
    }) {
        try {
            if (!product_id && !listing_id) {
                throw new Error('A product or listing is required.');
            }

            if (!user_id && !visitor_hash) {
                throw new Error('A user or visitor identifier is required.');
            }

            const validStatuses = ['found', 'not_found', 'interested'];

            if (!validStatuses.includes(status)) {
                throw new Error('Invalid view record status.');
            }

            
            const record = await ViewRecordModel.create({
                product_id,
                listing_id,
                user_id,
                visitor_hash,
                status,
                note
            });

            console.log('Record created');

            return record;
            
        } catch (error) {
            console.error('[createViewRecord]', error);
            return null;
        }

    }

    /**
     * Get view records by user, visitor, product or listing.
     */
    static async getViewRecords({
        user_id = null,
        visitor_hash = null,
        product_id = null,
        listing_id = null,
        page = 1,
        limit = 21
    } = {}) {
        if (!user_id && !visitor_hash && !product_id && !listing_id) {
            throw new Error('At least one search filter is required.');
        }

        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 21));

        const records = await ViewRecordModel.getAll({
            user_id,
            visitor_hash,
            product_id,
            listing_id,
            page,
            limit
        });

        return {
            records,
            pagination: {
                page,
                limit,
                hasNextPage: records.length === limit,
                hasPrevPage: page > 1
            }
        };
    }

    /**
     * Remove one view record.
     */
    static async removeViewRecord(id) {
        if (!id) {
            throw new Error('View record ID is required.');
        }

        return await ViewRecordModel.removeById(id);
    }

    /**
     * Remove all records belonging to a user.
     */
    static async removeUserViewRecords(user_id) {
        if (!user_id) {
            throw new Error('User ID is required.');
        }

        return await ViewRecordModel.removeAllByUser(user_id);
    }

    /**
     * Remove all records belonging to a visitor.
     */
    static async removeVisitorViewRecords(visitor_hash) {
        if (!visitor_hash) {
            throw new Error('Visitor hash is required.');
        }

        return await ViewRecordModel.removeAllByVisitor(visitor_hash);
    }
}

module.exports = ViewRecordService;