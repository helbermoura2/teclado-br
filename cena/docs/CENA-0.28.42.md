# CENA IA 0.28.42

Ficha reorganizada + Onde assistir útil (Rodada 3 da auditoria premium
VIP, tópicos 6+22; demo aprovada pelo Helber em 2026-12-19).

- **Primário contextual fixo no rodapé da ficha:** fora da lista,
  "Quero assistir"; na lista, "Já assisti" (série leva a "Ver episódios",
  onde o progresso é registrado); assistido, "Avaliar / Rever", com
  "Rever depois" ao lado. Acabou o botão inerte "Está na minha lista"
  rolando para fora da tela.
- **Grade secundária 2×2** logo abaixo da sinopse/trailer: Avaliar,
  Criar Story, Onde assistir e Semelhantes, com ícones Remix.
- **Status forma + rótulo no topo** da ficha (pílula Assistido verde /
  Quero assistir violeta / Em andamento âmbar), sem depender só de cor.
- **Onde assistir:** tocar abre o cartão com Assinatura/Grátis/Com
  anúncios/Aluguel/Compra reais via TMDB (chave do usuário no cofre,
  crédito "JustWatch via TMDB"), botão **"Abrir no JustWatch Brasil"**
  (link externo de busca com título + ano, sem scraping), filtro
  **"Só nos meus serviços"** — toque num serviço para marcar como seu —
  e cache persistente com a idade da consulta ("Consultado há 3 horas"),
  reconsultando depois de 24h sem esconder o dado anterior. Estados
  honestos: consultando, sem confirmação e TMDB não conectado. Quando
  um título da sua lista entra num serviço seu, a ficha avisa.
- **Terciários em lista:** Coleções, Sua opinião e Metadados (ficha
  técnica, Trakt, fonte e "Mandar direto") em linhas próprias; **Remover
  da lista** isolado como destrutivo, com a confirmação de sempre.
- **Movimento:** cascata de seções na abertura, skeleton de ficha
  enquanto a ficha completa não chega e a View Transition pôster→ficha
  que já existia. Só transform/opacity; reduced-motion desliga.

Requer Android 8 ou superior. Instale sobre a edição oficial para manter os
dados.
