# CENA IA 0.28.49

Republicação dos cartões de sugestão inteiros da 0.28.48, que nunca
chegaram ao aparelho.

## O que aconteceu (foto do Helber, 2026-12-21)

O atualizador recusou a 0.28.48 com "O APK não corresponde à
assinatura ou à edição instalada do CENA." A assinatura estava certa
(certificado idêntico ao da 0.28.47) e o pacote também. O defeito era
outro: o APK publicado como 0.28.48 era, entrada por entrada,
idêntico ao da 0.28.47 — inclusive `assets/version.json`
0.28.47/code 114 dentro dele. O workflow de distribuição ainda
pinava a revisão da fonte da 0.28.47; só as strings de publicação
tinham virado 0.28.48. Com versionCode igual ao instalado, o
verificador recusou — corretamente, mas com mensagem que apontava
para assinatura/edição e escondia a causa.

## Correção

- Versão 0.28.49/code 116 com o conteúdo da 0.28.48 (cartões
  inteiros no Semelhantes, Descobrir e Para você).
- O verificador do atualizador separa os motivos de recusa: pacote
  de outra edição, versão que não é maior que a instalada e
  assinatura divergente têm mensagens próprias.
- A leitura de assinatura usa `GET_SIGNING_CERTIFICATES` /
  `signingInfo` no Android 9+ (o APK só tem assinatura v2, sem v1),
  com o caminho antigo só no Android 8.
- O workflow de distribuição ganha trava: a versão da fonte pinada
  e a versão dentro do APK compilado têm que bater com a versão da
  release antes de publicar.
