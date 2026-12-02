const { deepSearchProductsCatalog, searchProductByImage } = require('../../../src/services/product.service');

async function searchCatalogByKey(req, res) {
    try {
        const searchKey = req.query.key;
        const status = req.query.status;
        const limit = req.query.limit;
        const offset = req.query.offset;

        const result = await deepSearchProductsCatalog({ searchKey, limit, offset, status });

        return res.json(result);
    } catch (error) {
        console.error(`[searchCatalogByKey]`, error);
        res.status(500).json({
            message: 'Failed — Internal Error'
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