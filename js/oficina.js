// OficinaOS - fachada com os casos de uso (camada de serviço)
import {
  Usuario, Cliente, Veiculo, Peca, Servico, ItemOS, OrdemServico, Pagamento, Notificacao,
  Perfil, StatusOS, SituacaoItem, ErroDeNegocio,
} from './modelo.js';

const MAX_TENTATIVAS = 5;
const BLOQUEIO_MS = 15 * 60 * 1000;
const DOIS_DIAS_MS = 2 * 24 * 60 * 60 * 1000;

export class Oficina {
  constructor(dados = {}) {
    this.usuarios = (dados.usuarios || []).map((u) => new Usuario(u));
    this.clientes = (dados.clientes || []).map((c) => new Cliente(c));
    this.veiculos = (dados.veiculos || []).map((v) => new Veiculo(v));
    this.pecas = (dados.pecas || []).map((p) => new Peca(p));
    this.servicos = (dados.servicos || []).map((s) => new Servico(s));
    this.ordens = (dados.ordens || []).map((o) => new OrdemServico(o));
    this.proximoNumero = dados.proximoNumero || 1;
    this.tentativasAcesso = dados.tentativasAcesso || {};
  }

  // ------------------------------------------------------------ US01
  autenticar(email, senha) {
    const usuario = this.usuarios.find((u) => u.autenticar(email, senha));
    if (!usuario) throw new ErroDeNegocio('E-mail ou senha incorretos.');
    if (!usuario.ativo) throw new ErroDeNegocio('Usuário inativo. Procure o proprietário da oficina.');
    return usuario;
  }

  // ------------------------------------------------------------ US02
  cadastrarCliente(dados) {
    const cliente = this.validarNovoCliente(dados);
    this.clientes.push(cliente);
    return cliente;
  }

  validarNovoCliente(dados) {
    const cliente = new Cliente(dados);
    cliente.validar();
    if (this.buscarClientePorCpf(cliente.cpf)) throw new ErroDeNegocio('Já existe um cliente com este CPF.');
    return cliente;
  }

  // US02 - valida cliente e veículo antes de gravar qualquer um dos dois
  cadastrarClienteComVeiculo(dadosCliente, dadosVeiculo) {
    const cliente = this.validarNovoCliente(dadosCliente);
    const veiculo = this.validarNovoVeiculo(cliente.id, dadosVeiculo);
    this.clientes.push(cliente);
    this.veiculos.push(veiculo);
    return { cliente, veiculo };
  }

  // US02
  cadastrarVeiculo(clienteId, dados) {
    this.buscar(this.clientes, clienteId);
    const veiculo = this.validarNovoVeiculo(clienteId, dados);
    this.veiculos.push(veiculo);
    return veiculo;
  }

  validarNovoVeiculo(clienteId, dados) {
    const veiculo = new Veiculo({ ...dados, modelo: (dados.modelo || '').trim(), marca: (dados.marca || '').trim(), clienteId });
    if (!veiculo.placa || !veiculo.modelo) throw new ErroDeNegocio('Placa e modelo são obrigatórios.');
    if (!Veiculo.placaValida(veiculo.placa)) throw new ErroDeNegocio('Placa inválida. Use o formato ABC1234 ou ABC1D23.');
    if (this.veiculos.some((v) => v.placa === veiculo.placa)) throw new ErroDeNegocio('Esta placa já está cadastrada.');
    return veiculo;
  }

  buscarClientePorCpf(cpf) {
    const limpo = String(cpf).replace(/\D/g, '');
    return this.clientes.find((c) => c.cpf.replace(/\D/g, '') === limpo);
  }

  // US02 - busca por nome, CPF ou placa
  buscarClientes(termo) {
    const t = termo.trim().toLowerCase();
    if (!t) return this.clientes;
    const placa = Veiculo.normalizarPlaca(termo);
    // só compara com o CPF quando o termo não tem letras (senão é nome ou placa)
    const digitos = /[a-z]/i.test(t) ? '' : t.replace(/\D/g, '');
    return this.clientes.filter((c) =>
      c.nome.toLowerCase().includes(t) ||
      (digitos.length >= 3 && c.cpf.replace(/\D/g, '').includes(digitos)) ||
      (placa.length >= 3 && /[A-Z]/.test(placa) && this.veiculosDoCliente(c.id).some((v) => v.placa.includes(placa))));
  }

