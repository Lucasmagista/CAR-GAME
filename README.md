# Dustline Rally: navegador e Windows

## Jogo

O mesmo jogo atende ao navegador e ao Windows. A fonte principal e `Dustline Rally (Copy).html`; `web/index.html` e gerado por `python tools/sync-web.py`, que adiciona a visualizacao 3D e os metadados web. Toda alteracao de jogabilidade, interface ou traducao deve ser feita na fonte principal, sincronizada e empacotada nas duas plataformas.

A interface, o tutorial, as descricoes, os resultados, o HUD e as notas do navegador estao em portugues brasileiro. A narracao usa a sintese de voz PT-BR do sistema quando disponivel. Os identificadores internos e os dados de salvamento permanecem compativeis com o progresso anterior.

O modo 3D usa a mesma simulacao do jogo 2D e aparece automaticamente perto de pontes, travessias e vilas. Em Configuracoes, a visao pode ser desligada, automatica ou permanente. Os modelos GLB de carros e cenario tem origem e licencas registradas em `assets/ASSETS.md`.

## Gerar as duas versoes

```powershell
cd 'H:\CAR GAME'
python tools/sync-web.py
npm run build --prefix desktop
```

O comando gera `web/dist/` para publicacao estatica e `release/Dustline Rally 0.5.0.exe` para Windows. A pasta `release/win-unpacked/` tambem contem a versao Windows sem instalador. O HTML original esta em `Dustline Rally (Copy).original.html`.

## Desenvolvimento

`npm run dev --prefix web` inicia a versao web para desenvolvimento. A versao Windows usa Electron e carrega os arquivos de `web/dist/`. O site usa caminhos relativos e inclui cache offline via service worker.

## Validacao

Sintaxe JavaScript, compilacao Vite, cache offline, recursos GLB e empacotamento Windows sao verificados no build. A abertura automatizada do jogo local foi bloqueada pela politica do navegador deste ambiente; visual, controles, voz e desempenho ainda precisam de verificacao manual nas duas plataformas.
