# CENA IA 0.28.38

Leva 1 do premium VIP (tópicos 1, 15, 16, 18 e 26 da auditoria): acabamento
e base segura, sem mudar a identidade — logo em loop, preto OLED/roxo,
Playfair + Manrope locais e nav com câmera central continuam os mesmos.

- **Resíduo da Rodada 1 corrigido:** o botão Conexões do cabeçalho vira
  pílula de verdade (não é mais texto dentro de um círculo de 44px forçado),
  o "Tentar novamente" do Descobrir passa a ter alvo de toque de pelo menos
  44px e o piso tipográfico de 11px vale também nas Estatísticas, sem
  escape por especificidade.
- **Build release assinado com shrink:** o APK distribuído sai de
  `assembleRelease`, não-debuggable, com shrink de código e recursos ligado
  por padrão — mesma assinatura e mesmo pacote `app.cena.mobile.next`, para
  atualizar por cima mantendo os dados.
- **Atualização com progresso e retomada:** o download da atualização mostra
  progresso real, retoma com `Range` de onde parou se a rede cair e revalida
  com ETag (`If-None-Match`) para não gastar cota à toa. Todas as
  verificações continuam: host exato, SHA-256, tamanho, pacote, assinatura e
  versionCode.
- **Logo sem decode duplicado:** o loop animado pausa fora da tela e com a
  aba oculta, trocando para a imagem parada; na tela ele continua animado
  como padrão, e a imagem parada segue sendo a escolha de quem pede
  movimento reduzido nas acessibilidades.
- **CSP mais fechada:** a política de segurança ganha `form-action 'self'`,
  mantendo o restante do fechamento (`default-src 'self'`, sem CDN).

Requer Android 8 ou superior. Instale sobre a edição oficial para manter os
dados.
