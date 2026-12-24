# Política de integridade do PDF Íntegro

## Objetivo

Produzir um PDF derivado a partir das páginas selecionadas, preservando o máximo possível de suas características e recursos, sem alterar os arquivos recebidos.

A prioridade da implementação é fidelidade; tamanho de saída, desempenho e conveniência são secundários quando houver conflito com a integridade.

## Requisitos obrigatórios

1. Os PDFs de origem são somente leitura. Não sobrescrever, renomear, apagar ou editar o arquivo físico selecionado.
2. Copiar páginas e recursos diretamente. É proibido converter páginas em imagens ou reimprimir o documento para produzir a saída.
3. Não aplicar OCR, otimização, recompressão, perda de qualidade, redimensionamento, alteração de resolução, rotação deliberada ou achatamento de formulários como parte da união ou separação.
4. Respeitar a ordem indicada pelo usuário e as páginas escolhidas, incluindo dimensões e orientações distintas. Páginas duplicadas dentro de um grupo de extração são rejeitadas para evitar duplicação involuntária.
5. Usar `updateMetadata: false` ao carregar/criar documentos e `useObjectStreams: false`, `updateFieldAppearances: false` e `addDefaultPage: false` ao gravar o PDF derivado.
6. Nunca ignorar silenciosamente um PDF que falhou. PDFs criptografados, ilegíveis ou sem páginas são sinalizados e impedem o processamento até sua remoção.
7. Gerar os resultados e verificar todos antes de iniciar qualquer download. Não baixar resultados parciais se uma verificação falhar.
8. Não carregar bibliotecas de CDN, fazer telemetria ou transmitir documentos pela rede. O HTML distribuído deve ser autocontido.

## O que a verificação compara

- Quantidade de páginas.
- Geometria: MediaBox, CropBox, BleedBox, TrimBox, ArtBox, rotação e UserUnit, quando presente.
- Fluxos de conteúdo e recursos de cada página: bytes dos fluxos copiados e estrutura dos seus objetos, com as referências resolvidas.
- Quando solicitados, anexos de origem: conteúdo binário completo, sem filtro de compressão novo, comparado byte a byte.

A verificação usa o mesmo motor PDF para reabrir o resultado. É uma conferência útil, mas não prova conformidade com todas as especificações PDF, nem equivale a comparação visual independente de todos os documentos.

No caso especial de uma seleção integral, sem anexos e na ordem original, o programa retorna os próprios bytes de origem em vez de reconstruí-los.

## Preservação da aparência versus integridade binária

Ao unir ou separar, é necessário reconstruir o catálogo, referências, árvore de páginas e tabela de referências cruzadas. A identidade binária do PDF de saída não é a mesma que a das origens.

O conteúdo visual e os recursos das páginas são priorizados, mas as seguintes estruturas podem não ser preservadas integralmente:

| Recurso | Limitação |
| --- | --- |
| Assinatura digital criptográfica, carimbo de tempo e certificação | A reconstrução impede tratar o novo PDF como o documento original assinado. Uma imagem de assinatura remanescente não comprova validade. |
| Metadados e XMP | Informações globais podem não ser copiadas. |
| Formulários, anotações, links internos e ações | A aparência e o funcionamento interativo exigem verificações adicionais; não são garantidos. |
| Marcadores, destinos e rótulos de páginas | Ligados à estrutura do documento, podem ser perdidos ou modificados. |
| Anexos, camadas, perfis de saída e acessibilidade | Podem depender do catálogo global e não ser preservados. |
| PDF/A, PDF/UA, PDF 2.0 e outros recursos especiais | A conformidade e a compatibilidade não são garantidas. |

O programa sinaliza características especiais identificáveis e solicita confirmação antes de reconstruir arquivos sinalizados. Essa inspeção não é um detector exaustivo e não valida assinaturas, certificados ou conformidade.

## Original incorporado

Na união, a opção **Incluir os originais como anexos** incorpora uma cópia de cada arquivo de origem como EmbeddedFile sem nova compressão, com nome que indica a sua posição na fila. A rotina verifica os bytes dos anexos.

O PDF consolidado continua sendo um documento derivado. A incorporação não torna as páginas do PDF consolidado digitalmente assinadas; o anexo extraído é o arquivo que conserva o conteúdo e a assinatura originais para validação própria. Nem todo visualizador mostra anexos.

Essa opção aumenta o tamanho do resultado. Não deve substituir a guarda dos arquivos oficiais originais nem a conferência exigida pelo procedimento administrativo.

## Limites operacionais

- Memória disponível e capacidade do navegador.
- ZIP32 sem compressão: limite estrutural de aproximadamente 4 GB e até 65.535 entradas (a memória pode impor limites menores).
- O motor atual não processa arquivos criptografados e não promete compatibilidade universal com PDFs malformados ou recursos complexos.

Não rebaixar nenhum desses requisitos sem análise, documentação da limitação e consentimento explícito do usuário.
