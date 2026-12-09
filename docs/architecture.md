# Arquitetura

## Objetivo

Manter regras de futebol testáveis e independentes do framework web. Next.js é a camada de entrega; não é o domínio do produto.

## Camadas

```text
src/app              rotas e composição da interface
src/components       componentes visuais compartilhados
src/features         casos de uso e coordenação de fluxos
src/domain           entidades e regras de negócio puras
src/infrastructure   banco, APIs e serviços externos
```

As dependências apontam para o domínio:

```text
app -> features -> domain
app -> components
infrastructure -> domain
```

O domínio não importa nenhuma das outras camadas. A configuração do ESLint rejeita imports de React, Next.js, UI, features e infraestrutura em `src/domain`.

## Motor de simulação

O motor será implementado em `src/domain/simulation` como TypeScript puro e determinístico por seed. Ele receberá dados serializáveis e devolverá resultados serializáveis. Persistência, autenticação, renderização e relógio do sistema serão fornecidos por adaptadores externos.

Essa fronteira permite:

- testes rápidos sem navegador ou banco;
- reprodução exata de partidas a partir dos mesmos inputs;
- uso do mesmo motor em execução rápida ou narrada;
- evolução da interface sem alterar regras da simulação.

## Organização por feature

Funcionalidades devem preferir módulos verticais em `src/features/<feature>`. Cada módulo pode expor casos de uso e contratos públicos por um `index.ts`, mantendo detalhes internos privados.

Novas dependências devem ser justificadas pela issue que as introduz. Credenciais e configuração por ambiente nunca entram no código-fonte.
