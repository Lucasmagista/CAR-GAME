# Dustline Rally — navegador e Windows

> **Antes de mexer (pessoas e IAs: ChatGPT, Claude, Gemini, Copilot…):** leia [AGENTS.md](AGENTS.md). Ele traz as regras do dono, o que já foi feito e o que não pode ser desfeito.

## Base compartilhada

A jogabilidade e a interface têm uma única fonte: [Dustline Rally (Copy).html](<Dustline Rally (Copy).html>). O build executa `tools/sync-web.mjs` automaticamente e gera `web/index.html` com o módulo 3D e os metadados da versão web. O aplicativo Windows abre os mesmos arquivos de `web/dist` por um protocolo local seguro. Na primeira execução, ele tenta migrar o progresso salvo pela versão anterior em `file://`.

Todos os textos visíveis do jogo, tutorial, resultados, HUD e conteúdo das provas usam PT-BR. O copiloto usa a voz PT-BR do sistema quando disponível. Os identificadores internos e o formato do save foram preservados.

A tela inicial mostra os modos em colunas: **Rali** (contra o relógio), **Corrida** (contra 3, 5 ou 7 carros na pista, com grid, batidas e posição na tela), **Online** (em breve: só a tela da sala, ainda sem servidor), **Temporada** e **Treino**. Setas do teclado ou o direcional do controle trocam de modo, e cada modo tem o seu lobby.

O botão **2D | 3D** no canto (telas de modos, lobbys e corrida) troca a visão com animação. Há oito transições (Mergulho, Esmaecer, Círculo, Cortina, Persianas, Mosaico, Clarão, Poeira) ou a opção aleatória. Abrindo o arquivo HTML sozinho, as telas trocam entre 2D e 3D, mas a pista em 3D só funciona na versão web ou no programa.

A Corrida paga créditos conforme a colocação e a dificuldade, sem alterar recordes, medalhas ou a temporada.

Cada etapa oferece **Correr** e **Treinar**. O treino usa o mesmo cronômetro, percurso e fantasma, mas não altera recordes, medalhas, créditos ou a temporada. Se o save principal estiver inválido, o jogo tenta recuperar o último backup válido.

O modo 3D usa a mesma simulação da visão 2D. Nas configurações, é possível escolher **Somente 2D**, **Auto com aviso** ou **Somente 3D**. O automático avisa antes de cada troca e inclui largada, parciais, chegada, pontes e vilarejos. A cena 3D usa o mesmo desenho do chão do 2D (pista, linhas, lagos e rios), com textura e relevo por cima, e os objetos nas posições do mapa: árvores, arbustos e pedras em formas tridimensionais; casas, torcida, animais e placas em voxel. Há céu, serras, sombras, poeira, marcas de pneu, chuva, neve, areia e o fantasma da melhor volta. O BMW M4 Competition usa o modelo GLB de `web/public/assets/bmw/` (só neste PC) e os outros cinco carros têm modelos próprios; todos têm as cinco pinturas, rodas que giram e esterçam e luzes de freio. Na garagem, o carro gira num pódio e pode ser arrastado, com comparação de atributos e a frota à vista.

As configurações têm cinco abas: **Som**, **Imagem**, **Direção**, **Corrida** e **Jogo**. Créditos em [assets/ASSETS.md](assets/ASSETS.md).

| Arquivo em `web/` | Responsabilidade |
| --- | --- |
| `hybrid3d.js` | Modos de visão, câmera, pórticos e laço de desenho |
| `cars3d.js` | Modelos próprios dos carros |
| `bmw3d.js` | BMW M4 Competition (GLB comprimido com Draco) |
| `terrain3d.js` | Chão, lagos, rios e pontes |
| `scenery3d.js` | Árvores, capim e objetos do mapa |
| `sky3d.js` | Céu, serras, luz e neblina por horário e clima |
| `effects3d.js` | Poeira, marcas de pneu, chuva e neve |
| `showroom3d.js` | Carro 3D na garagem |

## Gerar web e PC

```powershell
cd 'H:\CAR GAME'
node tools/build-exe.mjs
```

O comando gera `web/dist/` (jogo-base de 1 MB e, à parte, o pacote 3D em `web/dist/3d/`), roda os testes e compila `release/Dustline Rally 0.10.0.exe` com **Rust + WebView2** (cerca de 2 MB; o Electron de `desktop/` foi aposentado, mas a pasta continua no projeto). O 3D não vai dentro do programa: o jogo oferece "Baixar o 3D" quando o jogador escolhe 3D (o programa baixa de `lucasmagista.github.io/CAR-GAME/3d/` para `%LOCALAPPDATA%\Dustline Rally\pack3d`). Por isso o pacote precisa estar publicado no site (`node tools/publicar-pages.mjs --enviar`). Requer Rust (cargo) e o WebView2 Runtime, que já vem no Windows 10/11. O original anterior às alterações está em `Dustline Rally (Copy).original.html`.

Para desenvolver somente a interface web, use `npm run dev --prefix web`; esse comando também sincroniza a fonte antes de iniciar o Vite.

## GitHub Pages

A build é feita neste PC; o GitHub Actions não é usado para compilar e o workflow [pages.yml](.github/workflows/pages.yml) está desativado. Para publicar o site compilado no ramo `gh-pages`:

```powershell
node tools/publicar-pages.mjs --enviar
```

Sem `--enviar`, o comando só prepara os arquivos. O BMW M4 vai junto no site publicado. Na primeira vez, em **Settings → Pages → Build and deployment → Source** do repositório, selecione **Deploy from a branch** e o ramo `gh-pages`. Endereço: `https://lucasmagista.github.io/CAR-GAME/`.

## Validação

O build verifica a sintaxe, as mensagens PT-BR, as 42 chamadas do copiloto, a recuperação de saves, a separação do treino, a corrida contra adversários, as transições 3D, a migração de saves do PC, o limite de acesso do protocolo local e a igualdade SHA-256 dos arquivos de jogo nas duas versões. Os modelos dos carros, as texturas e o cache offline também são conferidos.

Os testes automáticos não desenham a cena. Pilotagem, voz e desempenho visual ainda exigem verificação manual no navegador e no EXE.
