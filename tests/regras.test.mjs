// Testes das regras de negócio. Rode com: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Oficina } from '../js/oficina.js';
import { Perfil, StatusOS, SituacaoItem, ErroDeNegocio } from '../js/modelo.js';

function oficinaBase() {
  const o = new Oficina({
    usuarios: [
      { id: 'a', nome: 'Ana', email: 'ana@x.com', senha: '1', perfil: Perfil.ATENDENTE },
      { id: 'm', nome: 'João', email: 'joao@x.com', senha: '1', perfil: Perfil.MECANICO },
    ],
    pecas: [{ id: 'p1', codigo: 'P1', descricao: 'Pastilha', preco: 100 }],
    servicos: [{ id: 's1', descricao: 'Mão de obra', precoPadrao: 50 }],
  });
  const c = o.cadastrarCliente({ nome: 'Cli', cpf: '111.111.111-11', telefone: '(34) 99999-0000' });
  const v = o.cadastrarVeiculo(c.id, { placa: 'abc-1d23', marca: 'Fiat', modelo: 'Uno', ano: 2010 });
  const atendente = o.usuarios[0];
  const mecanico = o.usuarios[1];
  const os = o.abrirOS({ veiculoId: v.id, kmEntrada: 1000, queixa: 'Freio', mecanicoId: 'm' }, atendente);
  return { o, v, os, atendente, mecanico };
}

function comOrcamento() {
  const ctx = oficinaBase();
  ctx.os.registrarDiagnostico('Pastilha gasta');
  ctx.o.lancarItem(ctx.os.id, { origem: 'peca', catalogoId: 'p1', quantidade: 2 });
  ctx.o.lancarItem(ctx.os.id, { origem: 'servico', catalogoId: 's1', quantidade: 1 });
  ctx.os.concluirOrcamento(ctx.mecanico);
  const { link } = ctx.o.enviarOrcamento(ctx.os.id, 'http://x/');
  ctx.codigo = link.split('/c/')[1];
  return ctx;
}

test('US01: login recusa senha errada e usuário inativo', () => {
  const { o } = oficinaBase();
  assert.throws(() => o.autenticar('ana@x.com', 'errada'), ErroDeNegocio);
  o.usuarios[1].desativar();
  assert.throws(() => o.autenticar('joao@x.com', '1'), /inativo/);
});

test('US02: não cadastra placa repetida e busca cliente pela placa', () => {
  const { o } = oficinaBase();
  assert.throws(() => o.cadastrarVeiculo(o.clientes[0].id, { placa: 'ABC1D23', marca: 'x', modelo: 'y', ano: 2000 }), /placa/);
  assert.equal(o.buscarClientes('abc1d23').length, 1);
});

test('US05: número automático e bloqueio de segunda OS aberta para o mesmo veículo', () => {
  const { o, v, os, atendente } = oficinaBase();
  assert.match(os.numero, /^\d{4}-0001$/);
  assert.equal(os.status, StatusOS.EM_DIAGNOSTICO);
  assert.throws(() => o.abrirOS({ veiculoId: v.id, kmEntrada: 1, queixa: 'x', mecanicoId: 'm' }, atendente), /em aberto/);
});

test('US07: orçamento sem itens não pode ser concluído; total soma os subtotais', () => {
  const { o, os, mecanico } = oficinaBase();
  os.registrarDiagnostico('teste');
  assert.throws(() => os.concluirOrcamento(mecanico), /pelo menos um item/);
  o.lancarItem(os.id, { origem: 'peca', catalogoId: 'p1', quantidade: 2 });
  assert.equal(os.calcularTotal(), 200);
});

test('US08: reenviar usa o mesmo código de acesso', () => {
  const ctx = comOrcamento();
  const segundo = ctx.o.enviarOrcamento(ctx.os.id, 'http://x/');
  assert.ok(segundo.link.endsWith(ctx.codigo));
});

