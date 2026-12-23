# CENA IA · Seu próximo play

Protótipo Android para fotografar capas ou importar prints, identificar filmes e séries, montar uma lista e gerar cards para Stories. Tema escuro com roxo.

## Instalar pelo celular

O CENA IA oficial para Android usa o pacote `app.cena.mobile.next`, da edição anteriormente chamada **CENA IA Novo**. Baixe o APK pelo [canal de downloads do CENA](https://github.com/helbermoura2/cena-downloads/releases/latest) ou abra **Conexões → Atualizações do CENA**. O Android pede confirmação antes de instalar. A versão 0.28.51 requer Android 8 ou superior.

Instale sobre a edição oficial para manter os dados. Se usa uma edição antiga instalada em paralelo, exporte um backup, restaure-o na edição oficial e confira seus dados antes de desinstalar a antiga. Cada edição tem seus próprios dados.

## Recursos e modos

- **Captura** usa OCR no aparelho. A comparação de capas pode usar o modelo visual baixado sob demanda. A análise Gemini é opcional e envia o recorte mediante solicitação ou quando a busca automática por Gemini foi ativada.
- **Minha lista** funciona no aparelho e pode usar um servidor próprio. Trakt, Nuvio e Stremio têm controles separados em Conexões. Somente as ações indicadas na interface enviam alterações aos serviços externos.
- **Descobrir** reúne sugestões e listas por nota IMDb. A ficha mostra sinopse, trailer, opções de streaming e controles da lista.
- **Estatísticas** usa os dados disponíveis da fonte selecionada. A cobertura pode variar conforme o histórico importado.
- **Stories** gera cards em PNG para compartilhar.
- **Rodada 1 (0.28.36):** primário lavanda único, alvos de toque de 44px, piso tipográfico de 11px, processando dentro do botão, skeleton de grade com shimmer e indicador deslizante da navegação inferior.
- **Alberta no Refinar (0.28.53):** o botão virou "Refinar com a Alberta" — ela entende o estilo do título escolhido (temas, gêneros, direção/elenco, época, nota), escolhe no aparelho pelo menos seis títulos novos com motivo específico por título, sem repetir as Sugestões do CENA e respeitando o perfil de gosto/não-combina salvo; botão "+ Quero assistir" direto. Cascata gratuita: Alberta local primeiro (offline, custo zero), Gemini só de reserva se faltar título para o piso de seis, complemento final do ranking local com selo honesto. Inclui o piso de seis da 0.28.52.
- **Sugestões com motivo próprio, sem repetição e botão direto (0.28.51):** cada sugestão do CENA traz tema, gêneros e trecho real da própria sinopse (nunca a mesma frase genérica repetida); o Gemini complementa só com títulos novos, sem repetir os das Sugestões do CENA, completando o piso de seis; e as duas listas têm botão direto "+ Quero assistir" com estado (Na sua lista/Já assistiu). Detalhes em [docs/CENA-0.28.51.md](docs/CENA-0.28.51.md).
- **Gemini com piso de seis e lista separada (0.28.50):** o Worker no ar ainda pedia "até cinco" e devolveu só duas escolhas; o app agora completa a seleção entre os candidatos restantes até seis, respeitando o teto de 20 por consulta, e mostra "Escolhas do Gemini" em lista separada das "Sugestões do CENA", sem mistura. Detalhes em [docs/CENA-0.28.50.md](docs/CENA-0.28.50.md).
- **Republicação dos cartões inteiros (0.28.49):** a release 0.28.48 saiu com o APK da 0.28.47 renomeado (o workflow de distribuição ainda pinava a fonte antiga), e o atualizador recusou corretamente por versionCode igual. A 0.28.49 entrega os cartões de sugestão inteiros de verdade e separa os motivos de recusa do atualizador (pacote, versão e assinatura). Detalhes em [docs/CENA-0.28.49.md](docs/CENA-0.28.49.md).
- **Cartões de sugestão inteiros (0.28.48):** Semelhantes, Descobrir e Para você com capa, título, selo de estado e motivo na largura real do cartão do trilho; feedback Não combina/Já assisti empilhado e legível; motivo igual ao título da prateleira sem repetir em cada cartão. Detalhes em [docs/CENA-0.28.48.md](docs/CENA-0.28.48.md).
- **Retrospectiva + Stories + movimento fino (0.28.47):** "Seu ano em cena" protagonista nas Estatísticas (número-herói com sliding number real, KPIs 2×2, filtros depois do número, compartilhar como Story 9:16), Conexões em linhas de 56px com estado real e chevron e erro inline no TMDB, editor de Stories com nota tocável de duas casas (tipo 8,48), toggles desenhados, molduras em miniaturas e Compartilhar/Baixar com ícone e processando, movimento fino com stagger teto 8, chips deslizantes e crossfade de prateleira. Detalhes em [docs/CENA-0.28.47.md](docs/CENA-0.28.47.md).
- **Loop da IA + Capturar (0.28.46):** Não combina/Já assisti direto no cartão com Desfazer, fim do auto-recomendado, explicação multi-sinal fiel, perfil de gosto editável no Descobrir, etapas reais com scanline no Capturar, selo "Mais provável" só com limiar sustentado, Correto primário e veto persistente do Errado. Detalhes em [docs/CENA-0.28.46.md](docs/CENA-0.28.46.md).
- **Descobrir editorial (0.28.45):** rank Playfair dourado grande no Top 100, prateleiras agrupadas pelo motivo real do motor, chips com fade nas bordas, pôster→ficha com View Transition e vazio com saídas (Ver tudo / Buscar título). Detalhes em [docs/CENA-0.28.45.md](docs/CENA-0.28.45.md).
- **Semelhantes com 10 opções (0.28.44):** prateleira de dez, busca funda por tema, gênero e sinopse (páginas de gênero desde o topo, consultas temáticas ampliadas, mais candidatos enriquecidos), Gemini recebendo pool maior e devolvendo de seis a dez com motivo, complementação honesta até dez. Detalhes em [docs/CENA-0.28.44.md](docs/CENA-0.28.44.md).
- **Estados completos (0.28.43):** vazio por status com próximo passo e chips forma + rótulo + contagem, toast escuro com ícone de estado e Desfazer ~6s com barra do tempo em toda ação reversível (remover/marcar, ocultar de Continuar, episódio, preferência e listas — restaurando até o que já foi para o sync), confirmação só no irreversível pelo nome, skeleton com teto ~8s virando erro com retry declarando o dado salvo. Detalhes em [docs/CENA-0.28.43.md](docs/CENA-0.28.43.md).
- **Ficha reorganizada (0.28.42):** primário contextual fixo no rodapé (Quero assistir → Já assisti/Ver episódios → Avaliar / Rever), grade 2×2 Avaliar/Story/Onde assistir/Semelhantes, status em pílula forma + rótulo, Onde assistir com serviços reais via TMDB, botão externo JustWatch Brasil, filtro "Só nos meus serviços", cache persistente com idade da consulta e aviso quando título da lista entra num serviço seu; terciários em lista e Remover isolado. Detalhes em [docs/CENA-0.28.42.md](docs/CENA-0.28.42.md).
- **Sugestão aberta (0.28.41):** Semelhantes nasce fora da sua lista (escolha lembrada), busca mais funda nos gêneros da referência, mostra até 9 opções e o refinamento do Gemini/IA local ranqueia várias com motivo, completando com o catálogo local marcado quando o modelo devolve poucas. Detalhes em [docs/CENA-0.28.41.md](docs/CENA-0.28.41.md).
- **Home viva (0.28.40):** propostas P1–P12 aprovadas pelo Helber — entrada em cascata e reveal ao rolar, hero com glow respirando e botão de vidro (câmera da nav protagonista), Continuar com Ken Burns, progresso animado com % real e ribbon em pílula forma + rótulo, fade na borda dos trilhos, capa que assenta, pôster→ficha com View Transition, diário com direção, cabeçalho único “Ver todos”, estados sem salto, séries/calendário na mesma língua, halo na câmera e Legenda das barras aposentada da home. Só transform/opacity, pausa fora da tela, reduced-motion desliga. Detalhes em [docs/CENA-0.28.40.md](docs/CENA-0.28.40.md).
- **Premium VIP, Rodada 2 (0.28.39):** sistema visual fechado — tokens oklch num `:root` só (`web/tokens.css`), escala tipográfica com piso de 11px sem escape e ícones Remix line v4.8.0 vendorizados no lugar dos glifos de fonte, com status sempre forma + rótulo. Detalhes em [docs/CENA-0.28.39.md](docs/CENA-0.28.39.md).
- **Premium VIP, leva 1 (0.28.38):** resíduo da Rodada 1 corrigido (Conexões do cabeçalho em pílula, retry do Descobrir com alvo de 44px, piso de 11px sem escape nas Estatísticas), APK release assinado com shrink ligado por padrão, atualização com progresso e retomada (`Range`/ETag, verificações mantidas), logo animado pausando fora de tela e CSP com `form-action 'self'`. Detalhes em [docs/CENA-0.28.38.md](docs/CENA-0.28.38.md).

## Validar uma mudança

Em `cena/`, execute `npm run check` e `npm test`. Os scripts `scripts/check-*-browser.py` exercitam a interface com Chromium e Playwright. A publicação usa também validação em emulador Android e verifica pacote, assinatura e conteúdo do APK.

A [versão compartilhada](web/version.json) é lida pelo Gradle e pelo navegador. Atualize nome e código juntos ao preparar uma nova publicação. Preserve o pacote e compare a assinatura com a versão já distribuída antes de liberar uma atualização.

## Rodar a prévia no computador

Requer Node.js 22 ou superior. Não precisa de `npm install`.

```sh
cd cena
npm start
```

Abra **http://localhost:3000**. Busque “Duna”, “Matrix”, “Interestelar”, “Stranger Things”, “Breaking Bad” ou “Game of Thrones”. Os pôsteres precisam de internet; sem ela, o título aparece em uma capa substituta.

Roteiro rápido:

1. Abra **Minha lista**, busque “Duna” e toque no resultado.
2. Toque em **Quero assistir**. A lista é criada automaticamente e salva no servidor.
3. Abra **Conectar** e copie o link do complemento.
4. Abra esse link no navegador: o manifest deve aparecer em JSON.
5. Substitua `manifest.json` por `catalog/movie/cena-watchlist.json` para ver o catálogo contendo o título.
6. No CENA, marque como assistido e consulte o catálogo novamente: o título sai de “Quero assistir”, mas permanece no histórico do CENA.
7. Nos detalhes, toque em **Criar Story** para gerar/baixar o card. Um pôster indisponível gera um card com o título.

Para verificar o código:

```sh
npm run check
npm test
```

## Ativar a busca completa

Crie uma credencial no [TMDB](https://www.themoviedb.org/settings/api). Use o **API Read Access Token** no servidor, nunca no código do celular.

```sh
export TMDB_READ_TOKEN='seu-token-de-leitura'
npm start
```

Os resultados são consultados em português e convertidos para IDs IMDb. Títulos sem um ID IMDb retornado pelo TMDB são omitidos para evitar resultados que o player não saiba resolver. A chamada real ao TMDB não foi validada neste ambiente; a conversão está coberta por teste com resposta controlada.

O projeto usa imagens/metadados do TMDB e não é endossado ou certificado pelo TMDB. Antes de distribuição pública, revisar os requisitos atuais de atribuição, incluindo a marca aprovada e os termos da API.

## Usar a mesma lista no Android e no player

Hospede o servidor em uma origem **HTTPS** acessível ao celular e ao player, com armazenamento persistente para `DATA_DIR`.

```sh
export PUBLIC_BASE_URL='https://cena.seu-dominio.com'
export DATA_DIR='/caminho/persistente/cena'
export TMDB_READ_TOKEN='seu-token-de-leitura'
npm start
```

Finalize o TLS em um proxy/host apropriado que encaminhe para a porta 3000. Não confie no endereço `localhost` para outro aparelho. `PUBLIC_BASE_URL` é a origem externa, sem caminho, usuário ou senha.

Se precisar limitar requisições por cliente atrás de um proxy reverso, configure `TRUSTED_PROXY_IPS` com os IPs dos proxies conhecidos, separados por vírgula. Configure esses proxies para anexarem o endereço do cliente ao `X-Forwarded-For`. Sem configuração, o CENA usa o IP da conexão direta.

O servidor mantém a revisão anterior da lista em `libraries.json.bak`, com acesso restrito ao usuário do processo. Se o arquivo principal estiver ausente ou inválido, o servidor tenta recuperar essa revisão. Inclua os dois arquivos no backup protegido de `DATA_DIR`.

No Android, preencha o endereço HTTPS na aba **Conectar**. O app cria uma lista nesse servidor. Para usar uma lista que já existe, copie o **código de recuperação** do dispositivo original e cole no novo dispositivo. Esse código contém a permissão de escrita: guarde como uma senha. O link de instalação do complemento permite ler seus títulos, então compartilhe apenas com quem pode vê-los.

No Stremio, instale o manifest pela área de complementos. No Nuvio, tente o mesmo link na instalação de complementos compatíveis. Procure os catálogos **CENA · Filmes para assistir** e **CENA · Séries para assistir**. A posição dos menus e o suporte efetivo precisam ser confirmados na versão instalada de cada player.

O fluxo é: **CENA → servidor → catálogo consultado pelo player**. Nenhuma foto, token TMDB ou credencial de edição é incluída no manifest.

## Compilar o Android

Abra a pasta `android/` no Android Studio. Requisitos do projeto: JDK 17, Android SDK 35 e Gradle 8.11.1 (compatível com Android Gradle Plugin 8.9.2). Este repositório não inclui um Gradle Wrapper binário. Configure a instalação local do Gradle no Android Studio ou, com Gradle 8.11.1 instalado, execute:

```sh
cd android
gradle wrapper --gradle-version 8.11.1
./gradlew assembleDebug
```

As dependências AndroidX e o modelo de OCR serão baixados durante a primeira compilação. A interface em `web/` entra nos assets do APK por `sourceSets`; não há cópia manual nem etapa de Node no build Android.

O APK de debug será gerado em `android/app/build/outputs/apk/debug/` e serve para desenvolvimento local. O APK distribuído ao celular é o release assinado com shrink ligado por padrão (`assembleRelease`, saída em `android/app/build/outputs/apk/release/`), com o mesmo pacote e a mesma assinatura da edição oficial. Instale em um aparelho Android 8.0 ou superior. A câmera é acionada por intent do sistema; não se solicita permissão de acesso direto à câmera nem à galeria.

Checklist de validação no aparelho:

- Conectar ao servidor HTTPS, buscar e adicionar filme/série.
- Fotografar uma capa legível, revisar o texto detectado e confirmar um resultado da busca.
- Cancelar a câmera e negar/indisponibilizar o aplicativo de câmera, verificando a busca manual.
- Instalar o catálogo em Stremio e Nuvio; adicionar/remover no CENA e atualizar o catálogo no player.
- Fechar e reabrir o app; recuperar a lista em outro dispositivo.
- Gerar card com e sem pôster e compartilhar no Instagram instalado.

## Estrutura

- `web/`: interface compartilhada entre navegador e Android.
- `android/`: contêiner Android, OCR e compartilhamento nativos.
- `server/`: servidor Node, API, persistência e complemento de catálogo.
- `tests/`: testes de persistência, autenticação, catálogo, validação e IDs IMDb.

O arquivo `data/libraries.json` guarda as listas e credenciais locais. Faça backup e mantenha em volume privado. Este armazenamento foi pensado para **uma instância de servidor**; não execute múltiplas instâncias escrevendo no mesmo arquivo. O servidor não deve registrar URLs completas do complemento ou cabeçalhos de autorização em logs públicos.

O servidor opcional foi desenhado para listas pessoais. Para expor uma instalação a vários usuários, valide os limites, o armazenamento e a política de privacidade do serviço hospedado.
