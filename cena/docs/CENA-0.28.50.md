# CENA IA 0.28.50

Semelhantes com Gemini de verdade e em lista separada, a partir do relato
do Helber em 2026-12-21 (só duas sugestões do Gemini e oito complementos
do catálogo local na mesma prateleira).

- **Causa raiz das duas sugestões:** o Worker publicado na Cloudflare
  ainda é a versão 3, cujo prompt pede "até cinco" e autoriza devolver
  menos ou nenhuma; a instrução nova do app ("de 6 a 10") ia só no campo
  do pedido e perdia para o prompt antigo. O Worker novo do repositório
  (seis a dez) nunca foi republicado. Havia ainda um desencontro latente:
  o app enviava até 24 candidatos e o Worker no ar aceita no máximo 20
  por consulta — com pool cheio, a consulta inteira seria recusada.
- **Piso de seis escolhas do Gemini no app:** cada consulta respeita o
  contrato do Worker no ar (até 20 candidatos); se a primeira resposta
  vier abaixo de seis, o CENA pede a complementação só entre os
  candidatos restantes, até fechar seis (ou o que houver de candidatos).
  Se a complementação falhar, mantém honestamente o que o Gemini já
  escolheu. A instrução de quantidade vai primeiro no pedido, sem ser
  cortada pelo limite de 200 caracteres.
- **Lista separada:** "Sugestões do CENA" continua acima, intacta;
  "Escolhas do Gemini" abre abaixo, só com os títulos e motivos que o
  Gemini realmente escolheu — sem completar com sugestões do CENA e sem
  misturar as duas listas. Nova busca pelo enredo limpa a lista do
  Gemini anterior.
- **Worker do repositório alinhado (versão 5):** aceita o pool de 24
  candidatos e mantém o prompt de seis a dez; vale quando for
  republicado na Cloudflare. O app não depende dessa republicação.

Requer Android 8 ou superior. Instale sobre a edição oficial para manter os
dados.
