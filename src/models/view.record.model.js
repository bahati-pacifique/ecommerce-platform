const db = require('../configs/db');

class ViewRecordModel {

    /**
     * Create a view record.
     */
    static async create({
        product_id = null,
        listing_id = null,
        user_id = null,
        visitor_hash = null,
        status = 'found',
        note = null
    }) {
        const query = `
        INSERT INTO view_records (
            product_id,
            listing_id,
            user_id,
            visitor_hash,
            status,
            note
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT DO NOTHING
        RETURNING *;
    `;

        const values = [
            product_id,
            listing_id,
            user_id,
            visitor_hash,
            status,
            note
        ];

        const { rows } = await db.query(query, values);
        return rows[0] || null;
    }

    /**
     * Get view records using one or more filters.
     * Supports user_id, visitor_hash, product_id and listing_id.
     */
    static async getAll({
        user_id = null,
        visitor_hash = null,
        product_id = null,
        listing_id = null,
        page = 1,
        limit = 21
    } = {}) {
        const filters = [];
        const values = [];

        const addFilter = (column, value) => {
            if (value !== null && value !== undefined) {
                values.push(value);
                filters.push(`${column} = $${values.length}`);
            }
        };

        addFilter('user_id', user_id);
        addFilter('visitor_hash', visitor_hash);
        addFilter('product_id', product_id);
        addFilter('listing_id', listing_id);

        if (!filters.length) {
            throw new Error('At least one filter is required.');
        }

        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 21));

        const offset = (page - 1) * limit;

        values.push(limit, offset);

        const query = `
            SELECT *
            FROM view_records
            WHERE ${filters.join(' AND ')}
            ORDER BY created_at DESC, id DESC
            LIMIT $${values.length - 1}
            OFFSET $${values.length};
        `;

        const { rows } = await db.query(query, values);
        return rows;
    }

    /**
     * Remove a single view record by ID.
     */
    static async removeById(id) {
        const query = `
            DELETE FROM view_records
            WHERE id = $1
            RETURNING id;
        `;

        const { rows } = await db.query(query, [id]);
        return rows[0] || null;
    }

    /**
     * Remove all view records belonging to a user.
     */
    static async removeAllByUser(user_id) {
        const query = `
            DELETE FROM view_records
            WHERE user_id = $1
            RETURNING id;
        `;

        const { rowCount } = await db.query(query, [user_id]);
        return rowCount;
    }

    /**
     * Remove all view records belonging to an anonymous visitor.
     */
    static async removeAllByVisitor(visitor_hash) {
        const query = `
            DELETE FROM view_records
            WHERE visitor_hash = $1
            RETURNING id;
        `;

        const { rowCount } = await db.query(query, [visitor_hash]);
        return rowCount;
    }
}

module.exports = ViewRecordModel