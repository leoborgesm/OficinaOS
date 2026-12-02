"""Gera Entrega02_OficinaOS.docx no mesmo padrão visual da Entrega 01."""
import sys
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

FIG = sys.argv[1]
DIAGRAMA = sys.argv[2]
SAIDA = sys.argv[3]
VIDEO = sys.argv[4] if len(sys.argv) > 4 else "[LINK DO VÍDEO]"
REPO = "https://github.com/leoborgesm/OficinaOS"
APP = "https://leoborgesm.github.io/OficinaOS/"
FONTE = "Arial"

doc = Document()
sec = doc.sections[0]
sec.page_height, sec.page_width = Cm(29.7), Cm(21)
sec.top_margin, sec.left_margin, sec.bottom_margin, sec.right_margin = Cm(3), Cm(3), Cm(2), Cm(2)

st = doc.styles["Normal"]
st.font.name = FONTE
st.font.size = Pt(12)
st.element.rPr.rFonts.set(qn("w:eastAsia"), FONTE)
st.paragraph_format.space_after = Pt(0)
st.paragraph_format.space_before = Pt(0)


def par(texto="", negrito=False, alinh=WD_ALIGN_PARAGRAPH.JUSTIFY, recuo=True, espaco=1.5, tam=12, depois=6, antes=0):
    p = doc.add_paragraph()
    p.alignment = alinh
    pf = p.paragraph_format
    pf.line_spacing = espaco
    pf.space_after = Pt(depois)
    pf.space_before = Pt(antes)
    if recuo:
        pf.first_line_indent = Cm(1.25)
    if texto:
        adicionar_texto(p, texto, negrito, tam)
    return p


def adicionar_texto(p, texto, negrito=False, tam=12):
    # suporta **negrito** simples
    partes = texto.split("**")
    for i, t in enumerate(partes):
        if not t:
            continue
        r = p.add_run(t)
        r.bold = negrito or (i % 2 == 1)
        r.font.size = Pt(tam)
        r.font.name = FONTE


def titulo(texto, nivel=1):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.space_before = Pt(18 if nivel == 1 else 12)
    pf.space_after = Pt(12)
    pf.line_spacing = 1.5
    pf.keep_with_next = True
    r = p.add_run(texto)
    r.bold = True
    r.font.size = Pt(12)
    r.font.name = FONTE
    return p


def topico(texto):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.left_indent = Cm(1.0)
    pf.first_line_indent = Cm(-0.5)
    pf.line_spacing = 1.5
    pf.space_after = Pt(2)
    adicionar_texto(p, "•  " + texto)


def legenda_acima(texto):
    p = par(texto, alinh=WD_ALIGN_PARAGRAPH.CENTER, recuo=False, espaco=1.0, tam=10, depois=4, antes=6)
    p.paragraph_format.keep_with_next = True


def fonte(texto="Fonte: Elaborado pelos autores (2026)."):
    par(texto, alinh=WD_ALIGN_PARAGRAPH.CENTER, recuo=False, espaco=1.0, tam=10, depois=12, antes=4)


def borda_celulas(tabela):
    tbl = tabela._tbl
    tblPr = tbl.tblPr
    bordas = OxmlElement("w:tblBorders")
    for b in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{b}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "4")
        el.set(qn("w:color"), "000000")
        bordas.append(el)
    tblPr.append(bordas)


def sombrear(celula, cor="D9D9D9"):
    tcPr = celula._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), cor)
    tcPr.append(shd)


def repetir_cabecalho(linha):
    trPr = linha._tr.get_or_add_trPr()
    el = OxmlElement("w:tblHeader")
    el.set(qn("w:val"), "true")
    trPr.append(el)


