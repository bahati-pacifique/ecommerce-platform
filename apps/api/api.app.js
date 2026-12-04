const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');

const apiRoutes = require('./routes/api.routes');

const errorMiddleware = require('../../middlewares/error.middleware');
const notFoundMiddleware = require('../../middlewares/notFound.middleware');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../../views'));

app.use('/', apiRoutes);

app.use(errorMiddleware);
app.use(notFoundMiddleware);

app.use(cookieParser());

module.exports = app;