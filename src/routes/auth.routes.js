import { Router } from 'express';
import { registro, login } from '../controllers/authController.js';
import { registroSchema, loginSchema } from '../schemas/authSchema.js';
import { validar } from '../schemas/validar.js';

const router = Router();

router.post('/registro', validar(registroSchema), registro);
router.post('/login', validar(loginSchema), login);

export default router;