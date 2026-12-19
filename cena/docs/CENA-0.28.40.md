# CENA IA 0.28.40

Home viva: as propostas P1–P12 da análise da home, aprovadas pelo Helber
em 2026-12-19, nas três levas sugeridas. Mesma ordem, mesmos textos,
logo/nav/Playfair + Manrope/preto OLED-roxo intocados; nenhum número
inventado — progresso, sequência e contagens são os valores reais.

- **1ª leva (P1/P4/P5/P8/P9):** entrada em cascata (22px + fade, 40ms
  entre seções, teto de 8, só na entrada/troca de aba — refresh de sync
  não repete) e reveal único ao rolar; fade na borda direita dos trilhos;
  capa assenta com fade + escala e press com mola curta; cabeçalho único
  “Ver todos” com ícone e contagem tabular; vazios sempre ícone + frase
  honesta + próximo passo, ponto de sync pulsa só quando pede atenção.
- **2ª leva (P2/P3/P11):** hero com glow respirando e varredura lenta,
  botão vira vidro violeta e a câmera da nav é a protagonista; Continuar
  com Ken Burns lento no backdrop, progresso animando até o valor real
  com % tabular ao lado, halo no play e ribbon em pílula forma + rótulo;
  halo respirando na câmera central, pop do ícone ao trocar de aba e
  header com sombra ao rolar.
- **3ª leva (P6/P7/P10/P12):** pôster→ficha com View Transition de
  280ms e a capa como elemento compartilhado (voltar desfaz o caminho;
  sem suporte, fade de 210ms); diário desliza no sentido do toque com
  sequência em sliding number e check com pop; séries e calendário na
  mesma superfície/raio do card de pôster, data em chip; “Legenda das
  barras” aposentada da home (a pílula forma + rótulo a torna
  desnecessária).

Guardas: só `transform`/`opacity`; tudo pausa fora da tela e com aba
oculta; `prefers-reduced-motion` desliga; CSS/WAAPI sem biblioteca nova
e sem CDN (CSP `'self'`); clique nunca espera animação.

Requer Android 8 ou superior. Instale sobre a edição oficial para manter os
dados.