def quadro(cabecalho, linhas, larguras, tam=9.5):
    t = doc.add_table(rows=1, cols=len(cabecalho))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    borda_celulas(t)
    for i, h in enumerate(cabecalho):
        c = t.rows[0].cells[i]
        c.text = ""
        r = c.paragraphs[0].add_run(h)
        r.bold = True
        r.font.size = Pt(tam)
        sombrear(c)
    repetir_cabecalho(t.rows[0])
    for linha in linhas:
        nova_linha = t.add_row()
        trPr = nova_linha._tr.get_or_add_trPr(); cs = OxmlElement("w:cantSplit"); cs.set(qn("w:val"), "true"); trPr.append(cs)
        cells = nova_linha.cells
        for i, v in enumerate(linha):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            for j, bloco in enumerate(str(v).split("\n")):
                if j:
                    p = cells[i].add_paragraph()
                adicionar_texto(p, bloco, tam=tam)
    tblPr = t._tbl.tblPr
    tblW = OxmlElement("w:tblW"); tblW.set(qn("w:w"), str(int(sum(larguras) * 567))); tblW.set(qn("w:type"), "dxa"); tblPr.append(tblW)
    lay = OxmlElement("w:tblLayout"); lay.set(qn("w:type"), "fixed"); tblPr.append(lay)
    grid = t._tbl.tblGrid
    for i, gc in enumerate(grid.findall(qn("w:gridCol"))):
        gc.set(qn("w:w"), str(int(larguras[i] * 567)))
    for i, w in enumerate(larguras):
        t.columns[i].width = Cm(w)
    for row in t.rows:
        for i, w in enumerate(larguras):
            row.cells[i].width = Cm(w)
    return t


def figura(caminho, largura_cm, legenda_txt):
    legenda_acima(legenda_txt)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    from PIL import Image
    w, h = Image.open(caminho).size
    max_h = 19.0 if caminho != DIAGRAMA else 23.3
    if largura_cm * h / w > max_h:
        p.add_run().add_picture(caminho, height=Cm(max_h))
    else:
        p.add_run().add_picture(caminho, width=Cm(largura_cm))
    fonte()


def quebra():
    doc.add_paragraph().add_run().add_break(WD_BREAK.PAGE)


def numero_pagina(secao):
    secao.footer.is_linked_to_previous = False
    secao.header.is_linked_to_previous = False
    p = secao.header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    r = p.add_run()
    for tipo, txt in (("begin", None), (None, "PAGE"), ("end", None)):
        if tipo:
            el = OxmlElement("w:fldChar")
            el.set(qn("w:fldCharType"), tipo)
        else:
            el = OxmlElement("w:instrText")
            el.set(qn("xml:space"), "preserve")
            el.text = txt
        r._r.append(el)
    r.font.size = Pt(10)


# ------------------------------------------------------------------ capa
def centro(texto, negrito=False, antes=0, depois=0, tam=12):
    p = par(texto, negrito=negrito, alinh=WD_ALIGN_PARAGRAPH.CENTER, recuo=False, espaco=1.5, tam=tam, depois=depois, antes=antes)
    return p


centro("UNIVERSIDADE FEDERAL DE UBERLÂNDIA", negrito=True)
for i, nome in enumerate(["DAVI RODRIGUES DE CASTRO", "LEONARDO BORGES MORAIS", "PEDRO HENRIQUE DE OLIVEIRA BEZERRA",
                          "PEDRO HENRIQUE FERREIRA BORGES VAZ", "PEDRO HENRIQUE OLIVEIRA SANTOS"]):
    centro(nome, antes=96 if i == 0 else 0)
centro("OFICINAOS: SISTEMA DE ORDENS DE SERVIÇO PARA OFICINA MECÂNICA", negrito=True, antes=150)
centro("Entrega 02 do Projeto da Disciplina de Engenharia de Software")
centro("UBERLÂNDIA", antes=190)
centro("2026")

# ------------------------------------------------------------------ sumário
nova = doc.add_section(WD_SECTION.NEW_PAGE)
centro("SUMÁRIO", negrito=True, depois=12)
sumario = [
    ("1 INTRODUÇÃO", 0), ("2 MODELO DE CLASSES", 0), ("2.1 Do modelo conceitual ao modelo de classes", 1),
    ("2.2 Diagrama de classes", 1), ("2.3 Descrição das classes", 1), ("2.4 Regras de negócio nos métodos", 1),
    ("3 RASTREABILIDADE DE REQUISITOS", 0), ("4 PRODUTO FINAL (MVP)", 0), ("4.1 Tecnologias e arquitetura", 1),
    ("4.2 Telas do MVP", 1), ("4.3 Testes automatizados", 1), ("4.4 Como acessar", 1), ("4.5 Limitações desta versão", 1),
    ("5 LINKS DA ENTREGA", 0),
]
for item, nivel in sumario:
    p = par(item, negrito=(nivel == 0), alinh=WD_ALIGN_PARAGRAPH.LEFT, recuo=False, espaco=1.5, depois=0)

