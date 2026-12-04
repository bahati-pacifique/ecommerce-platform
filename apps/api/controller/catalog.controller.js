const { deepSearchProductsCatalog, searchProductByImage } = require('../../../src/services/product.service');
const { attachRequestSearchQueries } = require('../../../util/helpers');
const { recordImpressions } = require('../../../src/services/search.impression.services');
const { clientHash } = require('../../../util/authTokens');

const crypto = require('crypto');

async function searchCatalogByKey(req, res) {
    try {
        const searchKey = req.query.key;
        const status = req.query.status;
        const limit = Number(req.query.limit) || 11;
        const offset = Number(req.query.offset) || 0;

        const result = await deepSearchProductsCatalog({ searchKey, limit, offset, status });

        attachRequestSearchQueries(searchKey, req, res);

        const visitorHash = clientHash(req, res);

        const products = Array.isArray(result?.data) ? result.data : [];

        const searchId = crypto.randomUUID();

        recordImpressions({
            searchId,
            userId: req.user?.id || req.user?.userId || req.user?.user_id || null,
            visitorHash,
            searchQuery: searchKey,
            source: 'search',
            offset,
            items: products.map((item) => ({
                productId: item.id,
            })),
        })
            .then(({ searchId, impressions }) => {
                //console.log(searchId, impressions)
            })
            .catch((error) => {
                console.error('Unable to save impression', error);
            });

        return res.json(result);
    } catch (error) {
        console.error('[searchCatalogByKey]', error);
        return res.status(500).json({
            message: 'Failed — Internal Error',
        });
    }
}

async function searchCatatlogByImage(req, res) {
    try {

        const file = req.files?.image;

        if (!file || Array.isArray(file)) {
            return res.status(400).json({
                success: false,
                message: 'Please upload an image using the image field'
            });
        }

        const requestedLimit = Number(req.body?.limit ?? 100);

        if (
            !Number.isInteger(requestedLimit) ||
            requestedLimit < 1
        ) {
            return res.status(400).json({
                success: false,
                message: 'Limit must be a positive integer'
            });
        }

        const limit = Math.min(requestedLimit, 100);

        const result =
            await searchProductByImage({
                file,
                limit
            });

        return res.status(200).json({
            success: true,
            message: 'Image search completed successfully',
            ...result
        });

    } catch (error) {
        console.error(
            '[searchCatatlogByImage]',
            error
        );

        if (
            error.message === 'Product search image is required' ||
            error.message === 'Only JPEG, PNG, and WebP images are supported'
        ) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: 'Failed to search products by image'
        });
    }
}

module.exports = {
    searchCatalogByKey,
    searchCatatlogByImage
}