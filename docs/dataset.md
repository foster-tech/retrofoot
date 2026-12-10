# Dataset e regras 2027

## Decisão de produto

O MVP usa o ano-base de jogo **2027** com dados integralmente fictícios. O ano identifica a versão inicial das regras do RetroFoot; não afirma reproduzir regulamentos, participantes ou resultados oficiais de 2027.

## Origem e licença

Os nomes são produzidos deterministicamente pela combinação de 31 localidades inventadas com quatro estilos de clube. Não foram copiados nomes, apelidos, escudos, uniformes, elencos, calendários, rankings ou bases de terceiros.

As siglas das unidades federativas são usadas apenas como informação geográfica genérica. Elas não indicam que a localidade fictícia existe naquele estado.

O dataset é conteúdo original do projeto e segue os mesmos termos de uso do repositório privado. Nenhuma licença esportiva ou de base externa é necessária para este catálogo. Dados reais só poderão substituí-lo quando houver fonte, licença e autorização documentadas.

## Catálogo

| Divisão | Clubes | Formato inicial |
| --- | ---: | --- |
| A | 20 | pontos corridos em turno e returno |
| B | 20 | pontos corridos em turno e returno |
| C | 20 | classificação, grupos de acesso e final |
| D | 64 | grupos regionais e mata-matas |

Cada registro contém identificador estável, slug, nome, nome curto, UF, divisão, posição inicial, ano, origem e versão do catálogo.

## Copa

A copa fictícia reúne 64 clubes: 20 da A, 20 da B, 16 da C e 8 da D. São seis fases eliminatórias; as duas primeiras têm jogo único e as seguintes têm ida e volta. As vagas são configuração versionada e podem mudar em temporadas futuras.

## Versionamento

- catálogo: `retrofoot-fictional-2027.1`;
- regras: `retrofoot-2027.1`;
- fonte: `RETROFOOT_FICTIONAL`;
- oficial: `false`.

Qualquer alteração em quantidade, formato, acesso, rebaixamento ou vagas cria uma nova versão. Carreiras existentes preservam a versão gravada quando a temporada foi criada.

## Importação e validação

```bash
npm run db:import:catalog
```

Antes de gravar, o importador valida unicidade de IDs, slugs e nomes, quantidade e ranking por divisão, marcação fictícia, compatibilidade do ano e soma das vagas da copa. A operação usa `upsert` e pode ser repetida sem duplicar clubes.
