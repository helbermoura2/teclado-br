# CENA IA 0.28.39

Rodada 2 do premium VIP (tópicos 2, 3 e 4 da auditoria): o sistema visual
fecha — demo aprovada pelo Helber em 2026-12-19. Logo em loop, preto
OLED/roxo, Playfair + Manrope locais e nav com câmera central continuam os
mesmos.

- **Um roxo só:** os cinco `:root` e os hex avulsos viram rampa oklch
  fechada em `web/tokens.css` (superfícies, texto 1–3, violeta 200–600,
  `--rating-gold`, status quero/assistido/progresso/danger/success/info),
  com hex sRGB de fallback, raios 10/14/20/28/full e elevação OLED por
  borda + glow contido. Aliases legados apontam para a rampa enquanto as
  telas migram.
- **Tipografia em escala fechada:** display 34 / título 24 / seção 18 /
  corpo 15 / UI 14 / meta 12,5 / piso 11px por token — nenhum tamanho de
  informação abaixo do piso, sem escape de seletor novo. Números tabulares
  em todo dado.
- **Ícones de verdade:** Remix Icon line v4.8.0 vendorizado
  (`web/icons.js`, licença Apache em `web/icons/LICENSE-remixicon.txt`, sem
  CDN) substituindo os glifos de fonte das ações (check, estrela, coração,
  setas, play, compartilhar…). Logo, nav inteira e header continuam SVG
  próprios. Status sempre forma + rótulo: Quero assistir = bookmark violeta,
  Assistido = check verde, Em andamento = relógio âmbar.

Requer Android 8 ou superior. Instale sobre a edição oficial para manter os
dados.
