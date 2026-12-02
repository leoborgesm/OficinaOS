# OficinaOS

Sistema web de ordens de serviço (OS) para oficina mecânica de pequeno porte. É o MVP do projeto da disciplina **Engenharia de Software II** (FACOM39601, UFU, 2026/2), Prof. Fabiano Azevedo Dorça.

**Grupo:** Davi Rodrigues de Castro, Leonardo Borges Morais, Pedro Henrique de Oliveira Bezerra, Pedro Henrique Ferreira Borges Vaz e Pedro Henrique Oliveira Santos.

## O que o MVP faz

Cobre o ciclo completo de uma OS, como descrito nas 15 histórias de usuário da Entrega 01:

| Perfil | O que faz no sistema |
|---|---|
| Atendente | Cadastra clientes e veículos, abre OS e atribui o mecânico, envia o link do orçamento (copiar ou WhatsApp), registra pagamento e entrega |
| Mecânico | Vê as OS atribuídas a ele, registra diagnóstico, lança peças e serviços do catálogo, conclui o orçamento e atualiza o status |
| Cliente | Abre o link no celular, confirma a placa, aprova ou recusa cada item, acompanha o status e consulta o histórico do veículo |
| Proprietário | Vê o painel (OS por status, carros esperando aprovação há mais de 2 dias, faturamento do mês), cadastra mecânicos e mantém o catálogo |

## Como rodar

É um site estático em HTML, CSS e JavaScript (módulos ES), sem dependências.

```bash
python3 -m http.server 8000
# abra http://localhost:8000
```

Também roda direto pelo GitHub Pages (Settings → Pages → branch `main`, pasta raiz).

### Usuários de demonstração (senha `1234`)

| Perfil | E-mail |
|---|---|
| Atendente | recepcao@oficinaos.com |
| Mecânico | joao@oficinaos.com |
| Mecânico | marcos@oficinaos.com |
| Proprietário | dono@oficinaos.com |

Para testar a tela do cliente, entre como atendente, clique em **Enviar link** numa OS "Aguardando aprovação" e depois em **Ver como cliente**. A placa da OS de exemplo 2026-0003 é `RTY4B56`.

O link "Restaurar dados de demonstração", na tela de login, volta tudo ao estado inicial.

## Testes

As regras de negócio têm testes automatizados (11 casos cobrindo as regras principais: login, abertura de OS, orçamento, link do cliente, aprovação, status, pagamento e painel):

```bash
npm test   # ou: node --test tests/*.test.mjs
```

## Estrutura do código

```
index.html
css/estilo.css
js/modelo.js       classes de domínio (Usuario, Cliente, Veiculo, Peca, Servico,
                   OrdemServico, ItemOS, HistoricoStatus, Pagamento, Notificacao)
js/oficina.js      classe Oficina: fachada com os casos de uso
js/repositorio.js  persistência e dados de demonstração
js/app.js          telas e navegação
tests/             testes das regras de negócio (node:test)
docs/              diagrama de classes (gerado com docs/gerar_diagrama.py)
```

O diagrama de classes e a tabela de rastreabilidade (qual método implementa cada história) estão no documento da Entrega 02.

## Limitações conhecidas do MVP

- Os dados ficam no `localStorage` do navegador. O link do cliente funciona no mesmo navegador em que a OS foi criada; numa versão de produção os dados iriam para um banco no servidor.
- O envio do aviso de "Pronto" (US12) é simulado: a notificação é registrada na OS, mas nenhuma mensagem real é enviada.
- O botão "Abrir no WhatsApp" usa o link `wa.me` com a mensagem pronta; o envio é feito pelo atendente.
