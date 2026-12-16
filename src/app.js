import express from 'express';
import { readFileSync } from 'node:fs';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { logger } from './middlewares/logger.js';
import { rotaNaoEncontrada, erroGlobal } from './middlewares/erros.js';
import rotas from './routes/index.js';

const app = express();
app.set('trust proxy', 1);
const openapi = parse(
  readFileSync(new URL('../docs/openapi.yaml', import.meta.url), 'utf8'),
);
app.use(express.json());
app.use(logger);
app.get('/saude', (req, res) => res.status(200).json({ status: 'ok' }));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
app.use(rotas);
app.use(rotaNaoEncontrada);
app.use(erroGlobal);

export default app;