  veiculosDoCliente(clienteId) {
    return this.veiculos.filter((v) => v.clienteId === clienteId);
  }

  // ------------------------------------------------------------ US03
  cadastrarMecanico({ nome, email, telefone }) {
    nome = nome?.trim(); email = email?.trim();
    if (!nome || !email) throw new ErroDeNegocio('Nome e e-mail são obrigatórios.');
    if (this.usuarios.some((u) => u.email.toLowerCase() === email.toLowerCase())) throw new ErroDeNegocio('Este e-mail já está em uso.');
    const senhaProvisoria = Math.random().toString(36).slice(2, 8);
    const mecanico = new Usuario({ nome, email, telefone, senha: senhaProvisoria, perfil: Perfil.MECANICO });
    this.usuarios.push(mecanico);
    return { mecanico, senhaProvisoria };
  }

  // US03
  desativarMecanico(id) {
    const emAndamento = this.listarOSDoMecanico(id).length;
    if (emAndamento > 0) throw new ErroDeNegocio(`Este mecânico tem ${emAndamento} OS em andamento. Conclua-as antes de desativar.`);
    this.buscar(this.usuarios, id).desativar();
  }

  mecanicosAtivos() {
    return this.usuarios.filter((u) => u.perfil === Perfil.MECANICO && u.ativo);
  }

  // ------------------------------------------------------------ US04
  cadastrarPeca(dados) {
    const codigo = (dados.codigo || '').trim().toUpperCase();
    const descricao = (dados.descricao || '').trim();
    if (!codigo || !descricao) throw new ErroDeNegocio('Código e descrição são obrigatórios.');
    if (!(Number(dados.preco) >= 0.01)) throw new ErroDeNegocio('O preço deve ser de pelo menos R$ 0,01.');
    if (this.pecas.some((p) => p.codigo.trim().toUpperCase() === codigo)) throw new ErroDeNegocio('Já existe uma peça com este código.');
    const peca = new Peca({ ...dados, codigo, descricao });
    this.pecas.push(peca);
    return peca;
  }

  // US04
  cadastrarServico(dados) {
    const descricao = (dados.descricao || '').trim();
    if (!descricao) throw new ErroDeNegocio('A descrição é obrigatória.');
    if (!(Number(dados.precoPadrao) >= 0.01)) throw new ErroDeNegocio('O preço deve ser de pelo menos R$ 0,01.');
    if (this.servicos.some((s) => s.descricao.trim().toLowerCase() === descricao.toLowerCase())) throw new ErroDeNegocio('Já existe um serviço com esta descrição.');
    const servico = new Servico({ ...dados, descricao });
    this.servicos.push(servico);
    return servico;
  }

  // ------------------------------------------------------------ US05
  abrirOS({ veiculoId, kmEntrada, queixa, mecanicoId }, atendente) {
    const veiculo = this.buscar(this.veiculos, veiculoId);
    const aberta = this.osEmAbertoDoVeiculo(veiculoId);
    if (aberta) throw new ErroDeNegocio(`O veículo já tem a OS ${aberta.numero} em aberto.`);
    if (!queixa?.trim()) throw new ErroDeNegocio('Descreva a queixa do cliente.');
    const mecanico = this.buscar(this.usuarios, mecanicoId);
    if (!mecanico.ativo) throw new ErroDeNegocio('Este mecânico está inativo.');
    const os = new OrdemServico({
      numero: this.gerarNumeroOS(), kmEntrada, queixa: queixa.trim(),
      veiculoId: veiculo.id, atendenteId: atendente.id, mecanicoId,
    });
    this.ordens.push(os);
    return os;
  }

  // US05 - número automático
  gerarNumeroOS() {
    const ano = new Date().getFullYear();
    return `${ano}-${String(this.proximoNumero++).padStart(4, '0')}`;
  }

