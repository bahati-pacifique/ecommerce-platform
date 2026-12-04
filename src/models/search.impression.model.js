const db = require('../configs/db');

class SearchImpressionModel {
  /**
   * Bulk inserts validated search impression rows using PostgreSQL UNNEST.
   */
  static async bulkInsert(rows, client = db) {
    if (!rows.length) return [];

    const searchIds = [];
    const userIds = [];
    const visitorHashes = [];
    const productIds = [];
    const listingIds = [];
    const storeIds = [];
    const searchQueries = [];
    const positions = [];
    const sources = [];

    for (const row of rows) {
      searchIds.push(row.searchId);
      userIds.push(row.userId);
      visitorHashes.push(row.visitorHash);
      productIds.push(row.productId);
      listingIds.push(row.listingId);
      storeIds.push(row.storeId);
      searchQueries.push(row.searchQuery);
      positions.push(row.position);
      sources.push(row.source);
    }

    const query = `
      INSERT INTO search_impressions (
        search_id,
        user_id,
        visitor_hash,
        product_id,
        listing_id,
        store_id,
        search_query,
        position,
        source
      )
      SELECT * FROM UNNEST(
        $1::uuid[],
        $2::uuid[],
        $3::varchar[],
        $4::uuid[],
        $5::uuid[],
        $6::uuid[],
        $7::text[],
        $8::int[],
        $9::varchar[]
      )
      RETURNING id, position, product_id, listing_id, store_id;
    `;

    const values = [
      searchIds,
      userIds,
      visitorHashes,
      productIds,
      listingIds,
      storeIds,
      searchQueries,
      positions,
      sources,
    ];

    const { rows: inserted } = await client.query(query, values);
    return inserted;
  }

  /**
   * Marks an impression as clicked (idempotent: only sets clicked_at on the first click).
   */
  static async markClicked(
    { impressionId, searchId, productId, listingId, storeId },
    client = db
  ) {
    if (impressionId) {
      const query = `
        UPDATE search_impressions
        SET clicked = TRUE,
            clicked_at = COALESCE(clicked_at, NOW())
        WHERE id = $1
          AND clicked = FALSE
        RETURNING id, search_id, clicked_at;
      `;
      const { rows } = await client.query(query, [impressionId]);
      return rows[0] || null;
    }

    const query = `
      UPDATE search_impressions
      SET clicked = TRUE,
          clicked_at = COALESCE(clicked_at, NOW())
      WHERE search_id = $1
        AND clicked = FALSE
        AND (
          ($2::uuid IS NOT NULL AND product_id = $2::uuid) OR
          ($3::uuid IS NOT NULL AND listing_id = $3::uuid) OR
          ($4::uuid IS NOT NULL AND store_id = $4::uuid)
        )
      RETURNING id, search_id, clicked_at;
    `;

    const { rows } = await client.query(query, [
      searchId,
      productId ?? null,
      listingId ?? null,
      storeId ?? null,
    ]);
    return rows[0] || null;
  }
}

module.exports = SearchImpressionModel;