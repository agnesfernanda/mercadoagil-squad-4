import { Router } from 'express';
import pedidosRouter from './pedidos.routes.js';

const router = Router();
router.use('/pedidos', pedidosRouter);
// produtos, cupons, auth e relatórios entram aqui depois

export default router;