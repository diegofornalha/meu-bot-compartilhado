# meu-bot-compartilhado

Os módulos do **meu-bot-compartilhado**, o **Claude Code Compartilhado (CCC)**: um produto de módulos do
[meu-bot](https://github.com/diegofornalha/meu-bot). O app que os abre é o
[meu-bot-compartilhado-app](https://github.com/diegofornalha/meu-bot-compartilhado-app), que entra direto na máquina
compartilhada e mostra a página Módulos dela.

## Módulos

| módulo | o que faz | página |
|---|---|---|
| `claude-code` | Faz o Claude Code da máquina compartilhada trabalhar no computador da pessoa (MCP de SSH `computador`, pela ponte "Este computador" do app) e tira do agente as ferramentas que gravariam na máquina. Não deixa nada rodando; nenhuma chave é lida | não tem |
| `navegador` | Com o Navegador do agente (`meu-bot-navegador`, vendido à parte no Marketplace para o meu-bot e o Compartilhado; o super admin já o tem, e o Pro também o libera), o Navegador aparece na lateral do app e o agente navega por você nele. O módulo grava as regras do agente num `turno.json` com o produto do adicional (o backend só as junta ao turno de quem o tem) e o teste diz se a máquina está pronta. Precisa do backend 1.18.26 | não tem |

As contas do Claude são de todos os participantes: as do administrador e a que cada um entra, todas num rodízio só
que atende todos (0.6.0). Elas aparecem no próprio meu-bot, na lateral **Tutoriais**: "Entrar no Claude" e "Mais
contas do Claude", onde fica o botão "Adicionar a minha conta ao rodízio". Por isso o módulo não tem página desde a
0.2.0. Para participar: o módulo pago e pelo menos uma conta do Claude própria (Pro, Max ou Team) no rodízio; a
cortesia do módulo dispensa os dois até o prazo dela.

### Como o agente chega ao computador da pessoa (0.3.0)

O `instalar.sh` grava na pasta do módulo na máquina (`~/.local/share/meu-bot/modulos/claude-code/`) os dois arquivos
que o backend do meu-bot lê a cada turno do perfil `agente` (`backend-colima/modulos.js`) e um que o agente lê:

- `turno.json`: o MCP `computador` (`ssh-mcp-stdio`, com `SSH_MCP_KNOWN_HOSTS` apontando, em caminho absoluto da home
  de quem instala, para `~/.local/share/meu-bot/ponte-local/known_hosts`), a lista `bloqueadas` (comando, escrita e
  subagente do Claude Code; do MCP, o que levaria arquivo de uma máquina para a outra ou abriria porta ou dispositivo dela) e
  `regras: "regras.md"`. A lista está no `config.sh` (`BLOQUEADAS`).
- `regras.md`: o que o Claude Code segue (ler o `ponte.json` que o app grava, conectar com `ssh_connect`, trabalhar só
  na pasta escolhida, nunca gravar na máquina, e o que dizer quando "Este computador" está desligado). O backend corta
  em 8000 caracteres; o teste do repositório segura em 6000.

- `maquina.json`: `{ claudeCode, backend, lidaEm }`. Com o Bash da máquina bloqueado, é daqui que o agente responde
  "qual versão do Claude Code está instalada?", dizendo a data da leitura. O instalador grava e o "Testar conexão"
  regrava.

`bloqueadas` só vale no backend 1.18.13 ou mais novo. Com um mais velho o módulo liga do mesmo jeito, e o instalador
e o "Testar conexão" avisam que o agente ainda consegue gravar na máquina. Desligar apaga os três arquivos.

Portas do produto: bloco `887x` (o app usa 8870 e 8871; página de módulo, se um dia houver, de 8875 em diante).

Prova: `sh ferramentas/checar.sh` tem de terminar em `erros: 0`.

## O que tem aqui

```
modulos.json                 a ficha do produto e de cada módulo (o que a página Módulos mostra)
claude-code/                 a pasta do módulo (o `id` dele); por SSH só ela é copiada para a máquina
  config.sh                  o ID, a lista de ferramentas bloqueadas, o turno.json e a limpeza dos restos da 0.1.0,
                             divididos pelos três scripts
  instalar.sh                liga: confere os comandos node, claude e ssh-mcp-stdio; grava turno.json, regras.md e
                             maquina.json;
                             não sobe nada
  desinstalar.sh             desliga: apaga turno.json e regras.md, limpa restos; nunca apaga dados nem mexe em conta
  testar.sh                  "Testar conexão": a versão do claude, a conta padrão, o MCP de SSH, o turno.json, a
                             trava (versão do backend) e se "Este computador" está ligado; termina em teste=ok ou
                             teste=erro <motivo>
  regras.md                  as regras do agente, copiadas para a máquina na instalação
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
- **Nenhum módulo tem página hoje.** Sem `pagina` no `modulos.json` o app não mostra **Abrir** nem cria token. Um
  módulo que voltar a ter página segue o contrato do guia abaixo (só em `127.0.0.1`, só com o token do app).
- **Nenhum segredo sai.** O teste diz se a máquina tem a conta padrão (`~/.local/share/meu-bot/claude-global.json`)
  só pela presença do arquivo: nunca lê a chave nem o endereço. Da ponte, só diz ligado ou desligado.
- **Nada do trabalho fica na máquina compartilhada.** O `turno.json` tira do agente comando e escrita locais; o
  trabalho vai para a pasta que a pessoa escolheu no computador dela.
- **Desligar não apaga nada de quem usa**: o Claude Code, as contas, a ponte e os dados da máquina ficam como
  estavam; saem só o `turno.json` e o `regras.md` do módulo.
- **O instalador roda quantas vezes for preciso**: versão nova e opção salva chamam de novo. Vindo da 0.1.0, ele para
  a página antiga e apaga o que ela deixou na pasta do módulo.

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
- **Checar** (`checar.yml`) roda o `ferramentas/checar.sh` em toda PR, rascunho incluído, no Node 22, 24 e 26.
- **Entrar** (`entrar.yml` + `ferramentas/entrar.mjs`) roda ao fim da revisão e a cada commit, rótulo ou título novo:
  junta a PR com a `main` de agora, roda o `ferramentas/checar.sh` no resultado e, passando, mescla, apaga o branch e
  cria as marcas de versão.
- **Segura a PR:** rascunho, rótulo `nao-mesclar`, "NÃO MESCLAR" no título, conversa da revisão sem resolver, conflito
  ou checagem falhando. Depois de resolver as conversas: `gh workflow run entrar.yml`.
- **Quem pode:** a lista `AUTORES` do `ferramentas/entrar.mjs` e a do `revisao-pr.yml` (mantenha iguais).
- PR que mexe em `.github/workflows` entra à mão (o token do Actions não pode).

## Testar à mão, sem o app

```sh
D=$(mktemp -d)
MODULO_DIR="$D" sh claude-code/instalar.sh
MODULO_DIR="$D" sh claude-code/testar.sh
MODULO_DIR="$D" sh claude-code/desinstalar.sh
```
