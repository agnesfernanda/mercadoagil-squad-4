import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import express from 'express';
import { validateMiddleware } from '../src/middlewares/validateMiddleware.js';

const criarContexto = (dados = {}) => {
  const req = {
    body: {},
    params: {},
    ...dados,
  };

  const res = {
    statusCode: null,
    resposta: null,

    status(codigo) {
      this.statusCode = codigo;
      return this;
    },

    json(dados) {
      this.resposta = dados;
      return this;
    },
  };

  let nextChamado = false;

  const next = () => {
    nextChamado = true;
  };

  return {
    req,
    res,
    next,
    foiNextChamado: () => nextChamado,
  };
};

const schemaBody = z.object({
  nome: z
    .string({ error: 'Informe um nome válido.' })
    .trim()
    .min(2, 'O nome precisa ter pelo menos 2 caracteres.'),

  preco: z
    .number({ error: 'Informe um preço válido.' })
    .positive('O preço deve ser maior que zero.'),
});

const schemaParams = z.object({
  id: z.coerce
    .number({ error: 'O ID precisa ser um número.' })
    .int('O ID precisa ser inteiro.')
    .positive('O ID precisa ser maior que zero.'),
});

describe('Middleware de validação Zod', () => {
  it('deve aceitar um body válido', () => {
    const contexto = criarContexto({
      body: { nome: 'Notebook', preco: 1500 },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.foiNextChamado(), true);
    assert.equal(contexto.res.statusCode, null);
  });

  it('deve retornar HTTP 400 para um body inválido', () => {
    const contexto = criarContexto({
      body: { nome: 'A', preco: -10 },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.res.statusCode, 400);
    assert.equal(contexto.foiNextChamado(), false);
  });

  it('deve retornar mensagens específicas por campo', () => {
    const contexto = criarContexto({
      body: { nome: 'A', preco: -10 },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.deepEqual(contexto.res.resposta, {
      erros: [
        'nome: O nome precisa ter pelo menos 2 caracteres.',
        'preco: O preço deve ser maior que zero.',
      ],
    });
  });

  it('deve disponibilizar os dados normalizados', () => {
    const contexto = criarContexto({
      body: { nome: '  Notebook  ', preco: 1500 },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.req.body.nome, 'Notebook');
    assert.equal(contexto.foiNextChamado(), true);
  });

  it('deve validar e converter parâmetros válidos', () => {
    const contexto = criarContexto({
      params: { id: '15' },
    });

    validateMiddleware(schemaParams, 'params')(
      contexto.req,
      contexto.res,
      contexto.next,
    );

    assert.equal(contexto.req.params.id, 15);
    assert.equal(contexto.foiNextChamado(), true);
  });

  it('deve rejeitar parâmetros inválidos', () => {
    const contexto = criarContexto({
      params: { id: 'abc' },
    });

    validateMiddleware(schemaParams, 'params')(
      contexto.req,
      contexto.res,
      contexto.next,
    );

    assert.equal(contexto.res.statusCode, 400);
    assert.equal(contexto.foiNextChamado(), false);

    assert.deepEqual(contexto.res.resposta, {
      erros: ['id: O ID precisa ser um número.'],
    });
  });

  it('deve rejeitar um campo obrigatório ausente', () => {
    const contexto = criarContexto({
      body: { preco: 1500 },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.res.statusCode, 400);

    assert.deepEqual(contexto.res.resposta, {
      erros: ['nome: Informe um nome válido.'],
    });

    assert.equal(contexto.foiNextChamado(), false);
  });

  it('deve rejeitar tipos de dados incorretos', () => {
    const contexto = criarContexto({
      body: { nome: 'Notebook', preco: 'abc' },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.res.statusCode, 400);

    assert.deepEqual(contexto.res.resposta, {
      erros: ['preco: Informe um preço válido.'],
    });
  });

  it('deve rejeitar uma origem de validação inválida', () => {
    assert.throws(
      () => validateMiddleware(schemaBody, 'invalido'),
      /Origem de validação inválida/,
    );
  });

  it('deve remover campos não previstos pelo schema', () => {
    const contexto = criarContexto({
      body: {
        nome: 'Notebook',
        preco: 1500,
        campoExtra: 'Não permitido no resultado',
      },
    });

    validateMiddleware(schemaBody)(contexto.req, contexto.res, contexto.next);

    assert.deepEqual(contexto.req.body, {
      nome: 'Notebook',
      preco: 1500,
    });

    assert.equal(contexto.foiNextChamado(), true);
  });
});

describe('Mensagens de validação em português', () => {
  it('deve traduzir mensagens padrão do Zod', () => {
    const schema = z.object({
      nome: z.string(),
    });

    const contexto = criarContexto({
      body: { nome: 123 },
    });

    validateMiddleware(schema)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.res.statusCode, 400);
    assert.equal(contexto.foiNextChamado(), false);

    const mensagem = contexto.res.resposta.erros[0];

    assert.match(mensagem, /^nome:/);
    assert.match(mensagem, /inválid/i);
    assert.doesNotMatch(mensagem, /Invalid input|expected/i);
  });

  it('deve preservar mensagens personalizadas do schema', () => {
    const schema = z.object({
      nome: z.string({
        error: 'Informe o nome do produto.',
      }),
    });

    const contexto = criarContexto({
      body: {},
    });

    validateMiddleware(schema)(contexto.req, contexto.res, contexto.next);

    assert.equal(contexto.res.statusCode, 400);

    assert.deepEqual(contexto.res.resposta, {
      erros: ['nome: Informe o nome do produto.'],
    });

    assert.equal(contexto.foiNextChamado(), false);
  });
});

describe('Integração HTTP do middleware Zod', () => {
  const executarComServidor = async (executar) => {
    const app = express();

    app.use(express.json());

    app.post('/teste', validateMiddleware(schemaBody), (req, res) => {
      res.status(201).json(req.body);
    });

    app.get(
      '/teste/:id',
      validateMiddleware(schemaParams, 'params'),
      (req, res) => {
        res.status(200).json(req.params);
      },
    );

    const servidor = await new Promise((resolve, reject) => {
      const instancia = app.listen(0, '127.0.0.1', () => {
        resolve(instancia);
      });

      instancia.once('error', reject);
    });

    try {
      const { port } = servidor.address();

      await executar(`http://127.0.0.1:${port}`);
    } finally {
      await new Promise((resolve, reject) => {
        servidor.close((erro) => {
          if (erro) return reject(erro);

          resolve();
        });
      });
    }
  };

  it('deve aceitar um body válido em uma requisição HTTP', async () => {
    await executarComServidor(async (url) => {
      const resposta = await fetch(`${url}/teste`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nome: '  Notebook  ',
          preco: 1500,
        }),
      });

      assert.equal(resposta.status, 201);

      assert.deepEqual(await resposta.json(), {
        nome: 'Notebook',
        preco: 1500,
      });
    });
  });

  it('deve retornar HTTP 400 para um body inválido', async () => {
    await executarComServidor(async (url) => {
      const resposta = await fetch(`${url}/teste`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          nome: 'A',
          preco: -10,
        }),
      });

      assert.equal(resposta.status, 400);

      assert.deepEqual(await resposta.json(), {
        erros: [
          'nome: O nome precisa ter pelo menos 2 caracteres.',
          'preco: O preço deve ser maior que zero.',
        ],
      });
    });
  });

  it('deve disponibilizar parâmetros convertidos no controller', async () => {
    await executarComServidor(async (url) => {
      const resposta = await fetch(`${url}/teste/15`);

      assert.equal(resposta.status, 200);

      assert.deepEqual(await resposta.json(), {
        id: 15,
      });
    });
  });

  it('deve retornar HTTP 400 para parâmetros inválidos', async () => {
    await executarComServidor(async (url) => {
      const resposta = await fetch(`${url}/teste/abc`);

      assert.equal(resposta.status, 400);

      assert.deepEqual(await resposta.json(), {
        erros: ['id: O ID precisa ser um número.'],
      });
    });
  });
});
