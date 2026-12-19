# CENA IA 0.28.43 — Estados completos

Rodada 4 da auditoria premium VIP (tópicos 7+11), demo aprovada pelo Helber.

- **Vazio por status:** Quero assistir, Já assisti e Em andamento têm
  vazio próprio — forma + título + frase honesta + próximo passo
  (Fotografar capa / Ver minha fila / Continuar assistindo). Chips de
  status ganham contagem tabular.
- **Toast com Desfazer:** toast escuro com ícone de estado; toda ação
  reversível (remover/marcar título, ocultar de Continuar assistindo,
  marcação de episódio, preferência Gostei/Não combina, entrar/sair de
  lista) sai na hora e oferece **Desfazer ~6s** com barra do tempo,
  restaurando inclusive o que já foi para a fila de sincronização.
  Dentro da ficha, o Desfazer fica no rodapé da própria ficha.
- **Confirmação só no irreversível:** remover título não confirma mais.
  Apagar as confirmações locais confirma pelo nome e quantidade,
  dizendo o que acontece e que não tem Desfazer.
- **Skeleton com teto e erro honesto:** carregamento da lista e busca
  têm teto de ~8s; passando disso viram erro com **Tentar novamente**
  declarando o dado salvo real ("última lista salva, hoje às 18h12 —
  nada se perdeu"), sem inventar horário quando não há registro.

Camada nova `web/states.css` + contrato puro `web/states.js`
(allowlist do servidor e conferência do APK atualizados). Só
transform/opacity, reduced-motion desliga. Logo, nav com câmera,
Playfair + Manrope, OLED/roxo e CSP intactos.
