# Dustline Rally — navegador e Windows

## Base compartilhada

A jogabilidade e a interface têm uma única fonte: [Dustline Rally (Copy).html](<Dustline Rally (Copy).html>). O build executa `tools/sync-web.mjs` automaticamente e gera `web/index.html` com o módulo 3D e os metadados da versão web. O aplicativo Windows abre os mesmos arquivos de `web/dist` por um protocolo local seguro. Na primeira execução, ele tenta migrar o progresso salvo pela versão anterior em `file://`.

Todos os textos visíveis do jogo, tutorial, resultados, HUD e conteúdo das provas usam PT-BR. O copiloto usa a voz PT-BR do sistema quando disponível. Os identificadores internos e o formato do save foram preservados.

Cada etapa oferece **Correr** e **Treinar**. O treino usa o mesmo cronômetro, percurso e fantasma, mas não altera recordes, medalhas, créditos ou a temporada. Se o save principal estiver inválido, o jogo tenta recuperar o último backup válido.

O modo 3D usa a mesma simulação da visão 2D. Nas configurações, é possível escolher **Somente 2D**, **Auto com aviso** ou **Somente 3D**. O automático avisa antes de cada troca e inclui largada, parciais, chegada, pontes e vilarejos. A cena 3D usa os objetos nas posições do mapa 2D, com modelos voxel para a vegetação e itens próprios de cada país, pórticos, rios, terreno e pista texturizados. O Volpe GT usa um modelo esportivo dedicado. Origem e licenças dos GLBs estão em [assets/ASSETS.md](assets/ASSETS.md).

## Gerar web e PC

```powershell
cd 'H:\CAR GAME'
npm run build --prefix desktop
```

O comando gera `web/dist/` e `release/Dustline Rally 0.8.0.exe`. A pasta `release/win-unpacked/` contém a versão Windows sem instalador. O original anterior às alterações está em `Dustline Rally (Copy).original.html`.

Para desenvolver somente a interface web, use `npm run dev --prefix web`; esse comando também sincroniza a fonte antes de iniciar o Vite.

## GitHub Pages

O Pages precisa publicar o `index.html` da pasta compilada `web/dist/`. A configuração `main / (root)` encontra o README do repositório e não publica o jogo. O workflow [pages.yml](.github/workflows/pages.yml) instala as dependências, compila a versão web e envia apenas `web/dist/` ao Pages. Em **Settings → Pages → Build and deployment → Source**, selecione **GitHub Actions**. A URL do repositório é `https://lucasmagista.github.io/CAR-GAME/`.

## Validação

O build verifica a sintaxe, as mensagens PT-BR, as 42 chamadas do copiloto, a recuperação de saves, a separação do treino, as transições 3D, a migração de saves do PC, o limite de acesso do protocolo local e a igualdade SHA-256 dos arquivos de jogo nas duas versões. Os 20 modelos GLB e o cache offline também são conferidos.

A política de navegador deste ambiente bloqueia o teste automatizado do jogo local. Pilotagem, voz e desempenho visual ainda exigem verificação manual no navegador e no EXE.
