import express from 'express';
import { logger } from './middlewares/logger.js';
import { rotaNaoEncontrada, erroGlobal } from './middlewares/erros.js';
import rotas from './routes/index.js';

const app = express();
app.use(express.json());
app.use(logger);
app.get('/saude', (req, res) => res.status(200).json({ status: 'ok' }));
app.use(rotas);
app.use(rotaNaoEncontrada);
app.use(erroGlobal);

export default app;