import { z } from 'zod';

const apenasDigitos = (valor) => String(valor ?? '').replace(/\D/g, '');

export const registroSchema = z.object({
  body: z
    .object({
      email: z.string().trim().email('E-mail inválido'),
      senha: z
        .string()
        .min(6, 'A senha deve ter no mínimo 6 caracteres')
        .max(100, 'A senha deve ter no máximo 100 caracteres'),
      papel: z.enum(['cliente', 'vendedor'], {
        message: 'Papel deve ser cliente ou vendedor',
      }),
      nome: z.string().trim().min(2, 'Nome é obrigatório').max(150).optional(),
      cpf: z.string().trim().optional(),
      uf: z
        .string()
        .trim()
        .transform((val) => val.toUpperCase())
        .optional(),
      nome_loja: z.string().trim().min(2, 'Nome da loja é obrigatório').max(150).optional(),
      cnpj: z.string().trim().optional(),
    })
    .superRefine((dados, ctx) => {
      if (dados.papel === 'cliente') {
        if (!dados.nome || dados.nome.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['nome'],
            message: 'Nome é obrigatório para cadastro de cliente',
          });
        }
        const cpfLimpo = apenasDigitos(dados.cpf);
        if (cpfLimpo.length !== 11) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['cpf'],
            message: 'CPF deve conter 11 dígitos numéricos',
          });
        }
        if (!dados.uf || dados.uf.length !== 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['uf'],
            message: 'UF deve conter 2 letras (ex.: BA, SP)',
          });
        }
      }

      if (dados.papel === 'vendedor') {
        if (!dados.nome_loja || dados.nome_loja.length < 2) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['nome_loja'],
            message: 'Nome da loja é obrigatório para cadastro de vendedor',
          });
        }
        const cnpjLimpo = apenasDigitos(dados.cnpj);
        if (cnpjLimpo.length !== 14) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['cnpj'],
            message: 'CNPJ deve conter 14 dígitos numéricos',
          });
        }
      }
    }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('E-mail inválido'),
    senha: z.string().min(1, 'Senha é obrigatória'),
  }),
});
