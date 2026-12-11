import { Router } from 'express';
import pedidosRouter from './pedidos.routes.js';
import relatoriosRouter from './relatorios.routes.js';

const router = Router();
router.use('/pedidos', pedidosRouter);
router.use('/relatorios', relatoriosRouter);
// produtos, cupons, auth e relatórios entram aqui depois

export default router;
