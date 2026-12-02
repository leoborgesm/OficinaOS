// OficinaOS - persistência (no MVP, os dados ficam no localStorage do navegador)
import { Oficina } from './oficina.js';
import { Perfil, StatusOS, SituacaoItem } from './modelo.js';

const CHAVE = 'oficinaos:v1';

export class Repositorio {
  constructor(armazenamento = Repositorio.armazenamentoSeguro()) {
    this.armazenamento = armazenamento;
  }

  carregar() {
    try {
      const bruto = this.armazenamento.getItem(CHAVE);
      if (bruto) {
        const dados = JSON.parse(bruto);
        if (Repositorio.formatoValido(dados)) return new Oficina(dados);
        console.warn('Dados salvos em formato inesperado, recriando demonstração.');
      }
    } catch (e) {
      console.warn('Dados salvos inválidos, recriando demonstração.', e);
    }
    const oficina = new Oficina(dadosDeDemonstracao());
    this.salvar(oficina);
    return oficina;
  }

  salvar(oficina) {
    try {
      this.armazenamento.setItem(CHAVE, JSON.stringify(oficina));
    } catch (e) {
      console.warn('Não foi possível salvar.', e);
    }
  }

  restaurarDemonstracao() {
    try { this.armazenamento.removeItem(CHAVE); } catch (e) { /* sem armazenamento */ }
    return this.carregar();
  }

  // confere a estrutura e as referências antes de usar os dados salvos
  static formatoValido(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return false;
    const listas = ['usuarios', 'clientes', 'veiculos', 'pecas', 'servicos', 'ordens'];
    if (!listas.every((k) => Array.isArray(d[k]))) return false;
    if (d.usuarios.length === 0) return false;
    const ids = (lista) => new Set(lista.map((x) => x && x.id));
    const clientes = ids(d.clientes), veiculos = ids(d.veiculos), usuarios = ids(d.usuarios);
    return d.veiculos.every((v) => clientes.has(v.clienteId)) &&
      d.ordens.every((o) => veiculos.has(o.veiculoId) && usuarios.has(o.mecanicoId) && Array.isArray(o.itens || []));
  }

  static armazenamentoSeguro() {
    try {
      const teste = '__t';
      window.localStorage.setItem(teste, teste);
      window.localStorage.removeItem(teste);
      return window.localStorage;
    } catch (e) {
      const memoria = new Map();
      return { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v), removeItem: (k) => memoria.delete(k) };
    }
  }
}

