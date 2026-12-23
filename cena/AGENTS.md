# CENA IA — regras do projeto

App Android de filmes/séries ("Seu próximo play"): fotografar capas/prints,
identificar o título no aparelho, listas Quero assistir/Assistido, Descobrir,
onde assistir no Brasil e Stories 9:16. Fonte em `cena/` (repo
`helbermoura2/teclado-br`, linha divergente empilhada por release); distribuição
em `helbermoura2/cena-downloads` (release `latest`, asset
`CENA-<versão>-novo.apk`, edição `app.cena.mobile.next`).

## Regras firmadas pelo Helber

- Sempre o máximo, nunca o mínimo; visual sempre premium e sempre animado
  enquanto está na tela. Um pulinho só não é animação.
- Demo do app real antes de implementar visual novo; inventar nada. Logo,
  nav com câmera central, Playfair + Manrope locais e preto OLED/roxo são
  identidade — não trocar.
- Nada pago: ferramentas e tiers gratuitos apenas; nunca vincular billing.
- CSP `'self'`: nenhum CDN; biblioteca só vendorizada e só se justificar.
- JustWatch sem API gratuita: só botão de link externo para a busca do
  JustWatch Brasil; sem scraping. A API gratuita do TMDB é só não-comercial.
- Ola guardado para depois: só retomar quando ele pedir.
- Publicar só com CI verde e verificar no canal que o celular usa
  (`cena-downloads` releases/latest) antes de anunciar. Versão única em
  `web/version.json` (nome + código juntos); preservar pacote e assinatura.
- Sugestão do CENA é espetacular ou não entra: motivo específico de cada
  título (tema + gêneros + sinopse real), nunca frase genérica repetida;
  Gemini complementa só com títulos novos, sem repetir as Sugestões do
  CENA; as duas listas têm botão direto Quero assistir com estado.
- Escolhas do Gemini: piso de seis títulos novos, sempre. Pool de
  candidatos desacoplado da prateleira do CENA, resposta curta/vazia/
  falha complementa com nova chamada entre os restantes e item inválido
  é filtrado, nunca derruba a resposta toda nem congela a lista em 3.
- Nunca expor tokens, chaves ou segredos em chat, memória ou arquivos.

## Validar

Em `cena/`: `npm run check` e `npm test`. Scripts `scripts/check-*-browser.py`
exercitam a interface; a publicação valida também em emulador Android e confere
pacote, assinatura e conteúdo do APK.
