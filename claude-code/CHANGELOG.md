# Claude Code: o que mudou

Uma seção por versão, a mais nova em cima, em linguagem de quem usa. A versão de cima é a `versao` do módulo no
`modulos.json` (o `ferramentas/checar.sh` confere).

## 0.7.0

- Com o adicional Navegador do agente, o Claude Code passa a usar o Navegador do app quando ele está ligado para o
  agente (o 🤖 do Navegador). Sem o adicional, nada muda. O módulo Navegador do agente traz as regras e o teste.

## 0.6.0

- O Claude Code Compartilhado passa a ser de fato compartilhado: cada participante entra com uma conta do Claude
  dele (Pro, Max ou Team) e ela passa a atender todos, em rodízio, junto com as do administrador. Responde sempre a
  conta com mais folga de limite.
- Para participar são dois pré-requisitos: o módulo pago e pelo menos uma conta do Claude sua no rodízio. Quem está
  em cortesia usa sem os dois até o fim do prazo dela.
- Depois de entrar, só o administrador tira a conta do rodízio. O administrador vê o e-mail da conta; os outros
  participantes veem só o número dela ("Conta 3").
- Para entrar com a conta: Tutoriais › Mais contas do Claude › Adicionar a minha conta ao rodízio. Precisa do app
  com essa novidade.

## 0.5.0

- Dá para chamar o suporte pelo chat: escreva "permitir suporte" e o agente responde com um link. Clicando nele, o
  app pede a sua confirmação e deixa quem dá suporte entrar no app (ver a tela, ler o registro, mexer no app com
  você). Fica ligado até você desligar em Configurações › Suporte ou fechar o app. Precisa do app com essa novidade;
  num app mais antigo o link abre uma página do site que explica como atualizar.

## 0.4.0

- Também no Windows: com "Este computador" ligado no app do Windows, o agente trabalha na pasta que você escolheu
  (os comandos rodam num Linux só dele, preparado pelo app, e os arquivos aparecem na sua pasta). No acesso completo,
  ele alcança os seus discos e abre programas do Windows. Precisa do app com a ponte do Windows.

## 0.3.1

- Dá para pedir o acesso completo pelo chat: quando o pedido precisa sair da pasta (abrir um aplicativo, mexer em
  outro lugar), ou quando você pede "muda para acesso completo", o agente responde com um link. Clicando nele, o app
  pede a sua confirmação e liga. Para voltar, peça "volta para só a pasta" e clique no link da resposta. Precisa do
  app com essa novidade; num app mais antigo o link só abre o site.

## 0.3.0

- O Claude Code da máquina compartilhada passa a trabalhar **no seu computador**: com "Este computador" ligado na
  lateral do app, ele cria e altera arquivos na pasta que você escolheu, e só nela.
- Com o módulo ligado, o agente não roda comandos nem grava arquivos na máquina compartilhada (precisa do backend
  1.18.13 do meu-bot; com um mais velho o módulo liga e o teste avisa que a trava ainda não vale).
- Se "Este computador" estiver desligado, o agente diz como ligar em vez de tentar outra coisa.
- A máquina precisa do MCP de SSH (comando `ssh-mcp-stdio`); sem ele o módulo não liga e diz o que falta.
- O teste também diz se a trava está valendo e se "Este computador" está ligado.
- Se você ligar o **acesso completo** em "Este computador", ele roda comandos no computador inteiro e abre
  aplicativos ("abre a Calculadora"); antes de apagar, instalar ou mexer fora da pasta no que não criou, ele confirma
  com você. Sem o acesso completo, ele explica onde ligar em vez de só recusar.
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
