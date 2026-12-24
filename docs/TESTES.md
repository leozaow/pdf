# Validação e testes

## Testes automatizados

Na raiz do repositório, execute:

```bash
node scripts/build.cjs --check
node --test tests/core.test.cjs
```

Os testes utilizam PDFs sintéticos gerados no momento da execução, nunca PDFs reais ou administrativos. Conferem união, ordem, geometria, rotação, fluxos de conteúdo, extração, retorno integral byte a byte, incorporação dos originais, validação de seleção, aviso de assinatura e armazenamento dos PDFs no ZIP sem compressão.

## Validação manual da interface

1. Abra `index.html` diretamente no Chrome/Edge, com a internet desconectada.
2. Junte três PDFs sintéticos de diferentes tamanhos e quantidades de páginas. Mova os arquivos pelas setas, arrastar e soltar e ordenação A-Z; verifique a sequência final.
3. Teste os quatro modos de separação; verifique nomes e quantidade de arquivos, páginas, sequência e abertura do ZIP.
4. Tente inserir PDF criptografado, arquivo inválido e intervalos fora dos limites. O processamento deve interromper com mensagem clara, sem ignorar erros.
5. Use um PDF com assinatura de teste, formulários, marcadores ou outras características especiais. Confirme os avisos e o botão de cancelamento. Não confunda aparência de assinatura com validação criptográfica.
6. Gere com anexos; extraia os originais em visualizador compatível e compare o SHA-256 com o de cada origem.
7. Compare PDFs fonte e saída em visualizador independente; verifique textos pesquisáveis, gráficos, fontes, geometria e orientação.
8. Repita em janela estreita e usando apenas o teclado. Confirme que os controles e os avisos continuam utilizáveis.

A verificação interna é estrutural. Testes em visualizador independente e casos complexos são importantes para confirmar a fidelidade real.

## Histórico de validação inicial

No desenvolvimento inicial, foram realizados testes do motor com união e separação, documentos de geometrias distintas, comparação de pixels renderizados com motor independente, extração byte a byte dos anexos, ZIP sem compressão, aviso de marcador de assinatura e rejeição de PDFs criptografados.

Não foi possível executar a validação visual completa da interface em navegador naquele ambiente. Essa validação manual permanece como etapa pendente.