test('UC16: placa errada 5 vezes bloqueia o link por 15 minutos', () => {
  const ctx = comOrcamento();
  for (let i = 0; i < 5; i++) assert.throws(() => ctx.o.validarAcessoCliente(ctx.codigo, 'ZZZ9999', 0), /não confere/);
  assert.throws(() => ctx.o.validarAcessoCliente(ctx.codigo, 'ABC1D23', 1000), /Muitas tentativas/);
  assert.ok(ctx.o.validarAcessoCliente(ctx.codigo, 'abc1d23', 16 * 60 * 1000));
});

test('US09: aprovação parcial recalcula o total e coloca a OS em execução', () => {
  const ctx = comOrcamento();
  const [peca, servico] = ctx.os.itens;
  ctx.o.responderOrcamento(ctx.codigo, { [peca.id]: true, [servico.id]: false });
  assert.equal(ctx.os.totalAprovado(), 200);
  assert.equal(ctx.os.status, StatusOS.EM_EXECUCAO);
  assert.equal(servico.situacao, SituacaoItem.RECUSADO);
  assert.throws(() => ctx.o.responderOrcamento(ctx.codigo, {}), /já foi respondido/);
});

test('US09: recusar tudo leva a "Orçamento recusado"', () => {
  const ctx = comOrcamento();
  const decisoes = Object.fromEntries(ctx.os.itens.map((i) => [i.id, false]));
  ctx.o.responderOrcamento(ctx.codigo, decisoes);
  assert.equal(ctx.os.status, StatusOS.ORCAMENTO_RECUSADO);
});

test('US10/US12: transição inválida é recusada e "Pronto" gera notificação', () => {
  const ctx = comOrcamento();
  assert.throws(() => ctx.o.atualizarStatus(ctx.os.id, StatusOS.PRONTO, ctx.mecanico), /Não é possível/);
  ctx.o.responderOrcamento(ctx.codigo, Object.fromEntries(ctx.os.itens.map((i) => [i.id, true])));
  const n = ctx.o.atualizarStatus(ctx.os.id, StatusOS.PRONTO, ctx.mecanico);
  assert.ok(n && ctx.os.notificacoes.length === 1);
  assert.equal(ctx.os.linhaDoTempo().at(-1).status, StatusOS.PRONTO);
});

test('US13: pagamento parcial mantém a OS aberta; pagamento completo permite encerrar', () => {
  const ctx = comOrcamento();
  ctx.o.responderOrcamento(ctx.codigo, Object.fromEntries(ctx.os.itens.map((i) => [i.id, true])));
  ctx.o.atualizarStatus(ctx.os.id, StatusOS.PRONTO, ctx.mecanico);
  assert.equal(ctx.o.registrarPagamento(ctx.os.id, { forma: 'Pix', valor: 100 }), 150);
  assert.throws(() => ctx.o.encerrarOS(ctx.os.id, ctx.atendente), /saldo/);
  ctx.o.registrarPagamento(ctx.os.id, { forma: 'Dinheiro', valor: 150 });
  ctx.o.encerrarOS(ctx.os.id, ctx.atendente);
  assert.equal(ctx.os.status, StatusOS.ENTREGUE);
  assert.equal(ctx.o.historicoDoVeiculo(ctx.v.id).length, 1);
});

test('US15: painel soma o faturamento do mês das OS encerradas', () => {
  const ctx = comOrcamento();
  ctx.o.responderOrcamento(ctx.codigo, Object.fromEntries(ctx.os.itens.map((i) => [i.id, true])));
  ctx.o.atualizarStatus(ctx.os.id, StatusOS.PRONTO, ctx.mecanico);
  ctx.o.registrarPagamento(ctx.os.id, { forma: 'Pix', valor: 250 });
  ctx.o.encerrarOS(ctx.os.id, ctx.atendente);
  const hoje = new Date();
  const painel = ctx.o.gerarPainel(hoje.getFullYear(), hoje.getMonth());
  assert.equal(painel.faturamento, 250);
  assert.equal(painel.encerradasNoMes.length, 1);
});