// ------------------------------------------------------------------ dados de exemplo
function dadosDeDemonstracao() {
  const agora = Date.now();
  const dia = 24 * 60 * 60 * 1000;
  const em = (dias, horas = 0) => new Date(agora - dias * dia - horas * 3600000).toISOString();

  const usuarios = [
    { id: 'u-ana', nome: 'Ana Souza', email: 'recepcao@oficinaos.com', senha: '1234', perfil: Perfil.ATENDENTE },
    { id: 'u-joao', nome: 'João Pereira', email: 'joao@oficinaos.com', senha: '1234', perfil: Perfil.MECANICO, telefone: '(34) 99111-2233' },
    { id: 'u-marcos', nome: 'Marcos Lima', email: 'marcos@oficinaos.com', senha: '1234', perfil: Perfil.MECANICO, telefone: '(34) 99222-3344' },
    { id: 'u-rafael', nome: 'Rafael Dias', email: 'rafael@oficinaos.com', senha: '1234', perfil: Perfil.MECANICO, ativo: false },
    { id: 'u-roberto', nome: 'Roberto Alves', email: 'dono@oficinaos.com', senha: '1234', perfil: Perfil.PROPRIETARIO },
  ];

  const clientes = [
    { id: 'c-1', nome: 'Mariana Costa', cpf: '123.456.789-00', telefone: '(34) 99876-5432', email: 'mariana@email.com' },
    { id: 'c-2', nome: 'Paulo Henrique Rocha', cpf: '987.654.321-00', telefone: '(34) 99765-1234', email: '' },
    { id: 'c-3', nome: 'Luciana Ferreira', cpf: '456.789.123-00', telefone: '(34) 99654-9876', email: 'luciana@email.com' },
    { id: 'c-4', nome: 'Carlos Eduardo Silva', cpf: '321.654.987-00', telefone: '(34) 99543-6789', email: '' },
  ];

  const veiculos = [
    { id: 'v-1', placa: 'QWE1A23', marca: 'Fiat', modelo: 'Argo', ano: 2020, cor: 'Branco', clienteId: 'c-1' },
    { id: 'v-2', placa: 'RTY4B56', marca: 'Chevrolet', modelo: 'Onix', ano: 2019, cor: 'Prata', clienteId: 'c-2' },
    { id: 'v-3', placa: 'HGF7C89', marca: 'Volkswagen', modelo: 'Gol', ano: 2016, cor: 'Preto', clienteId: 'c-3' },
    { id: 'v-4', placa: 'PLK2D34', marca: 'Hyundai', modelo: 'HB20', ano: 2021, cor: 'Vermelho', clienteId: 'c-4' },
    { id: 'v-5', placa: 'MNB5E67', marca: 'Toyota', modelo: 'Corolla', ano: 2018, cor: 'Cinza', clienteId: 'c-1' },
  ];

  const pecas = [
    { id: 'p-1', codigo: 'PF-001', descricao: 'Pastilha de freio dianteira (jogo)', preco: 180, qtdEstoque: 6 },
    { id: 'p-2', codigo: 'DF-002', descricao: 'Disco de freio dianteiro (par)', preco: 420, qtdEstoque: 2 },
    { id: 'p-3', codigo: 'OL-003', descricao: 'Óleo 5W30 sintético (litro)', preco: 52, qtdEstoque: 40 },
    { id: 'p-4', codigo: 'FO-004', descricao: 'Filtro de óleo', preco: 45, qtdEstoque: 15 },
    { id: 'p-5', codigo: 'VL-005', descricao: 'Vela de ignição', preco: 38, qtdEstoque: 24 },
    { id: 'p-6', codigo: 'AM-006', descricao: 'Amortecedor dianteiro', preco: 390, qtdEstoque: 4 },
    { id: 'p-7', codigo: 'CR-007', descricao: 'Correia dentada', preco: 160, qtdEstoque: 3 },
  ];

  const servicos = [
    { id: 's-1', descricao: 'Mão de obra - troca de freios', precoPadrao: 150, tempoEstimado: '1h30' },
    { id: 's-2', descricao: 'Troca de óleo e filtro', precoPadrao: 60, tempoEstimado: '40min' },
    { id: 's-3', descricao: 'Diagnóstico eletrônico (scanner)', precoPadrao: 120, tempoEstimado: '1h' },
    { id: 's-4', descricao: 'Alinhamento e balanceamento', precoPadrao: 130, tempoEstimado: '1h' },
    { id: 's-5', descricao: 'Mão de obra - suspensão', precoPadrao: 220, tempoEstimado: '2h' },
    { id: 's-6', descricao: 'Troca de correia dentada', precoPadrao: 280, tempoEstimado: '3h' },
  ];

  const item = (id, tipo, descricao, quantidade, valorUnitario, situacao, ref = {}) =>
    ({ id, tipo, descricao, quantidade, valorUnitario, situacao, ...ref });

  const ordens = [
    // Encerrada no mês passado (histórico do Argo)
    {
      id: 'os-1', numero: '2026-0001', dataAbertura: em(40), kmEntrada: 41200, queixa: 'Revisão dos 40 mil km',
      diagnostico: 'Óleo vencido, filtro saturado. Velas com desgaste normal.', status: StatusOS.ENTREGUE,
      codigoAcesso: 'ARGO4K2M', linkEnviadoEm: em(40, -3), decisaoEm: em(40, -5), dataEncerramento: em(38),
      veiculoId: 'v-1', atendenteId: 'u-ana', mecanicoId: 'u-joao',
      itens: [
        item('i-1', 'peça', 'Óleo 5W30 sintético (litro)', 4, 52, SituacaoItem.APROVADO, { pecaId: 'p-3' }),
        item('i-2', 'peça', 'Filtro de óleo', 1, 45, SituacaoItem.APROVADO, { pecaId: 'p-4' }),
        item('i-3', 'serviço', 'Troca de óleo e filtro', 1, 60, SituacaoItem.APROVADO, { servicoId: 's-2' }),
        item('i-4', 'peça', 'Vela de ignição', 4, 38, SituacaoItem.RECUSADO, { pecaId: 'p-5' }),
      ],
      historico: [
        { status: StatusOS.EM_DIAGNOSTICO, dataHora: em(40), usuarioId: 'u-ana', observacao: 'OS aberta' },
        { status: StatusOS.AGUARDANDO_APROVACAO, dataHora: em(40, -2), usuarioId: 'u-joao', observacao: 'Orçamento concluído' },
        { status: StatusOS.EM_EXECUCAO, dataHora: em(40, -5), observacao: 'Cliente aprovou 3 de 4 itens' },
        { status: StatusOS.PRONTO, dataHora: em(39), usuarioId: 'u-joao' },
        { status: StatusOS.ENTREGUE, dataHora: em(38), usuarioId: 'u-ana', observacao: 'Veículo entregue ao cliente' },
      ],
      pagamentos: [{ forma: 'Pix', valor: 313, data: em(38) }],
    },
    // Encerrada neste mês
    {
      id: 'os-2', numero: '2026-0002', dataAbertura: em(4), kmEntrada: 88300, queixa: 'Barulho na suspensão dianteira',
      diagnostico: 'Amortecedores dianteiros vazando.', status: StatusOS.ENTREGUE,
      codigoAcesso: 'GOL7HF89', linkEnviadoEm: em(4, -3), decisaoEm: em(3, 20), dataEncerramento: em(0, 2),
      veiculoId: 'v-3', atendenteId: 'u-ana', mecanicoId: 'u-marcos',
      itens: [
        item('i-5', 'peça', 'Amortecedor dianteiro', 2, 390, SituacaoItem.APROVADO, { pecaId: 'p-6' }),
        item('i-6', 'serviço', 'Mão de obra - suspensão', 1, 220, SituacaoItem.APROVADO, { servicoId: 's-5' }),
        item('i-7', 'serviço', 'Alinhamento e balanceamento', 1, 130, SituacaoItem.APROVADO, { servicoId: 's-4' }),
      ],
      historico: [
        { status: StatusOS.EM_DIAGNOSTICO, dataHora: em(4), usuarioId: 'u-ana', observacao: 'OS aberta' },
        { status: StatusOS.AGUARDANDO_APROVACAO, dataHora: em(4, -2), usuarioId: 'u-marcos', observacao: 'Orçamento concluído' },
        { status: StatusOS.EM_EXECUCAO, dataHora: em(3, 20), observacao: 'Cliente aprovou 3 de 3 itens' },
        { status: StatusOS.AGUARDANDO_PECA, dataHora: em(3, 16), usuarioId: 'u-marcos', observacao: 'Amortecedor chega amanhã' },
        { status: StatusOS.EM_EXECUCAO, dataHora: em(2), usuarioId: 'u-marcos' },
        { status: StatusOS.PRONTO, dataHora: em(0, 6), usuarioId: 'u-marcos' },
        { status: StatusOS.ENTREGUE, dataHora: em(0, 2), usuarioId: 'u-ana', observacao: 'Veículo entregue ao cliente' },
      ],
      pagamentos: [{ forma: 'Cartão de crédito', valor: 1130, data: em(0, 2) }],
    },
    // Aguardando aprovação há mais de 2 dias
    {
      id: 'os-3', numero: '2026-0003', dataAbertura: em(4), kmEntrada: 63750, queixa: 'Luz da injeção acesa',
      diagnostico: 'Falha de ignição no cilindro 2. Correia dentada no limite.', status: StatusOS.AGUARDANDO_APROVACAO,
      codigoAcesso: 'ONIX5RTY', linkEnviadoEm: em(3, 20),
      veiculoId: 'v-2', atendenteId: 'u-ana', mecanicoId: 'u-joao',
      itens: [
        item('i-8', 'serviço', 'Diagnóstico eletrônico (scanner)', 1, 120, SituacaoItem.PENDENTE, { servicoId: 's-3' }),
        item('i-9', 'peça', 'Vela de ignição', 4, 38, SituacaoItem.PENDENTE, { pecaId: 'p-5' }),
        item('i-10', 'peça', 'Correia dentada', 1, 160, SituacaoItem.PENDENTE, { pecaId: 'p-7' }),
        item('i-11', 'serviço', 'Troca de correia dentada', 1, 280, SituacaoItem.PENDENTE, { servicoId: 's-6' }),
      ],
      historico: [
        { status: StatusOS.EM_DIAGNOSTICO, dataHora: em(4), usuarioId: 'u-ana', observacao: 'OS aberta' },
        { status: StatusOS.AGUARDANDO_APROVACAO, dataHora: em(3, 22), usuarioId: 'u-joao', observacao: 'Orçamento concluído' },
      ],
    },
    // Em execução
    {
      id: 'os-4', numero: '2026-0004', dataAbertura: em(2), kmEntrada: 30420, queixa: 'Freio chiando e pedal baixo',
      diagnostico: 'Pastilhas no fim e discos riscados.', status: StatusOS.EM_EXECUCAO, dataPrevisao: new Date(agora + dia).toISOString().slice(0, 10),
      codigoAcesso: 'HB20PLK2', linkEnviadoEm: em(2, -2), decisaoEm: em(1, 20),
      veiculoId: 'v-4', atendenteId: 'u-ana', mecanicoId: 'u-marcos',
      itens: [
        item('i-12', 'peça', 'Pastilha de freio dianteira (jogo)', 1, 180, SituacaoItem.APROVADO, { pecaId: 'p-1' }),
        item('i-13', 'peça', 'Disco de freio dianteiro (par)', 1, 420, SituacaoItem.APROVADO, { pecaId: 'p-2' }),
        item('i-14', 'serviço', 'Mão de obra - troca de freios', 1, 150, SituacaoItem.APROVADO, { servicoId: 's-1' }),
        item('i-15', 'serviço', 'Alinhamento e balanceamento', 1, 130, SituacaoItem.RECUSADO, { servicoId: 's-4' }),
      ],
      historico: [
        { status: StatusOS.EM_DIAGNOSTICO, dataHora: em(2), usuarioId: 'u-ana', observacao: 'OS aberta' },
        { status: StatusOS.AGUARDANDO_APROVACAO, dataHora: em(2, -1), usuarioId: 'u-marcos', observacao: 'Orçamento concluído' },
        { status: StatusOS.EM_EXECUCAO, dataHora: em(1, 20), observacao: 'Cliente aprovou 3 de 4 itens' },
      ],
    },
  ];

  return { usuarios, clientes, veiculos, pecas, servicos, ordens, proximoNumero: 5, tentativasAcesso: {} };
}
