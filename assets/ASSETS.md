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
| BMW M4 Competition (`web/public/assets/bmw/m4.glb`) | Crédito informado: RES1N | CC BY 4.0 informado; os materiais `CSR2_*` sugerem extração de outro jogo | Carro `volpe` no 3D. Só neste PC e nas builds entre amigos: fora do git e do site público |
| Decodificador Draco (`web/public/draco/`) | Google, via three.js | Apache 2.0 | Abrir o GLB do BMW |
| Outros carros, árvores, pórticos, céu | Feitos em código (`web/*3d.js`) | Próprios | Cena 3D |
| Texturas de chão e pista (1K) | https://polyhaven.com | CC0 | `web/public/assets/polyhaven/`; endereço e MD5 em `SOURCES.json` |

As texturas são baixadas por `tools/download-polyhaven-textures.py`.