# ------------------------------------------------------------------ corpo
corpo = doc.add_section(WD_SECTION.NEW_PAGE)
numero_pagina(corpo)

titulo("1 INTRODUÇÃO")
par("Esta entrega continua o projeto do OficinaOS, o sistema web de ordens de serviço (OS) para oficinas mecânicas de pequeno porte definido na Entrega 01. "
    "Ela traz dois resultados: o modelo de classes do sistema, com a indicação de quais métodos implementam cada história de usuário, e o produto final, "
    "um MVP (Minimum Viable Product) funcional que cobre as 15 histórias do backlog.")
par("O modelo de classes foi derivado do modelo conceitual da Entrega 01 e é o mesmo usado no código do MVP: cada classe do diagrama existe no "
    "código-fonte com os atributos e métodos mostrados. Assim, a tabela de rastreabilidade da Seção 3 aponta para métodos que podem ser conferidos "
    "diretamente no repositório.")

titulo("2 MODELO DE CLASSES")
titulo("2.1 Do modelo conceitual ao modelo de classes", 2)
par("O ponto de partida foram as 10 entidades do diagrama entidade-relacionamento (Cliente, Veiculo, Usuario, OrdemServico, ItemOS, Peca, Servico, "
    "HistoricoStatus, Pagamento e Notificacao). Todas viraram classes de domínio. Na passagem do modelo conceitual para o modelo de projeto, foram "
    "tomadas as seguintes decisões:")
topico("**Chaves estrangeiras viraram associações.** Os campos como veiculo_id e mecanico_id passaram a ser relacionamentos entre objetos, com as mesmas cardinalidades do Quadro 7 da Entrega 01.")
topico("**Usuario continua sendo uma classe só.** Atendente, mecânico e proprietário são diferenciados pelo atributo perfil, como no modelo conceitual. O método podeAcessar() decide quais funções cada perfil enxerga (US01).")
topico("**OrdemServico é a classe central e concentra as regras do ciclo de vida da OS.** Itens, histórico de status, pagamentos e notificações só existem dentro de uma OS, por isso aparecem como composição.")
topico("**Status e situação viraram enumerações.** StatusOS lista os sete estados da OS e SituacaoItem os três estados de um item do orçamento. Perfil também virou enumeração.")
topico("**Foram criadas duas classes que não estão no modelo conceitual.** Oficina é uma fachada que reúne os casos de uso e as coleções de objetos; Repositorio cuida de salvar e carregar os dados. Elas não guardam dados de negócio próprios, mas organizam o código.")
topico("**Atributos derivados viraram métodos.** O valor_total da OS, por exemplo, passou a ser calculado pelos métodos calcularTotal() e totalAprovado(), evitando que o total fique desatualizado quando o cliente recusa um item.")

titulo("2.2 Diagrama de classes", 2)
par("A Figura 1 mostra o diagrama de classes completo, na notação UML. Os sinais + e – indicam métodos e atributos públicos e privados; "
    "o losango vazio indica agregação, o losango cheio indica composição e a linha tracejada indica dependência.")
figura(DIAGRAMA, 16.0, "Figura 1 – Diagrama de classes do OficinaOS")
par("A versão em alta resolução do diagrama (PNG e SVG) está na pasta docs do repositório do projeto.", recuo=True)

