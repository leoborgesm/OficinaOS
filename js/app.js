// OficinaOS - interface (telas e navegação)
import { Oficina, formatarMoeda, Perfil, StatusOS, SituacaoItem, ErroDeNegocio } from './oficina.js';
import { Repositorio } from './repositorio.js';

const repo = new Repositorio();
let oficina = repo.carregar();
const raiz = document.getElementById('app');
const acessosCliente = new Set(); // códigos já validados nesta aba (UC16)

// ------------------------------------------------------------------ utilitários
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const moeda = formatarMoeda;
const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—');
const data = (iso) => (iso ? new Date(iso.length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('pt-BR') : '—');
const PERFIL_ROTULO = { [Perfil.ATENDENTE]: 'Atendente', [Perfil.MECANICO]: 'Mecânico', [Perfil.PROPRIETARIO]: 'Proprietário' };
const CLASSE_STATUS = {
  [StatusOS.EM_DIAGNOSTICO]: 's-diag', [StatusOS.AGUARDANDO_APROVACAO]: 's-aprov', [StatusOS.EM_EXECUCAO]: 's-exec',
  [StatusOS.AGUARDANDO_PECA]: 's-peca', [StatusOS.PRONTO]: 's-pronto', [StatusOS.ORCAMENTO_RECUSADO]: 's-recusado', [StatusOS.ENTREGUE]: '',
};
const selo = (status) => `<span class="selo ${CLASSE_STATUS[status] || ''}">${esc(status)}</span>`;
const baseUrl = () => location.href.split('#')[0];

const sessao = {
  get() { try { return sessionStorage.getItem('oficinaos:usuario'); } catch (e) { return this._m; } },
  set(id) { try { sessionStorage.setItem('oficinaos:usuario', id); } catch (e) { this._m = id; } },
  limpar() { try { sessionStorage.removeItem('oficinaos:usuario'); } catch (e) { this._m = null; } },
};

function usuarioAtual() {
  const id = sessao.get();
  return oficina.usuarios.find((u) => u.id === id && u.ativo) || null;
}

function salvar() { repo.salvar(oficina); }

let toastTimer;
function toast(texto) {
  const el = document.getElementById('toast');
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 4500);
}

// executa uma ação de negócio e mostra o erro de forma amigável
function tentar(fn) {
  try {
    const r = fn();
    salvar();
    return r;
  } catch (e) {
    // salva mesmo com erro: algumas regras registram estado antes de recusar (ex.: tentativas de placa)
    if (e instanceof ErroDeNegocio) { salvar(); toast('⚠ ' + e.message); return undefined; }
    throw e;
  }
}

const ir = (rota) => { location.hash = rota; };
const dadosForm = (form) => Object.fromEntries(new FormData(form).entries());

