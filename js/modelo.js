// OficinaOS - modelo de domínio
// Cada classe corresponde a uma entidade do modelo conceitual da Entrega 01.
// Os comentários "USxx" indicam a história de usuário que o método implementa.

export const Perfil = Object.freeze({
  ATENDENTE: 'atendente',
  MECANICO: 'mecanico',
  PROPRIETARIO: 'proprietario',
});

export const StatusOS = Object.freeze({
  EM_DIAGNOSTICO: 'Em diagnóstico',
  AGUARDANDO_APROVACAO: 'Aguardando aprovação',
  ORCAMENTO_RECUSADO: 'Orçamento recusado',
  EM_EXECUCAO: 'Em execução',
  AGUARDANDO_PECA: 'Aguardando peça',
  PRONTO: 'Pronto',
  ENTREGUE: 'Entregue',
});

export const SituacaoItem = Object.freeze({
  PENDENTE: 'pendente',
  APROVADO: 'aprovado',
  RECUSADO: 'recusado',
});

// Transições que o mecânico pode fazer manualmente (UC10, extensão 2b)
const TRANSICOES_MECANICO = {
  [StatusOS.EM_EXECUCAO]: [StatusOS.AGUARDANDO_PECA, StatusOS.PRONTO],
  [StatusOS.AGUARDANDO_PECA]: [StatusOS.EM_EXECUCAO, StatusOS.PRONTO],
  [StatusOS.PRONTO]: [StatusOS.EM_EXECUCAO],
};

export class ErroDeNegocio extends Error {}

let contadorIds = Date.now();
export const novoId = () => (contadorIds++).toString(36);

const agora = () => new Date().toISOString();

// ---------------------------------------------------------------- Usuario
export class Usuario {
  constructor({ id = novoId(), nome, email, senha, perfil, telefone = '', ativo = true }) {
    Object.assign(this, { id, nome, email, senha, perfil, telefone, ativo });
  }

  // US01
  autenticar(email, senha) {
    return this.email.toLowerCase() === email.trim().toLowerCase() && this.senha === senha;
  }

  // US01 - restringe páginas e menus conforme o perfil
  podeAcessar(funcao) {
    const permissoes = {
      [Perfil.ATENDENTE]: ['ordens', 'nova-os', 'clientes', 'encerrar'],
      [Perfil.MECANICO]: ['minhas-os', 'diagnostico', 'status'],
      [Perfil.PROPRIETARIO]: ['painel', 'ordens', 'nova-os', 'clientes', 'encerrar', 'mecanicos', 'catalogo'],
    };
    return (permissoes[this.perfil] || []).includes(funcao);
  }

  // US03 - mecânico desativado mantém o histórico e não recebe novas OS
  desativar() {
    this.ativo = false;
  }
}

// ---------------------------------------------------------------- Cliente e Veiculo
export class Cliente {
  constructor({ id = novoId(), nome, cpf, telefone, email = '' }) {
    Object.assign(this, { id, nome, cpf, telefone, email });
  }

  // US02 - cliente precisa de nome, CPF e telefone
  validar() {
    this.nome = (this.nome || '').trim();
    this.cpf = (this.cpf || '').trim();
    this.telefone = (this.telefone || '').trim();
    if (!this.nome || !this.cpf || !this.telefone) {
      throw new ErroDeNegocio('Nome, CPF e telefone são obrigatórios.');
    }
    if (this.cpf.replace(/\D/g, '').length !== 11) throw new ErroDeNegocio('O CPF deve ter 11 dígitos.');
    const fone = this.telefone.replace(/\D/g, '').length;
    if (fone < 10 || fone > 11) throw new ErroDeNegocio('Informe o telefone com DDD (10 ou 11 dígitos).');
  }

  temContatoValido() {
    return Boolean(this.telefone || this.email);
  }
}

