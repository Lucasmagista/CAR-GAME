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

Nona rodada de 11/12 (**correção do EXE e Aurora mais leve; ver o que está commitado com `git status`**):

- **Bug do EXE que fechava ao baixar o 3D:** o `ureq` 3 usa Rustls por padrão, mas só o `native-tls` está compilado; no endereço `https` do site ele dava `panic` e, com `panic = "abort"`, o programa inteiro fechava. Agora `download_pack` usa `TlsProvider::NativeTls`, o release usa `panic = "unwind"` e o download roda dentro de `catch_unwind` (erro vira aviso na tela). `tools/test-desktop.cjs` confere isso. O teste antigo usava `http` local e por isso não pegou: **teste o download também contra o site real** (abrir o EXE com `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9333` e `LOCALAPPDATA` temporário permite acionar `Pack3D.ensure()` por CDP).
- **Tamanhos do pacote 3D no site:** o `core.autocrlf=true` do Windows trocava CRLF por LF ao criar o ramo `gh-pages`, e o `manifest.json` (tamanhos do disco) deixava de bater (`SOURCES.json` falhava no EXE). `tools/publicar-pages.mjs` agora desliga `autocrlf` e grava `.gitattributes` com `* -text` no ramo do site.
- **Aurora X1 aliviada** com `gltf-transform` (instalado só numa pasta temporária, fora do projeto): 213 mil → 110 mil triângulos, texturas em WebP de até 1024 px, Draco; 11,8 MB → 1,2 MB. Nenhum nó nem material foi removido (nomes das rodas e das tintas intactos; o `strip` de `glbcars3d.js` continua tirando só em tempo de execução). O original está no histórico do git (commit 1e09509). Pacote 3D: 34 MB → 23,9 MB.

Oitava rodada de 11/12 (**pistas e modos novos**):

- **Campeonato de Corrida** (`Save.d.champ`, `CHAMP_ORDER` gp1..gp6, pontos `POINTS`, prêmio final `CHAMP_PRIZE`): botão no lobby da Corrida; guarda adversários e dificuldade ao começar; `settleRace` soma pontos e fecha o campeonato na 6ª prova (`out.champ`). Não usa variações nem eliminação.
- **Eliminação** (`set.elim`, `race.elim`): sem voltas (laps = 99); a cada 20 s (primeira aos 30 s) sai o último; o jogador eliminado termina a corrida na posição correspondente. HUD mostra a contagem.
- **Variações de pista** (`set.rev/vtod/vwx`, `variantStage()`, `reverseScript()`): sentido inverso, horário e clima, só na Corrida (fora do campeonato) e no Treino. A etapa derivada mantém o `id`.
- **Dois circuitos novos:** `gp7` Serra Alta (montanha, crepúsculo, neblina) e `gp8` Terra Batida (terra vermelha, feno, pôr do sol). Gerados com a busca de fechamento exato; tempos de referência medidos. Não entram no campeonato (que fica em 6 provas).
- **Drift no Treino:** pontos por derrapagem com sequência e multiplicador (`run.dScore/dRun`), recorde em `Save.d.drift[etapa]`.
- Testes: `node tools/test-race.cjs` cobre eliminação, campeonato e drift; `--variants` roda os 8 circuitos invertidos, à noite e com chuva; `--circuits` roda os 8 em 3 níveis.
- **Não feito:** pit stop e pneus/combustível, classificação (grid), carreira, contra-o-tempo com fantasma nos circuitos de Corrida, drift como modo à parte, online. Estão como ideias.

Sétima rodada de 11/12 (**dois carros novos em GLB; nada commitado; EXE ainda não gerado**):

