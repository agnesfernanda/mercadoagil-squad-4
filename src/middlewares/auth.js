import jwt from 'jsonwebtoken';

/**
 * Middleware de autenticação via Bearer Token JWT.
 * Retorna 401 caso o token esteja ausente, malformado, expirado ou inválido.
 */
export function autenticar(req, res, next) {
  const cabecalhoAuth = req.headers.authorization;

  if (!cabecalhoAuth || !cabecalhoAuth.startsWith('Bearer ')) {
    return res.status(401).json({
      erros: ['Token de autenticação não fornecido ou inválido'],
    });
  }

  const token = cabecalhoAuth.slice('Bearer '.length).trim();

  if (!token) {
    return res.status(401).json({
      erros: ['Token de autenticação não fornecido'],
    });
  }

  const segredo = process.env.JWT_SECRET;
  if (!segredo) {
    return next(new Error('Configuração JWT_SECRET ausente no ambiente'));
  }

  try {
    const payload = jwt.verify(token, segredo);
    req.usuario = {
      id: payload.id ?? payload.sub,
      email: payload.email,
      papel: payload.papel,
    };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        erros: ['Token de autenticação expirado'],
      });
    }
    return res.status(401).json({
      erros: ['Token de autenticação inválido'],
    });
  }
}

/**
 * Middleware de autorização por papel (RBAC).
 * Deve ser usado após `autenticar`. Retorna 403 se o papel não for permitido.
 */
export function autorizar(...papeisPermitidos) {
  return (req, res, next) => {
    if (!req.usuario || !req.usuario.papel) {
      return res.status(401).json({
        erros: ['Usuário não autenticado'],
      });
    }

    if (!papeisPermitidos.includes(req.usuario.papel)) {
      return res.status(403).json({
        erros: ['Acesso negado: permissão insuficiente para este recurso'],
      });
    }

    return next();
  };
}