export class Veiculo {
  constructor({ id = novoId(), placa, marca, modelo, ano, cor = '', clienteId }) {
    Object.assign(this, { id, placa: Veiculo.normalizarPlaca(placa), marca, modelo, ano: Number(ano), cor, clienteId });
  }

  static normalizarPlaca(placa = '') {
    return placa.toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // US02 - aceita o padrão antigo (ABC1234) e o Mercosul (ABC1D23)
  static placaValida(placa) {
    return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(placa);
  }

  // US05 - quilometragem menor que a última registrada pede confirmação
  ultimaQuilometragem(ordens) {
    return ordens
      .filter((os) => os.veiculoId === this.id)
      .reduce((max, os) => Math.max(max, os.kmEntrada), 0);
  }

  descricao() {
    return `${this.marca} ${this.modelo} ${this.ano}`;
  }
}

// ---------------------------------------------------------------- Catálogo
export class Peca {
  constructor({ id = novoId(), codigo, descricao, preco, qtdEstoque = 0 }) {
    Object.assign(this, { id, codigo, descricao, preco: Number(preco), qtdEstoque: Number(qtdEstoque) });
  }

  // US04 - novo preço vale apenas para orçamentos futuros
  alterarPreco(novoPreco) {
    if (!(Number(novoPreco) >= 0.01)) throw new ErroDeNegocio('O preço deve ser de pelo menos R$ 0,01.');
    this.preco = Number(novoPreco);
  }
}

export class Servico {
  constructor({ id = novoId(), descricao, precoPadrao, tempoEstimado = '' }) {
    Object.assign(this, { id, descricao, precoPadrao: Number(precoPadrao), tempoEstimado });
  }

  // US04
  alterarPreco(novoPreco) {
    if (!(Number(novoPreco) >= 0.01)) throw new ErroDeNegocio('O preço deve ser de pelo menos R$ 0,01.');
    this.precoPadrao = Number(novoPreco);
  }
}

// ---------------------------------------------------------------- Itens, histórico, pagamento e notificação
export class ItemOS {
  constructor({ id = novoId(), tipo, descricao, quantidade, valorUnitario, situacao = SituacaoItem.PENDENTE, pecaId = null, servicoId = null }) {
    if (!(Number(quantidade) > 0)) throw new ErroDeNegocio('A quantidade deve ser maior que zero.');
    if (!Number.isInteger(Number(quantidade))) throw new ErroDeNegocio('A quantidade deve ser um número inteiro.');
    Object.assign(this, { id, tipo, descricao, quantidade: Number(quantidade), valorUnitario: Number(valorUnitario), situacao, pecaId, servicoId });
  }

  // US07
  subtotal() {
    return this.quantidade * this.valorUnitario;
  }

  // US09
  aprovar() {
    this.situacao = SituacaoItem.APROVADO;
  }

  // US09
  recusar() {
    this.situacao = SituacaoItem.RECUSADO;
  }
}

export class HistoricoStatus {
  constructor({ id = novoId(), status, dataHora = agora(), observacao = '', usuarioId = null }) {
    Object.assign(this, { id, status, dataHora, observacao, usuarioId });
  }
}

export class Pagamento {
  constructor({ id = novoId(), forma, valor, data = agora() }) {
    if (!(Number(valor) > 0)) throw new ErroDeNegocio('Informe um valor recebido maior que zero.');
    Object.assign(this, { id, forma, valor: Number(valor), data });
  }
}

export class Notificacao {
  constructor({ id = novoId(), canal, mensagem, enviadaEm = agora(), sucesso = true }) {
    Object.assign(this, { id, canal, mensagem, enviadaEm, sucesso });
  }
}

// ---------------------------------------------------------------- Ordem de Serviço
export class OrdemServico {
  constructor(dados) {
    const {
      id = novoId(), numero, dataAbertura = agora(), kmEntrada, queixa, diagnostico = '',
      status = StatusOS.EM_DIAGNOSTICO, codigoAcesso = null, dataPrevisao = null,
      dataEncerramento = null, linkEnviadoEm = null, decisaoEm = null,
      veiculoId, atendenteId, mecanicoId,
      itens = [], historico = [], pagamentos = [], notificacoes = [],
    } = dados;
    Object.assign(this, {
      id, numero, dataAbertura, kmEntrada: Number(kmEntrada), queixa, diagnostico, status,
      codigoAcesso, dataPrevisao, dataEncerramento, linkEnviadoEm, decisaoEm,
      veiculoId, atendenteId, mecanicoId,
    });
    this.itens = itens.map((i) => (i instanceof ItemOS ? i : new ItemOS(i)));
    this.historico = historico.map((h) => (h instanceof HistoricoStatus ? h : new HistoricoStatus(h)));
    this.pagamentos = pagamentos.map((p) => (p instanceof Pagamento ? p : new Pagamento(p)));
    this.notificacoes = notificacoes.map((n) => (n instanceof Notificacao ? n : new Notificacao(n)));
    if (this.historico.length === 0) {
      this.historico.push(new HistoricoStatus({ status: this.status, dataHora: this.dataAbertura, usuarioId: atendenteId, observacao: 'OS aberta' }));
    }
  }

