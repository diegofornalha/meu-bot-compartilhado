# Claude Code: o que mudou

Uma seção por versão, a mais nova em cima, em linguagem de quem usa. A versão de cima é a `versao` do módulo no
`modulos.json` (o `ferramentas/checar.sh` confere).

## 0.3.0

- O Claude Code da máquina compartilhada passa a trabalhar **no seu computador**: com "Este computador" ligado na
  lateral do app, ele cria e altera arquivos na pasta que você escolheu, e só nela.
- Com o módulo ligado, o agente não roda comandos nem grava arquivos na máquina compartilhada (precisa do backend
  1.18.13 do meu-bot; com um mais velho o módulo liga e o teste avisa que a trava ainda não vale).
- Se "Este computador" estiver desligado, o agente diz como ligar em vez de tentar outra coisa.
- A máquina precisa do MCP de SSH (comando `ssh-mcp-stdio`); sem ele o módulo não liga e diz o que falta.
- O teste também diz se a trava está valendo e se "Este computador" está ligado.
- Se você marcar "Deixar o Claude abrir aplicativos e pastas" em "Este computador", ele abre um aplicativo já
  instalado no seu computador pelo nome, mostra a pasta de trabalho no Finder e aponta um arquivo dela. Sem a opção
  marcada, ele explica como ligar. Abrir arquivos, links e programas gravados na pasta continua fora.
- "Qual versão do Claude Code está instalada nesta máquina?" continua tendo resposta: como o agente não roda mais
  comandos na máquina, ele diz a versão conferida ao ligar o módulo ou no último "Testar conexão", com a data.

## 0.2.0

- O módulo não tem mais página própria: as contas do Claude ficam na lateral do app, em Tutoriais › "Entrar no Claude"
  e "Mais contas do Claude". O botão Abrir sai.
- Ligar o módulo só marca que a máquina tem o Claude Code Compartilhado e confere que o Claude Code está instalado;
  nada fica rodando. Quem atualiza da 0.1.0 tem a página antiga parada e apagada sozinha.
- O teste diz a versão do Claude Code e se a máquina tem a conta padrão do administrador.

## 0.1.0

- Primeira versão: a página mostra a versão do Claude Code da máquina, a conta padrão e as suas contas.
