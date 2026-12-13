const db = require('../../../src/configs/db');

class MainModel {
    /**
     * Get the top 15 global categories ranked by the number
     * of distinct products available on the storefront.
     */
    static async getCategories() {
        const query = `
            SELECT
                c.id,
                c.title,
                COUNT(DISTINCT p.id)::INTEGER AS product_count,
                (
                    SELECT pm.storage_key
                    FROM product_media pm
                    JOIN products p2 ON p2.id = pm.product_id
                    JOIN families f2 ON f2.id = p2.family_id
                    JOIN listings l2 ON l2.product_id = p2.id
                    WHERE f2.category_id = c.id
                    AND p2.status = 'active'
                    AND l2.status = 'active'
                    AND pm.is_primary
                    AND pm.media_type = 'image'
                    ORDER BY p2.created_at DESC NULLS LAST
                    LIMIT 1
                ) AS media_key
            FROM categories c
            JOIN families f
                ON f.category_id = c.id
            JOIN products p
                ON p.family_id = f.id
            JOIN listings l
                ON l.product_id = p.id
            WHERE c.status = 'active'
            AND p.status = 'active'
            AND l.status = 'active'
            GROUP BY c.id, c.title
            ORDER BY product_count DESC, c.title ASC
            LIMIT 15;
        `;

        const { rows } = await db.query(query);

        return rows || [];
    }

    /**
     * Get at most 10 latest registered product catalog entries
     * for the customer-facing hero section.
     */
    static async getLatestHeroProductCatalog() {
        const query = `
        SELECT
            p.id,
            p.title,
            p.slug,
            p.description,
            p.created_at,

            f.id AS family_id,
            f.title AS family_title,

            c.id AS category_id,
            c.title AS category_title,

            b.id AS brand_id,
            b.title AS brand_title,

            pi.storage_key AS primary_image

        FROM products p

        JOIN families f
            ON f.id = p.family_id

        JOIN categories c
            ON c.id = f.category_id

        LEFT JOIN brands b
            ON b.id = p.brand_id

        LEFT JOIN product_media pi
            ON pi.product_id = p.id
           AND pi.is_primary = TRUE

        WHERE p.status = 'active'
          AND c.status = 'active'
          AND EXISTS (
              SELECT 1
              FROM listings l
              WHERE l.product_id = p.id
                AND l.status = 'active'
          )

        ORDER BY
            p.created_at DESC,
            p.id DESC

        LIMIT 10;
    `;

        const { rows } = await db.query(query);

        return rows;
    }

    /**
     * Get at most 21 product category images.
     *
     * Returns:
     * {
     *   product_id,
     *   product_title,
     *   product_image,
     *   category_id,
     *   category_title
     * }
     */
    static async getProductCategoryImages() {
        const query = `
        WITH active_products AS (
            SELECT p.id, p.title, p.family_id, p.created_at
            FROM products p
            WHERE p.status = 'active'
              AND EXISTS (
                  SELECT 1
                  FROM listings l
                  WHERE l.product_id = p.id
                    AND l.status = 'active'
              )
            ORDER BY p.created_at DESC, p.id DESC
            LIMIT 21
        )
        SELECT
            p.id AS product_id,
            p.title AS product_title,
            pi.storage_key  AS product_image,
            c.id AS category_id,
            c.title AS category_title
        FROM active_products p
        JOIN families f ON f.id = p.family_id
        JOIN categories c ON c.id = f.category_id
        LEFT JOIN LATERAL (
            SELECT image.storage_key
            FROM product_media image
            WHERE image.product_id = p.id
              AND image.is_primary = TRUE
            ORDER BY image.created_at DESC, image.id DESC
            LIMIT 1
        ) pi ON TRUE
        ORDER BY p.created_at DESC, p.id DESC;
    `;

        const { rows } = await db.query(query);

        return rows;
    }

