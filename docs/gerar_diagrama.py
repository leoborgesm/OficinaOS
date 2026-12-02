"""Gera o diagrama de classes (UML) do OficinaOS com Graphviz.

Uso: python3 docs/gerar_diagrama.py   (gera docs/diagrama-classes.png e .svg)
"""
import html
import subprocess
from pathlib import Path

AQUI = Path(__file__).parent

CLASSES = {
    "Oficina": {
        "estereotipo": "fachada",
        "atributos": ["- proximoNumero: int", "- tentativasAcesso: Map"],
        "metodos": [
            "+ autenticar(email, senha): Usuario",
            "+ cadastrarCliente(dados): Cliente",
            "+ cadastrarVeiculo(clienteId, dados): Veiculo",
            "+ buscarClientes(termo): Cliente[]",
            "+ cadastrarMecanico(dados): Usuario",
            "+ desativarMecanico(id): void",
            "+ cadastrarPeca(dados): Peca",
            "+ cadastrarServico(dados): Servico",
            "+ abrirOS(dados, atendente): OrdemServico",
            "+ osEmAbertoDoVeiculo(veiculoId): OrdemServico",
            "+ listarOS(status): OrdemServico[]",
            "- gerarNumeroOS(): String",
            "+ listarOSDoMecanico(mecanicoId, status): OrdemServico[]",
            "+ lancarItem(osId, dados): ItemOS",
            "+ enviarOrcamento(osId, baseUrl): Envio",
            "+ validarAcessoCliente(codigo, placa): OrdemServico",
            "+ responderOrcamento(codigo, decisoes): OrdemServico",
            "+ atualizarStatus(osId, status, usuario, obs): Notificacao",
            "+ notificarCliente(os): Notificacao",
            "+ registrarPagamento(osId, dados): float",
            "+ encerrarOS(osId, usuario): OrdemServico",
            "+ historicoDoVeiculo(veiculoId): OrdemServico[]",
            "+ gerarPainel(ano, mes): Painel",
        ],
    },
    "Repositorio": {
        "atributos": ["- armazenamento: Storage"],
        "metodos": ["+ carregar(): Oficina", "+ salvar(oficina): void", "+ restaurarDemonstracao(): Oficina"],
    },
    "Usuario": {
        "atributos": ["- id: String", "- nome: String", "- email: String", "- senha: String", "- perfil: Perfil", "- telefone: String", "- ativo: boolean"],
        "metodos": ["+ autenticar(email, senha): boolean", "+ podeAcessar(funcao): boolean", "+ desativar(): void"],
    },
    "Cliente": {
        "atributos": ["- id: String", "- nome: String", "- cpf: String", "- telefone: String", "- email: String"],
        "metodos": ["+ validar(): void", "+ temContatoValido(): boolean"],
    },
    "Veiculo": {
        "atributos": ["- id: String", "- placa: String", "- marca: String", "- modelo: String", "- ano: int", "- cor: String"],
        "metodos": ["+ ultimaQuilometragem(ordens): int", "+ descricao(): String", "+ normalizarPlaca(placa): String {static}"],
    },
    "OrdemServico": {
        "atributos": [
            "- id: String", "- numero: String", "- dataAbertura: DateTime", "- kmEntrada: int", "- queixa: String",
            "- diagnostico: String", "- status: StatusOS", "- codigoAcesso: String", "- dataPrevisao: Date",
            "- linkEnviadoEm: DateTime", "- decisaoEm: DateTime", "- dataEncerramento: DateTime",
        ],
        "metodos": [
            "+ registrarDiagnostico(texto): void",
            "+ adicionarItem(item): ItemOS",
            "+ removerItem(itemId): void",
            "+ calcularTotal(): float",
            "+ totalAprovado(): float",
            "+ concluirOrcamento(usuario, previsao): void",
            "+ gerarCodigoAcesso(): String",
            "+ registrarEnvio(): void",
            "+ validarPlaca(placa, veiculo): boolean",
            "+ registrarDecisao(decisoes): void",
            "+ atualizarStatus(status, usuario, obs): void",
            "+ statusPermitidos(): StatusOS[]",
            "+ linhaDoTempo(): HistoricoStatus[]",
            "- mudarStatus(status, usuarioId, obs): void",
            "+ adicionarNotificacao(n): void",
            "+ podeEncerrar(): boolean",
            "+ registrarPagamento(pagamento): float",
            "+ totalPago(): float",
            "+ saldoDevedor(): float",
            "+ encerrar(usuario): void",
        ],
    },
    "ItemOS": {
        "atributos": ["- id: String", "- tipo: String", "- descricao: String", "- quantidade: int", "- valorUnitario: float", "- situacao: SituacaoItem"],
        "metodos": ["+ subtotal(): float", "+ aprovar(): void", "+ recusar(): void"],
    },
    "Peca": {
        "atributos": ["- id: String", "- codigo: String", "- descricao: String", "- preco: float", "- qtdEstoque: int"],
        "metodos": ["+ alterarPreco(valor): void"],
    },
    "Servico": {
        "atributos": ["- id: String", "- descricao: String", "- precoPadrao: float", "- tempoEstimado: String"],
        "metodos": ["+ alterarPreco(valor): void"],
    },
    "HistoricoStatus": {
        "atributos": ["- id: String", "- status: StatusOS", "- dataHora: DateTime", "- observacao: String"],
        "metodos": [],
    },
    "Pagamento": {
        "atributos": ["- id: String", "- forma: String", "- valor: float", "- data: DateTime"],
        "metodos": [],
    },
    "Notificacao": {
        "atributos": ["- id: String", "- canal: String", "- mensagem: String", "- enviadaEm: DateTime", "- sucesso: boolean"],
        "metodos": [],
    },
    "Perfil": {"estereotipo": "enumeration", "atributos": ["ATENDENTE", "MECANICO", "PROPRIETARIO"], "metodos": None},
    "StatusOS": {
        "estereotipo": "enumeration",
        "atributos": ["EM_DIAGNOSTICO", "AGUARDANDO_APROVACAO", "ORCAMENTO_RECUSADO", "EM_EXECUCAO", "AGUARDANDO_PECA", "PRONTO", "ENTREGUE"],
        "metodos": None,
    },
    "SituacaoItem": {"estereotipo": "enumeration", "atributos": ["PENDENTE", "APROVADO", "RECUSADO"], "metodos": None},
}