  osEmAbertoDoVeiculo(veiculoId) {
    return this.ordens.find((o) => o.veiculoId === veiculoId && !o.estaEncerrada() && o.status !== StatusOS.ORCAMENTO_RECUSADO);
  }

  // ------------------------------------------------------------ US06
  listarOSDoMecanico(mecanicoId, status = '') {
    return this.ordens
      .filter((o) => o.mecanicoId === mecanicoId && !o.estaEncerrada() && o.status !== StatusOS.ORCAMENTO_RECUSADO)
      .filter((o) => !status || o.status === status)
      .sort((a, b) => a.dataAbertura.localeCompare(b.dataAbertura));
  }

  listarOS(status = '') {
    return this.ordens
      .filter((o) => !status || o.status === status)
      .sort((a, b) => b.dataAbertura.localeCompare(a.dataAbertura));
  }

  // ------------------------------------------------------------ US07
  lancarItem(osId, { origem, catalogoId, descricao, valor, quantidade }) {
    const os = this.buscar(this.ordens, osId);
    let item;
    if (origem === 'peca') {
      const peca = this.buscar(this.pecas, catalogoId);
      item = new ItemOS({ tipo: 'peça', descricao: peca.descricao, quantidade, valorUnitario: peca.preco, pecaId: peca.id });
    } else if (origem === 'servico') {
      const servico = this.buscar(this.servicos, catalogoId);
      item = new ItemOS({ tipo: 'serviço', descricao: servico.descricao, quantidade, valorUnitario: servico.precoPadrao, servicoId: servico.id });
    } else {
      if (!descricao?.trim() || !(Number(valor) > 0)) throw new ErroDeNegocio('Informe descrição e valor do item manual.');
      item = new ItemOS({ tipo: 'manual', descricao: descricao.trim(), quantidade, valorUnitario: valor });
    }
    return os.adicionarItem(item);
  }

  // ------------------------------------------------------------ US08
  enviarOrcamento(osId, baseUrl) {
    const os = this.buscar(this.ordens, osId);
    if (os.status !== StatusOS.AGUARDANDO_APROVACAO && !os.codigoAcesso) {
      throw new ErroDeNegocio('O orçamento ainda não foi concluído pelo mecânico.');
    }
    const codigo = os.gerarCodigoAcesso();
    os.registrarEnvio();
    const cliente = this.clienteDaOS(os);
    const link = `${baseUrl}#/c/${codigo}`;
    const veiculo = this.buscar(this.veiculos, os.veiculoId);
    const mensagem = `Olá, ${cliente.nome.split(' ')[0]}! O orçamento do seu ${veiculo.modelo} (${veiculo.placa}) está pronto. Aprove ou recuse cada item aqui: ${link}`;
    return { link, mensagem, telefone: cliente.telefone, contatoValido: cliente.temContatoValido() };
  }

  // ------------------------------------------------------------ UC16 (US09, US11, US14)
  validarAcessoCliente(codigo, placa, instante = Date.now()) {
    const os = this.ordens.find((o) => o.codigoAcesso === codigo);
    if (!os) throw new ErroDeNegocio('Link inválido. Procure a oficina.');
    const controle = this.tentativasAcesso[codigo] || { falhas: 0, bloqueadoAte: 0 };
    if (controle.bloqueadoAte > instante) {
      const minutos = Math.ceil((controle.bloqueadoAte - instante) / 60000);
      throw new ErroDeNegocio(`Muitas tentativas. Tente de novo em ${minutos} min.`);
    }
    const veiculo = this.buscar(this.veiculos, os.veiculoId);
    if (!os.validarPlaca(placa, veiculo)) {
      controle.falhas += 1;
      if (controle.falhas >= MAX_TENTATIVAS) {
        controle.bloqueadoAte = instante + BLOQUEIO_MS;
        controle.falhas = 0;
        this.tentativasAcesso[codigo] = controle;
        throw new ErroDeNegocio('A placa não confere. Acesso bloqueado por 15 minutos.');
      }
      this.tentativasAcesso[codigo] = controle;
      throw new ErroDeNegocio(`A placa não confere com este link. Restam ${MAX_TENTATIVAS - controle.falhas} tentativas.`);
    }
    delete this.tentativasAcesso[codigo];
    return os;
  }

