import { registrarUsuario, autenticarUsuario } from '../services/authService.js';

export async function registro(req, res, next) {
  try {
    const dadosEntrada = req.validated?.body ?? req.body;
    const usuarioCriado = await registrarUsuario(dadosEntrada);
    return res.status(201).json(usuarioCriado);
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const dadosEntrada = req.validated?.body ?? req.body;
    const resultadoLogin = await autenticarUsuario(dadosEntrada);
    return res.status(200).json(resultadoLogin);
  } catch (err) {
    return next(err);
  }
}