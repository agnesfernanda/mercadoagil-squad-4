import {
  COMISSOES_POR_CATEGORIA,
  TRIBUTOS_POR_CATEGORIA,
} from '../config/regras.js';

import { arredondarDinheiro, formatarReais } from '../utils/dinheiro.js';

import { sucesso, falha } from '../utils/extra.js';
import { Cliente } from './Cliente.js';
import { CupomDesconto } from './CupomDesconto.js';
import { Produto } from './Produto.js';
import { Vendedor } from './Vendedor.js';

import {
  ErroCalculoPedido,
  centavosDosItens,
  subtotalDe,
  validarCupons,
  calcularDescontos,
  calcularFrete,
} from '../services/pedidoService.js';

export class Pedido {
  #id;
  #cliente;
  // Cada item guarda o preço do momento em que entrou no pedido
  #itens = [];
  #cupons = [];
  #status = 'aberto';
  // Congelado na confirmação: mudanças futuras de preço ou cupom não alteram o pedido
  #calculoFinal = null;
  #itensFinanceiros = null;
  #confirmadoEm = null;

  constructor(id, cliente) {
    this.#id = id;
    this.#cliente = cliente;
  }

  get id() {
    return this.#id;
  }

  get status() {
    return this.#status;
  }

  get cliente() {
    return this.#cliente;
  }

  // Cópias: quem recebe a lista não consegue alterar o pedido por fora
  get itens() {
    return this.#itens.map((item) => ({ ...item }));
  }

