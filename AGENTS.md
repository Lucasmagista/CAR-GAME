# Leia antes de mexer — para ChatGPT/Codex, Claude, Gemini, Copilot e qualquer outra IA

Este arquivo é o ponto de passagem entre quem trabalha no Dustline Rally. Leia inteiro antes de editar.

## Regras do dono do projeto (obrigatórias)

1. **Não remova nada que não foi pedido**: arquivos, modelos 3D, texturas, funções, opções, nomes de carros. Se algo parece sem uso ou problemático, avise e pergunte.
2. **Builds somente neste PC.** Não use GitHub Actions para compilar nada, não crie workflows e não dispare os existentes. `.github/workflows/pages.yml` está desativado de propósito.
3. **Mudança visual: mostre prints antes de gerar qualquer build** (EXE ou web) e espere a aprovação.
4. **Não faça commit nem push sem o dono pedir.** O repositório no GitHub é público.
5. **O BMW M4 Competition fica no jogo.** O jogo é compartilhado só com amigos. Não troque o nome, não volte para "Volpe GT", não apague `web/public/assets/bmw/m4.glb`.
   - **Decisão do dono em 11/12/2026: o BMW M4 vai também para o GitHub e para o site público.** `web/public/assets/bmw/m4.glb` está no git e `tools/publicar-pages.mjs` não o retira mais. Não volte a ignorar nem a retirar o arquivo sem o dono pedir. Os materiais `CSR2_*` indicam origem em outro jogo, apesar do crédito CC BY (risco de retirada pelo GitHub, assumido pelo dono).
6. Fale com o dono em português do Brasil.

## Estado em 11/12/2026 (versão 0.9.0)

Terceira rodada de 11/12 (ainda sem build; **mostrar prints ao dono antes de gerar qualquer EXE/site**):

