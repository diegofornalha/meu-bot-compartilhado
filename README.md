# meu-bot-compartilhado

Os módulos do **meu-bot-compartilhado**, o **Claude Code Compartilhado (CCC)**: um produto de módulos do
[meu-bot](https://github.com/diegofornalha/meu-bot). O app que os abre é o
[meu-bot-compartilhado-app](https://github.com/diegofornalha/meu-bot-compartilhado-app), que entra direto na máquina
compartilhada e mostra a página Módulos dela.

## Módulos

| módulo | o que faz | página |
|---|---|---|
| `claude-code` | Mostra o Claude Code da máquina: a versão, a conta padrão (a do administrador, servida a todos) e as contas próprias de quem usa. Só lê; nenhuma chave aparece | `127.0.0.1:8875` |

Portas do produto: bloco `887x` (o app usa 8870 e 8871; as páginas dos módulos, de 8875 em diante).

Prova: `sh ferramentas/checar.sh` tem de terminar em `erros: 0`.

## O que tem aqui

```
modulos.json                 a ficha do produto e de cada módulo (o que a página Módulos mostra)
claude-code/                 a pasta do módulo (o `id` dele); por SSH só ela é copiada para a máquina
  config.sh                  ID e PORTA, divididos pelos três scripts
  instalar.sh                liga: copia serviço e página para a pasta do módulo na máquina e sobe a página
  desinstalar.sh             desliga: para a página; nunca apaga dados
  testar.sh                  "Testar conexão": termina em teste=ok ou teste=erro <motivo>
  servico/servidor.mjs       a página e a API, só em 127.0.0.1, só com o token (Node puro, sem npm)
  servico/licenca.mjs        confere o produto na licença da máquina (usado com EXIGE_LICENCA)
  pagina/                    index.html, app.js, style.css
  CHANGELOG.md               o que mudou em cada versão do módulo
ferramentas/checar.sh        a prova: sintaxe, versões e testes
ferramentas/entrar.mjs       prova e mescla as PRs prontas (rodado pelo workflow Entrar)
tests/modulos.test.mjs       o contrato do manifesto e uma instalação de verdade numa pasta temporária
.github/workflows/           Revisão Claude e Entrar
```

## As regras que o modelo já cumpre

- **A pasta do módulo se basta.** Neste Mac o app roda os scripts na cópia baixada; em outra máquina (Linux, ou o WSL
  de um Windows) ele copia **só a pasta do módulo** por SSH. Nada nos scripts olha para fora dela, e tudo roda em `sh`
  no macOS e no Linux.
- **A página só existe em `127.0.0.1` e só com o token.** O app cria o token ao ligar o módulo e passa o arquivo em
  `MODULO_PAGINA_TOKEN`. A primeira visita chega com `?token=`, vira cookie `HttpOnly` e o endereço fica limpo.
- **A página não fala com o app**, exceto por `window.open("/__meu-bot/acao?acao=chat&texto=…")`, que só preenche a
  caixa do chat.
- **Os dados ficam fora** da pasta do módulo e do repositório, em `~/.local/share/<produto>`: atualizar, baixar de novo
  ou desligar nunca apaga trabalho.
- **O instalador roda quantas vezes for preciso**: versão nova e opção salva chamam de novo.

O contrato completo do `modulos.json` (credenciais, opções, passos, ações da página) está em
[docs/guia/meu-bot-diego.md](https://github.com/diegofornalha/meu-bot/blob/main/docs/guia/meu-bot-diego.md) do meu-bot.

## Versões

`x.y.z`, uma por módulo, em três lugares sempre iguais: `versao` no `modulos.json` (é por ela que o app mostra
**Atualizar**), a seção de cima do `CHANGELOG.md` da pasta do módulo e a marca `<id>-v<versão>` no git (criada sozinha
ao mesclar). Mudança que precisa chegar a quem usa sobe a versão no mesmo commit: `z` para correção, `y` para coisa
nova, `x` para o que quebra dado ou uso antigo. O que está na `main` é o que o app baixa.

## PR entra sozinha

Como no meu-bot, nenhuma pessoa é gargalo: PR de quem é do repositório entra na `main` sem ninguém apertar botão.

- **Revisão Claude** (`revisao-pr.yml`) comenta a PR quando ela abre.
- **Entrar** (`entrar.yml` + `ferramentas/entrar.mjs`) roda ao fim da revisão e a cada commit, rótulo ou título novo:
  junta a PR com a `main` de agora, roda o `ferramentas/checar.sh` no resultado e, passando, mescla, apaga o branch e
  cria as marcas de versão.
- **Segura a PR:** rascunho, rótulo `nao-mesclar`, "NÃO MESCLAR" no título, conversa da revisão sem resolver, conflito
  ou checagem falhando. Depois de resolver as conversas: `gh workflow run entrar.yml`.
- **Quem pode:** a lista `AUTORES` do `ferramentas/entrar.mjs` e a do `revisao-pr.yml` (mantenha iguais).
- PR que mexe em `.github/workflows` entra à mão (o token do Actions não pode).

## Testar à mão, sem o app

```sh
D=$(mktemp -d); echo tokenDeTeste > "$D/pagina.token"
MODULO_DIR="$D" MODULO_PAGINA_TOKEN="$D/pagina.token" MODULO_DADOS="$D/dados" sh claude-code/instalar.sh
open "http://127.0.0.1:8845/?token=tokenDeTeste"
MODULO_DIR="$D" sh claude-code/testar.sh
MODULO_DIR="$D" sh claude-code/desinstalar.sh
```
