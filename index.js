import { Router } from 'express';
import pedidosRouter from './pedidos.routes.js';
import authRouter from './auth.routes.js';

const router = Router();
router.use('/auth', authRouter);
router.use('/pedidos', pedidosRouter);
// produtos, cupons e relatórios entram aqui depois

export default router;