  get cupons() {
    return [...this.#cupons];
  }

  exportarEstado() {
    return {
      id: this.#id,
      cliente: this.#cliente.dadosPersistidos(),
      status: this.#status,
      confirmadoEm: this.#confirmadoEm?.toISOString() ?? null,
      calculoFinal: this.#calculoFinal,
      itensFinanceiros: this.#itensFinanceiros,
      itens: this.#itens.map((item) => ({
        produtoId: item.produto.id,
        produto: {
          id: item.produto.id,
          nome: item.produto.nome,
          preco: item.produto.preco,
          categoria: item.produto.categoria,
          vendedor: {
            nomeLoja: item.produto.vendedor.nomeLoja,
            cnpj: item.produto.vendedor.cnpj,
            email: item.produto.vendedor.email,
          },
        },
        quantidade: item.quantidade,
        precoUnitario: item.precoUnitario,
      })),
      cupons: this.#cupons.map((cupom) => ({
        codigo: cupom.codigo,
        tipo: cupom.tipo,
        valor: cupom.valor,
        validade: cupom.validade.toISOString(),
        valorMinimo: cupom.valorMinimo,
        cumulativo: cupom.cumulativo,
      })),
    };
  }

  static restaurarEstado(estado, dependencias) {
    const encerrado = estado.status !== 'aberto';
    const cliente =
      (!encerrado && dependencias.buscarCliente(estado.cliente.cpf)) ||
      new Cliente(estado.cliente);
    const pedido = new Pedido(estado.id, cliente);

    pedido.#status = estado.status;
    pedido.#confirmadoEm = estado.confirmadoEm
      ? new Date(estado.confirmadoEm)
      : null;
    pedido.#calculoFinal = estado.calculoFinal;
    pedido.#itensFinanceiros = estado.itensFinanceiros;
    pedido.#itens = estado.itens.map((item) => {
      const produtoId = item.produtoId ?? item.produto.id;
      const vendedor =
        (!encerrado &&
          dependencias.buscarVendedor(item.produto.vendedor.cnpj)) ||
        new Vendedor(item.produto.vendedor);
      const produto =
        (!encerrado && dependencias.buscarProduto(produtoId)) ||
        new Produto({ ...item.produto, vendedor });

      return {
        produto,
        quantidade: item.quantidade,
        precoUnitario: item.precoUnitario,
      };
    });
    pedido.#cupons = estado.cupons.map(
      (dados) =>
        (!encerrado && dependencias.buscarCupom(dados.codigo)) ||
        new CupomDesconto(dados),
    );

    return pedido;
  }

  #congelarDados() {
    const dadosCliente = this.#cliente.dadosPersistidos
      ? this.#cliente.dadosPersistidos()
      : { ...this.#cliente };
    this.#cliente = new Cliente(dadosCliente);
    this.#itens = this.#itens.map((item) => {
      const { produto } = item;
      const vendedor = new Vendedor({
        nomeLoja: produto.vendedor.nomeLoja,
        cnpj: produto.vendedor.cnpj,
        email: produto.vendedor.email,
      });
      return {
        ...item,
        produto: new Produto({
          id: produto.id,
          nome: produto.nome,
          preco: produto.preco,
          categoria: produto.categoria,
          vendedor,
        }),
      };
    });
    this.#cupons = this.#cupons.map(
      (cupom) =>
        new CupomDesconto({
          codigo: cupom.codigo,
          tipo: cupom.tipo,
          valor: cupom.valor,
          validade: cupom.validade,
          valorMinimo: cupom.valorMinimo,
          cumulativo: cupom.cumulativo,
        }),
    );
  }

  contemProduto(produtoId) {
    return this.#itens.some(({ produto }) => produto.id === produtoId);
  }

  contemCupom(codigo) {
    return this.#cupons.some((cupom) => cupom.codigo === codigo);
  }

  adicionarItem(produto, quantidade) {
    const erroEdicao = this.#erroDeEdicao();
    if (erroEdicao) return falha([erroEdicao]);

    if (!Number.isInteger(quantidade) || quantidade <= 0) {
      return falha([
        'A quantidade precisa ser um número inteiro maior que zero.',
      ]);
    }

    const novosItens = this.contemProduto(produto.id)
      ? this.#itens.map((item) =>
          item.produto.id === produto.id
            ? { ...item, quantidade: item.quantidade + quantidade }
            : item,
        )
      : [...this.#itens, { produto, quantidade, precoUnitario: produto.preco }];

    return this.#trocarItens(novosItens);
  }

  removerItem(produtoId) {
    const erroEdicao = this.#erroDeEdicao();
    if (erroEdicao) return falha([erroEdicao]);

    if (!this.contemProduto(produtoId)) {
      return falha([`O produto ${produtoId} não está no pedido ${this.#id}.`]);
    }

    return this.#trocarItens(
      this.#itens.filter(({ produto }) => produto.id !== produtoId),
    );
  }

  aplicarCupom(cupom) {
    const erroEdicao = this.#erroDeEdicao();
    if (erroEdicao) return falha([erroEdicao]);

    const validacao = this.#validarCupons([...this.#cupons, cupom]);
    if (!validacao.ok) return validacao;

    this.#cupons = [...this.#cupons, cupom];
    return sucesso({ id: this.#id, cupons: this.#cupons.map((c) => c.codigo) });
  }

  resumo() {
    return this.#executarCalculo(() => this.#resumir());
  }

  #resumir() {
    const calculo = this.#calculoFinal ?? this.#calcular();

    return {
      id: this.#id,
      status: this.#status,
      cliente: this.#cliente.nome,
      itens: this.#itens.map((item, indice) => ({
        produto: item.produto.nome,
        quantidade: item.quantidade,
        valor:
          this.#itensFinanceiros?.[indice]?.valorBruto ?? subtotalDe([item]),
      })),
      cupons: this.#cupons.map((cupom) => cupom.codigo),
      ...calculo,
      // Só pedido confirmado gera repasse (rubrica)
      repasses:
        this.#status === 'confirmado'
          ? calculo.repasses.map(({ vendedor, bruto, comissao, repasse }) => ({
              vendedor,
              bruto,
              comissao,
              repasse,
            }))
          : [],
    };
  }

  dadosFinanceiros() {
    if (this.#status !== 'confirmado' || !this.#calculoFinal) return null;

    const { total, descontos, tributos, comissao, repasses } =
      this.#calculoFinal;

    return {
      total,
      descontos,
      tributos,
      comissao,
      confirmadoEm: new Date(this.#confirmadoEm),
      repasses: repasses.map((repasse) => ({ ...repasse })),
      itens: this.#itensFinanceiros.map((item) => ({ ...item })),
    };
  }

  confirmar(estoque) {
    if (this.#status !== 'aberto') {
      return falha([`O pedido ${this.#id} já está ${this.#status}.`]);
    }

    if (this.#itens.length === 0) {
      return falha(['Não é possível confirmar um pedido vazio.']);
    }

    // Cupons são conferidos de novo: podem ter vencido depois de aplicados
    const validacao = this.#validarCupons(this.#cupons);
    if (!validacao.ok) return validacao;

    const calculo = this.#executarCalculo(() => ({
      final: this.#calcular(),
      itensFinanceiros: this.#itens.map((item) => ({
        produtoId: item.produto.id,
        produto: item.produto.nome,
        categoria: item.produto.categoria,
        vendedor: item.produto.vendedor.nomeLoja,
        vendedorCnpj: item.produto.vendedor.cnpj,
        quantidade: item.quantidade,
        valorBruto: subtotalDe([item]),
      })),
    }));
    if (!calculo.ok) return calculo;
    // Tudo ou nada: o Estoque confere todos os itens antes de dar baixa
    const baixa = estoque.baixar(this.#itens);
    if (!baixa.ok) return baixa;

    this.#status = 'confirmado';
    this.#calculoFinal = calculo.dados.final;
    this.#confirmadoEm = new Date();
    this.#itensFinanceiros = calculo.dados.itensFinanceiros;
    this.#congelarDados();

    return sucesso({
      id: this.#id,
      status: this.#status,
      total: this.#calculoFinal.total,
    });
  }

  cancelar(estoque) {
    if (this.#status === 'cancelado') {
      return falha([`O pedido ${this.#id} já está cancelado.`]);
    }

    // Só devolve ao estoque se a baixa já tinha acontecido
    if (this.#status === 'confirmado') {
      estoque.devolver(this.#itens);
    }

    this.#status = 'cancelado';
    this.#congelarDados();
    return sucesso({ id: this.#id, status: this.#status });
  }

  // Só aceita mudanças enquanto o pedido estiver aberto
  #erroDeEdicao() {
    return this.#status === 'aberto'
      ? null
      : `O pedido ${this.#id} está ${this.#status} e não aceita alterações.`;
  }

  // Troca os itens só se os cupons aplicados continuam atingindo o subtotal mínimo
  #trocarItens(novosItens) {
    const calculo = this.#executarCalculo(() => subtotalDe(novosItens));
    if (!calculo.ok) return calculo;
    const subtotal = calculo.dados;

    const erros = this.#cupons
      .filter((cupom) => !cupom.atingeMinimo(subtotal))
      .map(
        (cupom) =>
          `O cupom ${cupom.codigo} exige subtotal mínimo de ${formatarReais(cupom.valorMinimo)}. Ajuste os itens ou retire o cupom.`,
      );
    if (erros.length > 0) return falha(erros);

    this.#itens = novosItens;
    return sucesso({ id: this.#id, totalItens: this.#itens.length });
  }

  // Regras de cupom: limite, repetição, cumulatividade, validade e valor mínimo
  #validarCupons(lista, itens = this.#itens) {
    const resultado = this.#executarCalculo(() => validarCupons(lista, itens));
    if (!resultado.ok) return resultado;
    return resultado.dados.length > 0 ? falha(resultado.dados) : resultado;
  }

  #executarCalculo(calcular) {
    try {
      return sucesso(calcular());
    } catch (erro) {
      if (!(erro instanceof ErroCalculoPedido)) throw erro;
      return falha([erro.message]);
    }
  }

  #calcular() {
    const subtotal = subtotalDe(this.#itens);
    const unidades = this.#itens.reduce(
      (soma, { quantidade }) => soma + quantidade,
      0,
    );

    // Calcula o frete do pedido
    const { descontos, valorComDescontos } = calcularDescontos(
      subtotal,
      this.#cupons,
    );

    // 4) Frete: um só por pedido, grátis com cupom de frete ou a partir de R$ 300,00
    const frete = calcularFrete(
      valorComDescontos,
      this.#cupons,
      this.#cliente.regiaoEntrega,
      unidades,
    );

    const total = arredondarDinheiro(Math.max(0, valorComDescontos + frete));

    const tributos =
      centavosDosItens(this.#itens, ({ produto }) =>
        Math.round(TRIBUTOS_POR_CATEGORIA[produto.categoria] * 100),
      ) / 100;

    const porVendedor = Object.groupBy(
      this.#itens,
      ({ produto }) => produto.vendedor.cnpj,
    );
    const porVendedorEmCentavos = Object.entries(porVendedor).map(
      ([vendedorCnpj, itens]) => ({
        vendedor: itens[0].produto.vendedor.nomeLoja,
        vendedorCnpj,
        bruto: centavosDosItens(itens),
        comissao: centavosDosItens(itens, ({ produto }) =>
          Math.round(COMISSOES_POR_CATEGORIA[produto.categoria] * 100),
        ),
      }),
    );
    const comissao =
      porVendedorEmCentavos.reduce(
        (total, linha) => total + linha.comissao,
        0,
      ) / 100;
    const repasses = porVendedorEmCentavos.map((linha) => ({
      vendedor: linha.vendedor,
      vendedorCnpj: linha.vendedorCnpj,
      bruto: linha.bruto / 100,
      comissao: linha.comissao / 100,
      repasse: (linha.bruto - linha.comissao) / 100,
    }));

    return { subtotal, descontos, frete, tributos, total, comissao, repasses };
  }

  removerCupom(codigo) {
    const erroEdicao = this.#erroDeEdicao();
    if (erroEdicao) return falha([erroEdicao]);

    const codigoLimpo = String(codigo ?? '')
      .trim()
      .toUpperCase();
    const cupons = this.#cupons.filter((cupom) => cupom.codigo !== codigoLimpo);
    if (cupons.length === this.#cupons.length) {
      return falha([
        `O cupom ${codigoLimpo || 'informado'} não está no pedido ${this.#id}.`,
      ]);
    }

    this.#cupons = cupons;
    return sucesso({
      id: this.#id,
      cupons: cupons.map((cupom) => cupom.codigo),
    });
  }
}
