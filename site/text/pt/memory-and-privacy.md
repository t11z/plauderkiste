---
title: Memória e privacidade
lead: O que os personagens lembram, o que o seu servidor guarda e por quanto tempo, e o que sai de casa.
knurr: O que se diz neste navio fica neste navio. A não ser que você tenha contratado uma nuvem.
lotte: O que o backup disse ao botão de remover? Ainda estou aqui!
---

## O que os personagens lembram {#memory}
say: As três últimas visitas, até quarenta fatos e o que ainda vai acontecer. O jogo de futebol, por exemplo.
words: lembrar esquecer saber fatos cachorro bicho nome amigo recordar anterior memória

Depois de cada visita, o modelo de linguagem a resume. Os personagens conhecem as três últimas visitas, até 40 fatos curtos (“tem um coelho”) e até oito coisas ainda em aberto (“o jogo é no sábado”). Eles compartilham o que sabem, então a criança não precisa contar tudo duas vezes. Irmãos têm memórias separadas.

Sobrenomes, endereços e números de telefone não devem ser lembrados. Os números de telefone são filtrados pelo programa. Para o resto há uma instrução ao modelo e nenhuma garantia. Uma preocupação fica guardada por 14 dias como uma indicação sem detalhes, para que ninguém toque no assunto de mau jeito.

## Apagar a memória {#reset}
say: Um botão, e não sabemos nada das visitas anteriores. As estrelas e as coisas ficam.
words: esquecer apagar limpar excluir memória recomeçar zero desfazer redefinir

{children.resetMemory} fica ao lado de cada criança. Não dá para desfazer. As estrelas, as coisas da loja e o progresso na digitação ficam. Você pode apagar a memória, mas não ler: o que a criança contou aos personagens não é mostrado a você.

## O texto das conversas {#wording}
say: Trinta dias. Você pode escolher de zero a noventa.
words: histórico transcrição registro ler mensagens chat guardar conservar retenção espionar ver escrito escreveu texto

A sala guarda o que foi escrito para que a criança possa reler. Depois de 30 dias, é apagado. Em {retention.title} você pode escolher até 90 dias, ou {retention.visit}.

A área dos responsáveis não mostra as conversas. Mas nada garante isso por completo: quem abre o perfil da criança em um dispositivo vinculado pode ler o histórico ali.

## O que fica guardado, e por quanto tempo {#stored}
say: Depende: o texto trinta dias, os avisos noventa, os temas um ano, as estrelas até você remover o perfil.
words: dados banco lgpd retenção armazenamento guardar dias meses proteção

| O quê | Por quanto tempo |
| --- | --- |
| O texto das conversas | 30 dias, ou de 0 a 90, como você escolher |
| Os avisos sobre preocupações | 90 dias |
| Os temas das visitas | 12 meses |
| O que o modelo custou | 13 meses |
| O que os responsáveis mudaram | 12 meses |
| A memória dos personagens | até você apagar |
| O progresso na digitação, as estrelas, as coisas da loja | até você remover o perfil |

Tudo fica em um único banco de dados no seu servidor. Ele não é criptografado, exceto as chaves dos provedores. A lista completa está na [especificação](docs/SPECIFICATION.md#16-data-and-privacy).

## O que sai de casa {#leaving-home}
say: Com um modelo na nuvem: o que a criança escreve. Com Ollama: nada.
words: nuvem provedor servidor internet enviar telemetria rastreamento terceiros eua compartilhar offline google openai anthropic

Com Anthropic, OpenAI ou Google, cada mensagem vai para esse provedor, junto com o apelido, as últimas linhas e a memória. O que acontece com isso lá depende dos [termos do provedor](setting-up#language-model). Com Ollama, fica no seu equipamento.

Fora isso, só existe a [notificação](worries#switches), se você configurou uma. O programa não envia dados de uso nem procura atualizações. Fontes, imagens e sons vêm do seu próprio servidor.

## Remover o perfil de uma criança {#deleting}
say: Tudo daquela criança sai do banco de dados. Os seus backups ainda têm.
words: excluir apagar conta esquecimento backup definitivamente remover direito perfil

{app.remove}, ao lado da criança, apaga tudo o que pertence a ela. Uma linha fica por doze meses na lista do que os responsáveis mudaram, com o apelido e a data. Backups feitos antes guardam os dados até você apagá-los.
