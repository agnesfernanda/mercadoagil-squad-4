import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { sequelize } from '../config/db.js';
import { Usuario, Cliente, Vendedor } from '../models/sequelize/index.js';

const SALT_ROUNDS = 10;

function limparDigitos(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

function criarErro(status, mensagem) {
  const err = new Error(mensagem);
  err.status = status;
  return err;
}

function gerarTokenJWT(usuario) {
  const segredo = process.env.JWT_SECRET;
  if (!segredo) {
    throw criarErro(500, 'Configuração JWT_SECRET ausente no ambiente');
  }

  return jwt.sign(
    {
      id: usuario.id,
      email: usuario.email,
      papel: usuario.papel,
    },
    segredo,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    }
  );
}

export async function registrarUsuario(dados) {
  if (dados.papel === 'admin') {
    throw criarErro(403, 'Não é permitido criar utilizador admin pelo registo público');
  }

  const emailNormalizado = dados.email.trim().toLowerCase();

  const existente = await Usuario.scope(null).findOne({
    where: { email: emailNormalizado },
    attributes: ['id'],
  });

  if (existente) {
    throw criarErro(409, 'Já existe um utilizador registado com este e-mail');
  }

  const senhaHash = await bcrypt.hash(dados.senha, SALT_ROUNDS);

  const resultado = await sequelize.transaction(async (t) => {
    const novoUsuario = await Usuario.create(
      {
        email: emailNormalizado,
        senha: senhaHash,
        papel: dados.papel,
      },
      { transaction: t }
    );

    if (dados.papel === 'cliente') {
      const cpfLimpo = limparDigitos(dados.cpf);
      const ufLimpa = dados.uf.trim().toUpperCase();

      const clienteExistente = await Cliente.unscoped().findOne({
        where: { cpf: cpfLimpo },
        attributes: ['id'],
        transaction: t,
      });

      if (clienteExistente) {
        throw criarErro(409, 'Já existe um cliente registado com este CPF');
      }

      const cliente = await Cliente.create(
        {
          usuario_id: novoUsuario.id,
          nome: dados.nome.trim(),
          cpf: cpfLimpo,
          uf: ufLimpa,
        },
        { transaction: t }
      );

      // Remove cpf explicitamente antes de montar a resposta
      const { cpf: _cpf, ...clienteSeguro } = cliente.get({ plain: true });

      return {
        id: novoUsuario.id,
        email: novoUsuario.email,
        papel: novoUsuario.papel,
        cliente: clienteSeguro,
      };
    }

    const cnpjLimpo = limparDigitos(dados.cnpj);

    const vendedorExistente = await Vendedor.findOne({
      where: { cnpj: cnpjLimpo },
      attributes: ['id'],
      transaction: t,
    });

    if (vendedorExistente) {
      throw criarErro(409, 'Já existe um vendedor registado com este CNPJ');
    }

    const vendedor = await Vendedor.create(
      {
        usuario_id: novoUsuario.id,
        nome_loja: dados.nome_loja.trim(),
        cnpj: cnpjLimpo,
      },
      { transaction: t }
    );

    return {
      id: novoUsuario.id,
      email: novoUsuario.email,
      papel: novoUsuario.papel,
      vendedor: vendedor.get({ plain: true }),
    };
  });

  return resultado;
}

export async function autenticarUsuario({ email, senha }) {
  const emailNormalizado = email.trim().toLowerCase();

  // Ignora defaultScope para incluir `senha` apenas durante a verificação no login
  const usuario = await Usuario.scope(null).findOne({
    where: { email: emailNormalizado },
    attributes: ['id', 'email', 'senha', 'papel'],
  });

  if (!usuario) {
    throw criarErro(401, 'E-mail ou palavra-passe inválidos');
  }

  const senhaValida = await bcrypt.compare(senha, usuario.senha);
  if (!senhaValida) {
    throw criarErro(401, 'E-mail ou palavra-passe inválidos');
  }

  const token = gerarTokenJWT(usuario);

  return {
    token,
    usuario: {
      id: usuario.id,
      email: usuario.email,
      papel: usuario.papel,
    },
  };
}