  // ------------------------------------------------------------ US09
  responderOrcamento(codigo, decisoes) {
    const os = this.ordens.find((o) => o.codigoAcesso === codigo);
    if (!os) throw new ErroDeNegocio('Link inválido.');
    os.registrarDecisao(decisoes);
    return os;
  }

  // ------------------------------------------------------------ US10 + US12
  atualizarStatus(osId, novoStatus, usuario, observacao) {
    const os = this.buscar(this.ordens, osId);
    if (usuario.perfil === Perfil.MECANICO && os.mecanicoId !== usuario.id) {
      throw new ErroDeNegocio('Esta OS não está atribuída a você.');
    }
    os.atualizarStatus(novoStatus, usuario, observacao);
    if (novoStatus === StatusOS.PRONTO) return this.notificarCliente(os);
    return null;
  }

  // US12 - aviso automático (no MVP o envio é simulado)
  notificarCliente(os) {
    const cliente = this.clienteDaOS(os);
    const veiculo = this.buscar(this.veiculos, os.veiculoId);
    const mensagem = `Seu ${veiculo.modelo} (${veiculo.placa}) está pronto para retirada. OS ${os.numero}. Valor aprovado: ${formatarMoeda(os.totalAprovado())}.`;
    const notificacao = new Notificacao({
      canal: cliente.telefone ? 'WhatsApp' : 'e-mail',
      mensagem,
      sucesso: cliente.temContatoValido(),
    });
    os.adicionarNotificacao(notificacao);
    return notificacao;
  }

  // ------------------------------------------------------------ US13
  registrarPagamento(osId, { forma, valor }) {
    const os = this.buscar(this.ordens, osId);
    if (!os.podeEncerrar()) throw new ErroDeNegocio('A OS precisa estar "Pronto" e sem itens pendentes de aprovação.');
    return os.registrarPagamento(new Pagamento({ forma, valor }));
  }

  // US13
  encerrarOS(osId, usuario) {
    const os = this.buscar(this.ordens, osId);
    os.encerrar(usuario);
    return os;
  }

  // ------------------------------------------------------------ US14
  historicoDoVeiculo(veiculoId) {
    return this.ordens
      .filter((o) => o.veiculoId === veiculoId && o.estaEncerrada())
      .sort((a, b) => b.dataEncerramento.localeCompare(a.dataEncerramento));
  }

  // ------------------------------------------------------------ US15
  gerarPainel(ano, mes, instante = Date.now()) {
    const porStatus = Object.values(StatusOS).map((status) => ({
      status, quantidade: this.ordens.filter((o) => o.status === status).length,
    }));
    const aguardandoMais2Dias = this.ordens.filter((o) => {
      if (o.status !== StatusOS.AGUARDANDO_APROVACAO) return false;
      const desde = o.linkEnviadoEm || o.historico.at(-1).dataHora;
      return instante - new Date(desde).getTime() > DOIS_DIAS_MS;
    });
    const encerradasNoMes = this.ordens.filter((o) => {
      if (!o.dataEncerramento) return false;
      const d = new Date(o.dataEncerramento);
      return d.getFullYear() === ano && d.getMonth() === mes;
    });
    const faturamento = encerradasNoMes.reduce((soma, o) => soma + o.totalPago(), 0);
    const emAberto = this.ordens.filter((o) => !o.estaEncerrada() && o.status !== StatusOS.ORCAMENTO_RECUSADO).length;
    return { porStatus, aguardandoMais2Dias, encerradasNoMes, faturamento, emAberto };
  }

  // ------------------------------------------------------------ apoio
  clienteDaOS(os) {
    const veiculo = this.buscar(this.veiculos, os.veiculoId);
    return this.buscar(this.clientes, veiculo.clienteId);
  }

  buscar(colecao, id) {
    const item = colecao.find((x) => x.id === id);
    if (!item) throw new ErroDeNegocio('Registro não encontrado.');
    return item;
  }
}

export function formatarMoeda(valor) {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export { Perfil, StatusOS, SituacaoItem, ErroDeNegocio };
