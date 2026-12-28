---
title: Instalação
lead: Para quem cuida do servidor. É preciso ter uma máquina com Docker, um endereço com HTTPS e, para conversas de verdade, um modelo de linguagem.
pixel: Bip. Três partes: Docker, um endereço com HTTPS, um modelo de linguagem.
funki: Ainda sem modelo? A sala funciona mesmo assim. Só que aí sabemos poucas frases.
---

## Experimentar em uma máquina {#try-it}
say: Quatro comandos, e a sala funciona no seu computador, sem HTTPS e sem modelo.
words: instalar instalação docker compose localhost testar teste rápido começar baixar clonar demo

```
git clone https://github.com/t11z/plauderkiste.git && cd plauderkiste
echo "PUBLIC_URL=http://localhost:8080" > .env
docker compose up -d
docker compose logs plauderkiste
```

O registro mostra um código de configuração. Abra `http://localhost:8080` em um navegador na mesma máquina, digite o código e crie a sua chave de acesso. Um segundo dispositivo não consegue entrar assim: sem HTTPS, os navegadores só permitem chaves de acesso em `localhost`.

## Um endereço para a casa {#address}
say: A família abre um endereço com HTTPS. As chaves de acesso dependem do nome dele: escolha-o primeiro.
words: domínio nome host dns https tls certificado caddy nginx proxy vpn internet público url rede endereço

As chaves de acesso pertencem ao nome de host para o qual foram criadas. Se ele mudar, cada responsável precisa de uma nova chave de acesso, e cada dispositivo precisa ser vinculado de novo. Escreva o endereço em `PUBLIC_URL`, no arquivo `.env`, e escolha quem fornece o HTTPS:

| HTTPS de | O que é preciso |
| --- | --- |
| Caddy, que já vem junto | Um nome público que aponte para a máquina, e as portas 80 e 443 abertas. Inicie com `docker compose --profile caddy up -d`. |
| O seu próprio proxy reverso | Aponte-o para `127.0.0.1:8080`. Ele não pode acumular a resposta da sala, ou os balões chegam aos trancos. |
| Uma rede doméstica sem nome público | Um certificado por um desafio DNS, ou a autoridade certificadora do próprio Caddy, cujo certificado raiz vai para cada dispositivo. |