titulo("2.3 Descrição das classes", 2)
legenda_acima("Quadro 1 – Classes do modelo e suas responsabilidades")
quadro(["Classe", "Responsabilidade", "Origem"], [
    ["Oficina", "Fachada do sistema. Guarda as coleções de usuários, clientes, veículos, catálogo e OS e oferece um método para cada caso de uso (abrir OS, enviar orçamento, gerar painel etc.).", "Nova"],
    ["Repositorio", "Salva e carrega o estado da Oficina. No MVP usa o armazenamento local do navegador.", "Nova"],
    ["Usuario", "Pessoa da oficina que usa o sistema. Autentica, controla o acesso por perfil e pode ser desativada.", "Entidade Usuario"],
    ["Cliente", "Dono do veículo. Valida os dados obrigatórios e informa se tem contato válido para receber o link.", "Entidade Cliente"],
    ["Veiculo", "Carro atendido. Normaliza a placa e informa a última quilometragem registrada.", "Entidade Veiculo"],
    ["OrdemServico", "Atendimento de um veículo. Controla o ciclo de vida: diagnóstico, orçamento, código de acesso, decisão do cliente, status, pagamento e encerramento.", "Entidade OrdemServico"],
    ["ItemOS", "Peça, serviço ou item manual do orçamento. Calcula o subtotal e guarda a decisão do cliente.", "Entidade ItemOS"],
    ["Peca / Servico", "Itens do catálogo com preço. Mudanças de preço valem só para orçamentos futuros.", "Entidades Peca e Servico"],
    ["HistoricoStatus", "Registro de cada mudança de status, com data, hora, usuário e observação.", "Entidade HistoricoStatus"],
    ["Pagamento", "Valor recebido e forma de pagamento. Uma OS pode ter vários (pagamento parcial ou dividido).", "Entidade Pagamento"],
    ["Notificacao", "Aviso enviado ao cliente quando a OS fica pronta, com o canal e o resultado do envio.", "Entidade Notificacao"],
    ["Perfil, StatusOS, SituacaoItem", "Enumerações com os valores permitidos para perfil do usuário, status da OS e situação do item.", "Atributos do modelo conceitual"],
], [3.4, 9.6, 3.0])
fonte()

titulo("2.4 Regras de negócio nos métodos", 2)
par("As extensões dos casos de uso da Entrega 01 foram implementadas como validações dentro dos métodos. Quando uma regra é violada, o método "
    "lança um erro de negócio e a tela mostra a mensagem ao usuário. O Quadro 2 traz os principais exemplos.")
legenda_acima("Quadro 2 – Extensões dos casos de uso implementadas nos métodos")
quadro(["Caso de uso / extensão", "Método", "Comportamento"], [
    ["UC01 2a e 2b", "Oficina.autenticar()", "Recusa e-mail ou senha incorretos e bloqueia usuário inativo."],
    ["UC02 2a e 3a", "Oficina.cadastrarCliente(), cadastrarVeiculo()", "Não aceita CPF nem placa repetidos."],
    ["UC04 2a", "Peca.alterarPreco(), Servico.alterarPreco()", "Recusa preço zero ou negativo."],
    ["UC05 2a e 3a", "Oficina.abrirOS(), Veiculo.ultimaQuilometragem()", "Avisa se o veículo já tem OS aberta e pede confirmação se a quilometragem for menor que a última."],
    ["UC07 2b e 4a", "ItemOS (construtor), OrdemServico.concluirOrcamento()", "Recusa quantidade zero e não conclui orçamento sem itens."],
    ["UC08 1a", "OrdemServico.gerarCodigoAcesso()", "No reenvio, devolve o mesmo código de acesso."],
    ["UC09 2a e 3a", "OrdemServico.registrarDecisao()", "Não deixa responder duas vezes; se todos os itens forem recusados, a OS vai para \"Orçamento recusado\"."],
    ["UC10 2b", "OrdemServico.atualizarStatus(), statusPermitidos()", "Só aceita transições válidas para a etapa atual."],
    ["UC13 2a e 3a", "OrdemServico.podeEncerrar(), saldoDevedor(), encerrar()", "Não encerra com itens pendentes; pagamento parcial mantém a OS aberta."],
    ["UC16 3a", "Oficina.validarAcessoCliente()", "Depois de 5 placas erradas, bloqueia o link por 15 minutos."],
], [3.0, 5.6, 7.4])
fonte()

titulo("3 RASTREABILIDADE DE REQUISITOS")
par("O Quadro 3 liga cada história de usuário da Entrega 01 aos métodos que a implementam. Os métodos da classe Oficina são o ponto de entrada "
    "chamado pelas telas; eles delegam as regras para os métodos das classes de domínio listados na mesma linha. No código-fonte, os métodos "
    "trazem comentários com o identificador da história que implementam (por exemplo, // US07).")