// ------------------------------------------------------------------ rotas
const ROTAS = [
  { padrao: /^#\/login$/, tela: telaLogin, publica: true },
  { padrao: /^#\/c\/([A-Za-z0-9]+)\/historico$/, tela: (u, c) => telaClienteHistorico(u, c.toUpperCase()), publica: true },
  { padrao: /^#\/c\/([A-Za-z0-9]+)$/, tela: (u, c) => telaCliente(u, c.toUpperCase()), publica: true },
  { padrao: /^#\/painel$/, tela: telaPainel, funcao: 'painel' },
  { padrao: /^#\/ordens$/, tela: telaOrdens, funcao: 'ordens' },
  { padrao: /^#\/nova-os$/, tela: telaNovaOS, funcao: 'nova-os' },
  { padrao: /^#\/clientes$/, tela: telaClientes, funcao: 'clientes' },
  { padrao: /^#\/minhas-os$/, tela: telaMinhasOS, funcao: 'minhas-os' },
  { padrao: /^#\/os\/([\w-]+)$/, tela: telaDetalheOS },
  { padrao: /^#\/mecanicos$/, tela: telaMecanicos, funcao: 'mecanicos' },
  { padrao: /^#\/catalogo$/, tela: telaCatalogo, funcao: 'catalogo' },
];

function rotaInicial(usuario) {
  return { [Perfil.ATENDENTE]: '#/ordens', [Perfil.MECANICO]: '#/minhas-os', [Perfil.PROPRIETARIO]: '#/painel' }[usuario.perfil];
}

function render(manterRolagem = false) {
  const hash = location.hash || '#/login';
  const usuario = usuarioAtual();
  for (const rota of ROTAS) {
    const m = hash.match(rota.padrao);
    if (!m) continue;
    if (!rota.publica && !usuario) return ir('#/login');
    if (hash === '#/login' && usuario) return ir(rotaInicial(usuario));
    if (rota.funcao && !usuario.podeAcessar(rota.funcao)) return ir(rotaInicial(usuario));
    const conteudo = rota.tela(usuario, ...m.slice(1));
    if (conteudo === undefined) return;
    raiz.innerHTML = rota.publica ? conteudo : moldura(usuario, conteudo);
    ligarEventos();
    if (!manterRolagem) window.scrollTo(0, 0);
    return;
  }
  ir(usuario ? rotaInicial(usuario) : '#/login');
}

function moldura(usuario, conteudo) {
  const itens = [
    ['painel', '#/painel', 'Painel'], ['minhas-os', '#/minhas-os', 'Minhas OS'], ['ordens', '#/ordens', 'Ordens de serviço'],
    ['nova-os', '#/nova-os', 'Nova OS'], ['clientes', '#/clientes', 'Clientes'], ['mecanicos', '#/mecanicos', 'Mecânicos'], ['catalogo', '#/catalogo', 'Catálogo'],
  ].filter(([f]) => usuario.podeAcessar(f));
  const atual = location.hash;
  return `
    <header class="topo">
      <div class="marca"><span class="logo">OS</span>OficinaOS</div>
      <nav class="menu">${itens.map(([, h, t]) => `<a href="${h}" class="${atual.startsWith(h) ? 'ativo' : ''}">${t}</a>`).join('')}</nav>
      <div class="usuario"><span><strong>${esc(usuario.nome)}</strong> <span class="muted">· ${PERFIL_ROTULO[usuario.perfil]}</span></span>
        <button class="btn pequeno" data-acao="sair">Sair</button></div>
    </header>
    <main>${conteudo}</main>`;
}

// ------------------------------------------------------------------ eventos (delegação)
const acoes = {};
function ligarEventos() {
  raiz.querySelectorAll('form[data-form]').forEach((f) => f.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const handler = acoes[f.dataset.form];
    if (handler) handler(dadosForm(f), f, ev.submitter);
  }));
  raiz.querySelectorAll('[data-ao-mudar]').forEach((el) => el.addEventListener('change', () => acoes[el.dataset.aoMudar]?.(el)));
  raiz.querySelectorAll('[data-ao-digitar]').forEach((el) => el.addEventListener('input', () => acoes[el.dataset.aoDigitar]?.(el)));
}
raiz.addEventListener('click', (ev) => {
  const alvo = ev.target.closest('[data-acao]');
  if (alvo) { ev.preventDefault(); acoes[alvo.dataset.acao]?.(alvo); return; }
  const linha = ev.target.closest('tr[data-href]');
  if (linha) ir(linha.dataset.href);
});

acoes.sair = () => { sessao.limpar(); ultimoEnvio = null; kmConfirmado = null; clienteAberto = null; novaOS = { termo: '', clienteId: null, veiculoId: null, cadastrando: false }; document.getElementById('toast').hidden = true; ir('#/login'); };
acoes.restaurar = () => { oficina = repo.restaurarDemonstracao(); sessao.limpar(); toast('Dados de demonstração restaurados.'); render(); };

// ------------------------------------------------------------------ US01 Login
function telaLogin() {
  const demo = oficina.usuarios.filter((u) => u.ativo && ['u-ana', 'u-joao', 'u-roberto'].includes(u.id));
  return `
  <div class="login"><div class="cartao">
    <div class="marca" style="margin-bottom:1rem"><span class="logo">OS</span>OficinaOS</div>
    <h1>Entrar</h1>
    <p class="muted small">Ordens de serviço da oficina, do diagnóstico à entrega.</p>
    <form data-form="login">
      <div class="campo"><label for="email">E-mail</label><input id="email" name="email" type="email" required autocomplete="username"></div>
      <div class="campo"><label for="senha">Senha</label><input id="senha" name="senha" type="password" required autocomplete="current-password"></div>
      <button class="btn primario" style="width:100%;justify-content:center">Entrar</button>
    </form>
    <hr style="border:none;border-top:1px solid var(--border);margin:1.2rem 0">
    <p class="small muted" style="margin-top:0">Usuários de demonstração (senha 1234):</p>
    <div class="demo-users">${demo.map((u) => `<button class="btn" data-acao="login-demo" data-email="${esc(u.email)}"><span>${esc(u.nome)}</span><span class="muted small">${PERFIL_ROTULO[u.perfil]}</span></button>`).join('')}</div>
    <p class="small" style="margin-bottom:0"><a href="#" data-acao="restaurar">Restaurar dados de demonstração</a></p>
  </div></div>`;
}
acoes.login = ({ email, senha }) => {
  const usuario = tentar(() => oficina.autenticar(email, senha));
  if (usuario) { sessao.set(usuario.id); ir(rotaInicial(usuario)); }
};
acoes['login-demo'] = (el) => { document.getElementById('email').value = el.dataset.email; document.getElementById('senha').value = '1234'; };

// ------------------------------------------------------------------ US15 Painel
function telaPainel() {
  const hoje = new Date();
  const [ano, mes] = (sessionValor('mesPainel') || `${hoje.getFullYear()}-${hoje.getMonth()}`).split('-').map(Number);
  const p = oficina.gerarPainel(ano, mes);
  const max = Math.max(1, ...p.porStatus.map((s) => s.quantidade));
  const meses = [];
  for (let i = 0; i < 6; i++) { const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1); meses.push([`${d.getFullYear()}-${d.getMonth()}`, d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })]); }
  const aguardando = oficina.ordens.filter((o) => o.status === StatusOS.AGUARDANDO_APROVACAO).length;
  return `
    <div class="cabecalho"><div><h1>Painel da oficina</h1><p class="muted" style="margin:0">Resumo do andamento e do faturamento.</p></div>
      <div><label for="mes">Mês do faturamento</label><select id="mes" data-ao-mudar="mes-painel">${meses.map(([v, t]) => `<option value="${v}" ${v === `${ano}-${mes}` ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
    <div class="grade g4">
      <div class="cartao indicador"><div class="rotulo">OS em aberto</div><div class="valor num">${p.emAberto}</div></div>
      <div class="cartao indicador"><div class="rotulo">Aguardando aprovação</div><div class="valor num">${aguardando}</div></div>
      <div class="cartao indicador"><div class="rotulo">OS encerradas no mês</div><div class="valor num">${p.encerradasNoMes.length}</div></div>
      <div class="cartao indicador"><div class="rotulo">Faturamento do mês</div><div class="valor num">${moeda(p.faturamento)}</div></div>
    </div>
    <div class="grade g2">
      <div class="cartao"><h2>OS por status</h2>
        ${p.porStatus.map((s) => `<div class="barra"><span>${esc(s.status)}</span><span class="trilho"><span class="cheio" style="width:${(s.quantidade / max) * 100}%"></span></span><span class="num dir">${s.quantidade}</span></div>`).join('')}
      </div>
      <div class="cartao"><h2>Aguardando o cliente há mais de 2 dias</h2>
        ${p.aguardandoMais2Dias.length === 0 ? '<p class="vazio">Nenhum carro parado esperando aprovação.</p>' : `
        <table><thead><tr><th>OS</th><th>Veículo</th><th>Link enviado</th></tr></thead><tbody>
        ${p.aguardandoMais2Dias.map((o) => { const v = oficina.buscar(oficina.veiculos, o.veiculoId); return `<tr class="clicavel" data-href="#/os/${o.id}"><td>${o.numero}</td><td>${esc(v.modelo)} · ${v.placa}</td><td>${dataHora(o.linkEnviadoEm)}</td></tr>`; }).join('')}
        </tbody></table>`}
      </div>
    </div>`;
}
function sessionValor(k) { try { return sessionStorage.getItem('oficinaos:' + k); } catch (e) { return null; } }
acoes['mes-painel'] = (el) => { try { sessionStorage.setItem('oficinaos:mesPainel', el.value); } catch (e) { /* ignore */ } render(); };

// ------------------------------------------------------------------ Lista de OS (atendente / proprietário)
function linhaOS(o, comAcoes) {
  const v = oficina.buscar(oficina.veiculos, o.veiculoId);
  const c = oficina.buscar(oficina.clientes, v.clienteId);
  const mec = oficina.usuarios.find((u) => u.id === o.mecanicoId);
  let acao = '';
  if (comAcoes && o.status === StatusOS.AGUARDANDO_APROVACAO) acao = `<button class="btn pequeno" data-acao="enviar-link" data-id="${o.id}">${o.linkEnviadoEm ? 'Reenviar link' : 'Enviar link'}</button>`;
  if (comAcoes && o.status === StatusOS.PRONTO) acao = `<a class="btn pequeno ok" href="#/os/${o.id}">Encerrar</a>`;
  return `<tr class="clicavel" data-href="#/os/${o.id}"><td><strong>${o.numero}</strong><div class="small muted">${data(o.dataAbertura)}</div></td>
    <td>${esc(c.nome)}<div class="small muted">${esc(v.modelo)} · ${v.placa}</div></td><td>${esc(mec?.nome || '—')}</td>
    <td>${selo(o.status)}</td><td class="dir num">${o.itens.length ? moeda(o.status === StatusOS.EM_DIAGNOSTICO || o.status === StatusOS.AGUARDANDO_APROVACAO ? o.calcularTotal() : o.totalAprovado()) : '—'}</td><td class="dir">${acao}</td></tr>`;
}

function telaOrdens() {
  const filtro = sessionValor('filtroOS') || '';
  const lista = oficina.listarOS(filtro);
  return `
    <div class="cabecalho"><div><h1>Ordens de serviço</h1><p class="muted" style="margin:0">${lista.length} OS ${filtro ? `com status "${esc(filtro)}"` : 'no total'}</p></div>
      <div class="acoes"><select data-ao-mudar="filtro-os" aria-label="Filtrar por status"><option value="">Todos os status</option>${Object.values(StatusOS).map((s) => `<option ${s === filtro ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <a class="btn primario" href="#/nova-os">+ Nova OS</a></div></div>
    <div class="cartao tabela-wrap">${lista.length ? `<table><thead><tr><th>OS</th><th>Cliente / veículo</th><th>Mecânico</th><th>Status</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${lista.map((o) => linhaOS(o, true)).join('')}</tbody></table>` : '<p class="vazio">Nenhuma OS encontrada.</p>'}</div>
    ${painelLink()}`;
}
acoes['filtro-os'] = (el) => { try { sessionStorage.setItem('oficinaos:filtroOS', el.value); } catch (e) { /* ignore */ } render(); };

// ------------------------------------------------------------------ US08 Enviar orçamento
let ultimoEnvio = null;
function painelLink(osId = null) {
  if (!ultimoEnvio || (osId && ultimoEnvio.osId !== osId)) return '';
  const e = ultimoEnvio;
  const wpp = `https://wa.me/55${e.telefone.replace(/\D/g, '')}?text=${encodeURIComponent(e.mensagem)}`;
  return `<div class="cartao" id="painel-link"><h2>Link do orçamento – OS ${esc(e.numero)}</h2>
    ${e.contatoValido ? '' : '<div class="alerta aviso">O cliente não tem contato válido. Repasse o link manualmente.</div>'}
    <div class="mensagem-wpp">${esc(e.mensagem)}</div>
    <div class="acoes" style="margin-top:.7rem"><button class="btn" data-acao="copiar-link">Copiar link</button>
      <a class="btn ok" href="${wpp}" target="_blank" rel="noopener">Abrir no WhatsApp</a>
      <a class="btn" href="${esc(e.link)}" target="_blank" rel="noopener">Ver como cliente</a></div></div>`;
}
acoes['enviar-link'] = (el) => {
  const os = oficina.buscar(oficina.ordens, el.dataset.id);
  const r = tentar(() => oficina.enviarOrcamento(os.id, baseUrl()));
  if (!r) return;
  ultimoEnvio = { ...r, numero: os.numero, osId: os.id };
  toast(`Link da OS ${os.numero} gerado e registrado em ${dataHora(os.linkEnviadoEm)}.`);
  render();
  document.getElementById('painel-link')?.scrollIntoView({ behavior: 'smooth' });
};
acoes['copiar-link'] = async () => {
  try { await navigator.clipboard.writeText(ultimoEnvio.link); toast('Link copiado.'); } catch (e) { toast(ultimoEnvio.link); }
};

// ------------------------------------------------------------------ US05 Nova OS (inclui US02 quando o cliente não existe)
let novaOS = { termo: '', clienteId: null, veiculoId: null, cadastrando: false };
function telaNovaOS() {
  const resultados = novaOS.termo.trim() ? oficina.buscarClientes(novaOS.termo).slice(0, 8) : [];
  const cliente = novaOS.clienteId ? oficina.buscar(oficina.clientes, novaOS.clienteId) : null;
  const veiculos = cliente ? oficina.veiculosDoCliente(cliente.id) : [];
  const veiculo = novaOS.veiculoId ? oficina.buscar(oficina.veiculos, novaOS.veiculoId) : null;
  const aberta = veiculo ? oficina.osEmAbertoDoVeiculo(veiculo.id) : null;
  return `
    <div class="cabecalho"><div><h1>Abrir ordem de serviço</h1><p class="muted" style="margin:0">Busque o cliente, escolha o veículo e atribua um mecânico.</p></div></div>
    <div class="cartao"><h2>1. Cliente</h2>
      ${cliente ? `<p><strong>${esc(cliente.nome)}</strong> · CPF ${esc(cliente.cpf)} · ${esc(cliente.telefone)} <button class="btn pequeno" data-acao="trocar-cliente">Trocar</button></p>` : `
      <div class="campo"><label for="busca">Buscar por nome, CPF ou placa</label><input id="busca" value="${esc(novaOS.termo)}" data-ao-digitar="buscar-cliente" placeholder="Ex.: Mariana, 123.456 ou QWE1A23" autocomplete="off"></div>
      <div id="resultados">${resultadosBusca(resultados)}</div>`}
    </div>
    ${novaOS.cadastrando && !cliente ? formularioCliente('cadastro-rapido') : ''}
    ${cliente ? `<div class="cartao"><h2>2. Veículo</h2>
      ${veiculos.length ? `<div class="acoes">${veiculos.map((v) => `<button class="btn ${v.id === novaOS.veiculoId ? 'primario' : ''}" data-acao="escolher-veiculo" data-id="${v.id}">${esc(v.descricao())} · ${v.placa}</button>`).join('')}</div>` : '<p class="muted">Cliente sem veículos. Cadastre um abaixo.</p>'}
      <details style="margin-top:.8rem"><summary class="small">Cadastrar outro veículo para este cliente</summary>${formularioVeiculo('veiculo-rapido')}</details>
    </div>` : ''}
    ${veiculo ? (aberta ? `<div class="alerta aviso">Este veículo já tem a OS <a href="#/os/${aberta.id}">${aberta.numero}</a> em aberto (${esc(aberta.status)}).</div>` : `
    <div class="cartao"><h2>3. Dados da entrada</h2>
      <form data-form="abrir-os">
        <div class="linha">
          <div class="campo"><label for="km">Quilometragem</label><input id="km" name="kmEntrada" type="number" min="0" required placeholder="Última: ${veiculo.ultimaQuilometragem(oficina.ordens) || 'sem registro'}"></div>
          <div class="campo"><label for="mec">Mecânico responsável</label><select id="mec" name="mecanicoId" required>${oficina.mecanicosAtivos().map((m) => `<option value="${m.id}">${esc(m.nome)} (${oficina.listarOSDoMecanico(m.id).length} OS)</option>`).join('')}</select></div>
        </div>
        <div class="campo"><label for="queixa">Queixa relatada pelo cliente</label><textarea id="queixa" name="queixa" required placeholder="Ex.: barulho ao frear"></textarea></div>
        <button class="btn primario">Abrir OS</button>
      </form></div>`) : ''}`;
}
function resultadosBusca(lista) {
  if (!novaOS.termo.trim()) return '';
  if (lista.length === 0) return `<div class="alerta info">Cliente não encontrado. <a href="#" data-acao="novo-cliente">Cadastrar novo cliente</a></div>`;
  return `<table><tbody>${lista.map((c) => `<tr class="clicavel" data-acao="escolher-cliente" data-id="${c.id}"><td><strong>${esc(c.nome)}</strong></td><td class="muted">${esc(c.cpf)}</td><td class="muted small">${oficina.veiculosDoCliente(c.id).map((v) => v.placa).join(', ')}</td></tr>`).join('')}</tbody></table>
    <p class="small"><a href="#" data-acao="novo-cliente">Não é nenhum destes? Cadastrar novo cliente</a></p>`;
}
acoes['buscar-cliente'] = (el) => {
  novaOS.termo = el.value;
  document.getElementById('resultados').innerHTML = resultadosBusca(oficina.buscarClientes(el.value).slice(0, 8));
};
acoes['escolher-cliente'] = (el) => {
  novaOS = { ...novaOS, clienteId: el.dataset.id, cadastrando: false };
  const vs = oficina.veiculosDoCliente(el.dataset.id);
  novaOS.veiculoId = vs.length === 1 ? vs[0].id : null;
  render();
};
acoes['trocar-cliente'] = () => { novaOS = { termo: '', clienteId: null, veiculoId: null, cadastrando: false }; render(); };
acoes['novo-cliente'] = () => { novaOS.cadastrando = true; render(); document.querySelector('[data-form="cadastro-rapido"] input')?.focus(); };
acoes['escolher-veiculo'] = (el) => { novaOS.veiculoId = el.dataset.id; render(); };
acoes['cadastro-rapido'] = (d) => {
  const r = tentar(() => oficina.cadastrarClienteComVeiculo(d, d));
  if (!r) return;
  novaOS = { termo: '', clienteId: r.cliente.id, veiculoId: r.veiculo.id, cadastrando: false };
  toast(`Cliente ${r.cliente.nome} e veículo ${r.veiculo.placa} cadastrados.`);
  render();
};
acoes['veiculo-rapido'] = (d) => {
  const v = tentar(() => oficina.cadastrarVeiculo(novaOS.clienteId, d));
  if (!v) return;
  novaOS.veiculoId = v.id;
  toast(`Veículo ${v.placa} cadastrado.`);
  render();
};
acoes['abrir-os'] = (d) => {
  const veiculo = oficina.buscar(oficina.veiculos, novaOS.veiculoId);
  const ultima = veiculo.ultimaQuilometragem(oficina.ordens);
  if (Number(d.kmEntrada) < ultima && !confirmarKm(ultima, `${veiculo.id}:${d.kmEntrada}`)) return;
  kmConfirmado = null;
  const os = tentar(() => oficina.abrirOS({ ...d, veiculoId: veiculo.id }, usuarioAtual()));
  if (!os) return;
  novaOS = { termo: '', clienteId: null, veiculoId: null, cadastrando: false };
  toast(`OS ${os.numero} aberta. Entregue este número ao cliente.`);
  ir(`#/os/${os.id}`);
};
// a confirmação vale só para o mesmo veículo e o mesmo valor de km
let kmConfirmado = null;
function confirmarKm(ultima, chave) {
  if (kmConfirmado === chave) { kmConfirmado = null; return true; }
  kmConfirmado = chave;
  toast(`⚠ A quilometragem é menor que a última registrada (${ultima.toLocaleString('pt-BR')} km). Clique em "Abrir OS" de novo para confirmar.`);
  return false;
}

function formularioCliente(form) {
  return `<div class="cartao"><h2>Novo cliente</h2><form data-form="${form}">
    <div class="linha">
      <div class="campo"><label>Nome *</label><input name="nome" required></div>
      <div class="campo"><label>CPF *</label><input name="cpf" required placeholder="000.000.000-00"></div>
      <div class="campo"><label>Telefone *</label><input name="telefone" required placeholder="(34) 90000-0000"></div>
      <div class="campo"><label>E-mail</label><input name="email" type="email"></div>
    </div>
    <h3>Veículo</h3>${camposVeiculo()}
    <button class="btn primario">Salvar cliente e veículo</button></form></div>`;
}
function camposVeiculo() {
  return `<div class="linha">
      <div class="campo"><label>Placa *</label><input name="placa" required placeholder="ABC1D23"></div>
      <div class="campo"><label>Marca *</label><input name="marca" required></div>
      <div class="campo"><label>Modelo *</label><input name="modelo" required></div>
      <div class="campo"><label>Ano</label><input name="ano" type="number" min="1950" max="2030" required></div>
      <div class="campo"><label>Cor</label><input name="cor"></div>
    </div>`;
}
function formularioVeiculo(form) {
  return `<form data-form="${form}" style="margin-top:.6rem">${camposVeiculo()}<button class="btn">Salvar veículo</button></form>`;
}

// ------------------------------------------------------------------ US02 Clientes
let clienteAberto = null;
function telaClientes() {
  const termo = sessionValor('buscaClientes') || '';
  const lista = oficina.buscarClientes(termo);
  return `
    <div class="cabecalho"><div><h1>Clientes e veículos</h1><p class="muted" style="margin:0">${oficina.clientes.length} clientes cadastrados</p></div>
      <button class="btn primario" data-acao="mostrar-form-cliente">+ Novo cliente</button></div>
    <div id="form-cliente" hidden>${formularioCliente('salvar-cliente')}</div>
    <div class="cartao">
      <div class="campo"><input placeholder="Buscar por nome, CPF ou placa" value="${esc(termo)}" data-ao-mudar="buscar-clientes" aria-label="Buscar cliente"></div>
      <div class="tabela-wrap"><table><thead><tr><th>Cliente</th><th>CPF</th><th>Telefone</th><th>Veículos</th><th></th></tr></thead><tbody>
      ${lista.map((c) => `<tr><td><strong>${esc(c.nome)}</strong><div class="small muted">${esc(c.email)}</div></td><td>${esc(c.cpf)}</td><td>${esc(c.telefone)}</td>
        <td>${oficina.veiculosDoCliente(c.id).map((v) => `<div>${v.placa} <span class="muted small">${esc(v.descricao())}</span></div>`).join('')}</td>
        <td class="dir"><button class="btn pequeno" data-acao="add-veiculo" data-id="${c.id}">+ Veículo</button></td></tr>
        ${clienteAberto === c.id ? `<tr><td colspan="5">${formularioVeiculo('salvar-veiculo')}</td></tr>` : ''}`).join('')}
      </tbody></table></div></div>`;
}
acoes['mostrar-form-cliente'] = () => { const f = document.getElementById('form-cliente'); f.hidden = !f.hidden; };
acoes['buscar-clientes'] = (el) => { try { sessionStorage.setItem('oficinaos:buscaClientes', el.value); } catch (e) { /* ignore */ } render(); };
acoes['add-veiculo'] = (el) => { clienteAberto = clienteAberto === el.dataset.id ? null : el.dataset.id; render(); };
acoes['salvar-cliente'] = (d) => {
  const r = tentar(() => oficina.cadastrarClienteComVeiculo(d, d));
  if (r) { toast(`Cliente ${r.cliente.nome} cadastrado.`); render(); }
};
acoes['salvar-veiculo'] = (d) => {
  const v = tentar(() => oficina.cadastrarVeiculo(clienteAberto, d));
  if (v) { clienteAberto = null; toast(`Veículo ${v.placa} cadastrado.`); render(); }
};

// ------------------------------------------------------------------ US06 Minhas OS
function telaMinhasOS(usuario) {
  const filtro = sessionValor('filtroMinhas') || '';
  const lista = oficina.listarOSDoMecanico(usuario.id, filtro);
  return `
    <div class="cabecalho"><div><h1>Minhas OS</h1><p class="muted" style="margin:0">OS atribuídas a você e ainda não encerradas, da mais antiga para a mais recente.</p></div>
      <select data-ao-mudar="filtro-minhas" aria-label="Filtrar por status"><option value="">Todos os status</option>${Object.values(StatusOS).filter((s) => s !== StatusOS.ENTREGUE).map((s) => `<option ${s === filtro ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
    <div class="cartao tabela-wrap">${lista.length ? `<table><thead><tr><th>OS</th><th>Cliente / veículo</th><th>Mecânico</th><th>Status</th><th class="dir">Valor</th><th></th></tr></thead>
      <tbody>${lista.map((o) => linhaOS(o, false)).join('')}</tbody></table>` : '<p class="vazio">Nenhuma OS atribuída a você no momento.</p>'}</div>`;
}
acoes['filtro-minhas'] = (el) => { try { sessionStorage.setItem('oficinaos:filtroMinhas', el.value); } catch (e) { /* ignore */ } render(); };

// ------------------------------------------------------------------ Detalhe da OS (US07, US08, US10, US13)
function telaDetalheOS(usuario, id) {
  const os = oficina.ordens.find((o) => o.id === id);
  if (!os) return '<div class="cartao vazio">OS não encontrada.</div>';
  if (usuario.perfil === Perfil.MECANICO && os.mecanicoId !== usuario.id) {
    toast('⚠ Esta OS não está atribuída a você.');
    ir('#/minhas-os');
    return undefined;
  }
  const v = oficina.buscar(oficina.veiculos, os.veiculoId);
  const c = oficina.buscar(oficina.clientes, v.clienteId);
  const mec = oficina.usuarios.find((u) => u.id === os.mecanicoId);
  const ehMecanicoDaOS = usuario.perfil === Perfil.MECANICO && usuario.id === os.mecanicoId;
  const podeEditar = ehMecanicoDaOS && os.status === StatusOS.EM_DIAGNOSTICO;
  const ehRecepcao = usuario.podeAcessar('encerrar');
  const nomeUsuario = (uid) => oficina.usuarios.find((u) => u.id === uid)?.nome || 'Cliente';
  const voltar = usuario.perfil === Perfil.MECANICO ? '#/minhas-os' : '#/ordens';

  return `
    <p class="small"><a href="${voltar}">← Voltar</a></p>
    <div class="cabecalho"><div><h1>OS ${os.numero} ${selo(os.status)}</h1>
      <p class="muted" style="margin:0">${esc(v.descricao())} · <strong>${v.placa}</strong> · ${esc(c.nome)} · ${esc(c.telefone)}</p></div>
      ${ehMecanicoDaOS && os.statusPermitidos().length ? `<form data-form="mudar-status" class="acoes">
        <select name="status" aria-label="Novo status">${os.statusPermitidos().map((s) => `<option>${s}</option>`).join('')}</select>
        <input name="observacao" placeholder="Observação (opcional)" style="width:200px">
        <button class="btn primario">Atualizar status</button></form>` : ''}
    </div>
    <div class="grade g2">
      <div class="cartao"><h2>Entrada</h2><dl class="dados">
        <dt>Abertura</dt><dd>${dataHora(os.dataAbertura)}</dd><dt>Quilometragem</dt><dd class="num">${os.kmEntrada.toLocaleString('pt-BR')} km</dd>
        <dt>Mecânico</dt><dd>${esc(mec?.nome)}</dd><dt>Previsão</dt><dd>${data(os.dataPrevisao)}</dd>
        <dt>Queixa</dt><dd>${esc(os.queixa)}</dd>
        ${os.codigoAcesso ? `<dt>Link</dt><dd>enviado ${dataHora(os.linkEnviadoEm)} · <a href="${baseUrl()}#/c/${os.codigoAcesso}" target="_blank" rel="noopener">abrir</a></dd>` : ''}
      </dl></div>
      <div class="cartao"><h2>Linha do tempo</h2><ul class="timeline">
        ${os.linhaDoTempo().map((h) => `<li><strong>${esc(h.status)}</strong> <span class="muted small">${dataHora(h.dataHora)} · ${esc(nomeUsuario(h.usuarioId))}</span>${h.observacao ? `<div class="small">${esc(h.observacao)}</div>` : ''}</li>`).join('')}
      </ul>${os.notificacoes.map((n) => `<div class="alerta ${n.sucesso ? 'sucesso' : 'erro'} small">${n.sucesso ? `Aviso enviado por ${esc(n.canal)}` : 'Falha no aviso: contate o cliente'} em ${dataHora(n.enviadaEm)}: "${esc(n.mensagem)}"</div>`).join('')}</div>
    </div>

    <div class="cartao"><h2>Diagnóstico e orçamento</h2>
      ${podeEditar ? `<form data-form="salvar-diagnostico"><div class="campo"><label for="diag">Diagnóstico</label><textarea id="diag" name="diagnostico" required>${esc(os.diagnostico)}</textarea></div>
        <button class="btn">Salvar diagnóstico</button></form><hr style="border:none;border-top:1px solid var(--border);margin:1rem 0">` : `<p>${os.diagnostico ? esc(os.diagnostico) : '<span class="muted">Diagnóstico ainda não registrado.</span>'}</p>`}
      <div class="tabela-wrap"><table><thead><tr><th>Item</th><th>Tipo</th><th class="dir">Qtd</th><th class="dir">Unitário</th><th class="dir">Subtotal</th><th>Situação</th>${podeEditar ? '<th></th>' : ''}</tr></thead><tbody>
        ${os.itens.map((i) => `<tr><td class="i-${i.situacao}">${esc(i.descricao)}</td><td class="muted small">${esc(i.tipo)}</td><td class="dir num">${i.quantidade}</td><td class="dir num">${moeda(i.valorUnitario)}</td><td class="dir num">${moeda(i.subtotal())}</td><td class="i-${i.situacao} small">${i.situacao}</td>${podeEditar ? `<td class="dir"><button class="btn pequeno perigo" data-acao="remover-item" data-id="${i.id}" aria-label="Remover">✕</button></td>` : ''}</tr>`).join('') || `<tr><td colspan="7" class="vazio">Nenhum item lançado.</td></tr>`}
      </tbody><tfoot><tr><th colspan="4" class="dir">Total do orçamento</th><th class="dir num">${moeda(os.calcularTotal())}</th><th colspan="2"></th></tr>
        ${os.decisaoEm ? `<tr><th colspan="4" class="dir">Total aprovado pelo cliente</th><th class="dir num">${moeda(os.totalAprovado())}</th><th colspan="2" class="small muted">${dataHora(os.decisaoEm)}</th></tr>` : ''}</tfoot></table></div>
      ${podeEditar ? formularioItem(os) : ''}
      ${ehRecepcao && os.status === StatusOS.AGUARDANDO_APROVACAO ? `<div class="acoes" style="margin-top:1rem"><button class="btn primario" data-acao="enviar-link" data-id="${os.id}">${os.linkEnviadoEm ? 'Reenviar link ao cliente' : 'Enviar orçamento ao cliente'}</button></div>` : ''}
    </div>
    ${ehRecepcao ? painelLink(os.id) : ''}
    ${ehRecepcao && os.status === StatusOS.PRONTO ? painelEncerramento(os) : ''}
    ${os.pagamentos.length ? `<div class="cartao"><h2>Pagamentos</h2><table><tbody>${os.pagamentos.map((p) => `<tr><td>${dataHora(p.data)}</td><td>${esc(p.forma)}</td><td class="dir num">${moeda(p.valor)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}

function formularioItem(os) {
  return `<form data-form="lancar-item" style="margin-top:1rem">
    <h3>Lançar item</h3>
    <div class="linha">
      <div class="campo"><label for="origem">Origem</label><select id="origem" name="origem" data-ao-mudar="origem-item">
        <option value="peca">Peça do catálogo</option><option value="servico">Serviço do catálogo</option><option value="manual">Item fora do catálogo</option></select></div>
      <div class="campo" id="campo-catalogo"><label for="cat">Item</label><select id="cat" name="catalogoId">${opcoesCatalogo('peca')}</select></div>
      <div class="campo" id="campo-manual-d" hidden><label for="desc">Descrição</label><input id="desc" name="descricao"></div>
      <div class="campo" id="campo-manual-v" hidden><label for="valor">Valor unitário</label><input id="valor" name="valor" type="number" step="0.01" min="0"></div>
      <div class="campo"><label for="qtd">Quantidade</label><input id="qtd" name="quantidade" type="number" min="1" step="1" value="1" required></div>
    </div>
    <div class="acoes"><button class="btn">Adicionar item</button>
      <span style="flex:1"></span>
      <label for="prev" class="small" style="margin:0">Previsão de entrega</label><input id="prev" type="date" style="width:auto">
      <button class="btn primario" type="button" data-acao="concluir-orcamento" data-id="${os.id}">Concluir orçamento</button></div>
  </form>`;
}
function opcoesCatalogo(origem) {
  if (origem === 'peca') return oficina.pecas.map((p) => `<option value="${p.id}">${esc(p.descricao)} – ${moeda(p.preco)}</option>`).join('');
  return oficina.servicos.map((s) => `<option value="${s.id}">${esc(s.descricao)} – ${moeda(s.precoPadrao)}</option>`).join('');
}
acoes['origem-item'] = (el) => {
  const manual = el.value === 'manual';
  document.getElementById('campo-catalogo').hidden = manual;
  document.getElementById('campo-manual-d').hidden = !manual;
  document.getElementById('campo-manual-v').hidden = !manual;
  if (!manual) document.getElementById('cat').innerHTML = opcoesCatalogo(el.value);
};
const osDaRota = () => oficina.buscar(oficina.ordens, location.hash.split('/')[2]);
acoes['salvar-diagnostico'] = (d) => { if (tentar(() => { osDaRota().registrarDiagnostico(d.diagnostico); return true; })) { toast('Diagnóstico salvo.'); render(); } };
acoes['lancar-item'] = (d) => {
  const diag = document.getElementById('diag');
  const os = osDaRota();
  if (diag && diag.value.trim() && diag.value.trim() !== os.diagnostico) tentar(() => os.registrarDiagnostico(diag.value));
  if (tentar(() => oficina.lancarItem(os.id, d))) render();
};
acoes['remover-item'] = (el) => { if (tentar(() => { osDaRota().removerItem(el.dataset.id); return true; })) render(); };
acoes['concluir-orcamento'] = () => {
  const os = osDaRota();
  const diag = document.getElementById('diag');
  if (diag && tentar(() => { os.registrarDiagnostico(diag.value); return true; }) === undefined) return;
  const prev = document.getElementById('prev')?.value || null;
  if (tentar(() => { os.concluirOrcamento(usuarioAtual(), prev); return true; })) { toast(`Orçamento da OS ${os.numero} concluído. A recepção já pode enviar o link.`); render(); }
};
acoes['mudar-status'] = (d) => {
  const os = osDaRota();
  const r = tentar(() => ({ n: oficina.atualizarStatus(os.id, d.status, usuarioAtual(), d.observacao) }));
  if (!r) return;
  toast(r.n ? `Status: ${d.status}. Cliente avisado por ${r.n.canal} (envio simulado no MVP).` : `Status atualizado para "${d.status}".`);
  render();
};

// US13
function painelEncerramento(os) {
  const pendente = os.itens.some((i) => i.situacao === SituacaoItem.PENDENTE);
  return `<div class="cartao"><h2>Pagamento e entrega</h2>
    ${pendente ? '<div class="alerta erro">Há itens pendentes de aprovação. A OS não pode ser encerrada.</div>' : ''}
    <div class="grade g4" style="margin-bottom:1rem">
      <div class="indicador"><div class="rotulo">Total aprovado</div><div class="valor num">${moeda(os.totalAprovado())}</div></div>
      <div class="indicador"><div class="rotulo">Recebido</div><div class="valor num">${moeda(os.totalPago())}</div></div>
      <div class="indicador"><div class="rotulo">A receber</div><div class="valor num">${moeda(os.saldoDevedor())}</div></div>
    </div>
    ${os.saldoDevedor() > 0 ? `<form data-form="registrar-pagamento" class="linha" style="align-items:end">
      <div class="campo"><label>Forma de pagamento</label><select name="forma"><option>Pix</option><option>Dinheiro</option><option>Cartão de débito</option><option>Cartão de crédito</option></select></div>
      <div class="campo"><label>Valor recebido</label><input name="valor" type="number" step="0.01" min="0.01" value="${os.saldoDevedor().toFixed(2)}" required></div>
      <div class="campo"><button class="btn">Registrar pagamento</button></div></form>` : ''}
    <button class="btn ok" data-acao="encerrar-os" ${os.saldoDevedor() > 0 || pendente ? 'disabled' : ''}>Confirmar entrega e encerrar OS</button>
  </div>`;
}
acoes['registrar-pagamento'] = (d) => {
  const os = osDaRota();
  const saldo = tentar(() => oficina.registrarPagamento(os.id, d));
  if (saldo === undefined) return;
  toast(saldo > 0 ? `Pagamento parcial registrado. Faltam ${moeda(saldo)}.` : 'Pagamento completo registrado.');
  render();
};
acoes['encerrar-os'] = () => {
  const os = osDaRota();
  if (tentar(() => oficina.encerrarOS(os.id, usuarioAtual()))) { toast(`OS ${os.numero} encerrada. Veículo entregue.`); render(); }
};

// ------------------------------------------------------------------ US03 Mecânicos
let senhaGerada = null;
function telaMecanicos() {
  const mecs = oficina.usuarios.filter((u) => u.perfil === Perfil.MECANICO);
  return `
    <div class="cabecalho"><div><h1>Mecânicos</h1><p class="muted" style="margin:0">Mecânicos ativos podem receber novas OS.</p></div></div>
    ${senhaGerada ? `<div class="alerta sucesso">Mecânico ${esc(senhaGerada.nome)} cadastrado. Senha provisória: <strong>${esc(senhaGerada.senha)}</strong></div>` : ''}
    <div class="cartao"><h2>Cadastrar mecânico</h2><form data-form="salvar-mecanico" class="linha" style="align-items:end">
      <div class="campo"><label>Nome</label><input name="nome" required></div>
      <div class="campo"><label>E-mail</label><input name="email" type="email" required></div>
      <div class="campo"><label>Telefone</label><input name="telefone"></div>
      <div class="campo"><button class="btn primario">Cadastrar</button></div></form></div>
    <div class="cartao tabela-wrap"><table><thead><tr><th>Nome</th><th>E-mail</th><th>OS em andamento</th><th>Situação</th><th></th></tr></thead><tbody>
      ${mecs.map((m) => `<tr><td><strong>${esc(m.nome)}</strong></td><td>${esc(m.email)}</td><td class="num">${oficina.listarOSDoMecanico(m.id).length}</td>
        <td>${m.ativo ? '<span class="selo s-pronto">Ativo</span>' : '<span class="selo">Inativo</span>'}</td>
        <td class="dir">${m.ativo ? `<button class="btn pequeno perigo" data-acao="desativar-mecanico" data-id="${m.id}">Desativar</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
}
acoes['salvar-mecanico'] = (d) => {
  const r = tentar(() => oficina.cadastrarMecanico(d));
  if (r) { senhaGerada = { nome: r.mecanico.nome, senha: r.senhaProvisoria }; render(); senhaGerada = null; }
};
acoes['desativar-mecanico'] = (el) => { if (tentar(() => { oficina.desativarMecanico(el.dataset.id); return true; })) { toast('Mecânico desativado. O histórico dele foi mantido.'); render(); } };

// ------------------------------------------------------------------ US04 Catálogo
function telaCatalogo() {
  return `
    <div class="cabecalho"><div><h1>Catálogo de peças e serviços</h1><p class="muted" style="margin:0">Preços alterados valem só para orçamentos futuros.</p></div></div>
    <div class="grade g2">
      <div class="cartao"><h2>Peças</h2>
        <form data-form="salvar-peca" class="linha" style="align-items:end">
          <div class="campo"><label>Código</label><input name="codigo" required></div>
          <div class="campo"><label>Descrição</label><input name="descricao" required></div>
          <div class="campo"><label>Preço</label><input name="preco" type="number" step="0.01" required></div>
          <div class="campo"><button class="btn">Adicionar</button></div></form>
        <table><thead><tr><th>Código</th><th>Descrição</th><th class="dir">Preço</th></tr></thead><tbody>
        ${oficina.pecas.map((p) => `<tr><td class="muted">${esc(p.codigo)}</td><td>${esc(p.descricao)}</td><td class="dir"><input class="num" style="width:110px;text-align:right" type="number" step="0.01" value="${p.preco}" data-ao-mudar="preco-peca" data-id="${p.id}" aria-label="Preço de ${esc(p.descricao)}"></td></tr>`).join('')}
        </tbody></table></div>
      <div class="cartao"><h2>Serviços</h2>
        <form data-form="salvar-servico" class="linha" style="align-items:end">
          <div class="campo"><label>Descrição</label><input name="descricao" required></div>
          <div class="campo"><label>Preço</label><input name="precoPadrao" type="number" step="0.01" required></div>
          <div class="campo"><label>Tempo</label><input name="tempoEstimado" placeholder="1h"></div>
          <div class="campo"><button class="btn">Adicionar</button></div></form>
        <table><thead><tr><th>Descrição</th><th>Tempo</th><th class="dir">Preço</th></tr></thead><tbody>
        ${oficina.servicos.map((s) => `<tr><td>${esc(s.descricao)}</td><td class="muted">${esc(s.tempoEstimado)}</td><td class="dir"><input class="num" style="width:110px;text-align:right" type="number" step="0.01" value="${s.precoPadrao}" data-ao-mudar="preco-servico" data-id="${s.id}" aria-label="Preço de ${esc(s.descricao)}"></td></tr>`).join('')}
        </tbody></table></div>
    </div>`;
}
acoes['salvar-peca'] = (d) => { if (tentar(() => oficina.cadastrarPeca(d))) { toast('Peça adicionada ao catálogo.'); render(); } };
acoes['salvar-servico'] = (d) => { if (tentar(() => oficina.cadastrarServico(d))) { toast('Serviço adicionado ao catálogo.'); render(); } };
acoes['preco-peca'] = (el) => { if (tentar(() => { oficina.buscar(oficina.pecas, el.dataset.id).alterarPreco(el.value); return true; })) toast('Preço atualizado para os próximos orçamentos.'); else render(); };
acoes['preco-servico'] = (el) => { if (tentar(() => { oficina.buscar(oficina.servicos, el.dataset.id).alterarPreco(el.value); return true; })) toast('Preço atualizado para os próximos orçamentos.'); else render(); };

// ------------------------------------------------------------------ Área do cliente (UC16, US09, US11, US14)
let decisoes = {};
function telaCliente(_u, codigo) {
  const os = oficina.ordens.find((o) => o.codigoAcesso === codigo);
  if (!os) return clienteMoldura('<div class="alerta erro">Link inválido. Procure a oficina.</div>');
  if (!acessosCliente.has(codigo)) {
    return clienteMoldura(`<div class="cartao"><h2>Confirme seu veículo</h2>
      <p class="muted small">Para sua segurança, digite a placa do veículo desta ordem de serviço.</p>
      <form data-form="validar-placa"><div class="campo"><label for="placa">Placa</label><input id="placa" name="placa" required autocomplete="off" placeholder="ABC1D23" style="text-transform:uppercase;font-size:1.2rem;letter-spacing:.08em"></div>
      <button class="btn primario" style="width:100%;justify-content:center">Ver minha OS</button></form></div>`);
  }
  const v = oficina.buscar(oficina.veiculos, os.veiculoId);
  const c = oficina.buscar(oficina.clientes, v.clienteId);
  const cabecalho = `<div class="cartao"><div class="small muted">OS ${os.numero}</div><h2 style="margin:.1rem 0">${esc(v.descricao())}</h2><div class="muted">${v.placa} · ${esc(c.nome)}</div><div style="margin-top:.5rem">${selo(os.status)}</div></div>`;

  if (os.status === StatusOS.AGUARDANDO_APROVACAO) {
    const decididos = os.itens.filter((i) => i.id in decisoes);
    const totalSel = os.itens.filter((i) => decisoes[i.id]).reduce((s, i) => s + i.subtotal(), 0);
    return clienteMoldura(`${cabecalho}
      <div class="cartao"><h2>Orçamento</h2><p><strong>Diagnóstico:</strong> ${esc(os.diagnostico)}</p>
        <p class="small muted">Aprove ou recuse cada item. Você só paga pelo que aprovar.</p>
        ${os.itens.map((i) => `<div class="item-decisao"><div><div>${esc(i.descricao)}</div><div class="small muted">${i.quantidade} × ${moeda(i.valorUnitario)} = <strong>${moeda(i.subtotal())}</strong></div></div>
          <div class="opcoes"><button class="btn pequeno ${decisoes[i.id] === true ? 'sel-ok' : ''}" data-acao="decidir" data-id="${i.id}" data-v="1" aria-label="Aprovar ${esc(i.descricao)}">✓ Aprovar</button>
          <button class="btn pequeno ${decisoes[i.id] === false ? 'sel-no' : ''}" data-acao="decidir" data-id="${i.id}" data-v="0" aria-label="Recusar ${esc(i.descricao)}">✕ Recusar</button></div></div>`).join('')}
        <div class="total-linha"><span>Total aprovado</span><span class="num">${moeda(totalSel)}</span></div>
        <p class="small muted">${decididos.length} de ${os.itens.length} itens decididos.</p>
        <button class="btn primario" style="width:100%;justify-content:center" data-acao="confirmar-decisao" ${decididos.length < os.itens.length ? 'disabled' : ''}>Confirmar decisão</button>
      </div>`);
  }
  // acompanhamento (US11)
  const nomeEtapa = (h) => h.observacao ? `${esc(h.status)} <div class="small muted">${esc(h.observacao)}</div>` : esc(h.status);
  return clienteMoldura(`${cabecalho}
    ${os.status === StatusOS.ENTREGUE ? `<div class="alerta sucesso">Serviço concluído e veículo entregue em ${data(os.dataEncerramento)}. Valor pago: <strong>${moeda(os.totalPago())}</strong>.</div>` : ''}
    ${os.status === StatusOS.PRONTO ? '<div class="alerta sucesso"><strong>Seu carro está pronto!</strong> Pode vir buscar.</div>' : ''}
    ${os.status === StatusOS.ORCAMENTO_RECUSADO ? '<div class="alerta aviso">Você recusou todos os itens. A recepção vai entrar em contato.</div>' : ''}
    <div class="cartao"><dl class="dados">${os.estaEncerrada() ? '' : `<dt>Previsão</dt><dd>${os.dataPrevisao ? data(os.dataPrevisao) : 'A previsão ainda será definida'}</dd>`}<dt>Valor aprovado</dt><dd class="num">${moeda(os.totalAprovado())}</dd></dl></div>
    <div class="cartao"><h2>Andamento</h2><ul class="timeline">${os.linhaDoTempo().map((h) => `<li><strong>${nomeEtapa(h)}</strong><div class="small muted">${dataHora(h.dataHora)}</div></li>`).join('')}</ul></div>
    <div class="cartao"><h2>Itens</h2>${os.itens.map((i) => `<div class="item-decisao"><span class="i-${i.situacao}">${esc(i.descricao)}</span><span class="num small">${moeda(i.subtotal())}</span></div>`).join('')}</div>
    <a class="btn" style="width:100%;justify-content:center" href="#/c/${codigo}/historico">Ver histórico do veículo</a>`);
}
function clienteMoldura(conteudo) {
  return `<div class="celular"><div class="topo-cliente"><div class="marca" style="justify-content:center"><span class="logo">OS</span>OficinaOS</div></div>${conteudo}</div>`;
}
acoes['validar-placa'] = (d) => {
  const codigo = location.hash.split('/')[2].toUpperCase();
  if (tentar(() => oficina.validarAcessoCliente(codigo, d.placa))) { acessosCliente.add(codigo); decisoes = {}; render(); }
};
acoes.decidir = (el) => { decisoes[el.dataset.id] = el.dataset.v === '1'; render(true); };
acoes['confirmar-decisao'] = () => {
  const codigo = location.hash.split('/')[2].toUpperCase();
  const os = tentar(() => oficina.responderOrcamento(codigo, decisoes));
  if (!os) return;
  decisoes = {};
  toast(os.status === StatusOS.EM_EXECUCAO ? 'Decisão registrada! A oficina já foi avisada para começar.' : 'Decisão registrada. A recepção vai entrar em contato.');
  render();
};

function telaClienteHistorico(_u, codigo) {
  const os = oficina.ordens.find((o) => o.codigoAcesso === codigo);
  if (!os || !acessosCliente.has(codigo)) { ir(`#/c/${codigo}`); return undefined; }
  const v = oficina.buscar(oficina.veiculos, os.veiculoId);
  const hist = oficina.historicoDoVeiculo(v.id);
  return clienteMoldura(`<p class="small"><a href="#/c/${codigo}">← Voltar para a OS</a></p>
    <div class="cartao"><h2>Histórico do ${esc(v.modelo)} · ${v.placa}</h2>
    ${hist.length === 0 ? '<p class="vazio">Este veículo ainda não tem serviços anteriores.</p>' : hist.map((o) => `
      <details style="border-bottom:1px solid var(--border);padding:.6rem 0"><summary><strong>${data(o.dataEncerramento)}</strong> · ${o.kmEntrada.toLocaleString('pt-BR')} km · ${moeda(o.totalPago())}</summary>
        <p class="small">${esc(o.diagnostico)}</p>
        ${o.itens.filter((i) => i.situacao === SituacaoItem.APROVADO).map((i) => `<div class="item-decisao small"><span>${esc(i.descricao)}</span><span class="num">${moeda(i.subtotal())}</span></div>`).join('')}
      </details>`).join('')}
    </div>`);
}

// ------------------------------------------------------------------ início
window.addEventListener('hashchange', render);
window.addEventListener('storage', () => { oficina = repo.carregar(); render(); });
render();
