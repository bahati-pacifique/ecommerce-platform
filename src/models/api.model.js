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


    
    /**
 * Returns personalized active listings based on a visitor's
 * recent search, product engagement, and view history.
 */
    
/**
 * Returns personalized active listings based on a visitor's
 * recent search, product engagement, and listing view history.
 */
static async getPersonalizedListings({
    userId = null,
    visitorHash = null,
    limit = 12,
    minScore = 2,
    excludeListingIds = [],
} = {}) {
    if (!userId && !visitorHash) {
        return [];
    }

    limit = Math.min(Math.max(Number(limit) || 12, 1), 50);
    minScore = Math.max(Number(minScore) || 0, 0);

    const query = `
        WITH recent_activity AS (

            -- Search impressions
            SELECT
                si.product_id,
                si.listing_id,
                si.search_id,
                si.search_query,
                si.created_at,

                (
                    CASE
                        WHEN si.clicked THEN 5.0
                        ELSE 0.25 / SQRT(
                            GREATEST(si.position, 1)::NUMERIC
                        )
                    END
                ) * POWER(
                    0.5,
                    EXTRACT(
                        EPOCH FROM (
                            NOW() - COALESCE(si.clicked_at, si.created_at)
                        )
                    ) / 259200.0
                ) AS interest_score

            FROM search_impressions si

            WHERE
                (
                    ($1::UUID IS NOT NULL AND si.user_id = $1)
                    OR
                    ($2::VARCHAR IS NOT NULL AND si.visitor_hash = $2)
                )
                AND si.created_at >= NOW() - INTERVAL '30 days'
                AND si.source IN ('search', 'autocomplete', 'category')

            UNION ALL

            -- Product and listing views
            SELECT
                COALESCE(vr.product_id, l.product_id) AS product_id,
                vr.listing_id,
                NULL::UUID AS search_id,
                NULL::TEXT AS search_query,
                vr.created_at,

                (
                    CASE vr.status
                        WHEN 'found' THEN 3.0
                        WHEN 'interested' THEN 8.0
                        ELSE 0
                    END
                ) * POWER(
                    0.5,
                    EXTRACT(
                        EPOCH FROM (NOW() - vr.created_at)
                    ) / 259200.0
                ) AS interest_score

            FROM view_records vr

            LEFT JOIN listings l
                ON l.id = vr.listing_id

            WHERE
                (
                    ($1::UUID IS NOT NULL AND vr.user_id = $1)
                    OR
                    ($2::VARCHAR IS NOT NULL AND vr.visitor_hash::VARCHAR = $2)
                )
                AND vr.created_at >= NOW() - INTERVAL '30 days'
                AND vr.status IN ('found', 'interested')
                AND COALESCE(vr.product_id, l.product_id) IS NOT NULL
        ),

        product_interest AS (
            SELECT
                product_id,
                SUM(interest_score) AS score
            FROM recent_activity
            WHERE product_id IS NOT NULL
            GROUP BY product_id
        ),

        family_interest AS (
            SELECT
                p.family_id,
                SUM(ra.interest_score) AS score
            FROM recent_activity ra
            JOIN products p
                ON p.id = ra.product_id
            WHERE p.family_id IS NOT NULL
            GROUP BY p.family_id
        ),

        brand_interest AS (
            SELECT
                p.brand_id,
                SUM(ra.interest_score) AS score
            FROM recent_activity ra
            JOIN products p
                ON p.id = ra.product_id
            WHERE p.brand_id IS NOT NULL
            GROUP BY p.brand_id
        ),

        recent_queries AS (
            SELECT
                search_id,
                MAX(search_query) AS search_query,
                MAX(created_at) AS searched_at
            FROM recent_activity
            WHERE
                search_id IS NOT NULL
                AND search_query IS NOT NULL
                AND BTRIM(search_query) <> ''
            GROUP BY search_id
        ),

        query_interest AS (
            SELECT
                p.id AS product_id,
                SUM(
                    2.0
                    * ts_rank_cd(
                        p.search_vector,
                        websearch_to_tsquery('simple', rq.search_query)
                    )
                    * POWER(
                        0.5,
                        EXTRACT(
                            EPOCH FROM (NOW() - rq.searched_at)
                        ) / 259200.0
                    )
                ) AS score
            FROM recent_queries rq
            JOIN products p
                ON p.search_vector @@
                   websearch_to_tsquery('simple', rq.search_query)
            WHERE p.status = 'active'
            GROUP BY p.id
        ),

        candidates AS (
            SELECT
                l.id AS listing_id,
                l.title AS listing_title,
                l.store_id,

                p.id AS product_id,
                p.title AS product_title,
                p.family_id,
                p.brand_id,

                lv.id AS listing_variant_id,
                lv.sku,

                cp.currency_id,
                cp.regular_price,
                cp.sale_price,
                cp.current_price,
                cp.is_on_sale,

                COALESCE(pi.score, 0)
                    + COALESCE(fi.score, 0) * 0.7
                    + COALESCE(bi.score, 0) * 0.4
                    + COALESCE(qi.score, 0) AS recommendation_score,

                media.storage_key AS image_url

            FROM listings l

            JOIN products p
                ON p.id = l.product_id
               AND p.status = 'active'

            JOIN listing_variants lv
                ON lv.listing_id = l.id
               AND lv.status = 'active'

            JOIN listing_variant_current_prices cp
                ON cp.listing_variant_id = lv.id

            JOIN currencies c
                ON c.id = cp.currency_id
               AND c.is_base = TRUE
               AND c.status = 'active'

            LEFT JOIN product_interest pi
                ON pi.product_id = p.id

            LEFT JOIN family_interest fi
                ON fi.family_id = p.family_id

            LEFT JOIN brand_interest bi
                ON bi.brand_id = p.brand_id

            LEFT JOIN query_interest qi
                ON qi.product_id = p.id

            LEFT JOIN LATERAL (
                SELECT m.storage_key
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
                AND NOT (l.id = ANY($3::UUID[]))
                AND (
                    COALESCE(pi.score, 0)
                    + COALESCE(fi.score, 0) * 0.7
                    + COALESCE(bi.score, 0) * 0.4
                    + COALESCE(qi.score, 0)
                ) >= $5
        ),

        best_variant_per_listing AS (
            SELECT DISTINCT ON (listing_id)
                *
            FROM candidates
            ORDER BY
                listing_id,
                recommendation_score DESC,
                current_price ASC
        )

        SELECT *
        FROM best_variant_per_listing
        ORDER BY
            recommendation_score DESC,
            listing_id
        LIMIT $4;
    `;

    const params = [
        userId,
        visitorHash,
        excludeListingIds,
        limit,
        minScore
    ];

    const { rows } = await db.query(query, params);

    return rows;
}

}

module.exports = ApiModel;