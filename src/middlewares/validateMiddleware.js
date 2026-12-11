import { pt } from 'zod/locales';

const idioma = pt();

export const validateMiddleware = (schema, origem = 'body') => {
  if (!['body', 'params'].includes(origem)) {
    throw new Error('Origem de validação inválida. Use body ou params.');
  }

  return (req, res, next) => {
    const resultado = schema.safeParse(req[origem], {
      error: idioma.localeError,
    });

    if (!resultado.success) {
      const erros = resultado.error.issues.map((issue) => {
        const campo = issue.path.join('.');

        return campo ? `${campo}: ${issue.message}` : issue.message;
      });

      return res.status(400).json({ erros });
    }

    req[origem] = resultado.data;

    return next();
  };
};