legenda_acima("Quadro 3 – Rastreabilidade entre histórias de usuário e métodos")
rastreio = [
    ["US01", "Entrar com e-mail e senha e ver só as funções do perfil", "Oficina.autenticar()\nUsuario.autenticar()\nUsuario.podeAcessar()"],
    ["US02", "Cadastrar clientes e seus veículos", "Oficina.cadastrarCliente()\nOficina.cadastrarVeiculo()\nOficina.buscarClientes()\nCliente.validar()"],
    ["US03", "Cadastrar os mecânicos da oficina", "Oficina.cadastrarMecanico()\nOficina.desativarMecanico()\nUsuario.desativar()"],
    ["US04", "Manter catálogo de peças e serviços com preços", "Oficina.cadastrarPeca()\nOficina.cadastrarServico()\nPeca.alterarPreco()\nServico.alterarPreco()"],
    ["US05", "Abrir OS com queixa e quilometragem e atribuir a um mecânico", "Oficina.abrirOS()\nOficina.gerarNumeroOS()\nOficina.osEmAbertoDoVeiculo()\nVeiculo.ultimaQuilometragem()"],
    ["US06", "Ver a lista de OS atribuídas ao mecânico", "Oficina.listarOSDoMecanico()"],
    ["US07", "Registrar diagnóstico e lançar peças e serviços", "Oficina.lancarItem()\nOrdemServico.registrarDiagnostico()\nOrdemServico.adicionarItem() / removerItem()\nOrdemServico.calcularTotal()\nOrdemServico.concluirOrcamento()\nItemOS.subtotal()"],
    ["US08", "Enviar o orçamento ao cliente por link", "Oficina.enviarOrcamento()\nOrdemServico.gerarCodigoAcesso()\nOrdemServico.registrarEnvio()"],
    ["US09", "Aprovar ou recusar cada item do orçamento", "Oficina.validarAcessoCliente() (UC16)\nOficina.responderOrcamento()\nOrdemServico.validarPlaca()\nOrdemServico.registrarDecisao()\nOrdemServico.totalAprovado()\nItemOS.aprovar() / recusar()"],
    ["US10", "Atualizar o status da OS", "Oficina.atualizarStatus()\nOrdemServico.atualizarStatus()\nOrdemServico.statusPermitidos()\nOrdemServico.mudarStatus()"],
    ["US11", "Acompanhar o status do veículo pelo link", "Oficina.validarAcessoCliente() (UC16)\nOrdemServico.linhaDoTempo()\nOrdemServico.totalAprovado()"],
    ["US12", "Ser avisado quando o veículo estiver pronto", "Oficina.notificarCliente()\nOrdemServico.adicionarNotificacao()\nCliente.temContatoValido()"],
    ["US13", "Registrar o pagamento e a entrega do veículo", "Oficina.registrarPagamento()\nOficina.encerrarOS()\nOrdemServico.podeEncerrar()\nOrdemServico.registrarPagamento()\nOrdemServico.totalPago() / saldoDevedor()\nOrdemServico.encerrar()"],
    ["US14", "Consultar o histórico de serviços do veículo", "Oficina.validarAcessoCliente() (UC16)\nOficina.historicoDoVeiculo()"],
    ["US15", "Ver painel com OS em aberto, aguardando aprovação e faturamento", "Oficina.gerarPainel()"],
]
quadro(["ID", "História de usuário (resumo)", "Métodos que implementam"], rastreio, [1.4, 6.6, 8.0])
fonte()

titulo("4 PRODUTO FINAL (MVP)")
titulo("4.1 Tecnologias e arquitetura", 2)
par("O MVP é uma aplicação web feita com HTML, CSS e JavaScript puro (módulos ES), sem frameworks nem dependências externas. Ele roda direto "
    "no navegador, o que permite publicar o sistema gratuitamente pelo GitHub Pages. O código está dividido em quatro camadas, que seguem o modelo de classes:")
legenda_acima("Quadro 4 – Organização do código-fonte")
quadro(["Arquivo", "Conteúdo"], [
    ["js/modelo.js", "Classes de domínio e enumerações (Usuario, Cliente, Veiculo, Peca, Servico, OrdemServico, ItemOS, HistoricoStatus, Pagamento, Notificacao)."],
    ["js/oficina.js", "Classe Oficina, com um método por caso de uso."],
    ["js/repositorio.js", "Classe Repositorio e os dados de demonstração."],
    ["js/app.js", "Telas e navegação. Só chama métodos da Oficina e das classes de domínio; não contém regra de negócio."],
    ["tests/regras.test.mjs", "Testes automatizados das regras de negócio."],
], [4.2, 11.8])
fonte()
par("As telas da oficina foram pensadas para computador e as do cliente para celular, como no protótipo de baixa fidelidade da Entrega 01.")