  estaEncerrada() {
    return this.status === StatusOS.ENTREGUE;
  }

  // US07
  registrarDiagnostico(texto) {
    this.exigirStatus(StatusOS.EM_DIAGNOSTICO, 'O diagnóstico só pode ser alterado durante o diagnóstico.');
    if (!texto || !texto.trim()) throw new ErroDeNegocio('Escreva o diagnóstico.');
    this.diagnostico = texto.trim();
  }

  // US07
  adicionarItem(item) {
    this.exigirStatus(StatusOS.EM_DIAGNOSTICO, 'Itens só podem ser lançados durante o diagnóstico.');
    this.itens.push(item);
    return item;
  }

  // US07
  removerItem(itemId) {
    this.exigirStatus(StatusOS.EM_DIAGNOSTICO, 'Itens só podem ser removidos durante o diagnóstico.');
    this.itens = this.itens.filter((i) => i.id !== itemId);
  }

  // US07 - total do orçamento (todos os itens)
  calcularTotal() {
    return this.itens.reduce((soma, i) => soma + i.subtotal(), 0);
  }

  // US09 - total considerando só os itens aprovados
  totalAprovado() {
    return this.itens
      .filter((i) => i.situacao === SituacaoItem.APROVADO)
      .reduce((soma, i) => soma + i.subtotal(), 0);
  }

  // US07 - conclui o orçamento e muda o status
  concluirOrcamento(usuario, dataPrevisao = null) {
    this.exigirStatus(StatusOS.EM_DIAGNOSTICO, 'O orçamento já foi concluído.');
    if (!this.diagnostico) throw new ErroDeNegocio('Registre o diagnóstico antes de concluir.');
    if (this.itens.length === 0) throw new ErroDeNegocio('O orçamento precisa ter pelo menos um item.');
    if (dataPrevisao) {
      const hoje = new Date().toISOString().slice(0, 10);
      if (dataPrevisao < hoje) throw new ErroDeNegocio('A previsão de entrega não pode ser no passado.');
      this.dataPrevisao = dataPrevisao;
    }
    this.mudarStatus(StatusOS.AGUARDANDO_APROVACAO, usuario?.id, 'Orçamento concluído');
  }

  // US08 - gera o código único do link (apenas uma vez; reenvio usa o mesmo)
  gerarCodigoAcesso() {
    if (!this.codigoAcesso) {
      const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      this.codigoAcesso = Array.from({ length: 8 }, () => alfabeto[Math.floor(Math.random() * alfabeto.length)]).join('');
    }
    return this.codigoAcesso;
  }

  // US08
  registrarEnvio() {
    this.linkEnviadoEm = agora();
  }

