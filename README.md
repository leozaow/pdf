# PDF Íntegro

Ferramenta de organização de PDFs com prioridade na **preservação das páginas e dos seus recursos originais**, e não na redução do tamanho dos arquivos.

Interface em português do Brasil, feita em HTML, CSS e JavaScript. O processamento é local, no navegador, sem serviço de upload, conta, servidor ou dependência de conexão com a internet.

## Como utilizar

1. Baixe o arquivo [**index.html**](./index.html) (no GitHub, use a opção de baixar o arquivo original).
2. Abra-o em um navegador moderno, como Chrome ou Microsoft Edge.
3. Escolha **Juntar PDFs** ou **Separar PDF**.
4. Selecione os documentos, organize as páginas ou arquivos conforme necessário e gere o resultado.

Não é necessário instalar o Node.js nem executar comandos para utilizar a versão pronta.

## Funcionalidades

- União de vários PDFs, mantendo a ordem escolhida pelo usuário.
- Ordenação por arrastar e soltar, setas ou nome do arquivo.
- Indicação de tamanho e quantidade de páginas de cada origem.
- Acesso ao PDF de origem no visualizador do navegador.
- Extração de páginas em ordem personalizada.
- Separação por intervalos, por quantidade de páginas ou página a página.
- Download de múltiplos PDFs em ZIP **sem compressão**.
- Opção de incorporar os PDFs de origem completos como anexos do PDF consolidado, preservados byte a byte.
- Avisos preventivos para documentos com características especiais.
- Conferência estrutural dos PDFs gerados, antes de disponibilizar o download.

## Princípio fundamental: integridade antes de tudo

O aplicativo utiliza o motor [pdf-lib 1.17.1](https://github.com/Hopding/pdf-lib) para copiar páginas e os recursos que elas referenciam. Não executa OCR, rasterização, redução de resolução, redimensionamento, recompressão de fluxos de páginas, conversão de imagens ou edição deliberada do conteúdo.

A verificação reabre a saída e compara quantidade de páginas, geometria, rotação e os fluxos de dados de conteúdo e recursos das páginas. Se a operação ou a conferência falhar, o programa não oferece um resultado parcial.

**A estrutura interna de um PDF consolidado é nova. Não existe garantia de equivalência binária, validade das assinaturas digitais ou preservação de todos os recursos em nível de documento.** Os arquivos de origem nunca são sobrescritos. Para preservar o original completo, guarde-o separadamente ou utilize a opção de incorporá-lo como anexo na união.

Conheça os detalhes e as limitações em [Política de integridade](docs/INTEGRIDADE.md).

## Organização do repositório

```
index.html                 # Aplicativo pronto, autocontido e utilizável offline
src/
  template.html            # Estrutura HTML
  styles.css               # Interface e responsividade
  app.js                   # Operações de PDF, verificações e interação
vendor/
  pdf-lib.bundle.js         # Motor PDF incorporado (sem rede)
  LICENSES.txt              # Avisos das dependências de terceiros
scripts/
  build.cjs                # Montagem do HTML final
tests/
  core.test.cjs            # Testes automatizados do motor
docs/
  INTEGRIDADE.md            # Requisitos, limites e critérios de preservação
  TESTES.md                # Procedimento de validação
AGENTS.md                  # Diretrizes para desenvolvimento
CHANGELOG.md               # Histórico de mudanças
```

## Desenvolvimento

É necessário apenas Node.js 20 ou superior para gerar o HTML e executar os testes; não há instalação de dependências durante o build.

```bash
node scripts/build.cjs
node scripts/build.cjs --check
node --test tests/core.test.cjs
```

Edite os arquivos em `src/`, não diretamente o HTML gerado. O build deve atualizar o `index.html` sempre que o código-fonte mudar.

O repositório pode ser hospedado em um servidor de arquivos estáticos ou no GitHub Pages. A hospedagem é opcional e não deve receber os PDFs enviados pelo usuário. Se estiver usando uma hospedagem pública, baixe o HTML para operar inteiramente offline.

## Estado da versão

Versão inicial: **1.0.0**. O motor foi testado com documentos sintéticos e a rotina de verificação não substitui uma auditoria de conformidade PDF/A, PDF/UA ou validação criptográfica. A interface deverá ser validada manualmente nos navegadores de uso.

## Licenças

Os avisos de licença dos componentes de terceiros estão em [vendor/LICENSES.txt](vendor/LICENSES.txt) e são incorporados ao HTML distribuído. A licença do código próprio ainda não foi definida pelo mantenedor.