test('US07: quantidade fracionária, diagnóstico vazio e previsão no passado são recusados', () => {
  const { o, os, mecanico } = oficinaBase();
  assert.throws(() => o.lancarItem(os.id, { origem: 'peca', catalogoId: 'p1', quantidade: 1.5 }), /inteiro/);
  assert.throws(() => os.registrarDiagnostico('   '), /diagnóstico/);
  assert.throws(() => o.lancarItem(os.id, { origem: 'manual', descricao: '  ', valor: 10, quantidade: 1 }), /descrição/);
  os.registrarDiagnostico('ok');
  o.lancarItem(os.id, { origem: 'peca', catalogoId: 'p1', quantidade: 1 });
  assert.throws(() => os.concluirOrcamento(mecanico, '2020-01-01'), /passado/);
});

test('US06: OS com orçamento recusado sai da lista do mecânico', () => {
  const ctx = comOrcamento();
  ctx.o.responderOrcamento(ctx.codigo, Object.fromEntries(ctx.os.itens.map((i) => [i.id, false])));
  assert.equal(ctx.o.listarOSDoMecanico('m').length, 0);
});

test('US13: pagamento acima do saldo é recusado', () => {
  const ctx = comOrcamento();
  ctx.o.responderOrcamento(ctx.codigo, Object.fromEntries(ctx.os.itens.map((i) => [i.id, true])));
  ctx.o.atualizarStatus(ctx.os.id, StatusOS.PRONTO, ctx.mecanico);
  assert.throws(() => ctx.o.registrarPagamento(ctx.os.id, { forma: 'Pix', valor: 100000 }), /maior que o saldo/);
});

test('US02/US04: busca por placa não confunde com CPF; código de peça ignora maiúsculas e espaços', () => {
  const { o } = oficinaBase();
  const c2 = o.cadastrarCliente({ nome: 'Outro', cpf: '000.123.000-00', telefone: '34988887777' });
  o.cadastrarVeiculo(c2.id, { placa: 'XYZ9Z99', marca: 'a', modelo: 'b', ano: 2000 });
  assert.deepEqual(o.buscarClientes('ABC1D23').map((c) => c.nome), ['Cli']);
  assert.throws(() => o.cadastrarPeca({ codigo: ' p1 ', descricao: 'x', preco: 10 }), /código/);
  assert.throws(() => o.cadastrarServico({ descricao: 'mão de obra', precoPadrao: 10 }), /serviço/);
});

test('US02: cadastro com placa inválida ou repetida não deixa cliente sem veículo', () => {
  const { o } = oficinaBase();
  const antes = o.clientes.length;
  assert.throws(() => o.cadastrarClienteComVeiculo({ nome: 'Novo', cpf: '222.222.222-22', telefone: '34911112222' }, { placa: 'ABC1D23', marca: 'x', modelo: 'y', ano: 2000 }), /placa/);
  assert.throws(() => o.cadastrarClienteComVeiculo({ nome: 'Novo', cpf: '222.222.222-22', telefone: '34911112222' }, { placa: 'a', marca: 'x', modelo: 'y', ano: 2000 }), /inválida/);
  assert.equal(o.clientes.length, antes);
  const r = o.cadastrarClienteComVeiculo({ nome: 'Novo', cpf: '222.222.222-22', telefone: '34911112222' }, { placa: 'xyz-1234', marca: 'x', modelo: 'y', ano: 2000 });
  assert.equal(r.veiculo.placa, 'XYZ1234');
  assert.throws(() => o.cadastrarCliente({ nome: '   ', cpf: '333.333.333-33', telefone: '34911112222' }), /obrigatórios/);
  assert.throws(() => o.cadastrarCliente({ nome: 'X', cpf: 'abc', telefone: '34911112222' }), /11 dígitos/);
});