- **Corsa Spider** (`corsa`, conversível V8, tração traseira, 34.000 CR) e **Aurora X1** (`aurora`, hipercarro de tração integral, 52.000 CR), com **nomes fictícios**. Os GLBs ficam em `web/public/assets/cars-extra/` (`ferrari.glb`, `CarConcept.glb`) e entram no **pacote 3D** (`finish-build.mjs`). Créditos e licenças em `assets/ASSETS.md` e em Configurações → Sobre. **A licença do `ferrari.glb` não foi confirmada** (o desenho lembra uma Ferrari 458; risco de marca/retirada no repositório público, a decidir pelo dono).
- Carregador: `web/glbcars3d.js` (`CONFIG` por carro: materiais de tinta/faróis/lanternas e nomes das rodas). Carrega só quando o carro aparece (garagem/corrida); enquanto isso vale o modelo próprio de `cars3d.js` (`SHAPES.corsa/aurora`). `carsState()` em `bmw3d.js` invalida vitrine, pôsteres e pista quando um GLB termina de carregar. Carros com `heavy: 1` em `CARS` não entram como adversários da Corrida.
- Pendente: aliviar o `ferrari.glb` (a Aurora já foi aliviada na nona rodada), sons por carro, pit stop.

Sexta rodada de 11/12 (**base: controle, gráficos por aparelho e plano online/lojas; nada commitado; o EXE aprovado ainda NÃO foi gerado, o build foi interrompido pelo dono**):

- **Decisões do dono para o que vem a seguir:** carros novos vêm de **GLBs de licença livre baixados da internet (pedir OK antes de baixar, mostrar prints e creditar)**, com **nomes fictícios inspirados** em marcas (não reais, por causa de GitHub/lojas; o BMW M4 fica como está). Ordem combinada: 1) controle + gráficos (feito), 2) plano online/lojas (feito, `docs/PLANO-ONLINE-E-LOJAS.md`), 3) novas pistas e modos (campeonato de Corrida, pit stop, eliminação, drift etc.), 4) carros novos. Online continua **só plano**.
- **Controle** (seção `70_ui.js`, `pollPad`): detecta no PC e no celular (Gamepad API, eventos de conexão), identifica Xbox/PlayStation/Nintendo/genérico, avisa ao conectar/desconectar (desconectar na corrida pausa), esconde os botões de toque enquanto o controle é usado (volta ao tocar), D-pad/analógico navegam nos menus por proximidade (`padNav`), A confirma e B volta, linha "Controle conectado" nas Configurações.
- **Gráficos 3D por aparelho** (`web/gpu3d.js`, `web/post3d.js`, `hybrid3d.js`): `probeHardware()` lê placa (WebGL), memória, núcleos, celular ou PC e classifica em Leve/Equilibrada/Alta/Ultra; **Ajuste automático ao aparelho** (`auto3d`, ligado por padrão) escolhe o nível; celular nunca passa de Alta. Alta liga bloom HDR; Ultra soma oclusão de ambiente (GTAO), sombras 4096 e MSAA 4x com render HDR. **Ray tracing em hardware não é exposto ao navegador nem ao WebView2**; não prometer. Para testar GTAO sem placa real: `window.dustlineTestGpu = 1`.
- Não testado em celular real nem em PC fraco; o ganho de desempenho do Ultra não foi medido numa placa dedicada (só o Edge sem janela).

Quinta rodada de 11/12 (**feita; nada commitado nem gerado em `release/`; mostrar prints e esperar aprovação antes do EXE**):

