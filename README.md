# Aventura dos Reinos

Projeto Android com tabuleiro de 60 casas, seis personagens, partidas de 2 a 4 jogadores, pontes, armadilhas, comandos de voz pt-BR e espelhamento opcional para TV pela rede Wi-Fi local.

## Regras e controles
- O aplicativo **não lança o dado**. O jogador usa um dado físico e informa o resultado falando o personagem e o número de casas, por exemplo: “Guerreiro, quatro casas”.
- Apenas o jogador da vez, selecionado para a partida, pode se mover.
- Personagens: Dinossauro, Guerreiro, Anjo, Paladino, Mago e Espadachim.
- Pontes: 6→14, 16→23, 27→35, 39→48. Armadilhas: 9→5, 18→12, 31→24, 43→36, 54→47.
- A partida funciona no celular sem TV. O servidor local só é iniciado quando o botão **Exibir na TV** é acionado.

## Gerar APK no GitHub
1. Extraia o ZIP.
2. Envie todo o conteúdo para a raiz do repositório GitHub, incluindo a pasta `.github`.
3. Abra **Actions** e execute **Build APK** (ou aguarde o build automático após enviar para `main`/`master`).
4. Baixe o artefato **Aventura-dos-Reinos-APK** e extraia `app-debug.apk`.

## Limitações e requisitos
- Este é o projeto-fonte preparado para compilação; o APK precisa ser produzido pelo workflow do GitHub Actions.
- O reconhecimento de voz depende do serviço de fala instalado no Android e pode exigir internet conforme o aparelho e o provedor. O modo de movimento manual não depende desse serviço.
- Para TV, celular e TV precisam estar na mesma rede Wi-Fi e a rede deve permitir tráfego entre dispositivos.
- O estado da partida é servido apenas na rede local; não há integração com servidor externo.


## Diagnóstico do espelhamento (versão corrigida)
Depois de tocar em **Exibir na TV**, teste primeiro no Chrome do próprio celular:
- `http://127.0.0.1:8080/health` deve mostrar `OK - Aventura dos Reinos servidor ativo`.
- `http://IP-DO-CELULAR:8080/health` deve mostrar a mesma mensagem.
Se o primeiro endereço não responder, o servidor não iniciou. Se o primeiro responder e o segundo não, verifique a rede local/VPN ou isolamento de clientes Wi-Fi. Na TV, abra `http://IP-DO-CELULAR:8080/tv.html`.


## Atualização de jogabilidade e áudio
- O reconhecimento de voz agora é acionado uma vez por toque em “Ouvir jogada”; não reinicia automaticamente após cada frase, evitando o ciclo repetitivo de bipes do SpeechRecognizer.
- O comando só movimenta o personagem da vez e exige exatamente um número de 1 a 6. Comando ambíguo ou nome de outro jogador não movimenta nenhuma peça.
- Casas de armadilha continuam sendo a única causa normal de recuo; o aplicativo informa explicitamente a casa de entrada e a casa de destino.
- O tabuleiro foi redesenhado como trilha serpentina de 60 casas com perspectiva 3D, relevo e visual de casas alternadas inspirado em tabuleiro de xadrez.
- A preferência por reconhecimento offline é solicitada ao serviço Android, mas a disponibilidade depende do pacote de reconhecimento de voz instalado no aparelho.
