# CENA IA 0.28.46

Loop da IA em um toque (tópicos 28+29) e Capturar com teatro honesto
(tópico 9), da demo aprovada pelo Helber.

- **Feedback no cartão:** "Não combina" e "Já assisti" direto nos cartões
  Para você (home e Descobrir), com toast escuro e Desfazer restaurando o
  estado anterior exato. Título com "Gostei" sai dos candidatos — fim do
  auto-recomendado. Sugestão que vira Quero assistir/Assistido é registrada
  só no aparelho (`cena.suggestion-outcomes.v1`), sem rede.
- **Explicação multi-sinal fiel ao cálculo:** o motivo cita os sinais que
  realmente pesaram (gênero + ator/diretor/tema, ancorado num título real).
  Ator favorito pesa, recência pesa a semente, nota IMDb é desempate
  pequeno e limitado, penalidade de nota baixa normalizada.
- **Perfil de gosto visível e editável** no Descobrir: gêneros e atores
  aprendidos com contagem de títulos; toque destaca, toque de novo veta,
  outra vez volta ao normal (`cena.taste-profile.v1`, respeitado pelo motor).
- **Capturar com etapas reais:** Lendo o texto da capa → Buscando
  candidatos → Comparando as capas, acendendo só quando acontecem, com
  scanline sobre a foto. Busca única com limpar (44px), vazio com saídas
  (Fotografar capa / Buscar pelo enredo), sem recentes.
- **"Mais provável" só com certeza:** selo dourado e glow contido apenas
  com score ≥ 0,72 e margem ≥ 0,04 sobre o segundo; sem certeza, sem selo.
  Correto vira primário; Errado grava veto persistente local para aquela
  capa (`cena.cover-veto.v1`, com Desfazer) e o título não volta para a
  mesma capa. Apagar memória das capturas apaga confirmações e vetos.
- **Configurar Trakt resiliente:** o painel renderiza antes das montagens
  opcionais de Conexões e um estado nativo tardio não fecha a configuração
  aberta nem apaga o Client ID digitado.
- **Descobrir com sugestões já carregadas:** o cartão novo calcula seu
  contêiner depois de criado; entrar no Descobrir com o Para você pronto
  na Home mostra as sugestões em vez de grid vazio.
