# Plano: modo Online, salas e lojas (Microsoft Store, Steam, Google Play e outras)

Documento de planejamento (11/12/2026). **Nada daqui foi implementado ainda**; o modo Online hoje é só a tela "Em breve".
Regra do dono: não implementar rede sem ele pedir. Este plano diz o que será feito e o que precisa ser decidido antes.

## 1. Modo Online

### 1.1 Decisão de arquitetura (recomendada)
O jogo já tem uma simulação **pura em JavaScript** (`stepRun`, `stepCar`, `gpStep`, `botDrive`), testada em Node sem navegador.
Por isso o servidor pode rodar **a mesma simulação** (Node.js) e ser a autoridade da corrida:

| Peça | Escolha | Motivo |
| --- | --- | --- |
| Servidor | Node.js + `ws` (WebSocket), um processo por região | Reaproveita o código do jogo; hospedagem simples (o servidor é seu) |
| Transporte | WebSocket seguro (`wss://`) | Funciona no navegador, no EXE (WebView2) e no celular |
| Modelo | Servidor autoritativo a 60 Hz (`DT` fixo do jogo); cliente envia só entradas (`steer/thr/brk/hb`) | Evita trapaça e mantém todos iguais |
| Cliente | Previsão local do próprio carro + reconciliação; carros dos outros por interpolação (~100 ms de atraso) | Pilotagem sem sensação de atraso |
| Envio | Estado dos carros a 20–30 Hz, só o que mudou, números inteiros | Cabe em conexão móvel (poucos KB/s) |
| Fallback | Se o servidor cair, o jogo continua nos modos offline | Online nunca trava o resto |

Alternativa mais simples para a primeira versão: **host no navegador de um amigo** (WebRTC, sem servidor de simulação).
Mais barata, mas depende da internet do host e é fácil de trapacear. Só vale como protótipo.

### 1.2 Salas e convites
- **Criar sala:** o anfitrião escolhe modo (Corrida, Treino de grupo), circuito, voltas (1–5), adversários de IA para completar o grid, 2–8 jogadores, visibilidade (privada ou aberta).
- **Código da sala:** 5 letras (sem 0/O/1/I), válido enquanto a sala existir.
- **Convite por link:** `https://lucasmagista.github.io/CAR-GAME/?sala=ABCDE`. O jogo lê o parâmetro, abre direto no lobby da sala. No celular usa `navigator.share()`; no EXE registra o protocolo `dustline://sala/ABCDE`.
- **Convite de amigo:** lista de amigos por código de jogador (8 caracteres, gerado no primeiro uso) e botão "Convidar" dentro da sala.
- **Lobby da sala:** lista de jogadores com carro e pintura, "Pronto", chat com frases prontas (sem texto livre na v1, evita moderação), expulsar e passar o comando.
- **Fluxo:** Lobby → todos prontos → contagem sincronizada pelo servidor → corrida → resultado com tabela, prêmio de créditos e melhor volta → volta ao lobby (revanche com um clique).
- **Reconexão:** 30 s para voltar; depois o carro vira IA até o fim.
- **Entrada tardia:** só no lobby; durante a corrida, espectador.

### 1.3 Contas e dados
- **v1 sem cadastro:** apelido + código de jogador salvo no aparelho. Sem e-mail, sem senha (menos risco de LGPD).
- **v2 opcional:** login com Google/Microsoft/Steam (os mesmos das lojas) para sincronizar progresso e ranking.
- Ranking por circuito (melhor volta), validado pelo servidor reexecutando a simulação com as entradas.
- Créditos ganhos online: moeda separada ou limite diário, para ninguém "fabricar" dinheiro do modo offline.

### 1.4 Protocolo (mensagens, em JSON na v1; binário depois, se precisar)
`hello{versão,apelido,código}` · `room.create{config}` · `room.join{código}` · `room.state{jogadores,config}` · `ready{on}` · `start{semente,hora}` · `input{tick,steer,thr,brk,hb}` · `snap{tick,carros[]}` · `lap{jogador,tempo}` · `finish{tabela}` · `ping/pong`.
O campo `versão` do jogo e o `api` do pacote 3D precisam bater, senão o servidor recusa com "atualize o jogo".

### 1.5 Segurança e custo
- Limite de taxa por conexão, tamanho máximo de mensagem, validação de todos os campos, sala some após 10 min vazia.
- O servidor nunca confia em posição vinda do cliente.
- Proteção contra DoS na borda (Cloudflare gratuito) e `wss` com certificado automático (Caddy ou Cloudflare).
- Custo: um VPS pequeno (2 vCPU) aguenta dezenas de salas de 8 jogadores; a simulação é leve (a corrida de 8 carros roda bem abaixo de 1 ms por tick).

