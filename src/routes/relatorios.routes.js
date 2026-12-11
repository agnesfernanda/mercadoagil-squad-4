import { Router } from 'express';
import {
  faturamento,
  porCategoria,
  repasse,
  topProdutos,
} from '../controllers/relatoriosController.js';
import { autenticar, autorizar } from '../middlewares/auth.js';

const router = Router();

router.get('/faturamento', autenticar, autorizar('admin'), faturamento);
router.get('/por-categoria', autenticar, autorizar('admin'), porCategoria);
router.get('/repasse', autenticar, autorizar('admin', 'vendedor'), repasse);
router.get('/top-produtos', autenticar, autorizar('admin'), topProdutos);

export default router;