# (origem, destino, tipo, mult_origem, mult_destino, rótulo)
RELACOES = [
    ("Oficina", "OrdemServico", "agregacao", "1", "*", "ordens"),
    ("Oficina", "Cliente", "agregacao", "1", "*", "clientes"),
    ("Oficina", "Usuario", "agregacao", "1", "*", "usuarios"),
    ("Oficina", "Peca", "agregacao", "1", "*", "pecas"),
    ("Oficina", "Servico", "agregacao", "1", "*", "servicos"),
    ("Oficina", "Veiculo", "agregacao", "1", "*", "veiculos"),
    ("Repositorio", "Oficina", "dependencia", "", "", "carrega / salva"),
    ("Cliente", "Veiculo", "associacao", "1", "1..*", "possui"),
    ("Veiculo", "OrdemServico", "associacao", "1", "*", "recebe"),
    ("Usuario", "OrdemServico", "associacao", "1", "*", "abre (atendente)"),
    ("Usuario", "OrdemServico", "associacao", "1", "*", "executa (mecânico)"),
    ("OrdemServico", "ItemOS", "composicao", "1", "*", "itens"),
    ("OrdemServico", "HistoricoStatus", "composicao", "1", "1..*", "historico"),
    ("OrdemServico", "Pagamento", "composicao", "1", "*", "pagamentos"),
    ("OrdemServico", "Notificacao", "composicao", "1", "*", "notificacoes"),
    ("ItemOS", "Peca", "associacao", "*", "0..1", "referencia"),
    ("ItemOS", "Servico", "associacao", "*", "0..1", "referencia"),
    ("HistoricoStatus", "Usuario", "associacao", "*", "0..1", "alterado por"),
    ("Usuario", "Perfil", "dependencia", "", "", ""),
    ("OrdemServico", "StatusOS", "dependencia", "", "", ""),
    ("ItemOS", "SituacaoItem", "dependencia", "", "", ""),
]