### 1.6 Etapas
1. **Servidor de simulação** (Node) rodando uma corrida com bots, com testes automáticos.
2. **Cliente de rede** (módulo novo no jogo, sem mexer na simulação) + sala local de teste com dois navegadores.
3. **Lobby e salas** (criar, código, link, pronto) na tela "Online" que já existe.
4. **Previsão/interpolação** e ajuste fino com atraso simulado (100–200 ms, perda de pacote).
5. **Ranking, amigos, reconexão e moderação básica.**
6. **Beta fechado** com amigos, depois lojas.

## 2. Lojas

O jogo já é HTML/JS com `manifest.webmanifest` e `sw.js`; o EXE é Rust + WebView2 (2 MB) e o 3D é um pacote baixado à parte.
Isso favorece quase todas as lojas, porque o programa fica pequeno e o 3D vem depois.

| Loja | Como empacotar | Custo | Exige |
| --- | --- | --- | --- |
| **Site/PWA** (já existe) | GitHub Pages; instalável pelo navegador | grátis | ícones 192/512 e `screenshots` no manifest |
| **Microsoft Store** | MSIX com o `.exe` Rust (WebView2 já vem no Windows) | conta de desenvolvedor única (~US$ 19 pessoa) | ícones, política de privacidade, classificação etária (IARC), nome sem marca de terceiros |
| **Steam** | `.exe` + Steamworks SDK (`steamworks-rs`): conquistas, ranking, Steam Input, nuvem | US$ 100 por jogo (recuperável com vendas) | página da loja, trailer, cápsulas, classificação, imposto (W-8/W-9), build por depot |
| **Google Play** | TWA (Bubblewrap) ou Capacitor sobre o site; AAB assinado | US$ 25 única | ícone adaptativo, política de privacidade, formulário de segurança de dados, teste fechado (12 testadores por 14 dias em conta nova) |
| **itch.io** | `butler push` do `.exe` e/ou HTML5 | grátis | só página e capturas; ótimo para teste com amigos |
| **App Store (iOS)** | Capacitor + WKWebView | US$ 99/ano + Mac | revisão rígida; só se houver Mac |
| **Epic Games Store** | `.exe` + EOS | grátis (curadoria) | só depois de Steam/Microsoft |

Ordem sugerida: **itch.io** (testar a distribuição) → **Microsoft Store** → **Google Play** → **Steam**.

### 2.1 O que precisa mudar no jogo antes das lojas
1. **Marcas e modelos:** loja e GitHub podem derrubar modelo de marca registrada ou de outro jogo (os materiais `CSR2_*` do BMW). Para as lojas, o BMW M4 e qualquer marca real precisam de **nomes fictícios** ou licença. Plano: duas "edições" do pacote 3D (`edição amiga` com marcas reais, `edição loja` só com carros próprios), escolhidas na build.
2. **Licenças de terceiros:** manter `assets/ASSETS.md` e uma tela "Créditos" no jogo (Poly Haven CC0, Kenney CC0, Quaternius CC0, modelos CC-BY precisam de crédito visível).
3. **Política de privacidade** e termos (uma página no próprio site). Dados coletados na v1 do online: apelido e código de jogador.
4. **Classificação etária:** jogo de corrida sem violência, sem compras: deve cair na menor faixa.
5. **Controle** em todas as plataformas (já feito nesta rodada: detecção, menus por D-pad, dicas por tipo de controle). Steam Input exige integração própria.
6. **Pacote 3D e lojas:** a Microsoft Store e a Steam aceitam o 3D dentro do instalador (sem baixar); Google Play aceita até 200 MB no AAB base e *Play Asset Delivery* para mais. O download sob demanda atual continua válido como alternativa.
7. **Atualização:** versão do jogo, do pacote 3D (`manifest.api`) e do servidor online sempre juntas.
8. **Assinatura do EXE:** certificado de assinatura de código evita o aviso do SmartScreen (custo anual); a Microsoft Store assina por você.

### 2.2 Etapas
1. PWA completa (ícones, capturas, offline do jogo-base).
2. Tela de créditos e política de privacidade no site.
3. Build "edição loja" (nomes fictícios) separada da "edição amiga".
4. MSIX + conta Microsoft; envio para certificação.
5. Bubblewrap/Capacitor + conta Google Play; teste fechado.
6. Steamworks (conquistas, ranking, nuvem, Steam Input).

## 3. Decisões que dependem do dono
- Servidor próprio: onde hospedar (VPS, PC em casa com túnel, ou serviço) e qual domínio.
- Primeira versão online: só corrida em sala com amigos (recomendado) ou já com ranking e contas?
- Nomes: manter marcas reais só na edição amiga e usar fictícios nas lojas (confirmado em 11/12/2026 para os carros novos).
- Qual loja primeiro e quanto investir em contas de desenvolvedor.
