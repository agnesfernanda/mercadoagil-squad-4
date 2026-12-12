import { Router } from 'express';
import { registro, login } from '../controllers/authController.js';
import { registroSchema, loginSchema } from '../schemas/authSchema.js';
import { validar } from '../schemas/validar.js';
import { rateLimitAuth } from '../middlewares/rateLimit.js';

const router = Router();

router.post('/registro', rateLimitAuth, validar(registroSchema), registro);
router.post('/login', rateLimitAuth, validar(loginSchema), login);

export default router;