    /**
 * Get active landing listings, grouped by family in the result order,
 * with the lowest current price first within each family.
 */
    static async getLandingListings() {
        const query = `
            SELECT
                l.id AS listing_id,
                COALESCE(l.title, p.title) AS listing_title,
                l.description AS listing_description,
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
                cp.sale_price,
                cp.current_price,
                cp.is_on_sale,
                cp.discount_percentage,

                media.storage_key AS product_image

            FROM listings l
            JOIN products p
                ON p.id = l.product_id
            JOIN families f
                ON f.id = p.family_id
            JOIN listing_variants lv
                ON lv.listing_id = l.id

            JOIN currencies c
                ON c.is_base = TRUE
               AND c.status = 'active'

            JOIN listing_variant_current_prices cp
                ON cp.listing_variant_id = lv.id
               AND cp.currency_id = c.id

            LEFT JOIN LATERAL (
                SELECT m.storage_key
                FROM listing_variants_media m
                WHERE m.listing_variant_id = lv.id
                  AND m.media_type = 'image'
                  AND m.is_primary = TRUE
                ORDER BY m.created_at DESC, m.id DESC
                LIMIT 1
            ) media ON TRUE

            WHERE l.status = 'active'
              AND lv.status = 'active'
              AND p.status = 'active'

            ORDER BY
                f.title ASC,
                cp.current_price ASC,
                p.title ASC,
                lv.id
            LIMIT 100;
        `;

        const { rows } = await db.query(query);
        return rows;
    }