- **Transição 2D↔3D em tela cheia** (`66_screenfx.js`, `ScreenFx`): um filtro SVG pixeliza o `#stage` inteiro (menus, letras, HUD, tudo) e troca a visão no pico. Estilos em `VIEW_TRANSITIONS`: Aleatória, Pixelar, Linhas, Colunas, Retrô, Glitch, Mergulho, Clarão, Poeira. `ScreenFx.preview(estilo, p)` serve para testar quadros parados. `web/transitions3d.js` e o `switcher` antigo continuam no disco (não apague), mas a troca usa `ScreenFx`.
- **Pistas próprias por modo** (seções `14_circuit.js` e `24_circuits.js`): Corrida usa 6 circuitos de asfalto (`gp1`..`gp6`: Autódromo Verde, Orla Marítima, Centro Velho, Speedway do Deserto, Ring Nevado, Grande Prêmio Noturno) com muros contínuos, pneus, arquibancadas, boxes, refletores e prédios; Treino usa 3 pátios (`pt1`..`pt3`: cones, hangares/arquibancadas, chicanes com pneus). O Rali segue com as 21 etapas, e a Temporada também. As etapas extras ficam em `EXTRA_STAGES`/`STAGE_BY_ID` (não em `STAGES`), com `TRACK_SETS` por modo. Tempos de referência em `EXTRA_PARS` (medidos com o piloto automático). Recordes: Corrida em `Save.d.gp`, Treino em `Save.d.pt`. **Os circuitos são ponto a ponto, sem voltas**; Online continua só a tela.
- **3D menos quadrado** (`web/smooth3d.js`, ligado em `scenery3d.js`): cada modelo pode ter `spec` (veja `sp(...)` no fim da seção 13 e `vHouse`/`vPerson`), que vira geometria suave: casas com telhado, muros, barreiras, arquibancadas, prédios, boxes, hangares, pessoas, placas de curva, cercas, barris, fardos, cones, pneus. O que não tem `spec` passa por `roundVoxels` (suaviza as quinas dos voxels). O 2D não mudou.
- **O 3D só aparece na pista com servidor ou EXE**: abrir `web/index.html` direto (`file://`) não carrega os módulos 3D. Use `Jogar com 3D.bat` (abre http://127.0.0.1:5173) ou o programa. O jogo avisa isso ao clicar em 3D num arquivo local. Progresso entre origens: Configurações → Progresso → Exportar/Importar.
- **Site sempre atualizado (decisão do dono em 11/12/2026):** o Pages usa o ramo `gh-pages` (Settings → Pages → Deploy from a branch). Um gancho local `.git/hooks/pre-push` compila neste PC e envia o `gh-pages` toda vez que a `main` é enviada (pule uma vez com `DUSTLINE_SEM_SITE=1 git push`). Manualmente: `Publicar site.bat`. O gancho não vai para o git; em outro clone, rode `node tools/publicar-pages.mjs --enviar`. Nada é compilado no GitHub Actions.
- Teste novo: `node tools/test-race.cjs --circuits` (3 níveis nos 6 circuitos). `--all` roda tudo e demora vários minutos.
- Não foram baixados modelos novos: o site da Kenney bloqueia download automático (403) e as pastas `assets/source/` e `web/public/assets/kenney|quaternius` seguem sem uso, intactas.

Feito em 11/12, segunda rodada (**o dono aprovou a tela de modos 3D**; ainda sem build):

- **Tela de modos** em colunas (referência do dono: artstation.com/artwork/r9nyGa): Rali, Corrida, Online, Temporada, Treino. Cada modo tem um lobby próprio (`SCREENS.lobby`).
- **Online é só a tela**, marcada "Em breve". O dono pretende usar um servidor dele no futuro; **não implemente rede sem ele pedir**.
- **Botão 2D | 3D** nos cantos (modos, lobby, HUD). Uma única escolha (`set.hybrid`) vale para telas e corrida; a troca é animada (`switchLook` nas telas, `web/transitions3d.js` na pista; estilo em `set.trans`).
- Arte **2D** das colunas: foto do próprio renderizador 2D (`pixelScene`, seção `69_pixelart.js`). Arte **3D**: `web/posters3d.js`; cópias prontas em `MODE_ART` (seção `68_modeart.js`), geradas com `Hybrid3D.posters().bake()` **sem o BMW**, porque o HTML vai para o repositório público.
- **Bônus pedido pelo dono**: 50.000 CR entram sozinhos, uma vez por save (`Save.d.bonus`), quando o jogo é aberto de dentro de `H:\CAR GAME` ou do servidor `localhost:5173` (`ownerGift`). Em outros lugares, digitar `grana` numa tela de menu faz o mesmo.
- O dono joga abrindo `web/index.html` direto no Chrome (`file://`): ali não há 3D na pista.

Aberto: o dono pediu "melhore o 2d da forma que estava". Foi atendido na arte 2D das telas; falta ele dizer se quer também melhorias no desenho 2D da corrida.

Primeira rodada de 11/12:

- **Modo Corrida** (`mode: 'gp'`): 3, 5 ou 7 adversários guiados pelo `botDrive`, grid, jogador larga em último, batidas entre carros, posição e diferença no HUD, minimapa, resultado e prêmio. Código na seção `45_race.js` e em `settleRace`. Não altera recordes, medalhas nem temporada; guarda a melhor colocação em `Save.d.gp`.
- Os adversários usam o desempenho do carro do jogador e a aparência dos outros carros. Dificuldade em `GP_LEVELS`.
- Menu inicial novo (depois substituído pela tela de colunas acima). Setas e direcional do controle trocam de modo; o último modo fica em `Save.d.lobby`.
- Teste novo: `tools/test-race.cjs` (use `--all --verbose` para as 21 etapas).

Ideias conversadas e **ainda não pedidas**: pontuação de drift, circuitos com voltas, eliminação, carreira, melhorias na garagem, multiplayer, separar o HTML em módulos.

Estado anterior (10/12/2026):

O 3D foi **reescrito** pelo Claude depois do trabalho do ChatGPT. **Não sobrescreva `web/hybrid3d.js` nem os outros `web/*3d.js` com versões antigas**: leia o que está no disco e continue a partir daí.

Feito nesta versão:

- Cinco carros com modelo próprio (`cars3d.js`) e o BMW M4 a partir do GLB (`bmw3d.js`).
- Chão, cenário, céu, efeitos, pórticos e fantasma em 3D; 3D também na contagem e na chegada.
- Garagem refeita (vitrine 3D arrastável, comparação com o carro atual, frota clicável).
- Configurações em cinco abas, com volumes separados, qualidade e distância da câmera 3D, zona morta do controle, minimapa, FPS e restaurar padrões.
- Corrigido o travamento da largada: `set()` só existe dentro de `UI`; na simulação use `Save.d.set`.
- A tentativa anterior de carregar o BMW não funcionava: o GLB usa compressão Draco e precisa do `DRACOLoader` com `web/public/draco/`.

Ainda não feito: gerar o EXE 0.9.0 (aguarda aprovação dos prints), publicar o site, testar à mão a sensação de pilotagem e a dificuldade da Corrida (só foi medida com o piloto automático), controle físico.

## Onde fica cada coisa

| Arquivo | O que é |
| --- | --- |
| `Dustline Rally (Copy).html` | **Fonte única** do jogo: regras, corrida, 2D, lobby, HUD, garagem, configurações |
| `web/index.html` | Gerado por `tools/sync-web.mjs`. Não edite à mão |
| `web/hybrid3d.js` | Modos de visão, câmera, pórticos, laço de desenho 3D |
| `web/cars3d.js` | Modelos próprios dos carros (e reserva do BMW) |
| `web/bmw3d.js` | BMW M4: carregamento, rodas separadas, luzes. `createVehicle()` escolhe o modelo |
| `web/terrain3d.js`, `scenery3d.js`, `sky3d.js`, `effects3d.js` | Chão, objetos, céu, efeitos |
| `web/showroom3d.js` | Vitrine 3D da garagem e do lobby |
| `web/smooth3d.js` | Formas suaves (casas, muros, pessoas, placas...) a partir da `spec` de cada modelo |
| `web/posters3d.js`, `transitions3d.js` | Artes 3D das colunas de modo; transições 2D↔3D na pista |
| `desktop/` | Casca Electron do EXE; abre `web/dist` |

Guardados a pedido, hoje **sem uso** (não apague): `web/materials3d.js`, `voxelGeometry` em `web/world3d.js`, `web/public/assets/kenney/`, `web/public/assets/quaternius/`, `assets/source/`.

## Armadilhas

- Textos da interface passam por `ptBR()` (dicionário `PT_UI`). Texto novo pode ser escrito direto em português; a troca só vale para palavra inteira.
- Configuração nova: adicione o padrão em `defaultSave().set`; se aceitar mais que 0/1, inclua a chave nas listas de `Save.merge`.
- `tools/test-3d.cjs` confere trechos literais de `hybrid3d.js` (pórticos, aviso de 1900 ms). Se mudar, atualize o teste.
- Nos carros próprios, a linha do capô sobre cada eixo precisa ter ao menos 2 × raio da roda + 0,6.
- Com a janela do navegador de teste escondida, a animação roda a 1 quadro por segundo. Isso não é defeito do jogo.

## Como rodar e testar

```powershell
npm run dev --prefix web
```

```powershell
node tools/test-3d.cjs; node tools/test-gameplay.cjs; node tools/test-race.cjs; node tools/test-desktop.cjs
```

Gerar web e EXE (só depois da aprovação dos prints; roda todos os testes):

```powershell
npm run build --prefix desktop
```

Publicar o site (só quando o dono pedir):

```powershell
node tools/publicar-pages.mjs --enviar
```

## Ao terminar seu trabalho

Atualize a seção "Estado" com a data, o que mudou e o que ficou pendente, para a próxima IA não desfazer nada.
