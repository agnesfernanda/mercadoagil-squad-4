import {
  obterFaturamento,
  obterFaturamentoPorCategoria,
  obterRepasse,
  obterTopProdutos,
} from '../services/relatoriosService.js';

export async function faturamento(req, res, next) {
  try {
    const dados = await obterFaturamento();
    return res.status(200).json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function porCategoria(req, res, next) {
  try {
    const dados = await obterFaturamentoPorCategoria();
    return res.status(200).json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function repasse(req, res, next) {
  try {
    const dados = await obterRepasse({
      usuarioId: req.usuario.id,
      papel: req.usuario.papel,
    });
    return res.status(200).json(dados);
  } catch (err) {
    return next(err);
  }
}

export async function topProdutos(req, res, next) {
  try {
    const dados = await obterTopProdutos();
    return res.status(200).json(dados);
  } catch (err) {
    return next(err);
  }
}