- **Visão 2D/3D só fora da corrida.** Saiu o botão `#h-view`, a tecla V e o botão do controle de dentro da corrida; o modo "Automática" também saiu (saves com `hybrid` 1 viram 0). A escolha é feita nas telas de modos/lobby e nas Configurações e fica travada durante a corrida (`G.viewLock`, `applySettings`).
- **3D é um pacote baixado só se o jogador escolher** (`Pack3D`, seção `67_pack3d.js`): o build separa o jogo-base (1 MB) do pacote `dist/3d/` (22 MB: `pack.js`, BMW, texturas Poly Haven, Draco, `manifest.json` com `api: 1`). No site o navegador baixa e guarda no cache; no EXE o programa baixa para `%LOCALAPPDATA%\Dustline Rally\pack3d`. `kenney/` e `quaternius/` continuam no projeto, só não entram na build. Em `localhost:5173` o 3D carrega direto, sem baixar.
- **Corrida de verdade.** Os 6 circuitos `gp1`..`gp6` agora são **circuitos fechados de 3 voltas** (`buildTrack(..., loop)`: a entrada da reta de largada é uma cópia do fim da volta; `tr.loop`, `tr.L`, `run.lap/laps/lapT/bestLap`). Scripts gerados por busca (fechamento exato) e conferidos em `tools/test-race.cjs`. Classificação por progresso (`runProg`), HUD com "VOLTA n/m" e aviso de tempo de volta, sem co-piloto, vácuo (`car.draft`), mais aderência e menos traseira solta nos autódromos. Rali, Temporada e Treino ficaram como estavam. `EXTRA_PARS` dos GP foi refeito.
- **Menos peso:** com o 3D em tela cheia o 2D não desenha mais (`Hybrid3D.skips2d()`: 4,7 ms → 0,15 ms por quadro), a resolução 3D se ajusta mais cedo (fps < 40 por 2,5 s, mínimo 0,7×) e volta quando sobra folga.
- **EXE novo em Rust + WebView2** (`desktop-rs/`, versão 0.10.0, ~2 MB contra 367 MB do Electron). Origem nova (`http://dustline.localhost`): **o progresso do EXE antigo não migra sozinho; use Configurações → Progresso → Exportar/Importar.** Build: `node tools/build-exe.mjs` (ou `Gerar EXE.bat`). `tools/test-desktop.cjs` agora testa a casca Rust; o teste do Electron ficou em `test-desktop-electron.cjs`. Testado de ponta a ponta com compilação de depuração (`DUSTLINE_PACK_URL` só existe nela): abre, mostra o pedido, baixa o pacote, serve `/3d/` e bloqueia `..`. **Falta publicar o pacote no site** (`publicar-pages.mjs --enviar`) para o botão "Baixar o 3D" do EXE final funcionar.

