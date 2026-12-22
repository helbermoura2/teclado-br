# CENA IA 0.28.51

Correção das fotos do Helber (2026-12-22, 11:07) sobre a 0.28.50.

## Causa raiz
- As 10 Sugestões do CENA mostravam todas o mesmo motivo genérico
  "Enredo: aventuras espaciais.": em `web/similar.js` o motivo era só o
  rótulo do tema compartilhado, sem nada do título em si.
- Cinco títulos apareciam nas duas listas (Spaceman, Moon, Cargo,
  Apollo 13, The Astronaut): o Gemini escolhia do mesmo pool de
  candidatos sem excluir os já mostrados nas Sugestões do CENA.
- Não havia botão pra incluir em Quero assistir nas listas; só abrindo
  a ficha do título.

## Correção
- Motivo específico por título: tema compartilhado + gêneros próprios +
  trecho real da sinopse dele; trava que impede o mesmo motivo duas
  vezes na mesma lista.
- Gemini exclui os títulos já exibidos pelo CENA e completa o piso de
  seis só com títulos novos.
- Botão direto "+ Quero assistir" em cada título das duas listas,
  premium/animado, com estado "✓ Na sua lista" / "✓ Já assistiu".
- Testes de regressão: motivo único por lista, dedupe entre listas e
  botão/estado nas duas listas.
