# CENA IA 0.28.48

Cartões de sugestão inteiros no Semelhantes (foto do Helber em
2026-12-21: capas estreitas, títulos cortados em "Co…", selo
"Sem progresso" mais largo que o cartão e motivo truncado).

## Causa raiz

O trilho de pôsteres é um grid cuja coluna já nasce com a largura do
cartão (`clamp(112px, 34%, 178px)` em `editorial.css`). O wrap do
cartão de recomendação tinha `width:calc((100% - 24px)/3)` em
`loop.css` — mas, num item de grid, a porcentagem resolve contra a
área da coluna, não contra o trilho. O cartão virava um terço da
coluna (~34px): capa em pílula, título cortado, selo e feedback
transbordando. A mesma regra atingia Descobrir e o Para você da home,
que usam o mesmo wrap no mesmo trilho.

## Correção

- Wrap ocupa a coluna inteira do trilho (`width:100%`, `min-width:0`);
  a largura do cartão continua sendo a da coluna, sem teto novo.
- Selo de estado cabe numa linha na largura real do cartão.
- Feedback Não combina/Já assisti empilhado, legível e alinhado
  embaixo entre os cartões do trilho (lado a lado espremia os rótulos).
- Motivo igual ao título da prateleira não se repete em cada cartão;
  motivo diferente do título continua no cartão, e a evidência por
  título segue abaixo no Semelhantes.

Sem dado novo, sem mudança de motor, CSP e identidade intactos.
