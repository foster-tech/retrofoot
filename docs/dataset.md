# Dataset e regras 2027

## Decisão de produto

O ano-base de jogo é **2027**. As novas carreiras começam com 20 clubes em
cada divisão. A Série D usa turno e returno, com quatro acessos e quatro
descensos. A Copa tem 64 vagas. Esses são os formatos do RetroFoot.

Cada carreira registra a versão do catálogo usada na criação. As carreiras
do catálogo original mantêm a Série D de 64 clubes, os grupos regionais e
seus históricos.

## Origem e licença

Os nomes são produzidos deterministicamente pela combinação de 31 localidades inventadas com quatro estilos de clube. Não foram copiados nomes, apelidos, escudos, uniformes, elencos, calendários, rankings ou bases de terceiros.

As siglas das unidades federativas são usadas apenas como informação geográfica genérica. Elas não indicam que a localidade fictícia existe naquele estado.

O catálogo fictício é conteúdo original do projeto. A edição de referência
usa as fontes registradas no arquivo de importação. Documente a autorização
de uso antes de disponibilizar essa edição ao público.

## Catálogo

| Divisão | Clubes | Formato inicial |
| --- | ---: | --- |
| A | 20 | pontos corridos em turno e returno |
| B | 20 | pontos corridos em turno e returno |
| C | 20 | classificação, grupos de acesso e final |
| D | 20 | pontos corridos em turno e returno |

Cada registro contém identificador estável, slug, nome, nome curto, UF, divisão, posição inicial, ano, origem e versão do catálogo.

## Copa

A copa fictícia reúne 64 clubes: 20 da A, 20 da B, 16 da C e 8 da D. São seis fases eliminatórias; as duas primeiras têm jogo único e as seguintes têm ida e volta. As vagas são configuração versionada e podem mudar em temporadas futuras.

## Versionamento

- A edição original usa `retrofoot-fictional-2027.1` e as regras `retrofoot-2027.1`.
- A edição de 20 clubes por divisão usa `retrofoot-fictional-2027.2` e as regras `retrofoot-2027.2`.
- Edições importadas com o prefixo `retrofoot-real-` usam as regras `retrofoot-2027.2`.

Qualquer alteração em quantidade, formato, acesso, rebaixamento ou vagas cria uma nova versão. Carreiras existentes preservam a versão gravada quando a temporada foi criada.

## Importação e validação

```bash
npm run db:import:catalog
```

O comando sem argumentos importa os dois catálogos fictícios. Para carregar
um catálogo de referência no banco de homologação, forneça o arquivo JSON.

```bash
npm run db:import:catalog -- caminho/catalogo.json
```

O arquivo tem `version`, `referenceDate` e `clubs`. Cada clube informa
`slug`, `name`, `shortName`, `stateCode`, `division`, `ranking`,
`source` e `sourceUrl`. A lista opcional `roster` tem o nome esportivo,
a fonte, o endereço e a posição quando verificada. As fontes aceitas são
`CBF`, `BID` e `CLUBE`. Inclua 20 clubes por divisão e quatro clubes de
reserva da Série D com `reserve: true` e postos acima de 20.

Defina `RETROFOOT_CATALOG_VERSION` com a versão importada no ambiente que
deve usá-la para criar carreiras. A seleção inicial inclui apenas os clubes
ativos. O elenco inicial copia os nomes disponíveis e completa as posições
com os atletas gerados pelo motor. O jogo simula idade, atributos e situação
contratual.

### Elenco do Corinthians 2026

Novas carreiras da edição de referência usam o elenco do Sport Club
Corinthians Paulista informado em `corinthians-retrofoot-2026-26.json`, com
data de referência de 14 de dezembro de 2026. Os 26 atletas respeitam o
limite máximo do jogo e preservam nome, número de camisa, data de nascimento,
posição principal, força e potencial.
O arquivo foi fornecido pelo responsável do produto e é mantido sem alterar
os campos de origem.
Idade é derivada da data de nascimento; nacionalidade e posições secundárias
permanecem registradas no arquivo-fonte para uma evolução futura do modelo.
A substituição ocorre apenas durante a criação de um elenco ainda vazio, por
isso carreiras existentes não são modificadas.
