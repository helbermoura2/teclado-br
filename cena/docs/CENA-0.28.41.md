# CENA IA 0.28.41

Sugestão aberta de verdade, a partir do relato do Helber em 2026-12-19
(Semelhantes a Project Hail Mary: a lista dele sempre ativa e o refinamento
do Gemini devolvendo uma opção só).

- **Fora da lista por padrão:** "Incluir também títulos do meu catálogo"
  nasce desligado e a escolha fica lembrada; mesmo ligado, título já salvo
  não domina candidato aberto equivalente.
- **Busca mais funda:** além das buscas por tema, a sugestão pagina o
  catálogo dos gêneros da referência (skip 100/200 no Cinemeta), enriquece
  até 48 candidatos e mostra até 9 opções — não só títulos com a palavra
  do tema no nome.
- **Refinamento com várias opções:** o Gemini recebe até 18 candidatos com
  motivo e evidência locais e é pedido a ranquear de 5 a 9, cada um com
  motivo. Se o modelo devolver menos (o Worker no ar ainda limita a 5),
  a prateleira completa até 9 com os próximos do ranking local, marcados
  "catálogo local" — nunca creditando ao Gemini o que ele não escolheu.
  A IA local (GGUF) segue o mesmo contrato. Sem Gemini, o ranking local
  continua completo e honesto.
- Worker (`cloudflare/worker.mjs`, versão 4): prompt pedindo 5–9 ranqueados
  com motivo e teto de 9 itens; vale quando o Worker for republicado.

Requer Android 8 ou superior. Instale sobre a edição oficial para manter os
dados.