titulo("4.2 Telas do MVP", 2)
par("As figuras a seguir mostram o fluxo completo de uma OS no MVP, na mesma ordem do vídeo de demonstração.")
figs = [
    ("03-nova-os.png", "Figura 2 – Abertura de OS pela atendente (US02 e US05)", 14.5),
    ("05-orcamento.png", "Figura 3 – Diagnóstico e orçamento lançados pelo mecânico (US07)", 14.5),
    ("06-link.png", "Figura 4 – Lista de OS com o link do orçamento pronto para envio (US08)", 14.5),
    ("07-cliente-orcamento.png", "Figura 5 – Cliente aprovando ou recusando cada item (US09)", 13.0),
    ("08-cliente-acompanhamento.png", "Figura 6 – Acompanhamento do veículo pelo link (US11)", 13.0),
    ("09-status-pronto.png", "Figura 7 – Linha do tempo da OS e aviso de \"Pronto\" ao cliente (US10 e US12)", 14.5),
    ("10-pagamento.png", "Figura 8 – Pagamento em duas formas e encerramento da OS (US13)", 14.5),
    ("11-historico.png", "Figura 9 – Histórico de serviços do veículo (US14)", 13.0),
    ("12-painel.png", "Figura 10 – Painel gerencial do proprietário (US15)", 14.5),
]
for arq, leg, larg in figs:
    figura(f"{FIG}/{arq}", larg, leg)

titulo("4.3 Testes automatizados", 2)
par("Como visto na disciplina, as regras de negócio têm testes automatizados de unidade. São 16 casos de teste, escritos com o executor de testes "
    "nativo do Node.js (node:test), que verificam, entre outros: login de usuário inativo, validação de CPF e placa, cadastro de cliente e veículo sem deixar registro incompleto, bloqueio de segunda OS aberta para o mesmo veículo, "
    "orçamento sem itens, reenvio do link com o mesmo código, bloqueio após 5 placas erradas, aprovação parcial e recusa total do orçamento, "
    "transições de status inválidas, pagamento parcial, pagamento acima do saldo e faturamento do painel. Todos passam na versão entregue (comando npm test).")

titulo("4.4 Como acessar", 2)
par("O sistema já vem com dados de demonstração. Na tela de login, basta clicar em um dos usuários abaixo; todos usam a senha 1234.")
legenda_acima("Quadro 5 – Usuários de demonstração")
quadro(["Perfil", "E-mail", "Senha"], [
    ["Atendente", "recepcao@oficinaos.com", "1234"],
    ["Mecânico", "joao@oficinaos.com", "1234"],
    ["Mecânico", "marcos@oficinaos.com", "1234"],
    ["Proprietário", "dono@oficinaos.com", "1234"],
], [4.0, 8.0, 4.0])
fonte()
par("Para ver a tela do cliente, entre como atendente, clique em \"Enviar link\" em uma OS com status \"Aguardando aprovação\" e depois em "
    "\"Ver como cliente\". A placa da OS de exemplo 2026-0003 é RTY4B56. O link \"Restaurar dados de demonstração\", na tela de login, "
    "volta o sistema ao estado inicial.")

titulo("4.5 Limitações desta versão", 2)
topico("Os dados ficam salvos no navegador (localStorage). Por isso, o link do cliente funciona no mesmo navegador em que a OS foi criada. Em uma versão de produção, os dados iriam para um banco de dados em um servidor, sem mudança nas classes de domínio, só na classe Repositorio.")
topico("O aviso de \"Pronto\" (US12) é simulado: a notificação é registrada na OS e aparece na tela, mas nenhuma mensagem real é enviada.")
topico("O envio do link pelo WhatsApp (US08) abre o WhatsApp com a mensagem pronta, e o envio é feito pela atendente.")

titulo("5 LINKS DA ENTREGA")
legenda_acima("Quadro 6 – Links do produto final")
quadro(["Item", "Link"], [
    ["2.1 Vídeo de apresentação do MVP", VIDEO],
    ["2.2 Código-fonte (GitHub)", REPO],
    ["Sistema publicado", APP],
], [6.0, 10.0], tam=10)
fonte()

doc.save(SAIDA)
print("ok", SAIDA)