def rotulo(nome, c):
    e = html.escape
    linhas = ['<<TABLE BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3" BGCOLOR="#FFFFFF" COLOR="#2B3A55">']
    titulo = f'<B>{e(nome)}</B>'
    if c.get("estereotipo"):
        titulo = f'<FONT POINT-SIZE="9">«{e(c["estereotipo"])}»</FONT><BR/>' + titulo
    cor = "#DCE7F7" if c.get("estereotipo") != "enumeration" else "#EEE9FB"
    linhas.append(f'<TR><TD BGCOLOR="{cor}" ALIGN="CENTER">{titulo}</TD></TR>')
    attrs = "<BR ALIGN=\"LEFT\"/>".join(e(a) for a in c["atributos"]) + '<BR ALIGN="LEFT"/>'
    linhas.append(f'<HR/><TR><TD ALIGN="LEFT" BALIGN="LEFT">{attrs}</TD></TR>')
    if c["metodos"] is not None:
        mets = "<BR ALIGN=\"LEFT\"/>".join(e(m) for m in c["metodos"]) + '<BR ALIGN="LEFT"/>' if c["metodos"] else " "
        linhas.append(f'<HR/><TR><TD ALIGN="LEFT" BALIGN="LEFT">{mets}</TD></TR>')
    linhas.append("</TABLE>>")
    return "".join(linhas)


def gerar_dot():
    out = [
        "digraph OficinaOS {",
        '  graph [rankdir=TB, splines=true, nodesep=0.5, ranksep=0.7, fontname="Helvetica", pad=0.3, bgcolor="white"];',
        '  node [shape=plain, fontname="Helvetica", fontsize=10];',
        '  edge [fontname="Helvetica", fontsize=9, color="#4A5568", arrowsize=0.8];',
    ]
    for nome, c in CLASSES.items():
        out.append(f"  {nome} [label={rotulo(nome, c)}];")
    estilos = {
        "associacao": 'arrowhead=none',
        "agregacao": 'dir=back, arrowtail=odiamond',
        "composicao": 'dir=back, arrowtail=diamond',
        "dependencia": 'style=dashed, arrowhead=vee',
    }
    for o, d, tipo, mo, md, r in RELACOES:
        attrs = [estilos[tipo]]
        if r:
            attrs.append(f'label="{r}"')
        if mo:
            attrs.append(f'taillabel="{mo}"')
        if md:
            attrs.append(f'headlabel="{md}"')
        attrs.append("labeldistance=1.6")
        out.append(f"  {o} -> {d} [{', '.join(attrs)}];")
    out.append("  { rank=same; Repositorio; Oficina; }")
    out.append("  { rank=same; Perfil; StatusOS; SituacaoItem; }")
    out.append("}")
    return "\n".join(out)


if __name__ == "__main__":
    dot = gerar_dot()
    (AQUI / "diagrama-classes.dot").write_text(dot, encoding="utf-8")
    subprocess.run(["dot", "-Tpng", "-Gdpi=170", "-o", str(AQUI / "diagrama-classes.png"), str(AQUI / "diagrama-classes.dot")], check=True)
    subprocess.run(["dot", "-Tsvg", "-o", str(AQUI / "diagrama-classes.svg"), str(AQUI / "diagrama-classes.dot")], check=True)
    print("ok")