    /**
     * Get landing listings, ordered by family and current price ASC.
     */
    static async getLandingListingsPaginated({ page = 1, limit = 20 } = {}) {
        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));

        const offset = (page - 1) * limit;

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
        JOIN products p
            ON p.id = l.product_id
        JOIN families f
            ON f.id = p.family_id
        JOIN listing_variants lv
            ON lv.listing_id = l.id

        JOIN currencies c
            ON c.is_base = TRUE
           AND c.status = 'active'

        JOIN listing_variant_current_prices cp
            ON cp.listing_variant_id = lv.id
           AND cp.currency_id = c.id

        LEFT JOIN LATERAL (
            SELECT m.storage_key
            FROM listing_variants_media m
            WHERE m.listing_variant_id = lv.id
              AND m.media_type = 'image'
              AND m.is_primary = TRUE
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT 1
        ) media ON TRUE

        WHERE l.status = 'active'
          AND lv.status = 'active'
          AND p.status = 'active'

        ORDER BY
            f.title ASC,
            cp.current_price ASC,
            p.title ASC,
            lv.id

        LIMIT $1
        OFFSET $2;
    `;

        const { rows } = await db.query(query, [limit + 1, offset]);

        const hasNextPage = rows.length > limit;
        if (hasNextPage) rows.pop();

        return {
            listings: rows,
            pagination: {
                page,
                limit,
                hasNextPage,
                hasPrevPage: page > 1
            }
        };
    }

    /**
    * Get active marketplace brands, ordered by active product count DESC.
    */
    static async getLandingPaginatedBrands({ page = 1, limit = 20 } = {}) {
        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));

        const offset = (page - 1) * limit;

        const query = `
            SELECT
                b.id,
                b.title,
                b.slug,
                b.logo_url,
                b.website,
                b.description,
                COUNT(DISTINCT p.id)::INTEGER AS product_count
            FROM brands b
            LEFT JOIN products p
                ON p.brand_id = b.id
            AND p.status = 'active'
            WHERE b.status = 'active'
            GROUP BY b.id
            ORDER BY
                product_count DESC,
                b.title ASC,
                b.id ASC
            LIMIT $1
            OFFSET $2;
        `;

        const { rows } = await db.query(query, [limit + 1, offset]);

        const hasNextPage = rows.length > limit;
        if (hasNextPage) rows.pop();

        return {
            brands: rows,
            pagination: {
                page,
                limit,
                hasNextPage,
                hasPrevPage: page > 1
            }
        };
    }

    /**
     * Get paginated listings on sale.
     * If no active sale listings exist in the base currency,
     * return the lowest-priced active listings instead.
     */
    static async getPaginatedListingsOnSale({ page = 1, limit = 20 } = {}) {
        page = Math.max(1, Number.parseInt(page, 10) || 1);
        limit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));

        const offset = (page - 1) * limit;

        const query = `
            WITH base_currency AS (
                SELECT id, code, symbol
                FROM currencies
                WHERE is_base = TRUE
                AND status = 'active'
                LIMIT 1
            ),
            priced_listings AS (
                SELECT
                    l.id AS listing_id,
                    COALESCE(l.title, p.title) AS listing_title,
                    l.description AS listing_description,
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
                    cp.sale_price,
                    cp.current_price,
                    cp.is_on_sale,
                    cp.discount_percentage,

                    cp.regular_price_starts_at,
                    cp.regular_price_ends_at,
                    cp.promotion_starts_at,
                    cp.promotion_ends_at,

                    media.storage_key AS product_image

                FROM listings l
                JOIN products p
                    ON p.id = l.product_id
                JOIN families f
                    ON f.id = p.family_id
                JOIN listing_variants lv
                    ON lv.listing_id = l.id
                JOIN base_currency c
                    ON TRUE
                JOIN listing_variant_current_prices cp
                    ON cp.listing_variant_id = lv.id
                AND cp.currency_id = c.id

                LEFT JOIN LATERAL (
                    SELECT m.storage_key
                    FROM listing_variants_media m
                    WHERE m.listing_variant_id = lv.id
                    AND m.media_type = 'image'
                    AND m.is_primary = TRUE
                    ORDER BY m.created_at DESC, m.id DESC
                    LIMIT 1
                ) media ON TRUE

                WHERE l.status = 'active'
                AND lv.status = 'active'
                AND p.status = 'active'
            ),
            sale_listings AS (
                SELECT *
                FROM priced_listings
                WHERE is_on_sale = TRUE
            ),
            candidates AS (
                SELECT *
                FROM sale_listings

                UNION ALL

                SELECT *
                FROM priced_listings
                WHERE NOT EXISTS (
                    SELECT 1
                    FROM sale_listings
                )
            )
            SELECT *
            FROM candidates
            ORDER BY
                current_price ASC,
                product_title ASC,
                listing_variant_id ASC
            LIMIT $1
            OFFSET $2;
        `;

        const { rows } = await db.query(query, [limit + 1, offset]);

        const hasNextPage = rows.length > limit;
        if (hasNextPage) rows.pop();

        return {
            listings: rows,
            pagination: {
                page,
                limit,
                hasNextPage,
                hasPrevPage: page > 1
            }
        };
    }

    /**
     * Get the most expensive active listing variant in the marketplace.
    */
    static async getMostListing() {
        const query = `
                SELECT
                l.id AS listing_id,
                COALESCE(l.title, p.title) AS listing_title,
                l.description AS listing_description,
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
                cp.sale_price,
                cp.current_price,
                cp.is_on_sale,
                cp.discount_percentage,
                cp.regular_price_starts_at,
                cp.regular_price_ends_at,
                cp.promotion_starts_at,
                cp.promotion_ends_at,

                media.storage_key AS product_image

                FROM listings l
                JOIN products p
                    ON p.id = l.product_id
                JOIN families f
                    ON f.id = p.family_id
                JOIN listing_variants lv
                    ON lv.listing_id = l.id

                JOIN currencies c
                    ON c.is_base = TRUE
                AND c.status = 'active'

                JOIN listing_variant_current_prices cp
                    ON cp.listing_variant_id = lv.id
                AND cp.currency_id = c.id

                LEFT JOIN LATERAL (
                    SELECT m.storage_key
                    FROM listing_variants_media m
                    WHERE m.listing_variant_id = lv.id
                    AND m.media_type = 'image'
                    AND m.is_primary = TRUE
                    ORDER BY m.created_at DESC, m.id DESC
                    LIMIT 1
                ) media ON TRUE

                WHERE l.status = 'active'
                AND lv.status = 'active'
                AND p.status = 'active'

                ORDER BY
                    cp.current_price DESC,
                    l.id ASC,
                    lv.id ASC
                LIMIT 1;
            `;

        const { rows } = await db.query(query);
        return rows[0] ?? null;
    }

    /**
    * Returns the first 18 product families ordered by the number
    * of products that have at least one active listing.
    */
    static async getLandingFamilies() {
        const query = `
            SELECT
                pf.id,
                pf.title,
                COUNT(p.id)::INTEGER AS product_count
            FROM families pf
            JOIN products p
                ON p.family_id = pf.id
            AND p.status = 'active'
            WHERE EXISTS (
                SELECT 1
                FROM listings l
                WHERE l.product_id = p.id
                AND l.status = 'active'
            )
            GROUP BY pf.id, pf.title
            ORDER BY product_count DESC, pf.title ASC
            LIMIT 19;
        `;

        const { rows } = await db.query(query);
        return rows;
    }

    /**
 * Returns personalized active listings based on a visitor's
 * recent search and product engagement history.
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
            SELECT
                si.product_id,
                si.search_id,
                si.search_query,
                si.position,
                si.clicked,
                si.clicked_at,
                si.created_at,

                (
                    CASE
                        WHEN si.clicked THEN 5.0
                        ELSE 0.25 / SQRT(si.position::NUMERIC)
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
            JOIN products p ON p.id = ra.product_id
            WHERE p.family_id IS NOT NULL
            GROUP BY p.family_id
        ),

        brand_interest AS (
            SELECT
                p.brand_id,
                SUM(ra.interest_score) AS score
            FROM recent_activity ra
            JOIN products p ON p.id = ra.product_id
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
                search_query IS NOT NULL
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
                WHERE m.listing_variant_id = lv.id
                  AND m.media_type = 'image'
                ORDER BY
                    m.is_primary DESC,
                    m.display_order ASC,
                    m.created_at ASC,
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

    /**
     * Returns up to 5 random product images for the landing-page collage.
     * Prioritizes Gaming, Laptop, and Smartphone products.
     */
    static async getLandingCollageImages() {
        const query = `
        WITH eligible_products AS (
            SELECT DISTINCT
                p.id AS product_id,
                p.title AS product_title,
                c.id AS category_id,
                c.title AS category_title,
                f.title AS family_title,

                CASE
                    WHEN CONCAT_WS(
                        ' ',
                        p.title,
                        f.title,
                        c.title
                    ) ~* '(gaming|laptop|smartphone|printer|tools)'
                    THEN 0
                    ELSE 1
                END AS priority

            FROM products p

            JOIN families f
                ON f.id = p.family_id

            JOIN categories c
                ON c.id = f.category_id

            JOIN listings l
                ON l.product_id = p.id
               AND l.status = 'active'

            JOIN listing_variants lv
                ON lv.listing_id = l.id
               AND lv.status = 'active'

            WHERE p.status = 'active'
        ),

        product_images AS (
            SELECT
                ep.product_id,
                ep.product_title,
                ep.category_id,
                ep.category_title,
                ep.priority,

                media.storage_key,
                media.width,
                media.height,
                media.is_primary,
                media.display_order

            FROM eligible_products ep

            JOIN LATERAL (
                SELECT
                    m.storage_key,
                    m.width,
                    m.height,
                    m.is_primary,
                    m.display_order

                FROM listings l

                JOIN listing_variants lv
                    ON lv.listing_id = l.id

                JOIN listing_variants_media m
                    ON m.listing_variant_id = lv.id

                WHERE
                    l.product_id = ep.product_id
                    AND l.status = 'active'
                    AND lv.status = 'active'
                    AND m.media_type = 'image'

                ORDER BY
                    m.is_primary DESC,
                    m.display_order ASC,
                    m.created_at DESC,
                    m.id ASC

                LIMIT 1
            ) media ON TRUE
        )

        SELECT
            product_id,
            product_title,
            category_id,
            category_title,
            storage_key,
            width,
            height

        FROM product_images

        ORDER BY
            priority ASC,
            RANDOM()

        LIMIT 5;
    `;

        const { rows } = await db.query(query);

        return rows;
    }

    static async getListingById(listingId) {
        const { rows } = await db.query(`
        SELECT

        -- Vendor
        v.id AS vendor_id,
        v.business_name AS vendor_name,
        v.verification_status AS vendor_verification,

        -- Store
        s.id AS store_id,
        s.name AS store_name,
        s.rating AS store_rating,
        s.meta AS store_meta,

        -- Listing
        l.id,
        l.title,
        l.description,
        l.status,
        l.view_count,
        l.created_at,
        l.updated_at,
        l.store_id,

        -- Product
        p.id AS product_id,
        p.title AS product_title,
        p.description AS product_description,

        -- Brand
        br.title AS brand,
        br.logo_url AS brand_logo_url,

        -- Family
        fm.title AS family,

        -- Category
        ct.title AS category,

        CONCAT(
            'listings/videos/',
            l.id,
            '/',
            l.id,
            '.mp4'
        ) AS listing_video_storage_key,

        -- Base currency
        COALESCE(
            (
                SELECT jsonb_build_object(
                    'id', c.id,
                    'code', c.code,
                    'symbol', c.symbol,
                    'name', c.name
                )
                FROM currencies c
                WHERE c.is_base
                LIMIT 1
            ),
            '{}'::jsonb
        ) AS base_currency,

        -- Listing variants
        COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', lv.id,
                    'product_variant_id', pv.id,
                    'sku', pv.sku,
                    'status', lv.status,

                    -- Pricing
                    'base_price_id', lcp.base_price_id,
                    'regular_price', lcp.regular_price,

                    'promotion_id', lcp.promotion_id,
                    'sale_price', lcp.sale_price,

                    'current_price', lcp.current_price,
                    'currency_id', lcp.currency_id,

                    'is_on_sale',
                        COALESCE(lcp.is_on_sale, FALSE),

                    'discount_percentage',
                        COALESCE(lcp.discount_percentage, 0),

                    -- Regular price validity
                    'regular_price_starts_at',
                        lcp.regular_price_starts_at,

                    'regular_price_ends_at',
                        lcp.regular_price_ends_at,

                    -- Promotion validity
                    'promotion_starts_at',
                        lcp.promotion_starts_at,

                    'promotion_ends_at',
                        lcp.promotion_ends_at,

                    -- Inventory availability
                    'inventory', jsonb_build_object(
                        'available_quantity',
                            COALESCE(
                                inventory_data.available_quantity,
                                0
                            ),

                        'reserved_quantity',
                            COALESCE(
                                inventory_data.reserved_quantity,
                                0
                            ),

                        'inventory_records',
                            COALESCE(
                                inventory_data.inventory_records,
                                0
                            ),

                        'availability_status',
                            CASE
                                WHEN COALESCE(
                                    inventory_data.inventory_records,
                                    0
                                ) = 0
                                    THEN 'untracked'

                                WHEN COALESCE(
                                    inventory_data.available_quantity,
                                    0
                                ) = 0
                                    THEN 'out_of_stock'

                                WHEN inventory_data.available_quantity <= 5
                                    THEN 'low_stock'

                                ELSE 'in_stock'
                            END
                    ),

                    -- Attributes
                    'attributes', COALESCE(
                        (
                            SELECT jsonb_agg(
                                jsonb_build_object(
                                    'id', a.id,
                                    'name', a.title,
                                    'value_id', av.id,
                                    'value', av.value
                                )
                                ORDER BY a.title
                            )
                            FROM variant_attribute_values vav

                            JOIN attribute_values av
                                ON av.id = vav.attribute_value_id

                            JOIN attributes a
                                ON a.id = av.attribute_id

                            WHERE vav.variant_id = pv.id
                        ),
                        '[]'::jsonb
                    ),

                    -- Primary image
                    'image_url', (
                        SELECT lvm.storage_key
                        FROM listing_variants_media lvm
                        WHERE lvm.listing_variant_id = lv.id
                          AND lvm.is_primary = TRUE
                        ORDER BY lvm.id
                        LIMIT 1
                    )
                )
                ORDER BY lv.id
            )

            FROM listing_variants lv

            JOIN product_variants pv
                ON pv.id = lv.product_variant_id

            -- Current pricing in base currency only
            LEFT JOIN listing_variant_current_prices lcp
                ON lcp.listing_variant_id = lv.id
                AND lcp.currency_id = (
                    SELECT id
                    FROM currencies
                    WHERE is_base
                    LIMIT 1
                )

            -- Inventory aggregation
            LEFT JOIN LATERAL (
                SELECT
                    COUNT(ii.id)::int AS inventory_records,

                    COALESCE(
                        SUM(
                            CASE
                                WHEN ii.tracking_mode = 'bulk'
                                    THEN GREATEST(
                                        ii.quantity - ii.reserved,
                                        0
                                    )

                                WHEN ii.tracking_mode = 'serialized'
                                    THEN COALESCE(
                                        unit_stock.available_units,
                                        0
                                    )

                                ELSE 0
                            END
                        ),
                        0
                    )::int AS available_quantity,

                    COALESCE(
                        SUM(
                            CASE
                                WHEN ii.tracking_mode = 'bulk'
                                    THEN ii.reserved

                                WHEN ii.tracking_mode = 'serialized'
                                    THEN COALESCE(
                                        unit_stock.reserved_units,
                                        0
                                    )

                                ELSE 0
                            END
                        ),
                        0
                    )::int AS reserved_quantity

                FROM inventory_items ii

                JOIN inventories inv
                    ON inv.id = ii.inventory_id
                   AND inv.store_id = l.store_id

                LEFT JOIN LATERAL (
                    SELECT
                        COUNT(*) FILTER (
                            WHERE iu.status = 'available'
                        )::int AS available_units,

                        COUNT(*) FILTER (
                            WHERE iu.status = 'reserved'
                        )::int AS reserved_units

                    FROM inventory_units iu
                    WHERE iu.inventory_item_id = ii.id
                ) unit_stock ON TRUE

                WHERE ii.listing_variant_id = lv.id

            ) inventory_data ON TRUE

            WHERE lv.listing_id = l.id

        ), '[]'::jsonb) AS variants,

        -- Product media
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'id', pm.id,
                        'media_type', pm.media_type,
                        'width', pm.width,
                        'height', pm.height,
                        'storage_key', pm.storage_key,
                        'url', pm.url
                    )
                    ORDER BY pm.id
                )
                FROM product_media pm
                WHERE pm.product_id = p.id
            ),
            '[]'::jsonb
        ) AS product_media

        FROM listings l

        LEFT JOIN products p
            ON p.id = l.product_id

        LEFT JOIN brands br
            ON br.id = p.brand_id

        LEFT JOIN families fm
            ON fm.id = p.family_id

        LEFT JOIN categories ct
            ON ct.id = fm.category_id

        LEFT JOIN stores s
            ON s.id = l.store_id

        LEFT JOIN vendors v
            ON v.id = s.vendor_id

        WHERE l.id = $1

        LIMIT 1
    `, [listingId]);

        return rows[0] ?? null;
    }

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
                    WHEN p.family_id = $2::UUID THEN 0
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
               AND c.id = $1::UUID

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
}

module.exports = MainModel;