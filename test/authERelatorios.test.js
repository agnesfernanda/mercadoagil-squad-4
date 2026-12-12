import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { autenticar, autorizar } from '../src/middlewares/auth.js';
import { rateLimitAuth } from '../src/middlewares/rateLimit.js';
import { registrarUsuario } from '../src/services/authService.js';

function criarRespostaMock() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(chave, valor) {
      this.headers[chave.toLowerCase()] = valor;
    },
    getHeader(chave) {
      return this.headers[chave.toLowerCase()];
    },
    status(codigo) {
      this.statusCode = codigo;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('Autenticação, permissões e segurança', () => {
  it('retorna 401 quando não há cabeçalho Authorization', () => {
    const req = { headers: {} };
    const res = criarRespostaMock();
    let proximoChamado = false;

    autenticar(req, res, () => {
      proximoChamado = true;
    });

    assert.equal(proximoChamado, false);
    assert.equal(res.statusCode, 401);
    assert.ok(Array.isArray(res.body.erros));
  });

  it('retorna 401 quando o token JWT está expirado', () => {
    process.env.JWT_SECRET = 'segredo-de-teste';
    const tokenExpirado = jwt.sign(
      { id: 1, email: 'teste@exemplo.com', papel: 'cliente' },
      process.env.JWT_SECRET,
      { expiresIn: '-10s' }
    );

    const req = { headers: { authorization: `Bearer ${tokenExpirado}` } };
    const res = criarRespostaMock();

    autenticar(req, res, () => {});

    assert.equal(res.statusCode, 401);
    assert.match(res.body.erros[0], /expirado/i);
  });

  it('retorna 403 quando o papel do utilizador não é permitido', () => {
    const req = { usuario: { id: 2, email: 'cli@exemplo.com', papel: 'cliente' } };
    const res = criarRespostaMock();
    let proximoChamado = false;

    const middlewareAdmin = autorizar('admin');
    middlewareAdmin(req, res, () => {
      proximoChamado = true;
    });

    assert.equal(proximoChamado, false);
    assert.equal(res.statusCode, 403);
  });

  it('bloqueia criação de admin no registo público com 403', async () => {
    await assert.rejects(
      () =>
        registrarUsuario({
          email: 'novo.admin@exemplo.com',
          senha: 'Password@123',
          papel: 'admin',
        }),
      (err) => err.status === 403
    );
  });

  it('aplica rate limit e retorna 429 após exceder o limite', async () => {
    const req = {
      ip: '127.0.0.1',
      headers: {},
      app: { get: () => false },
    };

    for (let i = 0; i < 10; i += 1) {
      const resOk = criarRespostaMock();
      await new Promise((resolve) => {
        rateLimitAuth(req, resOk, resolve);
      });
    }

    const resBloqueada = criarRespostaMock();
    let passou = false;
    await new Promise((resolve) => {
      rateLimitAuth(req, resBloqueada, () => {
        passou = true;
        resolve();
      });
      setTimeout(resolve, 20);
    });

    assert.equal(passou, false);
    assert.equal(resBloqueada.statusCode, 429);
    assert.ok(Array.isArray(resBloqueada.body.erros));
  });
});
