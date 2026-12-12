import rateLimit from 'express-rate-limit';

/**
 * Limita tentativas em rotas sensíveis de autenticação (registo e login)
 * para mitigar força bruta e devolver HTTP 429 no formato padrão do projeto.
 */
export const rateLimitAuth = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutos
  max: 10, // máximo de 10 tentativas por IP na janela
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      erros: ['Muitas tentativas de autenticação. Tente novamente mais tarde.'],
    });
  },
});