Quarta rodada de 11/12 (**2D da corrida melhorado; nada commitado nem buildado depois dela**): em `renderFrame` (seção 50) entraram vinheta (`drawVignette`), bloom em lâmpadas/faróis/lanternas à noite (`V.bl`, quadro 1/4 do tamanho), riscos de velocidade nas bordas e etiquetas de posição sobre os carros da Corrida (`drawRaceTags`, fonte 3x5 em pixels). No chão (`renderChunk`): trilhas de borracha e quadros do grid de largada nos circuitos. Tudo depende de `V.quality > 0` (o jogo já desliga sozinho abaixo de 38 fps). `tools/test-3d.cjs` agora exige o BMW no repositório. Análise de peso do 3D/web/EXE feita só como conversa: `renderFrame` 2D continua rodando por baixo do 3D (2–6 ms por quadro), o `dist` leva 24 MB (18 MB de texturas Poly Haven e pastas `kenney`/`quaternius` sem uso) e o EXE tem 367 MB por causa do Electron e de `compression=store`.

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
| `desktop-rs/` | **Casca atual do EXE: Rust + WebView2** (`wry`/`tao`). Embute o jogo-base de `web/dist` (sem `3d/`) e baixa o pacote 3D sob pedido |
| `desktop/` | Casca Electron antiga (aposentada em 11/12/2026; mantida no projeto, não é mais usada na build) |
| `web/pack3d.js` | Entrada do pacote 3D opcional (`dist/3d/pack.js`); `Pack3D` na seção `67_pack3d.js` do HTML decide quando baixar/carregar |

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
node tools/build-exe.mjs
```

Publicar o site (só quando o dono pedir):

```powershell
node tools/publicar-pages.mjs --enviar
```

## Ao terminar seu trabalho

Atualize a seção "Estado" com a data, o que mudou e o que ficou pendente, para a próxima IA não desfazer nada.

## Estado em 13/12/2026

13/12/2026 — Rali: cartão do copiloto com distância em metros, direção assistida progressiva e segunda escala de textura no terreno. Prévia em [2D](<H:/CAR GAME/previews/rali-2d.png>) e [3D](<H:/CAR GAME/previews/rali-3d.png>). Fonte sincronizada. Aguardando aprovação visual para gerar builds locais.

## Estado em 14/12/2026 — portal local e entrada

Lucas aprovou a geração local. Web em web/dist e [EXE 0.10.0](<H:/CAR GAME/release/Dustline Rally 0.10.0.exe>) gerados e testados. Entrada com demonstração e acesso a modos e contas. Portal Flask local em http://127.0.0.1:4188/ e /admin, com links HTTPS, bloqueio, edição de carreira, frota e créditos. Banco definitivo separado dos testes. Usuário deve definir o administrador com Configurar administrador.bat. [Manual](<H:/CAR GAME/portal/README.md>). Testes de corrida, 3D, cadastro, links, bloqueio e restauração passaram. EXE recuperou cópia da web e carregou pacote público. Edição de BMW e créditos validada na web. Hospedagem e multiplayer pendentes para outra etapa. Nenhum envio remoto.

## Estado em 14/12/2026 — ruas e cenário 3D

Em H:\CAR GAME, web/terrain3d.js usa uma máscara de distância da pista para faixas, marcas de pneus e rugosidade na chuva. web/scenery3d.js e web/smooth3d.js detalham árvores, barreiras, prédios e boxes. BMW, regras e 2D preservados. Testes test-3d e test-gameplay passaram. Prévia Chromium local em [GP1](<H:/CAR GAME/previews/gp1-novo.png>), [GP3](<H:/CAR GAME/previews/gp3-novo.png>), [FI1](<H:/CAR GAME/previews/fi1-novo.png>), [IT1](<H:/CAR GAME/previews/it1-novo.png>) e [JP2](<H:/CAR GAME/previews/jp2-novo.png>). Aguardando aprovação visual antes de gerar web e EXE. O pacote 3D do EXE é separado e a publicação depende de autorização. Nenhum envio.

### 14/12/2026 — segunda rodada de ruas e cenário 3D

Zebras com perfil e juntas em web/terrain3d.js, poeira nas margens e desgaste. Capim curvo, sombras de contato para vegetação e carros em web/scenery3d.js e web/hybrid3d.js. Sem alterações na simulação. Testes test-gameplay e test-3d passaram, incluindo lote com sete rivais, salto e retorno ao solo. Prévias em [Itália](<H:/CAR GAME/previews/it1-pista.png>), [Finlândia](<H:/CAR GAME/previews/fi1-pista.png>), [Japão](<H:/CAR GAME/previews/jp2-pista.png>) e [Centro Velho](<H:/CAR GAME/previews/gp3-pista.png>). Aguardar aprovação visual antes de gerar builds locais. Sem publicação.

### 14/12/2026 — prêmios e cidades

Em H:\CAR GAME, Dustline Rally (Copy).html sincronizado com web/index.html. gpPayout calcula o valor do lobby e da chegada por posição, dificuldade e tamanho do grid. Primeira vitória por etapa +1.200 CR, corrida limpa +200, vitória por eliminação +300, título do campeonato 6.500, temporada de 21 etapas 12.000 para o campeão. Rali com pódio, recorde por pelo menos 0,1 s e novos valores de medalhas e classificação. run.receipt evita repetir o pagamento na mesma chegada. Treino continua separado. Torres curvas, luzes, passeio e canaleta em web/smooth3d.js, scenery3d.js e terrain3d.js. Testes test-race, test-3d, test-gameplay, test-ptbr e conferência local de lobby em 390 e 1280 px. [Prêmios](<H:/CAR GAME/previews/gp3-premio.png>), [Centro Velho](<H:/CAR GAME/previews/gp3-urbano.png>) e [GP noturno](<H:/CAR GAME/previews/gp6-urbano.png>). Sem build, commit ou publicação. Aguardando aprovação visual para gerar web e EXE locais.

### 14/12/2026 — mapa ampliável e aderência na Corrida

Fonte compartilhada em H:\CAR GAME sincronizada com web/index.html. Minimapa no canto inferior esquerdo, adaptado à tela de toque, alterna com M, LB/L1 ou clique/toque. Seta orientada e próximo trecho amarelo. Física de gp e rival com limite de rotação pela aderência e recuperação lateral mais rápida na pista. Rali, Treino e freio de mão preservados. Testes test-cornering (8 carros), test-race --circuits (8 pistas x 3 níveis, eliminação, campeonato e drift), test-3d, test-gameplay e test-ptbr passaram. Chromium local com toque e controle simulados. [Normal](<H:/CAR GAME/previews/mapa-3d-normal.png>), [ampliado](<H:/CAR GAME/previews/mapa-3d-grande.png>) e [2D](<H:/CAR GAME/previews/mapa-2d-grande.png>). Aguardando aprovação visual antes das builds. Sem publicação.