O lugar recomendado é a rede doméstica ou uma VPN. Os passos de cada caminho estão no [manual de operação](docs/OPERATIONS.md#2-installation).

## Primeiros passos na área dos responsáveis {#first-steps}
say: Modelo de linguagem, linha de ajuda, criança, dispositivo. Depois do quarto passo, a criança pode começar.
words: começar perfil configurar configurações criar apelido imagem endereço gênero

1. {model.title}: escolha um provedor, digite a chave, escolha um modelo. Ao salvar, é feita uma chamada de teste, e aparece quanto tempo ela levou.
2. {helpline.title}: escolha o seu país. Sem isso, o cartão para preocupações sérias fica sem número.
3. {children.add}: apelido, imagem, idioma e nível de leitura. Os personagens usam o apelido, então basta o primeiro nome. Pode haver doze perfis.
4. {devices.pairThis}: no dispositivo que a criança vai usar. Para outro, escolha {devices.pairOther} e escaneie o código lá.

![O formulário de um perfil de criança: apelido, como os personagens falam da criança, imagem, idioma na sala e nível de leitura.](child-form)

O nível de leitura define o tamanho de um balão de fala e a rapidez com que ele se enche. O que cada nível significa está em [ler junto](a-visit#reading-along).

## Os oito idiomas {#languages}
say: A área dos responsáveis segue o seu navegador. Na sala, escrevemos no idioma que está no perfil.
words: alemão inglês francês espanhol português russo turco italiano tradução falar bilíngue língua idioma

Alemão, inglês, francês, espanhol, português, russo, turco e italiano. A área dos responsáveis usa o idioma do navegador, e você pode trocá-lo no pé da página. A sala fala o idioma do perfil da criança, então duas crianças podem ter dois idiomas.

Trava-línguas, feitiços e rimas são escritos para cada idioma e não traduzidos. Só os textos alemães foram revisados por uma pessoa nativa. Os outros idiomas estão marcados na lista.

## Escolher um modelo de linguagem {#language-model}
say: Um pequeno e rápido. A lista marca quais. Com Ollama, ele pode funcionar na sua casa.
words: ia provedor anthropic claude openai chatgpt gpt google gemini ollama local offline chave api termos idade menores 13 18

A lista de modelos vem do provedor, e os pequenos e rápidos estão marcados como recomendados. A sala foi feita para eles, e são os que menos custam.

| Provedor | O que os termos dizem sobre crianças |
| --- | --- |
| Anthropic | Serviços para menores são permitidos com medidas de proteção. É preciso dizer aos usuários que eles falam com uma IA. |
| OpenAI | Serviços para menores são permitidos com medidas de proteção. Para menores de 13 anos é exigida retenção zero de dados, e você precisa combinar isso com a OpenAI. |
| Google | Os termos da API do Gemini excluem serviços para menores de 18 anos. |
| Ollama | Funciona no seu próprio equipamento. Nada sai de casa. |

*Em dezembro de 2026, sem valor de orientação jurídica.*

Até agora, os personagens só foram testados com o Claude Haiku. Um modelo local precisa terminar uma cena em 30 segundos e respeitar o formato. Se não conseguir, os personagens só dizem frases prontas.

Enquanto você não escolhe um modelo, a sala funciona em modo de demonstração: os personagens respondem com frases prontas, e nada sai do seu servidor.

## Como os responsáveis entram {#sign-in}
say: Com uma chave de acesso, a cada vez que você entra na área dos responsáveis. Não há senha.
words: login entrar conta senha digital rosto perdida esquecida segundo companheiro mãe pai chave

A primeira conta precisa do código de configuração do registro, para que a instância não fique com quem a encontrar primeiro. A área dos responsáveis pede a chave de acesso a cada entrada e se fecha quando você sai ou depois de dez minutos sem atividade.

{parents.invite} cria um link para a segunda pessoa responsável. Ele funciona uma vez e por 15 minutos. Um segundo dispositivo seu é adicionado do mesmo jeito, e com qualquer um dos dois você entra de novo se perder uma chave de acesso.

Se todas as chaves de acesso se perderem, quem cuida do servidor gera um novo código de configuração com `docker compose exec plauderkiste plauderkiste setup-code`. As crianças e as configurações ficam como estão.

## Como uma criança entra {#devices}
say: Crianças não fazem login. Você vincula o dispositivo uma vez, e a criança toca na própria imagem.
words: login tablet notebook celular telefone computador vincular código roubado desvincular perfil irmãos teclado app navegador ipad android dispositivo

![A página inicial em um dispositivo vinculado: a pergunta “Quem vai conversar hoje?” acima das imagens de duas crianças, Kim e Robin.](profiles)

Um dispositivo vinculado abre a visão das crianças e mais nada. Você escolhe quais perfis ele mostra. Um dispositivo perdido é desvinculado em {devices.title} e fica bloqueado na hora.

Use um computador com um teclado de verdade. A sala também funciona em um tablet, mas o que a criança digita no vidro não é medido.

## Backups, atualizações e problemas {#running}
say: O manual de operação tem os comandos para backups e atualizações, e uma tabela para problemas.
words: atualizar atualização backup cópia restaurar versão erro problema quebrado falha registro travado

Vale a pena conhecer dois comandos. O primeiro faz um backup com o servidor funcionando, o segundo busca uma versão nova:

```
docker compose exec plauderkiste plauderkiste backup
docker compose pull && docker compose up -d
```

Um backup guarda o que a instância apaga depois, conversas incluídas. Como restaurar um, como voltar a uma versão anterior e o que fazer quando algo não funciona está no [manual de operação](docs/OPERATIONS.md).