  // US09 - grava a decisão de cada item e recalcula o total
  registrarDecisao(decisoes, dataHora = agora()) {
    this.exigirStatus(StatusOS.AGUARDANDO_APROVACAO, 'Este orçamento já foi respondido.');
    const pendentes = this.itens.filter((i) => !(i.id in decisoes));
    if (pendentes.length > 0) throw new ErroDeNegocio('Decida todos os itens antes de confirmar.');
    this.itens.forEach((i) => (decisoes[i.id] ? i.aprovar() : i.recusar()));
    this.decisaoEm = dataHora;
    const algumAprovado = this.itens.some((i) => i.situacao === SituacaoItem.APROVADO);
    this.mudarStatus(
      algumAprovado ? StatusOS.EM_EXECUCAO : StatusOS.ORCAMENTO_RECUSADO,
      null,
      algumAprovado ? `Cliente aprovou ${this.itens.filter((i) => i.situacao === SituacaoItem.APROVADO).length} de ${this.itens.length} itens` : 'Cliente recusou todos os itens',
      dataHora,
    );
  }

  // US10 - mudança de status feita pelo mecânico, com validação da etapa
  atualizarStatus(novoStatus, usuario, observacao = '') {
    const permitidos = TRANSICOES_MECANICO[this.status] || [];
    if (!permitidos.includes(novoStatus)) {
      throw new ErroDeNegocio(`Não é possível passar de "${this.status}" para "${novoStatus}".`);
    }
    this.mudarStatus(novoStatus, usuario?.id, observacao);
  }

  statusPermitidos() {
    return TRANSICOES_MECANICO[this.status] || [];
  }

  // US10 - toda mudança de status entra no histórico
  mudarStatus(novoStatus, usuarioId, observacao = '', dataHora = agora()) {
    this.status = novoStatus;
    this.historico.push(new HistoricoStatus({ status: novoStatus, usuarioId, observacao, dataHora }));
  }

  // US11 - linha do tempo de status, em ordem cronológica
  linhaDoTempo() {
    return [...this.historico].sort((x, y) => x.dataHora.localeCompare(y.dataHora));
  }

  // UC16 - confere a placa informada pelo cliente
  validarPlaca(placaInformada, veiculo) {
    return Veiculo.normalizarPlaca(placaInformada) === veiculo.placa;
  }

  // US12
  adicionarNotificacao(notificacao) {
    this.notificacoes.push(notificacao);
  }

  // US13 - não encerra com itens pendentes de aprovação
  podeEncerrar() {
    return this.status === StatusOS.PRONTO && !this.itens.some((i) => i.situacao === SituacaoItem.PENDENTE);
  }

  // US13
  registrarPagamento(pagamento) {
    if (this.status !== StatusOS.PRONTO) throw new ErroDeNegocio('Só é possível receber pagamento de OS com status "Pronto".');
    if (pagamento.valor > this.saldoDevedor() + 0.001) {
      throw new ErroDeNegocio(`O valor é maior que o saldo a receber (${this.saldoDevedor().toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`);
    }
    this.pagamentos.push(pagamento);
    return this.saldoDevedor();
  }

  // US13
  totalPago() {
    return this.pagamentos.reduce((soma, p) => soma + p.valor, 0);
  }

  saldoDevedor() {
    return Math.max(0, Math.round((this.totalAprovado() - this.totalPago()) * 100) / 100);
  }

  // US13 - pagamento parcial mantém a OS aberta
  encerrar(usuario, dataHora = agora()) {
    if (!this.podeEncerrar()) throw new ErroDeNegocio('A OS precisa estar "Pronto" e sem itens pendentes.');
    if (this.saldoDevedor() > 0) throw new ErroDeNegocio('Ainda há saldo a receber. Registre o restante do pagamento.');
    this.dataEncerramento = dataHora;
    this.mudarStatus(StatusOS.ENTREGUE, usuario?.id, 'Veículo entregue ao cliente', dataHora);
  }

  exigirStatus(status, mensagem) {
    if (this.status !== status) throw new ErroDeNegocio(mensagem);
  }
}
