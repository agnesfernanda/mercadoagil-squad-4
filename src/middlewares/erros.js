export class ErroHttp extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

export function rotaNaoEncontrada(req, res) {
  res.status(404).json({ erros: ['Rota não encontrada'] });
}

// eslint-disable-next-line no-unused-vars
export function erroGlobal(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erros: ['JSON inválido'] });
  }
  if (err instanceof ErroHttp) {
    return res.status(err.status).json({ erros: [err.message] });
  }
  console.error(err);
  res.status(500).json({ erros: ['Erro interno do servidor'] });
}