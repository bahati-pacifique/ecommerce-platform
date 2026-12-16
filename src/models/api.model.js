const db = require('../configs/db');

class ApiModel {
    /**
     * Returns active listings in the same category, prioritizing
     * listings belonging to the targeted family.
     *
     * @param {string} targetCategory
     * @param {string} targetFamily
     * @param {string} excludeListingId
     * @param {number} limit
     */
    static async getListingInSameCategoryOrderedByFamily(
        targetCategory,
        targetFamily,
        excludeListingId,
        limit = 12
    ) {
        limit = Math.min(Math.max(Number(limit) || 12, 1), 50);

        const query = `
        WITH eligible_listings AS (
            SELECT
                l.id AS listing_id,
                l.store_id,
                COALESCE(l.title, p.title) AS listing_title,
                l.description AS listing_description,
                l.condition,

                p.id AS product_id,
                p.title AS product_title,
                p.family_id,
                f.title AS family_title,
                c.id AS category_id,
                c.title AS category_title,

                lv.id AS listing_variant_id,
                lv.sku,
                lv.options AS variant_options,

                cp.currency_id,
                cur.code AS currency_code,
                cur.symbol AS currency_symbol,
                cp.regular_price,
                cp.sale_price,
                cp.current_price,
                cp.is_on_sale,
                cp.discount_percentage,

                media.storage_key AS image_url,

                CASE
                    WHEN p.family_id = $2::INTEGER THEN 0
                    ELSE 1
                END AS family_priority

            FROM listings l

            JOIN products p
                ON p.id = l.product_id
               AND p.status = 'active'

            JOIN families f
                ON f.id = p.family_id

            JOIN categories c
                ON c.id = f.category_id
               AND c.id = $1::INTEGER

            JOIN listing_variants lv
                ON lv.listing_id = l.id
               AND lv.status = 'active'

            JOIN listing_variant_current_prices cp
                ON cp.listing_variant_id = lv.id

            JOIN currencies cur
                ON cur.id = cp.currency_id
               AND cur.is_base = TRUE
               AND cur.status = 'active'

            LEFT JOIN LATERAL (
                SELECT
                    m.storage_key
                FROM listing_variants_media m
                WHERE
                    m.listing_variant_id = lv.id
                    AND m.media_type = 'image'
                ORDER BY
                    m.is_primary DESC,
                    m.display_order ASC,
                    m.created_at DESC,
                    m.id ASC
                LIMIT 1
            ) media ON TRUE

            WHERE
                l.status = 'active'
                AND l.id <> $3::UUID
        ),

        best_variant_per_listing AS (
            SELECT DISTINCT ON (listing_id)
                *
            FROM eligible_listings
            ORDER BY
                listing_id,
                current_price ASC,
                listing_variant_id
        )

        SELECT *
        FROM best_variant_per_listing
        ORDER BY
            family_priority ASC,
            RANDOM()
        LIMIT $4;
    `;

        const params = [
            targetCategory,
            targetFamily,
            excludeListingId,
            limit
        ];

        const { rows } = await db.query(query, params);

        return rows;
    }

    static async getListingsPaginated({
        page = 1,
        limit = 20,
        excludeListingId = null,
    } = {}) {
        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));

        const offset = (page - 1) * limit;

        const params = [];
        const where = [
            `l.status = 'active'`,
            `lv.status = 'active'`,
            `p.status = 'active'`,
        ];

        let paramIdx = 1;

        if (excludeListingId) {
            where.push(`l.id <> $${paramIdx++}`);
            params.push(excludeListingId);
        }

        const query = `
    SELECT
      l.id AS listing_id,
      COALESCE(l.title, p.title) AS listing_title,
      l.condition,
      p.id AS product_id,
      p.title AS product_title,
      f.id AS family_id,
      f.title AS family_title,
      lv.id AS listing_variant_id,
      lv.sku,
      lv.options AS variant_options,
      c.id AS currency_id,
      c.code AS currency_code,
      c.symbol AS currency_symbol,
      cp.regular_price,
      cp.current_price,
      cp.is_on_sale,
      cp.discount_percentage,
      media.storage_key AS media_key
    FROM listings l
    JOIN products p ON p.id = l.product_id
    JOIN families f ON f.id = p.family_id
    JOIN listing_variants lv ON lv.listing_id = l.id
    JOIN currencies c
      ON c.is_base = TRUE AND c.status = 'active'
    JOIN listing_variant_current_prices cp
      ON cp.listing_variant_id = lv.id AND cp.currency_id = c.id
    LEFT JOIN LATERAL (
      SELECT m.storage_key
      FROM listing_variants_media m
      WHERE m.listing_variant_id = lv.id
        AND m.media_type = 'image'
        AND m.is_primary = TRUE
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 1
    ) media ON TRUE
    WHERE ${where.join(' AND ')}
    ORDER BY
      f.title ASC,
      cp.current_price ASC,
      p.title ASC,
      lv.id
    LIMIT $${paramIdx++}
    OFFSET $${paramIdx++}
  `;

        params.push(limit + 1, offset);

        const { rows } = await db.query(query, params);

        const hasNextPage = rows.length > limit;
        if (hasNextPage) rows.pop();

        return {
            listings: rows,
            pagination: {
                page,
                limit,
                hasMore: hasNextPage,
                hasNextPage,
                hasPrevPage: page > 1,
            },
        };
    }
}

module.exports = ApiModel;