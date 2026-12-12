# Modelos 3D de terceiros

Os arquivos `.glb` em `web/public/assets/kenney/` vieram dos pacotes oficiais da Kenney. A licença de cada pacote está preservada na subpasta correspondente, e os arquivos ZIP originais estão em `assets/source/`.

| Pacote | Origem | Licença | Uso no jogo |
| --- | --- | --- | --- |
| Car Kit 3.1 | https://kenney.nl/assets/car-kit | CC0 | Seis modelos de carros |
| Nature Kit 2.1 | https://kenney.nl/assets/nature-kit | CC0 | Árvores, cactos, rochas e modelos de pontes |
| City Kit Suburban 2.0 | https://kenney.nl/assets/city-kit-suburban | CC0 | Quatro modelos de construções |
| Quaternius Sports Car | https://poly.pizza/m/1mkmFkAz5v | CC0 | Cupê esportivo Volpe GT no modo 3D |

Esses modelos da Kenney e da Quaternius estão guardados no projeto, mas o 3D atual não os desenha. Os ZIPs originais continuam em `assets/source/`.

# Recursos usados pelo 3D atual

| Recurso | Origem | Licença | Uso no jogo |
| --- | --- | --- | --- |
| BMW M4 Competition (`web/public/assets/bmw/m4.glb`) | Crédito informado: RES1N | CC BY 4.0 informado; os materiais `CSR2_*` sugerem extração de outro jogo | Carro `volpe` no 3D. No git, no site público e nas builds (decisão do dono em 11/12/2026) |
| Decodificador Draco (`web/public/draco/`) | Google, via three.js | Apache 2.0 | Abrir o GLB do BMW |
| Outros carros, árvores, pórticos, céu | Feitos em código (`web/*3d.js`) | Próprios | Cena 3D |
| Texturas de chão e pista (1K) | https://polyhaven.com | CC0 | `web/public/assets/polyhaven/`; endereço e MD5 em `SOURCES.json` |

As texturas são baixadas por `tools/download-polyhaven-textures.py`.

# Carros extras (integrados em 11/12/2026, com nomes fictícios)

| Arquivo | Origem | Licença | Observação |
| --- | --- | --- | --- |
| `web/public/assets/cars-extra/ferrari.glb` | Exemplo do three.js (`examples/models/gltf/ferrari.glb`); o three.js credita o modelo a vicent091036 (Sketchfab 57bf6cc56931426e87494f554df1dab6) | **Licença não confirmada**: o Sketchfab não respondeu à consulta em 11/12/2026. Considerada CC BY (crédito obrigatório) até conferir; o desenho lembra uma Ferrari 458 e a malha tem o material `Ferrari_Yellow` | Carro **Corsa Spider** (`corsa`) |
| `web/public/assets/cars-extra/CarConcept.glb` | Khronos glTF Sample Assets, CarConcept, Eric Chadwick / Darmstadt Graphics Group | CC BY 4.0 (consta no arquivo) | Carro **Aurora X1** (`aurora`); **modificado em 11/12/2026** (menos triângulos, texturas reduzidas a 1024 px em WebP e compressão Draco; 1,2 MB, o original de 11,8 MB está no histórico do git); a licença segue no arquivo |

Baixados em 11/12/2026 com autorização do dono. Vão para o pacote 3D (`3d/assets/cars-extra`), não para o jogo-base.
